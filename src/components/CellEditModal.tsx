'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';
import type {
  DayEntryStatus,
  Employee,
  RosterEntry,
  ShiftType,
  WorkspaceData,
} from '@/lib/types';

interface CellEditModalProps {
  data: WorkspaceData;
  employee: Employee;
  dateStr: string;
  entry: RosterEntry;
  onClose: () => void;
  onSave: (payload: {
    employeeId: string;
    date: string;
    status: DayEntryStatus;
    allocatedRuleIds: string[];
    shift: ShiftType;
    notes: string;
    resetManualOverride?: boolean;
  }) => Promise<void>;
}

const STATUS_OPTIONS: { value: DayEntryStatus; label: string }[] = [
  { value: 'WORKING', label: 'Working' },
  { value: 'WEEKLY_OFF', label: 'Weekly Off' },
  { value: 'PLANNED_LEAVE', label: 'Planned Leave' },
  { value: 'COMP_OFF', label: 'Comp-Off' },
  { value: 'HOLIDAY_OFF', label: 'Holiday Off' },
];

const SHIFT_OPTIONS: ShiftType[] = ['MORNING', 'DAY', 'EVENING', 'NIGHT', 'FLEX'];

export function CellEditModal({
  data,
  employee,
  dateStr,
  entry,
  onClose,
  onSave,
}: CellEditModalProps) {
  const [status, setStatus] = useState<DayEntryStatus>(entry.status);
  const [shift, setShift] = useState<ShiftType>(entry.shift);
  const [selectedRuleIds, setSelectedRuleIds] = useState<string[]>(entry.allocatedRuleIds);
  const [notes, setNotes] = useState(entry.notes ?? '');
  const [saving, setSaving] = useState(false);

  const brandsById = new Map(data.brands.map((b) => [b.id, b]));
  const procsById = new Map(data.processes.map((p) => [p.id, p]));

  // Show rules assigned to this employee first, then other rules in same pod / all rules for quick backup
  const assignedRuleKeys = new Set(
    data.assignments
      .filter((a) => a.employeeId === employee.id)
      .map((a) => `${a.brandId}::${a.processId}`)
  );

  const sortedRules = [...data.rules].sort((a, b) => {
    const aAssigned = assignedRuleKeys.has(`${a.brandId}::${a.processId}`) ? 0 : 1;
    const bAssigned = assignedRuleKeys.has(`${b.brandId}::${b.processId}`) ? 0 : 1;
    if (aAssigned !== bAssigned) return aAssigned - bAssigned;
    return a.brandId.localeCompare(b.brandId);
  });

  const toggleRule = (ruleId: string) => {
    setSelectedRuleIds((prev) =>
      prev.includes(ruleId) ? prev.filter((id) => id !== ruleId) : [...prev, ruleId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        employeeId: employee.id,
        date: dateStr,
        status,
        allocatedRuleIds: status === 'WORKING' ? selectedRuleIds : [],
        shift,
        notes,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Edit Schedule · {employee.name}
            </h3>
            <p className="text-xs text-slate-500">
              {dateStr} · Changes re-validate all brand & pod constraints instantly
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Day Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as DayEntryStatus)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Shift</label>
              <select
                value={shift}
                onChange={(e) => setShift(e.target.value as ShiftType)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800"
              >
                {SHIFT_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {status === 'WORKING' && (
            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-700">
                  Allocated Brand-Processes ({selectedRuleIds.length} selected)
                </label>
                <span className="text-[11px] text-slate-500">
                  Max daily brands: {employee.maxDailyBrands}
                </span>
              </div>
              <div className="mt-1.5 max-h-48 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2">
                {sortedRules.map((rule) => {
                  const brand = brandsById.get(rule.brandId);
                  const proc = procsById.get(rule.processId);
                  const isAssigned = assignedRuleKeys.has(`${rule.brandId}::${rule.processId}`);
                  const checked = selectedRuleIds.includes(rule.id);

                  return (
                    <label
                      key={rule.id}
                      className={`flex items-center justify-between rounded-md px-2 py-1.5 text-xs cursor-pointer ${
                        checked ? 'bg-blue-50 text-blue-900' : 'hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRule(rule.id)}
                          className="rounded border-slate-300 text-blue-600"
                        />
                        <span className="font-medium">{brand?.name}</span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                          {proc?.code}
                        </span>
                      </span>
                      {isAssigned && (
                        <span className="text-[10px] font-semibold text-blue-600">Assigned</span>
                      )}
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">Manager Note</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Reason for schedule adjustment..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Validating...' : 'Save & Re-Validate'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
