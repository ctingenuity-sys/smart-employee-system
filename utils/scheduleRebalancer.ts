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
import { normalizeStaffName } from './staffUtils';
import {
    analyzeScheduleCoverage,
    canCrossCover,
    CategoryTargetsMap,
    classifyModalityEntries,
    computeModalityShortageSummary,
    CrossCoverageConfig,
    DailyCoverageReport,
    getEffectiveTimeRules,
    getModalityMeta,
    isNightTimingLabel,
    mapJobCategoryToGroup,
    ModalityKey,
    ModalityTimeRulesMap,
    parseCoverageShifts,
    resolveHourRuleFromRules,
    StaffCategoryKey,
} from './coverageAnalytics';

export type RebalanceActionKind =
    | 'move_general'
    | 'adjust_general_shift'
    | 'move_extended_day'
    | 'swap_extended_off';

export interface RebalanceAction {
    id: string;
    kind: RebalanceActionKind;
    selected: boolean;
    staffKey: string;
    staffName: string;
    userId?: string;
    category: StaffCategoryKey;
    targetModalityKey: ModalityKey;
    targetModalityLabel: string;
    targetModalityColor: string;
    targetWindow: string; // e.g. "16:00–23:00"
    date?: string;        // YYYY-MM-DD (extended day moves only)
    fromLabel: string;
    toLabel: string;
    reasonAr: string;
    reasonEn: string;
    priority: 'high' | 'medium';
    hoursImpact: number;  // shortage hours resolved
    // Structural payload used deterministically by applyRebalanceActions
    payload: {
        // For move_general / adjust_general_shift
        sourceBucket?: 'column' | 'duty';
        sourceIndex?: number;
        sourceStaffIndex?: number;
        destBucket?: 'column' | 'duty';
        destIndex?: number;
        newTime?: string;
        preserveOriginalTime?: boolean;
        // For move_extended_day
        extendedUserId?: string;
        extendedDate?: string;
        newLocation?: string;
        // For swap_extended_off (swap OFF on deficit date with a surplus later date)
        swapOffDate?: string;
        swapOffLocation?: string;
        swapTemplateShift?: {
            shiftGroupId: string;
            shiftTitle: string;
            startTime: string;
            endTime: string;
            hours: number;
            status: 'work_10' | 'work_8';
        };
    };
}

export interface ModalityRebalanceMetric {
    key: ModalityKey;
    labelAr: string;
    labelEn: string;
    color: string;
    icon: string;
    beforeShortageHours: number;
    afterShortageHours: number;
    beforeShortageDays: number;
    afterShortageDays: number;
}

export interface RebalanceDatasetInput {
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
    categoryTargets: CategoryTargetsMap;
    modalityRules: ModalityTimeRulesMap;
    crossCoverageConfig?: CrossCoverageConfig;
}

export interface RebalanceSimulationResult {
    actions: RebalanceAction[];
    beforeTotalShortageHours: number;
    afterTotalShortageHours: number;
    beforeModalityShortageHours: number;
    afterModalityShortageHours: number;
    resolvedModalityHours: number;
    improvementPct: number;
    modalityMetrics: ModalityRebalanceMetric[];
    unresolvableNotesAr: string[];
    unresolvableNotesEn: string[];
}

export interface RebalanceAppliedState {
    generalData: ModalityColumn[];
    commonDuties: CommonDuty[];
    extendedSchedule: ExtendedScheduleConfig;
}

const cloneDeep = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

const formatHHMM = (hour: number): string => {
    const h = hour >= 24 ? 24 : Math.max(0, hour);
    return `${String(h).padStart(2, '0')}:00`;
};

const formatShift12 = (startH: number, endH: number): string => {
    const to12 = (h: number) => {
        const norm = ((h % 24) + 24) % 24;
        if (norm === 0) return '12:00 AM';
        if (norm === 12) return '12:00 PM';
        return norm > 12 ? `${norm - 12}:00 PM` : `${norm}:00 AM`;
    };
    return `${to12(startH)} - ${to12(endH)}`;
};

const toMinutes = (hhmm: string): number => {
    const [h, m] = hhmm.split(':').map(n => parseInt(n, 10) || 0);
    return h * 60 + m;
};

const parseWindowHours = (text?: string): { startMin: number; endMin: number }[] => {
    const parsed = parseCoverageShifts(text);
    const out: { startMin: number; endMin: number }[] = [];
    parsed.forEach(p => {
        const s = toMinutes(p.start);
        let e = toMinutes(p.end);
        if (e <= s) e += 1440;
        out.push({ startMin: s, endMin: e });
    });
    return out;
};

const overlapsHour = (windows: { startMin: number; endMin: number }[], hour: number): boolean => {
    const hStart = hour * 60;
    const hEnd = (hour + 1) * 60;
    return windows.some(w => {
        if (w.startMin < hEnd && w.endMin > hStart) return true;
        // Also check wrap-around past midnight (e.g. 23:00-07:00 covers 00:00-07:00)
        if (w.endMin > 1440 && w.startMin - 1440 < hEnd && w.endMin - 1440 > hStart) return true;
        return false;
    });
};

const buildUserLookup = (allUsers: User[]) => {
    const byId = new Map<string, User>();
    const byCleanName = new Map<string, User>();
    allUsers.forEach(u => {
        byId.set(u.id, u);
        const key = normalizeStaffName(u.name || '');
        if (key) byCleanName.set(key, u);
    });
    return { byId, byCleanName };
};

const inferStaffCategory = (
    staff: { userId?: string; name: string },
    lookup: ReturnType<typeof buildUserLookup>,
    fallbackTitle = ''
): StaffCategoryKey => {
    const user =
        (staff.userId && lookup.byId.get(staff.userId)) ||
        lookup.byCleanName.get(normalizeStaffName(staff.name || ''));
    if (user) {
        const mapped = mapJobCategoryToGroup(user.jobCategory || user.role || '');
        if (mapped) return mapped;
    }
    const low = `${staff.name} ${fallbackTitle}`.toLowerCase();
    if (/dr\.|doctor|طبيب|استشاري|اخصائي اشعه|أخصائي أشعة/.test(low)) return 'doctor';
    if (/recept|استقبال|منسق|مكتب|admin|clerk|secretary/.test(low)) return 'reception';
    if (/sono|مساعد.*سونار|assistant/.test(low)) return 'usg';
    if (/nurse|تمريض|ممرض/.test(low)) return 'nurse';
    if (/porter|عامل|خدمات|service|cleaner/.test(low)) return 'worker';
    return 'tech_pool';
};

const isCompatibleCategory = (a: StaffCategoryKey, b: StaffCategoryKey): boolean => a === b;

/**
 * Pure deterministic applier: applies only the selected RebalanceActions onto cloned copies
 * of generalData, commonDuties, and extendedSchedule.
 */
export function applyRebalanceActions(
    base: RebalanceAppliedState,
    actions: RebalanceAction[]
): RebalanceAppliedState {
    const generalData = cloneDeep(base.generalData);
    const commonDuties = cloneDeep(base.commonDuties);
    const extendedSchedule = cloneDeep(base.extendedSchedule);

    const active = actions.filter(a => a.selected);

    // 1. Track general/common removals carefully by object reference tag so indices stay valid
    type RefTag = {
        staff: VisualStaff;
        bucket: 'column' | 'duty';
        containerIdx: number;
        staffIdx: number;
        removed?: boolean;
    };
    const generalRefs = new Map<string, RefTag>();
    const keyOf = (bucket: 'column' | 'duty', ci: number, si: number) => `${bucket}:${ci}:${si}`;

    generalData.forEach((col, ci) =>
        col.staff.forEach((st, si) => {
            generalRefs.set(keyOf('column', ci, si), { staff: st, bucket: 'column', containerIdx: ci, staffIdx: si });
        })
    );
    commonDuties.forEach((duty, di) =>
        duty.staff.forEach((st, si) => {
            generalRefs.set(keyOf('duty', di, si), { staff: st, bucket: 'duty', containerIdx: di, staffIdx: si });
        })
    );

    const pendingAdds: { bucket: 'column' | 'duty'; destIndex: number; staff: VisualStaff }[] = [];

    // Apply shift time adjustments first (in place)
    active
        .filter(a => a.kind === 'adjust_general_shift')
        .forEach(a => {
            const { sourceBucket, sourceIndex, sourceStaffIndex, newTime } = a.payload;
            if (sourceBucket === undefined || sourceIndex === undefined || sourceStaffIndex === undefined || !newTime) {
                return;
            }
            const ref = generalRefs.get(keyOf(sourceBucket, sourceIndex, sourceStaffIndex));
            if (ref && !ref.removed) {
                ref.staff.time = newTime;
                ref.staff.note = ref.staff.note
                    ? `${ref.staff.note}`
                    : undefined;
            }
        });

    // Apply general moves (remove from source, queue add to dest)
    active
        .filter(a => a.kind === 'move_general')
        .forEach(a => {
            const { sourceBucket, sourceIndex, sourceStaffIndex, destBucket, destIndex, newTime, preserveOriginalTime } =
                a.payload;
            if (
                sourceBucket === undefined ||
                sourceIndex === undefined ||
                sourceStaffIndex === undefined ||
                destBucket === undefined ||
                destIndex === undefined
            ) {
                return;
            }
            const ref = generalRefs.get(keyOf(sourceBucket, sourceIndex, sourceStaffIndex));
            if (!ref || ref.removed) return;
            const movedCopy: VisualStaff = cloneDeep(ref.staff);
            const srcDefault =
                sourceBucket === 'column'
                    ? generalData[sourceIndex]?.defaultTime
                    : commonDuties[sourceIndex]?.time;
            if (newTime) {
                movedCopy.time = newTime;
            } else if (preserveOriginalTime && !movedCopy.time && srcDefault) {
                movedCopy.time = srcDefault;
            }
            ref.removed = true;
            pendingAdds.push({ bucket: destBucket, destIndex, staff: movedCopy });
        });

    // Commit removals (descending index safe)
    const cleanCols = generalData.map((col, ci) => ({
        ...col,
        staff: col.staff.filter((_, si) => !generalRefs.get(keyOf('column', ci, si))?.removed),
    }));
    const cleanDuties = commonDuties.map((duty, di) => ({
        ...duty,
        staff: duty.staff.filter((_, si) => !generalRefs.get(keyOf('duty', di, si))?.removed),
    }));

    // Commit additions
    pendingAdds.forEach(add => {
        if (add.bucket === 'column' && cleanCols[add.destIndex]) {
            cleanCols[add.destIndex].staff.push(add.staff);
        } else if (add.bucket === 'duty' && cleanDuties[add.destIndex]) {
            cleanDuties[add.destIndex].staff.push(add.staff);
        }
    });

    // Apply extended schedule day reassignments & swaps
    const entryByUserId = new Map(extendedSchedule.entries.map(e => [e.userId, e]));
    active
        .filter(a => a.kind === 'move_extended_day')
        .forEach(a => {
            const { extendedUserId, extendedDate, newLocation } = a.payload;
            if (!extendedUserId || !extendedDate || !newLocation) return;
            const entry = entryByUserId.get(extendedUserId);
            if (!entry || !entry.days[extendedDate]) return;
            entry.days[extendedDate] = {
                ...entry.days[extendedDate],
                location: newLocation,
            };
        });

    active
        .filter(a => a.kind === 'swap_extended_off')
        .forEach(a => {
            const { extendedUserId, extendedDate, swapOffDate, swapOffLocation, swapTemplateShift } = a.payload;
            if (!extendedUserId || !extendedDate || !swapTemplateShift) return;
            const entry = entryByUserId.get(extendedUserId);
            if (!entry || !entry.days[extendedDate]) return;
            entry.days[extendedDate] = {
                shiftGroupId: swapTemplateShift.shiftGroupId,
                shiftTitle: swapTemplateShift.shiftTitle,
                startTime: swapTemplateShift.startTime,
                endTime: swapTemplateShift.endTime,
                hours: swapTemplateShift.hours,
                status: swapTemplateShift.status,
                location: swapOffLocation || a.targetModalityLabel,
            };
            if (swapOffDate && entry.days[swapOffDate] && entry.days[swapOffDate].status !== 'off' && entry.days[swapOffDate].status !== 'leave') {
                entry.days[swapOffDate] = {
                    ...entry.days[swapOffDate],
                    hours: 0,
                    status: 'off',
                };
            }
        });

    return {
        generalData: cleanCols,
        commonDuties: cleanDuties,
        extendedSchedule,
    };
}

/**
 * Computes exact Before → After metrics by running the real coverage analyzer on a cloned schedule.
 */
export function evaluateRebalancePlan(
    input: RebalanceDatasetInput,
    actions: RebalanceAction[],
    baseReports?: DailyCoverageReport[]
): RebalanceSimulationResult {
    const beforeReports =
        baseReports ||
        analyzeScheduleCoverage({
            startDate: input.startDate,
            endDate: input.endDate,
            generalData: input.generalData,
            commonDuties: input.commonDuties,
            extendedSchedule: input.extendedSchedule,
            fridayData: input.fridayData,
            fridayColumns: input.fridayColumns,
            holidayData: input.holidayData,
            holidayColumns: input.holidayColumns,
            ramadanData: input.ramadanData,
            ramadanCommonDuties: input.ramadanCommonDuties,
            ramadanFridayData: input.ramadanFridayData,
            ramadanFridayColumns: input.ramadanFridayColumns,
            ramadanStartDate: input.ramadanStartDate,
            ramadanEndDate: input.ramadanEndDate,
            exceptions: input.exceptions,
            doctorData: input.doctorData,
            doctorColumns: input.doctorColumns,
            doctorFridayData: input.doctorFridayData,
            doctorFridayColumns: input.doctorFridayColumns,
            allUsers: input.allUsers,
            categoryTargets: input.categoryTargets,
            categoryFilter: 'all',
            sourceFilter: 'all',
        });

    const applied = applyRebalanceActions(
        {
            generalData: input.generalData,
            commonDuties: input.commonDuties,
            extendedSchedule: input.extendedSchedule,
        },
        actions
    );

    const hasSelected = actions.some(a => a.selected);
    const afterReports = hasSelected
        ? analyzeScheduleCoverage({
              startDate: input.startDate,
              endDate: input.endDate,
              generalData: applied.generalData,
              commonDuties: applied.commonDuties,
              extendedSchedule: applied.extendedSchedule,
              fridayData: input.fridayData,
              fridayColumns: input.fridayColumns,
              holidayData: input.holidayData,
              holidayColumns: input.holidayColumns,
              ramadanData: input.ramadanData,
              ramadanCommonDuties: input.ramadanCommonDuties,
              ramadanFridayData: input.ramadanFridayData,
              ramadanFridayColumns: input.ramadanFridayColumns,
              ramadanStartDate: input.ramadanStartDate,
              ramadanEndDate: input.ramadanEndDate,
              exceptions: input.exceptions,
              doctorData: input.doctorData,
              doctorColumns: input.doctorColumns,
              doctorFridayData: input.doctorFridayData,
              doctorFridayColumns: input.doctorFridayColumns,
              allUsers: input.allUsers,
              categoryTargets: input.categoryTargets,
              categoryFilter: 'all',
              sourceFilter: 'all',
          })
        : beforeReports;

    const modalityKeysSet = new Set<ModalityKey>();
    beforeReports.forEach(r => (r.modalityBreakdown || []).forEach(m => modalityKeysSet.add(m.key)));
    afterReports.forEach(r => (r.modalityBreakdown || []).forEach(m => modalityKeysSet.add(m.key)));
    Object.keys(input.modalityRules || {}).forEach(k => modalityKeysSet.add(k));
    actions.forEach(a => modalityKeysSet.add(a.targetModalityKey));

    const discoveredLabels = new Map<string, string>();
    [...beforeReports, ...afterReports].forEach(r =>
        (r.modalityBreakdown || []).forEach(m => {
            if (!discoveredLabels.has(m.key) && m.labelAr) discoveredLabels.set(m.key, m.labelAr);
        })
    );

    let beforeModalityShortageHours = 0;
    let afterModalityShortageHours = 0;
    const modalityMetrics: ModalityRebalanceMetric[] = [];

    modalityKeysSet.forEach(key => {
        const beforeSum = computeModalityShortageSummary(beforeReports, key, input.modalityRules, input.crossCoverageConfig);
        const afterSum = computeModalityShortageSummary(afterReports, key, input.modalityRules, input.crossCoverageConfig);
        if (!beforeSum.hasActiveRules && beforeSum.shortageHours === 0 && afterSum.shortageHours === 0) {
            return;
        }
        beforeModalityShortageHours += beforeSum.shortageHours;
        afterModalityShortageHours += afterSum.shortageHours;
        const meta = getModalityMeta(key, discoveredLabels.get(key));
        modalityMetrics.push({
            key,
            labelAr: meta.ar,
            labelEn: meta.en,
            color: meta.color,
            icon: meta.icon,
            beforeShortageHours: beforeSum.shortageHours,
            afterShortageHours: afterSum.shortageHours,
            beforeShortageDays: beforeSum.shortageDays,
            afterShortageDays: afterSum.shortageDays,
        });
    });

    modalityMetrics.sort((a, b) => b.beforeShortageHours - a.beforeShortageHours || a.labelAr.localeCompare(b.labelAr, 'ar'));

    const beforeTotalShortageHours = beforeReports.reduce((s, r) => s + r.shortageHoursCount, 0);
    const afterTotalShortageHours = afterReports.reduce((s, r) => s + r.shortageHoursCount, 0);
    const resolvedModalityHours = Math.max(0, beforeModalityShortageHours - afterModalityShortageHours);
    const improvementPct =
        beforeModalityShortageHours > 0
            ? Math.round((resolvedModalityHours / beforeModalityShortageHours) * 100)
            : 0;

    const unresolvableNotesAr: string[] = [];
    const unresolvableNotesEn: string[] = [];
    modalityMetrics
        .filter(m => m.afterShortageHours > 0)
        .slice(0, 4)
        .forEach(m => {
            unresolvableNotesAr.push(
                `قسم «${m.labelAr}» يتبقى به ${m.afterShortageHours} ساعة عجز (${m.afterShortageDays} يوم) — يحتاج تعيين موظف إضافي أو ربطه بقسم تغطية مشتركة.`
            );
            unresolvableNotesEn.push(
                `${m.labelEn} still has ${m.afterShortageHours}h shortage (${m.afterShortageDays}d) — needs additional staffing or shared backup coverage.`
            );
        });

    return {
        actions,
        beforeTotalShortageHours,
        afterTotalShortageHours,
        beforeModalityShortageHours,
        afterModalityShortageHours,
        resolvedModalityHours,
        improvementPct,
        modalityMetrics,
        unresolvableNotesAr,
        unresolvableNotesEn,
    };
}

/**
 * Generates an optimal, role-safe, reversible reassignment plan based on the current schedule
 * and the user's configured per-unit peak/off-peak/shared-shift rules.
 */
export function generateScheduleRebalancePlan(
    input: RebalanceDatasetInput,
    baseReports?: DailyCoverageReport[],
    focusModalityKey?: ModalityKey | null
): RebalanceSimulationResult {
    const reports =
        baseReports ||
        analyzeScheduleCoverage({
            startDate: input.startDate,
            endDate: input.endDate,
            generalData: input.generalData,
            commonDuties: input.commonDuties,
            extendedSchedule: input.extendedSchedule,
            fridayData: input.fridayData,
            fridayColumns: input.fridayColumns,
            holidayData: input.holidayData,
            holidayColumns: input.holidayColumns,
            ramadanData: input.ramadanData,
            ramadanCommonDuties: input.ramadanCommonDuties,
            ramadanFridayData: input.ramadanFridayData,
            ramadanFridayColumns: input.ramadanFridayColumns,
            ramadanStartDate: input.ramadanStartDate,
            ramadanEndDate: input.ramadanEndDate,
            exceptions: input.exceptions,
            doctorData: input.doctorData,
            doctorColumns: input.doctorColumns,
            doctorFridayData: input.doctorFridayData,
            doctorFridayColumns: input.doctorFridayColumns,
            allUsers: input.allUsers,
            categoryTargets: input.categoryTargets,
            categoryFilter: 'all',
            sourceFilter: 'all',
        });

    const userLookup = buildUserLookup(input.allUsers);

    // Build modality → container index mapping in General Schedule (columns + common duties)
    interface DestContainer {
        bucket: 'column' | 'duty';
        index: number;
        title: string;
        defaultTime: string;
        modalityKeys: ModalityKey[];
    }
    const containers: DestContainer[] = [];
    input.generalData.forEach((col, index) => {
        const keys = classifyModalityEntries(col.title, 'general').map(e => e.key);
        containers.push({ bucket: 'column', index, title: col.title, defaultTime: col.defaultTime || '', modalityKeys: keys });
    });
    input.commonDuties.forEach((duty, index) => {
        const keys = classifyModalityEntries(duty.section, 'common').map(e => e.key);
        containers.push({ bucket: 'duty', index, title: duty.section, defaultTime: duty.time || '', modalityKeys: keys });
    });

    // Discover labels & frequent staff per modality across the month
    const discoveredLabels = new Map<string, string>();
    const frequentStaffByModality = new Map<string, Set<string>>();
    const allModalityKeys = new Set<ModalityKey>();
    reports.forEach(rep => {
        (rep.modalityBreakdown || []).forEach(m => {
            allModalityKeys.add(m.key);
            if (!discoveredLabels.has(m.key) && m.labelAr) discoveredLabels.set(m.key, m.labelAr);
            if (!frequentStaffByModality.has(m.key)) frequentStaffByModality.set(m.key, new Set());
            const fs = frequentStaffByModality.get(m.key)!;
            (m.staffShifts || []).forEach(s => fs.add(s.staffKey));
        });
    });
    Object.keys(input.modalityRules || {}).forEach(k => allModalityKeys.add(k));

    // Determine dominant category of each modality (so we only move same-role staff into it!)
    const dominantCategoryByModality = new Map<string, StaffCategoryKey>();
    allModalityKeys.forEach(mKey => {
        const counts = new Map<StaffCategoryKey, number>();
        reports.forEach(rep => {
            const entry = (rep.modalityBreakdown || []).find(m => m.key === mKey);
            (entry?.staffShifts || []).forEach(sh => {
                counts.set(sh.category, (counts.get(sh.category) || 0) + 1);
            });
        });
        let best: StaffCategoryKey | null = null;
        let max = 0;
        counts.forEach((c, k) => {
            if (c > max) {
                max = c;
                best = k;
            }
        });
        if (best) {
            dominantCategoryByModality.set(mKey, best);
        } else if (mKey === 'reception') {
            dominantCategoryByModality.set(mKey, 'reception');
        } else {
            dominantCategoryByModality.set(mKey, 'tech_pool');
        }
    });

    // Helper: compute average direct+shared count and min target per modality & hour (Sat–Thu vs Fri)
    const getModalityHourlyStats = (mKey: ModalityKey, isFriday: boolean) => {
        const rules = getEffectiveTimeRules(mKey, input.modalityRules);
        const daySet = reports.filter(r => (r.dayOfWeek === 5) === isFriday);
        const hours = Array.from({ length: 24 }, (_, h) => {
            const resolved = resolveHourRuleFromRules(rules, h, isFriday);
            if (daySet.length === 0) {
                return { hour: h, target: resolved.target, minCount: 0, avgCount: 0, deficitDays: 0, surplus: 0 };
            }
            let minCount = Infinity;
            let sum = 0;
            let deficitDays = 0;
            daySet.forEach(rep => {
                const entry = (rep.modalityBreakdown || []).find(m => m.key === mKey);
                const hStart = h * 60;
                const hEnd = (h + 1) * 60;
                const seen = new Set<string>();
                (entry?.staffShifts || []).forEach(sh => {
                    if (sh.startMin < hEnd && sh.endMin > hStart) seen.add(sh.staffKey);
                });
                resolved.sharedFromUnits.forEach(bk => {
                    if (!canCrossCover(bk, mKey, undefined, undefined, input.crossCoverageConfig)) return;
                    const backupEntry = (rep.modalityBreakdown || []).find(m => m.key === bk);
                    if (!backupEntry || !canCrossCover(bk, mKey, backupEntry.labelAr, undefined, input.crossCoverageConfig)) return;
                    (backupEntry.staffShifts || []).forEach(sh => {
                        if (sh.startMin < hEnd && sh.endMin > hStart) seen.add(sh.staffKey);
                    });
                });
                const c = seen.size;
                sum += c;
                if (c < minCount) minCount = c;
                if (resolved.target > 0 && c < resolved.target) deficitDays += 1;
            });
            const avgCount = sum / daySet.length;
            const safeMin = minCount === Infinity ? 0 : minCount;
            const surplus = Math.max(0, safeMin - resolved.target);
            return { hour: h, target: resolved.target, minCount: safeMin, avgCount, deficitDays, surplus };
        });
        return hours;
    };

    const actions: RebalanceAction[] = [];
    const usedGeneralStaffKeys = new Set<string>();
    const generalDonorDeductions = new Map<string, number>(); // "mKey:hour" -> count deducted already
    const generalTargetAdditions = new Map<string, number>(); // "mKey:hour" -> count added already

    const satThuDays = reports.filter(r => r.dayOfWeek !== 5);
    const satThuStats = new Map<string, ReturnType<typeof getModalityHourlyStats>>();
    allModalityKeys.forEach(mKey => {
        satThuStats.set(mKey, getModalityHourlyStats(mKey, false));
    });

    // Collect deficit windows sorted by severity (total deficit hours descending)
    interface DeficitTask {
        modalityKey: ModalityKey;
        startHour: number;
        endHour: number;
        deficitHours: number;
        maxDeficit: number;
        ruleLabel: string;
        neededCat: StaffCategoryKey;
    }

    const targetModalityKeys = focusModalityKey
        ? Array.from(allModalityKeys).filter(k => k === focusModalityKey)
        : Array.from(allModalityKeys);

    const deficitTasks: DeficitTask[] = [];
    targetModalityKeys.forEach(mKey => {
        const rules = getEffectiveTimeRules(mKey, input.modalityRules);
        if (!rules.some(r => r.minRequired > 0)) return;
        const stats = satThuStats.get(mKey) || [];
        let h = 0;
        while (h < 24) {
            const st = stats[h];
            if (st.target > 0 && st.deficitDays > 0) {
                const start = h;
                let maxDef = Math.max(1, st.target - st.minCount);
                let totalDefHrs = st.deficitDays;
                const rLabel = resolveHourRuleFromRules(rules, h, false).label;
                h++;
                while (h < 24 && stats[h].target > 0 && stats[h].deficitDays > 0) {
                    maxDef = Math.max(maxDef, stats[h].target - stats[h].minCount);
                    totalDefHrs += stats[h].deficitDays;
                    h++;
                }
                deficitTasks.push({
                    modalityKey: mKey,
                    startHour: start,
                    endHour: h,
                    deficitHours: totalDefHrs,
                    maxDeficit: maxDef,
                    ruleLabel: rLabel,
                    neededCat: dominantCategoryByModality.get(mKey) || 'tech_pool',
                });
            } else {
                h++;
            }
        }
    });

    deficitTasks.sort((a, b) => b.deficitHours - a.deficitHours);

    // Track general staff candidate pool
    interface GeneralCandidate {
        staffKey: string;
        userId?: string;
        name: string;
        category: StaffCategoryKey;
        bucket: 'column' | 'duty';
        containerIndex: number;
        containerTitle: string;
        staffIndex: number;
        effectiveTimeText: string;
        windows: { startMin: number; endMin: number }[];
        modalityKeys: ModalityKey[];
        currentStaffCountInContainer: number;
    }

    const candidates: GeneralCandidate[] = [];
    containers.forEach(c => {
        if (isNightTimingLabel(c.title)) return;
        const list = c.bucket === 'column' ? input.generalData[c.index].staff : input.commonDuties[c.index].staff;
        list.forEach((st, si) => {
            const effTime = st.time || c.defaultTime || '08:00 - 16:00';
            const cleanName = normalizeStaffName(st.name || '');
            const staffKey = st.userId || cleanName;
            if (!staffKey) return;
            candidates.push({
                staffKey,
                userId: st.userId,
                name: st.name,
                category: inferStaffCategory(st, userLookup, c.title),
                bucket: c.bucket,
                containerIndex: c.index,
                containerTitle: c.title,
                staffIndex: si,
                effectiveTimeText: effTime,
                windows: parseWindowHours(effTime),
                modalityKeys: c.modalityKeys,
                currentStaffCountInContainer: list.length,
            });
        });
    });

    const containerStaffLeft = new Map<string, number>();
    containers.forEach(c => {
        const list = c.bucket === 'column' ? input.generalData[c.index].staff : input.commonDuties[c.index].staff;
        containerStaffLeft.set(`${c.bucket}:${c.index}`, list.length);
    });

    // Helper: check if donor candidate's modality stays >= its minimum target across all its working hours if removed
    const canSafelyRemoveFromModality = (cand: GeneralCandidate): { safe: boolean; minSurplus: number } => {
        let minSurplus = Infinity;
        for (const mKey of cand.modalityKeys) {
            const stats = satThuStats.get(mKey) || [];
            for (let h = 0; h < 24; h++) {
                if (!overlapsHour(cand.windows, h)) continue;
                const st = stats[h];
                const ded = generalDonorDeductions.get(`${mKey}:${h}`) || 0;
                const add = generalTargetAdditions.get(`${mKey}:${h}`) || 0;
                const remaining = st.minCount + add - ded - 1;
                if (st.target > 0 && remaining < st.target) {
                    return { safe: false, minSurplus: 0 };
                }
                const s = remaining - st.target;
                if (s < minSurplus) minSurplus = s;
            }
        }
        // Keep at least 1 person in the container if possible
        const left = (containerStaffLeft.get(`${cand.bucket}:${cand.containerIndex}`) || 0) - 1;
        if (left < 1) return { safe: false, minSurplus: 0 };
        return { safe: true, minSurplus: minSurplus === Infinity ? 1 : minSurplus };
    };

    // STEP 1: General Schedule reassignments (recurring monthly fixes — highest leverage!)
    for (const task of deficitTasks) {
        const destContainers = containers.filter(c => c.modalityKeys.includes(task.modalityKey));
        const destContainer = destContainers[0];
        if (!destContainer) continue;

        const meta = getModalityMeta(task.modalityKey, discoveredLabels.get(task.modalityKey));
        const stats = satThuStats.get(task.modalityKey) || [];

        // Check how many people we still need to cover this window
        let stillNeeded = 0;
        for (let h = task.startHour; h < task.endHour; h++) {
            const st = stats[h];
            const add = generalTargetAdditions.get(`${task.modalityKey}:${h}`) || 0;
            const ded = generalDonorDeductions.get(`${task.modalityKey}:${h}`) || 0;
            const cur = st.minCount + add - ded;
            if (st.target > 0 && cur < st.target) {
                stillNeeded = Math.max(stillNeeded, st.target - cur);
            }
        }

        const winHoursLen = Math.max(1, task.endHour - task.startHour);
        const shiftEnd = Math.min(task.startHour + Math.min(8, winHoursLen), 24);
        const suggestedShiftTime =
            task.endHour - task.startHour <= 10
                ? formatShift12(task.startHour, task.endHour)
                : formatShift12(task.startHour, shiftEnd);

        const winLabel = `${formatHHMM(task.startHour)}–${formatHHMM(task.endHour)}`;

        for (let round = 0; round < stillNeeded && actions.length < 25; round++) {
            // Option A: Someone ALREADY inside the SAME modality whose shift doesn't cover this deficit hour → adjust shift time!
            const sameModStats = satThuStats.get(task.modalityKey) || [];
            const shiftAdjustCandidate = candidates.find(cand => {
                if (usedGeneralStaffKeys.has(cand.staffKey)) return false;
                if (!cand.modalityKeys.includes(task.modalityKey)) return false;
                if (!isCompatibleCategory(cand.category, task.neededCat)) return false;
                // Must NOT already cover most of the deficit window
                const coversDeficit = Array.from({ length: task.endHour - task.startHour }, (_, i) => task.startHour + i).some(
                    h => overlapsHour(cand.windows, h)
                );
                if (coversDeficit) return false;
                // Must leave surplus in their current hours
                const leavesSurplus = Array.from({ length: 24 }, (_, h) => h)
                    .filter(h => overlapsHour(cand.windows, h))
                    .every(h => {
                        const st = sameModStats[h];
                        const ded = generalDonorDeductions.get(`${task.modalityKey}:${h}`) || 0;
                        const add = generalTargetAdditions.get(`${task.modalityKey}:${h}`) || 0;
                        return st.minCount + add - ded - 1 >= st.target;
                    });
                return leavesSurplus;
            });

            if (shiftAdjustCandidate) {
                usedGeneralStaffKeys.add(shiftAdjustCandidate.staffKey);
                for (let h = 0; h < 24; h++) {
                    if (overlapsHour(shiftAdjustCandidate.windows, h)) {
                        generalDonorDeductions.set(
                            `${task.modalityKey}:${h}`,
                            (generalDonorDeductions.get(`${task.modalityKey}:${h}`) || 0) + 1
                        );
                    }
                }
                const targetEnd = task.endHour - task.startHour <= 10 ? task.endHour : shiftEnd;
                for (let h = task.startHour; h < targetEnd; h++) {
                    generalTargetAdditions.set(
                        `${task.modalityKey}:${h}`,
                        (generalTargetAdditions.get(`${task.modalityKey}:${h}`) || 0) + 1
                    );
                }
                const estImpact = (targetEnd - task.startHour) * Math.max(1, satThuDays.length);
                actions.push({
                    id: `adj_${task.modalityKey}_${shiftAdjustCandidate.staffKey}_${task.startHour}`,
                    kind: 'adjust_general_shift',
                    selected: true,
                    staffKey: shiftAdjustCandidate.staffKey,
                    staffName: shiftAdjustCandidate.name,
                    userId: shiftAdjustCandidate.userId,
                    category: shiftAdjustCandidate.category,
                    targetModalityKey: task.modalityKey,
                    targetModalityLabel: meta.ar,
                    targetModalityColor: meta.color,
                    targetWindow: winLabel,
                    fromLabel: `${shiftAdjustCandidate.containerTitle} (${shiftAdjustCandidate.effectiveTimeText})`,
                    toLabel: `${shiftAdjustCandidate.containerTitle} (${suggestedShiftTime})`,
                    reasonAr: `تعديل وقت وردية موظف من نفس قسم «${meta.ar}» لديه فائض في فترته الحالية لتغطية عجز ${winLabel}.`,
                    reasonEn: `Shift existing surplus staff within ${meta.en} to cover the ${winLabel} deficit.`,
                    priority: 'high',
                    hoursImpact: estImpact,
                    payload: {
                        sourceBucket: shiftAdjustCandidate.bucket,
                        sourceIndex: shiftAdjustCandidate.containerIndex,
                        sourceStaffIndex: shiftAdjustCandidate.staffIndex,
                        newTime: suggestedShiftTime,
                    },
                });
                continue;
            }

            // Option B: Move a SAME-ROLE surplus staff member from another unit (preferring overlapping hours & experience)
            const expSet = frequentStaffByModality.get(task.modalityKey) || new Set();
            const scoredDonors = candidates
                .filter(cand => {
                    if (usedGeneralStaffKeys.has(cand.staffKey)) return false;
                    if (cand.modalityKeys.includes(task.modalityKey)) return false;
                    if (cand.modalityKeys.some(dk => !canCrossCover(dk, task.modalityKey, cand.containerTitle, meta.ar, input.crossCoverageConfig))) return false;
                    if (!isCompatibleCategory(cand.category, task.neededCat)) return false;
                    return true;
                })
                .map(cand => {
                    const check = canSafelyRemoveFromModality(cand);
                    if (!check.safe) return null;
                    const overlapsDeficitCount = Array.from(
                        { length: task.endHour - task.startHour },
                        (_, i) => task.startHour + i
                    ).filter(h => overlapsHour(cand.windows, h)).length;
                    const isExperienced = expSet.has(cand.staffKey);
                    const score =
                        (isExperienced ? 100 : 0) +
                        overlapsDeficitCount * 12 +
                        check.minSurplus * 5;
                    return { cand, overlapsDeficitCount, isExperienced, minSurplus: check.minSurplus, score };
                })
                .filter((x): x is NonNullable<typeof x> => x !== null)
                .sort((a, b) => b.score - a.score);

            const best = scoredDonors[0];
            if (!best) break;

            const { cand, overlapsDeficitCount, isExperienced, minSurplus } = best;
            const keepTime = overlapsDeficitCount >= Math.min(3, winHoursLen);
            const chosenTime = keepTime ? undefined : suggestedShiftTime;
            const displayTime = keepTime ? cand.effectiveTimeText : suggestedShiftTime;

            usedGeneralStaffKeys.add(cand.staffKey);
            containerStaffLeft.set(
                `${cand.bucket}:${cand.containerIndex}`,
                (containerStaffLeft.get(`${cand.bucket}:${cand.containerIndex}`) || 1) - 1
            );
            cand.modalityKeys.forEach(mk => {
                for (let h = 0; h < 24; h++) {
                    if (overlapsHour(cand.windows, h)) {
                        generalDonorDeductions.set(`${mk}:${h}`, (generalDonorDeductions.get(`${mk}:${h}`) || 0) + 1);
                    }
                }
            });
            const covHours = keepTime
                ? Array.from({ length: task.endHour - task.startHour }, (_, i) => task.startHour + i).filter(h =>
                      overlapsHour(cand.windows, h)
                  )
                : Array.from(
                      { length: Math.min(task.endHour, task.startHour + 8) - task.startHour },
                      (_, i) => task.startHour + i
                  );
            covHours.forEach(h => {
                generalTargetAdditions.set(
                    `${task.modalityKey}:${h}`,
                    (generalTargetAdditions.get(`${task.modalityKey}:${h}`) || 0) + 1
                );
            });

            actions.push({
                id: `mv_${task.modalityKey}_${cand.staffKey}_${task.startHour}`,
                kind: 'move_general',
                selected: true,
                staffKey: cand.staffKey,
                staffName: cand.name,
                userId: cand.userId,
                category: cand.category,
                targetModalityKey: task.modalityKey,
                targetModalityLabel: meta.ar,
                targetModalityColor: meta.color,
                targetWindow: winLabel,
                fromLabel: `${cand.containerTitle} (${cand.effectiveTimeText}) — ${isExperienced ? 'خبرة بالقسم' : `فائض +${Math.max(1, minSurplus)}`}`,
                toLabel: `${destContainer.title} (${displayTime})`,
                reasonAr: keepTime
                    ? `نقل من فائض «${cand.containerTitle}» (يبقى فوق الحد الأدنى) لتغطية عجز «${meta.ar}» في ${winLabel} بنفس وقت الوردية.`
                    : `نقل من فائض «${cand.containerTitle}» مع ضبط الوردية إلى ${displayTime} لسد عجز «${meta.ar}» في ${winLabel}.`,
                reasonEn: keepTime
                    ? `Reassign from surplus ${cand.containerTitle} to ${meta.en} (${winLabel}) keeping the same shift hours.`
                    : `Reassign from surplus ${cand.containerTitle} to ${meta.en} aligned to ${displayTime}.`,
                priority: 'high',
                hoursImpact: covHours.length * Math.max(1, satThuDays.length),
                payload: {
                    sourceBucket: cand.bucket,
                    sourceIndex: cand.containerIndex,
                    sourceStaffIndex: cand.staffIndex,
                    destBucket: destContainer.bucket,
                    destIndex: destContainer.index,
                    newTime: chosenTime,
                    preserveOriginalTime: keepTime,
                },
            });
        }
    }

    // STEP 2: Extended Schedule day-level surplus moves for any REMAINING deficits
    if (input.extendedSchedule?.enabled && input.extendedSchedule.entries.length > 0) {
        // First evaluate what general moves already solved
        const afterGeneral = applyRebalanceActions(
            {
                generalData: input.generalData,
                commonDuties: input.commonDuties,
                extendedSchedule: input.extendedSchedule,
            },
            actions
        );
        const midReports = analyzeScheduleCoverage({
            startDate: input.startDate,
            endDate: input.endDate,
            generalData: afterGeneral.generalData,
            commonDuties: afterGeneral.commonDuties,
            extendedSchedule: afterGeneral.extendedSchedule,
            fridayData: input.fridayData,
            fridayColumns: input.fridayColumns,
            holidayData: input.holidayData,
            holidayColumns: input.holidayColumns,
            ramadanData: input.ramadanData,
            ramadanCommonDuties: input.ramadanCommonDuties,
            ramadanFridayData: input.ramadanFridayData,
            ramadanFridayColumns: input.ramadanFridayColumns,
            ramadanStartDate: input.ramadanStartDate,
            ramadanEndDate: input.ramadanEndDate,
            exceptions: input.exceptions,
            doctorData: input.doctorData,
            doctorColumns: input.doctorColumns,
            doctorFridayData: input.doctorFridayData,
            doctorFridayColumns: input.doctorFridayColumns,
            allUsers: input.allUsers,
            categoryTargets: input.categoryTargets,
            categoryFilter: 'all',
            sourceFilter: 'all',
        });

        const extUsedPerDay = new Set<string>(); // "userId:date"
        const extDayMaxActions = focusModalityKey ? 60 : 90;
        let extCount = 0;

        for (const rep of midReports) {
            if (extCount >= extDayMaxActions) break;
            const isFriday = rep.dayOfWeek === 5;
            const dayModMap = new Map((rep.modalityBreakdown || []).map(m => [m.key, m]));

            for (const mKey of targetModalityKeys) {
                if (extCount >= extDayMaxActions) break;
                const rules = getEffectiveTimeRules(mKey, input.modalityRules);
                if (!rules.some(r => r.minRequired > 0)) continue;
                const targetMeta = getModalityMeta(mKey, discoveredLabels.get(mKey));
                const neededCat = dominantCategoryByModality.get(mKey) || 'tech_pool';
                const expSet = frequentStaffByModality.get(mKey) || new Set();

                // Check deficit hours on this specific day
                const deficitHours: number[] = [];
                for (let h = 0; h < 24; h++) {
                    const resolved = resolveHourRuleFromRules(rules, h, isFriday);
                    if (resolved.target <= 0) continue;
                    const entry = dayModMap.get(mKey);
                    const seen = new Set<string>();
                    const hs = h * 60;
                    const he = (h + 1) * 60;
                    (entry?.staffShifts || []).forEach(sh => {
                        if (sh.startMin < he && sh.endMin > hs) seen.add(sh.staffKey);
                    });
                    resolved.sharedFromUnits.forEach(bk => {
                        if (!canCrossCover(bk, mKey, undefined, targetMeta.ar, input.crossCoverageConfig)) return;
                        const bEntry = dayModMap.get(bk);
                        if (!bEntry || !canCrossCover(bk, mKey, bEntry.labelAr, targetMeta.ar, input.crossCoverageConfig)) return;
                        (bEntry.staffShifts || []).forEach(sh => {
                            if (sh.startMin < he && sh.endMin > hs) seen.add(sh.staffKey);
                        });
                    });
                    if (seen.size < resolved.target) deficitHours.push(h);
                }
                if (deficitHours.length === 0) continue;

                // Look for an Extended Schedule staff member working this day in a SURPLUS unit allowed to cover mKey
                const extDonor = input.extendedSchedule.entries
                    .map(entry => {
                        const dayAssign = entry.days[rep.date];
                        if (!dayAssign || dayAssign.status === 'off' || dayAssign.status === 'leave') return null;
                        if (extUsedPerDay.has(`${entry.userId}:${rep.date}`)) return null;
                        const cat = inferStaffCategory({ userId: entry.userId, name: entry.name }, userLookup);
                        if (!isCompatibleCategory(cat, neededCat)) return null;
                        const donorKeys = classifyModalityEntries(dayAssign.location || '', 'extended').map(e => e.key);
                        if (donorKeys.includes(mKey)) return null;
                        if (donorKeys.some(dk => !canCrossCover(dk, mKey, dayAssign.location, targetMeta.ar, input.crossCoverageConfig))) return null;
                        const win = parseWindowHours(`${dayAssign.startTime}-${dayAssign.endTime}`);
                        const coveredDef = deficitHours.filter(h => overlapsHour(win, h));
                        if (coveredDef.length === 0) return null;

                        // Ensure donor stays >= its minimum target for every hour of its shift
                        const safe = donorKeys.every(dk => {
                            const dRules = getEffectiveTimeRules(dk, input.modalityRules);
                            const dEntry = dayModMap.get(dk);
                            for (let h = 0; h < 24; h++) {
                                if (!overlapsHour(win, h)) continue;
                                const dr = resolveHourRuleFromRules(dRules, h, isFriday);
                                if (dr.target <= 0) continue;
                                const hs = h * 60;
                                const he = (h + 1) * 60;
                                const seen = new Set<string>();
                                (dEntry?.staffShifts || []).forEach(sh => {
                                    if (sh.startMin < he && sh.endMin > hs) seen.add(sh.staffKey);
                                });
                                if (seen.size - 1 < dr.target) return false;
                            }
                            return true;
                        });
                        if (!safe) return null;
                        const isExp = expSet.has(entry.userId) || expSet.has(normalizeStaffName(entry.name));
                        return { entry, dayAssign, coveredDef, cat, score: (isExp ? 50 : 0) + coveredDef.length * 5 };
                    })
                    .filter((x): x is NonNullable<typeof x> => x !== null)
                    .sort((a, b) => b.score - a.score)[0];

                if (!extDonor) continue;

                extUsedPerDay.add(`${extDonor.entry.userId}:${rep.date}`);
                extCount += 1;
                const dWin = `${formatHHMM(extDonor.coveredDef[0])}–${formatHHMM(extDonor.coveredDef[extDonor.coveredDef.length - 1] + 1)}`;
                actions.push({
                    id: `ext_${mKey}_${extDonor.entry.userId}_${rep.date}`,
                    kind: 'move_extended_day',
                    selected: true,
                    staffKey: extDonor.entry.userId,
                    staffName: extDonor.entry.name,
                    userId: extDonor.entry.userId,
                    category: extDonor.cat,
                    targetModalityKey: mKey,
                    targetModalityLabel: targetMeta.ar,
                    targetModalityColor: targetMeta.color,
                    targetWindow: dWin,
                    date: rep.date,
                    fromLabel: `${extDonor.dayAssign.location || 'Extended'} (${extDonor.dayAssign.startTime}–${extDonor.dayAssign.endTime})`,
                    toLabel: `${targetMeta.ar} (${extDonor.dayAssign.startTime}–${extDonor.dayAssign.endTime})`,
                    reasonAr: `إعادة تعيين موقع الموظف في يوم ${rep.date} من وحدة بها فائض لتغطية عجز «${targetMeta.ar}» (${dWin}).`,
                    reasonEn: `Reassign on ${rep.date} from a surplus unit to cover ${targetMeta.en} (${dWin}).`,
                    priority: 'medium',
                    hoursImpact: extDonor.coveredDef.length,
                    payload: {
                        extendedUserId: extDonor.entry.userId,
                        extendedDate: rep.date,
                        newLocation: targetMeta.en,
                    },
                });
            }
        }
    }

    return evaluateRebalancePlan(input, actions, reports);
}
