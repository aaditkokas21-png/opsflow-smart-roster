import { describe, expect, it } from 'vitest';
import {
  applyLeaveToRoster,
  assignBackupOnDate,
  generateMonthlyRoster,
  simulateLeaveImpact,
  validateRoster,
} from '../scheduler';
import { createSeedData } from '../seed-data';
import type { LeaveRequest } from '../types';

describe('Smart Roster Scheduling & Conflict Engine', () => {
  it('seed dataset satisfies staffing patterns (34 employees, 80% single-resource brands)', () => {
    const data = createSeedData('2026-12');
    expect(data.employees.length).toBeGreaterThanOrEqual(30);
    expect(data.pods).toHaveLength(4);
    expect(data.brands).toHaveLength(20);

    let singleResourceBrands = 0;
    let multiResourceBrands = 0;
    for (const brand of data.brands) {
      const uniqueEmps = new Set(
        data.assignments.filter((a) => a.brandId === brand.id).map((a) => a.employeeId)
      );
      if (uniqueEmps.size === 1) singleResourceBrands++;
      else if (uniqueEmps.size >= 2) multiResourceBrands++;
    }

    expect(singleResourceBrands).toBe(16);
    expect(multiResourceBrands).toBe(4);
  });

  it('generates full monthly roster and flags single-resource leave gap with backup recommendations', () => {
    const data = createSeedData('2026-12');
    const roster = generateMonthlyRoster(data, '2026-12');

    expect(roster.monthKey).toBe('2026-12');
    expect(roster.entries).toHaveLength(34 * 31);

    // DewDrop Rituals (brand-03) sole employee emp-06 has approved leave 2026-12-10..11
    const dewDropLeaveConflict = roster.conflicts.find(
      (c) =>
        c.date === '2026-12-10' &&
        c.brandId === 'brand-03' &&
        c.type === 'LEAVE_COVERAGE_CONFLICT'
    );
    expect(dewDropLeaveConflict).toBeDefined();
    expect(dewDropLeaveConflict!.recommendations.length).toBeGreaterThan(0);

    // Assign top recommended backup for rule-03-cs on 2026-12-10
    const topBackup = dewDropLeaveConflict!.recommendations[0];
    const updatedRoster = assignBackupOnDate(
      data,
      roster,
      '2026-12-10',
      'rule-03-cs',
      topBackup.employeeId
    );

    const remainingCsGap = updatedRoster.conflicts.find(
      (c) => c.date === '2026-12-10' && c.ruleId === 'rule-03-cs'
    );
    expect(remainingCsGap).toBeUndefined();
  });

  it('multi-employee brand StrideX maintains CS coverage when 1 of 3 employees takes comp-off', () => {
    const data = createSeedData('2026-12');
    const roster = generateMonthlyRoster(data, '2026-12');

    const stridexCsCov16 = roster.coverage.find(
      (cov) => cov.date === '2026-12-16' && cov.ruleId === 'rule-18-cs'
    );
    expect(stridexCsCov16).toBeDefined();
    expect(stridexCsCov16!.status).toBe('COVERED');
    expect(stridexCsCov16!.actualStaff).toBeGreaterThanOrEqual(2);
  });

  it('multi-brand employee leave triggers MULTI_BRAND_CASCADE across all impacted brands', () => {
    const data = createSeedData('2026-12');
    const roster = generateMonthlyRoster(data, '2026-12');

    const newLeave: LeaveRequest = {
      id: 'leave-sim',
      employeeId: 'emp-05',
      startDate: '2026-12-09',
      endDate: '2026-12-09',
      type: 'EMERGENCY_LEAVE',
      status: 'APPROVED',
      reason: 'Medical emergency',
    };

    const impact = simulateLeaveImpact(data, roster, newLeave);
    expect(impact.canMaintainCoverage).toBe(false);
    expect(impact.affectedBrandNames).toContain('GlowCraft Skincare');
    expect(impact.affectedBrandNames).toContain('VelvetHair Co.');

    const updated = applyLeaveToRoster(
      { ...data, leaves: [...data.leaves, newLeave] },
      roster,
      newLeave
    );
    const cascade = updated.conflicts.find(
      (c) => c.date === '2026-12-09' && c.type === 'MULTI_BRAND_CASCADE'
    );
    expect(cascade).toBeDefined();
  });

  it('prioritizes mandatory client coverage over preferred weekly-off day when teammates cover another day', () => {
    const data = createSeedData('2026-12');
    for (const id of ['emp-15', 'emp-16', 'emp-17']) {
      data.employees.find((e) => e.id === id)!.preferredOffDay = 0;
    }
    const roster = generateMonthlyRoster(data, '2026-12');

    const sundays = ['2026-12-06', '2026-12-13', '2026-12-20', '2026-12-27'];
    for (const sun of sundays) {
      const cov = roster.coverage.find((c) => c.date === sun && c.ruleId === 'rule-18-cs');
      expect(cov?.status).toBe('COVERED');
    }
  });

  it('detects incompatible shift conflict during validation', () => {
    const data = createSeedData('2026-12');
    const targetRule = data.rules.find((r) => r.id === 'rule-01-cs')!;
    targetRule.shiftRequired = 'NIGHT';

    const roster = generateMonthlyRoster(data, '2026-12');
    const validated = validateRoster(data, '2026-12', roster.entries);

    const shiftConflict = validated.conflicts.find(
      (c) => c.type === 'INCOMPATIBLE_SHIFT' && c.employeeId === 'emp-05'
    );
    expect(shiftConflict).toBeDefined();
  });

  it('staggers weekly offs across primary and backup teammates on LuxeAura Beauty with zero gaps', () => {
    const data = createSeedData('2026-12');
    const roster = generateMonthlyRoster(data, '2026-12');

    const luxeGaps = roster.coverage.filter(
      (c) => c.brandId === 'brand-17' && (c.status === 'GAP' || c.status === 'UNDERSTAFFED')
    );
    expect(luxeGaps).toHaveLength(0);
  });
});
