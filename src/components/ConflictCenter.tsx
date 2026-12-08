'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldAlert,
  UserPlus,
} from 'lucide-react';
import type { ConflictSeverity, MonthlyRoster, RosterConflict, WorkspaceData } from '@/lib/types';

interface ConflictCenterProps {
  data: WorkspaceData;
  roster: MonthlyRoster;
  onAssignBackup: (date: string, ruleId: string, backupEmployeeId: string) => Promise<void>;
  onSelectEmployee: (employeeId: string) => void;
}

export function ConflictCenter({
  data,
  roster,
  onAssignBackup,
  onSelectEmployee,
}: ConflictCenterProps) {
  const [severityFilter, setSeverityFilter] = useState<'ALL' | ConflictSeverity>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [assigningKey, setAssigningKey] = useState<string | null>(null);

  const brandsById = useMemo(() => new Map(data.brands.map((b) => [b.id, b])), [data.brands]);
  const employeesById = useMemo(
    () => new Map(data.employees.map((e) => [e.id, e])),
    [data.employees]
  );

  const filteredConflicts = useMemo(() => {
    return roster.conflicts.filter((c) => {
      if (severityFilter !== 'ALL' && c.severity !== severityFilter) return false;
      if (typeFilter !== 'ALL' && c.type !== typeFilter) return false;
      return true;
    });
  }, [roster.conflicts, severityFilter, typeFilter]);

  const conflictTypes = useMemo(() => {
    return Array.from(new Set(roster.conflicts.map((c) => c.type)));
  }, [roster.conflicts]);

  const handleAssign = async (c: RosterConflict, backupEmployeeId: string) => {
    if (!c.ruleId) return;
    const key = `${c.id}::${backupEmployeeId}`;
    setAssigningKey(key);
    try {
      await onAssignBackup(c.date, c.ruleId, backupEmployeeId);
    } finally {
      setAssigningKey(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Conflict Detection & Resolution Center
          </h2>
          <p className="text-xs text-slate-500">
            Mandatory constraints (coverage, approved leaves, shifts) vs soft preferences (preferred
            weekly-off day) are validated automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['ALL', 'CRITICAL', 'WARNING', 'INFO'] as const).map((sev) => {
            const count =
              sev === 'ALL'
                ? roster.conflicts.length
                : roster.conflicts.filter((c) => c.severity === sev).length;
            return (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter(sev)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  severityFilter === sev
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {sev} ({count})
              </button>
            );
          })}

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="ALL">All Conflict Types</option>
            {conflictTypes.map((t) => (
              <option key={t} value={t}>
                {t.replaceAll('_', ' ')}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filteredConflicts.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50/50 p-10 text-center">
          <CheckCircle2 className="h-10 w-10 text-emerald-600" />
          <h3 className="mt-2 text-base font-bold text-emerald-900">
            No matching conflicts found
          </h3>
          <p className="mt-1 text-xs text-emerald-700">
            All filtered scheduling constraints are satisfied for {roster.monthKey}.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredConflicts.map((c) => {
            const isCritical = c.severity === 'CRITICAL';
            const isWarning = c.severity === 'WARNING';

            return (
              <div
                key={c.id}
                className={`rounded-xl border bg-white p-4 shadow-2xs ${
                  isCritical
                    ? 'border-rose-200 bg-rose-50/20'
                    : isWarning
                    ? 'border-amber-200 bg-amber-50/20'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-2.5">
                    {isCritical ? (
                      <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                    ) : isWarning ? (
                      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                    ) : (
                      <Info className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
                    )}

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                            isCritical
                              ? 'bg-rose-100 text-rose-800'
                              : isWarning
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {c.severity}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                          {c.date}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                          {c.type.replaceAll('_', ' ')}
                        </span>
                        {c.brandId && (
                          <span className="text-xs font-semibold text-slate-700">
                            · {brandsById.get(c.brandId)?.name}
                          </span>
                        )}
                      </div>
                      <h4 className="mt-1 text-sm font-bold text-slate-900">{c.title}</h4>
                      <p className="mt-0.5 text-xs text-slate-600">{c.description}</p>
                    </div>
                  </div>

                  {c.employeeId && (
                    <button
                      type="button"
                      onClick={() => onSelectEmployee(c.employeeId!)}
                      className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      View {employeesById.get(c.employeeId)?.name.split(' ')[0]}
                    </button>
                  )}
                </div>

                {c.recommendations.length > 0 && c.ruleId && (
                  <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50/80 p-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                      <AlertCircle className="h-3.5 w-3.5 text-blue-600" />
                      Recommended Available Backup Resources for {c.date}:
                    </div>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {c.recommendations.map((rec) => {
                        const busyKey = `${c.id}::${rec.employeeId}`;
                        return (
                          <div
                            key={rec.employeeId}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-xs font-bold text-slate-900">
                                  {rec.employeeName}
                                </span>
                                {rec.samePod && (
                                  <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                                    Same Pod
                                  </span>
                                )}
                              </div>
                              <p className="truncate text-[11px] text-slate-500">{rec.reason}</p>
                            </div>

                            <button
                              type="button"
                              disabled={assigningKey === busyKey}
                              onClick={() => handleAssign(c, rec.employeeId)}
                              className="inline-flex shrink-0 items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                            >
                              <UserPlus className="h-3.5 w-3.5" />
                              {assigningKey === busyKey ? 'Assigning...' : 'Assign'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
