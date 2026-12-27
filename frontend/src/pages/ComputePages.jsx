import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Box,
  Container,
  ExternalLink,
  Globe,
  Layers3,
  Package,
  RefreshCw,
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
import { formatTimeByPref, getPreferences } from '../utils/format';

export function ContainersPage() {
  const prefs = getPreferences();
  const [deployments, setDeployments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/deployments');
      setDeployments(data.items || []);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <>
      <PageTitle
        eyebrow="COMPUTE · COMING SOON"
        title="Containers"
        description="Live Docker daemon runtime inspection is coming soon. Tracked deployment image records are displayed below."
        action={
          <span className="nav-tag-planned large">Coming Soon</span>
        }
      />

      <Notice type="warning">
        Live container start, stop, restart, shell exec, and CPU/memory telemetry require a
        connected Docker daemon agent, which is not enabled in this local-first tracking setup.
        All rows below reflect real deployment records stored in MySQL.
      </Notice>

      {error && <Notice type="error">{error}</Notice>}

      <section className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <div>
            <h2>Tracked Container Image Deployments</h2>
            <p>Reference view derived from Deployment History</p>
          </div>
          <button type="button" className="secondary-btn btn-sm" onClick={load} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        {loading ? (
          <Spinner label="Loading tracked deployments…" />
        ) : !deployments.length ? (
          <Empty
            icon={Box}
            title="No tracked deployments"
            text="Record deployments with image tags to see them referenced here."
            action={
              <Link to="/deployments" className="primary-btn btn-sm">
                Go to Deployment History
              </Link>
            }
          />
        ) : (
          <TableRegion label="Tracked containers table" compact={prefs.compactTables}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Image Tag</th>
                  <th>Environment</th>
                  <th>Tracked Status</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {deployments.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <Link to={`/projects/${d.project_id}/containers`} className="entity-link">
                        <strong>{d.project_name}</strong>
                      </Link>
                    </td>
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
        )}
      </section>
    </>
  );
}

export function RegistryPage() {
  const prefs = getPreferences();
  const [pipelines, setPipelines] = useState([]);
  const [deployments, setDeployments] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [piRes, depRes] = await Promise.all([api.get('/pipelines'), api.get('/deployments')]);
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

  const images = useMemo(() => {
    const map = new Map();
    const upsert = (projectId, projectName, tag, source, status, ts) => {
      if (!tag) return;
      const key = `${projectId}::${tag}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          projectId,
          projectName,
          tag,
          pipelineCount: 0,
          deploymentCount: 0,
          latestStatus: status,
          lastSeen: ts,
        });
      }
      const entry = map.get(key);
      if (source === 'pipeline') entry.pipelineCount += 1;
      else entry.deploymentCount += 1;
      if (ts && (!entry.lastSeen || new Date(ts) > new Date(entry.lastSeen))) {
        entry.lastSeen = ts;
        entry.latestStatus = status;
      }
    };

    pipelines.forEach((p) =>
      upsert(p.project_id, p.project_name, p.image_tag, 'pipeline', p.status, p.created_at)
    );
    deployments.forEach((d) =>
      upsert(
        d.project_id,
        d.project_name,
        d.image_tag,
        'deployment',
        d.status,
        d.deployed_at || d.created_at
      )
    );

    const q = search.trim().toLowerCase();
    return Array.from(map.values())
      .filter(
        (img) =>
          !q ||
          img.tag.toLowerCase().includes(q) ||
          String(img.projectName || '').toLowerCase().includes(q)
      )
      .sort((a, b) => new Date(b.lastSeen || 0) - new Date(a.lastSeen || 0));
  }, [pipelines, deployments, search]);

  return (
    <>
      <PageTitle
        eyebrow="COMPUTE · ARTIFACTS"
        title="Container Registry"
        description="Catalog of Docker image tags referenced across your CI/CD pipelines and deployments."
        action={
          <button type="button" className="secondary-btn btn-sm" onClick={load} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        }
      />

      {error && <Notice type="error">{error}</Notice>}

      <section className="metric-grid" aria-label="Registry summary">
        <MetricCard
          label="Unique Image Tags"
          value={images.length}
          subtitle="Across accessible projects"
          icon={Package}
          tone="cyan"
        />
        <MetricCard
          label="Build References"
          value={pipelines.length}
          subtitle="Pipeline runs with tags"
          icon={Layers3}
          tone="blue"
        />
        <MetricCard
          label="Deployment References"
          value={deployments.length}
          subtitle="Releases referencing tags"
          icon={Container}
          tone="green"
        />
      </section>

      <section className="panel">
        <div className="toolbar">
          <div className="search-box">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search image tag or project…"
              aria-label="Search container registry"
            />
          </div>
          <div className="toolbar-spacer" />
          <span className="muted" style={{ fontSize: 12 }}>
            Derived from MySQL records (no remote registry pull)
          </span>
        </div>

        {loading ? (
          <Spinner label="Scanning tracked image tags…" />
        ) : !images.length ? (
          <Empty
            icon={Package}
            title="No image tags recorded"
            text="Record a pipeline run or deployment with a Docker image tag to populate the registry catalog."
          />
        ) : (
          <TableRegion label="Container registry catalog" compact={prefs.compactTables}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Image Tag</th>
                  <th>Project</th>
                  <th>Pipeline Runs</th>
                  <th>Deployments</th>
                  <th>Latest Status</th>
                  <th>Last Seen</th>
                </tr>
              </thead>
              <tbody>
                {images.map((img) => (
                  <tr key={img.key}>
                    <td>
                      <span className="code-chip">{img.tag}</span>
                    </td>
                    <td>
                      <Link to={`/projects/${img.projectId}`} className="entity-link">
                        <strong>{img.projectName}</strong>
                      </Link>
                    </td>
                    <td className="mono">{img.pipelineCount}</td>
                    <td className="mono">{img.deploymentCount}</td>
                    <td>
                      <Status value={img.latestStatus} />
                    </td>
                    <td className="cell-muted">
                      {formatTimeByPref(img.lastSeen, prefs.timeDisplay)}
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

export function EnvironmentsPage() {
  const [projects, setProjects] = useState([]);
  const [deployments, setDeployments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [projRes, depRes] = await Promise.all([
        api.get('/projects', { params: { limit: 50 } }),
        api.get('/deployments'),
      ]);
      setProjects(projRes.data?.items || []);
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

  const envGroups = useMemo(() => {
    return ['development', 'staging', 'production'].map((env) => {
      const envProjects = projects.filter((p) => p.environment === env);
      const envDeps = deployments.filter((d) => d.environment === env);
      const healthy = envDeps.filter((d) => d.status === 'healthy').length;
      const failed = envDeps.filter((d) => d.status === 'failed').length;
      return { env, projects: envProjects, deployments: envDeps, healthy, failed };
    });
  }, [projects, deployments]);

  return (
    <>
      <PageTitle
        eyebrow="COMPUTE · ENVIRONMENTS"
        title="Deployment Environments"
        description="Overview of workloads and release health grouped across development, staging, and production."
        action={
          <button type="button" className="secondary-btn btn-sm" onClick={load} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        }
      />

      {error && <Notice type="error">{error}</Notice>}

      {loading ? (
        <Spinner label="Loading environments…" />
      ) : (
        <div className="env-cards-grid">
          {envGroups.map((g) => (
            <section className="panel env-card" key={g.env}>
              <div className="panel-head">
                <div>
                  <EnvBadge value={g.env} />
                  <p style={{ marginTop: 8 }}>
                    {g.projects.length} project{g.projects.length === 1 ? '' : 's'} ·{' '}
                    {g.deployments.length} deployment{g.deployments.length === 1 ? '' : 's'}
                  </p>
                </div>
                <Globe size={18} className="panel-head-icon" aria-hidden="true" />
              </div>
              <div className="panel-body">
                <div className="env-mini-stats">
                  <div>
                    <small>Healthy</small>
                    <strong className="text-success">{g.healthy}</strong>
                  </div>
                  <div>
                    <small>Failed</small>
                    <strong className="text-error">{g.failed}</strong>
                  </div>
                  <div>
                    <small>Projects</small>
                    <strong>{g.projects.length}</strong>
                  </div>
                </div>

                {g.projects.length > 0 ? (
                  <div className="mini-list" style={{ marginTop: 14 }}>
                    {g.projects.map((p) => (
                      <div className="mini-row" key={p.id}>
                        <Link to={`/projects/${p.id}`} className="entity-link">
                          <strong>{p.name}</strong>
                        </Link>
                        <Status value={p.status} />
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="muted" style={{ marginTop: 14, fontSize: 13 }}>
                    No projects assigned to {g.env} yet.
                  </p>
                )}

                {g.deployments.some((d) => d.endpoint_url) && (
                  <div style={{ marginTop: 14 }}>
                    <Link to="/deployments" className="text-link">
                      View deployment endpoints <ExternalLink size={12} aria-hidden="true" />
                    </Link>
                  </div>
                )}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
