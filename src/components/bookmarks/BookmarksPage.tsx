import { useState, useMemo, useCallback } from 'react';
import {
  Search,
  Bookmark as BookmarkIcon,
  ExternalLink,
  Pencil,
  Trash2,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderPlus,
  Download,
  Upload,
  CheckSquare,
  Square,
  X,
  Plus,
  Edit,
  Move,
} from 'lucide-react';
import { useBookmarkStore } from '@/stores/bookmarkStore';
import { useBrowserStore } from '@/stores/browserStore';
import { Favicon } from '@/components/shared/Favicon';
import { stripProtocolForDisplay } from '@/lib/url';
import { cn } from '@/lib/cn';
import { IconButton } from '@/components/shared/IconButton';
import type { Bookmark } from '@shared/tab-types';

interface FolderNode {
  name: string;
  path: string;
  children: FolderNode[];
}

export function BookmarksPage() {
  const bookmarks = useBookmarkStore((s) => s.bookmarks);
  const foldersList = useBookmarkStore((s) => s.folders);
  const remove = useBookmarkStore((s) => s.remove);
  const removeBulk = useBookmarkStore((s) => s.removeBulk);
  const update = useBookmarkStore((s) => s.update);
  const addFolder = useBookmarkStore((s) => s.addFolder);
  const renameFolder = useBookmarkStore((s) => s.renameFolder);
  const deleteFolder = useBookmarkStore((s) => s.deleteFolder);
  const updatePositions = useBookmarkStore((s) => s.updatePositions);

  const [query, setQuery] = useState('');
  const [selectedFolder, setSelectedFolder] = useState<string>('Bookmarks bar');
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({
    'Bookmarks bar': true,
    'Other bookmarks': true,
  });

  // Bulk Selection State
  const [selectedUrls, setSelectedUrls] = useState<string[]>([]);
  const [showMoveMenu, setShowMoveMenu] = useState(false);

  // Drag states
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [draggedFolderPath, setDraggedFolderPath] = useState<string | null>(null);
  const [dragOverFolderPath, setDragOverFolderPath] = useState<string | null>(null);

  // Folder actions
  const [newFolderName, setNewFolderName] = useState('');
  const [showNewFolderInput, setShowNewFolderInput] = useState(false);

  // Parse flat folders list into nested tree structure
  const folderTree = useMemo(() => {
    const list = [...foldersList];
    if (!list.includes('Bookmarks bar')) list.push('Bookmarks bar');
    if (!list.includes('Other bookmarks')) list.push('Other bookmarks');

    const rootNodes: Record<string, FolderNode> = {};
    const map = new Map<string, FolderNode>();

    // Sort by depth so parents are processed first
    const sorted = list.sort((a, b) => a.split('/').length - b.split('/').length);

    for (const path of sorted) {
      const parts = path.split('/');
      const name = parts[parts.length - 1];
      const node: FolderNode = { name, path, children: [] };
      map.set(path, node);

      if (parts.length === 1) {
        rootNodes[path] = node;
      } else {
        const parentPath = parts.slice(0, -1).join('/');
        const parentNode = map.get(parentPath);
        if (parentNode) {
          parentNode.children.push(node);
        } else {
          rootNodes[path] = node;
        }
      }
    }

    return Object.values(rootNodes);
  }, [foldersList]);

  // Filtered Bookmarks list
  const filtered = useMemo(() => {
    let list = bookmarks.filter((b) => b.folder === selectedFolder);
    if (query.trim()) {
      const q = query.toLowerCase();
      list = bookmarks.filter(
        (b) => b.title.toLowerCase().includes(q) || b.url.toLowerCase().includes(q)
      );
    }
    return list.sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  }, [bookmarks, selectedFolder, query]);

  const openUrl = (url: string) => {
    const id = useBrowserStore.getState().activeTabId;
    if (id) {
      window.bridge.navigate({ tabId: id, url, windowId: window.bridge.windowId });
      useBrowserStore.getState().updateTab(id, { url, isInternal: false, loading: true });
    }
  };

  const handleSelectAll = () => {
    if (selectedUrls.length === filtered.length) {
      setSelectedUrls([]);
    } else {
      setSelectedUrls(filtered.map((b) => b.url));
    }
  };

  const handleSelectBookmark = (url: string) => {
    setSelectedUrls((prev) =>
      prev.includes(url) ? prev.filter((x) => x !== url) : [...prev, url]
    );
  };

  const handleDeleteSelected = async () => {
    if (confirm(`Delete ${selectedUrls.length} bookmarks?`)) {
      await removeBulk(selectedUrls);
      setSelectedUrls([]);
    }
  };

  const handleMoveSelected = async (targetFolder: string) => {
    try {
      const selected = bookmarks.filter((b) => selectedUrls.includes(b.url));
      await Promise.all(
        selected.map((b) => update({ ...b, folder: targetFolder }))
      );
      setSelectedUrls([]);
      setShowMoveMenu(false);
    } catch (err) {
      console.error('Failed to move bookmarks:', err);
    }
  };

  // HTML5 Drag and Drop - Bookmark dragging onto Folder Tree
  const handleBookmarkDragStart = (e: React.DragEvent, index: number, bookmark: Bookmark) => {
    setDraggedIndex(index);
    e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'bookmark', url: bookmark.url }));
  };

  const handleFolderDragStart = (e: React.DragEvent, path: string) => {
    setDraggedFolderPath(path);
    e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'folder', path }));
  };

  const handleFolderDrop = async (e: React.DragEvent, targetPath: string) => {
    e.preventDefault();
    setDragOverFolderPath(null);
    try {
      const data = JSON.parse(e.dataTransfer.getData('text/plain'));
      if (data.type === 'bookmark') {
        // Move bookmark
        const bookmark = bookmarks.find((b) => b.url === data.url);
        if (bookmark) {
          await update({ ...bookmark, folder: targetPath });
        }
      } else if (data.type === 'folder') {
        // Prevent dropping onto itself or child subfolders
        if (targetPath.startsWith(data.path)) {
          alert('Cannot nest a folder inside itself or its own subfolders.');
          return;
        }
        const parts = data.path.split('/');
        const folderName = parts[parts.length - 1];
        const newPath = targetPath + '/' + folderName;
        await renameFolder(data.path, newPath);
      }
    } catch (err) {
      console.warn('Failed to handle folder drop:', err);
    }
  };

  // Re-ordering dragging in main list
  const handleBookmarkDropOnList = async (targetIndex: number) => {
    if (draggedIndex === null || draggedIndex === targetIndex) return;
    const reordered = [...filtered];
    const [draggedItem] = reordered.splice(draggedIndex, 1);
    reordered.splice(targetIndex, 0, draggedItem);

    const updated = reordered.map((item, idx) => ({
      ...item,
      position: idx,
    }));

    await updatePositions(updated);
    setDraggedIndex(null);
  };

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    const path = selectedFolder ? `${selectedFolder}/${newFolderName.trim()}` : newFolderName.trim();
    await addFolder(path);
    setNewFolderName('');
    setShowNewFolderInput(false);
  };

  const handleRenameCurrentFolder = async () => {
    if (selectedFolder === 'Bookmarks bar' || selectedFolder === 'Other bookmarks') {
      alert('Default folders cannot be renamed.');
      return;
    }
    const newName = prompt('Enter new folder name:', selectedFolder.split('/').pop());
    if (newName && newName.trim()) {
      const parts = selectedFolder.split('/');
      parts[parts.length - 1] = newName.trim();
      const nextPath = parts.join('/');
      await renameFolder(selectedFolder, nextPath);
      setSelectedFolder(nextPath);
    }
  };

  const handleDeleteCurrentFolder = async () => {
    if (selectedFolder === 'Bookmarks bar' || selectedFolder === 'Other bookmarks') {
      alert('Default folders cannot be deleted.');
      return;
    }
    if (confirm(`Delete folder "${selectedFolder.split('/').pop()}" and all subfolders?`)) {
      await deleteFolder(selectedFolder);
      setSelectedFolder('Bookmarks bar');
    }
  };

  // Recursive Tree Renderer Component
  const RenderFolderItem = ({ node, depth }: { node: FolderNode; depth: number }) => {
    const isExpanded = expandedFolders[node.path];
    const isSelected = selectedFolder === node.path;
    const isDraggingOver = dragOverFolderPath === node.path;

    const toggle = (e: React.MouseEvent) => {
      e.stopPropagation();
      setExpandedFolders((prev) => ({ ...prev, [node.path]: !prev[node.path] }));
    };

    return (
      <div className="select-none">
        <div
          draggable={node.path !== 'Bookmarks bar' && node.path !== 'Other bookmarks'}
          onDragStart={(e) => handleFolderDragStart(e, node.path)}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOverFolderPath(node.path);
          }}
          onDragLeave={() => setDragOverFolderPath(null)}
          onDrop={(e) => handleFolderDrop(e, node.path)}
          onClick={() => setSelectedFolder(node.path)}
          style={{ paddingLeft: `${depth * 12 + 8}px` }}
          className={cn(
            'flex items-center gap-1.5 py-1.5 pr-2 rounded-lg cursor-pointer transition border border-transparent text-sm',
            isSelected
              ? 'bg-accent-50 dark:bg-accent-950/40 text-accent-600 dark:text-accent-300 font-medium'
              : 'hover:bg-hover-bg text-text-secondary hover:text-text-primary',
            isDraggingOver && 'border-dashed border-accent-500 bg-accent-50/50 scale-[1.02]'
          )}
        >
          <button onClick={toggle} className="p-0.5 rounded hover:bg-hover-bg shrink-0">
            {node.children.length > 0 ? (
              isExpanded ? (
                <ChevronDown size={14} />
              ) : (
                <ChevronRight size={14} />
              )
            ) : (
              <span className="w-4 h-4 block" />
            )}
          </button>
          <Folder size={14} className="shrink-0 text-accent-400" />
          <span className="truncate flex-1">{node.name}</span>
        </div>

        {isExpanded && node.children.length > 0 && (
          <div className="mt-0.5">
            {node.children.map((child) => (
              <RenderFolderItem key={child.path} node={child} depth={depth + 1} />
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-6xl mx-auto py-10 px-8">
      {/* Sliding Bulk Options Bar */}
      {selectedUrls.length > 0 && (
        <div className="fixed top-12 left-1/2 -translate-x-1/2 z-50 flex items-center gap-4 bg-surface-elevated border border-border-subtle shadow-2xl px-6 py-3 rounded-full animate-in slide-in-from-top duration-200">
          <span className="text-sm font-medium">
            {selectedUrls.length} selected
          </span>
          <div className="h-4 w-px bg-border-subtle" />
          <button
            onClick={handleDeleteSelected}
            className="flex items-center gap-1.5 text-sm text-red-500 hover:text-red-600 font-medium px-2 py-1 rounded hover:bg-red-500/10 transition-colors"
          >
            <Trash2 size={14} />
            Delete
          </button>
          <div className="relative">
            <button
              onClick={() => setShowMoveMenu(!showMoveMenu)}
              className="flex items-center gap-1.5 text-sm text-text-primary hover:text-accent-500 font-medium px-2 py-1 rounded hover:bg-hover-bg transition-colors"
            >
              <Move size={14} />
              Move to...
            </button>
            {showMoveMenu && (
              <div className="absolute top-full left-0 mt-2 w-56 max-h-60 overflow-y-auto bg-surface-card border border-border-subtle rounded-lg shadow-xl p-1 z-50">
                {foldersList.map((f) => (
                  <button
                    key={f}
                    onClick={() => handleMoveSelected(f)}
                    className="w-full text-left text-xs px-3 py-2 rounded hover:bg-hover-bg truncate"
                  >
                    {f}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            onClick={() => setSelectedUrls([])}
            className="p-1 rounded-full hover:bg-hover-bg transition-colors"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Header Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div className="flex items-center gap-3">
          <BookmarkIcon size={24} className="text-accent-500" />
          <h1 className="text-2xl font-semibold">Bookmarks Manager</h1>
          <span className="text-xs text-text-muted">({bookmarks.length} total)</span>
        </div>

        {/* Import/Export Utilities */}
        <div className="flex items-center gap-2">
          <button
            onClick={async () => {
              const res = await window.bridge.importBookmarksHtml();
              if (res) useBookmarkStore.getState().refresh();
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs hover:bg-hover-bg transition-colors"
          >
            <Upload size={12} />
            Import HTML
          </button>
          <button
            onClick={() => window.bridge.exportBookmarksHtml()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs hover:bg-hover-bg transition-colors"
          >
            <Download size={12} />
            Export HTML
          </button>
          <button
            onClick={async () => {
              const res = await window.bridge.importBookmarksJson();
              if (res) useBookmarkStore.getState().refresh();
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs hover:bg-hover-bg transition-colors"
          >
            <Upload size={12} />
            Import JSON
          </button>
          <button
            onClick={() => window.bridge.exportBookmarksJson()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs hover:bg-hover-bg transition-colors"
          >
            <Download size={12} />
            Export JSON
          </button>
        </div>
      </div>

      <div className="flex gap-8">
        {/* Left Side: Recurse Folder Tree */}
        <aside className="w-64 flex-none space-y-4">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-text-muted uppercase tracking-wider">
              Folders
            </span>
            <IconButton
              size="sm"
              onClick={() => setShowNewFolderInput(!showNewFolderInput)}
              aria-label="Add Folder"
            >
              <FolderPlus size={14} />
            </IconButton>
          </div>

          {showNewFolderInput && (
            <div className="flex items-center gap-2 p-1.5 border rounded-lg bg-surface-overlay">
              <input
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Folder name"
                className="flex-1 bg-transparent text-xs outline-none pl-1"
                onKeyDown={(e) => e.key === 'Enter' && handleCreateFolder()}
              />
              <button
                onClick={handleCreateFolder}
                className="p-1 rounded bg-accent-500 text-white hover:bg-accent-600"
              >
                <Plus size={12} />
              </button>
            </div>
          )}

          <div className="space-y-1 max-h-[500px] overflow-y-auto pr-1">
            {folderTree.map((node) => (
              <RenderFolderItem key={node.path} node={node} depth={0} />
            ))}
          </div>

          <div className="h-px bg-border-subtle my-4" />

          {/* Folder Management Actions */}
          {selectedFolder !== 'Bookmarks bar' && selectedFolder !== 'Other bookmarks' && (
            <div className="flex flex-col gap-1.5 px-1">
              <button
                onClick={handleRenameCurrentFolder}
                className="w-full text-left flex items-center gap-2 px-3 py-1.5 text-xs text-text-secondary hover:bg-hover-bg rounded-md transition-colors"
              >
                <Edit size={12} />
                Rename this folder
              </button>
              <button
                onClick={handleDeleteCurrentFolder}
                className="w-full text-left flex items-center gap-2 px-3 py-1.5 text-xs text-red-500 hover:bg-red-500/10 rounded-md transition-colors font-medium"
              >
                <Trash2 size={12} />
                Delete this folder
              </button>
            </div>
          )}
        </aside>

        {/* Right Side: Search and Drag-Reorder list */}
        <main className="flex-1 min-w-0">
          <div className="relative mb-6">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search in ${selectedFolder.split('/').pop()}...`}
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-border-subtle bg-surface-overlay
                text-sm outline-none focus:border-accent-500 focus:ring-2 focus:ring-accent-500/20"
            />
          </div>

          {filtered.length === 0 ? (
            <div className="text-center py-16 text-text-muted">
              <BookmarkIcon size={40} className="mx-auto mb-3 opacity-40" />
              <div className="text-sm">No bookmarks in this folder</div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Select All Row */}
              <div className="flex items-center gap-3 px-4 py-1 text-xs text-text-secondary select-none">
                <button
                  onClick={handleSelectAll}
                  className="flex items-center gap-2 hover:text-text-primary transition-colors"
                >
                  {selectedUrls.length === filtered.length ? (
                    <CheckSquare size={14} className="text-accent-500" />
                  ) : (
                    <Square size={14} />
                  )}
                  <span>Select All ({filtered.length})</span>
                </button>
              </div>

              {/* Bookmark Items List */}
              <ul className="divide-y divide-border-subtle/60 rounded-xl border border-border-subtle/60 bg-surface-elevated overflow-hidden">
                {filtered.map((b, idx) => {
                  const isChecked = selectedUrls.includes(b.url);
                  const isDragged = draggedIndex === idx;

                  return (
                    <li
                      key={b.id}
                      draggable={!query.trim()}
                      onDragStart={(e) => handleBookmarkDragStart(e, idx, b)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleBookmarkDropOnList(idx)}
                      className={cn(
                        'group flex items-center gap-3 px-4 py-3 hover:bg-surface-hover transition cursor-move',
                        isDragged && 'opacity-40 bg-hover-bg border-2 border-dashed border-accent-400'
                      )}
                    >
                      <button
                        onClick={() => handleSelectBookmark(b.url)}
                        className="text-text-muted hover:text-text-primary p-0.5 rounded transition-colors shrink-0"
                      >
                        {isChecked ? (
                          <CheckSquare size={14} className="text-accent-500" />
                        ) : (
                          <Square size={14} />
                        )}
                      </button>

                      <Favicon url={b.url} src={b.favicon} size={18} />

                      <div className="flex-1 min-w-0">
                        <button
                          onClick={() => openUrl(b.url)}
                          className="block text-sm text-text-primary text-left hover:text-accent-500 font-medium truncate w-full"
                        >
                          {b.title}
                        </button>
                        <div className="text-2xs text-text-muted truncate">
                          {stripProtocolForDisplay(b.url)}
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                        <IconButton size="sm" onClick={() => openUrl(b.url)} aria-label="Open">
                          <ExternalLink size={14} />
                        </IconButton>
                        <IconButton
                          size="sm"
                          onClick={() => {
                            const newTitle = prompt('Edit Title:', b.title);
                            if (newTitle !== null) update({ ...b, title: newTitle });
                          }}
                          aria-label="Edit"
                        >
                          <Pencil size={14} />
                        </IconButton>
                        <IconButton
                          size="sm"
                          onClick={() => remove(b.url)}
                          aria-label="Delete"
                        >
                          <Trash2 size={14} className="text-red-500 hover:text-red-600" />
                        </IconButton>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
