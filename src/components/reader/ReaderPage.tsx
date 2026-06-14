import { useEffect, useState, useMemo } from 'react';
import { getInternalParams } from '@/lib/url';
import { useActiveTab } from '@/hooks/useActiveTab';
import { Spinner } from '@/components/shared/Spinner';
import { Button } from '@/components/shared/Button';
import { ArrowLeft, Type, Moon, Sun } from 'lucide-react';
import { Readability } from '@mozilla/readability';
import { cn } from '@/lib/cn';

interface ArticleContent {
  title: string;
  content: string;
  textContent: string;
  byline: string;
  excerpt: string;
}

export function ReaderPage() {
  const activeTab = useActiveTab();
  const [content, setContent] = useState<ArticleContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fontSize, setFontSize] = useState(18);
  const [theme, setTheme] = useState<'light' | 'dark' | 'sepia'>('light');

  const url = useMemo(() => {
    if (!activeTab) return null;
    return getInternalParams(activeTab.url).get('url');
  }, [activeTab]);

  useEffect(() => {
    if (!url) return;

    let cancelled = false;

    const fetchContent = async () => {
      setLoading(true);
      setError(null);
      try {
        const html = await window.bridge.fetchHtml(url);
        if (cancelled) return;
        
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const base = doc.createElement('base');
        base.href = url;
        doc.head.appendChild(base);

        const reader = new Readability(doc);
        const article = reader.parse();

        if (cancelled) return;

        if (article) {
          setContent({
            title: article.title ?? 'Untitled article',
            content: article.content ?? '',
            textContent: article.textContent ?? '',
            byline: article.byline ?? '',
            excerpt: article.excerpt ?? '',
          });
        } else {
          setError('Failed to extract article content.');
        }
      } catch (err) {
        if (!cancelled) setError('Failed to fetch article content.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchContent();

    return () => { cancelled = true; };
  }, [url]);

  const handleBack = () => {
    if (url && activeTab) {
      window.bridge.navigate({ tabId: activeTab.id, windowId: activeTab.windowId, url });
    }
  };

  if (loading) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-4 text-text-muted">
        <Spinner size={24} />
        <p className="text-sm">Preparing article...</p>
      </div>
    );
  }

  if (error || !content) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-4 p-8 text-center">
        <p className="text-text-secondary">{error || 'Something went wrong.'}</p>
        <Button onClick={handleBack}>Return to original page</Button>
      </div>
    );
  }

  return (
    <div className={cn(
      "h-full w-full overflow-y-auto transition-colors duration-300",
      theme === 'light' ? "bg-white text-neutral-900" :
      theme === 'dark' ? "bg-neutral-900 text-neutral-100" :
      "bg-[#f4ecd8] text-[#5b4636]"
    )}>
      {/* Reader Toolbar */}
      <div className="sticky top-0 z-20 w-full border-b border-black/5 dark:border-white/5 backdrop-blur-md bg-inherit/80 px-4 h-12 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={handleBack}>
            <ArrowLeft size={16} />
          </Button>
          <span className="text-xs font-medium truncate max-w-[200px] opacity-60">
            {content.title}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <div className="flex items-center bg-black/5 dark:bg-white/5 rounded-lg p-0.5 mr-2">
            <button 
              onClick={() => setTheme('light')}
              className={cn("w-7 h-7 rounded-md flex items-center justify-center transition", theme === 'light' && "bg-white shadow-sm shadow-black/10")}
            >
              <Sun size={14} className={theme === 'light' ? "text-amber-600" : "text-text-muted"} />
            </button>
            <button 
              onClick={() => setTheme('sepia')}
              className={cn("w-7 h-7 rounded-md flex items-center justify-center transition", theme === 'sepia' && "bg-[#f4ecd8] shadow-sm shadow-black/10")}
            >
              <div className="w-3 h-3 rounded-full bg-[#5b4636]/20" />
            </button>
            <button 
              onClick={() => setTheme('dark')}
              className={cn("w-7 h-7 rounded-md flex items-center justify-center transition", theme === 'dark' && "bg-neutral-800 shadow-sm shadow-black/10")}
            >
              <Moon size={14} className={theme === 'dark' ? "text-blue-400" : "text-text-muted"} />
            </button>
          </div>

          <div className="flex items-center bg-black/5 dark:bg-white/5 rounded-lg p-0.5">
            <button onClick={() => setFontSize(s => Math.max(12, s - 1))} className="w-7 h-7 rounded-md hover:bg-black/5 dark:hover:bg-white/5 flex items-center justify-center text-xs font-bold">A-</button>
            <div className="px-2 text-[10px] font-mono opacity-50">{fontSize}px</div>
            <button onClick={() => setFontSize(s => Math.min(32, s + 1))} className="w-7 h-7 rounded-md hover:bg-black/5 dark:hover:bg-white/5 flex items-center justify-center text-sm font-bold">A+</button>
          </div>
        </div>
      </div>

      {/* Article Content */}
      <article className="max-w-2xl mx-auto py-16 px-6">
        <header className="mb-10">
          <h1 className="text-4xl font-bold leading-tight mb-4 tracking-tight">
            {content.title}
          </h1>
          {content.byline && (
            <div className="text-sm opacity-60 font-medium">
              By {content.byline}
            </div>
          )}
        </header>

        <div 
          className="reader-content leading-relaxed prose dark:prose-invert max-w-none"
          style={{ fontSize: `${fontSize}px` }}
          dangerouslySetInnerHTML={{ __html: content.content }}
        />
      </article>

      <style>{`
        .reader-content p { margin-bottom: 1.5em; }
        .reader-content h2 { font-size: 1.5em; font-weight: bold; margin-top: 2em; margin-bottom: 0.8em; }
        .reader-content h3 { font-size: 1.25em; font-weight: bold; margin-top: 1.5em; margin-bottom: 0.6em; }
        .reader-content img { max-width: 100%; height: auto; border-radius: 8px; margin: 2em 0; }
        .reader-content blockquote { border-left: 4px solid currentColor; padding-left: 1.5em; opacity: 0.8; font-style: italic; margin: 2em 0; }
        .reader-content pre { background: rgba(0,0,0,0.05); padding: 1em; border-radius: 8px; overflow-x: auto; margin: 1.5em 0; }
      `}</style>
    </div>
  );
}

