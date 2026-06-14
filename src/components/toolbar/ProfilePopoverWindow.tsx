import { useEffect, useState } from 'react';
import { Cloud, CloudOff, Plus, Settings, Shield, User, X } from 'lucide-react';
import { useSettingsStore } from '@/stores/settingsStore';
import { ProfileAvatar } from '@/components/shared/ProfileAvatar';
import { cn } from '@/lib/cn';

export function ProfilePopoverWindow() {
  const settings = useSettingsStore((s) => s.settings);
  const loaded = useSettingsStore((s) => s.loaded);
  const refresh = useSettingsStore((s) => s.refresh);
  const set = useSettingsStore((s) => s.set);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState('#4285f4');

  useEffect(() => {
    if (!loaded) void refresh();
  }, [loaded, refresh]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showAddModal) {
          setShowAddModal(false);
        } else {
          window.close();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [showAddModal]);

  const activeProfile = settings.profiles.find((p) => p.id === settings.activeProfileId) || settings.profiles[0];

  const handleSwitchProfile = (profileId: string) => {
    if (profileId === settings.activeProfileId) {
      window.close();
      return;
    }
    window.bridge.switchProfile(profileId);
    set('activeProfileId', profileId);
    window.close();
  };

  const handleAddProfile = () => {
    const name = newName.trim();
    if (!name) return;
    const id = `profile-${Date.now()}`;
    const updated = [...settings.profiles, { id, name, avatarColor: newColor, isSyncEnabled: false }];
    set('profiles', updated);
    setShowAddModal(false);
    setNewName('');
    // Switch to the new profile
    window.bridge.switchProfile(id);
    set('activeProfileId', id);
    window.close();
  };

  const COLORS = ['#4285f4', '#ea4335', '#fbbc04', '#34a853', '#8e24aa', '#00acc1', '#d81b60', '#5e35b1'];

  return (
    <div className="h-screen w-screen overflow-hidden rounded-2xl border border-border-subtle/60 bg-surface-elevated shadow-soft-xl">
      {/* Add Profile Modal */}
      {showAddModal && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="w-72 rounded-2xl bg-surface-elevated border border-border-subtle/60 shadow-soft-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-text-primary">Add profile</h3>
              <button onClick={() => setShowAddModal(false)} className="text-text-muted hover:text-text-primary">
                <X size={16} />
              </button>
            </div>
            <div className="flex justify-center mb-4">
              <ProfileAvatar name={newName || '?'} avatarColor={newColor} size="lg" />
            </div>
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddProfile()}
              placeholder="Profile name"
              autoFocus
              className="w-full mb-3 px-3 py-2 rounded-lg bg-surface border border-border-subtle/60 text-sm text-text-primary placeholder-text-muted outline-none focus:border-accent-500/50"
            />
            <div className="flex gap-1.5 justify-center mb-4">
              {COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => setNewColor(c)}
                  className={cn(
                    'w-6 h-6 rounded-full border-2 transition',
                    newColor === c ? 'border-white scale-110 shadow-md' : 'border-transparent hover:scale-105'
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <button
              onClick={handleAddProfile}
              disabled={!newName.trim()}
              className="w-full py-2 rounded-lg bg-accent-500 text-white text-sm font-medium hover:bg-accent-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Add profile
            </button>
          </div>
        </div>
      )}

      <div className="border-b border-border-subtle/40 bg-black/[0.02] p-5 text-center dark:bg-white/[0.02]">
        <div className="mx-auto mb-3">
          <ProfileAvatar
            name={activeProfile?.name || 'Person 1'}
            avatar={activeProfile?.avatar}
            avatarColor={activeProfile?.avatarColor}
            size="lg"
          />
        </div>
        <h2 className="mb-0.5 text-base font-semibold text-text-primary">{activeProfile?.name || 'Person 1'}</h2>
        <p className="mb-4 text-xs text-text-muted">{activeProfile?.email || 'Local Profile'}</p>
        <div className="flex w-full items-center justify-between rounded-xl border border-border-subtle/60 bg-surface px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            {activeProfile?.isSyncEnabled ? (
              <Cloud size={14} className="text-emerald-500" />
            ) : (
              <CloudOff size={14} className="text-text-muted" />
            )}
            <span className={activeProfile?.isSyncEnabled ? 'font-medium text-text-primary' : 'text-text-secondary'}>
              {activeProfile?.isSyncEnabled ? 'Sync is on' : 'Sync is off'}
            </span>
          </div>
        </div>
      </div>

      <div className="py-2">
        <div className="px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-text-muted">Other Profiles</div>
        {settings.profiles.map((profile) => (
          <button
            key={profile.id}
            onClick={() => handleSwitchProfile(profile.id)}
            className={cn(
              'flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors',
              profile.id === settings.activeProfileId ? 'bg-accent-500/5' : 'hover:bg-surface-hover',
            )}
          >
            <ProfileAvatar
              name={profile.name}
              avatar={profile.avatar}
              avatarColor={profile.avatarColor}
              size="sm"
            />
            <span className={cn('flex-1 truncate text-sm', profile.id === settings.activeProfileId ? 'font-medium text-text-primary' : 'text-text-secondary')}>
              {profile.name}
            </span>
            {profile.id === settings.activeProfileId && <div className="h-1.5 w-1.5 rounded-full bg-accent-500" />}
          </button>
        ))}

        <button
          onClick={() => setShowAddModal(true)}
          className="mt-1 flex w-full items-center gap-3 border-t border-border-subtle/30 px-4 py-2.5 text-left transition-colors hover:bg-surface-hover"
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-black/[0.05] text-text-secondary dark:bg-white/[0.05]">
            <Plus size={14} />
          </div>
          <span className="text-sm text-text-secondary">Add new profile</span>
        </button>
      </div>

      <div className="flex flex-col gap-1 border-t border-border-subtle/40 bg-black/[0.02] p-2 dark:bg-white/[0.02]">
        <button
          onClick={() => {
            window.bridge.requestNewTab('chrome://settings/settings/profiles');
            window.close();
          }}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-xs text-text-secondary transition-colors hover:bg-surface-hover"
        >
          <Settings size={14} />
          Manage profiles
        </button>
        <button className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-xs text-text-secondary transition-colors hover:bg-surface-hover">
          <Shield size={14} />
          Privacy and security
        </button>
      </div>
    </div>
  );
}
