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
  /** Other products it is also about. */
  alsoProductIds?: string[];
  /** Topics of the main product. */
  topicIds?: string[];
  tags?: string[];
  starred?: boolean;
  /** The Salesforce release it describes ("Winter '27"). */
  release?: string;
  summary?: string;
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

export type ThemeKey = 'system' | 'light' | 'dark';

/** Synced settings. One record, id = "settings". */
export interface Settings extends BaseRecord {
  theme: ThemeKey;
}

export interface Collections {
  products: Product[];
  topics: Topic[];
  resources: Resource[];
  settings: Settings[];
}

export type CollectionName = keyof Collections;

export const COLLECTION_NAMES: CollectionName[] = ['products', 'topics', 'resources', 'settings'];
