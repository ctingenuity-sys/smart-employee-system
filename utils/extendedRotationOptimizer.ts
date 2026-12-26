import {
    CommonDuty,
    ExtendedDayAssignment,
    ExtendedScheduleConfig,
    ExtendedScheduleStaffEntry,
    ExtendedShiftGroup,
    ExtendedTrimMode,
    ModalityColumn,
    User,
} from '../types';
import {
    enumerateDateRange,
    getSaudiWorkdaySlot,
    minutesToHHMM,
    toMinutes,
} from './extendedScheduleGenerator';
import { parseCoverageShifts } from './coverageAnalytics';

export type ShiftPatternKey =
    | 'p_12x4'
    | 'p_10x4_8x1'
    | 'p_8x6'
    | 'p_hybrid_person';

export type DayPriorityLevel = 'normal' | 'peak';

export interface CoverageWindow {
    id: string;
    label: string;
    startHour: number; // 0..23
    endHour: number;   // 1..24 (if endHour <= startHour, wraps overnight)
    minStaff: number;
    critical: boolean;
}

export interface CanonicalUnitSnapshot {
    key: string; // normalized lowercase key
    label: string; // exact canonical display title
    source: 'general_col' | 'common_duty' | 'location';
    defaultTime?: string;
    generalStaffCount: number;
    staffNames: string[];
    hourlyCoverage: number[][]; // [6 days Sat..Thu][24 hours]
    peakStaff: number;
    activeHoursSummary: string;
}

export interface SecondaryUnitTarget {
    unitKey: string;
    label: string;
    minStaff: number;
    startHour: number;
    endHour: number;
}

export interface SecondaryUnitStatus {
    unitKey: string;
    label: string;
    requiredMin: number;
    startHour: number;
    endHour: number;
    generalMin: number;
    extendedOtherMin: number;
    totalMin: number;
    totalAvg: number;
    totalMax: number;
    fulfillmentPct: number;
    shortageCount: number; // max(0, requiredMin - totalMin)
}

export interface OptimizerInput {
    unitName: string;
    staffCount: number;
    targetWeeklyHours: number; // default 48
    windows: CoverageWindow[];
    dayPriority: DayPriorityLevel[]; // length 6 for Sat(0)..Thu(5)
    peakExtraStaff: number; // optional extra min staff on peak days (0 or 1)
    allowedPatterns: ShiftPatternKey[];
    allowTeamHybrid: boolean;
    preferConsecutiveOff: boolean;
    rotateOffWeekly: boolean;
    trimMode: ExtendedTrimMode;
    /** Baseline hourly coverage already provided by General Schedule + optional cross-covered units (e.g. Portable) */
    baselineHourlyCoverage?: number[][];
}

export type DaySlotPlan =
    | { kind: 'off'; hours: 0; startHour: 0; endHour: 0 }
    | { kind: 'work'; hours: number; startHour: number; endHour: number; isShort?: boolean };

export interface OptimizedEmployeePlan {
    employeeIndex: number; // 0..staffCount-1
    patternKey: ShiftPatternKey;
    patternLabelAr: string;
    patternLabelEn: string;
    shiftLabelAr: string;
    shiftLabelEn: string;
    groupKey: string;
    colorClass: 'sky' | 'indigo' | 'amber' | 'emerald';
    baseStartHour: number;
    baseHours: number;
    weeklyHours: number;
    offDaysCount: number;
    days: DaySlotPlan[]; // length 6: Sat(0)..Thu(5)
}

export interface WindowResult {
    windowId: string;
    label: string;
    startHour: number;
    endHour: number;
    requiredMin: number;
    actualMin: number;
    actualAvg: number;
    actualMax: number;
    baselineMin: number;
    baselineAvg: number;
    extendedMin: number;
    metHours: number;
    totalHours: number;
    fulfillmentPct: number;
}

export type ScenarioBadgeKey =
    | 'perfect'
    | 'best_coverage'
    | 'most_off'
    | 'smart_hybrid'
    | 'least_fatigue';

export interface RotationScenario {
    id: string;
    titleAr: string;
    titleEn: string;
    summaryAr: string;
    summaryEn: string;
    category: 'pure_12' | 'pure_10' | 'pure_8' | 'mixed_person' | 'team_hybrid';
    badges: ScenarioBadgeKey[];
    employees: OptimizedEmployeePlan[];
    hourlyCoverage: number[][]; // total combined [6 days Sat..Thu][24 hours 0..23]
    baselineHourlyCoverage: number[][]; // General + cross-covered units [6][24]
    extendedOnlyCoverage: number[][]; // Extended contribution only [6][24]
    hourlyRequired: number[][]; // [6 days Sat..Thu][24 hours 0..23]
    windowResults: WindowResult[];
    fulfillmentPct: number;     // 0..100 across all required hour-slots
    criticalMetPct: number;     // 0..100 across critical windows
    worstDeficit: number;       // max(0, req - actual) across required slots
    totalShortfallHours: number;
    avgMinCoverageRatio: number;
    totalOffDaysPerWeek: number;
    avgOffDaysPerEmployee: number;
    avgWeeklyHours: number;
    fatigueScore: number;       // lower is less tiring
    score: number;
}

export interface OptimizerResult {
    scenarios: RotationScenario[];
    theoreticalMinStaff: number; // extra staff needed from Extended (after baseline)
    requiredPersonHoursPerWeek: number; // gross required person-hours
    remainingPersonHoursPerWeek: number; // remaining after General baseline
    baselinePersonHoursCovered: number; // person-hours already covered by General/cross-units
    availablePersonHoursPerWeek: number; // from Extended team being optimized
    isStaffSufficient: boolean;
    maxSingleShiftNeeded: number; // max peak gap needing Extended after baseline
}

export const WORKDAY_NAMES_AR = ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];
export const WORKDAY_NAMES_EN = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'];

const GROUP_COLORS: Array<'sky' | 'indigo' | 'amber' | 'emerald'> = [
    'sky',
    'indigo',
    'amber',
    'emerald',
];

export const COVERAGE_PRESETS: Array<{
    id: string;
    labelAr: string;
    labelEn: string;
    buildWindows: (minStaff: number) => CoverageWindow[];
}> = [
    {
        id: 'day_only',
        labelAr: 'صباح فقط (8ص–4م)',
        labelEn: 'Morning Only (8a–4p)',
        buildWindows: (m) => [
            { id: 'w_m', label: 'صباح / Morning', startHour: 8, endHour: 16, minStaff: m, critical: true },
        ],
    },
    {
        id: 'day_evening',
        labelAr: 'صباح + مساء (8ص–12ص)',
        labelEn: 'Day + Evening (8a–12a)',
        buildWindows: (m) => [
            { id: 'w_m', label: 'صباح / Morning', startHour: 8, endHour: 16, minStaff: m, critical: true },
            { id: 'w_e', label: 'مساء / Evening', startHour: 16, endHour: 24, minStaff: Math.max(1, m - 1), critical: true },
        ],
    },
    {
        id: 'full_24h',
        labelAr: '24 ساعة (اليوم كامل)',
        labelEn: 'Full 24/7 Coverage',
        buildWindows: (m) => [
            { id: 'w_m', label: 'ذروة صباحية / Day Peak', startHour: 8, endHour: 16, minStaff: m, critical: true },
            { id: 'w_e', label: 'مساء / Evening', startHour: 16, endHour: 24, minStaff: Math.max(1, m - 1), critical: true },
            { id: 'w_n', label: 'ليل / Night', startHour: 0, endHour: 8, minStaff: 1, critical: false },
        ],
    },
    {
        id: 'split_peaks',
        labelAr: 'فترتا ذروة (8ص–2م و 4م–10م)',
        labelEn: 'Split Peaks (8a–2p & 4p–10p)',
        buildWindows: (m) => [
            { id: 'w_p1', label: 'ذروة الصباح / AM Peak', startHour: 8, endHour: 14, minStaff: m, critical: true },
            { id: 'w_mid', label: 'بين الفترتين / Midday', startHour: 14, endHour: 16, minStaff: Math.max(1, m - 1), critical: false },
            { id: 'w_p2', label: 'ذروة المساء / PM Peak', startHour: 16, endHour: 22, minStaff: m, critical: true },
        ],
    },
];

export const formatHour12 = (hour: number, isAr = false): string => {
    const h = ((Math.round(hour) % 24) + 24) % 24;
    const h12 = h % 12 === 0 ? 12 : h % 12;
    if (isAr) {
        return `${h12}${h < 12 ? 'ص' : 'م'}`;
    }
    return `${h12}${h < 12 ? 'a' : 'p'}`;
};

export const formatHourRange = (startHour: number, endHour: number, isAr = false): string =>
    `${formatHour12(startHour, isAr)}–${formatHour12(endHour, isAr)}`;

const hourToHHMM = (h: number): string => {
    const norm = ((Math.round(h) % 24) + 24) % 24;
    return `${String(norm).padStart(2, '0')}:00`;
};

const getWindowHours = (w: CoverageWindow): number[] => {
    const hours: number[] = [];
    const s = ((Math.floor(w.startHour) % 24) + 24) % 24;
    const e = ((Math.floor(w.endHour) % 24) + 24) % 24;
    if (w.endHour === 24 && s < 24 && s >= 0 && w.startHour !== 24) {
        for (let h = s; h < 24; h++) hours.push(h);
        return hours;
    }
    if (s === e) {
        for (let h = 0; h < 24; h++) hours.push(h);
        return hours;
    }
    let cur = s;
    let guard = 0;
    while (cur !== e && guard < 24) {
        hours.push(cur);
        cur = (cur + 1) % 24;
        guard++;
    }
    return hours;
};

const shiftCoversHour = (startHour: number, duration: number, hour: number): boolean => {
    const normS = ((startHour % 24) + 24) % 24;
    for (let k = 0; k < duration; k++) {
        if ((normS + k) % 24 === hour) return true;
    }
    return false;
};

const buildHourlyRequiredMatrix = (
    windows: CoverageWindow[],
    dayPriority: DayPriorityLevel[],
    peakExtraStaff: number
): number[][] => {
    const mat: number[][] = Array.from({ length: 6 }, () => Array(24).fill(0));
    for (let d = 0; d < 6; d++) {
        const extra = dayPriority[d] === 'peak' ? Math.max(0, peakExtraStaff) : 0;
        for (const w of windows) {
            const req = Math.max(0, w.minStaff + (w.minStaff > 0 ? extra : 0));
            const hrs = getWindowHours(w);
            for (const h of hrs) {
                if (req > mat[d][h]) mat[d][h] = req;
            }
        }
    }
    return mat;
};

const buildHourlyCriticalMatrix = (windows: CoverageWindow[]): boolean[][] => {
    const mat: boolean[][] = Array.from({ length: 6 }, () => Array(24).fill(false));
    for (const w of windows) {
        if (!w.critical) continue;
        const hrs = getWindowHours(w);
        for (let d = 0; d < 6; d++) {
            for (const h of hrs) mat[d][h] = true;
        }
    }
    return mat;
};

export const createEmptyHourlyMatrix = (): number[][] =>
    Array.from({ length: 6 }, () => Array(24).fill(0));

export const cloneHourlyMatrix = (mat?: number[][]): number[][] => {
    if (!mat || mat.length !== 6) return createEmptyHourlyMatrix();
    return mat.map(row => (Array.isArray(row) && row.length === 24 ? [...row] : Array(24).fill(0)));
};

export const sumHourlyMatrices = (matrices: Array<number[][] | undefined>): number[][] => {
    const out = createEmptyHourlyMatrix();
    for (const mat of matrices) {
        if (!mat || mat.length !== 6) continue;
        for (let d = 0; d < 6; d++) {
            for (let h = 0; h < 24; h++) {
                out[d][h] += mat[d][h] || 0;
            }
        }
    }
    return out;
};

export const normalizeUnitKey = (raw?: string): string =>
    (raw || '').trim().toLowerCase().replace(/\s+/g, ' ');

const stampShiftOnMatrix = (mat: number[][], startHHMM: string, endHHMM: string, allDays = true) => {
    const sMin = toMinutes(startHHMM);
    const eMin = toMinutes(endHHMM);
    if (isNaN(sMin) || isNaN(eMin)) return;
    if (sMin === eMin) {
        // 24h shift
        if (allDays) {
            for (let d = 0; d < 6; d++) {
                for (let h = 0; h < 24; h++) mat[d][h] += 1;
            }
        }
        return;
    }
    const durMin = eMin > sMin ? eMin - sMin : 1440 - sMin + eMin;
    const startH = Math.floor(sMin / 60) % 24;
    const hoursCount = Math.min(24, Math.max(1, Math.ceil(durMin / 60)));
    for (let k = 0; k < hoursCount; k++) {
        const h = (startH + k) % 24;
        if (allDays) {
            for (let d = 0; d < 6; d++) mat[d][h] += 1;
        }
    }
};

const summarizeActiveHours = (mat: number[][]): { peak: number; summary: string } => {
    let peak = 0;
    let firstH = -1;
    let lastH = -1;
    let activeCount = 0;
    for (let h = 0; h < 24; h++) {
        let maxOnHour = 0;
        for (let d = 0; d < 6; d++) {
            if (mat[d][h] > maxOnHour) maxOnHour = mat[d][h];
        }
        if (maxOnHour > peak) peak = maxOnHour;
        if (maxOnHour > 0) {
            activeCount++;
            if (firstH === -1) firstH = h;
            lastH = h;
        }
    }
    if (peak === 0 || firstH === -1) return { peak: 0, summary: '' };
    if (activeCount >= 24) return { peak, summary: '24h' };
    return { peak, summary: formatHourRange(firstH, (lastH + 1) % 24, false) };
};

const isRealStaffName = (name?: string): boolean => {
    const n = (name || '').trim();
    if (!n) return false;
    if (/^[-_—–.]+$/.test(n)) return false;
    if (/^(tbd|tba|empty|vacant|none)$/i.test(n)) return false;
    return true;
};

/**
 * Builds the single canonical list of work locations shared between the General Schedule,
 * Extended Schedule, and Smart Rotation Optimizer (with real General Schedule hourly coverage).
 */
export const buildCanonicalUnits = (
    generalColumns: ModalityColumn[] = [],
    commonDuties: CommonDuty[] = [],
    locations: Array<{ id?: string; name: string }> = []
): CanonicalUnitSnapshot[] => {
    const map = new Map<string, CanonicalUnitSnapshot>();

    const upsert = (
        rawLabel: string,
        source: CanonicalUnitSnapshot['source'],
        defaultTime?: string
    ): CanonicalUnitSnapshot | null => {
        const label = (rawLabel || '').trim();
        if (!label) return null;
        const key = normalizeUnitKey(label);
        if (!map.has(key)) {
            map.set(key, {
                key,
                label,
                source,
                defaultTime,
                generalStaffCount: 0,
                staffNames: [],
                hourlyCoverage: createEmptyHourlyMatrix(),
                peakStaff: 0,
                activeHoursSummary: '',
            });
        }
        const entry = map.get(key)!;
        if (!entry.defaultTime && defaultTime) entry.defaultTime = defaultTime;
        return entry;
    };

    // 1) General Schedule Modality Columns (primary source of truth)
    generalColumns.forEach(col => {
        const entry = upsert(col.title, 'general_col', col.defaultTime);
        if (!entry) return;
        const colFallback = col.defaultTime && col.defaultTime.trim() ? col.defaultTime : '08:00 - 16:00';
        (col.staff || []).forEach(st => {
            if (!isRealStaffName(st.name)) return;
            entry.generalStaffCount += 1;
            if (!entry.staffNames.includes(st.name.trim())) {
                entry.staffNames.push(st.name.trim());
            }
            const rawTime = st.time && st.time.trim() ? st.time : colFallback;
            const parsed = parseCoverageShifts(rawTime);
            const fallbackParsed = parsed.length > 0 ? parsed : parseCoverageShifts(colFallback);
            const shifts = fallbackParsed.length > 0 ? fallbackParsed : [{ start: '08:00', end: '16:00' }];
            shifts.forEach(sh => stampShiftOnMatrix(entry.hourlyCoverage, sh.start, sh.end, true));
        });
    });

    // 2) Common Duties (e.g., Night Shift, Portable On-Call, etc.)
    commonDuties.forEach(duty => {
        const entry = upsert(duty.section, 'common_duty', duty.time);
        if (!entry) return;
        const fallback = duty.time && duty.time.trim() ? duty.time : '23:00 - 08:00';
        (duty.staff || []).forEach(st => {
            if (!isRealStaffName(st.name)) return;
            entry.generalStaffCount += 1;
            if (!entry.staffNames.includes(st.name.trim())) {
                entry.staffNames.push(st.name.trim());
            }
            const rawTime = st.time && st.time.trim() ? st.time : fallback;
            const parsed = parseCoverageShifts(rawTime);
            const fallbackParsed = parsed.length > 0 ? parsed : parseCoverageShifts(fallback);
            const shifts = fallbackParsed.length > 0 ? fallbackParsed : [{ start: '23:00', end: '08:00' }];
            shifts.forEach(sh => stampShiftOnMatrix(entry.hourlyCoverage, sh.start, sh.end, true));
        });
    });

    // 3) Configured department locations from Settings
    locations.forEach(loc => {
        upsert(loc.name, 'location');
    });

    const list = Array.from(map.values()).map(u => {
        const info = summarizeActiveHours(u.hourlyCoverage);
        return {
            ...u,
            peakStaff: info.peak,
            activeHoursSummary: info.summary,
        };
    });

    // Sort: General Columns first, then Common Duties, then Settings Locations
    const orderRank: Record<CanonicalUnitSnapshot['source'], number> = {
        general_col: 0,
        common_duty: 1,
        location: 2,
    };
    list.sort((a, b) => orderRank[a.source] - orderRank[b.source] || b.generalStaffCount - a.generalStaffCount);
    return list;
};

/**
 * Computes typical weekly Sat–Thu hourly coverage already supplied by existing Extended Schedule entries
 * for a given canonical unit key (taking the worst-case day-of-week coverage across dates in range,
 * or 0 if no entries exist yet for that unit).
 */
export const computeExistingExtendedUnitCoverage = (
    config: ExtendedScheduleConfig,
    unitKey: string
): number[][] => {
    const targetKey = normalizeUnitKey(unitKey);
    if (!targetKey || !Array.isArray(config.entries) || config.entries.length === 0) {
        return createEmptyHourlyMatrix();
    }
    const dayCounts = Array.from({ length: 6 }, () => 0);
    const sums = createEmptyHourlyMatrix();
    const seenDatesPerDay: Array<Set<string>> = Array.from({ length: 6 }, () => new Set<string>());

    config.entries.forEach(entry => {
        const grp = config.groups.find(g => g.id === entry.initialGroupId);
        Object.entries(entry.days || {}).forEach(([dStr, assign]) => {
            if (!assign || assign.status === 'off' || assign.status === 'leave') return;
            const slot = getSaudiWorkdaySlot(dStr);
            if (slot === -1) return;
            const assignLoc = normalizeUnitKey(assign.location || entry.defaultLocation || grp?.defaultLocation);
            if (assignLoc !== targetKey) return;
            seenDatesPerDay[slot].add(dStr);
        });
    });

    for (let d = 0; d < 6; d++) {
        dayCounts[d] = seenDatesPerDay[d].size;
    }

    // Track per-(dateStr, hour) count so we can compute minimum typical coverage cleanly
    const dateHourMap = new Map<string, number[]>();
    config.entries.forEach(entry => {
        const grp = config.groups.find(g => g.id === entry.initialGroupId);
        Object.entries(entry.days || {}).forEach(([dStr, assign]) => {
            if (!assign || assign.status === 'off' || assign.status === 'leave') return;
            const slot = getSaudiWorkdaySlot(dStr);
            if (slot === -1) return;
            const assignLoc = normalizeUnitKey(assign.location || entry.defaultLocation || grp?.defaultLocation);
            if (assignLoc !== targetKey) return;
            if (!dateHourMap.has(dStr)) dateHourMap.set(dStr, Array(24).fill(0));
            const arr = dateHourMap.get(dStr)!;
            const sMin = toMinutes(assign.startTime);
            const eMin = toMinutes(assign.endTime);
            if (isNaN(sMin) || isNaN(eMin) || sMin === eMin) return;
            const durMin = eMin > sMin ? eMin - sMin : 1440 - sMin + eMin;
            const startH = Math.floor(sMin / 60) % 24;
            const hrs = Math.min(24, Math.max(1, Math.ceil(durMin / 60)));
            for (let k = 0; k < hrs; k++) arr[(startH + k) % 24] += 1;
        });
    });

    const out = createEmptyHourlyMatrix();
    for (let d = 0; d < 6; d++) {
        if (dayCounts[d] === 0) continue;
        const dates = Array.from(seenDatesPerDay[d]);
        for (let h = 0; h < 24; h++) {
            let minVal = Infinity;
            dates.forEach(ds => {
                const v = dateHourMap.get(ds)?.[h] || 0;
                if (v < minVal) minVal = v;
            });
            out[d][h] = minVal === Infinity ? 0 : minVal;
        }
        // avoid unused var lint warning
        void sums[d];
    }
    return out;
};

/**
 * Evaluates live coverage status for monitored secondary units (e.g., Portable, ER, CT)
 * combining General Schedule + existing Extended Schedule coverage.
 */
export const evaluateSecondaryUnitsStatus = (
    targets: SecondaryUnitTarget[],
    canonicalUnits: CanonicalUnitSnapshot[],
    extConfig: ExtendedScheduleConfig
): SecondaryUnitStatus[] => {
    const byKey = new Map(canonicalUnits.map(u => [u.key, u]));
    return targets.map(t => {
        const genMat = byKey.get(normalizeUnitKey(t.unitKey))?.hourlyCoverage || createEmptyHourlyMatrix();
        const extMat = computeExistingExtendedUnitCoverage(extConfig, t.unitKey);
        const totalMat = sumHourlyMatrices([genMat, extMat]);
        const hrs = getWindowHours({
            id: t.unitKey,
            label: t.label,
            startHour: t.startHour,
            endHour: t.endHour,
            minStaff: t.minStaff,
            critical: true,
        });

        let genMin = Infinity;
        let extMin = Infinity;
        let totalMin = Infinity;
        let totalMax = 0;
        let sum = 0;
        let met = 0;
        let count = 0;
        for (let d = 0; d < 6; d++) {
            for (const h of hrs) {
                const g = genMat[d][h];
                const e = extMat[d][h];
                const tot = totalMat[d][h];
                if (g < genMin) genMin = g;
                if (e < extMin) extMin = e;
                if (tot < totalMin) totalMin = tot;
                if (tot > totalMax) totalMax = tot;
                sum += tot;
                count++;
                if (tot >= t.minStaff) met++;
            }
        }
        const safeTotalMin = totalMin === Infinity ? 0 : totalMin;
        return {
            unitKey: t.unitKey,
            label: t.label,
            requiredMin: t.minStaff,
            startHour: t.startHour,
            endHour: t.endHour,
            generalMin: genMin === Infinity ? 0 : genMin,
            extendedOtherMin: extMin === Infinity ? 0 : extMin,
            totalMin: safeTotalMin,
            totalAvg: count > 0 ? Math.round((sum / count) * 10) / 10 : 0,
            totalMax,
            fulfillmentPct: count > 0 ? Math.round((met / count) * 100) : 100,
            shortageCount: Math.max(0, t.minStaff - safeTotalMin),
        };
    });
};

// Generates distinct feasible candidate shift start hours derived from the user's windows
const getCandidateStartHours = (
    windows: CoverageWindow[],
    duration: number
): number[] => {
    const set = new Set<number>();
    const activeWindows = windows.filter(w => w.minStaff > 0);
    if (activeWindows.length === 0) return [8];

    let totalSpan = 0;
    const anyCovered = Array(24).fill(false);
    for (const w of activeWindows) {
        for (const h of getWindowHours(w)) {
            if (!anyCovered[h]) {
                anyCovered[h] = true;
                totalSpan++;
            }
        }
    }

    for (const w of activeWindows) {
        const s = ((Math.floor(w.startHour) % 24) + 24) % 24;
        const e = w.endHour === 24 ? 24 : ((Math.floor(w.endHour) % 24) + 24) % 24;
        set.add(s);
        set.add(((e - duration) % 24 + 24) % 24);
        if (duration >= 10) {
            set.add(((s - 1) % 24 + 24) % 24);
        }
    }

    if (totalSpan >= 20) {
        // 24/7 coverage standard hospital anchors
        if (duration === 12) [7, 8, 19, 20].forEach(h => set.add(h));
        else if (duration === 10) [7, 8, 14, 16, 22, 0].forEach(h => set.add(h));
        else [7, 8, 15, 16, 23, 0].forEach(h => set.add(h));
    }

    // Filter out start hours that cover zero required hours
    const filtered = Array.from(set).filter(sh => {
        for (let h = 0; h < 24; h++) {
            if (anyCovered[h] && shiftCoversHour(sh, duration, h)) return true;
        }
        return false;
    });

    return (filtered.length > 0 ? filtered : [8]).sort((a, b) => a - b);
};

// Build concrete daily pattern templates for a given pattern key & startHour
const buildDayOptionsForPattern = (
    patternKey: ShiftPatternKey,
    startHour: number,
    targetWeeklyHours: number,
    trimMode: ExtendedTrimMode,
    preferConsecutiveOff: boolean
): DaySlotPlan[][] => {
    const options: DaySlotPlan[][] = [];
    const work = (sh: number, dur: number, isShort = false): DaySlotPlan => ({
        kind: 'work',
        hours: dur,
        startHour: ((sh % 24) + 24) % 24,
        endHour: ((sh + dur) % 24 + 24) % 24,
        isShort,
    });
    const off: DaySlotPlan = { kind: 'off', hours: 0, startHour: 0, endHour: 0 };

    if (patternKey === 'p_12x4') {
        const workDays = Math.min(6, Math.max(1, Math.round(targetWeeklyHours / 12)));
        const offCount = 6 - workDays;
        const hrs = Math.min(12, Math.max(8, Math.round((targetWeeklyHours / workDays) * 10) / 10));

        if (offCount === 2) {
            // All 2-OFF combinations (consecutive prioritized if preference enabled)
            const pairs: Array<[number, number]> = preferConsecutiveOff
                ? [
                      [0, 1],
                      [1, 2],
                      [2, 3],
                      [3, 4],
                      [4, 5],
                      [5, 0],
                      [0, 3],
                      [1, 4],
                      [2, 5],
                  ]
                : [
                      [0, 3],
                      [1, 4],
                      [2, 5],
                      [0, 2],
                      [1, 3],
                      [2, 4],
                      [3, 5],
                      [0, 4],
                      [1, 5],
                      [0, 1],
                      [2, 3],
                      [4, 5],
                  ];
            for (const [o1, o2] of pairs) {
                const days: DaySlotPlan[] = Array.from({ length: 6 }, (_, d) =>
                    d === o1 || d === o2 ? off : work(startHour, hrs)
                );
                options.push(days);
            }
        } else if (offCount === 1) {
            for (let o = 0; o < 6; o++) {
                options.push(Array.from({ length: 6 }, (_, d) => (d === o ? off : work(startHour, hrs))));
            }
        } else if (offCount === 3) {
            const triples = [
                [0, 1, 2],
                [1, 2, 3],
                [2, 3, 4],
                [3, 4, 5],
                [0, 2, 4],
                [1, 3, 5],
            ];
            for (const tr of triples) {
                const s = new Set(tr);
                options.push(Array.from({ length: 6 }, (_, d) => (s.has(d) ? off : work(startHour, hrs))));
            }
        } else {
            options.push(Array.from({ length: 6 }, () => work(startHour, hrs)));
        }
        return options;
    }

    if (patternKey === 'p_10x4_8x1') {
        // 5 workdays + 1 OFF (4x10h + 1x8h = 48h, scales gracefully for 40/44/54)
        const baseLong = targetWeeklyHours >= 52 ? 11 : 10;
        const shortHrs = Math.max(6, Math.min(baseLong, targetWeeklyHours - baseLong * 4));
        const hasShort = shortHrs !== baseLong;
        const shortStart = trimMode === 'trim_start' ? startHour + (baseLong - shortHrs) : startHour;
        const use4Days = targetWeeklyHours <= 42;

        if (use4Days) {
            const dur = Math.round((targetWeeklyHours / 4) * 10) / 10;
            for (const [o1, o2] of [
                [0, 3],
                [1, 4],
                [2, 5],
                [0, 1],
                [2, 3],
                [4, 5],
            ] as Array<[number, number]>) {
                options.push(
                    Array.from({ length: 6 }, (_, d) => (d === o1 || d === o2 ? off : work(startHour, dur)))
                );
            }
            return options;
        }

        for (let o = 0; o < 6; o++) {
            const s = (o + 3) % 6;
            options.push(
                Array.from({ length: 6 }, (_, d) => {
                    if (d === o) return off;
                    if (hasShort && d === s) return work(shortStart, shortHrs, true);
                    return work(startHour, baseLong);
                })
            );
        }
        return options;
    }

    if (patternKey === 'p_8x6') {
        const hrs = Math.round((targetWeeklyHours / 6) * 10) / 10;
        options.push(Array.from({ length: 6 }, () => work(startHour, hrs)));
        return options;
    }

    // p_hybrid_person: 2×12h + 3×8h + 1 OFF = 48h (great for covering 2 heavy days with 12h + 3 lighter days with 8h!)
    const longHrs = targetWeeklyHours === 48 ? 12 : Math.min(12, Math.max(10, Math.round((targetWeeklyHours * 0.5) / 2)));
    const remHrs = Math.max(6, Math.round(((targetWeeklyHours - longHrs * 2) / 3) * 10) / 10);
    const shortStart = trimMode === 'trim_start' ? startHour + (longHrs - remHrs) : startHour;
    for (let o = 0; o < 6; o++) {
        // Place the two 12h days either adjacent after off or spaced apart
        const l1 = (o + 1) % 6;
        const l2 = (o + 4) % 6;
        options.push(
            Array.from({ length: 6 }, (_, d) => {
                if (d === o) return off;
                if (d === l1 || d === l2) return work(startHour, longHrs);
                return work(shortStart, remHrs, true);
            })
        );
    }
    return options;
};

interface CandidateRoleSpec {
    patternKey: ShiftPatternKey;
    startHour: number;
    baseHours: number;
}

// Compute greedy gain of adding a DaySlotPlan to current hourly coverage matrix
const evaluateMarginalGain = (
    plan: DaySlotPlan[],
    cov: number[][],
    req: number[][],
    crit: boolean[][],
    preferConsecutiveOff: boolean
): number => {
    let gain = 0;
    let consecutiveOffBonus = 0;
    for (let d = 0; d < 6; d++) {
        const slot = plan[d];
        if (slot.kind === 'off') {
            if (preferConsecutiveOff && plan[(d + 1) % 6].kind === 'off') {
                consecutiveOffBonus += 1.5;
            }
            continue;
        }
        const dur = Math.ceil(slot.hours);
        for (let k = 0; k < dur; k++) {
            const h = (slot.startHour + k) % 24;
            const r = req[d][h];
            if (r <= 0) continue;
            const cur = cov[d][h];
            const isCrit = crit[d][h];
            if (cur < r) {
                const gap = r - cur;
                // Strongly reward closing deeper deficits first, especially critical windows
                gain += (isCrit ? 140 : 75) + gap * (isCrit ? 45 : 22);
            } else {
                // Small bonus for spare buffer on critical hours
                gain += isCrit ? 0.6 : 0.25;
            }
        }
    }
    return gain + consecutiveOffBonus;
};

const addPlanToCoverage = (plan: DaySlotPlan[], cov: number[][], sign = 1) => {
    for (let d = 0; d < 6; d++) {
        const slot = plan[d];
        if (slot.kind === 'off') continue;
        const dur = Math.ceil(slot.hours);
        for (let k = 0; k < dur; k++) {
            const h = (slot.startHour + k) % 24;
            cov[d][h] += sign;
        }
    }
};

const buildScenarioFromRoles = (
    id: string,
    titleAr: string,
    titleEn: string,
    summaryAr: string,
    summaryEn: string,
    category: RotationScenario['category'],
    rolePool: CandidateRoleSpec[],
    input: OptimizerInput,
    reqMat: number[][],
    critMat: boolean[][],
    baselineMat: number[][]
): RotationScenario => {
    const cov: number[][] = cloneHourlyMatrix(baselineMat);
    const extCov: number[][] = createEmptyHourlyMatrix();
    const chosenPlans: Array<{ spec: CandidateRoleSpec; days: DaySlotPlan[] }> = [];

    // Choose best startHour + off/short placement greedily for each employee slot
    const assignedPlans: Array<{ spec: CandidateRoleSpec; days: DaySlotPlan[] }> = [];

    // Group unique role specs so we can assign distinct colors & labels
    for (let i = 0; i < rolePool.length; i++) {
        const spec = rolePool[i];
        const dayOpts = buildDayOptionsForPattern(
            spec.patternKey,
            spec.startHour,
            input.targetWeeklyHours,
            input.trimMode,
            input.preferConsecutiveOff
        );

        let bestDays = dayOpts[0];
        let bestGain = -Infinity;
        for (const opt of dayOpts) {
            // Tie-break by rotation index so OFF days stagger naturally even at 100% fulfillment
            const g = evaluateMarginalGain(opt, cov, reqMat, critMat, input.preferConsecutiveOff);
            const staggerTie = -Math.abs((i % 6) - opt.findIndex(x => x.kind === 'off')) * 0.01;
            if (g + staggerTie > bestGain) {
                bestGain = g + staggerTie;
                bestDays = opt;
            }
        }
        addPlanToCoverage(bestDays, cov, 1);
        addPlanToCoverage(bestDays, extCov, 1);
        assignedPlans.push({ spec, days: bestDays });
    }

    // 2 local-search refinement passes: re-optimize each employee's OFF/short pattern against everyone else!
    for (let pass = 0; pass < 2; pass++) {
        let improved = false;
        for (let i = 0; i < assignedPlans.length; i++) {
            const current = assignedPlans[i];
            addPlanToCoverage(current.days, cov, -1);
            addPlanToCoverage(current.days, extCov, -1);
            const curScore = evaluateMarginalGain(
                current.days,
                cov,
                reqMat,
                critMat,
                input.preferConsecutiveOff
            );
            const dayOpts = buildDayOptionsForPattern(
                current.spec.patternKey,
                current.spec.startHour,
                input.targetWeeklyHours,
                input.trimMode,
                input.preferConsecutiveOff
            );
            let bestDays = current.days;
            let bestScore = curScore;
            for (const opt of dayOpts) {
                const sc = evaluateMarginalGain(opt, cov, reqMat, critMat, input.preferConsecutiveOff);
                if (sc > bestScore + 0.05) {
                    bestScore = sc;
                    bestDays = opt;
                    improved = true;
                }
            }
            addPlanToCoverage(bestDays, cov, 1);
            addPlanToCoverage(bestDays, extCov, 1);
            assignedPlans[i] = { ...current, days: bestDays };
        }
        if (!improved) break;
    }

    for (const item of assignedPlans) chosenPlans.push(item);

    // Map unique groupKeys -> colors & labels
    const groupColorMap = new Map<string, 'sky' | 'indigo' | 'amber' | 'emerald'>();
    let colorCursor = 0;
    const employees: OptimizedEmployeePlan[] = chosenPlans.map((item, idx) => {
        const { spec, days } = item;
        const endH = ((spec.startHour + spec.baseHours) % 24 + 24) % 24;
        const groupKey = `${spec.patternKey}_${spec.startHour}_${spec.baseHours}`;
        if (!groupColorMap.has(groupKey)) {
            groupColorMap.set(groupKey, GROUP_COLORS[colorCursor % GROUP_COLORS.length]);
            colorCursor++;
        }
        const weeklyHours = Math.round(days.reduce((s, d) => s + d.hours, 0) * 10) / 10;
        const offDaysCount = days.filter(d => d.kind === 'off').length;

        const patternMeta: Record<
            ShiftPatternKey,
            { ar: string; en: string }
        > = {
            p_12x4: { ar: `شفت 12س (${formatHourRange(spec.startHour, endH, true)})`, en: `12h Shift (${formatHourRange(spec.startHour, endH, false)})` },
            p_10x4_8x1: { ar: `شفت 10س+8س (${formatHourRange(spec.startHour, endH, true)})`, en: `10h+8h (${formatHourRange(spec.startHour, endH, false)})` },
            p_8x6: { ar: `شفت 8س (${formatHourRange(spec.startHour, endH, true)})`, en: `8h Shift (${formatHourRange(spec.startHour, endH, false)})` },
            p_hybrid_person: { ar: `مختلط 12/8س (${formatHourRange(spec.startHour, endH, true)})`, en: `Mixed 12/8h (${formatHourRange(spec.startHour, endH, false)})` },
        };

        return {
            employeeIndex: idx,
            patternKey: spec.patternKey,
            patternLabelAr:
                spec.patternKey === 'p_12x4'
                    ? '12س × 4 + 2 أوف'
                    : spec.patternKey === 'p_10x4_8x1'
                    ? '10س × 4 + 8س + أوف'
                    : spec.patternKey === 'p_8x6'
                    ? '8س × 6'
                    : '2×12س + 3×8س + أوف',
            patternLabelEn:
                spec.patternKey === 'p_12x4'
                    ? '4×12h + 2 OFF'
                    : spec.patternKey === 'p_10x4_8x1'
                    ? '4×10h + 1×8h + 1 OFF'
                    : spec.patternKey === 'p_8x6'
                    ? '6×8h'
                    : '2×12h + 3×8h + 1 OFF',
            shiftLabelAr: patternMeta[spec.patternKey].ar,
            shiftLabelEn: patternMeta[spec.patternKey].en,
            groupKey,
            colorClass: groupColorMap.get(groupKey) || 'sky',
            baseStartHour: spec.startHour,
            baseHours: spec.baseHours,
            weeklyHours,
            offDaysCount,
            days,
        };
    });

    // Evaluate per-window & overall metrics
    let totalReqSlots = 0;
    let totalMetSlots = 0;
    let critReqSlots = 0;
    let critMetSlots = 0;
    let worstDeficit = 0;
    let totalShortfallHours = 0;
    let sumMinRatio = 0;
    let minRatioCount = 0;

    for (let d = 0; d < 6; d++) {
        for (let h = 0; h < 24; h++) {
            const r = reqMat[d][h];
            if (r <= 0) continue;
            const a = cov[d][h];
            totalReqSlots++;
            const deficit = Math.max(0, r - a);
            totalShortfallHours += deficit;
            if (deficit > worstDeficit) worstDeficit = deficit;
            if (a >= r) totalMetSlots++;
            if (critMat[d][h]) {
                critReqSlots++;
                if (a >= r) critMetSlots++;
            }
            sumMinRatio += Math.min(1, a / r);
            minRatioCount++;
        }
    }

    const windowResults: WindowResult[] = input.windows.map(w => {
        const hrs = getWindowHours(w);
        let minVal = Infinity;
        let maxVal = 0;
        let baseMin = Infinity;
        let baseSum = 0;
        let extMin = Infinity;
        let sum = 0;
        let met = 0;
        let total = 0;
        for (let d = 0; d < 6; d++) {
            const reqHere =
                Math.max(0, w.minStaff + (w.minStaff > 0 && input.dayPriority[d] === 'peak' ? input.peakExtraStaff : 0));
            for (const h of hrs) {
                const v = cov[d][h];
                const b = baselineMat[d][h];
                const e = extCov[d][h];
                if (v < minVal) minVal = v;
                if (v > maxVal) maxVal = v;
                if (b < baseMin) baseMin = b;
                if (e < extMin) extMin = e;
                baseSum += b;
                sum += v;
                total++;
                if (v >= reqHere) met++;
            }
        }
        return {
            windowId: w.id,
            label: w.label,
            startHour: w.startHour,
            endHour: w.endHour,
            requiredMin: w.minStaff,
            actualMin: minVal === Infinity ? 0 : minVal,
            actualAvg: total > 0 ? Math.round((sum / total) * 10) / 10 : 0,
            actualMax: maxVal,
            baselineMin: baseMin === Infinity ? 0 : baseMin,
            baselineAvg: total > 0 ? Math.round((baseSum / total) * 10) / 10 : 0,
            extendedMin: extMin === Infinity ? 0 : extMin,
            metHours: met,
            totalHours: total,
            fulfillmentPct: total > 0 ? Math.round((met / total) * 100) : 100,
        };
    });

    const fulfillmentPct = totalReqSlots > 0 ? Math.round((totalMetSlots / totalReqSlots) * 100) : 100;
    const criticalMetPct = critReqSlots > 0 ? Math.round((critMetSlots / critReqSlots) * 100) : fulfillmentPct;
    const avgMinCoverageRatio = minRatioCount > 0 ? sumMinRatio / minRatioCount : 1;

    const totalOffDaysPerWeek = employees.reduce((s, e) => s + e.offDaysCount, 0);
    const avgOffDaysPerEmployee =
        employees.length > 0 ? Math.round((totalOffDaysPerWeek / employees.length) * 10) / 10 : 0;
    const avgWeeklyHours =
        employees.length > 0
            ? Math.round((employees.reduce((s, e) => s + e.weeklyHours, 0) / employees.length) * 10) / 10
            : 0;

    // Fatigue score: 12h shifts carry higher fatigue per day; 8h lowest; OFF reduces fatigue slightly
    let fatigueTotal = 0;
    for (const e of employees) {
        for (const d of e.days) {
            if (d.kind === 'off') continue;
            if (d.hours >= 12) fatigueTotal += 1.65;
            else if (d.hours >= 10) fatigueTotal += 1.15;
            else fatigueTotal += 0.8;
        }
    }
    const fatigueScore = employees.length > 0 ? Math.round((fatigueTotal / employees.length) * 10) / 10 : 0;

    // Composite ranking score (prioritize exact goal met, then critical coverage, then shortfall, then OFF balance)
    const score =
        criticalMetPct * 12 +
        fulfillmentPct * 8 -
        worstDeficit * 180 -
        totalShortfallHours * 2.5 +
        avgOffDaysPerEmployee * 18 -
        fatigueScore * 4 +
        (category === 'team_hybrid' ? 2 : 0);

    return {
        id,
        titleAr,
        titleEn,
        summaryAr,
        summaryEn,
        category,
        badges: [],
        employees,
        hourlyCoverage: cov,
        baselineHourlyCoverage: cloneHourlyMatrix(baselineMat),
        extendedOnlyCoverage: extCov,
        hourlyRequired: reqMat,
        windowResults,
        fulfillmentPct,
        criticalMetPct,
        worstDeficit,
        totalShortfallHours,
        avgMinCoverageRatio,
        totalOffDaysPerWeek,
        avgOffDaysPerEmployee,
        avgWeeklyHours,
        fatigueScore,
        score,
    };
};

// Choose k best staggered start hours greedily for a pure shift pattern
const pickBestStartHours = (
    count: number,
    duration: number,
    patternKey: ShiftPatternKey,
    candidates: number[],
    input: OptimizerInput,
    reqMat: number[][],
    critMat: boolean[][],
    baselineMat: number[][]
): number[] => {
    const cov: number[][] = cloneHourlyMatrix(baselineMat);
    const chosen: number[] = [];

    for (let i = 0; i < count; i++) {
        let bestH = candidates[0] ?? 8;
        let bestGain = -Infinity;
        for (const h of candidates) {
            const opts = buildDayOptionsForPattern(
                patternKey,
                h,
                input.targetWeeklyHours,
                input.trimMode,
                input.preferConsecutiveOff
            );
            let localBest = -Infinity;
            for (const o of opts) {
                const g = evaluateMarginalGain(o, cov, reqMat, critMat, input.preferConsecutiveOff);
                if (g > localBest) localBest = g;
            }
            if (localBest > bestGain) {
                bestGain = localBest;
                bestH = h;
            }
        }
        chosen.push(bestH);
        const opts = buildDayOptionsForPattern(
            patternKey,
            bestH,
            input.targetWeeklyHours,
            input.trimMode,
            input.preferConsecutiveOff
        );
        let bestDays = opts[0];
        let bestG = -Infinity;
        for (const o of opts) {
            const g = evaluateMarginalGain(o, cov, reqMat, critMat, input.preferConsecutiveOff);
            if (g > bestG) {
                bestG = g;
                bestDays = o;
            }
        }
        addPlanToCoverage(bestDays, cov, 1);
    }

    return chosen;
};

const signatureOfScenario = (s: RotationScenario): string => {
    const roleCounts = new Map<string, number>();
    for (const e of s.employees) {
        roleCounts.set(e.groupKey, (roleCounts.get(e.groupKey) || 0) + 1);
    }
    const keys = Array.from(roleCounts.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, c]) => `${k}x${c}`)
        .join('|');
    return `${keys}::${s.fulfillmentPct}::${s.totalOffDaysPerWeek}`;
};

export const solveExtendedRotations = (input: OptimizerInput): OptimizerResult => {
    const staffCount = Math.max(0, Math.min(40, Math.round(input.staffCount)));
    const activeWindows = input.windows.filter(w => w.minStaff > 0);
    const reqMat = buildHourlyRequiredMatrix(activeWindows, input.dayPriority, input.peakExtraStaff);
    const critMat = buildHourlyCriticalMatrix(activeWindows);
    const baselineMat = cloneHourlyMatrix(input.baselineHourlyCoverage);

    let requiredPersonHoursPerWeek = 0;
    let remainingPersonHoursPerWeek = 0;
    let baselinePersonHoursCovered = 0;
    let maxSingleShiftNeeded = 0;
    for (let d = 0; d < 6; d++) {
        for (let h = 0; h < 24; h++) {
            const r = reqMat[d][h];
            if (r <= 0) continue;
            const b = baselineMat[d][h];
            requiredPersonHoursPerWeek += r;
            const coveredByBase = Math.min(r, b);
            baselinePersonHoursCovered += coveredByBase;
            const rem = Math.max(0, r - b);
            remainingPersonHoursPerWeek += rem;
            if (rem > maxSingleShiftNeeded) maxSingleShiftNeeded = rem;
        }
    }
    const availablePersonHoursPerWeek = staffCount * input.targetWeeklyHours;
    const theoreticalMinStaff = Math.max(
        maxSingleShiftNeeded,
        Math.ceil(remainingPersonHoursPerWeek / Math.max(1, input.targetWeeklyHours))
    );

    const patterns = input.allowedPatterns.length > 0
        ? input.allowedPatterns
        : (['p_12x4', 'p_10x4_8x1', 'p_8x6', 'p_hybrid_person'] as ShiftPatternKey[]);

    const candidates12 = getCandidateStartHours(activeWindows, 12);
    const candidates10 = getCandidateStartHours(activeWindows, 10);
    const candidates8 = getCandidateStartHours(activeWindows, 8);

    const rawScenarios: RotationScenario[] = [];
    const seen = new Set<string>();

    const pushUnique = (sc: RotationScenario) => {
        const sig = signatureOfScenario(sc);
        if (seen.has(sig)) return;
        seen.add(sig);
        rawScenarios.push(sc);
    };

    const addRoleSet = (
        id: string,
        titleAr: string,
        titleEn: string,
        summaryAr: string,
        summaryEn: string,
        category: RotationScenario['category'],
        rolePool: CandidateRoleSpec[]
    ) => {
        if (rolePool.length !== staffCount) return;
        pushUnique(
            buildScenarioFromRoles(
                id,
                titleAr,
                titleEn,
                summaryAr,
                summaryEn,
                category,
                rolePool,
                input,
                reqMat,
                critMat,
                baselineMat
            )
        );
    };

    // 1) Pure 12h (4x12 + 2 OFF) — best staggered starts + primary single start
    if (patterns.includes('p_12x4') && staffCount > 0) {
        const bestStarts = pickBestStartHours(staffCount, 12, 'p_12x4', candidates12, input, reqMat, critMat, baselineMat);
        addRoleSet(
            'pure_12_opt',
            'نظام 12 ساعة مُوزّع (4 أيام عمل + يومان أوف)',
            'Staggered 12h Rotation (4 work + 2 OFF)',
            'جميع الموظفين على شفت 12 ساعة بأوقات بداية متدرجة لتعظيم التغطية مع يومين أوف لكل موظف.',
            'All staff work 12h shifts with staggered starts to maximize peak coverage and 2 OFF days/week.',
            'pure_12',
            bestStarts.map(sh => ({ patternKey: 'p_12x4', startHour: sh, baseHours: 12 }))
        );

        const primaryStart = activeWindows[0]?.startHour ?? 8;
        addRoleSet(
            'pure_12_uniform',
            `نظام 12 ساعة موحّد (${formatHourRange(primaryStart, primaryStart + 12, true)})`,
            `Uniform 12h Shift (${formatHourRange(primaryStart, primaryStart + 12, false)})`,
            'نفس توقيت الـ 12 ساعة للجميع مع توزيع يومي الأوف بالتبادل بين السبت والخميس.',
            'Single 12h shift window for everyone with evenly staggered 2-day OFF rotation.',
            'pure_12',
            Array.from({ length: staffCount }, () => ({
                patternKey: 'p_12x4',
                startHour: primaryStart,
                baseHours: 12,
            }))
        );
    }

    // 2) Pure 10h+8h (4x10 + 1x8 + 1 OFF)
    if (patterns.includes('p_10x4_8x1') && staffCount > 0) {
        const bestStarts = pickBestStartHours(staffCount, 10, 'p_10x4_8x1', candidates10, input, reqMat, critMat, baselineMat);
        addRoleSet(
            'pure_10_opt',
            'نظام 10 ساعات + يوم 8 ساعات (مع أوف دوّار)',
            'Staggered 10h + 8h Rotation (1 Rotating OFF)',
            'النموذج المعتمد (4×10س + 1×8س + يوم أوف أسبوعي) متداخل الساعات لسد أوقات الذروة.',
            'Classic 4×10h + 1×8h + 1 weekly rotating OFF with staggered starts to cover peaks.',
            'pure_10',
            bestStarts.map(sh => ({ patternKey: 'p_10x4_8x1', startHour: sh, baseHours: 10 }))
        );

        const primaryStart = activeWindows[0]?.startHour ?? 8;
        addRoleSet(
            'pure_10_uniform',
            `نظام 10س+8س موحّد (${formatHourRange(primaryStart, primaryStart + 10, true)})`,
            `Uniform 10h+8h (${formatHourRange(primaryStart, primaryStart + 10, false)})`,
            'فترة عمل رئيسية واحدة للجميع بطول 10 ساعات مع تقليص ساعتين في يوم وتدوير يوم الأوف.',
            'Single 10h shift window with 1 shortened 8h day and 1 rotating OFF day.',
            'pure_10',
            Array.from({ length: staffCount }, () => ({
                patternKey: 'p_10x4_8x1',
                startHour: primaryStart,
                baseHours: 10,
            }))
        );
    }

    // 3) Pure 8h (6x8h)
    if (patterns.includes('p_8x6') && staffCount > 0) {
        const bestStarts = pickBestStartHours(staffCount, 8, 'p_8x6', candidates8, input, reqMat, critMat, baselineMat);
        addRoleSet(
            'pure_8_opt',
            'نظام 8 ساعات قياسي (6 أيام عمل / السبت–الخميس)',
            'Standard 8h Shifts (6 workdays Sat–Thu)',
            'أقل إرهاق بدني للموظفين، بتقسيم ساعات الـ 8 ساعات لتغطية الفترات المطلوبة طوال الأسبوع.',
            'Lowest fatigue option with 8h shifts staggered across required coverage windows.',
            'pure_8',
            bestStarts.map(sh => ({ patternKey: 'p_8x6', startHour: sh, baseHours: 8 }))
        );
    }

    // 4) Per-person hybrid (2x12h + 3x8h + 1 OFF)
    if (patterns.includes('p_hybrid_person') && staffCount > 0) {
        const bestStarts = pickBestStartHours(staffCount, 12, 'p_hybrid_person', candidates12, input, reqMat, critMat, baselineMat);
        addRoleSet(
            'mixed_person_opt',
            'مختلط للموظف الواحد (2×12س + 3×8س + أوف)',
            'Per-Staff Hybrid (2×12h + 3×8h + 1 OFF)',
            'كل موظف يغطي يومين طويلين (12س) لرفع التغطية و3 أيام (8س) مع يوم أوف أسبوعي.',
            'Each employee works 2 heavy 12h days + 3 standard 8h days + 1 weekly OFF day.',
            'mixed_person',
            bestStarts.map(sh => ({ patternKey: 'p_hybrid_person', startHour: sh, baseHours: 12 }))
        );
    }

    // 5) Team Hybrids (mix 12h staff + 10h+8h staff + 8h staff!)
    if (input.allowTeamHybrid && staffCount >= 2 && patterns.length >= 2) {
        const splitRatios: Array<{ n12: number; n10: number; n8: number; tagAr: string; tagEn: string }> = [];
        const has12 = patterns.includes('p_12x4');
        const has10 = patterns.includes('p_10x4_8x1');
        const has8 = patterns.includes('p_8x6');

        // Half 12h + Half 10h
        if (has12 && has10) {
            const n12 = Math.floor(staffCount / 2);
            const n10 = staffCount - n12;
            splitRatios.push({
                n12,
                n10,
                n8: 0,
                tagAr: `مختلط: ${n12} موظف (12س) + ${n10} موظف (10س/8س)`,
                tagEn: `Hybrid: ${n12}×12h + ${n10}×10h/8h`,
            });
            if (staffCount >= 3 && Math.ceil(staffCount / 3) !== n12) {
                const a12 = Math.max(1, Math.ceil(staffCount / 3));
                splitRatios.push({
                    n12: a12,
                    n10: staffCount - a12,
                    n8: 0,
                    tagAr: `مختلط: ${a12} موظف (12س) + ${staffCount - a12} موظف (10س/8س)`,
                    tagEn: `Hybrid: ${a12}×12h + ${staffCount - a12}×10h/8h`,
                });
            }
        }

        // Half 12h + Half 8h
        if (has12 && has8) {
            const n12 = Math.floor(staffCount / 2);
            const n8 = staffCount - n12;
            splitRatios.push({
                n12,
                n10: 0,
                n8,
                tagAr: `مختلط: ${n12} موظف (12س) + ${n8} موظف (8س)`,
                tagEn: `Hybrid: ${n12}×12h + ${n8}×8h`,
            });
            if (staffCount >= 3 && Math.ceil(staffCount / 3) !== n12) {
                const a12 = Math.max(1, Math.round(staffCount * 0.65));
                if (a12 < staffCount) {
                    splitRatios.push({
                        n12: a12,
                        n10: 0,
                        n8: staffCount - a12,
                        tagAr: `مختلط: ${a12} موظف (12س) + ${staffCount - a12} موظف (8س)`,
                        tagEn: `Hybrid: ${a12}×12h + ${staffCount - a12}×8h`,
                    });
                }
            }
        }

        // Half 10h + Half 8h
        if (has10 && has8) {
            const n10 = Math.floor(staffCount / 2);
            const n8 = staffCount - n10;
            splitRatios.push({
                n12: 0,
                n10,
                n8,
                tagAr: `مختلط: ${n10} موظف (10س/8س) + ${n8} موظف (8س)`,
                tagEn: `Hybrid: ${n10}×10h/8h + ${n8}×8h`,
            });
        }

        // 3-Way Hybrid: 12h + 10h + 8h
        if (has12 && has10 && has8 && staffCount >= 3) {
            const n12 = Math.max(1, Math.floor(staffCount / 3));
            const n10 = Math.max(1, Math.floor(staffCount / 3));
            const n8 = staffCount - n12 - n10;
            if (n8 >= 1) {
                splitRatios.push({
                    n12,
                    n10,
                    n8,
                    tagAr: `دمج ثلاثي: ${n12}×12س + ${n10}×10س + ${n8}×8س`,
                    tagEn: `3-Way Hybrid: ${n12}×12h + ${n10}×10h + ${n8}×8h`,
                });
            }
        }

        for (let idx = 0; idx < splitRatios.length; idx++) {
            const sr = splitRatios[idx];
            const pool: CandidateRoleSpec[] = [];
            const starts12 = pickBestStartHours(sr.n12, 12, 'p_12x4', candidates12, input, reqMat, critMat, baselineMat);
            const starts10 = pickBestStartHours(sr.n10, 10, 'p_10x4_8x1', candidates10, input, reqMat, critMat, baselineMat);
            const starts8 = pickBestStartHours(sr.n8, 8, 'p_8x6', candidates8, input, reqMat, critMat, baselineMat);
            starts12.forEach(sh => pool.push({ patternKey: 'p_12x4', startHour: sh, baseHours: 12 }));
            starts10.forEach(sh => pool.push({ patternKey: 'p_10x4_8x1', startHour: sh, baseHours: 10 }));
            starts8.forEach(sh => pool.push({ patternKey: 'p_8x6', startHour: sh, baseHours: 8 }));

            addRoleSet(
                `team_hybrid_${idx}_${sr.n12}_${sr.n10}_${sr.n8}`,
                sr.tagAr,
                sr.tagEn,
                'توزيع مرن يدمج أكثر من نظام شفتات بين الموظفين لتحقيق أعلى تغطية ممكنة وتوازن عادل في أيام الأوف.',
                'Flexible mix of shift lengths across the team to hit peak minimums while balancing OFF days.',
                'team_hybrid',
                pool
            );
        }
    }

    // If staffCount === 0 (General already fully covers or user is only checking baseline), still return 1 empty baseline scenario
    if (staffCount === 0) {
        pushUnique(
            buildScenarioFromRoles(
                'baseline_only',
                'تغطية الجدول العام فقط (بدون إضافة للممتد)',
                'General Schedule Only (0 Extended Needed)',
                'الجدول العام والأماكن المشتركة المحددة تحقق التغطية دون الحاجة لإضافة موظفين من الجدول الممتد.',
                'Selected General Schedule & shared units cover requirements with zero extra Extended staff.',
                'pure_10',
                [],
                input,
                reqMat,
                critMat,
                baselineMat
            )
        );
    }

    // Sort highest score first
    rawScenarios.sort((a, b) => b.score - a.score);

    // Assign informative winner badges
    if (rawScenarios.length > 0) {
        rawScenarios[0].badges.push('best_coverage');

        for (const sc of rawScenarios) {
            if (sc.fulfillmentPct === 100 && sc.worstDeficit === 0) {
                sc.badges.push('perfect');
            }
        }

        const mostOff = [...rawScenarios].sort((a, b) => b.totalOffDaysPerWeek - a.totalOffDaysPerWeek || b.fulfillmentPct - a.fulfillmentPct)[0];
        if (mostOff && mostOff.totalOffDaysPerWeek > 0) {
            mostOff.badges.push('most_off');
        }

        const leastFatigue = [...rawScenarios].sort((a, b) => a.fatigueScore - b.fatigueScore || b.fulfillmentPct - a.fulfillmentPct)[0];
        if (leastFatigue && leastFatigue.id !== mostOff?.id) {
            leastFatigue.badges.push('least_fatigue');
        }

        const bestHybrid = rawScenarios.find(sc => sc.category === 'team_hybrid' || sc.category === 'mixed_person');
        if (bestHybrid) {
            bestHybrid.badges.push('smart_hybrid');
        }
    }

    return {
        scenarios: rawScenarios.slice(0, 10),
        theoreticalMinStaff,
        requiredPersonHoursPerWeek,
        remainingPersonHoursPerWeek,
        baselinePersonHoursCovered,
        availablePersonHoursPerWeek,
        isStaffSufficient:
            availablePersonHoursPerWeek >= remainingPersonHoursPerWeek &&
            staffCount >= maxSingleShiftNeeded,
        maxSingleShiftNeeded,
    };
};

/**
 * Applies a chosen RotationScenario straight into the ExtendedScheduleConfig
 * so every employee gets exact 12h/10h/8h shifts + rotating OFF days across the full date range.
 */
export const applyScenarioToExtendedConfig = (
    scenario: RotationScenario,
    baseConfig: ExtendedScheduleConfig,
    users: User[],
    fallbackStartDate: string,
    fallbackEndDate: string,
    unitName: string,
    rotateOffWeekly: boolean
): ExtendedScheduleConfig => {
    const startDate = baseConfig.startDate || fallbackStartDate;
    const endDate = baseConfig.endDate || fallbackEndDate;
    const allDates = enumerateDateRange(startDate, endDate);

    // Gather currently assigned staff in order (deduplicated) + preserve metadata
    const existingStaffIds: string[] = [];
    const metaMap = new Map<string, { location?: string; note?: string }>();
    baseConfig.groups.forEach(g => {
        g.staffIds.forEach(uid => {
            if (!existingStaffIds.includes(uid)) {
                existingStaffIds.push(uid);
                if (g.staffMeta?.[uid]) metaMap.set(uid, g.staffMeta[uid]);
            }
        });
    });

    // Build ExtendedShiftGroup buckets from unique groupKeys in the scenario
    const groupMap = new Map<string, ExtendedShiftGroup>();
    scenario.employees.forEach(emp => {
        if (!groupMap.has(emp.groupKey)) {
            const endH = ((emp.baseStartHour + emp.baseHours) % 24 + 24) % 24;
            groupMap.set(emp.groupKey, {
                id: `ext_opt_${emp.groupKey}`,
                title: emp.shiftLabelAr,
                startTime: hourToHHMM(emp.baseStartHour),
                endTime: hourToHHMM(endH),
                targetCount: 0,
                colorClass: emp.colorClass,
                trimPreference: baseConfig.trimPreference || 'trim_end',
                defaultLocation: unitName.trim(),
                groupNote: emp.patternLabelAr,
                staffMeta: {},
                staffIds: [],
            });
        }
        const grp = groupMap.get(emp.groupKey)!;
        grp.targetCount += 1;
    });

    // Map real assigned users onto the scenario employee slots
    const entries: ExtendedScheduleStaffEntry[] = [];
    const firstDateStr = allDates[0];

    const getWeekIdx = (dStr: string): number => {
        if (!firstDateStr) return 0;
        const d = new Date(`${dStr}T12:00:00`);
        const first = new Date(`${firstDateStr}T12:00:00`);
        const firstSatOffset = (first.getDay() + 1) % 7;
        const firstSat = new Date(first);
        firstSat.setDate(firstSat.getDate() - firstSatOffset);
        const diffDays = Math.round((d.getTime() - firstSat.getTime()) / (1000 * 60 * 60 * 24));
        return Math.max(0, Math.floor(diffDays / 7));
    };

    const assignedCount = Math.min(existingStaffIds.length, scenario.employees.length);
    for (let i = 0; i < assignedCount; i++) {
        const uid = existingStaffIds[i];
        const plan = scenario.employees[i];
        const grp = groupMap.get(plan.groupKey)!;
        const uObj = users.find(u => u.id === uid);
        const meta = metaMap.get(uid);
        const loc = (meta?.location && meta.location.trim()) ? meta.location.trim() : unitName.trim();

        grp.staffIds.push(uid);
        if (meta || loc) {
            grp.staffMeta = {
                ...(grp.staffMeta || {}),
                [uid]: {
                    location: loc,
                    note: meta?.note || plan.patternLabelAr,
                },
            };
        }

        const days: Record<string, ExtendedDayAssignment> = {};
        for (const dStr of allDates) {
            const slot = getSaudiWorkdaySlot(dStr);
            if (slot === -1) continue; // Friday handled separately
            const wIdx = getWeekIdx(dStr);
            const planSlotIdx = rotateOffWeekly ? ((slot - wIdx) % 6 + 6) % 6 : slot;
            const dayPlan = plan.days[planSlotIdx];

            if (!dayPlan || dayPlan.kind === 'off') {
                days[dStr] = {
                    shiftGroupId: grp.id,
                    shiftTitle: grp.title,
                    startTime: '',
                    endTime: '',
                    hours: 0,
                    status: 'off',
                    note: rotateOffWeekly ? 'أوف أسبوعي دوّار' : 'أوف أسبوعي',
                };
            } else {
                const startT = hourToHHMM(dayPlan.startHour);
                const endT = hourToHHMM(dayPlan.endHour);
                const isShort = Boolean(dayPlan.isShort || dayPlan.hours <= 8);
                days[dStr] = {
                    shiftGroupId: grp.id,
                    shiftTitle: grp.title,
                    startTime: startT,
                    endTime: endT,
                    hours: dayPlan.hours,
                    status: isShort ? 'work_8' : 'work_10',
                    ...(loc ? { location: loc } : {}),
                    note:
                        dayPlan.hours >= 12
                            ? `شفت ${dayPlan.hours}س`
                            : isShort
                            ? `يوم مخفض (${dayPlan.hours}س)`
                            : `شفت ${dayPlan.hours}س`,
                };
            }
        }

        entries.push({
            userId: uid,
            name: uObj?.name || uid,
            departmentId: uObj?.departmentId || '',
            initialGroupId: grp.id,
            defaultLocation: loc,
            note: meta?.note || plan.patternLabelAr,
            days,
        });
    }

    // Preserve any extra assigned staff beyond scenario.employees.length inside first group so nobody disappears
    if (existingStaffIds.length > scenario.employees.length) {
        const firstGrp = Array.from(groupMap.values())[0];
        if (firstGrp) {
            for (let i = scenario.employees.length; i < existingStaffIds.length; i++) {
                const uid = existingStaffIds[i];
                firstGrp.staffIds.push(uid);
                firstGrp.targetCount += 1;
            }
        }
    }

    const nextGroups = Array.from(groupMap.values());
    const safeTitle = unitName.trim()
        ? `جدول ${unitName.trim()} — ${scenario.titleAr}`
        : `جدول الورديات الممتدة — ${scenario.titleAr}`;

    return {
        ...baseConfig,
        enabled: true,
        title: safeTitle.slice(0, 80),
        startDate,
        endDate,
        autoRotateOffDay: rotateOffWeekly,
        autoRotateShortDay: rotateOffWeekly,
        rotateGroupsWeekly: false,
        groups: nextGroups,
        entries,
    };
};

// Keep minutesToHHMM imported/used helper exported for convenience
export { minutesToHHMM };
