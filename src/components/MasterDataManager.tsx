'use client';

import React, { useState } from 'react';
import { Building2, Plus, Trash2, UserPlus, Users } from 'lucide-react';
import { WEEKDAY_NAMES } from '@/lib/date-utils';
import type {
  Brand,
  BrandAssignment,
  BrandProcessRule,
  Employee,
  EmployeeRole,
  SchedulePreset,
  ShiftType,
  WorkspaceData,
} from '@/lib/types';

interface MasterDataManagerProps {
  data: WorkspaceData;
  onEntityAction: (action: string, payload: Record<string, unknown>) => Promise<void>;
}

const PRESETS: { value: SchedulePreset; label: string }[] = [
  { value: '365_DAYS', label: '365 Days (Incl. Sundays & Holidays)' },
  { value: 'DAILY_EXCEPT_HOLIDAYS', label: 'Daily Except Public Holidays' },
  { value: 'SUNDAYS_AND_HOLIDAYS_OFF', label: 'Mon–Sat (Sundays & Holidays Off)' },
  { value: 'WEEKDAYS_ONLY', label: 'Mon–Fri (Weekends & Holidays Off)' },
];

export function MasterDataManager({ data, onEntityAction }: MasterDataManagerProps) {
  const [subTab, setSubTab] = useState<'brands' | 'employees'>('brands');
  const [selectedBrandId, setSelectedBrandId] = useState<string>(data.brands[0]?.id ?? '');

  // New Brand form
  const [newBrandName, setNewBrandName] = useState('');
  const [newBrandCategory, setNewBrandCategory] = useState('D2C Retail');
  const [newBrandPodId, setNewBrandPodId] = useState(data.pods[0]?.id ?? '');

  // New Rule form
  const [newRuleProcId, setNewRuleProcId] = useState(data.processes[0]?.id ?? '');
  const [newRulePreset, setNewRulePreset] = useState<SchedulePreset>('SUNDAYS_AND_HOLIDAYS_OFF');
  const [newRuleMinStaff, setNewRuleMinStaff] = useState(1);

  // New Assignment form
  const [assignProcId, setAssignProcId] = useState(data.processes[0]?.id ?? '');
  const [assignEmpId, setAssignEmpId] = useState(data.employees[0]?.id ?? '');
  const [assignPrimary, setAssignPrimary] = useState(true);

  // New Employee form
  const [empName, setEmpName] = useState('');
  const [empPodId, setEmpPodId] = useState(data.pods[0]?.id ?? '');
  const [empRole, setEmpRole] = useState<EmployeeRole>('ASSOCIATE');
  const [empShift, setEmpShift] = useState<ShiftType>('DAY');
  const [empPrefOff, setEmpPrefOff] = useState(0);

  // New Process form
  const [procCode, setProcCode] = useState('');
  const [procName, setProcName] = useState('');

  const selectedBrand = data.brands.find((b) => b.id === selectedBrandId) ?? data.brands[0];
  const brandRules = selectedBrand
    ? data.rules.filter((r) => r.brandId === selectedBrand.id)
    : [];
  const brandAssignments = selectedBrand
    ? data.assignments.filter((a) => a.brandId === selectedBrand.id)
    : [];

  const procsById = new Map(data.processes.map((p) => [p.id, p]));
  const employeesById = new Map(data.employees.map((e) => [e.id, e]));
  const podsById = new Map(data.pods.map((p) => [p.id, p]));

  const handleAddBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBrandName.trim()) return;
    const brandId = `brand-${Date.now()}`;
    const brand: Brand = {
      id: brandId,
      name: newBrandName.trim(),
      category: newBrandCategory.trim() || 'D2C',
      podId: newBrandPodId,
      tier: 'GROWTH',
    };
    await onEntityAction('UPSERT_BRAND', brand as unknown as Record<string, unknown>);
    setSelectedBrandId(brandId);
    setNewBrandName('');
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBrand) return;
    const rule: BrandProcessRule = {
      id: `rule-${Date.now()}`,
      brandId: selectedBrand.id,
      processId: newRuleProcId,
      schedulePreset: newRulePreset,
      operatingDaysOfWeek: [1, 2, 3, 4, 5, 6],
      observePublicHolidays: true,
      minStaff: Math.max(1, newRuleMinStaff),
      shiftRequired: 'ANY',
    };
    await onEntityAction('UPSERT_RULE', rule as unknown as Record<string, unknown>);
  };

  const handleAddAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBrand) return;
    const asgn: BrandAssignment = {
      id: `asgn-${Date.now()}`,
      brandId: selectedBrand.id,
      processId: assignProcId,
      employeeId: assignEmpId,
      isPrimary: assignPrimary,
    };
    await onEntityAction('ADD_ASSIGNMENT', asgn as unknown as Record<string, unknown>);
  };

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empName.trim()) return;
    const slug = empName.trim().toLowerCase().replace(/\s+/g, '.');
    const emp: Employee = {
      id: `emp-${Date.now()}`,
      name: empName.trim(),
      email: `${slug}@opsflow.io`,
      podId: empPodId,
      role: empRole,
      isActive: true,
      skills: data.processes.map((p) => p.id),
      shift: empShift,
      preferredOffDay: empPrefOff,
      fixedOffDay: null,
      weeklyOffsPerWeek: 1,
      maxDailyBrands: 2,
      compOffBalance: 0,
    };
    await onEntityAction('UPSERT_EMPLOYEE', emp as unknown as Record<string, unknown>);
    setEmpName('');
  };

  const handleAddProcess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!procCode.trim() || !procName.trim()) return;
    await onEntityAction('UPSERT_PROCESS', {
      id: `proc-${Date.now()}`,
      code: procCode.trim().toUpperCase(),
      name: procName.trim(),
      description: 'Custom operational process',
      color: '#0f766e',
    });
    setProcCode('');
    setProcName('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Brands, Rules, Employees & Assignments Configuration
          </h2>
          <p className="text-xs text-slate-500">
            Add or update brands, process rules, staffing requirements, and employee allocations
            with instant roster re-validation.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSubTab('brands')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              subTab === 'brands'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Building2 className="h-4 w-4" />
            Brands & Rules ({data.brands.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('employees')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              subTab === 'employees'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Users className="h-4 w-4" />
            Employees, Pods & Processes ({data.employees.length})
          </button>
        </div>
      </div>

      {subTab === 'brands' && (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Brand Selector & Create Brand */}
          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <h3 className="text-sm font-bold text-slate-900">Add New Brand</h3>
              <form onSubmit={handleAddBrand} className="mt-3 space-y-2.5">
                <input
                  type="text"
                  value={newBrandName}
                  onChange={(e) => setNewBrandName(e.target.value)}
                  placeholder="Brand name (e.g., AuraSkin)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-800"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newBrandCategory}
                    onChange={(e) => setNewBrandCategory(e.target.value)}
                    placeholder="Category"
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-800"
                  />
                  <select
                    value={newBrandPodId}
                    onChange={(e) => setNewBrandPodId(e.target.value)}
                    className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs text-slate-800"
                  >
                    {data.pods.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name.split('—')[0].trim()}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create Brand
                </button>
              </form>
            </div>

            <div className="max-h-[480px] overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-2xs">
              {data.brands.map((b) => {
                const uniqEmps = new Set(
                  data.assignments.filter((a) => a.brandId === b.id).map((a) => a.employeeId)
                ).size;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedBrandId(b.id)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition cursor-pointer ${
                      selectedBrand?.id === b.id
                        ? 'bg-blue-50 font-bold text-blue-900'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="truncate">{b.name}</span>
                    <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                      {uniqEmps <= 1 ? '1-Res' : `${uniqEmps}-Staff`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Brand Rules & Assignments */}
          {selectedBrand && (
            <div className="space-y-4 lg:col-span-8">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">{selectedBrand.name}</h3>
                    <p className="text-xs text-slate-500">
                      {selectedBrand.category} · {podsById.get(selectedBrand.podId)?.name}
                    </p>
                  </div>
                </div>

                <h4 className="mt-4 text-xs font-bold uppercase tracking-wide text-slate-500">
                  Process Working Rules & Minimum Coverage
                </h4>
                <div className="mt-2 space-y-2">
                  {brandRules.map((rule) => {
                    const proc = procsById.get(rule.processId);
                    return (
                      <div
                        key={rule.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold text-white"
                            style={{ backgroundColor: proc?.color ?? '#334155' }}
                          >
                            {proc?.code}
                          </span>
                          <span className="font-semibold text-slate-900">{proc?.name}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={rule.schedulePreset}
                            onChange={(e) =>
                              onEntityAction('UPSERT_RULE', {
                                ...rule,
                                schedulePreset: e.target.value,
                              })
                            }
                            className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-800"
                          >
                            {PRESETS.map((p) => (
                              <option key={p.value} value={p.value}>
                                {p.label}
                              </option>
                            ))}
                          </select>

                          <label className="flex items-center gap-1 text-slate-600">
                            Min Staff:
                            <input
                              type="number"
                              min={1}
                              max={10}
                              value={rule.minStaff}
                              onChange={(e) =>
                                onEntityAction('UPSERT_RULE', {
                                  ...rule,
                                  minStaff: Math.max(1, Number(e.target.value) || 1),
                                })
                              }
                              className="w-14 rounded border border-slate-300 px-2 py-1 text-xs text-slate-800"
                            />
                          </label>

                          <button
                            type="button"
                            onClick={() => onEntityAction('DELETE_RULE', { id: rule.id })}
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            title="Remove process rule"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Add Rule Form */}
                <form
                  onSubmit={handleAddRule}
                  className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2.5 text-xs"
                >
                  <select
                    value={newRuleProcId}
                    onChange={(e) => setNewRuleProcId(e.target.value)}
                    className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  >
                    {data.processes.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} — {p.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={newRulePreset}
                    onChange={(e) => setNewRulePreset(e.target.value as SchedulePreset)}
                    className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  >
                    {PRESETS.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={newRuleMinStaff}
                    onChange={(e) => setNewRuleMinStaff(Number(e.target.value) || 1)}
                    className="w-16 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                    title="Minimum daily staff"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Process Rule
                  </button>
                </form>
              </div>

              {/* Resource Assignments */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Employee Resource Allocations for {selectedBrand.name}
                </h4>

                <div className="mt-2 space-y-2">
                  {brandAssignments.map((a) => {
                    const emp = employeesById.get(a.employeeId);
                    const proc = procsById.get(a.processId);
                    return (
                      <div
                        key={a.id}
                        className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">{emp?.name ?? a.employeeId}</span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                            {proc?.code}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              a.isPrimary
                                ? 'bg-blue-50 text-blue-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {a.isPrimary ? 'Primary' : 'Auto-Backup'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onEntityAction('REMOVE_ASSIGNMENT', { id: a.id })}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                <form
                  onSubmit={handleAddAssignment}
                  className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2.5 text-xs"
                >
                  <select
                    value={assignEmpId}
                    onChange={(e) => setAssignEmpId(e.target.value)}
                    className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  >
                    {data.employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={assignProcId}
                    onChange={(e) => setAssignProcId(e.target.value)}
                    className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  >
                    {data.processes.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} — {p.name}
                      </option>
                    ))}
                  </select>
                  <label className="inline-flex items-center gap-1 text-slate-700">
                    <input
                      type="checkbox"
                      checked={assignPrimary}
                      onChange={(e) => setAssignPrimary(e.target.checked)}
                    />
                    Primary
                  </label>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded bg-blue-600 px-3 py-1.5 font-semibold text-white hover:bg-blue-700 cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Assign
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'employees' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <h3 className="text-sm font-bold text-slate-900">Add New Employee</h3>
              <form onSubmit={handleAddEmployee} className="mt-3 space-y-2.5 text-xs">
                <input
                  type="text"
                  value={empName}
                  onChange={(e) => setEmpName(e.target.value)}
                  placeholder="Full name"
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={empPodId}
                    onChange={(e) => setEmpPodId(e.target.value)}
                    className="rounded-lg border border-slate-300 px-2 py-1.5"
                  >
                    {data.pods.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name.split('—')[0].trim()}
                      </option>
                    ))}
                  </select>
                  <select
                    value={empRole}
                    onChange={(e) => setEmpRole(e.target.value as EmployeeRole)}
                    className="rounded-lg border border-slate-300 px-2 py-1.5"
                  >
                    <option value="ASSOCIATE">Associate</option>
                    <option value="SENIOR_EXEC">Senior Exec</option>
                    <option value="POD_LEAD">Pod Lead</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={empShift}
                    onChange={(e) => setEmpShift(e.target.value as ShiftType)}
                    className="rounded-lg border border-slate-300 px-2 py-1.5"
                  >
                    <option value="DAY">DAY Shift</option>
                    <option value="MORNING">MORNING Shift</option>
                    <option value="EVENING">EVENING Shift</option>
                    <option value="FLEX">FLEX Shift</option>
                  </select>
                  <select
                    value={empPrefOff}
                    onChange={(e) => setEmpPrefOff(Number(e.target.value))}
                    className="rounded-lg border border-slate-300 px-2 py-1.5"
                  >
                    {WEEKDAY_NAMES.map((w, idx) => (
                      <option key={w} value={idx}>
                        Prefers {w} Off
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Add Employee
                </button>
              </form>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <h3 className="text-sm font-bold text-slate-900">
                Operational Processes ({data.processes.length})
              </h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {data.processes.map((p) => (
                  <span
                    key={p.id}
                    className="rounded-md px-2 py-1 text-[11px] font-bold text-white"
                    style={{ backgroundColor: p.color }}
                  >
                    {p.code} · {p.name}
                  </span>
                ))}
              </div>
              <form onSubmit={handleAddProcess} className="mt-3 flex gap-2 text-xs">
                <input
                  type="text"
                  value={procCode}
                  onChange={(e) => setProcCode(e.target.value)}
                  placeholder="Code"
                  className="w-16 rounded border border-slate-300 px-2 py-1.5"
                />
                <input
                  type="text"
                  value={procName}
                  onChange={(e) => setProcName(e.target.value)}
                  placeholder="New process name"
                  className="flex-1 rounded border border-slate-300 px-2 py-1.5"
                />
                <button
                  type="submit"
                  className="rounded bg-slate-900 px-2.5 py-1.5 font-semibold text-white cursor-pointer"
                >
                  Add
                </button>
              </form>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs lg:col-span-8">
            <h3 className="text-sm font-bold text-slate-900">
              Team Directory & Scheduling Preferences ({data.employees.length})
            </h3>
            <div className="mt-3 max-h-[540px] overflow-y-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 text-slate-600">
                  <tr className="border-b border-slate-200">
                    <th className="px-3 py-2 font-semibold">Employee</th>
                    <th className="px-3 py-2 font-semibold">Pod</th>
                    <th className="px-3 py-2 font-semibold">Shift</th>
                    <th className="px-3 py-2 font-semibold">Preferred Off</th>
                    <th className="px-3 py-2 font-semibold">Max Brands/Day</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.employees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2">
                        <div className="font-bold text-slate-900">{emp.name}</div>
                        <div className="text-[10px] text-slate-500">
                          {emp.role} · {emp.skills.map((s) => procsById.get(s)?.code).join(', ')}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-slate-700">
                        {podsById.get(emp.podId)?.name.split('—')[0]}
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={emp.shift}
                          onChange={(e) =>
                            onEntityAction('UPSERT_EMPLOYEE', {
                              ...emp,
                              shift: e.target.value,
                            })
                          }
                          className="rounded border border-slate-300 px-1.5 py-1 text-xs"
                        >
                          <option value="MORNING">MORNING</option>
                          <option value="DAY">DAY</option>
                          <option value="EVENING">EVENING</option>
                          <option value="NIGHT">NIGHT</option>
                          <option value="FLEX">FLEX</option>
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={emp.preferredOffDay}
                          onChange={(e) =>
                            onEntityAction('UPSERT_EMPLOYEE', {
                              ...emp,
                              preferredOffDay: Number(e.target.value),
                            })
                          }
                          className="rounded border border-slate-300 px-1.5 py-1 text-xs"
                        >
                          {WEEKDAY_NAMES.map((w, idx) => (
                            <option key={w} value={idx}>
                              {w}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min={1}
                          max={5}
                          value={emp.maxDailyBrands}
                          onChange={(e) =>
                            onEntityAction('UPSERT_EMPLOYEE', {
                              ...emp,
                              maxDailyBrands: Math.max(1, Number(e.target.value) || 1),
                            })
                          }
                          className="w-14 rounded border border-slate-300 px-2 py-1 text-xs"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
