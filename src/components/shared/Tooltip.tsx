import * as RadixTooltip from '@radix-ui/react-tooltip';
import { type ReactNode } from 'react';
import { useSettingsStore } from '@/stores/settingsStore';
import { cn } from '@/lib/cn';

interface TooltipProps {
  content: string;
  shortcut?: string;
  children: ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
  delay?: number;
}

export function TooltipProvider({ children }: { children: ReactNode }) {
  return (
    <RadixTooltip.Provider delayDuration={400} skipDelayDuration={200}>
      {children}
    </RadixTooltip.Provider>
  );
}

export function Tooltip({ content, shortcut, children, side = 'bottom', delay = 400 }: TooltipProps) {
  const showTooltips = useSettingsStore((s) => s.settings.showTooltips);

  if (showTooltips === false) {
    return <>{children}</>;
  }

  return (
    <RadixTooltip.Root delayDuration={delay}>
      <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
      <RadixTooltip.Portal>
        <RadixTooltip.Content
          side={side}
          sideOffset={6}
          className={cn(
            'z-[10000] px-2 py-1 rounded-md text-2xs font-medium',
            'bg-zinc-900/95 text-white shadow-soft-md',
            'data-[state=delayed-open]:animate-fade-in',
            'pointer-events-none',
          )}
        >
          <div className="flex items-center gap-2">
            <span>{content}</span>
            {shortcut && (
              <span className="text-white/60 font-mono tracking-tight">{shortcut}</span>
            )}
          </div>
        </RadixTooltip.Content>
      </RadixTooltip.Portal>
    </RadixTooltip.Root>
  );
}
