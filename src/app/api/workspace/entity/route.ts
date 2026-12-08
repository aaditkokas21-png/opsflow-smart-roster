import { NextRequest, NextResponse } from 'next/server';
import { getSchedulePresetDefaults } from '@/lib/date-utils';
import { applyLeaveToRoster, simulateLeaveImpact, validateRoster } from '@/lib/scheduler';
import { getWorkspaceData, saveWorkspaceData } from '@/lib/store';
import type {
  Brand,
  BrandAssignment,
  BrandProcessRule,
  Employee,
  LeaveRequest,
  Pod,
  ProcessDef,
  PublicHoliday,
  WorkspaceData,
} from '@/lib/types';

function revalidateAllRosters(data: WorkspaceData): void {
  for (const [monthKey, roster] of Object.entries(data.rosters)) {
    const validation = validateRoster(data, monthKey, roster.entries);
    roster.conflicts = validation.conflicts;
    roster.coverage = validation.coverage;
    roster.metrics = validation.metrics;
  }
}

export async function POST(req: NextRequest) {
  const body = (await req.json()) as {
    action: string;
    monthKey?: string;
    payload: Record<string, unknown>;
  };
  const data = await getWorkspaceData();

  switch (body.action) {
    case 'UPSERT_EMPLOYEE': {
      const emp = body.payload as unknown as Employee;
      const idx = data.employees.findIndex((e) => e.id === emp.id);
      if (idx >= 0) data.employees[idx] = emp;
      else data.employees.push(emp);
      revalidateAllRosters(data);
      break;
    }

    case 'UPSERT_POD': {
      const pod = body.payload as unknown as Pod;
      const idx = data.pods.findIndex((p) => p.id === pod.id);
      if (idx >= 0) data.pods[idx] = pod;
      else data.pods.push(pod);
      break;
    }

    case 'UPSERT_PROCESS': {
      const proc = body.payload as unknown as ProcessDef;
      const idx = data.processes.findIndex((p) => p.id === proc.id);
      if (idx >= 0) data.processes[idx] = proc;
      else data.processes.push(proc);
      break;
    }

    case 'UPSERT_BRAND': {
      const brand = body.payload as unknown as Brand;
      const idx = data.brands.findIndex((b) => b.id === brand.id);
      if (idx >= 0) data.brands[idx] = brand;
      else data.brands.push(brand);
      revalidateAllRosters(data);
      break;
    }

    case 'UPSERT_RULE': {
      const rule = body.payload as unknown as BrandProcessRule;
      if (rule.schedulePreset !== 'CUSTOM') {
        const defaults = getSchedulePresetDefaults(rule.schedulePreset);
        rule.operatingDaysOfWeek = defaults.operatingDaysOfWeek;
        rule.observePublicHolidays = defaults.observePublicHolidays;
      }
      const idx = data.rules.findIndex((r) => r.id === rule.id);
      if (idx >= 0) data.rules[idx] = rule;
      else data.rules.push(rule);
      revalidateAllRosters(data);
      break;
    }

    case 'DELETE_RULE': {
      const ruleId = body.payload.id as string;
      const target = data.rules.find((r) => r.id === ruleId);
      data.rules = data.rules.filter((r) => r.id !== ruleId);
      if (target) {
        data.assignments = data.assignments.filter(
          (a) => !(a.brandId === target.brandId && a.processId === target.processId)
        );
      }
      revalidateAllRosters(data);
      break;
    }

    case 'ADD_ASSIGNMENT': {
      const asgn = body.payload as unknown as BrandAssignment;
      const exists = data.assignments.some(
        (a) =>
          a.brandId === asgn.brandId &&
          a.processId === asgn.processId &&
          a.employeeId === asgn.employeeId
      );
      if (!exists) {
        data.assignments.push(asgn);
      } else {
        data.assignments = data.assignments.map((a) =>
          a.brandId === asgn.brandId &&
          a.processId === asgn.processId &&
          a.employeeId === asgn.employeeId
            ? asgn
            : a
        );
      }
      revalidateAllRosters(data);
      break;
    }

    case 'REMOVE_ASSIGNMENT': {
      const id = body.payload.id as string;
      data.assignments = data.assignments.filter((a) => a.id !== id);
      revalidateAllRosters(data);
      break;
    }

    case 'UPSERT_HOLIDAY': {
      const hol = body.payload as unknown as PublicHoliday;
      const idx = data.holidays.findIndex((h) => h.id === hol.id);
      if (idx >= 0) data.holidays[idx] = hol;
      else data.holidays.push(hol);
      revalidateAllRosters(data);
      break;
    }

    case 'DELETE_HOLIDAY': {
      const id = body.payload.id as string;
      data.holidays = data.holidays.filter((h) => h.id !== id);
      revalidateAllRosters(data);
      break;
    }

    case 'SIMULATE_LEAVE': {
      const leave = body.payload as unknown as LeaveRequest;
      const monthKey = body.monthKey ?? leave.startDate.slice(0, 7);
      const roster = data.rosters[monthKey];
      if (!roster) {
        return NextResponse.json({ error: 'Roster not found for month' }, { status: 404 });
      }
      const impact = simulateLeaveImpact(data, roster, leave);
      return NextResponse.json(impact);
    }

    case 'UPSERT_LEAVE': {
      const leave = body.payload as unknown as LeaveRequest;
      const idx = data.leaves.findIndex((l) => l.id === leave.id);
      if (idx >= 0) data.leaves[idx] = leave;
      else data.leaves.push(leave);

      // Apply directly to any matching generated roster without wiping unrelated manual edits
      for (const [mk, roster] of Object.entries(data.rosters)) {
        if (leave.startDate.startsWith(mk) || leave.endDate.startsWith(mk)) {
          data.rosters[mk] = applyLeaveToRoster(data, roster, leave);
        }
      }
      break;
    }

    case 'DELETE_LEAVE': {
      const id = body.payload.id as string;
      data.leaves = data.leaves.filter((l) => l.id !== id);
      revalidateAllRosters(data);
      break;
    }

    default:
      return NextResponse.json({ error: `Unknown action: ${body.action}` }, { status: 400 });
  }

  await saveWorkspaceData(data);
  return NextResponse.json(data);
}
