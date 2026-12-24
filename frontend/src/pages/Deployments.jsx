import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Container,
  ExternalLink,
  Eye,
  LoaderCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import api, { messageOf } from '../services/api';
import { useToast } from '../context/ToastContext';
import {
  ConfirmDialog,
  Empty,
  EnvBadge,
  Modal,
  Notice,
  PageTitle,
  Spinner,
  Status,
  TableRegion,
} from '../components/UI';
import {
  formatDateTime,
  formatTimeByPref,
  getPreferences,
} from '../utils/format';

export default function Deployments() {
  const toast = useToast();
  const prefs = getPreferences();

  const [items, setItems] = useState([]);
  const [projects, setProjects] = useState([]);
  const [pipelines, setPipelines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [envFilter, setEnvFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    project_id: '',
    pipeline_id: '',
    environment: 'development',
    image_tag: 'latest',
    endpoint_url: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [detailItem, setDetailItem] = useState(null);
  const [rollbackTarget, setRollbackTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busyAction, setBusyAction] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [depRes, projRes, pipeRes] = await Promise.all([
        api.get('/deployments'),
        api.get('/projects', { params: { limit: 50 } }),
        api.get('/pipelines'),
      ]);
      const depItems = depRes.data?.items || [];
      const projItems = projRes.data?.items || [];
      const pipeItems = pipeRes.data?.items || [];
      setItems(depItems);
      setProjects(projItems);
      setPipelines(pipeItems);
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
    const out = { total: items.length, healthy: 0, active: 0, failed: 0, rolled_back: 0 };
    items.forEach((d) => {
      if (d.status === 'healthy') out.healthy += 1;
      else if (d.status === 'pending' || d.status === 'deploying') out.active += 1;
      else if (d.status === 'failed') out.failed += 1;
      else if (d.status === 'rolled_back') out.rolled_back += 1;
    });
    return out;
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((d) => {
      if (envFilter && d.environment !== envFilter) return false;
      if (statusFilter && d.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(d.project_name || '').toLowerCase().includes(q) ||
        String(d.image_tag || '').toLowerCase().includes(q) ||
        String(d.endpoint_url || '').toLowerCase().includes(q) ||
        String(d.notes || '').toLowerCase().includes(q)
      );
    });
  }, [items, search, envFilter, statusFilter]);

  const projectPipelines = useMemo(() => {
    if (!form.project_id) return [];
    return pipelines.filter((p) => String(p.project_id) === String(form.project_id));
  }, [pipelines, form.project_id]);

  async function handleCreate(e) {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      await api.post('/deployments', {
        project_id: Number(form.project_id),
        pipeline_id: form.pipeline_id ? Number(form.pipeline_id) : null,
        environment: form.environment,
        image_tag: form.image_tag.trim(),
        endpoint_url: form.endpoint_url.trim() || null,
        notes: form.notes.trim() || null,
      });
      setModalOpen(false);
      setForm((prev) => ({ ...prev, pipeline_id: '', endpoint_url: '', notes: '' }));
      toast.success('Deployment record created in Pending status.');
      loadData();
    } catch (err) {
      setFormError(messageOf(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(id, status) {
    setBusyAction(true);
    try {
      await api.patch(`/deployments/${id}`, { status });
      toast.success(`Deployment #${id} marked as ${status.replace('_', ' ')}.`);
      setDetailItem((prev) => (prev && prev.id === id ? { ...prev, status } : prev));
      setRollbackTarget(null);
      loadData();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusyAction(false);
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) return;
    setBusyAction(true);
    try {
      await api.delete(`/deployments/${deleteTarget.id}`);
      toast.success(`Deployment #${deleteTarget.id} deleted.`);
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusyAction(false);
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="RELEASE MANAGEMENT"
        title="Deployments"
        description="Monitor release history, container image versions, and environment health states."
        action={
          <button
            type="button"
            className="primary-btn"
            disabled={!projects.length}
            title={!projects.length ? 'Create a project first' : undefined}
            onClick={() => {
              setFormError('');
              setModalOpen(true);
            }}
          >
            <Plus size={16} aria-hidden="true" />
            <span>New deployment</span>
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
          Create a project first before logging deployments to environments.
        </Notice>
      )}

      <section className="summary-strip cols-5" aria-label="Deployment status summary">
        <div className="summary-tile">
          <span>Total</span>
          <strong>{counts.total}</strong>
        </div>
        <div className="summary-tile">
          <span>Healthy</span>
          <strong className="text-success">{counts.healthy}</strong>
        </div>
        <div className="summary-tile">
          <span>Pending / Deploying</span>
          <strong className="text-primary">{counts.active}</strong>
        </div>
        <div className="summary-tile">
          <span>Failed</span>
          <strong className="text-error">{counts.failed}</strong>
        </div>
        <div className="summary-tile">
          <span>Rolled Back</span>
          <strong>{counts.rolled_back}</strong>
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
              placeholder="Search project, image tag, or endpoint…"
              aria-label="Search deployments"
            />
            {search && (
              <button
                type="button"
                className="search-clear"
                onClick={() => setSearch('')}
                aria-label="Clear search"
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>

          <select
            className="toolbar-select"
            value={envFilter}
            onChange={(e) => setEnvFilter(e.target.value)}
            aria-label="Filter by environment"
          >
            <option value="">All environments</option>
            <option value="development">Development</option>
            <option value="staging">Staging</option>
            <option value="production">Production</option>
          </select>

          <select
            className="toolbar-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            <option value="healthy">Healthy</option>
            <option value="deploying">Deploying</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
            <option value="rolled_back">Rolled Back</option>
          </select>

          <div className="toolbar-spacer" />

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
          <Spinner label="Loading deployments…" />
        ) : filtered.length === 0 ? (
          <Empty
            icon={Container}
            title="No deployments found"
            text={
              search || envFilter || statusFilter
                ? 'Try changing your search or filter selections.'
                : 'Create a deployment record after a pipeline run is ready for release.'
            }
          />
        ) : (
          <TableRegion label="Deployments history table" compact={prefs.compactTables}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Application</th>
                  <th>Environment</th>
                  <th>Version / Image</th>
                  <th>Status</th>
                  <th>Deployed At</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((dep) => {
                  const tone =
                    dep.status === 'healthy'
                      ? 'green'
                      : dep.status === 'failed'
                        ? 'red'
                        : dep.status === 'rolled_back'
                          ? 'slate'
                          : 'amber';
                  return (
                    <tr key={dep.id}>
                      <td>
                        <div className="entity-cell">
                          <div className={`entity-symbol ${tone}`} aria-hidden="true">
                            <Container size={16} />
                          </div>
                          <div className="entity-copy">
                            <span className="entity-title">
                              {dep.project_name} <span className="muted mono">#{dep.id}</span>
                            </span>
                            <span className="entity-sub">
                              {dep.endpoint_url ? (
                                <a href={dep.endpoint_url} target="_blank" rel="noreferrer">
                                  {dep.endpoint_url}
                                  <ExternalLink size={11} aria-hidden="true" />
                                </a>
                              ) : (
                                dep.notes || 'No endpoint configured'
                              )}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td data-label="Environment">
                        <EnvBadge value={dep.environment} />
                      </td>
                      <td data-label="Version">
                        <span className="code-chip">{dep.image_tag}</span>
                      </td>
                      <td data-label="Status">
                        <Status value={dep.status} />
                      </td>
                      <td
                        data-label="Deployed At"
                        className="cell-muted"
                        title={formatDateTime(dep.deployed_at || dep.created_at)}
                      >
                        {dep.deployed_at
                          ? formatTimeByPref(dep.deployed_at, prefs.timeDisplay)
                          : `Queued ${formatTimeByPref(dep.created_at, prefs.timeDisplay)}`}
                      </td>
                      <td data-label="Actions" className="right">
                        <div className="table-actions">
                          {dep.status !== 'healthy' && (
                            <button
                              type="button"
                              className="icon-btn success"
                              title="Mark healthy"
                              aria-label={`Mark deployment ${dep.id} healthy`}
                              onClick={() => handleStatusChange(dep.id, 'healthy')}
                            >
                              <Check size={15} aria-hidden="true" />
                            </button>
                          )}
                          {dep.status !== 'failed' && (
                            <button
                              type="button"
                              className="icon-btn danger"
                              title="Mark failed"
                              aria-label={`Mark deployment ${dep.id} failed`}
                              onClick={() => handleStatusChange(dep.id, 'failed')}
                            >
                              <XCircle size={15} aria-hidden="true" />
                            </button>
                          )}
                          {dep.status !== 'rolled_back' && (
                            <button
                              type="button"
                              className="icon-btn warning"
                              title="Mark rolled back"
                              aria-label={`Mark deployment ${dep.id} rolled back`}
                              onClick={() => setRollbackTarget(dep)}
                            >
                              <RotateCcw size={14} aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            className="icon-btn"
                            title="View deployment details"
                            aria-label={`View deployment ${dep.id} details`}
                            onClick={() => setDetailItem(dep)}
                          >
                            <Eye size={15} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="icon-btn danger"
                            title="Delete deployment"
                            aria-label={`Delete deployment ${dep.id}`}
                            onClick={() => setDeleteTarget(dep)}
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
          title="Create deployment record"
          subtitle="Track a release target and Docker image version in MySQL."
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
              <label htmlFor="dep-project">Project</label>
              <select
                id="dep-project"
                value={form.project_id}
                onChange={(e) => setForm({ ...form, project_id: e.target.value, pipeline_id: '' })}
                required
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="dep-env">Target environment</label>
              <select
                id="dep-env"
                value={form.environment}
                onChange={(e) => setForm({ ...form, environment: e.target.value })}
              >
                <option value="development">Development</option>
                <option value="staging">Staging</option>
                <option value="production">Production</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="dep-tag">Docker image tag</label>
              <input
                id="dep-tag"
                value={form.image_tag}
                onChange={(e) => setForm({ ...form, image_tag: e.target.value })}
                placeholder="v1.0.0"
                required
                maxLength={160}
              />
            </div>

            <div className="field span-2">
              <label htmlFor="dep-pipeline">Linked pipeline run (optional)</label>
              <select
                id="dep-pipeline"
                value={form.pipeline_id}
                onChange={(e) => setForm({ ...form, pipeline_id: e.target.value })}
              >
                <option value="">None</option>
                {projectPipelines.map((run) => (
                  <option key={run.id} value={run.id}>
                    #{run.id} · {run.branch_name} ({run.image_tag || 'latest'}) — {run.status}
                  </option>
                ))}
              </select>
            </div>

            <div className="field span-2">
              <label htmlFor="dep-endpoint">Application endpoint URL (optional)</label>
              <input
                id="dep-endpoint"
                type="url"
                value={form.endpoint_url}
                onChange={(e) => setForm({ ...form, endpoint_url: e.target.value })}
                placeholder="https://app.example.com"
              />
              <span className="field-error">Enter a valid URL starting with https:// or http://.</span>
            </div>

            <div className="field span-2">
              <label htmlFor="dep-notes">Release notes (optional)</label>
              <textarea
                id="dep-notes"
                rows={3}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Summary of changes included in this release…"
              />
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
                <span>{saving ? 'Creating…' : 'Create deployment'}</span>
              </button>
            </div>
          </form>
        </Modal>
      )}

      {detailItem && (
        <Modal
          title={`Deployment #${detailItem.id} — ${detailItem.project_name}`}
          subtitle={`${detailItem.environment} environment · ${detailItem.image_tag}`}
          onClose={() => setDetailItem(null)}
          size="md"
        >
          <div className="detail-grid">
            <div className="detail-item">
              <small>Status</small>
              <span>
                <Status value={detailItem.status} />
              </span>
            </div>
            <div className="detail-item">
              <small>Environment</small>
              <span>
                <EnvBadge value={detailItem.environment} />
              </span>
            </div>
            <div className="detail-item">
              <small>Image Tag</small>
              <span className="mono">{detailItem.image_tag}</span>
            </div>
            <div className="detail-item">
              <small>Linked Pipeline</small>
              <span>{detailItem.pipeline_id ? `#${detailItem.pipeline_id}` : 'None'}</span>
            </div>
            <div className="detail-item">
              <small>Deployed By</small>
              <span>{detailItem.deployed_by_name || '—'}</span>
            </div>
            <div className="detail-item">
              <small>Deployed At</small>
              <span>{formatDateTime(detailItem.deployed_at)}</span>
            </div>
            <div className="detail-item span-2">
              <small>Endpoint URL</small>
              {detailItem.endpoint_url ? (
                <a href={detailItem.endpoint_url} target="_blank" rel="noreferrer">
                  {detailItem.endpoint_url}
                </a>
              ) : (
                <span className="muted">Not configured</span>
              )}
            </div>
            <div className="detail-item span-2">
              <small>Release Notes</small>
              <span>{detailItem.notes || 'No notes recorded.'}</span>
            </div>
          </div>

          <div className="form-actions" style={{ marginTop: 18 }}>
            {detailItem.status !== 'deploying' && (
              <button
                type="button"
                className="secondary-btn btn-sm"
                onClick={() => handleStatusChange(detailItem.id, 'deploying')}
                disabled={busyAction}
              >
                Mark Deploying
              </button>
            )}
            {detailItem.status !== 'healthy' && (
              <button
                type="button"
                className="secondary-btn btn-sm"
                onClick={() => handleStatusChange(detailItem.id, 'healthy')}
                disabled={busyAction}
              >
                <Check size={14} aria-hidden="true" /> Mark Healthy
              </button>
            )}
            {detailItem.status !== 'rolled_back' && (
              <button
                type="button"
                className="secondary-btn btn-sm"
                onClick={() => {
                  const target = detailItem;
                  setDetailItem(null);
                  setRollbackTarget(target);
                }}
              >
                <RotateCcw size={14} aria-hidden="true" /> Roll Back Status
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

      {rollbackTarget && (
        <ConfirmDialog
          title="Mark deployment as rolled back?"
          message={`Update deployment #${rollbackTarget.id} (${rollbackTarget.project_name} · ${rollbackTarget.image_tag}) status to "Rolled back" in MySQL? Note: this updates the deployment record and does not execute a remote container rollback.`}
          confirmLabel="Mark rolled back"
          variant="primary"
          busy={busyAction}
          onCancel={() => setRollbackTarget(null)}
          onConfirm={() => handleStatusChange(rollbackTarget.id, 'rolled_back')}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Delete deployment record?"
          message={`Permanently delete deployment #${deleteTarget.id} for "${deleteTarget.project_name}"?`}
          confirmLabel="Delete deployment"
          busy={busyAction}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={handleDeleteConfirm}
        />
      )}
    </>
  );
}
