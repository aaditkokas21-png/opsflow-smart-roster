import { NextRequest, NextResponse } from 'next/server';
import { getCurrentMonthKey } from '@/lib/date-utils';
import { generateMonthlyRoster } from '@/lib/scheduler';
import { getWorkspaceData, saveWorkspaceData } from '@/lib/store';

export async function GET(req: NextRequest) {
  const monthKey = req.nextUrl.searchParams.get('month') ?? getCurrentMonthKey();
  const data = await getWorkspaceData();

  if (!data.rosters[monthKey]) {
    data.rosters[monthKey] = generateMonthlyRoster(data, monthKey);
    await saveWorkspaceData(data);
  }

  return NextResponse.json(data);
}
