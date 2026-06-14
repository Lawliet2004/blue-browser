import { useState } from 'react';
import { Sparkles, Key, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useSettingsStore } from '@/stores/settingsStore';

interface AISettingsProps {
  searchQuery: string;
}

export function AISettings({ searchQuery }: AISettingsProps) {
  const settings = useSettingsStore((s) => s.settings);
  const setSetting = useSettingsStore((s) => s.set);

  const provider = settings.aiProvider;
  const apiKey = settings.aiApiKey;
  const model = settings.aiModel;

  const [showApiKey, setShowApiKey] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [isTesting, setIsTesting] = useState(false);

  const handleProviderChange = async (newProvider: 'openai' | 'anthropic') => {
    await setSetting('aiProvider', newProvider);
    await setSetting('aiModel', newProvider === 'openai' ? 'gpt-4o-mini' : 'claude-3-5-sonnet-20241022');
    setTestResult(null);
  };

  const handleTestConnection = async () => {
    if (!apiKey) {
      setTestResult({ success: false, message: 'Please enter an API key first' });
      return;
    }

    setIsTesting(true);
    setTestResult(null);

    try {
      const res = await window.bridge.testAIConnection({
        provider,
        apiKey,
        model,
      });
      setTestResult(res);
    } catch (error: any) {
      const errMsg = error?.message?.toLowerCase() || '';
      let specificMessage = 'An unexpected error occurred';
      if (errMsg.includes('401') || errMsg.includes('key') || errMsg.includes('unauthorized')) {
        specificMessage = 'Invalid API Key - Please check your credentials';
      } else if (errMsg.includes('network') || errMsg.includes('fetch') || errMsg.includes('failed to fetch')) {
        specificMessage = 'Network Error - Please check your internet connection';
      } else if (errMsg.includes('429') || errMsg.includes('quota')) {
        specificMessage = 'Rate Limit Exceeded - Check your billing details';
      } else if (error?.message) {
        specificMessage = `Runtime Failure: ${error.message}`;
      }
      setTestResult({ success: false, message: specificMessage });
    } finally {
      setIsTesting(false);
    }
  };

  const models = {
    openai: [
      { id: 'gpt-4o-mini', name: 'GPT-4o Mini (Fast, cost-effective)' },
      { id: 'gpt-4o', name: 'GPT-4o (Balanced)' },
      { id: 'gpt-4-turbo', name: 'GPT-4 Turbo (Advanced)' },
    ],
    anthropic: [
      { id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet (Balanced)' },
      { id: 'claude-3-opus-20240229', name: 'Claude 3 Opus (Advanced)' },
      { id: 'claude-3-haiku-20240307', name: 'Claude 3 Haiku (Fast)' },
    ],
  };

  return (
    <div className="space-y-6">
      {/* AI Provider Selection */}
      <div className="space-y-3">
        <h3 className="text-sm font-medium text-text-primary">AI Provider</h3>
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => handleProviderChange('openai')}
            className={cn(
              'p-4 rounded-xl border-2 transition text-left',
              provider === 'openai'
                ? 'border-accent-500 bg-accent-50 dark:bg-accent-900/20'
                : 'border-border-subtle hover:border-border-default bg-surface-base'
            )}
          >
            <div className="font-semibold text-sm text-text-primary mb-1">OpenAI</div>
            <div className="text-xs text-text-muted">GPT models</div>
          </button>
          <button
            onClick={() => handleProviderChange('anthropic')}
            className={cn(
              'p-4 rounded-xl border-2 transition text-left',
              provider === 'anthropic'
                ? 'border-accent-500 bg-accent-50 dark:bg-accent-900/20'
                : 'border-border-subtle hover:border-border-default bg-surface-base'
            )}
          >
            <div className="font-semibold text-sm text-text-primary mb-1">Anthropic</div>
            <div className="text-xs text-text-muted">Claude models</div>
          </button>
        </div>
      </div>

      {/* API Key */}
      <div className="space-y-3">
        <h3 className="text-sm font-medium text-text-primary">API Key</h3>
        {apiKey === '••••••••' ? (
          <div className="relative flex items-center gap-2">
            <div className="relative flex-1">
              <Key size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                type="password"
                value="••••••••"
                disabled
                className="w-full h-10 pl-10 pr-10 rounded-lg bg-surface-base border border-border-subtle text-sm outline-none text-text-primary opacity-60 cursor-not-allowed transition"
              />
            </div>
            <button
              onClick={() => setSetting('aiApiKey', '')}
              className="px-3 h-10 rounded-lg text-xs font-semibold bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/20 active:scale-95 transition"
            >
              Clear Key
            </button>
            <button
              onClick={handleTestConnection}
              disabled={isTesting}
              className="px-4 h-10 rounded-lg text-xs font-semibold bg-accent-500 text-white hover:bg-accent-600 disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 transition"
            >
              {isTesting ? 'Testing...' : 'Test Connection'}
            </button>
          </div>
        ) : (
          <div className="relative flex items-center gap-2">
            <div className="relative flex-1">
              <Key size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                type={showApiKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setSetting('aiApiKey', e.target.value)}
                placeholder={`Enter your ${provider === 'openai' ? 'OpenAI' : 'Anthropic'} API key`}
                className="w-full h-10 pl-10 pr-10 rounded-lg bg-surface-base border border-border-subtle text-sm outline-none text-text-primary placeholder:text-text-muted focus:border-accent-500/50 focus:ring-2 focus:ring-accent-500/10 transition"
              />
              <button
                onClick={() => setShowApiKey(!showApiKey)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary transition-colors animate-in fade-in duration-100"
              >
                {showApiKey ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <button
              onClick={handleTestConnection}
              disabled={isTesting || !apiKey}
              className="px-4 h-10 rounded-lg text-xs font-semibold bg-accent-500 text-white hover:bg-accent-600 disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 transition"
            >
              {isTesting ? 'Testing...' : 'Test'}
            </button>
          </div>
        )}
        {testResult && (
          <div className={cn(
            'flex items-center gap-2 text-xs p-2 rounded-lg',
            testResult.success ? 'bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400' : 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400'
          )}>
            {testResult.success ? <Sparkles size={14} /> : <AlertCircle size={14} />}
            {testResult.message}
          </div>
        )}
        <p className="text-xs text-text-muted">
          Get your API key from{' '}
          {provider === 'openai' ? (
            <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer" className="text-accent-500 hover:underline">
              OpenAI Platform
            </a>
          ) : (
            <a href="https://console.anthropic.com/" target="_blank" rel="noopener noreferrer" className="text-accent-500 hover:underline">
              Anthropic Console
            </a>
          )}
        </p>
      </div>

      {/* Model Selection */}
      <div className="space-y-3">
        <h3 className="text-sm font-medium text-text-primary">Model</h3>
        <select
          value={model}
          onChange={(e) => setSetting('aiModel', e.target.value)}
          className="w-full h-10 px-3 rounded-lg bg-surface-base border border-border-subtle text-sm outline-none text-text-primary focus:border-accent-500/50 focus:ring-2 focus:ring-accent-500/10 transition"
        >
          {models[provider].map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </div>

      {/* Info Box */}
      <div className="p-4 rounded-xl bg-surface-elevated border border-border-subtle">
        <div className="flex items-start gap-3">
          <Sparkles size={18} className="text-accent-500 flex-shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="text-sm font-medium text-text-primary">About AI Mode</div>
            <p className="text-xs text-text-muted leading-relaxed">
              AI Mode allows you to ask questions directly in the search bar and get AI-generated responses.
              Your API key is stored securely in your local profile database using operating system level encryption, and is never shared with third parties.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
