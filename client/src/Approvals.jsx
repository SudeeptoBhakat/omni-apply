import { useState } from 'react';
import { api } from './api';
import CompanyLogo from './CompanyLogo';

export default function Approvals({ rows, onReview, onRefresh, onBack }) {
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const pending = rows.filter((r) => r.status === 'PENDING_APPROVAL');

  const approve = async (id) => {
    setBusyId(id);
    setError('');
    try {
      await api(`/applications/${id}/approve`, { method: 'POST' });
      onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="panel">
      <div className="section-head">
        <div>
          <h2 style={{ margin: 0 }}>To approve ({pending.length})</h2>
          <p className="muted-sm">
            Review tailored resumes before the agent submits them.
          </p>
        </div>
        <button type="button" className="btn" onClick={onBack}>
          All applications
        </button>
      </div>

      {error && (
        <p className="error-msg" role="alert">
          {error}
        </p>
      )}

      <div className="ruled-list">
        {pending.length === 0 ? (
          <p className="muted-sm" style={{ padding: '14px 0' }}>
            No applications waiting for approval.
          </p>
        ) : (
          pending.map((r) => (
            <div key={r._id} className="ruled-row">
              <div className="row-main">
                <CompanyLogo name={r.company} logoUrl={r.logoUrl} />
                <div>
                  <div className="row-title">{r.role}</div>
                  <div className="muted-sm">{r.company}</div>
                </div>
              </div>
              <div className="row-actions">
                <button
                  type="button"
                  className="btn"
                  onClick={() => onReview(r._id)}
                >
                  Review
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busyId === r._id}
                  onClick={() => approve(r._id)}
                >
                  {busyId === r._id ? 'Sending...' : 'Approve'}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
