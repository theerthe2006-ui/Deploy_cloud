import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  Network,
  RefreshCw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import api, { messageOf } from '../services/api';
import {
  Empty,
  EnvBadge,
  Notice,
  PageTitle,
  Spinner,
  TableRegion,
} from '../components/UI';
import { formatTimeByPref, getPreferences } from '../utils/format';

export function EnvVarsPage() {
  const prefs = getPreferences();
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const [revealedIds, setRevealedIds] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/env-vars');
      setItems(data.items || []);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter(
      (ev) =>
        !q ||
        String(ev.var_key || '').toLowerCase().includes(q) ||
        String(ev.project_name || '').toLowerCase().includes(q) ||
        String(ev.environment || '').toLowerCase().includes(q)
    );
  }, [items, search]);

  return (
    <>
      <PageTitle
        eyebrow="CONFIGURATION · PARAMETERS"
        title="Environment Variables"
        description="Central directory of non-secret configuration variables persisted in MySQL across all projects."
        action={
          <Link to="/projects" className="primary-btn btn-sm">
            Open a Project to Edit
          </Link>
        }
      />

      {error && <Notice type="error">{error}</Notice>}

      <section className="panel">
        <div className="toolbar">
          <div className="search-box">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search key name, project, or environment…"
              aria-label="Search environment variables"
            />
          </div>
          <div className="toolbar-spacer" />
          <button type="button" className="secondary-btn btn-sm" onClick={load} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        {loading ? (
          <Spinner label="Loading environment variables…" />
        ) : !filtered.length ? (
          <Empty
            icon={SlidersHorizontal}
            title="No environment variables configured"
            text="Open any project workspace and visit its Environment Variables tab to add key/value configuration."
          />
        ) : (
          <TableRegion label="Global environment variables" compact={prefs.compactTables}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Key</th>
                  <th>Value</th>
                  <th>Project</th>
                  <th>Environment</th>
                  <th>Updated</th>
                  <th className="right">Manage</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((ev) => {
                  const revealed = Boolean(revealedIds[ev.id]);
                  return (
                    <tr key={ev.id}>
                      <td className="mono">
                        <strong>{ev.var_key}</strong>
                      </td>
                      <td className="mono">
                        {ev.is_masked && !revealed ? '••••••••••••' : ev.var_value || '—'}
                        {Boolean(ev.is_masked) && (
                          <button
                            type="button"
                            className="copy-inline-btn"
                            title={revealed ? 'Hide' : 'Reveal'}
                            onClick={() =>
                              setRevealedIds((prev) => ({ ...prev, [ev.id]: !prev[ev.id] }))
                            }
                          >
                            {revealed ? <EyeOff size={12} /> : <Eye size={12} />}
                          </button>
                        )}
                      </td>
                      <td>
                        <Link to={`/projects/${ev.project_id}/env`} className="entity-link">
                          {ev.project_name}
                        </Link>
                      </td>
                      <td>
                        <EnvBadge value={ev.environment} />
                      </td>
                      <td className="cell-muted">
                        {formatTimeByPref(ev.updated_at, prefs.timeDisplay)}
                      </td>
                      <td className="right">
                        <Link to={`/projects/${ev.project_id}/env`} className="text-link">
                          Open
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableRegion>
        )}
      </section>
    </>
  );
}

export function DatabasePage() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const check = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/health');
      setHealth(data);
    } catch (err) {
      setHealth(null);
      setError(messageOf(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    check();
  }, [check]);

  return (
    <>
      <PageTitle
        eyebrow="CONFIGURATION · DATA LAYER"
        title="Database Connections"
        description="Live verification of Express API connectivity to the local MySQL 8 control plane database."
        action={
          <button type="button" className="secondary-btn btn-sm" onClick={check} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden="true" />
            <span>Test Connection</span>
          </button>
        }
      />

      {error && <Notice type="error">{error}</Notice>}

      <div className="settings-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>
                <Database size={17} aria-hidden="true" />
                MySQL Control Plane Status
              </h2>
              <p>Checked live via GET /api/health</p>
            </div>
          </div>
          <div className="panel-body">
            {loading ? (
              <Spinner compact label="Checking database health…" />
            ) : (
              <div className="kv-list">
                <div className="kv-row">
                  <span>API Status</span>
                  <strong className={health?.status === 'healthy' ? 'text-success' : 'text-error'}>
                    {health?.status || 'unreachable'}
                  </strong>
                </div>
                <div className="kv-row">
                  <span>Database</span>
                  <strong className={health?.database === 'connected' ? 'text-success' : 'text-error'}>
                    {health?.database || 'disconnected'}
                  </strong>
                </div>
                <div className="kv-row">
                  <span>Service</span>
                  <strong>{health?.service || 'Project 948 API'}</strong>
                </div>
                <div className="kv-row">
                  <span>Workspace</span>
                  <strong>{health?.workspace || 'Local Workspace'}</strong>
                </div>
                <div className="kv-row">
                  <span>Environment</span>
                  <strong style={{ textTransform: 'capitalize' }}>
                    {health?.environment || 'development'}
                  </strong>
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>
                <CheckCircle2 size={17} aria-hidden="true" />
                Managed Tables
              </h2>
              <p>Authoritative schema managed by backend/src/database/init.js</p>
            </div>
          </div>
          <div className="panel-body">
            <div className="kv-list">
              <div className="kv-row"><span className="mono">users</span><strong>Accounts &amp; RBAC roles</strong></div>
              <div className="kv-row"><span className="mono">projects</span><strong>Catalog &amp; environments</strong></div>
              <div className="kv-row"><span className="mono">pipelines</span><strong>CI/CD build runs</strong></div>
              <div className="kv-row"><span className="mono">deployments</span><strong>Release tracking</strong></div>
              <div className="kv-row"><span className="mono">project_env_vars</span><strong>Config parameters</strong></div>
              <div className="kv-row"><span className="mono">activity_logs</span><strong>Audit trail events</strong></div>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

export function PlannedFeaturePage({ kind = 'secrets' }) {
  const isSecrets = kind === 'secrets';
  const Icon = isSecrets ? KeyRound : Network;
  return (
    <>
      <PageTitle
        eyebrow="CONFIGURATION · COMING SOON"
        title={isSecrets ? 'Secrets Management' : 'Network Configuration'}
        description={
          isSecrets
            ? 'Encrypted vault integration for runtime secrets is coming soon.'
            : 'Virtual network, ingress routing, and container port mapping rules are coming soon.'
        }
        action={<span className="nav-tag-planned large">Coming Soon</span>}
      />

      <section className="panel" style={{ padding: '40px 28px' }}>
        <div className="empty-state">
          <div className="empty-icon" aria-hidden="true">
            <Icon size={24} />
          </div>
          <h3>{isSecrets ? 'KMS / Secrets Vault Not Connected' : 'Network Controller Not Connected'}</h3>
          <p style={{ maxWidth: 560 }}>
            {isSecrets
              ? 'This local-first workspace intentionally avoids storing unencrypted production secrets. Use backend/.env for local API credentials and Environment Variables only for non-secret configuration.'
              : 'VPC, subnet, load balancer, and firewall rules require a live container orchestrator or cloud provider backend. No fake networking controls are exposed here.'}
          </p>
          <div className="empty-action" style={{ display: 'flex', gap: 10 }}>
            <Link to="/config/env-vars" className="secondary-btn btn-sm">
              Environment Variables
            </Link>
            <Link to="/config/database" className="primary-btn btn-sm">
              Database Status
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
