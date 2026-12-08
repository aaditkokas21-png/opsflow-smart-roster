'use client';

import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { formatMonthLabel } from '@/lib/date-utils';
import type { MonthlyRoster, WorkspaceData } from '@/lib/types';

interface MetricsBarProps {
  data: WorkspaceData;
  roster: MonthlyRoster;
  monthKey: string;
  onMonthChange: (mk: string) => void;
  onGenerate: (preserveManualOverrides: boolean) => void;
  onTogglePublish: () => void;
  onExportCsv: () => void;
  onResetDemo: () => void;
  onJumpToConflicts: () => void;
  busy: boolean;
}

export function MetricsBar({
  data,
  roster,
  monthKey,
  onMonthChange,
  onGenerate,
  onTogglePublish,
  onExportCsv,
  onResetDemo,
  onJumpToConflicts,
  busy,
}: MetricsBarProps) {
  const { metrics } = roster;
  const activeEmployees = data.employees.filter((e) => e.isActive).length;

  let singleBrandCount = 0;
  for (const b of data.brands) {
    const uniq = new Set(
      data.assignments.filter((a) => a.brandId === b.id).map((a) => a.employeeId)
    );
    if (uniq.size <= 1) singleBrandCount++;
  }
  const singlePct = data.brands.length > 0 ? Math.round((singleBrandCount / data.brands.length) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Top Action Header */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                OpsFlow Smart Roster
              </h1>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  roster.status === 'PUBLISHED'
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : 'bg-amber-100 text-amber-800 border border-amber-200'
                }`}
              >
                {roster.status === 'PUBLISHED' ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {roster.status}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {formatMonthLabel(monthKey)} · Generated{' '}
              <span suppressHydrationWarning>
                {new Date(roster.generatedAt).toLocaleTimeString('en-US', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={monthKey}
            onChange={(e) => e.target.value && onMonthChange(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-2xs focus:border-blue-500 focus:outline-none"
            aria-label="Select roster month"
          />

          <button
            type="button"
            disabled={busy}
            onClick={() => onGenerate(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-sm font-semibold text-white shadow-2xs transition hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            title="Regenerate schedule while keeping manual edits"
          >
            <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
            Smart Generate
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => onGenerate(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            title="Fresh rebuild ignoring previous manual overrides"
          >
            Rebuild Clean
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onTogglePublish}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition disabled:opacity-50 cursor-pointer ${
              roster.status === 'PUBLISHED'
                ? 'border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                : 'bg-emerald-600 text-white hover:bg-emerald-700'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            {roster.status === 'PUBLISHED' ? 'Reopen Draft' : 'Publish Roster'}
          </button>

          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            CSV
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onResetDemo}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 cursor-pointer"
            title="Reset sample dataset to original state"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Brand-Process Coverage</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{metrics.coverageRate}%</span>
            <span className="text-xs text-slate-500">
              {metrics.coveredSlots}/{metrics.totalOperatingSlots} slots
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${
                metrics.coverageRate >= 98
                  ? 'bg-emerald-500'
                  : metrics.coverageRate >= 90
                  ? 'bg-amber-500'
                  : 'bg-rose-500'
              }`}
              style={{ width: `${metrics.coverageRate}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={onJumpToConflicts}
          className="rounded-xl border border-slate-200 bg-white p-3.5 text-left shadow-2xs transition hover:border-rose-300 hover:bg-rose-50/30 cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Active Conflicts</span>
            <AlertTriangle
              className={`h-4 w-4 ${
                metrics.criticalCount > 0 ? 'text-rose-600' : 'text-emerald-600'
              }`}
            />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`text-2xl font-bold ${
                metrics.criticalCount > 0 ? 'text-rose-600' : 'text-emerald-600'
              }`}
            >
              {metrics.criticalCount}
            </span>
            <span className="text-xs text-slate-500">
              critical · {metrics.warningCount} warnings
            </span>
          </div>
          <p className="mt-1.5 text-[11px] font-medium text-blue-600">
            Click to inspect & resolve →
          </p>
        </button>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Off-Day Fairness & Prefs</span>
            <Sparkles className="h-4 w-4 text-violet-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{metrics.fairnessScore}/100</span>
            <span className="text-xs text-slate-500">
              {metrics.preferenceMatchRate}% pref match
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500">
            Avg {metrics.avgWeeklyOffsPerEmployee} weekly offs / employee
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Workforce & Brand Mix</span>
            <Users className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{activeEmployees}</span>
            <span className="text-xs text-slate-500">
              staff · {data.brands.length} brands · {data.pods.length} pods
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500">
            {singleBrandCount}/{data.brands.length} ({singlePct}%) single-resource brands
          </p>
        </div>
      </div>
    </div>
  );
}
