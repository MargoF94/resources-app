// The weekly link check: opens every resource's address and notes in checks.json the ones that
// no longer work (the page is gone: 404 or 410, or the whole site is). Answers that don't say
// for sure (sign-in needed, too many requests, the site was down) leave the last answer as it was.
// Google Drive, Slack and Salesforce org links need a sign-in, so they aren't checked.
import { join } from 'node:path';
import { commitWithRetry, readData, readResources, writeCollection } from './data.mjs';

const REPO = process.env.REPO || process.cwd();
const SKIP = [/^(docs|drive)\.google\.com$/, /(^|\.)slack\.com$/, /\.(my\.salesforce\.com|force\.com|lightning\.force\.com)$/];
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';

async function statusOf(url) {
  for (const method of ['HEAD', 'GET']) {
    try {
      const res = await fetch(url, { method, redirect: 'follow', signal: AbortSignal.timeout(20_000), headers: { 'User-Agent': UA, Accept: 'text/html,*/*' } });
      await res.body?.cancel();
      // Some sites refuse HEAD: ask again with GET.
      if (method === 'HEAD' && (res.status === 405 || res.status === 403 || res.status === 404 || res.status >= 500)) continue;
      return res.status;
    } catch (e) {
      if (e?.cause?.code === 'ENOTFOUND') return 0; // no such site any more
      if (method === 'GET') return -1;
    }
  }
  return -1;
}

const today = new Date().toISOString().slice(0, 10);
const resources = readResources(REPO).filter((r) => {
  if (r.deleted) return false;
  try {
    const u = new URL(r.url);
    return (u.protocol === 'https:' || u.protocol === 'http:') && !SKIP.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
});

const answers = new Map();
let next = 0;
async function worker() {
  while (next < resources.length) {
    const r = resources[next++];
    answers.set(r.id, { url: r.url, status: await statusOf(r.url) });
  }
}
await Promise.all(Array.from({ length: 8 }, worker));

let broken = 0;
const live = new Set(readResources(REPO).filter((r) => !r.deleted).map((r) => r.id));
commitWithRetry(REPO, `Link check ${today}`, () => {
  const now = new Date().toISOString();
  const old = new Map((readData(join(REPO, 'checks.json')).checks ?? []).map((c) => [c.id, c]));
  const out = new Map([...old].filter(([id]) => live.has(id)));
  broken = 0;
  for (const [id, { url, status }] of answers) {
    const gone = status === 404 || status === 410 || status === 0;
    const fine = status >= 200 && status < 400;
    if (!gone && !fine) continue; // no sure answer: keep the last one
    const prev = old.get(id);
    if (gone) broken++;
    if (prev && prev.url === url && prev.ok === fine && prev.status === status) continue; // nothing new
    out.set(id, { id, createdAt: prev?.createdAt ?? now, updatedAt: now, url, on: today, status, ok: fine });
  }
  writeCollection(join(REPO, 'checks.json'), 'checks', [...out.values()]);
  return ['checks.json'];
});
console.log(`Checked ${answers.size} links: ${broken} broken.`);
