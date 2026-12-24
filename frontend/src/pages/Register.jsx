import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Boxes,
  CheckCircle2,
  Eye,
  EyeOff,
  LoaderCircle,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { messageOf } from '../services/api';
import { Notice } from '../components/UI';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await register({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
      });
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
          <div className="eyebrow light">GET STARTED</div>
          <h1>
            Build better.
            <br />
            <em>Release faster.</em>
          </h1>
          <p>
            Create a developer workspace account to track projects, manage Docker image releases,
            and keep a clear audit trail of every deployment.
          </p>

          <div className="auth-features">
            <div className="auth-feature-item">
              <div className="auth-feature-icon" aria-hidden="true">
                <CheckCircle2 size={15} />
              </div>
              <span>Instant access to your own project catalog and release history</span>
            </div>
            <div className="auth-feature-item">
              <div className="auth-feature-icon" aria-hidden="true">
                <ShieldCheck size={15} />
              </div>
              <span>Bcrypt-hashed passwords and signed JWT sessions</span>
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
            <div className="eyebrow">CREATE ACCOUNT</div>
            <h2>Set up your workspace</h2>
            <p>New accounts are assigned the Developer role automatically.</p>
          </div>

          {error && (
            <Notice type="error" onClose={() => setError('')}>
              {error}
            </Notice>
          )}

          <form className="auth-form" onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="reg-name">Full name</label>
              <span id="reg-name-hint" className="field-hint">
                Between 2 and 100 characters
              </span>
              <input
                id="reg-name"
                name="name"
                type="text"
                autoComplete="name"
                value={form.name}
                onChange={handleChange}
                minLength={2}
                maxLength={100}
                placeholder="Alex Rivera"
                aria-describedby="reg-name-hint"
                required
              />
              <span className="field-error">Please enter your full name (2–100 characters).</span>
            </div>

            <div className="field">
              <label htmlFor="reg-email">Email address</label>
              <span id="reg-email-hint" className="field-hint">
                Format: name@company.com
              </span>
              <input
                id="reg-email"
                name="email"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={handleChange}
                placeholder="you@company.com"
                aria-describedby="reg-email-hint"
                required
              />
              <span className="field-error">Enter a valid email address.</span>
            </div>

            <div className="field">
              <label htmlFor="reg-password">Password</label>
              <ul id="reg-password-rules" className="rules-list">
                <li>At least 8 characters long</li>
              </ul>
              <div className="password-wrap">
                <input
                  id="reg-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={form.password}
                  onChange={handleChange}
                  minLength={8}
                  placeholder="Create a strong password"
                  aria-describedby="reg-password-rules"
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
              <span className="field-error">Password must contain at least 8 characters.</span>
            </div>

            <button type="submit" className="primary-btn btn-full" disabled={busy}>
              {busy ? (
                <>
                  <LoaderCircle size={16} className="spin" aria-hidden="true" />
                  <span>Creating account…</span>
                </>
              ) : (
                <>
                  <span>Create account</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </>
              )}
            </button>
          </form>

          <div className="auth-switch">
            Already have an account? <Link to="/login">Sign in</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
