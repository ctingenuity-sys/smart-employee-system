import * as XLSX from 'xlsx';
import type { ActionLog, AttendanceLog, LeaveRequest, Schedule, User } from '../types';
import { normalizeStaffName } from './staffUtils';
import { toMins } from './attendanceLogic';

// ============================================================================
// TYPES
// ============================================================================

export interface RawAttendanceRow {
    rowIndex: number;
    employeeId: string;
    employeeName: string;
    department: string;
    date: string; // YYYY-MM-DD
    weekday: string;
    clockIn: string | null;
    clockOut: string | null;
    breakOut: string | null;
    breakIn: string | null;
    rawPunches: string[]; // All raw non-empty HH:MM values on the row
    extraColumns?: Record<string, string>;
}

export interface ExcelEmployeeRef {
    excelKey: string; // normalized unique key (id or name)
    employeeId: string;
    employeeName: string;
    department: string;
    rowCount: number;
    punchedDays: number;
}

export interface ParsedAttendanceWorkbook {
    fileName: string;
    sheetName: string;
    exportDate: string | null; // YYYY-MM-DD detected from sheet name like 20261223
    startDate: string;
    endDate: string;
    allDates: string[];
    rows: RawAttendanceRow[];
    employees: ExcelEmployeeRef[];
    detectedFormat: 'total_time_card' | 'legacy_ghjk' | 'auto_header';
    detectedColumns: {
        employeeId: number;
        employeeName: number;
        department: number;
        date: number;
        weekday: number;
        clockIn: number;
        clockOut: number;
        breakOut: number;
        breakIn: number;
    };
    duplicateRowsMerged: number;
    warnings: string[];
}

export interface EmployeeMatchResult {
    excelKey: string;
    excelId: string;
    excelName: string;
    excelDepartment: string;
    user: User | null;
    matchMethod: 'manual' | 'emp_number' | 'exact_name' | 'fuzzy_name' | 'unmatched';
    confidence: number; // 0..100
}

export type ExpectedDayKind =
    | 'work'
    | 'off'
    | 'friday_off'
    | 'leave'
    | 'sick_leave'
    | 'mission'
    | 'suspended'
    | 'justified_absence'
    | 'unjustified_absence'
    | 'unscheduled';

export interface ExpectedShift {
    start: string; // HH:MM
    end: string;   // HH:MM (can be 24:00)
}

export interface ResolvedExpectedDay {
    kind: ExpectedDayKind;
    shifts: ExpectedShift[];
    expectedHours: number;
    shiftLabel: string;
    locationLabel: string;
    source: 'leave_request' | 'action_log' | 'exact_schedule' | 'recurring_schedule' | 'default_friday' | 'none';
    isSwap: boolean;
    isExtended: boolean;
    isRamadan: boolean;
    isException: boolean;
    leaveType?: string;
    actionNote?: string;
    permissionHours: number;
    permissionWindows: { from: string; to: string }[];
    hasViolationAction?: boolean;
    hasDelayAction?: boolean;
}

export type PrecautionSeverity = 'critical' | 'warning' | 'info' | 'ok';

export type PrecautionCode =
    | 'device_clock_offset'
    | 'split_shift_reconstructed'
    | 'middle_punch_ignored'
    | 'duplicate_punch_removed'
    | 'cross_midnight_same_row'
    | 'cross_midnight_next_day'
    | 'missing_in_punch'
    | 'missing_out_punch'
    | 'incomplete_export_day'
    | 'worked_on_off'
    | 'worked_on_friday'
    | 'worked_on_leave'
    | 'app_has_punch'
    | 'app_punch_mismatch'
    | 'permission_applied'
    | 'swap_matched'
    | 'unmatched_employee'
    | 'unscheduled_day'
    | 'long_shift_verified'
    | 'extreme_duration_guarded'
    | 'leave_protected'
    | 'schedule_absent';

export interface PrecautionFlag {
    code: PrecautionCode;
    severity: PrecautionSeverity;
    labelAr: string;
    labelEn: string;
    detailAr?: string;
    detailEn?: string;
}

export type DailyCompareStatus =
    | 'matched'
    | 'late'
    | 'early_out'
    | 'late_and_early'
    | 'absent'
    | 'missing_punch'
    | 'device_anomaly'
    | 'overtime'
    | 'off'
    | 'on_leave'
    | 'sick_leave'
    | 'worked_on_off'
    | 'worked_on_friday'
    | 'worked_on_leave'
    | 'in_progress'
    | 'unscheduled'
    | 'mission'
    | 'suspended';

export interface PairedShiftSegment {
    shiftIndex: number;
    inTime: string | null;
    outTime: string | null;
    inIsNextDay?: boolean;
    outIsNextDay?: boolean;
    durationHours: number;
    label: string;
    missingIn?: boolean;
    missingOut?: boolean;
}

export interface ComparedDailyRecord {
    id: string;
    excelKey: string;
    employeeName: string;
    date: string;
    weekday: string;
    // Raw Excel row
    rawClockIn: string | null;
    rawClockOut: string | null;
    rawBreakOut: string | null;
    rawBreakIn: string | null;
    allRawPunches: string[];
    // Reconstructed punches
    segments: PairedShiftSegment[];
    displayTimestamps: string[];
    // App Attendance Logs cross-check
    appPunches: { type: 'IN' | 'OUT'; time: string }[];
    // Expected schedule
    expected: ResolvedExpectedDay;
    // Hours comparison
    actualHours: number;
    expectedHours: number;
    overtimeHours: number;
    shortfallHours: number;
    latenessHours: number;
    latenessMinutes: number;
    earlyDepartureHours: number;
    earlyDepartureMinutes: number;
    // Status & Flags
    status: DailyCompareStatus;
    hasDeviceAnomaly: boolean;
    suggestedClockIn?: string | null;
    anomalyOffsetHours?: number;
    precautions: PrecautionFlag[];
    needsReview: boolean;
}

export interface ComparedEmployeeSummary {
    excelKey: string;
    excelId: string;
    excelName: string;
    excelDepartment: string;
    matchedUser: User | null;
    matchMethod: EmployeeMatchResult['matchMethod'];
    matchConfidence: number;
    displayName: string;
    // Counts
    totalDaysInRange: number;
    scheduledWorkDays: number;
    totalWorkDays: number;
    matchedDays: number;
    absentDays: number;
    fridaysWorked: number;
    offDaysWorked: number;
    offDays: number;
    leaveDays: number;
    sickLeaveDays: number;
    missionDays: number;
    missingPunchDays: number;
    deviceAnomalyDays: number;
    inProgressDays: number;
    lateDays: number;
    earlyOutDays: number;
    unscheduledDays: number;
    workedOnLeaveDays: number;
    appCrossCheckHits: number;
    splitDaysReconstructed: number;
    crossMidnightDays: number;
    duplicatePunchDays: number;
    // Hours
    totalActualHours: number;
    totalScheduledHours: number;
    totalOvertimeHours: number;
    totalShortfallHours: number;
    totalLatenessHours: number;
    totalEarlyDepartureHours: number;
    // Flags
    hasCriticalAnomaly: boolean;
    needsReviewCount: number;
    employeeAlerts: PrecautionFlag[];
    records: ComparedDailyRecord[];
}

export interface SmartAttendanceSettings {
    compareWithSchedule: boolean;
    crossCheckAppLogs: boolean;
    lateGraceMinutes: number;       // default 15
    earlyOutGraceMinutes: number;   // default 10
    minOvertimeMinutes: number;     // default 30
    duplicatePunchMinutes: number;  // default 5
    defaultShiftHours: number;      // fallback when unscheduled, default 8
    defaultStartTime: string;       // fallback when unscheduled, default '09:00'
    treatFridayAsOffByDefault: boolean; // default true
    detectDeviceClockAnomaly: boolean;  // default true
    protectExportDayIncomplete: boolean; // default true
    useDepartmentFilter: boolean;   // default false (search all users for reliable matching)
}

export const DEFAULT_SMART_ATTENDANCE_SETTINGS: SmartAttendanceSettings = {
    compareWithSchedule: true,
    crossCheckAppLogs: true,
    lateGraceMinutes: 15,
    earlyOutGraceMinutes: 10,
    minOvertimeMinutes: 30,
    duplicatePunchMinutes: 5,
    defaultShiftHours: 8,
    defaultStartTime: '09:00',
    treatFridayAsOffByDefault: true,
    detectDeviceClockAnomaly: true,
    protectExportDayIncomplete: true,
    useDepartmentFilter: false,
};

export interface SmartComparisonReport {
    workbookMeta: Omit<ParsedAttendanceWorkbook, 'rows'>;
    employees: ComparedEmployeeSummary[];
    globalStats: {
        totalEmployees: number;
        matchedEmployees: number;
        unmatchedEmployees: number;
        totalScheduledDays: number;
        totalWorkedDays: number;
        totalAbsentDays: number;
        totalLateDays: number;
        totalEarlyOutDays: number;
        totalMissingPunchDays: number;
        totalDeviceAnomalyDays: number;
        totalDeviceAnomalyEmployees: number;
        totalLeaveDays: number;
        totalOffDays: number;
        totalFridaysWorked: number;
        totalOffDaysWorked: number;
        totalInProgressDays: number;
        totalAppCrossCheckHits: number;
        totalSplitReconstructed: number;
        totalCrossMidnight: number;
        totalOvertimeHours: number;
        totalShortfallHours: number;
        totalLatenessHours: number;
        totalEarlyDepartureHours: number;
        totalNeedsReviewDays: number;
    };
}

// ============================================================================
// DATE & TIME HELPERS
// ============================================================================

export const pad2 = (n: number): string => String(Math.floor(n)).padStart(2, '0');

export const minsToHHMM = (mins: number): string => {
    const wrapped = ((Math.round(mins) % 1440) + 1440) % 1440;
    return `${pad2(Math.floor(wrapped / 60))}:${pad2(wrapped % 60)}`;
};

export const formatTime12h = (time: string | null | undefined): string => {
    if (!time) return '--:--';
    const m = String(time).match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return String(time);
    let h = parseInt(m[1], 10);
    const min = m[2];
    if (h === 24) h = 0;
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${h}:${min} ${ampm}`;
};

export const safeDateStr = (val: any): string => {
    if (!val) return '';
    if (typeof val === 'string') {
        const s = val.trim();
        const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
        if (iso) {
            return `${iso[1]}-${pad2(parseInt(iso[2], 10))}-${pad2(parseInt(iso[3], 10))}`;
        }
        const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
        if (dmy) {
            const p1 = parseInt(dmy[1], 10);
            const p2 = parseInt(dmy[2], 10);
            // Assume DD/MM/YYYY when p1 > 12 or standard hospital regional format
            const day = p2 > 12 ? p2 : p1;
            const month = p2 > 12 ? p1 : p2;
            return `${dmy[3]}-${pad2(month)}-${pad2(day)}`;
        }
        return '';
    }
    if (val instanceof Date && !isNaN(val.getTime())) {
        return `${val.getFullYear()}-${pad2(val.getMonth() + 1)}-${pad2(val.getDate())}`;
    }
    if (typeof val === 'number' && val > 20000 && val < 80000) {
        // Excel serial date (1900 epoch with Lotus 1-2-3 leap-year offset)
        const utcDays = Math.floor(val - 25569);
        const dt = new Date(utcDays * 86400 * 1000);
        if (!isNaN(dt.getTime())) {
            return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
        }
    }
    if (val?.toDate) {
        const dt = val.toDate();
        return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
    }
    if (typeof val?.seconds === 'number') {
        const dt = new Date(val.seconds * 1000);
        return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
    }
    return '';
};

export const normalizeTimeValue = (raw: any): string | null => {
    if (raw === null || raw === undefined || raw === '') return null;

    // Excel numeric time fraction (0..1) or datetime serial
    if (typeof raw === 'number' && isFinite(raw)) {
        const frac = raw >= 1 ? raw - Math.floor(raw) : raw;
        if (frac < 0 || frac >= 1) return null;
        if (raw >= 1 && frac === 0) return null; // pure date serial
        const totalMins = Math.round(frac * 1440) % 1440;
        return minsToHHMM(totalMins);
    }

    if (raw instanceof Date && !isNaN(raw.getTime())) {
        return `${pad2(raw.getHours())}:${pad2(raw.getMinutes())}`;
    }

    const s = String(raw).trim();
    if (!s || s === '-' || s === '--' || s === '--:--' || s.toLowerCase() === 'null' || s.toLowerCase() === 'n/a') {
        return null;
    }

    // Check AM/PM format
    const ampmMatch = s.match(/(\d{1,2}):(\d{1,2})(?::\d{1,2})?\s*(am|pm|a\.m|p\.m|ص|م)/i);
    if (ampmMatch) {
        let h = parseInt(ampmMatch[1], 10);
        let m = parseInt(ampmMatch[2], 10);
        const mod = ampmMatch[3].toLowerCase();
        if (m >= 60) { h += Math.floor(m / 60); m = m % 60; }
        if ((mod.startsWith('p') || mod === 'م') && h < 12) h += 12;
        if ((mod.startsWith('a') || mod === 'ص') && h === 12) h = 0;
        return `${pad2(h % 24)}:${pad2(m)}`;
    }

    // Standard H:M or HH:MM or HH:MM:SS (also handles odd minutes like 20:63 -> 21:03)
    const hmMatch = s.match(/^(\d{1,2}):(\d{1,2})(?::\d{1,2})?$/);
    if (hmMatch) {
        let h = parseInt(hmMatch[1], 10);
        let m = parseInt(hmMatch[2], 10);
        if (m >= 60) {
            h += Math.floor(m / 60);
            m = m % 60;
        }
        return `${pad2(h % 24)}:${pad2(m)}`;
    }

    // Datetime string containing time
    const dtTime = s.match(/\d{4}[-/]\d{1,2}[-/]\d{1,2}[ T](\d{1,2}):(\d{2})/);
    if (dtTime) {
        return `${pad2(parseInt(dtTime[1], 10) % 24)}:${dtTime[2]}`;
    }

    return null;
};

const addDays = (dateStr: string, days: number): string => {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + days));
    return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
};

const getDayOfWeek = (dateStr: string): number => {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

const getWeekdayLabel = (dateStr: string): string => {
    const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return names[getDayOfWeek(dateStr)] || '';
};

const diffDays = (a: string, b: string): number => {
    const [ay, am, ad] = a.split('-').map(Number);
    const [by, bm, bd] = b.split('-').map(Number);
    const da = Date.UTC(ay, am - 1, ad);
    const db = Date.UTC(by, bm - 1, bd);
    return Math.round((db - da) / 86400000);
};

const enumerateDates = (start: string, end: string): string[] => {
    const res: string[] = [];
    if (!start || !end || start > end) return res;
    let cur = start;
    let guard = 0;
    while (cur <= end && guard < 120) {
        res.push(cur);
        cur = addDays(cur, 1);
        guard++;
    }
    return res;
};

const calcDurationHours = (startHHMM: string, endHHMM: string): number => {
    const s = toMins(startHHMM);
    let e = toMins(endHHMM);
    if (e <= s) e += 1440;
    return (e - s) / 60;
};

const circularTimeDiffMins = (a: number, b: number): number => {
    const d = Math.abs(a - b) % 1440;
    return Math.min(d, 1440 - d);
};

const median = (nums: number[]): number => {
    if (nums.length === 0) return 0;
    const sorted = [...nums].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
};

// Parse shift strings like "09:00-13:00 / 17:00-21:00" or "9am - 5pm"
export const parseMultiShiftsLocal = (text: string): ExpectedShift[] => {
    if (!text) return [];
    const cleanText = String(text).trim();
    const segments = cleanText.split(/[\/,]|\s+and\s+|&|\s+(?=\d{1,2}(?::\d{2})?\s*(?:am|pm|mn|noon))/i);
    const shifts: ExpectedShift[] = [];

    const convertTo24 = (timeStr: string): string | null => {
        if (!timeStr) return null;
        let s = timeStr.toLowerCase().trim().replace(/(\d+)\.(\d+)/, '$1:$2');
        if (/\b12\s*:?\s*0{0,2}\s*mn\b/.test(s) || s.includes('midnight') || s.includes('12mn')) return '24:00';
        if (/\b12\s*:?\s*0{0,2}\s*n\b/.test(s) || s.includes('noon')) return '12:00';
        let mod: 'am' | 'pm' | null = null;
        if (s.includes('pm') || s.includes('p.m') || s.includes('م') || s.includes('مساء')) mod = 'pm';
        else if (s.includes('am') || s.includes('a.m') || s.includes('ص') || s.includes('صباح')) mod = 'am';
        const clean = s.replace(/[^\d:]/g, '');
        const parts = clean.split(':');
        if (!parts[0]) return null;
        let h = parseInt(parts[0], 10);
        const m = parts[1] ? parseInt(parts[1], 10) : 0;
        if (isNaN(h) || isNaN(m)) return null;
        if (mod === 'pm' && h < 12) h += 12;
        if (mod === 'am' && h === 12) h = 0;
        if (h === 24) return '24:00';
        if (h > 24) return null;
        return `${pad2(h)}:${pad2(m)}`;
    };

    segments.forEach(seg => {
        const trimmed = seg.trim();
        if (!trimmed || trimmed.toLowerCase().includes('starting')) return;
        const rangeParts = trimmed.replace(/[()]/g, '').split(/\s*(?:[-–—]|\bto\b)\s*/i);
        if (rangeParts.length >= 2) {
            const s = convertTo24(rangeParts[0]);
            const e = convertTo24(rangeParts[rangeParts.length - 1]);
            if (s && e) shifts.push({ start: s, end: e });
        }
    });
    return shifts;
};

const isOffMarker = (text?: string): boolean => {
    if (!text) return false;
    const s = String(text).toLowerCase().trim();
    if (!s) return false;
    if (s.includes('إجازة') || s.includes('اجازة') || s.includes('راحة') || s.includes('أوف') || s.includes('اوف')) return true;
    // Match standalone "off" word so "office" / "officer" is NOT matched
    return /\boff\b/.test(s) || /\bday\s*off\b/.test(s) || /\bweekly\s*off\b/.test(s) || /\brest\s*day\b/.test(s);
};

// ============================================================================
// 1. SMART EXCEL PARSER (Auto-detects Total Time Card, headers, dates, times)
// ============================================================================

const makeExcelKey = (employeeId: string, employeeName: string): string => {
    const idClean = String(employeeId || '').trim().replace(/^0+(?=\d)/, '');
    const nameClean = normalizeStaffName(employeeName);
    if (idClean && nameClean) return `id:${idClean}|${nameClean}`;
    if (idClean) return `id:${idClean}`;
    return `nm:${nameClean}`;
};

const detectSheetExportDate = (sheetName: string): string | null => {
    const s = String(sheetName || '').trim();
    const m8 = s.match(/^(20\d{2})(\d{2})(\d{2})$/);
    if (m8) return `${m8[1]}-${m8[2]}-${m8[3]}`;
    const mIso = s.match(/(20\d{2})[-_](\d{2})[-_](\d{2})/);
    if (mIso) return `${mIso[1]}-${mIso[2]}-${mIso[3]}`;
    return null;
};

export const parseAttendanceExcelFile = async (file: File): Promise<ParsedAttendanceWorkbook> => {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array', cellDates: false, raw: true });
    const warnings: string[] = [];

    let chosenSheetName = workbook.SheetNames[0] || '';
    let bestRows: any[][] = [];

    // Prefer the first sheet containing valid date rows
    for (const sName of workbook.SheetNames) {
        const ws = workbook.Sheets[sName];
        const arr: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
        if (arr.length > 1) {
            const hasDate = arr.slice(0, 25).some(r => Array.isArray(r) && r.some(c => Boolean(safeDateStr(c))));
            if (hasDate) {
                chosenSheetName = sName;
                bestRows = arr;
                break;
            }
            if (bestRows.length === 0) {
                chosenSheetName = sName;
                bestRows = arr;
            }
        }
    }

    if (bestRows.length === 0) {
        throw new Error('ملف الإكسل فارغ أو لا يحتوي على صفوف قابلة للقراءة.');
    }

    const exportDate = detectSheetExportDate(chosenSheetName);

    // Default Total Time Card column indices (A..I)
    let cols = {
        employeeId: 0,
        employeeName: 1,
        department: 2,
        date: 3,
        weekday: 4,
        clockIn: 5,
        clockOut: 6,
        breakOut: 7,
        breakIn: 8,
    };
    let headerRowIndex = -1;
    let detectedFormat: ParsedAttendanceWorkbook['detectedFormat'] = 'total_time_card';

    // Scan first 20 rows for header labels
    const normalizeHeader = (v: any) => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
    for (let r = 0; r < Math.min(20, bestRows.length); r++) {
        const row = bestRows[r];
        if (!Array.isArray(row)) continue;
        const headers = row.map(normalizeHeader);

        const findIdx = (patterns: RegExp[]): number =>
            headers.findIndex(h => h.length > 0 && patterns.some(p => p.test(h)));

        const idxIn = findIdx([/^clock\s*in$/, /^check\s*in$/, /^time\s*in$/, /^in\s*time$/, /\bin\b/, /دخول/, /حضور/]);
        const idxOut = findIdx([/^clock\s*out$/, /^check\s*out$/, /^time\s*out$/, /^out\s*time$/, /\bout\b/, /خروج/, /انصراف/]);
        const idxDate = findIdx([/^date$/, /work\s*date/, /تاريخ/]);

        if (idxDate !== -1 && (idxIn !== -1 || idxOut !== -1)) {
            headerRowIndex = r;
            const idxEmpId = findIdx([/employee\s*id/, /emp\s*id/, /^id$/, /badge/, /user\s*id/, /ac-no/, /الرقم\s*الوظيفي/, /رقم\s*الموظف/]);
            const idxName = findIdx([/first\s*name/, /full\s*name/, /employee\s*name/, /^name$/, /^employee$/, /اسم\s*الموظف/, /الاسم/]);
            const idxDept = findIdx([/department/, /^dept$/, /section/, /القسم/]);
            const idxWeekday = findIdx([/weekday/, /week\s*day/, /^day$/, /اليوم/]);
            const idxBreakOut = findIdx([/break\s*out/, /break\s*start/, /out\s*break/, /بداية\s*استراحة/, /خروج\s*استراحة/]);
            const idxBreakIn = findIdx([/break\s*in/, /break\s*end/, /in\s*break/, /نهاية\s*استراحة/, /عودة\s*استراحة/]);

            cols = {
                employeeId: idxEmpId !== -1 ? idxEmpId : -1,
                employeeName: idxName !== -1 ? idxName : (idxEmpId === 0 ? 1 : 0),
                department: idxDept,
                date: idxDate,
                weekday: idxWeekday,
                clockIn: idxIn,
                clockOut: idxOut,
                breakOut: idxBreakOut,
                breakIn: idxBreakIn,
            };

            if (cols.clockIn === 5 && cols.clockOut === 6 && cols.breakOut === 7 && cols.breakIn === 8) {
                detectedFormat = 'total_time_card';
            } else if (cols.clockIn === 6 && cols.clockOut === 7 && (cols.breakOut === 9 || cols.breakIn === 10)) {
                detectedFormat = 'legacy_ghjk';
            } else {
                detectedFormat = 'auto_header';
            }
            break;
        }
    }

    if (headerRowIndex === -1) {
        // Fallback: detect by inspecting data rows for date + times
        warnings.push('لم يتم العثور على صف عناوين واضح — تم استخدام ترتيب أعمدة Total Time Card تلقائياً (A..I).');
    }

    const dataStart = headerRowIndex >= 0 ? headerRowIndex + 1 : 0;
    const rawMap = new Map<string, RawAttendanceRow>();
    const orderedKeys: string[] = [];
    const empMetaMap = new Map<string, ExcelEmployeeRef>();
    let duplicateRowsMerged = 0;

    let lastEmpId = '';
    let lastEmpName = '';
    let lastDept = '';

    for (let r = dataStart; r < bestRows.length; r++) {
        const row = bestRows[r];
        if (!Array.isArray(row) || row.every(c => c === '' || c === null || c === undefined)) continue;

        const rawId = cols.employeeId >= 0 ? String(row[cols.employeeId] ?? '').trim() : '';
        const rawName = cols.employeeName >= 0 ? String(row[cols.employeeName] ?? '').trim() : '';
        const rawDept = cols.department >= 0 ? String(row[cols.department] ?? '').trim() : '';

        // Skip repeated headers or summary footer rows
        if (
            /^first\s*name$/i.test(rawName) ||
            /^total\s*time\s*card$/i.test(rawName) ||
            /^employee\s*id$/i.test(rawId) ||
            /^total$/i.test(rawName)
        ) {
            continue;
        }

        // Detect date in expected column or scan entire row
        let dateStr = cols.date >= 0 ? safeDateStr(row[cols.date]) : '';
        if (!dateStr) {
            for (let c = 0; c < Math.min(row.length, 10); c++) {
                const candidate = safeDateStr(row[c]);
                if (candidate && /^20\d{2}-\d{2}-\d{2}$/.test(candidate)) {
                    dateStr = candidate;
                    break;
                }
            }
        }

        if (!dateStr) continue;

        if (rawId && !/^id$/i.test(rawId)) lastEmpId = rawId;
        if (rawName && rawName.length >= 2) lastEmpName = rawName;
        if (rawDept) lastDept = rawDept;

        const empId = rawId || lastEmpId;
        const empName = rawName || lastEmpName || (empId ? `ID #${empId}` : 'Unknown');
        const dept = rawDept || lastDept;

        const weekdayRaw = cols.weekday >= 0 ? String(row[cols.weekday] ?? '').trim() : '';
        const clockIn = cols.clockIn >= 0 ? normalizeTimeValue(row[cols.clockIn]) : null;
        const clockOut = cols.clockOut >= 0 ? normalizeTimeValue(row[cols.clockOut]) : null;
        const breakOut = cols.breakOut >= 0 ? normalizeTimeValue(row[cols.breakOut]) : null;
        const breakIn = cols.breakIn >= 0 ? normalizeTimeValue(row[cols.breakIn]) : null;

        // Collect all punches including any unexpected extra punch columns after Break In
        const rawPunches: string[] = [];
        [clockIn, clockOut, breakOut, breakIn].forEach(p => { if (p) rawPunches.push(p); });
        const maxCoreCol = Math.max(cols.clockIn, cols.clockOut, cols.breakOut, cols.breakIn, 8);
        for (let c = maxCoreCol + 1; c < Math.min(row.length, maxCoreCol + 6); c++) {
            const extraT = normalizeTimeValue(row[c]);
            if (extraT) rawPunches.push(extraT);
        }

        const excelKey = makeExcelKey(empId, empName);
        const recKey = `${excelKey}__${dateStr}`;

        if (rawMap.has(recKey)) {
            const existing = rawMap.get(recKey)!;
            if (!existing.clockIn && clockIn) existing.clockIn = clockIn;
            if (!existing.clockOut && clockOut) existing.clockOut = clockOut;
            if (!existing.breakOut && breakOut) existing.breakOut = breakOut;
            if (!existing.breakIn && breakIn) existing.breakIn = breakIn;
            rawPunches.forEach(p => existing.rawPunches.push(p));
            duplicateRowsMerged++;
        } else {
            rawMap.set(recKey, {
                rowIndex: r + 1,
                employeeId: empId,
                employeeName: empName,
                department: dept,
                date: dateStr,
                weekday: weekdayRaw || getWeekdayLabel(dateStr),
                clockIn,
                clockOut,
                breakOut,
                breakIn,
                rawPunches,
            });
            orderedKeys.push(recKey);
        }

        if (!empMetaMap.has(excelKey)) {
            empMetaMap.set(excelKey, {
                excelKey,
                employeeId: empId,
                employeeName: empName,
                department: dept,
                rowCount: 0,
                punchedDays: 0,
            });
        }
    }

    const rows = orderedKeys.map(k => rawMap.get(k)!);
    if (rows.length === 0) {
        throw new Error('لم يتم العثور على أي سجلات حضور صالحة تحتوي على تواريخ في ملف الإكسل.');
    }

    rows.forEach(r => {
        const key = makeExcelKey(r.employeeId, r.employeeName);
        const meta = empMetaMap.get(key);
        if (meta) {
            meta.rowCount++;
            if (r.rawPunches.length > 0) meta.punchedDays++;
        }
    });

    const uniqueDates = Array.from(new Set(rows.map(r => r.date))).sort();
    const startDate = uniqueDates[0];
    const endDate = uniqueDates[uniqueDates.length - 1];
    const allDates = enumerateDates(startDate, endDate);

    if (duplicateRowsMerged > 0) {
        warnings.push(`تم دمج ${duplicateRowsMerged} صفوف مكررة لنفس الموظف واليوم تلقائياً دون فقدان أي بصمة.`);
    }

    return {
        fileName: file.name,
        sheetName: chosenSheetName,
        exportDate,
        startDate,
        endDate,
        allDates,
        rows,
        employees: Array.from(empMetaMap.values()),
        detectedFormat,
        detectedColumns: cols,
        duplicateRowsMerged,
        warnings,
    };
};

// ============================================================================
// 2. SMART EMPLOYEE MATCHING (Excel ↔ System Users)
// ============================================================================

const tokenizeName = (text: string): string[] => {
    const norm = normalizeStaffName(text)
        .replace(/[^a-z0-9\u0600-\u06FF\s]/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return norm
        .split(' ')
        .map(t => t.trim())
        .filter(t => t.length >= 2); // ignores middle initials like "T" in "ABIGAIL T MANABILANG"
};

const normEmpNo = (val?: string | number | null): string => {
    if (val === null || val === undefined) return '';
    return String(val).trim().replace(/^0+(?=\d)/, '').toLowerCase();
};

export const matchExcelEmployees = (
    excelEmployees: ExcelEmployeeRef[],
    users: User[],
    manualLinks: Record<string, string> = {}
): Record<string, EmployeeMatchResult> => {
    const result: Record<string, EmployeeMatchResult> = {};
    const userById = new Map<string, User>();
    users.forEach(u => {
        userById.set(u.id, u);
        if (u.uid) userById.set(u.uid, u);
    });

    excelEmployees.forEach(emp => {
        const base: EmployeeMatchResult = {
            excelKey: emp.excelKey,
            excelId: emp.employeeId,
            excelName: emp.employeeName,
            excelDepartment: emp.department,
            user: null,
            matchMethod: 'unmatched',
            confidence: 0,
        };

        // 1. Manual link override
        const manualUid = manualLinks[emp.excelKey];
        if (manualUid && userById.has(manualUid)) {
            result[emp.excelKey] = {
                ...base,
                user: userById.get(manualUid)!,
                matchMethod: 'manual',
                confidence: 100,
            };
            return;
        }

        // 2. Exact Employee Number match
        const empNo = normEmpNo(emp.employeeId);
        if (empNo) {
            const foundByNo = users.find(u => {
                const uNo = normEmpNo(u.employeeNumber || (u as any).empId || (u as any).biometricId);
                return uNo && uNo === empNo;
            });
            if (foundByNo) {
                result[emp.excelKey] = {
                    ...base,
                    user: foundByNo,
                    matchMethod: 'emp_number',
                    confidence: 100,
                };
                return;
            }
        }

        // 3. Exact normalized name match
        const normExcel = normalizeStaffName(emp.employeeName);
        if (normExcel) {
            const exact = users.find(u => normalizeStaffName(u.name) === normExcel);
            if (exact) {
                result[emp.excelKey] = {
                    ...base,
                    user: exact,
                    matchMethod: 'exact_name',
                    confidence: 98,
                };
                return;
            }
        }

        // 4. Token-set fuzzy match (handles middle initials, swapped words, extra spaces)
        const excelTokens = tokenizeName(emp.employeeName);
        if (excelTokens.length >= 2) {
            let bestUser: User | null = null;
            let bestScore = 0;

            users.forEach(u => {
                const uTokens = tokenizeName(u.name || '');
                if (uTokens.length === 0) return;
                const uSet = new Set(uTokens);
                const eSet = new Set(excelTokens);

                let exactShared = 0;
                excelTokens.forEach(et => {
                    if (uSet.has(et)) exactShared++;
                });

                // Also allow prefix/spelling minor match for compound names (e.g. "ALHARBI" vs "AL HARBI")
                const eCompact = excelTokens.join('');
                const uCompact = uTokens.join('');
                const compactEq = eCompact.length >= 6 && eCompact === uCompact;

                if (compactEq) {
                    if (96 > bestScore) {
                        bestScore = 96;
                        bestUser = u;
                    }
                    return;
                }

                // Check concatenated adjacent tokens (e.g., "AL HARBI" ↔ "ALHARBI")
                if (exactShared < Math.min(eSet.size, uSet.size)) {
                    let softShared = 0;
                    excelTokens.forEach(et => {
                        if (uSet.has(et) || (et.length >= 4 && uCompact.includes(et))) softShared++;
                    });
                    if (softShared >= 2 && softShared === Math.min(eSet.size, uSet.size)) {
                        const score = Math.round((softShared / Math.max(eSet.size, uSet.size)) * 88);
                        if (score >= 70 && score > bestScore) {
                            bestScore = score;
                            bestUser = u;
                        }
                    }
                }

                // Strict requirement: at least 2 shared tokens AND majority overlap
                const overlap = exactShared / Math.max(eSet.size, uSet.size);
                const minRatio = exactShared / Math.min(eSet.size, uSet.size);
                if (exactShared >= 2 && (overlap >= 0.65 || minRatio === 1)) {
                    const score = Math.round(70 + overlap * 25);
                    if (score > bestScore) {
                        bestScore = score;
                        bestUser = u;
                    }
                }
            });

            if (bestUser && bestScore >= 75) {
                result[emp.excelKey] = {
                    ...base,
                    user: bestUser,
                    matchMethod: 'fuzzy_name',
                    confidence: bestScore,
                };
                return;
            }
        }

        result[emp.excelKey] = base;
    });

    return result;
};

// ============================================================================
// 3. EXPECTED SCHEDULE / LEAVE / ACTION RESOLVER
// ============================================================================

const isLeaveApproved = (leave: any): boolean => {
    const s = String(leave?.status || '').toLowerCase();
    return (
        s === 'approved' ||
        s === 'approvedbymanager' ||
        s === 'approvedbysupervisor' ||
        s === 'accepted' ||
        leave?.managerApproval?.approved === true ||
        (leave?.supervisorApproval?.approved === true && !leave?.hasManagers)
    );
};

export const resolveExpectedDay = (
    user: User | null,
    dateStr: string,
    schedules: Schedule[],
    approvedLeaves: LeaveRequest[],
    actions: ActionLog[],
    settings: SmartAttendanceSettings
): ResolvedExpectedDay => {
    const dow = getDayOfWeek(dateStr);
    const isFriday = dow === 5;

    const emptyBase: ResolvedExpectedDay = {
        kind: isFriday && settings.treatFridayAsOffByDefault ? 'friday_off' : 'unscheduled',
        shifts: [],
        expectedHours: 0,
        shiftLabel: isFriday && settings.treatFridayAsOffByDefault ? 'جمعة (راحة افتراضية)' : 'غير مجدول بالنظام',
        locationLabel: '-',
        source: isFriday && settings.treatFridayAsOffByDefault ? 'default_friday' : 'none',
        isSwap: false,
        isExtended: false,
        isRamadan: false,
        isException: false,
        permissionHours: 0,
        permissionWindows: [],
    };

    if (!user) return emptyBase;

    const userIds = new Set<string>([user.id, user.uid].filter(Boolean) as string[]);

    // 0A. Approved Leave Requests
    const matchingLeave = approvedLeaves.find(lv => {
        const lid = (lv as any).from || lv.userId || (lv as any).employeeId;
        if (!lid || !userIds.has(lid)) return false;
        if (!isLeaveApproved(lv)) return false;
        const from = safeDateStr(lv.startDate || (lv as any).fromDate);
        const to = safeDateStr(lv.endDate || (lv as any).toDate || from);
        if (!from) return false;
        return dateStr >= from && dateStr <= (to || from);
    });

    if (matchingLeave) {
        const typeRaw = String(matchingLeave.typeOfLeave || (matchingLeave as any).type || 'إجازة').toLowerCase();
        const isSick = typeRaw.includes('sick') || typeRaw.includes('مرض');
        return {
            ...emptyBase,
            kind: isSick ? 'sick_leave' : 'leave',
            shiftLabel: isSick ? 'إجازة مرضية معتمدة' : `إجازة معتمدة (${matchingLeave.typeOfLeave || 'سنوية'})`,
            source: 'leave_request',
            leaveType: matchingLeave.typeOfLeave || (isSick ? 'Sick Leave' : 'Leave'),
            actionNote: matchingLeave.reason || '',
        };
    }

    // 0B. Actions overlapping this date (may be leave, mission, suspension, permission, delay, violation)
    const dayActions = actions.filter(act => {
        const aid = act.employeeId || act.from || (act as any).userId;
        if (!aid || !userIds.has(aid)) return false;
        const from = safeDateStr(act.fromDate || (act as any).startDate);
        const to = safeDateStr(act.toDate || (act as any).endDate || from);
        if (!from) return false;
        return dateStr >= from && dateStr <= (to || from);
    });

    let permissionHours = 0;
    const permissionWindows: { from: string; to: string }[] = [];
    let hasViolationAction = false;
    let hasDelayAction = false;
    let actionNote = '';

    for (const act of dayActions) {
        const t = String(act.type || '').toLowerCase();
        if (act.description) actionNote = actionNote ? `${actionNote} | ${act.description}` : act.description;

        const isSick = t.includes('sick') || t.includes('مرض');
        const isLeave = isSick || t.includes('annual') || t.includes('emergency') || t.includes('casual') ||
            t.includes('regular') || t.includes('سنو') || t.includes('طارئ') || t.includes('عارض') ||
            (t.includes('leave') && !t.includes('early')) || t.includes('إجازة') || t.includes('اجازة');

        if (isLeave) {
            return {
                ...emptyBase,
                kind: isSick ? 'sick_leave' : 'leave',
                shiftLabel: isSick ? 'إجازة مرضية مسجلة' : 'إجازة مسجلة بالإجراءات',
                source: 'action_log',
                leaveType: act.type,
                actionNote: act.description,
            };
        }

        if (t.includes('suspension') || t.includes('إيقاف') || t.includes('ايقاف')) {
            return {
                ...emptyBase,
                kind: 'suspended',
                shiftLabel: 'إيقاف عن العمل',
                source: 'action_log',
                actionNote: act.description,
            };
        }

        if (t.includes('mission') || t.includes('مأمورية') || t.includes('مامورية') || t.includes('task')) {
            return {
                ...emptyBase,
                kind: 'mission',
                shiftLabel: 'مأمورية عمل رسمية',
                source: 'action_log',
                actionNote: act.description,
            };
        }

        if (t.includes('justified') || t.includes('excused') || (t.includes('غياب') && t.includes('مبرر'))) {
            return {
                ...emptyBase,
                kind: 'justified_absence',
                shiftLabel: 'غياب مبرر بإذن',
                source: 'action_log',
                actionNote: act.description,
            };
        }

        if (t.includes('permission') || t.includes('إذن') || t.includes('اذن') || t.includes('تصريح')) {
            const hrs = Number(act.hours);
            if (!isNaN(hrs) && hrs > 0) {
                permissionHours += hrs;
            } else if (act.timeFrom && act.timeTo) {
                permissionHours += calcDurationHours(act.timeFrom, act.timeTo);
            } else {
                permissionHours += 1;
            }
            if (act.timeFrom && act.timeTo) {
                permissionWindows.push({ from: act.timeFrom, to: act.timeTo });
            }
        } else if (t.includes('delay') || t.includes('late') || t.includes('تأخير')) {
            hasDelayAction = true;
        } else if (t.includes('violation') || t.includes('مخالفة') || t.includes('warning') || t.includes('deduction')) {
            hasViolationAction = true;
        }
    }

    // 1. Exact Date Schedule (highest priority: Swap / Extended Pool / Rotating OFF / Exception / Holiday)
    const userSchedules = schedules.filter(s => userIds.has(s.userId));
    const exactDocs = userSchedules.filter(s => s.date === dateStr);

    if (exactDocs.length > 0) {
        // Prefer Swap > Exception > Extended > others if multiple exist for same date
        exactDocs.sort((a, b) => {
            const score = (x: Schedule) => {
                const txt = `${x.locationId || ''} ${x.note || ''}`.toLowerCase();
                if (txt.includes('swap')) return 4;
                if (x.isException) return 3;
                if (x.isExtendedPool || x.isRotatingOff) return 2;
                return 1;
            };
            const diff = score(b) - score(a);
            if (diff !== 0) return diff;
            const at = a.createdAt?.seconds || 0;
            const bt = b.createdAt?.seconds || 0;
            return bt - at;
        });

        const exact = exactDocs[0];
        const loc = exact.locationId || '';
        const note = exact.note || '';
        const isSwap = /swap/i.test(loc) || /swap/i.test(note);
        const isLeaveDoc = loc === 'LEAVE_ACTION';

        if (isLeaveDoc) {
            return {
                ...emptyBase,
                kind: /sick|مرض/i.test(note) ? 'sick_leave' : 'leave',
                shiftLabel: note || 'إجازة مسجلة بالجدول',
                locationLabel: loc,
                source: 'exact_schedule',
                permissionHours,
                permissionWindows,
                actionNote,
            };
        }

        if (
            exact.isRotatingOff ||
            exact.scheduledHours === 0 ||
            isOffMarker(loc) ||
            isOffMarker(note)
        ) {
            return {
                ...emptyBase,
                kind: isFriday ? 'friday_off' : 'off',
                shiftLabel: exact.isRotatingOff ? 'أوف تدويري (OFF)' : (note || 'يوم راحة (OFF)'),
                locationLabel: loc || '-',
                source: 'exact_schedule',
                isSwap,
                isExtended: Boolean(exact.isExtendedPool),
                isRamadan: Boolean(exact.isRamadan),
                isException: Boolean(exact.isException),
                permissionHours,
                permissionWindows,
                actionNote,
            };
        }

        const shifts = (exact.shifts && exact.shifts.length > 0)
            ? exact.shifts.filter(s => s?.start && s?.end)
            : parseMultiShiftsLocal(exact.shiftTime || note);

        if (shifts.length > 0) {
            const expectedHours = exact.scheduledHours && exact.scheduledHours > 0
                ? exact.scheduledHours
                : shifts.reduce((sum, s) => sum + calcDurationHours(s.start, s.end), 0);

            return {
                kind: 'work',
                shifts,
                expectedHours,
                shiftLabel: shifts.map(s => `${formatTime12h(s.start)}–${formatTime12h(s.end)}`).join(' + '),
                locationLabel: loc && loc !== 'common_duty' ? loc : (note || '-'),
                source: 'exact_schedule',
                isSwap,
                isExtended: Boolean(exact.isExtendedPool),
                isRamadan: Boolean(exact.isRamadan),
                isException: Boolean(exact.isException),
                permissionHours,
                permissionWindows,
                hasViolationAction,
                hasDelayAction,
                actionNote,
            };
        }
    }

    // 2. Recurring Schedule matching validFrom..validTo (or month fallback)
    const targetMonth = dateStr.slice(0, 7);
    const applicable = userSchedules.filter(sch => {
        if (sch.date) return false;
        if (sch.validFrom && dateStr < sch.validFrom) return false;
        if (sch.validTo && dateStr > sch.validTo) return false;
        if (!sch.validFrom && !sch.validTo && sch.month && sch.month !== targetMonth) return false;

        const txt = `${sch.locationId || ''} ${sch.note || ''}`.toLowerCase();
        const isFriDoc = txt.includes('friday') || txt.includes('جمعة') || txt.includes('جمعه');
        const isHolidayDoc = txt.includes('holiday') || txt.includes('عيد') || txt.includes('إجازة رسمية');

        if (isHolidayDoc) return false; // Holiday docs use exact date
        if (isFriday) return isFriDoc;
        return !isFriDoc;
    });

    if (applicable.length > 0) {
        applicable.sort((a, b) => {
            const aRange = Boolean(a.validFrom || a.validTo) ? 1 : 0;
            const bRange = Boolean(b.validFrom || b.validTo) ? 1 : 0;
            if (bRange !== aRange) return bRange - aRange;
            const at = a.createdAt?.seconds || 0;
            const bt = b.createdAt?.seconds || 0;
            return bt - at;
        });

        const chosen = applicable[0];
        const loc = chosen.locationId || '';
        const note = chosen.note || '';

        if (isOffMarker(loc) || isOffMarker(note)) {
            return {
                ...emptyBase,
                kind: isFriday ? 'friday_off' : 'off',
                shiftLabel: note || 'يوم راحة (OFF)',
                locationLabel: loc || '-',
                source: 'recurring_schedule',
                isRamadan: Boolean(chosen.isRamadan),
                permissionHours,
                permissionWindows,
                actionNote,
            };
        }

        const shifts = (chosen.shifts && chosen.shifts.length > 0)
            ? chosen.shifts.filter(s => s?.start && s?.end)
            : parseMultiShiftsLocal(chosen.shiftTime || note);

        if (shifts.length > 0) {
            const expectedHours = shifts.reduce((sum, s) => sum + calcDurationHours(s.start, s.end), 0);
            return {
                kind: 'work',
                shifts,
                expectedHours,
                shiftLabel: shifts.map(s => `${formatTime12h(s.start)}–${formatTime12h(s.end)}`).join(' + '),
                locationLabel: loc && loc !== 'common_duty' ? loc : (note || '-'),
                source: 'recurring_schedule',
                isSwap: false,
                isExtended: false,
                isRamadan: Boolean(chosen.isRamadan),
                isException: false,
                permissionHours,
                permissionWindows,
                hasViolationAction,
                hasDelayAction,
                actionNote,
            };
        }
    }

    // 3. No schedule found — return Friday OFF (if default enabled) or unscheduled
    return {
        ...emptyBase,
        permissionHours,
        permissionWindows,
        hasViolationAction,
        hasDelayAction,
        actionNote,
    };
};

// ============================================================================
// 4. PRECAUTION-RICH ATTENDANCE RECONSTRUCTION & COMPARISON ENGINE
// ============================================================================

interface WorkingDayRow extends RawAttendanceRow {
    excelKey: string;
    expected: ResolvedExpectedDay;
    extraCarryOverOut?: string | null;
    stolenEarlyInAsPrevOut?: string | null;
    hadNextDayCarryOver?: boolean;
}

const dedupeClosePunches = (punches: string[], minGapMins: number): { cleaned: string[]; removedCount: number } => {
    if (punches.length <= 1) return { cleaned: [...punches], removedCount: 0 };
    const sorted = [...punches].sort((a, b) => toMins(a) - toMins(b));
    const cleaned: string[] = [sorted[0]];
    let removedCount = 0;

    for (let i = 1; i < sorted.length; i++) {
        const prevM = toMins(cleaned[cleaned.length - 1]);
        const currM = toMins(sorted[i]);
        if (Math.abs(currM - prevM) <= minGapMins) {
            removedCount++;
        } else {
            cleaned.push(sorted[i]);
        }
    }
    return { cleaned, removedCount };
};

// Sort punches relative to a shift that might cross midnight (e.g., 12:32, 17:00, 00:05)
const sortPunchesForPossibleMidnight = (
    punches: string[],
    expectedShifts: ExpectedShift[]
): { time: string; extMins: number; isNextDay: boolean }[] => {
    const hasLateOrNightShift = expectedShifts.some(s => toMins(s.start) >= 660 && (toMins(s.end) <= 420 || toMins(s.end) === 1440 || toMins(s.end) < toMins(s.start)));
    const hasAfternoonPunch = punches.some(p => toMins(p) >= 660); // >= 11:00
    const hasEarlyPunch = punches.some(p => toMins(p) <= 390);     // <= 06:30

    const shiftCrossesMidnight = hasLateOrNightShift || (
        expectedShifts.length === 0 && hasAfternoonPunch && hasEarlyPunch
    );

    // Special guard: if morning-like shift (starts 07:00..10:30) and early punch is 00:00..03:30 + out is ~15:00..19:00,
    // DO NOT treat 00:57 as next-day checkout! Keep it at its literal time so the Device Clock Anomaly detector catches it!
    const isMorningShiftPattern = expectedShifts.some(s => toMins(s.start) >= 420 && toMins(s.start) <= 630 && toMins(s.end) <= 1140);
    const hasEveningOutAround17 = punches.some(p => {
        const m = toMins(p);
        return m >= 900 && m <= 1140; // 15:00..19:00
    });
    const looksLikeDeviceEarlyInAnomaly = (isMorningShiftPattern || expectedShifts.length === 0) &&
        hasEarlyPunch && hasEveningOutAround17 && !hasLateOrNightShift &&
        punches.length === 2;

    const mapped = punches.map(t => {
        const m = toMins(t);
        const isNextDay = !looksLikeDeviceEarlyInAnomaly && shiftCrossesMidnight && m <= 390 && hasAfternoonPunch;
        return { time: t, extMins: isNextDay ? m + 1440 : m, isNextDay };
    });

    mapped.sort((a, b) => a.extMins - b.extMins);
    return mapped;
};

// Detect if an employee has a normal baseline Clock In / Clock Out (used even if unscheduled!)
const inferEmployeeBaseline = (rows: WorkingDayRow[]): { medianIn: number | null; medianOut: number | null; typicalHours: number | null } => {
    const ins: number[] = [];
    const outs: number[] = [];
    const spans: number[] = [];

    rows.forEach(r => {
        if (r.rawPunches.length < 2) return;
        const sorted = [...r.rawPunches].sort((a, b) => toMins(a) - toMins(b));
        const first = toMins(sorted[0]);
        const last = toMins(sorted[sorted.length - 1]);
        const span = (last - first) / 60;
        // Only use plausible normal-length shifts (5..13.5h) to build the employee's baseline
        if (span >= 5 && span <= 13.5 && first >= 300) {
            ins.push(first);
            outs.push(last);
            spans.push(span);
        }
    });

    if (ins.length < 2) return { medianIn: null, medianOut: null, typicalHours: null };
    return {
        medianIn: median(ins),
        medianOut: median(outs),
        typicalHours: median(spans),
    };
};

// Helper: Match app attendance logs to a specific employee + date
const getAppPunchesForDay = (
    user: User | null,
    dateStr: string,
    appLogs: AttendanceLog[]
): { type: 'IN' | 'OUT'; time: string }[] => {
    if (!user || appLogs.length === 0) return [];
    const ids = new Set<string>([user.id, user.uid].filter(Boolean) as string[]);
    const list = appLogs.filter(l => {
        if (!ids.has(l.userId)) return false;
        const ld = l.date || safeDateStr(l.timestamp);
        return ld === dateStr;
    });

    const formatted = list.map(l => {
        let dt: Date | null = null;
        if (l.timestamp?.toDate) dt = l.timestamp.toDate();
        else if (typeof l.timestamp?.seconds === 'number') dt = new Date(l.timestamp.seconds * 1000);
        else if (l.clientTimestamp?.toDate) dt = l.clientTimestamp.toDate();
        else if (typeof l.clientTimestamp?.seconds === 'number') dt = new Date(l.clientTimestamp.seconds * 1000);
        else if (l.timestamp) dt = new Date(l.timestamp);

        const time = dt && !isNaN(dt.getTime())
            ? `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`
            : '--:--';
        return { type: l.type, time, ms: dt?.getTime() || 0 };
    });

    formatted.sort((a, b) => a.ms - b.ms);
    return formatted.map(x => ({ type: x.type, time: x.time }));
};

export const runSmartAttendanceComparison = (
    workbook: ParsedAttendanceWorkbook,
    users: User[],
    schedules: Schedule[],
    approvedLeaves: LeaveRequest[],
    actions: ActionLog[],
    appLogs: AttendanceLog[],
    settings: SmartAttendanceSettings,
    manualLinks: Record<string, string> = {}
): SmartComparisonReport => {
    const todayStr = safeDateStr(new Date());
    const effectiveExportDate = workbook.exportDate || (workbook.endDate === todayStr ? todayStr : null);

    const matchMap = matchExcelEmployees(workbook.employees, users, manualLinks);

    // Group raw rows by employee key
    const empRowMap = new Map<string, WorkingDayRow[]>();
    workbook.employees.forEach(emp => empRowMap.set(emp.excelKey, []));

    workbook.rows.forEach(row => {
        const key = makeExcelKey(row.employeeId, row.employeeName);
        const match = matchMap[key];
        const expected = settings.compareWithSchedule
            ? resolveExpectedDay(match?.user || null, row.date, schedules, approvedLeaves, actions, settings)
            : {
                kind: (getDayOfWeek(row.date) === 5 && settings.treatFridayAsOffByDefault ? 'friday_off' : 'unscheduled') as ExpectedDayKind,
                shifts: [],
                expectedHours: settings.defaultShiftHours,
                shiftLabel: 'مقارنة الجدول معطلة',
                locationLabel: '-',
                source: 'none' as const,
                isSwap: false,
                isExtended: false,
                isRamadan: false,
                isException: false,
                permissionHours: 0,
                permissionWindows: [],
            };

        if (!empRowMap.has(key)) empRowMap.set(key, []);
        empRowMap.get(key)!.push({
            ...row,
            excelKey: key,
            expected,
        });
    });

    const employeeSummaries: ComparedEmployeeSummary[] = [];

    workbook.employees.forEach(emp => {
        const match = matchMap[emp.excelKey];
        const user = match?.user || null;
        const rows = empRowMap.get(emp.excelKey) || [];
        rows.sort((a, b) => a.date.localeCompare(b.date));

        // Fill any missing dates in range so scheduled absences aren't silently dropped
        const existingDateSet = new Set(rows.map(r => r.date));
        workbook.allDates.forEach(d => {
            if (!existingDateSet.has(d)) {
                rows.push({
                    rowIndex: -1,
                    employeeId: emp.employeeId,
                    employeeName: emp.employeeName,
                    department: emp.department,
                    date: d,
                    weekday: getWeekdayLabel(d),
                    clockIn: null,
                    clockOut: null,
                    breakOut: null,
                    breakIn: null,
                    rawPunches: [],
                    excelKey: emp.excelKey,
                    expected: settings.compareWithSchedule
                        ? resolveExpectedDay(user, d, schedules, approvedLeaves, actions, settings)
                        : {
                            kind: (getDayOfWeek(d) === 5 && settings.treatFridayAsOffByDefault ? 'friday_off' : 'unscheduled') as ExpectedDayKind,
                            shifts: [],
                            expectedHours: 0,
                            shiftLabel: 'غير مجدول',
                            locationLabel: '-',
                            source: 'none' as const,
                            isSwap: false,
                            isExtended: false,
                            isRamadan: false,
                            isException: false,
                            permissionHours: 0,
                            permissionWindows: [],
                        },
                });
            }
        });
        rows.sort((a, b) => a.date.localeCompare(b.date));

        // Cross-midnight look-ahead: steal next day's early punch (< 07:00) ONLY if today has an open evening/night shift
        for (let i = 0; i < rows.length - 1; i++) {
            const curr = rows[i];
            const next = rows[i + 1];
            if (diffDays(curr.date, next.date) !== 1) continue;
            if (curr.rawPunches.length === 0 || next.rawPunches.length === 0) continue;

            const currLastMins = Math.max(...curr.rawPunches.map(p => toMins(p)));
            const hasOnlyOneOrOpenEvening = curr.rawPunches.length % 2 === 1 && currLastMins >= 720; // >= 12:00 PM
            const currExpectsMidnight = curr.expected.shifts.some(s => toMins(s.end) < toMins(s.start) || toMins(s.end) === 1440);
            const nextEarly = [...next.rawPunches].sort((a, b) => toMins(a) - toMins(b))[0];
            const nextEarlyMins = toMins(nextEarly);

            if ((hasOnlyOneOrOpenEvening || currExpectsMidnight) && nextEarlyMins < 420) { // < 07:00
                // Safety check: don't steal if next day looks like a device-clock anomaly morning shift (e.g. 00:57 -> 17:10)
                const nextHasNormalEnd = next.rawPunches.some(p => toMins(p) >= 900 && toMins(p) <= 1140);
                const nextIsMorningShift = next.expected.shifts.some(s => toMins(s.start) >= 420 && toMins(s.start) <= 630);
                if (next.rawPunches.length === 2 && nextHasNormalEnd && (nextIsMorningShift || !currExpectsMidnight)) {
                    continue;
                }
                curr.extraCarryOverOut = nextEarly;
                curr.hadNextDayCarryOver = true;
                next.stolenEarlyInAsPrevOut = nextEarly;
            }
        }

        // Build employee baseline pattern for smart anomaly & split-shift detection (even if unscheduled!)
        const baseline = inferEmployeeBaseline(rows);
        const fourPunchSplitDays = rows.filter(r => {
            if (r.rawPunches.length < 4) return false;
            const s = [...r.rawPunches].sort((a, b) => toMins(a) - toMins(b));
            return ((toMins(s[2]) - toMins(s[1])) / 60) >= 2;
        }).length;
        const inferredIsSplit = fourPunchSplitDays >= 2;

        const comparedRecords: ComparedDailyRecord[] = [];
        const anomalyOffsets: number[] = [];

        rows.forEach(row => {
            const precautions: PrecautionFlag[] = [];
            const expected = row.expected;
            const isFriday = getDayOfWeek(row.date) === 5;
            const isExportOrToday = settings.protectExportDayIncomplete &&
                (row.date === effectiveExportDate || row.date === todayStr);

            // Effective punches on this row (excluding any early punch moved to yesterday's night shift, adding any stolen from tomorrow)
            const workingRaw = row.rawPunches.filter((p, idx, arr) => {
                if (!row.stolenEarlyInAsPrevOut) return true;
                // remove only the first matching occurrence
                const firstIdx = arr.indexOf(row.stolenEarlyInAsPrevOut);
                return idx !== firstIdx;
            });

            if (row.stolenEarlyInAsPrevOut) {
                precautions.push({
                    code: 'cross_midnight_next_day',
                    severity: 'info',
                    labelAr: 'خروج لوردية أمس',
                    labelEn: 'Prev-day exit moved',
                    detailAr: `تم نقل بصمة ${formatTime12h(row.stolenEarlyInAsPrevOut)} لإنهاء شفت اليوم السابق.`,
                });
            }

            if (row.hadNextDayCarryOver && row.extraCarryOverOut) {
                precautions.push({
                    code: 'cross_midnight_next_day',
                    severity: 'info',
                    labelAr: '+ خروج اليوم التالي',
                    labelEn: '+ Next-day exit',
                    detailAr: `تم دمج بصمة الخروج ${formatTime12h(row.extraCarryOverOut)} من اليوم التالي.`,
                });
            }

            // 1. Deduplicate bounce/double punches
            const { cleaned: dedupedPunches, removedCount } = dedupeClosePunches(workingRaw, settings.duplicatePunchMinutes);
            if (removedCount > 0) {
                precautions.push({
                    code: 'duplicate_punch_removed',
                    severity: 'info',
                    labelAr: `حذف ${removedCount} بصمة مكررة`,
                    labelEn: `${removedCount} duplicate(s) filtered`,
                    detailAr: `تم تجاهل بصمات متتابعة خلال أقل من ${settings.duplicatePunchMinutes} دقائق لمنع تشويش الحساب.`,
                });
            }

            // 2. Sort chronologically (aware of cross-midnight shifts!)
            const sortedPunches = sortPunchesForPossibleMidnight(dedupedPunches, expected.shifts);
            if (row.extraCarryOverOut) {
                sortedPunches.push({
                    time: row.extraCarryOverOut,
                    extMins: toMins(row.extraCarryOverOut) + 1440,
                    isNextDay: true,
                });
            }

            // Check same-row cross-midnight
            if (sortedPunches.some(p => p.isNextDay) && !row.hadNextDayCarryOver) {
                precautions.push({
                    code: 'cross_midnight_same_row',
                    severity: 'info',
                    labelAr: 'عبور منتصف الليل',
                    labelEn: 'Cross-midnight shift',
                    detailAr: 'تم احتساب بصمة الخروج بعد منتصف الليل (+24 ساعة) تلقائياً.',
                });
            }

            // 3. App Attendance Logs cross-check
            const appPunches = settings.crossCheckAppLogs ? getAppPunchesForDay(user, row.date, appLogs) : [];

            // 4. Device Clock / Timezone Offset Anomaly Detection (e.g. LAYAN ALGARNI: 00:57 -> 17:10 vs baseline 09:00 -> 17:00!)
            let hasDeviceAnomaly = false;
            let suggestedClockIn: string | null = null;
            let anomalyOffsetHours: number | undefined;

            if (settings.detectDeviceClockAnomaly && sortedPunches.length >= 2) {
                const firstP = sortedPunches[0];
                const lastP = sortedPunches[sortedPunches.length - 1];
                const rawSpanHrs = (lastP.extMins - firstP.extMins) / 60;

                const refStartMins = expected.shifts.length > 0
                    ? toMins(expected.shifts[0].start)
                    : baseline.medianIn;
                const refEndMins = expected.shifts.length > 0
                    ? (toMins(expected.shifts[expected.shifts.length - 1].end) <= toMins(expected.shifts[0].start)
                        ? toMins(expected.shifts[expected.shifts.length - 1].end) + 1440
                        : toMins(expected.shifts[expected.shifts.length - 1].end))
                    : baseline.medianOut;

                if (refStartMins !== null && refEndMins !== null && firstP.extMins < 300) { // Punch between 00:00 and 04:59
                    const inEarlyDiffHrs = (refStartMins - firstP.extMins) / 60;
                    const outDiffHrs = Math.abs(lastP.extMins - refEndMins) / 60;
                    const refDurationHrs = (refEndMins - refStartMins) / 60;

                    if (
                        rawSpanHrs > Math.max(13.5, refDurationHrs + 4) &&
                        inEarlyDiffHrs >= 5 &&
                        inEarlyDiffHrs <= 11 &&
                        outDiffHrs <= 2.5
                    ) {
                        hasDeviceAnomaly = true;
                        const roundedOffset = Math.round(inEarlyDiffHrs);
                        anomalyOffsetHours = roundedOffset;
                        suggestedClockIn = minsToHHMM(firstP.extMins + roundedOffset * 60);
                        anomalyOffsets.push(roundedOffset);
                        precautions.push({
                            code: 'device_clock_offset',
                            severity: 'critical',
                            labelAr: `خلل ساعة بصمة (~${roundedOffset}س)`,
                            labelEn: `Device clock anomaly (~-${roundedOffset}h)`,
                            detailAr: `دخول ${formatTime12h(firstP.time)} يسبق الدوام بـ ${inEarlyDiffHrs.toFixed(1)} ساعة بينما الخروج ${formatTime12h(lastP.time)} مطابق لنهاية الدوام! يُحتمل أن التوقيت الفعلي ${formatTime12h(suggestedClockIn)}. تم حماية الإضافي والعجز من الحساب الخاطئ.`,
                            detailEn: `Punch-in ${firstP.time} is ${inEarlyDiffHrs.toFixed(1)}h before expected start while out (${lastP.time}) matches end. Suspected device offset ~-${roundedOffset}h (likely ${suggestedClockIn}). Excluded from bogus OT.`,
                        });
                    }
                } else if (rawSpanHrs >= 15.5) {
                    // Generic extreme span safeguard even without baseline
                    hasDeviceAnomaly = true;
                    precautions.push({
                        code: 'extreme_duration_guarded',
                        severity: 'critical',
                        labelAr: `مدة شاذة (${rawSpanHrs.toFixed(1)}س)`,
                        labelEn: `Extreme span (${rawSpanHrs.toFixed(1)}h)`,
                        detailAr: 'الفارق بين أول وآخر بصمة يتجاوز 15.5 ساعة — يرجى المراجعة قبل اعتماد الإضافي.',
                    });
                }
            }

            // 5. Reconstruct shift segments smartly (Split 2-shift vs Straight 1-shift with middle punch!)
            const segments: PairedShiftSegment[] = [];
            const displayTimestamps: string[] = [];
            let actualHours = 0;
            let missingIn = false;
            let missingOut = false;

            const isScheduledSplit = expected.shifts.length >= 2;
            const looksLikeUnscheduledSplit =
                expected.shifts.length === 0 &&
                (
                    (sortedPunches.length === 4 && ((sortedPunches[2].extMins - sortedPunches[1].extMins) / 60) >= 2) ||
                    (inferredIsSplit && sortedPunches.length >= 2)
                );

            if (sortedPunches.length === 0) {
                // No punches
            } else if (hasDeviceAnomaly && suggestedClockIn && sortedPunches.length >= 2) {
                // Display raw anomalous entry + suspected correction, compute safe duration against expected end or leave for review
                const rawIn = sortedPunches[0];
                const rawOut = sortedPunches[sortedPunches.length - 1];
                const corrDur = Math.max(0, (rawOut.extMins - (toMins(suggestedClockIn))) / 60);
                segments.push({
                    shiftIndex: 1,
                    inTime: rawIn.time,
                    outTime: rawOut.time,
                    durationHours: corrDur,
                    label: `${formatTime12h(rawIn.time)}* → ${formatTime12h(rawOut.time)}`,
                });
                displayTimestamps.push(`${formatTime12h(rawIn.time)}* → ${formatTime12h(rawOut.time)} (المحتمل: ${formatTime12h(suggestedClockIn)})`);
                actualHours = corrDur;
            } else if (isScheduledSplit || looksLikeUnscheduledSplit) {
                // SMART SPLIT-SHIFT MATCHING (handles 4, 3, 2, or 1 punches like NADA AL HARBI!)
                if (sortedPunches.length >= 4) {
                    const p1 = sortedPunches[0];
                    const p2 = sortedPunches[1];
                    const p3 = sortedPunches[sortedPunches.length - 2];
                    const p4 = sortedPunches[sortedPunches.length - 1];
                    const d1 = Math.max(0, (p2.extMins - p1.extMins) / 60);
                    const d2 = Math.max(0, (p4.extMins - p3.extMins) / 60);
                    segments.push(
                        { shiftIndex: 1, inTime: p1.time, outTime: p2.time, outIsNextDay: p2.isNextDay, durationHours: d1, label: `ش1: ${formatTime12h(p1.time)} → ${formatTime12h(p2.time)}` },
                        { shiftIndex: 2, inTime: p3.time, outTime: p4.time, outIsNextDay: p4.isNextDay, durationHours: d2, label: `ش2: ${formatTime12h(p3.time)} → ${formatTime12h(p4.time)}` }
                    );
                    actualHours = d1 + d2;
                    displayTimestamps.push(`فترة 1: ${formatTime12h(p1.time)} → ${formatTime12h(p2.time)}`);
                    displayTimestamps.push(`فترة 2: ${formatTime12h(p3.time)} → ${formatTime12h(p4.time)}`);
                    if (row.breakOut && row.clockOut && toMins(row.breakOut) < toMins(row.clockOut)) {
                        precautions.push({
                            code: 'split_shift_reconstructed',
                            severity: 'info',
                            labelAr: 'ترتيب دوام مجزأ (4 بصمات)',
                            labelEn: 'Split shift reordered',
                            detailAr: 'تم ترتيب بصمات Break Out/In زمنياً لحساب ساعات العمل الفعلية بدقة دون احتساب فترة الراحة.',
                        });
                    }
                } else if (sortedPunches.length === 3) {
                    // Find which of the 4 boundaries (IN1, OUT1, IN2, OUT2) is missing using expected shifts (or gap heuristic)
                    const [p1, p2, p3] = sortedPunches;
                    const refBounds = expected.shifts.length >= 2
                        ? [
                            toMins(expected.shifts[0].start),
                            toMins(expected.shifts[0].end),
                            toMins(expected.shifts[1].start),
                            toMins(expected.shifts[1].end) <= toMins(expected.shifts[1].start)
                                ? toMins(expected.shifts[1].end) + 1440
                                : toMins(expected.shifts[1].end),
                        ]
                        : [540, 780, 1020, 1260]; // default 09-13 / 17-21 heuristic

                    // Test dropping each of the 4 boundaries and pick minimum total error
                    const candidates = [
                        { drop: 0, err: Math.abs(p1.extMins - refBounds[1]) + Math.abs(p2.extMins - refBounds[2]) + Math.abs(p3.extMins - refBounds[3]) },
                        { drop: 1, err: Math.abs(p1.extMins - refBounds[0]) + Math.abs(p2.extMins - refBounds[2]) + Math.abs(p3.extMins - refBounds[3]) },
                        { drop: 2, err: Math.abs(p1.extMins - refBounds[0]) + Math.abs(p2.extMins - refBounds[1]) + Math.abs(p3.extMins - refBounds[3]) },
                        { drop: 3, err: Math.abs(p1.extMins - refBounds[0]) + Math.abs(p2.extMins - refBounds[1]) + Math.abs(p3.extMins - refBounds[2]) },
                    ].sort((a, b) => a.err - b.err);

                    const drop = candidates[0].drop;
                    if (drop === 0) {
                        const d2 = Math.max(0, (p3.extMins - p2.extMins) / 60);
                        segments.push(
                            { shiftIndex: 1, inTime: null, outTime: p1.time, durationHours: 0, missingIn: true, label: `ش1: ؟؟؟ → ${formatTime12h(p1.time)}` },
                            { shiftIndex: 2, inTime: p2.time, outTime: p3.time, durationHours: d2, label: `ش2: ${formatTime12h(p2.time)} → ${formatTime12h(p3.time)}` }
                        );
                        actualHours = d2;
                        missingIn = true;
                        displayTimestamps.push(`فترة 1: ؟؟؟ → ${formatTime12h(p1.time)}`, `فترة 2: ${formatTime12h(p2.time)} → ${formatTime12h(p3.time)}`);
                    } else if (drop === 1) {
                        const d2 = Math.max(0, (p3.extMins - p2.extMins) / 60);
                        segments.push(
                            { shiftIndex: 1, inTime: p1.time, outTime: null, durationHours: 0, missingOut: true, label: `ش1: ${formatTime12h(p1.time)} → ؟؟؟` },
                            { shiftIndex: 2, inTime: p2.time, outTime: p3.time, durationHours: d2, label: `ش2: ${formatTime12h(p2.time)} → ${formatTime12h(p3.time)}` }
                        );
                        actualHours = d2;
                        missingOut = true;
                        displayTimestamps.push(`فترة 1: ${formatTime12h(p1.time)} → ؟؟؟`, `فترة 2: ${formatTime12h(p2.time)} → ${formatTime12h(p3.time)}`);
                    } else if (drop === 2) {
                        const d1 = Math.max(0, (p2.extMins - p1.extMins) / 60);
                        segments.push(
                            { shiftIndex: 1, inTime: p1.time, outTime: p2.time, durationHours: d1, label: `ش1: ${formatTime12h(p1.time)} → ${formatTime12h(p2.time)}` },
                            { shiftIndex: 2, inTime: null, outTime: p3.time, durationHours: 0, missingIn: true, label: `ش2: ؟؟؟ → ${formatTime12h(p3.time)}` }
                        );
                        actualHours = d1;
                        missingIn = true;
                        displayTimestamps.push(`فترة 1: ${formatTime12h(p1.time)} → ${formatTime12h(p2.time)}`, `فترة 2: ؟؟؟ → ${formatTime12h(p3.time)}`);
                    } else {
                        const d1 = Math.max(0, (p2.extMins - p1.extMins) / 60);
                        segments.push(
                            { shiftIndex: 1, inTime: p1.time, outTime: p2.time, durationHours: d1, label: `ش1: ${formatTime12h(p1.time)} → ${formatTime12h(p2.time)}` },
                            { shiftIndex: 2, inTime: p3.time, outTime: null, durationHours: 0, missingOut: true, label: `ش2: ${formatTime12h(p3.time)} → ؟؟؟` }
                        );
                        actualHours = d1;
                        missingOut = true;
                        displayTimestamps.push(`فترة 1: ${formatTime12h(p1.time)} → ${formatTime12h(p2.time)}`, `فترة 2: ${formatTime12h(p3.time)} → ؟؟؟`);
                    }
                    precautions.push({
                        code: 'split_shift_reconstructed',
                        severity: 'info',
                        labelAr: 'ترتيب دوام مجزأ (3 بصمات)',
                        labelEn: 'Split shift 3-punch parsed',
                        detailAr: 'تم توزيع البصمات الثلاث على الفترتين وتحديد البصمة المفقودة بدقة.',
                    });
                } else if (sortedPunches.length === 2) {
                    const [p1, p2] = sortedPunches;
                    const dur = Math.max(0, (p2.extMins - p1.extMins) / 60);
                    const s1End = expected.shifts.length >= 1 ? toMins(expected.shifts[0].end) : 780;
                    if (p2.extMins <= s1End + 90) {
                        // Only worked Shift 1 (like NADA AL HARBI 2026-12-03: 09:10 -> 12:55)
                        segments.push({ shiftIndex: 1, inTime: p1.time, outTime: p2.time, durationHours: dur, label: `ش1: ${formatTime12h(p1.time)} → ${formatTime12h(p2.time)}` });
                        displayTimestamps.push(`فترة 1: ${formatTime12h(p1.time)} → ${formatTime12h(p2.time)}`, 'فترة 2: لا توجد بصمة');
                    } else {
                        // Spanned whole day (missed middle break punches)
                        segments.push({ shiftIndex: 1, inTime: p1.time, outTime: p2.time, durationHours: dur, label: `${formatTime12h(p1.time)} → ${formatTime12h(p2.time)}` });
                        displayTimestamps.push(`${formatTime12h(p1.time)} → ${formatTime12h(p2.time)} (بدون بصمة استراحة)`);
                    }
                    actualHours = dur;
                } else {
                    const [p1] = sortedPunches;
                    missingOut = true;
                    segments.push({ shiftIndex: 1, inTime: p1.time, outTime: null, durationHours: 0, missingOut: true, label: `${formatTime12h(p1.time)} → ؟؟؟` });
                    displayTimestamps.push(`${formatTime12h(p1.time)} → ؟؟؟`);
                }
            } else {
                // STRAIGHT SHIFT (1 shift or unscheduled straight, e.g. ABIGAIL 09:06->21:43 or MD FIROJ 12:32, 17:00, 00:05!)
                if (sortedPunches.length === 1) {
                    const [p1] = sortedPunches;
                    missingOut = true;
                    segments.push({ shiftIndex: 1, inTime: p1.time, outTime: null, durationHours: 0, missingOut: true, label: `${formatTime12h(p1.time)} → ؟؟؟` });
                    displayTimestamps.push(`${formatTime12h(p1.time)} → ؟؟؟`);
                } else if (sortedPunches.length === 2) {
                    const [p1, p2] = sortedPunches;
                    const dur = Math.max(0, (p2.extMins - p1.extMins) / 60);
                    segments.push({
                        shiftIndex: 1,
                        inTime: p1.time,
                        outTime: p2.time,
                        outIsNextDay: p2.isNextDay,
                        durationHours: dur,
                        label: `${formatTime12h(p1.time)} → ${formatTime12h(p2.time)}${p2.isNextDay ? ' (+1)' : ''}`,
                    });
                    displayTimestamps.push(`${formatTime12h(p1.time)} → ${formatTime12h(p2.time)}${p2.isNextDay ? ' (+اليوم التالي)' : ''}`);
                    actualHours = dur;
                } else {
                    // 3+ punches on a single straight shift (e.g. MD FIROJ ALAM: 12:32, 17:00, 00:05)
                    // Keep first -> last as the full shift & flag middle punch(es) as break/info!
                    const first = sortedPunches[0];
                    const last = sortedPunches[sortedPunches.length - 1];
                    const middle = sortedPunches.slice(1, -1);
                    const totalSpan = Math.max(0, (last.extMins - first.extMins) / 60);

                    // If 4 punches AND clear split gap (>= 2h) AND NOT a 12h straight shift, reconstruct as split!
                    if (sortedPunches.length === 4 && ((sortedPunches[2].extMins - sortedPunches[1].extMins) / 60) >= 2 && expected.expectedHours < 11) {
                        const d1 = Math.max(0, (sortedPunches[1].extMins - sortedPunches[0].extMins) / 60);
                        const d2 = Math.max(0, (sortedPunches[3].extMins - sortedPunches[2].extMins) / 60);
                        segments.push(
                            { shiftIndex: 1, inTime: sortedPunches[0].time, outTime: sortedPunches[1].time, durationHours: d1, label: `ش1: ${formatTime12h(sortedPunches[0].time)} → ${formatTime12h(sortedPunches[1].time)}` },
                            { shiftIndex: 2, inTime: sortedPunches[2].time, outTime: sortedPunches[3].time, durationHours: d2, label: `ش2: ${formatTime12h(sortedPunches[2].time)} → ${formatTime12h(sortedPunches[3].time)}` }
                        );
                        displayTimestamps.push(`فترة 1: ${formatTime12h(sortedPunches[0].time)} → ${formatTime12h(sortedPunches[1].time)}`);
                        displayTimestamps.push(`فترة 2: ${formatTime12h(sortedPunches[2].time)} → ${formatTime12h(sortedPunches[3].time)}`);
                        actualHours = d1 + d2;
                        precautions.push({
                            code: 'split_shift_reconstructed',
                            severity: 'info',
                            labelAr: 'تم استنتاج دوام مجزأ',
                            labelEn: 'Auto-detected split shift',
                            detailAr: 'تم رصد فجوة طويلة في منتصف اليوم (4 بصمات) واحتساب الفترتين منفصلتين.',
                        });
                    } else {
                        segments.push({
                            shiftIndex: 1,
                            inTime: first.time,
                            outTime: last.time,
                            outIsNextDay: last.isNextDay,
                            durationHours: totalSpan,
                            label: `${formatTime12h(first.time)} → ${formatTime12h(last.time)}${last.isNextDay ? ' (+1)' : ''}`,
                        });
                        displayTimestamps.push(`${formatTime12h(first.time)} → ${formatTime12h(last.time)}${last.isNextDay ? ' (+اليوم التالي)' : ''}`);
                        displayTimestamps.push(`وسطية: ${middle.map(m => formatTime12h(m.time)).join(', ')}`);
                        actualHours = totalSpan;
                        precautions.push({
                            code: 'middle_punch_ignored',
                            severity: 'info',
                            labelAr: `بصمة وسطية (${middle.map(m => formatTime12h(m.time)).join('، ')})`,
                            labelEn: 'Middle punch kept as note',
                            detailAr: 'تم احتساب كامل الفترة من الدخول الأول إلى الخروج الأخير وعدم كسر الوردية بسبب بصمة وسطية.',
                        });
                    }
                }
            }

            // 6. Schedule & Precaution flags
            if (expected.isSwap) {
                precautions.push({
                    code: 'swap_matched',
                    severity: 'info',
                    labelAr: 'دوام تبديل (Swap)',
                    labelEn: 'Swap shift applied',
                    detailAr: 'تمت المقارنة مقابل وردية التبديل المعتمدة بالنظام.',
                });
            }
            if (expected.permissionHours > 0) {
                precautions.push({
                    code: 'permission_applied',
                    severity: 'info',
                    labelAr: `إذن ساعي (${expected.permissionHours.toFixed(1)}س)`,
                    labelEn: `Permission (${expected.permissionHours.toFixed(1)}h)`,
                    detailAr: 'تم خصم مدة الإذن المعتمد من التأخير أو الانصراف المبكر أو العجز.',
                });
            }
            if (expected.expectedHours >= 11 && expected.kind === 'work') {
                precautions.push({
                    code: 'long_shift_verified',
                    severity: 'info',
                    labelAr: `دوام ممتد ${expected.expectedHours.toFixed(0)}س`,
                    labelEn: `${expected.expectedHours.toFixed(0)}h scheduled shift`,
                    detailAr: 'لم يُحتسب الإضافي إلا بعد تجاوز كامل ساعات الوردية المجدولة.',
                });
            }

            // 7. Compute Lateness, Early Departure, Overtime, Shortfall, and Final Status
            const targetHours = expected.kind === 'work'
                ? expected.expectedHours
                : (expected.kind === 'unscheduled' ? settings.defaultShiftHours : 0);

            let latenessMinutes = 0;
            let earlyDepartureMinutes = 0;
            let overtimeHours = 0;
            let shortfallHours = 0;
            let status: DailyCompareStatus = 'matched';

            // Missing Punch vs Export Day in Progress
            const hasAnyPunch = sortedPunches.length > 0;
            if (isExportOrToday && missingOut && !hasDeviceAnomaly && sortedPunches.length === 1) {
                missingOut = false;
                status = 'in_progress';
                precautions.push({
                    code: 'incomplete_export_day',
                    severity: 'info',
                    labelAr: 'قيد الدوام (يوم التقرير)',
                    labelEn: 'In progress (report date)',
                    detailAr: 'هذا هو تاريخ تصدير الملف / اليوم الحالي؛ عدم وجود بصمة خروج لا يُعد مخالفة.',
                });
            } else {
                if (missingIn) {
                    precautions.push({
                        code: 'missing_in_punch',
                        severity: 'warning',
                        labelAr: 'بصمة دخول مفقودة',
                        labelEn: 'Missing Clock-In',
                    });
                }
                if (missingOut) {
                    precautions.push({
                        code: 'missing_out_punch',
                        severity: 'warning',
                        labelAr: 'بصمة خروج مفقودة',
                        labelEn: 'Missing Clock-Out',
                    });
                }
            }

            // Calculate Lateness & Early Out against scheduled shifts (if NOT device anomaly & NOT in progress)
            if (!hasDeviceAnomaly && status !== 'in_progress' && hasAnyPunch && expected.kind === 'work' && expected.shifts.length > 0) {
                const firstSeg = segments.find(s => s.inTime);
                const lastSeg = [...segments].reverse().find(s => s.outTime);

                if (firstSeg?.inTime) {
                    const schedStart = toMins(expected.shifts[0].start);
                    let actStart = toMins(firstSeg.inTime);
                    // Guard wrap-around around midnight
                    if (schedStart === 0 && actStart > 1200) actStart -= 1440;
                    const diffLate = actStart - schedStart;
                    if (diffLate > settings.lateGraceMinutes && diffLate < 420) {
                        latenessMinutes = Math.max(0, diffLate - expected.permissionHours * 60);
                    }
                }

                if (lastSeg?.outTime) {
                    const lastShift = expected.shifts[expected.shifts.length - 1];
                    const schedStartFirst = toMins(expected.shifts[0].start);
                    let schedEnd = toMins(lastShift.end);
                    if (schedEnd <= toMins(lastShift.start) || schedEnd === 1440) schedEnd += 1440;
                    if (schedEnd < schedStartFirst) schedEnd += 1440;

                    let actEnd = toMins(lastSeg.outTime) + (lastSeg.outIsNextDay ? 1440 : 0);
                    if (actEnd < schedStartFirst - 120) actEnd += 1440;

                    const diffEarly = schedEnd - actEnd;
                    if (diffEarly > settings.earlyOutGraceMinutes && diffEarly < 420) {
                        earlyDepartureMinutes = Math.max(0, diffEarly - expected.permissionHours * 60);
                    }
                }
            } else if (!hasDeviceAnomaly && status !== 'in_progress' && hasAnyPunch && expected.kind === 'unscheduled' && !isFriday) {
                // Fallback lateness only for morning unscheduled punches against default start
                const firstSeg = segments.find(s => s.inTime);
                if (firstSeg?.inTime) {
                    const defStart = toMins(settings.defaultStartTime);
                    const actStart = toMins(firstSeg.inTime);
                    if (actStart > defStart + settings.lateGraceMinutes && actStart < 720) {
                        latenessMinutes = actStart - defStart;
                    }
                }
            }

            // Overtime & Shortfall (never inflate when device anomaly or incomplete export day!)
            if (hasDeviceAnomaly) {
                overtimeHours = 0;
                shortfallHours = 0;
                status = 'device_anomaly';
            } else if (status === 'in_progress') {
                overtimeHours = 0;
                shortfallHours = 0;
            } else if (expected.kind === 'leave' || expected.kind === 'sick_leave' || expected.kind === 'justified_absence') {
                if (hasAnyPunch && actualHours >= 0.5) {
                    status = 'worked_on_leave';
                    overtimeHours = actualHours;
                    precautions.push({
                        code: 'worked_on_leave',
                        severity: 'warning',
                        labelAr: 'بصمة في يوم إجازة معتمدة!',
                        labelEn: 'Punched during approved leave',
                        detailAr: 'الموظف مسجل في إجازة بالنظام ومع ذلك وُجدت له بصمة في الملف — يرجى التحقق.',
                    });
                } else {
                    status = expected.kind === 'sick_leave' ? 'sick_leave' : 'on_leave';
                    precautions.push({
                        code: 'leave_protected',
                        severity: 'ok',
                        labelAr: expected.kind === 'sick_leave' ? 'محمي: إجازة مرضية' : 'محمي: إجازة معتمدة',
                        labelEn: 'Protected by leave',
                    });
                }
            } else if (expected.kind === 'mission') {
                status = 'mission';
            } else if (expected.kind === 'suspended') {
                status = 'suspended';
            } else if (expected.kind === 'off' || expected.kind === 'friday_off') {
                if (hasAnyPunch && actualHours >= 0.25) {
                    status = isFriday ? 'worked_on_friday' : 'worked_on_off';
                    overtimeHours = actualHours;
                    precautions.push({
                        code: isFriday ? 'worked_on_friday' : 'worked_on_off',
                        severity: 'info',
                        labelAr: isFriday ? 'عمل يوم الجمعة (إضافي)' : 'عمل في يوم أوف (OFF)',
                        labelEn: isFriday ? 'Friday duty worked' : 'Worked on OFF day',
                    });
                } else if (hasAnyPunch && (missingIn || missingOut)) {
                    status = 'missing_punch';
                } else {
                    status = 'off';
                }
            } else if (expected.kind === 'work') {
                if (!hasAnyPunch) {
                    status = 'absent';
                    shortfallHours = targetHours;
                    precautions.push({
                        code: 'schedule_absent',
                        severity: 'critical',
                        labelAr: 'غياب عن دوام مجدول',
                        labelEn: 'Absent on scheduled shift',
                    });
                } else {
                    const effectiveNeeded = Math.max(0, targetHours - expected.permissionHours);
                    const delta = actualHours - effectiveNeeded;
                    if (!missingIn && !missingOut) {
                        if (delta * 60 >= settings.minOvertimeMinutes) {
                            overtimeHours = delta;
                        } else if (delta < -0.25) {
                            shortfallHours = Math.abs(delta);
                        }
                    }

                    if (missingIn || missingOut) {
                        status = 'missing_punch';
                    } else if (latenessMinutes > 0 && earlyDepartureMinutes > 0) {
                        status = 'late_and_early';
                    } else if (latenessMinutes > 0) {
                        status = 'late';
                    } else if (earlyDepartureMinutes > 0) {
                        status = 'early_out';
                    } else if (overtimeHours > 0) {
                        status = 'overtime';
                    } else {
                        status = 'matched';
                    }
                }
            } else {
                // Unscheduled day
                if (!hasAnyPunch) {
                    status = 'unscheduled';
                } else if (missingIn || missingOut) {
                    status = 'missing_punch';
                } else {
                    const delta = actualHours - settings.defaultShiftHours;
                    if (delta * 60 >= settings.minOvertimeMinutes) overtimeHours = delta;
                    else if (delta < -0.25) shortfallHours = Math.abs(delta);
                    status = latenessMinutes > 0 ? 'late' : (overtimeHours > 0 ? 'overtime' : 'unscheduled');
                    if (user && settings.compareWithSchedule) {
                        precautions.push({
                            code: 'unscheduled_day',
                            severity: 'info',
                            labelAr: 'حاضر بدون وردية مسجلة',
                            labelEn: 'No schedule entry',
                            detailAr: 'لم يُعثر على وردية لهذا اليوم في النظام — تم الحساب على المعيار الافتراضي.',
                        });
                    }
                }
            }

            // Cross-check App Logs vs Excel
            if (appPunches.length > 0) {
                if (!hasAnyPunch || missingIn || missingOut) {
                    precautions.push({
                        code: 'app_has_punch',
                        severity: 'info',
                        labelAr: `موجود بالتطبيق (${appPunches.map(p => `${p.type} ${formatTime12h(p.time)}`).join(' · ')})`,
                        labelEn: 'Present in App attendance',
                        detailAr: 'الموظف سجّل بصمته في تطبيق النظام رغم غيابها أو نقصها في ملف جهاز البصمة.',
                    });
                } else {
                    const appIn = appPunches.find(p => p.type === 'IN');
                    const firstSeg = segments.find(s => s.inTime);
                    if (appIn?.time && firstSeg?.inTime && appIn.time !== '--:--') {
                        const gap = circularTimeDiffMins(toMins(appIn.time), toMins(firstSeg.inTime));
                        if (gap > 45) {
                            precautions.push({
                                code: 'app_punch_mismatch',
                                severity: 'warning',
                                labelAr: `فرق عن التطبيق (${gap}د)`,
                                labelEn: `App punch diff (${gap}m)`,
                                detailAr: `دخول التطبيق ${formatTime12h(appIn.time)} مقابل جهاز البصمة ${formatTime12h(firstSeg.inTime)}.`,
                            });
                        }
                    }
                }
            }

            const needsReview =
                status === 'absent' ||
                status === 'missing_punch' ||
                status === 'device_anomaly' ||
                status === 'worked_on_leave' ||
                precautions.some(p => p.severity === 'critical' || p.severity === 'warning');

            comparedRecords.push({
                id: `${emp.excelKey}_${row.date}`,
                excelKey: emp.excelKey,
                employeeName: user?.name || emp.employeeName,
                date: row.date,
                weekday: row.weekday || getWeekdayLabel(row.date),
                rawClockIn: row.clockIn,
                rawClockOut: row.clockOut,
                rawBreakOut: row.breakOut,
                rawBreakIn: row.breakIn,
                allRawPunches: [...row.rawPunches],
                segments,
                displayTimestamps,
                appPunches,
                expected,
                actualHours: Number(actualHours.toFixed(2)),
                expectedHours: Number(targetHours.toFixed(2)),
                overtimeHours: Number(overtimeHours.toFixed(2)),
                shortfallHours: Number(shortfallHours.toFixed(2)),
                latenessHours: Number((latenessMinutes / 60).toFixed(2)),
                latenessMinutes: Math.round(latenessMinutes),
                earlyDepartureHours: Number((earlyDepartureMinutes / 60).toFixed(2)),
                earlyDepartureMinutes: Math.round(earlyDepartureMinutes),
                status,
                hasDeviceAnomaly,
                suggestedClockIn,
                anomalyOffsetHours,
                precautions,
                needsReview,
            });
        });

        // Roll up employee summary
        const employeeAlerts: PrecautionFlag[] = [];
        if (!user) {
            employeeAlerts.push({
                code: 'unmatched_employee',
                severity: 'warning',
                labelAr: 'غير مربوط بموظف في النظام',
                labelEn: 'Unlinked from system user',
                detailAr: 'اضغط على زر الربط لربطه بملفه وجدوله الفعلي.',
            });
        }
        if (anomalyOffsets.length > 0) {
            const commonOffset = Math.round(median(anomalyOffsets));
            employeeAlerts.push({
                code: 'device_clock_offset',
                severity: 'critical',
                labelAr: `خلل متكرر في ساعة البصمة (${anomalyOffsets.length} يوم، فرق ~${commonOffset}س)`,
                labelEn: `Repeated device offset (${anomalyOffsets.length} days, ~-${commonOffset}h)`,
                detailAr: `يرجى فحص ساعة جهاز البصمة الذي يبصم عليه الموظف؛ تم استبعاد الساعات الشاذة لحماية الرواتب.`,
            });
        }

        const sum: ComparedEmployeeSummary = {
            excelKey: emp.excelKey,
            excelId: emp.employeeId,
            excelName: emp.employeeName,
            excelDepartment: emp.department,
            matchedUser: user,
            matchMethod: match?.matchMethod || 'unmatched',
            matchConfidence: match?.confidence || 0,
            displayName: user?.name || emp.employeeName,
            totalDaysInRange: comparedRecords.length,
            scheduledWorkDays: comparedRecords.filter(r => r.expected.kind === 'work').length,
            totalWorkDays: comparedRecords.filter(r => r.allRawPunches.length > 0 || r.segments.length > 0).length,
            matchedDays: comparedRecords.filter(r => r.status === 'matched').length,
            absentDays: comparedRecords.filter(r => r.status === 'absent').length,
            fridaysWorked: comparedRecords.filter(r => r.status === 'worked_on_friday' || (getDayOfWeek(r.date) === 5 && r.actualHours > 0)).length,
            offDaysWorked: comparedRecords.filter(r => r.status === 'worked_on_off').length,
            offDays: comparedRecords.filter(r => r.status === 'off').length,
            leaveDays: comparedRecords.filter(r => r.status === 'on_leave').length,
            sickLeaveDays: comparedRecords.filter(r => r.status === 'sick_leave').length,
            missionDays: comparedRecords.filter(r => r.status === 'mission').length,
            missingPunchDays: comparedRecords.filter(r => r.status === 'missing_punch').length,
            deviceAnomalyDays: comparedRecords.filter(r => r.hasDeviceAnomaly).length,
            inProgressDays: comparedRecords.filter(r => r.status === 'in_progress').length,
            lateDays: comparedRecords.filter(r => r.latenessMinutes > 0).length,
            earlyOutDays: comparedRecords.filter(r => r.earlyDepartureMinutes > 0).length,
            unscheduledDays: comparedRecords.filter(r => r.status === 'unscheduled').length,
            workedOnLeaveDays: comparedRecords.filter(r => r.status === 'worked_on_leave').length,
            appCrossCheckHits: comparedRecords.filter(r => r.precautions.some(p => p.code === 'app_has_punch')).length,
            splitDaysReconstructed: comparedRecords.filter(r => r.precautions.some(p => p.code === 'split_shift_reconstructed')).length,
            crossMidnightDays: comparedRecords.filter(r => r.precautions.some(p => p.code === 'cross_midnight_same_row' || p.code === 'cross_midnight_next_day')).length,
            duplicatePunchDays: comparedRecords.filter(r => r.precautions.some(p => p.code === 'duplicate_punch_removed')).length,
            totalActualHours: Number(comparedRecords.reduce((a, r) => a + r.actualHours, 0).toFixed(2)),
            totalScheduledHours: Number(comparedRecords.reduce((a, r) => a + (r.expected.kind === 'work' ? r.expected.expectedHours : 0), 0).toFixed(2)),
            totalOvertimeHours: Number(comparedRecords.reduce((a, r) => a + r.overtimeHours, 0).toFixed(2)),
            totalShortfallHours: Number(comparedRecords.reduce((a, r) => a + r.shortfallHours, 0).toFixed(2)),
            totalLatenessHours: Number(comparedRecords.reduce((a, r) => a + r.latenessHours, 0).toFixed(2)),
            totalEarlyDepartureHours: Number(comparedRecords.reduce((a, r) => a + r.earlyDepartureHours, 0).toFixed(2)),
            hasCriticalAnomaly: anomalyOffsets.length > 0 || comparedRecords.some(r => r.status === 'worked_on_leave'),
            needsReviewCount: comparedRecords.filter(r => r.needsReview).length,
            employeeAlerts,
            records: comparedRecords,
        };

        employeeSummaries.push(sum);
    });

    const globalStats = {
        totalEmployees: employeeSummaries.length,
        matchedEmployees: employeeSummaries.filter(e => e.matchedUser !== null).length,
        unmatchedEmployees: employeeSummaries.filter(e => e.matchedUser === null).length,
        totalScheduledDays: employeeSummaries.reduce((a, e) => a + e.scheduledWorkDays, 0),
        totalWorkedDays: employeeSummaries.reduce((a, e) => a + e.totalWorkDays, 0),
        totalAbsentDays: employeeSummaries.reduce((a, e) => a + e.absentDays, 0),
        totalLateDays: employeeSummaries.reduce((a, e) => a + e.lateDays, 0),
        totalEarlyOutDays: employeeSummaries.reduce((a, e) => a + e.earlyOutDays, 0),
        totalMissingPunchDays: employeeSummaries.reduce((a, e) => a + e.missingPunchDays, 0),
        totalDeviceAnomalyDays: employeeSummaries.reduce((a, e) => a + e.deviceAnomalyDays, 0),
        totalDeviceAnomalyEmployees: employeeSummaries.filter(e => e.deviceAnomalyDays > 0).length,
        totalLeaveDays: employeeSummaries.reduce((a, e) => a + e.leaveDays + e.sickLeaveDays, 0),
        totalOffDays: employeeSummaries.reduce((a, e) => a + e.offDays, 0),
        totalFridaysWorked: employeeSummaries.reduce((a, e) => a + e.fridaysWorked, 0),
        totalOffDaysWorked: employeeSummaries.reduce((a, e) => a + e.offDaysWorked, 0),
        totalInProgressDays: employeeSummaries.reduce((a, e) => a + e.inProgressDays, 0),
        totalAppCrossCheckHits: employeeSummaries.reduce((a, e) => a + e.appCrossCheckHits, 0),
        totalSplitReconstructed: employeeSummaries.reduce((a, e) => a + e.splitDaysReconstructed, 0),
        totalCrossMidnight: employeeSummaries.reduce((a, e) => a + e.crossMidnightDays, 0),
        totalOvertimeHours: Number(employeeSummaries.reduce((a, e) => a + e.totalOvertimeHours, 0).toFixed(2)),
        totalShortfallHours: Number(employeeSummaries.reduce((a, e) => a + e.totalShortfallHours, 0).toFixed(2)),
        totalLatenessHours: Number(employeeSummaries.reduce((a, e) => a + e.totalLatenessHours, 0).toFixed(2)),
        totalEarlyDepartureHours: Number(employeeSummaries.reduce((a, e) => a + e.totalEarlyDepartureHours, 0).toFixed(2)),
        totalNeedsReviewDays: employeeSummaries.reduce((a, e) => a + e.needsReviewCount, 0),
    };

    const { rows: _omit, ...workbookMeta } = workbook;
    return { workbookMeta, employees: employeeSummaries, globalStats };
};
