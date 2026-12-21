import { useEffect, useState } from 'react';
import { api } from './api';
import Login from './Login';
import ResumeBuilder from './ResumeBuilder';
import Companies from './Companies';
import Jobs from './Jobs';
import Dashboard from './Dashboard';
import TailorReview from './TailorReview';
import Approvals from './Approvals';
import History from './History';
import AdminPanel from './AdminPanel';
import Profile from './Profile';

const BASE_TABS = [
  { id: 'resume', label: 'Resume' },
  { id: 'companies', label: 'Companies' },
  { id: 'jobs', label: 'Jobs' },
  { id: 'applications', label: 'Applications' },
  { id: 'profile', label: 'Profile' },
];

function getResetTokenFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return params.get('resetToken') || '';
}

function clearResetTokenFromUrl() {
  const url = new URL(window.location.href);
  if (url.searchParams.has('resetToken')) {
    url.searchParams.delete('resetToken');
    const search = url.searchParams.toString();
    window.history.replaceState({}, '', `${url.pathname}${search ? `?${search}` : ''}${url.hash}`);
  }
}

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [tab, setTab] = useState('resume');
  const [subView, setSubView] = useState(null); // { type: 'review'|'history'|'approvals', id?, rows? }
  const [resetToken, setResetToken] = useState(() => getResetTokenFromUrl());

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      setChecking(false);
      return;
    }
    api('/me')
      .then(setUser)
      .catch(() => localStorage.removeItem('token'))
      .finally(() => setChecking(false));
  }, []);

  const signOut = () => {
    localStorage.removeItem('token');
    setUser(null);
    setTab('resume');
    setSubView(null);
  };

  if (checking) {
    return <div className="page">Loading...</div>;
  }

  if (resetToken) {
    return (
      <Login
        initialResetToken={resetToken}
        onResetDone={() => {
          clearResetTokenFromUrl();
          setResetToken('');
        }}
        onAuth={(nextUser) => {
          clearResetTokenFromUrl();
          setResetToken('');
          setUser(nextUser);
          setTab('resume');
          setSubView(null);
        }}
      />
    );
  }

  if (!user) {
    return (
      <Login
        onAuth={(nextUser) => {
          setUser(nextUser);
          setTab('resume');
          setSubView(null);
        }}
      />
    );
  }

  const isAdmin = user.role === 'admin';
  const tabs = isAdmin
    ? [...BASE_TABS, { id: 'admin', label: 'Admin' }]
    : BASE_TABS;
  const initial = (user.name || user.email || '?').charAt(0).toUpperCase();

  const openReview = (id) => {
    setTab('applications');
    setSubView({ type: 'review', id });
  };

  const openHistory = (id) => {
    setTab('applications');
    setSubView({ type: 'history', id });
  };

  const openApprovals = (rows) => {
    setTab('applications');
    setSubView({ type: 'approvals', rows });
  };

  const refreshApprovals = async () => {
    const rows = await api('/applications');
    setSubView({ type: 'approvals', rows });
  };

  return (
    <div>
      <header className="topbar">
        <div className="topbar-left">
          <span className="brand">OmniApply</span>
          <nav className="nav-links" aria-label="Main navigation">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`nav-link ${tab === t.id ? 'active' : ''}`}
                onClick={() => {
                  setTab(t.id);
                  setSubView(null);
                }}
              >
                {t.label}
              </button>
            ))}
          </nav>
        </div>
        <div className="topbar-right">
          <button
            type="button"
            className={`avatar-pill ${tab === 'profile' ? 'active' : ''}`}
            title={`${user.email} — Profile`}
            aria-label="Open profile"
            onClick={() => {
              setTab('profile');
              setSubView(null);
            }}
          >
            {initial}
          </button>
          <button type="button" className="btn" onClick={signOut}>
            Sign out
          </button>
        </div>
      </header>

      <main className="page">
        {tab === 'resume' && <ResumeBuilder />}
        {tab === 'companies' && (
          <Companies user={user} onUserChange={setUser} />
        )}
        {tab === 'jobs' && <Jobs onReview={openReview} />}
        {tab === 'applications' && subView?.type === 'review' && (
          <TailorReview
            applicationId={subView.id}
            onBack={() => setSubView(null)}
            onDone={() => setSubView(null)}
          />
        )}
        {tab === 'applications' && subView?.type === 'history' && (
          <History
            applicationId={subView.id}
            onBack={() => setSubView(null)}
          />
        )}
        {tab === 'applications' && subView?.type === 'approvals' && (
          <Approvals
            rows={subView.rows || []}
            onReview={openReview}
            onRefresh={refreshApprovals}
            onBack={() => setSubView(null)}
          />
        )}
        {tab === 'applications' && !subView && (
          <Dashboard
            onReview={openReview}
            onHistory={openHistory}
            onOpenApprovals={openApprovals}
          />
        )}
        {tab === 'profile' && <Profile user={user} onUserChange={setUser} />}
        {tab === 'admin' && isAdmin && <AdminPanel />}
      </main>
    </div>
  );
}
