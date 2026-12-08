# OpsFlow Smart Roster — D2C Operations Roster Management System

A constraint-aware monthly roster planning, generation, validation, and change-management web application built for multi-brand D2C customer experience and operations teams.

---

## Key Capabilities

- **Central Operational Database**: 34 employees across 4 operational pods (each led by a Pod Lead), 20 D2C brands (16 single-resource = 80%, 4 multi-resource = 20%), and 5 processes (`CS`, `ACC`, `RET`, `NDR`, `OPS`)—fully editable via the UI without touching code.
- **Client-Specific Working Rules**: Distinguishes between a brand-process's operating calendar (`365_DAYS`, `DAILY_EXCEPT_HOLIDAYS`, `SUNDAYS_AND_HOLIDAYS_OFF`, `WEEKDAYS_ONLY`, or custom days + day-specific `minStaff` overrides) and each employee's individual schedule, shift, fixed/preferred weekly off, leaves, and comp-offs.
- **Deterministic Constraint & Fairness Scheduler**:
  - Prioritizes mandatory constraints (client operating coverage, approved leaves/comp-offs, public holidays, shift compatibility) over soft preferences (preferred weekly-off day).
  - Fairly distributes weekly offs & weekend offs across teammates sharing a brand-process using rotating weekly priority and weekend-off balancing.
  - Automatically activates secondary (`isPrimary: false`) backup assignments only when a teammate is off or on leave.
- **Conflict Detection & Backup Recommendations**:
  - Flags `COVERAGE_GAP`, `INSUFFICIENT_STAFFING`, `LEAVE_COVERAGE_CONFLICT`, `MULTI_BRAND_CASCADE`, `INCOMPATIBLE_SHIFT`, `OVERLAPPING_RESPONSIBILITY`, `WEEKLY_OFF_CONFLICT`, and soft `PREFERENCE_VIOLATION`s.
  - Ranks available backup employees by pod match, process skill, shift compatibility, and current daily brand load—with **1-click backup assignment**.
- **5 Stakeholder Views + Interactive Editing**:
  - **Company-Wide**, **Pod-Wise**, **Brand-Wise**, **Process-Wise**, and **Employee-Wise** monthly views.
  - Click any day cell to edit status, shift, or brand-process allocations with instant live re-validation and `Smart Generate` (preserving manual overrides).
- **Mid-Month Change & Leave Impact Simulator**:
  - Preview before/after coverage metrics and brand cascades before approving a leave or unavailability change, then apply directly to the live roster without rebuilding unrelated schedules.
- **CSV Export**: Export the complete monthly roster to CSV for sharing with pod leads.

---

## Tech Stack & Architecture

- **Framework**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS
- **Scheduling & Validation Engine**: Pure deterministic TypeScript engine in [`src/lib/scheduler.ts`](src/lib/scheduler.ts)
- **Persistence**: Dual-mode store in [`src/lib/store.ts`](src/lib/store.ts):
  - Uses **PostgreSQL** (`pg`) automatically when `DATABASE_URL` is configured (ideal for Vercel + Neon/Supabase/Railway).
  - Falls back to zero-config local JSON persistence (`./data/roster-store.json` or `/tmp/smart-roster-store.json` on read-only serverless filesystems) so evaluators can run or deploy immediately with zero setup.
- **Testing**: Vitest unit test suite covering seed constraints, single-resource gaps, backup resolution, multi-resource coverage, multi-brand cascades, preference override priority, and shift incompatibility.

---

## Local Setup & Commands

```bash
# 1. Install dependencies
npm install

# 2. (Optional) Configure PostgreSQL in .env (see .env.example)
cp .env.example .env

# 3. Run unit tests
npm test

# 4. Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

To build and run for production:

```bash
npm run build
npm start
```

---

## Approach Note

Instead of treating roster planning as a static calendar grid, OpsFlow models **Brand-Process Operating Demand** separately from **Employee Availability & Assignments**, linking them through a deterministic constraint-scoring scheduler and an independent validation pass (`validateRoster`). Every manual edit, leave approval, or rule change re-runs validation immediately so operations managers never unknowingly publish an invalid roster, and every unresolvable gap surfaces ranked backup recommendations rather than failing silently.

---

## Tell Us How You Think (Section 8 Answers)

### 1. How did you model employees, brands, processes, pods, and their relationships?
- **Pods (`Pod`)** group employees and brands under a designated **Pod Lead** (`leadEmployeeId`).
- **Processes (`ProcessDef`)** are independent operational capabilities (`CS`, `ACC`, `RET`, `NDR`, `OPS`) that can be added dynamically.
- **Brands (`Brand`)** belong to a pod and contain one or more **Brand-Process Rules (`BrandProcessRule`)**, each defining its own operating calendar (`operatingDaysOfWeek`, `observePublicHolidays`, `minStaff`, optional `dayStaffOverrides`, and `shiftRequired`). This cleanly separates *brand demand* from *employee schedules*.
- **Resource Allocations (`BrandAssignment`)** link `(brandId, processId, employeeId, isPrimary)` as a many-to-many join:
  - A **single-resource brand** assigns one employee to all of that brand's rules.
  - A **multi-employee brand** assigns different employees per process or multiple employees to the same process (including secondary `isPrimary: false` backup links).
  - An **employee** can hold assignments across multiple brands simultaneously.

### 2. How does your system generate a roster and determine whether it satisfies the required constraints?
1. **Hard unavailability pass**: Approved `PLANNED_LEAVE`, `COMP_OFF`, `EMERGENCY_LEAVE`, and `UNAVAILABLE` dates are locked first, followed by `HOLIDAY_OFF` on dates where *none* of an employee's assigned rules operate.
2. **Constraint-scored weekly-off pass**: For each 7-day block, every candidate off-day is scored by its downstream coverage penalty (`+10,000` for creating a full `COVERAGE_GAP`, `+5,000` per missing headcount for `INSUFFICIENT_STAFFING`), fixed/preferred off-day bonuses (`-450` / `-220`), weekend-off fairness across teammates, and consecutive-workday streak protection. Rotating employee tie-break order week-by-week ensures fair distribution of weekend offs across shared teams.
3. **Demand allocation pass**: Primary rules are allocated on operating days, and secondary (`isPrimary: false`) backup rules activate automatically only when `actualStaff < requiredStaff`.
4. **Independent validation (`validateRoster`)**: Evaluates every `(date, rule)` demand slot and every employee streak/shift/load constraint to produce `DailyRuleCoverage`, categorized `RosterConflict`s, and `RosterMetrics`.

### 3. How did you handle the difference between single-resource brands and brands with multiple employees?
- **Single-resource brands** have zero internal teammate redundancy (`otherWorking === 0` on every operating day). When the brand closes on Sundays/holidays (`SUNDAYS_AND_HOLIDAYS_OFF`), the scheduler naturally aligns the sole employee's weekly off with Sunday for 100% coverage. When a single-resource brand operates 365 days (`Saffron & Clay`), the scheduler exposes the structural impossibility instead of silently overworking the employee 30 days straight or hiding the gap: it schedules their weekly off and raises a `CRITICAL` `COVERAGE_GAP` with ranked pod backup recommendations.
- **Multi-employee brands** (`LuxeAura Beauty`, `StrideX Athletics`, `Kinetix Tech`, `Herbals Botanics`) automatically stagger weekly offs across teammates so `minStaff` (e.g., `2` on StrideX CS Mon–Sat) is continuously satisfied while rotating weekend offs fairly.

### 4. What happens when an employee manages all processes for a brand but is unavailable on a required working day?
- Approved leave/unavailability is always respected as a hard employee constraint.
- `validateRoster` immediately flags `LEAVE_COVERAGE_CONFLICT` (and `MULTI_BRAND_CASCADE` if that employee covers multiple single-resource brands, such as `emp-05` managing both `GlowCraft Skincare` and `VelvetHair Co.`).
- Each flagged conflict includes ranked **Backup Resource Recommendations** scored by same-pod membership, matching process skill, shift compatibility, and current daily brand load (`currentLoad < maxDailyBrands`), allowing the manager to assign coverage for that specific day in one click.

### 5. How does your system handle conflicting requirements or insufficient staffing?
- Constraints are strictly tiered:
  - **Mandatory (`CRITICAL`)**: Client coverage gaps (`COVERAGE_GAP`, `INSUFFICIENT_STAFFING`), approved leave conflicts (`LEAVE_COVERAGE_CONFLICT`), and `MULTI_BRAND_CASCADE`.
  - **Operational Warnings (`WARNING`)**: `INCOMPATIBLE_SHIFT`, `OVERLAPPING_RESPONSIBILITY` (exceeding `maxDailyBrands`), and `WEEKLY_OFF_CONFLICT` (7+ consecutive workdays or scheduled on fixed off-day).
  - **Soft Preferences (`INFO`)**: `PREFERENCE_VIOLATION` when an employee's preferred off-day is shifted to satisfy mandatory client coverage.
- Unresolvable conflicts are never hidden—they are surfaced in the **Conflict & Resolution Center** and highlighted directly on the roster matrix cells.

### 6. Which parts of the process did you automate, and which did you leave under human control? Why?
- **Automated**: Weekly-off staggering, weekend-off fairness rotation, holiday-off alignment, secondary backup activation, constraint validation across all brands/employees/shifts, leave impact simulation, and backup candidate ranking. These are combinatorial, error-prone, and tedious to verify manually across 30+ employees and 30+ days.
- **Under human control**: Approving/rejecting leave requests, choosing which backup employee takes over a gap (using ranked recommendations), overriding individual day cells, deciding whether to publish a roster with warnings, and modifying brand SLA/minimum staffing rules. Staffing trade-offs involve client context, employee fatigue, and commercial priorities that an ops manager should explicitly confirm.

### 7. If the company doubled its team and brand count, what would you change about your solution?
1. **Normalized relational schema in PostgreSQL** (separate tables for `employees`, `brands`, `rules`, `assignments`, `roster_entries`, `leaves`) instead of a single workspace JSONB document, enabling row-level optimistic locking and multi-manager concurrent edits.
2. **Incremental / dirty-subset validation**: Re-validate only affected `(pod, brand, date)` slices on single-cell edits rather than scanning the entire month matrix.
3. **UI virtualization**: Virtualize rows/columns in the company-wide matrix so 70–200+ employees scroll at 60fps.
4. **Integer Linear Programming / CP-SAT solver** (e.g., OR-Tools microservice) if shift-level hourly slotting and multi-tier skill preferences grow beyond greedy weekly-off heuristics.

### 8. If you had one additional week to work on this, what would you improve first?
1. **Pod-Lead Approval Workflow & Audit Log**: Allow Pod Leads to review/sign off their pod slice before Operations Manager final publish, with a full change history diff.
2. **Automated Comp-Off Accrual & Expiry Ledger**: Automatically credit `compOffBalance` whenever an employee works a public holiday or weekly off, and deduct upon comp-off approval.
3. **Slack / Email Alerts & Alternative Plan Comparison**: Side-by-side comparison of two candidate roster plans (e.g., *Max Preference* vs *Zero Overtime*) plus automated alerts when a published roster changes.
