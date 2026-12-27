import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  Container,
  GitBranch,
  Layers3,
  Plus,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import api, { messageOf } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  Empty,
  EnvBadge,
  MetricCard,
  Notice,
  PageTitle,
  Spinner,
  Status,
} from '../components/UI';
import {
  ActivityTrendChart,
  OutcomeBars,
  StatusDonutChart,
} from '../components/Charts';
import {
  classifyActivity,
  formatShortSha,
  formatTimeByPref,
  getPreferences,
} from '../utils/format';

function ActivityIconBadge({ action }) {
  const category = classifyActivity(action);
  const map = {
    deployment: { tone: 'tone-green', Icon: Container },
    pipeline: { tone: 'tone-violet', Icon: GitBranch },
    project: { tone: 'tone-blue', Icon: Layers3 },
    account: { tone: 'tone-amber', Icon: CheckCircle2 },
    system: { tone: 'tone-slate', Icon: Activity },
  };
  const { tone, Icon } = map[category] || map.system;
  return (
    <div className={`activity-symbol ${tone}`} aria-hidden="true">
      <Icon size={16} />
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [projects, setProjects] = useState([]);
  const [pipelines, setPipelines] = useState([]);
  const [deployments, setDeployments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const prefs = getPreferences();

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const [statsRes, projRes, pipeRes, depRes] = await Promise.all([
        api.get('/dashboard/stats'),
        api.get('/projects', { params: { limit: 5, sort: 'created_at', order: 'desc' } }),
        api.get('/pipelines'),
        api.get('/deployments'),
      ]);
      setStats(statsRes.data);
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
    loadDashboard(false);
  }, [loadDashboard]);

  if (loading && !stats) {
    return <Spinner label="Loading workspace overview…" />;
  }

  const p = stats?.projects || {};
  const pi = stats?.pipelines || {};
  const d = stats?.deployments || {};

  const totalProjects = Number(p.total || 0);
  const activeProjects = Number(p.active || 0);
  const pausedProjects = Number(p.paused || 0);

  const totalDeployments = Number(d.total || 0);
  const healthyDeployments = Number(d.healthy || 0);
  const failedDeployments = Number(d.failed || 0);

  const totalPipelines = Number(pi.total || 0);
  const runningPipelines = Number(pi.running || 0);
  const successPipelines = Number(pi.successful || 0);
  const failedPipelines = Number(pi.failed || 0);

  const successRate =
    totalDeployments > 0 ? Math.round((healthyDeployments / totalDeployments) * 100) : null;

  // Deployment status segments from real /deployments data
  const depCounts = deployments.reduce(
    (acc, item) => {
      acc[item.status] = (acc[item.status] || 0) + 1;
      return acc;
    },
    { healthy: 0, deploying: 0, pending: 0, failed: 0, rolled_back: 0 }
  );

  const deploymentSegments = [
    { key: 'healthy', label: 'Healthy', value: depCounts.healthy, color: '#12A878' },
    { key: 'deploying', label: 'Deploying', value: depCounts.deploying, color: '#4263EB' },
    { key: 'pending', label: 'Pending', value: depCounts.pending, color: '#E6A23C' },
    { key: 'failed', label: 'Failed', value: depCounts.failed, color: '#E05252' },
    { key: 'rolled_back', label: 'Rolled Back', value: depCounts.rolled_back, color: '#8A94A6' },
  ];

  // Pipeline outcome breakdown from real /pipelines data
  const pipeCounts = pipelines.reduce(
    (acc, item) => {
      acc[item.status] = (acc[item.status] || 0) + 1;
      return acc;
    },
    { success: 0, running: 0, queued: 0, failed: 0, cancelled: 0 }
  );

  const pipelineBars = [
    { key: 'success', label: 'Successful', value: pipeCounts.success, color: '#12A878' },
    { key: 'running', label: 'Running', value: pipeCounts.running, color: '#4263EB' },
    { key: 'queued', label: 'Queued', value: pipeCounts.queued, color: '#E6A23C' },
    { key: 'failed', label: 'Failed', value: pipeCounts.failed, color: '#E05252' },
    { key: 'cancelled', label: 'Cancelled', value: pipeCounts.cancelled, color: '#8A94A6' },
  ];

  const recentPipelines = pipelines.slice(0, 5);
  const recentActivity = stats?.recentActivity || [];
  const firstName = user?.name ? user.name.split(' ')[0] : 'there';

  return (
    <>
      <PageTitle
        eyebrow="WORKSPACE OVERVIEW"
        title={`Welcome back, ${firstName}`}
        description="Real-time summary of your projects, CI/CD pipeline runs, and deployment health from MySQL."
        action={
          <>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => loadDashboard(true)}
              disabled={refreshing}
            >
              <RefreshCw size={15} className={refreshing ? 'spin' : ''} aria-hidden="true" />
              <span>{refreshing ? 'Refreshing…' : 'Refresh'}</span>
            </button>
            <Link className="primary-btn" to="/projects?new=1">
              <Plus size={16} aria-hidden="true" />
              <span>New project</span>
            </Link>
          </>
        }
      />

      {error && (
        <Notice type="error" onClose={() => setError('')}>
          {error}
        </Notice>
      )}

      {/* 6 Primary KPI Cards */}
      <section className="metric-grid" aria-label="Environment health metrics">
        <MetricCard
          label="Total Projects"
          value={totalProjects}
          subtitle={`${activeProjects} active · ${pausedProjects} paused`}
          icon={Layers3}
          tone="blue"
        />
        <MetricCard
          label="Total Deployments"
          value={totalDeployments}
          subtitle={`${healthyDeployments} healthy across environments`}
          icon={Container}
          tone="violet"
        />
        <MetricCard
          label="Successful Deployments"
          value={healthyDeployments}
          subtitle={totalDeployments ? `Out of ${totalDeployments} recorded` : 'No deployments recorded'}
          icon={CheckCircle2}
          tone="green"
        />
        <MetricCard
          label="Failed Deployments"
          value={failedDeployments}
          subtitle={failedPipelines ? `${failedPipelines} failed pipelines` : 'No failed pipelines'}
          icon={AlertCircle}
          tone={failedDeployments > 0 ? 'red' : 'slate'}
        />
        <MetricCard
          label="Running Pipelines"
          value={runningPipelines}
          subtitle={`${totalPipelines} total runs · ${successPipelines} passed`}
          icon={GitBranch}
          tone={runningPipelines > 0 ? 'amber' : 'blue'}
        />
        <MetricCard
          label="Deployment Success Rate"
          value={successRate !== null ? `${successRate}%` : '—'}
          subtitle={
            successRate !== null
              ? `${healthyDeployments} of ${totalDeployments} marked healthy`
              : 'Available once deployments exist'
          }
          icon={TrendingUp}
          tone={successRate === null ? 'slate' : successRate >= 80 ? 'green' : successRate >= 50 ? 'amber' : 'red'}
          footer={
            successRate !== null ? (
              <div className="success-rate-bar" aria-label={`${successRate}% success rate`}>
                <div className="success-rate-fill" style={{ width: `${successRate}%` }} />
              </div>
            ) : null
          }
        />
      </section>

      {/* Data Visualizations (100% real data) */}
      <section className="dashboard-charts-grid" aria-label="Deployment and pipeline analytics">
        <article className="panel">
          <div className="panel-head">
            <div>
              <h2>Deployment Health</h2>
              <p>Breakdown of recorded deployment states</p>
            </div>
          </div>
          <div className="panel-body">
            <StatusDonutChart
              segments={deploymentSegments}
              centerLabel="Deployments"
              emptyText="No deployments recorded yet"
            />
          </div>
        </article>

        <article className="panel">
          <div className="panel-head">
            <div>
              <h2>Pipeline Outcomes</h2>
              <p>Execution status across {totalPipelines} runs</p>
            </div>
          </div>
          <div className="panel-body">
            <OutcomeBars
              items={pipelineBars}
              emptyText="No pipeline runs recorded yet. Record a run from the Pipelines page."
            />
          </div>
        </article>

        <article className="panel">
          <div className="panel-head">
            <div>
              <h2>Deployment Trend</h2>
              <p>Recent deployments grouped by day</p>
            </div>
          </div>
          <div className="panel-body">
            <ActivityTrendChart deployments={deployments} />
          </div>
        </article>
      </section>

      {/* Recent Activity & Quick Actions */}
      <section className="dashboard-main-grid">
        <article className="panel">
          <div className="panel-head">
            <div>
              <h2>Recent Deployment &amp; Workspace Activity</h2>
              <p>Latest operational events from your account</p>
            </div>
            <Link to="/activity" className="text-link">
              View all <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>
          {recentActivity.length ? (
            <div className="mini-list">
              {recentActivity.map((item, idx) => (
                <div className="activity-row" key={`${item.created_at}-${idx}`}>
                  <ActivityIconBadge action={item.action} />
                  <div className="activity-copy">
                    <strong>{item.action}</strong>
                    <span>{item.details}</span>
                  </div>
                  <time className="activity-time" dateTime={item.created_at}>
                    {formatTimeByPref(item.created_at, prefs.timeDisplay)}
                  </time>
                </div>
              ))}
            </div>
          ) : (
            <Empty
              icon={Activity}
              title="No activity recorded yet"
              text="Actions like creating projects, running pipelines, and updating deployments appear here."
            />
          )}
        </article>

        <article className="panel">
          <div className="panel-head">
            <div>
              <h2>Quick Actions</h2>
              <p>Jump straight into common DevOps workflows</p>
            </div>
          </div>
          <div className="panel-body">
            <div className="quick-actions-grid">
              <Link to="/projects" className="quick-link">
                <div className="quick-icon tone-blue" aria-hidden="true">
                  <Layers3 size={18} />
                </div>
                <div className="quick-copy">
                  <strong>Projects</strong>
                  <small>Manage apps</small>
                </div>
                <ArrowUpRight size={15} className="quick-arrow" aria-hidden="true" />
              </Link>

              <Link to="/pipelines" className="quick-link">
                <div className="quick-icon tone-violet" aria-hidden="true">
                  <GitBranch size={18} />
                </div>
                <div className="quick-copy">
                  <strong>Pipelines</strong>
                  <small>Track builds</small>
                </div>
                <ArrowUpRight size={15} className="quick-arrow" aria-hidden="true" />
              </Link>

              <Link to="/deployments" className="quick-link">
                <div className="quick-icon tone-green" aria-hidden="true">
                  <Container size={18} />
                </div>
                <div className="quick-copy">
                  <strong>Deployments</strong>
                  <small>Release health</small>
                </div>
                <ArrowUpRight size={15} className="quick-arrow" aria-hidden="true" />
              </Link>

              <Link to="/activity" className="quick-link">
                <div className="quick-icon tone-amber" aria-hidden="true">
                  <Activity size={18} />
                </div>
                <div className="quick-copy">
                  <strong>Audit Trail</strong>
                  <small>Review events</small>
                </div>
                <ArrowUpRight size={15} className="quick-arrow" aria-hidden="true" />
              </Link>
            </div>

            <div className="info-callout">
              <Clock3 size={16} aria-hidden="true" />
              <span>
                All dashboard metrics and charts reflect live records stored in your local MySQL
                database. This local setup tracks deployment records and does not run remote Docker
                commands.
              </span>
            </div>
          </div>
        </article>
      </section>

      {/* Recent Projects & Pipeline Activity */}
      <section className="dashboard-lower-grid">
        <article className="panel">
          <div className="panel-head">
            <div>
              <h2>Recent Projects</h2>
              <p>Latest applications in your catalog</p>
            </div>
            <Link to="/projects" className="text-link">
              Manage <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>
          {projects.length ? (
            <div className="mini-list">
              {projects.map((proj) => (
                <div className="mini-row" key={proj.id}>
                  <div className="mini-row-left">
                    <div className="entity-symbol" aria-hidden="true">
                      {proj.name?.[0]?.toUpperCase() || 'P'}
                    </div>
                    <div className="mini-row-copy">
                      <strong>{proj.name}</strong>
                      <small>{proj.description || proj.repository_url || 'No description provided'}</small>
                    </div>
                  </div>
                  <div className="mini-row-right">
                    <EnvBadge value={proj.environment} />
                    <Status value={proj.status} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <Empty
              icon={Layers3}
              title="No projects yet"
              text="Create your first project to organize builds and deployments."
              action={
                <Link to="/projects?new=1" className="primary-btn btn-sm">
                  <Plus size={14} aria-hidden="true" /> Create project
                </Link>
              }
            />
          )}
        </article>

        <article className="panel">
          <div className="panel-head">
            <div>
              <h2>Recent Pipeline Runs</h2>
              <p>Latest CI/CD records across projects</p>
            </div>
            <Link to="/pipelines" className="text-link">
              View runs <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>
          {recentPipelines.length ? (
            <div className="mini-list">
              {recentPipelines.map((run) => {
                const sha = formatShortSha(run.commit_hash);
                return (
                  <div className="mini-row" key={run.id}>
                    <div className="mini-row-left">
                      <div className="entity-symbol violet" aria-hidden="true">
                        <GitBranch size={16} />
                      </div>
                      <div className="mini-row-copy">
                        <strong>{run.project_name}</strong>
                        <small>
                          {run.branch_name}
                          {sha ? ` · ${sha}` : ''}
                          {run.image_tag ? ` · ${run.image_tag}` : ''}
                        </small>
                      </div>
                    </div>
                    <div className="mini-row-right">
                      <Status value={run.status} />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <Empty
              icon={GitBranch}
              title="No pipeline runs yet"
              text="Record a pipeline run to monitor build and deployment history."
              action={
                <Link to="/pipelines" className="secondary-btn btn-sm">
                  Go to Pipelines
                </Link>
              }
            />
          )}
        </article>
      </section>
    </>
  );
}
