export const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const WEEKDAY_FULL = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export function parseDateParts(dateStr: string): { year: number; month: number; day: number } {
  const [y, m, d] = dateStr.split('-').map(Number);
  return { year: y, month: m, day: d };
}

export function formatDateStr(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function getDaysInMonth(monthKey: string): string[] {
  const [year, month] = monthKey.split('-').map(Number);
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const days: string[] = [];
  for (let d = 1; d <= count; d++) {
    days.push(formatDateStr(year, month, d));
  }
  return days;
}

export function getWeekday(dateStr: string): number {
  const { year, month, day } = parseDateParts(dateStr);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function getDayOfMonth(dateStr: string): number {
  return parseDateParts(dateStr).day;
}

export function isWeekend(dateStr: string): boolean {
  const wd = getWeekday(dateStr);
  return wd === 0 || wd === 6;
}

export function isDateInRange(dateStr: string, startDate: string, endDate: string): boolean {
  return dateStr >= startDate && dateStr <= endDate;
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1, 1));
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function getSchedulePresetDefaults(preset: string): {
  operatingDaysOfWeek: number[];
  observePublicHolidays: boolean;
} {
  switch (preset) {
    case '365_DAYS':
      return { operatingDaysOfWeek: [0, 1, 2, 3, 4, 5, 6], observePublicHolidays: false };
    case 'DAILY_EXCEPT_HOLIDAYS':
      return { operatingDaysOfWeek: [0, 1, 2, 3, 4, 5, 6], observePublicHolidays: true };
    case 'SUNDAYS_AND_HOLIDAYS_OFF':
      return { operatingDaysOfWeek: [1, 2, 3, 4, 5, 6], observePublicHolidays: true };
    case 'WEEKDAYS_ONLY':
      return { operatingDaysOfWeek: [1, 2, 3, 4, 5], observePublicHolidays: true };
    default:
      return { operatingDaysOfWeek: [1, 2, 3, 4, 5, 6], observePublicHolidays: true };
  }
}
