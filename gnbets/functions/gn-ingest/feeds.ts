// Data jobs for GN BETS. Runs inside the gn-ingest Edge Function with the service role.
// Sources: football-data.co.uk (history CSV), API-Football (fixtures, stats, injuries, lineups), The Odds API (odds).
// No bookmaker accounts are touched; odds come from The Odds API only.
import { matchTeam } from './teams.ts';

type DB = any;
export interface League { id: string; name: string; api_football_id: number; odds_api_key: string; fd_code: string }

const AF = 'https://v3.football.api-sports.io';
const ODDS = 'https://api.the-odds-api.com/v4';

export function seasonStartYear(d = new Date()): number { return d.getUTCMonth() >= 6 ? d.getUTCFullYear() : d.getUTCFullYear() - 1; }
const fdSeason = (y: number) => String(y % 100).padStart(2, '0') + String((y + 1) % 100).padStart(2, '0');
const num = (v: unknown) => { const n = parseFloat(String(v ?? '')); return Number.isFinite(n) ? n : null; };
const int = (v: unknown) => { const n = parseInt(String(v ?? ''), 10); return Number.isFinite(n) ? n : null; };

// ---------- football-data.co.uk history ----------
function parseCsv(text: string): Record<string, string>[] {
  const lines = text.replace(new RegExp('^\\uFEFF'), '').split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) return [];
  const head = lines[0].split(',');
  return lines.slice(1).map(l => { const c = l.split(','); const o: Record<string,string> = {}; head.forEach((h, i) => o[h] = c[i] ?? ''); return o; });
}
function fdDate(s: string): string | null {
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{2,4})$/); if (!m) return null;
  const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
  return `${y}-${m[2]}-${m[1]}`;
}
export async function jobHistory(db: DB, leagues: League[], seasons: number[]) {
  let rows = 0; const errors: string[] = [];
  for (const L of leagues) for (const y of seasons) {
    const url = `https://www.football-data.co.uk/mmz4281/${fdSeason(y)}/${L.fd_code}.csv`;
    try {
      const r = await fetch(url, { redirect: 'follow' });
      if (!r.ok) { errors.push(`${L.id} ${y}: http ${r.status}`); continue; }
      const recs = parseCsv(await r.text()).filter(o => o.HomeTeam && o.FTHG !== '');
      const out = recs.map(o => {
        const d = fdDate(o.Date)!;
        return {
          id: `${L.id}|${d}|${o.HomeTeam}|${o.AwayTeam}`, league_id: L.id, season: y, match_date: d,
          home_team: o.HomeTeam, away_team: o.AwayTeam, home_goals: int(o.FTHG), away_goals: int(o.FTAG),
          home_shots: int(o.HS), away_shots: int(o.AS), home_sot: int(o.HST), away_sot: int(o.AST),
          home_corners: int(o.HC), away_corners: int(o.AC), home_xg: num(o.HxG), away_xg: num(o.AxG),
          odds_h: num(o.PSH) ?? num(o.B365H), odds_d: num(o.PSD) ?? num(o.B365D), odds_a: num(o.PSA) ?? num(o.B365A),
          close_h: num(o.PSCH) ?? num(o.AvgCH), close_d: num(o.PSCD) ?? num(o.AvgCD), close_a: num(o.PSCA) ?? num(o.AvgCA),
          close_over25: num(o['PC>2.5']) ?? num(o['AvgC>2.5']), close_under25: num(o['PC<2.5']) ?? num(o['AvgC<2.5']),
          updated_at: new Date().toISOString(),
        };
      }).filter(o => o.match_date && o.home_goals !== null);
      for (let i = 0; i < out.length; i += 500) {
        const { error } = await db.from('gn_history').upsert(out.slice(i, i + 500), { onConflict: 'id' });
        if (error) throw error;
      }
      rows += out.length;
    } catch (e) { errors.push(`${L.id} ${y}: ${(e as Error).message}`); }
  }
  return { rows, errors };
}

// ---------- shared helpers ----------
export async function canonicalTeams(db: DB, leagueId: string): Promise<string[]> {
  const since = new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10);
  const { data } = await db.from('gn_history').select('home_team,away_team').eq('league_id', leagueId).gte('match_date', since);
  const s = new Set<string>(); for (const r of data ?? []) { s.add(r.home_team); s.add(r.away_team); }
  return [...s];
}
export async function aliasMap(db: DB): Promise<Map<string,string>> {
  const { data } = await db.from('gn_team_alias').select('alias_norm,canonical');
  return new Map((data ?? []).map((r: any) => [r.alias_norm, r.canonical]));
}

async function af(path: string, key: string, budget: { used: number; max: number }) {
  if (budget.used >= budget.max) throw new Error('api-football request budget reached for this run');
  budget.used++;
  const r = await fetch(AF + path, { headers: { 'x-apisports-key': key } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`api-football ${r.status}`);
  const errs = j.errors && (Array.isArray(j.errors) ? j.errors.length : Object.keys(j.errors).length);
  if (errs) throw new Error('api-football: ' + JSON.stringify(j.errors).slice(0, 200));
  return j.response ?? [];
}

// ---------- API-Football fixtures (+ stats for finished games) ----------
export async function jobFixtures(db: DB, leagues: League[], key: string, budget: { used: number; max: number }) {
  const season = seasonStartYear();
  const from = new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10);
  const to = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  const aliases = await aliasMap(db);
  let upserted = 0; const unmatched: string[] = []; const errors: string[] = [];
  for (const L of leagues) {
    try {
      const cands = await canonicalTeams(db, L.id);
      const resp = await af(`/fixtures?league=${L.api_football_id}&season=${season}&from=${from}&to=${to}&timezone=UTC`, key, budget);
      const rows = resp.map((x: any) => {
        const hc = matchTeam(x.teams.home.name, cands, aliases), ac = matchTeam(x.teams.away.name, cands, aliases);
        if (!hc) unmatched.push(`${L.id}: ${x.teams.home.name}`); if (!ac) unmatched.push(`${L.id}: ${x.teams.away.name}`);
        return {
          id: x.fixture.id, league_id: L.id, season, kickoff: x.fixture.date, status: x.fixture.status?.short ?? 'NS',
          home_team: x.teams.home.name, away_team: x.teams.away.name, home_team_id: x.teams.home.id, away_team_id: x.teams.away.id,
          home_canon: hc, away_canon: ac, home_goals: x.goals.home, away_goals: x.goals.away,
          venue: x.fixture.venue?.name ?? null, referee: x.fixture.referee ?? null, updated_at: new Date().toISOString(),
        };
      });
      if (rows.length) { const { error } = await db.from('gn_fixtures').upsert(rows, { onConflict: 'id' }); if (error) throw error; }
      upserted += rows.length;
    } catch (e) { errors.push(`${L.id}: ${(e as Error).message}`); }
  }
  // Match statistics (shots, shots on target, corners, xG) for recently finished games that lack them.
  let stats = 0;
  const { data: need } = await db.from('gn_fixtures').select('id,home_team_id,away_team_id')
    .in('status', ['FT', 'AET', 'PEN']).is('home_shots', null).gte('kickoff', new Date(Date.now() - 5 * 864e5).toISOString()).limit(15);
  for (const f of need ?? []) {
    try {
      const resp = await af(`/fixtures/statistics?fixture=${f.id}`, key, budget);
      const pick = (teamId: number, type: string) => {
        const t = resp.find((r: any) => r.team?.id === teamId); const s = t?.statistics?.find((s: any) => s.type === type);
        return s?.value ?? null;
      };
      await db.from('gn_fixtures').update({
        home_shots: int(pick(f.home_team_id, 'Total Shots')), away_shots: int(pick(f.away_team_id, 'Total Shots')),
        home_sot: int(pick(f.home_team_id, 'Shots on Goal')), away_sot: int(pick(f.away_team_id, 'Shots on Goal')),
        home_corners: int(pick(f.home_team_id, 'Corner Kicks')), away_corners: int(pick(f.away_team_id, 'Corner Kicks')),
        home_xg: num(pick(f.home_team_id, 'expected_goals')), away_xg: num(pick(f.away_team_id, 'expected_goals')),
      }).eq('id', f.id);
      stats++;
    } catch (e) { errors.push(`stats ${f.id}: ${(e as Error).message}`); break; }
  }
  return { upserted, stats, unmatched: [...new Set(unmatched)], errors };
}

// ---------- Team news: injuries, suspensions, confirmed lineups ----------
export async function jobNews(db: DB, key: string, budget: { used: number; max: number }) {
  const now = Date.now();
  const { data: fx } = await db.from('gn_fixtures').select('id,kickoff,home_team,away_team,home_team_id,away_team_id,lineups_confirmed')
    .eq('status', 'NS').gte('kickoff', new Date(now).toISOString()).lte('kickoff', new Date(now + 36 * 3600e3).toISOString())
    .order('kickoff').limit(20);
  let fixtures = 0; const errors: string[] = [];
  for (const f of fx ?? []) {
    try {
      const inj = await af(`/injuries?fixture=${f.id}`, key, budget);
      const rows: any[] = inj.map((x: any) => {
        const reason = String(x.player?.reason ?? '');
        const kind = /suspend|card/i.test(reason) ? 'suspension' : /question|doubt/i.test(x.player?.type ?? '') ? 'doubtful' : 'injury';
        return { fixture_id: f.id, team: x.team?.name ?? '', kind, player: x.player?.name ?? null, detail: reason || x.player?.type || null, is_key: false };
      });
      // Lineups appear about an hour before kick-off.
      let confirmed = f.lineups_confirmed;
      if (!confirmed && new Date(f.kickoff).getTime() - now < 90 * 60e3) {
        const lu = await af(`/fixtures/lineups?fixture=${f.id}`, key, budget);
        if (lu.length >= 2) {
          confirmed = true;
          for (const t of lu) rows.push({ fixture_id: f.id, team: t.team?.name ?? '', kind: 'lineup', player: null,
            detail: (t.startXI ?? []).map((p: any) => p.player?.name).filter(Boolean).join(', ') + (t.formation ? ` (${t.formation})` : ''), is_key: false });
        }
      }
      markKeyPlayers(rows);
      await db.from('gn_team_news').delete().eq('fixture_id', f.id);
      if (rows.length) await db.from('gn_team_news').insert(rows);
      if (confirmed !== f.lineups_confirmed) await db.from('gn_fixtures').update({ lineups_confirmed: confirmed }).eq('id', f.id);
      fixtures++;
    } catch (e) { errors.push(`news ${f.id}: ${(e as Error).message}`); break; }
  }
  return { fixtures, errors };
}
// Without paid player-minutes data we treat every confirmed absence (not "doubtful") as potentially key;
// the model caps the total impact. The admin can refine later.
function markKeyPlayers(rows: any[]) { for (const r of rows) if (r.kind === 'injury' || r.kind === 'suspension') r.is_key = true; }

// ---------- The Odds API ----------
export async function jobOdds(db: DB, leagues: League[], key: string) {
  const aliases = await aliasMap(db);
  let snapshots = 0; let remaining: string | null = null; const errors: string[] = []; const unmatched: string[] = [];
  const { data: fx } = await db.from('gn_fixtures').select('id,league_id,kickoff,home_canon,away_canon')
    .eq('status', 'NS').gte('kickoff', new Date().toISOString()).lte('kickoff', new Date(Date.now() + 7 * 864e5).toISOString());
  for (const L of leagues) {
    try {
      const r = await fetch(`${ODDS}/sports/${L.odds_api_key}/odds?regions=uk&markets=h2h,totals&oddsFormat=decimal&apiKey=${encodeURIComponent(key)}`);
      remaining = r.headers.get('x-requests-remaining') ?? remaining;
      if (!r.ok) { errors.push(`${L.id}: odds http ${r.status}`); continue; }
      const events = await r.json();
      const cands = await canonicalTeams(db, L.id);
      const rows: any[] = [];
      for (const ev of events) {
        const hc = matchTeam(ev.home_team, cands, aliases), ac = matchTeam(ev.away_team, cands, aliases);
        const t = new Date(ev.commence_time).getTime();
        const f = (fx ?? []).find((f: any) => f.league_id === L.id && f.home_canon === hc && f.away_canon === ac && Math.abs(new Date(f.kickoff).getTime() - t) < 36 * 3600e3);
        if (!f) { unmatched.push(`${L.id}: ${ev.home_team} v ${ev.away_team}`); continue; }
        for (const bk of ev.bookmakers ?? []) for (const m of bk.markets ?? []) {
          if (m.key === 'h2h') for (const o of m.outcomes) {
            const sel = o.name === ev.home_team ? 'home' : o.name === ev.away_team ? 'away' : 'draw';
            rows.push({ fixture_id: f.id, bookmaker: bk.title, market: '1X2', selection: sel, line: null, price: o.price });
          }
          if (m.key === 'totals') for (const o of m.outcomes) if (Number(o.point) === 2.5)
            rows.push({ fixture_id: f.id, bookmaker: bk.title, market: 'OU25', selection: String(o.name).toLowerCase(), line: 2.5, price: o.price });
        }
      }
      for (let i = 0; i < rows.length; i += 500) { const { error } = await db.from('gn_odds').insert(rows.slice(i, i + 500)); if (error) throw error; }
      snapshots += rows.length;
    } catch (e) { errors.push(`${L.id}: ${(e as Error).message}`); }
  }
  // Keep only the latest 6 snapshots' worth: drop odds older than 3 days for unplayed games, keep closing lines.
  await db.from('gn_odds').delete().lt('captured_at', new Date(Date.now() - 3 * 864e5).toISOString()).eq('is_closing', false);
  return { snapshots, remaining, unmatched: [...new Set(unmatched)].slice(0, 20), errors };
}

/** Mark the last odds captured before kick-off as closing lines (for closing-line value). */
export async function jobClosing(db: DB) {
  const { data: fx } = await db.from('gn_fixtures').select('id,kickoff').neq('status', 'NS')
    .gte('kickoff', new Date(Date.now() - 2 * 864e5).toISOString());
  let marked = 0;
  for (const f of fx ?? []) {
    const { data: last } = await db.from('gn_odds').select('captured_at').eq('fixture_id', f.id).lte('captured_at', f.kickoff)
      .order('captured_at', { ascending: false }).limit(1);
    if (!last?.length) continue;
    const { count } = await db.from('gn_odds').update({ is_closing: true }, { count: 'exact' }).eq('fixture_id', f.id).eq('captured_at', last[0].captured_at);
    marked += count ?? 0;
  }
  return { marked };
}
