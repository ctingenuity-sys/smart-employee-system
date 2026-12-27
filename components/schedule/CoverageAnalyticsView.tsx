import React, { useEffect, useMemo, useState } from 'react';
import {
    Area,
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    ComposedChart,
    Legend,
    Line,
    Pie,
    PieChart,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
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
} from '../../types';
import { useLanguage } from '../../contexts/LanguageContext';
import {
    aggregateModalitiesAcrossReports,
    analyzeAbsenceRisk,
    analyzeScheduleCoverage,
    CategoryFilterKey,
    CategoryTargetsMap,
    computeModalityShortageSummary,
    CrossCoverageConfig,
    DailyCoverageReport,
    DEFAULT_CATEGORY_TARGETS,
    extractHolidayDatesFromRows,
    formatHour12Compact,
    getModalityMeta,
    HourlyCoveragePoint,
    mapJobCategoryToGroup,
    ModalityKey,
    ModalityTimeRule,
    ModalityTimeRulesMap,
    STAFF_CATEGORIES,
    StaffCategoryKey,
} from '../../utils/coverageAnalytics';
import { printCoverageReport } from '../../utils/schedulePrintGenerators';
import ModalityDetailModal, { AvailableModalityOption } from './ModalityDetailModal';
import AbsenceRiskModal from './AbsenceRiskModal';
import CrossCoverageRulesModal from './CrossCoverageRulesModal';
import { DaySolutionApplyPayload } from './ApplySolutionModal';
import RebalanceScheduleModal from './RebalanceScheduleModal';
import {
    RebalanceAction,
    RebalanceDatasetInput,
    RebalanceSimulationResult,
} from '../../utils/scheduleRebalancer';

interface CoverageAnalyticsViewProps {
    publishMonth: string;
    globalStartDate: string;
    globalEndDate: string;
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
    onApplyRebalance?: (selectedActions: RebalanceAction[], summary: RebalanceSimulationResult) => void;
    onApplyDaySolution?: (payload: DaySolutionApplyPayload) => void;
    canUndoRebalance?: boolean;
    onUndoRebalance?: () => void;
    lastRebalanceSummary?: { count: number; resolvedHours: number } | null;
    initialAnalysisPeriod?: AnalysisPeriod;
    initialFocusDate?: string;
    initialScope?: ScopeMode;
    focusTrigger?: number;
    onOpenRamadanTab?: () => void;
    onOpenExceptionsTab?: () => void;
}

type ScopeMode = 'day' | 'week' | 'month';
type AnalysisPeriod = 'general' | 'ramadan' | 'exceptions';
type SourceFilter = 'all' | 'general_only' | 'extended_only' | 'ramadan_only';
type MonthTableFilter = 'all' | 'shortage' | 'ramadan' | 'exception' | 'holiday' | 'friday';

const STORAGE_CATEGORY_TARGETS_KEY = 'schedule_coverage_category_targets_v2';
const STORAGE_MODALITY_RULES_KEY = 'schedule_coverage_modality_rules_v1';
const STORAGE_CROSS_COVERAGE_KEY = 'schedule_coverage_cross_rules_v1';

const DAY_NAMES_AR = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const DAY_NAMES_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const getMonthRangeFallback = (ym: string): { start: string; end: string } => {
    if (/^\d{4}-\d{2}$/.test(ym)) {
        const [y, m] = ym.split('-').map(Number);
        const last = new Date(y, m, 0).getDate();
        return {
            start: `${ym}-01`,
            end: `${ym}-${String(last).padStart(2, '0')}`,
        };
    }
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    const last = new Date(y, m, 0).getDate();
    const p = `${y}-${String(m).padStart(2, '0')}`;
    return { start: `${p}-01`, end: `${p}-${String(last).padStart(2, '0')}` };
};

const CoverageAnalyticsView: React.FC<CoverageAnalyticsViewProps> = ({
    publishMonth,
    globalStartDate,
    globalEndDate,
    generalData,
    commonDuties,
    extendedSchedule,
    fridayData,
    fridayColumns,
    holidayData,
    holidayColumns,
    ramadanData,
    ramadanCommonDuties,
    ramadanFridayData,
    ramadanFridayColumns,
    ramadanStartDate,
    ramadanEndDate,
    exceptions,
    doctorData,
    doctorColumns,
    doctorFridayData,
    doctorFridayColumns,
    allUsers,
    onApplyRebalance,
    onApplyDaySolution,
    canUndoRebalance,
    onUndoRebalance,
    lastRebalanceSummary,
    initialAnalysisPeriod,
    initialFocusDate,
    initialScope,
    focusTrigger,
    onOpenRamadanTab,
    onOpenExceptionsTab,
}) => {
    const { language, dir } = useLanguage();
    const isAr = language === 'ar' || dir === 'rtl';

    const [analysisPeriod, setAnalysisPeriod] = useState<AnalysisPeriod>(initialAnalysisPeriod || 'general');
    const [scope, setScope] = useState<ScopeMode>(initialScope || 'day');
    const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
    const [categoryFilter, setCategoryFilter] = useState<CategoryFilterKey>('all');
    const [monthTableFilter, setMonthTableFilter] = useState<MonthTableFilter>('all');
    const [showRebalanceModal, setShowRebalanceModal] = useState(false);
    const [rebalanceFocusModality, setRebalanceFocusModality] = useState<ModalityKey | null>(null);
    const [showAbsenceRiskModal, setShowAbsenceRiskModal] = useState(false);
    const [showCrossCoverageModal, setShowCrossCoverageModal] = useState(false);

    const [showPrintModal, setShowPrintModal] = useState(false);
    const [printScope, setPrintScope] = useState<ScopeMode>('month');
    const [printDate, setPrintDate] = useState<string>('');
    const [printWeekIdx, setPrintWeekIdx] = useState<number>(0);
    const [printCategory, setPrintCategory] = useState<CategoryFilterKey>('all');
    const [printMonthFilter, setPrintMonthFilter] = useState<MonthTableFilter>('all');
    const [printIncludeHeatmap, setPrintIncludeHeatmap] = useState(true);

    const [categoryTargets, setCategoryTargets] = useState<CategoryTargetsMap>(() => {
        try {
            const raw = localStorage.getItem(STORAGE_CATEGORY_TARGETS_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                const merged: CategoryTargetsMap = { ...DEFAULT_CATEGORY_TARGETS };
                (Object.keys(DEFAULT_CATEGORY_TARGETS) as StaffCategoryKey[]).forEach(k => {
                    if (parsed[k]) {
                        merged[k] = {
                            morning: Math.max(0, Number(parsed[k].morning ?? DEFAULT_CATEGORY_TARGETS[k].morning)),
                            evening: Math.max(0, Number(parsed[k].evening ?? DEFAULT_CATEGORY_TARGETS[k].evening)),
                            night: Math.max(0, Number(parsed[k].night ?? DEFAULT_CATEGORY_TARGETS[k].night)),
                            friday: Math.max(0, Number(parsed[k].friday ?? DEFAULT_CATEGORY_TARGETS[k].friday)),
                        };
                    }
                });
                return merged;
            }
        } catch {
            // ignore
        }
        return DEFAULT_CATEGORY_TARGETS;
    });

    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_CATEGORY_TARGETS_KEY, JSON.stringify(categoryTargets));
        } catch {
            // ignore
        }
    }, [categoryTargets]);

    const [activeModalityKey, setActiveModalityKey] = useState<ModalityKey | null>(null);
    const [modalityRules, setModalityRules] = useState<ModalityTimeRulesMap>(() => {
        try {
            const raw = localStorage.getItem(STORAGE_MODALITY_RULES_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object') {
                    return parsed as ModalityTimeRulesMap;
                }
            }
        } catch {
            // ignore
        }
        return {};
    });

    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_MODALITY_RULES_KEY, JSON.stringify(modalityRules));
        } catch {
            // ignore
        }
    }, [modalityRules]);

    const [crossCoverageConfig, setCrossCoverageConfig] = useState<CrossCoverageConfig>(() => {
        try {
            const raw = localStorage.getItem(STORAGE_CROSS_COVERAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object' && parsed.pairs && typeof parsed.pairs === 'object') {
                    return parsed as CrossCoverageConfig;
                }
            }
        } catch {
            // ignore
        }
        return { pairs: {} };
    });

    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_CROSS_COVERAGE_KEY, JSON.stringify(crossCoverageConfig));
        } catch {
            // ignore
        }
    }, [crossCoverageConfig]);

    const handleUpdateModalityRules = (key: ModalityKey, rules: ModalityTimeRule[]) => {
        setModalityRules(prev => ({
            ...prev,
            [key]: rules,
        }));
    };

    const generalBounds = useMemo(() => {
        const fb = getMonthRangeFallback(publishMonth);
        const start = globalStartDate || extendedSchedule.startDate || fb.start;
        const end = globalEndDate || extendedSchedule.endDate || fb.end;
        return start <= end ? { start, end } : fb;
    }, [publishMonth, globalStartDate, globalEndDate, extendedSchedule.startDate, extendedSchedule.endDate]);

    const hasExplicitRamadanRange = Boolean(
        ramadanStartDate && ramadanEndDate && ramadanStartDate <= ramadanEndDate
    );

    const hasRamadanContent = useMemo(
        () =>
            ramadanData.some(c => c.staff.length > 0) ||
            ramadanCommonDuties.some(d => d.staff.length > 0) ||
            ramadanFridayData.length > 0,
        [ramadanData, ramadanCommonDuties, ramadanFridayData]
    );

    const ramadanBounds = useMemo(() => {
        if (hasExplicitRamadanRange) {
            return { start: ramadanStartDate, end: ramadanEndDate };
        }
        return generalBounds;
    }, [hasExplicitRamadanRange, ramadanStartDate, ramadanEndDate, generalBounds]);

    const ramadanDaysEstimate = useMemo(() => {
        if (!hasExplicitRamadanRange) return 0;
        const s = new Date(`${ramadanStartDate}T12:00:00`).getTime();
        const e = new Date(`${ramadanEndDate}T12:00:00`).getTime();
        if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 0;
        return Math.round((e - s) / 86400000) + 1;
    }, [hasExplicitRamadanRange, ramadanStartDate, ramadanEndDate]);

    const exceptionAndHolidayDates = useMemo(() => {
        const defaultYear =
            parseInt((globalStartDate || ramadanStartDate || publishMonth || '').slice(0, 4), 10) ||
            new Date().getFullYear();
        const dateSet = new Set<string>();
        (exceptions || []).forEach(ex => {
            if (ex.date && /^\d{4}-\d{2}-\d{2}$/.test(ex.date.trim())) {
                dateSet.add(ex.date.trim());
            }
        });
        extractHolidayDatesFromRows(holidayData || [], defaultYear).forEach(d => dateSet.add(d));
        return Array.from(dateSet).sort();
    }, [exceptions, holidayData, globalStartDate, ramadanStartDate, publishMonth]);

    const effectiveBounds = useMemo(() => {
        if (analysisPeriod === 'ramadan') return ramadanBounds;
        if (analysisPeriod === 'exceptions') {
            if (exceptionAndHolidayDates.length > 0) {
                return {
                    start: exceptionAndHolidayDates[0],
                    end: exceptionAndHolidayDates[exceptionAndHolidayDates.length - 1],
                };
            }
            return generalBounds;
        }
        return generalBounds;
    }, [analysisPeriod, ramadanBounds, exceptionAndHolidayDates, generalBounds]);

    const activePeriodLabel = useMemo(() => {
        if (analysisPeriod === 'ramadan') return isAr ? 'شهر رمضان' : 'Ramadan';
        if (analysisPeriod === 'exceptions') return isAr ? 'الاستثناءات والأعياد' : 'Exceptions & Holidays';
        return undefined;
    }, [analysisPeriod, isAr]);

    const datasetBase = useMemo(
        () => ({
            startDate: effectiveBounds.start,
            endDate: effectiveBounds.end,
            generalData,
            commonDuties,
            extendedSchedule,
            fridayData,
            fridayColumns,
            holidayData,
            holidayColumns,
            ramadanData,
            ramadanCommonDuties,
            ramadanFridayData,
            ramadanFridayColumns,
            ramadanStartDate,
            ramadanEndDate,
            exceptions,
            doctorData,
            doctorColumns,
            doctorFridayData,
            doctorFridayColumns,
            allUsers,
            sourceFilter: analysisPeriod === 'ramadan' ? ('ramadan_only' as SourceFilter) : sourceFilter,
            categoryTargets,
            forceRamadan: analysisPeriod === 'ramadan' ? true : undefined,
            targetDates: analysisPeriod === 'exceptions' ? exceptionAndHolidayDates : undefined,
        }),
        [
            effectiveBounds,
            generalData,
            commonDuties,
            extendedSchedule,
            fridayData,
            fridayColumns,
            holidayData,
            holidayColumns,
            ramadanData,
            ramadanCommonDuties,
            ramadanFridayData,
            ramadanFridayColumns,
            ramadanStartDate,
            ramadanEndDate,
            exceptions,
            doctorData,
            doctorColumns,
            doctorFridayData,
            doctorFridayColumns,
            allUsers,
            sourceFilter,
            categoryTargets,
            analysisPeriod,
            exceptionAndHolidayDates,
        ]
    );

    // Full schedule analysis across all roles (used for role summary cards + 'all' mode)
    const allRolesReports = useMemo<DailyCoverageReport[]>(() => {
        if (analysisPeriod === 'exceptions' && exceptionAndHolidayDates.length === 0) return [];
        return analyzeScheduleCoverage({
            ...datasetBase,
            categoryFilter: 'all',
        });
    }, [datasetBase, analysisPeriod, exceptionAndHolidayDates.length]);

    // Active filtered reports for the currently selected category
    const reports = useMemo<DailyCoverageReport[]>(() => {
        if (categoryFilter === 'all') return allRolesReports;
        return analyzeScheduleCoverage({
            ...datasetBase,
            categoryFilter,
        });
    }, [datasetBase, categoryFilter, allRolesReports]);

    // Discover which categories exist in either allUsers or scheduled assignments
    const visibleCategories = useMemo(() => {
        const present = new Set<StaffCategoryKey>(['tech_pool', 'usg', 'reception', 'doctor']);
        allUsers.forEach(u => {
            const grp = mapJobCategoryToGroup(u.jobCategory);
            if (grp) present.add(grp);
            if (u.role === 'doctor') present.add('doctor');
        });
        allRolesReports.forEach(r => {
            (Object.keys(r.categoryCounts) as StaffCategoryKey[]).forEach(k => {
                if (r.categoryCounts[k] > 0) present.add(k);
            });
        });
        return STAFF_CATEGORIES.filter(c => present.has(c.key));
    }, [allUsers, allRolesReports]);

    // Per-category readiness & shortage snapshot across the month (always computed independently per role!)
    const categorySnapshots = useMemo(() => {
        return visibleCategories.map(catMeta => {
            const catReports = analyzeScheduleCoverage({
                ...datasetBase,
                categoryFilter: catMeta.key,
            });
            const totalHours = catReports.length * 24;
            const coveredHours = catReports.reduce((s, r) => s + r.coveredHoursCount, 0);
            const shortageHours = totalHours - coveredHours;
            const readinessPct = totalHours > 0 ? Math.round((coveredHours / totalHours) * 100) : 100;
            const avgActive =
                catReports.length > 0
                    ? Math.round((catReports.reduce((s, r) => s + r.uniqueActiveCount, 0) / catReports.length) * 10) / 10
                    : 0;
            const peakHr = catReports.reduce((mx, r) => Math.max(mx, r.maxStaffCount), 0);
            const minHr =
                catReports.length > 0
                    ? catReports.reduce((mn, r) => Math.min(mn, r.minStaffCount), Infinity)
                    : 0;
            const totalScheduledHours = catReports.reduce(
                (sum, r) => sum + r.hourly.reduce((hs, h) => hs + h.totalCount, 0),
                0
            );
            return {
                meta: catMeta,
                readinessPct,
                shortageHours,
                avgActive,
                peakHr,
                minHr: minHr === Infinity ? 0 : minHr,
                totalScheduledHours,
            };
        });
    }, [visibleCategories, datasetBase]);

    const [selectedDate, setSelectedDate] = useState<string>('');
    const [selectedHour, setSelectedHour] = useState<number>(9);
    const [selectedWeekIndex, setSelectedWeekIndex] = useState<number>(0);

    useEffect(() => {
        if (!focusTrigger) return;
        if (initialAnalysisPeriod) {
            setAnalysisPeriod(initialAnalysisPeriod);
            setMonthTableFilter('all');
        }
        if (initialScope) {
            setScope(initialScope);
        }
        if (initialFocusDate) {
            setSelectedDate(initialFocusDate);
        }
    }, [focusTrigger, initialAnalysisPeriod, initialScope, initialFocusDate]);

    useEffect(() => {
        if (reports.length === 0) return;
        const todayIso = new Date().toISOString().slice(0, 10);
        if (selectedDate && reports.some(r => r.date === selectedDate)) return;
        const todayMatch = reports.find(r => r.date === todayIso);
        setSelectedDate(todayMatch ? todayMatch.date : reports[0].date);
    }, [reports, selectedDate]);

    const activeDayReport = useMemo<DailyCoverageReport | null>(() => {
        if (reports.length === 0) return null;
        return reports.find(r => r.date === selectedDate) || reports[0];
    }, [reports, selectedDate]);

    const weeks = useMemo(() => {
        if (reports.length === 0) return [] as { label: string; days: DailyCoverageReport[] }[];
        const buckets: DailyCoverageReport[][] = [];
        let cur: DailyCoverageReport[] = [];
        reports.forEach((rep, idx) => {
            if (idx > 0 && rep.dayOfWeek === 6 && cur.length > 0) {
                buckets.push(cur);
                cur = [];
            }
            cur.push(rep);
        });
        if (cur.length > 0) buckets.push(cur);

        return buckets.map((days, idx) => {
            const first = days[0].date;
            const last = days[days.length - 1].date;
            return {
                label: isAr
                    ? `الأسبوع ${idx + 1} (${first.slice(5)} ← ${last.slice(5)})`
                    : `Week ${idx + 1} (${first.slice(5)} → ${last.slice(5)})`,
                days,
            };
        });
    }, [reports, isAr]);

    useEffect(() => {
        if (selectedWeekIndex >= weeks.length && weeks.length > 0) {
            setSelectedWeekIndex(0);
        }
    }, [weeks.length, selectedWeekIndex]);

    const activeWeek = weeks[selectedWeekIndex] || weeks[0] || null;

    const weekModalitySummary = useMemo(
        () => aggregateModalitiesAcrossReports(activeWeek?.days || []),
        [activeWeek]
    );

    const monthModalitySummary = useMemo(
        () => aggregateModalitiesAcrossReports(reports),
        [reports]
    );

    const absenceRiskReport = useMemo(() => {
        const scopeReports =
            scope === 'day'
                ? activeDayReport
                    ? [activeDayReport]
                    : []
                : scope === 'week'
                ? activeWeek?.days || []
                : reports;
        return analyzeAbsenceRisk({
            allReports: reports,
            unfilteredReports: allRolesReports,
            scopeReports,
            categoryFilter,
            allRules: modalityRules,
            crossCoverageConfig,
            isAr,
        });
    }, [reports, allRolesReports, scope, activeDayReport, activeWeek, categoryFilter, modalityRules, crossCoverageConfig, isAr]);

    const availableModalities = useMemo<AvailableModalityOption[]>(() => {
        return monthModalitySummary.map(m => ({
            key: m.key,
            labelAr: m.labelAr,
            labelEn: m.labelEn,
            color: m.color,
            icon: m.icon || getModalityMeta(m.key, m.labelAr).icon,
        }));
    }, [monthModalitySummary]);

    const modalityShortageByKey = useMemo(() => {
        const map: Record<string, { shortageHours: number; shortageDays: number; hasActiveRules: boolean }> = {};
        monthModalitySummary.forEach(m => {
            map[m.key] = computeModalityShortageSummary(reports, m.key, modalityRules, crossCoverageConfig);
        });
        return map;
    }, [monthModalitySummary, reports, modalityRules, crossCoverageConfig]);

    const openCoveragePrintModal = () => {
        setPrintScope(scope);
        setPrintDate(activeDayReport?.date || reports[0]?.date || '');
        setPrintWeekIdx(selectedWeekIndex);
        setPrintCategory(categoryFilter);
        setPrintMonthFilter(monthTableFilter);
        setShowPrintModal(true);
    };

    useEffect(() => {
        const handleOpen = () => {
            if (reports.length > 0) {
                setPrintScope(scope);
                setPrintDate(activeDayReport?.date || reports[0]?.date || '');
                setPrintWeekIdx(selectedWeekIndex);
                setPrintCategory(categoryFilter);
                setPrintMonthFilter(monthTableFilter);
                setShowPrintModal(true);
            }
        };
        window.addEventListener('schedule-open-coverage-print', handleOpen);
        return () => window.removeEventListener('schedule-open-coverage-print', handleOpen);
    }, [reports, scope, activeDayReport, selectedWeekIndex, categoryFilter, monthTableFilter]);

    const handleExecuteCoveragePrint = () => {
        const targetReports =
            printCategory === categoryFilter
                ? reports
                : printCategory === 'all'
                ? allRolesReports
                : analyzeScheduleCoverage({
                      ...datasetBase,
                      categoryFilter: printCategory,
                  });

        if (targetReports.length === 0) return;

        // Build weeks from targetReports so week index matches chosen category cleanly
        const targetBuckets: DailyCoverageReport[][] = [];
        let cur: DailyCoverageReport[] = [];
        targetReports.forEach((rep, idx) => {
            if (idx > 0 && rep.dayOfWeek === 6 && cur.length > 0) {
                targetBuckets.push(cur);
                cur = [];
            }
            cur.push(rep);
        });
        if (cur.length > 0) targetBuckets.push(cur);
        const targetWeeks = targetBuckets.map((days, idx) => ({
            label: isAr
                ? `الأسبوع ${idx + 1} (${days[0].date.slice(5)} ← ${days[days.length - 1].date.slice(5)})`
                : `Week ${idx + 1} (${days[0].date.slice(5)} → ${days[days.length - 1].date.slice(5)})`,
            days,
        }));

        const chosenDay = targetReports.find(r => r.date === printDate) || targetReports[0];
        const chosenWeek = targetWeeks[printWeekIdx] || targetWeeks[0] || null;

        printCoverageReport({
            scope: printScope,
            isAr,
            publishMonth,
            startDate: effectiveBounds.start,
            endDate: effectiveBounds.end,
            categoryFilter: printCategory,
            sourceFilter: analysisPeriod === 'ramadan' ? 'ramadan_only' : sourceFilter,
            selectedDay: chosenDay,
            selectedWeek: chosenWeek,
            allReports: targetReports,
            monthTableFilter: printMonthFilter,
            includeMonthHeatmap: printIncludeHeatmap,
            periodLabel: activePeriodLabel,
            categorySnapshots: categorySnapshots.map(s => ({
                key: s.meta.key,
                name: isAr ? s.meta.ar : s.meta.en,
                color: s.meta.color,
                readinessPct: s.readinessPct,
                shortageHours: s.shortageHours,
                avgActive: s.avgActive,
                minHr: s.minHr,
                peakHr: s.peakHr,
            })),
        });
        setShowPrintModal(false);
    };

    const monthStats = useMemo(() => {
        if (reports.length === 0) {
            return {
                totalHours: 0,
                coveredHours: 0,
                readinessPct: 0,
                shortageDaysCount: 0,
                totalShortageHours: 0,
                worstDay: null as DailyCoverageReport | null,
                peakCount: 0,
                peakContext: '',
                avgActivePerDay: 0,
                avgOffPerDay: 0,
            };
        }
        const totalHours = reports.length * 24;
        const coveredHours = reports.reduce((s, r) => s + r.coveredHoursCount, 0);
        const totalShortageHours = totalHours - coveredHours;
        const readinessPct = Math.round((coveredHours / totalHours) * 100);
        const shortageDaysCount = reports.filter(r => r.shortageHoursCount > 0).length;

        let worstDay: DailyCoverageReport | null = null;
        let peakCount = 0;
        let peakContext = '';

        reports.forEach(r => {
            if (r.shortageHoursCount > 0) {
                if (
                    !worstDay ||
                    r.maxDeficit > worstDay.maxDeficit ||
                    (r.maxDeficit === worstDay.maxDeficit && r.shortageHoursCount > worstDay.shortageHoursCount)
                ) {
                    worstDay = r;
                }
            }
            r.hourly.forEach(pt => {
                if (pt.totalCount > peakCount) {
                    peakCount = pt.totalCount;
                    peakContext = `${r.date.slice(5)} · ${pt.hourLabel}`;
                }
            });
        });

        const avgActivePerDay =
            Math.round((reports.reduce((s, r) => s + r.uniqueActiveCount, 0) / reports.length) * 10) / 10;
        const avgOffPerDay =
            Math.round((reports.reduce((s, r) => s + r.offStaff.length, 0) / reports.length) * 10) / 10;

        return {
            totalHours,
            coveredHours,
            readinessPct,
            shortageDaysCount,
            totalShortageHours,
            worstDay,
            peakCount,
            peakContext,
            avgActivePerDay,
            avgOffPerDay,
        };
    }, [reports]);

    const activeHourData = useMemo<HourlyCoveragePoint | null>(() => {
        if (!activeDayReport) return null;
        return activeDayReport.hourly[selectedHour] || activeDayReport.hourly[0] || null;
    }, [activeDayReport, selectedHour]);

    const activeCategoryMeta = useMemo(
        () => STAFF_CATEGORIES.find(c => c.key === categoryFilter) || null,
        [categoryFilter]
    );

    const getCategoryMeta = (cat: StaffCategoryKey) =>
        STAFF_CATEGORIES.find(c => c.key === cat) || STAFF_CATEGORIES[STAFF_CATEGORIES.length - 1];

    const dayModeLabel = (rep: DailyCoverageReport): string => {
        if (rep.dayMode === 'friday') return isAr ? 'الجمعة' : 'Friday';
        if (rep.dayMode === 'ramadan') return isAr ? 'رمضان' : 'Ramadan';
        if (rep.dayMode === 'ramadan_friday') return isAr ? 'جمعة رمضان' : 'Ramadan Fri';
        if (rep.dayMode === 'holiday') return rep.occasionLabel || (isAr ? 'عيد / عطلة' : 'Holiday');
        if (rep.dayMode === 'exception') return rep.occasionLabel || (isAr ? 'يوم استثنائي' : 'Exception');
        return isAr ? 'دوام عادي' : 'Regular';
    };

    const sourceLabel = (src: string): string => {
        const map: Record<string, { ar: string; en: string }> = {
            general: { ar: 'الجدول العام', en: 'General' },
            common: { ar: 'مناوبة عامة', en: 'Common' },
            extended: { ar: 'الممتدة', en: 'Extended' },
            friday: { ar: 'الجمعة', en: 'Friday' },
            holiday: { ar: 'العيد', en: 'Holiday' },
            ramadan: { ar: 'رمضان', en: 'Ramadan' },
            exception: { ar: 'استثناء', en: 'Exception' },
            doctor: { ar: 'أطباء', en: 'Doctor' },
        };
        const item = map[src] || { ar: src, en: src };
        return isAr ? item.ar : item.en;
    };

    const stepSelectedDate = (delta: number) => {
        if (reports.length === 0 || !activeDayReport) return;
        const idx = reports.findIndex(r => r.date === activeDayReport.date);
        const nextIdx = Math.min(reports.length - 1, Math.max(0, idx + delta));
        setSelectedDate(reports[nextIdx].date);
    };

    const jumpToDayAndHour = (dateStr: string, hour?: number) => {
        setSelectedDate(dateStr);
        if (typeof hour === 'number') setSelectedHour(hour);
        setScope('day');
    };

    const dayChartData = useMemo(() => {
        if (!activeDayReport) return [];
        return activeDayReport.hourly;
    }, [activeDayReport]);

    const weekChartData = useMemo(() => {
        if (!activeWeek) return [];
        return activeWeek.days.map(r => ({
            date: r.date,
            dayName: `${isAr ? DAY_NAMES_AR[r.dayOfWeek] : DAY_NAMES_EN[r.dayOfWeek]} ${r.date.slice(8)}`,
            minStaff: r.minStaffCount,
            avgStaff: r.avgStaffCount,
            maxStaff: r.maxStaffCount,
            shortageHours: r.shortageHoursCount,
            offCount: r.offStaff.length,
        }));
    }, [activeWeek, isAr]);

    const dayModeBadgeClass = (mode: DailyCoverageReport['dayMode']): string => {
        if (mode === 'ramadan') return 'bg-indigo-100 text-indigo-800 border border-indigo-200';
        if (mode === 'ramadan_friday') return 'bg-purple-100 text-purple-800 border border-purple-200';
        if (mode === 'exception') return 'bg-amber-100 text-amber-900 border border-amber-300';
        if (mode === 'holiday') return 'bg-rose-100 text-rose-800 border border-rose-200';
        if (mode === 'friday') return 'bg-teal-100 text-teal-800 border border-teal-200';
        return 'bg-slate-100 text-slate-600';
    };

    const dayModeCounts = useMemo(() => {
        let normal = 0;
        let friday = 0;
        let ramadan = 0;
        let exception = 0;
        let holiday = 0;
        reports.forEach(r => {
            if (r.dayMode === 'ramadan') ramadan += 1;
            else if (r.dayMode === 'ramadan_friday') {
                ramadan += 1;
                friday += 1;
            } else if (r.dayMode === 'friday') friday += 1;
            else if (r.dayMode === 'exception') exception += 1;
            else if (r.dayMode === 'holiday') holiday += 1;
            else normal += 1;
        });
        return { normal, friday, ramadan, exception, holiday };
    }, [reports]);

    const monthChartData = useMemo(() => {
        return reports.map(r => ({
            date: r.date,
            shortDate: r.date.slice(8),
            dayName: isAr ? DAY_NAMES_AR[r.dayOfWeek] : DAY_NAMES_EN[r.dayOfWeek],
            dayMode: r.dayMode,
            modeLabel: dayModeLabel(r),
            minStaff: r.minStaffCount,
            avgStaff: r.avgStaffCount,
            maxStaff: r.maxStaffCount,
            shortageHours: r.shortageHoursCount,
            hasShortage: r.shortageHoursCount > 0,
            offCount: r.offStaff.length,
        }));
    }, [reports, isAr]);

    const roleDistributionData = useMemo(() => {
        return categorySnapshots
            .filter(s => s.totalScheduledHours > 0)
            .map(s => ({
                name: isAr ? s.meta.ar : s.meta.en,
                value: s.totalScheduledHours,
                color: s.meta.color,
                key: s.meta.key,
                avgActive: s.avgActive,
            }));
    }, [categorySnapshots, isAr]);

    const visibleMonthRows = useMemo(() => {
        if (monthTableFilter === 'shortage') return reports.filter(r => r.shortageHoursCount > 0);
        if (monthTableFilter === 'ramadan') return reports.filter(r => r.dayMode === 'ramadan' || r.dayMode === 'ramadan_friday');
        if (monthTableFilter === 'exception') return reports.filter(r => r.dayMode === 'exception');
        if (monthTableFilter === 'holiday') return reports.filter(r => r.dayMode === 'holiday');
        if (monthTableFilter === 'friday') return reports.filter(r => r.dayMode === 'friday' || r.dayMode === 'ramadan_friday');
        return reports;
    }, [reports, monthTableFilter]);

    const handleSwitchAnalysisPeriod = (next: AnalysisPeriod) => {
        setAnalysisPeriod(next);
        setMonthTableFilter('all');
        if (next === 'ramadan' || next === 'exceptions') {
            setScope('month');
        }
    };

    const renderAnalysisPeriodBar = () => (
        <div className="flex flex-wrap items-center gap-2 p-2 rounded-xl bg-slate-50 border border-slate-200 print:hidden">
            <span className="text-[11px] font-black text-slate-500 px-2 flex items-center gap-1.5">
                <i className="fas fa-calendar-alt text-indigo-500"></i>
                {isAr ? 'نطاق التحليل:' : 'Analysis Period:'}
            </span>
            <button
                type="button"
                onClick={() => handleSwitchAnalysisPeriod('general')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                    analysisPeriod === 'general'
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                }`}
            >
                <i className="fas fa-calendar-week text-[11px]"></i>
                <span>{isAr ? 'الشهر العام' : 'General Month'}</span>
            </button>
            <button
                type="button"
                onClick={() => handleSwitchAnalysisPeriod('ramadan')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                    analysisPeriod === 'ramadan'
                        ? 'bg-indigo-700 text-white shadow-xs'
                        : 'bg-white text-indigo-900 border border-indigo-200 hover:bg-indigo-50'
                }`}
            >
                <i className={`fas fa-moon text-[11px] ${analysisPeriod === 'ramadan' ? 'text-amber-300' : 'text-amber-500'}`}></i>
                <span>{isAr ? 'شهر رمضان' : 'Ramadan'}</span>
                {hasExplicitRamadanRange ? (
                    <span className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${analysisPeriod === 'ramadan' ? 'bg-white/20 text-white' : 'bg-indigo-100 text-indigo-800'}`}>
                        {ramadanDaysEstimate}{isAr ? 'ي' : 'd'}
                    </span>
                ) : hasRamadanContent ? (
                    <span className={`px-1.5 py-0.5 rounded text-[10px] ${analysisPeriod === 'ramadan' ? 'bg-amber-400/30 text-amber-100' : 'bg-amber-100 text-amber-800'}`}>
                        {isAr ? 'جاهز' : 'Ready'}
                    </span>
                ) : null}
            </button>
            <button
                type="button"
                onClick={() => handleSwitchAnalysisPeriod('exceptions')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                    analysisPeriod === 'exceptions'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'bg-white text-amber-900 border border-amber-200 hover:bg-amber-50'
                }`}
            >
                <i className="fas fa-exclamation-circle text-[11px]"></i>
                <span>{isAr ? 'الاستثناءات والأعياد' : 'Exceptions & Holidays'}</span>
                <span className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${analysisPeriod === 'exceptions' ? 'bg-white/25 text-white' : 'bg-amber-100 text-amber-800'}`}>
                    {exceptionAndHolidayDates.length}
                </span>
            </button>
            {analysisPeriod === 'ramadan' && !hasExplicitRamadanRange && (
                <div className="flex items-center gap-2 ms-auto text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
                    <i className="fas fa-info-circle"></i>
                    <span>
                        {isAr
                            ? 'لم يُحدد تاريخ بداية/نهاية رمضان بعد — يتم المحاكاة على نطاق الشهر الحالي.'
                            : 'Ramadan dates not set — simulating on current month range.'}
                    </span>
                    {onOpenRamadanTab && (
                        <button
                            type="button"
                            onClick={onOpenRamadanTab}
                            className="underline font-black text-indigo-700 hover:text-indigo-900 cursor-pointer"
                        >
                            {isAr ? 'تحديد التواريخ' : 'Set dates'}
                        </button>
                    )}
                </div>
            )}
            {analysisPeriod === 'exceptions' && onOpenExceptionsTab && (
                <button
                    type="button"
                    onClick={onOpenExceptionsTab}
                    className="ms-auto text-[11px] font-black text-amber-800 hover:underline cursor-pointer flex items-center gap-1"
                >
                    <i className="fas fa-pen-to-square"></i>
                    <span>{isAr ? 'إدارة الاستثناءات' : 'Manage Exceptions'}</span>
                </button>
            )}
        </div>
    );

    if (reports.length === 0) {
        return (
            <div className="space-y-4" dir={dir}>
                {renderAnalysisPeriodBar()}
                <div className="py-16 text-center space-y-3 border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                    <div className="w-12 h-12 mx-auto rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center">
                        <i className={`fas ${analysisPeriod === 'exceptions' ? 'fa-exclamation-circle text-amber-500' : 'fa-chart-area'} text-xl`}></i>
                    </div>
                    <h3 className="text-base font-black text-slate-800">
                        {analysisPeriod === 'exceptions'
                            ? (isAr ? 'لا توجد أيام استثنائية أو أعياد محددة بتواريخ بعد' : 'No exception or holiday dates configured yet')
                            : (isAr ? 'لا يوجد نطاق زمني محدد للتحليل' : 'No date range configured for analysis')}
                    </h3>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                        {analysisPeriod === 'exceptions'
                            ? (isAr
                                ? 'أضف يوماً استثنائياً في تبويب «استثناءات الأيام» أو حدد تاريخاً لصفوف «ورديات العيد» لعرض تحليل التغطية والعجز الخاص بها هنا.'
                                : 'Add an exception day in Day Exceptions or assign dates in Holiday Shifts to analyze coverage and gaps here.')
                            : (isAr
                                ? 'يرجى تحديد تاريخ البداية والنهاية في الجدول العام أو جدول الورديات الممتدة لعرض تحليل التغطية اليومي والشهري.'
                                : 'Set a start and end date in General Duty or Extended Shifts to render daily, weekly, and monthly coverage analytics.')}
                    </p>
                    {analysisPeriod === 'exceptions' && onOpenExceptionsTab && (
                        <button
                            type="button"
                            onClick={onOpenExceptionsTab}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black cursor-pointer"
                        >
                            <i className="fas fa-plus"></i>
                            {isAr ? 'الانتقال إلى استثناءات الأيام' : 'Go to Day Exceptions'}
                        </button>
                    )}
                </div>
            </div>
        );
    }

    const totalAssignedInAllTabs = allRolesReports.some(r => r.uniqueActiveCount > 0);
    const activeTargetObj = categoryFilter === 'all' ? null : categoryTargets[categoryFilter];
    const primaryAccentColor = activeCategoryMeta?.color || '#4f46e5';

    return (
        <div className="space-y-6" dir={dir}>
            {/* Header & Primary Segmented Controls */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
                <div>
                    <h2 className="text-lg font-black text-slate-900 tracking-tight">
                        {isAr ? 'تحليل التغطية حسب الفئة الوظيفية' : 'Coverage Analytics by Staff Category'}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1 font-medium tabular-nums">
                        <span>{effectiveBounds.start} → {effectiveBounds.end}</span>
                        <span aria-hidden="true">·</span>
                        <span>{reports.length} {isAr ? 'يوم' : 'days'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-bold text-slate-700">
                            {activeCategoryMeta
                                ? (isAr ? activeCategoryMeta.ar : activeCategoryMeta.en)
                                : (isAr ? 'جميع التخصصات والفئات' : 'All Staff Categories')}
                        </span>
                    </div>
                </div>

                {/* Scope Segmented Switch + Source Filter */}
                <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                        {(
                            [
                                { id: 'day', ar: 'اليوم (24 ساعة)', en: 'Day (24h)' },
                                { id: 'week', ar: 'الأسبوع (7×24)', en: 'Week (7×24)' },
                                { id: 'month', ar: 'الشهر كامل', en: 'Full Month' },
                            ] as const
                        ).map(tab => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setScope(tab.id)}
                                className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                    scope === tab.id
                                        ? 'bg-white text-slate-900 shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                {isAr ? tab.ar : tab.en}
                            </button>
                        ))}
                    </div>

                    <select
                        value={analysisPeriod === 'ramadan' ? 'ramadan_only' : sourceFilter}
                        onChange={e => {
                            const val = e.target.value as SourceFilter;
                            setSourceFilter(val);
                            if (val === 'ramadan_only' && analysisPeriod !== 'ramadan') {
                                setAnalysisPeriod('ramadan');
                            } else if (val !== 'ramadan_only' && analysisPeriod === 'ramadan') {
                                setAnalysisPeriod('general');
                            }
                        }}
                        className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-200"
                    >
                        <option value="all">{isAr ? 'كل الجداول معاً (بما فيها رمضان والاستثناءات)' : 'All Schedules (incl. Ramadan & Exceptions)'}</option>
                        <option value="general_only">{isAr ? 'الجدول العام فقط' : 'General Duty Only'}</option>
                        <option value="extended_only">{isAr ? 'الورديات الممتدة (+ جدول الجمع)' : 'Extended Shifts (+ Friday)'}</option>
                        <option value="ramadan_only">{isAr ? 'جدول رمضان فقط' : 'Ramadan Schedule Only'}</option>
                    </select>

                    <button
                        type="button"
                        onClick={() => setShowAbsenceRiskModal(true)}
                        className="print:hidden inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-black shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        title={isAr ? 'اكتشاف الأوقات والأقسام التي لو غاب فيها موظف واحد يحصل عجز فوراً' : 'Detect slots where a single absence triggers a deficit'}
                    >
                        <i className="fas fa-shield-halved"></i>
                        <span>{isAr ? 'مخاطر الغياب (لو غاب 1)' : 'Absence Risk'}</span>
                        {absenceRiskReport.spofHours > 0 && (
                            <span className="bg-white/25 text-white px-1.5 py-0.5 rounded font-mono text-[10px]">
                                {absenceRiskReport.spofHours}h
                            </span>
                        )}
                    </button>

                    <button
                        type="button"
                        onClick={() => setShowCrossCoverageModal(true)}
                        className="print:hidden inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-black shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        title={isAr ? 'اختر أي قسم مسموح له يغطي أي قسم آخر أو يبقى مستقلاً' : 'Configure which units can cross-cover each other'}
                    >
                        <i className="fas fa-diagram-project"></i>
                        <span>{isAr ? 'قواعد التغطية بين الأقسام' : 'Cross-Coverage Rules'}</span>
                    </button>

                    {onApplyRebalance && analysisPeriod === 'general' && (
                        <button
                            type="button"
                            onClick={() => {
                                setRebalanceFocusModality(null);
                                setShowRebalanceModal(true);
                            }}
                            className="print:hidden inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            title={isAr ? 'إعادة توزيع الموظفين تلقائياً لسد العجز لكامل أيام الشهر مرة واحدة' : 'Auto-rebalance schedule across the full month'}
                        >
                            <i className="fas fa-wand-magic-sparkles"></i>
                            <span>{isAr ? 'حل عجز الشهر كامل' : 'Solve Full Month'}</span>
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={openCoveragePrintModal}
                        className="print:hidden inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-black shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        title={isAr ? 'طباعة تقرير التغطية والعجز (يوم / أسبوع / الشهر كامل)' : 'Print coverage & deficit report (Day / Week / Full Month)'}
                    >
                        <i className="fas fa-print"></i>
                        <span>{isAr ? 'طباعة التقرير' : 'Print Report'}</span>
                    </button>
                </div>
            </div>

            {/* Period Switcher: General Month / Ramadan / Exceptions & Holidays */}
            {renderAnalysisPeriodBar()}

            {canUndoRebalance && onUndoRebalance && (
                <div className="print:hidden bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                        <i className="fas fa-circle-check text-emerald-600"></i>
                        <span>
                            {lastRebalanceSummary
                                ? isAr
                                    ? `تم تطبيق ${lastRebalanceSummary.count} تعديل على الجدول (سد ${lastRebalanceSummary.resolvedHours} ساعة عجز). لا تنسَ الضغط على حفظ/نشر لتثبيت الجدول.`
                                    : `Applied ${lastRebalanceSummary.count} changes (${lastRebalanceSummary.resolvedHours}h deficit resolved). Remember to save/publish.`
                                : isAr
                                ? 'تم تطبيق إعادة تعيين الجدول بنجاح. لا تنسَ حفظ أو نشر الجدول.'
                                : 'Schedule rebalance applied. Remember to save or publish.'}
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={onUndoRebalance}
                        className="px-3 py-1 rounded-lg bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-900 text-xs font-black cursor-pointer inline-flex items-center gap-1.5 shrink-0"
                    >
                        <i className="fas fa-rotate-left"></i>
                        <span>{isAr ? 'تراجع عن التعديل' : 'Undo Rebalance'}</span>
                    </button>
                </div>
            )}

            {/* Category Selector Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
                <button
                    type="button"
                    onClick={() => setCategoryFilter('all')}
                    className={`px-3.5 py-2 rounded-lg text-xs font-black transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                        categoryFilter === 'all'
                            ? 'bg-slate-900 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                    }`}
                >
                    {isAr ? 'الكل (مقارنة الفئات)' : 'All Categories'}
                </button>
                {categorySnapshots.map(({ meta, avgActive, shortageHours }) => {
                    const isSelected = categoryFilter === meta.key;
                    return (
                        <button
                            key={meta.key}
                            type="button"
                            onClick={() => setCategoryFilter(meta.key)}
                            className={`px-3 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 ${
                                isSelected
                                    ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-300 font-black'
                                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                            }`}
                        >
                            <span
                                className="w-2 h-2 rounded-xs shrink-0"
                                style={{ backgroundColor: meta.color }}
                            ></span>
                            <span>{isAr ? meta.ar : meta.en}</span>
                            <span className="text-[11px] font-mono tabular-nums text-slate-400">
                                ({avgActive})
                            </span>
                            {shortageHours > 0 && (
                                <span className="text-[10px] font-mono tabular-nums font-black text-rose-700">
                                    !{shortageHours}h
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>

            {/* Automatic Absence Risk / Fragility Summary Strip */}
            {(absenceRiskReport.spofHours > 0 || absenceRiskReport.alreadyShortHours > 0) && (
                <div className="print:hidden rounded-xl border border-amber-200 bg-gradient-to-l from-amber-50/90 via-orange-50/50 to-white px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                            <i className="fas fa-triangle-exclamation"></i>
                        </span>
                        <div className="min-w-0 space-y-0.5">
                            <div className="text-xs font-black text-slate-900 flex flex-wrap items-center gap-2">
                                <span>
                                    {isAr
                                        ? `تنبيه مخاطر الغياب (${scope === 'day' ? 'اليوم' : scope === 'week' ? 'الأسبوع' : 'الشهر'}):`
                                        : `Absence Risk Alert (${scope}):`}
                                </span>
                                {absenceRiskReport.spofHours > 0 && (
                                    <span className="text-[11px] font-black text-amber-800 bg-amber-100 px-2 py-0.5 rounded font-mono">
                                        {isAr
                                            ? `${absenceRiskReport.spofHours} ساعة على الحافة (لو غاب 1 يحصل عجز)`
                                            : `${absenceRiskReport.spofHours}h fragile (1 absence away)`}
                                    </span>
                                )}
                                {absenceRiskReport.alreadyShortHours > 0 && (
                                    <span className="text-[11px] font-black text-rose-700 bg-rose-100 px-2 py-0.5 rounded font-mono">
                                        {isAr
                                            ? `${absenceRiskReport.alreadyShortHours} ساعة عجز حالي`
                                            : `${absenceRiskReport.alreadyShortHours}h current deficit`}
                                    </span>
                                )}
                            </div>
                            {absenceRiskReport.keyStaff.length > 0 && (
                                <p className="text-[11px] font-bold text-slate-600 truncate">
                                    {isAr ? 'أكثر الموظفين تأثيراً عند الغياب: ' : 'Highest single-absence impact: '}
                                    <span className="text-slate-900">
                                        {absenceRiskReport.keyStaff
                                            .slice(0, 3)
                                            .map(s => `${s.name} (${s.criticalHours}h)`)
                                            .join(' · ')}
                                    </span>
                                </p>
                            )}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setShowAbsenceRiskModal(true)}
                        className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-black shrink-0 cursor-pointer transition-colors"
                    >
                        {isAr ? 'عرض الأوقات الحرجة والبدلاء' : 'Inspect Risks & Backups'}
                    </button>
                </div>
            )}

            {/* Per-Category Readiness Summary Strip (Click any role card to isolate it) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3">
                {categorySnapshots.map(({ meta, readinessPct, shortageHours, avgActive, minHr, peakHr }) => {
                    const isSelected = categoryFilter === meta.key;
                    return (
                        <button
                            key={meta.key}
                            type="button"
                            onClick={() => setCategoryFilter(isSelected ? 'all' : meta.key)}
                            className={`text-start rounded-xl border bg-white p-3.5 transition-all cursor-pointer ${
                                isSelected
                                    ? 'border-slate-900 ring-1 ring-slate-900'
                                    : 'border-slate-200 hover:border-slate-300'
                            }`}
                        >
                            <div
                                className="h-0.5 w-full rounded-full mb-2.5"
                                style={{ backgroundColor: meta.color }}
                            ></div>
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-black text-slate-900 truncate">
                                    {isAr ? meta.ar : meta.en}
                                </span>
                                <span
                                    className={`text-xs font-black font-mono tabular-nums ${
                                        shortageHours > 0 ? 'text-rose-700' : 'text-emerald-700'
                                    }`}
                                >
                                    {readinessPct}%
                                </span>
                            </div>
                            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 font-semibold tabular-nums">
                                <span>
                                    {isAr ? 'متوسط:' : 'Avg:'} {avgActive}/{isAr ? 'ي' : 'd'}
                                </span>
                                <span>
                                    {minHr}–{peakHr}/{isAr ? 'س' : 'h'}
                                </span>
                            </div>
                            <div className="mt-1 text-[11px] font-bold tabular-nums">
                                {shortageHours > 0 ? (
                                    <span className="text-rose-700">
                                        {isAr ? `نقص ${shortageHours} ساعة بالشهر` : `${shortageHours}h shortage/mo`}
                                    </span>
                                ) : (
                                    <span className="text-emerald-700">
                                        {isAr ? 'مغطى بدون نقص' : 'Target met'}
                                    </span>
                                )}
                            </div>
                        </button>
                    );
                })}
            </div>

            {/* Minimum Required Staffing Threshold Controls (Specific to Selected Category or Info on All) */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                {activeTargetObj && activeCategoryMeta ? (
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="text-xs font-bold text-slate-800 flex items-center gap-2">
                            <span
                                className="w-2.5 h-2.5 rounded-xs shrink-0"
                                style={{ backgroundColor: activeCategoryMeta.color }}
                            ></span>
                            <span>
                                {isAr
                                    ? `الحد الأدنى المطلوب لفئة «${activeCategoryMeta.ar}» في كل ساعة:`
                                    : `Minimum Hourly Target for "${activeCategoryMeta.en}":`}
                            </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            {(
                                [
                                    { key: 'morning', ar: 'الصباح (8ص–4م)', en: 'Morning (08–16)' },
                                    { key: 'evening', ar: 'المساء (4م–12ص)', en: 'Evening (16–24)' },
                                    { key: 'night', ar: 'الليل (12ص–8ص)', en: 'Night (00–08)' },
                                    { key: 'friday', ar: 'الجمعة', en: 'Friday' },
                                ] as const
                            ).map(item => (
                                <label
                                    key={item.key}
                                    className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-slate-700"
                                >
                                    <span className="truncate">{isAr ? item.ar : item.en}</span>
                                    <input
                                        type="number"
                                        min={0}
                                        max={50}
                                        value={activeTargetObj[item.key]}
                                        onChange={e => {
                                            const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                                            const catKey = activeCategoryMeta.key;
                                            setCategoryTargets(prev => ({
                                                ...prev,
                                                [catKey]: {
                                                    ...prev[catKey],
                                                    [item.key]: val,
                                                },
                                            }));
                                        }}
                                        className="w-12 text-center bg-slate-50 border border-slate-200 rounded px-1 py-0.5 font-mono tabular-nums font-black text-slate-900 outline-none focus:ring-2 focus:ring-indigo-200"
                                    />
                                </label>
                            ))}
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600 font-semibold">
                        <span>
                            {isAr
                                ? 'الحد الأدنى الإجمالي في وضع «الكل» هو مجموع أهداف كل فئة نشطة تلقائياً. اضغط على أي فئة أعلاه (فنيين، مساعدين سونار، استقبال، أطباء) لضبط حدها الأدنى بشكل مستقل.'
                                : 'In "All Categories" view, the target sums each active role automatically. Select any role tab above to customize its individual hourly target.'}
                        </span>
                    </div>
                )}
            </div>

            {!totalAssignedInAllTabs && (
                <div className="border border-amber-200 bg-amber-50/70 rounded-xl p-4 text-xs font-semibold text-amber-900">
                    {isAr
                        ? 'لم يتم توزيع موظفين في الجداول حتى الآن — ستظهر الأعمدة صفرية حتى تتم إضافة موظفين في الجدول العام أو الأطباء أو توليد الورديات الممتدة.'
                        : 'No staff assigned in the active schedules yet — counts remain 0 until staff are assigned.'}
                </div>
            )}

            {/* Interactive Modalities Quick-Access Bar */}
            {monthModalitySummary.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-black text-slate-900">
                            <i className="fas fa-layer-group text-indigo-600"></i>
                            <span>
                                {isAr
                                    ? 'تفاصيل الأجهزة والوحدات (اليوم · الأسبوع · الشهر · العجز · الحلول · الأسماء)'
                                    : 'Modality Deep-Dive (Day · Week · Month · Deficits · Solutions · Staff)'}
                            </span>
                        </div>
                        <span className="text-[11px] font-semibold text-slate-500">
                            {isAr
                                ? 'اضغط على أي جهاز لفتح التقرير الكامل وحلول سد العجز'
                                : 'Click any modality for full analysis & deficit solutions'}
                        </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {monthModalitySummary.map(m => {
                            const sum = modalityShortageByKey[m.key];
                            const icon = m.icon || getModalityMeta(m.key, m.labelAr).icon;
                            return (
                                <button
                                    key={m.key}
                                    type="button"
                                    onClick={() => setActiveModalityKey(m.key)}
                                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-white hover:border-slate-400 hover:shadow-xs transition-all cursor-pointer text-xs"
                                >
                                    <span
                                        className="w-5 h-5 rounded-md flex items-center justify-center text-white text-[10px] shrink-0"
                                        style={{ backgroundColor: m.color }}
                                    >
                                        <i className={`fas ${icon}`}></i>
                                    </span>
                                    <span className="font-black text-slate-900">
                                        {isAr ? m.labelAr : m.labelEn}
                                    </span>
                                    <span className="font-mono tabular-nums text-[11px] font-bold text-slate-500">
                                        {m.avgPerDay}/{isAr ? 'ي' : 'd'}
                                    </span>
                                    {sum && !sum.hasActiveRules ? (
                                        <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 text-[10px] font-bold">
                                            {isAr ? 'غير محدد' : 'No rules'}
                                        </span>
                                    ) : sum && sum.shortageHours > 0 ? (
                                        <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-mono text-[10px] font-black">
                                            {isAr ? `نقص ${sum.shortageHours}س` : `-${sum.shortageHours}h`}
                                        </span>
                                    ) : (
                                        <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-black">
                                            {isAr ? 'بدون عجز' : 'OK'}
                                        </span>
                                    )}
                                    <i className={`fas fa-chevron-${isAr ? 'left' : 'right'} text-[9px] text-slate-400`}></i>
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* 4-Column KPI Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-xl bg-white divide-y sm:divide-y-0 sm:divide-x sm:rtl:divide-x-reverse divide-slate-200">
                <div className="p-4">
                    <div className="text-[11px] font-bold text-slate-500">
                        {isAr ? 'نسبة تغطية الشهر' : 'Monthly Coverage Readiness'}
                    </div>
                    <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                        <span
                            className={`text-2xl font-black ${
                                monthStats.readinessPct >= 90
                                    ? 'text-emerald-700'
                                    : monthStats.readinessPct >= 70
                                        ? 'text-amber-700'
                                        : 'text-rose-700'
                            }`}
                        >
                            {monthStats.readinessPct}%
                        </span>
                        <span className="text-xs text-slate-500 font-semibold">
                            {monthStats.coveredHours}/{monthStats.totalHours} {isAr ? 'ساعة' : 'hrs'}
                        </span>
                    </div>
                </div>

                <div className="p-4">
                    <div className="text-[11px] font-bold text-slate-500">
                        {isAr ? 'ساعات وأيام النقص' : 'Shortage Hours & Days'}
                    </div>
                    <div className="mt-1 flex items-baseline justify-between gap-2 tabular-nums">
                        <div>
                            <span
                                className={`text-2xl font-black ${
                                    monthStats.totalShortageHours > 0 ? 'text-rose-700' : 'text-emerald-700'
                                }`}
                            >
                                {monthStats.totalShortageHours}h
                            </span>
                            <span className="text-xs text-slate-500 font-semibold ms-1.5">
                                ({monthStats.shortageDaysCount} {isAr ? 'يوم' : 'days'})
                            </span>
                        </div>
                        {monthStats.worstDay && (
                            <button
                                type="button"
                                onClick={() =>
                                    jumpToDayAndHour(
                                        monthStats.worstDay!.date,
                                        monthStats.worstDay!.shortageWindows[0]?.startHour ?? 0
                                    )
                                }
                                className="text-[11px] font-bold text-rose-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                            >
                                {isAr ? 'أكبر عجز:' : 'Worst:'} {monthStats.worstDay.date.slice(5)}
                            </button>
                        )}
                    </div>
                </div>

                <div className="p-4">
                    <div className="text-[11px] font-bold text-slate-500">
                        {isAr ? 'ذروة التغطية والتداخل' : 'Peak Concurrent Coverage'}
                    </div>
                    <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                        <span className="text-2xl font-black" style={{ color: primaryAccentColor }}>
                            {monthStats.peakCount}
                        </span>
                        <span className="text-xs text-slate-500 font-semibold">
                            {isAr ? 'في الساعة' : 'per hr'}
                            {monthStats.peakContext ? ` · ${monthStats.peakContext}` : ''}
                        </span>
                    </div>
                </div>

                <div className="p-4">
                    <div className="text-[11px] font-bold text-slate-500">
                        {isAr ? 'متوسط المداومين / الأوف يومياً' : 'Daily Active / OFF Avg'}
                    </div>
                    <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                        <span className="text-2xl font-black text-slate-900">
                            {monthStats.avgActivePerDay}
                        </span>
                        <span className="text-xs text-slate-500 font-semibold">
                            {isAr ? 'نشط' : 'active'} · {monthStats.avgOffPerDay} {isAr ? 'أوف' : 'OFF'}
                        </span>
                    </div>
                </div>
            </div>

            {/* ======================== SCOPE 1: DAY (24H) ======================== */}
            {scope === 'day' && activeDayReport && (
                <div className="space-y-6">
                    {/* Day Navigation & Context Strip */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => stepSelectedDate(-1)}
                                disabled={reports[0].date === activeDayReport.date}
                                className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                            >
                                <i className={`fas fa-chevron-${isAr ? 'right' : 'left'}`}></i>
                            </button>
                            <select
                                value={activeDayReport.date}
                                onChange={e => setSelectedDate(e.target.value)}
                                className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-black text-slate-900 font-mono tabular-nums outline-none focus:ring-2 focus:ring-indigo-200"
                            >
                                {reports.map(r => (
                                    <option key={r.date} value={r.date}>
                                        {r.date} — {isAr ? DAY_NAMES_AR[r.dayOfWeek] : DAY_NAMES_EN[r.dayOfWeek]}
                                        {r.shortageHoursCount > 0
                                            ? ` (${isAr ? `عجز ${r.shortageHoursCount}س` : `${r.shortageHoursCount}h gap`})`
                                            : ''}
                                    </option>
                                ))}
                            </select>
                            <button
                                type="button"
                                onClick={() => stepSelectedDate(1)}
                                disabled={reports[reports.length - 1].date === activeDayReport.date}
                                className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                            >
                                <i className={`fas fa-chevron-${isAr ? 'left' : 'right'}`}></i>
                            </button>

                            <span className={`px-2 py-0.5 rounded-md text-[11px] font-black ${dayModeBadgeClass(activeDayReport.dayMode)}`}>
                                {dayModeLabel(activeDayReport)}
                            </span>
                            <span className="text-xs font-bold text-slate-600 ms-1">
                                <span className="tabular-nums">
                                    {activeDayReport.uniqueActiveCount} {isAr ? 'مداوم' : 'active'}
                                </span>
                                {activeDayReport.offStaff.length > 0 && (
                                    <>
                                        <span className="mx-1.5 text-slate-300">·</span>
                                        <span className="tabular-nums text-teal-700">
                                            {activeDayReport.offStaff.length} {isAr ? 'أوف' : 'OFF'}
                                        </span>
                                    </>
                                )}
                            </span>
                        </div>

                        <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
                            {activeDayReport.shortageHoursCount > 0 ? (
                                <span className="text-rose-700">
                                    <i className="fas fa-exclamation-triangle me-1"></i>
                                    {isAr
                                        ? `${activeDayReport.shortageHoursCount} ساعات بها نقص (أدنى: ${activeDayReport.minStaffCount})`
                                        : `${activeDayReport.shortageHoursCount} shortage hrs (min ${activeDayReport.minStaffCount})`}
                                </span>
                            ) : (
                                <span className="text-emerald-700">
                                    <i className="fas fa-check-circle me-1"></i>
                                    {isAr
                                        ? `تغطية مكتملة طوال الـ 24 ساعة (أدنى: ${activeDayReport.minStaffCount})`
                                        : `Full 24h target met (min ${activeDayReport.minStaffCount})`}
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Shortage Windows & Overlap Windows Summary */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="border border-slate-200 rounded-xl p-4 bg-white">
                            <div className="flex items-center justify-between mb-3">
                                <h3 className="text-xs font-black text-slate-800">
                                    {isAr ? 'نوافذ العجز والنقص خلال اليوم' : 'Shortage Windows Today'}
                                </h3>
                                <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                                    {activeDayReport.shortageWindows.length} {isAr ? 'فترات' : 'windows'}
                                </span>
                            </div>

                            {activeDayReport.shortageWindows.length === 0 ? (
                                <div className="text-xs font-semibold text-emerald-700 py-3">
                                    {isAr
                                        ? 'لا يوجد أي نقص في هذا اليوم مقارنة بالحد الأدنى المطلوب في جميع الساعات.'
                                        : 'No staffing shortages detected across all 24 hours of this day.'}
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    {activeDayReport.shortageWindows.map((win, i) => (
                                        <button
                                            key={i}
                                            type="button"
                                            onClick={() => setSelectedHour(win.startHour)}
                                            className="w-full text-start flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-rose-200 bg-rose-50/70 hover:bg-rose-100/70 transition-colors cursor-pointer"
                                        >
                                            <div>
                                                <div className="text-xs font-black text-rose-900 font-mono tabular-nums">
                                                    {win.label}
                                                </div>
                                                <div className="text-[11px] text-rose-700 font-semibold">
                                                    {isAr
                                                        ? `المتاح ${win.minCount} من أصل ${win.target} مطلوب`
                                                        : `${win.minCount} available of ${win.target} required`}
                                                </div>
                                            </div>
                                            <span className="text-xs font-black text-rose-800 font-mono tabular-nums">
                                                -{win.maxDeficit} {isAr ? 'نقص' : 'short'}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="border border-slate-200 rounded-xl p-4 bg-white">
                            <div className="flex items-center justify-between mb-3">
                                <h3 className="text-xs font-black text-slate-800">
                                    {isAr ? 'فترات الذروة والتداخل بين الورديات' : 'Peak Overlap Windows'}
                                </h3>
                                <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                                    {isAr ? 'أعلى تواجد:' : 'Max:'} {activeDayReport.maxStaffCount}
                                </span>
                            </div>

                            {activeDayReport.overlapWindows.length === 0 ? (
                                <div className="text-xs text-slate-500 py-3">
                                    {isAr
                                        ? 'التغطية متساوية بدون تداخل إضافي مرتفع في هذا اليوم.'
                                        : 'Steady coverage with no high-overlap spikes on this date.'}
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    {activeDayReport.overlapWindows.map((win, i) => (
                                        <button
                                            key={i}
                                            type="button"
                                            onClick={() => setSelectedHour(win.startHour)}
                                            className="w-full text-start flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-indigo-200 bg-indigo-50/60 hover:bg-indigo-100/70 transition-colors cursor-pointer"
                                        >
                                            <span className="text-xs font-black text-indigo-950 font-mono tabular-nums">
                                                {win.label}
                                            </span>
                                            <span className="text-xs font-black text-indigo-700 font-mono tabular-nums">
                                                {win.maxCount} {isAr ? 'معاً' : 'concurrent'}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Main 24-Hour Chart + Role Composition Sidebar */}
                    <div className="grid grid-cols-1 xl:grid-cols-4 gap-4">
                        <div className="xl:col-span-3 border border-slate-200 rounded-xl p-5 bg-white">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                                <div>
                                    <h3 className="text-sm font-black text-slate-900">
                                        {isAr
                                            ? `منحنى التغطية بالساعة (${activeCategoryMeta ? activeCategoryMeta.ar : 'توزيع الفئات'})`
                                            : `24-Hour Coverage Curve (${activeCategoryMeta ? activeCategoryMeta.en : 'By Role'})`}
                                    </h3>
                                    <p className="text-[11px] text-slate-500">
                                        {isAr
                                            ? 'اضغط على أي ساعة لاستعراض أسماء الموظفين وأماكن عملهم'
                                            : 'Click any hour to inspect assigned staff and work units'}
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-600">
                                    {categoryFilter === 'all' ? (
                                        <>
                                            {visibleCategories.map(c => (
                                                <span key={c.key} className="inline-flex items-center gap-1.5">
                                                    <span
                                                        className="w-2.5 h-2.5 rounded-xs"
                                                        style={{ backgroundColor: c.color }}
                                                    ></span>
                                                    {isAr ? c.shortAr : c.shortEn}
                                                </span>
                                            ))}
                                        </>
                                    ) : (
                                        <span className="inline-flex items-center gap-1.5">
                                            <span
                                                className="w-2.5 h-2.5 rounded-xs"
                                                style={{ backgroundColor: primaryAccentColor }}
                                            ></span>
                                            {activeCategoryMeta
                                                ? isAr
                                                    ? activeCategoryMeta.ar
                                                    : activeCategoryMeta.en
                                                : ''}
                                        </span>
                                    )}
                                    <span className="inline-flex items-center gap-1.5">
                                        <span className="w-4 h-0.5 bg-rose-600"></span>
                                        {isAr ? 'الحد الأدنى' : 'Target'}
                                    </span>
                                </div>
                            </div>

                            <div className="h-[315px] w-full" dir="ltr">
                                <ResponsiveContainer width="100%" height="100%">
                                    <ComposedChart
                                        data={dayChartData}
                                        margin={{ top: 12, right: 16, left: -10, bottom: 4 }}
                                        onClick={(state: any) => {
                                            if (state && typeof state.activeTooltipIndex === 'number') {
                                                setSelectedHour(state.activeTooltipIndex);
                                            }
                                        }}
                                    >
                                        <defs>
                                            <linearGradient id="singleRoleAreaGrad" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor={primaryAccentColor} stopOpacity={0.35} />
                                                <stop offset="95%" stopColor={primaryAccentColor} stopOpacity={0.03} />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                                        <XAxis
                                            dataKey="shortLabel"
                                            tick={{ fontSize: 11, fill: '#475569', fontWeight: 700 }}
                                            axisLine={{ stroke: '#cbd5e1' }}
                                            tickLine={false}
                                        />
                                        <YAxis
                                            allowDecimals={false}
                                            tick={{ fontSize: 11, fill: '#475569', fontWeight: 700 }}
                                            axisLine={false}
                                            tickLine={false}
                                        />
                                        <Tooltip
                                            cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }}
                                            content={({ active, payload }) => {
                                                if (!active || !payload || !payload[0]) return null;
                                                const pt = payload[0].payload as HourlyCoveragePoint;
                                                return (
                                                    <div
                                                        className="bg-slate-900/95 text-white rounded-xl p-3.5 shadow-xl text-xs max-w-xs space-y-2 border border-slate-700"
                                                        dir={dir}
                                                    >
                                                        <div className="flex items-center justify-between gap-4 font-black border-b border-slate-700 pb-1.5 tabular-nums">
                                                            <span>
                                                                {pt.hourLabel} – {String((pt.hour + 1) % 24).padStart(2, '0')}:00
                                                            </span>
                                                            <span
                                                                className={
                                                                    pt.deficit > 0 ? 'text-rose-300' : 'text-emerald-300'
                                                                }
                                                            >
                                                                {pt.totalCount} / {pt.target}
                                                            </span>
                                                        </div>
                                                        {categoryFilter === 'all' && (
                                                            <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-200 tabular-nums">
                                                                {pt.techPoolCount > 0 && (
                                                                    <span>{isAr ? 'فنيين/أخصائيين:' : 'Techs:'} {pt.techPoolCount}</span>
                                                                )}
                                                                {pt.usgCount > 0 && (
                                                                    <span>{isAr ? 'مساعدين سونار:' : 'USG:'} {pt.usgCount}</span>
                                                                )}
                                                                {pt.receptionCount > 0 && (
                                                                    <span>{isAr ? 'استقبال:' : 'Reception:'} {pt.receptionCount}</span>
                                                                )}
                                                                {pt.doctorCount > 0 && (
                                                                    <span>{isAr ? 'أطباء:' : 'Doctors:'} {pt.doctorCount}</span>
                                                                )}
                                                                {pt.nurseCount > 0 && (
                                                                    <span>{isAr ? 'تمريض:' : 'Nurses:'} {pt.nurseCount}</span>
                                                                )}
                                                                {pt.workerCount > 0 && (
                                                                    <span>{isAr ? 'عمال:' : 'Workers:'} {pt.workerCount}</span>
                                                                )}
                                                            </div>
                                                        )}
                                                        {pt.deficit > 0 && (
                                                            <div className="text-[11px] font-bold text-rose-300">
                                                                {isAr
                                                                    ? `نقص بمقدار ${pt.deficit}`
                                                                    : `Shortage: -${pt.deficit}`}
                                                            </div>
                                                        )}
                                                        {pt.staff.length > 0 && (
                                                            <div className="text-[10px] text-slate-300 pt-1 border-t border-slate-700/70">
                                                                {pt.staff.slice(0, 6).map(s => s.name).join('، ')}
                                                                {pt.staff.length > 6 ? ` +${pt.staff.length - 6}` : ''}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            }}
                                        />

                                        {categoryFilter === 'all' ? (
                                            <>
                                                <Bar dataKey="techPoolCount" stackId="roles" fill="#0284c7" barSize={20} />
                                                <Bar dataKey="usgCount" stackId="roles" fill="#6366f1" barSize={20} />
                                                <Bar dataKey="receptionCount" stackId="roles" fill="#0d9488" barSize={20} />
                                                <Bar dataKey="doctorCount" stackId="roles" fill="#e11d48" barSize={20} />
                                                <Bar dataKey="nurseCount" stackId="roles" fill="#9333ea" barSize={20} />
                                                <Bar dataKey="workerCount" stackId="roles" fill="#d97706" barSize={20} />
                                                <Bar dataKey="otherCount" stackId="roles" fill="#64748b" barSize={20} radius={[4, 4, 0, 0]} />
                                            </>
                                        ) : (
                                            <Area
                                                type="monotone"
                                                dataKey="totalCount"
                                                stroke={primaryAccentColor}
                                                strokeWidth={2.75}
                                                fill="url(#singleRoleAreaGrad)"
                                                activeDot={{ r: 6, strokeWidth: 2, stroke: '#ffffff' }}
                                                dot={(props: any) => {
                                                    const { cx, cy, payload } = props;
                                                    if (cx == null || cy == null) return <g key={props.index} />;
                                                    if (payload.deficit > 0) {
                                                        return (
                                                            <circle
                                                                key={props.index}
                                                                cx={cx}
                                                                cy={cy}
                                                                r={4.5}
                                                                fill="#dc2626"
                                                                stroke="#ffffff"
                                                                strokeWidth={1.5}
                                                            />
                                                        );
                                                    }
                                                    return (
                                                        <circle
                                                            key={props.index}
                                                            cx={cx}
                                                            cy={cy}
                                                            r={3}
                                                            fill={primaryAccentColor}
                                                            stroke="#ffffff"
                                                            strokeWidth={1.2}
                                                        />
                                                    );
                                                }}
                                            />
                                        )}

                                        <Line
                                            type="stepAfter"
                                            dataKey="target"
                                            stroke="#dc2626"
                                            strokeWidth={2}
                                            strokeDasharray="6 4"
                                            dot={false}
                                        />
                                    </ComposedChart>
                                </ResponsiveContainer>
                            </div>

                            {/* Interactive 24-Hour Proportional Wave Strip */}
                            <div className="mt-4 pt-3 border-t border-slate-100">
                                <div className="grid grid-cols-6 sm:grid-cols-12 lg:grid-cols-[repeat(24,minmax(0,1fr))] gap-1" dir="ltr">
                                    {activeDayReport.hourly.map(pt => {
                                        const isSelected = pt.hour === selectedHour;
                                        const maxRef = Math.max(1, activeDayReport.maxStaffCount);
                                        const pct = Math.min(100, Math.round((pt.totalCount / maxRef) * 100));
                                        const cellCls =
                                            pt.deficit > 0
                                                ? 'bg-rose-50 text-rose-900 border-rose-300'
                                                : pt.status === 'tight'
                                                    ? 'bg-amber-50/70 text-amber-900 border-amber-200'
                                                    : pt.status === 'peak'
                                                        ? 'bg-indigo-50 text-indigo-900 border-indigo-200'
                                                        : 'bg-slate-50 text-slate-900 border-slate-200';
                                        const barColor =
                                            pt.deficit > 0
                                                ? '#e11d48'
                                                : pt.status === 'tight'
                                                    ? '#d97706'
                                                    : primaryAccentColor;
                                        return (
                                            <button
                                                key={pt.hour}
                                                type="button"
                                                onClick={() => setSelectedHour(pt.hour)}
                                                className={`relative overflow-hidden py-1.5 px-1 rounded-md border text-center transition-all cursor-pointer tabular-nums ${cellCls} ${
                                                    isSelected ? 'ring-2 ring-slate-900 font-black' : ''
                                                }`}
                                                title={`${pt.hourLabel}: ${pt.totalCount}/${pt.target}`}
                                            >
                                                <div
                                                    className="absolute inset-x-0 bottom-0 opacity-20 pointer-events-none"
                                                    style={{ height: `${pct}%`, backgroundColor: barColor }}
                                                ></div>
                                                <div className="relative text-[9px] opacity-75 font-mono leading-none">
                                                    {pt.shortLabel}
                                                </div>
                                                <div className="relative text-xs font-black leading-tight mt-0.5">
                                                    {pt.totalCount}
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>

                        {/* Role Share Donut Chart */}
                        <div className="border border-slate-200 rounded-xl p-4 bg-white flex flex-col justify-between">
                            <div>
                                <h3 className="text-xs font-black text-slate-900">
                                    {isAr ? 'توزيع ساعات العمل حسب الفئة' : 'Staff-Hours by Category'}
                                </h3>
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                    {isAr ? 'نسبة مساهمة كل تخصص بالشهر' : 'Monthly share per role'}
                                </p>
                            </div>

                            {roleDistributionData.length === 0 ? (
                                <div className="py-12 text-center text-xs text-slate-400">
                                    {isAr ? 'لا توجد بيانات' : 'No data'}
                                </div>
                            ) : (
                                <>
                                    <div className="h-[180px] w-full" dir="ltr">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <PieChart>
                                                <Pie
                                                    data={roleDistributionData}
                                                    dataKey="value"
                                                    nameKey="name"
                                                    innerRadius={45}
                                                    outerRadius={72}
                                                    paddingAngle={3}
                                                    stroke="none"
                                                >
                                                    {roleDistributionData.map(entry => (
                                                        <Cell key={entry.key} fill={entry.color} />
                                                    ))}
                                                </Pie>
                                                <Tooltip
                                                    formatter={(val: any) => [
                                                        `${val} ${isAr ? 'ساعة' : 'hrs'}`,
                                                        '',
                                                    ]}
                                                />
                                            </PieChart>
                                        </ResponsiveContainer>
                                    </div>

                                    <div className="space-y-1.5 pt-2 border-t border-slate-100">
                                        {roleDistributionData.map(item => (
                                            <button
                                                key={item.key}
                                                type="button"
                                                onClick={() =>
                                                    setCategoryFilter(
                                                        categoryFilter === item.key ? 'all' : item.key
                                                    )
                                                }
                                                className="w-full flex items-center justify-between text-xs py-1 hover:bg-slate-50 rounded px-1 cursor-pointer"
                                            >
                                                <span className="flex items-center gap-2 truncate font-semibold text-slate-700">
                                                    <span
                                                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                                                        style={{ backgroundColor: item.color }}
                                                    ></span>
                                                    <span className="truncate">{item.name}</span>
                                                </span>
                                                <span className="font-mono tabular-nums font-black text-slate-900">
                                                    {item.value}h
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                </>
                            )}
                        </div>
                    </div>

                    {/* Hour Inspector + Daily OFF & Units */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                        <div className="lg:col-span-2 border border-slate-200 rounded-xl p-4 bg-white">
                            {activeHourData && (
                                <>
                                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
                                        <div>
                                            <h4 className="text-sm font-black text-slate-900 tabular-nums">
                                                {isAr ? 'تفاصيل الساعة:' : 'Hour Inspector:'}{' '}
                                                <span className="font-mono">
                                                    {activeHourData.hourLabel} –{' '}
                                                    {String((activeHourData.hour + 1) % 24).padStart(2, '0')}:00
                                                </span>
                                            </h4>
                                            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                                                {isAr ? 'المتواجدون:' : 'On duty:'} {activeHourData.totalCount} ·{' '}
                                                {isAr ? 'الحد المطلوب:' : 'Target:'} {activeHourData.target}
                                                {activeHourData.deficit > 0 && (
                                                    <span className="text-rose-700 font-bold ms-2">
                                                        ({isAr ? `نقص ${activeHourData.deficit}` : `Deficit -${activeHourData.deficit}`})
                                                    </span>
                                                )}
                                            </p>
                                        </div>
                                        <span className="text-xs font-bold text-slate-600">
                                            {formatHour12Compact(activeHourData.hour, isAr)} →{' '}
                                            {formatHour12Compact(activeHourData.hour + 1, isAr)}
                                        </span>
                                    </div>

                                    {activeHourData.staff.length === 0 ? (
                                        <div className="py-8 text-center text-xs font-semibold text-rose-700">
                                            {isAr
                                                ? 'لا يوجد أي موظف مجدول في هذه الساعة لهذه الفئة.'
                                                : 'Zero staff scheduled during this hour for this category.'}
                                        </div>
                                    ) : (
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-xs">
                                                <thead>
                                                    <tr className="text-slate-500 border-b border-slate-200 text-[11px]">
                                                        <th className="py-2 text-start font-bold">
                                                            {isAr ? 'الموظف' : 'Staff Member'}
                                                        </th>
                                                        <th className="py-2 text-start font-bold">
                                                            {isAr ? 'الفئة' : 'Role'}
                                                        </th>
                                                        <th className="py-2 text-start font-bold">
                                                            {isAr ? 'القسم / الوحدة' : 'Unit / Location'}
                                                        </th>
                                                        <th className="py-2 text-start font-bold">
                                                            {isAr ? 'المصدر' : 'Source'}
                                                        </th>
                                                        <th className="py-2 text-end font-bold">
                                                            {isAr ? 'وقت الوردية' : 'Shift Window'}
                                                        </th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100">
                                                    {activeHourData.staff.map((st, idx) => {
                                                        const catMeta = getCategoryMeta(st.category);
                                                        return (
                                                            <tr key={`${st.staffKey}_${idx}`} className="hover:bg-slate-50">
                                                                <td className="py-2 font-bold text-slate-900">
                                                                    {st.name}
                                                                    {st.isCarryOver && (
                                                                        <span className="text-[10px] text-indigo-600 font-semibold ms-1.5">
                                                                            ({isAr ? 'امتداد من أمس' : 'overnight'})
                                                                        </span>
                                                                    )}
                                                                </td>
                                                                <td className="py-2 font-semibold text-slate-700">
                                                                    <span className="inline-flex items-center gap-1.5">
                                                                        <span
                                                                            className="w-2 h-2 rounded-xs shrink-0"
                                                                            style={{ backgroundColor: catMeta.color }}
                                                                        ></span>
                                                                        {isAr ? catMeta.shortAr : catMeta.shortEn}
                                                                    </span>
                                                                </td>
                                                                <td className="py-2 text-slate-700 font-medium">
                                                                    {st.location}
                                                                </td>
                                                                <td className="py-2 text-slate-500">
                                                                    {sourceLabel(st.source)}
                                                                    {st.isShortDay ? ` · ${isAr ? '8س' : '8h'}` : ''}
                                                                </td>
                                                                <td className="py-2 text-end font-mono tabular-nums text-slate-700 font-semibold">
                                                                    {st.shiftLabel}
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>

                        <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-4">
                            <div>
                                <div className="flex items-center justify-between gap-2 mb-2.5">
                                    <h4 className="text-xs font-black text-slate-900">
                                        {isAr ? 'توزيع الموظفين حسب الأجهزة اليوم' : 'Staff by Modality Today'}
                                    </h4>
                                    <span className="text-[10px] font-bold text-slate-500">
                                        {isAr ? 'إجمالي · ص · م · ل' : 'Total · M · E · N'}
                                    </span>
                                </div>
                                {activeDayReport.modalityBreakdown.length === 0 ? (
                                    <p className="text-xs text-slate-400">
                                        {isAr ? 'لا توجد أجهزة نشطة اليوم' : 'No active modalities today'}
                                    </p>
                                ) : (
                                    <div className="space-y-2">
                                        {activeDayReport.modalityBreakdown.map(m => {
                                            const icon = m.icon || getModalityMeta(m.key, m.labelAr).icon;
                                            const maxMod = Math.max(
                                                1,
                                                ...activeDayReport.modalityBreakdown.map(x => x.totalUnique)
                                            );
                                            const pct = Math.round((m.totalUnique / maxMod) * 100);
                                            return (
                                                <button
                                                    key={m.key}
                                                    type="button"
                                                    onClick={() => setActiveModalityKey(m.key)}
                                                    className="w-full text-start rounded-lg border border-slate-200/80 bg-slate-50/70 hover:bg-white hover:border-slate-400 hover:shadow-xs transition-all cursor-pointer p-2.5 space-y-1.5 group"
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <div className="flex items-center gap-2 min-w-0">
                                                            <span
                                                                className="w-6 h-6 rounded-md flex items-center justify-center text-white text-[11px] shrink-0"
                                                                style={{ backgroundColor: m.color }}
                                                            >
                                                                <i className={`fas ${icon}`}></i>
                                                            </span>
                                                            <div className="min-w-0">
                                                                <div className="text-xs font-black text-slate-900 truncate flex items-center gap-1.5">
                                                                    <span className="truncate">{isAr ? m.labelAr : m.labelEn}</span>
                                                                    <i className={`fas fa-chevron-${isAr ? 'left' : 'right'} text-[9px] text-slate-400 group-hover:text-indigo-600`}></i>
                                                                </div>
                                                                {m.rawUnits.length > 0 && (
                                                                    <div className="text-[10px] text-slate-500 truncate">
                                                                        {m.rawUnits.join(' · ')}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center gap-1 shrink-0 font-mono tabular-nums text-[11px]">
                                                            <span
                                                                className="px-2 py-0.5 rounded font-black text-white"
                                                                style={{ backgroundColor: m.color }}
                                                                title={isAr ? 'إجمالي المداومين اليوم' : 'Total unique staff today'}
                                                            >
                                                                {m.totalUnique}
                                                            </span>
                                                            <span
                                                                className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-bold"
                                                                title={isAr ? 'صباح (8ص–4م)' : 'Morning (08–16)'}
                                                            >
                                                                {m.morningCount}
                                                            </span>
                                                            <span
                                                                className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 font-bold"
                                                                title={isAr ? 'مساء (4م–12ص)' : 'Evening (16–24)'}
                                                            >
                                                                {m.eveningCount}
                                                            </span>
                                                            <span
                                                                className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-bold"
                                                                title={isAr ? 'ليل (12ص–8ص)' : 'Night (00–08)'}
                                                            >
                                                                {m.nightCount}
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <div className="h-1.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
                                                        <div
                                                            className="h-full rounded-full transition-all"
                                                            style={{ width: `${pct}%`, backgroundColor: m.color }}
                                                        />
                                                    </div>
                                                    {m.staffNames.length > 0 && (
                                                        <div className="text-[10px] text-slate-600 leading-relaxed flex items-center justify-between gap-2">
                                                            <span className="truncate">{m.staffNames.join('، ')}</span>
                                                            <span className="text-[10px] font-black text-indigo-700 shrink-0">
                                                                {isAr ? 'التفاصيل والحلول' : 'Details'}
                                                            </span>
                                                        </div>
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            <div className="pt-2 border-t border-slate-100">
                                <h4 className="text-xs font-black text-slate-900 mb-2">
                                    {isAr
                                        ? `إجازة أسبوعية (OFF) اليوم (${activeDayReport.offStaff.length})`
                                        : `Weekly OFF Today (${activeDayReport.offStaff.length})`}
                                </h4>
                                {activeDayReport.offStaff.length === 0 ? (
                                    <p className="text-xs text-slate-400">
                                        {isAr ? 'لا يوجد موظفون في يوم أوف' : 'No staff on Rotating OFF'}
                                    </p>
                                ) : (
                                    <ul className="space-y-1 text-xs">
                                        {activeDayReport.offStaff.map(o => (
                                            <li
                                                key={o.staffKey}
                                                className="flex items-center justify-between text-teal-800 font-semibold"
                                            >
                                                <span>{o.name}</span>
                                                <span className="text-[11px] text-slate-500">
                                                    {o.groupTitle ? o.groupTitle.split('(')[0].trim() : 'OFF'}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ======================== SCOPE 2: WEEK (7x24) ======================== */}
            {scope === 'week' && activeWeek && (
                <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                            {weeks.map((wk, idx) => (
                                <button
                                    key={wk.label}
                                    type="button"
                                    onClick={() => setSelectedWeekIndex(idx)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                                        selectedWeekIndex === idx
                                            ? 'bg-slate-900 text-white'
                                            : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                                    }`}
                                >
                                    {wk.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Weekly Bar Comparison with Gradients */}
                    <div className="border border-slate-200 rounded-xl p-5 bg-white">
                        <div className="flex items-center justify-between mb-3">
                            <h3 className="text-sm font-black text-slate-900">
                                {isAr ? 'مقارنة التغطية اليومية خلال الأسبوع' : 'Daily Coverage Range Across Week'}
                            </h3>
                            <span className="text-[11px] text-slate-500 font-semibold">
                                {isAr ? 'الأدنى / المتوسط / الذروة لكل يوم' : 'Min / Avg / Peak per day'}
                            </span>
                        </div>
                        <div className="h-[260px] w-full" dir="ltr">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={weekChartData} margin={{ top: 10, right: 16, left: -12, bottom: 4 }}>
                                    <defs>
                                        <linearGradient id="wkMinGrad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="0%" stopColor="#f43f5e" stopOpacity={0.95} />
                                            <stop offset="100%" stopColor="#e11d48" stopOpacity={0.75} />
                                        </linearGradient>
                                        <linearGradient id="wkAvgGrad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="0%" stopColor="#0ea5e9" stopOpacity={0.95} />
                                            <stop offset="100%" stopColor="#0284c7" stopOpacity={0.75} />
                                        </linearGradient>
                                        <linearGradient id="wkMaxGrad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="0%" stopColor="#6366f1" stopOpacity={0.95} />
                                            <stop offset="100%" stopColor="#4f46e5" stopOpacity={0.75} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                                    <XAxis dataKey="dayName" tick={{ fontSize: 11, fill: '#475569', fontWeight: 700 }} />
                                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569', fontWeight: 700 }} />
                                    <Tooltip cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }} />
                                    <Legend wrapperStyle={{ fontSize: '11px', fontWeight: 700 }} />
                                    <Bar
                                        dataKey="minStaff"
                                        name={isAr ? 'أدنى ساعة' : 'Min/hr'}
                                        fill="url(#wkMinGrad)"
                                        radius={[5, 5, 0, 0]}
                                    />
                                    <Bar
                                        dataKey="avgStaff"
                                        name={isAr ? 'المتوسط' : 'Avg/hr'}
                                        fill="url(#wkAvgGrad)"
                                        radius={[5, 5, 0, 0]}
                                    />
                                    <Bar
                                        dataKey="maxStaff"
                                        name={isAr ? 'الذروة' : 'Peak/hr'}
                                        fill="url(#wkMaxGrad)"
                                        radius={[5, 5, 0, 0]}
                                    />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </div>

                    {/* 7x24 Heatmap Matrix */}
                    <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
                            <div>
                                <h3 className="text-sm font-black text-slate-900">
                                    {isAr ? 'خريطة التغطية الحرارية الأسبوعية (يوم × ساعة)' : 'Weekly 7×24 Coverage Heatmap'}
                                </h3>
                                <p className="text-[11px] text-slate-500">
                                    {isAr
                                        ? 'اضغط على أي خلية للانتقال إلى تحليل ذلك اليوم وتفاصيل تلك الساعة'
                                        : 'Click any cell to inspect that exact day and hour'}
                                </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-600">
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="w-3 h-3 rounded-xs bg-rose-200 border border-rose-400"></span>
                                    {isAr ? 'نقص' : 'Shortage'}
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="w-3 h-3 rounded-xs bg-amber-100 border border-amber-300"></span>
                                    {isAr ? 'حد أدنى' : 'Tight'}
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="w-3 h-3 rounded-xs bg-emerald-100 border border-emerald-300"></span>
                                    {isAr ? 'مغطى' : 'Covered'}
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="w-3 h-3 rounded-xs bg-indigo-200 border border-indigo-400"></span>
                                    {isAr ? 'ذروة تداخل' : 'Peak'}
                                </span>
                            </div>
                        </div>

                        <div className="overflow-x-auto p-2">
                            <table className="w-full text-[11px] border-separate border-spacing-1">
                                <thead>
                                    <tr>
                                        <th className="px-3 py-2 text-start font-black text-slate-700 min-w-[130px]">
                                            {isAr ? 'اليوم' : 'Day'}
                                        </th>
                                        {Array.from({ length: 24 }, (_, h) => (
                                            <th key={h} className="px-1 py-2 text-center font-mono tabular-nums text-slate-500 min-w-[28px]">
                                                {String(h).padStart(2, '0')}
                                            </th>
                                        ))}
                                        <th className="px-2.5 py-2 text-center font-black text-slate-700 min-w-[60px]">
                                            {isAr ? 'النقص' : 'Gaps'}
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {activeWeek.days.map(rep => (
                                        <tr key={rep.date}>
                                            <td className="px-3 py-1 font-bold text-slate-900 whitespace-nowrap">
                                                <button
                                                    type="button"
                                                    onClick={() => jumpToDayAndHour(rep.date)}
                                                    className="text-start hover:text-indigo-700 cursor-pointer"
                                                >
                                                    <div>{isAr ? DAY_NAMES_AR[rep.dayOfWeek] : DAY_NAMES_EN[rep.dayOfWeek]}</div>
                                                    <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                                                        {rep.date}
                                                    </div>
                                                </button>
                                            </td>
                                            {rep.hourly.map(pt => {
                                                const cls =
                                                    pt.deficit > 0
                                                        ? 'bg-rose-100 text-rose-900 font-black border border-rose-200'
                                                        : pt.status === 'tight'
                                                            ? 'bg-amber-50 text-amber-800 font-bold border border-amber-200'
                                                            : pt.status === 'peak'
                                                                ? 'bg-indigo-100 text-indigo-900 font-black border border-indigo-200'
                                                                : 'bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200';
                                                return (
                                                    <td key={pt.hour} className="p-0 text-center">
                                                        <button
                                                            type="button"
                                                            onClick={() => jumpToDayAndHour(rep.date, pt.hour)}
                                                            className={`w-full py-1.5 rounded-md font-mono tabular-nums hover:ring-2 hover:ring-slate-900 cursor-pointer ${cls}`}
                                                            title={`${rep.date} ${pt.hourLabel}: ${pt.totalCount}/${pt.target}`}
                                                        >
                                                            {pt.totalCount}
                                                        </button>
                                                    </td>
                                                );
                                            })}
                                            <td className="px-2 py-1 text-center font-mono tabular-nums">
                                                {rep.shortageHoursCount > 0 ? (
                                                    <span className="text-rose-700 font-black">
                                                        {rep.shortageHoursCount}h
                                                    </span>
                                                ) : (
                                                    <span className="text-emerald-700 font-bold">0</span>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Weekly Modality Staffing Summary */}
                    {weekModalitySummary.length > 0 && (
                        <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h3 className="text-sm font-black text-slate-900">
                                        {isAr
                                            ? 'ملخص توزيع الموظفين حسب الأجهزة خلال الأسبوع'
                                            : 'Weekly Staffing Summary by Modality'}
                                    </h3>
                                    <p className="text-[11px] text-slate-500">
                                        {isAr
                                            ? 'يوضح عدد الموظفين في الأشعة العادية، المقطعية، الرنين، السونار وغيرها يومياً وحسب الوردية'
                                            : 'Average and peak daily staff assigned to X-Ray, CT, MRI, USG, and other units'}
                                    </p>
                                </div>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-xs">
                                    <thead className="bg-slate-100 text-slate-700 font-black">
                                        <tr>
                                            <th className="px-4 py-2.5 text-start">{isAr ? 'الجهاز / الوحدة' : 'Modality / Unit'}</th>
                                            <th className="px-3 py-2.5 text-center">{isAr ? 'متوسط / يوم' : 'Avg / Day'}</th>
                                            <th className="px-3 py-2.5 text-center">{isAr ? 'أعلى يوم' : 'Peak / Day'}</th>
                                            <th className="px-3 py-2.5 text-center">{isAr ? 'صباح (متوسط)' : 'Morning Avg'}</th>
                                            <th className="px-3 py-2.5 text-center">{isAr ? 'مساء (متوسط)' : 'Evening Avg'}</th>
                                            <th className="px-3 py-2.5 text-center">{isAr ? 'ليل (متوسط)' : 'Night Avg'}</th>
                                            <th className="px-3 py-2.5 text-center">{isAr ? 'أيام مغطاة' : 'Covered Days'}</th>
                                            <th className="px-3 py-2.5 text-center">{isAr ? 'أيام بدون تغطية' : 'Uncovered Days'}</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {weekModalitySummary.map(m => (
                                            <tr
                                                key={m.key}
                                                onClick={() => setActiveModalityKey(m.key)}
                                                className="hover:bg-indigo-50/60 cursor-pointer transition-colors"
                                                title={isAr ? 'اضغط لعرض التفاصيل والعجز والحلول' : 'Click for details, deficits & solutions'}
                                            >
                                                <td className="px-4 py-2.5">
                                                    <div className="flex items-center gap-2">
                                                        <span
                                                            className="w-6 h-6 rounded-md flex items-center justify-center text-white text-[11px] shrink-0"
                                                            style={{ backgroundColor: m.color }}
                                                        >
                                                            <i className={`fas ${m.icon}`}></i>
                                                        </span>
                                                        <div>
                                                            <div className="font-black text-slate-900 flex items-center gap-1.5">
                                                                <span>{isAr ? m.labelAr : m.labelEn}</span>
                                                                <i className={`fas fa-chevron-${isAr ? 'left' : 'right'} text-[9px] text-indigo-500`}></i>
                                                            </div>
                                                            <div className="text-[10px] text-slate-400">{m.rawUnits.join(' · ')}</div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-3 py-2.5 text-center font-mono tabular-nums font-black text-slate-900">{m.avgPerDay}</td>
                                                <td className="px-3 py-2.5 text-center font-mono tabular-nums font-bold text-sky-700">{m.maxPerDay}</td>
                                                <td className="px-3 py-2.5 text-center font-mono tabular-nums text-amber-800">{m.avgMorning}</td>
                                                <td className="px-3 py-2.5 text-center font-mono tabular-nums text-sky-800">{m.avgEvening}</td>
                                                <td className="px-3 py-2.5 text-center font-mono tabular-nums text-indigo-800">{m.avgNight}</td>
                                                <td className="px-3 py-2.5 text-center font-mono tabular-nums font-bold text-emerald-700">{m.coveredDays}/{activeWeek.days.length}</td>
                                                <td className="px-3 py-2.5 text-center font-mono tabular-nums font-bold">
                                                    {m.zeroDays > 0 ? (
                                                        <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800">{m.zeroDays}</span>
                                                    ) : (
                                                        <span className="text-emerald-700">0</span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* ======================== SCOPE 3: FULL MONTH ======================== */}
            {scope === 'month' && (
                <div className="space-y-6">
                    {/* Monthly Trend Chart */}
                    <div className="border border-slate-200 rounded-xl p-5 bg-white">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                            <div>
                                <h3 className="text-sm font-black text-slate-900">
                                    {isAr
                                        ? `مؤشر التغطية اليومي على مدار الشهر (${activeCategoryMeta ? activeCategoryMeta.ar : 'كل الفئات'})`
                                        : `Monthly Coverage Trend (${activeCategoryMeta ? activeCategoryMeta.en : 'All Roles'})`}
                                </h3>
                                <p className="text-[11px] text-slate-500">
                                    {isAr
                                        ? 'يوضح الذروة والمتوسط وأدنى ساعة تغطية لكل يوم — النقاط الحمراء تشير لأيام العجز'
                                        : 'Peak, Hourly Avg, and Min Hourly curve — crimson nodes mark days with shortages'}
                                </p>
                            </div>
                        </div>

                        <div className="h-[310px] w-full" dir="ltr">
                            <ResponsiveContainer width="100%" height="100%">
                                <ComposedChart
                                    data={monthChartData}
                                    margin={{ top: 10, right: 16, left: -12, bottom: 4 }}
                                    onClick={(state: any) => {
                                        if (state && typeof state.activeTooltipIndex === 'number') {
                                            const row = monthChartData[state.activeTooltipIndex];
                                            if (row) jumpToDayAndHour(row.date);
                                        }
                                    }}
                                >
                                    <defs>
                                        <linearGradient id="monthPeakGrad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor={primaryAccentColor} stopOpacity={0.28} />
                                            <stop offset="95%" stopColor={primaryAccentColor} stopOpacity={0.02} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                                    <XAxis
                                        dataKey="shortDate"
                                        tick={{ fontSize: 11, fill: '#475569', fontWeight: 700 }}
                                    />
                                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569', fontWeight: 700 }} />
                                    <Tooltip
                                        content={({ active, payload }) => {
                                            if (!active || !payload || !payload[0]) return null;
                                            const d = payload[0].payload;
                                            return (
                                                <div className="bg-slate-900/95 text-white rounded-xl p-3 shadow-xl text-xs space-y-1 border border-slate-700" dir={dir}>
                                                    <div className="font-black border-b border-slate-700 pb-1 tabular-nums flex items-center justify-between gap-2">
                                                        <span>{d.date} · {d.dayName}</span>
                                                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/15 text-amber-200">{d.modeLabel}</span>
                                                    </div>
                                                    <div className="tabular-nums">
                                                        {isAr ? 'أدنى ساعة:' : 'Min/hr:'} <strong>{d.minStaff}</strong> ·{' '}
                                                        {isAr ? 'المتوسط:' : 'Avg:'} <strong>{d.avgStaff}</strong> ·{' '}
                                                        {isAr ? 'الذروة:' : 'Peak:'} <strong>{d.maxStaff}</strong>
                                                    </div>
                                                    <div className="text-[11px] text-slate-300 tabular-nums">
                                                        {isAr ? 'أوف:' : 'OFF:'} {d.offCount} ·{' '}
                                                        <span className={d.shortageHours > 0 ? 'text-rose-300 font-bold' : 'text-emerald-300'}>
                                                            {isAr ? 'ساعات النقص:' : 'Shortage hrs:'} {d.shortageHours}h
                                                        </span>
                                                    </div>
                                                </div>
                                            );
                                        }}
                                    />
                                    <Legend wrapperStyle={{ fontSize: '11px', fontWeight: 700 }} />
                                    {activeTargetObj && (
                                        <ReferenceLine
                                            y={Math.min(activeTargetObj.morning, activeTargetObj.evening)}
                                            stroke="#dc2626"
                                            strokeDasharray="4 4"
                                        />
                                    )}
                                    <Area
                                        type="monotone"
                                        dataKey="maxStaff"
                                        name={isAr ? 'الذروة' : 'Peak'}
                                        fill="url(#monthPeakGrad)"
                                        stroke={primaryAccentColor}
                                        strokeWidth={2}
                                    />
                                    <Line
                                        type="monotone"
                                        dataKey="avgStaff"
                                        name={isAr ? 'متوسط الساعة' : 'Hourly Avg'}
                                        stroke="#0284c7"
                                        strokeWidth={2}
                                        dot={false}
                                    />
                                    <Line
                                        type="monotone"
                                        dataKey="minStaff"
                                        name={isAr ? 'أدنى تغطية بالساعة' : 'Min Hourly'}
                                        stroke="#e11d48"
                                        strokeWidth={2.5}
                                        dot={(props: any) => {
                                            const { cx, cy, payload } = props;
                                            if (cx == null || cy == null) return <g key={props.index} />;
                                            return (
                                                <circle
                                                    key={props.index}
                                                    cx={cx}
                                                    cy={cy}
                                                    r={payload.hasShortage ? 4.5 : 2.5}
                                                    fill={payload.hasShortage ? '#dc2626' : '#10b981'}
                                                    stroke="#ffffff"
                                                    strokeWidth={1.2}
                                                />
                                            );
                                        }}
                                    />
                                </ComposedChart>
                            </ResponsiveContainer>
                        </div>
                    </div>

                    {/* Monthly Modality Staffing Breakdown */}
                    {monthModalitySummary.length > 0 && (
                        <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h3 className="text-sm font-black text-slate-900">
                                        {isAr
                                            ? 'توزيع القوى العاملة حسب الأجهزة والوحدات (الأشعة العادية، المقطعية، الرنين، ...)'
                                            : 'Monthly Workforce Distribution by Radiology Modality'}
                                    </h3>
                                    <p className="text-[11px] text-slate-500">
                                        {isAr
                                            ? 'ملخص شامل لكامل فترة الجدول: متوسط وذروة العاملين لكل جهاز وتوزيعهم على الصباح والمساء والليل'
                                            : 'Full-month summary showing daily averages, peaks, shift splits, and uncovered days per modality'}
                                    </p>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2.5 p-3 border-b border-slate-100">
                                {monthModalitySummary.map(m => (
                                    <button
                                        key={m.key}
                                        type="button"
                                        onClick={() => setActiveModalityKey(m.key)}
                                        className="text-start rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-slate-400 hover:shadow-xs transition-all cursor-pointer p-3 flex flex-col gap-1 group"
                                    >
                                        <div className="flex items-center gap-2">
                                            <span
                                                className="w-6 h-6 rounded-md flex items-center justify-center text-white text-[10px] shrink-0"
                                                style={{ backgroundColor: m.color }}
                                            >
                                                <i className={`fas ${m.icon}`}></i>
                                            </span>
                                            <span className="text-[11px] font-black text-slate-800 truncate flex-1">
                                                {isAr ? m.labelAr : m.labelEn}
                                            </span>
                                            <i className={`fas fa-chevron-${isAr ? 'left' : 'right'} text-[9px] text-slate-400 group-hover:text-indigo-600`}></i>
                                        </div>
                                        <div className="flex items-baseline justify-between mt-1">
                                            <span className="text-xl font-black font-mono tabular-nums" style={{ color: m.color }}>
                                                {m.avgPerDay}
                                            </span>
                                            <span className="text-[10px] font-bold text-slate-500">
                                                {isAr ? 'متوسط / يوم' : 'avg/day'}
                                            </span>
                                        </div>
                                        <div className="text-[10px] text-slate-500 font-semibold flex items-center justify-between">
                                            <span>{isAr ? `أعلى: ${m.maxPerDay}` : `Peak: ${m.maxPerDay}`}</span>
                                            <span className={m.zeroDays > 0 ? 'text-rose-600 font-black' : 'text-emerald-600'}>
                                                {m.zeroDays > 0
                                                    ? isAr ? `بدون: ${m.zeroDays}ي` : `0d: ${m.zeroDays}`
                                                    : isAr ? 'مغطى' : 'Covered'}
                                            </span>
                                        </div>
                                    </button>
                                ))}
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-xs">
                                    <thead className="bg-slate-100 text-slate-700 font-black">
                                        <tr>
                                            <th className="px-4 py-2.5 text-start">{isAr ? 'الجهاز / الوحدة' : 'Modality / Unit'}</th>
                                            <th className="px-3 py-2.5 text-center">{isAr ? 'إجمالي المناوبات (شخص-يوم)' : 'Total Staff-Days'}</th>
                                            <th className="px-3 py-2.5 text-center">{isAr ? 'متوسط / يوم' : 'Avg / Day'}</th>
                                            <th className="px-3 py-2.5 text-center">{isAr ? 'أعلى يوم' : 'Peak / Day'}</th>
                                            <th className="px-3 py-2.5 text-center">{isAr ? 'صباح (متوسط)' : 'Morning Avg'}</th>
                                            <th className="px-3 py-2.5 text-center">{isAr ? 'مساء (متوسط)' : 'Evening Avg'}</th>
                                            <th className="px-3 py-2.5 text-center">{isAr ? 'ليل (متوسط)' : 'Night Avg'}</th>
                                            <th className="px-3 py-2.5 text-center">{isAr ? 'أيام مغطاة' : 'Covered'}</th>
                                            <th className="px-3 py-2.5 text-center">{isAr ? 'أيام صفرية' : 'Zero Days'}</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {monthModalitySummary.map(m => (
                                            <tr
                                                key={m.key}
                                                onClick={() => setActiveModalityKey(m.key)}
                                                className="hover:bg-indigo-50/60 cursor-pointer transition-colors"
                                                title={isAr ? 'اضغط لعرض التفاصيل والعجز والحلول' : 'Click for details, deficits & solutions'}
                                            >
                                                <td className="px-4 py-2.5">
                                                    <div className="font-black text-slate-900 flex items-center gap-2">
                                                        <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: m.color }}></span>
                                                        <span>{isAr ? m.labelAr : m.labelEn}</span>
                                                        <i className={`fas fa-chevron-${isAr ? 'left' : 'right'} text-[9px] text-indigo-500`}></i>
                                                    </div>
                                                    <div className="text-[10px] text-slate-400">{m.rawUnits.join(' · ')}</div>
                                                </td>
                                                <td className="px-3 py-2.5 text-center font-mono tabular-nums font-bold text-slate-700">{m.totalStaffDays}</td>
                                                <td className="px-3 py-2.5 text-center font-mono tabular-nums font-black text-slate-900">{m.avgPerDay}</td>
                                                <td className="px-3 py-2.5 text-center font-mono tabular-nums font-bold text-sky-700">{m.maxPerDay}</td>
                                                <td className="px-3 py-2.5 text-center font-mono tabular-nums text-amber-800">{m.avgMorning}</td>
                                                <td className="px-3 py-2.5 text-center font-mono tabular-nums text-sky-800">{m.avgEvening}</td>
                                                <td className="px-3 py-2.5 text-center font-mono tabular-nums text-indigo-800">{m.avgNight}</td>
                                                <td className="px-3 py-2.5 text-center font-mono tabular-nums font-bold text-emerald-700">{m.coveredDays}/{reports.length}</td>
                                                <td className="px-3 py-2.5 text-center font-mono tabular-nums font-bold">
                                                    {m.zeroDays > 0 ? (
                                                        <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800">{m.zeroDays}</span>
                                                    ) : (
                                                        <span className="text-emerald-700">0</span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* Month Shortage & Daily Breakdown Table */}
                    <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
                            <div>
                                <h3 className="text-sm font-black text-slate-900">
                                    {analysisPeriod === 'ramadan'
                                        ? (isAr ? 'تقرير شهر رمضان اليومي وساعات النقص' : 'Ramadan Day-by-Day Gap Report')
                                        : analysisPeriod === 'exceptions'
                                        ? (isAr ? 'تقرير أيام الاستثناءات والأعياد وساعات النقص' : 'Exceptions & Holidays Day-by-Day Report')
                                        : (isAr ? 'تقرير الشهر اليومي وساعات النقص' : 'Monthly Day-by-Day Gap Report')}
                                </h3>
                                <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] font-bold">
                                    {dayModeCounts.normal > 0 && (
                                        <span className="px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-700">
                                            {isAr ? `عادي: ${dayModeCounts.normal}` : `Regular: ${dayModeCounts.normal}`}
                                        </span>
                                    )}
                                    {dayModeCounts.ramadan > 0 && (
                                        <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800">
                                            {isAr ? `رمضان: ${dayModeCounts.ramadan}` : `Ramadan: ${dayModeCounts.ramadan}`}
                                        </span>
                                    )}
                                    {dayModeCounts.exception > 0 && (
                                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                                            {isAr ? `استثناء: ${dayModeCounts.exception}` : `Exception: ${dayModeCounts.exception}`}
                                        </span>
                                    )}
                                    {dayModeCounts.holiday > 0 && (
                                        <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800">
                                            {isAr ? `أعياد: ${dayModeCounts.holiday}` : `Holiday: ${dayModeCounts.holiday}`}
                                        </span>
                                    )}
                                    {dayModeCounts.friday > 0 && (
                                        <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-800">
                                            {isAr ? `جمعة: ${dayModeCounts.friday}` : `Friday: ${dayModeCounts.friday}`}
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
                                <button
                                    type="button"
                                    onClick={() => setMonthTableFilter('all')}
                                    className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer ${
                                        monthTableFilter === 'all' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                                    }`}
                                >
                                    {isAr ? `الكل (${reports.length})` : `All (${reports.length})`}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setMonthTableFilter('shortage')}
                                    className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer ${
                                        monthTableFilter === 'shortage' ? 'bg-rose-700 text-white' : 'text-rose-700 hover:bg-rose-50'
                                    }`}
                                >
                                    {isAr
                                        ? `النقص (${monthStats.shortageDaysCount})`
                                        : `Shortage (${monthStats.shortageDaysCount})`}
                                </button>
                                {dayModeCounts.ramadan > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setMonthTableFilter('ramadan')}
                                        className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer ${
                                            monthTableFilter === 'ramadan' ? 'bg-indigo-700 text-white' : 'text-indigo-700 hover:bg-indigo-50'
                                        }`}
                                    >
                                        {isAr ? `رمضان (${dayModeCounts.ramadan})` : `Ramadan (${dayModeCounts.ramadan})`}
                                    </button>
                                )}
                                {dayModeCounts.exception > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setMonthTableFilter('exception')}
                                        className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer ${
                                            monthTableFilter === 'exception' ? 'bg-amber-600 text-white' : 'text-amber-800 hover:bg-amber-50'
                                        }`}
                                    >
                                        {isAr ? `الاستثناءات (${dayModeCounts.exception})` : `Exceptions (${dayModeCounts.exception})`}
                                    </button>
                                )}
                                {dayModeCounts.holiday > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setMonthTableFilter('holiday')}
                                        className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer ${
                                            monthTableFilter === 'holiday' ? 'bg-rose-600 text-white' : 'text-rose-700 hover:bg-rose-50'
                                        }`}
                                    >
                                        {isAr ? `الأعياد (${dayModeCounts.holiday})` : `Holidays (${dayModeCounts.holiday})`}
                                    </button>
                                )}
                                {dayModeCounts.friday > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setMonthTableFilter('friday')}
                                        className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer ${
                                            monthTableFilter === 'friday' ? 'bg-teal-700 text-white' : 'text-teal-700 hover:bg-teal-50'
                                        }`}
                                    >
                                        {isAr ? `الجمعة (${dayModeCounts.friday})` : `Friday (${dayModeCounts.friday})`}
                                    </button>
                                )}
                            </div>
                        </div>

                        {visibleMonthRows.length === 0 ? (
                            <div className="p-8 text-center text-xs font-semibold text-emerald-700">
                                {isAr
                                    ? 'ممتاز — لا توجد أي أيام بها عجز في التغطية خلال هذا الشهر لهذه الفئة.'
                                    : 'No shortage days found in this month for this category.'}
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-xs">
                                    <thead>
                                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-[11px]">
                                            <th className="px-4 py-2.5 text-start font-black">
                                                {isAr ? 'التاريخ واليوم' : 'Date & Day'}
                                            </th>
                                            <th className="px-3 py-2.5 text-start font-bold">
                                                {isAr ? 'النوع' : 'Mode'}
                                            </th>
                                            <th className="px-3 py-2.5 text-center font-bold">
                                                {isAr ? 'نشط / أوف' : 'Active / OFF'}
                                            </th>
                                            <th className="px-3 py-2.5 text-center font-bold">
                                                {isAr ? 'أدنى – أعلى / ساعة' : 'Min – Max / hr'}
                                            </th>
                                            <th className="px-3 py-2.5 text-start font-bold">
                                                {isAr ? 'أوقات النقص بالتحديد' : 'Exact Shortage Windows'}
                                            </th>
                                            <th className="px-4 py-2.5 text-end font-bold">
                                                {isAr ? 'معاينة' : 'Inspect'}
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {visibleMonthRows.map(rep => (
                                            <tr key={rep.date} className="hover:bg-slate-50">
                                                <td className="px-4 py-2.5 whitespace-nowrap">
                                                    <span className="font-mono tabular-nums font-bold text-slate-900">
                                                        {rep.date}
                                                    </span>
                                                    <span className="text-slate-500 ms-2 font-semibold">
                                                        {isAr ? DAY_NAMES_AR[rep.dayOfWeek] : DAY_NAMES_EN[rep.dayOfWeek]}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold whitespace-nowrap ${dayModeBadgeClass(rep.dayMode)}`}>
                                                        {dayModeLabel(rep)}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-2.5 text-center font-mono tabular-nums font-bold text-slate-800">
                                                    {rep.uniqueActiveCount}
                                                    {rep.offStaff.length > 0 && (
                                                        <span className="text-teal-700 ms-1">
                                                            / {rep.offStaff.length} OFF
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2.5 text-center font-mono tabular-nums font-bold">
                                                    <span className={rep.shortageHoursCount > 0 ? 'text-rose-700' : 'text-slate-800'}>
                                                        {rep.minStaffCount}
                                                    </span>
                                                    {' – '}
                                                    <span className="text-indigo-700">{rep.maxStaffCount}</span>
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    {rep.shortageWindows.length === 0 ? (
                                                        <span className="text-emerald-700 font-bold">
                                                            {isAr ? 'مغطى بالكامل' : 'Fully covered'}
                                                        </span>
                                                    ) : (
                                                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-rose-700 font-mono tabular-nums font-bold">
                                                            {rep.shortageWindows.map((w, idx) => (
                                                                <button
                                                                    key={idx}
                                                                    type="button"
                                                                    onClick={() => jumpToDayAndHour(rep.date, w.startHour)}
                                                                    className="hover:underline cursor-pointer"
                                                                >
                                                                    {w.label} (-{w.maxDeficit})
                                                                </button>
                                                            ))}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5 text-end">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            jumpToDayAndHour(
                                                                rep.date,
                                                                rep.shortageWindows[0]?.startHour ?? 9
                                                            )
                                                        }
                                                        className="text-xs font-bold text-indigo-700 hover:underline cursor-pointer whitespace-nowrap"
                                                    >
                                                        {isAr ? 'عرض 24 ساعة' : 'View 24h'}
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Print Options Modal */}
            {showPrintModal && (
                <div
                    className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4 print:hidden"
                    dir={dir}
                    onClick={() => setShowPrintModal(false)}
                >
                    <div
                        className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center">
                                    <i className="fas fa-chart-column text-sm"></i>
                                </div>
                                <div>
                                    <h3 className="text-sm font-black">
                                        {isAr ? 'طباعة تقرير التغطية والعجز' : 'Print Coverage & Deficit Report'}
                                    </h3>
                                    <p className="text-[11px] text-slate-300 tabular-nums">
                                        {effectiveBounds.start} → {effectiveBounds.end} ({reports.length} {isAr ? 'يوم' : 'days'})
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowPrintModal(false)}
                                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
                            >
                                <i className="fas fa-times"></i>
                            </button>
                        </div>

                        <div className="p-5 space-y-4">
                            {/* Scope Selection */}
                            <div>
                                <div className="text-xs font-black text-slate-800 mb-2">
                                    {isAr ? 'اختر نطاق التقرير:' : 'Select report scope:'}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                    {(
                                        [
                                            {
                                                id: 'day' as ScopeMode,
                                                icon: 'fa-calendar-day',
                                                titleAr: 'يوم واحد (24س)',
                                                titleEn: 'Single Day (24h)',
                                                subAr: 'مخطط الساعات + قائمة المناوبين والأوف',
                                                subEn: 'Hourly bars + active & OFF lists',
                                            },
                                            {
                                                id: 'week' as ScopeMode,
                                                icon: 'fa-calendar-week',
                                                titleAr: 'أسبوع (7×24)',
                                                titleEn: 'Week (7×24)',
                                                subAr: 'خريطة حرارية أسبوعية + ملخص العجز',
                                                subEn: '7×24 heatmap + shortage breakdown',
                                            },
                                            {
                                                id: 'month' as ScopeMode,
                                                icon: 'fa-calendar',
                                                titleAr: 'الشهر كامل',
                                                titleEn: 'Full Month',
                                                subAr: 'من أول يوم لآخر يوم في الجدول',
                                                subEn: 'First day to last day of schedule',
                                            },
                                        ]
                                    ).map(item => {
                                        const active = printScope === item.id;
                                        return (
                                            <button
                                                key={item.id}
                                                type="button"
                                                onClick={() => setPrintScope(item.id)}
                                                className={`p-3 rounded-xl border-2 text-start transition-all cursor-pointer ${
                                                    active
                                                        ? 'border-indigo-600 bg-indigo-50/70'
                                                        : 'border-slate-200 hover:border-slate-300 bg-white'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between mb-1">
                                                    <i className={`fas ${item.icon} text-xs ${active ? 'text-indigo-600' : 'text-slate-400'}`}></i>
                                                    <i className={`fas fa-check-circle text-xs ${active ? 'text-indigo-600' : 'text-slate-200'}`}></i>
                                                </div>
                                                <div className="text-xs font-black text-slate-900">
                                                    {isAr ? item.titleAr : item.titleEn}
                                                </div>
                                                <div className="text-[10px] text-slate-500 mt-0.5 leading-snug">
                                                    {isAr ? item.subAr : item.subEn}
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Specific Date / Week / Month Range */}
                            {printScope === 'day' && (
                                <div>
                                    <label className="block text-xs font-black text-slate-700 mb-1.5">
                                        {isAr ? 'اختر اليوم المطلوب طباعته:' : 'Choose date to print:'}
                                    </label>
                                    <select
                                        value={printDate}
                                        onChange={e => setPrintDate(e.target.value)}
                                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-200 tabular-nums"
                                    >
                                        {reports.map(r => (
                                            <option key={r.date} value={r.date}>
                                                {r.date} — {isAr ? DAY_NAMES_AR[r.dayOfWeek] : DAY_NAMES_EN[r.dayOfWeek]}
                                                {r.shortageHoursCount > 0
                                                    ? (isAr ? ` (عجز ${r.shortageHoursCount} س)` : ` (${r.shortageHoursCount}h gap)`)
                                                    : (isAr ? ' (مكتمل)' : ' (Full)')}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            {printScope === 'week' && (
                                <div>
                                    <label className="block text-xs font-black text-slate-700 mb-1.5">
                                        {isAr ? 'اختر الأسبوع المطلوب طباعته:' : 'Choose week to print:'}
                                    </label>
                                    <select
                                        value={printWeekIdx}
                                        onChange={e => setPrintWeekIdx(Number(e.target.value))}
                                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-200"
                                    >
                                        {weeks.map((wk, idx) => (
                                            <option key={idx} value={idx}>
                                                {wk.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            {printScope === 'month' && (
                                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="font-black text-slate-700">
                                            {isAr ? 'الفترة المغطاة في التقرير:' : 'Covered date range:'}
                                        </span>
                                        <span className="font-mono font-black text-indigo-700 tabular-nums">
                                            {effectiveBounds.start} → {effectiveBounds.end} ({reports.length} {isAr ? 'يوم' : 'days'})
                                        </span>
                                    </div>
                                    <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer select-none">
                                        <input
                                            type="checkbox"
                                            checked={printIncludeHeatmap}
                                            onChange={e => setPrintIncludeHeatmap(e.target.checked)}
                                            className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                                        />
                                        <span>
                                            {isAr
                                                ? 'تضمين خريطة الشهر الحرارية (كل أيام الشهر × 24 ساعة)'
                                                : 'Include full-month 24-hour heatmap'}
                                        </span>
                                    </label>
                                    <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-700 pt-0.5">
                                        <span className="text-slate-500">{isAr ? 'جدول الأيام:' : 'Daily table:'}</span>
                                        <select
                                            value={printMonthFilter}
                                            onChange={e => setPrintMonthFilter(e.target.value as MonthTableFilter)}
                                            className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-200"
                                        >
                                            <option value="all">{isAr ? 'كل الأيام' : 'All days'}</option>
                                            <option value="shortage">{isAr ? 'أيام العجز فقط' : 'Shortage days only'}</option>
                                            <option value="ramadan">{isAr ? 'أيام رمضان فقط' : 'Ramadan days only'}</option>
                                            <option value="exception">{isAr ? 'الأيام الاستثنائية فقط' : 'Exception days only'}</option>
                                            <option value="holiday">{isAr ? 'الأعياد والعطلات فقط' : 'Holiday days only'}</option>
                                            <option value="friday">{isAr ? 'أيام الجمعة فقط' : 'Friday days only'}</option>
                                        </select>
                                    </div>
                                </div>
                            )}

                            {/* Staff Category Selector */}
                            <div className="pt-2 border-t border-slate-100">
                                <label className="block text-xs font-black text-slate-700 mb-1.5">
                                    {isAr ? 'الفئة الوظيفية للتقرير:' : 'Staff category:'}
                                </label>
                                <select
                                    value={printCategory}
                                    onChange={e => setPrintCategory(e.target.value as CategoryFilterKey)}
                                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-200"
                                >
                                    <option value="all">{isAr ? 'جميع التخصصات والفئات (تقرير شامل)' : 'All Staff Categories (Combined)'}</option>
                                    {visibleCategories.map(cat => (
                                        <option key={cat.key} value={cat.key}>
                                            {isAr ? cat.ar : cat.en}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setShowPrintModal(false)}
                                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200 transition-colors cursor-pointer"
                            >
                                {isAr ? 'إلغاء' : 'Cancel'}
                            </button>
                            <button
                                type="button"
                                onClick={handleExecuteCoveragePrint}
                                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-black bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-all cursor-pointer"
                            >
                                <i className="fas fa-print"></i>
                                {isAr ? 'طباعة التقرير الآن' : 'Print Report Now'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Interactive Modality Deep-Dive Modal */}
            {activeModalityKey && (
                <ModalityDetailModal
                    isOpen={!!activeModalityKey}
                    onClose={() => setActiveModalityKey(null)}
                    modalityKey={activeModalityKey}
                    onSelectModality={k => setActiveModalityKey(k)}
                    availableModalities={availableModalities}
                    reports={reports}
                    initialScope={scope}
                    initialDate={activeDayReport?.date || reports[0]?.date || ''}
                    weeks={weeks}
                    initialWeekIndex={selectedWeekIndex}
                    modalityRules={modalityRules}
                    onUpdateModalityRules={handleUpdateModalityRules}
                    crossCoverageConfig={crossCoverageConfig}
                    onOpenCrossCoverageRules={() => setShowCrossCoverageModal(true)}
                    onOpenBulkMonthSolve={
                        onApplyRebalance
                            ? (unitKey: ModalityKey) => {
                                  setRebalanceFocusModality(unitKey);
                                  setShowRebalanceModal(true);
                              }
                            : undefined
                    }
                    allUsers={allUsers}
                    availableUnitLocations={Array.from(
                        new Set([
                            ...generalData.map(c => c.title),
                            ...commonDuties.map(d => d.section),
                        ].filter(Boolean))
                    )}
                    onApplyDaySolution={onApplyDaySolution}
                    isAr={isAr}
                    dir={dir === 'rtl' ? 'rtl' : 'ltr'}
                />
            )}

            {/* Auto-Rebalance Preview & Apply Modal (Single unit OR all units full month) */}
            {showRebalanceModal && onApplyRebalance && (
                <RebalanceScheduleModal
                    isOpen={showRebalanceModal}
                    onClose={() => setShowRebalanceModal(false)}
                    datasetInput={{
                        ...datasetBase,
                        categoryTargets,
                        modalityRules,
                        crossCoverageConfig,
                    } as RebalanceDatasetInput}
                    baseReports={sourceFilter === 'all' && analysisPeriod === 'general' ? reports : undefined}
                    initialFocusModalityKey={rebalanceFocusModality}
                    onOpenCrossCoverageRules={() => setShowCrossCoverageModal(true)}
                    onApplyActions={onApplyRebalance}
                    isAr={isAr}
                    dir={dir === 'rtl' ? 'rtl' : 'ltr'}
                />
            )}

            {/* Optional Cross-Department Coverage Rules Modal */}
            <CrossCoverageRulesModal
                isOpen={showCrossCoverageModal}
                onClose={() => setShowCrossCoverageModal(false)}
                units={availableModalities}
                config={crossCoverageConfig}
                onChangeConfig={setCrossCoverageConfig}
                isAr={isAr}
                dir={dir === 'rtl' ? 'rtl' : 'ltr'}
            />

            {/* Absence Risk / Single-Point-of-Failure Analysis Modal */}
            <AbsenceRiskModal
                isOpen={showAbsenceRiskModal}
                onClose={() => setShowAbsenceRiskModal(false)}
                riskReport={absenceRiskReport}
                scope={scope}
                onChangeScope={setScope}
                categoryFilter={categoryFilter}
                onChangeCategory={setCategoryFilter}
                visibleCategories={visibleCategories}
                onJumpToModality={(unitKey, date, hour) => {
                    setSelectedDate(date);
                    setSelectedHour(hour);
                    setActiveModalityKey(unitKey);
                }}
                isAr={isAr}
                dir={dir === 'rtl' ? 'rtl' : 'ltr'}
            />
        </div>
    );
};

export default CoverageAnalyticsView;
