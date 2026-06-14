import { cn } from '@/lib/cn';

interface SliderProps {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  className?: string;
  formatValue?: (v: number) => string;
}

export function Slider({
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  className,
  formatValue,
}: SliderProps) {
  const pct = ((value - min) / (max - min)) * 100;

  return (
    <div className={cn('flex items-center gap-3', className)}>
      <div className="relative flex-1 h-5 flex items-center">
        <div className="absolute inset-x-0 h-1.5 rounded-full bg-surface-active" />
        <div
          className="absolute h-1.5 rounded-full bg-accent-500 transition origin-left"
          style={{ transform: `scaleX(${pct / 100})` }}
        />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className={cn(
            'absolute inset-0 w-full appearance-none bg-transparent cursor-pointer',
            '[&::-webkit-slider-thumb]:appearance-none',
            '[&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4',
            '[&::-webkit-slider-thumb]:rounded-full',
            '[&::-webkit-slider-thumb]:bg-white',
            '[&::-webkit-slider-thumb]:shadow-soft-md',
            '[&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-accent-500',
            '[&::-webkit-slider-thumb]:transition-transform',
            '[&::-webkit-slider-thumb]:hover:scale-110',
          )}
        />
      </div>
      <span className="text-2xs text-text-secondary tabular-nums w-12 text-right">
        {formatValue ? formatValue(value) : value}
      </span>
    </div>
  );
}
