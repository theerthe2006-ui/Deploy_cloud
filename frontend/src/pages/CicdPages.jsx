import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Copy,
  ExternalLink,
  GitBranch,
  GitCommitHorizontal,
  History,
  RefreshCw,
  Search,
  ServerCog,
} from 'lucide-react';
import api, { messageOf } from '../services/api';
import { useToast } from '../context/ToastContext';
import {
  Empty,
  EnvBadge,
  Notice,
  PageTitle,
  Spinner,
  Status,
  TableRegion,
} from '../components/UI';
import {
  formatDuration,
  formatShortSha,
  formatTimeByPref,
  getPreferences,
  getRepoLabel,
} from '../utils/format';

export function BuildHistoryPage() {
  const prefs = getPreferences();
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/pipelines');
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
    return items.filter((item) => {
      if (statusFilter && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(item.project_name || '').toLowerCase().includes(q) ||
        String(item.branch_name || '').toLowerCase().includes(q) ||
        String(item.image_tag || '').toLowerCase().includes(q) ||
        String(item.commit_hash || '').toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter]);

  return (
    <>
      <PageTitle
        eyebrow="CI/CD · BUILD ARCHIVE"
        title="Build History"
        description="Chronological table of recorded pipeline builds, commit references, and execution durations."
        action={
          <Link to="/pipelines" className="primary-btn btn-sm">
            <GitBranch size={14} aria-hidden="true" />
            <span>Manage Pipelines</span>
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
              placeholder="Search project, branch, commit, or tag…"
              aria-label="Search build history"
            />
          </div>
          <select
            className="toolbar-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            <option value="success">Success</option>
            <option value="running">Running</option>
            <option value="queued">Queued</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <div className="toolbar-spacer" />
          <button type="button" className="secondary-btn btn-sm" onClick={load} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        {loading ? (
          <Spinner label="Loading build history…" />
        ) : !filtered.length ? (
          <Empty
            icon={History}
            title="No builds found"
            text="No recorded builds match the current filter criteria."
          />
        ) : (
          <TableRegion label="Build history table" compact={prefs.compactTables}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Build ID</th>
                  <th>Project</th>
                  <th>Branch</th>
                  <th>Commit</th>
                  <th>Image Tag</th>
                  <th>Status</th>
                  <th>Duration</th>
                  <th>Triggered</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((b) => (
                  <tr key={b.id}>
                    <td className="mono">#{b.id}</td>
                    <td>
                      <Link to={`/projects/${b.project_id}/builds`} className="entity-link">
                        <strong>{b.project_name}</strong>
                      </Link>
                    </td>
                    <td>
                      <span className="code-chip">{b.branch_name}</span>
                    </td>
                    <td>
                      {b.commit_hash ? (
                        <span className="code-chip">
                          <GitCommitHorizontal size={12} aria-hidden="true" />
                          {formatShortSha(b.commit_hash)}
                        </span>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>
                      <span className="code-chip">{b.image_tag || '—'}</span>
                    </td>
                    <td>
                      <Status value={b.status} />
                    </td>
                    <td className="cell-muted">{formatDuration(b.duration_seconds)}</td>
                    <td className="cell-muted">
                      {formatTimeByPref(b.started_at || b.created_at, prefs.timeDisplay)}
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

export function RepositoriesPage() {
  const toast = useToast();
  const prefs = getPreferences();
  const [projects, setProjects] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/projects', { params: { limit: 50, sort: 'name', order: 'asc' } });
      setProjects(data.items || []);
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
    return projects.filter(
      (p) =>
        !q ||
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.repository_url || '').toLowerCase().includes(q)
    );
  }, [projects, search]);

  async function copyUrl(url) {
    try {
      await navigator.clipboard.writeText(url);
      toast.info('Repository URL copied.');
    } catch {
      toast.error('Clipboard unavailable.');
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="CI/CD · SOURCE CONTROL"
        title="Source Repositories"
        description="Git repository connections linked to your DeployFlow projects."
        action={
          <Link to="/projects" className="secondary-btn btn-sm">
            Manage Projects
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
              placeholder="Search projects or repository URLs…"
              aria-label="Search repositories"
            />
          </div>
          <div className="toolbar-spacer" />
          <button type="button" className="secondary-btn btn-sm" onClick={load} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        {loading ? (
          <Spinner label="Loading repositories…" />
        ) : !filtered.length ? (
          <Empty
            icon={ServerCog}
            title="No projects found"
            text="Create a project with a Git repository URL to see it listed here."
          />
        ) : (
          <TableRegion label="Source repositories" compact={prefs.compactTables}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Repository URL</th>
                  <th>Environment</th>
                  <th>Status</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link to={`/projects/${p.id}/source`} className="entity-link">
                        <strong>{p.name}</strong>
                      </Link>
                    </td>
                    <td>
                      {p.repository_url ? (
                        <span className="mono">{getRepoLabel(p.repository_url)}</span>
                      ) : (
                        <span className="muted">Not connected</span>
                      )}
                    </td>
                    <td>
                      <EnvBadge value={p.environment} />
                    </td>
                    <td>
                      <Status value={p.status} />
                    </td>
                    <td className="right">
                      <div className="table-actions">
                        {p.repository_url ? (
                          <>
                            <button
                              type="button"
                              className="icon-btn"
                              title="Copy URL"
                              onClick={() => copyUrl(p.repository_url)}
                            >
                              <Copy size={14} aria-hidden="true" />
                            </button>
                            <a
                              href={p.repository_url}
                              target="_blank"
                              rel="noreferrer"
                              className="icon-btn info"
                              title="Open external repository"
                            >
                              <ExternalLink size={14} aria-hidden="true" />
                            </a>
                          </>
                        ) : (
                          <Link to={`/projects/${p.id}/settings`} className="text-link">
                            Connect
                          </Link>
                        )}
                      </div>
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
