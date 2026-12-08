'use client';

import React, { useState } from 'react';
import { CalendarDays, FlaskConical, Settings2, ShieldAlert } from 'lucide-react';
import { exportRosterToCsv } from '@/lib/csv-export';
import type {
  DayEntryStatus,
  Employee,
  LeaveRequest,
  RosterEntry,
  ShiftType,
  WorkspaceData,
} from '@/lib/types';
import { CellEditModal } from './CellEditModal';
import { ChangeSimulatorPanel } from './ChangeSimulatorPanel';
import { ConflictCenter } from './ConflictCenter';
import { MasterDataManager } from './MasterDataManager';
import { MetricsBar } from './MetricsBar';
import { RosterMatrixViews, type RosterViewMode } from './RosterMatrixViews';

interface RosterWorkspaceProps {
  initialData: WorkspaceData;
  initialMonthKey: string;
}

type MainSection = 'roster' | 'conflicts' | 'changes' | 'config';

export function RosterWorkspace({ initialData, initialMonthKey }: RosterWorkspaceProps) {
  const [data, setData] = useState<WorkspaceData>(initialData);
  const [monthKey, setMonthKey] = useState<string>(initialMonthKey);
  const [section, setSection] = useState<MainSection>('roster');
  const [viewMode, setViewMode] = useState<RosterViewMode>('company');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(
    initialData.employees[0]?.id ?? ''
  );
  const [editingCell, setEditingCell] = useState<{
    employee: Employee;
    dateStr: string;
    entry: RosterEntry;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3500);
  };

  const roster = data.rosters[monthKey] ?? Object.values(data.rosters)[0];

  const handleMonthChange = async (nextMonth: string) => {
    setMonthKey(nextMonth);
    if (!data.rosters[nextMonth]) {
      setBusy(true);
      try {
        const res = await fetch(`/api/workspace?month=${encodeURIComponent(nextMonth)}`);
        const updated = (await res.json()) as WorkspaceData;
        setData(updated);
        showToast(`Generated initial roster for ${nextMonth}`);
      } finally {
        setBusy(false);
      }
    }
  };

  const handleGenerate = async (preserveManualOverrides: boolean) => {
    setBusy(true);
    try {
      const res = await fetch('/api/roster/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monthKey, preserveManualOverrides }),
      });
      const updated = (await res.json()) as WorkspaceData;
      setData(updated);
      showToast(
        preserveManualOverrides
          ? `Regenerated ${monthKey} roster (manual overrides preserved)`
          : `Rebuilt clean ${monthKey} roster`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePublish = async () => {
    if (!roster) return;
    const nextStatus = roster.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
    setBusy(true);
    try {
      const res = await fetch('/api/roster/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monthKey, status: nextStatus }),
      });
      const updated = (await res.json()) as WorkspaceData;
      setData(updated);
      showToast(
        nextStatus === 'PUBLISHED'
          ? `Roster ${monthKey} published`
          : `Roster ${monthKey} reopened as draft`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCell = async (payload: {
    employeeId: string;
    date: string;
    status: DayEntryStatus;
    allocatedRuleIds: string[];
    shift: ShiftType;
    notes: string;
  }) => {
    const res = await fetch('/api/roster/entry', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ monthKey, ...payload }),
    });
    const updated = (await res.json()) as WorkspaceData;
    setData(updated);
    showToast(`Updated ${payload.date} schedule & re-validated constraints`);
  };

  const handleAssignBackup = async (
    date: string,
    ruleId: string,
    backupEmployeeId: string
  ) => {
    const res = await fetch('/api/roster/backup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ monthKey, date, ruleId, backupEmployeeId }),
    });
    const updated = (await res.json()) as WorkspaceData;
    setData(updated);
    showToast(`Backup assigned for ${date} — coverage updated`);
  };

  const handleEntityAction = async (action: string, payload: Record<string, unknown>) => {
    setBusy(true);
    try {
      const res = await fetch('/api/workspace/entity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, monthKey, payload }),
      });
      const updated = (await res.json()) as WorkspaceData;
      setData(updated);
      showToast('Configuration updated & roster re-validated');
    } finally {
      setBusy(false);
    }
  };

  const handleSimulateLeave = async (leave: LeaveRequest) => {
    const res = await fetch('/api/workspace/entity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'SIMULATE_LEAVE',
        monthKey,
        payload: leave as unknown as Record<string, unknown>,
      }),
    });
    return res.json();
  };

  const handleExportCsv = () => {
    if (!roster) return;
    const csv = exportRosterToCsv(data, roster);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `opsflow-roster-${monthKey}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported opsflow-roster-${monthKey}.csv`);
  };

  const handleResetDemo = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/workspace/reset', { method: 'POST' });
      const fresh = (await res.json()) as WorkspaceData;
      setData(fresh);
      showToast('Reset workspace to clean 34-employee demo dataset');
    } finally {
      setBusy(false);
    }
  };

  if (!roster) return null;

  const navItems: {
    id: MainSection;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      id: 'roster',
      label: 'Roster Views',
      icon: <CalendarDays className="h-4 w-4" />,
    },
    {
      id: 'conflicts',
      label: 'Conflict & Resolution Center',
      icon: <ShieldAlert className="h-4 w-4" />,
      badge: roster.metrics.criticalCount,
    },
    {
      id: 'changes',
      label: 'Leaves, Holidays & Change Simulator',
      icon: <FlaskConical className="h-4 w-4" />,
    },
    {
      id: 'config',
      label: 'Brands, Rules & Team Setup',
      icon: <Settings2 className="h-4 w-4" />,
    },
  ];

  return (
    <div className="mx-auto max-w-[1600px] space-y-5 p-4 md:p-6">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}

      <MetricsBar
        data={data}
        roster={roster}
        monthKey={monthKey}
        onMonthChange={handleMonthChange}
        onGenerate={handleGenerate}
        onTogglePublish={handleTogglePublish}
        onExportCsv={handleExportCsv}
        onResetDemo={handleResetDemo}
        onJumpToConflicts={() => setSection('conflicts')}
        busy={busy}
      />

      {/* Primary Navigation */}
      <nav className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSection(item.id)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition cursor-pointer ${
              section === item.id
                ? 'bg-blue-600 text-white shadow-2xs'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {item.icon}
            {item.label}
            {typeof item.badge === 'number' && item.badge > 0 && (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  section === item.id
                    ? 'bg-white text-rose-700'
                    : 'bg-rose-100 text-rose-700'
                }`}
              >
                {item.badge}
              </span>
            )}
          </button>
        ))}
      </nav>

      {section === 'roster' && (
        <RosterMatrixViews
          data={data}
          roster={roster}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          selectedEmployeeId={selectedEmployeeId}
          onSelectEmployeeId={setSelectedEmployeeId}
          onEditCell={(employee, dateStr, entry) =>
            setEditingCell({ employee, dateStr, entry })
          }
          onJumpToConflicts={() => setSection('conflicts')}
        />
      )}

      {section === 'conflicts' && (
        <ConflictCenter
          data={data}
          roster={roster}
          onAssignBackup={handleAssignBackup}
          onSelectEmployee={(empId) => {
            setSelectedEmployeeId(empId);
            setViewMode('employee');
            setSection('roster');
          }}
        />
      )}

      {section === 'changes' && (
        <ChangeSimulatorPanel
          data={data}
          roster={roster}
          onSimulateLeave={handleSimulateLeave}
          onUpsertLeave={(leave) =>
            handleEntityAction('UPSERT_LEAVE', leave as unknown as Record<string, unknown>)
          }
          onDeleteLeave={(id) => handleEntityAction('DELETE_LEAVE', { id })}
          onUpsertHoliday={(hol) => handleEntityAction('UPSERT_HOLIDAY', hol)}
          onDeleteHoliday={(id) => handleEntityAction('DELETE_HOLIDAY', { id })}
          onJumpToConflicts={() => setSection('conflicts')}
        />
      )}

      {section === 'config' && (
        <MasterDataManager data={data} onEntityAction={handleEntityAction} />
      )}

      {editingCell && (
        <CellEditModal
          data={data}
          employee={editingCell.employee}
          dateStr={editingCell.dateStr}
          entry={editingCell.entry}
          onClose={() => setEditingCell(null)}
          onSave={handleSaveCell}
        />
      )}
    </div>
  );
}
