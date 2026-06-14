import type { Bookmark } from '@shared/tab-types';
import { Favicon } from '@/components/shared/Favicon';

interface BookmarkItemProps {
  bookmark: Bookmark;
  onClick: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
}

export function BookmarkItem({ bookmark, onClick, onContextMenu }: BookmarkItemProps) {
  return (
    <button
      onClick={onClick}
      onContextMenu={onContextMenu}
      className="
        h-6 px-2 flex-none inline-flex items-center gap-1.5
        rounded-md text-2xs text-text-primary
        hover:bg-surface-hover transition-colors duration-100
      "
      title={bookmark.url}
    >
      <Favicon url={bookmark.url} src={bookmark.favicon} size={13} />
      <span className="truncate max-w-[120px]">{bookmark.title}</span>
    </button>
  );
}
