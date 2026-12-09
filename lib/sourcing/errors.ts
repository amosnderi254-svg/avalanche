import { NextResponse } from 'next/server';

interface DbErr { code?: string; message?: string }

/** True when the migration has not been run (or PostgREST has not reloaded its schema cache). */
export function isMissingTable(err: DbErr | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === 'PGRST205' ||
    err.code === '42P01' ||
    /schema cache|does not exist/i.test(err.message || '')
  );
}

/** Uniform JSON error for sourcing routes: a friendly 503 for the missing-table case. */
export function sourcingDbError(err: DbErr): NextResponse {
  if (isMissingTable(err)) {
    return NextResponse.json(
      { error: 'Lead sourcing database is not set up yet.', code: 'not_migrated' },
      { status: 503 },
    );
  }
  return NextResponse.json({ error: err.message || 'Database error' }, { status: 500 });
}
