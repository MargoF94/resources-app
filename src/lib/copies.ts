// Saved copies: what a saved page says about itself, file types and sizes.

/** SingleFile writes the address and the time at the top of each saved page. */
export function readSavedPage(html: string): { url?: string; savedAt?: string; title?: string } {
  const head = html.slice(0, 20_000);
  const out: { url?: string; savedAt?: string; title?: string } = {};
  const sf = head.match(/Page saved with SingleFile\s+url:\s*(\S+)\s+saved date:\s*([^\n]+?)\s*(?:-->|\n)/);
  if (sf) {
    out.url = sf[1];
    const d = new Date(sf[2].replace(/\s*\([^)]*\)\s*$/, ''));
    if (!Number.isNaN(d.getTime())) out.savedAt = d.toISOString();
  }
  // Chrome's "Webpage, complete" and others: <link rel=canonical> or og:url.
  if (!out.url) {
    const canon = head.match(/<link[^>]+rel=["']?canonical["']?[^>]*href=["']?([^"' >]+)/i) ?? head.match(/<meta[^>]+property=["']?og:url["']?[^>]*content=["']?([^"' >]+)/i);
    if (canon) out.url = canon[1];
  }
  const title = head.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  if (title) out.title = decodeEntities(title).replace(/\s+/g, ' ').trim();
  return out;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

export function extOf(name: string): string {
  const m = name.match(/\.([A-Za-z0-9]{1,8})$/);
  return m ? m[1].toLowerCase() : '';
}

const TYPES: Record<string, string> = {
  html: 'text/html',
  htm: 'text/html',
  mhtml: 'multipart/related',
  mht: 'multipart/related',
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  csv: 'text/csv',
  txt: 'text/plain',
};

export function typeFor(name: string, given = ''): string {
  // Browsers name web archives differently (message/rfc822, multipart/related or nothing).
  if (/^(mhtml|mht)$/.test(extOf(name))) return 'multipart/related';
  return given || TYPES[extOf(name)] || 'application/octet-stream';
}

/** What kind of copy it is, in words: "Web page", "PDF"… */
export function copyLabel(type: string, name: string): string {
  if (type === 'text/html') return 'Web page';
  if (type === 'multipart/related' || /\.(mhtml|mht)$/i.test(name)) return 'Web archive';
  if (type === 'application/pdf') return 'PDF';
  if (type.startsWith('image/')) return 'Picture';
  return extOf(name).toUpperCase() || 'File';
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Saved copies are kept to this size, so GitHub takes them in one go and phones open them quickly. */
export const COPY_MAX_BYTES = 25 * 1024 * 1024;
