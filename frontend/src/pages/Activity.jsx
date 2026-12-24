import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity as ActivityIcon,
  Clock3,
  Container,
  GitBranch,
  Layers3,
  RefreshCw,
  Search,
  UserRound,
  X,
} from 'lucide-react';
import api, { messageOf } from '../services/api';
import { Empty, Notice, PageTitle, Spinner } from '../components/UI';
import {
  classifyActivity,
  formatDateTime,
  formatTimeByPref,
  getPreferences,
  groupByDateLabel,
} from '../utils/format';

const CATEGORIES = [
  { id: 'all', label: 'All events' },
  { id: 'project', label: 'Projects' },
  { id: 'pipeline', label: 'Pipelines' },
  { id: 'deployment', label: 'Deployments' },
  { id: 'account', label: 'Account' },
];

const CATEGORY_STYLE = {
  project: { tone: 'tone-blue', label: 'Project', Icon: Layers3 },
  pipeline: { tone: 'tone-violet', label: 'Pipeline', Icon: GitBranch },
  deployment: { tone: 'tone-green', label: 'Deployment', Icon: Container },
  account: { tone: 'tone-amber', label: 'Account', Icon: UserRound },
  system: { tone: 'tone-slate', label: 'System', Icon: ActivityIcon },
};

export default function Activity() {
  const prefs = getPreferences();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');

  const loadActivity = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/activity');
      setItems(data.items || []);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadActivity();
  }, [loadActivity]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      const cat = classifyActivity(item.action);
      if (category !== 'all' && cat !== category) return false;
      if (!q) return true;
      return (
        String(item.action || '').toLowerCase().includes(q) ||
        String(item.details || '').toLowerCase().includes(q)
      );
    });
  }, [items, category, search]);

  const grouped = useMemo(() => {
    const groups = [];
    const indexMap = new Map();
    filtered.forEach((item) => {
      const label = groupByDateLabel(item.created_at);
      if (!indexMap.has(label)) {
        indexMap.set(label, groups.length);
        groups.push({ label, items: [] });
      }
      groups[indexMap.get(label)].items.push(item);
    });
    return groups;
  }, [filtered]);

  return (
    <>
      <PageTitle
        eyebrow="AUDIT TRAIL"
        title="Activity"
        description="Chronological log of account, project, pipeline, and deployment events."
        action={
          <button
            type="button"
            className="secondary-btn"
            onClick={loadActivity}
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? 'spin' : ''} aria-hidden="true" />
            <span>Refresh</span>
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
              placeholder="Search activity log…"
              aria-label="Search activity log"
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

          <div className="filter-chips" role="group" aria-label="Filter by event category">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`chip ${category === cat.id ? 'active' : ''}`}
                aria-pressed={category === cat.id}
                onClick={() => setCategory(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <Spinner label="Loading activity timeline…" />
        ) : grouped.length === 0 ? (
          <Empty
            icon={ActivityIcon}
            title="No matching activity"
            text={
              search || category !== 'all'
                ? 'Try selecting a different category or clearing your search.'
                : 'Your workspace events will appear here automatically as you work.'
            }
          />
        ) : (
          <div>
            {grouped.map((group) => (
              <div className="timeline-group" key={group.label}>
                <div className="timeline-date-head">{group.label}</div>
                {group.items.map((item) => {
                  const cat = classifyActivity(item.action);
                  const style = CATEGORY_STYLE[cat] || CATEGORY_STYLE.system;
                  const Icon = style.Icon;
                  return (
                    <div className="activity-row" key={item.id}>
                      <div className={`activity-symbol ${style.tone}`} aria-hidden="true">
                        <Icon size={16} />
                      </div>
                      <div className="activity-copy">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <strong>{item.action}</strong>
                          <span className="env-badge">{style.label}</span>
                        </div>
                        <span>{item.details}</span>
                      </div>
                      <time
                        className="activity-time"
                        dateTime={item.created_at}
                        title={formatDateTime(item.created_at)}
                      >
                        <Clock3 size={13} aria-hidden="true" />
                        <span>{formatTimeByPref(item.created_at, prefs.timeDisplay)}</span>
                      </time>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
