import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';

const DEMO = [
  ['Admin', 'admin@campus.edu'],
  ['Staff', 'staff@campus.edu'],
  ['Student', 'student@campus.edu'],
];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      await login(email, password);
      navigate(location.state?.from?.pathname || '/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally { setBusy(false); }
  };

  return (
    <main className="auth-page">
      <form className="card auth-card" onSubmit={submit} noValidate>
        <h1>Sign in</h1>
        <p className="muted">Book study rooms and lab computers on campus.</p>
        {error && <div className="alert" role="alert">{error}</div>}
        <label>Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label>Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
        </label>
        <button className="btn primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <p className="small">No account? <Link to="/register">Register</Link></p>
        <details className="small">
          <summary>Demo accounts (password: Password123!)</summary>
          <ul>
            {DEMO.map(([r, e]) => (
              <li key={e}><button type="button" className="link-btn" onClick={() => { setEmail(e); setPassword('Password123!'); }}>{r}: {e}</button></li>
            ))}
          </ul>
        </details>
      </form>
    </main>
  );
}
