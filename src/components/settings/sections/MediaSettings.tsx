import { useEffect, useState } from 'react';
import { SettingsCard } from '../SettingsPrimitives';
import { Film, CheckCircle2, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/cn';

interface MediaCapabilities {
  hasWidevine: boolean;
  hasH264: boolean;
  canPlayProprietary: boolean;
  hardwareAccelerationEnabled: boolean;
}

export function MediaSettings() {
  const [caps, setCaps] = useState<MediaCapabilities | null>(null);

  useEffect(() => {
    window.bridge.getMediaCapabilities().then(setCaps).catch(console.error);
  }, []);

  return (
    <div className="max-w-3xl animate-in fade-in slide-in-from-bottom-2 duration-300">
      <h2 className="text-[22px] font-semibold text-text-primary mb-6 flex items-center gap-3">
        <Film size={24} className="text-accent-500" />
        Media & DRM Capabilities
      </h2>

      <div className="space-y-6">
        <SettingsCard
          title="Widevine Content Decryption Module (DRM)"
          description="Allows playback of protected content from Netflix, Spotify, Hulu, etc."
        >
          <div className="flex flex-col gap-3 mt-4">
            {caps?.hasWidevine ? (
              <div className="flex items-center gap-2 text-green-500 bg-green-500/10 px-4 py-3 rounded-xl">
                <CheckCircle2 size={18} />
                <span className="text-sm font-medium">Supported. DRM content will play normally.</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-amber-500 bg-amber-500/10 px-4 py-3 rounded-xl border border-amber-500/20">
                <AlertCircle size={18} />
                <span className="text-sm font-medium">Unsupported in this build. Commercial DRM video will fail to load.</span>
              </div>
            )}
          </div>
        </SettingsCard>

        <SettingsCard
          title="Proprietary Codecs (H.264 / AAC)"
          description="Required for most modern video streaming."
        >
          <div className="flex flex-col gap-3 mt-4">
            {caps?.hasH264 ? (
              <div className="flex items-center gap-2 text-green-500 bg-green-500/10 px-4 py-3 rounded-xl">
                <CheckCircle2 size={18} />
                <span className="text-sm font-medium">Supported. H.264 video will play natively.</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-amber-500 bg-amber-500/10 px-4 py-3 rounded-xl border border-amber-500/20">
                <AlertCircle size={18} />
                <span className="text-sm font-medium">Unsupported. Only open codecs like WebM/VP9 are available.</span>
              </div>
            )}
          </div>
        </SettingsCard>
        
        <SettingsCard
          title="Hardware Acceleration"
          description="Offloads video decoding to the GPU to save battery and CPU."
        >
          <div className="flex flex-col gap-3 mt-4">
            {caps?.hardwareAccelerationEnabled ? (
              <div className="flex items-center gap-2 text-green-500 bg-green-500/10 px-4 py-3 rounded-xl">
                <CheckCircle2 size={18} />
                <span className="text-sm font-medium">Enabled (GPU Decoding Active).</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-text-secondary bg-surface-raised px-4 py-3 rounded-xl border border-border-subtle/30">
                <AlertCircle size={18} />
                <span className="text-sm font-medium">Disabled. Video will decode via software.</span>
              </div>
            )}
          </div>
        </SettingsCard>
      </div>
    </div>
  );
}
