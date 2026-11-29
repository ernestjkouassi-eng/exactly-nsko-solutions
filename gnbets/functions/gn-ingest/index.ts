// GN BETS data + model runner. Called by pg_cron (every 10 min) with a shared secret, or by an admin.
// Jobs: tick (decides what is due), history, history_seed, fixtures, news, odds, closing, predict.
// Secrets (Supabase > Edge Functions > Secrets): APIFOOTBALL_KEY, ODDS_API_KEY, GN_CRON_SECRET.
// Optional: GN_API_TIER = "free" (default) | "paid" to set refresh rates and request budgets.
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import { jobHistory, jobFixtures, jobNews, jobOdds, jobClosing, seasonStartYear, type League } from './feeds.ts';
import { jobPredict } from './predict.ts';

const env = (k: string) => Deno.env.get(k) ?? '';
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });

const TIER = env('GN_API_TIER') === 'paid' ? 'paid' : 'free';
// Minutes between runs. Paid: hourly, every 10 min on match days. Free: stays inside free quotas.
const EVERY = TIER === 'paid'
  ? { fixtures: 60, fixturesMatchday: 10, odds: 60, oddsMatchday: 10, news: 60, newsMatchday: 10 }
  : { fixtures: 360, fixturesMatchday: 180, odds: 1440, oddsMatchday: 720, news: 720, newsMatchday: 360 };
const AF_BUDGET = TIER === 'paid' ? 120 : 12; // API-Football requests per run (free plan = 100/day)

async function log(job: string, ok: boolean, detail: unknown) { await db.from('gn_ingest_log').insert({ job, ok, detail }); }
async function lastOk(job: string): Promise<number> {
  const { data } = await db.from('gn_ingest_log').select('run_at').eq('job', job).eq('ok', true).order('run_at', { ascending: false }).limit(1);
  return data?.[0] ? new Date(data[0].run_at).getTime() : 0;
}
const due = async (job: string, minutes: number) => Date.now() - (await lastOk(job)) >= minutes * 60e3 - 30e3;

async function run(job: string, fn: () => Promise<any>) {
  // A run counts as done (ok) unless it threw; per-league errors are kept in the detail for the admin "Data health" view.
  try { const r = await fn(); await log(job, true, r); return { job, ok: true, ...r }; }
  catch (e) { const d = { error: (e as Error).message }; await log(job, false, d); return { job, ok: false, ...d }; }
}

async function authorised(req: Request): Promise<boolean> {
  // Timer calls carry a secret that lives only in the database vault (checked by gn_check_cron).
  const c = req.headers.get('x-gn-cron');
  if (c) { const { data } = await db.rpc('gn_check_cron', { p: c }); if (data === true) return true; }
  // Admins can trigger jobs from the app with their own session.
  const auth = req.headers.get('authorization')?.replace(/^Bearer /, '');
  if (!auth) return false;
  const { data } = await db.auth.getUser(auth);
  if (!data?.user) return false;
  const { data: p } = await db.from('gn_profiles').select('role,status').eq('id', data.user.id).maybeSingle();
  return p?.role === 'admin' && p?.status === 'active';
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: { 'access-control-allow-origin': 'https://nskosolutions.co.uk', 'access-control-allow-headers': 'authorization, content-type, apikey, x-client-info', 'access-control-allow-methods': 'POST' } });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  if (!(await authorised(req))) return json({ error: 'unauthorised' }, 401);
  let body: any = {}; try { body = await req.json(); } catch { /* empty */ }
  const job = String(body.job ?? 'tick');
  const { data: leaguesAll } = await db.from('gn_leagues').select('*').eq('active', true);
  const leagues = (leaguesAll ?? []) as League[];
  const one = body.league ? leagues.filter(l => l.id === body.league) : leagues;
  const AFK = env('APIFOOTBALL_KEY'), ODK = env('ODDS_API_KEY');
  const budget = { used: 0, max: AF_BUDGET };
  const y = seasonStartYear();
  const results: any[] = [];

  if (job === 'history_seed') results.push(await run('history', () => jobHistory(db, one, [y - 3, y - 2, y - 1, y])));
  if (job === 'history') results.push(await run('history', () => jobHistory(db, one, [y])));
  if (job === 'fixtures') results.push(await run('fixtures', () => AFK ? jobFixtures(db, one, AFK, budget) : Promise.reject(new Error('APIFOOTBALL_KEY not set'))));
  if (job === 'news') results.push(await run('news', () => AFK ? jobNews(db, AFK, budget) : Promise.reject(new Error('APIFOOTBALL_KEY not set'))));
  if (job === 'odds') results.push(await run('odds', () => ODK ? jobOdds(db, one, ODK) : Promise.reject(new Error('ODDS_API_KEY not set'))));
  if (job === 'closing') results.push(await run('closing', () => jobClosing(db)));
  if (job === 'predict') for (const L of one) results.push(await run('predict:' + L.id, () => jobPredict(db, L.id)));

  if (job === 'tick') {
    const { data: md } = await db.rpc('gn_is_matchday');
    const matchday = !!md;
    // History (football-data.co.uk updates twice a week): once a day.
    if (await due('history', 1440)) results.push(await run('history', () => jobHistory(db, leagues, [y])));
    if (AFK && await due('fixtures', matchday ? EVERY.fixturesMatchday : EVERY.fixtures)) results.push(await run('fixtures', () => jobFixtures(db, leagues, AFK, budget)));
    if (AFK && await due('news', matchday ? EVERY.newsMatchday : EVERY.news)) results.push(await run('news', () => jobNews(db, AFK, budget)));
    if (ODK && await due('odds', matchday ? EVERY.oddsMatchday : EVERY.odds)) results.push(await run('odds', () => jobOdds(db, leagues, ODK)));
    if (matchday) results.push(await run('closing', () => jobClosing(db)));
    // Predictions run per league in separate calls (see cron), to stay inside CPU limits.
    if (!AFK || !ODK) results.push({ job: 'tick', note: 'API keys missing: fixtures/news/odds paused' });
    return json({ tier: TIER, matchday, results });
  }
  return json({ tier: TIER, results });
});
