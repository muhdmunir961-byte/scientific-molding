/**
 * GET  /api/admin/clients — the stored list.
 * PUT  /api/admin/clients — replace the list and commit.
 *
 * The whole list is replaced rather than patched one row at a time. The list is
 * four fields per company and is edited in one screen, so "this is the list" is
 * the operation the operator means — and a whole-file write cannot leave the file
 * half-updated.
 */

import { NextResponse } from 'next/server';

import { readClients, saveClients, type ClientRecord } from '@/lib/admin/clients-store';
import { requireSession } from '@/lib/admin/guard';

export const runtime = 'nodejs';

export async function GET(): Promise<NextResponse> {
  const denied = await requireSession();
  if (denied) return denied;

  return NextResponse.json({ ok: true, clients: await readClients() });
}

/**
 * Coerce one submitted row.
 *
 * Every field is truncated rather than rejected: a long sector string is a typo,
 * not an attack, and refusing the save over it would lose the operator's work.
 * A row with no name is dropped entirely — an unnamed tile is a hole in the wall.
 */
function toRecord(raw: unknown): ClientRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const source = raw as Record<string, unknown>;
  const name = typeof source.name === 'string' ? source.name.trim() : '';
  if (!name) return null;

  return {
    name: name.slice(0, 120),
    sector: (typeof source.sector === 'string' ? source.sector : '').trim().slice(0, 80),
    modules: (typeof source.modules === 'string' ? source.modules : '').trim().slice(0, 160),
    logo: (typeof source.logo === 'string' ? source.logo : '').trim().slice(0, 500),
  };
}

export async function PUT(request: Request): Promise<NextResponse> {
  const denied = await requireSession();
  if (denied) return denied;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 });
  }

  const list = Array.isArray((body as { clients?: unknown }).clients)
    ? ((body as { clients: unknown[] }).clients)
    : null;

  if (!list) {
    return NextResponse.json({ ok: false, error: 'Expected a list of clients.' }, { status: 400 });
  }

  const clients = list
    .map(toRecord)
    .filter((entry): entry is ClientRecord => entry !== null)
    .slice(0, 60);

  try {
    const result = await saveClients(clients);
    return NextResponse.json({ ok: true, ...result, clients });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The list was not saved.';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
