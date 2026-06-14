import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  size?: 'sm' | 'md' | 'lg';
  active?: boolean;
  children: ReactNode;
}

const sizeMap = {
  sm: 'h-6 w-6',
  md: 'h-7 w-7',
  lg: 'h-8 w-8',
};

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ size = 'md', active, className, children, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(
        'inline-flex items-center justify-center rounded-full',
        'text-text-secondary',
        'transition duration-150 ease-smooth',
        'hover:bg-surface-hover hover:text-text-primary',
        'active:bg-surface-active active:scale-95',
        'disabled:pointer-events-none disabled:opacity-40',
        'focus-ring no-drag',
        active && 'bg-surface-active text-accent-500',
        sizeMap[size],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  ),
);
IconButton.displayName = 'IconButton';
