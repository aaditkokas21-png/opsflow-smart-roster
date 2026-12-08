import {
  getDayOfMonth,
  getDaysInMonth,
  getWeekday,
  isDateInRange,
  isWeekend,
  WEEKDAY_NAMES,
} from './date-utils';
import type {
  BackupRecommendation,
  BrandProcessRule,
  ConflictSeverity,
  DailyRuleCoverage,
  Employee,
  LeaveRequest,
  MonthlyRoster,
  PublicHoliday,
  RosterConflict,
  RosterEntry,
  RosterMetrics,
  ShiftType,
  WorkspaceData,
} from './types';

export function areShiftsCompatible(a: ShiftType | 'ANY', b: ShiftType | 'ANY'): boolean {
  if (a === 'ANY' || b === 'ANY' || a === 'FLEX' || b === 'FLEX') return true;
  if (a === b) return true;
  const incompatiblePairs = new Set([
    'MORNING:NIGHT',
    'NIGHT:MORNING',
    'MORNING:EVENING',
    'EVENING:MORNING',
    'DAY:NIGHT',
    'NIGHT:DAY',
  ]);
  return !incompatiblePairs.has(`${a}:${b}`);
}

export function getRuleDayRequirement(
  rule: BrandProcessRule,
  dateStr: string,
  holidaysByDate: Map<string, PublicHoliday>
): { isOperating: boolean; isHoliday: boolean; requiredStaff: number } {
  const holiday = holidaysByDate.get(dateStr);
  const isHoliday = Boolean(holiday && !holiday.isOptional);
  const weekday = getWeekday(dateStr);

  if (rule.observePublicHolidays && isHoliday) {
    return { isOperating: false, isHoliday: true, requiredStaff: 0 };
  }
  if (!rule.operatingDaysOfWeek.includes(weekday)) {
    return { isOperating: false, isHoliday, requiredStaff: 0 };
  }
  const requiredStaff = rule.dayStaffOverrides?.[weekday] ?? rule.minStaff;
  return { isOperating: true, isHoliday, requiredStaff };
}

function getApprovedLeaveOnDate(
  employeeId: string,
  dateStr: string,
  approvedLeaves: LeaveRequest[]
): LeaveRequest | undefined {
  return approvedLeaves.find(
    (l) => l.employeeId === employeeId && isDateInRange(dateStr, l.startDate, l.endDate)
  );
}

function getWeekBuckets(days: string[]): string[][] {
  const buckets: string[][] = [];
  for (let i = 0; i < days.length; i += 7) {
    buckets.push(days.slice(i, i + 7));
  }
  return buckets;
}

export function generateMonthlyRoster(
  data: WorkspaceData,
  monthKey: string,
  options?: {
    preserveManualOverrides?: boolean;
    existingRoster?: MonthlyRoster;
  }
): MonthlyRoster {
  const days = getDaysInMonth(monthKey);
  const activeEmployees = data.employees.filter((e) => e.isActive);
  const holidaysByDate = new Map(data.holidays.map((h) => [h.date, h]));
  const approvedLeaves = data.leaves.filter((l) => l.status === 'APPROVED');

  const rulesById = new Map(data.rules.map((r) => [r.id, r]));
  const rulesByBrandProcess = new Map<string, BrandProcessRule>();
  for (const r of data.rules) {
    rulesByBrandProcess.set(`${r.brandId}::${r.processId}`, r);
  }

  // Build map of employee -> assigned rules (primary and secondary)
  const empPrimaryRules = new Map<string, BrandProcessRule[]>();
  const empSecondaryRules = new Map<string, BrandProcessRule[]>();
  const ruleAssignees = new Map<string, { employeeId: string; isPrimary: boolean }[]>();

  for (const emp of activeEmployees) {
    empPrimaryRules.set(emp.id, []);
    empSecondaryRules.set(emp.id, []);
  }
  for (const asgn of data.assignments) {
    const rule = rulesByBrandProcess.get(`${asgn.brandId}::${asgn.processId}`);
    if (!rule) continue;
    const empList = ruleAssignees.get(rule.id) ?? [];
    empList.push({ employeeId: asgn.employeeId, isPrimary: asgn.isPrimary });
    ruleAssignees.set(rule.id, empList);

    if (asgn.isPrimary) {
      empPrimaryRules.get(asgn.employeeId)?.push(rule);
    } else {
      empSecondaryRules.get(asgn.employeeId)?.push(rule);
    }
  }

  // Preserve manual overrides if requested
  const manualOverrideMap = new Map<string, RosterEntry>();
  if (options?.preserveManualOverrides && options.existingRoster) {
    for (const entry of options.existingRoster.entries) {
      if (entry.isManualOverride) {
        manualOverrideMap.set(`${entry.employeeId}::${entry.date}`, entry);
      }
    }
  }

  // Initialize status grid: empId::date -> RosterEntry
  const entryGrid = new Map<string, RosterEntry>();

  for (const emp of activeEmployees) {
    const primaryRules = empPrimaryRules.get(emp.id) ?? [];
    const allEmpRules = [...primaryRules, ...(empSecondaryRules.get(emp.id) ?? [])];

    for (const dateStr of days) {
      const key = `${emp.id}::${dateStr}`;
      const manual = manualOverrideMap.get(key);
      if (manual) {
        entryGrid.set(key, { ...manual });
        continue;
      }

      const leave = getApprovedLeaveOnDate(emp.id, dateStr, approvedLeaves);
      if (leave) {
        entryGrid.set(key, {
          employeeId: emp.id,
          date: dateStr,
          status: leave.type === 'COMP_OFF' ? 'COMP_OFF' : 'PLANNED_LEAVE',
          allocatedRuleIds: [],
          shift: emp.shift,
          isManualOverride: false,
          notes: leave.reason,
        });
        continue;
      }

      // Check if it's a public holiday where ALL of employee's assigned rules are closed
      const holiday = holidaysByDate.get(dateStr);
      if (holiday && !holiday.isOptional && allEmpRules.length > 0) {
        const anyOperating = allEmpRules.some(
          (r) => getRuleDayRequirement(r, dateStr, holidaysByDate).isOperating
        );
        if (!anyOperating) {
          entryGrid.set(key, {
            employeeId: emp.id,
            date: dateStr,
            status: 'HOLIDAY_OFF',
            allocatedRuleIds: [],
            shift: emp.shift,
            isManualOverride: false,
            notes: holiday.name,
          });
          continue;
        }
      }

      entryGrid.set(key, {
        employeeId: emp.id,
        date: dateStr,
        status: 'WORKING',
        allocatedRuleIds: [],
        shift: emp.shift,
        isManualOverride: false,
      });
    }
  }

  // Track weekend offs & total offs per employee for fairness
  const weekendOffCount = new Map<string, number>();
  const lastOffDayIndex = new Map<string, number>();
  for (const emp of activeEmployees) {
    weekendOffCount.set(emp.id, 0);
    lastOffDayIndex.set(emp.id, -1);
  }

  const weekBuckets = getWeekBuckets(days);

  // For each week bucket, assign weekly offs fairly & respecting coverage constraints
  weekBuckets.forEach((weekDays, weekIdx) => {
    // Only require a weekly off in partial trailing week (days 29-31) if length >= 4 or an employee would hit >6 consecutive workdays
    const isShortTrailingWeek = weekDays.length < 4;

    // Rotate employee order every week so teammates sharing a brand rotate weekend/preferred offs fairly
    const orderedEmployees = [...activeEmployees].sort((a, b) => {
      const aRules = empPrimaryRules.get(a.id)?.length ?? 0;
      const bRules = empPrimaryRules.get(b.id)?.length ?? 0;
      // Fixed-off or single-resource constraints get evaluated appropriately,
      // while shared-team rotation shifts with weekIdx
      const aFixed = a.fixedOffDay !== null ? 0 : 1;
      const bFixed = b.fixedOffDay !== null ? 0 : 1;
      if (aFixed !== bFixed) return aFixed - bFixed;
      const aIdx = activeEmployees.indexOf(a);
      const bIdx = activeEmployees.indexOf(b);
      const rotA = (aIdx + weekIdx * 3) % activeEmployees.length;
      const rotB = (bIdx + weekIdx * 3) % activeEmployees.length;
      if (aRules === 0 && bRules > 0) return 1;
      if (bRules === 0 && aRules > 0) return -1;
      return rotA - rotB;
    });

    for (const emp of orderedEmployees) {
      const offsNeeded = isShortTrailingWeek ? 0 : emp.weeklyOffsPerWeek;
      const prevOffIdx = lastOffDayIndex.get(emp.id) ?? -1;

      // Count already scheduled offs in this week (from manual override, leave, or holiday)
      const existingWeeklyOffs = weekDays.filter((d) => {
        const st = entryGrid.get(`${emp.id}::${d}`)?.status;
        return st === 'WEEKLY_OFF';
      }).length;

      // Also check if trailing short week forces an off to avoid >6 consecutive working days
      let forceTrailingOff = false;
      if (isShortTrailingWeek && weekDays.length > 0) {
        const lastDayIdx = days.indexOf(weekDays[weekDays.length - 1]);
        if (lastDayIdx - prevOffIdx > 6) {
          // Check if there's already an off/leave in trailing days
          const anyOffInTrailing = weekDays.some((d) => {
            const st = entryGrid.get(`${emp.id}::${d}`)?.status;
            return st && st !== 'WORKING';
          });
          if (!anyOffInTrailing) forceTrailingOff = true;
        }
      }

      const targetOffs = Math.max(0, (forceTrailingOff ? 1 : offsNeeded) - existingWeeklyOffs);
      if (targetOffs <= 0) {
        // Update lastOffDayIndex for any non-working day
        for (const d of weekDays) {
          const st = entryGrid.get(`${emp.id}::${d}`)?.status;
          if (st && st !== 'WORKING') {
            lastOffDayIndex.set(emp.id, days.indexOf(d));
          }
        }
        continue;
      }

      const empPrimary = empPrimaryRules.get(emp.id) ?? [];
      const empSecondary = empSecondaryRules.get(emp.id) ?? [];

      for (let k = 0; k < targetOffs; k++) {
        // Evaluate every WORKING day in this week bucket that isn't a manual override
        const candidateScores: { dateStr: string; score: number; reason: string }[] = [];

        for (const dateStr of weekDays) {
          const entry = entryGrid.get(`${emp.id}::${dateStr}`);
          if (!entry || entry.status !== 'WORKING' || entry.isManualOverride) continue;

          let penalty = 0;
          const weekday = getWeekday(dateStr);
          let gapCount = 0;
          let understaffedCount = 0;

          for (const rule of empPrimary) {
            const req = getRuleDayRequirement(rule, dateStr, holidaysByDate);
            if (!req.isOperating) continue;

            // How many OTHER assignees (primary or secondary) are currently WORKING on dateStr?
            const assignees = ruleAssignees.get(rule.id) ?? [];
            let otherWorking = 0;
            for (const a of assignees) {
              if (a.employeeId === emp.id) continue;
              const otherEntry = entryGrid.get(`${a.employeeId}::${dateStr}`);
              if (otherEntry && otherEntry.status === 'WORKING') {
                otherWorking++;
              }
            }

            if (otherWorking === 0) {
              gapCount++;
              penalty += 10000;
            } else if (otherWorking < req.requiredStaff) {
              understaffedCount++;
              penalty += 5000 * (req.requiredStaff - otherWorking);
            }
          }

          // Also protect backup rules if a primary assignee is already off/unavailable on dateStr
          for (const rule of empSecondary) {
            const req = getRuleDayRequirement(rule, dateStr, holidaysByDate);
            if (!req.isOperating) continue;

            const assignees = ruleAssignees.get(rule.id) ?? [];
            let primaryWorking = 0;
            let otherWorking = 0;
            for (const a of assignees) {
              if (a.employeeId === emp.id) continue;
              const otherEntry = entryGrid.get(`${a.employeeId}::${dateStr}`);
              if (otherEntry && otherEntry.status === 'WORKING') {
                otherWorking++;
                if (a.isPrimary) primaryWorking++;
              }
            }

            if (primaryWorking < req.requiredStaff && otherWorking < req.requiredStaff) {
              if (otherWorking === 0) {
                gapCount++;
                penalty += 10000;
              } else {
                understaffedCount++;
                penalty += 5000 * (req.requiredStaff - otherWorking);
              }
            }
          }

          // Fixed off-day strongly preferred unless mandatory coverage collides
          if (emp.fixedOffDay !== null && weekday === emp.fixedOffDay) {
            penalty -= 450;
          }
          // Soft preference for preferredOffDay
          if (weekday === emp.preferredOffDay) {
            penalty -= 220;
          }

          // Fairness: slightly penalize weekend offs for employees who already got more weekend offs
          if (isWeekend(dateStr)) {
            penalty += (weekendOffCount.get(emp.id) ?? 0) * 35;
          }

          // Consecutive working days streak penalty
          const dayIdx = days.indexOf(dateStr);
          if (prevOffIdx >= 0 && dayIdx - prevOffIdx > 6) {
            penalty += 700;
          } else if (prevOffIdx >= 0 && dayIdx - prevOffIdx < 4) {
            // Avoid clustering two weekly offs too close together across week boundary
            penalty += 90;
          }

          const reason =
            gapCount > 0
              ? `Causes ${gapCount} brand-process coverage gap(s) — no backup assigned`
              : understaffedCount > 0
              ? `Causes understaffing on ${understaffedCount} rule(s)`
              : weekday === emp.preferredOffDay
              ? `Matches preferred off-day (${WEEKDAY_NAMES[weekday]}) with full coverage`
              : `Shifted to ${WEEKDAY_NAMES[weekday]} to preserve mandatory client coverage`;

          candidateScores.push({ dateStr, score: penalty, reason });
        }

        if (candidateScores.length > 0) {
          candidateScores.sort((a, b) => a.score - b.score);
          const best = candidateScores[0];
          const chosenEntry = entryGrid.get(`${emp.id}::${best.dateStr}`)!;
          chosenEntry.status = 'WEEKLY_OFF';
          chosenEntry.allocatedRuleIds = [];
          chosenEntry.notes = best.reason;

          if (isWeekend(best.dateStr)) {
            weekendOffCount.set(emp.id, (weekendOffCount.get(emp.id) ?? 0) + 1);
          }
          lastOffDayIndex.set(emp.id, days.indexOf(best.dateStr));
        }
      }
    }
  });

  // Allocate brand-process rules on every WORKING day
  // Step 1: Primary assignments on operating days
  for (const emp of activeEmployees) {
    const primaryRules = empPrimaryRules.get(emp.id) ?? [];
    for (const dateStr of days) {
      const entry = entryGrid.get(`${emp.id}::${dateStr}`);
      if (!entry || entry.status !== 'WORKING' || entry.isManualOverride) continue;

      const operatingIds: string[] = [];
      for (const rule of primaryRules) {
        if (getRuleDayRequirement(rule, dateStr, holidaysByDate).isOperating) {
          operatingIds.push(rule.id);
        }
      }
      entry.allocatedRuleIds = operatingIds;
    }
  }

  // Step 2: Activate secondary/backup assignments automatically ONLY when a rule is understaffed on dateStr
  for (const dateStr of days) {
    for (const rule of data.rules) {
      const req = getRuleDayRequirement(rule, dateStr, holidaysByDate);
      if (!req.isOperating) continue;

      let workingCount = 0;
      for (const emp of activeEmployees) {
        const entry = entryGrid.get(`${emp.id}::${dateStr}`);
        if (entry?.status === 'WORKING' && entry.allocatedRuleIds.includes(rule.id)) {
          workingCount++;
        }
      }

      if (workingCount < req.requiredStaff) {
        const secondaryAssignees = (ruleAssignees.get(rule.id) ?? []).filter((a) => !a.isPrimary);
        for (const sec of secondaryAssignees) {
          if (workingCount >= req.requiredStaff) break;
          const entry = entryGrid.get(`${sec.employeeId}::${dateStr}`);
          if (!entry || entry.status !== 'WORKING' || entry.isManualOverride) continue;
          if (!entry.allocatedRuleIds.includes(rule.id)) {
            entry.allocatedRuleIds.push(rule.id);
            entry.notes = entry.notes
              ? `${entry.notes}; Auto-activated backup coverage`
              : 'Auto-activated backup coverage';
            workingCount++;
          }
        }
      }
    }
  }

  // Ensure rulesById is referenced cleanly (clean up unused warning if any)
  void rulesById;

  const entries = Array.from(entryGrid.values()).sort((a, b) =>
    a.date === b.date ? a.employeeId.localeCompare(b.employeeId) : a.date.localeCompare(b.date)
  );

  const validation = validateRoster(data, monthKey, entries);

  return {
    id: `roster-${monthKey}`,
    monthKey,
    generatedAt: new Date().toISOString(),
    status: options?.existingRoster?.status ?? 'DRAFT',
    entries,
    conflicts: validation.conflicts,
    coverage: validation.coverage,
    metrics: validation.metrics,
  };
}

export function getBackupRecommendations(
  data: WorkspaceData,
  entries: RosterEntry[],
  dateStr: string,
  rule: BrandProcessRule,
  excludeEmployeeIds: Set<string> = new Set()
): BackupRecommendation[] {
  const brand = data.brands.find((b) => b.id === rule.brandId);
  const podsById = new Map(data.pods.map((p) => [p.id, p]));
  const entryMap = new Map(entries.map((e) => [`${e.employeeId}::${e.date}`, e]));
  const rulesById = new Map(data.rules.map((r) => [r.id, r]));

  const candidates: BackupRecommendation[] = [];

  for (const emp of data.employees) {
    if (!emp.isActive || excludeEmployeeIds.has(emp.id)) continue;
    const entry = entryMap.get(`${emp.id}::${dateStr}`);
    if (!entry || entry.status !== 'WORKING') continue;
    if (entry.allocatedRuleIds.includes(rule.id)) continue;

    // Distinct brands currently covered today
    const currentBrands = new Set(
      entry.allocatedRuleIds.map((rid) => rulesById.get(rid)?.brandId).filter(Boolean)
    );
    const currentLoad = currentBrands.size;

    const samePod = brand ? emp.podId === brand.podId : false;
    const hasSkill = emp.skills.includes(rule.processId);
    const shiftCompatible = areShiftsCompatible(emp.shift, rule.shiftRequired);

    if (!hasSkill && emp.role !== 'POD_LEAD') continue;

    let score = 0;
    if (samePod) score += 40;
    if (hasSkill) score += 35;
    if (shiftCompatible) score += 20;
    if (currentLoad === 0) score += 30;
    else if (currentLoad < emp.maxDailyBrands) score += 15;
    else score -= 25;
    if (emp.role === 'POD_LEAD' || emp.role === 'SENIOR_EXEC') score += 10;

    const reasons: string[] = [];
    if (samePod) reasons.push('Same pod');
    if (hasSkill) reasons.push('Process-skilled');
    if (currentLoad === 0) reasons.push('Float / zero brand load today');
    else if (currentLoad < emp.maxDailyBrands) reasons.push(`Capacity available (${currentLoad}/${emp.maxDailyBrands} brands)`);
    else reasons.push(`At capacity (${currentLoad}/${emp.maxDailyBrands} brands)`);

    candidates.push({
      employeeId: emp.id,
      employeeName: emp.name,
      podId: emp.podId,
      podName: podsById.get(emp.podId)?.name ?? emp.podId,
      samePod,
      hasSkill,
      currentLoad,
      shift: emp.shift,
      shiftCompatible,
      score,
      reason: reasons.join(' · '),
    });
  }

  return candidates.sort((a, b) => b.score - a.score).slice(0, 4);
}

export function validateRoster(
  data: WorkspaceData,
  monthKey: string,
  entries: RosterEntry[]
): {
  conflicts: RosterConflict[];
  coverage: DailyRuleCoverage[];
  metrics: RosterMetrics;
} {
  const days = getDaysInMonth(monthKey);
  const holidaysByDate = new Map(data.holidays.map((h) => [h.date, h]));
  const approvedLeaves = data.leaves.filter((l) => l.status === 'APPROVED');
  const brandsById = new Map(data.brands.map((b) => [b.id, b]));
  const processesById = new Map(data.processes.map((p) => [p.id, p]));
  const rulesById = new Map(data.rules.map((r) => [r.id, r]));
  const employeesById = new Map(data.employees.map((e) => [e.id, e]));

  const entryMap = new Map<string, RosterEntry>();
  for (const entry of entries) {
    entryMap.set(`${entry.employeeId}::${entry.date}`, entry);
  }

  // Rule -> assigned employeeIds
  const ruleAssigneesMap = new Map<string, string[]>();
  for (const asgn of data.assignments) {
    const rule = data.rules.find(
      (r) => r.brandId === asgn.brandId && r.processId === asgn.processId
    );
    if (!rule) continue;
    const list = ruleAssigneesMap.get(rule.id) ?? [];
    if (!list.includes(asgn.employeeId)) list.push(asgn.employeeId);
    ruleAssigneesMap.set(rule.id, list);
  }

  const coverage: DailyRuleCoverage[] = [];
  const conflicts: RosterConflict[] = [];
  let conflictCounter = 1;
  const nextConflictId = () => `conf-${conflictCounter++}`;

  // Track which off-employees caused gaps across multiple brands on a given date
  const offImpactsByEmpDate = new Map<
    string,
    { employeeId: string; date: string; status: string; brandIds: Set<string>; ruleIds: string[] }
  >();

  let totalOperatingSlots = 0;
  let coveredSlots = 0;
  let understaffedSlots = 0;
  let gapSlots = 0;

  for (const dateStr of days) {
    for (const rule of data.rules) {
      const req = getRuleDayRequirement(rule, dateStr, holidaysByDate);
      const assignedIds = ruleAssigneesMap.get(rule.id) ?? [];

      const workingIds: string[] = [];
      for (const emp of data.employees) {
        if (!emp.isActive) continue;
        const entry = entryMap.get(`${emp.id}::${dateStr}`);
        if (entry?.status === 'WORKING' && entry.allocatedRuleIds.includes(rule.id)) {
          workingIds.push(emp.id);
        }
      }

      let status: DailyRuleCoverage['status'] = 'CLOSED';
      if (req.isOperating) {
        totalOperatingSlots++;
        if (workingIds.length >= req.requiredStaff) {
          status = 'COVERED';
          coveredSlots++;
        } else if (workingIds.length === 0) {
          status = 'GAP';
          gapSlots++;
        } else {
          status = 'UNDERSTAFFED';
          understaffedSlots++;
        }
      }

      coverage.push({
        date: dateStr,
        ruleId: rule.id,
        brandId: rule.brandId,
        processId: rule.processId,
        isOperating: req.isOperating,
        isHoliday: req.isHoliday,
        requiredStaff: req.requiredStaff,
        actualStaff: workingIds.length,
        assignedEmployeeIds: assignedIds,
        workingEmployeeIds: workingIds,
        status,
      });

      if (req.isOperating && workingIds.length < req.requiredStaff) {
        const brand = brandsById.get(rule.brandId);
        const proc = processesById.get(rule.processId);

        // Identify absent assignees
        const absentAssignees: { emp: Employee; status: string }[] = [];
        for (const empId of assignedIds) {
          const emp = employeesById.get(empId);
          if (!emp) continue;
          const entry = entryMap.get(`${empId}::${dateStr}`);
          if (!entry || entry.status !== 'WORKING') {
            absentAssignees.push({ emp, status: entry?.status ?? 'UNAVAILABLE' });
            const key = `${empId}::${dateStr}`;
            const cur = offImpactsByEmpDate.get(key) ?? {
              employeeId: empId,
              date: dateStr,
              status: entry?.status ?? 'UNAVAILABLE',
              brandIds: new Set<string>(),
              ruleIds: [],
            };
            cur.brandIds.add(rule.brandId);
            cur.ruleIds.push(rule.id);
            offImpactsByEmpDate.set(key, cur);
          }
        }

        const hasLeaveCause = absentAssignees.some(
          (a) => a.status === 'PLANNED_LEAVE' || a.status === 'COMP_OFF'
        );

        const conflictType =
          workingIds.length === 0
            ? hasLeaveCause
              ? 'LEAVE_COVERAGE_CONFLICT'
              : 'COVERAGE_GAP'
            : 'INSUFFICIENT_STAFFING';

        const absentSummary =
          absentAssignees.length > 0
            ? ` Absent assignees: ${absentAssignees
                .map((a) => `${a.emp.name} (${a.status.replace('_', ' ')})`)
                .join(', ')}.`
            : ' No primary employees assigned.';

        const recommendations = getBackupRecommendations(
          data,
          entries,
          dateStr,
          rule,
          new Set(workingIds)
        );

        conflicts.push({
          id: nextConflictId(),
          date: dateStr,
          severity: 'CRITICAL',
          type: conflictType,
          title:
            workingIds.length === 0
              ? `No coverage for ${brand?.name ?? rule.brandId} (${proc?.code ?? rule.processId})`
              : `Understaffed: ${brand?.name ?? rule.brandId} (${proc?.code ?? rule.processId}) ${workingIds.length}/${req.requiredStaff}`,
          description: `Requires ${req.requiredStaff} staff on ${dateStr}, currently ${workingIds.length} working.${absentSummary}`,
          brandId: rule.brandId,
          processId: rule.processId,
          ruleId: rule.id,
          requiredStaff: req.requiredStaff,
          actualStaff: workingIds.length,
          recommendations,
        });
      }
    }

    // Check multi-brand cascades on dateStr
    for (const impact of offImpactsByEmpDate.values()) {
      if (impact.date !== dateStr) continue;
      if (impact.brandIds.size >= 2) {
        const emp = employeesById.get(impact.employeeId);
        const brandNames = Array.from(impact.brandIds).map(
          (bid) => brandsById.get(bid)?.name ?? bid
        );
        conflicts.push({
          id: nextConflictId(),
          date: dateStr,
          severity: 'CRITICAL',
          type: 'MULTI_BRAND_CASCADE',
          title: `Multi-brand cascade: ${emp?.name ?? impact.employeeId} (${impact.brandIds.size} brands impacted)`,
          description: `${emp?.name ?? impact.employeeId} is ${impact.status.replace('_', ' ')} on ${dateStr}, leaving ${brandNames.join(' & ')} without full coverage.`,
          employeeId: impact.employeeId,
          brandIds: Array.from(impact.brandIds),
          recommendations: [],
        });
      }
    }
    offImpactsByEmpDate.clear();
  }

  // Employee-level checks: overlapping load, incompatible shifts, consecutive work streaks, fixed off violations, preference match
  let totalWeeklyOffs = 0;
  let preferredWeeklyOffs = 0;
  const activeEmployees = data.employees.filter((e) => e.isActive);
  const weekendOffCounts: number[] = [];

  for (const emp of activeEmployees) {
    let consecutiveWorkDays = 0;
    let empWeekendOffs = 0;

    for (const dateStr of days) {
      const entry = entryMap.get(`${emp.id}::${dateStr}`);
      if (!entry) continue;

      if (entry.status === 'WEEKLY_OFF') {
        totalWeeklyOffs++;
        if (getWeekday(dateStr) === emp.preferredOffDay) {
          preferredWeeklyOffs++;
        } else {
          // Soft preference overridden (INFO)
          conflicts.push({
            id: nextConflictId(),
            date: dateStr,
            severity: 'INFO',
            type: 'PREFERENCE_VIOLATION',
            title: `Preferred off-day shifted for ${emp.name}`,
            description: `Assigned ${WEEKDAY_NAMES[getWeekday(dateStr)]} off instead of preferred ${WEEKDAY_NAMES[emp.preferredOffDay]} due to mandatory client coverage.`,
            employeeId: emp.id,
            recommendations: [],
          });
        }
        if (isWeekend(dateStr)) empWeekendOffs++;
        consecutiveWorkDays = 0;
      } else if (entry.status !== 'WORKING') {
        consecutiveWorkDays = 0;
      } else {
        consecutiveWorkDays++;
        if (consecutiveWorkDays === 7) {
          conflicts.push({
            id: nextConflictId(),
            date: dateStr,
            severity: 'WARNING',
            type: 'WEEKLY_OFF_CONFLICT',
            title: `7+ consecutive workdays for ${emp.name}`,
            description: `${emp.name} is scheduled for 7 consecutive working days ending ${dateStr} without a weekly off.`,
            employeeId: emp.id,
            recommendations: [],
          });
        }

        // Fixed off-day override check
        if (emp.fixedOffDay !== null && getWeekday(dateStr) === emp.fixedOffDay) {
          conflicts.push({
            id: nextConflictId(),
            date: dateStr,
            severity: 'WARNING',
            type: 'WEEKLY_OFF_CONFLICT',
            title: `Fixed off-day (${WEEKDAY_NAMES[emp.fixedOffDay]}) scheduled for ${emp.name}`,
            description: `${emp.name} has fixed off on ${WEEKDAY_NAMES[emp.fixedOffDay]} but is scheduled WORKING on ${dateStr}.`,
            employeeId: emp.id,
            recommendations: [],
          });
        }

        // Approved leave overridden manually
        const leave = getApprovedLeaveOnDate(emp.id, dateStr, approvedLeaves);
        if (leave) {
          conflicts.push({
            id: nextConflictId(),
            date: dateStr,
            severity: 'CRITICAL',
            type: 'LEAVE_COVERAGE_CONFLICT',
            title: `${emp.name} scheduled while on approved ${leave.type.replace('_', ' ')}`,
            description: `${emp.name} has approved leave (${leave.startDate} to ${leave.endDate}) but is marked WORKING on ${dateStr}.`,
            employeeId: emp.id,
            recommendations: [],
          });
        }

        // Daily brand overload check
        const allocatedRules = entry.allocatedRuleIds
          .map((rid) => rulesById.get(rid))
          .filter((r): r is BrandProcessRule => Boolean(r));
        const distinctBrands = new Set(allocatedRules.map((r) => r.brandId));
        if (distinctBrands.size > emp.maxDailyBrands) {
          conflicts.push({
            id: nextConflictId(),
            date: dateStr,
            severity: 'WARNING',
            type: 'OVERLAPPING_RESPONSIBILITY',
            title: `Workload overlap: ${emp.name} covering ${distinctBrands.size} brands`,
            description: `${emp.name} is allocated to ${distinctBrands.size} brands on ${dateStr} (max recommended: ${emp.maxDailyBrands}).`,
            employeeId: emp.id,
            brandIds: Array.from(distinctBrands),
            recommendations: [],
          });
        }

        // Shift compatibility check
        const incompatibleRule = allocatedRules.find(
          (r) => !areShiftsCompatible(entry.shift, r.shiftRequired)
        );
        if (incompatibleRule) {
          const brand = brandsById.get(incompatibleRule.brandId);
          conflicts.push({
            id: nextConflictId(),
            date: dateStr,
            severity: 'WARNING',
            type: 'INCOMPATIBLE_SHIFT',
            title: `Shift mismatch for ${emp.name} on ${brand?.name ?? incompatibleRule.brandId}`,
            description: `${emp.name} works ${entry.shift} shift, but ${brand?.name} requires ${incompatibleRule.shiftRequired} shift on ${dateStr}.`,
            employeeId: emp.id,
            brandId: incompatibleRule.brandId,
            ruleId: incompatibleRule.id,
            recommendations: [],
          });
        }
      }
    }

    weekendOffCounts.push(empWeekendOffs);
  }

  // Sort conflicts by severity (CRITICAL -> WARNING -> INFO), then date
  const severityRank: Record<ConflictSeverity, number> = {
    CRITICAL: 0,
    WARNING: 1,
    INFO: 2,
  };
  conflicts.sort((a, b) => {
    const sr = severityRank[a.severity] - severityRank[b.severity];
    if (sr !== 0) return sr;
    return a.date.localeCompare(b.date);
  });

  // Fairness score: 100 - scaled std deviation of weekend offs across employees
  const avgWeekend =
    weekendOffCounts.length > 0
      ? weekendOffCounts.reduce((s, v) => s + v, 0) / weekendOffCounts.length
      : 0;
  const variance =
    weekendOffCounts.length > 0
      ? weekendOffCounts.reduce((s, v) => s + (v - avgWeekend) ** 2, 0) / weekendOffCounts.length
      : 0;
  const stdDev = Math.sqrt(variance);
  const fairnessScore = Math.max(0, Math.min(100, Math.round(100 - stdDev * 18)));

  const coverageRate =
    totalOperatingSlots > 0 ? Math.round((coveredSlots / totalOperatingSlots) * 1000) / 10 : 100;
  const preferenceMatchRate =
    totalWeeklyOffs > 0 ? Math.round((preferredWeeklyOffs / totalWeeklyOffs) * 1000) / 10 : 100;

  return {
    conflicts,
    coverage,
    metrics: {
      totalOperatingSlots,
      coveredSlots,
      understaffedSlots,
      gapSlots,
      coverageRate,
      criticalCount: conflicts.filter((c) => c.severity === 'CRITICAL').length,
      warningCount: conflicts.filter((c) => c.severity === 'WARNING').length,
      infoCount: conflicts.filter((c) => c.severity === 'INFO').length,
      preferenceMatchRate,
      fairnessScore,
      avgWeeklyOffsPerEmployee:
        activeEmployees.length > 0
          ? Math.round((totalWeeklyOffs / activeEmployees.length) * 10) / 10
          : 0,
    },
  };
}

export function applyLeaveToRoster(
  data: WorkspaceData,
  roster: MonthlyRoster,
  leave: LeaveRequest
): MonthlyRoster {
  const days = getDaysInMonth(roster.monthKey);
  const newEntries = roster.entries.map((e) => {
    if (
      e.employeeId === leave.employeeId &&
      leave.status === 'APPROVED' &&
      isDateInRange(e.date, leave.startDate, leave.endDate)
    ) {
      return {
        ...e,
        status: (leave.type === 'COMP_OFF' ? 'COMP_OFF' : 'PLANNED_LEAVE') as RosterEntry['status'],
        allocatedRuleIds: [],
        isManualOverride: true,
        notes: leave.reason || `Approved ${leave.type.replace('_', ' ')}`,
      };
    }
    return { ...e };
  });

  // Also ensure days in range exist if missing
  for (const d of days) {
    if (
      leave.status === 'APPROVED' &&
      isDateInRange(d, leave.startDate, leave.endDate) &&
      !newEntries.some((e) => e.employeeId === leave.employeeId && e.date === d)
    ) {
      const emp = data.employees.find((x) => x.id === leave.employeeId);
      newEntries.push({
        employeeId: leave.employeeId,
        date: d,
        status: leave.type === 'COMP_OFF' ? 'COMP_OFF' : 'PLANNED_LEAVE',
        allocatedRuleIds: [],
        shift: emp?.shift ?? 'DAY',
        isManualOverride: true,
        notes: leave.reason,
      });
    }
  }

  const validation = validateRoster(data, roster.monthKey, newEntries);
  return {
    ...roster,
    entries: newEntries,
    conflicts: validation.conflicts,
    coverage: validation.coverage,
    metrics: validation.metrics,
  };
}

export function assignBackupOnDate(
  data: WorkspaceData,
  roster: MonthlyRoster,
  dateStr: string,
  ruleId: string,
  backupEmployeeId: string
): MonthlyRoster {
  const newEntries = roster.entries.map((e) => {
    if (e.employeeId === backupEmployeeId && e.date === dateStr) {
      const nextRules = e.allocatedRuleIds.includes(ruleId)
        ? e.allocatedRuleIds
        : [...e.allocatedRuleIds, ruleId];
      return {
        ...e,
        status: 'WORKING' as const,
        allocatedRuleIds: nextRules,
        isManualOverride: true,
        notes: e.notes
          ? `${e.notes}; Backup assigned for ${ruleId}`
          : `Backup assigned for ${ruleId}`,
      };
    }
    return { ...e };
  });

  const validation = validateRoster(data, roster.monthKey, newEntries);
  return {
    ...roster,
    entries: newEntries,
    conflicts: validation.conflicts,
    coverage: validation.coverage,
    metrics: validation.metrics,
  };
}

export function simulateLeaveImpact(
  data: WorkspaceData,
  roster: MonthlyRoster,
  leave: LeaveRequest
): {
  beforeMetrics: RosterMetrics;
  afterMetrics: RosterMetrics;
  newCriticalConflicts: RosterConflict[];
  affectedBrandNames: string[];
  canMaintainCoverage: boolean;
} {
  const updatedData: WorkspaceData = {
    ...data,
    leaves: [...data.leaves.filter((l) => l.id !== leave.id), leave],
  };
  const simulatedRoster = applyLeaveToRoster(updatedData, roster, leave);
  const existingKeys = new Set(
    roster.conflicts.map((c) => `${c.date}::${c.type}::${c.ruleId ?? c.employeeId ?? ''}`)
  );
  const newCriticalConflicts = simulatedRoster.conflicts.filter(
    (c) =>
      c.severity === 'CRITICAL' &&
      !existingKeys.has(`${c.date}::${c.type}::${c.ruleId ?? c.employeeId ?? ''}`)
  );

  const brandsById = new Map(data.brands.map((b) => [b.id, b.name]));
  const affectedBrandIds = new Set<string>();
  for (const c of newCriticalConflicts) {
    if (c.brandId) affectedBrandIds.add(c.brandId);
    for (const bid of c.brandIds ?? []) affectedBrandIds.add(bid);
  }

  return {
    beforeMetrics: roster.metrics,
    afterMetrics: simulatedRoster.metrics,
    newCriticalConflicts,
    affectedBrandNames: Array.from(affectedBrandIds).map((id) => brandsById.get(id) ?? id),
    canMaintainCoverage: newCriticalConflicts.length === 0,
  };
}

export function getMonthDayLabel(dateStr: string): string {
  return `${getDayOfMonth(dateStr)} ${WEEKDAY_NAMES[getWeekday(dateStr)]}`;
}
