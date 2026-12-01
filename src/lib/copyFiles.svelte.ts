// The files of saved copies. Each copy's record syncs with the rest of your data; its file is
// kept on the device where it was added (IndexedDB) and in the data repo (copies/), and other
// devices download it the first time it's opened, then keep it for reading offline.
import * as db from './db';
import { GitHubError, deleteFile, getBlobBytes, putBytes, type SyncConfig } from './github';
import { copyPath } from './merge';
import { store } from './store.svelte';
import { toasts } from './toast.svelte';
import type { Copy } from './types';

export const pathOf = (c: Copy) => copyPath(c.resourceId, c.id, c.ext);

class CopyFiles {
  #cfg: SyncConfig | null = null;
  #remote = new Map<string, string>();
  /** Files GitHub refused: not sent again until the app is next opened. */
  #refused = new Set<string>();
  #downloads = new Map<string, Promise<Blob | undefined>>();

  /**
   * The copy's file: from this device, or downloaded (and kept) when it isn't here yet.
   * Undefined when it can't be had now (offline, or it hasn't reached the data repo yet).
   */
  async get(c: Copy): Promise<Blob | undefined> {
    const here = await db.getBlob(c.id);
    if (here) return here;
    const cfg = this.#cfg;
    const sha = this.#remote.get(pathOf(c));
    if (!cfg || !sha || !navigator.onLine) return undefined;
    let job = this.#downloads.get(c.id);
    if (!job) {
      job = (async () => {
        const bytes = await getBlobBytes(cfg, sha);
        const blob = new Blob([bytes as BlobPart], { type: c.type });
        await db.putBlob(c.id, blob);
        return blob;
      })().finally(() => this.#downloads.delete(c.id));
      this.#downloads.set(c.id, job);
    }
    return job;
  }

  /**
   * Part of a sync, before the data files are written, so a copy's record never reaches other
   * devices before its file: uploads files added here, removes deleted ones from the repo.
   * `remote` is the repo's file list (path → sha), kept up to date for downloads.
   */
  async sync(cfg: SyncConfig, remote: Map<string, string>): Promise<void> {
    this.#cfg = cfg;
    this.#remote = remote;
    for (const c of store.data.copies) {
      const path = pathOf(c);
      const sha = remote.get(path);
      try {
        if (c.deleted) {
          if (sha) {
            await deleteFile(cfg, path, sha, 'Remove a saved copy');
            remote.delete(path);
          }
          await db.deleteBlob(c.id);
        } else if (!sha && !this.#refused.has(c.id)) {
          const blob = await db.getBlob(c.id);
          if (!blob) continue; // made on another device, or by the Save a copy workflow
          const added = await putBytes(cfg, path, new Uint8Array(await blob.arrayBuffer()), 'Add a saved copy');
          if (added) remote.set(path, added);
        }
      } catch (e) {
        // Problems with the token or the repo stop the whole sync; anything else only this file.
        if (!(e instanceof GitHubError) || [401, 403, 404].includes(e.status)) throw e;
        if (!c.deleted) {
          this.#refused.add(c.id);
          toasts.show(`A saved copy couldn't be uploaded to GitHub (${e.message}). It stays on this device only.`, 'error', 8000);
        }
      }
    }
  }
}

export const copyFiles = new CopyFiles();
