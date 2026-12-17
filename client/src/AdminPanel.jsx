import { useEffect, useState } from 'react';
import { api } from './api';
import Preview from './Preview';
import StatusBadge from './StatusBadge';
import CompanyLogo from './CompanyLogo';

const VIEWS = [
  { id: 'overview', label: 'Overview' },
  { id: 'users', label: 'Users' },
  { id: 'activity', label: 'Activity log' },
];

const ACTIVITY_TYPES = [
  { id: '', label: 'All activity types' },
  { id: 'auth', label: 'Authentication' },
  { id: 'profile', label: 'Profile' },
  { id: 'resume', label: 'Resume' },
  { id: 'target', label: 'Targets' },
  { id: 'job', label: 'Jobs' },
  { id: 'application', label: 'Applications' },
  { id: 'agent', label: 'Agent' },
];

const MODE_LABELS = { off: 'Off', manual: 'Manual', autonomous: 'Auto' };

const STATUS_ORDER = [
  'DISCOVERED',
  'TAILORED',
  'PENDING_APPROVAL',
  'APPLIED',
  'NEEDS_REVIEW',
  'FAILED',
];

const fmtDate = (value) => {
  if (!value) return '—';
  return new Date(value).toLocaleString();
};

const metaText = (meta) => {
  if (!meta || typeof meta !== 'object') return '';
  return Object.entries(meta)
    .filter(([, value]) => value !== '' && value !== null && value !== undefined)
    .map(
      ([key, value]) =>
        `${key}: ${typeof value === 'object' ? JSON.stringify(value) : value}`
    )
    .join(' · ');
};

function StatCard({ label, value, hint }) {
  return (
    <div className="admin-stat-card">
      <span className="muted-sm">{label}</span>
      <strong>{value ?? 0}</strong>
      {hint && <span className="muted-sm">{hint}</span>}
    </div>
  );
}

function Pager({ page, pages, onPage }) {
  if (!pages || pages <= 1) return null;
  return (
    <div className="admin-pager">
      <button
        type="button"
        className="btn"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      >
        Previous
      </button>
      <span className="muted-sm">
        Page {page} of {pages}
      </span>
      <button
        type="button"
        className="btn"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
      >
        Next
      </button>
    </div>
  );
}

function ActivityItem({ item, onInspect, showUser = true, showMeta = true }) {
  const meta = metaText(item.meta);
  return (
    <li className="activity-item">
      <span className={`type-chip type-${item.type}`}>{item.type}</span>
      <div className="activity-body">
        <div className="activity-summary">{item.summary}</div>
        <div className="activity-sub">
          {showUser && item.user && (
            <>
              {onInspect ? (
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => onInspect(item.user._id)}
                >
                  {item.user.name} · {item.user.email}
                </button>
              ) : (
                <span>
                  {item.user.name} · {item.user.email}
                </span>
              )}
              <span className="muted-sm"> · </span>
            </>
          )}
          <span className="muted-sm">{fmtDate(item.createdAt)}</span>
          {item.ip && <span className="muted-sm"> · IP {item.ip}</span>}
        </div>
        {showMeta && meta && <div className="activity-meta">{meta}</div>}
      </div>
    </li>
  );
}

function AdminOverview({ onInspect, onViewActivity, onViewUsers }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api('/admin/overview')
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, []);

  if (error) return <div className="panel error-msg">{error}</div>;
  if (!data) return <div className="panel">Loading admin overview...</div>;

  const { stats, statusBreakdown, recentActivity, recentUsers } = data;
  const statusMap = new Map(statusBreakdown.map((row) => [row.status, row.count]));

  return (
    <>
      <div className="admin-stat-grid">
        <StatCard
          label="Total users"
          value={stats.users}
          hint={`${stats.activeUsers} active · ${stats.admins} admin`}
        />
        <StatCard label="Resumes" value={stats.resumes} hint="Base and tailored" />
        <StatCard label="Target companies" value={stats.targets} />
        <StatCard label="Tracked jobs" value={stats.jobs} />
        <StatCard label="Applications" value={stats.applications} />
        <StatCard label="Applied" value={stats.applied} hint="Submitted successfully" />
        <StatCard label="Pending approval" value={stats.pendingApprovals} />
        <StatCard label="Activity events" value={stats.activities} />
      </div>

      <div className="admin-grid-2">
        <section className="panel">
          <div className="section-head">
            <div>
              <h3 style={{ margin: 0 }}>Recent activity</h3>
              <p className="muted-sm">Latest actions across all user accounts.</p>
            </div>
            <button type="button" className="btn" onClick={onViewActivity}>
              View all
            </button>
          </div>
          {recentActivity.length === 0 ? (
            <p className="admin-empty">No user activity has been recorded yet.</p>
          ) : (
            <ul className="activity-list">
              {recentActivity.map((item) => (
                <ActivityItem
                  key={item._id}
                  item={item}
                  onInspect={onInspect}
                />
              ))}
            </ul>
          )}
        </section>

        <div className="admin-side-stack">
          <section className="panel">
            <div className="section-head">
              <h3 style={{ margin: 0 }}>Application status</h3>
            </div>
            <div className="status-breakdown">
              {STATUS_ORDER.map((status) => (
                <div className="status-breakdown-row" key={status}>
                  <StatusBadge status={status} />
                  <strong>{statusMap.get(status) || 0}</strong>
                </div>
              ))}
            </div>
          </section>

          <section className="panel">
            <div className="section-head">
              <div>
                <h3 style={{ margin: 0 }}>Newest users</h3>
                <p className="muted-sm">Recently registered accounts.</p>
              </div>
              <button type="button" className="btn" onClick={onViewUsers}>
                All users
              </button>
            </div>
            {recentUsers.length === 0 ? (
              <p className="admin-empty">No users yet.</p>
            ) : (
              <div className="ruled-list">
                {recentUsers.map((user) => (
                  <div className="ruled-row" key={user._id}>
                    <div className="row-main">
                      <span className="avatar-pill">
                        {(user.name || user.email || '?').charAt(0).toUpperCase()}
                      </span>
                      <div>
                        <div className="row-title">{user.name}</div>
                        <div className="muted-sm">{user.email}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => onInspect(user._id)}
                    >
                      Inspect
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

function AdminUsers({ onInspect }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [appliedQ, setAppliedQ] = useState('');
  const [mode, setMode] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ page: String(page), limit: '20' });
    if (appliedQ) params.set('q', appliedQ);
    if (mode) params.set('mode', mode);
    api(`/admin/users?${params.toString()}`)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [appliedQ, mode, page]);

  const submit = (e) => {
    e.preventDefault();
    setPage(1);
    setAppliedQ(q.trim());
  };

  return (
    <section className="panel">
      <div className="section-head">
        <div>
          <h3 style={{ margin: 0 }}>Users</h3>
          <p className="muted-sm">
            {data ? `${data.total} account(s)` : 'Loading accounts...'}
          </p>
        </div>
      </div>

      <form className="admin-filter-bar" onSubmit={submit}>
        <input
          aria-label="Search users by name or email"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name or email"
        />
        <select
          aria-label="Filter by agent mode"
          value={mode}
          onChange={(e) => {
            setMode(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All modes</option>
          <option value="off">Off</option>
          <option value="manual">Manual</option>
          <option value="autonomous">Auto</option>
        </select>
        <button type="submit" className="btn btn-primary">
          Search
        </button>
        {(appliedQ || mode) && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              setQ('');
              setAppliedQ('');
              setMode('');
              setPage(1);
            }}
          >
            Reset
          </button>
        )}
      </form>

      {error && (
        <p className="error-msg" role="alert">
          {error}
        </p>
      )}

      {loading && !data ? (
        <p className="admin-empty">Loading users...</p>
      ) : !data || data.items.length === 0 ? (
        <p className="admin-empty">No users match these filters.</p>
      ) : (
        <>
          <div className="table-wrap">
            <table className="app-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>Mode</th>
                  <th>Resumes</th>
                  <th>Targets</th>
                  <th>Apps</th>
                  <th>Applied</th>
                  <th>Last active</th>
                  <th>Joined</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((user) => (
                  <tr key={user._id}>
                    <td>
                      <div className="row-main">
                        <span className="avatar-pill">
                          {(user.name || user.email || '?')
                            .charAt(0)
                            .toUpperCase()}
                        </span>
                        <div>
                          <div className="row-title">{user.name}</div>
                          <div className="muted-sm">{user.email}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className={`role-badge ${user.role}`}>{user.role}</span>
                    </td>
                    <td>{MODE_LABELS[user.autoApplyMode] || user.autoApplyMode}</td>
                    <td>{user.stats.resumes}</td>
                    <td>{user.stats.targets}</td>
                    <td>{user.stats.applications}</td>
                    <td>{user.stats.applied}</td>
                    <td className="muted-sm">
                      {user.stats.lastActiveAt
                        ? fmtDate(user.stats.lastActiveAt)
                        : '—'}
                    </td>
                    <td className="muted-sm">{fmtDate(user.createdAt)}</td>
                    <td className="table-actions">
                      <button
                        type="button"
                        className="btn"
                        onClick={() => onInspect(user._id)}
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="admin-table-foot">
            <span className="muted-sm">
              {data.total} total · page {data.page} of {data.pages}
            </span>
            <Pager page={data.page} pages={data.pages} onPage={setPage} />
          </div>
        </>
      )}
    </section>
  );
}

function AdminActivity({ onInspect }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [type, setType] = useState('');
  const [q, setQ] = useState('');
  const [applied, setApplied] = useState({ type: '', q: '' });
  const [page, setPage] = useState(1);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ page: String(page), limit: '25' });
    if (applied.type) params.set('type', applied.type);
    if (applied.q) params.set('q', applied.q);
    api(`/admin/activities?${params.toString()}`)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applied, page]);

  const submit = (e) => {
    e.preventDefault();
    setPage(1);
    setApplied({ type, q: q.trim() });
  };

  const reset = () => {
    setType('');
    setQ('');
    setApplied({ type: '', q: '' });
    setPage(1);
  };

  return (
    <section className="panel">
      <div className="section-head">
        <div>
          <h3 style={{ margin: 0 }}>Activity log</h3>
          <p className="muted-sm">
            {data ? `${data.total} recorded event(s)` : 'Loading activity...'}
          </p>
        </div>
      </div>

      <form className="admin-filter-bar" onSubmit={submit}>
        <select
          aria-label="Filter activity type"
          value={type}
          onChange={(e) => setType(e.target.value)}
        >
          {ACTIVITY_TYPES.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
        <input
          aria-label="Search activity"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search summary, action, or user"
        />
        <button type="submit" className="btn btn-primary">
          Filter
        </button>
        {(applied.type || applied.q) && (
          <button type="button" className="btn" onClick={reset}>
            Reset
          </button>
        )}
      </form>

      {error && (
        <p className="error-msg" role="alert">
          {error}
        </p>
      )}

      {loading && !data ? (
        <p className="admin-empty">Loading activity...</p>
      ) : !data || data.items.length === 0 ? (
        <p className="admin-empty">No activity events match these filters.</p>
      ) : (
        <>
          <ul className="activity-list">
            {data.items.map((item) => (
              <ActivityItem
                key={item._id}
                item={item}
                onInspect={onInspect}
              />
            ))}
          </ul>
          <div className="admin-table-foot">
            <span className="muted-sm">
              {data.total} total · page {data.page} of {data.pages}
            </span>
            <Pager page={data.page} pages={data.pages} onPage={setPage} />
          </div>
        </>
      )}
    </section>
  );
}

function AdminUserDetail({ userId, onBack }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [subTab, setSubTab] = useState('activity');
  const [selectedResumeId, setSelectedResumeId] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setData(null);
    setSubTab('activity');
    setSelectedResumeId(null);
    api(`/admin/users/${userId}`)
      .then((result) => {
        if (!active) return;
        setData(result);
        if (result.resumes?.[0]) {
          setSelectedResumeId(String(result.resumes[0]._id));
        }
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  if (error) {
    return (
      <div className="panel">
        <button type="button" className="btn" onClick={onBack}>
          ← Back
        </button>
        <p className="error-msg" style={{ marginTop: '16px' }}>
          {error}
        </p>
      </div>
    );
  }
  if (loading || !data) {
    return <div className="panel">Loading user details...</div>;
  }

  const { user, stats, resumes, targets, applications, activities } = data;
  const selectedResume =
    resumes.find((resume) => String(resume._id) === selectedResumeId) ||
    resumes[0];

  const subTabs = [
    { id: 'activity', label: `Activity (${stats.activities})` },
    { id: 'resumes', label: `Resumes (${stats.resumes})` },
    { id: 'targets', label: `Targets (${stats.targets})` },
    { id: 'applications', label: `Applications (${stats.applications})` },
  ];

  return (
    <div className="admin-detail-wrap">
      <section className="panel admin-user-header">
        <div className="admin-user-title">
          <button type="button" className="btn" onClick={onBack}>
            ← Back
          </button>
          <span className="admin-avatar">
            {(user.name || user.email || '?').charAt(0).toUpperCase()}
          </span>
          <div>
            <h2 style={{ margin: '0 0 2px' }}>{user.name}</h2>
            <div className="muted-sm">{user.email}</div>
            <div className="admin-badges">
              <span className={`role-badge ${user.role}`}>{user.role}</span>
              <span className="mode-chip">
                Mode: {MODE_LABELS[user.autoApplyMode] || user.autoApplyMode}
              </span>
              <span className="muted-sm">Joined {fmtDate(user.createdAt)}</span>
              <span className="muted-sm">User ID {user._id}</span>
            </div>
          </div>
        </div>
      </section>

      <div className="admin-stat-grid admin-stat-grid-small">
        <StatCard label="Resumes" value={stats.resumes} hint={`${stats.baseResumes} base`} />
        <StatCard label="Targets" value={stats.targets} />
        <StatCard label="Applications" value={stats.applications} />
        <StatCard label="Applied" value={stats.applied} />
        <StatCard label="Pending approval" value={stats.pending} />
        <StatCard label="Activity events" value={stats.activities} />
      </div>

      <div className="panel">
        <ul className="steps admin-detail-tabs">
          {subTabs.map((tab) => (
            <li key={tab.id}>
              <button
                type="button"
                className={`step-btn ${subTab === tab.id ? 'on' : ''}`}
                onClick={() => setSubTab(tab.id)}
              >
                {tab.label}
              </button>
            </li>
          ))}
        </ul>

        {subTab === 'activity' && (
          <div style={{ marginTop: '18px' }}>
            {activities.length === 0 ? (
              <p className="admin-empty">No activity recorded for this user yet.</p>
            ) : (
              <>
                <ul className="activity-list">
                  {activities.map((item) => (
                    <ActivityItem
                      key={item._id}
                      item={item}
                      showUser={false}
                    />
                  ))}
                </ul>
                {stats.activities > activities.length && (
                  <p className="muted-sm" style={{ marginTop: '12px' }}>
                    Showing the latest {activities.length} of {stats.activities} events.
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {subTab === 'resumes' && (
          <div style={{ marginTop: '18px' }}>
            {resumes.length === 0 ? (
              <p className="admin-empty">This user has not created any resumes.</p>
            ) : (
              <div className="admin-resume-layout">
                <div className="admin-resume-list">
                  {resumes.map((resume) => (
                    <button
                      type="button"
                      key={resume._id}
                      className={`admin-resume-card ${
                        String(resume._id) === String(selectedResume?._id) ? 'on' : ''
                      }`}
                      onClick={() => setSelectedResumeId(String(resume._id))}
                    >
                      <span className="row-title">
                        {resume.title || 'Untitled resume'}
                      </span>
                      <span className="admin-resume-tags">
                        <span className="mode-chip">
                          {resume.isBase ? 'Base' : 'Tailored'}
                        </span>
                        <span className="muted-sm">{resume.template}</span>
                      </span>
                      <span className="muted-sm">
                        Updated {fmtDate(resume.updatedAt)}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="admin-resume-preview">
                  {selectedResume && <Preview data={selectedResume} />}
                </div>
              </div>
            )}
          </div>
        )}

        {subTab === 'targets' && (
          <div style={{ marginTop: '18px' }}>
            {targets.length === 0 ? (
              <p className="admin-empty">This user has not added any target companies.</p>
            ) : (
              <div className="table-wrap">
                <table className="app-table">
                  <thead>
                    <tr>
                      <th>Company</th>
                      <th>Careers URL</th>
                      <th>Recruiter email</th>
                      <th>Keywords</th>
                      <th>Last scan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {targets.map((target) => (
                      <tr key={target._id}>
                        <td>
                          <div className="row-main">
                            <CompanyLogo
                              name={target.company}
                              logoUrl={target.logoUrl}
                            />
                            <span>{target.company}</span>
                          </div>
                        </td>
                        <td>
                          <a
                            href={target.careersUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {target.careersUrl}
                          </a>
                        </td>
                        <td className="muted-sm">{target.recruiterEmail || '—'}</td>
                        <td className="muted-sm">
                          {(target.keywords || []).join(', ') || '—'}
                        </td>
                        <td className="muted-sm">{fmtDate(target.lastScanAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {subTab === 'applications' && (
          <div style={{ marginTop: '18px' }}>
            {applications.length === 0 ? (
              <p className="admin-empty">This user has no applications yet.</p>
            ) : (
              <div className="admin-app-list">
                {applications.map((application) => {
                  const job = application.job;
                  const target = job?.target;
                  return (
                    <details className="admin-app-card" key={application._id}>
                      <summary>
                        <div className="row-main">
                          <CompanyLogo
                            name={target?.company || '?'}
                            logoUrl={target?.logoUrl}
                          />
                          <div>
                            <div className="row-title">
                              {job?.title || 'Untitled role'}
                            </div>
                            <div className="muted-sm">
                              {target?.company || 'Unknown company'} ·{' '}
                              {application.resume?.title || 'No resume attached'}
                            </div>
                          </div>
                        </div>
                        <div className="admin-app-summary-right">
                          <StatusBadge
                            status={application.status}
                            title={application.note}
                          />
                          <span className="muted-sm">
                            {fmtDate(application.updatedAt)}
                          </span>
                        </div>
                      </summary>
                      <div className="admin-app-body">
                        {application.note && (
                          <p className="error-msg">Note: {application.note}</p>
                        )}
                        <div className="admin-meta-grid">
                          <div className="meta-row">
                            <span className="muted-sm">Job posting</span>
                            {job?.url ? (
                              <a href={job.url} target="_blank" rel="noreferrer">
                                {job.url}
                              </a>
                            ) : (
                              <span>—</span>
                            )}
                          </div>
                          <div className="meta-row">
                            <span className="muted-sm">Resume used</span>
                            <span>{application.resume?.title || '—'}</span>
                          </div>
                          <div className="meta-row">
                            <span className="muted-sm">Recruiter email</span>
                            <span>
                              {job?.recruiterEmail ||
                                target?.recruiterEmail ||
                                '—'}
                            </span>
                          </div>
                          <div className="meta-row">
                            <span className="muted-sm">Updated</span>
                            <span>{fmtDate(application.updatedAt)}</span>
                          </div>
                        </div>

                        {(application.keywords || []).length > 0 && (
                          <div className="review-block">
                            <div className="review-heading">Keywords</div>
                            <div className="kw-list kw-matched">
                              {application.keywords.map((keyword, index) => (
                                <span
                                  className="kw-chip"
                                  key={`${keyword}-${index}`}
                                >
                                  {keyword}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {(application.changes || []).length > 0 && (
                          <div className="review-block">
                            <div className="review-heading">Changes</div>
                            <ul className="changes-list">
                              {application.changes.map((change, index) => (
                                <li key={index}>{change}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {(application.history || []).length > 0 && (
                          <div className="review-block">
                            <div className="review-heading">Status timeline</div>
                            <ul className="timeline">
                              {application.history.map((entry, index) => (
                                <li className="timeline-item" key={index}>
                                  <StatusBadge status={entry.status} />
                                  <span className="muted-sm">
                                    {fmtDate(entry.at)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {job?.description && (
                          <details className="admin-job-desc">
                            <summary>Job description</summary>
                            <p>{job.description}</p>
                          </details>
                        )}
                      </div>
                    </details>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function AdminPanel() {
  const [view, setView] = useState('overview');
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [backView, setBackView] = useState('users');

  const inspectUser = (id, from = view) => {
    setBackView(from === 'user' ? 'users' : from);
    setSelectedUserId(id);
    setView('user');
  };

  const switchView = (next) => {
    setSelectedUserId(null);
    setView(next);
  };

  return (
    <div className="admin-wrap">
      <div className="panel admin-head">
        <div>
          <span className="admin-kicker">Administration</span>
          <h2 style={{ margin: '2px 0 4px' }}>Activity center</h2>
          <p className="muted-sm" style={{ margin: 0 }}>
            Monitor every account and inspect user resumes, targets, applications,
            and recent activity.
          </p>
        </div>
        {view !== 'user' && (
          <div className="segmented" role="tablist" aria-label="Admin sections">
            {VIEWS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={view === item.id}
                className={`seg-btn ${view === item.id ? 'on' : ''}`}
                onClick={() => switchView(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {view === 'overview' && (
        <AdminOverview
          onInspect={(id) => inspectUser(id, 'overview')}
          onViewActivity={() => switchView('activity')}
          onViewUsers={() => switchView('users')}
        />
      )}
      {view === 'users' && (
        <AdminUsers onInspect={(id) => inspectUser(id, 'users')} />
      )}
      {view === 'activity' && (
        <AdminActivity onInspect={(id) => inspectUser(id, 'activity')} />
      )}
      {view === 'user' && selectedUserId && (
        <AdminUserDetail
          userId={selectedUserId}
          onBack={() => {
            setSelectedUserId(null);
            setView(backView);
          }}
        />
      )}
    </div>
  );
}
