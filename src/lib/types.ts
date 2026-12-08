export type ShiftType = 'MORNING' | 'DAY' | 'EVENING' | 'NIGHT' | 'FLEX';

export type EmployeeRole = 'POD_LEAD' | 'SENIOR_EXEC' | 'ASSOCIATE';

export type SchedulePreset =
  | '365_DAYS'
  | 'DAILY_EXCEPT_HOLIDAYS'
  | 'SUNDAYS_AND_HOLIDAYS_OFF'
  | 'WEEKDAYS_ONLY'
  | 'CUSTOM';

export type LeaveType =
  | 'PLANNED_LEAVE'
  | 'COMP_OFF'
  | 'EMERGENCY_LEAVE'
  | 'UNAVAILABLE';

export type LeaveStatus = 'APPROVED' | 'PENDING' | 'REJECTED';

export type DayEntryStatus =
  | 'WORKING'
  | 'WEEKLY_OFF'
  | 'PLANNED_LEAVE'
  | 'COMP_OFF'
  | 'HOLIDAY_OFF';

export type ConflictSeverity = 'CRITICAL' | 'WARNING' | 'INFO';

export type ConflictType =
  | 'COVERAGE_GAP'
  | 'INSUFFICIENT_STAFFING'
  | 'LEAVE_COVERAGE_CONFLICT'
  | 'OVERLAPPING_RESPONSIBILITY'
  | 'INCOMPATIBLE_SHIFT'
  | 'WEEKLY_OFF_CONFLICT'
  | 'MULTI_BRAND_CASCADE'
  | 'PREFERENCE_VIOLATION';

export interface Pod {
  id: string;
  name: string;
  description: string;
  leadEmployeeId: string;
}

export interface ProcessDef {
  id: string;
  code: string;
  name: string;
  description: string;
  color: string;
}

export interface Employee {
  id: string;
  name: string;
  email: string;
  podId: string;
  role: EmployeeRole;
  isActive: boolean;
  skills: string[]; // ProcessDef IDs
  shift: ShiftType;
  preferredOffDay: number; // 0 = Sun .. 6 = Sat
  fixedOffDay: number | null; // null = rotational/flexible
  weeklyOffsPerWeek: number;
  maxDailyBrands: number;
  compOffBalance: number;
}

export interface Brand {
  id: string;
  name: string;
  category: string;
  podId: string;
  tier: 'ENTERPRISE' | 'GROWTH' | 'STANDARD';
  notes?: string;
}

export interface BrandProcessRule {
  id: string;
  brandId: string;
  processId: string;
  schedulePreset: SchedulePreset;
  operatingDaysOfWeek: number[]; // 0 = Sun .. 6 = Sat
  observePublicHolidays: boolean;
  minStaff: number;
  dayStaffOverrides?: Record<number, number>; // weekday -> minStaff
  shiftRequired: ShiftType | 'ANY';
}

export interface BrandAssignment {
  id: string;
  brandId: string;
  processId: string;
  employeeId: string;
  isPrimary: boolean;
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  type: LeaveType;
  status: LeaveStatus;
  reason: string;
}

export interface PublicHoliday {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  isOptional: boolean;
}

export interface RosterEntry {
  employeeId: string;
  date: string; // YYYY-MM-DD
  status: DayEntryStatus;
  allocatedRuleIds: string[]; // BrandProcessRule IDs covered today
  shift: ShiftType;
  isManualOverride: boolean;
  notes?: string;
}

export interface BackupRecommendation {
  employeeId: string;
  employeeName: string;
  podId: string;
  podName: string;
  samePod: boolean;
  hasSkill: boolean;
  currentLoad: number;
  shift: ShiftType;
  shiftCompatible: boolean;
  score: number;
  reason: string;
}

export interface RosterConflict {
  id: string;
  date: string; // YYYY-MM-DD
  severity: ConflictSeverity;
  type: ConflictType;
  title: string;
  description: string;
  brandId?: string;
  brandIds?: string[];
  processId?: string;
  ruleId?: string;
  employeeId?: string;
  requiredStaff?: number;
  actualStaff?: number;
  recommendations: BackupRecommendation[];
}

export interface DailyRuleCoverage {
  date: string;
  ruleId: string;
  brandId: string;
  processId: string;
  isOperating: boolean;
  isHoliday: boolean;
  requiredStaff: number;
  actualStaff: number;
  assignedEmployeeIds: string[];
  workingEmployeeIds: string[];
  status: 'COVERED' | 'UNDERSTAFFED' | 'GAP' | 'CLOSED';
}

export interface RosterMetrics {
  totalOperatingSlots: number;
  coveredSlots: number;
  understaffedSlots: number;
  gapSlots: number;
  coverageRate: number; // 0..100
  criticalCount: number;
  warningCount: number;
  infoCount: number;
  preferenceMatchRate: number; // 0..100
  fairnessScore: number; // 0..100
  avgWeeklyOffsPerEmployee: number;
}

export interface MonthlyRoster {
  id: string;
  monthKey: string; // YYYY-MM
  generatedAt: string;
  status: 'DRAFT' | 'PUBLISHED';
  entries: RosterEntry[];
  conflicts: RosterConflict[];
  coverage: DailyRuleCoverage[];
  metrics: RosterMetrics;
}

export interface WorkspaceData {
  pods: Pod[];
  processes: ProcessDef[];
  employees: Employee[];
  brands: Brand[];
  rules: BrandProcessRule[];
  assignments: BrandAssignment[];
  leaves: LeaveRequest[];
  holidays: PublicHoliday[];
  rosters: Record<string, MonthlyRoster>; // keyed by YYYY-MM
}
