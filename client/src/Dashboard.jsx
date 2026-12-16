import { useEffect, useState } from 'react';
import { api } from './api';
import CompanyLogo from './CompanyLogo';
import StatusBadge from './StatusBadge';

const FILTERS = [
  { id: 'ALL', label: 'All' },
  { id: 'PENDING_APPROVAL', label: 'To approve' },
  { id: 'APPLIED', label: 'Applied' },
  { id: 'NEEDS_REVIEW', label: 'Needs review' },
  { id: 'FAILED', label: 'Failed' },
  { id: 'DISCOVERED', label: 'Found' },
];

export default function Dashboard({ onReview, onHistory, onOpenApprovals }) {
  const [rows, setRows] = useState([]);
  const [filter, setFilter] = useState('ALL');
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const load = () =>
    api('/applications').then(setRows).catch((e) => setError(e.message));

  useEffect(() => {
    load();
  }, []);

  const approve = async (id) => {
    setBusyId(id);
    setError('');
    try {
      await api(`/applications/${id}/approve`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const count = (status) =>
    status === 'ALL' ? rows.length : rows.filter((r) => r.status === status).length;

  const shown = filter === 'ALL' ? rows : rows.filter((r) => r.status === filter);
  const pendingCount = count('PENDING_APPROVAL');

  return (
    <div className="panel">
      <div className="section-head">
        <h2 style={{ margin: 0 }}>Applications</h2>
        <div className="row-actions">
          {pendingCount > 0 && (
            <button
              type="button"
              className="btn"
              onClick={() => onOpenApprovals(rows)}
            >
              Approval queue ({pendingCount})
            </button>
          )}
          <select
            aria-label="Filter applications by status"
            className="select-compact"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            {FILTERS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label} ({count(f.id)})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="stats-bar">
        {FILTERS.slice(0, 5).map((f) => (
          <button
            key={f.id}
            type="button"
            className={`stat-pill ${filter === f.id ? 'on' : ''}`}
            onClick={() => setFilter(f.id)}
          >
            <span>{f.label}</span>
            <strong>{count(f.id)}</strong>
          </button>
        ))}
      </div>

      {error && (
        <p className="error-msg" role="alert">
          {error}
        </p>
      )}

      <div className="table-wrap">
        <table className="app-table">
          <thead>
            <tr>
              <th>Company</th>
              <th>Role</th>
              <th>Resume used</th>
              <th>Status</th>
              <th>Updated</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr>
                <td colSpan={6} className="muted-sm" style={{ padding: '16px 0' }}>
                  No applications match this filter.
                </td>
              </tr>
            ) : (
              shown.map((r) => (
                <tr key={r._id}>
                  <td>
                    <div className="row-main">
                      <CompanyLogo name={r.company} logoUrl={r.logoUrl} />
                      <span>{r.company}</span>
                    </div>
                  </td>
                  <td>{r.role}</td>
                  <td className="muted-sm">{r.resumeTitle}</td>
                  <td>
                    <StatusBadge status={r.status} title={r.note} />
                  </td>
                  <td className="muted-sm">
                    {new Date(r.updatedAt).toLocaleDateString()}
                  </td>
                  <td className="table-actions">
                    {r.status === 'DISCOVERED' && (
                      <button
                        type="button"
                        className="btn"
                        onClick={() => onReview(r._id)}
                      >
                        Tailor
                      </button>
                    )}
                    {r.status === 'PENDING_APPROVAL' && (
                      <>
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
                      </>
                    )}
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => onHistory(r._id)}
                    >
                      History
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
