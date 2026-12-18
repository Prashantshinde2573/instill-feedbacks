import { useEffect, useId, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { IconAlert, IconX } from './Icons';

/** Official Instill logo (supplied SVG). Ink colour switches for light/dark backgrounds; the swoosh keeps its gradient. */
export function Logo({ inverted = false, size = 22 }: { inverted?: boolean; size?: number }) {
  const ink = inverted ? '#FFFFFF' : '#0F0E0E';
  const gid = inverted ? 'instill-swoosh-inv' : 'instill-swoosh';
  const h = Math.round(size * 1.45);
  return (
    <span className="logo" aria-label="Instill" role="img">
      <svg height={h} width={Math.round((h * 65) / 41)} viewBox="0 0 65 41" fill="none" aria-hidden>
        <path fill={ink} d="M1.871 15.398c.528 0 .955.176 1.306.528s.528.78.528 1.307c0 .553-.176.993-.528 1.345-.351.352-.778.528-1.306.528-.552 0-.992-.189-1.344-.566A1.87 1.87 0 0 1 0 17.22c0-.527.176-.954.527-1.306.34-.34.792-.516 1.344-.516M.703 22.613h2.361v17.419H.704v-17.42Zm49.677-7.215c.528 0 .955.176 1.307.528s.527.78.527 1.307c0 .553-.175.993-.527 1.345s-.779.528-1.306.528c-.553 0-.992-.189-1.344-.566a1.84 1.84 0 0 1-.527-1.307c0-.527.175-.955.527-1.307.34-.352.791-.528 1.344-.528Zm-1.167 7.215h2.36v17.419h-2.36v-17.42ZM7.158 29.088c0-2.124.703-3.87 2.097-5.253s3.165-2.062 5.312-2.062 3.906.692 5.313 2.062c1.393 1.382 2.097 3.13 2.097 5.253v10.934h-2.299v-10.77c0-1.446-.49-2.69-1.481-3.733s-2.198-1.559-3.617-1.559c-1.406 0-2.612.516-3.604 1.546S9.48 27.781 9.48 29.264v10.771H7.158zm31.131 5.362c0-.025-.05-1.106-.05-1.621V15.71h2.348v8.333h4.006v2.048h-4.006v6.41c0 1.835-.302 4.034 1.984 5.04.917.402 2.034.301 2.964 0 .025-.013.05-.013.087-.025 0 0 .804 2.187.804 2.2 0 .012-.414.087-.44.1-.288.05-.577.1-.866.138a6.3 6.3 0 0 1-1.193.088 7 7 0 0 1-1.143-.126 5.9 5.9 0 0 1-1.996-.767c-1.595-.955-2.55-3.217-2.5-4.7Zm-4.709-8.866 1.47-1.545s-2.4-2.527-5.024-2.35a5.8 5.8 0 0 0-2.185.578 4.22 4.22 0 0 0-2.01 2.186c-.451 1.106-.451 2.451-.05 3.582a4.2 4.2 0 0 0 1.445 1.974c.766.59 1.381 1.005 2.084 1.344.678.34 1.306.578 1.922 1.018.866.616 1.67 1.496 1.67 2.627 0 .629-.264 1.232-.615 1.735-.93.942-2.537 1.935-4.597.59-1.08-.804-1.557-1.282-1.557-1.282L24.74 37.65s2.901 3.607 6.857 2.15c.791-.29 1.557-.705 2.16-1.308.954-.968 1.319-2.325 1.319-3.657 0-.591-.101-1.194-.327-1.735-.251-.628-.69-1.156-1.18-1.608-.917-.855-2.022-1.483-3.127-2.049-.176-.088-.352-.176-.54-.264-.78-.377-1.57-.993-2.01-1.734-.552-.93-.49-2.1.251-2.891.653-.704 1.708-.754 2.613-.691 1.193.226 2.059.754 2.825 1.721Zm24.448-9.874h-2.185v24.32h2.185zm6.517 0H62.36v24.32h2.185z" />
        <path fill={`url(#${gid})`} d="M15.738 6.98s3.536 1.995 8.782-.057c4.517-1.768 5.702-2.794 8.838-4.391 3.025-1.435 6.77-3.365 10.185-1.804 1.65.831 3.642 2.204 5.155 4.797-1.651-.516-5.246-1.454-10.575-.138-3.453.794-6.702 1.705-9.954 2.448-2.962.667-5.972 1.503-9.01.798-.85-.19-2.052-.684-2.622-1.083-.234-.164-.57-.342-.799-.57" />
        <defs>
          <linearGradient id={gid} x1="15.856" x2="48.679" y1="4.47" y2="4.47" gradientUnits="userSpaceOnUse">
            <stop stopColor="#0BA9F5" />
            <stop offset="1" stopColor="#61F3FB" />
          </linearGradient>
        </defs>
      </svg>
    </span>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'sm' | 'md' | 'lg'; loading?: boolean; icon?: ReactNode };
export function Button({ variant = 'secondary', size = 'md', loading, icon, children, className = '', disabled, ...rest }: BtnProps) {
  return (
    <button className={`btn btn-${variant} btn-${size} ${className}`} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <Spinner small /> : icon}
      {children && <span>{children}</span>}
    </button>
  );
}

export function IconButton({ label, children, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button className={`icon-btn ${className}`} aria-label={label} title={label} {...rest}>{children}</button>;
}

export function Spinner({ small }: { small?: boolean }) {
  return <span className={`spinner ${small ? 'spinner-sm' : ''}`} role="status" aria-label="Loading" />;
}

export function Card({ children, className = '', ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return <div className={`card ${className}`} {...rest}>{children}</div>;
}

export function CardHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="card-header">
      <div>
        <h3 className="card-title">{title}</h3>
        {subtitle && <p className="card-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="card-actions">{actions}</div>}
    </div>
  );
}

export function Chip({ children, tone = 'default', title }: { children: ReactNode; tone?: 'default' | 'success' | 'muted' | 'accent'; title?: string }) {
  return <span className={`chip chip-${tone}`} title={title}>{children}</span>;
}

export function EmptyState({ title, body, icon, action }: { title: string; body?: ReactNode; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      {icon && <div className="empty-icon">{icon}</div>}
      <p className="empty-title">{title}</p>
      {body && <p className="empty-body">{body}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="error-state" role="alert">
      <IconAlert size={18} />
      <span>{message}</span>
      {onRetry && <Button size="sm" onClick={onRetry}>Retry</Button>}
    </div>
  );
}

export function Skeleton({ h = 16, w = '100%', r = 6 }: { h?: number; w?: number | string; r?: number }) {
  return <span className="skeleton" style={{ height: h, width: w, borderRadius: r }} />;
}

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; title?: string }[]; label: string }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={value === o.value} title={o.title} className={value === o.value ? 'active' : ''} onClick={() => onChange(o.value)} type="button">
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: ReactNode; disabled?: boolean }) {
  const id = useId();
  return (
    <div className={`toggle-row ${disabled ? 'disabled' : ''}`}>
      <div>
        <label htmlFor={id} className="field-label">{label}</label>
        {description && <p className="field-help">{description}</p>}
      </div>
      <button id={id} type="button" role="switch" aria-checked={checked} disabled={disabled} className={`switch ${checked ? 'on' : ''}`} onClick={() => onChange(!checked)}>
        <span />
      </button>
    </div>
  );
}

export function Drawer({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="drawer-root">
      <div className="drawer-backdrop" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : 'Details'}>
        <header className="drawer-header">
          <div className="drawer-title">{title}</div>
          <button className="icon-btn" onClick={onClose} aria-label="Close" autoFocus><IconX size={18} /></button>
        </header>
        <div className="drawer-body">{children}</div>
        {footer && <footer className="drawer-footer">{footer}</footer>}
      </aside>
    </div>
  );
}

/** Figma "How you showed up" tile: big number on top, label underneath, on a #1A1A1A tile inside a card. */
export function StatTile({ label, value, hint, loading }: { label: string; value: ReactNode; hint?: ReactNode; loading?: boolean }) {
  return (
    <div className="stat-tile">
      {loading ? <Skeleton h={34} w={72} /> : <span className="stat-value">{value}</span>}
      <span className="stat-label">{label}</span>
      {hint && <span className="stat-hint">{hint}</span>}
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}
