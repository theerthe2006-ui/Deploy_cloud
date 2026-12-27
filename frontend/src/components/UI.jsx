import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Info,
  LoaderCircle,
  Search,
  X,
} from 'lucide-react';
import { humanizeStatus } from '../utils/format';

export function PageTitle({ eyebrow, title, description, action }) {
  return (
    <div className="page-title">
      <div className="page-title-copy">
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action && <div className="page-title-action">{action}</div>}
    </div>
  );
}

export function Spinner({ label = 'Loading data…', compact = false }) {
  return (
    <div className={`loading ${compact ? 'loading-compact' : ''}`} role="status" aria-live="polite">
      <LoaderCircle size={compact ? 17 : 20} className="spin" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 5, label = 'Loading table data…' }) {
  return (
    <div className="skeleton-wrap" role="status" aria-label={label}>
      <div className="skeleton-head">
        {Array.from({ length: cols }).map((_, c) => (
          <span key={c} className="skeleton-bar skeleton-bar-sm" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div className="skeleton-row" key={r}>
          {Array.from({ length: cols }).map((_, c) => (
            <span
              key={c}
              className={`skeleton-bar ${c === 0 ? 'skeleton-bar-wide' : ''}`}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function CardSkeleton({ count = 6, label = 'Loading cards…' }) {
  return (
    <div className="card-grid skeleton-grid" role="status" aria-label={label}>
      {Array.from({ length: count }).map((_, idx) => (
        <div className="skeleton-card" key={idx}>
          <div className="skeleton-card-top">
            <span className="skeleton-avatar" />
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span className="skeleton-bar skeleton-bar-wide" />
              <span className="skeleton-bar skeleton-bar-sm" style={{ width: '50%' }} />
            </div>
          </div>
          <span className="skeleton-bar" style={{ width: '92%' }} />
          <span className="skeleton-bar" style={{ width: '70%' }} />
          <div className="skeleton-card-foot">
            <span className="skeleton-bar skeleton-bar-sm" style={{ width: 68 }} />
            <span className="skeleton-bar skeleton-bar-sm" style={{ width: 68 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function MetricSkeleton({ count = 4 }) {
  return (
    <div className="metric-grid" role="status" aria-label="Loading metrics…">
      {Array.from({ length: count }).map((_, idx) => (
        <div className="metric-card skeleton-metric" key={idx}>
          <span className="skeleton-bar skeleton-bar-sm" style={{ width: '55%' }} />
          <span className="skeleton-bar skeleton-bar-lg" style={{ width: '38%', marginTop: 10 }} />
          <span className="skeleton-bar skeleton-bar-sm" style={{ width: '72%', marginTop: 10 }} />
        </div>
      ))}
    </div>
  );
}

export function Notice({ type = 'success', children, onClose }) {
  const Icon =
    type === 'error' ? AlertCircle : type === 'warning' ? AlertTriangle : type === 'info' ? Info : CheckCircle2;
  return (
    <div className={`notice notice-${type}`} role={type === 'error' ? 'alert' : 'status'}>
      <Icon size={17} className="notice-icon" aria-hidden="true" />
      <div className="notice-body">{children}</div>
      {onClose && (
        <button type="button" className="notice-close" onClick={onClose} aria-label="Dismiss message">
          <X size={15} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function Status({ value }) {
  const slug = String(value || 'unknown').toLowerCase().replace(/\s+/g, '_');
  return (
    <span className={`status-badge status-${slug}`}>
      <span className="status-dot" aria-hidden="true" />
      {humanizeStatus(value)}
    </span>
  );
}

export function EnvBadge({ value }) {
  const slug = String(value || 'development').toLowerCase();
  return <span className={`env-badge env-${slug}`}>{humanizeStatus(value)}</span>;
}

export function MetricCard({ label, value, subtitle, icon: Icon, tone = 'blue', footer }) {
  return (
    <article className="metric-card">
      <div className="metric-card-head">
        <span className="metric-label">{label}</span>
        {Icon && (
          <div className={`metric-icon tone-${tone}`} aria-hidden="true">
            <Icon size={18} />
          </div>
        )}
      </div>
      <div className="metric-value">{value}</div>
      {(subtitle || footer) && (
        <div className="metric-meta">
          {subtitle && <span className="metric-sub">{subtitle}</span>}
          {footer}
        </div>
      )}
    </article>
  );
}

export function Empty({
  icon: Icon = Search,
  title = 'Nothing here yet',
  text = 'Create your first item to get started.',
  action,
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon" aria-hidden="true">
        <Icon size={22} />
      </div>
      <h3>{title}</h3>
      <p>{text}</p>
      {action && <div className="empty-action">{action}</div>}
    </div>
  );
}

export function TableRegion({ label, children, compact = false }) {
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={label}
      className={`table-wrapper ${compact ? 'table-compact' : ''}`}
    >
      {children}
    </div>
  );
}

/**
 * Accessible enterprise modal rendered via React Portal into document.body.
 * Avoids native <dialog>.close() async event quirks under React 18 StrictMode
 * and parent re-renders while typing in form inputs.
 */
export function Modal({ title, subtitle, children, onClose, size = 'md' }) {
  const modalRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const pressedBackdropRef = useRef(false);
  const titleId = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    const prevActive = document.activeElement;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    // Focus first focusable control inside the modal after mount
    const raf = window.requestAnimationFrame(() => {
      const container = modalRef.current;
      if (!container) return;
      const autoEl = container.querySelector('[autofocus], [data-autofocus]');
      if (autoEl && typeof autoEl.focus === 'function') {
        autoEl.focus();
      } else {
        const first = container.querySelector(
          'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])'
        );
        first?.focus?.();
      }
    });

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      if (prevActive && typeof prevActive.focus === 'function') {
        prevActive.focus();
      }
    };
  }, []);

  return createPortal(
    <div
      className="df-modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        pressedBackdropRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (pressedBackdropRef.current && e.target === e.currentTarget) {
          onCloseRef.current?.();
        }
        pressedBackdropRef.current = false;
      }}
    >
      <div
        ref={modalRef}
        className={`df-dialog df-dialog-${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="df-dialog-inner">
          <div className="df-dialog-head">
            <div>
              <h2 id={titleId} className="df-dialog-title">
                {title}
              </h2>
              {subtitle && <p className="df-dialog-subtitle">{subtitle}</p>}
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={() => onCloseRef.current?.()}
              aria-label="Close dialog"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <div className="df-dialog-body">{children}</div>
        </div>
      </div>
    </div>,
    document.body
  );
}

export function ConfirmDialog({
  title = 'Confirm action',
  message,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  variant = 'danger',
  busy = false,
  onConfirm,
  onCancel,
}) {
  return (
    <Modal title={title} onClose={onCancel} size="sm">
      <div className="confirm-body">
        <div className={`confirm-icon confirm-icon-${variant}`} aria-hidden="true">
          <AlertTriangle size={20} />
        </div>
        <p>{message}</p>
      </div>
      <div className="form-actions">
        <button type="button" className="secondary-btn" onClick={onCancel} disabled={busy} autoFocus>
          {cancelLabel}
        </button>
        <button
          type="button"
          className={variant === 'danger' ? 'danger-btn' : 'primary-btn'}
          onClick={onConfirm}
          disabled={busy}
        >
          {busy ? 'Working…' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function Pager({ page, pages, total, onPage }) {
  if (!pages || pages < 2) return null;
  return (
    <div className="pager">
      <span className="pager-summary">
        Page <strong>{page}</strong> of <strong>{pages}</strong>
        {typeof total === 'number' ? ` · ${total} total` : ''}
      </span>
      <div className="pager-controls">
        <button
          type="button"
          className="secondary-btn btn-sm"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          aria-label="Previous page"
        >
          <ChevronLeft size={15} aria-hidden="true" />
          <span>Previous</span>
        </button>
        <button
          type="button"
          className="secondary-btn btn-sm"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
          aria-label="Next page"
        >
          <span>Next</span>
          <ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
