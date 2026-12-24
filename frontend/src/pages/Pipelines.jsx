import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  Eye,
  GitBranch,
  GitCommitHorizontal,
  List,
  LoaderCircle,
  Play,
  RefreshCw,
  Search,
  Trash2,
  X,
  XCircle,
  LayoutList,
} from 'lucide-react';
import api, { messageOf } from '../services/api';
import { useToast } from '../context/ToastContext';
import {
  ConfirmDialog,
  Empty,
  Modal,
  Notice,
  PageTitle,
  Spinner,
  Status,
  TableRegion,
} from '../components/UI';
import {
  formatDateTime,
  formatDuration,
  formatShortSha,
  formatTimeByPref,
  getPreferences,
} from '../utils/format';

/**
 * Honest lifecycle stage indicator reflecting the real pipeline database status
 * (queued -> running -> final outcome). Does not fabricate build/test logs.
 */
function PipelineStages({ status }) {
  const s = String(status || 'queued').toLowerCase();
  const stages = [
    {
      label: 'Queued',
      state: s === 'queued' ? 'active' : 'done',
    },
    {
      label: 'Running',
      state: s === 'running' ? 'active' : s === 'queued' ? 'idle' : s === 'cancelled' ? 'idle' : 'done',
    },
    {
      label:
        s === 'failed'
          ? 'Failed'
          : s === 'cancelled'
            ? 'Cancelled'
            : s === 'success'
              ? 'Completed'
              : 'Outcome',
      state:
        s === 'success' ? 'done' : s === 'failed' ? 'error' : s === 'cancelled' ? 'idle' : 'idle',
    },
  ];

  return (
    <div className="stage-track" aria-label={`Pipeline stage: ${status}`}>
      {stages.map((stage, idx) => (
        <React.Fragment key={stage.label}>
          {idx > 0 && <span className="stage-connector" aria-hidden="true" />}
          <span className={`stage-step ${stage.state}`}>{stage.label}</span>
        </React.Fragment>
      ))}
    </div>
  );
}

export default function Pipelines() {
  const toast = useToast();
  const prefs = getPreferences();

  const [items, setItems] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [viewMode, setViewMode] = useState('timeline');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    project_id: '',
    branch_name: 'main',
    commit_hash: '',
    image_tag: 'latest',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [detailItem, setDetailItem] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [pipeRes, projRes] = await Promise.all([
        api.get('/pipelines'),
        api.get('/projects', { params: { limit: 50 } }),
      ]);
      const pipeItems = pipeRes.data?.items || [];
      const projItems = projRes.data?.items || [];
      setItems(pipeItems);
      setProjects(projItems);
      setForm((prev) =>
        prev.project_id || !projItems[0] ? prev : { ...prev, project_id: String(projItems[0].id) }
      );
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const counts = useMemo(() => {
    const out = { total: items.length, active: 0, success: 0, failed: 0, cancelled: 0 };
    items.forEach((item) => {
      if (item.status === 'running' || item.status === 'queued') out.active += 1;
      else if (item.status === 'success') out.success += 1;
      else if (item.status === 'failed') out.failed += 1;
      else if (item.status === 'cancelled') out.cancelled += 1;
    });
    return out;
  }, [items]);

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

  async function handleCreate(e) {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      await api.post('/pipelines', {
        project_id: Number(form.project_id),
        branch_name: form.branch_name.trim() || 'main',
        commit_hash: form.commit_hash.trim() || undefined,
        image_tag: form.image_tag.trim() || 'latest',
      });
      setModalOpen(false);
      setForm((prev) => ({ ...prev, commit_hash: '' }));
      toast.success('Pipeline run recorded with Running status.');
      loadData();
    } catch (err) {
      setFormError(messageOf(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(id, status) {
    try {
      await api.patch(`/pipelines/${id}`, { status });
      toast.success(`Pipeline #${id} marked as ${status}.`);
      setDetailItem((prev) => (prev && prev.id === id ? { ...prev, status } : prev));
      loadData();
    } catch (err) {
      toast.error(messageOf(err));
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/pipelines/${deleteTarget.id}`);
      toast.success(`Pipeline #${deleteTarget.id} deleted.`);
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setDeleting(false);
    }
  }

  async function copyText(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      toast.info(`${label} copied to clipboard.`);
    } catch {
      toast.error('Clipboard permission unavailable.');
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="CONTINUOUS INTEGRATION"
        title="Pipelines"
        description="Track recorded CI/CD pipeline runs, branch references, Docker image tags, and lifecycle outcomes."
        action={
          <button
            type="button"
            className="primary-btn"
            onClick={() => {
              setFormError('');
              setModalOpen(true);
            }}
            disabled={!projects.length}
            title={!projects.length ? 'Create a project first' : undefined}
          >
            <Play size={15} aria-hidden="true" />
            <span>Record pipeline run</span>
          </button>
        }
      />

      {error && (
        <Notice type="error" onClose={() => setError('')}>
          {error}
        </Notice>
      )}

      {!projects.length && !loading && (
        <Notice type="info">
          Create at least one project before recording a pipeline run.
        </Notice>
      )}

      <section className="summary-strip" aria-label="Pipeline run summary">
        <div className="summary-tile">
          <span>Total Runs</span>
          <strong>{counts.total}</strong>
        </div>
        <div className="summary-tile">
          <span>Running / Queued</span>
          <strong className="text-primary">{counts.active}</strong>
        </div>
        <div className="summary-tile">
          <span>Successful</span>
          <strong className="text-success">{counts.success}</strong>
        </div>
        <div className="summary-tile">
          <span>Failed</span>
          <strong className="text-error">{counts.failed}</strong>
        </div>
      </section>

      <section className="panel">
        <div className="toolbar">
          <div className="search-box">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by project, branch, tag, or commit…"
              aria-label="Filter pipeline runs"
            />
            {search && (
              <button
                type="button"
                className="search-clear"
                onClick={() => setSearch('')}
                aria-label="Clear filter"
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>

          <select
            className="toolbar-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by pipeline status"
          >
            <option value="">All statuses</option>
            <option value="running">Running</option>
            <option value="queued">Queued</option>
            <option value="success">Success</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <div className="toolbar-spacer" />

          <div className="segmented" role="group" aria-label="Pipeline view">
            <button
              type="button"
              className={viewMode === 'timeline' ? 'active' : ''}
              onClick={() => setViewMode('timeline')}
              aria-pressed={viewMode === 'timeline'}
            >
              <LayoutList size={14} aria-hidden="true" />
              <span>Timeline</span>
            </button>
            <button
              type="button"
              className={viewMode === 'table' ? 'active' : ''}
              onClick={() => setViewMode('table')}
              aria-pressed={viewMode === 'table'}
            >
              <List size={14} aria-hidden="true" />
              <span>Table</span>
            </button>
          </div>

          <button
            type="button"
            className="secondary-btn btn-sm"
            onClick={loadData}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        {loading ? (
          <Spinner label="Loading pipeline runs…" />
        ) : filtered.length === 0 ? (
          <Empty
            icon={GitBranch}
            title="No pipeline runs found"
            text={
              search || statusFilter
                ? 'No runs match the current filters.'
                : 'Record a pipeline run to start tracking build history in MySQL.'
            }
          />
        ) : viewMode === 'timeline' ? (
          <div className="pipeline-list">
            {filtered.map((run) => {
              const sha = formatShortSha(run.commit_hash);
              const isActive = run.status === 'running' || run.status === 'queued';
              return (
                <article className="pipeline-card-row" key={run.id}>
                  <div className="pipeline-row-top">
                    <div className="entity-cell">
                      <div
                        className={`entity-symbol ${
                          run.status === 'success'
                            ? 'green'
                            : run.status === 'failed'
                              ? 'red'
                              : run.status === 'cancelled'
                                ? 'slate'
                                : 'violet'
                        }`}
                        aria-hidden="true"
                      >
                        <GitBranch size={16} />
                      </div>
                      <div className="entity-copy">
                        <span className="entity-title">
                          {run.project_name} <span className="muted mono">#{run.id}</span>
                        </span>
                        <span className="entity-sub">
                          <span className="code-chip">{run.branch_name}</span>
                          {sha && (
                            <span className="code-chip" title={run.commit_hash}>
                              <GitCommitHorizontal size={12} aria-hidden="true" />
                              {sha}
                              <button
                                type="button"
                                className="copy-inline-btn"
                                onClick={() => copyText(run.commit_hash, 'Commit SHA')}
                                aria-label="Copy commit SHA"
                              >
                                <Copy size={11} aria-hidden="true" />
                              </button>
                            </span>
                          )}
                          {run.image_tag && <span className="code-chip">{run.image_tag}</span>}
                        </span>
                      </div>
                    </div>

                    <div className="mini-row-right">
                      <Status value={run.status} />
                      <div className="table-actions">
                        {isActive && (
                          <>
                            <button
                              type="button"
                              className="icon-btn success"
                              title="Mark as successful"
                              aria-label={`Mark pipeline ${run.id} successful`}
                              onClick={() => handleStatusChange(run.id, 'success')}
                            >
                              <Check size={15} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="icon-btn danger"
                              title="Mark as failed"
                              aria-label={`Mark pipeline ${run.id} failed`}
                              onClick={() => handleStatusChange(run.id, 'failed')}
                            >
                              <XCircle size={15} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="icon-btn warning"
                              title="Mark as cancelled"
                              aria-label={`Cancel pipeline ${run.id}`}
                              onClick={() => handleStatusChange(run.id, 'cancelled')}
                            >
                              <Ban size={14} aria-hidden="true" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          className="icon-btn"
                          title="View pipeline details"
                          aria-label={`View pipeline ${run.id} details`}
                          onClick={() => setDetailItem(run)}
                        >
                          <Eye size={15} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger"
                          title="Delete pipeline record"
                          aria-label={`Delete pipeline ${run.id}`}
                          onClick={() => setDeleteTarget(run)}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="pipeline-row-top">
                    <PipelineStages status={run.status} />
                    <div className="pipeline-row-meta">
                      {run.triggered_by_name && <span>By {run.triggered_by_name}</span>}
                      <span>·</span>
                      <span>Duration: {formatDuration(run.duration_seconds)}</span>
                      <span>·</span>
                      <time dateTime={run.created_at} title={formatDateTime(run.created_at)}>
                        {formatTimeByPref(run.created_at, prefs.timeDisplay)}
                      </time>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <TableRegion label="Pipeline history table" compact={prefs.compactTables}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Project / Branch</th>
                  <th>Commit</th>
                  <th>Image Tag</th>
                  <th>Status</th>
                  <th>Duration</th>
                  <th>Started</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((run) => {
                  const sha = formatShortSha(run.commit_hash);
                  const isActive = run.status === 'running' || run.status === 'queued';
                  return (
                    <tr key={run.id}>
                      <td>
                        <div className="entity-cell">
                          <div className="entity-symbol violet" aria-hidden="true">
                            <GitBranch size={16} />
                          </div>
                          <div className="entity-copy">
                            <span className="entity-title">{run.project_name}</span>
                            <span className="entity-sub">
                              {run.branch_name} · #{run.id}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td data-label="Commit">
                        {sha ? (
                          <span className="code-chip" title={run.commit_hash}>
                            {sha}
                          </span>
                        ) : (
                          <span className="cell-muted">—</span>
                        )}
                      </td>
                      <td data-label="Image Tag">
                        <span className="code-chip">{run.image_tag || '—'}</span>
                      </td>
                      <td data-label="Status">
                        <Status value={run.status} />
                      </td>
                      <td data-label="Duration" className="cell-muted">
                        {formatDuration(run.duration_seconds)}
                      </td>
                      <td data-label="Started" className="cell-muted">
                        {formatTimeByPref(run.started_at || run.created_at, prefs.timeDisplay)}
                      </td>
                      <td data-label="Actions" className="right">
                        <div className="table-actions">
                          {isActive && (
                            <>
                              <button
                                type="button"
                                className="icon-btn success"
                                title="Mark successful"
                                aria-label={`Mark pipeline ${run.id} successful`}
                                onClick={() => handleStatusChange(run.id, 'success')}
                              >
                                <Check size={15} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className="icon-btn danger"
                                title="Mark failed"
                                aria-label={`Mark pipeline ${run.id} failed`}
                                onClick={() => handleStatusChange(run.id, 'failed')}
                              >
                                <XCircle size={15} aria-hidden="true" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            className="icon-btn"
                            title="View details"
                            aria-label={`View pipeline ${run.id} details`}
                            onClick={() => setDetailItem(run)}
                          >
                            <Eye size={15} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="icon-btn danger"
                            title="Delete"
                            aria-label={`Delete pipeline ${run.id}`}
                            onClick={() => setDeleteTarget(run)}
                          >
                            <Trash2 size={15} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableRegion>
        )}
      </section>

      {modalOpen && (
        <Modal
          title="Record a pipeline run"
          subtitle="Creates a tracked pipeline execution record in your local MySQL database."
          onClose={() => setModalOpen(false)}
          size="md"
        >
          <form className="form-grid" onSubmit={handleCreate}>
            {formError && (
              <div className="span-2">
                <Notice type="error" onClose={() => setFormError('')}>
                  {formError}
                </Notice>
              </div>
            )}

            <div className="field span-2">
              <label htmlFor="pipe-project">Project</label>
              <select
                id="pipe-project"
                required
                value={form.project_id}
                onChange={(e) => setForm({ ...form, project_id: e.target.value })}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="pipe-branch">Git branch</label>
              <input
                id="pipe-branch"
                required
                maxLength={120}
                value={form.branch_name}
                onChange={(e) => setForm({ ...form, branch_name: e.target.value })}
                placeholder="main"
              />
            </div>

            <div className="field">
              <label htmlFor="pipe-tag">Docker image tag</label>
              <input
                id="pipe-tag"
                required
                maxLength={160}
                value={form.image_tag}
                onChange={(e) => setForm({ ...form, image_tag: e.target.value })}
                placeholder="v1.0.0"
              />
            </div>

            <div className="field span-2">
              <label htmlFor="pipe-commit">Commit SHA (optional)</label>
              <span className="field-hint">Short or full Git commit hash</span>
              <input
                id="pipe-commit"
                maxLength={64}
                value={form.commit_hash}
                onChange={(e) => setForm({ ...form, commit_hash: e.target.value })}
                placeholder="e.g. a1b2c3d4"
              />
            </div>

            <div className="span-2">
              <Notice type="info">
                This action records a pipeline run with <strong>Running</strong> status in MySQL. It
                does not execute a remote CI runner or Docker daemon command.
              </Notice>
            </div>

            <div className="form-actions span-2">
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setModalOpen(false)}
                disabled={saving}
              >
                Cancel
              </button>
              <button type="submit" className="primary-btn" disabled={saving}>
                {saving && <LoaderCircle size={15} className="spin" aria-hidden="true" />}
                <span>{saving ? 'Recording…' : 'Start pipeline record'}</span>
              </button>
            </div>
          </form>
        </Modal>
      )}

      {detailItem && (
        <Modal
          title={`Pipeline #${detailItem.id} — ${detailItem.project_name}`}
          subtitle={`Recorded ${formatDateTime(detailItem.created_at)}`}
          onClose={() => setDetailItem(null)}
          size="md"
        >
          <div style={{ marginBottom: 16 }}>
            <PipelineStages status={detailItem.status} />
          </div>
          <div className="detail-grid">
            <div className="detail-item">
              <small>Status</small>
              <span>
                <Status value={detailItem.status} />
              </span>
            </div>
            <div className="detail-item">
              <small>Triggered By</small>
              <span>{detailItem.triggered_by_name || '—'}</span>
            </div>
            <div className="detail-item">
              <small>Branch</small>
              <span className="mono">{detailItem.branch_name}</span>
            </div>
            <div className="detail-item">
              <small>Docker Image Tag</small>
              <span className="mono">{detailItem.image_tag || '—'}</span>
            </div>
            <div className="detail-item">
              <small>Commit SHA</small>
              <span className="mono">{detailItem.commit_hash || '—'}</span>
            </div>
            <div className="detail-item">
              <small>Duration</small>
              <span>{formatDuration(detailItem.duration_seconds)}</span>
            </div>
            <div className="detail-item">
              <small>Started At</small>
              <span>{formatDateTime(detailItem.started_at)}</span>
            </div>
            <div className="detail-item">
              <small>Finished At</small>
              <span>{formatDateTime(detailItem.finished_at)}</span>
            </div>
          </div>

          <div className="terminal-card pipeline-log-panel" aria-label="Tracked pipeline log">
            <div className="terminal-top">
              <span className="terminal-dot" />
              <span className="terminal-dot" />
              <span className="terminal-dot" />
              <small>pipeline-#{detailItem.id}.log · SIMULATED / TRACKED RECORD</small>
            </div>
            <div className="terminal-lines">
              <p className="term-muted">
                [TRACKED RECORD] Metadata stored in MySQL — no live CI runner attached.
              </p>
              <p>
                <i>$</i> git checkout {detailItem.branch_name || 'main'}
                {detailItem.commit_hash ? ` @ ${formatShortSha(detailItem.commit_hash)}` : ''}
              </p>
              <p>
                <i>$</i> docker build -t {detailItem.image_tag || 'latest'} .
              </p>
              <p>
                <i>[stage]</i> Build → Test → Deploy | Status: <strong>{detailItem.status}</strong>
              </p>
              <p
                className={
                  detailItem.status === 'success'
                    ? 'term-ok'
                    : detailItem.status === 'failed'
                      ? 'term-err'
                      : 'term-muted'
                }
              >
                {detailItem.status === 'success'
                  ? `✓ Marked successful (${formatDuration(detailItem.duration_seconds)})`
                  : detailItem.status === 'failed'
                    ? `✕ Marked failed (${formatDuration(detailItem.duration_seconds)})`
                    : detailItem.status === 'cancelled'
                      ? '● Marked cancelled'
                      : `● Currently ${detailItem.status} since ${formatDateTime(detailItem.started_at || detailItem.created_at)}`}
              </p>
            </div>
          </div>

          <div className="form-actions" style={{ marginTop: 18 }}>
            {detailItem.status !== 'success' && (
              <button
                type="button"
                className="secondary-btn btn-sm"
                onClick={() => handleStatusChange(detailItem.id, 'success')}
              >
                <Check size={14} aria-hidden="true" /> Mark Success
              </button>
            )}
            {detailItem.status !== 'failed' && (
              <button
                type="button"
                className="secondary-btn btn-sm"
                onClick={() => handleStatusChange(detailItem.id, 'failed')}
              >
                <XCircle size={14} aria-hidden="true" /> Mark Failed
              </button>
            )}
            {detailItem.status !== 'cancelled' && (
              <button
                type="button"
                className="secondary-btn btn-sm"
                onClick={() => handleStatusChange(detailItem.id, 'cancelled')}
              >
                <Ban size={14} aria-hidden="true" /> Cancel
              </button>
            )}
            <button
              type="button"
              className="primary-btn btn-sm"
              onClick={() => setDetailItem(null)}
            >
              Done
            </button>
          </div>
        </Modal>
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Delete pipeline record?"
          message={`Remove pipeline run #${deleteTarget.id} for "${deleteTarget.project_name}"? Any linked deployments will keep their history with no pipeline reference.`}
          confirmLabel="Delete record"
          busy={deleting}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={handleDeleteConfirm}
        />
      )}
    </>
  );
}
