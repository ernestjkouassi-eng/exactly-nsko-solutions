// Team-name matching between feeds. Canonical names are football-data.co.uk names (training history).
const STOP = new Set(['fc','afc','cf','ac','as','sc','ssc','club','calcio','de','cd','ud','sd','rcd','rc','ogc','vfb','vfl','tsg','sv','fsv','bsc','1','04','05','1899','1846','1910','1907','1909','sco','hsc','losc','stade','olympique','fk','us','the','and','hove','albion','hotspur','wanderers','city','united','town']);
const EXPAND: Record<string,string> = {
  man:'manchester', utd:'united', 'nottm':'nottingham', 'nott':'nottingham', 'mgladbach':'monchengladbach', 'gladbach':'monchengladbach',
  ein:'eintracht', st:'saint', psg:'paris saint germain', sg:'saint germain', ath:'atletico', koln:'koln', cologne:'koln',
  bayern:'bayern', munchen:'munich', inter:'internazionale', espanol:'espanyol', sociedad:'sociedad', vallecano:'rayo', betis:'betis',
  wolves:'wolverhampton', spurs:'tottenham', leverkusen:'leverkusen', verona:'verona', 'la':'la', qpr:'queens park rangers',
};
// Hard cases that token matching gets wrong: normalised alias -> canonical football-data name
export const FIXED: Record<string,string> = {
  'athletic club':'Ath Bilbao','athletic bilbao':'Ath Bilbao','atletico madrid':'Ath Madrid','atletico de madrid':'Ath Madrid',
  'paris saint germain':'Paris SG','paris saint-germain':'Paris SG','paris fc':'Paris FC','saint etienne':'St Etienne',
  'manchester united':'Man United','manchester city':'Man City','nottingham forest':'Nott\'m Forest','sheffield united':'Sheffield United',
  'borussia monchengladbach':"M'gladbach",'borussia dortmund':'Dortmund','eintracht frankfurt':'Ein Frankfurt','fc koln':'FC Koln','1. fc koln':'FC Koln',
  'bayern munich':'Bayern Munich','fc bayern munchen':'Bayern Munich','bayern munchen':'Bayern Munich','bayer leverkusen':'Leverkusen',
  'inter milan':'Inter','internazionale':'Inter','inter':'Inter','ac milan':'Milan','milan':'Milan','hellas verona':'Verona','as roma':'Roma',
  'rayo vallecano':'Vallecano','real betis':'Betis','real sociedad':'Sociedad','celta vigo':'Celta','espanyol':'Espanol','rcd espanyol':'Espanol','deportivo alaves':'Alaves','alaves':'Alaves',
  'wolverhampton wanderers':'Wolves','wolverhampton':'Wolves','tottenham hotspur':'Tottenham','brighton and hove albion':'Brighton','brighton & hove albion':'Brighton',
  'west ham united':'West Ham','newcastle united':'Newcastle','leicester city':'Leicester','ipswich town':'Ipswich','afc bournemouth':'Bournemouth','leeds united':'Leeds',
  'rb leipzig':'RB Leipzig','1. fc union berlin':'Union Berlin','union berlin':'Union Berlin','fc st. pauli':'St Pauli','st. pauli':'St Pauli','st pauli':'St Pauli','hamburger sv':'Hamburg',
  'vfb stuttgart':'Stuttgart','sc freiburg':'Freiburg','fc augsburg':'Augsburg','vfl wolfsburg':'Wolfsburg','werder bremen':'Werder Bremen','sv werder bremen':'Werder Bremen',
  '1899 hoffenheim':'Hoffenheim','tsg hoffenheim':'Hoffenheim','fsv mainz 05':'Mainz','mainz 05':'Mainz','1. fsv mainz 05':'Mainz','fc heidenheim':'Heidenheim','1. fc heidenheim':'Heidenheim','vfl bochum':'Bochum',
  'olympique marseille':'Marseille','olympique de marseille':'Marseille','olympique lyonnais':'Lyon','olympique lyon':'Lyon','as monaco':'Monaco','ogc nice':'Nice','stade rennais':'Rennes','stade brestois 29':'Brest',
  'rc lens':'Lens','losc lille':'Lille','lille':'Lille','rc strasbourg alsace':'Strasbourg','fc nantes':'Nantes','le havre ac':'Le Havre','aj auxerre':'Auxerre','angers sco':'Angers','toulouse fc':'Toulouse',
};

export function norm(s: string): string {
  return s.normalize('NFD').replace(new RegExp('[\\u0300-\\u036f]', 'g'), '').toLowerCase().replace(/&/g, ' and ').replace(new RegExp("['\\u2019.]", 'g'), '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}
function tokens(s: string): string[] {
  const out: string[] = [];
  for (const t of norm(s).split(' ')) {
    if (!t) continue;
    const e = EXPAND[t] ?? t;
    for (const x of e.split(' ')) if (!STOP.has(x)) out.push(x);
  }
  return out;
}
function score(a: string, b: string): number {
  const A = tokens(a), B = tokens(b);
  if (!A.length || !B.length) return 0;
  let hit = 0;
  for (const x of A) if (B.some(y => y === x || (x.length >= 4 && y.length >= 4 && (y.startsWith(x) || x.startsWith(y))))) hit++;
  return hit / Math.max(A.length, B.length);
}

/** Map an incoming feed name to a canonical football-data name from `candidates`. Returns null when unsure. */
export function matchTeam(name: string, candidates: string[], aliases: Map<string,string>): string | null {
  const n = norm(name);
  const a = aliases.get(n); if (a) return a;
  const f = FIXED[n]; if (f && candidates.includes(f)) return f;
  const exact = candidates.find(c => norm(c) === n); if (exact) return exact;
  let best: string | null = null, bs = 0, second = 0;
  for (const c of candidates) { const s = score(name, c); if (s > bs) { second = bs; bs = s; best = c; } else if (s > second) second = s; }
  return bs >= 0.5 && bs > second ? best : null;
}
