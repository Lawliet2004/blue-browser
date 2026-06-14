import { NTPClock } from '../NTPClock';

interface GreetingWidgetProps {
  showClock: boolean;
  showDate: boolean;
  showGreeting: boolean;
  timeFormat: '12h' | '24h';
  onToggleTimeFormat: () => void;
}

function getTimeOfDay(): string {
  const h = new Date().getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

function getDateStr(): string {
  return new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

export function GreetingWidget({ showClock, showDate, showGreeting, timeFormat, onToggleTimeFormat }: GreetingWidgetProps) {
  if (!showClock && !showDate && !showGreeting) return null;

  return (
    <div className="flex flex-col items-center gap-1 select-none">
      {showGreeting && (
        <p className="text-lg text-text-secondary capitalize">
          Good {getTimeOfDay()}
        </p>
      )}
      {showClock && (
        <div
          className="relative cursor-pointer group"
          onClick={onToggleTimeFormat}
          title="Click to toggle 12h/24h format"
        >
          <div className="absolute inset-0 -m-8 rounded-full bg-accent-500/5 blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-700 pointer-events-none" />
          <h2 className="text-8xl font-extralight tracking-tight text-text-primary tabular-nums">
            <NTPClock format={timeFormat} />
          </h2>
        </div>
      )}
      {showDate && (
        <p className="text-sm text-text-secondary">
          {getDateStr()}
        </p>
      )}
    </div>
  );
}
