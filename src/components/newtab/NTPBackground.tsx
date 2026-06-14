import { cn } from '@/lib/cn';

interface NTPBackgroundProps {
  variant: string; // 'default' | 'gradient-1' | 'gradient-2' ... | hex | 'image:<url/base64>'
}

export function NTPBackground({ variant }: NTPBackgroundProps) {
  let bg: React.CSSProperties = {};
  let isGradient = false;
  if (variant === 'default') {
    bg = {
      backgroundImage:
        'url(https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=2400&q=85)',
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundRepeat: 'no-repeat',
      backgroundColor: '#0891b2',
    };
  } else if (variant.startsWith('gradient-')) {
    bg = { background: gradientFor(variant) };
    isGradient = true;
  } else if (variant.startsWith('image:')) {
    bg = { backgroundImage: `url(${variant.slice(6)})`, backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' };
  } else if (/^#[0-9a-f]{3,8}$/i.test(variant)) {
    bg = { background: variant };
  }

  return (
    <>
      {/* Base layer */}
      <div
        className={cn(
          "absolute inset-0 pointer-events-none transition duration-700 ease-in-out",
          isGradient && "animate-gradient-shift"
        )}
        style={{
          ...bg,
          filter: (variant === 'default' || variant.startsWith('image:')) ? 'blur(30px) brightness(0.45)' : undefined,
          transform: (variant === 'default' || variant.startsWith('image:')) ? 'scale(1.1)' : undefined,
        }}
      />

      {variant !== 'default' && !variant.startsWith('image:') && (
        <div
          className="absolute inset-0 pointer-events-none opacity-[0.015] dark:opacity-[0.03]"
          style={{
            backgroundImage: 'radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)',
            backgroundSize: '24px 24px',
          }}
        />
      )}

      {/* Radial overlay for gradient and default modes to create depth */}
      {(variant === 'default' || isGradient || variant.startsWith('image:')) && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              (variant === 'default' || variant.startsWith('image:'))
                ? 'linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.25) 45%, rgba(0,0,0,0.75) 100%)'
                : 'radial-gradient(ellipse at 50% 50%, transparent 20%, rgb(var(--surface) / 0.4) 100%)',
          }}
        />
      )}

      {(variant === 'default' || variant.startsWith('image:')) && <div className="absolute inset-0 pointer-events-none bg-black/20" />}
    </>
  );
}

function gradientFor(variant: string): string {
  const map: Record<string, string> = {
    'gradient-1': 'linear-gradient(135deg, #fef9d7 0%, #d299c2 100%)',
    'gradient-2': 'linear-gradient(135deg, #a1c4fd 0%, #c2e9fb 100%)',
    'gradient-3': 'linear-gradient(135deg, #fbc2eb 0%, #a6c1ee 100%)',
    'gradient-4': 'linear-gradient(135deg, #84fab0 0%, #8fd3f4 100%)',
    'gradient-5': 'linear-gradient(135deg, #ffecd2 0%, #fcb69f 100%)',
    'gradient-6': 'linear-gradient(135deg, #1e3a8a 0%, #312e81 50%, #4c1d95 100%)',
    'gradient-7': 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
    'gradient-8': 'linear-gradient(135deg, #134e4a 0%, #064e3b 100%)',
    'gradient-9': 'linear-gradient(135deg, #0f0c20 0%, #15102a 40%, #2b1055 75%, #591a75 100%)',
    'gradient-10': 'linear-gradient(135deg, #0b132b 0%, #1c2541 50%, #3a506b 100%)',
    'gradient-11': 'linear-gradient(135deg, #ff7e5f 0%, #feb47b 100%)',
    'gradient-12': 'linear-gradient(135deg, #2b5876 0%, #4e4376 100%)',
  };
  return map[variant] || 'transparent';
}

export const NTP_BACKGROUND_OPTIONS = [
  { id: 'default', label: 'Default' },
  { id: 'gradient-1', label: 'Sunrise' },
  { id: 'gradient-2', label: 'Sky' },
  { id: 'gradient-3', label: 'Bloom' },
  { id: 'gradient-4', label: 'Aurora' },
  { id: 'gradient-5', label: 'Peach' },
  { id: 'gradient-6', label: 'Midnight' },
  { id: 'gradient-7', label: 'Slate' },
  { id: 'gradient-8', label: 'Forest' },
  { id: 'gradient-9', label: 'Nebula' },
  { id: 'gradient-10', label: 'Deep Space' },
  { id: 'gradient-11', label: 'Sunset Glow' },
  { id: 'gradient-12', label: 'Ocean Twilight' },
];
