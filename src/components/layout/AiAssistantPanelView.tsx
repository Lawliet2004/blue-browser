import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, AlertCircle, Send } from 'lucide-react';
import { useSettingsStore } from '@/stores/settingsStore';
import { IconButton } from '@/components/shared/IconButton';
import { generateAIResponse } from '@/lib/aiService';

interface AIAssistantViewProps {
  activeTab?: any;
  activeTabId: string | null;
  onNavigate: (url: string) => void;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

function renderBoldText(text: string) {
  const parts = text.split(/(\*\*.*?\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx} className="font-bold text-text-primary">{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

function renderMarkdownLite(text: string) {
  const parts = text.split(/(```[\s\S]*?```)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('```') && part.endsWith('```')) {
      const match = part.match(/```(\w*)\n([\s\S]*?)```/);
      const code = match ? match[2] : part.slice(3, -3);
      const lang = match ? match[1] : '';
      return (
        <pre key={idx} className="my-2 p-2.5 bg-black/25 dark:bg-white/[0.03] rounded-lg font-mono text-[10px] overflow-x-auto border border-border-subtle max-w-full select-text">
          {lang && <div className="text-[8px] text-text-secondary uppercase mb-1 font-sans font-bold">{lang}</div>}
          <code className="text-text-primary">{code.trim()}</code>
        </pre>
      );
    }
    
    const lines = part.split('\n');
    return (
      <div key={idx} className="space-y-1 select-text">
        {lines.map((line, lineIdx) => {
          let content: React.ReactNode = line;
          const isBullet = line.trim().startsWith('* ') || line.trim().startsWith('- ');
          if (isBullet) {
            const bulletText = line.replace(/^[\s*-]+/, '').trim();
            content = (
              <li className="list-disc list-inside ml-1.5 text-[11px] text-text-primary">
                {renderBoldText(bulletText)}
              </li>
            );
          } else {
            content = renderBoldText(line);
          }
          return <div key={lineIdx} className="min-h-[4px]">{content}</div>;
        })}
      </div>
    );
  });
}

export function AiAssistantPanelView({ activeTab, activeTabId, onNavigate }: AIAssistantViewProps) {
  const aiProvider = useSettingsStore((s) => s.settings.aiProvider);
  const aiApiKey = useSettingsStore((s) => s.settings.aiApiKey);
  const aiModel = useSettingsStore((s) => s.settings.aiModel);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (loading) {
      scrollRef.current?.scrollIntoView({ behavior: 'instant' });
    } else {
      scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading]);

  const handleSend = async (textToSend = input) => {
    const query = textToSend.trim();
    if (!query || !aiApiKey) return;

    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setInput('');
    const newMsg: ChatMessage = { role: 'user', content: query };
    setMessages((prev) => [...prev, newMsg]);
    setLoading(true);

    try {
      const responseText = await generateAIResponse(query, {
        provider: aiProvider,
        apiKey: aiApiKey,
        model: aiModel,
      });
      if (controller.signal.aborted) return;
      setMessages((prev) => [...prev, { role: 'assistant', content: responseText }]);
    } catch (err) {
      if (controller.signal.aborted) return;
      console.error(err);
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `⚠️ Failed to generate response: ${
            err instanceof Error ? err.message : String(err)
          }`,
        },
      ]);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  const handleSummarizePage = async () => {
    if (!activeTabId || !aiApiKey) return;

    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setMessages((prev) => [
      ...prev,
      { role: 'user', content: `Summarize this page: "${activeTab?.title || activeTab?.url}"` },
    ]);

    try {
      const html = await window.bridge.getPageSource({ tabId: activeTabId });
      const cleanHtml = html
        .replace(/<script[^>]*>([\s\S]*?)<\/script>/gi, '')
        .replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .substring(0, 12000);

      const summaryPrompt = `Summarize the following web page content concisely. Highlight key topics, findings, or features:
Title: ${activeTab?.title || ''}
URL: ${activeTab?.url || ''}
Content Snippet:
${cleanHtml}`;

      const responseText = await generateAIResponse(summaryPrompt, {
        provider: aiProvider,
        apiKey: aiApiKey,
        model: aiModel,
      });

      if (controller.signal.aborted) return;
      setMessages((prev) => [...prev, { role: 'assistant', content: responseText }]);
    } catch (err) {
      if (controller.signal.aborted) return;
      console.error(err);
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `⚠️ Summarization failed: ${
            err instanceof Error ? err.message : String(err)
          }`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleExtractActionItems = async () => {
    if (!activeTabId || !aiApiKey) return;

    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setMessages((prev) => [
      ...prev,
      { role: 'user', content: `Extract action items from: "${activeTab?.title || activeTab?.url}"` },
    ]);

    try {
      const html = await window.bridge.getPageSource({ tabId: activeTabId });
      const cleanHtml = html
        .replace(/<script[^>]*>([\s\S]*?)<\/script>/gi, '')
        .replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .substring(0, 12000);

      const actionPrompt = `Analyze the following web page content and extract key action items, next steps, or checklist items. Format them nicely:
Title: ${activeTab?.title || ''}
URL: ${activeTab?.url || ''}
Content Snippet:
${cleanHtml}`;

      const responseText = await generateAIResponse(actionPrompt, {
        provider: aiProvider,
        apiKey: aiApiKey,
        model: aiModel,
      });

      if (controller.signal.aborted) return;
      setMessages((prev) => [...prev, { role: 'assistant', content: responseText }]);
    } catch (err) {
      if (controller.signal.aborted) return;
      console.error(err);
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `⚠️ Failed to extract action items: ${
            err instanceof Error ? err.message : String(err)
          }`,
        },
      ]);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  const handleExplainCode = async () => {
    if (!activeTabId || !aiApiKey) return;

    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setMessages((prev) => [
      ...prev,
      { role: 'user', content: `Explain code on: "${activeTab?.title || activeTab?.url}"` },
    ]);

    try {
      const html = await window.bridge.getPageSource({ tabId: activeTabId });
      const cleanHtml = html
        .replace(/<script[^>]*>([\s\S]*?)<\/script>/gi, '')
        .replace(/<style[^>]*>([\s\S]*?)<\/script>/gi, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .substring(0, 12000);

      const codePrompt = `Analyze the following web page content and identify any code snippets, technologies, or programming logic, and explain them step-by-step:
Title: ${activeTab?.title || ''}
URL: ${activeTab?.url || ''}
Content Snippet:
${cleanHtml}`;

      const responseText = await generateAIResponse(codePrompt, {
        provider: aiProvider,
        apiKey: aiApiKey,
        model: aiModel,
      });

      if (controller.signal.aborted) return;
      setMessages((prev) => [...prev, { role: 'assistant', content: responseText }]);
    } catch (err) {
      if (controller.signal.aborted) return;
      console.error(err);
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `⚠️ Code explanation failed: ${
            err instanceof Error ? err.message : String(err)
          }`,
        },
      ]);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  const handleOpenSettings = () => {
    onNavigate('chrome://settings');
  };

  if (!aiApiKey) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-6 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-900/10 flex items-center justify-center text-amber-500 animate-pulse">
          <AlertCircle size={24} />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-xs font-bold text-text-primary">AI Assistant Not Configured</h3>
          <p className="text-[10px] text-text-secondary leading-relaxed max-w-[220px] mx-auto">
            To use the page-aware AI assistant, please set up your OpenAI or Anthropic API key in Settings first.
          </p>
        </div>
        <button
          onClick={handleOpenSettings}
          className="px-4 py-2 bg-accent-500 hover:bg-accent-600 text-white font-semibold rounded-lg text-xs transition active:scale-95 shadow-soft-md"
        >
          Open Settings
        </button>
      </div>
    );
  }

  const isCurrentTabSummarizable = activeTab && !activeTab.isInternal && activeTab.url;

  return (
    <div className="flex flex-col h-full bg-surface-base">
      {/* Prompt suggestions or page-aware summary action */}
      {messages.length === 0 && (
        <div className="flex-none p-3 border-b border-border-subtle bg-black/[0.01] dark:bg-white/[0.01] space-y-2">
          <div className="text-[10px] font-semibold text-text-secondary px-1 flex items-center gap-1">
            <Sparkles size={11} className="text-accent-500" />
            <span>Page Actions</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              disabled={!isCurrentTabSummarizable}
              onClick={handleSummarizePage}
              className={`flex items-center justify-center py-2 px-1 rounded-lg border text-[9px] font-semibold transition active:scale-[0.98] ${
                isCurrentTabSummarizable
                  ? 'border-accent-500/20 bg-accent-50 hover:bg-accent-100/80 dark:bg-accent-500/10 dark:hover:bg-accent-500/20 text-accent-600 dark:text-accent-400'
                  : 'border-border-subtle bg-black/[0.01] text-text-secondary cursor-not-allowed'
              }`}
              title="Summarize current page"
            >
              Summarize
            </button>
            <button
              disabled={!isCurrentTabSummarizable}
              onClick={handleExtractActionItems}
              className={`flex items-center justify-center py-2 px-1 rounded-lg border text-[9px] font-semibold transition active:scale-[0.98] ${
                isCurrentTabSummarizable
                  ? 'border-accent-500/20 bg-accent-50 hover:bg-accent-100/80 dark:bg-accent-500/10 dark:hover:bg-accent-500/20 text-accent-600 dark:text-accent-400'
                  : 'border-border-subtle bg-black/[0.01] text-text-secondary cursor-not-allowed'
              }`}
              title="Extract action items"
            >
              Action Items
            </button>
            <button
              disabled={!isCurrentTabSummarizable}
              onClick={handleExplainCode}
              className={`flex items-center justify-center py-2 px-1 rounded-lg border text-[9px] font-semibold transition active:scale-[0.98] ${
                isCurrentTabSummarizable
                  ? 'border-accent-500/20 bg-accent-50 hover:bg-accent-100/80 dark:bg-accent-500/10 dark:hover:bg-accent-500/20 text-accent-600 dark:text-accent-400'
                  : 'border-border-subtle bg-black/[0.01] text-text-secondary cursor-not-allowed'
              }`}
              title="Explain code on this page"
            >
              Explain Code
            </button>
          </div>
        </div>
      )}

      {/* Messages Workspace */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center space-y-3 py-12">
            <div className="w-10 h-10 rounded-2xl bg-accent-50 dark:bg-accent-500/10 flex items-center justify-center text-accent-500">
              <Sparkles size={18} />
            </div>
            <div className="space-y-1">
              <div className="text-xs font-bold text-text-primary">Chat with AI</div>
              <p className="text-[10px] text-text-secondary leading-relaxed max-w-[200px]">
                Ask questions about the current page, explain concepts, or chat freely.
              </p>
            </div>
          </div>
        ) : (
          messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex flex-col max-w-[85%] ${
                m.role === 'user' ? 'ml-auto items-end' : 'mr-auto items-start'
              }`}
            >
              <div
                className={`px-3 py-2 rounded-2xl text-xs leading-relaxed selection:bg-accent-500/30 shadow-sm ${
                  m.role === 'user'
                    ? 'bg-accent-500 text-white rounded-br-sm whitespace-pre-wrap select-text'
                    : 'bg-black/[0.04] dark:bg-white/[0.04] text-text-primary rounded-bl-sm border border-border-subtle'
                }`}
              >
                {m.role === 'user' ? m.content : renderMarkdownLite(m.content)}
              </div>
            </div>
          ))
        )}

        {loading && (
          <div className="flex items-center gap-1 px-3 py-2 rounded-2xl bg-black/[0.04] dark:bg-white/[0.04] text-text-secondary max-w-[80px] justify-center flex-none border border-border-subtle rounded-bl-sm animate-pulse">
            <span className="w-1.5 h-1.5 rounded-full bg-text-secondary animate-bounce delay-100" />
            <span className="w-1.5 h-1.5 rounded-full bg-text-secondary animate-bounce delay-200" />
            <span className="w-1.5 h-1.5 rounded-full bg-text-secondary animate-bounce delay-300" />
          </div>
        )}
        <div ref={scrollRef} />
      </div>

      {/* Input area */}
      <div className="flex-none p-3 border-t border-border-subtle bg-surface-overlay/80 backdrop-blur-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex items-center gap-2 bg-black/[0.02] dark:bg-white/[0.02] border border-border-subtle rounded-xl px-3 py-1.5 focus-within:border-accent-500 focus-within:bg-surface-base transition"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask assistant anything..."
            className="flex-1 bg-transparent border-none text-xs focus:outline-none focus:ring-0 text-text-primary placeholder:text-text-secondary/70"
          />
          <IconButton
            type="submit"
            disabled={!input.trim() || loading}
            aria-label="Send message"
            className="hover:bg-accent-500/10 hover:text-accent-500 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-text-secondary transition rounded-lg p-1.5"
          >
            <Send size={12} />
          </IconButton>
        </form>
      </div>
    </div>
  );
}
