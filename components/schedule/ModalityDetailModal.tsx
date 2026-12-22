import React, { useEffect, useMemo, useState } from 'react';
import {
    Area,
    Bar,
    CartesianGrid,
    Cell,
    ComposedChart,
    Legend,
    Line,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import {
    analyzeModalityDeepDive,
    canCrossCover,
    CrossCoverageConfig,
    DailyCoverageReport,
    DeficitSolution,
    formatHour12Compact,
    getDefaultTimeRulesForModality,
    getEffectiveTimeRules,
    getModalityMeta,
    ModalityHourlyPoint,
    ModalityKey,
    ModalityTimeRule,
    ModalityTimeRulesMap,
    STAFF_CATEGORIES,
    StaffCategoryKey,
    TimeRuleDayScope,
} from '../../utils/coverageAnalytics';
import { User } from '../../types';
import ApplySolutionModal, { DaySolutionApplyPayload } from './ApplySolutionModal';

export interface AvailableModalityOption {
    key: ModalityKey;
    labelAr: string;
    labelEn: string;
    color: string;
    icon: string;
}

interface ModalityDetailModalProps {
    isOpen: boolean;
    onClose: () => void;
    modalityKey: ModalityKey;
    onSelectModality: (key: ModalityKey) => void;
    availableModalities: AvailableModalityOption[];
    reports: DailyCoverageReport[];
    initialScope: 'day' | 'week' | 'month';
    initialDate: string;
    weeks: { label: string; days: DailyCoverageReport[] }[];
    initialWeekIndex: number;
    modalityRules: ModalityTimeRulesMap;
    onUpdateModalityRules: (key: ModalityKey, rules: ModalityTimeRule[]) => void;
    crossCoverageConfig?: CrossCoverageConfig;
    onOpenCrossCoverageRules?: () => void;
    onOpenBulkMonthSolve?: (modalityKey: ModalityKey) => void;
    allUsers?: User[];
    availableUnitLocations?: string[];
    onApplyDaySolution?: (payload: DaySolutionApplyPayload) => void;
    isAr: boolean;
    dir: 'rtl' | 'ltr';
}

const DAY_NAMES_AR = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const DAY_NAMES_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const getCategoryMeta = (cat: StaffCategoryKey) =>
    STAFF_CATEGORIES.find(c => c.key === cat) || STAFF_CATEGORIES[STAFF_CATEGORIES.length - 1];

const sourceLabel = (src: string, isAr: boolean): string => {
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

const dayModeLabel = (mode: string, occasionLabel: string | undefined, isAr: boolean): string => {
    if (mode === 'friday') return isAr ? 'الجمعة' : 'Friday';
    if (mode === 'ramadan') return isAr ? 'رمضان' : 'Ramadan';
    if (mode === 'ramadan_friday') return isAr ? 'جمعة رمضان' : 'Ramadan Fri';
    if (mode === 'holiday') return occasionLabel || (isAr ? 'عيد / عطلة' : 'Holiday');
    if (mode === 'exception') return occasionLabel || (isAr ? 'يوم استثنائي' : 'Exception');
    return isAr ? 'دوام عادي' : 'Regular';
};

const SOLUTION_STYLE: Record<
    DeficitSolution['type'],
    { icon: string; bg: string; border: string; badgeBg: string; badgeText: string; labelAr: string; labelEn: string }
> = {
    reassign_surplus: {
        icon: 'fa-right-left',
        bg: 'bg-sky-50/80',
        border: 'border-sky-200',
        badgeBg: 'bg-sky-600',
        badgeText: 'text-white',
        labelAr: 'تغطية من فائض قسم آخر',
        labelEn: 'Surplus Reassignment',
    },
    rotate_experienced: {
        icon: 'fa-arrows-rotate',
        bg: 'bg-indigo-50/80',
        border: 'border-indigo-200',
        badgeBg: 'bg-indigo-600',
        badgeText: 'text-white',
        labelAr: 'تبديل مع موظف خبرة بالقسم',
        labelEn: 'Experienced Swap',
    },
    extend_shift: {
        icon: 'fa-clock',
        bg: 'bg-amber-50/80',
        border: 'border-amber-200',
        badgeBg: 'bg-amber-600',
        badgeText: 'text-white',
        labelAr: 'تمديد / تعديل وردية',
        labelEn: 'Shift Adjustment',
    },
    call_off_staff: {
        icon: 'fa-user-plus',
        bg: 'bg-teal-50/80',
        border: 'border-teal-200',
        badgeBg: 'bg-teal-600',
        badgeText: 'text-white',
        labelAr: 'استبدال من يوم أوف (OFF)',
        labelEn: 'Weekly OFF Call-in',
    },
    overtime_oncall: {
        icon: 'fa-phone-volume',
        bg: 'bg-rose-50/80',
        border: 'border-rose-200',
        badgeBg: 'bg-rose-600',
        badgeText: 'text-white',
        labelAr: 'استدعاء / عمل إضافي',
        labelEn: 'On-Call / Overtime',
    },
};

const SolutionCard: React.FC<{
    sol: DeficitSolution;
    isAr: boolean;
    onExecute?: (sol: DeficitSolution, candidateStaffKey?: string) => void;
    executeLabel?: string;
}> = ({ sol, isAr, onExecute, executeLabel }) => {
    const st = SOLUTION_STYLE[sol.type];
    return (
        <div
            className={`rounded-xl border ${st.border} ${st.bg} p-3.5 space-y-2 transition-all ${
                onExecute ? 'hover:shadow-md hover:border-slate-400' : ''
            }`}
        >
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                    <span
                        className={`w-7 h-7 rounded-lg ${st.badgeBg} ${st.badgeText} flex items-center justify-center text-xs shrink-0 mt-0.5`}
                    >
                        <i className={`fas ${st.icon}`}></i>
                    </span>
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-black uppercase tracking-wide text-slate-600">
                                {isAr ? st.labelAr : st.labelEn}
                            </span>
                            {sol.priority === 'high' && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[9px] font-black">
                                    {isAr ? 'أولوية عالية' : 'High Priority'}
                                </span>
                            )}
                        </div>
                        <h5 className="text-xs font-black text-slate-900 mt-0.5">
                            {isAr ? sol.titleAr : sol.titleEn}
                        </h5>
                    </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-md bg-white/90 border border-slate-200 font-mono tabular-nums text-[10px] font-black text-slate-700">
                        {sol.targetWindow}
                    </span>
                    {onExecute && (
                        <button
                            type="button"
                            onClick={() => onExecute(sol, sol.candidates[0]?.staffKey)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-emerald-600 text-white text-[10px] font-black transition-colors cursor-pointer shadow-2xs"
                        >
                            <i className="fas fa-bolt text-[9px]"></i>
                            <span>{executeLabel || (isAr ? 'تنفيذ الحل' : 'Apply')}</span>
                        </button>
                    )}
                </div>
            </div>

            <p className="text-[11px] text-slate-700 leading-relaxed">
                {isAr ? sol.detailAr : sol.detailEn}
            </p>

            {sol.candidates.length > 0 && (
                <div className="pt-1.5 border-t border-slate-200/70">
                    <div className="text-[10px] font-bold text-slate-500 mb-1.5 flex items-center justify-between gap-2">
                        <span>{isAr ? 'الأسماء المقترحة:' : 'Suggested staff:'}</span>
                        {onExecute && (
                            <span className="text-[10px] text-emerald-700 font-black">
                                {isAr ? 'اضغط على أي اسم لعرض دوامه وتعديله' : 'Click any name to edit their shift'}
                            </span>
                        )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {sol.candidates.map((c, idx) =>
                            onExecute ? (
                                <button
                                    key={`${c.staffKey}_${idx}`}
                                    type="button"
                                    onClick={() => onExecute(sol, c.staffKey)}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 hover:border-emerald-400 border border-slate-200 text-[11px] text-slate-800 shadow-2xs transition-all cursor-pointer"
                                    title={isAr ? `تنفيذ التعديل لـ ${c.name} في هذا اليوم` : `Edit ${c.name}'s shift for this day`}
                                >
                                    <span className="font-black">{c.name}</span>
                                    {c.experienced && (
                                        <span
                                            className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"
                                            title={isAr ? 'خبرة بهذا القسم' : 'Works in this unit'}
                                        />
                                    )}
                                    {c.currentLocation && (
                                        <span className="text-[10px] text-slate-500">
                                            · {c.currentLocation}
                                        </span>
                                    )}
                                    {c.shiftLabel && (
                                        <span className="text-[10px] font-mono text-indigo-700 font-bold">
                                            ({c.shiftLabel})
                                        </span>
                                    )}
                                    <i className="fas fa-pen-to-square text-[9px] text-emerald-600 ms-0.5"></i>
                                </button>
                            ) : (
                                <span
                                    key={`${c.staffKey}_${idx}`}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] text-slate-800 shadow-2xs"
                                >
                                    <span className="font-black">{c.name}</span>
                                    {c.experienced && (
                                        <span
                                            className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"
                                            title={isAr ? 'خبرة بهذا القسم' : 'Works in this unit'}
                                        />
                                    )}
                                    {c.currentLocation && (
                                        <span className="text-[10px] text-slate-500">
                                            · {c.currentLocation}
                                        </span>
                                    )}
                                    {c.shiftLabel && (
                                        <span className="text-[10px] font-mono text-indigo-700 font-bold">
                                            ({c.shiftLabel})
                                        </span>
                                    )}
                                </span>
                            )
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export const ModalityDetailModal: React.FC<ModalityDetailModalProps> = ({
    isOpen,
    onClose,
    modalityKey,
    onSelectModality,
    availableModalities,
    reports,
    initialScope,
    initialDate,
    weeks,
    initialWeekIndex,
    modalityRules,
    onUpdateModalityRules,
    crossCoverageConfig,
    onOpenCrossCoverageRules,
    onOpenBulkMonthSolve,
    allUsers = [],
    availableUnitLocations = [],
    onApplyDaySolution,
    isAr,
    dir,
}) => {
    const [tab, setTab] = useState<'day' | 'week' | 'month'>(initialScope);
    const [selectedDate, setSelectedDate] = useState<string>(initialDate);
    const [selectedWeekIndex, setSelectedWeekIndex] = useState<number>(initialWeekIndex);
    const [selectedHour, setSelectedHour] = useState<number>(9);
    const [monthFilter, setMonthFilter] = useState<'all' | 'shortage'>('all');
    const [showRulesEditor, setShowRulesEditor] = useState<boolean>(false);
    const [executingSolution, setExecutingSolution] = useState<{
        sol: DeficitSolution;
        candidateKey?: string | null;
    } | null>(null);

    useEffect(() => {
        if (isOpen) {
            setTab(initialScope);
            setSelectedDate(initialDate || reports[0]?.date || '');
            setSelectedWeekIndex(initialWeekIndex);
            setMonthFilter('all');
        }
    }, [isOpen, initialScope, initialDate, initialWeekIndex, reports]);

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isOpen, onClose]);

    const activeWeek = weeks[selectedWeekIndex] || weeks[0] || null;
    const selectedWeekDates = useMemo(() => activeWeek?.days.map(d => d.date) || [], [activeWeek]);

    const deepDive = useMemo(() => {
        return analyzeModalityDeepDive({
            modalityKey,
            reports,
            selectedDate,
            selectedWeekDates,
            allRules: modalityRules,
            crossCoverageConfig,
        });
    }, [modalityKey, reports, selectedDate, selectedWeekDates, modalityRules, crossCoverageConfig]);

    // Auto-select first shortage hour when switching modality or date
    useEffect(() => {
        if (!deepDive.activeDay) return;
        const firstGap = deepDive.activeDay.shortageWindows[0];
        if (firstGap) {
            setSelectedHour(firstGap.startHour);
        } else {
            setSelectedHour(9);
        }
    }, [modalityKey, deepDive.activeDay?.date]);

    const monthChartData = useMemo(() => {
        return deepDive.monthSummary.days.map(d => ({
            date: d.date,
            shortDate: d.date.slice(8),
            dayName: isAr ? DAY_NAMES_AR[d.dayOfWeek] : DAY_NAMES_EN[d.dayOfWeek],
            minCount: d.minCount,
            avgCount: d.avgCount,
            maxCount: d.maxCount,
            shortageHours: d.shortageHoursCount,
            hasShortage: d.shortageHoursCount > 0,
            uniqueStaff: d.uniqueStaffCount,
        }));
    }, [deepDive.monthSummary.days, isAr]);

    const switcherOptions = useMemo<AvailableModalityOption[]>(() => {
        const list = [...availableModalities];
        if (!list.some(m => m.key === modalityKey)) {
            const fb = getModalityMeta(modalityKey, deepDive.meta.ar);
            list.push({
                key: modalityKey,
                labelAr: fb.ar,
                labelEn: fb.en,
                color: fb.color,
                icon: fb.icon,
            });
        }
        return list;
    }, [availableModalities, modalityKey, deepDive.meta.ar]);

    const backupUnitChoices = useMemo<AvailableModalityOption[]>(() => {
        return switcherOptions.filter(m =>
            canCrossCover(m.key, modalityKey, m.labelAr, deepDive.meta.ar, crossCoverageConfig)
        );
    }, [switcherOptions, modalityKey, deepDive.meta.ar, crossCoverageConfig]);

    const unitLabelByKey = useMemo(() => {
        const map: Record<string, string> = {};
        switcherOptions.forEach(m => {
            map[m.key] = isAr ? m.labelAr : m.labelEn;
        });
        return map;
    }, [switcherOptions, isAr]);

    if (!isOpen) return null;

    const meta = deepDive.meta;
    const activeDay = deepDive.activeDay;
    const activeHour = activeDay ? activeDay.hourly[selectedHour] || activeDay.hourly[0] : null;
    const currentRules = getEffectiveTimeRules(modalityKey, modalityRules);
    const hasActiveRules = currentRules.some(r => r.minRequired > 0);
    const maxPositiveTarget = currentRules.reduce((mx, r) => Math.max(mx, r.minRequired || 0), 0);

    const fmtHour = (h: number) => `${String(h === 24 ? 24 : h % 24).padStart(2, '0')}:00`;
    const scopeText = (s: TimeRuleDayScope) => {
        if (s === 'friday') return isAr ? 'الجمعة' : 'Fri';
        if (s === 'sat_thu') return isAr ? 'السبت–الخميس' : 'Sat–Thu';
        return isAr ? 'كل الأيام' : 'All days';
    };

    const handleUpdateRuleField = <K extends keyof ModalityTimeRule>(
        ruleId: string,
        field: K,
        value: ModalityTimeRule[K]
    ) => {
        const next = currentRules.map(r => (r.id === ruleId ? { ...r, [field]: value } : r));
        onUpdateModalityRules(modalityKey, next);
    };

    const handleToggleSharedUnit = (ruleId: string, unitKey: ModalityKey) => {
        const next = currentRules.map(r => {
            if (r.id !== ruleId) return r;
            const prev = r.sharedFromUnits || [];
            const exists = prev.includes(unitKey);
            return {
                ...r,
                sharedFromUnits: exists ? prev.filter(k => k !== unitKey) : [...prev, unitKey],
            };
        });
        onUpdateModalityRules(modalityKey, next);
    };

    const handleAddRule = () => {
        const newRule: ModalityTimeRule = {
            id: `${modalityKey}_rule_${Date.now()}`,
            label: isAr ? 'فترة جديدة' : 'Custom slot',
            startHour: 8,
            endHour: 16,
            minRequired: 1,
            dayScope: 'sat_thu',
            sharedFromUnits: [],
        };
        onUpdateModalityRules(modalityKey, [...currentRules, newRule]);
    };

    const handleDeleteRule = (ruleId: string) => {
        onUpdateModalityRules(
            modalityKey,
            currentRules.filter(r => r.id !== ruleId)
        );
    };

    const handleZeroNightRules = () => {
        const hasNight = currentRules.some(r => r.startHour >= 21 || r.startHour < 6 || r.endHour <= 8);
        if (hasNight) {
            const next = currentRules.map(r =>
                r.startHour >= 21 || r.startHour < 6 || (r.endHour <= 8 && r.startHour > r.endHour)
                    ? { ...r, minRequired: 0 }
                    : r
            );
            onUpdateModalityRules(modalityKey, next);
        } else {
            onUpdateModalityRules(modalityKey, [
                ...currentRules,
                {
                    id: `${modalityKey}_night_off_${Date.now()}`,
                    label: isAr ? 'ليل (بدون عجز)' : 'Night (off-peak)',
                    startHour: 23,
                    endHour: 8,
                    minRequired: 0,
                    dayScope: 'sat_thu',
                    sharedFromUnits: [],
                },
            ]);
        }
    };

    const handleResetRules = () => {
        onUpdateModalityRules(modalityKey, getDefaultTimeRulesForModality(modalityKey));
    };

    const stepDate = (delta: number) => {
        if (!activeDay || deepDive.days.length === 0) return;
        const idx = deepDive.days.findIndex(d => d.date === activeDay.date);
        const nextIdx = Math.min(deepDive.days.length - 1, Math.max(0, idx + delta));
        setSelectedDate(deepDive.days[nextIdx].date);
    };

    const jumpToDayAndHour = (dateStr: string, hour?: number) => {
        setSelectedDate(dateStr);
        if (typeof hour === 'number') setSelectedHour(hour);
        setTab('day');
    };

    const visibleMonthDays =
        monthFilter === 'shortage'
            ? deepDive.monthSummary.days.filter(d => d.shortageHoursCount > 0)
            : deepDive.monthSummary.days;

    return (
        <div
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4 print:hidden"
            dir={dir}
            onClick={onClose}
        >
            <div
                className="bg-slate-50 border border-slate-200 rounded-2xl shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden"
                onClick={e => e.stopPropagation()}
            >
                {/* Header */}
                <div
                    className="px-4 sm:px-5 py-3.5 text-white flex items-center justify-between gap-3 shrink-0"
                    style={{ background: `linear-gradient(135deg, ${meta.color}, #0f172a)` }}
                >
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center text-lg shrink-0">
                            <i className={`fas ${meta.icon}`}></i>
                        </div>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-base sm:text-lg font-black tracking-tight truncate">
                                    {isAr ? meta.ar : meta.en}
                                </h3>
                                <span className="text-[11px] font-bold bg-white/15 px-2 py-0.5 rounded-md">
                                    {isAr ? meta.en : meta.ar}
                                </span>
                            </div>
                            <p className="text-[11px] text-white/80 truncate mt-0.5">
                                {deepDive.allRawUnits.length > 0
                                    ? `${isAr ? 'الوحدات المرتبطة:' : 'Linked units:'} ${deepDive.allRawUnits.join(' · ')}`
                                    : isAr
                                    ? 'لا توجد ورديات مسجلة حالياً لهذا القسم خلال الفترة'
                                    : 'No shifts currently assigned to this modality in range'}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer shrink-0 transition-colors"
                        aria-label={isAr ? 'إغلاق' : 'Close'}
                    >
                        <i className="fas fa-times"></i>
                    </button>
                </div>

                {/* Quick Modality Switcher Strip */}
                <div className="bg-white border-b border-slate-200 px-3 sm:px-4 py-2 flex items-center gap-1.5 overflow-x-auto shrink-0">
                    <span className="text-[10px] font-black text-slate-400 shrink-0 me-1">
                        {isAr ? 'الأقسام:' : 'Units:'}
                    </span>
                    {switcherOptions.map(m => {
                        const active = m.key === modalityKey;
                        return (
                            <button
                                key={m.key}
                                type="button"
                                onClick={() => onSelectModality(m.key)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                                    active
                                        ? 'text-white shadow-xs'
                                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                }`}
                                style={active ? { backgroundColor: m.color } : undefined}
                            >
                                <i className={`fas ${m.icon} text-[10px]`}></i>
                                <span>{isAr ? m.labelAr : m.labelEn}</span>
                            </button>
                        );
                    })}
                </div>

                {/* Scope Tabs + Collapsible Peak/Off-Peak Time Rules Bar */}
                <div className="bg-white border-b border-slate-200 px-3 sm:px-4 py-2.5 space-y-2.5 shrink-0">
                    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
                        {/* Day / Week / Month Tabs with live shortage counts */}
                        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
                            {(
                                [
                                    {
                                        id: 'day' as const,
                                        icon: 'fa-calendar-day',
                                        ar: 'اليوم (24 ساعة)',
                                        en: 'Day (24h)',
                                        gap: activeDay?.shortageHoursCount ?? 0,
                                    },
                                    {
                                        id: 'week' as const,
                                        icon: 'fa-calendar-week',
                                        ar: 'الأسبوع (7×24)',
                                        en: 'Week (7×24)',
                                        gap: deepDive.weekSummary.shortageHours,
                                    },
                                    {
                                        id: 'month' as const,
                                        icon: 'fa-calendar',
                                        ar: 'الشهر كامل',
                                        en: 'Full Month',
                                        gap: deepDive.monthSummary.shortageHours,
                                    },
                                ]
                            ).map(t => {
                                const active = tab === t.id;
                                return (
                                    <button
                                        key={t.id}
                                        type="button"
                                        onClick={() => setTab(t.id)}
                                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer whitespace-nowrap ${
                                            active
                                                ? 'bg-white text-slate-900 shadow-xs'
                                                : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                        <i className={`fas ${t.icon} text-[11px]`}></i>
                                        <span>{isAr ? t.ar : t.en}</span>
                                        {!hasActiveRules ? (
                                            <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 text-[10px] font-black">
                                                —
                                            </span>
                                        ) : t.gap > 0 ? (
                                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-mono tabular-nums font-black">
                                                -{t.gap}h
                                            </span>
                                        ) : (
                                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-black">
                                                ✓
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Toggle Button for Time Rules Editor */}
                        <button
                            type="button"
                            onClick={() => setShowRulesEditor(prev => !prev)}
                            className={`inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-xl text-xs font-black border transition-all cursor-pointer whitespace-nowrap ${
                                showRulesEditor
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100'
                            }`}
                        >
                            <i className="fas fa-sliders text-[11px]"></i>
                            <span>
                                {showRulesEditor
                                    ? isAr
                                        ? 'إخفاء إعدادات الذروة والتغطية'
                                        : 'Hide Peak & Rules'
                                    : isAr
                                    ? 'تعديل أوقات الذروة والحد الأدنى'
                                    : 'Edit Peak & Min Rules'}
                            </span>
                            <i className={`fas fa-chevron-${showRulesEditor ? 'up' : 'down'} text-[10px]`}></i>
                        </button>
                    </div>

                    {/* Collapsed Summary Chips */}
                    {!showRulesEditor && (
                        <div className="flex flex-wrap items-center gap-1.5">
                            {currentRules.length === 0 ? (
                                <span className="text-[11px] font-semibold text-slate-500">
                                    {isAr
                                        ? 'لا توجد قواعد عجز محددة لهذا القسم حالياً — اضغط «تعديل أوقات الذروة والحد الأدنى» لإضافة فترات العمل (تُحفظ مرة واحدة).'
                                        : 'No deficit rules configured yet — click "Edit Peak & Min Rules" to define slots once.'}
                                </span>
                            ) : (
                                currentRules.map(rule => (
                                    <span
                                        key={rule.id}
                                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                                            rule.minRequired > 0
                                                ? 'bg-slate-50 border-slate-200 text-slate-800'
                                                : 'bg-slate-50/70 border-dashed border-slate-300 text-slate-500'
                                        }`}
                                    >
                                        <span className="font-mono tabular-nums text-[10px] text-slate-600">
                                            {fmtHour(rule.startHour)}–{fmtHour(rule.endHour)}
                                        </span>
                                        <span>{rule.label}</span>
                                        <span
                                            className={`px-1.5 py-0.5 rounded font-mono tabular-nums text-[10px] font-black ${
                                                rule.minRequired > 0
                                                    ? 'bg-indigo-100 text-indigo-800'
                                                    : 'bg-slate-200 text-slate-600'
                                            }`}
                                        >
                                            {rule.minRequired > 0
                                                ? `${isAr ? 'الحد' : 'Min'}: ${rule.minRequired}`
                                                : isAr
                                                ? 'بدون عجز'
                                                : 'No deficit'}
                                        </span>
                                        {rule.dayScope !== 'all' && (
                                            <span className="text-[10px] text-slate-500">
                                                ({scopeText(rule.dayScope)})
                                            </span>
                                        )}
                                        {(rule.sharedFromUnits?.length || 0) > 0 && (
                                            <span className="text-[10px] font-bold text-teal-700 bg-teal-50 border border-teal-200 px-1.5 py-0.5 rounded">
                                                {isAr ? 'مشترك:' : 'Backup:'}{' '}
                                                {(rule.sharedFromUnits || []).map(k => unitLabelByKey[k] || getModalityMeta(k).ar).join('، ')}
                                            </span>
                                        )}
                                    </span>
                                ))
                            )}
                        </div>
                    )}

                    {/* Expanded Per-Unit Peak / Off-Peak / Shared-Shift Editor */}
                    {showRulesEditor && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-3 max-h-[42vh] overflow-y-auto">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-[11px] font-bold text-slate-700">
                                    {isAr
                                        ? `قواعد «${meta.ar}» (تُحفظ تلقائياً مرة واحدة): ضع الحد الأدنى = 0 إذا لا يوجد عجز، أو اختر قسماً مشتركاً لتغطية الفترة (مثل شفت الليل للمقطعية).`
                                        : `Rules for ${meta.en} (saved automatically): set Min = 0 for no deficit, or pick backup units that cover this slot.`}
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={handleAddRule}
                                        className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-black cursor-pointer"
                                    >
                                        <i className="fas fa-plus me-1"></i>
                                        {isAr ? 'إضافة فترة' : 'Add slot'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleZeroNightRules}
                                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-[11px] font-bold cursor-pointer"
                                    >
                                        {isAr ? 'إلغاء عجز الليل (0)' : 'Set night to 0'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleResetRules}
                                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-600 text-[11px] font-bold cursor-pointer"
                                    >
                                        {isAr ? 'الافتراضي' : 'Reset'}
                                    </button>
                                </div>
                            </div>

                            {currentRules.length === 0 ? (
                                <div className="p-3 rounded-lg bg-white border border-dashed border-slate-300 text-xs font-semibold text-slate-500 text-center">
                                    {isAr
                                        ? 'لا توجد فترات حالياً لهذا القسم. اضغط «إضافة فترة» لتحديد أوقات الذروة أو الهدوء.'
                                        : 'No time rules yet. Click "Add slot" to create peak/off-peak rules.'}
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    {currentRules.map(rule => {
                                        const isOvernight = rule.endHour <= rule.startHour;
                                        return (
                                            <div
                                                key={rule.id}
                                                className="bg-white border border-slate-200 rounded-xl p-2.5 space-y-2"
                                            >
                                                <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end">
                                                    <div className="col-span-2 sm:col-span-3">
                                                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                                                            {isAr ? 'اسم الفترة' : 'Label'}
                                                        </label>
                                                        <input
                                                            type="text"
                                                            value={rule.label}
                                                            onChange={e => handleUpdateRuleField(rule.id, 'label', e.target.value)}
                                                            placeholder={isAr ? 'ذروة / خفيف / ليل' : 'Peak / Quiet / Night'}
                                                            className="w-full px-2 py-1 text-xs font-bold bg-slate-50 border border-slate-200 rounded-lg text-slate-900 outline-none focus:ring-2 focus:ring-indigo-200"
                                                        />
                                                    </div>
                                                    <div className="col-span-1 sm:col-span-2">
                                                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                                                            {isAr ? 'من الساعة' : 'From'}
                                                        </label>
                                                        <select
                                                            value={rule.startHour}
                                                            onChange={e => handleUpdateRuleField(rule.id, 'startHour', Number(e.target.value))}
                                                            className="w-full px-2 py-1 text-xs font-mono font-bold bg-slate-50 border border-slate-200 rounded-lg text-slate-900 outline-none focus:ring-2 focus:ring-indigo-200"
                                                        >
                                                            {Array.from({ length: 24 }, (_, h) => (
                                                                <option key={h} value={h}>
                                                                    {String(h).padStart(2, '0')}:00
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                    <div className="col-span-1 sm:col-span-2">
                                                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                                                            {isAr ? 'إلى الساعة' : 'To'}
                                                            {isOvernight && (
                                                                <span className="text-indigo-600 ms-1">
                                                                    ({isAr ? 'ليلي' : '+1d'})
                                                                </span>
                                                            )}
                                                        </label>
                                                        <select
                                                            value={rule.endHour}
                                                            onChange={e => handleUpdateRuleField(rule.id, 'endHour', Number(e.target.value))}
                                                            className="w-full px-2 py-1 text-xs font-mono font-bold bg-slate-50 border border-slate-200 rounded-lg text-slate-900 outline-none focus:ring-2 focus:ring-indigo-200"
                                                        >
                                                            {Array.from({ length: 24 }, (_, idx) => idx + 1).map(h => (
                                                                <option key={h} value={h}>
                                                                    {String(h).padStart(2, '0')}:00
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                    <div className="col-span-1 sm:col-span-2">
                                                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                                                            {isAr ? 'الأيام' : 'Days'}
                                                        </label>
                                                        <select
                                                            value={rule.dayScope}
                                                            onChange={e =>
                                                                handleUpdateRuleField(
                                                                    rule.id,
                                                                    'dayScope',
                                                                    e.target.value as TimeRuleDayScope
                                                                )
                                                            }
                                                            className="w-full px-2 py-1 text-xs font-bold bg-slate-50 border border-slate-200 rounded-lg text-slate-900 outline-none focus:ring-2 focus:ring-indigo-200"
                                                        >
                                                            <option value="sat_thu">{isAr ? 'السبت–الخميس' : 'Sat–Thu'}</option>
                                                            <option value="friday">{isAr ? 'الجمعة فقط' : 'Friday only'}</option>
                                                            <option value="all">{isAr ? 'كل الأيام' : 'All days'}</option>
                                                        </select>
                                                    </div>
                                                    <div className="col-span-1 sm:col-span-2">
                                                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                                                            {isAr ? 'الحد الأدنى' : 'Min staff'}
                                                        </label>
                                                        <input
                                                            type="number"
                                                            min={0}
                                                            max={30}
                                                            value={rule.minRequired}
                                                            onChange={e =>
                                                                handleUpdateRuleField(
                                                                    rule.id,
                                                                    'minRequired',
                                                                    Math.min(30, Math.max(0, parseInt(e.target.value, 10) || 0))
                                                                )
                                                            }
                                                            className="w-full px-2 py-1 text-xs text-center font-mono tabular-nums font-black bg-white border border-slate-300 rounded-lg text-slate-900 outline-none focus:ring-2 focus:ring-indigo-200"
                                                        />
                                                    </div>
                                                    <div className="col-span-2 sm:col-span-1 flex justify-end">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteRule(rule.id)}
                                                            className="w-8 h-8 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 flex items-center justify-center text-xs cursor-pointer"
                                                            title={isAr ? 'حذف الفترة' : 'Delete slot'}
                                                        >
                                                            <i className="fas fa-trash-can"></i>
                                                        </button>
                                                    </div>
                                                </div>

                                                <div className="pt-1.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                                                    {backupUnitChoices.length === 0 ? (
                                                        <span className="text-[10px] font-bold text-slate-500 flex items-center gap-1.5">
                                                            <i className="fas fa-lock text-slate-400"></i>
                                                            {isAr
                                                                ? 'قسم مستقل حالياً — لا توجد أقسام مسموح لها بتغطيته.'
                                                                : 'Standalone right now — no donor units allowed.'}
                                                        </span>
                                                    ) : (
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <span className="text-[10px] font-bold text-slate-500 me-1">
                                                                {isAr
                                                                    ? 'تغطية مشتركة من (اختياري):'
                                                                    : 'Shared backup from (optional):'}
                                                            </span>
                                                            {backupUnitChoices.map(u => {
                                                                const selected = (rule.sharedFromUnits || []).includes(u.key);
                                                                return (
                                                                    <button
                                                                        key={u.key}
                                                                        type="button"
                                                                        onClick={() => handleToggleSharedUnit(rule.id, u.key)}
                                                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer transition-colors ${
                                                                            selected
                                                                                ? 'bg-teal-600 text-white border-teal-600'
                                                                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                                                        }`}
                                                                    >
                                                                        <i className={`fas ${selected ? 'fa-check' : u.icon} text-[9px]`}></i>
                                                                        <span>{isAr ? u.labelAr : u.labelEn}</span>
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                    )}
                                                    {onOpenCrossCoverageRules && (
                                                        <button
                                                            type="button"
                                                            onClick={onOpenCrossCoverageRules}
                                                            className="text-[10px] font-black text-teal-700 hover:text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-200 px-2 py-0.5 rounded-md cursor-pointer inline-flex items-center gap-1 shrink-0"
                                                        >
                                                            <i className="fas fa-diagram-project"></i>
                                                            <span>{isAr ? 'تحديد الأقسام المسموح تغطيتها' : 'Edit Coverage Rules'}</span>
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Scrollable Content Body */}
                <div className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-5">
                    {/* ================= TAB 1: DAY ================= */}
                    {tab === 'day' && activeDay && (
                        <>
                            {/* Day Selector & KPI Strip */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white border border-slate-200 rounded-xl p-3">
                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => stepDate(-1)}
                                        disabled={deepDive.days[0]?.date === activeDay.date}
                                        className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                                    >
                                        <i className={`fas fa-chevron-${isAr ? 'right' : 'left'}`}></i>
                                    </button>
                                    <select
                                        value={activeDay.date}
                                        onChange={e => setSelectedDate(e.target.value)}
                                        className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-black text-slate-900 font-mono tabular-nums outline-none focus:ring-2 focus:ring-indigo-200"
                                    >
                                        {deepDive.days.map(d => (
                                            <option key={d.date} value={d.date}>
                                                {d.date} — {isAr ? DAY_NAMES_AR[d.dayOfWeek] : DAY_NAMES_EN[d.dayOfWeek]}
                                                {d.shortageHoursCount > 0
                                                    ? ` (${isAr ? `عجز ${d.shortageHoursCount}س` : `${d.shortageHoursCount}h gap`})`
                                                    : ` (${isAr ? 'مغطى' : 'OK'})`}
                                            </option>
                                        ))}
                                    </select>
                                    <button
                                        type="button"
                                        onClick={() => stepDate(1)}
                                        disabled={deepDive.days[deepDive.days.length - 1]?.date === activeDay.date}
                                        className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                                    >
                                        <i className={`fas fa-chevron-${isAr ? 'left' : 'right'}`}></i>
                                    </button>
                                    <span className="text-xs font-bold text-slate-500">
                                        {dayModeLabel(activeDay.dayMode, activeDay.occasionLabel, isAr)}
                                    </span>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 text-[11px] font-black font-mono tabular-nums">
                                    <span className="px-2 py-1 rounded-md bg-slate-100 text-slate-800">
                                        {isAr ? `الإجمالي: ${activeDay.uniqueStaffCount}` : `Total: ${activeDay.uniqueStaffCount}`}
                                    </span>
                                    <span className="px-2 py-1 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                                        {isAr ? `صباح: ${activeDay.morningCount}` : `M: ${activeDay.morningCount}`}
                                    </span>
                                    <span className="px-2 py-1 rounded-md bg-sky-50 text-sky-800 border border-sky-200">
                                        {isAr ? `مساء: ${activeDay.eveningCount}` : `E: ${activeDay.eveningCount}`}
                                    </span>
                                    <span className="px-2 py-1 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200">
                                        {isAr ? `ليل: ${activeDay.nightCount}` : `N: ${activeDay.nightCount}`}
                                    </span>
                                </div>
                            </div>

                            {/* Day KPIs */}
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                                    <div className="text-[11px] font-bold text-slate-500">{isAr ? 'تغطية اليوم' : 'Day Coverage'}</div>
                                    <div className={`text-2xl font-black mt-1 font-mono tabular-nums ${activeDay.shortageHoursCount === 0 ? 'text-emerald-700' : activeDay.coveredHoursCount >= 16 ? 'text-amber-700' : 'text-rose-700'}`}>
                                        {Math.round((activeDay.coveredHoursCount / 24) * 100)}%
                                    </div>
                                    <div className="text-[10px] text-slate-500 font-semibold">{activeDay.coveredHoursCount}/24 {isAr ? 'ساعة مغطاة' : 'hrs met'}</div>
                                </div>
                                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                                    <div className="text-[11px] font-bold text-slate-500">{isAr ? 'ساعات العجز' : 'Shortage Hours'}</div>
                                    <div className={`text-2xl font-black mt-1 font-mono tabular-nums ${activeDay.shortageHoursCount > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                                        {activeDay.shortageHoursCount}h
                                    </div>
                                    <div className="text-[10px] text-slate-500 font-semibold">
                                        {activeDay.shortageHoursCount > 0
                                            ? isAr ? `أقصى نقص: -${activeDay.maxDeficit} موظف` : `Max deficit: -${activeDay.maxDeficit}`
                                            : isAr ? 'بدون عجز اليوم' : 'No deficits'}
                                    </div>
                                </div>
                                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                                    <div className="text-[11px] font-bold text-slate-500">{isAr ? 'أدنى – أعلى / ساعة' : 'Min – Max / hr'}</div>
                                    <div className="text-2xl font-black mt-1 font-mono tabular-nums text-slate-900">
                                        {activeDay.minCount} – {activeDay.maxCount}
                                    </div>
                                    <div className="text-[10px] text-slate-500 font-semibold">{isAr ? `متوسط: ${activeDay.avgCount}/س` : `Avg: ${activeDay.avgCount}/hr`}</div>
                                </div>
                                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                                    <div className="text-[11px] font-bold text-slate-500">{isAr ? 'الحلول المقترحة' : 'Suggested Fixes'}</div>
                                    <div className="text-2xl font-black mt-1 font-mono tabular-nums" style={{ color: meta.color }}>
                                        {activeDay.solutions.length}
                                    </div>
                                    <div className="text-[10px] text-slate-500 font-semibold">
                                        {activeDay.shortageHoursCount > 0
                                            ? isAr ? 'خيارات جاهزة لسد العجز' : 'Actionable options ready'
                                            : isAr ? 'لا يتطلب تدخل' : 'No action needed'}
                                    </div>
                                </div>
                            </div>

                            {/* Exact Shortage Windows + Suggested Solutions */}
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                                    <h4 className="text-xs font-black text-slate-900 flex items-center gap-2">
                                        <i className="fas fa-triangle-exclamation text-rose-600"></i>
                                        {isAr ? 'أماكن وأوقات العجز اليوم بالضبط' : 'Exact Deficit Windows Today'}
                                    </h4>
                                    {activeDay.shortageWindows.length === 0 ? (
                                        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800">
                                            {isAr
                                                ? `ممتاز! قسم «${meta.ar}» مغطى بالكامل طوال الـ 24 ساعة في هذا اليوم.`
                                                : `Great! ${meta.en} meets its target across all 24 hours today.`}
                                        </div>
                                    ) : (
                                        <div className="space-y-2">
                                            {activeDay.shortageWindows.map((win, idx) => (
                                                <button
                                                    key={idx}
                                                    type="button"
                                                    onClick={() => setSelectedHour(win.startHour)}
                                                    className="w-full text-start p-3 rounded-lg border border-rose-200 bg-rose-50/70 hover:bg-rose-100/70 transition-colors cursor-pointer"
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-xs font-black font-mono tabular-nums text-rose-900">
                                                            {win.label}
                                                        </span>
                                                        <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black font-mono tabular-nums">
                                                            -{win.maxDeficit} {isAr ? 'نقص' : 'short'}
                                                        </span>
                                                    </div>
                                                    <div className="text-[11px] text-rose-700 font-semibold mt-1">
                                                        {isAr
                                                            ? `الموجود ${win.minCount} من أصل ${win.target} مطلوب (${formatHour12Compact(win.startHour, true)} ← ${formatHour12Compact(win.endHour, true)})`
                                                            : `${win.minCount} of ${win.target} required (${formatHour12Compact(win.startHour, false)} → ${formatHour12Compact(win.endHour, false)})`}
                                                    </div>
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                                    <h4 className="text-xs font-black text-slate-900 flex items-center gap-2">
                                        <i className="fas fa-lightbulb text-amber-500"></i>
                                        {isAr ? `حلول عملية لسد عجز «${meta.ar}» اليوم` : `Actionable Solutions for ${meta.en} Today`}
                                    </h4>
                                    {activeDay.solutions.length === 0 ? (
                                        <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-600">
                                            {isAr
                                                ? 'لا يوجد عجز يتطلب حلول في هذا اليوم. يمكنك تعديل الحد الأدنى بالأعلى لاختبار سيناريوهات ضغط أعلى.'
                                                : 'No shortages need fixing today. Adjust the minimum target above to test stricter staffing scenarios.'}
                                        </div>
                                    ) : (
                                        <div className="space-y-2.5 max-h-[340px] overflow-y-auto pe-1">
                                            {activeDay.solutions.map(sol => (
                                                <SolutionCard
                                                    key={sol.id}
                                                    sol={sol}
                                                    isAr={isAr}
                                                    onExecute={
                                                        onApplyDaySolution
                                                            ? (targetSol, candidateKey) =>
                                                                  setExecutingSolution({ sol: targetSol, candidateKey })
                                                            : undefined
                                                    }
                                                />
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* 24-Hour Chart for this Modality */}
                            <div className="bg-white border border-slate-200 rounded-xl p-4">
                                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                                    <div>
                                        <h4 className="text-xs font-black text-slate-900">
                                            {isAr ? `مخطط تواجد الموظفين في «${meta.ar}» خلال 24 ساعة` : `24-Hour Staffing Curve for ${meta.en}`}
                                        </h4>
                                        <p className="text-[11px] text-slate-500">
                                            {isAr ? 'اضغط على أي عمود/ساعة لعرض من يعمل فيها بالضبط' : 'Click any hour to inspect exact assigned staff'}
                                        </p>
                                    </div>
                                </div>
                                <div className="h-[220px] w-full" dir="ltr">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <ComposedChart
                                            data={activeDay.hourly}
                                            margin={{ top: 10, right: 12, left: -16, bottom: 2 }}
                                            onClick={(state: any) => {
                                                if (state && typeof state.activeTooltipIndex === 'number') {
                                                    setSelectedHour(state.activeTooltipIndex);
                                                }
                                            }}
                                        >
                                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                                            <XAxis dataKey="shortLabel" tick={{ fontSize: 10, fill: '#475569', fontWeight: 700 }} />
                                            <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#475569', fontWeight: 700 }} />
                                            <Tooltip
                                                content={({ active, payload }) => {
                                                    if (!active || !payload || !payload[0]) return null;
                                                    const pt = payload[0].payload as ModalityHourlyPoint;
                                                    return (
                                                        <div className="bg-slate-900 text-white rounded-xl p-2.5 shadow-xl text-[11px] space-y-1 border border-slate-700" dir={dir}>
                                                            <div className="font-black font-mono tabular-nums">
                                                                {pt.hourLabel} – {String((pt.hour + 1) % 24).padStart(2, '0')}:00
                                                                {pt.ruleLabel ? ` · ${pt.ruleLabel}` : ''}
                                                            </div>
                                                            <div
                                                                className={
                                                                    pt.status === 'no_target'
                                                                        ? 'text-slate-300 font-bold'
                                                                        : pt.deficit > 0
                                                                        ? 'text-rose-300 font-bold'
                                                                        : 'text-emerald-300 font-bold'
                                                                }
                                                            >
                                                                {pt.status === 'no_target'
                                                                    ? isAr
                                                                        ? `العدد: ${pt.count} (لا يوجد حد أدنى)`
                                                                        : `Count: ${pt.count} (No min target)`
                                                                    : isAr
                                                                    ? `العدد: ${pt.count} / المطلوب: ${pt.target}`
                                                                    : `Count: ${pt.count} / Target: ${pt.target}`}
                                                            </div>
                                                            {pt.sharedCount > 0 && (
                                                                <div className="text-[10px] text-teal-300 font-semibold">
                                                                    {isAr
                                                                        ? `مباشر: ${pt.directCount} · مشترك: ${pt.sharedCount}`
                                                                        : `Direct: ${pt.directCount} · Backup: ${pt.sharedCount}`}
                                                                </div>
                                                            )}
                                                            {pt.staff.length > 0 && (
                                                                <div className="text-[10px] text-slate-300 pt-1 border-t border-slate-700">
                                                                    {pt.staff
                                                                        .map(s =>
                                                                            s.isSharedCoverage && s.sharedFromLabel
                                                                                ? `${s.name} (${s.sharedFromLabel})`
                                                                                : s.name
                                                                        )
                                                                        .join('، ')}
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                }}
                                            />
                                            <Bar dataKey="count" barSize={18} radius={[4, 4, 0, 0]}>
                                                {activeDay.hourly.map(pt => (
                                                    <Cell
                                                        key={pt.hour}
                                                        fill={
                                                            pt.status === 'no_target'
                                                                ? pt.hour === selectedHour
                                                                    ? '#475569'
                                                                    : '#94a3b8'
                                                                : pt.deficit > 0
                                                                ? '#e11d48'
                                                                : pt.hour === selectedHour
                                                                ? '#0f172a'
                                                                : meta.color
                                                        }
                                                    />
                                                ))}
                                            </Bar>
                                            <Line type="stepAfter" dataKey="target" stroke="#dc2626" strokeWidth={2} strokeDasharray="5 3" dot={false} />
                                        </ComposedChart>
                                    </ResponsiveContainer>
                                </div>

                                {/* Hour Inspector Bar */}
                                {activeHour && (
                                    <div className="mt-3 pt-3 border-t border-slate-100">
                                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                            <span className="text-xs font-black text-slate-900 font-mono tabular-nums">
                                                {isAr ? 'الساعة المحددة:' : 'Selected hour:'} {activeHour.hourLabel} – {String((activeHour.hour + 1) % 24).padStart(2, '0')}:00
                                                {activeHour.ruleLabel ? (
                                                    <span className="ms-2 font-sans text-[11px] font-bold text-slate-500">
                                                        ({activeHour.ruleLabel})
                                                    </span>
                                                ) : null}
                                            </span>
                                            <span
                                                className={`text-xs font-black ${
                                                    activeHour.status === 'no_target'
                                                        ? 'text-slate-600'
                                                        : activeHour.deficit > 0
                                                        ? 'text-rose-700'
                                                        : 'text-emerald-700'
                                                }`}
                                            >
                                                {activeHour.status === 'no_target'
                                                    ? `${activeHour.count} (${isAr ? 'بدون حد أدنى / لا يوجد عجز' : 'no min target'})`
                                                    : `${activeHour.count} / ${activeHour.target} ${
                                                          activeHour.deficit > 0
                                                              ? `(${isAr ? `عجز -${activeHour.deficit}` : `short -${activeHour.deficit}`})`
                                                              : `(${isAr ? 'مكتمل' : 'covered'})`
                                                      }`}
                                            </span>
                                        </div>
                                        {activeHour.staff.length === 0 ? (
                                            <p
                                                className={`text-xs font-bold rounded-lg px-3 py-2 border ${
                                                    activeHour.status === 'no_target'
                                                        ? 'text-slate-600 bg-slate-50 border-slate-200'
                                                        : 'text-rose-700 bg-rose-50 border-rose-200'
                                                }`}
                                            >
                                                {activeHour.status === 'no_target'
                                                    ? isAr
                                                        ? 'لا يوجد موظفون في هذه الساعة، ولا يوجد حد أدنى مطلوب خلالها (بدون عجز).'
                                                        : 'No staff scheduled in this hour, and no minimum target is set.'
                                                    : isAr
                                                    ? 'لا يوجد أي موظف في هذا القسم خلال هذه الساعة!'
                                                    : 'Zero staff assigned to this modality during this hour!'}
                                            </p>
                                        ) : (
                                            <div className="flex flex-wrap gap-2">
                                                {activeHour.staff.map((st, i) => (
                                                    <div
                                                        key={`${st.staffKey}_${i}`}
                                                        className={`px-3 py-1.5 rounded-lg border text-xs flex flex-wrap items-center gap-2 ${
                                                            st.isSharedCoverage
                                                                ? 'bg-teal-50/80 border-teal-200'
                                                                : 'bg-slate-50 border-slate-200'
                                                        }`}
                                                    >
                                                        <span className="w-2 h-2 rounded-xs" style={{ backgroundColor: getCategoryMeta(st.category).color }}></span>
                                                        <span className="font-black text-slate-900">{st.name}</span>
                                                        {st.isNightUniversal && (
                                                            <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold">
                                                                {isAr ? 'شفت الليل (عام)' : 'Night (All)'}
                                                            </span>
                                                        )}
                                                        {st.isSharedCoverage && (
                                                            <span className="px-1.5 py-0.5 rounded bg-teal-600 text-white text-[10px] font-bold">
                                                                {isAr
                                                                    ? `تغطية مشتركة من: ${st.sharedFromLabel || st.location}`
                                                                    : `Backup: ${st.sharedFromLabel || st.location}`}
                                                            </span>
                                                        )}
                                                        <span className="text-[10px] text-slate-500">{st.location}</span>
                                                        <span className="text-[10px] font-mono font-bold text-indigo-700">{st.shiftLabel}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Who Is Working in This Modality Today */}
                            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                                    <h4 className="text-xs font-black text-slate-900 flex items-center gap-2">
                                        <i className="fas fa-users" style={{ color: meta.color }}></i>
                                        {isAr ? `من يعمل في «${meta.ar}» اليوم (${activeDay.uniqueStaffCount})` : `Who Is Working in ${meta.en} Today (${activeDay.uniqueStaffCount})`}
                                    </h4>
                                </div>

                                {activeDay.staffList.length === 0 ? (
                                    <div className="p-6 text-center text-xs font-bold text-rose-700">
                                        {isAr ? `لا يوجد موظفون مجدولون في «${meta.ar}» في هذا اليوم.` : `No staff scheduled in ${meta.en} on this day.`}
                                    </div>
                                ) : (
                                    <>
                                        {/* Shift Grouping Cards */}
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 border-b border-slate-100">
                                            {[
                                                { titleAr: 'الصباح (08:00 – 16:00)', titleEn: 'Morning (08–16)', list: activeDay.morningStaff, cls: 'bg-amber-50/70 border-amber-200 text-amber-900' },
                                                { titleAr: 'المساء (16:00 – 24:00)', titleEn: 'Evening (16–24)', list: activeDay.eveningStaff, cls: 'bg-sky-50/70 border-sky-200 text-sky-900' },
                                                { titleAr: 'الليل (00:00 – 08:00)', titleEn: 'Night (00–08)', list: activeDay.nightStaff, cls: 'bg-indigo-50/70 border-indigo-200 text-indigo-900' },
                                            ].map((grp, gi) => (
                                                <div key={gi} className={`rounded-xl border p-3 ${grp.cls}`}>
                                                    <div className="flex items-center justify-between text-[11px] font-black mb-2">
                                                        <span>{isAr ? grp.titleAr : grp.titleEn}</span>
                                                        <span className="font-mono tabular-nums">{grp.list.length}</span>
                                                    </div>
                                                    {grp.list.length === 0 ? (
                                                        <div className="text-[11px] text-rose-700 font-bold">
                                                            {isAr ? 'فارغة (0 موظفين)' : 'Empty (0 staff)'}
                                                        </div>
                                                    ) : (
                                                        <div className="space-y-1">
                                                            {grp.list.map(st => (
                                                                <div key={st.staffKey} className="text-[11px] font-bold text-slate-900 flex items-center justify-between gap-2">
                                                                    <span className="truncate">{st.name}</span>
                                                                    <span className="text-[10px] font-mono text-slate-600 shrink-0">
                                                                        {st.shifts[0]?.shiftLabel}
                                                                    </span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>

                                        {/* Detailed Table */}
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-xs">
                                                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-[11px]">
                                                    <tr>
                                                        <th className="px-4 py-2 text-start font-black">{isAr ? 'الموظف' : 'Staff'}</th>
                                                        <th className="px-3 py-2 text-start font-bold">{isAr ? 'الفئة' : 'Role'}</th>
                                                        <th className="px-3 py-2 text-start font-bold">{isAr ? 'اسم الوحدة في الجدول' : 'Raw Unit'}</th>
                                                        <th className="px-3 py-2 text-start font-bold">{isAr ? 'المصدر' : 'Source'}</th>
                                                        <th className="px-4 py-2 text-end font-bold">{isAr ? 'وقت الوردية' : 'Shift Window'}</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100">
                                                    {activeDay.staffList.map(st => {
                                                        const catMeta = getCategoryMeta(st.category);
                                                        return st.shifts.map((sh, sIdx) => (
                                                            <tr key={`${st.staffKey}_${sIdx}`} className="hover:bg-slate-50">
                                                                <td className="px-4 py-2 font-black text-slate-900">
                                                                    {st.name}
                                                                    {sh.isCarryOver && (
                                                                        <span className="text-[10px] text-indigo-600 ms-1.5 font-semibold">
                                                                            ({isAr ? 'امتداد من أمس' : 'overnight'})
                                                                        </span>
                                                                    )}
                                                                </td>
                                                                <td className="px-3 py-2 text-slate-700 font-semibold">
                                                                    <span className="inline-flex items-center gap-1.5">
                                                                        <span className="w-2 h-2 rounded-xs" style={{ backgroundColor: catMeta.color }}></span>
                                                                        {isAr ? catMeta.shortAr : catMeta.shortEn}
                                                                    </span>
                                                                </td>
                                                                <td className="px-3 py-2 text-slate-700">{sh.location}</td>
                                                                <td className="px-3 py-2 text-slate-500">
                                                                    {sourceLabel(sh.source, isAr)}
                                                                    {sh.isShortDay ? ` · ${isAr ? '8س' : '8h'}` : ''}
                                                                </td>
                                                                <td className="px-4 py-2 text-end font-mono tabular-nums font-bold text-slate-800">
                                                                    {sh.shiftLabel}
                                                                </td>
                                                            </tr>
                                                        ));
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>
                                    </>
                                )}
                            </div>
                        </>
                    )}

                    {/* ================= TAB 2: WEEK ================= */}
                    {tab === 'week' && (
                        <>
                            {/* Week Picker */}
                            <div className="flex flex-wrap items-center gap-1.5 bg-white border border-slate-200 rounded-xl p-2.5">
                                {weeks.map((wk, idx) => (
                                    <button
                                        key={wk.label}
                                        type="button"
                                        onClick={() => setSelectedWeekIndex(idx)}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer tabular-nums transition-colors ${
                                            selectedWeekIndex === idx
                                                ? 'bg-slate-900 text-white'
                                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                        }`}
                                    >
                                        {wk.label}
                                    </button>
                                ))}
                            </div>

                            {/* Week KPIs */}
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                                    <div className="text-[11px] font-bold text-slate-500">{isAr ? 'تغطية الأسبوع' : 'Week Readiness'}</div>
                                    <div className={`text-2xl font-black mt-1 font-mono tabular-nums ${deepDive.weekSummary.readinessPct >= 90 ? 'text-emerald-700' : deepDive.weekSummary.readinessPct >= 70 ? 'text-amber-700' : 'text-rose-700'}`}>
                                        {deepDive.weekSummary.readinessPct}%
                                    </div>
                                    <div className="text-[10px] text-slate-500 font-semibold">{deepDive.weekSummary.coveredHours}/{deepDive.weekSummary.totalHours} {isAr ? 'ساعة' : 'hrs'}</div>
                                </div>
                                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                                    <div className="text-[11px] font-bold text-slate-500">{isAr ? 'ساعات وأيام العجز' : 'Shortage Hrs / Days'}</div>
                                    <div className={`text-2xl font-black mt-1 font-mono tabular-nums ${deepDive.weekSummary.shortageHours > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                                        {deepDive.weekSummary.shortageHours}h
                                    </div>
                                    <div className="text-[10px] text-slate-500 font-semibold">
                                        {deepDive.weekSummary.shortageDays} {isAr ? 'أيام عجز' : 'gap days'} · {deepDive.weekSummary.zeroDays} {isAr ? 'صفرية' : 'zero'}
                                    </div>
                                </div>
                                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                                    <div className="text-[11px] font-bold text-slate-500">{isAr ? 'متوسط المداومين/يوم' : 'Avg Active / Day'}</div>
                                    <div className="text-2xl font-black mt-1 font-mono tabular-nums" style={{ color: meta.color }}>
                                        {deepDive.weekSummary.avgActivePerDay}
                                    </div>
                                    <div className="text-[10px] text-slate-500 font-semibold">
                                        {isAr ? `ص:${deepDive.weekSummary.avgMorning} · م:${deepDive.weekSummary.avgEvening} · ل:${deepDive.weekSummary.avgNight}` : `M:${deepDive.weekSummary.avgMorning} E:${deepDive.weekSummary.avgEvening} N:${deepDive.weekSummary.avgNight}`}
                                    </div>
                                </div>
                                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                                    <div className="text-[11px] font-bold text-slate-500">{isAr ? 'الذروة / ساعة' : 'Peak / hr'}</div>
                                    <div className="text-2xl font-black mt-1 font-mono tabular-nums text-slate-900">
                                        {deepDive.weekSummary.peakCount}
                                    </div>
                                    <div className="text-[10px] text-slate-500 font-semibold">
                                        {deepDive.weekSummary.worstDay
                                            ? `${isAr ? 'أشد يوم عجز:' : 'Worst:'} ${deepDive.weekSummary.worstDay.date.slice(5)}`
                                            : isAr ? 'تغطية مستقرة' : 'Stable'}
                                    </div>
                                </div>
                            </div>

                            {/* Weekly 7×24 Heatmap */}
                            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                                    <h4 className="text-xs font-black text-slate-900">
                                        {isAr ? `خريطة العجز والتغطية الأسبوعية لـ «${meta.ar}» (يوم × ساعة)` : `Weekly 7×24 Heatmap for ${meta.en}`}
                                    </h4>
                                    <span className="text-[10px] font-bold text-slate-500">
                                        {isAr ? 'اضغط على أي ساعة لفتح تفاصيلها وحلولها' : 'Click any cell to open Day details & solutions'}
                                    </span>
                                </div>
                                <div className="overflow-x-auto p-2">
                                    <table className="w-full text-[11px] border-separate border-spacing-1">
                                        <thead>
                                            <tr>
                                                <th className="px-2.5 py-1.5 text-start font-black text-slate-700 min-w-[115px]">{isAr ? 'اليوم' : 'Day'}</th>
                                                {Array.from({ length: 24 }, (_, h) => (
                                                    <th key={h} className="px-0.5 py-1.5 text-center font-mono tabular-nums text-slate-500 min-w-[26px]">
                                                        {String(h).padStart(2, '0')}
                                                    </th>
                                                ))}
                                                <th className="px-2 py-1.5 text-center font-black text-slate-700 min-w-[52px]">{isAr ? 'العجز' : 'Gap'}</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {deepDive.weekSummary.days.map(d => (
                                                <tr key={d.date}>
                                                    <td className="px-2.5 py-1 font-bold text-slate-900 whitespace-nowrap">
                                                        <button
                                                            type="button"
                                                            onClick={() => jumpToDayAndHour(d.date)}
                                                            className="text-start hover:text-indigo-700 cursor-pointer"
                                                        >
                                                            <div>{isAr ? DAY_NAMES_AR[d.dayOfWeek] : DAY_NAMES_EN[d.dayOfWeek]}</div>
                                                            <div className="text-[10px] text-slate-500 font-mono">{d.date.slice(5)}</div>
                                                        </button>
                                                    </td>
                                                    {d.hourly.map(pt => {
                                                        const cls =
                                                            pt.status === 'no_target'
                                                                ? 'bg-slate-50 text-slate-600 border-slate-200 font-semibold'
                                                                : pt.deficit > 0
                                                                ? 'bg-rose-100 text-rose-900 border-rose-300 font-black'
                                                                : pt.status === 'tight'
                                                                ? 'bg-amber-50 text-amber-800 border-amber-200 font-bold'
                                                                : pt.status === 'peak'
                                                                ? 'bg-indigo-100 text-indigo-900 border-indigo-200 font-black'
                                                                : 'bg-emerald-50 text-emerald-800 border-emerald-200 font-semibold';
                                                        return (
                                                            <td key={pt.hour} className="p-0">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => jumpToDayAndHour(d.date, pt.hour)}
                                                                    className={`w-full py-1 rounded border font-mono tabular-nums cursor-pointer hover:ring-2 hover:ring-slate-900 ${cls}`}
                                                                    title={`${d.date} ${pt.hourLabel}${pt.ruleLabel ? ` (${pt.ruleLabel})` : ''}: ${pt.count}/${pt.target === 0 ? '—' : pt.target}`}
                                                                >
                                                                    {pt.count}
                                                                </button>
                                                            </td>
                                                        );
                                                    })}
                                                    <td className="px-2 py-1 text-center font-mono tabular-nums font-black">
                                                        {d.shortageHoursCount > 0 ? (
                                                            <span className="text-rose-700">{d.shortageHoursCount}h</span>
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

                            {/* Weekly Solutions */}
                            {deepDive.weekSummary.summarySolutions.length > 0 && (
                                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                                    <h4 className="text-xs font-black text-slate-900 flex items-center gap-2">
                                        <i className="fas fa-lightbulb text-amber-500"></i>
                                        {isAr ? `ملخص الحلول المقترحة للأسبوع` : 'Weekly Solutions Summary'}
                                    </h4>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                        {deepDive.weekSummary.summarySolutions.map(sol => (
                                            <SolutionCard key={sol.id} sol={sol} isAr={isAr} />
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Week Day-by-Day Staff & Deficit Table */}
                            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
                                    <h4 className="text-xs font-black text-slate-900">
                                        {isAr ? 'العاملون والعجز لكل يوم في الأسبوع' : 'Daily Staff & Deficit Windows (Week)'}
                                    </h4>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-xs">
                                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-[11px]">
                                            <tr>
                                                <th className="px-3 py-2 text-start font-black">{isAr ? 'اليوم' : 'Day'}</th>
                                                <th className="px-2 py-2 text-center font-bold">{isAr ? 'العدد (ص/م/ل)' : 'Count (M/E/N)'}</th>
                                                <th className="px-3 py-2 text-start font-bold">{isAr ? 'الموظفون العاملون' : 'Assigned Staff'}</th>
                                                <th className="px-3 py-2 text-start font-bold">{isAr ? 'فترات العجز' : 'Deficit Windows'}</th>
                                                <th className="px-3 py-2 text-end font-bold">{isAr ? 'تفاصيل' : 'View'}</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {deepDive.weekSummary.days.map(d => (
                                                <tr key={d.date} className="hover:bg-slate-50">
                                                    <td className="px-3 py-2.5 whitespace-nowrap font-bold text-slate-900">
                                                        <div>{isAr ? DAY_NAMES_AR[d.dayOfWeek] : DAY_NAMES_EN[d.dayOfWeek]}</div>
                                                        <div className="text-[10px] text-slate-500 font-mono">{d.date}</div>
                                                    </td>
                                                    <td className="px-2 py-2.5 text-center font-mono tabular-nums whitespace-nowrap">
                                                        <span className="font-black text-slate-900">{d.uniqueStaffCount}</span>
                                                        <span className="text-[10px] text-slate-500 block">
                                                            {d.morningCount} / {d.eveningCount} / {d.nightCount}
                                                        </span>
                                                    </td>
                                                    <td className="px-3 py-2.5 text-[11px] text-slate-700 leading-relaxed">
                                                        {d.staffList.length > 0
                                                            ? d.staffList.map(s => s.name).join('، ')
                                                            : <span className="text-rose-600 font-bold">{isAr ? 'لا يوجد موظفون' : 'Unstaffed'}</span>}
                                                    </td>
                                                    <td className="px-3 py-2.5">
                                                        {d.shortageWindows.length === 0 ? (
                                                            <span className="text-emerald-700 font-bold">{isAr ? 'مغطى' : 'Covered'}</span>
                                                        ) : (
                                                            <div className="flex flex-wrap gap-1">
                                                                {d.shortageWindows.map((w, wi) => (
                                                                    <button
                                                                        key={wi}
                                                                        type="button"
                                                                        onClick={() => jumpToDayAndHour(d.date, w.startHour)}
                                                                        className="px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-800 text-[10px] font-mono font-bold hover:bg-rose-100 cursor-pointer"
                                                                    >
                                                                        {w.label} (-{w.maxDeficit})
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2.5 text-end">
                                                        <button
                                                            type="button"
                                                            onClick={() => jumpToDayAndHour(d.date, d.shortageWindows[0]?.startHour ?? 9)}
                                                            className="text-xs font-bold text-indigo-700 hover:underline cursor-pointer whitespace-nowrap"
                                                        >
                                                            {isAr ? 'الحلول والتفاصيل' : 'Solutions'}
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </>
                    )}

                    {/* ================= TAB 3: MONTH ================= */}
                    {tab === 'month' && (
                        <>
                            {/* Month KPIs */}
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                                    <div className="text-[11px] font-bold text-slate-500">{isAr ? 'جاهزية الشهر للقسم' : 'Monthly Readiness'}</div>
                                    <div className={`text-2xl font-black mt-1 font-mono tabular-nums ${deepDive.monthSummary.readinessPct >= 90 ? 'text-emerald-700' : deepDive.monthSummary.readinessPct >= 70 ? 'text-amber-700' : 'text-rose-700'}`}>
                                        {deepDive.monthSummary.readinessPct}%
                                    </div>
                                    <div className="text-[10px] text-slate-500 font-semibold">{deepDive.monthSummary.coveredHours}/{deepDive.monthSummary.totalHours} {isAr ? 'ساعة' : 'hrs'}</div>
                                </div>
                                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                                    <div className="text-[11px] font-bold text-slate-500">{isAr ? 'إجمالي ساعات العجز' : 'Total Shortage Hrs'}</div>
                                    <div className={`text-2xl font-black mt-1 font-mono tabular-nums ${deepDive.monthSummary.shortageHours > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                                        {deepDive.monthSummary.shortageHours}h
                                    </div>
                                    <div className="text-[10px] text-slate-500 font-semibold">
                                        {deepDive.monthSummary.shortageDays} {isAr ? 'أيام عجز' : 'gap days'} · {deepDive.monthSummary.zeroDays} {isAr ? 'أيام صفرية' : 'zero days'}
                                    </div>
                                </div>
                                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                                    <div className="text-[11px] font-bold text-slate-500">{isAr ? 'متوسط المداومين/يوم' : 'Avg Daily Staff'}</div>
                                    <div className="text-2xl font-black mt-1 font-mono tabular-nums" style={{ color: meta.color }}>
                                        {deepDive.monthSummary.avgActivePerDay}
                                    </div>
                                    <div className="text-[10px] text-slate-500 font-semibold">
                                        {isAr ? `ص:${deepDive.monthSummary.avgMorning} · م:${deepDive.monthSummary.avgEvening} · ل:${deepDive.monthSummary.avgNight}` : `M:${deepDive.monthSummary.avgMorning} E:${deepDive.monthSummary.avgEvening} N:${deepDive.monthSummary.avgNight}`}
                                    </div>
                                </div>
                                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                                    <div className="text-[11px] font-bold text-slate-500">{isAr ? 'إجمالي المناوبات (شخص-يوم)' : 'Total Staff-Days'}</div>
                                    <div className="text-2xl font-black mt-1 font-mono tabular-nums text-slate-900">
                                        {deepDive.monthSummary.totalStaffDays}
                                    </div>
                                    <div className="text-[10px] text-slate-500 font-semibold">
                                        {isAr ? `أعلى ساعة: ${deepDive.monthSummary.peakCount} · ${deepDive.monthSummary.frequentStaff.length} موظف` : `Peak: ${deepDive.monthSummary.peakCount}/hr · ${deepDive.monthSummary.frequentStaff.length} staff`}
                                    </div>
                                </div>
                            </div>

                            {/* Monthly Trend Chart */}
                            <div className="bg-white border border-slate-200 rounded-xl p-4">
                                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                                    <div>
                                        <h4 className="text-xs font-black text-slate-900">
                                            {isAr ? `مؤشر تغطية «${meta.ar}» طوال الشهر` : `Monthly Coverage Trend for ${meta.en}`}
                                        </h4>
                                        <p className="text-[11px] text-slate-500">
                                            {isAr ? 'اضغط على أي يوم في الرسم لفتح تفاصيله والحلول الخاصة به' : 'Click any point on the chart to inspect that day'}
                                        </p>
                                    </div>
                                </div>
                                <div className="h-[230px] w-full" dir="ltr">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <ComposedChart
                                            data={monthChartData}
                                            margin={{ top: 8, right: 12, left: -16, bottom: 2 }}
                                            onClick={(state: any) => {
                                                if (state && typeof state.activeTooltipIndex === 'number') {
                                                    const row = monthChartData[state.activeTooltipIndex];
                                                    if (row) jumpToDayAndHour(row.date);
                                                }
                                            }}
                                        >
                                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                                            <XAxis dataKey="shortDate" tick={{ fontSize: 10, fill: '#475569', fontWeight: 700 }} />
                                            <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#475569', fontWeight: 700 }} />
                                            <Tooltip
                                                content={({ active, payload }) => {
                                                    if (!active || !payload || !payload[0]) return null;
                                                    const d = payload[0].payload;
                                                    return (
                                                        <div className="bg-slate-900 text-white rounded-xl p-2.5 text-[11px] space-y-1 border border-slate-700" dir={dir}>
                                                            <div className="font-black">{d.date} · {d.dayName}</div>
                                                            <div>{isAr ? `مداومين: ${d.uniqueStaff}` : `Active: ${d.uniqueStaff}`} · {isAr ? `أدنى: ${d.minCount} / أعلى: ${d.maxCount}` : `Min: ${d.minCount} / Max: ${d.maxCount}`}</div>
                                                            <div className={d.shortageHours > 0 ? 'text-rose-300 font-bold' : 'text-emerald-300 font-bold'}>
                                                                {isAr ? `ساعات العجز: ${d.shortageHours}h` : `Shortage: ${d.shortageHours}h`}
                                                            </div>
                                                        </div>
                                                    );
                                                }}
                                            />
                                            <Legend wrapperStyle={{ fontSize: '10px', fontWeight: 700 }} />
                                            {maxPositiveTarget > 0 && (
                                                <ReferenceLine
                                                    y={maxPositiveTarget}
                                                    stroke="#dc2626"
                                                    strokeDasharray="4 4"
                                                />
                                            )}
                                            <Area type="monotone" dataKey="maxCount" name={isAr ? 'الذروة' : 'Peak'} fill={meta.color} fillOpacity={0.14} stroke={meta.color} strokeWidth={2} />
                                            <Line type="monotone" dataKey="avgCount" name={isAr ? 'المتوسط' : 'Avg'} stroke="#0284c7" strokeWidth={2} dot={false} />
                                            <Line
                                                type="monotone"
                                                dataKey="minCount"
                                                name={isAr ? 'أدنى ساعة' : 'Min/hr'}
                                                stroke="#e11d48"
                                                strokeWidth={2}
                                                dot={(props: any) => {
                                                    const { cx, cy, payload } = props;
                                                    if (cx == null || cy == null) return <g key={props.index} />;
                                                    return (
                                                        <circle
                                                            key={props.index}
                                                            cx={cx}
                                                            cy={cy}
                                                            r={payload.hasShortage ? 4 : 2.5}
                                                            fill={payload.hasShortage ? '#dc2626' : '#10b981'}
                                                            stroke="#fff"
                                                            strokeWidth={1.2}
                                                        />
                                                    );
                                                }}
                                            />
                                        </ComposedChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>

                            {/* Recurring Deficit Windows + Strategic Monthly Solutions */}
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                                    <h4 className="text-xs font-black text-slate-900 flex items-center gap-2">
                                        <i className="fas fa-repeat text-rose-600"></i>
                                        {isAr ? 'أكثر أوقات العجز تكراراً بالشهر' : 'Top Recurring Deficit Windows'}
                                    </h4>
                                    {deepDive.monthSummary.recurringWindows.length === 0 ? (
                                        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800">
                                            {isAr ? 'لا يوجد أي عجز متكرر طوال الشهر!' : 'Zero recurring gaps across the month!'}
                                        </div>
                                    ) : (
                                        <div className="space-y-2">
                                            {deepDive.monthSummary.recurringWindows.map((rw, idx) => (
                                                <div key={idx} className="p-2.5 rounded-lg border border-rose-200 bg-rose-50/70 flex items-center justify-between gap-2">
                                                    <div>
                                                        <div className="text-xs font-black font-mono tabular-nums text-rose-900">{rw.label}</div>
                                                        <div className="text-[10px] text-rose-700 font-semibold">
                                                            {isAr ? `أقصى نقص: -${rw.maxDeficit}` : `Max deficit: -${rw.maxDeficit}`}
                                                        </div>
                                                    </div>
                                                    <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black font-mono tabular-nums">
                                                        {rw.daysCount} {isAr ? 'يوم' : 'days'}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <h4 className="text-xs font-black text-slate-900 flex items-center gap-2">
                                            <i className="fas fa-lightbulb text-amber-500"></i>
                                            {isAr ? `خطة وحلول سد العجز في «${meta.ar}» للشهر كامل` : `Monthly Strategic Solutions for ${meta.en}`}
                                        </h4>
                                        {onOpenBulkMonthSolve && deepDive.monthSummary.shortageDays > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    onClose();
                                                    onOpenBulkMonthSolve(modalityKey);
                                                }}
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-black shadow-2xs cursor-pointer transition-colors"
                                            >
                                                <i className="fas fa-wand-magic-sparkles"></i>
                                                <span>
                                                    {isAr
                                                        ? `حل كل أيام العجز بالشهر (${deepDive.monthSummary.shortageDays} يوم) مرة واحدة`
                                                        : `Solve All ${deepDive.monthSummary.shortageDays} Gap Days at Once`}
                                                </span>
                                            </button>
                                        )}
                                    </div>
                                    {deepDive.monthSummary.summarySolutions.length === 0 ? (
                                        <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-600">
                                            {isAr ? 'التغطية ممتازة ولا توجد حلول مطلوبة لهذا الشهر.' : 'Coverage is complete for this month.'}
                                        </div>
                                    ) : (
                                        <div className="space-y-2.5">
                                            {deepDive.monthSummary.summarySolutions.map(sol => (
                                                <SolutionCard key={sol.id} sol={sol} isAr={isAr} />
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Monthly Frequent Staff Roster */}
                            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
                                    <h4 className="text-xs font-black text-slate-900">
                                        {isAr
                                            ? `كل العاملين في «${meta.ar}» خلال الشهر (${deepDive.monthSummary.frequentStaff.length} موظف)`
                                            : `All Staff Assigned to ${meta.en} This Month (${deepDive.monthSummary.frequentStaff.length})`}
                                    </h4>
                                </div>
                                {deepDive.monthSummary.frequentStaff.length === 0 ? (
                                    <div className="p-6 text-center text-xs font-bold text-rose-700">
                                        {isAr ? 'لا يوجد أي موظف مجدول في هذا القسم طوال الشهر.' : 'No staff scheduled in this modality this month.'}
                                    </div>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-xs">
                                            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-[11px]">
                                                <tr>
                                                    <th className="px-4 py-2 text-start font-black">{isAr ? 'الموظف' : 'Staff'}</th>
                                                    <th className="px-3 py-2 text-start font-bold">{isAr ? 'الفئة' : 'Role'}</th>
                                                    <th className="px-3 py-2 text-center font-bold">{isAr ? 'أيام العمل' : 'Days'}</th>
                                                    <th className="px-3 py-2 text-center font-bold">{isAr ? 'صباح' : 'M'}</th>
                                                    <th className="px-3 py-2 text-center font-bold">{isAr ? 'مساء' : 'E'}</th>
                                                    <th className="px-3 py-2 text-center font-bold">{isAr ? 'ليل' : 'N'}</th>
                                                    <th className="px-4 py-2 text-start font-bold">{isAr ? 'الوحدات' : 'Units'}</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {deepDive.monthSummary.frequentStaff.map(st => {
                                                    const catMeta = getCategoryMeta(st.category);
                                                    return (
                                                        <tr key={st.staffKey} className="hover:bg-slate-50">
                                                            <td className="px-4 py-2 font-black text-slate-900">{st.name}</td>
                                                            <td className="px-3 py-2 text-slate-700 font-semibold">
                                                                <span className="inline-flex items-center gap-1.5">
                                                                    <span className="w-2 h-2 rounded-xs" style={{ backgroundColor: catMeta.color }}></span>
                                                                    {isAr ? catMeta.shortAr : catMeta.shortEn}
                                                                </span>
                                                            </td>
                                                            <td className="px-3 py-2 text-center font-mono tabular-nums font-black text-slate-900">{st.daysCount}</td>
                                                            <td className="px-3 py-2 text-center font-mono tabular-nums text-amber-800">{st.morningDays}</td>
                                                            <td className="px-3 py-2 text-center font-mono tabular-nums text-sky-800">{st.eveningDays}</td>
                                                            <td className="px-3 py-2 text-center font-mono tabular-nums text-indigo-800">{st.nightDays}</td>
                                                            <td className="px-4 py-2 text-[11px] text-slate-500">{st.locations.join(' · ')}</td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>

                            {/* Full Month Day-by-Day Table */}
                            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                                    <h4 className="text-xs font-black text-slate-900">
                                        {isAr ? `تفاصيل كل أيام الشهر لقسم «${meta.ar}»` : `Day-by-Day Log for ${meta.en}`}
                                    </h4>
                                    <div className="flex items-center gap-1 p-0.5 bg-white border border-slate-200 rounded-lg">
                                        <button
                                            type="button"
                                            onClick={() => setMonthFilter('all')}
                                            className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${monthFilter === 'all' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}
                                        >
                                            {isAr ? `الكل (${deepDive.monthSummary.days.length})` : `All (${deepDive.monthSummary.days.length})`}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setMonthFilter('shortage')}
                                            className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${monthFilter === 'shortage' ? 'bg-rose-700 text-white' : 'text-rose-700'}`}
                                        >
                                            {isAr ? `العجز فقط (${deepDive.monthSummary.shortageDays})` : `Gaps (${deepDive.monthSummary.shortageDays})`}
                                        </button>
                                    </div>
                                </div>
                                <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
                                    <table className="w-full text-xs">
                                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-[11px] sticky top-0">
                                            <tr>
                                                <th className="px-3 py-2 text-start font-black">{isAr ? 'التاريخ' : 'Date'}</th>
                                                <th className="px-2 py-2 text-center font-bold">{isAr ? 'العدد (ص/م/ل)' : 'M/E/N'}</th>
                                                <th className="px-3 py-2 text-start font-bold">{isAr ? 'العاملون' : 'Staff'}</th>
                                                <th className="px-3 py-2 text-start font-bold">{isAr ? 'فترات العجز' : 'Deficits'}</th>
                                                <th className="px-3 py-2 text-end font-bold">{isAr ? 'إجراء' : 'Open'}</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {visibleMonthDays.map(d => (
                                                <tr key={d.date} className="hover:bg-slate-50">
                                                    <td className="px-3 py-2 whitespace-nowrap font-bold text-slate-900">
                                                        <span className="font-mono">{d.date}</span>
                                                        <span className="text-[10px] text-slate-500 ms-1.5">{isAr ? DAY_NAMES_AR[d.dayOfWeek] : DAY_NAMES_EN[d.dayOfWeek]}</span>
                                                    </td>
                                                    <td className="px-2 py-2 text-center font-mono tabular-nums whitespace-nowrap">
                                                        <span className="font-black text-slate-900">{d.uniqueStaffCount}</span>
                                                        <span className="text-[10px] text-slate-500 ms-1">({d.morningCount}/{d.eveningCount}/{d.nightCount})</span>
                                                    </td>
                                                    <td className="px-3 py-2 text-[11px] text-slate-700 max-w-xs truncate" title={d.staffList.map(s => s.name).join('، ')}>
                                                        {d.staffList.length > 0 ? d.staffList.map(s => s.name).join('، ') : <span className="text-rose-600 font-bold">—</span>}
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        {d.shortageWindows.length === 0 ? (
                                                            <span className="text-emerald-700 font-bold">{isAr ? 'مغطى' : 'OK'}</span>
                                                        ) : (
                                                            <div className="flex flex-wrap gap-1">
                                                                {d.shortageWindows.map((w, wi) => (
                                                                    <button
                                                                        key={wi}
                                                                        type="button"
                                                                        onClick={() => jumpToDayAndHour(d.date, w.startHour)}
                                                                        className="text-[10px] font-mono font-bold text-rose-700 hover:underline cursor-pointer"
                                                                    >
                                                                        {w.label} (-{w.maxDeficit})
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2 text-end">
                                                        <button
                                                            type="button"
                                                            onClick={() => jumpToDayAndHour(d.date, d.shortageWindows[0]?.startHour ?? 9)}
                                                            className="text-xs font-bold text-indigo-700 hover:underline cursor-pointer whitespace-nowrap"
                                                        >
                                                            {isAr ? 'عرض' : 'Inspect'}
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </>
                    )}
                </div>

                {/* Footer */}
                <div className="px-4 sm:px-5 py-3 bg-white border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
                    <div className="text-[11px] text-slate-500 font-semibold">
                        {isAr
                            ? 'يتم حفظ أوقات الذروة والحد الأدنى والتغطية المشتركة لكل قسم تلقائياً، وتُحسب الحلول مباشرة من الجدول الفعلي.'
                            : 'Peak rules, minimums, and shared backup coverage are saved automatically per unit.'}
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black cursor-pointer"
                    >
                        {isAr ? 'إغلاق' : 'Close'}
                    </button>
                </div>
            </div>

            {executingSolution && onApplyDaySolution && activeDay && (
                <ApplySolutionModal
                    isOpen={Boolean(executingSolution)}
                    onClose={() => setExecutingSolution(null)}
                    solution={executingSolution.sol}
                    initialCandidateStaffKey={executingSolution.candidateKey}
                    date={activeDay.date}
                    dayReport={reports.find(r => r.date === activeDay.date) || null}
                    targetModalityKey={modalityKey}
                    targetModalityLabel={deepDive.allRawUnits[0] || (isAr ? meta.ar : meta.en)}
                    availableUnitLocations={
                        availableUnitLocations.length > 0
                            ? availableUnitLocations
                            : Array.from(new Set([...deepDive.allRawUnits, ...switcherOptions.map(m => m.labelAr)]))
                    }
                    allUsers={allUsers}
                    onApply={payload => {
                        onApplyDaySolution(payload);
                        setExecutingSolution(null);
                    }}
                    isAr={isAr}
                    dir={dir}
                />
            )}
        </div>
    );
};

export default ModalityDetailModal;
