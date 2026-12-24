export function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelativeTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  const diffSec = Math.round((Date.now() - d.getTime()) / 1000);
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return formatDate(value);
}

export function formatDuration(seconds) {
  if (seconds === null || seconds === undefined || Number.isNaN(Number(seconds))) {
    return '—';
  }
  const s = Math.max(0, Math.round(Number(seconds)));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return rem ? `${m}m ${rem}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return remM ? `${h}h ${remM}m` : `${h}h`;
}

export function formatShortSha(sha) {
  if (!sha) return null;
  return String(sha).trim().slice(0, 8);
}

export function getRepoLabel(url) {
  if (!url) return '';
  try {
    const parsed = new URL(url);
    const cleanPath = parsed.pathname.replace(/^\/|\/$/g, '').replace(/\.git$/i, '');
    return cleanPath ? `${parsed.hostname}/${cleanPath}` : parsed.hostname;
  } catch {
    return url;
  }
}

export function getInitials(name, fallback = 'U') {
  if (!name || typeof name !== 'string') return fallback;
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return fallback;
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function humanizeStatus(value) {
  if (!value) return 'Unknown';
  return String(value).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function classifyActivity(action = '') {
  const lower = String(action).toLowerCase();
  if (lower.includes('deploy')) return 'deployment';
  if (lower.includes('pipeline')) return 'pipeline';
  if (lower.includes('project')) return 'project';
  if (lower.includes('password') || lower.includes('signed') || lower.includes('account') || lower.includes('profile')) {
    return 'account';
  }
  return 'system';
}

export function groupByDateLabel(value) {
  if (!value) return 'Earlier';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'Earlier';
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const startOfTarget = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((startOfToday - startOfTarget) / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: today.getFullYear() === d.getFullYear() ? undefined : 'numeric',
  });
}

export function getPreferences() {
  const defaults = {
    projectsView: 'table',
    compactTables: false,
    timeDisplay: 'relative',
  };
  try {
    const raw = localStorage.getItem('deployflow_prefs');
    if (!raw) return defaults;
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return defaults;
  }
}

export function savePreferences(prefs) {
  try {
    localStorage.setItem('deployflow_prefs', JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function formatTimeByPref(value, mode) {
  return mode === 'absolute' ? formatDateTime(value) : formatRelativeTime(value);
}
