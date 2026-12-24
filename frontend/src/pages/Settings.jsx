import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
} from 'lucide-react';
import api, { messageOf } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Notice, PageTitle } from '../components/UI';
import { getPreferences, savePreferences } from '../utils/format';

const TABS = [
  { id: 'profile', label: 'Profile', icon: UserRound },
  { id: 'security', label: 'Security', icon: KeyRound },
  { id: 'preferences', label: 'Preferences', icon: SlidersHorizontal },
  { id: 'system', label: 'Workspace & API', icon: Database },
];

export default function Settings() {
  const { user, updateUser } = useAuth();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState('profile');

  // Profile form state
  const [name, setName] = useState(user?.name || '');
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');
  const [profileError, setProfileError] = useState('');

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwNotice, setPwNotice] = useState('');
  const [pwError, setPwError] = useState('');

  // Application preferences persisted locally
  const [prefs, setPrefs] = useState(() => getPreferences());

  // Live system health
  const [health, setHealth] = useState({ state: 'checking', service: '—', database: '—' });

  useEffect(() => {
    setName(user?.name || '');
  }, [user?.name]);

  useEffect(() => {
    let cancelled = false;
    api
      .get('/health')
      .then((res) => {
        if (!cancelled) {
          setHealth({
            state: 'online',
            service: res.data?.service || 'Project 948 API',
            database: res.data?.database || 'connected',
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setHealth({
            state: 'offline',
            service: 'Unreachable',
            database: 'unavailable',
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleProfileSubmit(e) {
    e.preventDefault();
    setProfileBusy(true);
    setProfileNotice('');
    setProfileError('');
    try {
      const trimmed = name.trim();
      await api.put('/users/profile', { name: trimmed });
      updateUser({ name: trimmed });
      setProfileNotice('Profile updated successfully.');
      toast.success('Display name updated.');
    } catch (err) {
      setProfileError(messageOf(err));
    } finally {
      setProfileBusy(false);
    }
  }

  async function handlePasswordSubmit(e) {
    e.preventDefault();
    setPwNotice('');
    setPwError('');
    if (newPassword !== confirmPassword) {
      setPwError('New password and confirmation do not match.');
      return;
    }
    setPwBusy(true);
    try {
      const { data } = await api.put('/users/password', {
        currentPassword,
        newPassword,
      });
      setPwNotice(data.message || 'Password updated.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated successfully.');
    } catch (err) {
      setPwError(messageOf(err));
    } finally {
      setPwBusy(false);
    }
  }

  function updatePref(key, value) {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    savePreferences(next);
    toast.info('Workspace preference saved.');
  }

  return (
    <>
      <PageTitle
        eyebrow="ACCOUNT PREFERENCES"
        title="Settings"
        description="Manage your profile identity, security credentials, and display preferences."
      />

      <div className="settings-tabs" role="tablist" aria-label="Settings sections">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              className={`settings-tab ${selected ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon size={15} aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'profile' && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>
                <UserRound size={17} aria-hidden="true" />
                Profile Details
              </h2>
              <p>Update the display name shown across the DeployFlow workspace.</p>
            </div>
          </div>
          <div className="panel-body">
            <form className="settings-form" onSubmit={handleProfileSubmit}>
              {profileNotice && (
                <Notice type="success" onClose={() => setProfileNotice('')}>
                  {profileNotice}
                </Notice>
              )}
              {profileError && (
                <Notice type="error" onClose={() => setProfileError('')}>
                  {profileError}
                </Notice>
              )}

              <div className="field">
                <label htmlFor="set-name">Display name</label>
                <span className="field-hint">Between 2 and 100 characters</span>
                <input
                  id="set-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  minLength={2}
                  maxLength={100}
                  required
                />
                <span className="field-error">Display name must be at least 2 characters.</span>
              </div>

              <div className="field">
                <label htmlFor="set-email">Email address</label>
                <input id="set-email" value={user?.email || ''} disabled />
              </div>

              <div className="field">
                <label htmlFor="set-role">Workspace role</label>
                <input
                  id="set-role"
                  value={user?.role ? user.role.charAt(0).toUpperCase() + user.role.slice(1) : ''}
                  disabled
                />
              </div>

              <div>
                <button type="submit" className="primary-btn" disabled={profileBusy}>
                  {profileBusy ? (
                    <LoaderCircle size={15} className="spin" aria-hidden="true" />
                  ) : (
                    <Save size={15} aria-hidden="true" />
                  )}
                  <span>{profileBusy ? 'Saving…' : 'Save profile'}</span>
                </button>
              </div>
            </form>
          </div>
        </section>
      )}

      {activeTab === 'security' && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>
                <KeyRound size={17} aria-hidden="true" />
                Change Password
              </h2>
              <p>Keep your local workspace account protected with a strong password.</p>
            </div>
          </div>
          <div className="panel-body">
            <form className="settings-form" onSubmit={handlePasswordSubmit}>
              {pwNotice && (
                <Notice type="success" onClose={() => setPwNotice('')}>
                  {pwNotice}
                </Notice>
              )}
              {pwError && (
                <Notice type="error" onClose={() => setPwError('')}>
                  {pwError}
                </Notice>
              )}

              <div className="field">
                <label htmlFor="pw-current">Current password</label>
                <div className="password-wrap">
                  <input
                    id="pw-current"
                    type={showCurrent ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowCurrent((v) => !v)}
                    aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                  >
                    {showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="field">
                <label htmlFor="pw-new">New password</label>
                <ul className="rules-list" id="pw-rules">
                  <li>At least 8 characters long</li>
                </ul>
                <div className="password-wrap">
                  <input
                    id="pw-new"
                    type={showNew ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    aria-describedby="pw-rules"
                    required
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowNew((v) => !v)}
                    aria-label={showNew ? 'Hide new password' : 'Show new password'}
                  >
                    {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <span className="field-error">New password must be at least 8 characters.</span>
              </div>

              <div className="field">
                <label htmlFor="pw-confirm">Confirm new password</label>
                <input
                  id="pw-confirm"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>

              <div>
                <button type="submit" className="primary-btn" disabled={pwBusy}>
                  {pwBusy ? (
                    <LoaderCircle size={15} className="spin" aria-hidden="true" />
                  ) : (
                    <ShieldCheck size={15} aria-hidden="true" />
                  )}
                  <span>{pwBusy ? 'Updating…' : 'Update password'}</span>
                </button>
              </div>
            </form>
          </div>
        </section>
      )}

      {activeTab === 'preferences' && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>
                <SlidersHorizontal size={17} aria-hidden="true" />
                Application Preferences
              </h2>
              <p>Stored locally in this browser for your DeployFlow console.</p>
            </div>
          </div>
          <div className="panel-body">
            <div className="pref-row">
              <div className="pref-copy">
                <strong>Default Projects Layout</strong>
                <small>Choose whether Projects opens in Table view or Card Grid view.</small>
              </div>
              <select
                className="toolbar-select"
                value={prefs.projectsView}
                onChange={(e) => updatePref('projectsView', e.target.value)}
                aria-label="Default projects layout"
              >
                <option value="table">Table view</option>
                <option value="cards">Card grid</option>
              </select>
            </div>

            <div className="pref-row">
              <div className="pref-copy">
                <strong>Compact Data Tables</strong>
                <small>Reduce row padding in data tables to show more records per screen.</small>
              </div>
              <select
                className="toolbar-select"
                value={prefs.compactTables ? 'compact' : 'comfortable'}
                onChange={(e) => updatePref('compactTables', e.target.value === 'compact')}
                aria-label="Table density"
              >
                <option value="comfortable">Comfortable</option>
                <option value="compact">Compact</option>
              </select>
            </div>

            <div className="pref-row">
              <div className="pref-copy">
                <strong>Timestamp Format</strong>
                <small>Display timestamps as relative durations (e.g. 5m ago) or full date/time.</small>
              </div>
              <select
                className="toolbar-select"
                value={prefs.timeDisplay}
                onChange={(e) => updatePref('timeDisplay', e.target.value)}
                aria-label="Timestamp format"
              >
                <option value="relative">Relative (e.g. 5m ago)</option>
                <option value="absolute">Full date &amp; time</option>
              </select>
            </div>
          </div>
        </section>
      )}

      {activeTab === 'system' && (
        <div className="settings-grid">
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>
                  <Database size={17} aria-hidden="true" />
                  Backend &amp; Database Status
                </h2>
                <p>Live check against GET /api/health</p>
              </div>
            </div>
            <div className="panel-body">
              <div className="kv-list">
                <div className="kv-row">
                  <span>API Status</span>
                  <strong>
                    <span className={`api-pill ${health.state}`}>
                      <span className="api-dot" aria-hidden="true" />
                      {health.state === 'online'
                        ? 'Healthy'
                        : health.state === 'offline'
                          ? 'Unreachable'
                          : 'Checking…'}
                    </span>
                  </strong>
                </div>
                <div className="kv-row">
                  <span>Service Name</span>
                  <strong>{health.service}</strong>
                </div>
                <div className="kv-row">
                  <span>MySQL Connection</span>
                  <strong style={{ textTransform: 'capitalize' }}>{health.database}</strong>
                </div>
              </div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>
                  <CheckCircle2 size={17} aria-hidden="true" />
                  Active Session
                </h2>
                <p>Signed-in identity for this workspace</p>
              </div>
            </div>
            <div className="panel-body">
              <div className="kv-list">
                <div className="kv-row">
                  <span>Name</span>
                  <strong>{user?.name || '—'}</strong>
                </div>
                <div className="kv-row">
                  <span>Email</span>
                  <strong>{user?.email || '—'}</strong>
                </div>
                <div className="kv-row">
                  <span>Role</span>
                  <strong style={{ textTransform: 'capitalize' }}>{user?.role || '—'}</strong>
                </div>
                <div className="kv-row">
                  <span>Scope</span>
                  <strong>Local-first record tracking</strong>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
