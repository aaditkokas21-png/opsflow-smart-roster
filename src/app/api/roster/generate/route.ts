import { NextRequest, NextResponse } from 'next/server';
import { generateMonthlyRoster } from '@/lib/scheduler';
import { getWorkspaceData, saveWorkspaceData } from '@/lib/store';

export async function POST(req: NextRequest) {
  const body = (await req.json()) as {
    monthKey: string;
    preserveManualOverrides?: boolean;
  };
  const data = await getWorkspaceData();
  const existingRoster = data.rosters[body.monthKey];
  data.rosters[body.monthKey] = generateMonthlyRoster(data, body.monthKey, {
    preserveManualOverrides: body.preserveManualOverrides ?? false,
    existingRoster,
  });
  await saveWorkspaceData(data);
  return NextResponse.json(data);
}
