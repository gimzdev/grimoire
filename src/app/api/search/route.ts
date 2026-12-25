import { NextResponse, type NextRequest } from 'next/server';
import { fresh, search } from '@/lib/search';

export function GET(req: NextRequest) {
  // ?recent=<address>&recent=...: what the index holds today for the hits a browser remembers
  const recent = req.nextUrl.searchParams.getAll('recent');
  if (recent.length) {
    return NextResponse.json({ hits: fresh(recent.map((h) => h.slice(0, 200))) }, { headers: { 'Cache-Control': 'public, max-age=300' } });
  }
  const q = (req.nextUrl.searchParams.get('q') ?? '').slice(0, 80);
  return NextResponse.json({ groups: search(q, 6) }, { headers: { 'Cache-Control': 'public, max-age=300' } });
}
