import { cn } from '@/lib/cn';
import { User } from 'lucide-react';

interface ProfileAvatarProps {
  name: string;
  avatar?: string;
  avatarColor?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const sizes = {
  sm: 'h-7 w-7 text-[10px]',
  md: 'h-10 w-10 text-sm',
  lg: 'h-16 w-16 text-xl',
};

const iconSizes = {
  sm: 14,
  md: 18,
  lg: 28,
};

function hashColor(name: string): string {
  const colors = ['#4285f4', '#ea4335', '#fbbc04', '#34a853', '#8e24aa', '#00acc1', '#d81b60', '#5e35b1'];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
}

export function ProfileAvatar({ name, avatar, avatarColor, size = 'md', className }: ProfileAvatarProps) {
  const color = avatarColor || hashColor(name);
  const sizeClasses = sizes[size];

  if (avatar) {
    return (
      <div
        className={cn('flex items-center justify-center rounded-full overflow-hidden flex-none', sizeClasses, className)}
        style={{ backgroundColor: color }}
      >
        <img src={avatar} className="h-full w-full rounded-full object-cover" alt={name} />
      </div>
    );
  }

  const initial = name.charAt(0).toUpperCase();

  return (
    <div
      className={cn(
        'flex items-center justify-center rounded-full flex-none font-medium text-white',
        sizeClasses,
        className,
      )}
      style={{ backgroundColor: color }}
    >
      <span className="leading-none">{initial}</span>
    </div>
  );
}
