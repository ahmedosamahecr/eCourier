import { randomUUID } from 'node:crypto';
import { getSupabaseServerClient, usesSupabaseDataSource } from './supabaseServer.ts';

/**
 * Private storage for identity documents and tenant logos. Production objects live in the private
 * `private-files` Supabase bucket and are returned only through signed application routes.
 */
export class StorageFull extends Error {
  constructor() {
    super('document storage is full');
  }
}

export interface StoredFile {
  bytes: Uint8Array;
  mimeType: string;
  createdAt: number;
}

/** A guard against a local demo server running out of memory. */
const MAX_TOTAL_BYTES = 256 * 1024 * 1024;

interface FileStore {
  files: Map<string, StoredFile>;
  totalBytes: number;
}

const globalStore = globalThis as typeof globalThis & { __deliveryflowFilesV1?: FileStore };
const store: FileStore = (globalStore.__deliveryflowFilesV1 ??= { files: new Map(), totalBytes: 0 });

export function hasRoomFor(bytes: number): boolean {
  if (usesSupabaseDataSource()) return bytes <= MAX_TOTAL_BYTES;
  return store.totalBytes + bytes <= MAX_TOTAL_BYTES;
}

export async function putFile(bytes: Uint8Array, mimeType: string): Promise<string> {
  if (!hasRoomFor(bytes.byteLength)) throw new StorageFull();
  const id = randomUUID();
  if (usesSupabaseDataSource()) {
    const result = await getSupabaseServerClient().storage.from('private-files').upload(id, bytes, { contentType: mimeType, upsert: false });
    if (result.error) throw new StorageFull();
    return id;
  }
  store.files.set(id, { bytes, mimeType, createdAt: Date.now() });
  store.totalBytes += bytes.byteLength;
  return id;
}

export async function getFile(id: string): Promise<StoredFile | null> {
  if (usesSupabaseDataSource()) {
    const result = await getSupabaseServerClient().storage.from('private-files').download(id);
    if (result.error || !result.data) return null;
    return { bytes: new Uint8Array(await result.data.arrayBuffer()), mimeType: result.data.type || 'application/octet-stream', createdAt: Date.now() };
  }
  return store.files.get(id) ?? null;
}

export async function deleteFile(id: string | null | undefined): Promise<void> {
  if (!id) return;
  if (usesSupabaseDataSource()) {
    const result = await getSupabaseServerClient().storage.from('private-files').remove([id]);
    if (result.error) throw new Error('Could not delete a private stored file.');
    return;
  }
  const file = store.files.get(id);
  if (!file) return;
  store.files.delete(id);
  store.totalBytes -= file.bytes.byteLength;
}
