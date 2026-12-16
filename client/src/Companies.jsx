import { useEffect, useState } from 'react';
import { api } from './api';
import CompanyLogo from './CompanyLogo';

const MODES = [
  { id: 'off', label: 'Off' },
  { id: 'manual', label: 'Manual' },
  { id: 'autonomous', label: 'Auto' },
];

export default function Companies({ user, onUserChange }) {
  const [targets, setTargets] = useState([]);
  const [company, setCompany] = useState('');
  const [careersUrl, setCareersUrl] = useState('');
  const [recruiterEmail, setRecruiterEmail] = useState('');
  const [error, setError] = useState('');
  const [scanningId, setScanningId] = useState(null);
  const [scanMsg, setScanMsg] = useState('');

  const load = () => api('/targets').then(setTargets).catch((e) => setError(e.message));

  useEffect(() => {
    load();
  }, []);

  const setMode = async (mode) => {
    setError('');
    try {
      const updated = await api('/me', {
        method: 'PUT',
        body: { autoApplyMode: mode },
      });
      onUserChange(updated);
    } catch (err) {
      setError(err.message);
    }
  };

  const addTarget = async (e) => {
    e.preventDefault();
    setError('');
    setScanMsg('');
    try {
      const created = await api('/targets', {
        method: 'POST',
        body: { company, careersUrl, recruiterEmail },
      });
      setTargets((prev) => [created, ...prev]);
      setCompany('');
      setCareersUrl('');
      setRecruiterEmail('');
    } catch (err) {
      setError(err.message);
    }
  };

  const removeTarget = async (id) => {
    setError('');
    try {
      await api(`/targets/${id}`, { method: 'DELETE' });
      setTargets((prev) => prev.filter((t) => t._id !== id));
    } catch (err) {
      setError(err.message);
    }
  };

  const scanNow = async (t) => {
    setError('');
    setScanMsg('');
    setScanningId(t._id);
    try {
      const res = await api(`/targets/${t._id}/scan`, { method: 'POST' });
      setScanMsg(`Scanned ${t.company}: ${res.found} new job(s) found.`);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setScanningId(null);
    }
  };

  return (
    <div className="panel">
      <div className="section-head">
        <h2 style={{ margin: 0 }}>Companies</h2>
        <div className="agent-switch" role="group" aria-label="Agent mode">
          <span className="muted-sm">Agent</span>
          <div className="segmented">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`seg-btn ${user.autoApplyMode === m.id ? 'on' : ''}`}
                onClick={() => setMode(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <p className="error-msg" role="alert">
          {error}
        </p>
      )}
      {scanMsg && <p className="info-msg">{scanMsg}</p>}

      <form className="add-target-form" onSubmit={addTarget}>
        <div className="field">
          <label htmlFor="t-company">Company</label>
          <input
            id="t-company"
            required
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="Northwind Software"
          />
        </div>
        <div className="field">
          <label htmlFor="t-url">Careers page</label>
          <input
            id="t-url"
            required
            value={careersUrl}
            onChange={(e) => setCareersUrl(e.target.value)}
            placeholder="https://example.com/careers"
          />
        </div>
        <div className="field">
          <label htmlFor="t-email">Recruiter email (optional)</label>
          <input
            id="t-email"
            type="email"
            value={recruiterEmail}
            onChange={(e) => setRecruiterEmail(e.target.value)}
            placeholder="careers@example.com"
          />
        </div>
        <button type="submit" className="btn btn-primary">
          Add
        </button>
      </form>

      <div className="ruled-list">
        {targets.length === 0 ? (
          <p className="muted-sm" style={{ padding: '16px 0' }}>
            No target companies added yet.
          </p>
        ) : (
          targets.map((t) => (
            <div key={t._id} className="ruled-row">
              <div className="row-main">
                <CompanyLogo name={t.company} logoUrl={t.logoUrl} />
                <div>
                  <div className="row-title">{t.company}</div>
                  <div className="muted-sm">
                    {t.careersUrl}
                    {t.recruiterEmail ? ` · ${t.recruiterEmail}` : ''}
                  </div>
                </div>
              </div>
              <div className="row-actions">
                <span className="muted-sm">
                  {t.lastScanAt
                    ? `Scanned ${new Date(t.lastScanAt).toLocaleString()}`
                    : 'Not scanned yet'}
                </span>
                <button
                  type="button"
                  className="btn"
                  disabled={scanningId === t._id}
                  onClick={() => scanNow(t)}
                >
                  {scanningId === t._id ? 'Scanning...' : 'Scan now'}
                </button>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => removeTarget(t._id)}
                >
                  Remove
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
