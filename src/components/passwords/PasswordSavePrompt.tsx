import { usePasswordStore } from '@/stores/passwordStore';
import { Key, X } from 'lucide-react';
import { useEffect, useRef } from 'react';

export function PasswordSavePrompt() {
  const prompt = usePasswordStore((s) => s.prompt);
  const visible = usePasswordStore((s) => s.promptVisible);
  const acceptPrompt = usePasswordStore((s) => s.acceptPrompt);
  const dismissPrompt = usePasswordStore((s) => s.dismissPrompt);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (visible && prompt) {
      timerRef.current = setTimeout(() => {
        dismissPrompt();
      }, 30000);
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [visible, prompt, dismissPrompt]);

  if (!visible || !prompt) return null;

  return (
    <div className="fixed top-14 right-4 z-[9999] w-80 shadow-2xl rounded-xl border border-[rgb(var(--border-default))] bg-[rgb(var(--surface-elevated))] overflow-hidden animate-in slide-in-from-top-2 duration-200">
      <div className="flex items-start gap-3 p-4">
        <div className="w-8 h-8 rounded-full bg-[rgb(var(--accent-500))]/10 flex items-center justify-center flex-shrink-0 mt-0.5">
          <Key size={16} className="text-[rgb(var(--accent-500))]" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold truncate">
              {prompt.isUpdate ? 'Update password?' : 'Save password?'}
            </h3>
            <button
              onClick={dismissPrompt}
              className="p-0.5 rounded hover:bg-[rgb(var(--surface-hover))] flex-shrink-0 transition-colors text-[rgb(var(--text-muted))]"
            >
              <X size={14} />
            </button>
          </div>
          <p className="text-xs text-[rgb(var(--text-muted))] mt-0.5 truncate">
            {prompt.origin}
          </p>
          <div className="mt-1.5 text-xs text-[rgb(var(--text-muted))] truncate">
            {prompt.usernameValue}
          </div>
          <div className="mt-1 text-xs tracking-widest text-[rgb(var(--text-muted))]">
            {'•'.repeat(Math.min(prompt.passwordValue.length, 16))}
          </div>
        </div>
      </div>
      <div className="flex border-t border-[rgb(var(--border-default))]">
        <button
          onClick={dismissPrompt}
          className="flex-1 py-2 text-xs font-medium text-[rgb(var(--text-muted))] hover:bg-[rgb(var(--surface-hover))] transition-colors"
        >
          Never
        </button>
        <button
          onClick={acceptPrompt}
          className="flex-1 py-2 text-xs font-medium text-[rgb(var(--accent-500))] hover:bg-[rgb(var(--accent-500))]/5 transition-colors border-l border-[rgb(var(--border-default))]"
        >
          {prompt.isUpdate ? 'Update' : 'Save'}
        </button>
      </div>
    </div>
  );
}
