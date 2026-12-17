import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { Logo, Spinner } from '../../components/ui';
import { IconChart, IconChevronRight, IconExternal, IconGauge, IconInbox, IconLogout, IconMenu, IconOverview, IconRefresh, IconSettings, IconX } from '../../components/Icons';

const NAV = [
  { to: '/admin', label: 'Overview', icon: IconOverview, end: true },
  { to: '/admin/responses', label: 'Responses', icon: IconInbox },
  { to: '/admin/summary', label: 'Response Summary', icon: IconChart },
  { to: '/admin/performance', label: 'Form Performance', icon: IconGauge },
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
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMobileOpen(false), [loc.pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const h = (e: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [menuOpen]);

  const current = NAV.find((n) => (n.end ? loc.pathname === n.to : loc.pathname.startsWith(n.to)))?.label || 'Overview';
  const initials = (session?.email || 'A').split('@')[0].split(/[._-]/).map((p) => p[0]).join('').slice(0, 2).toUpperCase();
  const doLogout = async () => { await logout(); nav('/admin/login', { replace: true }); };
  const refresh = () => { invalidate(); setRefreshKey((k) => k + 1); };

  return (
    <div className={`admin ${mobileOpen ? 'nav-open' : ''}`}>
      <aside className="sidebar" aria-label="Admin navigation">
        <div className="sidebar-head">
          <Logo inverted />
          <button className="icon-btn sidebar-close" aria-label="Close menu" onClick={() => setMobileOpen(false)}><IconX size={18} /></button>
        </div>
        <div className="sidebar-form">
          <span className="sidebar-form-label">Form</span>
          <span className="sidebar-form-name">Alight Pilot Experience Survey</span>
        </div>
        <nav>
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <Icon size={17} /> <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <a className="nav-item" href="/" target="_blank" rel="noreferrer"><IconExternal size={17} /> <span>Open public form</span></a>
          <button className="nav-item" onClick={doLogout}><IconLogout size={17} /> <span>Logout</span></button>
        </div>
      </aside>
      <div className="sidebar-scrim" onClick={() => setMobileOpen(false)} />

      <div className="admin-main">
        <header className="topbar">
          <button className="icon-btn menu-btn" aria-label="Open menu" onClick={() => setMobileOpen(true)}><IconMenu size={18} /></button>
          <div className="crumbs">
            <span className="crumb-muted">Instill</span><IconChevronRight size={14} />
            <span className="crumb-muted hide-sm">Alight Pilot Experience Survey</span><IconChevronRight size={14} className="hide-sm" />
            <span className="crumb-current">{current}</span>
          </div>
          <div className="topbar-actions">
            <button className="btn btn-secondary btn-sm" onClick={refresh} title="Fetch the latest data from Google Sheets"><IconRefresh size={15} /><span className="hide-sm">Refresh</span></button>
            <div className="profile" ref={menuRef}>
              <button className="avatar" onClick={() => setMenuOpen(!menuOpen)} aria-haspopup="menu" aria-expanded={menuOpen} aria-label="Account menu">{initials}</button>
              {menuOpen && (
                <div className="menu" role="menu">
                  <div className="menu-head"><span className="muted small">Signed in as</span><strong>{session?.email}</strong></div>
                  <button role="menuitem" onClick={() => { setMenuOpen(false); nav('/admin/settings'); }}><IconSettings size={15} /> Settings</button>
                  <button role="menuitem" onClick={doLogout}><IconLogout size={15} /> Log out</button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="admin-content">
          <RefreshContext.Provider value={refreshKey}>
            <Outlet />
          </RefreshContext.Provider>
        </main>
      </div>
    </div>
  );
}
