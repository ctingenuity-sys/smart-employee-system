import React, { useMemo, useState } from 'react';
import { CommonDuty, ExtendedScheduleConfig, ExtendedTrimMode, ModalityColumn, User } from '../../types';
import {
    applyScenarioToExtendedConfig,
    COVERAGE_PRESETS,
    CoverageWindow,
    DayPriorityLevel,
    formatHour12,
    formatHourRange,
    RotationScenario,
    ScenarioBadgeKey,
    ShiftPatternKey,
    solveExtendedRotations,
    WORKDAY_NAMES_AR,
    WORKDAY_NAMES_EN,
} from '../../utils/extendedRotationOptimizer';

interface RotationOptimizerModalProps {
    isOpen: boolean;
    onClose: () => void;
    config: ExtendedScheduleConfig;
    allUsers: User[];
    globalStartDate: string;
    globalEndDate: string;
    generalColumns?: ModalityColumn[];
    commonDuties?: CommonDuty[];
    locations?: Array<{ id?: string; name: string }>;
    unitSuggestions: string[];
    isAr: boolean;
    onApply: (nextConfig: ExtendedScheduleConfig, summaryText: string) => void;
}

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => h);
const END_HOUR_OPTIONS = Array.from({ length: 24 }, (_, i) => i + 1);

const PATTERN_OPTIONS: Array<{
    key: ShiftPatternKey;
    labelAr: string;
    labelEn: string;
    hintAr: string;
    hintEn: string;
}> = [
    {
        key: 'p_12x4',
        labelAr: '12 ساعة (4 أيام + يومان أوف)',
        labelEn: '12h (4 work + 2 OFF)',
        hintAr: 'أكبر عدد أيام راحة أسبوعياً',
        hintEn: 'Most weekly OFF days',
    },
    {
        key: 'p_10x4_8x1',
        labelAr: '10س × 4 + يوم 8س + أوف',
        labelEn: '4×10h + 1×8h + 1 OFF',
        hintAr: 'النظام الممتد المعتمد',
        hintEn: 'Standard extended pattern',
    },
    {
        key: 'p_8x6',
        labelAr: '8 ساعات (6 أيام عمل)',
        labelEn: '8h (6 workdays)',
        hintAr: 'أقل إرهاق بدني للموظف',
        hintEn: 'Lowest shift fatigue',
    },
    {
        key: 'p_hybrid_person',
        labelAr: 'مختلط للموظف (2×12س + 3×8س + أوف)',
        labelEn: 'Mixed/Staff (2×12h + 3×8h + OFF)',
        hintAr: 'يغطي الذروة بأيام طويلة مع راحة',
        hintEn: 'Covers peaks with 2 long days',
    },
];

const BADGE_META: Record<
    ScenarioBadgeKey,
    { ar: string; en: string; cls: string; icon: string }
> = {
    perfect: {
        ar: 'يحقق الشرط 100%',
        en: '100% Goal Met',
        cls: 'bg-emerald-100 text-emerald-800 border-emerald-300',
        icon: 'fa-check-circle',
    },
    best_coverage: {
        ar: 'الأفضل تغطية',
        en: 'Best Coverage',
        cls: 'bg-indigo-100 text-indigo-800 border-indigo-300',
        icon: 'fa-trophy',
    },
    most_off: {
        ar: 'أكثر أيام أوف',
        en: 'Most OFF Days',
        cls: 'bg-sky-100 text-sky-800 border-sky-300',
        icon: 'fa-umbrella-beach',
    },
    smart_hybrid: {
        ar: 'نظام مختلط ذكي',
        en: 'Smart Hybrid',
        cls: 'bg-violet-100 text-violet-800 border-violet-300',
        icon: 'fa-layer-group',
    },
    least_fatigue: {
        ar: 'أقل إرهاق',
        en: 'Least Fatigue',
        cls: 'bg-amber-100 text-amber-900 border-amber-300',
        icon: 'fa-heart',
    },
};

const COLOR_DOT: Record<string, string> = {
    sky: 'bg-sky-500',
    indigo: 'bg-indigo-500',
    amber: 'bg-amber-500',
    emerald: 'bg-emerald-500',
};

const RotationOptimizerModal: React.FC<RotationOptimizerModalProps> = ({
    isOpen,
    onClose,
    config,
    allUsers,
    globalStartDate,
    globalEndDate,
    unitSuggestions,
    isAr,
    onApply,
}) => {
    const assignedStaffCount = useMemo(
        () => config.groups.reduce((s, g) => s + g.staffIds.length, 0),
        [config.groups]
    );

    const [unitName, setUnitName] = useState<string>(
        isAr ? 'الأشعة العادية (X-Ray)' : 'Plain X-Ray'
    );
    const [staffCount, setStaffCount] = useState<number>(
        assignedStaffCount >= 2 ? assignedStaffCount : 6
    );
    const [targetWeeklyHours, setTargetWeeklyHours] = useState<number>(48);

    const [windows, setWindows] = useState<CoverageWindow[]>([
        { id: 'w_am', label: isAr ? 'الذروة الصباحية' : 'Morning Peak', startHour: 8, endHour: 16, minStaff: 3, critical: true },
        { id: 'w_pm', label: isAr ? 'الفترة المسائية' : 'Evening', startHour: 16, endHour: 22, minStaff: 2, critical: true },
    ]);
    const [dayPriority, setDayPriority] = useState<DayPriorityLevel[]>([
        'normal', 'normal', 'normal', 'normal', 'normal', 'normal',
    ]);
    const [peakExtraStaff, setPeakExtraStaff] = useState<number>(1);
    const [allowedPatterns, setAllowedPatterns] = useState<ShiftPatternKey[]>([
        'p_12x4',
        'p_10x4_8x1',
        'p_8x6',
        'p_hybrid_person',
    ]);
    const [allowTeamHybrid, setAllowTeamHybrid] = useState<boolean>(true);
    const [preferConsecutiveOff, setPreferConsecutiveOff] = useState<boolean>(false);
    const [rotateOffWeekly, setRotateOffWeekly] = useState<boolean>(config.autoRotateOffDay ?? true);
    const [trimMode, setTrimMode] = useState<ExtendedTrimMode>(config.trimPreference || 'trim_end');
    const [expandedScenarioId, setExpandedScenarioId] = useState<string | null>(null);
    const [filterTab, setFilterTab] = useState<'all' | '12h' | 'hybrid' | '10h_8h'>('all');

    const result = useMemo(() => {
        if (!isOpen) return null;
        return solveExtendedRotations({
            unitName,
            staffCount,
            targetWeeklyHours,
            windows,
            dayPriority,
            peakExtraStaff,
            allowedPatterns,
            allowTeamHybrid,
            preferConsecutiveOff,
            rotateOffWeekly,
            trimMode,
        });
    }, [
        isOpen,
        unitName,
        staffCount,
        targetWeeklyHours,
        windows,
        dayPriority,
        peakExtraStaff,
        allowedPatterns,
        allowTeamHybrid,
        preferConsecutiveOff,
        rotateOffWeekly,
        trimMode,
    ]);

    const visibleScenarios = useMemo(() => {
        if (!result) return [];
        if (filterTab === 'all') return result.scenarios;
        if (filterTab === '12h') {
            return result.scenarios.filter(s => s.category === 'pure_12' || s.employees.some(e => e.patternKey === 'p_12x4'));
        }
        if (filterTab === 'hybrid') {
            return result.scenarios.filter(s => s.category === 'team_hybrid' || s.category === 'mixed_person');
        }
        return result.scenarios.filter(s => s.category === 'pure_10' || s.category === 'pure_8');
    }, [result, filterTab]);

    if (!isOpen || !result) return null;

    const togglePattern = (key: ShiftPatternKey) => {
        setAllowedPatterns(prev => {
            if (prev.includes(key)) {
                if (prev.length === 1) return prev;
                return prev.filter(k => k !== key);
            }
            return [...prev, key];
        });
    };

    const toggleDayPriority = (idx: number) => {
        setDayPriority(prev =>
            prev.map((lvl, i) => (i === idx ? (lvl === 'peak' ? 'normal' : 'peak') : lvl))
        );
    };

    const handleAddWindow = () => {
        setWindows(prev => [
            ...prev,
            {
                id: `w_${Date.now()}`,
                label: isAr ? `فترة ${prev.length + 1}` : `Window ${prev.length + 1}`,
                startHour: 22,
                endHour: 8,
                minStaff: 1,
                critical: false,
            },
        ]);
    };

    const handleUpdateWindow = (id: string, patch: Partial<CoverageWindow>) => {
        setWindows(prev => prev.map(w => (w.id === id ? { ...w, ...patch } : w)));
    };

    const handleRemoveWindow = (id: string) => {
        if (windows.length <= 1) return;
        setWindows(prev => prev.filter(w => w.id !== id));
    };

    const applyPreset = (presetId: string) => {
        const preset = COVERAGE_PRESETS.find(p => p.id === presetId);
        if (!preset) return;
        const primaryMin = Math.max(1, windows[0]?.minStaff || 3);
        setWindows(preset.buildWindows(primaryMin));
    };

    const handleApplyScenario = (sc: RotationScenario) => {
        const nextCfg = applyScenarioToExtendedConfig(
            sc,
            config,
            allUsers,
            globalStartDate,
            globalEndDate,
            unitName,
            rotateOffWeekly
        );
        const appliedStaff = Math.min(assignedStaffCount, sc.employees.length);
        const msg = isAr
            ? assignedStaffCount === 0
                ? `تم تطبيق خطة «${sc.titleAr}» وتجهيز الفترات (${sc.employees.length} موظف مستهدف) — اسحب الأسماء لإكمال التوليد`
                : `تم تطبيق «${sc.titleAr}» وتوزيع ${appliedStaff} موظف بتغطية ${sc.fulfillmentPct}%`
            : assignedStaffCount === 0
            ? `Applied "${sc.titleEn}" (${sc.employees.length} target slots). Drag staff to generate.`
            : `Applied "${sc.titleEn}" for ${appliedStaff} staff (${sc.fulfillmentPct}% coverage met).`;
        onApply(nextCfg, msg);
        onClose();
    };

    const dayNames = isAr ? WORKDAY_NAMES_AR : WORKDAY_NAMES_EN;
    const anyPeakDays = dayPriority.some(d => d === 'peak');

    return (
        <div
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4 print:hidden"
            dir={isAr ? 'rtl' : 'ltr'}
            onClick={onClose}
        >
            <div
                className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-[1280px] max-h-[92vh] flex flex-col overflow-hidden"
                onClick={e => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-5 py-3.5 bg-gradient-to-l from-indigo-900 via-slate-900 to-indigo-950 text-white flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-indigo-500/25 border border-indigo-400/35 flex items-center justify-center shrink-0">
                            <i className="fas fa-wand-magic-sparkles text-amber-300 text-lg"></i>
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-sm sm:text-base font-black truncate">
                                {isAr
                                    ? 'مُقترح الروتيشن الذكي — أفضل توزيع يحقق الحد الأدنى'
                                    : 'Smart Rotation Optimizer — Best Coverage Solver'}
                            </h3>
                            <p className="text-[11px] text-slate-300 truncate">
                                {isAr
                                    ? 'حدّد أقل عدد مطلوب وأوقات الذروة لنحسب لك كل الطرق الممكنة (12س + 10س + 8س + مختلط) ونرتب لك الأفضل'
                                    : 'Set minimum staffing & peak hours to compare 12h, 10h+8h, 8h, and mixed rotations automatically'}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-8 h-8 rounded-lg hover:bg-white/15 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer shrink-0"
                    >
                        <i className="fas fa-times"></i>
                    </button>
                </div>

                {/* Body: Controls (Sidebar/Top) + Ranked Solutions */}
                <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
                    {/* Controls Column */}
                    <div className="lg:col-span-5 xl:col-span-4 border-b lg:border-b-0 lg:border-e border-slate-200 bg-slate-50/80 overflow-y-auto p-4 space-y-4">
                        {/* Unit + Staff + Weekly Hours */}
                        <div className="space-y-2.5 bg-white border border-slate-200 rounded-xl p-3">
                            <div className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                                <i className="fas fa-sliders text-indigo-600"></i>
                                <span>{isAr ? '1. بيانات القسم والفريق' : '1. Unit & Team Setup'}</span>
                            </div>

                            <div>
                                <label className="block text-[10.5px] font-bold text-slate-500 mb-1">
                                    {isAr ? 'القسم / مكان العمل' : 'Target Unit / Location'}
                                </label>
                                <input
                                    type="text"
                                    list="optimizer-unit-list"
                                    value={unitName}
                                    onChange={e => setUnitName(e.target.value)}
                                    placeholder={isAr ? 'مثال: الأشعة العادية / CT Scan' : 'e.g. X-Ray / CT Scan'}
                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-200"
                                />
                                <datalist id="optimizer-unit-list">
                                    {Array.from(
                                        new Map(
                                            [
                                                isAr ? 'الأشعة العادية (X-Ray)' : 'Plain X-Ray',
                                                'CT Scan',
                                                'MRI',
                                                'Ultrasound',
                                                'ER Radiology',
                                                'Portable',
                                                ...unitSuggestions,
                                            ]
                                                .map(u => u.trim())
                                                .filter(Boolean)
                                                .map(u => [u.toLowerCase(), u])
                                        ).values()
                                    ).map(u => (
                                        <option key={`sug_${u.toLowerCase()}`} value={u} />
                                    ))}
                                </datalist>
                            </div>

                            <div className="grid grid-cols-2 gap-2.5">
                                <div>
                                    <label className="block text-[10.5px] font-bold text-slate-500 mb-1">
                                        {isAr ? 'عدد الموظفين المتاحين' : 'Available Staff'}
                                    </label>
                                    <div className="flex items-center gap-1">
                                        <input
                                            type="number"
                                            min={1}
                                            max={40}
                                            value={staffCount}
                                            onChange={e =>
                                                setStaffCount(Math.max(1, Math.min(40, parseInt(e.target.value, 10) || 1)))
                                            }
                                            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-black text-center tabular-nums"
                                        />
                                        {assignedStaffCount > 0 && assignedStaffCount !== staffCount && (
                                            <button
                                                type="button"
                                                onClick={() => setStaffCount(assignedStaffCount)}
                                                className="px-2 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-black shrink-0 cursor-pointer hover:bg-indigo-100"
                                                title={isAr ? 'استخدام عدد الموظفين المضافين حالياً' : 'Sync with currently assigned staff'}
                                            >
                                                {assignedStaffCount}
                                            </button>
                                        )}
                                    </div>
                                    <div className="text-[9.5px] text-slate-500 mt-0.5 tabular-nums">
                                        {isAr
                                            ? `المضاف حالياً: ${assignedStaffCount}`
                                            : `Currently assigned: ${assignedStaffCount}`}
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-[10.5px] font-bold text-slate-500 mb-1">
                                        {isAr ? 'ساعات الأسبوع / موظف' : 'Weekly Hours / Staff'}
                                    </label>
                                    <select
                                        value={targetWeeklyHours}
                                        onChange={e => setTargetWeeklyHours(Number(e.target.value))}
                                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-black text-slate-800"
                                    >
                                        <option value={40}>40 {isAr ? 'ساعة' : 'hrs'}</option>
                                        <option value={44}>44 {isAr ? 'ساعة' : 'hrs'}</option>
                                        <option value={48}>48 {isAr ? 'ساعة (قياسي)' : 'hrs (std)'}</option>
                                        <option value={54}>54 {isAr ? 'ساعة' : 'hrs'}</option>
                                    </select>
                                </div>
                            </div>
                        </div>

                        {/* Coverage Time Windows */}
                        <div className="space-y-2.5 bg-white border border-slate-200 rounded-xl p-3">
                            <div className="flex items-center justify-between gap-2">
                                <div className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                                    <i className="fas fa-clock text-indigo-600"></i>
                                    <span>{isAr ? '2. أوقات الذروة وأقل عدد مطلوب' : '2. Peak Windows & Minimum Staff'}</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleAddWindow}
                                    className="text-[10.5px] font-black text-indigo-700 hover:text-indigo-900 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-lg cursor-pointer"
                                >
                                    <i className="fas fa-plus me-1"></i>
                                    {isAr ? 'فترة' : 'Window'}
                                </button>
                            </div>

                            {/* Quick Presets */}
                            <div className="flex flex-wrap gap-1.5">
                                {COVERAGE_PRESETS.map(pr => (
                                    <button
                                        key={pr.id}
                                        type="button"
                                        onClick={() => applyPreset(pr.id)}
                                        className="px-2 py-1 rounded-lg text-[10px] font-bold bg-slate-100 hover:bg-indigo-100 hover:text-indigo-800 text-slate-700 border border-slate-200 cursor-pointer transition-colors"
                                    >
                                        {isAr ? pr.labelAr : pr.labelEn}
                                    </button>
                                ))}
                            </div>

                            <div className="space-y-2">
                                {windows.map(w => (
                                    <div
                                        key={w.id}
                                        className="p-2 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5"
                                    >
                                        <div className="flex items-center gap-1.5">
                                            <input
                                                type="text"
                                                value={w.label}
                                                onChange={e => handleUpdateWindow(w.id, { label: e.target.value })}
                                                className="flex-1 bg-white border border-slate-200 rounded px-2 py-1 text-[11px] font-bold text-slate-800 min-w-0"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => handleUpdateWindow(w.id, { critical: !w.critical })}
                                                className={`px-1.5 py-1 rounded text-[9.5px] font-black border cursor-pointer shrink-0 ${
                                                    w.critical
                                                        ? 'bg-rose-50 text-rose-700 border-rose-300'
                                                        : 'bg-white text-slate-500 border-slate-200'
                                                }`}
                                                title={isAr ? 'تحديد هذه الفترة كأولوية قصوى' : 'Mark as critical priority'}
                                            >
                                                {w.critical ? (isAr ? 'حرج' : 'Critical') : (isAr ? 'عادي' : 'Normal')}
                                            </button>
                                            {windows.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveWindow(w.id)}
                                                    className="text-rose-400 hover:text-rose-600 px-1 cursor-pointer"
                                                >
                                                    <i className="fas fa-trash text-[10px]"></i>
                                                </button>
                                            )}
                                        </div>

                                        <div className="grid grid-cols-3 gap-1.5 text-[10.5px]">
                                            <div>
                                                <span className="text-[9.5px] font-bold text-slate-400 block">
                                                    {isAr ? 'من' : 'From'}
                                                </span>
                                                <select
                                                    value={w.startHour}
                                                    onChange={e =>
                                                        handleUpdateWindow(w.id, { startHour: Number(e.target.value) })
                                                    }
                                                    className="w-full bg-white border border-slate-200 rounded px-1.5 py-1 font-bold"
                                                >
                                                    {HOUR_OPTIONS.map(h => (
                                                        <option key={h} value={h}>
                                                            {formatHour12(h, isAr)}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div>
                                                <span className="text-[9.5px] font-bold text-slate-400 block">
                                                    {isAr ? 'إلى' : 'To'}
                                                </span>
                                                <select
                                                    value={w.endHour}
                                                    onChange={e =>
                                                        handleUpdateWindow(w.id, { endHour: Number(e.target.value) })
                                                    }
                                                    className="w-full bg-white border border-slate-200 rounded px-1.5 py-1 font-bold"
                                                >
                                                    {END_HOUR_OPTIONS.map(h => (
                                                        <option key={h} value={h}>
                                                            {h === 24 ? (isAr ? '12ص (24)' : '12a (24)') : formatHour12(h, isAr)}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div>
                                                <span className="text-[9.5px] font-bold text-slate-400 block">
                                                    {isAr ? 'أقل عدد' : 'Min Staff'}
                                                </span>
                                                <input
                                                    type="number"
                                                    min={1}
                                                    max={20}
                                                    value={w.minStaff}
                                                    onChange={e =>
                                                        handleUpdateWindow(w.id, {
                                                            minStaff: Math.max(1, Math.min(20, parseInt(e.target.value, 10) || 1)),
                                                        })
                                                    }
                                                    className="w-full bg-white border border-indigo-300 rounded px-1.5 py-1 font-black text-center text-indigo-800 tabular-nums"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Peak Days Selector */}
                            <div className="pt-2 border-t border-slate-100 space-y-1.5">
                                <div className="flex items-center justify-between text-[10.5px]">
                                    <span className="font-bold text-slate-600">
                                        {isAr ? 'أيام ضغط أعلى (اختياري):' : 'Heavier peak days (optional):'}
                                    </span>
                                    {anyPeakDays && (
                                        <select
                                            value={peakExtraStaff}
                                            onChange={e => setPeakExtraStaff(Number(e.target.value))}
                                            className="bg-amber-50 border border-amber-300 rounded px-1.5 py-0.5 text-[10px] font-black text-amber-900"
                                        >
                                            <option value={1}>+1 {isAr ? 'موظف' : 'staff'}</option>
                                            <option value={2}>+2 {isAr ? 'موظف' : 'staff'}</option>
                                        </select>
                                    )}
                                </div>
                                <div className="grid grid-cols-6 gap-1">
                                    {dayNames.map((dn, idx) => {
                                        const isPeak = dayPriority[idx] === 'peak';
                                        return (
                                            <button
                                                key={dn}
                                                type="button"
                                                onClick={() => toggleDayPriority(idx)}
                                                className={`py-1 rounded-lg text-[10px] font-black border cursor-pointer transition-all ${
                                                    isPeak
                                                        ? 'bg-amber-500 text-white border-amber-600'
                                                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                                }`}
                                            >
                                                {dn}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>

                        {/* Shift Patterns */}
                        <div className="space-y-2 bg-white border border-slate-200 rounded-xl p-3">
                            <div className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                                <i className="fas fa-shapes text-indigo-600"></i>
                                <span>{isAr ? '3. أنظمة الشفتات المسموح دمجها' : '3. Allowed Shift Patterns'}</span>
                            </div>
                            <div className="space-y-1.5">
                                {PATTERN_OPTIONS.map(opt => {
                                    const checked = allowedPatterns.includes(opt.key);
                                    return (
                                        <label
                                            key={opt.key}
                                            className={`flex items-start gap-2 p-2 rounded-lg border cursor-pointer transition-colors ${
                                                checked
                                                    ? 'bg-indigo-50/70 border-indigo-300'
                                                    : 'bg-slate-50 border-slate-200 opacity-75'
                                            }`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={checked}
                                                onChange={() => togglePattern(opt.key)}
                                                className="mt-0.5 w-3.5 h-3.5 rounded text-indigo-600"
                                            />
                                            <div className="min-w-0">
                                                <div className="text-[11px] font-black text-slate-800 leading-tight">
                                                    {isAr ? opt.labelAr : opt.labelEn}
                                                </div>
                                                <div className="text-[9.5px] font-semibold text-slate-500">
                                                    {isAr ? opt.hintAr : opt.hintEn}
                                                </div>
                                            </div>
                                        </label>
                                    );
                                })}
                            </div>

                            <div className="pt-2 border-t border-slate-100 space-y-1.5 text-[11px] font-bold text-slate-700">
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={allowTeamHybrid}
                                        onChange={e => setAllowTeamHybrid(e.target.checked)}
                                        className="w-3.5 h-3.5 rounded text-indigo-600"
                                    />
                                    <span>
                                        {isAr
                                            ? 'اسمح بدمج أكثر من نظام بين الموظفين (مثلاً: جزء 12س وجزء 10س)'
                                            : 'Allow hybrid team mixes (e.g. some 12h + some 10h)'}
                                    </span>
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={preferConsecutiveOff}
                                        onChange={e => setPreferConsecutiveOff(e.target.checked)}
                                        className="w-3.5 h-3.5 rounded text-indigo-600"
                                    />
                                    <span>
                                        {isAr
                                            ? 'يفضّل يومين أوف متتاليين (لنظام 12 ساعة)'
                                            : 'Prefer consecutive OFF days (for 12h)'}
                                    </span>
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={rotateOffWeekly}
                                        onChange={e => setRotateOffWeekly(e.target.checked)}
                                        className="w-3.5 h-3.5 rounded text-indigo-600"
                                    />
                                    <span>
                                        {isAr
                                            ? 'تدوير أيام الأوف أسبوعياً بين الموظفين'
                                            : 'Rotate OFF days weekly'}
                                    </span>
                                </label>
                                <div className="flex items-center justify-between pt-1">
                                    <span className="text-[10.5px] text-slate-500">
                                        {isAr ? 'تقليص اليوم القصير:' : 'Short day trim:'}
                                    </span>
                                    <select
                                        value={trimMode}
                                        onChange={e => setTrimMode(e.target.value as ExtendedTrimMode)}
                                        className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-[10.5px] font-bold"
                                    >
                                        <option value="trim_end">{isAr ? 'من النهاية' : 'Trim end'}</option>
                                        <option value="trim_start">{isAr ? 'من البداية' : 'Trim start'}</option>
                                    </select>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Results Column */}
                    <div className="lg:col-span-7 xl:col-span-8 overflow-y-auto p-4 space-y-3.5 bg-white">
                        {/* Feasibility Summary Strip */}
                        <div
                            className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
                                result.isStaffSufficient
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                                    : 'bg-amber-50 border-amber-300 text-amber-950'
                            }`}
                        >
                            <div className="flex items-start gap-2.5">
                                <i
                                    className={`fas mt-0.5 text-base ${
                                        result.isStaffSufficient
                                            ? 'fa-circle-check text-emerald-600'
                                            : 'fa-triangle-exclamation text-amber-600'
                                    }`}
                                ></i>
                                <div className="space-y-0.5">
                                    <div className="font-black">
                                        {result.isStaffSufficient
                                            ? isAr
                                                ? `العدد الحالي (${staffCount} موظف) كافٍ رياضياً لتغطية كل الفترات المطلوبة`
                                                : `${staffCount} staff is mathematically sufficient to cover all windows`
                                            : isAr
                                            ? `العدد الحالي (${staffCount} موظف) أقل من الحد الرياضي المطلوب (${result.theoreticalMinStaff} موظف)`
                                            : `${staffCount} staff is below the mathematical minimum (${result.theoreticalMinStaff} needed)`}
                                    </div>
                                    <div className="text-[11px] font-semibold opacity-85 tabular-nums">
                                        {isAr
                                            ? `المطلوب أسبوعياً: ${result.requiredPersonHoursPerWeek} س | المتاح: ${result.availablePersonHoursPerWeek} س | أقل عدد مقترح: ${result.theoreticalMinStaff} موظف`
                                            : `Required: ${result.requiredPersonHoursPerWeek}h/wk | Available: ${result.availablePersonHoursPerWeek}h/wk | Suggested Min: ${result.theoreticalMinStaff}`}
                                    </div>
                                </div>
                            </div>

                            {!result.isStaffSufficient && (
                                <button
                                    type="button"
                                    onClick={() => setStaffCount(result.theoreticalMinStaff)}
                                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-black cursor-pointer shrink-0"
                                >
                                    {isAr
                                        ? `جرّب ${result.theoreticalMinStaff} موظف`
                                        : `Try ${result.theoreticalMinStaff} staff`}
                                </button>
                            )}
                        </div>

                        {/* Result Filter Tabs */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap gap-1.5">
                                {[
                                    { id: 'all' as const, ar: `كل المقترحات (${result.scenarios.length})`, en: `All (${result.scenarios.length})` },
                                    { id: 'hybrid' as const, ar: 'مختلط (12+10+8)', en: 'Hybrid Mixes' },
                                    { id: '12h' as const, ar: 'يتضمن 12 ساعة', en: 'Includes 12h' },
                                    { id: '10h_8h' as const, ar: '10س / 8س فقط', en: '10h / 8h Only' },
                                ].map(tab => (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setFilterTab(tab.id)}
                                        className={`px-3 py-1 rounded-lg text-[11px] font-black border cursor-pointer transition-all ${
                                            filterTab === tab.id
                                                ? 'bg-slate-900 text-white border-slate-900'
                                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                        }`}
                                    >
                                        {isAr ? tab.ar : tab.en}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Scenarios List */}
                        <div className="space-y-3">
                            {visibleScenarios.length === 0 ? (
                                <div className="p-8 text-center text-xs font-bold text-slate-500 border border-dashed border-slate-300 rounded-xl">
                                    {isAr
                                        ? 'لا توجد خطط مطابقة لهذا التصنيف حسب الأنظمة المفعّلة.'
                                        : 'No scenarios match this filter.'}
                                </div>
                            ) : (
                                visibleScenarios.map((sc, rankIdx) => {
                                    const isExpanded =
                                        expandedScenarioId === sc.id ||
                                        (expandedScenarioId === null && rankIdx === 0);
                                    const minActualOverall = sc.windowResults.length
                                        ? Math.min(...sc.windowResults.map(w => w.actualMin))
                                        : 0;
                                    const goalMet = sc.fulfillmentPct === 100 && sc.worstDeficit === 0;

                                    return (
                                        <div
                                            key={sc.id}
                                            className={`border rounded-2xl overflow-hidden transition-all ${
                                                goalMet
                                                    ? 'border-emerald-300 shadow-xs'
                                                    : 'border-slate-200'
                                            }`}
                                        >
                                            {/* Scenario Header */}
                                            <div className="p-3.5 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                <div className="space-y-1.5 min-w-0">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <span className="w-6 h-6 rounded-lg bg-slate-900 text-white text-[10.5px] font-black flex items-center justify-center shrink-0 tabular-nums">
                                                            {rankIdx + 1}
                                                        </span>
                                                        <h4 className="text-xs sm:text-sm font-black text-slate-900">
                                                            {isAr ? sc.titleAr : sc.titleEn}
                                                        </h4>
                                                        {sc.badges.map(b => {
                                                            const meta = BADGE_META[b];
                                                            return (
                                                                <span
                                                                    key={b}
                                                                    className={`px-2 py-0.5 rounded-md border text-[9.5px] font-black inline-flex items-center gap-1 ${meta.cls}`}
                                                                >
                                                                    <i className={`fas ${meta.icon} text-[8.5px]`}></i>
                                                                    {isAr ? meta.ar : meta.en}
                                                                </span>
                                                            );
                                                        })}
                                                    </div>
                                                    <p className="text-[11px] font-semibold text-slate-600 leading-relaxed">
                                                        {isAr ? sc.summaryAr : sc.summaryEn}
                                                    </p>
                                                </div>

                                                <div className="flex items-center gap-2 shrink-0">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setExpandedScenarioId(isExpanded ? '__none__' : sc.id)
                                                        }
                                                        className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer"
                                                    >
                                                        <i className={`fas ${isExpanded ? 'fa-chevron-up' : 'fa-table'} me-1`}></i>
                                                        {isExpanded
                                                            ? isAr ? 'إخفاء' : 'Hide'
                                                            : isAr ? 'التفاصيل' : 'Details'}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleApplyScenario(sc)}
                                                        className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-black cursor-pointer shadow-2xs inline-flex items-center gap-1.5"
                                                    >
                                                        <i className="fas fa-check"></i>
                                                        {isAr ? 'تطبيق على الجدول' : 'Apply to Schedule'}
                                                    </button>
                                                </div>
                                            </div>

                                            {/* KPI Strip */}
                                            <div className="px-3.5 py-2 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] bg-white">
                                                <div className="flex items-center justify-between bg-slate-50 px-2.5 py-1.5 rounded-lg">
                                                    <span className="text-slate-500 font-bold">
                                                        {isAr ? 'تحقيق الشرط:' : 'Goal Met:'}
                                                    </span>
                                                    <span
                                                        className={`font-black tabular-nums ${
                                                            goalMet
                                                                ? 'text-emerald-700'
                                                                : sc.fulfillmentPct >= 80
                                                                ? 'text-amber-700'
                                                                : 'text-rose-700'
                                                        }`}
                                                    >
                                                        {sc.fulfillmentPct}%
                                                    </span>
                                                </div>
                                                <div className="flex items-center justify-between bg-slate-50 px-2.5 py-1.5 rounded-lg">
                                                    <span className="text-slate-500 font-bold">
                                                        {isAr ? 'أقل تغطية:' : 'Min On Duty:'}
                                                    </span>
                                                    <span className="font-black text-slate-900 tabular-nums">
                                                        {minActualOverall}
                                                    </span>
                                                </div>
                                                <div className="flex items-center justify-between bg-slate-50 px-2.5 py-1.5 rounded-lg">
                                                    <span className="text-slate-500 font-bold">
                                                        {isAr ? 'أوف/موظف:' : 'OFF/Staff:'}
                                                    </span>
                                                    <span className="font-black text-sky-700 tabular-nums">
                                                        {sc.avgOffDaysPerEmployee} {isAr ? 'يوم' : 'd'}
                                                    </span>
                                                </div>
                                                <div className="flex items-center justify-between bg-slate-50 px-2.5 py-1.5 rounded-lg">
                                                    <span className="text-slate-500 font-bold">
                                                        {isAr ? 'ساعات/أسبوع:' : 'Hrs/Wk:'}
                                                    </span>
                                                    <span className="font-black text-indigo-700 tabular-nums">
                                                        {sc.avgWeeklyHours}{isAr ? 'س' : 'h'}
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Per-Window Coverage Breakdown */}
                                            <div className="px-3.5 py-2 border-t border-slate-100 flex flex-wrap gap-2 bg-white">
                                                {sc.windowResults.map(wr => {
                                                    const ok = wr.actualMin >= wr.requiredMin;
                                                    return (
                                                        <div
                                                            key={wr.windowId}
                                                            className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-bold flex items-center gap-1.5 tabular-nums ${
                                                                ok
                                                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                                                    : 'bg-rose-50 border-rose-200 text-rose-900'
                                                            }`}
                                                        >
                                                            <i className={`fas ${ok ? 'fa-check' : 'fa-exclamation-circle'} text-[9.5px]`}></i>
                                                            <span>{wr.label}</span>
                                                            <span className="opacity-70">
                                                                ({formatHourRange(wr.startHour, wr.endHour, isAr)}):
                                                            </span>
                                                            <span className="font-black">
                                                                {isAr ? `مطلوب ${wr.requiredMin}` : `min ${wr.requiredMin}`} → {wr.actualMin}–{wr.actualMax}
                                                            </span>
                                                            <span className="opacity-80">({wr.fulfillmentPct}%)</span>
                                                        </div>
                                                    );
                                                })}
                                            </div>

                                            {/* Expanded Details: Weekly Pattern Matrix + 24h Peak Heatmap */}
                                            {isExpanded && (
                                                <div className="p-3.5 border-t border-slate-200 bg-slate-50/40 space-y-3">
                                                    {/* Sat–Thu Employee Matrix */}
                                                    <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white">
                                                        <table className="w-full text-[10.5px] border-collapse">
                                                            <thead>
                                                                <tr className="bg-slate-800 text-white">
                                                                    <th className="px-2.5 py-1.5 text-start font-black">
                                                                        {isAr ? 'الموظف / النمط' : 'Staff / Pattern'}
                                                                    </th>
                                                                    <th className="px-1.5 py-1.5 text-center font-black w-14">
                                                                        {isAr ? 'ساعات' : 'Hrs'}
                                                                    </th>
                                                                    {dayNames.map(d => (
                                                                        <th key={d} className="px-1.5 py-1.5 text-center font-black min-w-[68px]">
                                                                            {d}
                                                                        </th>
                                                                    ))}
                                                                </tr>
                                                            </thead>
                                                            <tbody className="divide-y divide-slate-100">
                                                                {sc.employees.map((emp, idx) => {
                                                                    const realName =
                                                                        (() => {
                                                                            const flatIds = config.groups.flatMap(g => g.staffIds);
                                                                            const uid = flatIds[idx];
                                                                            if (!uid) return null;
                                                                            return allUsers.find(u => u.id === uid)?.name || null;
                                                                        })();
                                                                    return (
                                                                        <tr key={idx} className="hover:bg-slate-50">
                                                                            <td className="px-2.5 py-1.5">
                                                                                <div className="flex items-center gap-1.5">
                                                                                    <span className={`w-2 h-2 rounded-full shrink-0 ${COLOR_DOT[emp.colorClass] || 'bg-indigo-500'}`}></span>
                                                                                    <span className="font-black text-slate-800 truncate max-w-[140px]">
                                                                                        {realName || `${isAr ? 'موظف' : 'Staff'} #${idx + 1}`}
                                                                                    </span>
                                                                                </div>
                                                                                <div className="text-[9.5px] font-bold text-slate-500">
                                                                                    {isAr ? emp.patternLabelAr : emp.patternLabelEn}
                                                                                </div>
                                                                            </td>
                                                                            <td className="px-1.5 py-1.5 text-center font-black text-indigo-700 tabular-nums">
                                                                                {emp.weeklyHours}{isAr ? 'س' : 'h'}
                                                                                <div className="text-[9px] text-rose-600 font-bold">
                                                                                    {emp.offDaysCount} OFF
                                                                                </div>
                                                                            </td>
                                                                            {emp.days.map((dSlot, dIdx) => {
                                                                                if (dSlot.kind === 'off') {
                                                                                    return (
                                                                                        <td
                                                                                            key={dIdx}
                                                                                            className="px-1 py-1 text-center bg-rose-50 text-rose-700 font-black border-s border-slate-100"
                                                                                        >
                                                                                            OFF
                                                                                        </td>
                                                                                    );
                                                                                }
                                                                                const cls =
                                                                                    dSlot.hours >= 12
                                                                                        ? 'bg-violet-50 text-violet-900'
                                                                                        : dSlot.hours >= 10
                                                                                        ? 'bg-sky-50 text-sky-900'
                                                                                        : 'bg-emerald-50 text-emerald-900';
                                                                                return (
                                                                                    <td
                                                                                        key={dIdx}
                                                                                        className={`px-1 py-1 text-center border-s border-slate-100 tabular-nums ${cls}`}
                                                                                    >
                                                                                        <div className="font-black text-[10px] leading-tight">
                                                                                            {dSlot.hours}{isAr ? 'س' : 'h'}
                                                                                        </div>
                                                                                        <div className="text-[8.5px] font-bold opacity-80 leading-tight whitespace-nowrap">
                                                                                            {formatHourRange(dSlot.startHour, dSlot.endHour, isAr)}
                                                                                        </div>
                                                                                    </td>
                                                                                );
                                                                            })}
                                                                        </tr>
                                                                    );
                                                                })}
                                                            </tbody>
                                                        </table>
                                                    </div>

                                                    {/* Compact 24h Coverage Heatmap (Minimum across Sat–Thu per Hour) */}
                                                    <div className="space-y-1">
                                                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold text-slate-600">
                                                            <span>
                                                                {isAr
                                                                    ? 'أقل تغطية خلال الأسبوع في كل ساعة (0–23):'
                                                                    : 'Worst-case weekly coverage per hour (0–23):'}
                                                            </span>
                                                            <div className="flex items-center gap-2">
                                                                <span className="inline-flex items-center gap-1">
                                                                    <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500"></span>
                                                                    {isAr ? 'محقق' : 'Met'}
                                                                </span>
                                                                <span className="inline-flex items-center gap-1">
                                                                    <span className="w-2.5 h-2.5 rounded-sm bg-amber-400"></span>
                                                                    {isAr ? 'ناقص 1' : '-1'}
                                                                </span>
                                                                <span className="inline-flex items-center gap-1">
                                                                    <span className="w-2.5 h-2.5 rounded-sm bg-rose-500"></span>
                                                                    {isAr ? 'عجز أكبر' : 'Short'}
                                                                </span>
                                                            </div>
                                                        </div>
                                                        <div className="grid grid-cols-12 sm:grid-cols-[repeat(24,minmax(0,1fr))] gap-[2px]">
                                                            {HOUR_OPTIONS.map(h => {
                                                                let minCov = Infinity;
                                                                let maxReq = 0;
                                                                for (let d = 0; d < 6; d++) {
                                                                    if (sc.hourlyCoverage[d][h] < minCov) {
                                                                        minCov = sc.hourlyCoverage[d][h];
                                                                    }
                                                                    if (sc.hourlyRequired[d][h] > maxReq) {
                                                                        maxReq = sc.hourlyRequired[d][h];
                                                                    }
                                                                }
                                                                const cellCls =
                                                                    maxReq === 0
                                                                        ? 'bg-slate-100 text-slate-400'
                                                                        : minCov >= maxReq
                                                                        ? 'bg-emerald-500 text-white'
                                                                        : minCov === maxReq - 1
                                                                        ? 'bg-amber-400 text-slate-950'
                                                                        : 'bg-rose-500 text-white';
                                                                return (
                                                                    <div
                                                                        key={h}
                                                                        className={`rounded-[3px] py-1 text-center leading-none tabular-nums ${cellCls}`}
                                                                        title={`${String(h).padStart(2, '0')}:00 — ${isAr ? 'أقل تغطية' : 'Min'}: ${minCov} / ${isAr ? 'مطلوب' : 'Req'}: ${maxReq}`}
                                                                    >
                                                                        <div className="text-[9px] font-black">
                                                                            {minCov}
                                                                        </div>
                                                                        <div className="text-[7px] opacity-80 mt-0.5">
                                                                            {h}
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default RotationOptimizerModal;
