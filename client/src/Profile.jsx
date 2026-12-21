import { useEffect, useState } from 'react';
import { api } from './api';

export default function Profile({ user, onUserChange }) {
  const [name, setName] = useState(user.name || '');
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [saveError, setSaveError] = useState('');

  const [resetBusy, setResetBusy] = useState(false);
  const [resetFeedback, setResetFeedback] = useState(null); // { tone: 'success'|'notice', text }
  const [resetError, setResetError] = useState('');

  useEffect(() => {
    setName(user.name || '');
  }, [user.name]);

  const initial = (user.name || user.email || '?').charAt(0).toUpperCase();
  const memberSince = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString()
    : null;

  const saveProfile = async (e) => {
    e.preventDefault();
    setSaveMsg('');
    setSaveError('');
    const trimmed = name.trim();
    if (!trimmed) {
      setSaveError('Name cannot be empty');
      return;
    }
    setSaving(true);
    try {
      const updated = await api('/me', {
        method: 'PUT',
        body: { name: trimmed },
      });
      onUserChange(updated);
      setSaveMsg('Profile updated.');
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const requestPasswordReset = async () => {
    setResetError('');
    setResetFeedback(null);
    setResetBusy(true);
    try {
      const res = await api('/me/forgot-password', { method: 'POST' });
      setResetFeedback({
        tone: res.delivered ? 'success' : 'notice',
        text:
          res.message ||
          `Password reset link sent to ${user.email}.`,
      });
    } catch (err) {
      setResetError(err.message);
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div className="profile-wrap">
      <section className="panel">
        <div className="profile-header">
          <span className="admin-avatar" aria-hidden="true">
            {initial}
          </span>
          <div className="profile-identity">
            <h2 style={{ margin: 0 }}>{user.name}</h2>
            <p className="muted-sm">{user.email}</p>
            <div className="admin-badges">
              <span className={`role-badge ${user.role === 'admin' ? 'admin' : 'user'}`}>
                {user.role === 'admin' ? 'Admin' : 'User'}
              </span>
              {memberSince && (
                <span className="muted-sm">Member since {memberSince}</span>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="panel">
        <h3 className="profile-section-title">Account details</h3>
        <form className="profile-form" onSubmit={saveProfile}>
          {saveError && (
            <p className="error-msg" role="alert">
              {saveError}
            </p>
          )}
          {saveMsg && (
            <p className="status-banner success" role="status">
              {saveMsg}
            </p>
          )}
          <div className="field">
            <label htmlFor="profile-name">Display name</label>
            <input
              id="profile-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
            />
          </div>
          <div className="field">
            <label htmlFor="profile-email">Registered email</label>
            <input
              id="profile-email"
              type="email"
              value={user.email || ''}
              disabled
              readOnly
            />
          </div>
          <div className="profile-actions">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={saving || name.trim() === (user.name || '').trim()}
            >
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </form>
      </section>

      <section className="panel" aria-labelledby="security-heading">
        <h3 id="security-heading" className="profile-section-title">
          Account security
        </h3>
        <div className="profile-security-row">
          <div>
            <div className="row-title">Reset your password</div>
            <p className="muted-sm">
              Forgot your password? Request a password reset link for{' '}
              <strong>{user.email}</strong>. The link expires in 1 hour.
            </p>
          </div>
          <button
            type="button"
            className="btn"
            onClick={requestPasswordReset}
            disabled={resetBusy}
          >
            {resetBusy ? 'Sending...' : 'Forgot Password'}
          </button>
        </div>

        {resetError && (
          <p className="error-msg profile-feedback" role="alert">
            {resetError}
          </p>
        )}
        {resetFeedback && (
          <p
            className={`status-banner ${resetFeedback.tone} profile-feedback`}
            role="status"
          >
            {resetFeedback.text}
          </p>
        )}
      </section>
    </div>
  );
}
