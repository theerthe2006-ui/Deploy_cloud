import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Container,
  Database,
  FileTerminal,
  GitBranch,
  Layers3,
  RefreshCw,
  ScrollText,
  Search,
} from 'lucide-react';
import api, { messageOf } from '../services/api';
import {
  Empty,
  EnvBadge,
  MetricCard,
  Notice,
  PageTitle,
  Spinner,
  Status,
  TableRegion,
} from '../components/UI';
import {
  classifyActivity,
  formatDateTime,
  formatTimeByPref,
  getPreferences,
} from '../utils/format';

export function MonitoringOverviewPage() {
  const [health, setHealth] = useState(null);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [hRes, sRes] = await Promise.all([api.get('/health'), api.get('/dashboard/stats')]);
      setHealth(hRes.data);
      setStats(sRes.data);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const p = stats?.projects || {};
  const pi = stats?.pipelines || {};
  const d = stats?.deployments || {};
  const alertTotal = Number(d.failed || 0) + Number(p.paused || 0) + Number(pi.failed || 0);

  return (
    <>
      <PageTitle
        eyebrow="MONITORING · HEALTH"
        title="Monitoring Overview"
        description="Live API connectivity, MySQL health, and operational alert status across your Local Workspace."
        action={
          <button type="button" className="secondary-btn btn-sm" onClick={load} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        }
      />

      {error && <Notice type="error">{error}</Notice>}

      {loading ? (
        <Spinner label="Checking monitoring signals…" />
      ) : (
        <>
          <section className="metric-grid" aria-label="Monitoring status">
            <MetricCard
              label="API & Database"
              value={health?.database === 'connected' ? 'Healthy' : 'Degraded'}
              subtitle={`${health?.workspace || 'Local Workspace'} · MySQL`}
              icon={Database}
              tone={health?.database === 'connected' ? 'green' : 'red'}
            />
            <MetricCard
              label="Active Alerts"
              value={alertTotal}
              subtitle={`${d.failed || 0} failed deploys · ${pi.failed || 0} failed builds`}
              icon={AlertTriangle}
              tone={alertTotal > 0 ? 'red' : 'green'}
            />
            <MetricCard
              label="Running Pipelines"
              value={Number(pi.running || 0)}
              subtitle={`${pi.total || 0} total pipeline records`}
              icon={GitBranch}
              tone="cyan"
            />
            <MetricCard
              label="Healthy Deployments"
              value={Number(d.healthy || 0)}
              subtitle={`${d.total || 0} total release records`}
              icon={Activity}
              tone="blue"
            />
          </section>

          <div className="settings-grid">
            <section className="panel">
              <div className="panel-head">
                <div>
                  <h2>Operational Quick Links</h2>
                  <p>Jump directly to logs, analytics, or incident feeds</p>
                </div>
              </div>
              <div className="panel-body">
                <div className="kv-list">
                  <div className="kv-row">
                    <span>Application Logs</span>
                    <Link to="/logs/application" className="text-link">Open viewer</Link>
                  </div>
                  <div className="kv-row">
                    <span>Deployment Logs</span>
                    <Link to="/logs/deployment" className="text-link">Open viewer</Link>
                  </div>
                  <div className="kv-row">
                    <span>Metrics and Analytics</span>
                    <Link to="/analytics" className="text-link">Inspect charts</Link>
                  </div>
                  <div className="kv-row">
                    <span>Alerts Feed</span>
                    <Link to="/alerts" className="text-link">Review ({alertTotal})</Link>
                  </div>
                </div>
              </div>
            </section>

            <section className="panel">
              <div className="panel-head">
                <div>
                  <h2>Telemetry Scope</h2>
                  <p>Honest representation of connected data sources</p>
                </div>
              </div>
              <div className="panel-body">
                <div className="kv-list">
                  <div className="kv-row"><span>Workspace</span><strong>Local Workspace</strong></div>
                  <div className="kv-row">
                    <span>Environment</span>
                    <strong style={{ textTransform: 'capitalize' }}>
                      {health?.environment || 'development'}
                    </strong>
                  </div>
                  <div className="kv-row"><span>Database Check</span><strong className="text-success">Live (MySQL)</strong></div>
                  <div className="kv-row"><span>Container Runtime Metrics</span><span className="nav-tag-planned">Coming Soon</span></div>
                </div>
              </div>
            </section>
          </div>
        </>
      )}
    </>
  );
}

export function LogsPage({ mode = 'application' }) {
  const isDeployment = mode === 'deployment';
  const [activity, setActivity] = useState([]);
  const [pipelines, setPipelines] = useState([]);
  const [deployments, setDeployments] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (isDeployment) {
        const [piRes, depRes] = await Promise.all([api.get('/pipelines'), api.get('/deployments')]);
        setPipelines(piRes.data?.items || []);
        setDeployments(depRes.data?.items || []);
      } else {
        const { data } = await api.get('/activity');
        setActivity(data.items || []);
      }
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setLoading(false);
    }
  }, [isDeployment]);

  useEffect(() => {
    load();
  }, [load]);

  const lines = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (isDeployment) {
      const combined = [
        ...deployments.map((d) => ({
          id: `dep-${d.id}`,
          ts: d.deployed_at || d.created_at,
          level: d.status === 'failed' ? 'ERROR' : d.status === 'healthy' ? 'OK' : 'INFO',
          text: `DEPLOY #${d.id} project="${d.project_name}" env=${d.environment} tag=${d.image_tag} status=${d.status}`,
        })),
        ...pipelines.map((p) => ({
          id: `pi-${p.id}`,
          ts: p.started_at || p.created_at,
          level: p.status === 'failed' ? 'ERROR' : p.status === 'success' ? 'OK' : 'INFO',
          text: `PIPELINE #${p.id} project="${p.project_name}" branch=${p.branch_name} tag=${p.image_tag || 'latest'} status=${p.status}`,
        })),
      ].sort((a, b) => new Date(b.ts || 0) - new Date(a.ts || 0));

      return combined.filter((l) => !q || l.text.toLowerCase().includes(q));
    }

    return activity
      .filter((a) => {
        const cat = classifyActivity(a.action);
        return cat === 'project' || cat === 'account' || cat === 'system';
      })
      .map((a) => ({
        id: `act-${a.id}`,
        ts: a.created_at,
        level: 'INFO',
        text: `[${a.user_name || 'System'}] ${a.action} — ${a.details}`,
      }))
      .filter((l) => !q || l.text.toLowerCase().includes(q));
  }, [isDeployment, deployments, pipelines, activity, search]);

  return (
    <>
      <PageTitle
        eyebrow={isDeployment ? 'MONITORING · RELEASE STREAM' : 'MONITORING · APP EVENTS'}
        title={isDeployment ? 'Deployment Logs' : 'Application Logs'}
        description={
          isDeployment
            ? 'Tracked pipeline and deployment lifecycle events from MySQL.'
            : 'Tracked project and workspace operational events from MySQL.'
        }
        action={
          <button type="button" className="secondary-btn btn-sm" onClick={load} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden="true" />
            <span>Refresh</span>
          </button>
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
              placeholder="Filter log lines…"
              aria-label="Filter log lines"
            />
          </div>
          <div className="toolbar-spacer" />
          <span className="muted" style={{ fontSize: 12 }}>
            {lines.length} record{lines.length === 1 ? '' : 's'} · Stored in MySQL (no live stdout)
          </span>
        </div>

        <div className="panel-body">
          {loading ? (
            <Spinner label="Loading tracked logs…" />
          ) : (
            <div className="terminal-card log-viewer-tall">
              <div className="terminal-top">
                <span className="terminal-dot" />
                <span className="terminal-dot" />
                <span className="terminal-dot" />
                <small>
                  {isDeployment ? 'deployment-lifecycle.log' : 'application-events.log'} · MYSQL RECORDS
                </small>
              </div>
              <div className="terminal-lines">
                {lines.length ? (
                  lines.map((line) => (
                    <p
                      key={line.id}
                      className={
                        line.level === 'ERROR'
                          ? 'term-err'
                          : line.level === 'OK'
                            ? 'term-ok'
                            : ''
                      }
                    >
                      <span className="term-muted">[{formatDateTime(line.ts)}]</span>{' '}
                      <span>{line.level}</span> {line.text}
                    </p>
                  ))
                ) : (
                  <p className="term-muted">No matching tracked log entries found.</p>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

export function AlertsPage() {
  const prefs = getPreferences();
  const [projects, setProjects] = useState([]);
  const [pipelines, setPipelines] = useState([]);
  const [deployments, setDeployments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [projRes, piRes, depRes] = await Promise.all([
        api.get('/projects', { params: { limit: 50 } }),
        api.get('/pipelines'),
        api.get('/deployments'),
      ]);
      setProjects(projRes.data?.items || []);
      setPipelines(piRes.data?.items || []);
      setDeployments(depRes.data?.items || []);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const failedDeployments = deployments.filter((d) => d.status === 'failed');
  const failedPipelines = pipelines.filter((p) => p.status === 'failed');
  const pausedProjects = projects.filter((p) => p.status === 'paused');

  const alerts = [
    ...failedDeployments.map((d) => ({
      id: `dep-${d.id}`,
      severity: 'critical',
      type: 'Deployment',
      title: `Deployment #${d.id} failed for ${d.project_name}`,
      detail: `Environment: ${d.environment} · Image: ${d.image_tag}`,
      ts: d.deployed_at || d.created_at,
      to: `/projects/${d.project_id}/deployments`,
      status: d.status,
    })),
    ...failedPipelines.map((p) => ({
      id: `pi-${p.id}`,
      severity: 'critical',
      type: 'Pipeline',
      title: `Pipeline #${p.id} failed on ${p.project_name}`,
      detail: `Branch: ${p.branch_name} · Tag: ${p.image_tag || 'latest'}`,
      ts: p.finished_at || p.created_at,
      to: `/projects/${p.project_id}/builds`,
      status: p.status,
    })),
    ...pausedProjects.map((p) => ({
      id: `proj-${p.id}`,
      severity: 'warning',
      type: 'Project',
      title: `Project "${p.name}" is paused`,
      detail: `Environment: ${p.environment}`,
      ts: p.updated_at || p.created_at,
      to: `/projects/${p.id}`,
      status: p.status,
    })),
  ].sort((a, b) => new Date(b.ts || 0) - new Date(a.ts || 0));

  return (
    <>
      <PageTitle
        eyebrow="MONITORING · INCIDENTS"
        title="Alerts"
        description="Active operational alerts derived from failed deployments, failed pipelines, and paused projects."
        action={
          <button type="button" className="secondary-btn btn-sm" onClick={load} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        }
      />

      {error && <Notice type="error">{error}</Notice>}

      <section className="metric-grid" aria-label="Alert counts">
        <MetricCard
          label="Active Alerts"
          value={alerts.length}
          subtitle="Derived from live MySQL state"
          icon={AlertTriangle}
          tone={alerts.length > 0 ? 'red' : 'green'}
        />
        <MetricCard
          label="Failed Deployments"
          value={failedDeployments.length}
          subtitle="Needs investigation"
          icon={Container}
          tone={failedDeployments.length > 0 ? 'red' : 'slate'}
        />
        <MetricCard
          label="Failed Pipelines"
          value={failedPipelines.length}
          subtitle="CI/CD errors"
          icon={GitBranch}
          tone={failedPipelines.length > 0 ? 'red' : 'slate'}
        />
        <MetricCard
          label="Paused Projects"
          value={pausedProjects.length}
          subtitle="Temporarily inactive"
          icon={Layers3}
          tone={pausedProjects.length > 0 ? 'amber' : 'slate'}
        />
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Active Alert Feed</h2>
            <p>Click any alert to jump directly to the affected project workspace</p>
          </div>
        </div>

        {loading ? (
          <Spinner label="Checking system alerts…" />
        ) : !alerts.length ? (
          <Empty
            icon={CheckCircle2}
            title="All clear — no active alerts"
            text="No failed deployments, failed pipelines, or paused projects were found in your workspace."
          />
        ) : (
          <TableRegion label="Active alerts table" compact={prefs.compactTables}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Severity</th>
                  <th>Source</th>
                  <th>Summary</th>
                  <th>Status</th>
                  <th>Detected</th>
                  <th className="right">Action</th>
                </tr>
              </thead>
              <tbody>
                {alerts.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <EnvBadge value={a.severity === 'critical' ? 'production' : 'staging'} />
                    </td>
                    <td className="mono">{a.type}</td>
                    <td>
                      <div className="entity-copy">
                        <span className="entity-title">{a.title}</span>
                        <span className="entity-sub">{a.detail}</span>
                      </div>
                    </td>
                    <td>
                      <Status value={a.status} />
                    </td>
                    <td className="cell-muted">
                      {formatTimeByPref(a.ts, prefs.timeDisplay)}
                    </td>
                    <td className="right">
                      <Link to={a.to} className="text-link">
                        Inspect
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableRegion>
        )}
      </section>
    </>
  );
}
