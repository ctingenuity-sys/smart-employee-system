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
    str.replace(/[٠-٩]/g, d => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)]);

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
        normalized.includes('24 ساعه')
    ) {
        return [{ start: '00:00', end: '24:00' }];
    }

    const cleanText = normalized.replace(/[()（）]/g, ' ').trim();
    const segments = cleanText.split(
        /[\/,]|\s+and\s+|&|\s+(?=\d{1,2}(?::\d{2})?\s*(?:am|pm|mn|noon))/i
    );
    const shifts: { start: string; end: string }[] = [];
    const hasAmPm = (str: string) => /am|pm|ص|م|مساء|صباح/i.test(str);

    segments.forEach(seg => {
        const trimmed = seg.trim();
        if (!trimmed) return;
        const rangeParts = trimmed.split(/\s*(?:[-–—]|\bto\b|الى|إلى)\s*/i);
        if (rangeParts.length >= 2) {
            const startStr = rangeParts[0].trim();
            const endStr = rangeParts[rangeParts.length - 1].trim();
            const s = convertTo24Hour(startStr);
            let e = convertTo24Hour(endStr);
            if (s && e) {
                const startHour = parseInt(s.split(':')[0], 10);
                const endHour = parseInt(e.split(':')[0], 10);
                if (!hasAmPm(startStr) && !hasAmPm(endStr) && endHour < startHour) {
                    let newEndHour = endHour + 12;
                    if (newEndHour > 24) newEndHour -= 24;
                    e = `${String(newEndHour).padStart(2, '0')}:${e.split(':')[1]}`;
                }
                shifts.push({ start: s, end: e });
            }
        }
    });

    return shifts;
};

const extractDateFromText = (input: string, defaultYear?: number): string | undefined => {
    if (!input) return undefined;
    const text = normalizeDigits(input).trim();
    const year = defaultYear || new Date().getFullYear();

    const dmyFull = text.match(/(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{4})/);
    if (dmyFull) {
        return `${dmyFull[3]}-${dmyFull[2].padStart(2, '0')}-${dmyFull[1].padStart(2, '0')}`;
    }

    const ymdFull = text.match(/(\d{4})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{1,2})/);
    if (ymdFull) {
        return `${ymdFull[1]}-${ymdFull[2].padStart(2, '0')}-${ymdFull[3].padStart(2, '0')}`;
    }

    const dmShort = text.match(/(\d{1,2})\s*[-/.]\s*(\d{1,2})/);
    if (dmShort) {
        const d = parseInt(dmShort[1], 10);
        const m = parseInt(dmShort[2], 10);
        if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
            return `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        }
    }

    return undefined;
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
    userIndex: UserLookupIndex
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

    const pushVisualStaff = (
        list: VisualStaff[] | undefined,
        location: string,
        fallbackTime: string,
        source: CoverageSourceType
    ) => {
        if (!list || !Array.isArray(list)) return;
        list.forEach(s => {
            if (!s?.name || !s.name.trim()) return;
            if (!staffMatchesDateBounds(s, dateStr)) return;
            const category = resolveStaffCategory(s.userId, s.name, location, source, userIndex);
            if (input.categoryFilter !== 'all' && category !== input.categoryFilter) return;

            const parsed = parseCoverageShifts(s.time && s.time.trim() ? s.time : fallbackTime);
            const effective = parsed.length > 0 ? parsed : [{ start: '08:00', end: '16:00' }];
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
        const d = row.date || extractDateFromText(row.occasion || '', defaultYear);
        return d === dateStr;
    });
    if (matchedHoliday) {
        if (allowGeneralFamily) {
            input.holidayColumns.forEach(col => {
                const list = matchedHoliday[col.id] as VisualStaff[] | undefined;
                pushVisualStaff(list, col.title, col.time || '08:00 - 20:00', 'holiday');
            });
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
        if (allowGeneralFamily) {
            const rFriRow = input.ramadanFridayData.find(row => {
                const d = extractDateFromText(row.date || '', defaultYear) || row.date;
                return d === dateStr;
            });
            if (rFriRow) {
                input.ramadanFridayColumns.forEach(col => {
                    const list = rFriRow[col.id] as VisualStaff[] | undefined;
                    pushVisualStaff(list, col.title, col.time || '08:00 - 16:00', 'ramadan');
                });
            }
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
        if (allowGeneralFamily) {
            const friRow = input.fridayData.find(row => {
                const d = extractDateFromText(row.date || '', defaultYear) || row.date;
                return d === dateStr;
            });
            if (friRow) {
                input.fridayColumns.forEach(col => {
                    const list = friRow[col.id] as VisualStaff[] | undefined;
                    pushVisualStaff(list, col.title, col.time || '08:00 - 16:00', 'friday');
                });
            }

            const drFriRow = input.doctorFridayData.find(row => {
                const d = extractDateFromText(row.date || '', defaultYear) || row.date;
                return d === dateStr;
            });
            if (drFriRow) {
                input.doctorFridayColumns.forEach(col => {
                    const list = drFriRow[col.id] as VisualStaff[] | undefined;
                    pushVisualStaff(list, col.title, col.time || '09:00 - 21:00', 'doctor');
                });
            }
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
    const cache = new Map<string, ReturnType<typeof getRawShiftsForDate>>();

    const getCached = (d: string) => {
        if (!cache.has(d)) {
            cache.set(d, getRawShiftsForDate(d, input, userIndex));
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
