import React from 'react';
import { BookOpen, Keyboard, Layers3, Terminal } from 'lucide-react';
import { PageTitle, TableRegion } from '../components/UI';

const API_ENDPOINTS = [
  { method: 'GET', path: '/api/health', desc: 'Checks API, MySQL connection, workspace, and runtime environment.' },
  { method: 'POST', path: '/api/auth/login', desc: 'Authenticates user and returns signed JWT.' },
  { method: 'POST', path: '/api/auth/register', desc: 'Creates a new Developer account.' },
  { method: 'GET', path: '/api/auth/me', desc: 'Validates active JWT and returns current user.' },
  { method: 'GET/POST', path: '/api/projects', desc: 'Search, filter, paginate, and create projects.' },
  { method: 'GET/PUT/DELETE', path: '/api/projects/:id', desc: 'Read, update, or delete a project.' },
  { method: 'GET/POST/PUT/DELETE', path: '/api/projects/:id/env', desc: 'Manage project environment variables.' },
  { method: 'GET/POST/PATCH/DELETE', path: '/api/pipelines', desc: 'Track CI/CD builds (supports ?project_id=).' },
  { method: 'GET/POST/PATCH/DELETE', path: '/api/deployments', desc: 'Track releases (supports ?project_id=).' },
  { method: 'GET', path: '/api/dashboard/stats', desc: 'Aggregated KPI counts & recent activity.' },
  { method: 'GET', path: '/api/activity', desc: 'Audit log (all events for admin, own for developer).' },
  { method: 'GET/PATCH', path: '/api/users', desc: 'Admin-only user directory and role assignment.' },
];

export default function DocsPage() {
  return (
    <>
      <PageTitle
        eyebrow="GENERAL · REFERENCE"
        title="Documentation"
        description="DeployFlow Control Center architecture, REST API endpoints, and navigation shortcuts."
      />

      <div className="settings-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>
                <Layers3 size={17} aria-hidden="true" />
                Console Scope
              </h2>
              <p>What is live vs. planned</p>
            </div>
          </div>
          <div className="panel-body">
            <p className="doc-copy">
              DeployFlow is a local-first DevOps control center built with React 18, Vite, Express,
              and MySQL 8. Core project, pipeline, deployment, environment variable, RBAC, and audit
              workflows persist directly in MySQL.
            </p>
            <p className="doc-copy" style={{ marginTop: 10 }}>
              Features requiring external infrastructure—such as live Docker daemon control
              (<strong>Containers</strong>), KMS encryption (<strong>Secrets Management</strong>),
              and VPC routing (<strong>Network Configuration</strong>)—are explicitly marked{' '}
              <strong>Coming Soon</strong>. Multi-region deployment is not claimed; this workspace
              accurately runs as <strong>Local Workspace · Development · MySQL</strong>.
            </p>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>
                <Keyboard size={17} aria-hidden="true" />
                Navigation Shortcuts
              </h2>
              <p>Navigate quickly across services</p>
            </div>
          </div>
          <div className="panel-body">
            <div className="kv-list">
              <div className="kv-row">
                <span>Global Console Search</span>
                <kbd className="inline-kbd">Ctrl + K</kbd>
              </div>
              <div className="kv-row">
                <span>Close active menu or dialog</span>
                <kbd className="inline-kbd">Escape</kbd>
              </div>
              <div className="kv-row">
                <span>Collapse / Expand Sidebar</span>
                <span className="muted">Bottom sidebar toggle</span>
              </div>
              <div className="kv-row">
                <span>Workspace</span>
                <strong>Local Workspace</strong>
              </div>
              <div className="kv-row">
                <span>Environment</span>
                <strong>Development (MySQL)</strong>
              </div>
            </div>
          </div>
        </section>
      </div>

      <section className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <div>
            <h2>
              <Terminal size={17} aria-hidden="true" />
              REST API Reference
            </h2>
            <p>All routes except /health, /auth/login, and /auth/register require Bearer JWT</p>
          </div>
          <BookOpen size={17} className="panel-head-icon" aria-hidden="true" />
        </div>
        <TableRegion label="API reference table">
          <table className="data-table">
            <thead>
              <tr>
                <th>Method</th>
                <th>Endpoint</th>
                <th>Description</th>
              </tr>
            </thead>
            <tbody>
              {API_ENDPOINTS.map((ep) => (
                <tr key={ep.path}>
                  <td>
                    <span className="code-chip">{ep.method}</span>
                  </td>
                  <td className="mono">{ep.path}</td>
                  <td className="cell-muted">{ep.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableRegion>
      </section>
    </>
  );
}
