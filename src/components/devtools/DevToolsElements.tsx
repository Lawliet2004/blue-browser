import { useEffect, useState, useCallback, useRef } from 'react';
import { Loader2, ChevronRight, ChevronDown, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/cn';

interface DOMNode {
  nodeId: number;
  nodeType: number;
  nodeName: string;
  localName: string;
  nodeValue: string;
  attributes?: string[];
  children?: DOMNode[];
  childNodeCount: number;
  attributesMap?: Record<string, string>;
}

function parseAttrs(attrs?: string[]): Record<string, string> {
  const map: Record<string, string> = {};
  if (!attrs) return map;
  for (let i = 0; i < attrs.length; i += 2) {
    map[attrs[i]] = attrs[i + 1] || '';
  }
  return map;
}

function NodeView({ node, depth = 0, onSelect, selectedId, expanded, onToggle }: {
  node: DOMNode;
  depth: number;
  onSelect: (id: number) => void;
  selectedId: number | null;
  expanded: boolean;
  onToggle: (id: number) => void;
}) {
  const attrs = parseAttrs(node.attributes);
  const hasChildren = node.childNodeCount > 0 || (node.children && node.children.length > 0);
  const isSelected = selectedId === node.nodeId;
  const isText = node.nodeType === 3;
  const isComment = node.nodeType === 8;
  const isDoc = node.nodeType === 9;

  if (isText) {
    const text = (node.nodeValue || '').trim();
    if (!text) return null;
    return (
      <div
        className={cn(
          "px-2 py-0.5 text-[11px] font-mono cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.04] truncate",
          isSelected && "bg-accent-500/15"
        )}
        style={{ paddingLeft: 12 + depth * 16 }}
        onClick={() => onSelect(node.nodeId)}
      >
        <span className="text-text-muted">&quot;{text.slice(0, 120)}{text.length > 120 ? '...' : ''}&quot;</span>
      </div>
    );
  }

  if (isComment) {
    return (
      <div
        className={cn(
          "px-2 py-0.5 text-[11px] font-mono text-text-muted italic cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.04] truncate",
          isSelected && "bg-accent-500/15"
        )}
        style={{ paddingLeft: 12 + depth * 16 }}
        onClick={() => onSelect(node.nodeId)}
      >
        &lt;!--{node.nodeValue?.slice(0, 100)}--&gt;
      </div>
    );
  }

  if (isDoc) {
    return (
      <div>
        {(node.children || []).map(child => (
          <NodeView
            key={child.nodeId}
            node={child}
            depth={depth}
            onSelect={onSelect}
            selectedId={selectedId}
            expanded={expanded}
            onToggle={onToggle}
          />
        ))}
      </div>
    );
  }

  const tagName = node.nodeName?.toLowerCase() || 'div';
  const selfClosing = ['br', 'hr', 'img', 'input', 'meta', 'link', 'area', 'base', 'col', 'embed', 'source', 'track', 'wbr'].includes(tagName);

  return (
    <div>
      <div
        className={cn(
          "flex items-center gap-0.5 px-2 py-0.5 text-[11px] font-mono cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.04] truncate",
          isSelected && "bg-accent-500/15"
        )}
        style={{ paddingLeft: 12 + depth * 16 }}
        onClick={() => onSelect(node.nodeId)}
      >
        {hasChildren && !selfClosing ? (
          <span onClick={(e) => { e.stopPropagation(); onToggle(node.nodeId); }} className="flex-none text-text-muted hover:text-text-primary">
            {expanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
          </span>
        ) : (
          <span className="w-[10px] flex-none" />
        )}
        <span className="text-blue-600 dark:text-blue-400">&lt;</span>
        <span className="text-blue-600 dark:text-blue-400 font-semibold">{tagName}</span>
        {Object.entries(attrs).map(([key, val]) => (
          <span key={key} className="text-text-muted">
            <span className="text-purple-600 dark:text-purple-400"> {key}</span>
            {val !== undefined && (
              <><span className="text-text-muted">=</span><span className="text-green-600 dark:text-green-400">&quot;{val}&quot;</span></>
            )}
          </span>
        ))}
        {selfClosing ? (
          <span className="text-blue-600 dark:text-blue-400"> /&gt;</span>
        ) : (
          <span className="text-blue-600 dark:text-blue-400">&gt;</span>
        )}
      </div>
      {expanded && hasChildren && !selfClosing && (
        <div>
          {(node.children || []).map(child => (
            <NodeView
              key={child.nodeId}
              node={child}
              depth={depth + 1}
              onSelect={onSelect}
              selectedId={selectedId}
              expanded={expanded}
              onToggle={onToggle}
            />
          ))}
          {node.children && node.children.length < node.childNodeCount && (
            <div className="px-2 py-0.5 text-[10px] text-text-muted italic" style={{ paddingLeft: 24 + (depth + 1) * 16 }}>
              … {node.childNodeCount - node.children.length} more nodes
            </div>
          )}
          <div
            className={cn(
              "flex items-center gap-0.5 px-2 py-0.5 text-[11px] font-mono cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.04]",
              isSelected && "bg-accent-500/15"
            )}
            style={{ paddingLeft: 12 + depth * 16 }}
            onClick={() => onSelect(node.nodeId)}
          >
            <span className="w-[10px] flex-none" />
            <span className="text-blue-600 dark:text-blue-400">&lt;/</span>
            <span className="text-blue-600 dark:text-blue-400 font-semibold">{tagName}</span>
            <span className="text-blue-600 dark:text-blue-400">&gt;</span>
          </div>
        </div>
      )}
    </div>
  );
}

export function DevToolsElements({ tabId, ready }: { tabId: string; ready: boolean }) {
  const [document, setDocument] = useState<DOMNode | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchDocument = useCallback(async () => {
    if (!ready) return;
    setLoading(true);
    setError('');
    try {
      const result = await window.bridge.devtoolsSend(tabId, 'DOM.getDocument', { depth: 4, pierce: true });
      if (result?.root) {
        setDocument(result.root);
        setExpandedIds(new Set([result.root.nodeId]));
      }
    } catch (err: any) {
      setError(err.message || 'Failed to get DOM');
    } finally {
      setLoading(false);
    }
  }, [tabId, ready]);

  useEffect(() => {
    fetchDocument();
  }, [fetchDocument]);

  useEffect(() => {
    if (!ready) return;
    const unsub = window.bridge.onDevToolsEvent(({ method }) => {
      if (method === 'DOM.childNodeInserted' || method === 'DOM.childNodeRemoved' || method === 'DOM.attributeModified' || method === 'DOM.attributeRemoved') {
        fetchDocument();
      }
    });
    return () => unsub();
  }, [ready, fetchDocument]);

  const handleSelect = async (nodeId: number) => {
    setSelectedId(nodeId);
    try {
      const result = await window.bridge.devtoolsSend(tabId, 'DOM.getOuterHTML', { nodeId });
      if (result?.outerHTML) {
      }
    } catch { /* ignore */ }
  };

  const handleToggle = (nodeId: number) => {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full text-xs text-text-muted">
        <Loader2 size={14} className="animate-spin mr-2" /> Loading DOM...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center gap-2 justify-center h-full text-xs text-red-500">
        <AlertCircle size={12} /> {error}
      </div>
    );
  }

  if (!document) {
    return (
      <div className="flex items-center justify-center h-full text-xs text-text-muted">
        No document loaded. Try refreshing.
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto font-mono text-[12px]">
      <div className="flex items-center gap-2 px-3 py-1 border-b border-border-subtle/20 text-[10px] text-text-muted">
        <button onClick={fetchDocument} className="hover:text-text-primary transition-colors px-2 py-0.5 rounded bg-black/[0.04] dark:bg-white/[0.04]">
          Refresh DOM
        </button>
        {selectedId && (
          <span className="text-text-muted">Selected: node #{selectedId}</span>
        )}
      </div>
      <NodeView
        node={document}
        depth={0}
        onSelect={handleSelect}
        selectedId={selectedId}
        expanded={true}
        onToggle={handleToggle}
      />
      {selectedId && (
        <div className="border-t border-border-subtle/20 p-3 text-[11px]">
          <div className="text-xs font-semibold text-text-secondary mb-2">Properties</div>
          <div className="text-text-muted space-y-1">
            <div>Node ID: {selectedId}</div>
            <div>Select an element to inspect its HTML</div>
          </div>
        </div>
      )}
    </div>
  );
}
