import { NextRequest, NextResponse } from 'next/server';
import { validateRoster } from '@/lib/scheduler';
import { getWorkspaceData, saveWorkspaceData } from '@/lib/store';
import type { DayEntryStatus, ShiftType } from '@/lib/types';

export async function PATCH(req: NextRequest) {
  const body = (await req.json()) as {
    monthKey: string;
    employeeId: string;
    date: string;
    status: DayEntryStatus;
    allocatedRuleIds: string[];
    shift: ShiftType;
    notes?: string;
    resetManualOverride?: boolean;
  };

  const data = await getWorkspaceData();
  const roster = data.rosters[body.monthKey];
  if (!roster) {
    return NextResponse.json({ error: 'Roster not found for month' }, { status: 404 });
  }

  const idx = roster.entries.findIndex(
    (e) => e.employeeId === body.employeeId && e.date === body.date
  );
  const updatedEntry = {
    employeeId: body.employeeId,
    date: body.date,
    status: body.status,
    allocatedRuleIds: body.status === 'WORKING' ? body.allocatedRuleIds : [],
    shift: body.shift,
    isManualOverride: body.resetManualOverride ? false : true,
    notes: body.notes ?? 'Manual edit by operations manager',
  };

  if (idx >= 0) {
    roster.entries[idx] = updatedEntry;
  } else {
    roster.entries.push(updatedEntry);
  }

  const validation = validateRoster(data, body.monthKey, roster.entries);
  roster.conflicts = validation.conflicts;
  roster.coverage = validation.coverage;
  roster.metrics = validation.metrics;

  await saveWorkspaceData(data);
  return NextResponse.json(data);
}
