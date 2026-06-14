import { useEffect, useState, useCallback, useRef } from 'react';
import { Monitor, X, RefreshCw, Tv, Radio } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface CastDevice {
  id: string;
  name: string;
  host: string;
  port: number;
  type: 'chromecast' | 'dial';
  model?: string;
}

interface CastOverlayProps {
  open: boolean;
  onClose: () => void;
}

export function CastOverlay({ open, onClose }: CastOverlayProps) {
  const [devices, setDevices] = useState<CastDevice[]>([]);
  const [scanning, setScanning] = useState(false);
  const [launching, setLaunching] = useState<string | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const scan = useCallback(async () => {
    setScanning(true);
    try {
      await window.bridge.castStartDiscovery();
      await new Promise((r) => setTimeout(r, 2000));
      if (!isMountedRef.current) return;
      const found = await window.bridge.castGetDevices();
      if (!isMountedRef.current) return;
      setDevices(found);
    } catch (err) {
      if (isMountedRef.current) {
        console.warn('Cast discovery failed:', err);
      }
    } finally {
      if (isMountedRef.current) {
        setScanning(false);
      }
    }
  }, []);

  useEffect(() => {
    if (open) {
      scan();
    }
    return () => {
      window.bridge.castStopDiscovery().catch((err) => console.warn('Cast stop failed:', err));
    };
  }, [open, scan]);

  const handleCast = useCallback(async (device: CastDevice) => {
    setLaunching(device.id);
    try {
      await window.bridge.castLaunchApp({
        deviceId: device.id,
        appName: 'YouTube',
        payload: JSON.stringify({ v: '' }),
      });
    } catch (err) {
      console.warn('Cast launch failed:', err);
    } finally {
      setLaunching(null);
    }
  }, []);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.15 }}
          className="absolute top-full right-2 mt-1 z-[100] w-80 rounded-xl shadow-2xl border overflow-hidden"
          style={{
            background: 'rgb(var(--surface-card))',
            borderColor: 'rgb(var(--border-color))',
          }}
        >
          <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: 'rgb(var(--border-color))' }}>
            <div className="flex items-center gap-2">
              <Tv size={16} className="text-text-secondary" />
              <span className="font-medium text-sm">Cast</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={scan}
                disabled={scanning}
                className="p-1.5 rounded hover:bg-hover-bg transition-colors text-text-secondary disabled:opacity-50"
              >
                <RefreshCw size={14} className={scanning ? 'animate-spin' : ''} />
              </button>
              <button
                onClick={onClose}
                className="p-1.5 rounded hover:bg-hover-bg transition-colors text-text-secondary"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto p-2">
            {scanning && devices.length === 0 && (
              <div className="flex flex-col items-center justify-center py-8 text-text-secondary text-sm gap-2">
                <Radio size={24} className="animate-pulse" />
                <span>Scanning for devices...</span>
              </div>
            )}

            {!scanning && devices.length === 0 && (
              <div className="flex flex-col items-center justify-center py-8 text-text-secondary text-sm gap-2">
                <Monitor size={24} />
                <span>No devices found</span>
                <button
                  onClick={scan}
                  className="text-primary text-xs hover:underline"
                >
                  Scan again
                </button>
              </div>
            )}

            {devices.map((device) => (
              <button
                key={device.id}
                onClick={() => handleCast(device)}
                disabled={launching === device.id}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-hover-bg transition-colors text-left disabled:opacity-50"
              >
                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                  <Tv size={14} className="text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">{device.name}</div>
                  <div className="text-xs text-text-secondary truncate">
                    {device.type === 'chromecast' ? 'Chromecast' : 'DIAL'} {device.model ? `· ${device.model}` : ''}
                  </div>
                </div>
                {launching === device.id ? (
                  <RefreshCw size={14} className="animate-spin text-text-secondary shrink-0" />
                ) : (
                  <div className="w-2 h-2 rounded-full bg-green-500 shrink-0" title="Available" />
                )}
              </button>
            ))}
          </div>

          <div className="px-4 py-2 border-t text-[11px] text-text-secondary" style={{ borderColor: 'rgb(var(--border-color))' }}>
            Available on this network
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
