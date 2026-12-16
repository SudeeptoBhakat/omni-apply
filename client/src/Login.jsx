import { useState } from 'react';
import { api } from './api';

export default function Login({ onAuth }) {
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const path = isRegister ? '/auth/register' : '/auth/login';
      const body = isRegister ? { name, email, password } : { email, password };
      const data = await api(path, { method: 'POST', body });
      localStorage.setItem('token', data.token);
      onAuth(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-shell">
      <aside className="auth-side">
        <div className="auth-brand">OmniApply</div>
        <p className="auth-tagline">
          One profile.
          <br />
          Every application.
        </p>
      </aside>
      <main className="auth-main">
        <form className="auth-card" onSubmit={submit}>
          <h1>{isRegister ? 'Create account' : 'Sign in'}</h1>
          {error && (
            <p className="error-msg" role="alert">
              {error}
            </p>
          )}
          {isRegister && (
            <div className="field">
              <label htmlFor="name">Name</label>
              <input
                id="name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Asha Roy"
              />
            </div>
          )}
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="asha@example.com"
            />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              required
              minLength={isRegister ? 8 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="8+ characters"
            />
          </div>
          <button
            className="btn btn-primary btn-block"
            type="submit"
            disabled={busy}
          >
            {busy ? 'Please wait...' : isRegister ? 'Create account' : 'Sign in'}
          </button>
          <div className="auth-switch">
            {isRegister ? 'Already have an account? ' : 'New here? '}
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                setError('');
                setIsRegister(!isRegister);
              }}
            >
              {isRegister ? 'Sign in' : 'Create account'}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
