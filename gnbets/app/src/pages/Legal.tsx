import { Link } from 'react-router-dom'
import { BEGAMBLEAWARE_URL, GAMCARE_URL, GAMSTOP_URL, SUPPORT_EMAIL } from '../config'

type Doc = 'terms' | 'privacy' | 'cookies' | 'rg'
const UPDATED = '29 November 2026'
const Mail = () => <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>

function Terms() {
  return (
    <>
      <h1>Terms of use</h1>
      <p className="muted">Last updated {UPDATED}</p>
      <h2>1. Who we are</h2>
      <p>GN BETS is a football match-analysis service provided by NSKO Solutions, a trading name of KMG Global Ltd, a company registered in England and Wales (“we”, “us”). Contact: <Mail />.</p>
      <h2>2. What GN BETS is, and is not</h2>
      <p>GN BETS provides statistical analysis, model probabilities and suggested “value” selections for football matches. It is an information service only.</p>
      <ul>
        <li>We are not a bookmaker or gambling operator. We do not accept bets, hold funds for betting, or connect to, log into or place bets on any bookmaker account.</li>
        <li>Nothing on GN BETS is financial, investment or betting advice, or a recommendation to bet. You decide whether to bet, how much and where.</li>
        <li>Odds, probabilities and “edges” are estimates based on models and third-party data that may be incomplete, delayed or wrong. Past performance, including backtests, does not guarantee future results. You can lose money.</li>
      </ul>
      <h2>3. Eligibility</h2>
      <p>You must be 18 or over and legally allowed to use betting-related information where you live. By creating an account you confirm this. We may ask for further confirmation and may close accounts we reasonably believe belong to under-18s.</p>
      <h2>4. Your account</h2>
      <p>Keep your password secure and don’t share your account. You’re responsible for activity on it. Tell us promptly at <Mail /> if you think someone else has accessed it.</p>
      <h2>5. Responsible use</h2>
      <p>We provide tools such as loss limits and self-exclusion. Self-exclusion cannot be shortened once set. Please read our <Link to="/responsible-gambling">Responsible gambling</Link> page.</p>
      <h2>6. Plans and payment</h2>
      <p>Founder access is currently free. If we introduce paid plans, prices, billing terms and your cancellation and refund rights (including your 14-day cooling-off right under UK consumer law where it applies) will be shown before you pay.</p>
      <h2>7. Acceptable use</h2>
      <p>Don’t misuse the service: no scraping or reselling our analysis, no attempts to break security, and no use that breaks the law. We may suspend or close accounts that do.</p>
      <h2>8. Intellectual property</h2>
      <p>The GN BETS name, software, models and content belong to KMG Global Ltd or its licensors. You may use them for your own personal, non-commercial purposes.</p>
      <h2>9. Liability</h2>
      <p>We provide GN BETS “as is”. To the extent the law allows, we are not liable for betting losses or for decisions you make using our analysis. Nothing in these terms limits liability that cannot be limited by law, including for death or personal injury caused by negligence, or fraud.</p>
      <h2>10. Changes and ending</h2>
      <p>We may update these terms and will tell you about important changes. You can close your account at any time by emailing <Mail />.</p>
      <h2>11. Law</h2>
      <p>These terms are governed by the laws of England and Wales. If you live elsewhere in the UK you may also bring claims in your local courts.</p>
    </>
  )
}

function Privacy() {
  return (
    <>
      <h1>Privacy policy</h1>
      <p className="muted">Last updated {UPDATED}</p>
      <h2>Who is responsible for your data</h2>
      <p>KMG Global Ltd, trading as NSKO Solutions, is the data controller for GN BETS. Contact us about privacy at <Mail />.</p>
      <h2>What we collect</h2>
      <ul>
        <li><strong>Account details:</strong> name, email address, password (stored securely as a hash by our authentication provider) and your confirmation that you are 18 or over.</li>
        <li><strong>What you enter:</strong> bankroll figures, staking settings, loss limits, self-exclusion dates, and the bets and transactions you record.</li>
        <li><strong>Technical data:</strong> sign-in session tokens, and basic security logs (such as IP address and time of sign-in) kept by our hosting and authentication providers.</li>
      </ul>
      <p>We do not collect payment card details (any future payments would be handled by Stripe), and we do not use advertising or tracking cookies.</p>
      <h2>Why we use it (lawful bases under UK GDPR)</h2>
      <ul>
        <li><strong>To provide the service</strong> you signed up for (contract).</li>
        <li><strong>To keep accounts secure, prevent misuse and protect under-18s and vulnerable users</strong> (legitimate interests and, where applicable, legal obligation).</li>
        <li><strong>To honour self-exclusion and loss limits</strong> you set (contract and legitimate interests).</li>
        <li><strong>To send service emails</strong> such as account confirmation and password resets (contract). We’ll only send marketing if you opt in.</li>
      </ul>
      <h2>Who we share it with</h2>
      <p>Trusted processors that help us run GN BETS, under contract: Supabase (database and authentication), Cloudflare (website hosting and security) and, if paid plans launch, Stripe (payments). Some providers may process data outside the UK; where they do, we rely on UK adequacy regulations or approved safeguards such as the International Data Transfer Addendum. We never sell your data, and we never share it with bookmakers.</p>
      <h2>How long we keep it</h2>
      <p>For as long as your account is open, then up to 12 months after closure, unless we need to keep it longer for legal reasons. Self-exclusion records may be kept for the full exclusion period even if you close your account, to protect you.</p>
      <h2>Your rights</h2>
      <p>You can ask to access, correct, delete or export your data, and object to or restrict some uses. Email <Mail />. We’ll respond within one month. You can also complain to the Information Commissioner’s Office (ico.org.uk).</p>
      <h2>Security</h2>
      <p>Data is encrypted in transit, and access is controlled with row-level security so members can only see their own records.</p>
    </>
  )
}

function Cookies() {
  return (
    <>
      <h1>Cookies and storage</h1>
      <p className="muted">Last updated {UPDATED}</p>
      <p>GN BETS uses only strictly necessary storage in your browser. Under UK law (PECR) this kind of storage doesn’t need consent, but we want you to know what it is.</p>
      <ul>
        <li><strong>Sign-in session</strong> (<code>gnbets-auth</code>): keeps you logged in. Stored in local storage if you tick “Remember me”, or session storage (cleared when you close the tab) if you don’t.</li>
        <li><strong>Remember-me choice</strong> (<code>gnbets.remember</code>, <code>gnbets.rememberDefault</code>): where to keep your session, and your default.</li>
        <li><strong>Security throttle</strong> (<code>gnbets.loginThrottle</code>): counts failed log-in attempts on this device for a short cooldown.</li>
        <li><strong>Notice dismissed</strong> (<code>gnbets.cookieNotice</code>): remembers that you’ve seen the storage notice.</li>
      </ul>
      <p>We don’t use analytics, advertising or social-media cookies. If we ever want to, we’ll ask first.</p>
      <p>You can clear this storage at any time in your browser settings; you’ll simply be signed out.</p>
    </>
  )
}

function RG() {
  return (
    <>
      <h1>Responsible gambling</h1>
      <p className="muted">Last updated {UPDATED}</p>
      <p>GN BETS is built for disciplined, informed decisions, but no analysis removes risk. Losing runs happen even with a genuine edge. Gambling should be entertainment, never a way to make money you need.</p>
      <h2>Some simple rules</h2>
      <ul>
        <li>Only bet with money you can afford to lose. Set a bankroll and stick to it.</li>
        <li>Keep stakes small and consistent. 1–2% of your bankroll per bet is a common guide.</li>
        <li>Never chase losses by increasing stakes.</li>
        <li>Don’t bet when you’re upset, under pressure, or have been drinking.</li>
        <li>Take regular breaks, and balance gambling with other activities.</li>
      </ul>
      <h2>Tools in GN BETS</h2>
      <ul>
        <li><strong>Loss limits:</strong> set daily and weekly limits. When you reach one, you can’t log new bets until it resets.</li>
        <li><strong>Self-exclusion:</strong> take a break for 24 hours, 7 days, 30 days or 6 months. During a break you won’t see any picks, and the break can’t be shortened.</li>
        <li><strong>Bet tracker:</strong> an honest record of your results, including closing-line value.</li>
      </ul>
      <p>You’ll find these on the Bankroll page once you’re signed in.</p>
      <h2>Is gambling becoming a problem?</h2>
      <p>Warning signs include spending more than you planned, borrowing to gamble, hiding it from people close to you, or feeling anxious about it. Free, confidential help is available:</p>
      <ul>
        <li><a href={BEGAMBLEAWARE_URL} target="_blank" rel="noopener noreferrer">BeGambleAware.org</a>: advice and support.</li>
        <li><a href={GAMCARE_URL} target="_blank" rel="noopener noreferrer">GamCare</a>: National Gambling Helpline, 0808 8020 133, 24 hours a day.</li>
        <li><a href={GAMSTOP_URL} target="_blank" rel="noopener noreferrer">GAMSTOP</a>: free self-exclusion from all UK-licensed online gambling sites.</li>
      </ul>
      <h2>Under 18s</h2>
      <p>GN BETS is strictly for adults aged 18 and over. If you think a child is using our service, email <Mail /> and we’ll act on it.</p>
    </>
  )
}

export default function Legal({ doc }: { doc: Doc }) {
  return (
    <div className="pub-wrap" style={{ padding: '44px 0 72px' }}>
      <article className="glass pad-lg prose" style={{ margin: '0 auto' }}>
        <div className="draft">Draft, pending legal review</div>
        {doc === 'terms' ? <Terms /> : doc === 'privacy' ? <Privacy /> : doc === 'cookies' ? <Cookies /> : <RG />}
      </article>
    </div>
  )
}
