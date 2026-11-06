import { NextResponse } from 'next/server';
import type { FieldError } from '@/lib/payroll/rules';

/** A JSON body, or null when the request has none or it is not JSON. */
export async function readJson(req: Request): Promise<unknown | null> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

export function badRequest(message: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error: message, ...extra }, { status: 400 });
}

/** 400 with the field that failed, so a form can show the message next to it. */
export function fieldError(error: FieldError) {
  return NextResponse.json({ error: error.message, field: error.field }, { status: 400 });
}

export function notFound(message = 'غير موجود') {
  return NextResponse.json({ error: message }, { status: 404 });
}

export function conflict(message: string) {
  return NextResponse.json({ error: message }, { status: 409 });
}
