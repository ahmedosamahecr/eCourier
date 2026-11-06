import { NextRequest, NextResponse } from 'next/server';
import { addNote, getNotesByApplicant } from '@/lib/repository';

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const notes = await getNotesByApplicant(params.id);
  return NextResponse.json(notes);
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const { authorType, authorId, authorName, message, isPublic } = await req.json();
  const note = await addNote(params.id, authorType, authorId, authorName, message, isPublic);
  return NextResponse.json(note);
}
