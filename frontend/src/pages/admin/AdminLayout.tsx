import { createContext, Suspense, useContext, useEffect, useRef, useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { useAdminData } from '../../lib/useAdminData';
import type { ResponsesPage, Settings } from '../../lib/types';
import { Logo, Spinner } from '../../components/ui';
import { IconCalendar, IconInbox, IconLogout, IconRefresh, IconSettings } from '../../components/Icons';

const NAV = [
  { to: '/admin', label: 'Overview', end: true },
  { to: '/admin/responses', label: 'Responses' },
  { to: '/admin/summary', label: 'Response summary' },
  { to: '/admin/performance', label: 'Form performance' },
  { to: '/admin/settings', label: 'Settings' }
];

/** A shared counter: bumping it makes every page refetch fresh data from the sheet. */
const RefreshContext = createContext(0);
export const useRefreshKey = () => useContext(RefreshContext);

export function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { session, checking } = useAuth();
  const loc = useLocation();
  if (checking) return <div className="full-center"><Spinner /></div>;
  if (!session) return <Navigate to="/admin/login" replace state={{ from: loc.pathname }} />;
  return <>{children}</>;
}

export default function AdminLayout() {
  const { session, logout, invalidate } = useAuth();
  const nav = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);
  const settings = useAdminData<Settings>('admin.settings.get', {}, refreshKey);
  const counts = useAdminData<ResponsesPage>('admin.responses', { page: 1, pageSize: 1 }, refreshKey);

  // Preload every tab's code so switching tabs is instant and never blanks the page.
  useEffect(() => {
    void import('./OverviewPage'); void import('./ResponsesPage'); void import('./SummaryPage');
    void import('./PerformancePage'); void import('./SettingsPage');
  }, []);
  useEffect(() => {
    if (!menuOpen) return;
    const h = (e: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('mousedown', h);
    document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, [menuOpen]);

  const email = session?.email || '';
  const display = email.split('@')[0].split(/[._-]/).filter(Boolean).map((p) => p[0].toUpperCase() + p.slice(1)).join(' ') || 'Admin';
  const initials = display.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
  const doLogout = async () => { await logout(); nav('/admin/login', { replace: true }); };
  const refresh = () => { invalidate(); setRefreshKey((k) => k + 1); };
  const active = settings.data ? settings.data.status === 'active' : true;
  const total = counts.data?.totalAll;

  return (
    <div className="admin">
      <header className="topbar">
        <Logo inverted size={19} />
        <div className="topbar-actions">
          <div className="profile" ref={menuRef}>
            <button className="profile-btn" onClick={() => setMenuOpen(!menuOpen)} aria-haspopup="menu" aria-expanded={menuOpen} aria-label="Account menu">
              <span className="avatar">{initials}</span>
              <span className="profile-name">{display}</span>
            </button>
            {menuOpen && (
              <div className="menu" role="menu">
                <div className="menu-head"><span className="muted small">Signed in as</span><strong>{email}</strong></div>
                <button role="menuitem" onClick={() => { setMenuOpen(false); nav('/admin/settings'); }}><IconSettings size={15} /> Settings</button>
                <button role="menuitem" onClick={doLogout}><IconLogout size={15} /> Log out</button>
              </div>
            )}
          </div>
        </div>
      </header>

      <section className="admin-hero">
        <div className="container hero-row">
          <div>
            <h1>{settings.data?.title || 'Alight Pilot Experience Survey'}</h1>
            <div className="hero-meta">
              <span><IconCalendar size={15} /> Instill pilot · Alight</span>
              <span><IconInbox size={15} /> {total == null ? '—' : total} responses</span>
              <span><span className={`status-dot ${active ? '' : 'off'}`} /> {active ? 'Accepting responses' : 'Closed'}</span>
            </div>
          </div>
          <div className="hero-actions">
            <button className="icon-btn boxed" onClick={refresh} title="Fetch the latest data from Google Sheets" aria-label="Refresh"><IconRefresh size={16} /></button>
          </div>
        </div>
      </section>

      <nav className="tabs-band" aria-label="Sections">
        <div className="container tabs">
          {NAV.map(({ to, label, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}>
              {label}{to === '/admin/responses' && total != null && <span className="tab-count">[{total}]</span>}
            </NavLink>
          ))}
        </div>
      </nav>

      <main className="admin-content container">
        <RefreshContext.Provider value={refreshKey}>
          <Suspense fallback={<div className="full-center" style={{ minHeight: 240 }}><Spinner /></div>}>
            <Outlet />
          </Suspense>
        </RefreshContext.Provider>
      </main>
    </div>
  );
}
