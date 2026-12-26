import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Spinner } from './UI';
import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function Protected() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="console-boot-loader theme-dark">
        <Spinner label="Verifying console session…" />
      </div>
    );
  }

  return user ? <Outlet /> : <Navigate to="/login" state={{ from: location.pathname }} replace />;
}

export function RequireRole({ roles = ['admin'], children }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner label="Checking permissions…" />;
  if (!user || !roles.includes(user.role)) {
    return (
      <section className="panel" style={{ padding: '48px 24px', textAlign: 'center' }}>
        <div className="empty-state">
          <div className="empty-icon" aria-hidden="true">
            <ShieldAlert size={24} />
          </div>
          <h3>Access Restricted</h3>
          <p>
            This console section requires <strong>{roles.join(' or ')}</strong> permissions. Your
            current role is <strong>{user?.role || 'unknown'}</strong>.
          </p>
          <div className="empty-action">
            <Link to="/" className="primary-btn btn-sm">
              Return to Overview
            </Link>
          </div>
        </div>
      </section>
    );
  }
  return children || <Outlet />;
}
