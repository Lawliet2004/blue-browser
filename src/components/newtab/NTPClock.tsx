import { useEffect, useState } from 'react';

interface NTPClockProps {
  format: '12h' | '24h';
}

export function NTPClock({ format }: NTPClockProps) {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const tick = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(tick);
  }, []);

  const timeStr = time.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: format === '12h',
  });

  return <>{timeStr}</>;
}
