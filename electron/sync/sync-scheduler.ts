import { getAllSettings } from '../db/settings';
import { getStoredGoogleAccount } from '../google-oauth';
import { SyncEngine } from './sync-engine';
import { DeltaSyncEngine } from './delta';
import type { Tab } from '../../shared/tab-types';

const SYNC_INTERVAL_MS = 5 * 60 * 1000;

export class SyncScheduler {
  private timer: ReturnType<typeof setInterval> | null = null;
  private getTabs: () => Tab[];
  private deltaEngines = new Map<string, DeltaSyncEngine>();

  constructor(getTabs: () => Tab[]) {
    this.getTabs = getTabs;
  }

  start(): void {
    if (this.timer) return;

    this.runOnce();

    this.timer = setInterval(() => {
      this.runOnce();
    }, SYNC_INTERVAL_MS);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async triggerNow(): Promise<void> {
    await this.runOnce();
  }

  /**
   * Get the delta sync engine for a profile.
   */
  getDeltaEngine(profileId: string): DeltaSyncEngine {
    let engine = this.deltaEngines.get(profileId);
    if (!engine) {
      engine = new DeltaSyncEngine(profileId);
      engine.initialize();
      this.deltaEngines.set(profileId, engine);
    }
    return engine;
  }

  private async runOnce(): Promise<void> {
    try {
      const allProfiles = this.collectProfileIds();
      for (const profileId of allProfiles) {
        const settings = getAllSettings(profileId);
        const googleAccount = getStoredGoogleAccount(profileId);
        if (settings.syncEnabled && googleAccount) {
          // Use delta sync engine for incremental sync
          const deltaEngine = this.getDeltaEngine(profileId);
          const result = await deltaEngine.performSync();

          if (!result.success) {
            console.warn(`[sync-scheduler] delta sync had errors for ${profileId}:`, result.errors);
            // Fall back to full sync if delta sync fails
            try {
              const legacyEngine = new SyncEngine(profileId);
              await legacyEngine.performSync(this.getTabs());
            } catch (legacyErr) {
              console.error(`[sync-scheduler] legacy sync also failed for ${profileId}:`, legacyErr);
            }
          }
        }
      }
    } catch (err) {
      console.error('[sync-scheduler] sync cycle error:', err);
    }
  }

  private collectProfileIds(): string[] {
    const ids = new Set<string>();
    ids.add('default');
    try {
      const settings = getAllSettings('default');
      if (settings.profiles) {
        for (const p of settings.profiles) {
          ids.add(p.id);
        }
      }
    } catch { /* ignore */ }
    return Array.from(ids);
  }
}
