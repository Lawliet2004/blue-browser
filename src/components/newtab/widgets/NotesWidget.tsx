import { useEffect, useRef, useState } from 'react';
import { StickyNote } from 'lucide-react';
import { WidgetShell } from './WidgetShell';

const STORAGE_KEY = 'ntp-notes-content';
const MAX_CHARS = 500;

export function NotesWidget() {
  const [content, setContent] = useState(() => {
    try { return localStorage.getItem(STORAGE_KEY) || ''; } catch { return ''; }
  });
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, []);

  const handleChange = (value: string) => {
    if (value.length > MAX_CHARS) return;
    setContent(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      try { localStorage.setItem(STORAGE_KEY, value); } catch { /* ignore */ }
    }, 500);
  };

  return (
    <WidgetShell
      title="Notes"
      icon={<StickyNote size={16} className="text-text-secondary" />}
    >
      <textarea
        value={content}
        onChange={(e) => handleChange(e.target.value)}
        placeholder="Quick notes..."
        className="w-full h-24 bg-transparent text-xs text-text-primary placeholder:text-text-muted resize-none outline-none"
        spellCheck={false}
      />
      <div className="text-right text-[10px] text-text-muted mt-1">
        {content.length}/{MAX_CHARS}
      </div>
    </WidgetShell>
  );
}
