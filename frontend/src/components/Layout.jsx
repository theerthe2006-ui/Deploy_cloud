import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  BookOpen,
  Boxes,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Database,
  HelpCircle,
  KeyRound,
  Laptop,
  Layers3,
  LayoutGrid,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  ALL_NAV_ITEMS,
  NAV_SECTIONS,
  WORKSPACE_INFO,
  resolveBreadcrumbs,
} from '../config/navigation';
import { formatRelativeTime, getInitials } from '../utils/format';

export default function Layout() {
  const { user, isAdmin, logout } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('deployflow_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [collapsedSections, setCollapsedSections] = useState({});

  const [apiStatus, setApiStatus] = useState('checking'); // checking | online | offline
  const [workspaceName, setWorkspaceName] = useState(WORKSPACE_INFO.workspace);
  const [activeEnv, setActiveEnv] = useState(WORKSPACE_INFO.environment);
  const [activePipelines, setActivePipelines] = useState(0);
  const [alertCount, setAlertCount] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [lastSeenAt, setLastSeenAt] = useState(() => {
    try {
      return Number(localStorage.getItem('deployflow_notif_seen') || 0);
    } catch {
      return 0;
    }
  });

  // Popover states
  const [openMenu, setOpenMenu] = useState(null); // 'services' | 'notif' | 'help' | 'profile' | null
  const [serviceFilter, setServiceFilter] = useState('');

  // Global search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchCatalog, setSearchCatalog] = useState({ projects: [], loaded: false });

  const headerRef = useRef(null);
  const searchInputRef = useRef(null);

  const visibleSections = useMemo(() => {
    return NAV_SECTIONS.map((section) => ({
      ...section,
      items: section.items.filter(
        (item) => !item.roles || item.roles.includes(user?.role || 'developer')
      ),
    })).filter((s) => s.items.length > 0);
  }, [user?.role]);

  const visibleNavItems = useMemo(
    () =>
      ALL_NAV_ITEMS.filter(
        (item) => !item.roles || item.roles.includes(user?.role || 'developer')
      ),
    [user?.role]
  );

  const breadcrumbs = useMemo(
    () => resolveBreadcrumbs(location.pathname),
    [location.pathname]
  );

  // Health & badges refresh
  useEffect(() => {
    let cancelled = false;
    api
      .get('/health')
      .then((res) => {
        if (!cancelled) {
          setApiStatus(res.data?.database === 'connected' ? 'online' : 'offline');
          if (res.data?.workspace) setWorkspaceName(res.data.workspace);
          if (res.data?.environment) {
            const env = String(res.data.environment);
            setActiveEnv(env.charAt(0).toUpperCase() + env.slice(1));
          }
        }
      })
      .catch(() => {
        if (!cancelled) setApiStatus('offline');
      });

    api
      .get('/dashboard/stats')
      .then((res) => {
        if (!cancelled) {
          const p = res.data?.pipelines || {};
          const d = res.data?.deployments || {};
          const pr = res.data?.projects || {};
          setActivePipelines(Number(p.running || 0));
          setAlertCount(
            Number(d.failed || 0) + Number(p.failed || 0) + Number(pr.paused || 0)
          );
          setNotifications(
            Array.isArray(res.data?.recentActivity) ? res.data.recentActivity : []
          );
        }
      })
      .catch(() => {
        // Keep previous counts on transient errors
      });

    return () => {
      cancelled = true;
    };
  }, [location.pathname]);

  // Refresh project catalog for global search when user opens search
  useEffect(() => {
    if (!searchFocused) return;
    let cancelled = false;
    api
      .get('/projects', { params: { limit: 30, sort: 'name', order: 'asc' } })
      .then((res) => {
        if (!cancelled) {
          setSearchCatalog({ projects: res.data?.items || [], loaded: true });
        }
      })
      .catch(() => {
        if (!cancelled) setSearchCatalog({ projects: [], loaded: true });
      });
    return () => {
      cancelled = true;
    };
  }, [searchFocused]);

  // Close menus & handle Ctrl+K / Escape
  useEffect(() => {
    const onPointerDown = (e) => {
      if (headerRef.current && !headerRef.current.contains(e.target)) {
        setOpenMenu(null);
        setSearchFocused(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setSearchFocused(false);
        setDrawerOpen(false);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpenMenu(null);
        searchInputRef.current?.focus();
        setSearchFocused(true);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Close mobile drawer on route change
  useEffect(() => {
    setDrawerOpen(false);
    setOpenMenu(null);
    setSearchFocused(false);
  }, [location.pathname]);

  function toggleSidebarCollapse() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('deployflow_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // ignore storage error
      }
      return next;
    });
  }

  function toggleSection(id) {
    setCollapsedSections((prev) => ({ ...prev, [id]: !prev[id] }));
  }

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
    setOpenMenu(null);
    logout();
    toast.info('You have been signed out.');
    navigate('/login');
  }

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchedServices = visibleNavItems
      .filter(
        (item) =>
          !q ||
          item.label.toLowerCase().includes(q) ||
          item.section.toLowerCase().includes(q) ||
          (item.description || '').toLowerCase().includes(q)
      )
      .slice(0, q ? 6 : 5);

    const matchedProjects = searchCatalog.projects
      .filter(
        (p) =>
          !q ||
          String(p.name || '').toLowerCase().includes(q) ||
          String(p.environment || '').toLowerCase().includes(q) ||
          String(p.repository_url || '').toLowerCase().includes(q)
      )
      .slice(0, 5);

    return { services: matchedServices, projects: matchedProjects };
  }, [searchQuery, visibleNavItems, searchCatalog.projects]);

  const filteredMegaSections = useMemo(() => {
    const q = serviceFilter.trim().toLowerCase();
    return visibleSections
      .map((section) => ({
        ...section,
        items: section.items.filter(
          (item) =>
            !q ||
            item.label.toLowerCase().includes(q) ||
            section.title.toLowerCase().includes(q)
        ),
      }))
      .filter((s) => s.items.length > 0);
  }, [visibleSections, serviceFilter]);

  return (
    <div
      className={`console-shell theme-dark ${
        sidebarCollapsed ? 'sidebar-is-collapsed' : ''
      }`}
    >
      {/* GLOBAL CONSOLE HEADER */}
      <header className="console-header" ref={headerRef}>
        <div className="console-header-left">
          <button
            type="button"
            className="header-icon-btn mobile-only"
            onClick={() => setDrawerOpen((v) => !v)}
            aria-label="Toggle navigation sidebar"
            aria-expanded={drawerOpen}
          >
            <Menu size={18} aria-hidden="true" />
          </button>

          <Link to="/" className="console-brand" title="DeployFlow Control Center">
            <span className="brand-mark brand-mark-sm" aria-hidden="true">
              <Boxes size={17} />
            </span>
            <span className="console-brand-text">
              <strong>DeployFlow</strong>
              <small>CONTROL CENTER</small>
            </span>
          </Link>

          <div className="header-divider desktop-only" aria-hidden="true" />

          {/* Services Mega-Menu Launcher */}
          <div className="header-popover-wrap">
            <button
              type="button"
              className={`header-nav-btn ${openMenu === 'services' ? 'open' : ''}`}
              aria-expanded={openMenu === 'services'}
              onClick={() => {
                setServiceFilter('');
                setOpenMenu(openMenu === 'services' ? null : 'services');
              }}
            >
              <LayoutGrid size={15} aria-hidden="true" />
              <span className="hide-xs">Services</span>
              <ChevronDown size={13} className="hide-xs" aria-hidden="true" />
            </button>

            {openMenu === 'services' && (
              <div className="console-popover services-mega" role="dialog" aria-label="Services directory">
                <div className="mega-head">
                  <strong>All DeployFlow Services</strong>
                  <div className="mega-search">
                    <Search size={13} aria-hidden="true" />
                    <input
                      type="search"
                      value={serviceFilter}
                      onChange={(e) => setServiceFilter(e.target.value)}
                      placeholder="Filter services…"
                      aria-label="Filter services"
                      autoFocus
                    />
                  </div>
                </div>
                <div className="mega-grid">
                  {filteredMegaSections.map((section) => (
                    <div className="mega-col" key={section.id}>
                      <div className="mega-col-title">{section.title}</div>
                      {section.items.map((item) => {
                        const Icon = item.icon;
                        return (
                          <Link
                            key={item.to}
                            to={item.to}
                            className="mega-item"
                            onClick={() => setOpenMenu(null)}
                          >
                            <Icon size={14} aria-hidden="true" />
                            <span>{item.label}</span>
                            {item.badge && (
                              <span className="nav-tag-planned">{item.badge}</span>
                            )}
                          </Link>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Global Search Bar */}
          <div className="global-search-wrap">
            <div className={`global-search ${searchFocused ? 'focused' : ''}`}>
              <Search size={14} aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onFocus={() => {
                  setOpenMenu(null);
                  setSearchFocused(true);
                }}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search services, projects… (Ctrl+K)"
                aria-label="Global console search"
              />
              {searchQuery && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                >
                  <X size={13} aria-hidden="true" />
                </button>
              )}
              <kbd className="search-kbd desktop-only">Ctrl K</kbd>
            </div>

            {searchFocused && (
              <div className="console-popover search-dropdown" role="listbox" aria-label="Search results">
                <div className="search-group-label">Services</div>
                {searchResults.services.length ? (
                  searchResults.services.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        className="search-result-item"
                        onClick={() => {
                          setSearchFocused(false);
                          setSearchQuery('');
                        }}
                      >
                        <Icon size={14} aria-hidden="true" />
                        <div className="search-result-copy">
                          <strong>{item.label}</strong>
                          <small>{item.description}</small>
                        </div>
                        <span className="search-result-cat">{item.section}</span>
                      </Link>
                    );
                  })
                ) : (
                  <div className="search-empty">No matching services</div>
                )}

                <div className="search-group-label" style={{ marginTop: 8 }}>
                  Projects
                </div>
                {searchResults.projects.length ? (
                  searchResults.projects.map((p) => (
                    <Link
                      key={p.id}
                      to={`/projects/${p.id}`}
                      className="search-result-item"
                      onClick={() => {
                        setSearchFocused(false);
                        setSearchQuery('');
                      }}
                    >
                      <Layers3 size={14} aria-hidden="true" />
                      <div className="search-result-copy">
                        <strong>{p.name}</strong>
                        <small>
                          {p.environment} · {p.status}
                        </small>
                      </div>
                      <span className="search-result-cat">Workspace</span>
                    </Link>
                  ))
                ) : (
                  <div className="search-empty">
                    {searchCatalog.loaded ? 'No matching projects' : 'Loading projects…'}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="console-header-right">
          {/* Honest Workspace & Environment Indicators (No fake AWS regions) */}
          <div className="header-context-group desktop-only" aria-label="Workspace status">
            <span className="header-ctx-chip" title="Active control plane workspace">
              <Laptop size={12} aria-hidden="true" />
              <span>{workspaceName}</span>
            </span>
            <span className="header-ctx-chip env" title="Backend runtime environment">
              {activeEnv}
            </span>
          </div>

          <Link
            to="/config/database"
            className={`header-api-pill ${apiStatus}`}
            title={
              apiStatus === 'online'
                ? 'MySQL database connected via Express API'
                : apiStatus === 'offline'
                  ? 'API or MySQL database is unreachable'
                  : 'Checking API connectivity…'
            }
          >
            <Database size={12} aria-hidden="true" />
            <span className="api-dot" aria-hidden="true" />
            <span className="hide-sm">
              {apiStatus === 'online'
                ? 'MySQL · Connected'
                : apiStatus === 'offline'
                  ? 'API Offline'
                  : 'Checking…'}
            </span>
          </Link>

          {/* Notifications */}
          <div className="header-popover-wrap">
            <button
              type="button"
              className={`header-icon-btn ${openMenu === 'notif' ? 'open' : ''}`}
              aria-label="Notifications"
              aria-expanded={openMenu === 'notif'}
              onClick={() => setOpenMenu(openMenu === 'notif' ? null : 'notif')}
            >
              <Bell size={16} aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="notif-badge">{unreadCount > 9 ? '9+' : unreadCount}</span>
              )}
            </button>

            {openMenu === 'notif' && (
              <div className="console-popover notif-popover" role="dialog" aria-label="Recent notifications">
                <div className="notif-head">
                  <strong>Notifications</strong>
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
                  <Link to="/activity" onClick={() => setOpenMenu(null)}>
                    View audit logs
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Help & Documentation */}
          <div className="header-popover-wrap">
            <button
              type="button"
              className={`header-icon-btn ${openMenu === 'help' ? 'open' : ''}`}
              aria-label="Help and documentation"
              aria-expanded={openMenu === 'help'}
              onClick={() => setOpenMenu(openMenu === 'help' ? null : 'help')}
            >
              <HelpCircle size={16} aria-hidden="true" />
            </button>

            {openMenu === 'help' && (
              <div className="console-popover compact-popover" role="dialog" aria-label="Help and documentation">
                <div className="popover-head">
                  <strong>Help &amp; Documentation</strong>
                </div>
                <Link to="/docs" className="menu-row-link" onClick={() => setOpenMenu(null)}>
                  <BookOpen size={15} aria-hidden="true" />
                  <span>Console Documentation</span>
                </Link>
                <Link
                  to="/config/database"
                  className="menu-row-link"
                  onClick={() => setOpenMenu(null)}
                >
                  <Database size={15} aria-hidden="true" />
                  <span>Database &amp; API Health</span>
                </Link>
                <Link
                  to="/security/access-control"
                  className="menu-row-link"
                  onClick={() => setOpenMenu(null)}
                >
                  <ShieldCheck size={15} aria-hidden="true" />
                  <span>Roles &amp; Permissions Guide</span>
                </Link>
                <div className="popover-note">
                  Press <kbd className="inline-kbd">Ctrl+K</kbd> anywhere to jump to a service or
                  project workspace.
                </div>
              </div>
            )}
          </div>

          {/* User Profile & Account Menu */}
          <div className="header-popover-wrap">
            <button
              type="button"
              className={`header-profile-btn ${openMenu === 'profile' ? 'open' : ''}`}
              aria-expanded={openMenu === 'profile'}
              onClick={() => setOpenMenu(openMenu === 'profile' ? null : 'profile')}
            >
              <span className="avatar avatar-sm" aria-hidden="true">
                {getInitials(user?.name)}
              </span>
              <span className="header-profile-meta desktop-only">
                <strong>{user?.name?.split(' ')[0] || 'User'}</strong>
              </span>
              <ChevronDown size={12} className="desktop-only" aria-hidden="true" />
            </button>

            {openMenu === 'profile' && (
              <div className="console-popover compact-popover profile-popover" role="dialog" aria-label="Account menu">
                <div className="profile-pop-head">
                  <strong>{user?.name || 'User'}</strong>
                  <small>{user?.email || ''}</small>
                  <span className={`role-pill ${isAdmin ? 'admin' : 'dev'}`}>
                    {user?.role || 'developer'}
                  </span>
                </div>
                <Link to="/settings" className="menu-row-link" onClick={() => setOpenMenu(null)}>
                  <Settings size={15} aria-hidden="true" />
                  <span>Account Settings</span>
                </Link>
                <Link to="/activity" className="menu-row-link" onClick={() => setOpenMenu(null)}>
                  <ShieldCheck size={15} aria-hidden="true" />
                  <span>Audit Logs</span>
                </Link>
                {isAdmin && (
                  <Link
                    to="/security/users"
                    className="menu-row-link"
                    onClick={() => setOpenMenu(null)}
                  >
                    <KeyRound size={15} aria-hidden="true" />
                    <span>Users &amp; Roles</span>
                  </Link>
                )}
                <div className="menu-sep" />
                <button
                  type="button"
                  className="menu-row-link danger"
                  onClick={handleLogout}
                >
                  <LogOut size={15} aria-hidden="true" />
                  <span>Sign out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* BODY: COLLAPSIBLE SIDEBAR + WORKSPACE */}
      <div className="console-body">
        <aside
          id="console-sidebar"
          className={`console-sidebar ${drawerOpen ? 'drawer-open' : ''} ${
            sidebarCollapsed ? 'collapsed' : ''
          }`}
          aria-label="Services navigation"
        >
          <div className="sidebar-scroll">
            {visibleSections.map((section) => {
              const isCollapsed = Boolean(collapsedSections[section.id]);
              return (
                <div className="nav-section" key={section.id}>
                  {!sidebarCollapsed ? (
                    <button
                      type="button"
                      className="nav-section-head"
                      onClick={() => toggleSection(section.id)}
                      aria-expanded={!isCollapsed}
                    >
                      <span>{section.title}</span>
                      <ChevronDown
                        size={13}
                        className={`section-chevron ${isCollapsed ? 'rotated' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  ) : (
                    <div className="nav-section-divider" aria-hidden="true" />
                  )}

                  {(!isCollapsed || sidebarCollapsed) && (
                    <div className="nav-section-items">
                      {section.items.map((item) => {
                        const Icon = item.icon;
                        return (
                          <NavLink
                            key={item.to}
                            to={item.to}
                            end={item.end}
                            title={sidebarCollapsed ? item.label : item.description}
                            className={({ isActive }) =>
                              `sidebar-link ${isActive ? 'active' : ''}`
                            }
                          >
                            <Icon size={16} aria-hidden="true" />
                            {!sidebarCollapsed && (
                              <>
                                <span className="sidebar-link-label">{item.label}</span>
                                {item.badge && (
                                  <span className="nav-tag-planned">{item.badge}</span>
                                )}
                                {item.showRunningBadge && activePipelines > 0 && (
                                  <span
                                    className="nav-count-badge"
                                    title={`${activePipelines} running or queued`}
                                  >
                                    {activePipelines}
                                  </span>
                                )}
                                {item.showAlertBadge && alertCount > 0 && (
                                  <span
                                    className="nav-count-badge danger"
                                    title={`${alertCount} active alerts`}
                                  >
                                    {alertCount}
                                  </span>
                                )}
                              </>
                            )}
                          </NavLink>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="sidebar-bottom">
            <button
              type="button"
              className="sidebar-collapse-btn desktop-only"
              onClick={toggleSidebarCollapse}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen size={16} aria-hidden="true" />
              ) : (
                <>
                  <PanelLeftClose size={16} aria-hidden="true" />
                  <span>Collapse</span>
                </>
              )}
            </button>
          </div>
        </aside>

        {drawerOpen && (
          <button
            type="button"
            className="sidebar-scrim"
            aria-label="Close navigation sidebar"
            onClick={() => setDrawerOpen(false)}
          />
        )}

        <div className="console-main">
          {/* Enterprise Breadcrumb Bar */}
          <div className="console-breadcrumb-bar">
            <nav className="breadcrumb" aria-label="Breadcrumb">
              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <React.Fragment key={`${crumb.to}-${idx}`}>
                    {idx > 0 && (
                      <ChevronRight size={13} className="breadcrumb-sep" aria-hidden="true" />
                    )}
                    {isLast ? (
                      <span className="breadcrumb-current" aria-current="page">
                        {crumb.label}
                      </span>
                    ) : (
                      <Link to={crumb.to} className="breadcrumb-root">
                        {crumb.label}
                      </Link>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>

            <div className="breadcrumb-meta desktop-only">
              <span>{workspaceName}</span>
              <span>·</span>
              <span>{activeEnv}</span>
              <span>·</span>
              <span>MySQL</span>
              <span>·</span>
              <span>{isAdmin ? 'Admin' : 'Developer'}</span>
            </div>
          </div>

          <main className="page-content">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
