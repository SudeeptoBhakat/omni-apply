import { useEffect, useState } from 'react';
import { api } from './api';
import CompanyLogo from './CompanyLogo';
import StatusBadge from './StatusBadge';

export default function Jobs({ onReview }) {
  const [jobs, setJobs] = useState([]);
  const [query, setQuery] = useState('React');
  const [portalJobs, setPortalJobs] = useState([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const loadJobs = () => api('/jobs').then(setJobs).catch((e) => setError(e.message));

  useEffect(() => {
    loadJobs();
  }, []);

  const searchPortals = async (e) => {
    if (e) e.preventDefault();
    setError('');
    setInfo('');
    setSearching(true);
    try {
      const results = await api(`/jobs/portals?q=${encodeURIComponent(query)}`);
      setPortalJobs(results);
      if (results.length === 0) setInfo('No matching jobs found on public portals.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSearching(false);
    }
  };

  const trackPortalJob = async (job) => {
    setError('');
    try {
      await api('/jobs/import', { method: 'POST', body: job });
      setInfo(`Tracked "${job.title}" at ${job.company}.`);
      loadJobs();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="panel">
        <div className="section-head">
          <h2 style={{ margin: 0 }}>Jobs</h2>
          <span className="muted-sm">{jobs.length} discovered</span>
        </div>

        {error && (
          <p className="error-msg" role="alert">
            {error}
          </p>
        )}
        {info && <p className="info-msg">{info}</p>}

        <div className="ruled-list">
          {jobs.length === 0 ? (
            <p className="muted-sm" style={{ padding: '14px 0' }}>
              No jobs discovered yet. Add a company or search public portals below.
            </p>
          ) : (
            jobs.map((j) => (
              <div key={j._id} className="ruled-row">
                <div className="row-main">
                  <CompanyLogo name={j.company} logoUrl={j.logoUrl} />
                  <div>
                    <div className="row-title">
                      <a href={j.url} target="_blank" rel="noreferrer">
                        {j.title}
                      </a>
                    </div>
                    <div className="muted-sm">
                      {j.company}
                      {j.recruiterEmail ? ` · ${j.recruiterEmail}` : ''}
                    </div>
                  </div>
                </div>
                <div className="row-actions">
                  <span className="muted-sm">
                    {j.foundAt ? new Date(j.foundAt).toLocaleDateString() : ''}
                  </span>
                  <StatusBadge status={j.status} />
                  {j.applicationId && onReview && (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => onReview(j.applicationId)}
                    >
                      {j.status === 'DISCOVERED' ? 'Tailor' : 'Review'}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="panel">
        <div className="section-head">
          <div>
            <h3 style={{ margin: 0 }}>Discover from public job portals</h3>
            <p className="muted-sm">
              Search live openings from Remotive and Arbeitnow.
            </p>
          </div>
        </div>

        <form className="portal-search-form" onSubmit={searchPortals}>
          <input
            aria-label="Search job portals"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Role or skill (e.g. React, Node.js, Python)"
          />
          <button type="submit" className="btn btn-primary" disabled={searching}>
            {searching ? 'Searching...' : 'Search portals'}
          </button>
        </form>

        {portalJobs.length > 0 && (
          <div className="ruled-list">
            {portalJobs.map((pj, idx) => (
              <div key={`${pj.url}-${idx}`} className="ruled-row">
                <div className="row-main">
                  <CompanyLogo name={pj.company} logoUrl={pj.logoUrl} />
                  <div>
                    <div className="row-title">
                      <a href={pj.url} target="_blank" rel="noreferrer">
                        {pj.title}
                      </a>
                    </div>
                    <div className="muted-sm">
                      {pj.company}
                      {pj.location ? ` · ${pj.location}` : ''} · {pj.source}
                    </div>
                  </div>
                </div>
                <div className="row-actions">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => trackPortalJob(pj)}
                  >
                    Track job
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
