# Resource Log

A personal library of Salesforce learning resources (web pages, Google Drive files, PDFs,
spreadsheets, videos, Trailhead), sorted by product and topic, with a status for each. It runs
entirely in the browser and is hosted on GitHub Pages, like Study Log, Reading Log and Money Log.
Your data stays on your devices and syncs to a private GitHub repo (`resources-data`).

See [PLAN.md](PLAN.md) for the full plan and the build stages (the Google Calendar schedule comes
next, then AI summaries).

## What it does

- **Products and topics**: Data 360, Marketing Cloud Next, Marketing Cloud Engagement,
  Agentforce, Slack, Fin, Salesforce Personalization, Marketing Cloud Personalization and
  General / Cross-product to start with, shown in lists by short names (D360, MCN, MCE, AGF,
  SLK, FIN, SFP, MCP, GEN); change, add, reorder or delete them under **Products**. Each has other names (Data Cloud, Interaction Studio…) and keywords that search
  uses and that sort new links. Topics are made as you go.
- **Statuses**: Inbox, To read, Reading, Read, Reference, Outdated, Dropped. Star what matters.
- **Format and source** come from the address: Google Doc / Sheet / Slides, Drive file or folder,
  PDF, video, Trailhead…; Salesforce Help, Developers, Trailhead, Google Drive, Slack…
- **Adding**: one link (its product is guessed from the title and address), or **Paste a list**
  from a chat, doc or email. The same page is never added twice, whatever form its address
  takes (Google `/edit` vs `/view`, tracking parameters…).
- **Inbox**: links waiting to be sorted; pick a product and where each goes next.
- **Library**: search and filter by product, topic, status, format, source, tag and star; sort;
  download what you see as a spreadsheet (CSV).
- **Each resource**: open or copy the link, status, star, products, topics, tags, release,
  summary, notes and saved copies.
- **Notes** in Markdown, of a kind you choose (AI summary, My notes, Key points, your own).
  **Edit** a note right where it is; **Save** shows it formatted. One note can be on several
  resources. The **Notes** page lists them all.
- **Tags** of your own, in groups you name, with colours; filter the library by several tags.
- **Main and related resources**: relate a video's deck, recording and summaries to the video.
  Lists fold them under it (tap the arrow to unfold); its page lists them with how many are done.
- **Saved copies**: upload a page saved with SingleFile, a Chrome web archive (.mhtml), a PDF or
  any file, or tap **Save a copy** and GitHub saves the page for you. A weekly link check marks
  links that stopped working and points to the copy. (Settings → Save a copy and link check →
  Set up, once.)

## Using it

1. Open the site: `https://margof94.github.io/resources-app/`
2. **Settings → Sync**: enter your GitHub username, `resources-data`, and a fine-grained token
   with *Contents: Read and write* on that repo only (and *Actions* and *Workflows: Read and
   write* for Save a copy and the link check). Do this on each device.
3. On iPad and iPhone: Safari → Share → **Add to Home Screen** to install it as an app.

### Adding links through Claude

Send Claude your links (or a saved page that lists them). Claude sorts them by product and
sends back a file; load it with **Settings → Load a backup…** and it is merged into your
library. Claude never needs access to `resources-data`. Links Claude couldn't open are included,
marked **Couldn't open** with the reason.

```sh
npm run add-links -- links.json --out sorted.json --dry-run   # what would be added
npm run add-links -- links.json --out sorted.json             # the file to load in the app
```

`links.json` is a list of `{ "url", "title", "product", "also", "topics", "tags", "status",
"starred", "release", "summary", "notes", "aiSummary", "access", "main" }` (only `url` is needed; `main`
is the address or title of the resource it's related to; `notes`
and `aiSummary` are Markdown and become notes; `product` can be a
name, another name or a short name such as D360); a `.txt` file of pasted links works too.

## Data

Two repositories:

- `resources-app` (this repo, public): the app's code only. **Never** put links or notes here.
- `resources-data` (private): your data.

```
resources-data/
  library.json                  products, topics, tags and tag groups, note kinds, settings
  resources/<product>.json      the resources whose main product it is
  resources/unsorted.json       resources without a product yet
  notes.json                    Markdown notes (each on one or more resources)
  copies.json                   saved copies; their files are in copies/<resource>/
  checks.json                   the weekly link check's answers (written by the workflow)
  .github/                      the Save a copy and link check workflows (set up by the app)
```

One record per line with sorted keys, so GitHub's history shows exactly what changed.

## Development

```sh
npm install
npm run dev      # local dev server
npm run check    # type check
npm test         # unit tests
npm run build    # production build into dist/
```

Pushes to the default branch are built, tested and deployed by `.github/workflows/deploy.yml`
(Settings → Pages → Source: **GitHub Actions**, once).
