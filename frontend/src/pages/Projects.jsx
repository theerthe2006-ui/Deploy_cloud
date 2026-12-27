import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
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
import CreateProjectWizard from '../components/CreateProjectWizard';
import {
  CardSkeleton,
  ConfirmDialog,
  Empty,
  EnvBadge,
  Modal,
  Notice,
  PageTitle,
  Pager,
  Status,
  TableRegion,
  TableSkeleton,
} from '../components/UI';
import {
  formatDate,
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

function validateProjectForm(form) {
  const errors = {};
  const name = form.name.trim();
  if (!name) errors.name = 'Project name is required.';
  else if (name.length < 3) errors.name = 'Project name must be at least 3 characters.';
  else if (name.length > 140) errors.name = 'Project name must be 140 characters or fewer.';

  const repo = form.repository_url.trim();
  if (repo) {
    try {
      const parsed = new URL(repo);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        errors.repository_url = 'Repository URL must start with https:// or http://.';
      }
    } catch {
      errors.repository_url = 'Enter a valid URL starting with https:// or http://.';
    }
  }

  return errors;
}

export default function Projects() {
  const toast = useToast();
  const prefs = getPreferences();
  const [searchParams, setSearchParams] = useSearchParams();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [envFilter, setEnvFilter] = useState('');
  const [sortBy, setSortBy] = useState('created_at:desc');
  const [viewMode, setViewMode] = useState(prefs.projectsView || 'table');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(BLANK_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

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
          environment: envFilter,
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
  }, [debouncedSearch, statusFilter, envFilter, page, sortBy, viewMode]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const openModal = useCallback((item = null) => {
    setEditing(item);
    setFormError('');
    setFieldErrors({});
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
  }, []);

  const closeModal = useCallback(() => {
    setModalOpen(false);
    setFormError('');
    setFieldErrors({});
  }, []);

  // Support /projects?new=1 shortcut from Dashboard
  useEffect(() => {
    if (searchParams.get('new') === '1') {
      openModal(null);
      const next = new URLSearchParams(searchParams);
      next.delete('new');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, openModal]);

  async function handleSave(e) {
    e.preventDefault();
    const errs = validateProjectForm(form);
    setFieldErrors(errs);
    setFormError('');
    if (Object.keys(errs).length > 0) {
      return;
    }

    setSaving(true);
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
        toast.success(`Project "${payload.name}" created and saved to MySQL.`);
        setPage(1);
        setSortBy('created_at:desc');
      }
      closeModal();
      await loadProjects();
    } catch (err) {
      const msg = messageOf(err);
      setFormError(msg);
      toast.error(msg);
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
      await loadProjects();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setDeleting(false);
    }
  }

  const hasActiveFilters = Boolean(debouncedSearch || statusFilter || envFilter);

  return (
    <>
      <PageTitle
        eyebrow="OVERVIEW · APPLICATION CATALOG"
        title="Projects"
        description="Organize containerized applications, repositories, and target environments persisted in MySQL."
        action={
          <button type="button" className="primary-btn" onClick={() => openModal(null)}>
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
              placeholder="Search projects by name, description, or repo…"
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
            value={envFilter}
            onChange={(e) => {
              setEnvFilter(e.target.value);
              setPage(1);
            }}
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
            <option value="environment:asc">Environment</option>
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
          viewMode === 'cards' ? (
            <CardSkeleton count={6} label="Loading projects…" />
          ) : (
            <TableSkeleton rows={5} cols={6} label="Loading projects…" />
          )
        ) : items.length === 0 ? (
          <Empty
            icon={Layers3}
            title="No projects found"
            text={
              hasActiveFilters
                ? 'Try clearing or adjusting your search query and filters.'
                : 'Create your first project to begin tracking CI/CD pipeline runs and deployments.'
            }
            action={
              !hasActiveFilters ? (
                <button type="button" className="primary-btn btn-sm" onClick={() => openModal(null)}>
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
                    setEnvFilter('');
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
                      <Link to={`/projects/${proj.id}`} className="entity-title entity-link">
                        {proj.name}
                      </Link>
                      <span className="entity-sub">
                        {proj.owner_name ? `Owner: ${proj.owner_name}` : `ID #${proj.id}`}
                      </span>
                    </div>
                  </div>
                  <div className="table-actions">
                    <Link
                      to={`/projects/${proj.id}`}
                      className="icon-btn"
                      title="Open project workspace"
                      aria-label={`Open workspace for ${proj.name}`}
                    >
                      <Eye size={15} aria-hidden="true" />
                    </Link>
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
                          <Link to={`/projects/${proj.id}`} className="entity-title entity-link">
                            {proj.name}
                          </Link>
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
                        <Link
                          to={`/projects/${proj.id}`}
                          className="icon-btn"
                          title="Open project workspace"
                          aria-label={`Open workspace for ${proj.name}`}
                        >
                          <Eye size={15} aria-hidden="true" />
                        </Link>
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

      {modalOpen && !editing && (
        <CreateProjectWizard
          onClose={closeModal}
          onCreated={() => {
            setPage(1);
            setSortBy('created_at:desc');
            loadProjects();
          }}
        />
      )}

      {modalOpen && editing && (
        <Modal
          title="Edit project"
          subtitle="Configure project metadata, repository link, and target environment."
          onClose={closeModal}
          size="md"
        >
          <form className="form-grid" onSubmit={handleSave} noValidate>
            {formError && (
              <div className="span-2">
                <Notice type="error" onClose={() => setFormError('')}>
                  {formError}
                </Notice>
              </div>
            )}

            <div className={`field span-2 ${fieldErrors.name ? 'has-error' : ''}`}>
              <label htmlFor="proj-name">
                Project name <span className="required-mark">*</span>
              </label>
              <span className="field-hint">3–140 characters</span>
              <input
                id="proj-name"
                value={form.name}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, name: e.target.value }));
                  if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: '' }));
                }}
                placeholder="e.g. Customer Portal API"
                aria-invalid={Boolean(fieldErrors.name)}
                maxLength={140}
                autoFocus
              />
              {fieldErrors.name && (
                <span className="inline-field-error" role="alert">
                  {fieldErrors.name}
                </span>
              )}
            </div>

            <div className={`field span-2 ${fieldErrors.repository_url ? 'has-error' : ''}`}>
              <label htmlFor="proj-repo">Repository URL (optional)</label>
              <span className="field-hint">Include https:// or http:// if linking a Git repository</span>
              <input
                id="proj-repo"
                type="url"
                value={form.repository_url}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, repository_url: e.target.value }));
                  if (fieldErrors.repository_url) {
                    setFieldErrors((prev) => ({ ...prev, repository_url: '' }));
                  }
                }}
                placeholder="https://github.com/organization/repository"
                aria-invalid={Boolean(fieldErrors.repository_url)}
                maxLength={500}
              />
              {fieldErrors.repository_url && (
                <span className="inline-field-error" role="alert">
                  {fieldErrors.repository_url}
                </span>
              )}
            </div>

            <div className="field span-2">
              <label htmlFor="proj-desc">Description (optional)</label>
              <textarea
                id="proj-desc"
                rows={3}
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="Briefly describe this service or application…"
                maxLength={4000}
              />
            </div>

            <div className="field">
              <label htmlFor="proj-env">Deployment environment</label>
              <select
                id="proj-env"
                value={form.environment}
                onChange={(e) => setForm((prev) => ({ ...prev, environment: e.target.value }))}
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
                onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value }))}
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
                onClick={closeModal}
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

      {deleteTarget && (
        <ConfirmDialog
          title="Delete project?"
          message={`Are you sure you want to delete "${deleteTarget.name}"? All associated pipeline runs, deployment records, and environment variables will be permanently removed.`}
          confirmLabel="Delete project"
          busy={deleting}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={handleDeleteConfirm}
        />
      )}
    </>
  );
}
