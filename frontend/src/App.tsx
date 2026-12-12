import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, NavLink } from 'react-router-dom';
import { configureAuth, useUser, loginUrl, accountUrl } from '@ipcharles/auth-client/react';
import './index.css';

configureAuth({ authUrl: import.meta.env.VITE_AUTH_URL }); // public URL, not a secret

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: 'var(--bg)', color: 'var(--text-2)' }}>
      {children}
    </div>
  );
}

function AuthGate({ children }: { children: (user: { name: string }) => React.ReactNode }) {
  const { user, loading, error } = useUser();

  useEffect(() => {
    if (!loading && !error && !user) location.assign(loginUrl());
  }, [loading, error, user]);

  if (error) return <Centered>Could not reach the sign-in service. Try again shortly.</Centered>;
  if (loading || !user) return <Centered>Signing in…</Centered>;
  return <>{children(user)}</>;
}

import UploadPage from './pages/Upload';
import ReviewPage from './pages/Review';
import RecordsPage from './pages/Records';
import ReportingPage from './pages/Reporting';
import DetailPage from './pages/Detail';
import AddManualPage from './pages/AddManual';

function Sidebar({ userName, onHide }: { userName: string; onHide: () => void }) {
  return (
    <nav className="sidebar">
      <button className="sidebar-toggle in-sidebar" onClick={onHide} title="Hide sidebar" aria-label="Hide sidebar">«</button>
      <div className="sidebar-logo">
        <div className="sidebar-logo-mark">CPE Parser</div>
        <div className="sidebar-logo-name">Certificate Log</div>
        <div className="sidebar-logo-tagline">Parse · Process · Prioritize</div>
      </div>
      <NavLink to="/" end className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
        <span className="nav-icon">⬆</span> Upload
      </NavLink>
      <NavLink to="/review" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
        <span className="nav-icon">◎</span> Review
      </NavLink>
      <NavLink to="/records" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
        <span className="nav-icon">▤</span> Records
      </NavLink>
      <NavLink to="/add" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
        <span className="nav-icon">＋</span> Add Manually
      </NavLink>
      <NavLink to="/reporting" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
        <span className="nav-icon">◈</span> Reporting
      </NavLink>
      <div style={{ marginTop: 'auto', padding: '16px 20px 0', borderTop: '1px solid var(--border)', fontSize: 12, color: 'var(--text-2)' }}>
        <div>{userName}</div>
        <a href={accountUrl()} className="link-btn" style={{ fontSize: 12 }}>Account / sign out</a>
      </div>
    </nav>
  );
}

const SIDEBAR_KEY = 'cpe-sidebar-hidden';

function useSidebarHidden(): [boolean, (hidden: boolean) => void] {
  const [hidden, setHidden] = useState(() => {
    try { return localStorage.getItem(SIDEBAR_KEY) === '1'; } catch { return false; }
  });
  const set = (v: boolean) => {
    setHidden(v);
    try { localStorage.setItem(SIDEBAR_KEY, v ? '1' : '0'); } catch { /* storage unavailable: just don't persist */ }
  };
  return [hidden, set];
}

export default function App() {
  const [sidebarHidden, setSidebarHidden] = useSidebarHidden();
  return (
    <AuthGate>
      {user => (
        <BrowserRouter>
          <div className="app-layout">
            {sidebarHidden
              ? <button className="sidebar-toggle floating" onClick={() => setSidebarHidden(false)} title="Show sidebar" aria-label="Show sidebar">☰</button>
              : <Sidebar userName={user.name} onHide={() => setSidebarHidden(true)} />}
            <main className="main-content">
              <Routes>
                <Route path="/" element={<UploadPage />} />
                <Route path="/review" element={<ReviewPage />} />
                <Route path="/records" element={<RecordsPage />} />
                <Route path="/records/:id" element={<DetailPage />} />
                <Route path="/add" element={<AddManualPage />} />
                <Route path="/reporting" element={<ReportingPage />} />
              </Routes>
            </main>
          </div>
        </BrowserRouter>
      )}
    </AuthGate>
  );
}
