// The two workflows that run in your private data repo on GitHub, because the app has no
// server: "Save a copy" (Chrome opens a page and saves it) and the weekly link check. The app
// puts them into resources-data (Settings), starts them, and follows each run until it's done.
import ADD_COPY from '../workflows/add-copy.mjs?raw';
import CHECK_LINKS from '../workflows/check-links.mjs?raw';
import DATA from '../workflows/data.mjs?raw';
import LINK_CHECK_YML from '../workflows/link-check.yml?raw';
import SAVE_COPY from '../workflows/save-copy.mjs?raw';
import SAVE_COPY_YML from '../workflows/save-copy.yml?raw';
import { defaultBranch, dispatchWorkflow, failedStep, putTextFile, workflowRun } from './github';
import { store } from './store.svelte';
import { sync } from './sync.svelte';
import { toasts } from './toast.svelte';
import type { Resource } from './types';
import { newId } from './util';

/** Bump with every change to the files below: the app offers to update repos set up before. */
export const WORKFLOWS_VERSION = 1;
export const SAVE_COPY_WORKFLOW = 'save-copy.yml';
export const LINK_CHECK_WORKFLOW = 'link-check.yml';

const FILES: [string, string][] = [
  ['.github/resource-log/data.mjs', DATA],
  ['.github/resource-log/save-copy.mjs', SAVE_COPY],
  ['.github/resource-log/add-copy.mjs', ADD_COPY],
  ['.github/resource-log/check-links.mjs', CHECK_LINKS],
  [`.github/workflows/${SAVE_COPY_WORKFLOW}`, SAVE_COPY_YML],
  [`.github/workflows/${LINK_CHECK_WORKFLOW}`, LINK_CHECK_YML],
];

const DENIED = 'The token can’t add workflows to the data repo. On GitHub, give it “Workflows: Read and write” and “Actions: Read and write” on resources-data.';
const START_ERRORS: Record<number, string> = {
  403: 'The token can’t start workflows. Give it “Actions: Read and write” on resources-data.',
  404: 'The workflow isn’t in your data repo yet: Settings → Save a copy and link check → Set up.',
  422: 'GitHub doesn’t know this workflow yet. Wait a minute after setting it up, then try again.',
};

/** What went wrong, by the step of the Save a copy run that failed. */
const SAVE_STEPS: Record<string, string> = {
  'Get the browser': 'GitHub couldn’t start a browser. Try again in a few minutes.',
  'Save the page': 'GitHub couldn’t save this page: it may need a sign-in, block automated browsers, or be over 25 MB. Save it yourself with the SingleFile extension and upload the file.',
  'Add it to your library': 'The page was saved, but couldn’t be added to your data repo. Try again.',
};

export interface Job {
  state: 'running' | 'done' | 'failed';
  message: string;
  /** The run's page on GitHub. */
  url?: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class Workflows {
  installing = $state(false);
  /** Save a copy runs, by resource id. */
  copies = $state<Record<string, Job>>({});
  check = $state<Job | null>(null);

  get ready(): boolean {
    return (store.settings.workflows ?? 0) >= WORKFLOWS_VERSION;
  }

  /** Puts the workflows and their scripts into the data repo (or updates them). */
  async install(): Promise<void> {
    const cfg = sync.config;
    if (!cfg) throw new Error('Connect sync first (Settings → Sync).');
    this.installing = true;
    try {
      for (const [path, text] of FILES) await putTextFile(cfg, path, text, 'Set up Resource Log’s Save a copy and link check', DENIED);
      await store.saveSettings({ workflows: WORKFLOWS_VERSION });
    } finally {
      this.installing = false;
    }
  }

  /** Follows a run to its end (checking every few seconds, up to 15 minutes). */
  async #follow(runId: number | undefined): Promise<{ ok: boolean; url?: string; step?: string }> {
    const cfg = sync.config!;
    if (runId === undefined) {
      // GitHub didn't say which run it started: give it the usual time, then look for the result.
      await sleep(90_000);
      return { ok: true };
    }
    for (let i = 0; i < 225; i++) {
      await sleep(4000);
      const run = await workflowRun(cfg, runId).catch(() => null);
      if (run?.status === 'completed') {
        return { ok: run.conclusion === 'success', url: run.url, step: run.conclusion === 'success' ? undefined : await failedStep(cfg, runId) };
      }
    }
    return { ok: false };
  }

  /** Asks GitHub to save the resource's page; the copy arrives with a sync when it's done. */
  async saveCopy(r: Resource): Promise<void> {
    const cfg = sync.config;
    if (!cfg) return void toasts.show('Connect sync first (Settings → Sync): GitHub saves the page into your data repo.', 'error');
    if (!this.ready) return void toasts.show('Set this up first: Settings → Save a copy and link check.', 'error');
    if (this.copies[r.id]?.state === 'running') return;
    this.copies = { ...this.copies, [r.id]: { state: 'running', message: 'GitHub is saving the page (about a minute)…' } };
    const set = (job: Job) => (this.copies = { ...this.copies, [r.id]: job });
    try {
      const runId = await dispatchWorkflow(cfg, SAVE_COPY_WORKFLOW, await defaultBranch(cfg), { resource: r.id, copy: newId(), url: r.url }, START_ERRORS);
      const result = await this.#follow(runId);
      if (result.ok) {
        await sync.run();
        set({ state: 'done', message: 'Copy saved.', url: result.url });
        toasts.show('Copy saved.');
      } else {
        set({ state: 'failed', message: (result.step && SAVE_STEPS[result.step]) || 'GitHub couldn’t save this page.', url: result.url });
      }
    } catch (e) {
      set({ state: 'failed', message: e instanceof Error ? e.message : String(e) });
    }
  }

  /** Runs the link check now instead of waiting for Monday. */
  async checkLinks(): Promise<void> {
    const cfg = sync.config;
    if (!cfg || !this.ready || this.check?.state === 'running') return;
    this.check = { state: 'running', message: 'Checking every link (a few minutes)…' };
    try {
      const runId = await dispatchWorkflow(cfg, LINK_CHECK_WORKFLOW, await defaultBranch(cfg), {}, START_ERRORS);
      const result = await this.#follow(runId);
      if (result.ok) await sync.run();
      this.check = result.ok ? { state: 'done', message: 'Links checked.', url: result.url } : { state: 'failed', message: 'The link check didn’t finish. See the run on GitHub.', url: result.url };
    } catch (e) {
      this.check = { state: 'failed', message: e instanceof Error ? e.message : String(e) };
    }
  }
}

export const workflows = new Workflows();
