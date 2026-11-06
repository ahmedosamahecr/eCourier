/**
 * The type of an uploaded file from its own bytes (magic numbers), never from its name or the
 * browser's declared type. Only JPEG, PNG, WebP and PDF are recognized; SVG, HTML and HEIC are null.
 */
export type SniffedType = 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PDF_EOF = [0x25, 0x25, 0x45, 0x4f, 0x46]; // "%%EOF"

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((value, index) => bytes[offset + index] === value);
}

function ascii(text: string): number[] {
  return [...text].map((character) => character.charCodeAt(0));
}

/** "%%EOF" within the last 2 KB: a complete PDF, not a renamed file with a PDF header. */
function endsLikePdf(bytes: Uint8Array): boolean {
  const stop = Math.max(0, bytes.length - 2048);
  for (let index = bytes.length - PDF_EOF.length; index >= stop; index -= 1) {
    if (startsWith(bytes, PDF_EOF, index)) return true;
  }
  return false;
}

export function sniffFileType(bytes: Uint8Array): SniffedType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, PNG_SIGNATURE)) return 'image/png';
  if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WEBP'), 8)) return 'image/webp';
  if (startsWith(bytes, ascii('%PDF-')) && endsLikePdf(bytes)) return 'application/pdf';
  return null;
}
