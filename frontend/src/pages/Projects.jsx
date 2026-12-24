import React, { useCallback, useEffect, useState } from 'react';
import {
  ExternalLink,
  Eye,
  Layers3,
  LayoutGrid,
  List,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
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
  Pager,
  Spinner,
  Status,
  TableRegion,
} from '../components/UI';
import {
  formatDate,
  formatDateTime,
  getPreferences,
  getRepoLabel,
} from '../utils/format';

const BLANK_FORM = {
  name: '',
  repository_url: '',
  description: '',
  environment: 'development',
  status: 'active',
};

export default function Projects() {
  const toast = useToast();
  const prefs = getPreferences();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortBy, setSortBy] = useState('created_at:desc');
  const [viewMode, setViewMode] = useState(prefs.projectsView || 'table');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(BLANK_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [detailProject, setDetailProject] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 240);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError('');
    const [sort, order] = sortBy.split(':');
    try {
      const { data } = await api.get('/projects', {
        params: {
          search: debouncedSearch,
          status: statusFilter,
          page,
          limit: viewMode === 'cards' ? 9 : 8,
          sort,
          order,
        },
      });
      setItems(data.items || []);
      setPagination({
        page: data.pagination?.page || 1,
        pages: data.pagination?.pages || 1,
        total: data.pagination?.total || 0,
      });
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, page, sortBy, viewMode]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  function openModal(item = null) {
    setEditing(item);
    setFormError('');
    setForm(
      item
        ? {
            name: item.name || '',
            repository_url: item.repository_url || '',
            description: item.description || '',
            environment: item.environment || 'development',
            status: item.status || 'active',
          }
        : BLANK_FORM
    );
    setModalOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    const payload = {
      name: form.name.trim(),
      repository_url: form.repository_url.trim(),
      description: form.description.trim(),
      environment: form.environment,
      status: form.status,
    };
    try {
      if (editing) {
        await api.put(`/projects/${editing.id}`, payload);
        toast.success(`Project "${payload.name}" updated.`);
      } else {
        await api.post('/projects', payload);
        toast.success(`Project "${payload.name}" created.`);
      }
      setModalOpen(false);
      loadProjects();
    } catch (err) {
      setFormError(messageOf(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/projects/${deleteTarget.id}`);
      toast.success(`Project "${deleteTarget.name}" deleted.`);
      setDeleteTarget(null);
      loadProjects();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="APPLICATION CATALOG"
        title="Projects"
        description="Organize containerized applications, repositories, and target environments."
        action={
          <button type="button" className="primary-btn" onClick={() => openModal()}>
            <Plus size={16} aria-hidden="true" />
            <span>Create project</span>
          </button>
        }
      />

      {error && (
        <Notice type="error" onClose={() => setError('')}>
          {error}
        </Notice>
      )}

      <section className="panel">
        <div className="toolbar">
          <div className="search-box">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects by name or description…"
              aria-label="Search projects"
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
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="paused">Paused</option>
            <option value="archived">Archived</option>
          </select>

          <select
            className="toolbar-select"
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(1);
            }}
            aria-label="Sort projects"
          >
            <option value="created_at:desc">Newest first</option>
            <option value="created_at:asc">Oldest first</option>
            <option value="name:asc">Name A–Z</option>
            <option value="name:desc">Name Z–A</option>
            <option value="status:asc">Status</option>
          </select>

          <div className="toolbar-spacer" />

          <div className="segmented" role="group" aria-label="View layout">
            <button
              type="button"
              className={viewMode === 'table' ? 'active' : ''}
              onClick={() => setViewMode('table')}
              aria-pressed={viewMode === 'table'}
            >
              <List size={14} aria-hidden="true" />
              <span>Table</span>
            </button>
            <button
              type="button"
              className={viewMode === 'cards' ? 'active' : ''}
              onClick={() => setViewMode('cards')}
              aria-pressed={viewMode === 'cards'}
            >
              <LayoutGrid size={14} aria-hidden="true" />
              <span>Cards</span>
            </button>
          </div>

          <button
            type="button"
            className="secondary-btn btn-sm"
            onClick={loadProjects}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        {loading ? (
          <Spinner label="Loading projects…" />
        ) : items.length === 0 ? (
          <Empty
            icon={Layers3}
            title="No projects found"
            text={
              debouncedSearch || statusFilter
                ? 'Try clearing or adjusting your search query and status filter.'
                : 'Create your first project to begin tracking CI/CD pipeline runs and deployments.'
            }
            action={
              !debouncedSearch && !statusFilter ? (
                <button type="button" className="primary-btn btn-sm" onClick={() => openModal()}>
                  <Plus size={14} aria-hidden="true" />
                  <span>Create project</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="secondary-btn btn-sm"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('');
                  }}
                >
                  Clear filters
                </button>
              )
            }
          />
        ) : viewMode === 'cards' ? (
          <div className="card-grid">
            {items.map((proj) => (
              <article className="project-card" key={proj.id}>
                <div className="project-card-head">
                  <div className="entity-cell">
                    <div className="entity-symbol" aria-hidden="true">
                      {proj.name?.[0]?.toUpperCase() || 'P'}
                    </div>
                    <div className="entity-copy">
                      <span className="entity-title">{proj.name}</span>
                      <span className="entity-sub">
                        {proj.owner_name ? `Owner: ${proj.owner_name}` : `ID #${proj.id}`}
                      </span>
                    </div>
                  </div>
                  <div className="table-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      title="View details"
                      aria-label={`View details for ${proj.name}`}
                      onClick={() => setDetailProject(proj)}
                    >
                      <Eye size={15} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn info"
                      title="Edit project"
                      aria-label={`Edit ${proj.name}`}
                      onClick={() => openModal(proj)}
                    >
                      <Pencil size={15} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      title="Delete project"
                      aria-label={`Delete ${proj.name}`}
                      onClick={() => setDeleteTarget(proj)}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <p className="project-card-desc">
                  {proj.description || 'No description added for this project yet.'}
                </p>

                <div className="project-card-badges">
                  <EnvBadge value={proj.environment} />
                  <Status value={proj.status} />
                </div>

                <div className="project-card-foot">
                  <span>{formatDate(proj.created_at)}</span>
                  {proj.repository_url ? (
                    <a
                      href={proj.repository_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-link"
                    >
                      Repo <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  ) : (
                    <span className="muted">No repository</span>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <TableRegion label="Projects table" compact={prefs.compactTables}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Environment</th>
                  <th>Status</th>
                  <th>Owner</th>
                  <th>Created</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((proj) => (
                  <tr key={proj.id}>
                    <td>
                      <div className="entity-cell">
                        <div className="entity-symbol" aria-hidden="true">
                          {proj.name?.[0]?.toUpperCase() || 'P'}
                        </div>
                        <div className="entity-copy">
                          <span className="entity-title">{proj.name}</span>
                          <span className="entity-sub">
                            {proj.repository_url ? (
                              <a href={proj.repository_url} target="_blank" rel="noreferrer">
                                {getRepoLabel(proj.repository_url)}
                                <ExternalLink size={11} aria-hidden="true" />
                              </a>
                            ) : (
                              proj.description || 'No description added'
                            )}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td data-label="Environment">
                      <EnvBadge value={proj.environment} />
                    </td>
                    <td data-label="Status">
                      <Status value={proj.status} />
                    </td>
                    <td data-label="Owner" className="cell-muted">
                      {proj.owner_name || '—'}
                    </td>
                    <td data-label="Created" className="cell-muted">
                      {formatDate(proj.created_at)}
                    </td>
                    <td data-label="Actions" className="right">
                      <div className="table-actions">
                        <button
                          type="button"
                          className="icon-btn"
                          title="View details"
                          aria-label={`View details for ${proj.name}`}
                          onClick={() => setDetailProject(proj)}
                        >
                          <Eye size={15} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="icon-btn info"
                          title="Edit project"
                          aria-label={`Edit ${proj.name}`}
                          onClick={() => openModal(proj)}
                        >
                          <Pencil size={15} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger"
                          title="Delete project"
                          aria-label={`Delete ${proj.name}`}
                          onClick={() => setDeleteTarget(proj)}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableRegion>
        )}

        <Pager
          page={pagination.page}
          pages={pagination.pages}
          total={pagination.total}
          onPage={setPage}
        />
      </section>

      {modalOpen && (
        <Modal
          title={editing ? 'Edit project' : 'Create new project'}
          subtitle="Configure project metadata, repository link, and default environment."
          onClose={() => setModalOpen(false)}
          size="md"
        >
          <form className="form-grid" onSubmit={handleSave}>
            {formError && (
              <div className="span-2">
                <Notice type="error" onClose={() => setFormError('')}>
                  {formError}
                </Notice>
              </div>
            )}

            <div className="field span-2">
              <label htmlFor="proj-name">Project name</label>
              <span className="field-hint">3–140 characters</span>
              <input
                id="proj-name"
                required
                minLength={3}
                maxLength={140}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Customer Portal API"
                autoFocus
              />
              <span className="field-error">Project name must be between 3 and 140 characters.</span>
            </div>

            <div className="field span-2">
              <label htmlFor="proj-repo">Repository URL (optional)</label>
              <span className="field-hint">Include https:// if linking a Git repository</span>
              <input
                id="proj-repo"
                type="url"
                value={form.repository_url}
                onChange={(e) => setForm({ ...form, repository_url: e.target.value })}
                placeholder="https://github.com/organization/repository"
              />
              <span className="field-error">Enter a valid URL starting with https:// or http://.</span>
            </div>

            <div className="field span-2">
              <label htmlFor="proj-desc">Description (optional)</label>
              <textarea
                id="proj-desc"
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Briefly describe this service or application…"
              />
            </div>

            <div className="field">
              <label htmlFor="proj-env">Environment</label>
              <select
                id="proj-env"
                value={form.environment}
                onChange={(e) => setForm({ ...form, environment: e.target.value })}
              >
                <option value="development">Development</option>
                <option value="staging">Staging</option>
                <option value="production">Production</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="proj-status">Status</label>
              <select
                id="proj-status"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="active">Active</option>
                <option value="paused">Paused</option>
                <option value="archived">Archived</option>
              </select>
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
                <span>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create project'}</span>
              </button>
            </div>
          </form>
        </Modal>
      )}

      {detailProject && (
        <Modal
          title={detailProject.name}
          subtitle={`Project #${detailProject.id} · Created ${formatDate(detailProject.created_at)}`}
          onClose={() => setDetailProject(null)}
          size="md"
        >
          <div className="detail-grid">
            <div className="detail-item">
              <small>Environment</small>
              <span>
                <EnvBadge value={detailProject.environment} />
              </span>
            </div>
            <div className="detail-item">
              <small>Status</small>
              <span>
                <Status value={detailProject.status} />
              </span>
            </div>
            <div className="detail-item">
              <small>Owner</small>
              <span>{detailProject.owner_name || '—'}</span>
            </div>
            <div className="detail-item">
              <small>Last Updated</small>
              <span>{formatDateTime(detailProject.updated_at || detailProject.created_at)}</span>
            </div>
            <div className="detail-item span-2">
              <small>Repository URL</small>
              {detailProject.repository_url ? (
                <a href={detailProject.repository_url} target="_blank" rel="noreferrer">
                  {detailProject.repository_url}
                </a>
              ) : (
                <span className="muted">Not configured</span>
              )}
            </div>
            <div className="detail-item span-2">
              <small>Description</small>
              <span>{detailProject.description || 'No description added.'}</span>
            </div>
          </div>
          <div className="form-actions" style={{ marginTop: 18 }}>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => setDetailProject(null)}
            >
              Close
            </button>
            <button
              type="button"
              className="primary-btn"
              onClick={() => {
                const target = detailProject;
                setDetailProject(null);
                openModal(target);
              }}
            >
              <Pencil size={15} aria-hidden="true" />
              <span>Edit project</span>
            </button>
          </div>
        </Modal>
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Delete project?"
          message={`Are you sure you want to delete "${deleteTarget.name}"? All associated pipeline runs and deployment records will be permanently removed.`}
          confirmLabel="Delete project"
          busy={deleting}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={handleDeleteConfirm}
        />
      )}
    </>
  );
}
