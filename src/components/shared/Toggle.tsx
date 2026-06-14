import { motion } from 'framer-motion';
import { cn } from '@/lib/cn';

interface ToggleProps {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label?: string;
}

export function Toggle({ checked, onChange, disabled, label }: ToggleProps) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full',
        'transition-colors duration-200 ease-smooth',
        'focus-ring no-drag',
        'disabled:opacity-40 disabled:pointer-events-none',
        checked ? 'bg-accent-500' : 'bg-surface-active',
      )}
    >
      <motion.span
        layout
        transition={{ type: 'spring', stiffness: 700, damping: 36 }}
        className={cn(
          'inline-block h-5 w-5 rounded-full bg-white shadow-soft-sm',
          'border border-black/10',
        )}
        style={{ marginLeft: checked ? 22 : 2 }}
      />
    </button>
  );
}
