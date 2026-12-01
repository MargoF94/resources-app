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
| Adding | One at a time, a pasted list, or a file Claude prepares that you load in the app. Claude never has access to `resources-data` |
| Calendar | Events in the main calendar of one or more Google accounts, public or private per event |
| Repeating sessions | Not needed |

### Products

Data 360, Marketing Cloud Next, Marketing Cloud Engagement, Agentforce, Slack, Fin (Intercom's
Fin AI agent), Salesforce Personalization, Marketing Cloud Personalization, and General /
Cross-product. Each has a **short name** shown next to each resource in lists: D360, MCN, MCE,
AGF, SLK, FIN, SFP, MCP, GEN (changeable; new products get their initials). Each product also has **other names** (old and new: Data Cloud → Data 360,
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

Shown alongside: ★ star, **Couldn't open** (with the reason), notes, saved copy, **Link broken**,
and later **Scheduled**.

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

Stage 2 added `notes.json`, `copies.json`, `copies/` and `checks.json`; stage 3 adds `sessions.json` and `calendar/`. One record per line with
sorted keys, so GitHub's history shows exactly what changed.

## Adding links through Claude

You send Claude links (or a saved page that lists them). Claude sorts them with
`scripts/add-links.ts --out` and sends you a Resource Log file; in the app, **Settings → Load a
backup…** merges it into your library, and sync takes it to your other devices. Like your other
apps, only your token reaches `resources-data`: Claude never has access to it.

- Links Claude can open get a title, a product, topics and a short summary.
- Links Claude can't open (Drive files, pages behind a login, or sites its network doesn't
  allow) are still included, with the address, the product if known, and **Couldn't open**
  with the reason.
- Or add them yourself: one at a time, or **Paste a list**.

## Build stages

1. **Library** ✅
   - Products with short names, other names and keywords; topics inside each product.
   - Resources: address, title, type and source (from the address), main product plus other
     products, topics, tags, Salesforce release, summary, notes.
   - Statuses (Inbox, To read, Reading, Read, Reference, Outdated, Dropped), star, start and
     finish dates.
   - Add one link (product guessed, the same page never added twice); paste a list.
   - Inbox: pick a product and a status for each waiting link.
   - Library: search, filters (product, topic, status, type, source, tag, star), sorting,
     spreadsheet (CSV) download. Each row: title; type, status, topics and source under it; the
     product's short name on the right.
   - Home: reading now, starred to read, progress per product, recently added.
   - Sync through `resources-data` with your token; works offline; installs to the home screen.
   - Light or dark, backup and restore (also how files from Claude are loaded).
2. **Notes, tags and saved copies** ✅
   - **Markdown notes**: as many per resource as you like, each of a kind (AI summary, My
     notes, Key points, or kinds you add on the Notes page). Shown formatted (headings, lists,
     bold, links, code, tables, to-do checkboxes; HTML and pictures in notes are left out).
     **Edit** on a note changes it right there, in Markdown; **Save** shows it formatted
     again. The full editor (kind, the resources it's on, tags, Write/Preview) is one tap away.
     Stage 1's notes box became each resource's first *My notes* note.
   - **One note, several resources**: a note can be on any number of resources and shows on
     each ("Also on"). The **Notes** page lists every note, with search and filters (kind,
     product, tag); a resource can start a note or link an existing one.
   - **Your own tags**: the **Tags** page creates, renames, recolours (8 colours), groups,
     merges and deletes tags; groups are yours to name (Certification, Client, Level…). Tags
     go on resources and notes. The library filters by several tags (all of them, or any).
     Stage 1's typed tags became grey tags in no group.
   - **Saved copies** (up to 25 MB each): upload a page saved with the SingleFile extension
     (works behind logins), Chrome's web archive (`.mhtml`), a PDF or any file; or start a new
     resource **From a saved page**, which fills in its address and title. Copies are kept in
     `copies/` in `resources-data`; other devices download one the first time it's opened and
     keep it for offline reading. Pages open inside the app with their scripts off, under a bar
     with the date, the site, **Original** and **Download**.
   - **Save a copy** for public pages: a workflow in `resources-data` opens the page in Chrome
     (a headless browser on GitHub), scrolls through it, and saves it as a web archive with its
     pictures and styles; the copy appears after the next sync. Pages behind a login can't be
     reached this way: save those yourself with SingleFile.
   - **Link check**, every Monday (and **Check links now** in Settings): marks resources whose
     page is gone (404/410, or the whole site) **Link broken**, and points to the saved copy.
     Answers that aren't sure (sign-in needed, too many requests, site down) change nothing.
     Google Drive, Slack and Salesforce org links aren't checked (they need a sign-in).
   - Both workflows are put into `resources-data` by the app (Settings → Save a copy and link
     check → Set up); the token needs *Actions* and *Workflows: Read and write*.
   - Data: `notes.json`; tags, tag groups and note kinds in `library.json`; `copies.json` and
     `copies/`; `checks.json` (written only by the link check, so it never undoes your edits).
   - **Main and related resources** (added after stage 2): a resource can be related to a main
     one (the November TRE video and its decks, recording and AI summaries). In lists, a main
     resource has an arrow and a count ("1/6": related ones done, meaning Read or Reference);
     tap it to unfold its related resources below it, indented. Each device remembers what's
     unfolded. A related resource whose main one isn't in the list shows on its own, under
     "Related to …". A resource's page says what it's related to, and lists its **Related**
     resources (in the order added) with **Add existing**, **Paste a list** and **New
     related** (which takes the main one's product). The edit form has a **Main resource**
     field; Paste a list can relate everything to one main resource. Related resources can have
     their own; a resource can't be related to itself or to one of its own. Deleting a main
     resource keeps its related ones, on their own. Lists Claude sorts can name each link's
     main resource (`main`: its address or title).
3. **Schedule and Google Calendar**
   - A **Schedule** page (agenda and week); a **Scheduled** badge on resources.
   - Sessions: Study or Reading, date, time and length, one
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
4. **AI summaries**
   - **Generate AI summary** on a resource (and as an option when adding a link or a saved
     page): Claude reads the page and writes an *AI summary* note: what it covers, the key
     points, what's new, in Markdown you can edit like any note.
   - Claude reads the saved copy when there is one (so pages behind a login work too, once
     saved with SingleFile), otherwise the page itself; PDFs are read as documents.
   - **How**: like Save a copy, a workflow in `resources-data` sends the text to the Claude API
     (Anthropic's Messages API, with its official SDK) and adds the note to `notes.json`; the
     app picks it up with the next sync. Works from any device with the token.
   - **Needs** an Anthropic API key (Claude Console, platform.claude.com) with prepaid credit.
     API use is billed separately from a Claude subscription. The key is kept as an encrypted
     secret in `resources-data`, like Reading Log's Send to Kindle password, never in the app.
   - **Model and cost**: Claude Opus 5.5 by default (best summaries; $4 per million tokens read,
     $20 per million written: roughly 5–10 cents for a typical page). Claude Haiku 5.5 can be
     chosen in Settings for much cheaper summaries ($0.10 / $0.50 per million: well under a
     cent a page). Your choice.
   - The page's text goes to Anthropic's API to be summarised.
5. **Table view on bigger screens** (designs first, for your approval)
   - On an iPad, laptop or desktop, the Library (and the lists on Home and Inbox) show each
     resource as **one row, like a spreadsheet**: star · title · type · product (short name) ·
     topics · status · source · tags · added · notes / saved copy / broken-link marks · open.
   - Click a column's heading to sort by it; the filters stay above the table.
   - Phones keep today's two-line rows. A Rows / Table switch lets you choose on any screen,
     remembered on each device.
6. **Later, if wanted**
   - Collections (reading lists across products) with progress and stats.
   - Linking a collection to an exam in Study Log.
   - Moving an event in Google Calendar moves the session in the app.
