import React from 'react';

/**
 * Clean Donut / Ring chart displaying real status counts.
 * Renders an honest empty state if total is 0.
 */
export function StatusDonutChart({ segments = [], centerLabel = 'Total', emptyText = 'No data yet' }) {
  const valid = segments.filter((s) => Number(s.value) > 0);
  const total = valid.reduce((sum, s) => sum + Number(s.value), 0);

  if (total === 0) {
    return (
      <div className="chart-empty">
        <div className="chart-empty-ring" aria-hidden="true" />
        <span>{emptyText}</span>
      </div>
    );
  }

  const size = 148;
  const stroke = 16;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="donut-layout">
      <div className="donut-visual">
        <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={`${centerLabel}: ${total}`}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--chart-track, #1B2739)"
            strokeWidth={stroke}
          />
          {valid.map((seg) => {
            const pct = Number(seg.value) / total;
            const dash = Math.max(pct * circumference, 2);
            const currentOffset = offset;
            offset += pct * circumference;
            return (
              <circle
                key={seg.key}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={stroke}
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-currentOffset}
                strokeLinecap="butt"
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              >
                <title>{`${seg.label}: ${seg.value} (${Math.round(pct * 100)}%)`}</title>
              </circle>
            );
          })}
        </svg>
        <div className="donut-center">
          <strong>{total}</strong>
          <span>{centerLabel}</span>
        </div>
      </div>

      <ul className="donut-legend">
        {segments.map((seg) => {
          const val = Number(seg.value) || 0;
          const pct = total ? Math.round((val / total) * 100) : 0;
          return (
            <li key={seg.key} className="legend-item">
              <span className="legend-dot" style={{ backgroundColor: seg.color }} aria-hidden="true" />
              <span className="legend-label">{seg.label}</span>
              <span className="legend-value">
                {val}
                <small>{pct}%</small>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Horizontal segmented bar breakdown driven by real counts.
 */
export function OutcomeBars({ items = [], emptyText = 'No pipeline runs recorded yet.' }) {
  const total = items.reduce((sum, i) => sum + (Number(i.value) || 0), 0);
  if (total === 0) {
    return (
      <div className="bars-empty">
        <p>{emptyText}</p>
      </div>
    );
  }

  return (
    <div className="outcome-bars">
      <div className="stacked-bar" role="img" aria-label="Pipeline status distribution">
        {items
          .filter((i) => Number(i.value) > 0)
          .map((i) => (
            <div
              key={i.key}
              className="stacked-segment"
              style={{
                width: `${(Number(i.value) / total) * 100}%`,
                backgroundColor: i.color,
              }}
              title={`${i.label}: ${i.value}`}
            />
          ))}
      </div>

      <div className="bar-rows">
        {items.map((item) => {
          const val = Number(item.value) || 0;
          const pct = total ? Math.round((val / total) * 100) : 0;
          return (
            <div className="bar-row" key={item.key}>
              <div className="bar-row-meta">
                <span className="bar-row-label">
                  <span className="legend-dot" style={{ backgroundColor: item.color }} aria-hidden="true" />
                  {item.label}
                </span>
                <span className="bar-row-num">
                  <strong>{val}</strong> <small>({pct}%)</small>
                </span>
              </div>
              <div className="bar-track">
                <div
                  className="bar-fill"
                  style={{ width: `${pct}%`, backgroundColor: item.color }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Real date-grouped deployment activity bar chart.
 * Computes buckets strictly from database timestamps (created_at / deployed_at).
 */
export function ActivityTrendChart({ deployments = [] }) {
  if (!deployments.length) {
    return (
      <div className="trend-empty">
        <p>No deployment history yet. Create deployments to see activity trends over time.</p>
      </div>
    );
  }

  // Group real deployment records by calendar day (up to last 7 distinct active dates or 7-day window)
  const dayMap = new Map();
  deployments.forEach((d) => {
    const raw = d.deployed_at || d.created_at;
    if (!raw) return;
    const dt = new Date(raw);
    if (Number.isNaN(dt.getTime())) return;
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const label = dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    if (!dayMap.has(key)) {
      dayMap.set(key, { key, label, healthy: 0, failed: 0, other: 0, total: 0 });
    }
    const bucket = dayMap.get(key);
    bucket.total += 1;
    if (d.status === 'healthy') bucket.healthy += 1;
    else if (d.status === 'failed') bucket.failed += 1;
    else bucket.other += 1;
  });

  const sortedDays = Array.from(dayMap.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .slice(-10);

  const maxTotal = Math.max(...sortedDays.map((d) => d.total), 1);

  return (
    <div className="trend-chart">
      <div className="trend-bars" role="img" aria-label={`Deployments across ${sortedDays.length} active days`}>
        {sortedDays.map((day) => {
          const healthyPct = (day.healthy / maxTotal) * 100;
          const failedPct = (day.failed / maxTotal) * 100;
          const otherPct = (day.other / maxTotal) * 100;
          return (
            <div className="trend-col" key={day.key} title={`${day.label}: ${day.total} total (${day.healthy} healthy, ${day.failed} failed, ${day.other} other)`}>
              <span className="trend-count">{day.total}</span>
              <div className="trend-bar-track">
                <div className="trend-stack">
                  {day.other > 0 && (
                    <div className="trend-seg seg-other" style={{ height: `${otherPct}%` }} />
                  )}
                  {day.failed > 0 && (
                    <div className="trend-seg seg-failed" style={{ height: `${failedPct}%` }} />
                  )}
                  {day.healthy > 0 && (
                    <div className="trend-seg seg-healthy" style={{ height: `${healthyPct}%` }} />
                  )}
                </div>
              </div>
              <span className="trend-label">{day.label}</span>
            </div>
          );
        })}
      </div>
      <div className="trend-legend">
        <span><i className="dot-healthy" /> Healthy</span>
        <span><i className="dot-failed" /> Failed</span>
        <span><i className="dot-other" /> Pending / Deploying / Rolled back</span>
      </div>
    </div>
  );
}
