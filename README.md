# Resource Log

A personal library of Salesforce learning resources (web pages, Google Drive files, PDFs,
spreadsheets, videos, Trailhead), sorted by product and topic, with a status for each. It runs
entirely in the browser and is hosted on GitHub Pages, like Study Log, Reading Log and Money Log.
Your data stays on your devices and syncs to a private GitHub repo (`resources-data`).

See [PLAN.md](PLAN.md) for the full plan and the build stages (Markdown notes shared between
resources, your own tags, saved copies of pages, and the Google Calendar schedule come next).

## What it does

- **Products and topics**: Data 360, Marketing Cloud Next, Marketing Cloud Engagement,
  Agentforce, Slack, Fin, Salesforce Personalization, Marketing Cloud Personalization and
  General / Cross-product to start with; change, add, reorder or delete them under
  **Products**. Each has other names (Data Cloud, Interaction Studio…) and keywords that search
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
  summary and notes (saved as you type).

## Using it

1. Open the site: `https://margof94.github.io/resources-app/`
2. **Settings → Sync**: enter your GitHub username, `resources-data`, and a fine-grained token
   with *Contents: Read and write* on that repo only. Do this on each device.
3. On iPad and iPhone: Safari → Share → **Add to Home Screen** to install it as an app.

### Adding links through Claude

Send Claude your links (with titles or not). Claude adds them to `resources-data` with
`scripts/add-links.ts`, then commits and pushes; the app shows them after its next sync. Links
Claude can't open are still stored, in the Inbox, marked **Couldn't open** with the reason.

```sh
npm run add-links -- ../resources-data links.json --dry-run   # what would be added
npm run add-links -- ../resources-data links.json             # write the data files
```

`links.json` is a list of `{ "url", "title", "product", "also", "topics", "tags", "status",
"starred", "release", "summary", "notes", "access" }` (only `url` is needed); a `.txt` file of
pasted links works too. `--fetch` reads missing titles from the pages themselves.

## Data

Two repositories:

- `resources-app` (this repo, public): the app's code only. **Never** put links or notes here.
- `resources-data` (private): your data.

```
resources-data/
  library.json                  products, topics, settings
  resources/<product>.json      the resources whose main product it is
  resources/unsorted.json       resources without a product yet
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
