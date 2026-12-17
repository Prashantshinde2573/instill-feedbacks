import { createContext, Suspense, useContext, useEffect, useRef, useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { useAdminData } from '../../lib/useAdminData';
import type { ResponsesPage, Settings } from '../../lib/types';
import { Logo, Spinner } from '../../components/ui';
import { IconChart, IconExternal, IconGauge, IconInbox, IconLogout, IconMenu, IconOverview, IconRefresh, IconSettings, IconX, IconCalendar } from '../../components/Icons';

const NAV = [
  { to: '/admin', label: 'Overview', icon: IconOverview, end: true },
  { to: '/admin/responses', label: 'Responses', icon: IconInbox },
  { to: '/admin/summary', label: 'Response summary', icon: IconChart },
  { to: '/admin/performance', label: 'Form performance', icon: IconGauge },
  { to: '/admin/settings', label: 'Settings', icon: IconSettings }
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
  const loc = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);
  const settings = useAdminData<Settings>('admin.settings.get', {}, refreshKey);
  const counts = useAdminData<ResponsesPage>('admin.responses', { page: 1, pageSize: 1 }, refreshKey);

  useEffect(() => setDrawerOpen(false), [loc.pathname]);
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
  useEffect(() => {
    if (!drawerOpen) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setDrawerOpen(false); };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [drawerOpen]);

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
        <button className="icon-btn" aria-label="Open menu" onClick={() => setDrawerOpen(true)}><IconMenu size={18} /></button>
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

      {drawerOpen && (
        <div className="nav-drawer-root">
          <div className="nav-drawer-backdrop" onClick={() => setDrawerOpen(false)} />
          <aside className="nav-drawer" aria-label="Admin navigation">
            <div className="nav-drawer-head">
              <Logo inverted size={19} />
              <button className="icon-btn" aria-label="Close menu" onClick={() => setDrawerOpen(false)} autoFocus><IconX size={18} /></button>
            </div>
            <div className="nav-form">
              <span className="nav-form-label">Form</span>
              <span className="nav-form-name">{settings.data?.title || 'Alight Pilot Experience Survey'}</span>
            </div>
            <nav>
              {NAV.map(({ to, label, icon: Icon, end }) => (
                <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                  <Icon size={17} /> <span>{label}</span>
                </NavLink>
              ))}
            </nav>
            <div className="nav-drawer-foot">
              <a className="nav-item" href="/" target="_blank" rel="noreferrer"><IconExternal size={17} /> <span>Open public form</span></a>
              <button className="nav-item" onClick={doLogout}><IconLogout size={17} /> <span>Logout</span></button>
            </div>
          </aside>
        </div>
      )}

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
            <a className="btn btn-primary btn-md" href="/" target="_blank" rel="noreferrer"><IconExternal size={15} /><span>Open form</span></a>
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
