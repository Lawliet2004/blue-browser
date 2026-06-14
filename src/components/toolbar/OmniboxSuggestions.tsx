import { memo } from 'react';
import { motion } from 'framer-motion';
import { Star, Clock, Search } from 'lucide-react';
import type { OmniboxSuggestion } from '@shared/tab-types';
import { Favicon } from '@/components/shared/Favicon';
import { stripProtocolForDisplay } from '@/lib/url';
import { cn } from '@/lib/cn';

interface OmniboxSuggestionsProps {
  suggestions: OmniboxSuggestion[];
  highlight: number;
  onSelect: (s: OmniboxSuggestion) => void;
  onHover: (idx: number) => void;
  query: string;
}

const SuggestionItem = memo(function SuggestionItem({
  suggestion,
  isHighlighted,
  onSelect,
  onHover,
  query,
  index,
}: {
  suggestion: OmniboxSuggestion;
  isHighlighted: boolean;
  onSelect: (s: OmniboxSuggestion) => void;
  onHover: (idx: number) => void;
  query: string;
  index: number;
}) {
  const Icon = suggestion.type === 'bookmark' ? Star : suggestion.type === 'history' ? Clock : Search;
  const display = suggestion.type === 'search' ? suggestion.title : suggestion.title;
  const sub = suggestion.type === 'search' ? '' : stripProtocolForDisplay(suggestion.url);
  return (
    <button
      key={`${suggestion.type}-${suggestion.url}-${suggestion.title}`}
      id={`omnibox-option-${index}`}
      onMouseEnter={() => onHover(index)}
      onMouseDown={(e) => {
        e.preventDefault();
        onSelect(suggestion);
      }}
      className={cn(
        'w-full px-3 py-2 flex items-center gap-3 text-sm text-left',
        'transition-colors duration-100',
        isHighlighted ? 'bg-accent-50 dark:bg-accent-900/30' : 'hover:bg-surface-hover',
      )}
      role="option"
      aria-selected={isHighlighted}
    >
      {suggestion.type === 'search' ? (
        <Icon size={14} className="flex-none text-text-muted" />
      ) : suggestion.favicon ? (
        <Favicon url={suggestion.url} src={suggestion.favicon} size={16} />
      ) : (
        <Icon size={14} className="flex-none text-text-muted" />
      )}
      <div className="flex-1 min-w-0 flex items-baseline gap-2">
        <span className="truncate text-text-primary">
          {highlightMatch(display, query)}
        </span>
        {sub && <span className="text-text-muted text-xs truncate">— {sub}</span>}
      </div>
      {suggestion.visitCount && suggestion.visitCount > 1 && (
        <span className="text-2xs text-text-muted tabular-nums">{suggestion.visitCount}×</span>
      )}
    </button>
  );
});

export const OmniboxSuggestions = memo(function OmniboxSuggestions({
  suggestions,
  highlight,
  onSelect,
  onHover,
  query,
}: OmniboxSuggestionsProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -4, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.15, ease: [0.4, 0, 0.2, 1] }}
      className={cn(
        'absolute top-full left-0 right-0 mt-1.5 z-50 py-1.5 mx-auto max-w-3xl overflow-hidden',
        'rounded-xl bg-surface-elevated border border-border-subtle/60 shadow-soft-xl',
      )}
      role="listbox"
      id="omnibox-suggestions-listbox"
    >
      {suggestions.map((s, i) => (
        <SuggestionItem
          key={`${s.type}-${s.url}-${s.title}`}
          suggestion={s}
          isHighlighted={i === highlight}
          onSelect={onSelect}
          onHover={onHover}
          query={query}
          index={i}
        />
      ))}
    </motion.div>
  );
});

function highlightMatch(text: string, query: string) {
  if (!query) return text;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <span className="font-semibold text-text-primary">{text.slice(idx, idx + query.length)}</span>
      {text.slice(idx + query.length)}
    </>
  );
}
