import {
    CommonDuty,
    DateException,
    DoctorFridayRow,
    DoctorScheduleRow,
    ExtendedScheduleConfig,
    FridayScheduleRow,
    HolidayScheduleRow,
    ModalityColumn,
    ScheduleColumn,
    User,
    VisualStaff,
} from '../types';
import { enumerateDateRange, getSaudiWorkdaySlot, toMinutes } from './extendedScheduleGenerator';
import { normalizeStaffName } from './staffUtils';

export type StaffCategoryKey =
    | 'tech_pool'
    | 'usg'
    | 'reception'
    | 'doctor'
    | 'nurse'
    | 'worker'
    | 'other';

export type CategoryFilterKey = 'all' | StaffCategoryKey;

export interface CoverageTargets {
    morning: number; // 08:00 - 15:59
    evening: number; // 16:00 - 23:59
    night: number;   // 00:00 - 07:59
    friday: number;  // All hours on Friday
}

export type CategoryTargetsMap = Record<StaffCategoryKey, CoverageTargets>;

export const DEFAULT_CATEGORY_TARGETS: CategoryTargetsMap = {
    tech_pool: { morning: 3, evening: 3, night: 2, friday: 2 },
    usg: { morning: 1, evening: 1, night: 0, friday: 0 },
    reception: { morning: 1, evening: 1, night: 0, friday: 0 },
    doctor: { morning: 2, evening: 1, night: 1, friday: 1 },
    nurse: { morning: 1, evening: 1, night: 0, friday: 0 },
    worker: { morning: 1, evening: 1, night: 0, friday: 0 },
    other: { morning: 0, evening: 0, night: 0, friday: 0 },
};

export interface CategoryMeta {
    key: StaffCategoryKey;
    ar: string;
    en: string;
    shortAr: string;
    shortEn: string;
    color: string;
    softBg: string;
    border: string;
    text: string;
}

export const STAFF_CATEGORIES: CategoryMeta[] = [
    {
        key: 'tech_pool',
        ar: 'الفنيين والأخصائيين',
        en: 'Techs & Specialists',
        shortAr: 'فنيين/أخصائيين',
        shortEn: 'Techs/Spec',
        color: '#0284c7',
        softBg: 'bg-sky-50',
        border: 'border-sky-200',
        text: 'text-sky-800',
    },
    {
        key: 'usg',
        ar: 'مساعدين السونار',
        en: 'USG Assistants',
        shortAr: 'مساعدين سونار',
        shortEn: 'USG Asst',
        color: '#6366f1',
        softBg: 'bg-indigo-50',
        border: 'border-indigo-200',
        text: 'text-indigo-800',
    },
    {
        key: 'reception',
        ar: 'الاستقبال',
        en: 'Reception',
        shortAr: 'الاستقبال',
        shortEn: 'Reception',
        color: '#0d9488',
        softBg: 'bg-teal-50',
        border: 'border-teal-200',
        text: 'text-teal-800',
    },
    {
        key: 'doctor',
        ar: 'الأطباء',
        en: 'Doctors',
        shortAr: 'الأطباء',
        shortEn: 'Doctors',
        color: '#e11d48',
        softBg: 'bg-rose-50',
        border: 'border-rose-200',
        text: 'text-rose-800',
    },
    {
        key: 'nurse',
        ar: 'التمريض',
        en: 'Nurses',
        shortAr: 'التمريض',
        shortEn: 'Nurses',
        color: '#9333ea',
        softBg: 'bg-purple-50',
        border: 'border-purple-200',
        text: 'text-purple-800',
    },
    {
        key: 'worker',
        ar: 'العمال والخدمات',
        en: 'Workers & Support',
        shortAr: 'عمال/خدمات',
        shortEn: 'Workers',
        color: '#d97706',
        softBg: 'bg-amber-50',
        border: 'border-amber-200',
        text: 'text-amber-800',
    },
    {
        key: 'other',
        ar: 'أخرى',
        en: 'Other',
        shortAr: 'أخرى',
        shortEn: 'Other',
        color: '#64748b',
        softBg: 'bg-slate-100',
        border: 'border-slate-200',
        text: 'text-slate-700',
    },
];

export type CoverageSourceType =
    | 'general'
    | 'common'
    | 'extended'
    | 'friday'
    | 'holiday'
    | 'ramadan'
    | 'exception'
    | 'doctor';

export interface ActiveShiftInstance {
    staffKey: string;
    userId?: string;
    name: string;
    category: StaffCategoryKey;
    location: string;
    source: CoverageSourceType;
    shiftLabel: string;
    startMin: number;
    endMin: number;
    isCarryOver?: boolean;
    isShortDay?: boolean;
    note?: string;
}

export interface OffStaffEntry {
    staffKey: string;
    userId?: string;
    name: string;
    category: StaffCategoryKey;
    groupTitle?: string;
    note?: string;
}

export interface HourlyCoveragePoint {
    hour: number;
    hourLabel: string;
    shortLabel: string;
    period: 'night' | 'morning' | 'evening';
    totalCount: number;
    techPoolCount: number;
    usgCount: number;
    receptionCount: number;
    doctorCount: number;
    nurseCount: number;
    workerCount: number;
    otherCount: number;
    generalCount: number;
    extendedCount: number;
    specialCount: number;
    target: number;
    deficit: number;
    status: 'shortage' | 'tight' | 'covered' | 'peak';
    staff: ActiveShiftInstance[];
}

export interface ShortageWindow {
    startHour: number;
    endHour: number;
    label: string;
    minCount: number;
    target: number;
    maxDeficit: number;
    periodLabels: string[];
}

export interface OverlapWindow {
    startHour: number;
    endHour: number;
    label: string;
    maxCount: number;
}

export type DayModeType = 'normal' | 'friday' | 'ramadan' | 'ramadan_friday' | 'holiday' | 'exception';

export interface DailyCoverageReport {
    date: string;
    dayOfWeek: number;
    dayMode: DayModeType;
    occasionLabel?: string;
    hourly: HourlyCoveragePoint[];
    shortageWindows: ShortageWindow[];
    overlapWindows: OverlapWindow[];
    shortageHoursCount: number;
    coveredHoursCount: number;
    minStaffCount: number;
    maxStaffCount: number;
    avgStaffCount: number;
    maxDeficit: number;
    uniqueActiveCount: number;
    offStaff: OffStaffEntry[];
    unitBreakdown: { unit: string; count: number }[];
    categoryCounts: Record<StaffCategoryKey, number>;
}

export interface CoverageDatasetInput {
    startDate: string;
    endDate: string;
    generalData: ModalityColumn[];
    commonDuties: CommonDuty[];
    extendedSchedule: ExtendedScheduleConfig;
    fridayData: FridayScheduleRow[];
    fridayColumns: ScheduleColumn[];
    holidayData: HolidayScheduleRow[];
    holidayColumns: ScheduleColumn[];
    ramadanData: ModalityColumn[];
    ramadanCommonDuties: CommonDuty[];
    ramadanFridayData: FridayScheduleRow[];
    ramadanFridayColumns: ScheduleColumn[];
    ramadanStartDate: string;
    ramadanEndDate: string;
    exceptions: DateException[];
    doctorData: DoctorScheduleRow[];
    doctorColumns: ScheduleColumn[];
    doctorFridayData: DoctorFridayRow[];
    doctorFridayColumns: ScheduleColumn[];
    allUsers: User[];
    categoryFilter: CategoryFilterKey;
    sourceFilter?: 'all' | 'general_only' | 'extended_only';
    categoryTargets: CategoryTargetsMap;
}

const normalizeDigits = (str: string): string =>
    str
        .replace(/[\u200e\u200f\u202a-\u202e\ufeff]/g, '')
        .replace(/[٠-٩]/g, d => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)])
        .replace(/[۰-۹]/g, d => '0123456789'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)]);

const convertTo24Hour = (timeStr: string): string | undefined => {
    if (!timeStr) return undefined;
    let s = normalizeDigits(String(timeStr).toLowerCase().trim());
    s = s.replace(/12mn0/g, '24:00').replace(/12mn/g, '24:00');
    s = s.replace(/(\d+)\.(\d+)/, '$1:$2');
    if (s.match(/\b12\s*:?\s*0{0,2}\s*mn\b/) || s.includes('midnight')) return '24:00';
    if (s.match(/\b12\s*:?\s*0{0,2}\s*n\b/) || s.includes('noon')) return '12:00';

    let modifier: 'am' | 'pm' | null = null;
    if (s.includes('pm') || s.includes('p.m') || s.includes('م') || s.includes('مساء')) modifier = 'pm';
    else if (s.includes('am') || s.includes('a.m') || s.includes('ص') || s.includes('صباح')) modifier = 'am';

    const cleanTime = s.replace(/[^\d:]/g, '');
    const parts = cleanTime.split(':');
    if (parts.length === 0 || parts[0] === '') return undefined;

    let h = parseInt(parts[0], 10);
    const m = parts[1] ? parseInt(parts[1], 10) : 0;
    if (isNaN(h) || isNaN(m)) return undefined;

    if (modifier) {
        if (modifier === 'pm' && h < 12) h += 12;
        if (modifier === 'am' && h === 12) h = 0;
    }

    if (h > 24) return undefined;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

export const parseCoverageShifts = (text?: string): { start: string; end: string }[] => {
    if (!text) return [];
    const normalized = normalizeDigits(text).toLowerCase().trim();
    if (
        normalized.includes('24 hour') ||
        normalized.includes('24 hr') ||
        normalized === '24h' ||
        normalized.includes('24 ساعة') ||
        normalized.includes('24 ساعه') ||
        normalized.includes('full day') ||
        normalized.includes('يوم كامل')
    ) {
        return [{ start: '00:00', end: '24:00' }];
    }

    const cleanText = normalized.replace(/[()（）]/g, ' ').trim();
    const segments = cleanText.split(
        /[\n;\/,]|\s+and\s+|\s+و\s+|&|\s+(?=\d{1,2}(?::\d{2})?\s*(?:am|pm|mn|noon))/i
    );
    const shifts: { start: string; end: string }[] = [];
    const hasAmPm = (str: string) => /am|pm|ص|م|مساء|صباح|mn|midnight|noon/i.test(str);

    segments.forEach(seg => {
        const trimmed = seg.trim();
        if (!trimmed) return;
        const rangeParts = trimmed.split(/\s*(?:[-–—]|\bto\b|الى|إلى)\s*/i);
        if (rangeParts.length >= 2) {
            const startStr = rangeParts[0].trim();
            const endStr = rangeParts[rangeParts.length - 1].trim();
            let s = convertTo24Hour(startStr);
            let e = convertTo24Hour(endStr);
            if (s && e) {
                // "12mn - 8am" should start at 00:00 of the same day, not 24:00 (wrapping to next day)
                if (s === '24:00' && e !== '24:00') {
                    s = '00:00';
                }
                let startHour = parseInt(s.split(':')[0], 10);
                let endHour = parseInt(e.split(':')[0], 10);
                if (!hasAmPm(startStr) && !hasAmPm(endStr)) {
                    if (endHour < startHour) {
                        let newEndHour = endHour + 12;
                        if (newEndHour > 24) newEndHour -= 24;
                        e = `${String(newEndHour).padStart(2, '0')}:${e.split(':')[1]}`;
                        endHour = parseInt(e.split(':')[0], 10);
                    } else if (
                        shifts.length > 0 &&
                        parseInt(shifts[shifts.length - 1].end.split(':')[0], 10) <= 15 &&
                        startHour >= 1 &&
                        startHour <= 11 &&
                        endHour >= 1 &&
                        endHour <= 11
                    ) {
                        // Second segment of a broken shift written without AM/PM, e.g. "9-1, 5-9"
                        startHour += 12;
                        endHour += 12;
                        s = `${String(startHour).padStart(2, '0')}:${s.split(':')[1]}`;
                        e = `${String(endHour).padStart(2, '0')}:${e.split(':')[1]}`;
                    }
                }
                shifts.push({ start: s, end: e });
            }
        }
    });

    return shifts;
};

const MONTH_NAME_MAP: Record<string, number> = {
    jan: 1, january: 1, 'يناير': 1, 'كانون الثاني': 1,
    feb: 2, february: 2, 'فبراير': 2, 'شباط': 2,
    mar: 3, march: 3, 'مارس': 3, 'آذار': 3, 'اذار': 3,
    apr: 4, april: 4, 'أبريل': 4, 'ابريل': 4, 'نيسان': 4,
    may: 5, 'مايو': 5, 'أيار': 5, 'ايار': 5,
    jun: 6, june: 6, 'يونيو': 6, 'حزيران': 6,
    jul: 7, july: 7, 'يوليو': 7, 'تموز': 7,
    aug: 8, august: 8, 'أغسطس': 8, 'اغسطس': 8, 'آب': 8, 'اب': 8,
    sep: 9, sept: 9, september: 9, 'سبتمبر': 9, 'أيلول': 9, 'ايلول': 9,
    oct: 10, october: 10, 'أكتوبر': 10, 'اكتوبر': 10, 'تشرين الأول': 10, 'تشرين الاول': 10,
    nov: 11, november: 11, 'نوفمبر': 11, 'تشرين الثاني': 11,
    dec: 12, december: 12, 'ديسمبر': 12, 'كانون الأول': 12, 'كانون الاول': 12,
};

const MONTH_NAME_PATTERN = Object.keys(MONTH_NAME_MAP)
    .sort((a, b) => b.length - a.length)
    .map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');

const extractDateCandidatesFromText = (
    input: string,
    defaultYear?: number
): { primary: string[]; swapped: string[]; dayOnly?: number } => {
    const primary: string[] = [];
    const swapped: string[] = [];
    if (!input) return { primary, swapped };

    const text = normalizeDigits(input).trim();
    if (!text) return { primary, swapped };
    const year = defaultYear || new Date().getFullYear();

    const pushValid = (arr: string[], y: number, m: number, d: number) => {
        if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return;
        const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        if (!arr.includes(iso)) arr.push(iso);
    };

    // 1. YYYY-MM-DD / YYYY/MM/DD / YYYY.MM.DD
    const ymdFull = text.match(/\b(\d{4})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{1,2})\b/);
    if (ymdFull) {
        const y = parseInt(ymdFull[1], 10);
        const m = parseInt(ymdFull[2], 10);
        const d = parseInt(ymdFull[3], 10);
        pushValid(primary, y, m, d);
        if (m !== d) pushValid(swapped, y, d, m);
        return { primary, swapped };
    }

    // 2. DD-MM-YYYY / DD/MM/YYYY / DD.MM.YYYY
    const dmyFull = text.match(/\b(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{4})\b/);
    if (dmyFull) {
        const d = parseInt(dmyFull[1], 10);
        const m = parseInt(dmyFull[2], 10);
        const y = parseInt(dmyFull[3], 10);
        pushValid(primary, y, m, d);
        if (m !== d) pushValid(swapped, y, d, m);
        return { primary, swapped };
    }

    // 3. DD-MM-YY or YY-MM-DD (2-digit year)
    const threePartShort = text.match(/\b(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{2})\b/);
    if (threePartShort) {
        const a = parseInt(threePartShort[1], 10);
        const b = parseInt(threePartShort[2], 10);
        const c = parseInt(threePartShort[3], 10);
        // Assume DD-MM-YY first
        pushValid(primary, 2000 + c, b, a);
        if (a !== b) pushValid(swapped, 2000 + c, a, b);
        // Also support YY-MM-DD if year looks like 202x/203x
        if (a >= 20 && a <= 40) {
            pushValid(swapped, 2000 + a, b, c);
        }
        return { primary, swapped };
    }

    // 4. Text month names: "4 Dec 2026", "Dec 4, 2026", "4 ديسمبر 2026", "04-Dec"
    const lowerText = text.toLowerCase();
    const dmMonthRe = new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?[\\s,./-]*(${MONTH_NAME_PATTERN})(?:[\\s,./-]*(\\d{2,4}))?`, 'i');
    const mdMonthRe = new RegExp(`(${MONTH_NAME_PATTERN})[\\s,./-]*(\\d{1,2})(?:st|nd|rd|th)?(?:[\\s,./-]*(\\d{2,4}))?`, 'i');
    const dmM = lowerText.match(dmMonthRe);
    const mdM = !dmM ? lowerText.match(mdMonthRe) : null;
    if (dmM) {
        const d = parseInt(dmM[1], 10);
        const m = MONTH_NAME_MAP[dmM[2].toLowerCase()];
        const rawY = dmM[3] ? parseInt(dmM[3], 10) : year;
        const y = rawY < 100 ? 2000 + rawY : rawY;
        if (m) {
            pushValid(primary, y, m, d);
            return { primary, swapped };
        }
    }
    if (mdM) {
        const m = MONTH_NAME_MAP[mdM[1].toLowerCase()];
        const d = parseInt(mdM[2], 10);
        const rawY = mdM[3] ? parseInt(mdM[3], 10) : year;
        const y = rawY < 100 ? 2000 + rawY : rawY;
        if (m) {
            pushValid(primary, y, m, d);
            return { primary, swapped };
        }
    }

    // 5. DD-MM / DD/MM / DD.MM (no year)
    const dmShort = text.match(/(\d{1,2})\s*[-/.]\s*(\d{1,2})/);
    if (dmShort) {
        const d = parseInt(dmShort[1], 10);
        const m = parseInt(dmShort[2], 10);
        pushValid(primary, year, m, d);
        if (m !== d) pushValid(swapped, year, d, m);
        return { primary, swapped };
    }

    // 6. Standalone day-of-month (e.g. "4", "11", "الجمعة 18", "Fri 25")
    const dayOnlyMatch = text.match(/^\s*(?:friday|fri|الجمعة|الجمعه|جمعة|جمعه)?\s*[:\-]?\s*(\d{1,2})(?:st|nd|rd|th)?\s*$/i);
    if (dayOnlyMatch) {
        const day = parseInt(dayOnlyMatch[1], 10);
        if (day >= 1 && day <= 31) {
            return { primary, swapped, dayOnly: day };
        }
    }

    return { primary, swapped };
};

const extractDateFromText = (input: string, defaultYear?: number): string | undefined => {
    const res = extractDateCandidatesFromText(input, defaultYear);
    return res.primary[0];
};

const matchRowsForTargetDate = <T extends { date?: string }>(
    rows: T[],
    targetDateStr: string,
    defaultYear: number,
    options?: { allowDayOnly?: boolean; fridayDatesInRange?: string[] }
): T[] => {
    if (!rows || rows.length === 0) return [];
    const targetDay = parseInt(targetDateStr.slice(8, 10), 10);
    const targetMonth = parseInt(targetDateStr.slice(5, 7), 10);
    const targetYear = parseInt(targetDateStr.slice(0, 4), 10);

    const exactMatches: T[] = [];
    const swappedMatches: T[] = [];
    const dayOnlyMatches: T[] = [];
    const unparseableRows: { row: T; index: number }[] = [];

    rows.forEach((row, idx) => {
        const raw = row.date || '';
        const parsed = extractDateCandidatesFromText(raw, targetYear || defaultYear);
        const parsedFallback =
            defaultYear !== targetYear ? extractDateCandidatesFromText(raw, defaultYear) : parsed;

        const allPrimary = Array.from(new Set([...parsed.primary, ...parsedFallback.primary]));
        const allSwapped = Array.from(new Set([...parsed.swapped, ...parsedFallback.swapped]));

        if (allPrimary.includes(targetDateStr)) {
            exactMatches.push(row);
        } else if (allSwapped.includes(targetDateStr)) {
            swappedMatches.push(row);
        } else if (options?.allowDayOnly && parsed.dayOnly === targetDay && targetMonth >= 1) {
            dayOnlyMatches.push(row);
        } else if (allPrimary.length === 0 && allSwapped.length === 0 && parsed.dayOnly === undefined) {
            unparseableRows.push({ row, index: idx });
        }
    });

    if (exactMatches.length > 0) return exactMatches;
    if (swappedMatches.length > 0) return swappedMatches;
    if (dayOnlyMatches.length > 0) return dayOnlyMatches;

    // Positional fallback for Friday rows whose date cell is blank or non-date text (e.g. "Friday 1" / "الجمعة الأولى")
    if (options?.fridayDatesInRange && unparseableRows.length > 0) {
        const friIdx = options.fridayDatesInRange.indexOf(targetDateStr);
        if (friIdx !== -1) {
            const byIndex = unparseableRows.find(u => u.index === friIdx);
            if (byIndex) return [byIndex.row];
        }
    }

    return [];
};

const inferFallbackTimeForColumn = (
    colTitle: string,
    shiftType?: string,
    defaultFallback = '08:00 - 16:00'
): string => {
    const hint = `${shiftType || ''} ${colTitle || ''}`.toLowerCase();
    if (/night|ليل|نايت/.test(hint)) return '23:00 - 08:00';
    if (/evening|مساء|مسائي/.test(hint)) return '15:00 - 24:00';
    if (/broken|مقسم|فترتين/.test(hint)) return '09:00 - 13:00, 17:00 - 22:00';
    if (/morning|صباح|صباحي/.test(hint)) return '08:00 - 17:00';
    if (/cath|قسطرة|قسطره/.test(hint)) return '08:00 - 20:00';
    if (/mri|رنين/.test(hint)) return '09:00 - 13:00, 17:00 - 22:00';
    return defaultFallback;
};

const isPlaceholderStaffName = (name: string): boolean => {
    const n = name.trim().toLowerCase();
    return !n || n === 'new staff' || n === 'staff name' || n === 'new dr' || n === 'new doctor';
};

const addDaysIso = (dateStr: string, delta: number): string => {
    const dt = new Date(`${dateStr}T12:00:00`);
    dt.setDate(dt.getDate() + delta);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

const formatHourRangeLabel = (startHour: number, endHour: number): string => {
    const f = (h: number) => `${String(h % 24).padStart(2, '0')}:00`;
    return `${f(startHour)} – ${endHour === 24 ? '24:00' : f(endHour)}`;
};

export const formatHour12Compact = (hour: number, isAr: boolean): string => {
    const normalized = ((hour % 24) + 24) % 24;
    if (normalized === 0) return isAr ? '12ص' : '12a';
    if (normalized === 12) return isAr ? '12م' : '12p';
    if (normalized < 12) return `${normalized}${isAr ? 'ص' : 'a'}`;
    return `${normalized - 12}${isAr ? 'م' : 'p'}`;
};

export const mapJobCategoryToGroup = (cat?: string): StaffCategoryKey | null => {
    if (!cat) return null;
    const c = cat.toLowerCase().trim();
    if (['technician', 'technologist', 'specialist', 'tech', 'فني', 'أخصائي', 'اخصائي'].some(k => c.includes(k))) {
        return 'tech_pool';
    }
    if (['usg', 'ultrasound', 'sonar', 'سونار', 'موجات'].some(k => c.includes(k))) {
        return 'usg';
    }
    if (['reception', 'receptionist', 'استقبال', 'admin'].some(k => c.includes(k))) {
        return 'reception';
    }
    if (['doctor', 'consultant', 'طبيب', 'استشاري'].some(k => c.includes(k))) {
        return 'doctor';
    }
    if (['nurse', 'nursing', 'تمريض', 'ممرض'].some(k => c.includes(k))) {
        return 'nurse';
    }
    if (['worker', 'cleaner', 'service', 'housekeeping', 'عامل', 'خدمات'].some(k => c.includes(k))) {
        return 'worker';
    }
    if (['rso', 'maintenance', 'engineer', 'other'].some(k => c.includes(k))) {
        return 'other';
    }
    return null;
};

interface UserLookupIndex {
    byId: Map<string, User>;
    byNormName: Map<string, User>;
}

const buildUserIndex = (users: User[]): UserLookupIndex => {
    const byId = new Map<string, User>();
    const byNormName = new Map<string, User>();
    (users || []).forEach(u => {
        if (u.id) byId.set(u.id, u);
        if (u.uid) byId.set(u.uid, u);
        if (u.name) byNormName.set(normalizeStaffName(u.name), u);
    });
    return { byId, byNormName };
};

export const resolveStaffCategory = (
    userId: string | undefined,
    name: string,
    location: string,
    source: CoverageSourceType,
    index: UserLookupIndex
): StaffCategoryKey => {
    if (source === 'doctor') return 'doctor';

    const matchedUser =
        (userId ? index.byId.get(userId) : undefined) ||
        index.byNormName.get(normalizeStaffName(name));

    if (matchedUser) {
        const r = String(matchedUser.role || '').toLowerCase().trim();
        if (r === 'doctor') return 'doctor';
        const fromCat = mapJobCategoryToGroup(matchedUser.jobCategory);
        if (fromCat) return fromCat;
    }

    const nameLow = (name || '').toLowerCase();
    if (/^(dr\.|dr\s|د\.|د\/|دكتور)/.test(nameLow)) return 'doctor';

    const locLow = (location || '').toLowerCase();
    if (/usg|ultrasound|sonar|سونار|موجات/.test(locLow)) return 'usg';
    if (/reception|استقبال|desk/.test(locLow)) return 'reception';
    if (/nurse|تمريض|ممرض/.test(locLow)) return 'nurse';
    if (/worker|cleaner|عامل|خدمات/.test(locLow)) return 'worker';

    return 'tech_pool';
};

interface RawShiftSegment {
    staffKey: string;
    userId?: string;
    name: string;
    category: StaffCategoryKey;
    location: string;
    source: CoverageSourceType;
    startTime: string;
    endTime: string;
    isShortDay?: boolean;
    note?: string;
}

const staffMatchesDateBounds = (staff: VisualStaff, dateStr: string): boolean => {
    if (staff.startDate && dateStr < staff.startDate) return false;
    if (staff.endDate && dateStr > staff.endDate) return false;
    return true;
};

const getRawShiftsForDate = (
    dateStr: string,
    input: CoverageDatasetInput,
    userIndex: UserLookupIndex,
    fridayDatesInRange: string[] = []
): {
    dayMode: DayModeType;
    occasionLabel?: string;
    segments: RawShiftSegment[];
    offStaff: OffStaffEntry[];
} => {
    const dObj = new Date(`${dateStr}T12:00:00`);
    const dow = dObj.getDay();
    const isFriday = dow === 5;
    const defaultYear = parseInt(dateStr.slice(0, 4), 10);
    const segments: RawShiftSegment[] = [];
    const offStaff: OffStaffEntry[] = [];

    const sourceFilter = input.sourceFilter || 'all';
    const allowGeneralFamily = sourceFilter === 'all' || sourceFilter === 'general_only';
    const allowExtended = sourceFilter === 'all' || sourceFilter === 'extended_only';
    // Friday has a single unified roster separate from both General & Extended,
    // so ALWAYS pull Friday staff on Fridays to prevent false full-day deficits.
    const allowFridayRoster = true;

    const pushVisualStaff = (
        list: VisualStaff[] | undefined,
        location: string,
        fallbackTime: string,
        source: CoverageSourceType
    ) => {
        if (!list || !Array.isArray(list)) return;
        list.forEach(s => {
            if (!s?.name || isPlaceholderStaffName(s.name)) return;
            if (!staffMatchesDateBounds(s, dateStr)) return;
            const category = resolveStaffCategory(s.userId, s.name, location, source, userIndex);
            if (input.categoryFilter !== 'all' && category !== input.categoryFilter) return;

            const effectiveFallback = inferFallbackTimeForColumn(location, s.shiftType, fallbackTime);
            const rawTime = s.time && s.time.trim() ? s.time : effectiveFallback;
            const parsed = parseCoverageShifts(rawTime);
            const effective =
                parsed.length > 0
                    ? parsed
                    : parseCoverageShifts(effectiveFallback).length > 0
                    ? parseCoverageShifts(effectiveFallback)
                    : [{ start: '08:00', end: '16:00' }];
            effective.forEach(sh => {
                segments.push({
                    staffKey: s.userId || normalizeStaffName(s.name),
                    userId: s.userId,
                    name: s.name,
                    category,
                    location: location || 'General',
                    source,
                    startTime: sh.start,
                    endTime: sh.end,
                    note: s.note,
                });
            });
        });
    };

    const pushDynamicRowStaff = (
        row: Record<string, any>,
        columns: ScheduleColumn[],
        defaultFallbackTime: string,
        source: CoverageSourceType
    ) => {
        const handledKeys = new Set<string>(['id', 'date', 'note', 'title', 'occasion']);
        columns.forEach(col => {
            handledKeys.add(col.id);
            const list = row[col.id] as VisualStaff[] | undefined;
            const colFallback =
                col.time && col.time.trim()
                    ? col.time
                    : inferFallbackTimeForColumn(col.title, undefined, defaultFallbackTime);
            pushVisualStaff(list, col.title, colFallback, source);
        });
        // Also rescue any staff arrays stored under row keys missing from columns
        Object.keys(row).forEach(key => {
            if (handledKeys.has(key)) return;
            const val = row[key];
            if (!Array.isArray(val) || val.length === 0) return;
            const first = val[0];
            if (first && typeof first === 'object' && 'name' in first) {
                const colFallback = inferFallbackTimeForColumn(key, undefined, defaultFallbackTime);
                pushVisualStaff(val as VisualStaff[], key.toUpperCase(), colFallback, source);
            }
        });
    };

    // 1. Check Exception Day
    const matchedEx = input.exceptions.find(ex => ex.date === dateStr);
    if (matchedEx) {
        if (allowGeneralFamily) {
            matchedEx.columns?.forEach(col => pushVisualStaff(col.staff, col.title, col.defaultTime, 'exception'));
            matchedEx.commonDuties?.forEach(duty => pushVisualStaff(duty.staff, duty.section, duty.time, 'exception'));
        }
        if (allowGeneralFamily && matchedEx.doctorData && matchedEx.doctorColumns) {
            matchedEx.doctorData.forEach(row => {
                matchedEx.doctorColumns?.forEach(col => {
                    const list = row[col.id] as VisualStaff[] | undefined;
                    pushVisualStaff(list, col.title, col.time || '09:00 - 17:00', 'doctor');
                });
            });
        }
        return {
            dayMode: 'exception',
            occasionLabel: matchedEx.note || 'Exception Day',
            segments,
            offStaff,
        };
    }

    // 2. Check Holiday Row matching exact date
    const matchedHoliday = input.holidayData.find(row => {
        const d = row.date
            ? extractDateFromText(row.date, defaultYear) || row.date
            : extractDateFromText(row.occasion || '', defaultYear);
        return d === dateStr;
    });
    if (matchedHoliday) {
        if (allowGeneralFamily) {
            pushDynamicRowStaff(matchedHoliday, input.holidayColumns, '08:00 - 20:00', 'holiday');
        }
        return {
            dayMode: 'holiday',
            occasionLabel: matchedHoliday.occasion || 'Holiday',
            segments,
            offStaff,
        };
    }

    // 3. Check Ramadan range
    const hasRamadanContent =
        input.ramadanData.some(c => c.staff.length > 0) ||
        input.ramadanCommonDuties.some(d => d.staff.length > 0) ||
        input.ramadanFridayData.length > 0;
    const isRamadanDay = Boolean(
        hasRamadanContent &&
        input.ramadanStartDate &&
        input.ramadanEndDate &&
        dateStr >= input.ramadanStartDate &&
        dateStr <= input.ramadanEndDate
    );

    if (isRamadanDay && isFriday) {
        if (allowFridayRoster) {
            const matchedRamadanFriRows = matchRowsForTargetDate(
                input.ramadanFridayData,
                dateStr,
                defaultYear,
                { allowDayOnly: true, fridayDatesInRange }
            );
            if (matchedRamadanFriRows.length > 0) {
                matchedRamadanFriRows.forEach(rFriRow => {
                    pushDynamicRowStaff(rFriRow, input.ramadanFridayColumns, '08:00 - 16:00', 'ramadan');
                });
            } else {
                // Fallback to regular Friday roster if Ramadan Friday sheet doesn't cover this date
                const matchedFriRows = matchRowsForTargetDate(
                    input.fridayData,
                    dateStr,
                    defaultYear,
                    { allowDayOnly: true, fridayDatesInRange }
                );
                matchedFriRows.forEach(friRow => {
                    pushDynamicRowStaff(friRow, input.fridayColumns, '08:00 - 16:00', 'friday');
                });
            }

            const matchedDrFriRows = matchRowsForTargetDate(
                input.doctorFridayData,
                dateStr,
                defaultYear,
                { allowDayOnly: true, fridayDatesInRange }
            );
            matchedDrFriRows.forEach(drFriRow => {
                pushDynamicRowStaff(drFriRow, input.doctorFridayColumns, '09:00 - 21:00', 'doctor');
            });
        }
        return { dayMode: 'ramadan_friday', segments, offStaff };
    }

    if (isRamadanDay) {
        if (allowGeneralFamily) {
            input.ramadanData.forEach(col => pushVisualStaff(col.staff, col.title, col.defaultTime, 'ramadan'));
            input.ramadanCommonDuties.forEach(duty => pushVisualStaff(duty.staff, duty.section, duty.time, 'ramadan'));
        }
        return { dayMode: 'ramadan', segments, offStaff };
    }

    // 4. Friday Schedule
    if (isFriday) {
        if (allowFridayRoster) {
            const matchedFriRows = matchRowsForTargetDate(
                input.fridayData,
                dateStr,
                defaultYear,
                { allowDayOnly: true, fridayDatesInRange }
            );
            matchedFriRows.forEach(friRow => {
                pushDynamicRowStaff(friRow, input.fridayColumns, '08:00 - 16:00', 'friday');
            });

            const matchedDrFriRows = matchRowsForTargetDate(
                input.doctorFridayData,
                dateStr,
                defaultYear,
                { allowDayOnly: true, fridayDatesInRange }
            );
            matchedDrFriRows.forEach(drFriRow => {
                pushDynamicRowStaff(drFriRow, input.doctorFridayColumns, '09:00 - 21:00', 'doctor');
            });
        }
        return { dayMode: 'friday', segments, offStaff };
    }

    // 5. Regular Sat–Thu: General Duty + Extended Rotation + Doctors Weekly
    if (allowGeneralFamily) {
        input.generalData.forEach(col => pushVisualStaff(col.staff, col.title, col.defaultTime, 'general'));
        input.commonDuties.forEach(duty => pushVisualStaff(duty.staff, duty.section, duty.time, 'common'));

        input.doctorData.forEach(row => {
            const sD = row.startDate;
            const eD = row.endDate;
            if (sD && dateStr < sD) return;
            if (eD && dateStr > eD) return;
            input.doctorColumns.forEach(col => {
                const list = row[col.id] as VisualStaff[] | undefined;
                pushVisualStaff(list, col.title, col.time || '09:00 - 17:00', 'doctor');
            });
        });
    }

    if (
        allowExtended &&
        (input.extendedSchedule.enabled || input.extendedSchedule.entries.length > 0) &&
        getSaudiWorkdaySlot(dateStr) !== -1
    ) {
        input.extendedSchedule.entries.forEach(entry => {
            const assign = entry.days?.[dateStr];
            if (!assign) return;
            const grp = input.extendedSchedule.groups.find(g => g.id === assign.shiftGroupId);
            const loc = (assign.location || entry.defaultLocation || grp?.defaultLocation || assign.shiftTitle || 'Extended').trim();
            const category = resolveStaffCategory(entry.userId, entry.name, loc, 'extended', userIndex);
            if (input.categoryFilter !== 'all' && category !== input.categoryFilter) return;

            if (assign.status === 'off') {
                offStaff.push({
                    staffKey: entry.userId || normalizeStaffName(entry.name),
                    userId: entry.userId,
                    name: entry.name,
                    category,
                    groupTitle: assign.shiftTitle || grp?.title,
                    note: assign.note,
                });
                return;
            }
            segments.push({
                staffKey: entry.userId || normalizeStaffName(entry.name),
                userId: entry.userId,
                name: entry.name,
                category,
                location: loc,
                source: 'extended',
                startTime: assign.startTime,
                endTime: assign.endTime,
                isShortDay: assign.status === 'work_8',
                note: assign.note || entry.note || grp?.groupNote,
            });
        });
    }

    return { dayMode: 'normal', segments, offStaff };
};

export const computeTargetForHour = (
    categoryFilter: CategoryFilterKey,
    period: 'night' | 'morning' | 'evening',
    isFriday: boolean,
    categoryTargets: CategoryTargetsMap,
    activeCategoriesInSchedule: Set<StaffCategoryKey>
): number => {
    const pick = (t: CoverageTargets) =>
        isFriday ? t.friday : period === 'morning' ? t.morning : period === 'evening' ? t.evening : t.night;

    if (categoryFilter !== 'all') {
        return pick(categoryTargets[categoryFilter]);
    }
    let sum = 0;
    activeCategoriesInSchedule.forEach(cat => {
        sum += pick(categoryTargets[cat]);
    });
    return sum;
};

export const analyzeScheduleCoverage = (input: CoverageDatasetInput): DailyCoverageReport[] => {
    const dates = enumerateDateRange(input.startDate, input.endDate);
    if (dates.length === 0) return [];

    const userIndex = buildUserIndex(input.allUsers);
    const prevDate = addDaysIso(dates[0], -1);
    const fridayDatesInRange = dates.filter(d => new Date(`${d}T12:00:00`).getDay() === 5);
    const cache = new Map<string, ReturnType<typeof getRawShiftsForDate>>();

    const getCached = (d: string) => {
        if (!cache.has(d)) {
            cache.set(d, getRawShiftsForDate(d, input, userIndex, fridayDatesInRange));
        }
        return cache.get(d)!;
    };

    getCached(prevDate);
    dates.forEach(d => getCached(d));

    // Discover which categories appear anywhere in the dataset so 'all' target sums only relevant roles
    const activeCategoriesInSchedule = new Set<StaffCategoryKey>();
    dates.forEach(d => {
        getCached(d).segments.forEach(seg => activeCategoriesInSchedule.add(seg.category));
    });
    if (activeCategoriesInSchedule.size === 0) {
        activeCategoriesInSchedule.add('tech_pool');
    }

    return dates.map(dateStr => {
        const cur = getCached(dateStr);
        const prev = getCached(addDaysIso(dateStr, -1));
        const dObj = new Date(`${dateStr}T12:00:00`);
        const dow = dObj.getDay();
        const isFriday = dow === 5;

        const todayInstances: ActiveShiftInstance[] = [];

        cur.segments.forEach(seg => {
            const sMin = toMinutes(seg.startTime);
            const rawEMin = toMinutes(seg.endTime);
            const isOvernight = rawEMin <= sMin;
            const eMinSameDay = isOvernight ? 1440 : Math.min(1440, rawEMin);
            if (eMinSameDay > sMin) {
                todayInstances.push({
                    staffKey: seg.staffKey,
                    userId: seg.userId,
                    name: seg.name,
                    category: seg.category,
                    location: seg.location,
                    source: seg.source,
                    shiftLabel: `${seg.startTime}–${seg.endTime}`,
                    startMin: sMin,
                    endMin: eMinSameDay,
                    isCarryOver: false,
                    isShortDay: seg.isShortDay,
                    note: seg.note,
                });
            }
        });

        prev.segments.forEach(seg => {
            const sMin = toMinutes(seg.startTime);
            const rawEMin = toMinutes(seg.endTime);
            if (rawEMin <= sMin && rawEMin > 0) {
                todayInstances.push({
                    staffKey: seg.staffKey,
                    userId: seg.userId,
                    name: seg.name,
                    category: seg.category,
                    location: seg.location,
                    source: seg.source,
                    shiftLabel: `${seg.startTime}–${seg.endTime}`,
                    startMin: 0,
                    endMin: rawEMin,
                    isCarryOver: true,
                    isShortDay: seg.isShortDay,
                    note: seg.note,
                });
            }
        });

        const hourly: HourlyCoveragePoint[] = [];
        for (let h = 0; h < 24; h++) {
            const hStart = h * 60;
            const hEnd = (h + 1) * 60;
            const seenInHour = new Map<string, ActiveShiftInstance>();

            todayInstances.forEach(inst => {
                if (inst.startMin < hEnd && inst.endMin > hStart) {
                    if (!seenInHour.has(inst.staffKey)) {
                        seenInHour.set(inst.staffKey, inst);
                    }
                }
            });

            const activeList = Array.from(seenInHour.values());
            const period: 'night' | 'morning' | 'evening' =
                h < 8 ? 'night' : h < 16 ? 'morning' : 'evening';
            const target = computeTargetForHour(
                input.categoryFilter,
                period,
                isFriday,
                input.categoryTargets,
                activeCategoriesInSchedule
            );

            let techPoolCount = 0;
            let usgCount = 0;
            let receptionCount = 0;
            let doctorCount = 0;
            let nurseCount = 0;
            let workerCount = 0;
            let otherCount = 0;

            let generalCount = 0;
            let extendedCount = 0;
            let specialCount = 0;

            activeList.forEach(a => {
                if (a.category === 'tech_pool') techPoolCount++;
                else if (a.category === 'usg') usgCount++;
                else if (a.category === 'reception') receptionCount++;
                else if (a.category === 'doctor') doctorCount++;
                else if (a.category === 'nurse') nurseCount++;
                else if (a.category === 'worker') workerCount++;
                else otherCount++;

                if (a.source === 'general' || a.source === 'common') generalCount++;
                else if (a.source === 'extended') extendedCount++;
                else specialCount++;
            });

            const totalCount = activeList.length;
            const deficit = Math.max(0, target - totalCount);

            let status: HourlyCoveragePoint['status'] = 'covered';
            if (totalCount < target) status = 'shortage';
            else if (totalCount === target) status = 'tight';
            else if (totalCount >= target + 2) status = 'peak';

            hourly.push({
                hour: h,
                hourLabel: `${String(h).padStart(2, '0')}:00`,
                shortLabel: `${String(h).padStart(2, '0')}`,
                period,
                totalCount,
                techPoolCount,
                usgCount,
                receptionCount,
                doctorCount,
                nurseCount,
                workerCount,
                otherCount,
                generalCount,
                extendedCount,
                specialCount,
                target,
                deficit,
                status,
                staff: activeList,
            });
        }

        const shortageWindows: ShortageWindow[] = [];
        let curShortage: ShortageWindow | null = null;
        hourly.forEach(pt => {
            if (pt.deficit > 0) {
                if (!curShortage) {
                    curShortage = {
                        startHour: pt.hour,
                        endHour: pt.hour + 1,
                        label: formatHourRangeLabel(pt.hour, pt.hour + 1),
                        minCount: pt.totalCount,
                        target: pt.target,
                        maxDeficit: pt.deficit,
                        periodLabels: [pt.period],
                    };
                } else {
                    curShortage.endHour = pt.hour + 1;
                    curShortage.label = formatHourRangeLabel(curShortage.startHour, curShortage.endHour);
                    curShortage.minCount = Math.min(curShortage.minCount, pt.totalCount);
                    curShortage.target = Math.max(curShortage.target, pt.target);
                    curShortage.maxDeficit = Math.max(curShortage.maxDeficit, pt.deficit);
                    if (!curShortage.periodLabels.includes(pt.period)) {
                        curShortage.periodLabels.push(pt.period);
                    }
                }
            } else if (curShortage) {
                shortageWindows.push(curShortage);
                curShortage = null;
            }
        });
        if (curShortage) shortageWindows.push(curShortage);

        const maxHourly = hourly.reduce((mx, p) => Math.max(mx, p.totalCount), 0);
        const overlapWindows: OverlapWindow[] = [];
        let curOverlap: OverlapWindow | null = null;
        hourly.forEach(pt => {
            if (pt.totalCount >= pt.target + 2 && pt.totalCount >= Math.max(3, maxHourly - 2)) {
                if (!curOverlap) {
                    curOverlap = {
                        startHour: pt.hour,
                        endHour: pt.hour + 1,
                        label: formatHourRangeLabel(pt.hour, pt.hour + 1),
                        maxCount: pt.totalCount,
                    };
                } else {
                    curOverlap.endHour = pt.hour + 1;
                    curOverlap.label = formatHourRangeLabel(curOverlap.startHour, curOverlap.endHour);
                    curOverlap.maxCount = Math.max(curOverlap.maxCount, pt.totalCount);
                }
            } else if (curOverlap) {
                overlapWindows.push(curOverlap);
                curOverlap = null;
            }
        });
        if (curOverlap) overlapWindows.push(curOverlap);

        const shortageHoursCount = hourly.filter(h => h.deficit > 0).length;
        const coveredHoursCount = 24 - shortageHoursCount;
        const minStaffCount = hourly.reduce((mn, h) => Math.min(mn, h.totalCount), Infinity);
        const maxStaffCount = maxHourly;
        const avgStaffCount = Math.round((hourly.reduce((s, h) => s + h.totalCount, 0) / 24) * 10) / 10;
        const maxDeficit = hourly.reduce((mx, h) => Math.max(mx, h.deficit), 0);

        const uniqueActive = new Set<string>();
        const unitMap = new Map<string, Set<string>>();
        const catSets: Record<StaffCategoryKey, Set<string>> = {
            tech_pool: new Set(),
            usg: new Set(),
            reception: new Set(),
            doctor: new Set(),
            nurse: new Set(),
            worker: new Set(),
            other: new Set(),
        };

        cur.segments.forEach(seg => {
            uniqueActive.add(seg.staffKey);
            catSets[seg.category].add(seg.staffKey);
            const unitKey = seg.location || 'General';
            if (!unitMap.has(unitKey)) unitMap.set(unitKey, new Set());
            unitMap.get(unitKey)!.add(seg.staffKey);
        });

        const unitBreakdown = Array.from(unitMap.entries())
            .map(([unit, set]) => ({ unit, count: set.size }))
            .sort((a, b) => b.count - a.count);

        return {
            date: dateStr,
            dayOfWeek: dow,
            dayMode: cur.dayMode,
            occasionLabel: cur.occasionLabel,
            hourly,
            shortageWindows,
            overlapWindows,
            shortageHoursCount,
            coveredHoursCount,
            minStaffCount: minStaffCount === Infinity ? 0 : minStaffCount,
            maxStaffCount,
            avgStaffCount,
            maxDeficit,
            uniqueActiveCount: uniqueActive.size,
            offStaff: cur.offStaff,
            unitBreakdown,
            categoryCounts: {
                tech_pool: catSets.tech_pool.size,
                usg: catSets.usg.size,
                reception: catSets.reception.size,
                doctor: catSets.doctor.size,
                nurse: catSets.nurse.size,
                worker: catSets.worker.size,
                other: catSets.other.size,
            },
        };
    });
};

export interface FridayEntryShift {
    userId?: string;
    name: string;
    shiftLabel: string;
    startTime: string;
    endTime: string;
    note?: string;
}

/**
 * Extracts all scheduled Friday shifts for a single Friday date (YYYY-MM-DD),
 * supporting Ramadan Friday sheets (with fallback to regular Friday rows),
 * flexible date formats, positional fallback, and blank-time inference.
 */
export function getFridayShiftsForDate(params: {
    dateStr: string;
    fridayData?: FridayScheduleRow[];
    fridayColumns?: ScheduleColumn[];
    ramadanFridayData?: FridayScheduleRow[];
    ramadanFridayColumns?: ScheduleColumn[];
    ramadanStartDate?: string;
    ramadanEndDate?: string;
    fridayDatesInRange?: string[];
}): FridayEntryShift[] {
    const {
        dateStr,
        fridayData = [],
        fridayColumns = [],
        ramadanFridayData = [],
        ramadanFridayColumns = [],
        ramadanStartDate = '',
        ramadanEndDate = '',
        fridayDatesInRange = [],
    } = params;

    if (!dateStr) return [];
    const defaultYear = parseInt(dateStr.slice(0, 4), 10) || new Date().getFullYear();
    const results: FridayEntryShift[] = [];

    const extractFromRows = (rows: FridayScheduleRow[], columns: ScheduleColumn[], defaultFallback: string) => {
        const matched = matchRowsForTargetDate(rows, dateStr, defaultYear, {
            allowDayOnly: true,
            fridayDatesInRange,
        });
        matched.forEach(row => {
            const handledKeys = new Set<string>(['id', 'date', 'note', 'title', 'occasion']);

            const pushList = (list: VisualStaff[] | undefined, colTitle: string, colTime?: string) => {
                if (!list || !Array.isArray(list)) return;
                const fallbackBase =
                    colTime && colTime.trim()
                        ? colTime
                        : inferFallbackTimeForColumn(colTitle, undefined, defaultFallback);
                list.forEach(s => {
                    if (!s?.name || isPlaceholderStaffName(s.name)) return;
                    const effectiveFallback = inferFallbackTimeForColumn(colTitle, s.shiftType, fallbackBase);
                    const rawTime = s.time && s.time.trim() ? s.time : effectiveFallback;
                    const parsed = parseCoverageShifts(rawTime);
                    const effective =
                        parsed.length > 0
                            ? parsed
                            : parseCoverageShifts(effectiveFallback).length > 0
                            ? parseCoverageShifts(effectiveFallback)
                            : [{ start: '08:00', end: '16:00' }];
                    effective.forEach(sh => {
                        results.push({
                            userId: s.userId,
                            name: s.name.trim(),
                            shiftLabel: (colTitle || '').trim(),
                            startTime: sh.start,
                            endTime: sh.end,
                            note: s.note,
                        });
                    });
                });
            };

            columns.forEach(col => {
                handledKeys.add(col.id);
                pushList(row[col.id] as VisualStaff[] | undefined, col.title, col.time);
            });

            Object.keys(row).forEach(key => {
                if (handledKeys.has(key)) return;
                const val = row[key];
                if (!Array.isArray(val) || val.length === 0) return;
                const first = val[0];
                if (first && typeof first === 'object' && 'name' in first) {
                    pushList(val as VisualStaff[], key.toUpperCase());
                }
            });
        });
        return matched.length > 0;
    };

    const isRamadanFri = Boolean(
        ramadanFridayData.length > 0 &&
            ramadanStartDate &&
            ramadanEndDate &&
            dateStr >= ramadanStartDate &&
            dateStr <= ramadanEndDate
    );

    if (isRamadanFri) {
        const hadRamadanMatch = extractFromRows(ramadanFridayData, ramadanFridayColumns, '08:00 - 16:00');
        if (!hadRamadanMatch && fridayData.length > 0) {
            extractFromRows(fridayData, fridayColumns, '08:00 - 16:00');
        }
    } else if (fridayData.length > 0) {
        extractFromRows(fridayData, fridayColumns, '08:00 - 16:00');
    }

    return results;
}

