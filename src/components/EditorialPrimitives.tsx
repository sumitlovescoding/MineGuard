import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import type { Severity } from '../types/models';
import { cn, severityStyle } from '../utils/format';

export function SectionEyebrow({
  children,
  index,
  className,
}: {
  children: React.ReactNode;
  index?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-limestone-600',
        className,
      )}
    >
      {index && <span className="text-ember font-semibold">{index}</span>}
      <span>{children}</span>
    </div>
  );
}

export function PageHeader({
  eyebrow,
  index,
  title,
  subtitle,
  actions,
  meta,
}: {
  eyebrow: string;
  index?: string;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  meta?: React.ReactNode;
}) {
  return (
    <div className="pb-6 mb-6 hairline-b flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
      <div className="min-w-0">
        <SectionEyebrow index={index}>{eyebrow}</SectionEyebrow>
        <h1 className="font-display text-4xl sm:text-5xl font-bold uppercase tracking-[-0.015em] text-carbon mt-1.5 leading-[0.95]">
          {title}
        </h1>
        {subtitle && <p className="text-sm text-carbon/70 mt-2 max-w-2xl leading-relaxed">{subtitle}</p>}
        {meta && <div className="mt-3">{meta}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function SeverityPill({ severity, className }: { severity: Severity; className?: string }) {
  const s = severityStyle(severity);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2 py-0.5 border font-mono text-[10px] font-semibold uppercase tracking-[0.12em]',
        s.bg,
        s.text,
        s.border,
        className,
      )}
    >
      <span className={cn('w-1.5 h-1.5 rounded-full', s.dot)} />
      {severity}
    </span>
  );
}

export function StatusTag({ status, className }: { status: string; className?: string }) {
  const norm = status.toLowerCase();
  let style = 'bg-limestone-200/70 text-carbon/80 border-carbon/15';
  if (
    (norm.includes('compliant') && !norm.includes('non')) ||
    norm === 'resolved' ||
    norm === 'closed' ||
    norm === 'verified' ||
    norm === 'operational' ||
    norm === 'normal' ||
    norm === 'completed' ||
    norm === 'present' ||
    norm === 'valid' ||
    norm === 'active'
  ) {
    style = 'bg-forest-light text-forest-dark border-forest/25';
  } else if (
    norm.includes('non-compliant') ||
    norm.includes('expired') ||
    norm.includes('breach') ||
    norm.includes('critical') ||
    norm.includes('overdue') ||
    norm.includes('flagged') ||
    norm.includes('rejected') ||
    norm.includes('restricted') ||
    norm.includes('suspended')
  ) {
    style = 'bg-critical-light text-critical-dark border-critical/30';
  } else if (
    norm.includes('submitted') ||
    norm.includes('pending') ||
    norm.includes('due soon') ||
    norm.includes('watch') ||
    norm.includes('probation') ||
    norm.includes('elevated') ||
    norm.includes('expiring')
  ) {
    style = 'bg-ochre-light text-[#7D5714] border-ochre/30';
  } else if (norm.includes('progress') || norm.includes('assigned')) {
    style = 'bg-ember-muted text-ember-dark border-ember/30';
  }

  return (
    <span
      className={cn(
        'inline-flex items-center px-2 py-0.5 border font-mono text-[10px] font-medium uppercase tracking-[0.1em] whitespace-nowrap',
        style,
        className,
      )}
    >
      {status}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  eyebrow,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  React.useEffect(() => {
    if (!open) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[900] bg-carbon/55 flex items-center justify-center p-3 sm:p-6 overflow-y-auto no-print"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.2 }}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              'w-full bg-paper border border-carbon/20 shadow-panel my-auto max-h-[92vh] flex flex-col',
              maxWidth,
            )}
          >
            <div className="px-6 py-4 hairline-b flex items-start justify-between gap-4 shrink-0 bg-limestone-50">
              <div>
                {eyebrow && (
                  <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-ember">{eyebrow}</p>
                )}
                <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight text-carbon leading-none mt-1">
                  {title}
                </h2>
              </div>
              <button
                onClick={onClose}
                className="p-1.5 text-limestone-600 hover:text-carbon hover:bg-limestone-200 transition-colors"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 sm:p-6 overflow-y-auto overscroll-contain flex-1">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function FieldLabel({ children, required }: { children: React.ReactNode; required?: boolean }) {
  return (
    <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-carbon/70 mb-1.5">
      {children}
      {required && <span className="text-ember ml-1">*</span>}
    </label>
  );
}

export const inputCls =
  'w-full bg-limestone-50 border border-carbon/20 px-3 py-2 text-sm text-carbon placeholder:text-limestone-500 focus:outline-none focus:border-ember focus:bg-white transition-colors';

export const btnPrimary =
  'inline-flex items-center justify-center gap-2 bg-carbon text-paper px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] hover:bg-ember transition-colors disabled:opacity-50 disabled:cursor-not-allowed';

export const btnAccent =
  'inline-flex items-center justify-center gap-2 bg-ember text-paper px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] hover:bg-ember-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed';

export const btnSecondary =
  'inline-flex items-center justify-center gap-2 bg-paper border border-carbon/20 text-carbon px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] hover:bg-limestone-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
