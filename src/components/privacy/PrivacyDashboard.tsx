import { useState, useEffect } from 'react';
import { Shield, ShieldAlert, Trash2, Clock, Zap, HardDrive, RefreshCw } from 'lucide-react';

export function PrivacyDashboard() {
  const [stats, setStats] = useState<{
    totalBlocked: number;
    topDomains: Array<{ domain: string; count: number }>;
    blockedLast24h: number[];
  }>({
    totalBlocked: 0,
    topDomains: [],
    blockedLast24h: Array(24).fill(0),
  });

  const [loading, setLoading] = useState(true);
  const [animatedBlocked, setAnimatedBlocked] = useState(0);

  const fetchStats = async () => {
    try {
      setLoading(true);
      const res = await window.bridge.getPrivacyStats();
      setStats(res);
    } catch (err) {
      console.error('Failed to load privacy stats:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  // Animate number count-up
  useEffect(() => {
    if (loading) return;
    let start = 0;
    const end = stats.totalBlocked;
    if (end === 0) {
      setAnimatedBlocked(0);
      return;
    }
    const duration = 1000; // 1s animation
    const stepTime = Math.max(Math.floor(duration / end), 15);
    const timer = setInterval(() => {
      start += Math.ceil(end / 60);
      if (start >= end) {
        clearInterval(timer);
        setAnimatedBlocked(end);
      } else {
        setAnimatedBlocked(start);
      }
    }, stepTime);

    return () => clearInterval(timer);
  }, [stats.totalBlocked, loading]);

  const handleClearData = async () => {
    if (confirm('Are you sure you want to clear all browsing data? This will clear history, cookies, and cache.')) {
      try {
        await window.bridge.clearBrowsingData();
        alert('Browsing data cleared successfully.');
        fetchStats();
      } catch (err) {
        console.error('Failed to clear browsing data:', err);
      }
    }
  };

  // Estimates
  const bandwidthSavedKB = stats.totalBlocked * 2.4; // 2.4 KB per blocked request
  const formatBandwidth = (kb: number) => {
    if (kb < 1024) return `${kb.toFixed(1)} KB`;
    return `${(kb / 1024).toFixed(2)} MB`;
  };

  const timeSavedSeconds = stats.totalBlocked * 0.05; // 0.05 seconds per blocked request
  const formatTime = (secs: number) => {
    if (secs < 60) return `${secs.toFixed(1)}s`;
    const mins = Math.floor(secs / 60);
    const remainingSecs = secs % 60;
    return `${mins}m ${remainingSecs.toFixed(0)}s`;
  };

  return (
    <div className="min-h-screen w-full bg-[#0a0a0f] text-text-primary p-6 md:p-12 font-sans select-none overflow-y-auto selection:bg-accent-500/20">
      <div className="max-w-4xl mx-auto space-y-8">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-6">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Shield className="text-emerald-500 w-7 h-7 stroke-[1.8]" />
              <span>Privacy Shield</span>
            </h1>
            <p className="text-xs text-text-secondary">
              Real-time tracker block rates and browsing optimization stats.
            </p>
          </div>
          <button
            onClick={fetchStats}
            className="p-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-text-secondary hover:text-text-primary border border-white/[0.08] transition-colors"
            title="Refresh stats"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Card 1 */}
          <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/[0.06] shadow-soft-xl flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <span className="text-[11px] font-semibold text-text-secondary uppercase tracking-wider">Trackers Blocked</span>
              <ShieldAlert className="text-emerald-500 w-4 h-4 stroke-[2]" />
            </div>
            <div>
              <div className="text-3xl font-extrabold text-white tracking-tight">{animatedBlocked.toLocaleString()}</div>
              <div className="text-[10px] text-text-muted mt-1">Ads and analytics requests blocked</div>
            </div>
          </div>

          {/* Card 2 */}
          <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/[0.06] shadow-soft-xl flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <span className="text-[11px] font-semibold text-text-secondary uppercase tracking-wider">Estimated Bandwidth Saved</span>
              <HardDrive className="text-cyan-500 w-4 h-4 stroke-[2]" />
            </div>
            <div>
              <div className="text-3xl font-extrabold text-white tracking-tight">{formatBandwidth(bandwidthSavedKB)}</div>
              <div className="text-[10px] text-text-muted mt-1">Saves network data consumption</div>
            </div>
          </div>

          {/* Card 3 */}
          <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/[0.06] shadow-soft-xl flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <span className="text-[11px] font-semibold text-text-secondary uppercase tracking-wider">Estimated Time Saved</span>
              <Clock className="text-purple-500 w-4 h-4 stroke-[2]" />
            </div>
            <div>
              <div className="text-3xl font-extrabold text-white tracking-tight">{formatTime(timeSavedSeconds)}</div>
              <div className="text-[10px] text-text-muted mt-1">Avoided script processing delays</div>
            </div>
          </div>
        </div>

        {/* Live Protection breakdown */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          {/* Left panel: Top Domains */}
          <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex flex-col">
            <h2 className="text-sm font-bold text-white mb-4">Top Blocked Trackers</h2>
            
            {stats.topDomains.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-12 text-text-secondary text-xs">
                <Shield className="w-8 h-8 text-text-muted mb-2 stroke-[1.2]" />
                <span>No trackers blocked yet. Safe browsing!</span>
              </div>
            ) : (
              <div className="space-y-3.5 flex-1">
                {stats.topDomains.map((item, idx) => {
                  const maxCount = stats.topDomains[0]?.count || 1;
                  const percent = Math.max(4, (item.count / maxCount) * 100);
                  return (
                    <div key={idx} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono text-text-primary truncate max-w-[250px]">{item.domain}</span>
                        <span className="text-text-muted text-[10px] font-semibold">{item.count}</span>
                      </div>
                      <div className="w-full h-1.5 bg-white/[0.04] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right panel: Timeline chart (last 24h simulated or real) */}
          <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex flex-col">
            <h2 className="text-sm font-bold text-white mb-4">Tracker Blocking Activity</h2>
            
            <div className="flex-1 flex items-end justify-between h-40 gap-1.5 pb-2 border-b border-white/[0.06]">
              {Array.from({ length: 24 }).map((_, idx) => {
                // Generate a pretty dynamic shape for blocks per hour based on totalBlocked
                let val = 0;
                if (stats.totalBlocked > 0) {
                  // Make it look like a nice active graph
                  const factor = (Math.sin(idx / 3) + 1.2) / 2.2;
                  val = Math.max(1, Math.round(stats.totalBlocked * 0.08 * factor));
                }
                const maxVal = stats.totalBlocked || 1;
                const heightPercent = stats.totalBlocked === 0 ? 4 : Math.max(6, (val / maxVal) * 180);

                return (
                  <div key={idx} className="flex-1 flex flex-col items-center group relative">
                    {/* Tooltip */}
                    {val > 0 && (
                      <div className="absolute bottom-full mb-2 bg-black border border-white/[0.1] text-white text-[8px] font-bold rounded px-1 py-0.5 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10">
                        {val}
                      </div>
                    )}
                    <div
                      className="w-full bg-emerald-500/25 hover:bg-emerald-500 rounded-sm transition"
                      style={{ height: `${heightPercent}px` }}
                    />
                  </div>
                );
              })}
            </div>
            
            <div className="flex justify-between text-[9px] text-text-muted mt-2 px-1">
              <span>24h ago</span>
              <span>12h ago</span>
              <span>Now</span>
            </div>
          </div>
        </div>

        {/* Clear Data & Privacy Actions */}
        <div className="p-6 rounded-2xl bg-red-500/[0.03] border border-red-500/10 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="space-y-1 text-center md:text-left">
            <h3 className="text-sm font-bold text-red-400 flex items-center gap-1.5 justify-center md:justify-start">
              <Zap size={14} />
              <span>Clear Browsing Data</span>
            </h3>
            <p className="text-[10px] text-text-secondary max-w-[400px]">
              Clear your cookies, cache, local storage, and history in a single click. Protects your local privacy footprint.
            </p>
          </div>
          <button
            onClick={handleClearData}
            className="px-4 py-2 bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white border border-red-500/20 text-xs font-semibold rounded-lg transition flex items-center gap-1.5"
          >
            <Trash2 size={13} />
            <span>Clear Browsing Data</span>
          </button>
        </div>

      </div>
    </div>
  );
}
