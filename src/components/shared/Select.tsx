import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  description?: string;
}

interface SelectProps<T extends string> {
  value: T;
  onChange: (v: T) => void;
  options: SelectOption<T>[];
  placeholder?: string;
  className?: string;
  width?: number | string;
}

export function Select<T extends string>({
  value,
  onChange,
  options,
  placeholder = 'Select…',
  className,
  width = 200,
}: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const selected = options.find((o) => o.value === value);

  return (
    <div ref={ref} className={cn('relative', className)} style={{ width }}>
      <button
        onClick={() => setOpen((p) => !p)}
        className={cn(
          'w-full h-9 px-3 inline-flex items-center justify-between gap-2 rounded-lg',
          'bg-surface-overlay border border-border-subtle text-sm text-text-primary',
          'hover:bg-surface-hover transition-colors duration-150',
          'focus-ring no-drag',
        )}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="truncate">{selected?.label ?? placeholder}</span>
        <ChevronDown
          size={14}
          className={cn('flex-none text-text-secondary transition-transform', open && 'rotate-180')}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -2, scale: 0.99 }}
            transition={{ duration: 0.13, ease: [0.4, 0, 0.2, 1] }}
            className={cn(
              'absolute z-50 mt-1.5 w-full max-h-72 overflow-y-auto',
              'rounded-xl glass shadow-soft-lg p-1',
            )}
            role="listbox"
          >
            {options.map((opt) => (
              <button
                key={opt.value}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={cn(
                  'w-full px-3 py-2 flex items-start gap-2 rounded-md text-sm text-left',
                  'transition-colors duration-100',
                  'hover:bg-surface-hover',
                  opt.value === value && 'bg-accent-50 dark:bg-accent-900/30',
                )}
                role="option"
                aria-selected={opt.value === value}
              >
                <Check
                  size={14}
                  className={cn(
                    'mt-0.5 flex-none text-accent-500',
                    opt.value !== value && 'opacity-0',
                  )}
                />
                <div className="flex-1 min-w-0">
                  <div className="truncate text-text-primary">{opt.label}</div>
                  {opt.description && (
                    <div className="text-2xs text-text-muted truncate">{opt.description}</div>
                  )}
                </div>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
