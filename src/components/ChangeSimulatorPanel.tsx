'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  FlaskConical,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  LeaveRequest,
  LeaveStatus,
  LeaveType,
  MonthlyRoster,
  RosterConflict,
  RosterMetrics,
  WorkspaceData,
} from '@/lib/types';

interface SimulationResult {
  beforeMetrics: RosterMetrics;
  afterMetrics: RosterMetrics;
  newCriticalConflicts: RosterConflict[];
  affectedBrandNames: string[];
  canMaintainCoverage: boolean;
}

interface ChangeSimulatorPanelProps {
  data: WorkspaceData;
  roster: MonthlyRoster;
  onSimulateLeave: (leave: LeaveRequest) => Promise<SimulationResult>;
  onUpsertLeave: (leave: LeaveRequest) => Promise<void>;
  onDeleteLeave: (id: string) => Promise<void>;
  onUpsertHoliday: (hol: { id: string; date: string; name: string; isOptional: boolean }) => Promise<void>;
  onDeleteHoliday: (id: string) => Promise<void>;
  onJumpToConflicts: () => void;
}

export function ChangeSimulatorPanel({
  data,
  roster,
  onSimulateLeave,
  onUpsertLeave,
  onDeleteLeave,
  onUpsertHoliday,
  onDeleteHoliday,
  onJumpToConflicts,
}: ChangeSimulatorPanelProps) {
  const ym = roster.monthKey;
  const [employeeId, setEmployeeId] = useState<string>(data.employees[4]?.id ?? data.employees[0]?.id ?? '');
  const [startDate, setStartDate] = useState<string>(`${ym}-09`);
  const [endDate, setEndDate] = useState<string>(`${ym}-09`);
  const [leaveType, setLeaveType] = useState<LeaveType>('EMERGENCY_LEAVE');
  const [reason, setReason] = useState<string>('Sudden unavailability / leave request');
  const [simResult, setSimResult] = useState<SimulationResult | null>(null);
  const [busy, setBusy] = useState(false);

  const [holDate, setHolDate] = useState<string>(`${ym}-26`);
  const [holName, setHolName] = useState<string>('');

  const employeesById = new Map(data.employees.map((e) => [e.id, e]));

  const buildDraftLeave = (status: LeaveStatus = 'APPROVED'): LeaveRequest => ({
    id: `leave-${Date.now()}`,
    employeeId,
    startDate,
    endDate: endDate < startDate ? startDate : endDate,
    type: leaveType,
    status,
    reason,
  });

  const handleSimulate = async (overrideLeave?: LeaveRequest) => {
    setBusy(true);
    try {
      const target = overrideLeave ?? buildDraftLeave('APPROVED');
      const res = await onSimulateLeave(target);
      setSimResult(res);
    } finally {
      setBusy(false);
    }
  };

  const handleApplyLeave = async () => {
    setBusy(true);
    try {
      await onUpsertLeave(buildDraftLeave('APPROVED'));
      setSimResult(null);
    } finally {
      setBusy(false);
    }
  };

  const loadScenario = async (
    empId: string,
    date: string,
    type: LeaveType,
    note: string
  ) => {
    setEmployeeId(empId);
    setStartDate(date);
    setEndDate(date);
    setLeaveType(type);
    setReason(note);
    await handleSimulate({
      id: 'leave-preview',
      employeeId: empId,
      startDate: date,
      endDate: date,
      type,
      status: 'APPROVED',
      reason: note,
    });
  };

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holDate || !holName.trim()) return;
    await onUpsertHoliday({
      id: `hol-${Date.now()}`,
      date: holDate,
      name: holName.trim(),
      isOptional: false,
    });
    setHolName('');
  };

  return (
    <div className="space-y-6">
      {/* Live Change Impact Simulator */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <FlaskConical className="h-5 w-5 text-blue-600" />
              <h2 className="text-base font-bold text-slate-900">
                Mid-Month Change & Leave Impact Simulator
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Test what happens if an employee becomes unavailable after roster generation, before
              committing changes to the live schedule.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                loadScenario(
                  'emp-05',
                  `${ym}-09`,
                  'EMERGENCY_LEAVE',
                  'Multi-brand sole assignee leave simulation'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 cursor-pointer"
            >
              <Zap className="h-3.5 w-3.5" />
              Demo: Multi-Brand Sole Assignee (Priya)
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                loadScenario(
                  'emp-16',
                  `${ym}-15`,
                  'PLANNED_LEAVE',
                  '1 of 3 StrideX team members unavailable'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-800 hover:bg-violet-100 cursor-pointer"
            >
              <Zap className="h-3.5 w-3.5" />
              Demo: 1-of-3 Multi-Resource Brand (Kritika)
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-5">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">Employee</label>
            <select
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800"
            >
              {data.employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Type</label>
            <select
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value as LeaveType)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800"
            >
              <option value="PLANNED_LEAVE">Planned Leave</option>
              <option value="COMP_OFF">Comp-Off</option>
              <option value="EMERGENCY_LEAVE">Emergency Leave</option>
              <option value="UNAVAILABLE">Unavailable</option>
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for leave / unavailability..."
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => handleSimulate()}
            className="rounded-lg border border-blue-600 bg-white px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50 cursor-pointer"
          >
            Simulate Impact
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleApplyLeave}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            Approve & Apply to Roster
          </button>
        </div>

        {simResult && (
          <div
            className={`mt-4 rounded-xl border p-4 ${
              simResult.canMaintainCoverage
                ? 'border-emerald-200 bg-emerald-50/50'
                : 'border-rose-200 bg-rose-50/50'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {simResult.canMaintainCoverage ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                ) : (
                  <AlertTriangle className="h-5 w-5 text-rose-600" />
                )}
                <h3 className="text-sm font-bold text-slate-900">
                  {simResult.canMaintainCoverage
                    ? 'Coverage Maintained — Remaining team covers all required processes'
                    : `Coverage Alert — ${simResult.newCriticalConflicts.length} new critical conflict(s) across ${simResult.affectedBrandNames.join(', ')}`}
                </h3>
              </div>
              <div className="text-xs font-semibold text-slate-700">
                Coverage: {simResult.beforeMetrics.coverageRate}% →{' '}
                {simResult.afterMetrics.coverageRate}%
              </div>
            </div>

            {simResult.newCriticalConflicts.length > 0 && (
              <div className="mt-3 space-y-2">
                {simResult.newCriticalConflicts.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs"
                  >
                    <div className="font-bold text-rose-800">
                      [{c.date}] {c.title}
                    </div>
                    <div className="text-slate-600">{c.description}</div>
                    {c.recommendations.length > 0 && (
                      <div className="mt-1 text-[11px] font-medium text-blue-700">
                        Top backup candidate: {c.recommendations[0].employeeName} (
                        {c.recommendations[0].reason})
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Two columns: Leaves & Comp-Offs | Public Holidays */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Leaves & Comp-Offs ({data.leaves.length})
            </h3>
            <button
              type="button"
              onClick={onJumpToConflicts}
              className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
            >
              View Conflict Impact →
            </button>
          </div>
          <div className="mt-3 space-y-2">
            {data.leaves.map((l) => {
              const emp = employeesById.get(l.employeeId);
              return (
                <div
                  key={l.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-xs"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900">{emp?.name ?? l.employeeId}</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700">
                        {l.startDate} → {l.endDate}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          l.status === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : l.status === 'PENDING'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {l.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-slate-500">
                      {l.type.replaceAll('_', ' ')} · {l.reason}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {l.status === 'PENDING' && (
                      <button
                        type="button"
                        onClick={() => onUpsertLeave({ ...l, status: 'APPROVED' })}
                        className="rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        Approve
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteLeave(l.id)}
                      className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      title="Delete leave"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
          <h3 className="text-sm font-bold text-slate-900">
            Public Holidays ({data.holidays.length})
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            365-day rules continue operating on holidays; &ldquo;Holidays Off&rdquo; rules close
            automatically.
          </p>

          <form onSubmit={handleAddHoliday} className="mt-3 flex gap-2">
            <input
              type="date"
              value={holDate}
              onChange={(e) => setHolDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-800"
            />
            <input
              type="text"
              value={holName}
              onChange={(e) => setHolName(e.target.value)}
              placeholder="Holiday name (e.g., New Year Eve)"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-800"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              Add
            </button>
          </form>

          <div className="mt-3 space-y-2">
            {data.holidays.map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-indigo-700">{h.date}</span>
                  <span className="ml-2 font-semibold text-slate-900">{h.name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteHoliday(h.id)}
                  className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
