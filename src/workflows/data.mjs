// Resource Log's data files, read and written the way the app does it: one record per line
// with its keys in order, so GitHub's history shows exactly what changed. Shared by the
// workflows in this folder. Set up by the Resource Log app (Settings → Save a copy and link check).
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const APP_ID = 'resource-log';
export const SCHEMA = 1;

function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value).sort()) if (value[key] !== undefined) out[key] = sortKeys(value[key]);
    return out;
  }
  return value;
}

const byId = (x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0);

export function serialize(header, collections) {
  const head = Object.entries(header).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
  const body = Object.keys(collections)
    .sort()
    .map((name) => {
      const recs = [...collections[name]].sort(byId).map((r) => '    ' + JSON.stringify(sortKeys(r)));
      return recs.length ? `  ${JSON.stringify(name)}: [\n${recs.join(',\n')}\n  ]` : `  ${JSON.stringify(name)}: []`;
    });
  return '{\n' + [...head, ...body].join(',\n') + '\n}\n';
}

export function readData(path) {
  if (!existsSync(path)) return {};
  const data = JSON.parse(readFileSync(path, 'utf8'));
  if (data.app !== APP_ID) throw new Error(`${path} is not a Resource Log file.`);
  return data;
}

export function writeCollection(path, name, records) {
  writeFileSync(path, serialize({ app: APP_ID, schema: SCHEMA }, { [name]: records }));
}

/** Every resource, the newest version of each. */
export function readResources(repo) {
  const dir = join(repo, 'resources');
  const out = new Map();
  if (!existsSync(dir)) return [];
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.json')) continue;
    for (const r of readData(join(dir, f)).resources ?? []) {
      const known = out.get(r.id);
      if (!known || r.updatedAt > known.updatedAt) out.set(r.id, r);
    }
  }
  return [...out.values()];
}

function git(repo, args) {
  return execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/**
 * Commits and pushes. `change` writes the files and returns their paths; it runs again on the
 * newest data after each failed push, so a sync from a device in between is never lost.
 */
export function commitWithRetry(repo, message, change) {
  const branch = process.env.GITHUB_REF_NAME || git(repo, ['rev-parse', '--abbrev-ref', 'HEAD']);
  git(repo, ['config', 'user.name', 'github-actions[bot]']);
  git(repo, ['config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com']);
  for (let attempt = 1; ; attempt++) {
    git(repo, ['fetch', 'origin', branch]);
    git(repo, ['reset', '--hard', `origin/${branch}`]);
    const paths = change();
    if (!paths.length) return false;
    git(repo, ['add', '--', ...paths]);
    if (!git(repo, ['status', '--porcelain', '--', ...paths])) return false;
    git(repo, ['commit', '-m', message]);
    try {
      git(repo, ['push', 'origin', `HEAD:${branch}`]);
      return true;
    } catch (e) {
      if (attempt >= 5) throw e;
      sleep(attempt * 3000);
    }
  }
}
