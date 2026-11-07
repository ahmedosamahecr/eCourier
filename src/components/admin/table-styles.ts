/**
 * Table class names shared by the console's list screens. Kept in a plain module (no 'use client')
 * so Server Components receive the strings themselves; importing them from the client `kit.tsx`
 * would hand a Server Component client references instead of strings.
 */

export const TH = 'text-start px-4 py-3 font-semibold whitespace-nowrap';
export const TD = 'px-4 py-3 align-middle';
export const TR = 'border-b last:border-0 hover:bg-accent/50 transition-colors duration-150';
export const THEAD_ROW = 'text-caption text-muted-foreground bg-subtle border-y';
