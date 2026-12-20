import { useEffect, useState } from 'react';
import { api } from './api';

export default function Login({ onAuth, initialResetToken = '', onResetDone }) {
  const [mode, setMode] = useState(initialResetToken ? 'reset' : 'login'); // 'login' | 'register' | 'forgot' | 'reset'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [resetComplete, setResetComplete] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (initialResetToken) {
      setMode('reset');
      setPassword('');
      setConfirmPassword('');
      setError('');
      setNotice('');
      setResetComplete(false);
    }
  }, [initialResetToken]);

  const switchMode = (nextMode) => {
    setError('');
    setNotice('');
    setResetComplete(false);
    setPassword('');
    setConfirmPassword('');
    if (mode === 'reset' && nextMode !== 'reset' && onResetDone) {
      onResetDone();
    }
    setMode(nextMode);
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (mode === 'forgot') {
      setBusy(true);
      try {
        const data = await api('/auth/forgot-password', {
          method: 'POST',
          body: { email },
        });
        setNotice(
          data.message ||
            'If an account exists for that email, a password reset link has been sent.'
        );
      } catch (err) {
        setError(err.message);
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'reset') {
      if (password !== confirmPassword) {
        setError('Passwords do not match');
        return;
      }
      setBusy(true);
      try {
        const data = await api('/auth/reset-password', {
          method: 'POST',
          body: { token: initialResetToken, password },
        });
        setNotice(
          data.message ||
            'Password updated. You can now sign in with your new password.'
        );
        setPassword('');
        setConfirmPassword('');
        setResetComplete(true);
      } catch (err) {
        setError(err.message);
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    try {
      const isRegister = mode === 'register';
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

  const isRegister = mode === 'register';
  const heading =
    mode === 'register'
      ? 'Create account'
      : mode === 'forgot'
        ? 'Forgot password'
        : mode === 'reset'
          ? 'Reset password'
          : 'Sign in';

  const submitLabel = busy
    ? 'Please wait...'
    : mode === 'register'
      ? 'Create account'
      : mode === 'forgot'
        ? 'Send reset link'
        : mode === 'reset'
          ? 'Update password'
          : 'Sign in';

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
          <h1>{heading}</h1>
          {error && (
            <p className="error-msg" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="status-banner success auth-notice" role="status">
              {notice}
            </p>
          )}

          {mode === 'forgot' && (
            <p className="muted-sm auth-helper">
              Enter your registered email address and we will send you a link to
              reset your password.
            </p>
          )}

          {mode === 'reset' && resetComplete ? (
            <button
              className="btn btn-primary btn-block"
              type="button"
              onClick={() => switchMode('login')}
            >
              Sign in
            </button>
          ) : (
            <>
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

              {mode !== 'reset' && (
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
              )}

              {mode !== 'forgot' && (
                <div className="field">
                  <div className="field-label-row">
                    <label htmlFor="password">
                      {mode === 'reset' ? 'New password' : 'Password'}
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        className="link-btn field-inline-link"
                        onClick={() => switchMode('forgot')}
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <input
                    id="password"
                    type="password"
                    required
                    minLength={isRegister || mode === 'reset' ? 8 : undefined}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="8+ characters"
                  />
                </div>
              )}

              {mode === 'reset' && (
                <div className="field">
                  <label htmlFor="confirm-password">Confirm new password</label>
                  <input
                    id="confirm-password"
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                  />
                </div>
              )}

              <button
                className="btn btn-primary btn-block"
                type="submit"
                disabled={busy}
              >
                {submitLabel}
              </button>
            </>
          )}

          <div className="auth-switch">
            {mode === 'login' && (
              <>
                New here?{' '}
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => switchMode('register')}
                >
                  Create account
                </button>
              </>
            )}
            {mode === 'register' && (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => switchMode('login')}
                >
                  Sign in
                </button>
              </>
            )}
            {(mode === 'forgot' || (mode === 'reset' && !resetComplete)) && (
              <button
                type="button"
                className="link-btn"
                onClick={() => switchMode('login')}
              >
                Back to sign in
              </button>
            )}
          </div>
        </form>
      </main>
    </div>
  );
}
