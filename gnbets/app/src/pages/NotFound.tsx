import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <div className="auth-wrap">
      <div className="glass pad-lg calm">
        <div className="kicker">404</div>
        <h1>That page is offside</h1>
        <p className="muted">We couldn’t find what you were looking for.</p>
        <Link to="/" className="btn btn-primary">Back to home</Link>
      </div>
    </div>
  )
}
