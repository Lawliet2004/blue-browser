import { useState } from 'react';
import { ShieldAlert, ChevronDown, ChevronUp } from 'lucide-react';
import { useActiveTab } from '@/hooks/useActiveTab';

export function SafeBrowsingWarning() {
  const activeTab = useActiveTab();
  const [showDetails, setShowDetails] = useState(false);

  if (!activeTab) return null;

  // Extract blocked URL from search parameters
  let targetUrl = '';
  try {
    const params = new URLSearchParams(activeTab.url.split('?')[1]);
    targetUrl = params.get('url') || '';
  } catch {
    targetUrl = activeTab.url;
  }

  const handleBack = () => {
    if (activeTab.canGoBack) {
      window.bridge.goBack(activeTab.id);
    } else {
      // Go to new tab
      window.bridge.navigate({ tabId: activeTab.id, url: 'chrome://newtab', windowId: window.bridge.windowId });
    }
  };

  const handleProceed = async () => {
    if (!targetUrl) return;
    try {
      // Bypasses safe browsing block
      await window.bridge.bypassSafeBrowsing({ url: targetUrl });
      // Re-navigates
      window.bridge.navigate({ tabId: activeTab.id, url: targetUrl, windowId: window.bridge.windowId });
    } catch (err) {
      console.error('Bypass failed', err);
    }
  };

  return (
    <div className="h-screen w-screen bg-[#d93025] text-white flex flex-col justify-between p-8 md:p-16 select-none font-sans overflow-y-auto">
      <div className="max-w-2xl mx-auto my-auto flex flex-col gap-6">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-white/10 rounded-2xl flex-shrink-0">
            <ShieldAlert size={48} className="text-white" strokeWidth={1.5} />
          </div>
          <h1 className="text-3xl md:text-4xl font-light tracking-tight">Deceptive site ahead</h1>
        </div>

        <p className="text-sm md:text-base leading-relaxed text-white/90">
          Attackers on <span className="font-semibold underline break-all">{targetUrl}</span> might trick you into doing something dangerous like installing software or revealing your personal information (for example, passwords, messages, or credit cards).
        </p>

        {/* Buttons section */}
        <div className="flex flex-wrap items-center gap-4 mt-4">
          <button
            onClick={handleBack}
            className="h-10 px-6 rounded-lg bg-white text-[#d93025] hover:bg-white/95 active:scale-95 transition text-sm font-semibold shadow-soft-md"
          >
            Back to safety
          </button>
          
          <button
            onClick={() => setShowDetails(!showDetails)}
            className="h-10 px-4 rounded-lg bg-white/10 hover:bg-white/15 text-white/90 hover:text-white transition text-xs font-semibold flex items-center gap-1.5"
          >
            Details
            {showDetails ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>

        {/* Expandable Details Card */}
        {showDetails && (
          <div className="bg-black/10 rounded-2xl p-6 border border-white/10 animate-in fade-in duration-200 text-left">
            <p className="text-xs leading-relaxed text-white/80">
              Chrome Clone Safe Browsing recently detected phishing or malware risks on this domain. To help protect your security, navigation has been intercepted.
            </p>
            <p className="text-xs leading-relaxed text-white/80 mt-3">
              Phishing sites often masquerade as trusted brands to capture credentials, while malware sites attempt to exploit browser vulnerabilities to run malicious code.
            </p>
            <div className="mt-4 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={handleProceed}
                className="text-[11px] underline text-white/70 hover:text-white transition-colors uppercase tracking-wider font-bold"
              >
                Proceed anyway (unsafe)
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="text-[10px] text-white/60 text-center mt-8">
        Chrome Clone Safe Browsing • Powered by local domain reputation scanning
      </div>
    </div>
  );
}
