import { useEffect, useState } from 'react';
import { useActiveTab } from '@/hooks/useActiveTab';
import { getInternalParams } from '@/lib/url';
import { Copy, Check, ListOrdered, WrapText, Globe } from 'lucide-react';
import { cn } from '@/lib/cn';

export function ViewSourcePage() {
  const activeTab = useActiveTab();
  const [source, setSource] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [showLineNumbers, setShowLineNumbers] = useState<boolean>(true);
  const [wordWrap, setWordWrap] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);

  const params = activeTab ? getInternalParams(activeTab.url) : new URLSearchParams();
  const originalUrl = params.get('url') || '';
  const targetTabId = params.get('targetTabId') || '';

  useEffect(() => {
    let active = true;
    const fetchSource = async () => {
      setLoading(true);
      try {
        const src = await window.bridge.getPageSource({ tabId: targetTabId, url: originalUrl });
        if (active) {
          setSource(src);
        }
      } catch (err) {
        console.error('Failed to get page source:', err);
        if (active) {
          setSource(`<!-- Error loading page source: ${err instanceof Error ? err.message : String(err)} -->`);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };
    fetchSource();
    return () => {
      active = false;
    };
  }, [targetTabId, originalUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(source);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Copy failed:', err);
    }
  };

  const highlightLine = (line: string): string => {
    if (!line) return '&nbsp;';
    
    // Escape HTML first to prevent HTML injection inside our React component
    let escaped = line
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    // Syntax highlighting Regex
    // Comments: <!-- ... -->
    escaped = escaped.replace(
      /(&lt;!--[\s\S]*?--&gt;)/g,
      '<span class="text-text-muted/65 italic select-text">$1</span>'
    );
    
    // Doctype: <!DOCTYPE ...>
    escaped = escaped.replace(
      /(&lt;!DOCTYPE[\s\S]*?&gt;)/gi,
      '<span class="text-accent-500 font-bold select-text">$1</span>'
    );

    // Tags: </tag or <tag (excluding attributes inside tag opening)
    escaped = escaped.replace(
      /(&lt;\/?[a-zA-Z0-9:-]+)/g,
      '<span class="text-purple-400 font-medium select-text">$1</span>'
    );

    // Attributes inside tags: name=
    escaped = escaped.replace(
      /(\s[a-zA-Z0-9:-]+=)/g,
      '<span class="text-orange-400 font-normal select-text">$1</span>'
    );

    // Attribute string values: "..." or '...'
    escaped = escaped.replace(
      /(&quot;.*?&quot;|&#39;.*?&#39;)/g,
      '<span class="text-emerald-400 select-text">$1</span>'
    );

    return escaped;
  };

  const lines = source.split('\n');

  return (
    <div className="flex h-full w-full flex-col bg-[#0b0b0c] text-text-primary select-text">
      {/* Premium Header */}
      <div className="flex flex-none items-center justify-between border-b border-border-subtle bg-surface-elevated/45 px-6 py-3.5 backdrop-blur-md select-none">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-hover text-text-secondary">
            <Globe size={16} />
          </div>
          <div>
            <div className="text-2xs font-semibold uppercase tracking-widest text-text-muted">Source Viewer</div>
            <div className="max-w-[450px] truncate text-sm font-medium text-text-primary" title={originalUrl}>
              {originalUrl || 'Unknown source'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Options */}
          <button
            onClick={() => setShowLineNumbers(!showLineNumbers)}
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs transition-colors duration-150",
              showLineNumbers ? "bg-accent-500/10 text-accent-500 font-medium" : "text-text-secondary hover:bg-surface-hover"
            )}
            title="Toggle Line Numbers"
          >
            <ListOrdered size={14} />
            <span>Line Numbers</span>
          </button>

          <button
            onClick={() => setWordWrap(!wordWrap)}
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs transition-colors duration-150",
              wordWrap ? "bg-accent-500/10 text-accent-500 font-medium" : "text-text-secondary hover:bg-surface-hover"
            )}
            title="Toggle Word Wrap"
          >
            <WrapText size={14} />
            <span>Word Wrap</span>
          </button>

          <div className="mx-2 h-4 w-px bg-border-subtle/60" />

          {/* Copy Button */}
          <button
            onClick={handleCopy}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg bg-accent-500 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-accent-600 active:scale-95 disabled:opacity-50"
          >
            {copied ? (
              <>
                <Check size={14} />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy size={14} />
                <span>Copy HTML</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Code Area */}
      <div className="flex-1 overflow-auto p-6 font-mono text-xs leading-5 select-text">
        {loading ? (
          <div className="flex h-full w-full items-center justify-center select-none">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-accent-500 border-t-transparent" />
          </div>
        ) : (
          <div className={cn("flex min-w-full font-mono select-text", wordWrap ? "whitespace-pre-wrap break-all" : "whitespace-pre")}>
            {showLineNumbers && (
              <div className="w-12 select-none border-r border-border-subtle/30 text-right pr-4 text-text-muted/65 select-none">
                {lines.map((_, idx) => (
                  <div key={idx} className="h-5 select-none">{idx + 1}</div>
                ))}
              </div>
            )}
            <pre className={cn("flex-1 select-text bg-transparent p-0 pl-4", wordWrap ? "whitespace-pre-wrap break-all" : "whitespace-pre")}>
              <code className="block select-text bg-transparent p-0 font-mono">
                {lines.map((line, idx) => (
                  <div
                    key={idx}
                    className="h-5 select-text hover:bg-white/[0.02]"
                    dangerouslySetInnerHTML={{ __html: highlightLine(line) }}
                  />
                ))}
              </code>
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
