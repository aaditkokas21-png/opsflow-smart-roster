import { NextRequest, NextResponse } from 'next/server';
import { getWorkspaceData, saveWorkspaceData } from '@/lib/store';

export async function POST(req: NextRequest) {
  const body = (await req.json()) as {
    monthKey: string;
    status: 'DRAFT' | 'PUBLISHED';
  };
  const data = await getWorkspaceData();
  const roster = data.rosters[body.monthKey];
  if (!roster) {
    return NextResponse.json({ error: 'Roster not found for month' }, { status: 404 });
  }
  roster.status = body.status;
  await saveWorkspaceData(data);
  return NextResponse.json(data);
}
