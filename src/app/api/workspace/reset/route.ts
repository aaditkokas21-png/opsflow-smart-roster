import { NextResponse } from 'next/server';
import { resetWorkspaceData } from '@/lib/store';

export async function POST() {
  const fresh = await resetWorkspaceData();
  return NextResponse.json(fresh);
}
