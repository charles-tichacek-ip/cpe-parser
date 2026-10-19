import { useEffect } from 'react';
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

function Sidebar({ userName }: { userName: string }) {
  return (
    <nav className="sidebar">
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

export default function App() {
  return (
    <AuthGate>
      {user => (
        <BrowserRouter>
          <div className="app-layout">
            <Sidebar userName={user.name} />
            <main className="main-content">
              <Routes>
                <Route path="/" element={<UploadPage />} />
                <Route path="/review" element={<ReviewPage />} />
                <Route path="/records" element={<RecordsPage />} />
                <Route path="/records/:id" element={<DetailPage />} />
                <Route path="/reporting" element={<ReportingPage />} />
              </Routes>
            </main>
          </div>
        </BrowserRouter>
      )}
    </AuthGate>
  );
}
