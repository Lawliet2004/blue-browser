import { useMemo, useState } from 'react';
import { getInternalParams } from '@/lib/url';
import { useActiveTab } from '@/hooks/useActiveTab';
import { ZoomIn, ZoomOut, RotateCcw, Printer, Download, ExternalLink } from 'lucide-react';
import { IconButton } from '@/components/shared/IconButton';
import { Tooltip } from '@/components/shared/Tooltip';

export function PdfViewerPage() {
  const activeTab = useActiveTab();
  const [zoom, setZoom] = useState(1);
  
  const pdfUrl = useMemo(() => {
    if (!activeTab) return null;
    const params = getInternalParams(activeTab.url);
    return params.get('url');
  }, [activeTab]);

  if (!pdfUrl) {
    return (
      <div className="h-full flex items-center justify-center text-text-muted bg-neutral-900">
        No PDF URL provided.
      </div>
    );
  }

  const handleZoom = (factor: number) => {
    const next = factor === 1 ? 1 : Math.min(3, Math.max(0.25, zoom + factor));
    setZoom(next);
    if (activeTab) {
      window.bridge.setZoom({ windowId: activeTab.windowId, tabId: activeTab.id, factor: next });
    }
  };

  const handlePrint = () => {
    if (activeTab) window.bridge.print(activeTab.id);
  };

  const handleDownload = () => {
    const link = document.createElement('a');
    link.href = pdfUrl;
    link.download = pdfUrl.split('/').pop() || 'document.pdf';
    link.click();
  };

  return (
    <div className="w-full h-full flex flex-col bg-neutral-800 overflow-hidden">
      {/* PDF Toolbar */}
      <div className="flex-none h-12 px-4 flex items-center justify-between bg-neutral-900 border-b border-white/5 shadow-lg z-10">
        <div className="flex items-center gap-3">
           <div className="w-7 h-7 rounded bg-red-600 flex items-center justify-center shadow-inner">
             <span className="text-[10px] font-bold text-white uppercase">PDF</span>
           </div>
           <span className="text-xs font-medium text-neutral-300 truncate max-w-md">
             {pdfUrl.split('/').pop()}
           </span>
        </div>

        <div className="flex items-center gap-1.5 bg-neutral-800/50 p-1 rounded-lg border border-white/5">
          <Tooltip content="Zoom Out">
            <IconButton onClick={() => handleZoom(-0.1)} className="text-neutral-400 hover:text-white hover:bg-white/10">
              <ZoomOut size={16} />
            </IconButton>
          </Tooltip>
          <div className="min-w-[48px] text-center text-[11px] font-mono text-neutral-400 select-none">
            {Math.round(zoom * 100)}%
          </div>
          <Tooltip content="Zoom In">
            <IconButton onClick={() => handleZoom(0.1)} className="text-neutral-400 hover:text-white hover:bg-white/10">
              <ZoomIn size={16} />
            </IconButton>
          </Tooltip>
          <div className="w-px h-4 bg-white/10 mx-1" />
          <Tooltip content="Reset Zoom">
            <IconButton onClick={() => handleZoom(1)} className="text-neutral-400 hover:text-white hover:bg-white/10">
              <RotateCcw size={16} />
            </IconButton>
          </Tooltip>
        </div>

        <div className="flex items-center gap-2">
          <Tooltip content="Print">
            <IconButton onClick={handlePrint} className="text-neutral-400 hover:text-white hover:bg-white/10">
              <Printer size={16} />
            </IconButton>
          </Tooltip>
          <Tooltip content="Download">
            <IconButton onClick={handleDownload} className="text-neutral-400 hover:text-white hover:bg-white/10">
              <Download size={16} />
            </IconButton>
          </Tooltip>
          <div className="w-px h-4 bg-white/10 mx-1" />
          <Tooltip content="Open in browser">
            <IconButton onClick={() => window.open(pdfUrl)} className="text-neutral-400 hover:text-white hover:bg-white/10">
              <ExternalLink size={16} />
            </IconButton>
          </Tooltip>
        </div>
      </div>

      {/* PDF Content Placeholder (BrowserView overlays this area) */}
      <div className="flex-1 bg-neutral-900" />
    </div>
  );
}
