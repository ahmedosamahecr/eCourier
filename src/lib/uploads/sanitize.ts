/**
 * Removes metadata from uploaded images without decoding them (no image library available):
 * EXIF holds GPS location, camera serials and capture time, which an ID photo must not keep.
 * The browser already re-encodes photos before upload; this is the server-side safety net for
 * any client that skips it. A file whose structure cannot be walked is rejected.
 */

export class MalformedImage extends Error {
  constructor() {
    super('malformed image');
  }
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

function matchesAt(bytes: Uint8Array, offset: number, signature: readonly number[]): boolean {
  if (offset + signature.length > bytes.length) return false;
  return signature.every((value, index) => bytes[offset + index] === value);
}

// ---------------- JPEG ----------------
const ICC_PROFILE = [0x49, 0x43, 0x43, 0x5f, 0x50, 0x52, 0x4f, 0x46, 0x49, 0x4c, 0x45, 0x00]; // "ICC_PROFILE\0"

/**
 * Keeps APP0 (JFIF), APP2 only when it is an ICC color profile, and APP14 (Adobe color transform);
 * drops every other APPn (EXIF and XMP live in APP1, IPTC in APP13) and comments. Everything from
 * the first scan up to the end-of-image marker is copied as is; data appended after it is dropped.
 */
function stripJpeg(input: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [input.subarray(0, 2)];
  let index = 2;
  while (index < input.length) {
    if (input[index] !== 0xff) throw new MalformedImage();
    let markerIndex = index + 1;
    while (markerIndex < input.length && input[markerIndex] === 0xff) markerIndex += 1; // fill bytes
    if (markerIndex >= input.length) throw new MalformedImage();
    const marker = input[markerIndex];
    const segmentStart = markerIndex - 1;

    if (marker === 0xda) {
      // Start of scan: copy through the end-of-image marker.
      let end = input.length;
      for (let i = markerIndex + 1; i < input.length - 1; i += 1) {
        if (input[i] === 0xff && input[i + 1] === 0xd9) {
          end = i + 2;
          break;
        }
      }
      parts.push(input.subarray(segmentStart, end));
      return concat(parts);
    }
    if (marker === 0xd9) {
      parts.push(input.subarray(segmentStart, markerIndex + 1));
      return concat(parts);
    }
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      parts.push(input.subarray(segmentStart, markerIndex + 1));
      index = markerIndex + 1;
      continue;
    }

    if (markerIndex + 2 >= input.length) throw new MalformedImage();
    const length = (input[markerIndex + 1] << 8) | input[markerIndex + 2];
    const end = markerIndex + 1 + length;
    if (length < 2 || end > input.length) throw new MalformedImage();

    const isApp = marker >= 0xe0 && marker <= 0xef;
    const isIcc = marker === 0xe2 && matchesAt(input, markerIndex + 3, ICC_PROFILE);
    const drop = marker === 0xfe || (isApp && marker !== 0xe0 && marker !== 0xee && !isIcc);
    if (!drop) parts.push(input.subarray(segmentStart, end));
    index = end;
  }
  throw new MalformedImage();
}

// ---------------- PNG ----------------
const PNG_DROP = new Set(['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME']);

function readU32BE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] * 0x1000000 + ((bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]);
}

function chunkType(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
}

/** Drops text, EXIF and timestamp chunks; every other chunk is copied with its own CRC. */
function stripPng(input: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [input.subarray(0, 8)];
  let index = 8;
  let sawEnd = false;
  while (index + 12 <= input.length) {
    const length = readU32BE(input, index);
    const type = chunkType(input, index + 4);
    const end = index + 12 + length;
    if (end > input.length) throw new MalformedImage();
    if (index === 8 && type !== 'IHDR') throw new MalformedImage();
    if (!PNG_DROP.has(type)) parts.push(input.subarray(index, end));
    index = end;
    if (type === 'IEND') {
      sawEnd = true;
      break;
    }
  }
  if (!sawEnd) throw new MalformedImage();
  return concat(parts);
}

// ---------------- WebP ----------------
function readU32LE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16)) + bytes[offset + 3] * 0x1000000;
}

function writeU32LE(bytes: Uint8Array, offset: number, value: number) {
  bytes[offset] = value & 0xff;
  bytes[offset + 1] = (value >>> 8) & 0xff;
  bytes[offset + 2] = (value >>> 16) & 0xff;
  bytes[offset + 3] = (value >>> 24) & 0xff;
}

const VP8X_EXIF_FLAG = 0x08;
const VP8X_XMP_FLAG = 0x04;

/** Drops the EXIF and XMP chunks, clears their VP8X flags and rewrites the RIFF size. */
function stripWebp(input: Uint8Array): Uint8Array {
  const riffSize = readU32LE(input, 4);
  const end = 8 + riffSize;
  if (riffSize < 4 || end > input.length) throw new MalformedImage();

  const chunks: Uint8Array[] = [];
  let index = 12;
  while (index + 8 <= end) {
    const fourcc = chunkType(input, index);
    const size = readU32LE(input, index + 4);
    const padded = size + (size % 2);
    if (index + 8 + size > end) throw new MalformedImage();
    if (fourcc !== 'EXIF' && fourcc !== 'XMP ') {
      const chunk = new Uint8Array(8 + padded); // zero-filled, so a missing final pad byte is restored
      chunk.set(input.subarray(index, Math.min(index + 8 + padded, end)));
      if (fourcc === 'VP8X' && size >= 10) chunk[8] &= ~(VP8X_EXIF_FLAG | VP8X_XMP_FLAG);
      chunks.push(chunk);
    }
    index += 8 + padded;
  }
  if (chunks.length === 0) throw new MalformedImage();

  const body = concat(chunks);
  const out = new Uint8Array(12 + body.byteLength);
  out.set(input.subarray(0, 12));
  writeU32LE(out, 4, 4 + body.byteLength);
  out.set(body, 12);
  return out;
}

export function stripImageMetadata(bytes: Uint8Array, type: 'image/jpeg' | 'image/png' | 'image/webp'): Uint8Array {
  switch (type) {
    case 'image/jpeg':
      return stripJpeg(bytes);
    case 'image/png':
      return stripPng(bytes);
    case 'image/webp':
      return stripWebp(bytes);
  }
}
