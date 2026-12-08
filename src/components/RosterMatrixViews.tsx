'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  Layers,
  Search,
  User,
  Users,
} from 'lucide-react';
import {
  getDayOfMonth,
  getDaysInMonth,
  getWeekday,
  isWeekend,
  WEEKDAY_NAMES,
} from '@/lib/date-utils';
import type {
  DailyRuleCoverage,
  DayEntryStatus,
  Employee,
  MonthlyRoster,
  RosterEntry,
  WorkspaceData,
} from '@/lib/types';

export type RosterViewMode = 'company' | 'pod' | 'brand' | 'process' | 'employee';

interface RosterMatrixViewsProps {
  data: WorkspaceData;
  roster: MonthlyRoster;
  viewMode: RosterViewMode;
  onViewModeChange: (mode: RosterViewMode) => void;
  selectedEmployeeId: string;
  onSelectEmployeeId: (id: string) => void;
  onEditCell: (employee: Employee, dateStr: string, entry: RosterEntry) => void;
  onJumpToConflicts: () => void;
}

const STATUS_BADGE: Record<DayEntryStatus, { short: string; label: string; cls: string }> = {
  WORKING: {
    short: 'W',
    label: 'Working',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100',
  },
  WEEKLY_OFF: {
    short: 'WO',
    label: 'Weekly Off',
    cls: 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200',
  },
  PLANNED_LEAVE: {
    short: 'PL',
    label: 'Planned Leave',
    cls: 'bg-rose-100 text-rose-800 border-rose-300 hover:bg-rose-200',
  },
  COMP_OFF: {
    short: 'CO',
    label: 'Comp-Off',
    cls: 'bg-amber-100 text-amber-800 border-amber-300 hover:bg-amber-200',
  },
  HOLIDAY_OFF: {
    short: 'PH',
    label: 'Public Holiday',
    cls: 'bg-indigo-100 text-indigo-800 border-indigo-200 hover:bg-indigo-200',
  },
};

export function RosterMatrixViews({
  data,
  roster,
  viewMode,
  onViewModeChange,
  selectedEmployeeId,
  onSelectEmployeeId,
  onEditCell,
  onJumpToConflicts,
}: RosterMatrixViewsProps) {
  const [podFilter, setPodFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [conflictsOnly, setConflictsOnly] = useState<boolean>(false);

  const days = useMemo(() => getDaysInMonth(roster.monthKey), [roster.monthKey]);
  const holidaysByDate = useMemo(
    () => new Map(data.holidays.map((h) => [h.date, h])),
    [data.holidays]
  );
  const podsById = useMemo(() => new Map(data.pods.map((p) => [p.id, p])), [data.pods]);
  const brandsById = useMemo(() => new Map(data.brands.map((b) => [b.id, b])), [data.brands]);
  const procsById = useMemo(() => new Map(data.processes.map((p) => [p.id, p])), [data.processes]);
  const rulesById = useMemo(() => new Map(data.rules.map((r) => [r.id, r])), [data.rules]);
  const employeesById = useMemo(
    () => new Map(data.employees.map((e) => [e.id, e])),
    [data.employees]
  );

  const entryMap = useMemo(() => {
    const map = new Map<string, RosterEntry>();
    for (const e of roster.entries) {
      map.set(`${e.employeeId}::${e.date}`, e);
    }
    return map;
  }, [roster.entries]);

  const coverageMap = useMemo(() => {
    const map = new Map<string, DailyRuleCoverage>();
    for (const c of roster.coverage) {
      map.set(`${c.ruleId}::${c.date}`, c);
    }
    return map;
  }, [roster.coverage]);

  const criticalEmpDateSet = useMemo(() => {
    const set = new Set<string>();
    for (const c of roster.conflicts) {
      if (c.severity === 'CRITICAL' && c.employeeId) {
        set.add(`${c.employeeId}::${c.date}`);
      }
    }
    return set;
  }, [roster.conflicts]);

  const criticalEmpSet = useMemo(() => {
    const set = new Set<string>();
    for (const c of roster.conflicts) {
      if (c.severity === 'CRITICAL' && c.employeeId) set.add(c.employeeId);
    }
    return set;
  }, [roster.conflicts]);

  const activeEmployees = useMemo(() => {
    return data.employees.filter((emp) => {
      if (!emp.isActive) return false;
      if (podFilter !== 'ALL' && emp.podId !== podFilter) return false;
      if (conflictsOnly && !criticalEmpSet.has(emp.id)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!emp.name.toLowerCase().includes(q) && !emp.email.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [data.employees, podFilter, conflictsOnly, criticalEmpSet, searchQuery]);

  const tabs: { id: RosterViewMode; label: string; icon: React.ReactNode }[] = [
    { id: 'company', label: 'Company-Wide', icon: <Users className="h-4 w-4" /> },
    { id: 'pod', label: 'Pod-Wise', icon: <Layers className="h-4 w-4" /> },
    { id: 'brand', label: 'Brand-Wise', icon: <Building2 className="h-4 w-4" /> },
    { id: 'process', label: 'Process-Wise', icon: <Calendar className="h-4 w-4" /> },
    { id: 'employee', label: 'Employee-Wise', icon: <User className="h-4 w-4" /> },
  ];

  const renderEmployeeMatrix = (employeesList: Employee[], title?: string, matrixKey?: string) => (
    <div
      key={matrixKey}
      className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs"
    >
      {title && (
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-800">
          {title}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50">
              <th className="sticky left-0 z-20 min-w-[200px] border-r border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-700">
                Employee ({employeesList.length})
              </th>
              {days.map((d) => {
                const wd = getWeekday(d);
                const weekend = isWeekend(d);
                const hol = holidaysByDate.get(d);
                return (
                  <th
                    key={d}
                    title={hol ? `${d} — Holiday: ${hol.name}` : d}
                    className={`min-w-[38px] px-1 py-1.5 text-center font-semibold ${
                      hol
                        ? 'bg-indigo-50 text-indigo-800'
                        : weekend
                        ? 'bg-slate-100/80 text-slate-600'
                        : 'text-slate-600'
                    }`}
                  >
                    <div className="text-[11px]">{getDayOfMonth(d)}</div>
                    <div className="text-[9px] font-normal uppercase">{WEEKDAY_NAMES[wd]}</div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {employeesList.map((emp) => {
              const pod = podsById.get(emp.podId);
              return (
                <tr key={emp.id} className="hover:bg-slate-50/60">
                  <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectEmployeeId(emp.id);
                          onViewModeChange('employee');
                        }}
                        className="truncate text-left font-semibold text-slate-900 hover:text-blue-600 cursor-pointer"
                      >
                        {emp.name}
                      </button>
                      <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-600">
                        {emp.shift}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-500">
                      <span className="truncate">{pod?.name.split('—')[0]}</span>
                      {emp.role === 'POD_LEAD' && (
                        <span className="rounded bg-violet-100 px-1 text-[9px] font-bold text-violet-700">
                          LEAD
                        </span>
                      )}
                    </div>
                  </td>

                  {days.map((d) => {
                    const entry = entryMap.get(`${emp.id}::${d}`) ?? {
                      employeeId: emp.id,
                      date: d,
                      status: 'WORKING' as const,
                      allocatedRuleIds: [],
                      shift: emp.shift,
                      isManualOverride: false,
                    };
                    const badge = STATUS_BADGE[entry.status];
                    const hasCrit = criticalEmpDateSet.has(`${emp.id}::${d}`);
                    const hol = holidaysByDate.get(d);

                    return (
                      <td
                        key={d}
                        className={`p-0.5 text-center ${
                          hol ? 'bg-indigo-50/40' : isWeekend(d) ? 'bg-slate-50/70' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onEditCell(emp, d, entry)}
                          title={`${emp.name} · ${d} · ${badge.label}${
                            entry.allocatedRuleIds.length > 0
                              ? ` (${entry.allocatedRuleIds.length} processes)`
                              : ''
                          }${entry.notes ? ` — ${entry.notes}` : ''}`}
                          className={`relative mx-auto flex h-7 w-8 items-center justify-center rounded border text-[10px] font-bold transition cursor-pointer ${
                            badge.cls
                          } ${hasCrit ? 'ring-2 ring-rose-500 ring-offset-1' : ''}`}
                        >
                          {badge.short}
                          {entry.isManualOverride && (
                            <span
                              className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-blue-600"
                              title="Manual override"
                            />
                          )}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  const renderBrandView = () => {
    const filteredBrands = data.brands.filter((b) => {
      if (podFilter !== 'ALL' && b.podId !== podFilter) return false;
      if (searchQuery.trim() && !b.name.toLowerCase().includes(searchQuery.toLowerCase())) {
        return false;
      }
      if (conflictsOnly) {
        const hasGap = roster.coverage.some(
          (cov) => cov.brandId === b.id && (cov.status === 'GAP' || cov.status === 'UNDERSTAFFED')
        );
        if (!hasGap) return false;
      }
      return true;
    });

    return (
      <div className="space-y-4">
        {filteredBrands.map((brand) => {
          const brandRules = data.rules.filter((r) => r.brandId === brand.id);
          const brandAssignments = data.assignments.filter((a) => a.brandId === brand.id);
          const uniqueEmpIds = Array.from(new Set(brandAssignments.map((a) => a.employeeId)));
          const isSingleResource = uniqueEmpIds.length <= 1;

          const brandSlots = roster.coverage.filter(
            (c) => c.brandId === brand.id && c.isOperating
          );
          const coveredSlots = brandSlots.filter((c) => c.status === 'COVERED').length;
          const brandPct =
            brandSlots.length > 0 ? Math.round((coveredSlots / brandSlots.length) * 100) : 100;
          const gapCount = brandSlots.filter(
            (c) => c.status === 'GAP' || c.status === 'UNDERSTAFFED'
          ).length;

          return (
            <div
              key={brand.id}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{brand.name}</h3>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        isSingleResource
                          ? 'bg-slate-200 text-slate-700'
                          : 'bg-blue-100 text-blue-800'
                      }`}
                    >
                      {isSingleResource
                        ? 'Single-Resource (Dedicated)'
                        : `Multi-Resource (${uniqueEmpIds.length} Staff)`}
                    </span>
                    <span className="rounded bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 border border-slate-200">
                      {podsById.get(brand.podId)?.name.split('—')[0]}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Assigned:{' '}
                    {uniqueEmpIds.map((id) => employeesById.get(id)?.name ?? id).join(', ') ||
                      'Unassigned'}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  {gapCount > 0 && (
                    <button
                      type="button"
                      onClick={onJumpToConflicts}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-800 hover:bg-rose-200 cursor-pointer"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {gapCount} Gap Day(s)
                    </button>
                  )}
                  <span
                    className={`text-sm font-bold ${
                      brandPct === 100 ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {brandPct}% Covered
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/60">
                      <th className="sticky left-0 z-10 min-w-[210px] border-r border-slate-200 bg-slate-50 px-3 py-1.5 text-left font-semibold text-slate-700">
                        Process & Rule
                      </th>
                      {days.map((d) => (
                        <th
                          key={d}
                          className={`min-w-[34px] px-1 py-1 text-center font-medium ${
                            isWeekend(d) ? 'bg-slate-100/70 text-slate-600' : 'text-slate-600'
                          }`}
                        >
                          {getDayOfMonth(d)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {brandRules.map((rule) => {
                      const proc = procsById.get(rule.processId);
                      return (
                        <tr key={rule.id}>
                          <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-3 py-2">
                            <div className="flex items-center gap-2">
                              <span
                                className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold text-white"
                                style={{ backgroundColor: proc?.color ?? '#334155' }}
                              >
                                {proc?.code}
                              </span>
                              <span className="font-semibold text-slate-800">{proc?.name}</span>
                            </div>
                            <div className="mt-0.5 text-[10px] text-slate-500">
                              {rule.schedulePreset.replaceAll('_', ' ')} · Min {rule.minStaff}
                            </div>
                          </td>
                          {days.map((d) => {
                            const cov = coverageMap.get(`${rule.id}::${d}`);
                            if (!cov || !cov.isOperating) {
                              return (
                                <td key={d} className="p-0.5 text-center">
                                  <span className="inline-block w-7 rounded bg-slate-100 py-1 text-[9px] text-slate-400">
                                    OFF
                                  </span>
                                </td>
                              );
                            }

                            const cellCls =
                              cov.status === 'COVERED'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : cov.status === 'UNDERSTAFFED'
                                ? 'bg-amber-100 text-amber-900 border-amber-300'
                                : 'bg-rose-100 text-rose-800 border-rose-300 font-extrabold';

                            const workingNames = cov.workingEmployeeIds
                              .map((id) => employeesById.get(id)?.name ?? id)
                              .join(', ');

                            return (
                              <td key={d} className="p-0.5 text-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (cov.status !== 'COVERED') onJumpToConflicts();
                                  }}
                                  title={`${brand.name} · ${proc?.code} · ${d}\nRequired: ${cov.requiredStaff}, Working: ${cov.actualStaff}\nStaff: ${
                                    workingNames || 'None'
                                  }`}
                                  className={`inline-block w-7 rounded border py-1 text-[10px] font-bold ${cellCls} ${
                                    cov.status !== 'COVERED' ? 'cursor-pointer' : 'cursor-default'
                                  }`}
                                >
                                  {cov.actualStaff}/{cov.requiredStaff}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderProcessView = () => {
    return (
      <div className="space-y-4">
        {data.processes.map((proc) => {
          const procRules = data.rules.filter((r) => {
            if (r.processId !== proc.id) return false;
            const brand = brandsById.get(r.brandId);
            if (podFilter !== 'ALL' && brand?.podId !== podFilter) return false;
            return true;
          });
          if (procRules.length === 0) return null;

          return (
            <div
              key={proc.id}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs"
            >
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className="rounded px-2 py-0.5 font-mono text-xs font-bold text-white"
                    style={{ backgroundColor: proc.color }}
                  >
                    {proc.code}
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{proc.name}</h3>
                    <p className="text-xs text-slate-500">
                      {proc.description} · {procRules.length} brand operations
                    </p>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/60">
                      <th className="sticky left-0 z-10 min-w-[210px] border-r border-slate-200 bg-slate-50 px-3 py-1.5 text-left font-semibold text-slate-700">
                        Brand
                      </th>
                      {days.map((d) => (
                        <th
                          key={d}
                          className={`min-w-[34px] px-1 py-1 text-center font-medium ${
                            isWeekend(d) ? 'bg-slate-100/70 text-slate-600' : 'text-slate-600'
                          }`}
                        >
                          {getDayOfMonth(d)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {procRules.map((rule) => {
                      const brand = brandsById.get(rule.brandId);
                      return (
                        <tr key={rule.id}>
                          <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-3 py-2">
                            <div className="font-semibold text-slate-800">{brand?.name}</div>
                            <div className="text-[10px] text-slate-500">
                              {rule.schedulePreset.replaceAll('_', ' ')} · Min {rule.minStaff}
                            </div>
                          </td>
                          {days.map((d) => {
                            const cov = coverageMap.get(`${rule.id}::${d}`);
                            if (!cov || !cov.isOperating) {
                              return (
                                <td key={d} className="p-0.5 text-center">
                                  <span className="inline-block w-7 rounded bg-slate-100 py-1 text-[9px] text-slate-400">
                                    OFF
                                  </span>
                                </td>
                              );
                            }
                            const cls =
                              cov.status === 'COVERED'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : cov.status === 'UNDERSTAFFED'
                                ? 'bg-amber-100 text-amber-900 border-amber-300'
                                : 'bg-rose-100 text-rose-800 border-rose-300';
                            return (
                              <td key={d} className="p-0.5 text-center">
                                <span
                                  className={`inline-block w-7 rounded border py-1 text-[10px] font-bold ${cls}`}
                                  title={`${brand?.name} (${proc.code}) on ${d}: ${cov.actualStaff}/${cov.requiredStaff}`}
                                >
                                  {cov.actualStaff}/{cov.requiredStaff}
                                </span>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderEmployeeDetailView = () => {
    const emp =
      employeesById.get(selectedEmployeeId) ?? activeEmployees[0] ?? data.employees[0];
    if (!emp) return null;

    const empEntries = days.map(
      (d) =>
        entryMap.get(`${emp.id}::${d}`) ?? {
          employeeId: emp.id,
          date: d,
          status: 'WORKING' as const,
          allocatedRuleIds: [],
          shift: emp.shift,
          isManualOverride: false,
        }
    );

    const workDays = empEntries.filter((e) => e.status === 'WORKING').length;
    const weeklyOffs = empEntries.filter((e) => e.status === 'WEEKLY_OFF').length;
    const leavesCount = empEntries.filter(
      (e) => e.status === 'PLANNED_LEAVE' || e.status === 'COMP_OFF'
    ).length;
    const holidaysCount = empEntries.filter((e) => e.status === 'HOLIDAY_OFF').length;

    const assignedBrands = Array.from(
      new Set(data.assignments.filter((a) => a.employeeId === emp.id).map((a) => a.brandId))
    ).map((bid) => brandsById.get(bid)?.name ?? bid);

    const firstWeekday = getWeekday(days[0]);
    const leadingBlanks = Array.from({ length: firstWeekday });

    return (
      <div className="space-y-4">
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={emp.id}
                onChange={(e) => onSelectEmployeeId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-900"
              >
                {data.employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({podsById.get(e.podId)?.name.split('—')[0].trim()})
                  </option>
                ))}
              </select>
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                {emp.shift} Shift
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                Prefers {WEEKDAY_NAMES[emp.preferredOffDay]} Off
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-600">
              Assigned Brands: {assignedBrands.join(', ') || 'Float / Unassigned'} · Skills:{' '}
              {emp.skills.map((sid) => procsById.get(sid)?.code ?? sid).join(', ')}
            </p>
          </div>

          <div className="flex flex-wrap gap-3 text-xs">
            <div className="rounded-lg bg-emerald-50 px-3 py-1.5 text-emerald-800">
              <span className="font-bold">{workDays}</span> Working
            </div>
            <div className="rounded-lg bg-slate-100 px-3 py-1.5 text-slate-700">
              <span className="font-bold">{weeklyOffs}</span> Weekly Offs
            </div>
            <div className="rounded-lg bg-rose-50 px-3 py-1.5 text-rose-800">
              <span className="font-bold">{leavesCount}</span> Leaves/Comp-Off
            </div>
            <div className="rounded-lg bg-indigo-50 px-3 py-1.5 text-indigo-800">
              <span className="font-bold">{holidaysCount}</span> Holidays
            </div>
          </div>
        </div>

        {/* 7-column monthly calendar */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="grid grid-cols-7 gap-2 pb-2 text-center text-xs font-bold text-slate-500">
            {WEEKDAY_NAMES.map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-2">
            {leadingBlanks.map((_, idx) => (
              <div key={`blank-${idx}`} className="min-h-[92px] rounded-lg bg-slate-50/50" />
            ))}
            {empEntries.map((entry) => {
              const badge = STATUS_BADGE[entry.status];
              const hasCrit = criticalEmpDateSet.has(`${emp.id}::${entry.date}`);
              const allocatedLabels = entry.allocatedRuleIds.map((rid) => {
                const r = rulesById.get(rid);
                if (!r) return rid;
                return `${brandsById.get(r.brandId)?.name.split(' ')[0]} · ${
                  procsById.get(r.processId)?.code
                }`;
              });

              return (
                <button
                  key={entry.date}
                  type="button"
                  onClick={() => onEditCell(emp, entry.date, entry)}
                  className={`flex min-h-[92px] flex-col justify-between rounded-lg border p-2 text-left transition cursor-pointer ${
                    badge.cls
                  } ${hasCrit ? 'ring-2 ring-rose-500' : ''}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">{getDayOfMonth(entry.date)}</span>
                    <span className="rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-bold">
                      {badge.short}
                    </span>
                  </div>
                  <div className="mt-1 space-y-0.5">
                    {allocatedLabels.slice(0, 3).map((lbl, idx) => (
                      <div
                        key={idx}
                        className="truncate rounded bg-white/80 px-1 py-0.5 text-[10px] font-medium text-slate-800"
                      >
                        {lbl}
                      </div>
                    ))}
                    {allocatedLabels.length > 3 && (
                      <div className="text-[10px] font-semibold">
                        +{allocatedLabels.length - 3} more
                      </div>
                    )}
                    {entry.status !== 'WORKING' && entry.notes && (
                      <div className="line-clamp-2 text-[10px] opacity-85">{entry.notes}</div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* View Switcher + Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-2xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onViewModeChange(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                viewMode === t.id
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter name or brand..."
              className="w-44 rounded-lg border border-slate-300 py-1.5 pl-8 pr-2.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <select
            value={podFilter}
            onChange={(e) => setPodFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="ALL">All Operational Pods</option>
            {data.pods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={conflictsOnly}
              onChange={(e) => setConflictsOnly(e.target.checked)}
              className="rounded border-slate-300 text-rose-600"
            />
            Conflicts Only
          </label>
        </div>
      </div>

      {/* Legend */}
      {(viewMode === 'company' || viewMode === 'pod' || viewMode === 'employee') && (
        <div className="flex flex-wrap items-center gap-3 px-1 text-[11px] text-slate-600">
          <span className="font-semibold text-slate-700">Legend (Click any cell to edit):</span>
          {Object.entries(STATUS_BADGE).map(([k, v]) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <span className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold ${v.cls}`}>
                {v.short}
              </span>
              {v.label}
            </span>
          ))}
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full bg-blue-600" />
            Manual Override
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-3 w-3 rounded ring-2 ring-rose-500" />
            Critical Conflict
          </span>
        </div>
      )}

      {/* Render selected view */}
      {viewMode === 'company' && renderEmployeeMatrix(activeEmployees)}

      {viewMode === 'pod' && (
        <div className="space-y-4">
          {data.pods
            .filter((p) => podFilter === 'ALL' || p.id === podFilter)
            .map((pod) => {
              const podEmps = activeEmployees.filter((e) => e.podId === pod.id);
              const podLead = employeesById.get(pod.leadEmployeeId);
              const podBrands = data.brands.filter((b) => b.podId === pod.id);
              return renderEmployeeMatrix(
                podEmps,
                `${pod.name} · Lead: ${podLead?.name ?? 'TBD'} · ${podBrands.length} Brands`,
                pod.id
              );
            })}
        </div>
      )}

      {viewMode === 'brand' && renderBrandView()}
      {viewMode === 'process' && renderProcessView()}
      {viewMode === 'employee' && renderEmployeeDetailView()}
    </div>
  );
}
