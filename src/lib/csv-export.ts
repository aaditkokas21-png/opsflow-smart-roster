import { getDaysInMonth } from './date-utils';
import type { MonthlyRoster, WorkspaceData } from './types';

function csvEscape(val: string): string {
  if (val.includes(',') || val.includes('"') || val.includes('\n')) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

export function exportRosterToCsv(data: WorkspaceData, roster: MonthlyRoster): string {
  const days = getDaysInMonth(roster.monthKey);
  const podsById = new Map(data.pods.map((p) => [p.id, p.name]));
  const rulesById = new Map(data.rules.map((r) => [r.id, r]));
  const brandsById = new Map(data.brands.map((b) => [b.id, b.name]));
  const procsById = new Map(data.processes.map((p) => [p.id, p.code]));
  const entryMap = new Map(roster.entries.map((e) => [`${e.employeeId}::${e.date}`, e]));

  const header = [
    'Employee ID',
    'Employee Name',
    'Pod',
    'Role',
    'Shift',
    ...days.map((d) => d),
  ];

  const rows: string[][] = [header];

  for (const emp of data.employees.filter((e) => e.isActive)) {
    const row = [
      emp.id,
      emp.name,
      podsById.get(emp.podId) ?? emp.podId,
      emp.role,
      emp.shift,
    ];

    for (const d of days) {
      const entry = entryMap.get(`${emp.id}::${d}`);
      if (!entry) {
        row.push('');
        continue;
      }
      if (entry.status !== 'WORKING') {
        row.push(entry.status);
      } else {
        const labels = entry.allocatedRuleIds.map((rid) => {
          const rule = rulesById.get(rid);
          if (!rule) return rid;
          return `${brandsById.get(rule.brandId) ?? rule.brandId}(${
            procsById.get(rule.processId) ?? rule.processId
          })`;
        });
        row.push(labels.length > 0 ? `WORK: ${labels.join(' | ')}` : 'WORK (Float)');
      }
    }
    rows.push(row);
  }

  return rows.map((r) => r.map(csvEscape).join(',')).join('\n');
}
