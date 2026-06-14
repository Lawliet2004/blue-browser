import type { Bookmark } from '../../shared/tab-types';

export function exportBookmarksToHtml(bookmarks: Bookmark[]): string {
  const root: any = { children: {}, bookmarks: [] };

  for (const b of bookmarks) {
    const parts = b.folder.split('/');
    let current = root;
    for (const part of parts) {
      if (!current.children[part]) {
        current.children[part] = { children: {}, bookmarks: [] };
      }
      current = current.children[part];
    }
    current.bookmarks.push(b);
  }

  let html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<!-- This is an automatically generated file.
     It will be read and overwritten.
     DO NOT EDIT! -->
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE>
<H1>Bookmarks</H1>
<DL><p>\n`;

  function serializeNode(name: string, node: any, indent: string): string {
    let out = '';
    const dateStr = Math.floor(Date.now() / 1000).toString();

    if (name) {
      const isBar = name === 'Bookmarks bar';
      const personalAttr = isBar ? ' PERSONAL_TOOLBAR_FOLDER="true"' : '';
      out += `${indent}<DT><H3 ADD_DATE="${dateStr}" LAST_MODIFIED="${dateStr}"${personalAttr}>${escapeHtml(name)}</H3>\n`;
      out += `${indent}<DL><p>\n`;
    }

    const childIndent = name ? indent + '    ' : indent;
    for (const b of node.bookmarks) {
      const bDate = Math.floor((b.createdAt || Date.now()) / 1000).toString();
      const favIconAttr = b.favicon ? ` ICON="${b.favicon}"` : '';
      out += `${childIndent}<DT><A HREF="${escapeHtml(b.url)}" ADD_DATE="${bDate}"${favIconAttr}>${escapeHtml(b.title)}</A>\n`;
    }

    for (const childName of Object.keys(node.children)) {
      out += serializeNode(childName, node.children[childName], childIndent);
    }

    if (name) {
      out += `${indent}</DL><p>\n`;
    }
    return out;
  }

  for (const name of Object.keys(root.children)) {
    html += serializeNode(name, root.children[name], '    ');
  }

  html += `</DL><p>\n`;
  return html;
}

export function importBookmarksFromHtml(html: string): Omit<Bookmark, 'id'>[] {
  const bookmarks: Omit<Bookmark, 'id'>[] = [];
  const folderStack: string[] = [];
  const lines = html.split('\n');

  for (let line of lines) {
    line = line.trim();
    if (!line) continue;

    const folderMatch = line.match(/<H3[^>]*>(.*?)<\/H3>/i);
    if (folderMatch) {
      const folderName = unescapeHtml(folderMatch[1]);
      folderStack.push(folderName);
      continue;
    }

    if (/<\/DL>/i.test(line)) {
      folderStack.pop();
      continue;
    }

    const urlMatch = line.match(/<A\s+[^>]*HREF=["']([^"']*)["'][^>]*>(.*?)<\/A>/i);
    if (urlMatch) {
      const url = urlMatch[1];
      const title = unescapeHtml(urlMatch[2]);
      const iconMatch = line.match(/ICON=["']([^"']*)["']/i);
      const favicon = iconMatch ? iconMatch[1] : null;
      const dateMatch = line.match(/ADD_DATE=["']([^"']*)["']/i);
      const addDate = dateMatch ? parseInt(dateMatch[1], 10) * 1000 : Date.now();
      const folderPath = folderStack.length > 0 ? folderStack.join('/') : 'Other bookmarks';

      bookmarks.push({
        url,
        title,
        favicon,
        folder: folderPath,
        createdAt: addDate,
      });
    }
  }

  return bookmarks;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function unescapeHtml(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'");
}
