import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Clock3,
  Container,
  Download,
  Filter,
  GitBranch,
  Layers3,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import api, { messageOf } from '../services/api';
import { useToast } from '../context/ToastContext';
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
  ActivityTrendChart,
  OutcomeBars,
  StatusDonutChart,
} from '../components/Charts';
import {
  formatDateTime,
  formatDuration,
  formatTimeByPref,
  getPreferences,
} from '../utils/format';

const DATE_RANGES = [
  { id: 'all', label: 'All time', days: null },
  { id: '7d', label: 'Last 7 days', days: 7 },
  { id: '30d', label: 'Last 30 days', days: 30 },
  { id: '90d', label: 'Last 90 days', days: 90 },
];

function isWithinDays(dateValue, days) {
  if (!days) return true;
  if (!dateValue) return false;
  const t = new Date(dateValue).getTime();
  if (Number.isNaN(t)) return false;
  return Date.now() - t <= days * 86400000;
}

export default function Analytics() {
  const toast = useToast();
  const prefs = getPreferences();

  const [projects, setProjects] = useState([]);
  const [pipelines, setPipelines] = useState([]);
  const [deployments, setDeployments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [dateRange, setDateRange] = useState('all');
  const [projectFilter, setProjectFilter] = useState('');

  const loadAnalytics = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const [projRes, pipeRes, depRes] = await Promise.all([
        api.get('/projects', { params: { limit: 100, sort: 'created_at', order: 'desc' } }),
        api.get('/pipelines'),
        api.get('/deployments'),
      ]);
      setProjects(projRes.data?.items || []);
      setPipelines(pipeRes.data?.items || []);
      setDeployments(depRes.data?.items || []);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics(false);
  }, [loadAnalytics]);

  const activeDays = useMemo(
    () => DATE_RANGES.find((r) => r.id === dateRange)?.days ?? null,
    [dateRange]
  );

  const filteredDeployments = useMemo(() => {
    return deployments.filter((d) => {
      if (projectFilter && String(d.project_id) !== String(projectFilter)) return false;
      return isWithinDays(d.deployed_at || d.created_at, activeDays);
    });
  }, [deployments, projectFilter, activeDays]);

  const filteredPipelines = useMemo(() => {
    return pipelines.filter((p) => {
      if (projectFilter && String(p.project_id) !== String(projectFilter)) return false;
      return isWithinDays(p.started_at || p.created_at, activeDays);
    });
  }, [pipelines, projectFilter, activeDays]);

  const metrics = useMemo(() => {
    const depTotal = filteredDeployments.length;
    const depHealthy = filteredDeployments.filter((d) => d.status === 'healthy').length;
    const depFailed = filteredDeployments.filter((d) => d.status === 'failed').length;
    const depSuccessRate = depTotal > 0 ? Math.round((depHealthy / depTotal) * 100) : null;

    const pipeTotal = filteredPipelines.length;
    const pipeSuccess = filteredPipelines.filter((p) => p.status === 'success').length;
    const pipeFailed = filteredPipelines.filter((p) => p.status === 'failed').length;
    const pipeSuccessRate = pipeTotal > 0 ? Math.round((pipeSuccess / pipeTotal) * 100) : null;

    const durations = filteredPipelines
      .map((p) => Number(p.duration_seconds))
      .filter((n) => Number.isFinite(n) && n >= 0);
    const avgDuration =
      durations.length > 0
        ? Math.round(durations.reduce((sum, n) => sum + n, 0) / durations.length)
        : null;

    return {
      depTotal,
      depHealthy,
      depFailed,
      depSuccessRate,
      pipeTotal,
      pipeSuccess,
      pipeFailed,
      pipeSuccessRate,
      avgDuration,
      durationCount: durations.length,
    };
  }, [filteredDeployments, filteredPipelines]);

  const deploymentSegments = useMemo(() => {
    const counts = filteredDeployments.reduce(
      (acc, item) => {
        acc[item.status] = (acc[item.status] || 0) + 1;
        return acc;
      },
      { healthy: 0, deploying: 0, pending: 0, failed: 0, rolled_back: 0 }
    );
    return [
      { key: 'healthy', label: 'Healthy', value: counts.healthy, color: '#20C997' },
      { key: 'deploying', label: 'Deploying', value: counts.deploying, color: '#28B8E8' },
      { key: 'pending', label: 'Pending', value: counts.pending, color: '#F5A623' },
      { key: 'failed', label: 'Failed', value: counts.failed, color: '#F05B65' },
      { key: 'rolled_back', label: 'Rolled Back', value: counts.rolled_back, color: '#98A6BA' },
    ];
  }, [filteredDeployments]);

  const pipelineBars = useMemo(() => {
    const counts = filteredPipelines.reduce(
      (acc, item) => {
        acc[item.status] = (acc[item.status] || 0) + 1;
        return acc;
      },
      { success: 0, running: 0, queued: 0, failed: 0, cancelled: 0 }
    );
    return [
      { key: 'success', label: 'Successful', value: counts.success, color: '#20C997' },
      { key: 'running', label: 'Running', value: counts.running, color: '#28B8E8' },
      { key: 'queued', label: 'Queued', value: counts.queued, color: '#F5A623' },
      { key: 'failed', label: 'Failed', value: counts.failed, color: '#F05B65' },
      { key: 'cancelled', label: 'Cancelled', value: counts.cancelled, color: '#98A6BA' },
    ];
  }, [filteredPipelines]);

  const projectActivity = useMemo(() => {
    const map = new Map();
    projects.forEach((proj) => {
      if (projectFilter && String(proj.id) !== String(projectFilter)) return;
      map.set(proj.id, {
        id: proj.id,
        name: proj.name,
        environment: proj.environment,
        status: proj.status,
        pipelines: 0,
        deployments: 0,
        healthy: 0,
        failed: 0,
      });
    });

    filteredPipelines.forEach((pi) => {
      const entry = map.get(pi.project_id);
      if (entry) entry.pipelines += 1;
    });
    filteredDeployments.forEach((dep) => {
      const entry = map.get(dep.project_id);
      if (entry) {
        entry.deployments += 1;
        if (dep.status === 'healthy') entry.healthy += 1;
        if (dep.status === 'failed') entry.failed += 1;
      }
    });

    return Array.from(map.values()).sort(
      (a, b) => b.deployments + b.pipelines - (a.deployments + a.pipelines)
    );
  }, [projects, filteredPipelines, filteredDeployments, projectFilter]);

  const durationItems = useMemo(() => {
    return filteredPipelines
      .filter((p) => p.duration_seconds !== null && p.duration_seconds !== undefined)
      .slice(0, 8);
  }, [filteredPipelines]);

  const maxDuration = useMemo(() => {
    if (!durationItems.length) return 1;
    return Math.max(...durationItems.map((p) => Number(p.duration_seconds) || 0), 1);
  }, [durationItems]);

  function handleExportCsv() {
    if (!filteredDeployments.length && !filteredPipelines.length) {
      toast.info('No records in the current filter to export.');
      return;
    }
    const rows = [
      ['Type', 'ID', 'Project', 'Environment/Branch', 'Image Tag', 'Status', 'Duration (s)', 'Timestamp'],
      ...filteredDeployments.map((d) => [
        'Deployment',
        d.id,
        d.project_name || `Project #${d.project_id}`,
        d.environment,
        d.image_tag,
        d.status,
        '',
        d.deployed_at || d.created_at || '',
      ]),
      ...filteredPipelines.map((p) => [
        'Pipeline',
        p.id,
        p.project_name || `Project #${p.project_id}`,
        p.branch_name,
        p.image_tag,
        p.status,
        p.duration_seconds ?? '',
        p.started_at || p.created_at || '',
      ]),
    ];

    const csv = rows
      .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `deployflow-analytics-${dateRange}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success('Analytics report exported as CSV.');
  }

  if (loading && !projects.length && !pipelines.length && !deployments.length) {
    return <Spinner label="Loading analytics data…" />;
  }

  return (
    <>
      <PageTitle
        eyebrow="TELEMETRY & INSIGHTS"
        title="Analytics"
        description="Real-time operational metrics computed from your MySQL projects, pipelines, and deployment records."
        action={
          <div className="page-actions-row">
            <button
              type="button"
              className="secondary-btn"
              onClick={() => loadAnalytics(true)}
              disabled={refreshing}
            >
              <RefreshCw size={15} className={refreshing ? 'spin' : ''} aria-hidden="true" />
              <span>{refreshing ? 'Refreshing…' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              className="primary-btn"
              onClick={handleExportCsv}
              disabled={!filteredDeployments.length && !filteredPipelines.length}
            >
              <Download size={15} aria-hidden="true" />
              <span>Export CSV</span>
            </button>
          </div>
        }
      />

      {error && (
        <Notice type="error" onClose={() => setError('')}>
          {error}
        </Notice>
      )}

      <section className="panel toolbar-panel">
        <div className="toolbar">
          <div className="filter-pills" role="group" aria-label="Date range filter">
            {DATE_RANGES.map((range) => (
              <button
                key={range.id}
                type="button"
                className={`filter-pill ${dateRange === range.id ? 'active' : ''}`}
                onClick={() => setDateRange(range.id)}
              >
                {range.label}
              </button>
            ))}
          </div>

          <div className="toolbar-filters">
            <div className="select-wrap">
              <Filter size={14} aria-hidden="true" />
              <select
                aria-label="Filter by project"
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
              >
                <option value="">All projects ({projects.length})</option>
                {projects.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </section>

      <section className="metric-grid" aria-label="Analytics summary">
        <MetricCard
          label="Total Deployments"
          value={metrics.depTotal}
          subtitle={`${metrics.depHealthy} healthy · ${metrics.depFailed} failed`}
          icon={Container}
          tone="cyan"
        />
        <MetricCard
          label="Deployment Success Rate"
          value={metrics.depSuccessRate !== null ? `${metrics.depSuccessRate}%` : '—'}
          subtitle={
            metrics.depTotal > 0
              ? `${metrics.depHealthy} of ${metrics.depTotal} releases healthy`
              : 'No deployments in range'
          }
          icon={TrendingUp}
          tone="green"
        />
        <MetricCard
          label="Pipeline Success Rate"
          value={metrics.pipeSuccessRate !== null ? `${metrics.pipeSuccessRate}%` : '—'}
          subtitle={
            metrics.pipeTotal > 0
              ? `${metrics.pipeSuccess} passed · ${metrics.pipeFailed} failed`
              : 'No pipeline runs in range'
          }
          icon={GitBranch}
          tone="blue"
        />
        <MetricCard
          label="Avg Pipeline Duration"
          value={metrics.avgDuration !== null ? formatDuration(metrics.avgDuration) : '—'}
          subtitle={
            metrics.durationCount > 0
              ? `Across ${metrics.durationCount} completed runs`
              : 'No finished runs with duration'
          }
          icon={Clock3}
          tone="amber"
        />
      </section>

      <section className="analytics-charts-grid">
        <article className="panel">
          <div className="panel-head">
            <div>
              <h2>Deployment Trends</h2>
              <p>Daily deployment volume grouped by release health</p>
            </div>
            <BarChart3 size={17} className="panel-head-icon" aria-hidden="true" />
          </div>
          <div className="panel-body">
            <ActivityTrendChart deployments={filteredDeployments} />
          </div>
        </article>

        <article className="panel">
          <div className="panel-head">
            <div>
              <h2>Pipeline Outcomes</h2>
              <p>Execution status breakdown for selected range</p>
            </div>
            <GitBranch size={17} className="panel-head-icon" aria-hidden="true" />
          </div>
          <div className="panel-body">
            <OutcomeBars
              items={pipelineBars}
              emptyText="No pipeline executions match the selected filters."
            />
          </div>
        </article>

        <article className="panel">
          <div className="panel-head">
            <div>
              <h2>Deployment Health</h2>
              <p>Status distribution across tracked releases</p>
            </div>
            <Container size={17} className="panel-head-icon" aria-hidden="true" />
          </div>
          <div className="panel-body">
            <StatusDonutChart
              segments={deploymentSegments}
              centerLabel="Releases"
              emptyText="No deployments recorded in this range."
            />
          </div>
        </article>
      </section>

      <section className="analytics-lower-grid">
        <article className="panel">
          <div className="panel-head">
            <div>
              <h2>Execution Duration</h2>
              <p>Recorded duration for recent completed pipeline runs</p>
            </div>
            <Clock3 size={17} className="panel-head-icon" aria-hidden="true" />
          </div>
          <div className="panel-body">
          {!durationItems.length ? (
            <Empty
              icon={Clock3}
              title="No duration metrics yet"
              text="Finish a running pipeline (Success, Failed, or Cancelled) to record execution duration."
            />
          ) : (
            <div className="duration-list">
              {durationItems.map((pi) => {
                const dur = Number(pi.duration_seconds) || 0;
                const pct = Math.max(6, Math.round((dur / maxDuration) * 100));
                return (
                  <div className="duration-row" key={pi.id}>
                    <div className="duration-meta">
                      <span className="duration-title">
                        <strong>{pi.project_name || `Project #${pi.project_id}`}</strong>
                        <code className="mono">{pi.branch_name}</code>
                      </span>
                      <span className="duration-val">
                        <Status value={pi.status} />
                        <strong>{formatDuration(dur)}</strong>
                      </span>
                    </div>
                    <div className="bar-track">
                      <div
                        className={`bar-fill duration-fill-${pi.status}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          </div>
        </article>

        <article className="panel">
          <div className="panel-head">
            <div>
              <h2>Project Activity</h2>
              <p>Pipelines and deployments per registered project</p>
            </div>
            <Layers3 size={17} className="panel-head-icon" aria-hidden="true" />
          </div>
          {!projectActivity.length ? (
            <Empty
              icon={Layers3}
              title="No projects found"
              text="Create a project to start tracking pipeline and deployment volume."
            />
          ) : (
            <TableRegion label="Project activity summary" compact={prefs.compactTables}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Project</th>
                    <th>Env</th>
                    <th>Pipelines</th>
                    <th>Deployments</th>
                    <th>Healthy / Failed</th>
                  </tr>
                </thead>
                <tbody>
                  {projectActivity.map((proj) => (
                    <tr key={proj.id}>
                      <td>
                        <strong>{proj.name}</strong>
                      </td>
                      <td>
                        <EnvBadge value={proj.environment} />
                      </td>
                      <td className="mono">{proj.pipelines}</td>
                      <td className="mono">{proj.deployments}</td>
                      <td>
                        <span className="text-success mono">{proj.healthy}</span>
                        {' / '}
                        <span className="text-error mono">{proj.failed}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableRegion>
          )}
        </article>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Deployment History</h2>
            <p>Filtered release records ordered by most recent</p>
          </div>
          <Activity size={17} className="panel-head-icon" aria-hidden="true" />
        </div>
        {!filteredDeployments.length ? (
          <Empty
            icon={Container}
            title="No deployment history"
            text="No deployment records match the selected date range and project filter."
          />
        ) : (
          <TableRegion label="Analytics deployment history" compact={prefs.compactTables}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Project</th>
                  <th>Environment</th>
                  <th>Image Tag</th>
                  <th>Status</th>
                  <th>Deployed By</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {filteredDeployments.slice(0, 15).map((d) => (
                  <tr key={d.id}>
                    <td className="mono">#{d.id}</td>
                    <td>
                      <strong>{d.project_name || `Project #${d.project_id}`}</strong>
                    </td>
                    <td>
                      <EnvBadge value={d.environment} />
                    </td>
                    <td>
                      <code className="code-chip">{d.image_tag}</code>
                    </td>
                    <td>
                      <Status value={d.status} />
                    </td>
                    <td>{d.deployed_by_name || '—'}</td>
                    <td title={formatDateTime(d.deployed_at || d.created_at)}>
                      {formatTimeByPref(d.deployed_at || d.created_at, prefs.timeDisplay)}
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
