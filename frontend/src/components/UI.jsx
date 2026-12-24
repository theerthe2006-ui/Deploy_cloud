import React, { useEffect, useId, useRef } from 'react';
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

export function Empty({ icon: Icon = Search, title = 'Nothing here yet', text = 'Create your first item to get started.', action }) {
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
 * Native <dialog> modal following modern web accessibility patterns:
 * - showModal() for focus containment, inert background, top-layer, and Esc handling
 * - closedby="any" progressive enhancement with pointerdown/pointerup fallback
 * - overscroll-behavior: contain prevents scroll chaining
 */
export function Modal({ title, subtitle, children, onClose, size = 'md' }) {
  const dialogRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (!dialog.open) {
      dialog.setAttribute('closedby', 'any');
      try {
        dialog.showModal();
      } catch {
        // Fallback if browser already considers it open
      }
    }

    const handleClose = () => {
      dialog.returnValue = '';
      onClose?.();
    };

    const handleCancel = (e) => {
      e.preventDefault();
      dialog.close();
    };

    // Light dismiss fallback for browsers lacking <dialog closedby="any">
    let pressedOutside = false;
    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const handlePointerDown = (e) => {
      if (!('closedBy' in HTMLDialogElement.prototype)) {
        pressedOutside = isOutside(e);
      }
    };
    const handlePointerUp = (e) => {
      if (!('closedBy' in HTMLDialogElement.prototype) && pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    // Native closedby click check when supported: clicks on ::backdrop target dialog itself
    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
      if (dialog.open) {
        dialog.close();
      }
    };
  }, [onClose]);

  return (
    <dialog
      ref={dialogRef}
      className={`df-dialog df-dialog-${size}`}
      aria-labelledby={titleId}
    >
      <div className="df-dialog-inner">
        <div className="df-dialog-head">
          <div>
            <h1 id={titleId} className="df-dialog-title">
              {title}
            </h1>
            {subtitle && <p className="df-dialog-subtitle">{subtitle}</p>}
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close dialog"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="df-dialog-body">{children}</div>
      </div>
    </dialog>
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
