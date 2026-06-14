import { useState } from 'react';
import { Modal } from '@/components/shared/Modal';
import { Button } from '@/components/shared/Button';
import { Toggle } from '@/components/shared/Toggle';
import { Select } from '@/components/shared/Select';
import { useHistoryStore } from '@/stores/historyStore';
import { cn } from '@/lib/cn';

interface ClearDataModalProps {
  open: boolean;
  onClose: () => void;
}

const TIME_RANGES = [
  { value: 'hour', label: 'Last hour', ms: 60 * 60 * 1000 },
  { value: 'day', label: 'Last 24 hours', ms: 24 * 60 * 60 * 1000 },
  { value: 'week', label: 'Last 7 days', ms: 7 * 24 * 60 * 60 * 1000 },
  { value: 'month', label: 'Last 4 weeks', ms: 28 * 24 * 60 * 60 * 1000 },
  { value: 'all', label: 'All time', ms: 0 },
] as const;

type RangeValue = (typeof TIME_RANGES)[number]['value'];

export function ClearDataModal({ open, onClose }: ClearDataModalProps) {
  const [tab, setTab] = useState<'basic' | 'advanced'>('basic');
  const [range, setRange] = useState<RangeValue>('hour');
  const [history, setHistory] = useState(true);
  const [cookies, setCookies] = useState(false);
  const [cache, setCache] = useState(false);
  const [passwords, setPasswords] = useState(false);

  const submit = async () => {
    const r = TIME_RANGES.find((x) => x.value === range);
    const sinceMs = r?.ms ? Date.now() - r.ms : undefined;

    if (history) {
      await useHistoryStore.getState().clear(sinceMs);
    }
    
    await window.bridge.clearBrowsingData({
      cookies,
      cache,
      history,
      passwords: tab === 'advanced' ? passwords : false,
      timeRange: range,
    });
    
    await useHistoryStore.getState().refresh();
    onClose();
  };

  const isClearDisabled = !history && !cookies && !cache && !(tab === 'advanced' && passwords);

  return (
    <Modal open={open} onClose={onClose} title="Clear browsing data" width="md">
      <div className="px-6 pt-4 pb-2">
        <div className="flex gap-1 p-1 bg-surface-overlay rounded-lg w-fit">
          {(['basic', 'advanced'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                'px-4 py-1.5 rounded-md text-sm font-medium capitalize transition-colors',
                tab === t ? 'bg-surface-elevated shadow-soft-sm text-text-primary' : 'text-text-secondary',
              )}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="px-6 py-5 space-y-5">
        <div>
          <label className="block text-2xs font-medium text-text-secondary mb-2 uppercase tracking-wider">
            Time range
          </label>
          <Select
            value={range}
            onChange={(v) => setRange(v as RangeValue)}
            options={TIME_RANGES.map((r) => ({ value: r.value, label: r.label }))}
            width="100%"
          />
        </div>

        <Row
          label="Browsing history"
          description={`${useHistoryStore.getState().recent.length} items`}
          checked={history}
          onChange={setHistory}
        />
        <Row
          label="Cookies and other site data"
          description="Signs you out of most sites"
          checked={cookies}
          onChange={setCookies}
        />
        <Row
          label="Cached images and files"
          description="Frees up storage space"
          checked={cache}
          onChange={setCache}
        />
        {tab === 'advanced' && (
          <Row
            label="Passwords and other sign-in data"
            description="Clear saved passwords"
            checked={passwords}
            onChange={setPasswords}
          />
        )}
      </div>

      <div className="flex items-center justify-end gap-2 px-6 py-4 bg-black/[0.015] dark:bg-white/[0.015]">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="danger" onClick={submit} disabled={isClearDisabled}>
          Clear data
        </Button>
      </div>
    </Modal>
  );
}

function Row({
  label,
  description,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <div className="text-sm text-text-primary">{label}</div>
        <div className="text-2xs text-text-muted">{description}</div>
      </div>
      <Toggle checked={checked} onChange={onChange} disabled={disabled} />
    </div>
  );
}
