/**
 * Upload limits shared by the browser (an early, friendly check) and the server (the real one):
 * images and PDF only, at most 8 MB (same rule as the Couriers System).
 */

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

/** What a file input offers. The server decides from the file's bytes, never from this list. */
export const UPLOAD_ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf';

export type UploadErrorCode = 'tooLarge' | 'type' | 'empty' | 'invalid' | 'storageFull' | 'failed';

export const UPLOAD_ERROR_MESSAGES: Record<UploadErrorCode, string> = {
  tooLarge: 'حجم الملف أكبر من 8 ميجابايت',
  type: 'المقبول فقط صور JPEG أو PNG أو WebP أو ملفات PDF',
  empty: 'الملف فارغ',
  invalid: 'تعذرت قراءة الملف. جرّب صورة أوضح أو نسخة أخرى',
  storageFull: 'مساحة التخزين ممتلئة مؤقتًا. حاول بعد قليل',
  failed: 'فشل الرفع. تأكد من الاتصال وحاول مرة أخرى',
};

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} بايت`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} كيلوبايت`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} ميجابايت`;
}
