// Sorts a list of links the way the app would, into a file you load in the app
// (Settings → Load a backup…), where it is merged with your library. Claude never needs access
// to your private data repo.
//
//   npm run add-links -- <links.json | links.txt> --out <file.json> [--fetch] [--dry-run]
//   npm run add-links -- <links.json | links.txt> --data <data-repo-folder> [--fetch] [--dry-run]
//
// --out writes only the new resources and topics. --data adds them to a checkout of
// resources-data instead (then commit and push it), leaving out links already there.
//
// links.json: an array of { url, title?, product?, also?, topics?, tags?, status?, starred?,
// release?, summary?, notes?, aiSummary?, access?, parent? } (see src/lib/addLinks.ts); notes and
// aiSummary are Markdown and become notes of those kinds. links.txt: pasted text,
// one or more links per line, as in the app's "Paste a list".
// --fetch     for links without a title, opens the page to read its title and description;
//             pages that can't be opened are marked with the reason (needs sign-in, 404…).
//             Behind a proxy, run with NODE_USE_ENV_PROXY=1 (and NODE_NO_WARNINGS=1 to hush Node).
// --dry-run   shows what would be added without writing anything.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { addLinks, type LinkEntry } from '../src/lib/addLinks';
import { displayTitle, parsePasted } from '../src/lib/links';
import { emptyCollections, MAIN_PATH, mergeCollections, parseFile, serialize, toFiles } from '../src/lib/merge';
import { STATUS_LABEL } from '../src/lib/resources';
import { APP_ID, SCHEMA, type Collections } from '../src/lib/types';

const args = process.argv.slice(2);
const option = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const flags = new Set(args.filter((a) => a === '--fetch' || a === '--dry-run'));
const input = args[0];
const outFile = option('--out');
const dataDir = option('--data');
if (!input || input.startsWith('--') || (!outFile && !dataDir)) {
  console.error('Usage: npm run add-links -- <links.json | links.txt> (--out <file.json> | --data <data-repo-folder>) [--fetch] [--dry-run]');
  process.exit(1);
}

function readData(dir: string): Collections {
  let c = emptyCollections();
  const paths = [MAIN_PATH];
  const resDir = join(dir, 'resources');
  if (existsSync(resDir)) for (const f of readdirSync(resDir)) if (f.endsWith('.json')) paths.push(`resources/${f}`);
  for (const p of paths) {
    const full = join(dir, p);
    if (existsSync(full)) c = mergeCollections(c, parseFile(readFileSync(full, 'utf8')));
  }
  return c;
}

function readEntries(path: string): LinkEntry[] {
  const text = readFileSync(path, 'utf8');
  if (path.endsWith('.json')) {
    const data = JSON.parse(text);
    if (!Array.isArray(data)) throw new Error(`${path} must hold a JSON array of links.`);
    return data as LinkEntry[];
  }
  return parsePasted(text);
}

const decode = (s: string) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();

function meta(html: string, name: string): string {
  const tag = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*>`, 'i'))?.[0];
  return tag ? decode(tag.match(/content=["']([^"']*)["']/i)?.[1] ?? '') : '';
}

/** Reads a page's title and description, or says why it couldn't. */
async function fetchPage(url: string): Promise<{ title?: string; summary?: string; access?: string }> {
  try {
    const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20_000), headers: { 'User-Agent': 'Mozilla/5.0 (resource-log link check)' } });
    const finalHost = new URL(res.url || url).hostname;
    if (/^accounts\.google\.com$|^login\.|\.okta\.com$|login\.salesforce\.com$/.test(finalHost)) return { access: 'Needs sign-in' };
    if (res.status === 401 || res.status === 403) return { access: `Needs sign-in or is private (${res.status})` };
    if (res.status === 404 || res.status === 410) return { access: `Page not found (${res.status})` };
    if (!res.ok) return { access: `The site answered ${res.status}` };
    if (!/html/i.test(res.headers.get('content-type') ?? '')) return {};
    const html = (await res.text()).slice(0, 400_000);
    const title = meta(html, 'og:title') || decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '');
    const summary = meta(html, 'og:description') || meta(html, 'description');
    return { title: title || undefined, summary: summary ? summary.slice(0, 400) : undefined };
  } catch (e) {
    // No answer at all: often the network Claude runs on doesn't allow that site, so this says
    // nothing about the page itself.
    const reason = e instanceof Error && e.name === 'TimeoutError' ? 'The page took too long to answer' : 'Claude couldn’t reach the site to check it';
    return { access: reason };
  }
}

const entries = readEntries(input);
if (flags.has('--fetch')) {
  for (const e of entries) {
    if (e.title?.trim() || e.access) continue;
    const got = await fetchPage(e.url);
    e.title = got.title ?? e.title;
    e.summary ||= got.summary;
    e.access ||= got.access;
    console.log(`  read ${e.url} → ${got.title ?? got.access ?? '(no title)'}`);
  }
}

const before = dataDir ? readData(dataDir) : emptyCollections();
const { data, report } = addLinks(before, entries);

for (const r of report.added) {
  const product = data.products.find((p) => p.id === r.productId)?.name ?? 'Not sorted';
  const guessed = report.guessed.includes(r) ? ' (guessed)' : '';
  console.log(`+ ${displayTitle(r)}\n    ${product}${guessed} · ${STATUS_LABEL[r.status]}${r.access ? ` · couldn't open: ${r.access}` : ''}`);
}
for (const s of report.skipped) console.log(`- skipped ${s.url}: ${s.reason}`);
for (const t of report.madeTopics) console.log(`  new topic: ${data.products.find((p) => p.id === t.productId)?.name} → ${t.name}`);
for (const t of report.madeTags) console.log(`  new tag: ${t.name}`);
if (report.notes.length) console.log(`  ${report.notes.length} note(s)`);
for (const n of report.unknownProducts) console.log(`! no product called “${n}”: those links went to the Inbox`);
for (const p of report.unknownParents) console.log(`! no resource “${p}” to put links under: they were added on their own`);
console.log(`\n${report.added.length} added, ${report.skipped.length} skipped.`);

if (flags.has('--dry-run')) {
  console.log('Dry run: nothing written.');
} else if (outFile) {
  // A Resource Log file with just the new records; the app merges it like a backup.
  writeFileSync(
    outFile,
    serialize({ app: APP_ID, schema: SCHEMA, savedAt: new Date().toISOString() }, { resources: report.added, topics: report.madeTopics, tags: report.madeTags, notes: report.notes }),
  );
  console.log(`  wrote ${outFile}: load it in the app with Settings → Load a backup…`);
} else if (dataDir) {
  for (const [path, text] of toFiles(data)) {
    const full = join(dataDir, path);
    if (existsSync(full) && readFileSync(full, 'utf8') === text) continue;
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, text);
    console.log(`  wrote ${path}`);
  }
}
