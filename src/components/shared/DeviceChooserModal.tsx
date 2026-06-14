import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Usb, Bluetooth, Cpu, X, Check, ShieldAlert } from 'lucide-react';
import { Button } from './Button';
import { Modal } from './Modal';
import { cn } from '@/lib/cn';
import type { HardwarePromptEvent, HardwareDevice } from '@shared/ipc-types';

export function DeviceChooserModal() {
  const [prompt, setPrompt] = useState<HardwarePromptEvent | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    return window.bridge.onHardwarePrompt((e) => {
      setPrompt(e);
      setSelectedId(e.devices.length > 0 ? e.devices[0].id : null);
    });
  }, []);

  const handleConnect = async () => {
    if (!prompt) return;
    await window.bridge.selectHardwareDevice(prompt.requestId, selectedId);
    setPrompt(null);
  };

  const handleCancel = async () => {
    if (!prompt) return;
    await window.bridge.selectHardwareDevice(prompt.requestId, null);
    setPrompt(null);
  };

  const Icon = prompt?.type === 'usb' ? Usb : prompt?.type === 'bluetooth' ? Bluetooth : Cpu;
  const label = prompt?.type === 'usb' ? 'USB Device' : prompt?.type === 'bluetooth' ? 'Bluetooth Device' : 'Serial Port';

  return (
    <Modal
      open={!!prompt}
      onClose={handleCancel}
      title={`Select a ${label}`}
      width="md"
    >
      <div className="p-6">
        <div className="flex items-start gap-4 mb-6 bg-black/[0.03] dark:bg-white/[0.03] p-4 rounded-2xl border border-border-subtle/40">
          <div className="p-2 rounded-xl bg-accent-500/10 text-accent-500 mt-0.5">
            <ShieldAlert size={20} />
          </div>
          <div>
            <p className="text-sm font-semibold text-text-primary">Permission Request</p>
            <p className="text-xs text-text-secondary leading-relaxed mt-1">
              <span className="font-mono text-accent-600 dark:text-accent-400">{prompt?.origin}</span> wants to connect to a hardware device. Select a device from the list below to grant access.
            </p>
          </div>
        </div>

        <div className="max-h-[300px] overflow-y-auto space-y-2 mb-6 pr-2 custom-scrollbar">
          {prompt?.devices.length === 0 ? (
            <div className="text-center py-10 text-text-muted italic text-sm">
              No compatible devices found.
            </div>
          ) : (
            prompt?.devices.map((device) => {
              const isSelected = selectedId === device.id;
              return (
                <button
                  key={device.id}
                  onClick={() => setSelectedId(device.id)}
                  className={cn(
                    "w-full flex items-center gap-4 p-4 rounded-2xl border transition-all duration-200 text-left group",
                    isSelected 
                      ? "bg-accent-500/10 border-accent-500 shadow-sm" 
                      : "bg-surface border-border-subtle/60 hover:border-accent-500/50 hover:bg-surface-hover"
                  )}
                >
                  <div className={cn(
                    "p-2 rounded-xl transition-colors",
                    isSelected ? "bg-accent-500 text-white" : "bg-black/[0.05] dark:bg-white/[0.05] text-text-muted group-hover:text-accent-500"
                  )}>
                    <Icon size={18} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={cn(
                      "text-sm font-medium truncate",
                      isSelected ? "text-accent-700 dark:text-accent-300" : "text-text-primary"
                    )}>
                      {device.name}
                    </p>
                    {device.vendorId && (
                      <p className="text-[10px] text-text-muted mt-0.5 font-mono uppercase tracking-wider">
                        VID: {device.vendorId} · PID: {device.productId}
                      </p>
                    )}
                  </div>
                  {isSelected && (
                    <div className="w-5 h-5 rounded-full bg-accent-500 flex items-center justify-center text-white">
                      <Check size={12} />
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-border-subtle/30">
          <Button variant="ghost" onClick={handleCancel}>
            Cancel
          </Button>
          <Button 
            onClick={handleConnect} 
            disabled={!selectedId}
            className="px-6"
          >
            Connect
          </Button>
        </div>
      </div>
    </Modal>
  );
}
