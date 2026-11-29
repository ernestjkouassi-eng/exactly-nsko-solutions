// Fit one league's model on stored history and write predictions + value picks for upcoming fixtures.
import { fitLeague, predictMatch, MODEL_VERSION, CONFIG } from './engine/edge-entry.ts';
// fitLeague/predictMatch apply CONFIG (backtested settings) by default.

type DB = any;
const SEL_1X2 = ['home', 'draw', 'away'];

async function allRows(q: () => any) {
  const out: any[] = []; for (let from = 0; ; from += 1000) {
    const { data, error } = await q().range(from, from + 999); if (error) throw error;
    out.push(...(data ?? [])); if (!data || data.length < 1000) break;
  } return out;
}

export async function jobPredict(db: DB, leagueId: string) {
  const since = new Date(Date.now() - 3 * 365 * 864e5).toISOString().slice(0, 10);
  const hist = await allRows(() => db.from('gn_history').select('match_date,home_team,away_team,home_goals,away_goals,home_xg,away_xg,home_shots,away_shots,home_sot,away_sot,home_corners,away_corners')
    .eq('league_id', leagueId).gte('match_date', since).order('match_date'));
  const rows = hist.map((h: any) => ({ date: h.match_date, home: h.home_team, away: h.away_team, hg: h.home_goals, ag: h.away_goals,
    hxg: h.home_xg ?? undefined, axg: h.away_xg ?? undefined, hShots: h.home_shots ?? undefined, aShots: h.away_shots ?? undefined, hst: h.home_sot ?? undefined, ast: h.away_sot ?? undefined,
    hc: h.home_corners ?? undefined, ac: h.away_corners ?? undefined }));
  if (rows.length < 200) return { league: leagueId, skipped: 'not enough history', rows: rows.length };

  const today = new Date();
  const fitted = fitLeague(rows, today);
  const known = new Set(rows.flatMap((r: any) => [r.home, r.away]));

  const { data: fx } = await db.from('gn_fixtures').select('id,kickoff,home_team,away_team,home_canon,away_canon,lineups_confirmed')
    .eq('league_id', leagueId).eq('status', 'NS').gte('kickoff', today.toISOString())
    .lte('kickoff', new Date(Date.now() + 7 * 864e5).toISOString());
  let predicted = 0, picks = 0; const skipped: string[] = [];
  for (const f of fx ?? []) {
    if (!f.home_canon || !f.away_canon || !known.has(f.home_canon) || !known.has(f.away_canon)) { skipped.push(`${f.home_team} v ${f.away_team}`); continue; }
    // Team news -> absences
    const { data: news } = await db.from('gn_team_news').select('team,kind,player,is_key').eq('fixture_id', f.id).in('kind', ['injury', 'suspension', 'doubtful']);
    const abs = (team: string) => (news ?? []).filter((n: any) => n.team === team).map((n: any) => ({ player: n.player ?? '', is_key: n.is_key, kind: n.kind }));
    // Latest odds snapshot per bookmaker
    const { data: odds } = await db.from('gn_odds').select('bookmaker,market,selection,line,price,captured_at').eq('fixture_id', f.id)
      .gte('captured_at', new Date(Date.now() - 6 * 3600e3).toISOString()).order('captured_at', { ascending: false });
    const latest = new Map<string, any>();
    for (const o of odds ?? []) { const k = `${o.bookmaker}|${o.market}|${o.selection}|${o.line}`; if (!latest.has(k)) latest.set(k, o); }
    const quotes = buildQuotes([...latest.values()]);

    const out = predictMatch(fitted, f.home_canon, f.away_canon, {
      date: f.kickoff.slice(0, 10), history: rows, odds: quotes.list, lineupsConfirmed: f.lineups_confirmed,
      absences: { home: abs(f.home_team), away: abs(f.away_team) },
      names: { home: f.home_team, away: f.away_team },
    });
    const p = out.prediction;
    await db.from('gn_predictions').upsert({
      fixture_id: f.id, model_version: MODEL_VERSION, exp_home_goals: p.xgHome, exp_away_goals: p.xgAway,
      p_home: p.pHome, p_draw: p.pDraw, p_away: p.pAway, p_over25: p.pOver25, p_under25: p.pUnder25,
      p_btts_yes: p.pBttsYes, p_btts_no: p.pBttsNo, exp_corners: p.corners?.expTotal ?? null, corners_line: p.corners?.line ?? null,
      p_corners_over: p.corners?.pOver ?? null, score_matrix: p.matrix.slice(0, 6).map((r: number[]) => r.slice(0, 6).map(x => +x.toFixed(4))),
      factors: out.factors.map((x: any) => ({ name: x.name, impact: x.impact, text: x.text })), updated_at: new Date().toISOString(),
    }, { onConflict: 'fixture_id' });
    predicted++;

    // Replace open picks for this fixture with the current ones.
    await db.from('gn_value_picks').delete().eq('fixture_id', f.id).eq('status', 'open');
    const enabled: string[] = CONFIG.markets_enabled;
    const rowsPick = out.picks.filter((k: any) => enabled.includes(k.market)).map((k: any) => ({
      fixture_id: f.id, market: k.market === 'OU' ? 'OU25' : k.market, selection: k.selection, line: k.line ?? null,
      model_prob: k.modelProb, fair_odds: +(1 / k.modelProb).toFixed(3), best_odds: k.bestOdds,
      bookmaker: quotes.bookFor(k.market, k.selection, k.line) ?? null, edge: +k.edge.toFixed(4), confidence: k.confidence,
      reasons: k.reasons.slice(0, 3), kelly_fraction: k.stake?.kellyFraction ?? null, model_version: MODEL_VERSION,
    }));
    if (rowsPick.length) { const { error } = await db.from('gn_value_picks').upsert(rowsPick, { onConflict: 'fixture_id,market,selection,line' }); if (error) throw error; picks += rowsPick.length; }
  }
  // Expire picks for games that have started.
  await db.from('gn_value_picks').update({ status: 'expired' }).eq('status', 'open').in('fixture_id',
    ((await db.from('gn_fixtures').select('id').eq('league_id', leagueId).neq('status', 'NS')).data ?? []).map((r: any) => r.id));
  return { league: leagueId, model_version: MODEL_VERSION, history: rows.length, predicted, picks, skipped };
}

/** Turn bookmaker rows into engine quotes: best price per selection + a reference book (Pinnacle/Betfair if present). */
function buildQuotes(rows: any[]) {
  const byMarket = (m: string) => rows.filter(r => r.market === m);
  const list: any[] = []; const bestBook = new Map<string, string>();
  const make = (market: string, engineMarket: string, sels: string[], line?: number) => {
    const rs = byMarket(market).filter(r => line === undefined || Number(r.line) === line);
    if (!rs.length) return;
    const best = sels.map(s => { let b = 0, bk = ''; for (const r of rs) if (r.selection === s && +r.price > b) { b = +r.price; bk = r.bookmaker; } bestBook.set(`${engineMarket}|${s}|${line ?? ''}`, bk); return b; });
    if (best.some(b => !(b > 1))) return;
    const books = [...new Set(rs.map(r => r.bookmaker))];
    const refBook = books.find(b => /pinnacle/i.test(b)) ?? books.find(b => /betfair/i.test(b) && /exchange/i.test(b));
    let reference: number[] | undefined;
    if (refBook) { const ref = sels.map(s => +(rs.find(r => r.bookmaker === refBook && r.selection === s)?.price ?? 0)); if (ref.every(x => x > 1)) reference = ref; }
    if (!reference) { // average price across books as the fair-price reference
      const avg = sels.map(s => { const ps = rs.filter(r => r.selection === s).map(r => +r.price); return ps.reduce((a, b) => a + b, 0) / ps.length; });
      if (avg.every(x => x > 1)) reference = avg;
    }
    list.push({ market: engineMarket, line, best, reference });
  };
  make('1X2', '1X2', SEL_1X2);
  make('OU25', 'OU', ['over', 'under'], 2.5);
  return { list, bookFor: (m: string, s: string, l?: number) => bestBook.get(`${m}|${s}|${l ?? ''}`) };
}
