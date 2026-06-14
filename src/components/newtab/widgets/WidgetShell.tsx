import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface WidgetShellProps {
  title: string;
  icon: ReactNode;
  children: ReactNode;
  action?: ReactNode;
  isEmpty?: boolean;
  emptyMessage?: string;
}

export function WidgetShell({ title, icon, children, action, isEmpty, emptyMessage }: WidgetShellProps) {
  return (
    <div className={cn(
      'rounded-2xl border backdrop-blur-xl p-4',
      'border-white/10 bg-black/20',
      'dark:border-white/10 dark:bg-black/20',
      'border-black/5 bg-white/40',
    )}>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-text-primary flex items-center gap-2">
          {icon}
          {title}
        </h3>
        {action}
      </div>
      {isEmpty ? (
        <p className="text-xs text-text-muted text-center py-4">{emptyMessage || 'Nothing here yet.'}</p>
      ) : (
        children
      )}
    </div>
  );
}
