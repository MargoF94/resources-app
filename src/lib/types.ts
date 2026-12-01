// Data model. Every record has id, createdAt, updatedAt and an optional
// `deleted` tombstone so deletions sync between devices.

export const APP_ID = 'resource-log';
/** Version of the data files. Older app versions refuse newer data instead of dropping it. */
export const SCHEMA = 1;

export interface BaseRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  deleted?: boolean;
}

/** A Salesforce product (or any other large category): Data 360, Agentforce… */
export interface Product extends BaseRecord {
  name: string;
  /** Short name shown in lists ("D360"). Made from the name's initials when left empty. */
  short?: string;
  /** Other names it goes by, old or new ("Data Cloud"). Found by search and used to sort links. */
  aliases: string[];
  /** Words that point to this product in a page's title or address ("identity resolution"). */
  keywords: string[];
  order: number;
}

/** A topic inside a product: Data 360 → Identity Resolution. */
export interface Topic extends BaseRecord {
  productId: string;
  name: string;
  order: number;
}

export type Status = 'inbox' | 'to-read' | 'reading' | 'read' | 'reference' | 'outdated' | 'dropped';

/** Who added a resource: you in the app, a pasted batch, or Claude from a list of links. */
export type AddedVia = 'app' | 'batch' | 'claude';

export interface Resource extends BaseRecord {
  url: string;
  /** Empty: the address is shown instead. */
  title: string;
  status: Status;
  /** The main product; '' while it isn't sorted. */
  productId: string;
  /** The resource this one is part of (the video a deck belongs to). */
  parentId?: string;
  /** Other products it is also about. */
  alsoProductIds?: string[];
  /** Topics of the main product. */
  topicIds?: string[];
  /** Tags by id (see Tag). */
  tagIds?: string[];
  /** Tags typed as words before tags became their own records; moved to tagIds when the app opens. */
  tags?: string[];
  starred?: boolean;
  /** The Salesforce release it describes ("Winter '27"). */
  release?: string;
  summary?: string;
  /** The notes box from before Markdown notes; becomes a "My notes" note when the app opens. */
  notes?: string;
  /** Why the page couldn't be opened when it was added ("Needs Google sign-in"). */
  access?: string;
  addedVia?: AddedVia;
  /** When the status last changed. */
  statusAt?: string;
  /** YYYY-MM-DD: first moved to Reading, and to Read. */
  startedOn?: string;
  finishedOn?: string;
}

/**
 * The weekly link check's last answer for a resource (id = the resource's id). Written only by
 * the link check workflow in the data repo, never by the app, so it can't undo your edits.
 */
export interface LinkCheck extends BaseRecord {
  /** The address that was checked: a check of an older address doesn't count. */
  url: string;
  /** YYYY-MM-DD. */
  on: string;
  /** The site's answer (0: the site doesn't exist any more). */
  status: number;
  ok: boolean;
}

/** A kind of note: AI summary, My notes, Key points, or your own. */
export interface NoteKind extends BaseRecord {
  name: string;
  order: number;
}

/** A Markdown note, linked to one or more resources. */
export interface Note extends BaseRecord {
  kindId: string;
  /** Empty: the first line of the body is shown instead. */
  title: string;
  /** Markdown. */
  body: string;
  resourceIds: string[];
  tagIds?: string[];
}

export const TAG_COLORS = ['blue', 'green', 'orange', 'pink', 'purple', 'teal', 'red', 'grey'] as const;
export type TagColor = (typeof TAG_COLORS)[number];

export interface TagGroup extends BaseRecord {
  name: string;
  order: number;
}

export interface Tag extends BaseRecord {
  name: string;
  color: TagColor;
  /** '' = not in a group. */
  groupId: string;
  order: number;
}

/** A saved copy of a resource: a page saved as HTML, a PDF, or any file. Its bytes are in copies/. */
export interface Copy extends BaseRecord {
  resourceId: string;
  /** The file's name as uploaded. */
  name: string;
  /** Media type ("text/html"). */
  type: string;
  size: number;
  ext: string;
  /** When the page was saved (from SingleFile's note in the file), if known. */
  savedAt?: string;
  /** The address the page was saved from, if the file says. */
  pageUrl?: string;
  via: 'upload' | 'save-a-copy';
}

export type ThemeKey = 'system' | 'light' | 'dark';

/** Synced settings. One record, id = "settings". */
export interface Settings extends BaseRecord {
  theme: ThemeKey;
  /** The version of the workflows set up in the data repo (Save a copy, link check). */
  workflows?: number;
}

export interface Collections {
  products: Product[];
  topics: Topic[];
  resources: Resource[];
  settings: Settings[];
  notes: Note[];
  noteKinds: NoteKind[];
  tags: Tag[];
  tagGroups: TagGroup[];
  copies: Copy[];
  checks: LinkCheck[];
}

export type CollectionName = keyof Collections;

export const COLLECTION_NAMES: CollectionName[] = ['products', 'topics', 'resources', 'settings', 'notes', 'noteKinds', 'tags', 'tagGroups', 'copies', 'checks'];
