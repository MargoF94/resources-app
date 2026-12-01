import Dexie, { type Table } from 'dexie';
import { emptyCollections } from './merge';
import { COLLECTION_NAMES, type BaseRecord, type CollectionName, type Collections } from './types';

/** Device-local key/value data that is never synced (sync token, file fingerprints). */
export interface MetaRow {
  key: string;
  value: unknown;
}

class ResourceDb extends Dexie {
  meta!: Table<MetaRow, string>;

  constructor() {
    super('resource-log');
    const schema: Record<string, string> = { meta: 'key' };
    for (const name of COLLECTION_NAMES) schema[name] = 'id';
    this.version(1).stores({ meta: 'key', products: 'id', topics: 'id', resources: 'id', settings: 'id' });
    // + notes, note kinds, tags, tag groups, saved copies; their bytes are kept in `blobs`.
    this.version(2).stores({ ...schema, blobs: 'id' });
  }

  coll(name: CollectionName): Table<BaseRecord, string> {
    return this.table(name);
  }
}

export const db = new ResourceDb();

export async function loadAll(): Promise<Collections> {
  const out = emptyCollections();
  for (const name of COLLECTION_NAMES) {
    (out as unknown as Record<string, BaseRecord[]>)[name] = await db.coll(name).toArray();
  }
  return out;
}

export async function saveRecords(name: CollectionName, records: BaseRecord[]): Promise<void> {
  await db.coll(name).bulkPut(records);
}

/** The bytes of a saved copy, kept on this device. id = copy id. */
export interface BlobRow {
  id: string;
  data: Blob;
}

export async function getBlob(id: string): Promise<Blob | undefined> {
  return (await db.table<BlobRow, string>('blobs').get(id))?.data;
}

export async function putBlob(id: string, data: Blob): Promise<void> {
  await db.table<BlobRow, string>('blobs').put({ id, data });
}

export async function deleteBlob(id: string): Promise<void> {
  await db.table<BlobRow, string>('blobs').delete(id);
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await db.meta.get(key))?.value as T | undefined;
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value });
}
