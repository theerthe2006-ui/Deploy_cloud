import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Box,
  Check,
  Container,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileTerminal,
  GitBranch,
  GitCommitHorizontal,
  Layers3,
  LoaderCircle,
  Play,
  Plus,
  RefreshCw,
  Save,
  Settings,
  SlidersHorizontal,
  Trash2,
  XCircle,
} from 'lucide-react';
import api, { messageOf } from '../services/api';
import { useToast } from '../context/ToastContext';
import { PROJECT_WORKSPACE_TABS } from '../config/navigation';
import {
  ConfirmDialog,
  Empty,
  EnvBadge,
  MetricCard,
  Notice,
  Spinner,
  Status,
  TableRegion,
} from '../components/UI';
import {
  formatDate,
  formatDateTime,
  formatDuration,
  formatShortSha,
  formatTimeByPref,
  getPreferences,
  getRepoLabel,
} from '../utils/format';

export default function ProjectWorkspace({ tab = 'overview' }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const prefs = getPreferences();

  const [project, setProject] = useState(null);
  const [pipelines, setPipelines] = useState([]);
  const [deployments, setDeployments] = useState([]);
  const [envVars, setEnvVars] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Project settings form
  const [settingsForm, setSettingsForm] = useState(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Env var form & inline edit
  const [envForm, setEnvForm] = useState({
    var_key: '',
    var_value: '',
    environment: 'development',
    is_masked: false,
    description: '',
  });
  const [editingEnvId, setEditingEnvId] = useState(null);
  const [editingEnvValue, setEditingEnvValue] = useState('');
  const [savingEnv, setSavingEnv] = useState(false);
  const [revealedIds, setRevealedIds] = useState({});

  const [localSource, setLocalSource] = useState(null);
  const [rebuilding, setRebuilding] = useState(false);
  const [rebuildStatus, setRebuildStatus] = useState(null);
  const [rebuildLogs, setRebuildLogs] = useState([]);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [projRes, pipeRes, depRes, envRes] = await Promise.all([
        api.get(`/projects/${id}`),
        api.get('/pipelines', { params: { project_id: id } }),
        api.get('/deployments', { params: { project_id: id } }),
        api.get(`/projects/${id}/env`),
      ]);
      const p = projRes.data?.project;
      setProject(p);
      setSettingsForm({
        name: p?.name || '',
        repository_url: p?.repository_url || '',
        description: p?.description || '',
        environment: p?.environment || 'development',
        status: p?.status || 'active',
      });
      setPipelines(pipeRes.data?.items || []);
      setDeployments(depRes.data?.items || []);
      setEnvVars(envRes.data?.items || []);

      if (p?.workspace_rel_path) {
        api
          .get(`/local-deploy/projects/${id}/files`)
          .then((res) => setLocalSource(res.data))
          .catch(() => setLocalSource(null));
      } else {
        setLocalSource(null);
      }
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const stats = useMemo(() => {
    const depHealthy = deployments.filter((d) => d.status === 'healthy').length;
    const depFailed = deployments.filter((d) => d.status === 'failed').length;
    const pipeRunning = pipelines.filter((p) => p.status === 'running' || p.status === 'queued').length;
    const pipeSuccess = pipelines.filter((p) => p.status === 'success').length;
    return {
      depTotal: deployments.length,
      depHealthy,
      depFailed,
      pipeTotal: pipelines.length,
      pipeRunning,
      pipeSuccess,
      envTotal: envVars.length,
    };
  }, [pipelines, deployments, envVars]);

  async function handleSaveSettings(e) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const { data } = await api.put(`/projects/${id}`, {
        name: settingsForm.name.trim(),
        repository_url: settingsForm.repository_url.trim(),
        description: settingsForm.description.trim(),
        environment: settingsForm.environment,
        status: settingsForm.status,
      });
      setProject(data.project);
      toast.success('Project settings saved.');
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleDeleteProject() {
    setDeleting(true);
    try {
      await api.delete(`/projects/${id}`);
      toast.success(`Project "${project?.name}" deleted.`);
      navigate('/projects');
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setDeleting(false);
    }
  }

  async function pollLocalJob(jobId) {
    let since = 0;
    while (true) {
      const { data } = await api.get(`/local-deploy/jobs/${jobId}`, { params: { since } });
      if (data.logs?.length) {
        since = data.totalLogs;
        setRebuildLogs((prev) => [...prev, ...data.logs]);
      }
      if (data.status !== 'running') return data;
      // eslint-disable-next-line no-await-in-loop
      await new Promise((r) => setTimeout(r, 900));
    }
  }

  async function handleQuickBuild() {
    if (project?.workspace_rel_path) {
      setRebuilding(true);
      setRebuildStatus('running');
      setRebuildLogs([{ ts: new Date().toISOString(), stream: 'stdout', line: 'Starting Docker rebuild & redeploy…' }]);
      try {
        const { data: buildStart } = await api.post(`/local-deploy/projects/${id}/build`, {});
        const buildFinal = await pollLocalJob(buildStart.jobId);
        if (buildFinal?.status !== 'success') {
          setRebuildStatus('failed');
          toast.error(buildFinal?.error || 'Docker build failed.');
          loadWorkspace();
          return;
        }
        const { data: depStart } = await api.post(`/local-deploy/projects/${id}/deploy`, {
          imageTag: buildStart.imageTag,
          pipelineId: buildStart.pipelineId,
        });
        const depFinal = await pollLocalJob(depStart.jobId);
        if (depFinal?.status === 'healthy') {
          setRebuildStatus('healthy');
          toast.success(`Redeployed at ${depFinal.result?.endpointUrl || 'container'}`);
        } else {
          setRebuildStatus('failed');
          toast.error(depFinal?.error || 'Container deployment failed.');
        }
        loadWorkspace();
      } catch (err) {
        setRebuildStatus('failed');
        toast.error(messageOf(err));
      } finally {
        setRebuilding(false);
      }
      return;
    }

    try {
      await api.post('/pipelines', {
        project_id: Number(id),
        branch_name: 'main',
        image_tag: `build-${Date.now().toString().slice(-4)}`,
      });
      toast.success('New pipeline run recorded.');
      loadWorkspace();
    } catch (err) {
      toast.error(messageOf(err));
    }
  }

  async function handlePipelineStatus(runId, status) {
    try {
      await api.patch(`/pipelines/${runId}`, { status });
      toast.success(`Build #${runId} marked ${status}.`);
      loadWorkspace();
    } catch (err) {
      toast.error(messageOf(err));
    }
  }

  async function handleDeploymentStatus(depId, status) {
    try {
      await api.patch(`/deployments/${depId}`, { status });
      toast.success(`Deployment #${depId} marked ${status.replace('_', ' ')}.`);
      loadWorkspace();
    } catch (err) {
      toast.error(messageOf(err));
    }
  }

  async function handleAddEnv(e) {
    e.preventDefault();
    setSavingEnv(true);
    try {
      await api.post(`/projects/${id}/env`, {
        var_key: envForm.var_key.trim(),
        var_value: envForm.var_value,
        environment: envForm.environment,
        is_masked: envForm.is_masked,
        description: envForm.description.trim() || undefined,
      });
      setEnvForm({
        var_key: '',
        var_value: '',
        environment: project?.environment || 'development',
        is_masked: false,
        description: '',
      });
      toast.success('Environment variable added.');
      loadWorkspace();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setSavingEnv(false);
    }
  }

  async function handleUpdateEnv(ev) {
    try {
      await api.put(`/projects/${id}/env/${ev.id}`, {
        var_value: editingEnvValue,
      });
      toast.success(`Updated ${ev.var_key}.`);
      setEditingEnvId(null);
      loadWorkspace();
    } catch (err) {
      toast.error(messageOf(err));
    }
  }

  async function handleDeleteEnv(envId, key) {
    try {
      await api.delete(`/projects/${id}/env/${envId}`);
      toast.success(`Deleted ${key}.`);
      loadWorkspace();
    } catch (err) {
      toast.error(messageOf(err));
    }
  }

  async function copyText(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      toast.info(`${label} copied.`);
    } catch {
      toast.error('Clipboard unavailable.');
    }
  }

  if (loading && !project) {
    return <Spinner label="Loading project workspace…" />;
  }

  if (error || !project) {
    return (
      <section className="panel" style={{ padding: 28 }}>
        <Notice type="error">{error || 'Project not found or you do not have access.'}</Notice>
        <div style={{ marginTop: 16 }}>
          <Link to="/projects" className="secondary-btn btn-sm">
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Back to Projects</span>
          </Link>
        </div>
      </section>
    );
  }

  return (
    <>
      <div className="workspace-header">
        <div className="workspace-header-left">
          <Link to="/projects" className="back-link">
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Projects</span>
          </Link>
          <div className="workspace-title-row">
            <div className="entity-symbol workspace-symbol" aria-hidden="true">
              {project.name?.[0]?.toUpperCase() || 'P'}
            </div>
            <div>
              <h1>{project.name}</h1>
              <div className="workspace-meta">
                <span className="mono muted">ID #{project.id}</span>
                <span>·</span>
                <EnvBadge value={project.environment} />
                <Status value={project.status} />
                <span className="muted">Owner: {project.owner_name || '—'}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="page-title-action">
          <button type="button" className="secondary-btn btn-sm" onClick={loadWorkspace}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <button type="button" className="primary-btn btn-sm" onClick={handleQuickBuild}>
            <Play size={14} aria-hidden="true" />
            <span>Record build</span>
          </button>
        </div>
      </div>

      {/* Horizontal Project Workspace Tabs */}
      <nav className="workspace-tabs" aria-label="Project workspace sections">
        {PROJECT_WORKSPACE_TABS.map((t) => {
          const to = t.path ? `/projects/${id}/${t.path}` : `/projects/${id}`;
          return (
            <NavLink
              key={t.id}
              to={to}
              end={!t.path}
              className={({ isActive }) => `workspace-tab ${isActive ? 'active' : ''}`}
            >
              {t.label}
              {t.id === 'builds' && stats.pipeTotal > 0 && (
                <span className="tab-count">{stats.pipeTotal}</span>
              )}
              {t.id === 'deployments' && stats.depTotal > 0 && (
                <span className="tab-count">{stats.depTotal}</span>
              )}
              {t.id === 'env' && stats.envTotal > 0 && (
                <span className="tab-count">{stats.envTotal}</span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* TAB: OVERVIEW */}
      {tab === 'overview' && (
        <>
          <section className="metric-grid" aria-label="Project summary metrics">
            <MetricCard
              label="Total Builds"
              value={stats.pipeTotal}
              subtitle={`${stats.pipeSuccess} successful · ${stats.pipeRunning} running`}
              icon={GitBranch}
              tone="blue"
            />
            <MetricCard
              label="Deployments"
              value={stats.depTotal}
              subtitle={`${stats.depHealthy} healthy · ${stats.depFailed} failed`}
              icon={Container}
              tone="green"
            />
            <MetricCard
              label="Environment Variables"
              value={stats.envTotal}
              subtitle="Stored in MySQL config table"
              icon={SlidersHorizontal}
              tone="cyan"
            />
            <MetricCard
              label="Target Environment"
              value={project.environment.charAt(0).toUpperCase() + project.environment.slice(1)}
              subtitle={`Created ${formatDate(project.created_at)}`}
              icon={Layers3}
              tone="violet"
            />
          </section>

          <div className="dashboard-lower-grid">
            <section className="panel">
              <div className="panel-head">
                <div>
                  <h2>Project Summary</h2>
                  <p>Metadata persisted in MySQL</p>
                </div>
              </div>
              <div className="panel-body">
                <div className="detail-grid">
                  <div className="detail-item span-2">
                    <small>Description</small>
                    <span>{project.description || 'No description provided yet.'}</span>
                  </div>
                  <div className="detail-item span-2">
                    <small>Repository</small>
                    {project.repository_url ? (
                      <a href={project.repository_url} target="_blank" rel="noreferrer">
                        {project.repository_url} <ExternalLink size={12} aria-hidden="true" />
                      </a>
                    ) : (
                      <span className="muted">Not connected</span>
                    )}
                  </div>
                  <div className="detail-item">
                    <small>Owner</small>
                    <span>{project.owner_name || '—'}</span>
                  </div>
                  <div className="detail-item">
                    <small>Last Updated</small>
                    <span>{formatDateTime(project.updated_at || project.created_at)}</span>
                  </div>
                </div>
              </div>
            </section>

            <section className="panel">
              <div className="panel-head">
                <div>
                  <h2>Latest Releases</h2>
                  <p>Recent deployments for this project</p>
                </div>
                <Link to={`/projects/${id}/deployments`} className="text-link">
                  View all
                </Link>
              </div>
              {deployments.length ? (
                <div className="mini-list">
                  {deployments.slice(0, 4).map((d) => (
                    <div className="mini-row" key={d.id}>
                      <div className="mini-row-left">
                        <div className="mini-row-copy">
                          <strong className="mono">{d.image_tag}</strong>
                          <small>{formatTimeByPref(d.deployed_at || d.created_at, prefs.timeDisplay)}</small>
                        </div>
                      </div>
                      <div className="mini-row-right">
                        <EnvBadge value={d.environment} />
                        <Status value={d.status} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <Empty
                  icon={Container}
                  title="No deployments yet"
                  text="Create a deployment from the Deployments page to track releases here."
                />
              )}
            </section>
          </div>
        </>
      )}

      {/* TAB: SOURCE CODE */}
      {tab === 'source' && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>{localSource?.hasLocalWorkspace ? 'Local Uploaded Workspace' : 'Source Code Repository'}</h2>
              <p>
                {localSource?.hasLocalWorkspace
                  ? 'Uploaded project files, detected framework, and Docker build configuration'
                  : 'Linked Git repository and recent commit references tracked in builds'}
              </p>
            </div>
            {localSource?.hasLocalWorkspace && (
              <button
                type="button"
                className="primary-btn btn-sm"
                onClick={handleQuickBuild}
                disabled={rebuilding}
              >
                {rebuilding ? <LoaderCircle size={14} className="spin" /> : <Play size={14} />}
                <span>{rebuilding ? 'Rebuilding…' : 'Rebuild & Redeploy'}</span>
              </button>
            )}
          </div>
          <div className="panel-body">
            {rebuildStatus && (
              <div className="terminal-box" style={{ marginBottom: 18 }}>
                <div className="terminal-bar">
                  <FileTerminal size={14} />
                  <span>Rebuild &amp; Redeploy Output ({rebuildStatus})</span>
                </div>
                <pre className="terminal-pre">
                  {rebuildLogs.map((entry, idx) => (
                    <div key={idx} className={entry.stream === 'stderr' ? 'log-line-err' : 'log-line'}>
                      <span className="log-ts">{entry.ts.slice(11, 19)}</span>
                      <span>{entry.line}</span>
                    </div>
                  ))}
                </pre>
              </div>
            )}

            {localSource?.hasLocalWorkspace ? (
              <div className="detection-grid" style={{ marginBottom: 18 }}>
                <div className="detail-card">
                  <h4>Workspace &amp; Docker Metadata</h4>
                  <div className="kv-list" style={{ marginTop: 10 }}>
                    <div>
                      <span>Source Type</span>
                      <code>{project.source_type}</code>
                    </div>
                    <div>
                      <span>Detected Framework</span>
                      <code>{project.detected_framework || 'custom'}</code>
                    </div>
                    <div>
                      <span>Build Context</span>
                      <code>{project.build_context || '.'}</code>
                    </div>
                    <div>
                      <span>Dockerfile Path</span>
                      <code>{project.dockerfile_path || 'Dockerfile'}</code>
                    </div>
                    <div>
                      <span>Application Port</span>
                      <code>{project.app_port || 3000}</code>
                    </div>
                    <div>
                      <span>Uploaded Files</span>
                      <code>{project.source_file_count || localSource.files?.length || 0}</code>
                    </div>
                  </div>
                </div>
                <div className="detail-card">
                  <h4>Workspace Files ({localSource.files?.length || 0})</h4>
                  <div className="file-preview-list">
                    {(localSource.files || []).map((f) => (
                      <div key={f} className="file-preview-item">
                        <span className="mono">{f}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : project.repository_url ? (
              <div className="repo-banner">
                <div>
                  <strong className="mono">{getRepoLabel(project.repository_url)}</strong>
                  <p className="muted" style={{ marginTop: 4 }}>{project.repository_url}</p>
                </div>
                <div className="page-actions-row">
                  <button
                    type="button"
                    className="secondary-btn btn-sm"
                    onClick={() => copyText(project.repository_url, 'Repository URL')}
                  >
                    <Copy size={14} aria-hidden="true" />
                    <span>Copy URL</span>
                  </button>
                  <a
                    href={project.repository_url}
                    target="_blank"
                    rel="noreferrer"
                    className="primary-btn btn-sm"
                  >
                    <ExternalLink size={14} aria-hidden="true" />
                    <span>Open Repo</span>
                  </a>
                </div>
              </div>
            ) : (
              <Notice type="info">
                No Git repository URL is configured for this project. Add one in the{' '}
                <Link to={`/projects/${id}/settings`} className="text-link">Settings</Link> tab.
              </Notice>
            )}

            <h3 style={{ marginTop: 22, marginBottom: 12, fontSize: 14 }}>
              Branches &amp; Commits Recorded in Builds
            </h3>
            {pipelines.length ? (
              <TableRegion label="Recorded commits" compact={prefs.compactTables}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Build</th>
                      <th>Branch</th>
                      <th>Commit SHA</th>
                      <th>Status</th>
                      <th>Recorded</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pipelines.map((run) => (
                      <tr key={run.id}>
                        <td className="mono">#{run.id}</td>
                        <td>
                          <span className="code-chip">{run.branch_name}</span>
                        </td>
                        <td>
                          {run.commit_hash ? (
                            <span className="code-chip">
                              <GitCommitHorizontal size={12} aria-hidden="true" />
                              {formatShortSha(run.commit_hash)}
                            </span>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                        <td>
                          <Status value={run.status} />
                        </td>
                        <td className="cell-muted">
                          {formatTimeByPref(run.created_at, prefs.timeDisplay)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableRegion>
            ) : (
              <Empty
                icon={GitBranch}
                title="No commit references yet"
                text="Record a build with a branch and commit SHA to inspect history here."
              />
            )}
          </div>
        </section>
      )}

      {/* TAB: BUILDS */}
      {tab === 'builds' && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Builds &amp; Pipeline Runs</h2>
              <p>Execution records belonging to {project.name}</p>
            </div>
            <button type="button" className="primary-btn btn-sm" onClick={handleQuickBuild}>
              <Play size={14} aria-hidden="true" />
              <span>Record build</span>
            </button>
          </div>
          {pipelines.length ? (
            <TableRegion label="Project builds table" compact={prefs.compactTables}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Branch</th>
                    <th>Commit</th>
                    <th>Image Tag</th>
                    <th>Status</th>
                    <th>Duration</th>
                    <th className="right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pipelines.map((run) => (
                    <tr key={run.id}>
                      <td className="mono">#{run.id}</td>
                      <td>
                        <span className="code-chip">{run.branch_name}</span>
                      </td>
                      <td className="mono">{formatShortSha(run.commit_hash) || '—'}</td>
                      <td>
                        <span className="code-chip">{run.image_tag || '—'}</span>
                      </td>
                      <td>
                        <Status value={run.status} />
                      </td>
                      <td className="cell-muted">{formatDuration(run.duration_seconds)}</td>
                      <td className="right">
                        <div className="table-actions">
                          {(run.status === 'running' || run.status === 'queued') && (
                            <>
                              <button
                                type="button"
                                className="icon-btn success"
                                title="Mark successful"
                                onClick={() => handlePipelineStatus(run.id, 'success')}
                              >
                                <Check size={14} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className="icon-btn danger"
                                title="Mark failed"
                                onClick={() => handlePipelineStatus(run.id, 'failed')}
                              >
                                <XCircle size={14} aria-hidden="true" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableRegion>
          ) : (
            <Empty
              icon={GitBranch}
              title="No builds recorded"
              text="Click Record build above or manage runs from the CI/CD Pipelines page."
            />
          )}
        </section>
      )}

      {/* TAB: DEPLOYMENTS */}
      {tab === 'deployments' && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Deployments</h2>
              <p>Release records scoped to {project.name}</p>
            </div>
            <Link to="/deployments" className="secondary-btn btn-sm">
              <Plus size={14} aria-hidden="true" />
              <span>Manage in Deployment History</span>
            </Link>
          </div>
          {deployments.length ? (
            <TableRegion label="Project deployments" compact={prefs.compactTables}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Environment</th>
                    <th>Image Tag</th>
                    <th>Status</th>
                    <th>Endpoint</th>
                    <th>Timestamp</th>
                    <th className="right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {deployments.map((d) => (
                    <tr key={d.id}>
                      <td className="mono">#{d.id}</td>
                      <td>
                        <EnvBadge value={d.environment} />
                      </td>
                      <td>
                        <span className="code-chip">{d.image_tag}</span>
                      </td>
                      <td>
                        <Status value={d.status} />
                      </td>
                      <td>
                        {d.endpoint_url ? (
                          <a href={d.endpoint_url} target="_blank" rel="noreferrer" className="text-link">
                            Open <ExternalLink size={12} aria-hidden="true" />
                          </a>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td className="cell-muted">
                        {formatTimeByPref(d.deployed_at || d.created_at, prefs.timeDisplay)}
                      </td>
                      <td className="right">
                        <div className="table-actions">
                          {d.status !== 'healthy' && (
                            <button
                              type="button"
                              className="icon-btn success"
                              title="Mark healthy"
                              onClick={() => handleDeploymentStatus(d.id, 'healthy')}
                            >
                              <Check size={14} aria-hidden="true" />
                            </button>
                          )}
                          {d.status !== 'failed' && (
                            <button
                              type="button"
                              className="icon-btn danger"
                              title="Mark failed"
                              onClick={() => handleDeploymentStatus(d.id, 'failed')}
                            >
                              <XCircle size={14} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableRegion>
          ) : (
            <Empty
              icon={Container}
              title="No deployments yet"
              text="Create a deployment record targeting this project."
            />
          )}
        </section>
      )}

      {/* TAB: CONTAINERS (HONEST COMING SOON + TRACKED IMAGES) */}
      {tab === 'containers' && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Containers &amp; Runtime Status</h2>
              <p>Tracked image tags from deployments (live Docker daemon integration coming soon)</p>
            </div>
            <span className="nav-tag-planned large">Coming Soon</span>
          </div>
          <div className="panel-body">
            <Notice type="warning">
              Live container start/stop/exec and CPU/memory streaming are <strong>not yet connected</strong> to
              a Docker daemon. Below are the container image versions currently tracked in MySQL for this project.
            </Notice>
            <div style={{ marginTop: 16 }}>
              {deployments.length ? (
                <TableRegion label="Tracked container images" compact={prefs.compactTables}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Image Tag</th>
                        <th>Environment</th>
                        <th>Tracked State</th>
                        <th>Last Updated</th>
                      </tr>
                    </thead>
                    <tbody>
                      {deployments.map((d) => (
                        <tr key={d.id}>
                          <td>
                            <span className="code-chip">{d.image_tag}</span>
                          </td>
                          <td>
                            <EnvBadge value={d.environment} />
                          </td>
                          <td>
                            <Status value={d.status} />
                          </td>
                          <td className="cell-muted">
                            {formatTimeByPref(d.deployed_at || d.created_at, prefs.timeDisplay)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableRegion>
              ) : (
                <Empty
                  icon={Box}
                  title="No tracked container images"
                  text="Deployments with Docker image tags will appear here."
                />
              )}
            </div>
          </div>
        </section>
      )}

      {/* TAB: LOGS */}
      {tab === 'logs' && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Tracked Project Logs</h2>
              <p>Chronological lifecycle log synthesized from pipeline and deployment MySQL records</p>
            </div>
            <FileTerminal size={17} className="panel-head-icon" aria-hidden="true" />
          </div>
          <div className="panel-body">
            <div className="terminal-card">
              <div className="terminal-top">
                <span className="terminal-dot" />
                <span className="terminal-dot" />
                <span className="terminal-dot" />
                <small>{project.name.toLowerCase().replace(/\s+/g, '-')}.log · TRACKED RECORDS</small>
              </div>
              <div className="terminal-lines">
                <p className="term-muted">
                  [INFO] Displaying tracked database events for project #{project.id} (no live stdout stream attached).
                </p>
                {pipelines.map((pi) => (
                  <p
                    key={`pi-${pi.id}`}
                    className={pi.status === 'failed' ? 'term-err' : pi.status === 'success' ? 'term-ok' : ''}
                  >
                    [{formatDateTime(pi.started_at || pi.created_at)}] BUILD #{pi.id} branch={pi.branch_name} tag={pi.image_tag || 'latest'} status={pi.status}
                  </p>
                ))}
                {deployments.map((d) => (
                  <p
                    key={`dep-${d.id}`}
                    className={d.status === 'failed' ? 'term-err' : d.status === 'healthy' ? 'term-ok' : ''}
                  >
                    [{formatDateTime(d.deployed_at || d.created_at)}] DEPLOY #{d.id} env={d.environment} tag={d.image_tag} status={d.status}
                  </p>
                ))}
                {!pipelines.length && !deployments.length && (
                  <p className="term-muted">No build or deployment records exist yet for this project.</p>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* TAB: ENVIRONMENT VARIABLES (REAL MYSQL CRUD) */}
      {tab === 'env' && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Environment Variables</h2>
              <p>Non-secret configuration key/value pairs stored in MySQL (`project_env_vars`)</p>
            </div>
          </div>
          <div className="panel-body">
            <form className="env-inline-form" onSubmit={handleAddEnv}>
              <input
                required
                placeholder="KEY_NAME"
                value={envForm.var_key}
                onChange={(e) => setEnvForm({ ...envForm, var_key: e.target.value.toUpperCase() })}
                aria-label="Variable key"
              />
              <input
                placeholder="Value"
                value={envForm.var_value}
                onChange={(e) => setEnvForm({ ...envForm, var_value: e.target.value })}
                aria-label="Variable value"
              />
              <select
                value={envForm.environment}
                onChange={(e) => setEnvForm({ ...envForm, environment: e.target.value })}
                aria-label="Environment"
              >
                <option value="development">Development</option>
                <option value="staging">Staging</option>
                <option value="production">Production</option>
              </select>
              <label className="checkbox-inline">
                <input
                  type="checkbox"
                  checked={envForm.is_masked}
                  onChange={(e) => setEnvForm({ ...envForm, is_masked: e.target.checked })}
                />
                <span>Mask</span>
              </label>
              <button type="submit" className="primary-btn btn-sm" disabled={savingEnv}>
                {savingEnv ? <LoaderCircle size={14} className="spin" /> : <Plus size={14} />}
                <span>Add</span>
              </button>
            </form>

            <div style={{ marginTop: 18 }}>
              {envVars.length ? (
                <TableRegion label="Project environment variables" compact={prefs.compactTables}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Key</th>
                        <th>Value</th>
                        <th>Environment</th>
                        <th>Updated</th>
                        <th className="right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {envVars.map((ev) => {
                        const revealed = Boolean(revealedIds[ev.id]);
                        return (
                          <tr key={ev.id}>
                            <td className="mono">
                              <strong>{ev.var_key}</strong>
                            </td>
                            <td className="mono">
                              {editingEnvId === ev.id ? (
                                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                  <input
                                    type={ev.is_masked ? 'password' : 'text'}
                                    value={editingEnvValue}
                                    onChange={(e) => setEditingEnvValue(e.target.value)}
                                    style={{ height: 30, padding: '0 8px', width: 200 }}
                                    aria-label={`Edit value for ${ev.var_key}`}
                                  />
                                  <button
                                    type="button"
                                    className="primary-btn btn-sm"
                                    onClick={() => handleUpdateEnv(ev)}
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    className="secondary-btn btn-sm"
                                    onClick={() => setEditingEnvId(null)}
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : ev.is_masked && !revealed ? (
                                '••••••••••••'
                              ) : (
                                ev.var_value || '—'
                              )}
                            </td>
                            <td>
                              <EnvBadge value={ev.environment} />
                            </td>
                            <td className="cell-muted">
                              {formatTimeByPref(ev.updated_at, prefs.timeDisplay)}
                            </td>
                            <td className="right">
                              <div className="table-actions">
                                {Boolean(ev.is_masked) && (
                                  <button
                                    type="button"
                                    className="icon-btn"
                                    title={revealed ? 'Hide value' : 'Reveal value'}
                                    onClick={() =>
                                      setRevealedIds((prev) => ({
                                        ...prev,
                                        [ev.id]: !prev[ev.id],
                                      }))
                                    }
                                  >
                                    {revealed ? <EyeOff size={14} /> : <Eye size={14} />}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="icon-btn info"
                                  title="Edit value"
                                  onClick={() => {
                                    setEditingEnvId(ev.id);
                                    setEditingEnvValue(ev.var_value || '');
                                  }}
                                >
                                  <Save size={14} aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  className="icon-btn danger"
                                  title="Delete variable"
                                  onClick={() => handleDeleteEnv(ev.id, ev.var_key)}
                                >
                                  <Trash2 size={14} aria-hidden="true" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </TableRegion>
              ) : (
                <Empty
                  icon={SlidersHorizontal}
                  title="No environment variables configured"
                  text="Add configuration keys above. Do not store production secrets here; Secrets Management is coming soon."
                />
              )}
            </div>
          </div>
        </section>
      )}

      {/* TAB: SETTINGS */}
      {tab === 'settings' && settingsForm && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>
                <Settings size={17} aria-hidden="true" />
                Project Settings
              </h2>
              <p>Update project metadata or permanently remove this workspace</p>
            </div>
          </div>
          <div className="panel-body">
            <form className="form-grid" onSubmit={handleSaveSettings} style={{ maxWidth: 680 }}>
              <div className="field span-2">
                <label htmlFor="ws-name">Project name</label>
                <input
                  id="ws-name"
                  required
                  minLength={3}
                  maxLength={140}
                  value={settingsForm.name}
                  onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })}
                />
              </div>
              <div className="field span-2">
                <label htmlFor="ws-repo">Repository URL</label>
                <input
                  id="ws-repo"
                  type="url"
                  value={settingsForm.repository_url}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, repository_url: e.target.value })
                  }
                  placeholder="https://github.com/organization/repo"
                />
              </div>
              <div className="field span-2">
                <label htmlFor="ws-desc">Description</label>
                <textarea
                  id="ws-desc"
                  rows={3}
                  value={settingsForm.description}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, description: e.target.value })
                  }
                />
              </div>
              <div className="field">
                <label htmlFor="ws-env">Environment</label>
                <select
                  id="ws-env"
                  value={settingsForm.environment}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, environment: e.target.value })
                  }
                >
                  <option value="development">Development</option>
                  <option value="staging">Staging</option>
                  <option value="production">Production</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="ws-status">Status</label>
                <select
                  id="ws-status"
                  value={settingsForm.status}
                  onChange={(e) => setSettingsForm({ ...settingsForm, status: e.target.value })}
                >
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div className="form-actions span-2" style={{ justifyContent: 'space-between' }}>
                <button
                  type="button"
                  className="danger-btn btn-sm"
                  onClick={() => setDeleteOpen(true)}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  <span>Delete project</span>
                </button>
                <button type="submit" className="primary-btn" disabled={savingSettings}>
                  {savingSettings ? (
                    <LoaderCircle size={15} className="spin" />
                  ) : (
                    <Save size={15} aria-hidden="true" />
                  )}
                  <span>{savingSettings ? 'Saving…' : 'Save changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </section>
      )}

      {deleteOpen && (
        <ConfirmDialog
          title="Delete project?"
          message={`Permanently delete "${project.name}" and all linked builds, deployments, and environment variables?`}
          confirmLabel="Delete project"
          busy={deleting}
          onCancel={() => setDeleteOpen(false)}
          onConfirm={handleDeleteProject}
        />
      )}
    </>
  );
}
