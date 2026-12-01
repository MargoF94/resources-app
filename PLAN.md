# Resource Log: plan

A personal library of Salesforce learning resources: web pages, Google Drive files (Docs,
Sheets, Slides, PDFs), spreadsheets, videos and Trailhead. It keeps every link, sorts it by
product, tracks what is read, preserves copies of pages in case they disappear, and schedules
study and reading sessions in Google Calendar.

Built like Study Log, Reading Log and Money Log: a web app on GitHub Pages that keeps your data
on your devices and in a private GitHub repo (`resources-data`). Any device that has a token for
that repo has the whole library.

## Decisions

| Topic | Decision |
|---|---|
| Hosting | `resources-app` (public, code only) on GitHub Pages; installable to the home screen |
| Data | `resources-data` (private): every link, note, topic, session and saved page |
| Access | Settings → Sync on each device: GitHub username, `resources-data`, a fine-grained token |
| Sync | Study Log's: only changed files are downloaded, records merge one by one (newest edit wins), works offline |
| Categories | Product → topic, with format and source worked out from the address, plus free tags |
| Statuses | Inbox, To read, Reading, Read, Reference, Outdated, Dropped; star separately |
| Adding | One at a time, a pasted list, or Claude (with `scripts/add-links.ts`) |
| Calendar | Events in the main calendar of one or more Google accounts, public or private per event |
| Repeating sessions | Not needed |

### Products

Data 360, Marketing Cloud Next, Marketing Cloud Engagement, Agentforce, Slack, Fin (Intercom's
Fin AI agent), Salesforce Personalization, Marketing Cloud Personalization, and General /
Cross-product. Each product has **other names** (old and new: Data Cloud → Data 360,
Interaction Studio → Marketing Cloud Personalization) and **keywords** (features only it has:
identity resolution, AMPscript). Both are used by search and to sort links: the product whose
longest name or keyword appears in a link's title or address is chosen; when two match equally
well, or none does, the link stays unsorted. Renaming a product keeps the old name as another
name. Topics start empty and are made as links are sorted.

### Statuses

| Status | Meaning |
|---|---|
| Inbox | Added, not sorted or checked yet. Pasted lists and links Claude couldn't open or place land here |
| To read | Sorted and waiting |
| Reading | Started (the date is kept) |
| Read | Done (the date is kept) |
| Reference | Read, and kept handy for looking things up |
| Outdated | Replaced by a newer page or release; kept for history |
| Dropped | Decided not to read |

Shown alongside: ★ star, **Couldn't open** (with the reason), and later **Scheduled**, **Saved
copy** and **Link broken**.

### Format and source

Worked out from the address, never typed:

- Format: web page, Google Doc / Sheet / Slides / Form, Drive file or folder, PDF, spreadsheet,
  other file, video (YouTube, Vimeo, Vidyard, Salesforce+), Trailhead, Slack.
- Source: Salesforce Help, Salesforce Developers, Trailhead, Salesforce Architects, Salesforce
  Admins, AppExchange, Salesforce Partners, Salesforce blog / news / Salesforce+, a Salesforce
  org, Google Drive, Slack (Help, developer docs), Intercom / Fin, YouTube, Salesforce Ben,
  Medium, GitHub, LinkedIn, or the site's own name.

Two addresses of the same page count as one (so nothing is added twice): Google files by their
id whatever the view (`/edit`, `/view`, `open?id=`), YouTube by video id, anything else without
tracking parameters (`utm_…`, `usp`…), `www.`, http/https, a trailing slash or a `#section`.

## Data layout (`resources-data`)

```
library.json                  products, topics, settings
resources/<product>.json      the resources whose main product it is
resources/unsorted.json       resources without a product yet
```

Later stages add `notes.json`, `copies/`, `sessions.json` and `calendar/` (below). One record per line with
sorted keys, so GitHub's history shows exactly what changed.

## Adding links through Claude

When you send Claude links, Claude runs `scripts/add-links.ts` on a checkout of
`resources-data`, commits and pushes; the app shows them after its next sync.

- Links Claude can open get a title, a product, topics and a short summary.
- Links Claude can't open (Drive files, pages behind a login, or sites its network doesn't
  allow) are still stored, with the address, a guessed product if any, and **Couldn't open**
  with the reason, in the Inbox.
- Links already in the library are left out and listed.

## Build stages

1. **Library** ✅ Resources, products (with other names and keywords) and topics, statuses,
   star, tags, release, summary and notes; search and filters (product, topic, status, format,
   source, tag, star) and sorting; Inbox for sorting; one-at-a-time and pasted-list adding with
   product guessing and duplicate checks; sync with `resources-data`; backup and CSV export;
   the add-links script; deploy to GitHub Pages.
2. **Notes, tags and saved copies**
   - **Markdown notes on each resource**: as many as you like, each with a kind (AI summary, My
     notes, Key points, or kinds you add yourself), written in Markdown and shown formatted
     (headings, lists, bold, links, code, tables; any HTML in them is shown as text, never run).
     Claude can add an *AI summary* note when it adds a link. The one-line Summary stays for
     lists; today's Notes box becomes each resource's first *My notes* note.
   - **One note, several resources**: a note can be linked to any number of resources (a
     comparison of three docs, what a whole topic taught you). It shows on each of them. A
     **Notes** page lists every note with search and filters (kind, product, tag); from a
     resource you can start a note or link an existing one, and from a note add or remove
     resources.
   - **Your own tags**: a **Tags** page to create, rename (changed everywhere at once), merge,
     delete and colour tags, and to sort them into groups you name (e.g. *Certification*,
     *Client*, *Level*, *Use*). Tags go on resources and notes; the tag picker and the library's
     filter show them by group, and the library can filter by several tags (all or any). The
     tags typed so far are carried over.
   - Data: `notes.json` for notes; tags and tag groups in `library.json`.
   - Upload a saved page: a single `.html` file (best: the SingleFile browser extension, which
     also works for pages behind a login), Chrome's `.mhtml` (converted to HTML), a PDF, or any
     other file (a Drive document downloaded as PDF or .xlsx). Stored in
     `copies/<resource>/<date>.<ext>` and kept on the device for offline reading.
   - **Save a copy** for public pages: a workflow in `resources-data` opens the page in a
     headless browser, saves it as one HTML file and commits it.
   - A weekly link check marks dead links (**Link broken**) and points to the saved copy.
   - Saved pages open in the app with their scripts switched off, under a banner
     ("Saved 3 Dec 2026 · Open original").
3. **Schedule and Google Calendar**
   - A Schedule page (agenda and week). A session: Study or Reading, date, time and length, one
     or more resources, notes. Afterwards the app asks how it went and offers to move its
     resources to Reading or Read.
   - **Accounts**: Settings → Calendar lists your Google accounts and which are ticked by
     default. Each session goes to one or several of them: an event in each account's main
     calendar, all kept up to date (changed and deleted with the session).
   - **Public or private** per event; Private by default (changeable in Settings).
   - **Description**: each resource's name as a link to its address.
   - **Add to an existing event**: pick one of your upcoming events (in the chosen accounts) and
     the resource's name and link are added under what the description already says. The app
     marks the lines it added, so removing a resource removes only its line; your own text is
     never touched. Only events you may edit are offered (someone else's invitation can't be
     changed unless its organiser lets guests edit). That event then appears in the Schedule.
   - **How**: a workflow in `resources-data` talks to Google Calendar after each sync, like
     Reading Log's Send to Kindle. No Google sign-in on each device. Each account connects
     either by sharing its calendar with the app's Google service account ("Make changes to
     events"), or, where an account doesn't allow that (work accounts often don't), by signing
     in once. Google keys are kept as encrypted repository secrets, never in the repo or the app.
   - To list existing events, the workflow copies the titles and times (not descriptions or
     guests) of the next 60 days of events into `calendar/` in `resources-data` (you agreed to
     this). It refreshes each time the workflow runs and when you tap Refresh (about 30–60
     seconds).
   - The token on each device then also needs *Actions*, *Secrets* and *Workflows: Read and
     write* on `resources-data`.
4. **Later, if wanted**: collections (ordered reading lists across products) with progress and
   stats; linking a collection to an exam in Study Log; calendar → app (moving an event in
   Google Calendar moves the session).
