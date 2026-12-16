import { useEffect, useState } from 'react';
import { api } from './api';
import Preview from './Preview';
import StatusBadge from './StatusBadge';

export default function TailorReview({ applicationId, onBack, onDone }) {
  const [app, setApp] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const data = await api(`/applications/${applicationId}`);
      setApp(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [applicationId]);

  const runTailor = async () => {
    setBusy(true);
    setError('');
    try {
      await api(`/applications/${applicationId}/tailor`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const approveAndApply = async () => {
    setBusy(true);
    setError('');
    try {
      await api(`/applications/${applicationId}/approve`, { method: 'POST' });
      if (onDone) onDone();
      else await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="panel">Loading tailoring review...</div>;
  if (!app) return <div className="panel">Application not found.</div>;

  const matched = app.coverage?.matched || [];
  const missing = app.coverage?.missing || [];
  const totalKw = matched.length + missing.length;

  return (
    <div className="builder">
      <section className="panel">
        <div className="muted-sm">{app.job?.target?.company || '-'}</div>
        <h2 style={{ margin: '4px 0 8px' }}>{app.job?.title || 'Job'}</h2>
        <div style={{ marginBottom: '16px' }}>
          <StatusBadge status={app.status} title={app.note} />
          {app.note && (
            <span className="muted-sm" style={{ marginLeft: '10px' }}>
              {app.note}
            </span>
          )}
        </div>

        {error && (
          <p className="error-msg" role="alert">
            {error}
          </p>
        )}

        {app.status === 'DISCOVERED' && (
          <div style={{ marginBottom: '18px' }}>
            <p className="muted-sm" style={{ marginBottom: '10px' }}>
              This job has not been tailored yet. Generate a tailored copy from your base resume without adding new facts.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={runTailor}
            >
              {busy ? 'Tailoring...' : 'Tailor resume'}
            </button>
          </div>
        )}

        {totalKw > 0 && (
          <div className="review-block">
            <div className="review-heading">
              {matched.length} of {totalKw} keywords matched
            </div>
            <div className="kw-list kw-matched">
              {matched.map((k) => (
                <span key={k} className="kw-chip">
                  {k}
                </span>
              ))}
            </div>

            {missing.length > 0 && (
              <div style={{ marginTop: '14px' }}>
                <div className="muted-sm" style={{ marginBottom: '6px' }}>
                  Not on your resume, so not added
                </div>
                <div className="kw-list kw-missing">
                  {missing.map((k) => (
                    <span key={k} className="kw-chip">
                      {k}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {(app.changes || []).length > 0 && (
          <div className="review-block">
            <div className="review-heading">Changes</div>
            <ul className="changes-list">
              {app.changes.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="form-footer-btns" style={{ marginTop: '20px' }}>
          {['PENDING_APPROVAL', 'TAILORED'].includes(app.status) && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={approveAndApply}
            >
              {busy ? 'Submitting...' : 'Approve and apply'}
            </button>
          )}
          <button type="button" className="btn" onClick={onBack}>
            {['PENDING_APPROVAL', 'TAILORED'].includes(app.status) ? 'Skip' : 'Back'}
          </button>
        </div>
      </section>

      <section className="preview-col">
        {app.resume ? (
          <Preview data={app.resume} />
        ) : (
          <div className="panel" style={{ width: '100%' }}>
            <p className="muted-sm">No tailored resume generated yet.</p>
          </div>
        )}
      </section>
    </div>
  );
}
