import React, { useCallback, useEffect, useState } from 'react';
import { Check, Lock, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import api, { messageOf } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  Notice,
  PageTitle,
  Spinner,
  TableRegion,
} from '../components/UI';
import { formatDate, getPreferences } from '../utils/format';

export function UsersRolesPage() {
  const { user: currentUser } = useAuth();
  const toast = useToast();
  const prefs = getPreferences();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/users');
      setUsers(data.items || []);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleRoleChange(targetUser, nextRole) {
    setBusyId(targetUser.id);
    try {
      await api.patch(`/users/${targetUser.id}/role`, { role: nextRole });
      toast.success(`Updated ${targetUser.name}'s role to ${nextRole}.`);
      load();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="SECURITY · IDENTITY"
        title="Users and Roles"
        description="Administrator directory for managing workspace user accounts and role assignments."
        action={
          <button type="button" className="secondary-btn btn-sm" onClick={load} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        }
      />

      {error && <Notice type="error">{error}</Notice>}

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>
              <Users size={17} aria-hidden="true" />
              Workspace Accounts ({users.length})
            </h2>
            <p>Only administrators can view this directory and modify user roles</p>
          </div>
        </div>

        {loading ? (
          <Spinner label="Loading user directory…" />
        ) : (
          <TableRegion label="Users and roles table" compact={prefs.compactTables}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Projects</th>
                  <th>Joined</th>
                  <th className="right">Assign Role</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isSelf = Number(u.id) === Number(currentUser?.id);
                  return (
                    <tr key={u.id}>
                      <td>
                        <strong>
                          {u.name} {isSelf && <span className="muted">(You)</span>}
                        </strong>
                      </td>
                      <td className="mono">{u.email}</td>
                      <td>
                        <span className={`role-pill ${u.role === 'admin' ? 'admin' : 'dev'}`}>
                          {u.role}
                        </span>
                      </td>
                      <td className="mono">{u.project_count ?? 0}</td>
                      <td className="cell-muted">{formatDate(u.created_at)}</td>
                      <td className="right">
                        <select
                          className="toolbar-select"
                          disabled={busyId === u.id || isSelf}
                          value={u.role}
                          aria-label={`Role for ${u.name}`}
                          onChange={(e) => handleRoleChange(u, e.target.value)}
                          title={isSelf ? 'You cannot demote your own admin account' : undefined}
                        >
                          <option value="developer">Developer</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableRegion>
        )}
      </section>
    </>
  );
}

const MATRIX = [
  { capability: 'View Dashboard Overview & Analytics', admin: true, dev: true },
  { capability: 'Create & manage own projects', admin: true, dev: true },
  { capability: 'View & manage all users’ projects', admin: true, dev: false },
  { capability: 'Record & update pipelines & deployments', admin: true, dev: true },
  { capability: 'Manage project Environment Variables', admin: true, dev: true },
  { capability: 'View personal Audit Logs', admin: true, dev: true },
  { capability: 'View workspace-wide Audit Logs', admin: true, dev: false },
  { capability: 'Access Users & Roles directory', admin: true, dev: false },
  { capability: 'Promote / demote user roles', admin: true, dev: false },
];

export function AccessControlPage() {
  const { user } = useAuth();
  return (
    <>
      <PageTitle
        eyebrow="SECURITY · RBAC POLICY"
        title="Access Control"
        description="Role-based access control matrix enforced by Express JWT middleware and MySQL ownership queries."
      />

      <Notice type="info">
        Your active session is authenticated with the{' '}
        <strong style={{ textTransform: 'capitalize' }}>{user?.role || 'developer'}</strong> role.
        Restricted routes and API endpoints verify permissions on the server.
      </Notice>

      <section className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <div>
            <h2>
              <Lock size={17} aria-hidden="true" />
              Role Permissions Matrix
            </h2>
            <p>Authoritative capabilities enforced by backend middleware</p>
          </div>
          <ShieldCheck size={18} className="panel-head-icon" aria-hidden="true" />
        </div>

        <TableRegion label="RBAC permissions matrix">
          <table className="data-table">
            <thead>
              <tr>
                <th>Capability</th>
                <th>Administrator</th>
                <th>Developer</th>
              </tr>
            </thead>
            <tbody>
              {MATRIX.map((row) => (
                <tr key={row.capability}>
                  <td>{row.capability}</td>
                  <td>
                    <span className="text-success">
                      <Check size={15} aria-hidden="true" /> Allowed
                    </span>
                  </td>
                  <td>
                    {row.dev ? (
                      <span className="text-success">
                        <Check size={15} aria-hidden="true" /> Allowed
                      </span>
                    ) : (
                      <span className="muted">Restricted</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableRegion>
      </section>
    </>
  );
}
