import { Sun, CloudSun, Cloud, CloudRain, Snowflake, CloudSnow, Wind, Droplets } from 'lucide-react';
import { motion } from 'framer-motion';

export function weatherIcon(code: number, size = 16) {
  if (code === 0) return <Sun size={size} className="text-amber-400" />;
  if (code <= 3) return <CloudSun size={size} className="text-text-muted" />;
  if (code <= 48) return <Cloud size={size} className="text-text-muted" />;
  if (code <= 57) return <CloudRain size={size} className="text-blue-400" />;
  if (code <= 67) return <CloudRain size={size} className="text-blue-500" />;
  if (code <= 77) return <Snowflake size={size} className="text-blue-300" />;
  if (code <= 82) return <CloudRain size={size} className="text-blue-400" />;
  if (code <= 86) return <CloudSnow size={size} className="text-blue-300" />;
  return <Cloud size={size} className="text-text-muted" />;
}

export function weatherCodeToText(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code <= 3) return 'Partly Cloudy';
  if (code <= 48) return 'Foggy';
  if (code <= 57) return 'Light Drizzle';
  if (code <= 67) return 'Moderate Rain';
  if (code <= 77) return 'Light Snow';
  if (code <= 82) return 'Rain Showers';
  if (code <= 86) return 'Snow Showers';
  return 'Cloudy';
}

interface WeatherCardProps {
  weather: {
    temp: number;
    code: number;
    humidity?: number;
    wind?: number;
    forecast?: { date: string; code: number; max: number; min: number }[];
  };
  onClose: () => void;
}

export function WeatherCard({ weather, onClose }: WeatherCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95, y: -8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95, y: -8 }}
      className="absolute top-8 left-1/2 -translate-x-1/2 z-40 w-72 p-4 rounded-2xl 
        bg-surface-elevated border border-border-subtle/80 shadow-soft-xl text-left"
    >
      <div className="flex items-center justify-between border-b border-border-subtle/50 pb-2 mb-3">
        <h4 className="text-xs font-semibold text-text-primary">Current Weather</h4>
        <button
          onClick={onClose}
          className="text-text-muted hover:text-text-primary text-xs"
        >
          Close
        </button>
      </div>

      <div className="flex items-center gap-3">
        <div className="p-2 bg-surface rounded-xl shadow-soft-sm">
          {weatherIcon(weather.code, 28)}
        </div>
        <div>
          <p className="text-2xl font-bold tracking-tight text-text-primary leading-none">
            {weather.temp}°
          </p>
          <p className="text-xs text-text-secondary font-medium mt-0.5">
            {weatherCodeToText(weather.code)}
          </p>
        </div>
      </div>

      {/* Humidity & Wind */}
      <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-border-subtle/40">
        {weather.humidity !== undefined && (
          <div className="flex items-center gap-2 bg-surface/50 p-2 rounded-xl">
            <Droplets size={14} className="text-blue-500" />
            <div className="min-w-0">
              <p className="text-3xs text-text-muted leading-none font-semibold">Humidity</p>
              <p className="text-xs font-bold text-text-primary mt-0.5">{weather.humidity}%</p>
            </div>
          </div>
        )}
        {weather.wind !== undefined && (
          <div className="flex items-center gap-2 bg-surface/50 p-2 rounded-xl">
            <Wind size={14} className="text-accent-500" />
            <div className="min-w-0">
              <p className="text-3xs text-text-muted leading-none font-semibold">Wind</p>
              <p className="text-xs font-bold text-text-primary mt-0.5">{Math.round(weather.wind)} km/h</p>
            </div>
          </div>
        )}
      </div>

      {/* Forecast */}
      {weather.forecast && weather.forecast.length > 0 && (
        <div className="mt-4 pt-3 border-t border-border-subtle/40">
          <p className="text-3xs uppercase tracking-wider font-bold text-text-muted mb-2">3-Day Forecast</p>
          <div className="space-y-2">
            {weather.forecast.map((day, idx) => (
              <div key={day.date + '-' + idx} className="flex items-center justify-between text-xs text-text-secondary">
                <span className="w-10 font-medium">{day.date}</span>
                <span className="flex-1 flex justify-center">{weatherIcon(day.code, 14)}</span>
                <span className="w-16 text-right font-medium text-text-primary tabular-nums">
                  {day.max}° / <span className="text-text-muted">{day.min}°</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}
