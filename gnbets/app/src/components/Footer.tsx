import { Link } from 'react-router-dom'
import { BEGAMBLEAWARE_URL } from '../config'

export function Footer({ inApp = false }: { inApp?: boolean }) {
  return (
    <footer className={`footer ${inApp ? 'app-footer' : ''}`}>
      <div className="footer-inner">
        <div className="row1">
          <span className="badge18" aria-label="18 plus only">18+</span>
          <span><strong style={{ color: '#fff' }}>18+ only.</strong> Please gamble responsibly.</span>
          <a href={BEGAMBLEAWARE_URL} target="_blank" rel="noopener noreferrer">BeGambleAware.org</a>
        </div>
        <p className="disc">
          GN BETS provides analysis only. It is not financial or betting advice and does not place bets. Odds and probabilities are estimates; past results do not guarantee future returns. Please gamble responsibly.
        </p>
        <nav className="links" aria-label="Legal">
          <Link to="/terms">Terms</Link>
          <Link to="/privacy">Privacy</Link>
          <Link to="/cookies">Cookies</Link>
          <Link to="/responsible-gambling">Responsible gambling</Link>
        </nav>
        <p className="tiny">© {new Date().getFullYear()} NSKO Solutions, a trading name of KMG Global Ltd.</p>
      </div>
    </footer>
  )
}
