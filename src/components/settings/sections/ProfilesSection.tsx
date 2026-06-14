import { useState } from 'react';
import { Plus, Trash2, Pencil, Check, X } from 'lucide-react';
import { useSettingsStore } from '@/stores/settingsStore';
import { ProfileAvatar } from '@/components/shared/ProfileAvatar';
import { SettingsCard, SettingsRow } from '../SettingsPrimitives';
import { Button } from '@/components/shared/Button';
import { GoogleAccountSection } from './GoogleAccountSection';
import { cn } from '@/lib/cn';

interface ProfilesSectionProps {
  searchQuery?: string;
}

export function ProfilesSection({ searchQuery }: ProfilesSectionProps) {
  const settings = useSettingsStore((s) => s.settings);
  const set = useSettingsStore((s) => s.set);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  const profiles = settings.profiles || [];
  const activeProfileId = settings.activeProfileId;

  const startEdit = (profile: typeof profiles[0]) => {
    setEditingId(profile.id);
    setEditName(profile.name);
  };

  const saveEdit = () => {
    if (!editingId || !editName.trim()) return;
    const updated = profiles.map(p =>
      p.id === editingId ? { ...p, name: editName.trim() } : p
    );
    set('profiles', updated);
    setEditingId(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const deleteProfile = async (profileId: string) => {
    if (profileId === activeProfileId) return;
    if (profiles.length <= 1) return;
    
    const targetProfile = profiles.find(p => p.id === profileId);
    const profileName = targetProfile ? targetProfile.name : 'this profile';
    
    const confirmed = window.confirm(
      `Are you sure you want to delete "${profileName}"? This will permanently erase all settings, bookmarks, passwords, history, and extensions associated with this profile from this device.`
    );
    if (!confirmed) return;
    
    try {
      await window.bridge.deleteProfileData(profileId);
    } catch (err) {
      console.error('Failed to delete profile data from SQLite:', err);
    }
    
    const updated = profiles.filter(p => p.id !== profileId);
    set('profiles', updated);
  };

  const handleColorChange = (profileId: string, color: string) => {
    const updated = profiles.map(p =>
      p.id === profileId ? { ...p, avatarColor: color } : p
    );
    set('profiles', updated);
  };

  const addProfile = () => {
    const id = `profile-${Date.now()}`;
    const colors = ['#4285f4', '#ea4335', '#fbbc04', '#34a853', '#8e24aa', '#00acc1'];
    const color = colors[profiles.length % colors.length];
    const updated = [...profiles, { id, name: `Person ${profiles.length + 1}`, avatarColor: color, isSyncEnabled: false }];
    set('profiles', updated);
    set('activeProfileId', id);
    window.bridge.switchProfile(id);
  };

  const switchProfile = (profileId: string) => {
    if (profileId === activeProfileId) return;
    set('activeProfileId', profileId);
    window.bridge.switchProfile(profileId);
  };

  const COLORS = ['#4285f4', '#ea4335', '#fbbc04', '#34a853', '#8e24aa', '#00acc1', '#d81b60', '#5e35b1'];

  return (
    <div className="space-y-8">
      <GoogleAccountSection />

      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-text-primary">Your profiles</h2>
          <p className="text-xs text-text-muted mt-0.5">Create separate profiles for work, personal, and other uses.</p>
        </div>
        <Button onClick={addProfile} size="sm">
          <Plus size={14} className="mr-1.5" /> Add profile
        </Button>
      </div>

      <div className="space-y-3">
        {profiles.map((profile) => {
          const isActive = profile.id === activeProfileId;
          const isEditing = editingId === profile.id;

          return (
            <div
              key={profile.id}
              className={cn(
                'flex items-center gap-4 p-4 rounded-2xl border transition',
                isActive ? 'bg-accent-500/5 border-accent-500/20' : 'bg-surface-elevated border-border-subtle/30 hover:border-border-subtle/60'
              )}
            >
              <ProfileAvatar
                name={profile.name}
                avatar={profile.avatar}
                avatarColor={profile.avatarColor}
                size="md"
              />

              <div className="flex-1 min-w-0">
                {isEditing ? (
                  <div className="flex items-center gap-2">
                    <input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && saveEdit()}
                      className="flex-1 px-2 py-1 rounded bg-surface border border-border-subtle/60 text-sm text-text-primary outline-none focus:border-accent-500/50"
                      autoFocus
                    />
                    <button onClick={saveEdit} className="text-emerald-500 hover:text-emerald-600 p-1">
                      <Check size={14} />
                    </button>
                    <button onClick={cancelEdit} className="text-text-muted hover:text-text-primary p-1">
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-text-primary">{profile.name}</p>
                    {isActive && (
                      <span className="text-[9px] font-medium px-1.5 py-0.5 rounded-full bg-accent-500/10 text-accent-600 dark:text-accent-400">
                        Active
                      </span>
                    )}
                  </div>
                )}
              </div>

              {!isEditing && (
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => startEdit(profile)}
                    className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-hover transition-colors"
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    onClick={() => deleteProfile(profile.id)}
                    disabled={profiles.length <= 1 || isActive}
                    className="p-1.5 rounded-lg text-text-muted hover:text-red-500 hover:bg-red-500/10 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <Trash2 size={13} />
                  </button>
                  {!isActive && (
                    <Button variant="secondary" size="sm" onClick={() => switchProfile(profile.id)} className="ml-2 text-xs">
                      Switch
                    </Button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <SettingsCard title="Avatar colors">
        {profiles.map((profile) => (
          <SettingsRow
            key={profile.id}
            label={profile.name}
            description="Pick a color for the profile avatar."
            hideDivider={profile.id === profiles[profiles.length - 1].id}
          >
            <div className="flex gap-1">
              {COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => handleColorChange(profile.id, c)}
                  className={cn(
                    'w-5 h-5 rounded-full border-2 transition',
                    (profile.avatarColor || '#4285f4') === c ? 'border-white scale-110 shadow-sm' : 'border-transparent hover:scale-105'
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </SettingsRow>
        ))}
      </SettingsCard>
    </div>
  );
}
