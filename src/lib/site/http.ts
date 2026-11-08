import { NextResponse } from 'next/server';
import type { SiteDocument } from './types';
import { hasUnpublishedChanges } from './service';
import { changedParts } from './operations';

/** What the editor keeps in sync after every write: the draft, its revision, and the publish state. */
export function editorState(document: SiteDocument) {
  return {
    draft: document.draft,
    draft_revision: document.draft_revision,
    draft_updated_at: document.draft_updated_at,
    draft_updated_by: document.draft_updated_by,
    published_at: document.published_at,
    published_by: document.published_by,
    has_changes: hasUnpublishedChanges(document),
    /** Page titles (and the settings) that differ from the live site. */
    changed_parts: hasUnpublishedChanges(document) ? changedParts(document.published, document.draft) : [],
    versions: document.versions.map((version) => ({ id: version.id, note: version.note, published_at: version.published_at, published_by: version.published_by })),
  };
}

export type EditorState = ReturnType<typeof editorState>;

export function draftAnswer(document: SiteDocument, extra: Record<string, unknown> = {}, status = 200): NextResponse {
  return NextResponse.json({ ...editorState(document), ...extra }, { status, headers: { 'Cache-Control': 'no-store' } });
}

/** `{ error, field?, errors?, code? }` with its status. */
export function siteRefused(outcome: { status: number; error: string; field?: string; errors?: Record<string, string>; code?: string }): NextResponse {
  const body: Record<string, unknown> = { error: outcome.error };
  if (outcome.field) body.field = outcome.field;
  if (outcome.errors) body.errors = outcome.errors;
  if (outcome.code) body.code = outcome.code;
  return NextResponse.json(body, { status: outcome.status });
}
