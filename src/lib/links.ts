// Everything worked out from a link's address: its format (web page, Google Doc, PDF…), where
// it comes from (Salesforce Help, Trailhead, Google Drive…), and a key that is the same for
// two addresses of the same page, so a link is never added twice.

export type Format = 'web' | 'doc' | 'sheet' | 'slides' | 'form' | 'drive' | 'folder' | 'pdf' | 'spreadsheet' | 'file' | 'video' | 'trailhead' | 'slack';

export const FORMATS: Record<Format, { label: string; mark: string }> = {
  web: { label: 'Web page', mark: 'WEB' },
  doc: { label: 'Google Doc', mark: 'DOC' },
  sheet: { label: 'Google Sheet', mark: 'SHEET' },
  slides: { label: 'Google Slides', mark: 'SLIDES' },
  form: { label: 'Google Form', mark: 'FORM' },
  drive: { label: 'Drive file', mark: 'DRIVE' },
  folder: { label: 'Drive folder', mark: 'FOLDER' },
  pdf: { label: 'PDF', mark: 'PDF' },
  spreadsheet: { label: 'Spreadsheet', mark: 'XLSX' },
  file: { label: 'File', mark: 'FILE' },
  video: { label: 'Video', mark: 'VIDEO' },
  trailhead: { label: 'Trailhead', mark: 'TRAIL' },
  slack: { label: 'Slack', mark: 'SLACK' },
};

/** Adds https:// when it was left out ("docs.google.com/…" → "https://docs.google.com/…"). */
export function cleanUrl(input: string): string {
  const s = input.trim().replace(/^<|>$/g, '');
  if (!s) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return s;
  return 'https://' + s.replace(/^\/+/, '');
}

/** Only web addresses are stored and opened (never javascript: or other schemes). */
export function isWebUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return (u.protocol === 'https:' || u.protocol === 'http:') && /\./.test(u.hostname);
  } catch {
    return false;
  }
}

function parts(url: string): { host: string; path: string; params: URLSearchParams } {
  try {
    const u = new URL(url);
    return { host: u.hostname.toLowerCase().replace(/^www\./, ''), path: u.pathname, params: u.searchParams };
  } catch {
    return { host: '', path: '', params: new URLSearchParams() };
  }
}

const isHost = (host: string, domain: string) => host === domain || host.endsWith('.' + domain);

/** The Google Drive file or folder id in an address, if it has one. */
export function driveId(url: string): { id: string; folder: boolean } | null {
  const { host, path, params } = parts(url);
  if (host !== 'docs.google.com' && host !== 'drive.google.com') return null;
  const folder = path.match(/\/folders\/([\w-]{10,})/);
  if (folder) return { id: folder[1], folder: true };
  const d = path.match(/\/d\/(?:e\/)?([\w-]{10,})/);
  if (d) return { id: d[1], folder: false };
  const id = params.get('id');
  if (id && /^[\w-]{10,}$/.test(id)) return { id, folder: false };
  return null;
}

function youtubeId(url: string): string | null {
  const { host, path, params } = parts(url);
  if (host === 'youtu.be') return path.slice(1).split('/')[0] || null;
  if (!isHost(host, 'youtube.com')) return null;
  if (path === '/watch') return params.get('v');
  const m = path.match(/^\/(?:shorts|embed|live)\/([\w-]+)/);
  return m ? m[1] : null;
}

export function formatOf(url: string): Format {
  const { host, path } = parts(url);
  const p = path.toLowerCase();
  if (host === 'docs.google.com' || host === 'drive.google.com') {
    if (p.startsWith('/document')) return 'doc';
    if (p.startsWith('/spreadsheets')) return 'sheet';
    if (p.startsWith('/presentation')) return 'slides';
    if (p.startsWith('/forms')) return 'form';
    if (driveId(url)?.folder) return 'folder';
    return 'drive';
  }
  if (isHost(host, 'trailhead.salesforce.com')) return 'trailhead';
  if (isHost(host, 'slack.com') && !host.startsWith('api.')) return 'slack';
  if (p.endsWith('.pdf')) return 'pdf';
  if (/\.(xlsx|xls|csv|numbers)$/.test(p)) return 'spreadsheet';
  if (/\.(docx?|pptx?|zip|key|pages|txt|md)$/.test(p)) return 'file';
  if (youtubeId(url) || isHost(host, 'vimeo.com') || isHost(host, 'vidyard.com') || (isHost(host, 'salesforce.com') && p.startsWith('/plus'))) {
    return 'video';
  }
  return 'web';
}

/** Where a link comes from, by its address. */
export function sourceOf(url: string): string {
  const { host, path } = parts(url);
  const p = path.toLowerCase();
  if (!host) return '';
  const rules: [boolean, string][] = [
    [host === 'help.salesforce.com', 'Salesforce Help'],
    [host === 'developer.salesforce.com', 'Salesforce Developers'],
    [isHost(host, 'trailhead.salesforce.com'), 'Trailhead'],
    [host === 'architect.salesforce.com', 'Salesforce Architects'],
    [host === 'admin.salesforce.com', 'Salesforce Admins'],
    [host === 'appexchange.salesforce.com', 'AppExchange'],
    [host === 'partners.salesforce.com' || host === 'partnerlearningcamp.salesforce.com', 'Salesforce Partners'],
    [host === 'salesforce.com' && p.startsWith('/blog'), 'Salesforce blog'],
    [host === 'salesforce.com' && p.startsWith('/news'), 'Salesforce news'],
    [host === 'salesforce.com' && p.startsWith('/plus'), 'Salesforce+'],
    [/\.(my\.salesforce\.com|lightning\.force\.com|force\.com)$/.test(host), 'Salesforce org'],
    [isHost(host, 'salesforce.com'), 'salesforce.com'],
    [host === 'docs.google.com' || host === 'drive.google.com', 'Google Drive'],
    [host === 'api.slack.com' || host === 'docs.slack.dev', 'Slack developer docs'],
    [host === 'slack.com' && p.startsWith('/help'), 'Slack Help'],
    [isHost(host, 'slack.com'), 'Slack'],
    [isHost(host, 'fin.ai') || isHost(host, 'intercom.com') || isHost(host, 'intercom.help'), 'Intercom / Fin'],
    [host === 'youtu.be' || isHost(host, 'youtube.com'), 'YouTube'],
    [isHost(host, 'vimeo.com'), 'Vimeo'],
    [isHost(host, 'vidyard.com'), 'Vidyard'],
    [isHost(host, 'salesforceben.com'), 'Salesforce Ben'],
    [isHost(host, 'medium.com'), 'Medium'],
    [host === 'github.com', 'GitHub'],
    [isHost(host, 'linkedin.com'), 'LinkedIn'],
  ];
  return rules.find(([hit]) => hit)?.[1] ?? host;
}

/** Query parameters that only track where a click came from. */
const TRACKING = /^(utm_\w+|fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|_hsenc|_hsmi|ref|ref_src|trk|trkinfo|igshid|si|feature|usp|sfmc_\w+)$/i;

/**
 * The same for every address of one page: Google files by their id, YouTube videos by theirs,
 * anything else without tracking parameters, "www.", http/https, a trailing slash or #section.
 */
export function urlKey(url: string): string {
  const drive = driveId(url);
  if (drive) return `${drive.folder ? 'gfolder' : 'gdrive'}:${drive.id}`;
  const yt = youtubeId(url);
  if (yt) return `youtube:${yt}`;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return url.trim().toLowerCase();
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const params = [...u.searchParams].filter(([k]) => !TRACKING.test(k)).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const query = params.length ? '?' + new URLSearchParams(params).toString() : '';
  const path = u.pathname.replace(/\/+$/, '') || '';
  // "#/page" and "#!page" are pages of their own in single-page sites; "#section" is not.
  const hash = /^#!?\//.test(u.hash) ? u.hash : '';
  return `${host}${u.port ? ':' + u.port : ''}${path}${query}${hash}`;
}

export function hostOf(url: string): string {
  return parts(url).host;
}

/** The title to show: the resource's own, or the address without https:// and www. */
export function displayTitle(r: { title: string; url: string }): string {
  return r.title.trim() || r.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
}

/** Words in an address that may name its subject ("…/data-cloud/identity_resolution.htm" → "data cloud identity resolution htm"). */
export function urlWords(url: string): string {
  const { host, path, params } = parts(url);
  const raw = [host, path, ...[...params].map(([k, v]) => `${k} ${v}`)].join(' ');
  let text = raw;
  try {
    text = decodeURIComponent(raw);
  } catch {
    /* keep it encoded */
  }
  return text.replace(/[/_\-+=&?#]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export interface PastedLink {
  url: string;
  title: string;
}

const URL_IN_TEXT = /\bhttps?:\/\/[^\s<>"'`]+|\b(?:[a-z0-9-]+\.)+(?:com|org|net|io|ai|dev|help|co|app)\/[^\s<>"'`]*/gi;

/** Trailing punctuation that belongs to the sentence, not the address. */
function trimUrl(url: string): string {
  let u = url;
  const count = (ch: string) => u.split(ch).length - 1;
  for (;;) {
    const before = u;
    u = u.replace(/[.,;:!?'"]+$/, '');
    // A closing bracket is part of the address only if the address opened one.
    if (u.endsWith(')') && count('(') < count(')')) u = u.slice(0, -1);
    if (u.endsWith(']') && count('[') < count(']')) u = u.slice(0, -1);
    if (u === before) return u;
  }
}

/**
 * Links in pasted text, one or more per line: plain addresses, "Title – address",
 * "Title<tab>address", "address Title" or Markdown "[Title](address)". A line with one address
 * gives its other words as the title; a line with several addresses gives them without titles.
 */
export function parsePasted(text: string): PastedLink[] {
  const out: PastedLink[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const md = [...line.matchAll(/\[([^\]]*)\]\((\S+?)\)/g)];
    if (md.length) {
      for (const m of md) {
        const url = cleanUrl(m[2]);
        if (isWebUrl(url)) out.push({ url, title: m[1].trim() });
      }
      continue;
    }
    const found = [...line.matchAll(URL_IN_TEXT)].map((m) => ({ raw: m[0], url: cleanUrl(trimUrl(m[0])) })).filter((m) => isWebUrl(m.url));
    if (!found.length) continue;
    if (found.length > 1) {
      for (const f of found) out.push({ url: f.url, title: '' });
      continue;
    }
    const title = line
      .replace(found[0].raw, ' ')
      .replace(/^\s*(?:[-*•·]|\d+[.)])\s+/, '')
      .replace(/[\s:|–—-]+$/, '')
      .replace(/^[\s:|–—-]+/, '')
      .replace(/\s+/g, ' ')
      .trim();
    out.push({ url: found[0].url, title: /[\p{L}\p{N}]/u.test(title) ? title : '' });
  }
  return out;
}
