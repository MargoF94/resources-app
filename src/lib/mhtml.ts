// Web archives (.mhtml): what Chrome's "Save as… Webpage, Single File" writes, and what the
// Save a copy workflow saves. One file holds the page and its pictures and styles; here they
// are put back together as a single HTML page, everything inside it, to show in the app.

interface Part {
  headers: Record<string, string>;
  bytes: Uint8Array;
}

/** Bytes as a string of one character per byte, to split and search the archive. */
function binary(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return out;
}

function toBytes(s: string): Uint8Array {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
  return out;
}

function parseHeaders(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  // Long headers continue on lines that start with a space or a tab.
  for (const line of block.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (i > 0) out[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
  }
  return out;
}

function decodeQuotedPrintable(s: string): Uint8Array {
  const joined = s.replace(/=\r?\n/g, '');
  const out: number[] = [];
  for (let i = 0; i < joined.length; i++) {
    const ch = joined[i];
    if (ch === '=' && /^[0-9A-Fa-f]{2}$/.test(joined.slice(i + 1, i + 3))) {
      out.push(parseInt(joined.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      out.push(joined.charCodeAt(i) & 0xff);
    }
  }
  return new Uint8Array(out);
}

function decodeBase64Bytes(s: string): Uint8Array {
  return toBytes(atob(s.replace(/[^A-Za-z0-9+/=]/g, '')));
}

function bytesToBase64(bytes: Uint8Array): string {
  return btoa(binary(bytes));
}

/** "=?utf-8?Q?Caf=C3=A9?=" → "Café" (headers such as Subject may be written this way). */
function decodeWords(s: string): string {
  return s.replace(/=\?([^?]+)\?([QqBb])\?([^?]*)\?=/g, (_, charset: string, enc: string, text: string) => {
    const bytes = enc.toUpperCase() === 'B' ? decodeBase64Bytes(text) : decodeQuotedPrintable(text.replace(/_/g, ' '));
    try {
      return new TextDecoder(charset).decode(bytes);
    } catch {
      return new TextDecoder().decode(bytes);
    }
  });
}

function charsetOf(type: string): string {
  return type.match(/charset="?([^";\s]+)/i)?.[1] ?? 'utf-8';
}

function textOf(p: Part): string {
  try {
    return new TextDecoder(charsetOf(p.headers['content-type'] ?? '')).decode(p.bytes);
  } catch {
    return new TextDecoder().decode(p.bytes);
  }
}

function mediaType(p: Part): string {
  return (p.headers['content-type'] ?? 'application/octet-stream').split(';')[0].trim().toLowerCase();
}

export interface Archive {
  html: string;
  url?: string;
  title?: string;
  savedAt?: string;
}

export function isMhtml(name: string, type = ''): boolean {
  return /\.(mhtml|mht)$/i.test(name) || type === 'multipart/related' || type === 'message/rfc822';
}

/** The archive as one HTML page with its pictures, styles and frames inside it. */
export function mhtmlToHtml(bytes: Uint8Array): Archive {
  const text = binary(bytes);
  const headEnd = text.search(/\r?\n\r?\n/);
  const top = parseHeaders(text.slice(0, headEnd < 0 ? 0 : headEnd));
  const boundary = (top['content-type'] ?? '').match(/boundary="?([^";]+)"?/i)?.[1];
  if (!boundary) throw new Error('This file is not a web archive (.mhtml).');

  const parts: Part[] = [];
  for (const chunk of text.split('--' + boundary).slice(1)) {
    if (chunk.startsWith('--')) break; // the closing boundary
    const body = chunk.replace(/^\r?\n/, '');
    const split = body.search(/\r?\n\r?\n/);
    if (split < 0) continue;
    const headers = parseHeaders(body.slice(0, split));
    const raw = body.slice(split).replace(/^\r?\n\r?\n/, '').replace(/\r?\n$/, '');
    const enc = (headers['content-transfer-encoding'] ?? '').toLowerCase();
    parts.push({ headers, bytes: enc === 'base64' ? decodeBase64Bytes(raw) : enc === 'quoted-printable' ? decodeQuotedPrintable(raw) : toBytes(raw) });
  }
  const main = parts.find((p) => mediaType(p) === 'text/html');
  if (!main) throw new Error('This web archive has no page in it.');

  // Every part by the addresses the page uses for it: its location and its cid: name.
  const byRef = new Map<string, Part>();
  for (const p of parts) {
    if (p.headers['content-location']) byRef.set(p.headers['content-location'], p);
    const cid = p.headers['content-id']?.replace(/^<|>$/g, '');
    if (cid) byRef.set('cid:' + cid, p);
  }

  const done = new Map<Part, string>();
  const inline = (p: Part, depth: number): string => {
    const known = done.get(p);
    if (known) return known;
    const type = mediaType(p);
    let uri: string;
    if (type === 'text/css') {
      uri = `data:text/css;base64,${bytesToBase64(new TextEncoder().encode(replaceRefs(textOf(p), depth + 1, p.headers['content-location'])))}`;
    } else if (type === 'text/html' && depth < 3) {
      uri = `data:text/html;base64,${bytesToBase64(new TextEncoder().encode(replaceRefs(textOf(p), depth + 1, p.headers['content-location'])))}`;
    } else {
      uri = `data:${type};base64,${bytesToBase64(p.bytes)}`;
    }
    done.set(p, uri);
    return uri;
  };

  // Each address the page mentions is swapped for the part itself, longest addresses first,
  // also as written inside HTML attributes (& as &amp;) and relative to the part.
  const refs = [...byRef.keys()].sort((a, b) => b.length - a.length);
  function replaceRefs(source: string, depth: number, base?: string): string {
    let out = source;
    for (const ref of refs) {
      const part = byRef.get(ref)!;
      if (part === main && depth === 0) continue;
      const forms = new Set([ref, ref.replace(/&/g, '&amp;')]);
      if (base && !ref.startsWith('cid:')) {
        try {
          const rel = new URL(ref).pathname.split('/').pop();
          if (rel && new URL(rel, base).href === ref) forms.add(`url(${rel})`).add(`url("${rel}")`).add(`url('${rel}')`);
        } catch {
          /* not an address */
        }
      }
      for (const form of forms) {
        if (!out.includes(form)) continue;
        const uri = inline(part, depth);
        const replacement = form.startsWith('url(') ? `url("${uri}")` : uri;
        out = out.split(form).join(replacement);
      }
    }
    return out;
  }

  const html = replaceRefs(textOf(main), 0, main.headers['content-location']);
  const date = top['date'] ? new Date(top['date']) : null;
  return {
    html,
    url: top['snapshot-content-location'] ?? main.headers['content-location'],
    title: top['subject'] ? decodeWords(top['subject']) : undefined,
    savedAt: date && !Number.isNaN(date.getTime()) ? date.toISOString() : undefined,
  };
}
