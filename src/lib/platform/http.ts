import { NextResponse } from 'next/server';

/** The JSON answer for a refused service call: `{ error, field? }` with its status. */
export function refused(outcome: { status: number; error: string; field?: string }): NextResponse {
  return NextResponse.json(outcome.field ? { error: outcome.error, field: outcome.field } : { error: outcome.error }, { status: outcome.status });
}

/** Request body as a plain object (empty object for anything else). */
export function asRecord(body: unknown): Record<string, unknown> {
  return typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
}
