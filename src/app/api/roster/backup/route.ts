import { NextRequest, NextResponse } from 'next/server';
import { assignBackupOnDate } from '@/lib/scheduler';
import { getWorkspaceData, saveWorkspaceData } from '@/lib/store';

export async function POST(req: NextRequest) {
  const body = (await req.json()) as {
    monthKey: string;
    date: string;
    ruleId: string;
    backupEmployeeId: string;
  };
  const data = await getWorkspaceData();
  const roster = data.rosters[body.monthKey];
  if (!roster) {
    return NextResponse.json({ error: 'Roster not found for month' }, { status: 404 });
  }

  data.rosters[body.monthKey] = assignBackupOnDate(
    data,
    roster,
    body.date,
    body.ruleId,
    body.backupEmployeeId
  );
  await saveWorkspaceData(data);
  return NextResponse.json(data);
}
