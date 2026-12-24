import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Boxes,
  Container,
  Eye,
  EyeOff,
  GitBranch,
  Info,
  LoaderCircle,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { messageOf } from '../services/api';
import { Notice } from '../components/UI';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login({ email: email.trim(), password });
      navigate('/');
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page theme-dark">
      <section className="auth-brand-panel" aria-label="About DeployFlow">
        <div className="auth-brand-top">
          <div className="brand-mark" aria-hidden="true">
            <Boxes size={20} />
          </div>
          <div>
            <strong>DeployFlow</strong>
            <small>DOCKER DEPLOYMENT CONTROL CENTER</small>
          </div>
        </div>

        <div className="auth-hero">
          <div className="eyebrow light">ENTERPRISE DELIVERY WORKSPACE</div>
          <h1>
            Ship with confidence.
            <br />
            <em>Deploy with control.</em>
          </h1>
          <p>
            One unified control center to organize containerized projects, record CI/CD pipeline
            executions, and monitor release health across environments.
          </p>

          <div className="auth-features">
            <div className="auth-feature-item">
              <div className="auth-feature-icon" aria-hidden="true">
                <GitBranch size={15} />
              </div>
              <span>Structured pipeline history with branch, commit SHA, and image tag tracking</span>
            </div>
            <div className="auth-feature-item">
              <div className="auth-feature-icon" aria-hidden="true">
                <Container size={15} />
              </div>
              <span>Environment-aware deployment monitoring across dev, staging, and production</span>
            </div>
            <div className="auth-feature-item">
              <div className="auth-feature-icon" aria-hidden="true">
                <ShieldCheck size={15} />
              </div>
              <span>Role-based JWT authentication backed by your local MySQL database</span>
            </div>
          </div>

          <div className="terminal-card" aria-hidden="true">
            <div className="terminal-top">
              <span className="terminal-dot" />
              <span className="terminal-dot" />
              <span className="terminal-dot" />
              <small>deployflow-cli</small>
            </div>
            <div className="terminal-lines">
              <p>
                <i>$</i> docker build -t deployflow/api:v1.4.0 .
              </p>
              <p className="term-ok">✓ Container image tagged and recorded</p>
              <p>
                <i>$</i> docker compose up -d
              </p>
              <p className="term-ok">✓ Health check passed — status: healthy</p>
              <p className="term-muted">● Audit log synchronized with MySQL</p>
            </div>
          </div>
        </div>

        <div className="auth-brand-foot">
          <span>PROJECT 948</span>
          <span>•</span>
          <span>LOCAL DEVELOPMENT WORKSPACE</span>
        </div>
      </section>

      <section className="auth-form-panel">
        <div className="auth-card">
          <div className="auth-mobile-brand">
            <div className="brand-mark" aria-hidden="true">
              <Boxes size={18} />
            </div>
            <span>DeployFlow</span>
          </div>

          <div className="auth-card-head">
            <div className="eyebrow">WELCOME BACK</div>
            <h2>Sign in to your workspace</h2>
            <p>Enter your account credentials to open the deployment console.</p>
          </div>

          {error && (
            <Notice type="error" onClose={() => setError('')}>
              {error}
            </Notice>
          )}

          <form className="auth-form" onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="login-email">Email address</label>
              <span id="login-email-hint" className="field-hint">
                Format: name@company.com
              </span>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@devops.local"
                aria-describedby="login-email-hint"
                required
              />
              <span className="field-error">Please enter a valid email address.</span>
            </div>

            <div className="field">
              <label htmlFor="login-password">Password</label>
              <div className="password-wrap">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                </button>
              </div>
              <span className="field-error">Password is required.</span>
            </div>

            <button type="submit" className="primary-btn btn-full" disabled={busy}>
              {busy ? (
                <>
                  <LoaderCircle size={16} className="spin" aria-hidden="true" />
                  <span>Signing in…</span>
                </>
              ) : (
                <>
                  <span>Sign in</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </>
              )}
            </button>
          </form>

          <div className="auth-hint">
            <Info size={15} aria-hidden="true" />
            <span>
              Local demo admin account: <strong>admin@devops.local</strong>. Refer to the project
              README for the initial setup credentials.
            </span>
          </div>

          <div className="auth-switch">
            New to DeployFlow? <Link to="/register">Create a developer account</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
