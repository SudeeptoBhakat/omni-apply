import { useEffect, useState } from 'react';
import { api } from './api';
import StatusBadge from './StatusBadge';

export default function History({ applicationId, onBack }) {
  const [app, setApp] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api(`/applications/${applicationId}`)
      .then(setApp)
      .catch((e) => setError(e.message));
  }, [applicationId]);

  if (error) return <div className="panel error-msg">{error}</div>;
  if (!app) return <div className="panel">Loading history...</div>;

  return (
    <div className="panel">
      <div className="section-head">
        <div>
          <div className="muted-sm">{app.job?.target?.company || '-'}</div>
          <h2 style={{ margin: '4px 0 8px' }}>{app.job?.title || 'Application'}</h2>
          <StatusBadge status={app.status} title={app.note} />
        </div>
        <button type="button" className="btn" onClick={onBack}>
          Back to dashboard
        </button>
      </div>

      <div className="history-grid">
        <div>
          <h3 style={{ marginTop: 0, fontSize: '15px' }}>Timeline</h3>
          <ul className="timeline">
            {(app.history || []).map((h, i) => (
              <li key={i} className="timeline-item">
                <StatusBadge status={h.status} />
                <span className="muted-sm">
                  {h.at ? new Date(h.at).toLocaleString() : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="history-meta">
          <div className="meta-row">
            <span className="muted-sm">Resume used</span>
            <strong>{app.resume?.title || '-'}</strong>
          </div>
          <div className="meta-row">
            <span className="muted-sm">Job posting</span>
            <a href={app.job?.url} target="_blank" rel="noreferrer">
              {app.job?.url || '-'}
            </a>
          </div>
          {app.note && (
            <div className="meta-row">
              <span className="muted-sm">Note</span>
              <span>{app.note}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
