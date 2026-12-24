import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  Boxes,
  ChartNoAxesCombined,
  CheckCheck,
  Container,
  Database,
  GitBranch,
  Layers3,
  LogOut,
  Menu,
  Settings,
  X,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatRelativeTime, getInitials } from '../utils/format';

const ROUTE_META = {
  '/': { label: 'Overview', group: 'Platform' },
  '/projects': { label: 'Projects', group: 'Platform' },
  '/pipelines': { label: 'Pipelines', group: 'Platform' },
  '/deployments': { label: 'Deployments', group: 'Platform' },
  '/analytics': { label: 'Analytics', group: 'Platform' },
  '/activity': { label: 'Activity', group: 'Workspace' },
  '/settings': { label: 'Settings', group: 'Workspace' },
};

const NAV_GROUPS = [
  {
    title: 'Platform',
    items: [
      { label: 'Overview', to: '/', icon: ChartNoAxesCombined, end: true },
      { label: 'Projects', to: '/projects', icon: Layers3 },
      { label: 'Pipelines', to: '/pipelines', icon: GitBranch, showRunningBadge: true },
      { label: 'Deployments', to: '/deployments', icon: Container },
      { label: 'Analytics', to: '/analytics', icon: BarChart3 },
    ],
  },
  {
    title: 'Workspace',
    items: [
      { label: 'Activity', to: '/activity', icon: Activity },
      { label: 'Settings', to: '/settings', icon: Settings },
    ],
  },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [apiStatus, setApiStatus] = useState('checking'); // checking | online | offline
  const [activePipelines, setActivePipelines] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [lastSeenAt, setLastSeenAt] = useState(() => {
    try {
      return Number(localStorage.getItem('deployflow_notif_seen') || 0);
    } catch {
      return 0;
    }
  });
  const notifRef = useRef(null);

  const meta = ROUTE_META[location.pathname] || { label: 'Overview', group: 'Platform' };
  const isLightMonitoring = location.pathname === '/deployments';

  useEffect(() => {
    let cancelled = false;
    api
      .get('/health')
      .then((res) => {
        if (!cancelled) {
          setApiStatus(res.data?.database === 'connected' ? 'online' : 'offline');
        }
      })
      .catch(() => {
        if (!cancelled) setApiStatus('offline');
      });
    return () => {
      cancelled = true;
    };
  }, [location.pathname]);

  useEffect(() => {
    let cancelled = false;
    api
      .get('/dashboard/stats')
      .then((res) => {
        if (!cancelled) {
          const runningCount = Number(res.data?.pipelines?.running || 0);
          setActivePipelines(runningCount);
          setNotifications(Array.isArray(res.data?.recentActivity) ? res.data.recentActivity : []);
        }
      })
      .catch(() => {
        // Leave badge hidden if stats cannot be fetched
      });
    return () => {
      cancelled = true;
    };
  }, [location.pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  useEffect(() => {
    if (!notifOpen) return;
    const onPointerDown = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [notifOpen]);

  const unreadCount = notifications.filter((n) => {
    const t = new Date(n.created_at).getTime();
    return Number.isFinite(t) && t > lastSeenAt;
  }).length;

  function markNotificationsRead() {
    const now = Date.now();
    setLastSeenAt(now);
    try {
      localStorage.setItem('deployflow_notif_seen', String(now));
    } catch {
      // ignore storage errors
    }
  }

  function handleLogout() {
    logout();
    toast.info('You have been signed out.');
    navigate('/login');
  }

  return (
    <div className={`app-shell ${isLightMonitoring ? 'theme-light' : 'theme-dark'}`}>
      <aside
        id="app-sidebar"
        className={`sidebar ${drawerOpen ? 'sidebar-open' : ''}`}
        aria-label="Primary navigation"
      >
        <div className="sidebar-brand">
          <div className="brand-mark" aria-hidden="true">
            <Boxes size={20} />
          </div>
          <div className="brand-copy">
            <strong>DeployFlow</strong>
            <small>CONTROL CENTER</small>
          </div>
          <button
            type="button"
            className="mobile-close-btn"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close navigation menu"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <nav className="sidebar-nav-scroll">
          {NAV_GROUPS.map((group) => (
            <div className="nav-group" key={group.title}>
              <div className="nav-group-label">{group.title}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                    onClick={() => setDrawerOpen(false)}
                  >
                    <Icon size={17} aria-hidden="true" />
                    <span>{item.label}</span>
                    {item.showRunningBadge && activePipelines > 0 && (
                      <span
                        className="nav-count-badge"
                        title={`${activePipelines} running or queued`}
                      >
                        {activePipelines}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="env-status-card">
            <Database
              size={16}
              className={`env-status-icon ${apiStatus === 'offline' ? 'offline' : ''}`}
              aria-hidden="true"
            />
            <div className="env-status-copy">
              <strong>Local Workspace</strong>
              <small>
                {apiStatus === 'online'
                  ? 'MySQL connected via API'
                  : apiStatus === 'offline'
                    ? 'API or database offline'
                    : 'Checking API health…'}
              </small>
            </div>
          </div>

          <div className="sidebar-user">
            <div className="avatar avatar-dark" aria-hidden="true">
              {getInitials(user?.name)}
            </div>
            <div className="sidebar-user-meta">
              <strong>{user?.name || 'User'}</strong>
              <small>{user?.role || 'developer'}</small>
            </div>
          </div>

          <button type="button" className="nav-logout" onClick={handleLogout}>
            <LogOut size={15} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {drawerOpen && (
        <button
          type="button"
          className="sidebar-scrim"
          aria-label="Close navigation menu"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              aria-controls="app-sidebar"
            >
              <Menu size={19} aria-hidden="true" />
            </button>

            <nav className="breadcrumb" aria-label="Breadcrumb">
              <Link to="/" className="breadcrumb-root">
                {meta.group}
              </Link>
              <span className="breadcrumb-sep" aria-hidden="true">
                /
              </span>
              <span className="breadcrumb-current" aria-current="page">
                {meta.label}
              </span>
            </nav>
          </div>

          <div className="topbar-right">
            <span
              className={`api-pill ${apiStatus}`}
              title={
                apiStatus === 'online'
                  ? 'Express API and MySQL database are reachable'
                  : apiStatus === 'offline'
                    ? 'Could not reach API health endpoint'
                    : 'Checking API connectivity'
              }
            >
              <span className="api-dot" aria-hidden="true" />
              <span className="api-pill-label">
                {apiStatus === 'online'
                  ? 'API Connected'
                  : apiStatus === 'offline'
                    ? 'API Unreachable'
                    : 'Connecting…'}
              </span>
            </span>

            <div className="notif-wrap" ref={notifRef}>
              <button
                type="button"
                className="notif-btn"
                aria-label="Notifications"
                aria-expanded={notifOpen}
                onClick={() => setNotifOpen((prev) => !prev)}
              >
                <Bell size={17} aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="notif-badge">{unreadCount > 9 ? '9+' : unreadCount}</span>
                )}
              </button>

              {notifOpen && (
                <div className="notif-popover" role="dialog" aria-label="Recent notifications">
                  <div className="notif-head">
                    <strong>Recent Events</strong>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        className="notif-mark-btn"
                        onClick={markNotificationsRead}
                      >
                        <CheckCheck size={13} aria-hidden="true" />
                        <span>Mark read</span>
                      </button>
                    )}
                  </div>
                  <div className="notif-list">
                    {!notifications.length ? (
                      <p className="notif-empty">No recent events recorded yet.</p>
                    ) : (
                      notifications.map((item, idx) => (
                        <div className="notif-item" key={`${item.created_at}-${idx}`}>
                          <div className="notif-item-title">{item.action}</div>
                          {item.details && <div className="notif-item-desc">{item.details}</div>}
                          <div className="notif-item-time">
                            {formatRelativeTime(item.created_at)}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="notif-foot">
                    <Link to="/activity" onClick={() => setNotifOpen(false)}>
                      View full activity log
                    </Link>
                  </div>
                </div>
              )}
            </div>

            <Link to="/settings" className="topbar-user" title="Account settings">
              <div className="avatar" aria-hidden="true">
                {getInitials(user?.name)}
              </div>
              <div className="topbar-user-meta">
                <strong>{user?.name || 'User'}</strong>
                <small>{user?.role || 'developer'}</small>
              </div>
            </Link>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
