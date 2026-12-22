import React, { useMemo, useState } from 'react';
import {
    AbsenceFragileWindow,
    AbsenceRiskReport,
    CategoryFilterKey,
    STAFF_CATEGORIES,
} from '../../utils/coverageAnalytics';

const DAY_NAMES_AR = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const DAY_NAMES_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface AbsenceRiskModalProps {
    isOpen: boolean;
    onClose: () => void;
    riskReport: AbsenceRiskReport;
    scope: 'day' | 'week' | 'month';
    onChangeScope: (next: 'day' | 'week' | 'month') => void;
    categoryFilter: CategoryFilterKey;
    onChangeCategory: (next: CategoryFilterKey) => void;
    visibleCategories: typeof STAFF_CATEGORIES;
    onJumpToModality?: (unitKey: string, date: string, hour: number) => void;
    isAr: boolean;
    dir: 'rtl' | 'ltr';
}

type ModalTab = 'windows' | 'staff' | 'days';

const AbsenceRiskModal: React.FC<AbsenceRiskModalProps> = ({
    isOpen,
    onClose,
    riskReport,
    scope,
    onChangeScope,
    categoryFilter,
    onChangeCategory,
    visibleCategories,
    onJumpToModality,
    isAr,
    dir,
}) => {
    const [tab, setTab] = useState<ModalTab>('windows');
    const [statusFilter, setStatusFilter] = useState<'all' | 'spof' | 'already_short'>('all');
    const [search, setSearch] = useState('');
    const [expandedStaffKey, setExpandedStaffKey] = useState<string | null>(null);

    const allFragileWindows = useMemo<AbsenceFragileWindow[]>(() => {
        const list = [
            ...riskReport.alreadyShortWindows,
            ...riskReport.categorySpofWindows,
            ...riskReport.unitSpofWindows,
        ];
        return list.sort((a, b) => {
            if (a.status !== b.status) return a.status === 'already_short' ? -1 : 1;
            if (a.date !== b.date) return a.date.localeCompare(b.date);
            if (a.isCategoryLevel !== b.isCategoryLevel) return a.isCategoryLevel ? -1 : 1;
            return a.startHour - b.startHour;
        });
    }, [riskReport]);

    const filteredWindows = useMemo(() => {
        const q = search.trim().toLowerCase();
        return allFragileWindows.filter(w => {
            if (statusFilter !== 'all' && w.status !== statusFilter) return false;
            if (!q) return true;
            const unitMatch =
                w.unitLabelAr.toLowerCase().includes(q) ||
                w.unitLabelEn.toLowerCase().includes(q) ||
                w.date.includes(q);
            const staffMatch =
                w.soleStaff.some(s => s.name.toLowerCase().includes(q)) ||
                w.suggestedBackups.some(b => b.name.toLowerCase().includes(q));
            return unitMatch || staffMatch;
        });
    }, [allFragileWindows, statusFilter, search]);

    const filteredStaff = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return riskReport.keyStaff;
        return riskReport.keyStaff.filter(
            s =>
                s.name.toLowerCase().includes(q) ||
                s.affectedUnits.some(
                    u => u.labelAr.toLowerCase().includes(q) || u.labelEn.toLowerCase().includes(q)
                )
        );
    }, [riskReport.keyStaff, search]);

    if (!isOpen) return null;

    const spofWinCount = riskReport.categorySpofWindows.length + riskReport.unitSpofWindows.length;
    const shortWinCount = riskReport.alreadyShortWindows.length;
    const categoryNameMap = new Map(STAFF_CATEGORIES.map(c => [c.key, isAr ? c.ar : c.en]));
    const dayName = (dow: number) => (isAr ? DAY_NAMES_AR[dow] : DAY_NAMES_EN[dow]) || '';

    const scopeLabel =
        scope === 'day'
            ? isAr ? 'اليوم المحدد' : 'Selected Day'
            : scope === 'week'
            ? isAr ? 'الأسبوع المحدد' : 'Selected Week'
            : isAr ? 'الشهر كامل' : 'Full Month';

    return (
        <div
            className="fixed inset-0 z-[10050] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 print:hidden"
            dir={dir}
            onClick={e => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
                {/* Header */}
                <div className="px-5 py-4 bg-gradient-to-l from-amber-600 via-orange-600 to-slate-900 text-white flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h3 className="text-base sm:text-lg font-black flex items-center gap-2">
                            <i className="fas fa-shield-halved text-amber-200"></i>
                            <span>
                                {isAr
                                    ? 'تحليل مخاطر الغياب ونقاط الضعف (لو غاب 1 مين يتأثر؟)'
                                    : 'Absence Risk & Single-Point-of-Failure Analysis'}
                            </span>
                        </h3>
                        <p className="text-xs text-amber-100 font-medium mt-1">
                            {isAr
                                ? `يفحص ${scopeLabel} تلقائياً لتحديد الأوقات التي يكفي غياب موظف واحد فيها لحدوث عجز، ويقترح البدلاء المتاحين فوراً.`
                                : `Automatically scans ${scopeLabel} to flag every window where a single absence triggers a deficit, with suggested backups.`}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer shrink-0"
                        aria-label="Close"
                    >
                        <i className="fas fa-times"></i>
                    </button>
                </div>

                {/* Controls Strip */}
                <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
                            {(
                                [
                                    { id: 'day', ar: 'اليوم', en: 'Day' },
                                    { id: 'week', ar: 'الأسبوع', en: 'Week' },
                                    { id: 'month', ar: 'الشهر', en: 'Month' },
                                ] as const
                            ).map(sc => (
                                <button
                                    key={sc.id}
                                    type="button"
                                    onClick={() => onChangeScope(sc.id)}
                                    className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer transition-colors ${
                                        scope === sc.id
                                            ? 'bg-slate-900 text-white'
                                            : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                    {isAr ? sc.ar : sc.en}
                                </button>
                            ))}
                        </div>

                        <select
                            value={categoryFilter}
                            onChange={e => onChangeCategory(e.target.value as CategoryFilterKey)}
                            className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-amber-200 cursor-pointer"
                        >
                            <option value="all">{isAr ? 'جميع الفئات (حسب الأقسام)' : 'All Categories (By Unit)'}</option>
                            {visibleCategories.map(cat => (
                                <option key={cat.key} value={cat.key}>
                                    {isAr ? cat.ar : cat.en}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="relative flex-1 min-w-[180px] max-w-xs">
                        <i className="fas fa-search absolute right-3 top-2.5 text-slate-400 text-xs"></i>
                        <input
                            type="text"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder={isAr ? 'ابحث باسم موظف أو قسم أو تاريخ...' : 'Search staff, unit, or date...'}
                            className="w-full bg-white border border-slate-200 rounded-lg py-1.5 pr-8 pl-3 text-xs font-bold outline-none focus:ring-2 focus:ring-amber-200"
                        />
                    </div>
                </div>

                {/* KPI Summary Row */}
                <div className="px-5 py-3 bg-white border-b border-slate-100 grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5">
                        <div className="text-[11px] font-bold text-amber-800">
                            {isAr ? 'ساعات على الحافة (لو غاب 1)' : 'Fragile Hours (1-away)'}
                        </div>
                        <div className="text-xl font-black text-amber-700 font-mono tabular-nums mt-0.5">
                            {riskReport.spofHours}h
                        </div>
                    </div>
                    <div className="rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-2.5">
                        <div className="text-[11px] font-bold text-rose-800">
                            {isAr ? 'عجز حالي الآن' : 'Current Deficit Hours'}
                        </div>
                        <div className="text-xl font-black text-rose-700 font-mono tabular-nums mt-0.5">
                            {riskReport.alreadyShortHours}h
                        </div>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
                        <div className="text-[11px] font-bold text-emerald-800">
                            {isAr ? 'ساعات آمنة (بها فائض)' : 'Safe Buffer Hours'}
                        </div>
                        <div className="text-xl font-black text-emerald-700 font-mono tabular-nums mt-0.5">
                            {riskReport.safeHours}h
                        </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                        <div className="text-[11px] font-bold text-slate-600">
                            {isAr ? 'نسبة الهشاشة عند الغياب' : 'Fragility Ratio'}
                        </div>
                        <div className="text-xl font-black text-slate-900 font-mono tabular-nums mt-0.5">
                            {riskReport.riskPct}%
                        </div>
                    </div>
                </div>

                {/* Inner Tabs */}
                <div className="px-5 pt-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => setTab('windows')}
                            className={`px-3.5 py-2 text-xs font-black border-b-2 transition-colors cursor-pointer ${
                                tab === 'windows'
                                    ? 'border-amber-600 text-amber-800'
                                    : 'border-transparent text-slate-500 hover:text-slate-800'
                            }`}
                        >
                            {isAr ? `الأوقات الحرجة (${spofWinCount + shortWinCount})` : `Vulnerable Windows (${spofWinCount + shortWinCount})`}
                        </button>
                        <button
                            type="button"
                            onClick={() => setTab('staff')}
                            className={`px-3.5 py-2 text-xs font-black border-b-2 transition-colors cursor-pointer ${
                                tab === 'staff'
                                    ? 'border-amber-600 text-amber-800'
                                    : 'border-transparent text-slate-500 hover:text-slate-800'
                            }`}
                        >
                            {isAr ? `الموظفون الأكثر حساسية (${riskReport.keyStaff.length})` : `Key Staff Impact (${riskReport.keyStaff.length})`}
                        </button>
                        <button
                            type="button"
                            onClick={() => setTab('days')}
                            className={`px-3.5 py-2 text-xs font-black border-b-2 transition-colors cursor-pointer ${
                                tab === 'days'
                                    ? 'border-amber-600 text-amber-800'
                                    : 'border-transparent text-slate-500 hover:text-slate-800'
                            }`}
                        >
                            {isAr ? `أخطر الأيام (${riskReport.riskiestDays.length})` : `Riskiest Days (${riskReport.riskiestDays.length})`}
                        </button>
                    </div>

                    {tab === 'windows' && (
                        <div className="flex items-center gap-1 pb-2">
                            {(
                                [
                                    { id: 'all', ar: 'الكل', en: 'All' },
                                    { id: 'spof', ar: `على الحافة (${spofWinCount})`, en: `1-Away (${spofWinCount})` },
                                    { id: 'already_short', ar: `عجز حالي (${shortWinCount})`, en: `Short (${shortWinCount})` },
                                ] as const
                            ).map(f => (
                                <button
                                    key={f.id}
                                    type="button"
                                    onClick={() => setStatusFilter(f.id)}
                                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer border transition-colors ${
                                        statusFilter === f.id
                                            ? 'bg-slate-900 text-white border-slate-900'
                                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                    }`}
                                >
                                    {isAr ? f.ar : f.en}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* Body */}
                <div className="p-5 overflow-y-auto flex-1 bg-slate-50/60 space-y-3">
                    {tab === 'windows' && (
                        <>
                            {filteredWindows.length === 0 ? (
                                <div className="py-12 text-center bg-white rounded-2xl border border-dashed border-slate-200">
                                    <i className="fas fa-shield-check text-3xl text-emerald-500 mb-2"></i>
                                    <p className="text-sm font-black text-slate-700">
                                        {isAr
                                            ? 'ممتاز! لا توجد نقاط ضعف حرجة أو عجز مطابق في هذه الفترة.'
                                            : 'Great! No fragile windows or deficits match the current filter.'}
                                    </p>
                                    <p className="text-xs text-slate-500 mt-1">
                                        {isAr
                                            ? 'جميع الساعات المطلوبة لديها احتياطي إضافي يتحمل غياب موظف واحد على الأقل.'
                                            : 'All targeted hours have backup margin to absorb at least one absence.'}
                                    </p>
                                </div>
                            ) : (
                                filteredWindows.slice(0, 120).map(win => {
                                    const isShort = win.status === 'already_short';
                                    return (
                                        <div
                                            key={win.id}
                                            className={`bg-white rounded-xl border p-4 space-y-3 shadow-2xs ${
                                                isShort ? 'border-rose-200' : 'border-amber-200'
                                            }`}
                                        >
                                            <div className="flex flex-wrap items-start justify-between gap-2">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span
                                                        className="w-2.5 h-2.5 rounded-full shrink-0"
                                                        style={{ backgroundColor: win.unitColor }}
                                                    />
                                                    <span className="text-sm font-black text-slate-900">
                                                        {isAr ? win.unitLabelAr : win.unitLabelEn}
                                                    </span>
                                                    <span
                                                        className={`text-[11px] font-black px-2 py-0.5 rounded-md border ${
                                                            isShort
                                                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                                                : 'bg-amber-50 text-amber-800 border-amber-200'
                                                        }`}
                                                    >
                                                        {isShort
                                                            ? isAr
                                                                ? `عجز حالي (${win.minCount}/${win.target})`
                                                                : `Shortage (${win.minCount}/${win.target})`
                                                            : isAr
                                                            ? `على الحافة — غياب 1 يسبب عجز (${win.minCount}/${win.target})`
                                                            : `Fragile — 1 absence breaks (${win.minCount}/${win.target})`}
                                                    </span>
                                                </div>

                                                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-600 tabular-nums">
                                                    <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-700">
                                                        {dayName(win.dayOfWeek)} · {win.date}
                                                    </span>
                                                    <span className="bg-slate-900 text-white px-2 py-0.5 rounded font-mono">
                                                        {win.label} ({win.durationHours}h)
                                                    </span>
                                                    {!win.isCategoryLevel && onJumpToModality && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                onClose();
                                                                onJumpToModality(win.unitKey, win.date, win.startHour);
                                                            }}
                                                            className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-2 py-0.5 rounded cursor-pointer"
                                                        >
                                                            {isAr ? 'فتح القسم' : 'Open Unit'}
                                                        </button>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                                                {/* Who causes deficit if absent */}
                                                <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-2.5">
                                                    <div className="text-[11px] font-black text-slate-600 mb-1.5 flex items-center gap-1.5">
                                                        <i className={`fas ${isShort ? 'fa-user-clock text-rose-600' : 'fa-triangle-exclamation text-amber-600'}`}></i>
                                                        <span>
                                                            {isShort
                                                                ? isAr ? 'الموجودون حالياً (لا يوجد بديل كافٍ):' : 'Currently assigned (short):'
                                                                : isAr ? 'لو غاب أي واحد منهم يحدث عجز فوراً:' : 'If any of these is absent, deficit occurs:'}
                                                        </span>
                                                    </div>
                                                    {win.soleStaff.length === 0 ? (
                                                        <span className="text-[11px] text-rose-600 font-bold">
                                                            {isAr ? 'لا يوجد أي موظف مجدول في هذه الفترة!' : 'No staff scheduled in this window!'}
                                                        </span>
                                                    ) : (
                                                        <div className="flex flex-wrap gap-1.5">
                                                            {win.soleStaff.map(s => (
                                                                <span
                                                                    key={s.staffKey}
                                                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-800 font-bold text-[11px]"
                                                                >
                                                                    <span>{s.name}</span>
                                                                    <span className="text-[10px] text-slate-400">
                                                                        ({categoryNameMap.get(s.category) || s.category})
                                                                    </span>
                                                                </span>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>

                                                {/* Suggested Backups */}
                                                <div className="rounded-lg bg-emerald-50/50 border border-emerald-200/80 p-2.5">
                                                    <div className="text-[11px] font-black text-emerald-800 mb-1.5 flex items-center gap-1.5">
                                                        <i className="fas fa-user-plus text-emerald-600"></i>
                                                        <span>
                                                            {isAr ? 'بدلاء مقترحون لتقليل المخاطرة:' : 'Suggested backups:'}
                                                        </span>
                                                    </div>
                                                    {win.suggestedBackups.length === 0 ? (
                                                        <span className="text-[11px] text-slate-500 font-medium">
                                                            {isAr
                                                                ? 'لا يوجد بديل متاح من الأوف أو الفائض لهذا الوقت (جرّب ربط وحدة احتياطية).'
                                                                : 'No off-duty or surplus backup available for this slot.'}
                                                        </span>
                                                    ) : (
                                                        <div className="flex flex-wrap gap-1.5">
                                                            {win.suggestedBackups.map(b => (
                                                                <span
                                                                    key={`${b.source}_${b.staffKey}`}
                                                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-emerald-200 text-emerald-900 font-bold text-[11px]"
                                                                    title={
                                                                        b.source === 'surplus'
                                                                            ? isAr ? `فائض في ${b.fromUnit}` : `Surplus in ${b.fromUnit}`
                                                                            : isAr ? 'في يوم أوف' : 'Off duty'
                                                                    }
                                                                >
                                                                    <span>{b.name}</span>
                                                                    <span className="text-[10px] text-emerald-700">
                                                                        {b.source === 'surplus'
                                                                            ? isAr ? `(فائض: ${b.fromUnit})` : `(Surplus: ${b.fromUnit})`
                                                                            : isAr ? '(أوف)' : '(Off)'}
                                                                    </span>
                                                                    {b.experienced && (
                                                                        <span className="text-[9px] font-black bg-emerald-100 text-emerald-800 px-1 rounded">
                                                                            {isAr ? 'خبرة' : 'Exp'}
                                                                        </span>
                                                                    )}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                            {filteredWindows.length > 120 && (
                                <p className="text-center text-xs font-bold text-slate-500 py-2">
                                    {isAr
                                        ? `يتم عرض أول 120 فترة من أصل ${filteredWindows.length} — استخدم البحث أو اختر أسبوعاً/يوماً للتفاصيل الكاملة.`
                                        : `Showing first 120 of ${filteredWindows.length} windows — use search or switch to Day/Week scope.`}
                                </p>
                            )}
                        </>
                    )}

                    {tab === 'staff' && (
                        <>
                            {filteredStaff.length === 0 ? (
                                <div className="py-12 text-center bg-white rounded-2xl border border-dashed border-slate-200 text-sm font-bold text-slate-500">
                                    {isAr
                                        ? 'لا يوجد موظفون يتسبب غيابهم الفردي في عجز مباشر خلال هذه الفترة.'
                                        : 'No single employee absence triggers an immediate deficit in this period.'}
                                </div>
                            ) : (
                                filteredStaff.map((person, idx) => {
                                    const isOpenRow = expandedStaffKey === person.staffKey;
                                    return (
                                        <div
                                            key={person.staffKey}
                                            className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs"
                                        >
                                            <button
                                                type="button"
                                                onClick={() => setExpandedStaffKey(isOpenRow ? null : person.staffKey)}
                                                className="w-full p-4 flex flex-wrap items-center justify-between gap-3 text-start hover:bg-slate-50 transition-colors cursor-pointer"
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <span className="w-7 h-7 rounded-lg bg-amber-100 text-amber-800 text-xs font-black flex items-center justify-center shrink-0 font-mono">
                                                        {idx + 1}
                                                    </span>
                                                    <div className="min-w-0">
                                                        <div className="text-sm font-black text-slate-900 truncate">
                                                            {person.name}
                                                            <span className="text-xs font-bold text-slate-500 mx-2">
                                                                ({categoryNameMap.get(person.category) || person.category})
                                                            </span>
                                                        </div>
                                                        <div className="flex flex-wrap gap-1.5 mt-1">
                                                            {person.affectedUnits.slice(0, 4).map(u => (
                                                                <span
                                                                    key={u.key}
                                                                    className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700"
                                                                >
                                                                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: u.color }} />
                                                                    <span>{isAr ? u.labelAr : u.labelEn}</span>
                                                                    <span className="font-mono text-slate-500">{u.hours}h</span>
                                                                </span>
                                                            ))}
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-3 shrink-0">
                                                    <div className="text-end">
                                                        <div className="text-sm font-black text-amber-700 font-mono tabular-nums">
                                                            {person.criticalHours}h
                                                        </div>
                                                        <div className="text-[10px] font-bold text-slate-500">
                                                            {isAr
                                                                ? `${person.criticalDays} يوم يتأثر بغيابه`
                                                                : `${person.criticalDays} day(s) impacted`}
                                                        </div>
                                                    </div>
                                                    <i className={`fas ${isOpenRow ? 'fa-chevron-up' : 'fa-chevron-down'} text-slate-400 text-xs`}></i>
                                                </div>
                                            </button>

                                            {isOpenRow && (
                                                <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3 space-y-1.5">
                                                    <div className="text-[11px] font-black text-slate-600 mb-2">
                                                        {isAr
                                                            ? `الأوقات التي يحدث فيها عجز فورياً لو غاب «${person.name}»:`
                                                            : `Windows that flip into deficit if ${person.name} is absent:`}
                                                    </div>
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                        {person.sampleWindows.map((sw, sIdx) => (
                                                            <div
                                                                key={`${sw.date}_${sw.unitKey}_${sIdx}`}
                                                                className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs"
                                                            >
                                                                <div className="min-w-0">
                                                                    <div className="font-black text-slate-800 truncate">
                                                                        {isAr ? sw.unitLabelAr : sw.unitLabelEn}
                                                                    </div>
                                                                    <div className="text-[11px] text-slate-500 font-mono">
                                                                        {sw.date} · {sw.label}
                                                                    </div>
                                                                </div>
                                                                <div className="flex items-center gap-1.5 shrink-0">
                                                                    <span className="text-[10px] font-black bg-amber-50 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded font-mono">
                                                                        {sw.ratio}
                                                                    </span>
                                                                    {!sw.isCategoryLevel && onJumpToModality && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => {
                                                                                onClose();
                                                                                onJumpToModality(sw.unitKey, sw.date, sw.startHour);
                                                                            }}
                                                                            className="text-[10px] font-bold text-indigo-700 hover:underline cursor-pointer"
                                                                        >
                                                                            {isAr ? 'فتح' : 'View'}
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })
                            )}
                        </>
                    )}

                    {tab === 'days' && (
                        <>
                            {riskReport.riskiestDays.length === 0 ? (
                                <div className="py-12 text-center bg-white rounded-2xl border border-dashed border-slate-200 text-sm font-bold text-slate-500">
                                    {isAr ? 'لا توجد أيام خطرة في هذه الفترة.' : 'No risky days in this period.'}
                                </div>
                            ) : (
                                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                                    <table className="w-full text-xs">
                                        <thead className="bg-slate-100 text-slate-700">
                                            <tr>
                                                <th className="px-4 py-2.5 text-start font-black">{isAr ? 'اليوم والتاريخ' : 'Day & Date'}</th>
                                                <th className="px-3 py-2.5 text-center font-black">{isAr ? 'عجز حالي' : 'Current Deficit'}</th>
                                                <th className="px-3 py-2.5 text-center font-black">{isAr ? 'على الحافة (لو غاب 1)' : 'Fragile (1-away)'}</th>
                                                <th className="px-3 py-2.5 text-center font-black">{isAr ? 'أقسام/فئات متأثرة' : 'Affected Units'}</th>
                                                <th className="px-3 py-2.5 text-center font-black">{isAr ? 'درجة الخطورة' : 'Risk Level'}</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {riskReport.riskiestDays.map(d => {
                                                const highRisk = d.alreadyShortHours > 0 || d.spofHours >= 12;
                                                return (
                                                    <tr key={d.date} className="hover:bg-slate-50">
                                                        <td className="px-4 py-2.5 font-bold text-slate-800 tabular-nums">
                                                            {dayName(d.dayOfWeek)} · {d.date}
                                                        </td>
                                                        <td className="px-3 py-2.5 text-center font-mono font-black text-rose-700">
                                                            {d.alreadyShortHours > 0 ? `${d.alreadyShortHours}h` : '—'}
                                                        </td>
                                                        <td className="px-3 py-2.5 text-center font-mono font-black text-amber-700">
                                                            {d.spofHours > 0 ? `${d.spofHours}h` : '—'}
                                                        </td>
                                                        <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-700">
                                                            {d.affectedUnitsCount}
                                                        </td>
                                                        <td className="px-3 py-2.5 text-center">
                                                            <span
                                                                className={`px-2 py-0.5 rounded text-[10px] font-black border ${
                                                                    highRisk
                                                                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                                                                        : 'bg-amber-50 text-amber-800 border-amber-200'
                                                                }`}
                                                            >
                                                                {highRisk
                                                                    ? isAr ? 'حرج' : 'High'
                                                                    : isAr ? 'تنبيه' : 'Moderate'}
                                                            </span>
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

                {/* Footer */}
                <div className="px-5 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-500">
                        {isAr
                            ? 'يعتمد الحساب على الحد الأدنى المضبوط لكل فئة ولكل قسم، ويمكن تعديله في أي وقت من لوحة الأهداف أو إعدادات القسم.'
                            : 'Computed dynamically from your active category targets and unit time rules.'}
                    </span>
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                    >
                        {isAr ? 'إغلاق' : 'Close'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default AbsenceRiskModal;
