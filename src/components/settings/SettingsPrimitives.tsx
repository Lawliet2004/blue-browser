import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface SettingsRowProps {
  label: string;
  description?: string;
  children: ReactNode;
  className?: string;
  hideDivider?: boolean;
}

export function SettingsRow({ label, description, children, className, hideDivider }: SettingsRowProps) {
  return (
    <div
      className={cn(
        'flex items-center gap-6 py-5 px-4 rounded-xl hover:bg-black/[0.015] dark:hover:bg-white/[0.015] transition-colors',
        className,
      )}
    >
      <div className="flex-1 min-w-0">
        <div className="text-sm text-text-primary">{label}</div>
        {description && <div className="text-2xs text-text-muted mt-0.5">{description}</div>}
      </div>
      <div className="flex-none">{children}</div>
    </div>
  );
}

interface SettingsCardProps {
  title?: string;
  description?: string;
  children: ReactNode;
  className?: string;
}

export function SettingsCard({ title, description, children, className }: SettingsCardProps) {
  return (
    <section className={cn('bg-surface-elevated rounded-2xl shadow-soft-sm shadow-[0_2px_12px_rgba(0,0,0,0.02)] dark:shadow-[0_4px_20px_rgba(0,0,0,0.15)] overflow-hidden', className)}>
      {(title || description) && (
        <div className="px-5 py-4 bg-black/[0.015] dark:bg-white/[0.015]">
          {title && <div className="text-sm font-semibold text-text-primary">{title}</div>}
          {description && <div className="text-2xs text-text-muted mt-0.5">{description}</div>}
        </div>
      )}
      <div className="px-5">{children}</div>
    </section>
  );
}
