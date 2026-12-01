// "Save a copy", step 2: puts the saved page in copies/<resource>/ and lists it in copies.json,
// where the app finds it on its next sync.
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { commitWithRetry, readData, writeCollection } from './data.mjs';

const { REPO, RESOURCE, COPY, OUT_DIR } = process.env;
for (const [name, value] of Object.entries({ RESOURCE, COPY })) {
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(value ?? '')) {
    console.error(`${name} is not an id.`);
    process.exit(1);
  }
}
const meta = JSON.parse(readFileSync(join(OUT_DIR, 'meta.json'), 'utf8'));
const rel = `copies/${RESOURCE}/${COPY}.mhtml`;
const name = (meta.title || 'page').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) || 'page';

commitWithRetry(REPO, `Save a copy: ${meta.title || meta.finalUrl}`.slice(0, 120), () => {
  mkdirSync(dirname(join(REPO, rel)), { recursive: true });
  copyFileSync(join(OUT_DIR, 'page.mhtml'), join(REPO, rel));
  const copies = readData(join(REPO, 'copies.json')).copies ?? [];
  const now = new Date().toISOString();
  const record = {
    id: COPY,
    createdAt: now,
    updatedAt: now,
    resourceId: RESOURCE,
    name: `${name}.mhtml`,
    type: 'multipart/related',
    ext: 'mhtml',
    size: meta.size,
    savedAt: meta.savedAt,
    pageUrl: meta.finalUrl,
    via: 'save-a-copy',
  };
  writeCollection(join(REPO, 'copies.json'), 'copies', [...copies.filter((c) => c.id !== COPY), record]);
  return [rel, 'copies.json'];
});
console.log(`Added ${rel}.`);
