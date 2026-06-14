import { usePasskeyStore } from '@/stores/passkeyStore';
import { Fingerprint, X, User } from 'lucide-react';
import { useState } from 'react';

export function PasskeySelectPrompt() {
  const selectPrompt = usePasskeyStore((s) => s.selectPrompt);
  const visible = usePasskeyStore((s) => s.selectPromptVisible);
  const confirmSelect = usePasskeyStore((s) => s.confirmSelect);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (!visible || !selectPrompt) return null;

  // Auto-select first credential if none is selected
  const credentials = selectPrompt.credentials;
  const currentSelection = selectedId || (credentials[0]?.credentialId ?? null);

  return (
    <div className="fixed top-14 right-4 z-[9999] w-80 shadow-2xl rounded-xl border border-[rgb(var(--border-default))] bg-[rgb(var(--surface-elevated))] overflow-hidden animate-in slide-in-from-top-2 duration-200">
      <div className="p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Fingerprint size={16} className="text-[rgb(var(--accent-500))]" />
            <h3 className="text-sm font-semibold truncate">Choose a passkey</h3>
          </div>
          <button
            onClick={() => confirmSelect(null)}
            className="p-0.5 rounded hover:bg-[rgb(var(--surface-hover))] flex-shrink-0 transition-colors text-[rgb(var(--text-muted))]"
          >
            <X size={14} />
          </button>
        </div>
        <p className="text-xs text-[rgb(var(--text-muted))] mb-3">
          Select a passkey to sign in to {selectPrompt.rpId}:
        </p>
        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
          {credentials.map((cred) => {
            const isSelected = currentSelection === cred.credentialId;
            return (
              <button
                key={cred.credentialId}
                onClick={() => setSelectedId(cred.credentialId)}
                className={`w-full text-left p-2.5 rounded-lg border text-xs flex items-center gap-2.5 transition
                  ${
                    isSelected
                      ? 'border-[rgb(var(--accent-500))] bg-[rgb(var(--accent-500))]/5 font-medium'
                      : 'border-[rgb(var(--border-default))] hover:bg-[rgb(var(--surface-hover))]'
                  }`}
              >
                <div className="w-6 h-6 rounded-full bg-[rgb(var(--border-default))]/40 flex items-center justify-center flex-shrink-0">
                  <User size={12} className="text-[rgb(var(--text-muted))]" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[rgb(var(--text-primary))] truncate">
                    {cred.userDisplayName || cred.userName}
                  </div>
                  <div className="text-[10px] text-[rgb(var(--text-muted))] truncate">
                    {cred.userName}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex border-t border-[rgb(var(--border-default))]">
        <button
          onClick={() => confirmSelect(null)}
          className="flex-1 py-2 text-xs font-medium text-[rgb(var(--text-muted))] hover:bg-[rgb(var(--surface-hover))] transition-colors"
        >
          Cancel
        </button>
        <button
          onClick={() => confirmSelect(currentSelection)}
          className="flex-1 py-2 text-xs font-medium text-[rgb(var(--accent-500))] hover:bg-[rgb(var(--accent-500))]/5 transition-colors border-l border-[rgb(var(--border-default))]"
        >
          Sign in
        </button>
      </div>
      <button
        onClick={() => confirmSelect('use-native')}
        className="w-full py-2 text-center text-xs font-medium text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--surface-hover))] transition-colors border-t border-[rgb(var(--border-default))]"
      >
        Use Windows Hello or USB Key
      </button>
    </div>
  );
}
