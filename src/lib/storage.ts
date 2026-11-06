import { randomUUID } from 'node:crypto';

/**
 * Private file storage for courier documents.
 *
 * Today the bytes live in process memory, on the same lifecycle as the in-memory repository
 * (both reset on restart), so a document never outlives its applicant record. To move to a
 * private Supabase Storage bucket, re-implement these four functions; nothing else changes.
 * Files are never reachable by a public URL: only /api/files/[fileId] serves them, behind a
 * signed, short-lived link (src/lib/security/signing.ts).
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

/** A guard against a demo server running out of memory. */
const MAX_TOTAL_BYTES = 256 * 1024 * 1024;

interface FileStore {
  files: Map<string, StoredFile>;
  totalBytes: number;
}

const globalStore = globalThis as typeof globalThis & { __deliveryflowFilesV1?: FileStore };
const store: FileStore = (globalStore.__deliveryflowFilesV1 ??= { files: new Map(), totalBytes: 0 });

export function hasRoomFor(bytes: number): boolean {
  return store.totalBytes + bytes <= MAX_TOTAL_BYTES;
}

export function putFile(bytes: Uint8Array, mimeType: string): string {
  if (!hasRoomFor(bytes.byteLength)) throw new StorageFull();
  const id = randomUUID();
  store.files.set(id, { bytes, mimeType, createdAt: Date.now() });
  store.totalBytes += bytes.byteLength;
  return id;
}

export function getFile(id: string): StoredFile | null {
  return store.files.get(id) ?? null;
}

export function deleteFile(id: string | null | undefined): void {
  if (!id) return;
  const file = store.files.get(id);
  if (!file) return;
  store.files.delete(id);
  store.totalBytes -= file.bytes.byteLength;
}
