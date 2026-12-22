import React, { useEffect, useMemo, useState } from 'react';
import { DailyCoverageReport, ModalityKey, STAFF_CATEGORIES, StaffCategoryKey } from '../../utils/coverageAnalytics';
import {
    evaluateRebalancePlan,
    generateScheduleRebalancePlan,
    RebalanceAction,
    RebalanceDatasetInput,
    RebalanceSimulationResult,
} from '../../utils/scheduleRebalancer';

interface RebalanceScheduleModalProps {
    isOpen: boolean;
    onClose: () => void;
    datasetInput: RebalanceDatasetInput;
    baseReports?: DailyCoverageReport[];
    initialFocusModalityKey?: ModalityKey | null;
    onOpenCrossCoverageRules?: () => void;
    onApplyActions: (selectedActions: RebalanceAction[], summary: RebalanceSimulationResult) => void;
    isAr: boolean;
    dir: 'rtl' | 'ltr';
}

const getCategoryMeta = (cat: StaffCategoryKey) =>
    STAFF_CATEGORIES.find(c => c.key === cat) || STAFF_CATEGORIES[STAFF_CATEGORIES.length - 1];

const kindMeta = (kind: RebalanceAction['kind'], isAr: boolean) => {
    switch (kind) {
        case 'adjust_general_shift':
            return {
                label: isAr ? 'تعديل وقت وردية' : 'Shift Time Adjust',
                cls: 'bg-amber-100 text-amber-800 border-amber-200',
                icon: 'fa-clock',
            };
        case 'move_general':
            return {
                label: isAr ? 'نقل في الجدول العام' : 'General Move',
                cls: 'bg-indigo-100 text-indigo-800 border-indigo-200',
                icon: 'fa-right-left',
            };
        case 'move_extended_day':
            return {
                label: isAr ? 'تعديل يوم بالورديات الممتدة' : 'Extended Day Move',
                cls: 'bg-teal-100 text-teal-800 border-teal-200',
                icon: 'fa-calendar-day',
            };
        case 'swap_extended_off':
            return {
                label: isAr ? 'تبديل يوم أوف' : 'OFF Day Swap',
                cls: 'bg-sky-100 text-sky-800 border-sky-200',
                icon: 'fa-arrows-rotate',
            };
    }
};

export const RebalanceScheduleModal: React.FC<RebalanceScheduleModalProps> = ({
    isOpen,
    onClose,
    datasetInput,
    baseReports,
    initialFocusModalityKey = null,
    onOpenCrossCoverageRules,
    onApplyActions,
    isAr,
    dir,
}) => {
    const [actions, setActions] = useState<RebalanceAction[]>([]);
    const [filterKind, setFilterKind] = useState<'all' | 'general' | 'extended'>('all');
    const [focusModalityKey, setFocusModalityKey] = useState<ModalityKey | null>(initialFocusModalityKey);

    useEffect(() => {
        if (!isOpen) return;
        setFocusModalityKey(initialFocusModalityKey || null);
    }, [isOpen, initialFocusModalityKey]);

    // Generate optimal full-month plan whenever modal opens, focus changes, or cross-coverage rules update
    useEffect(() => {
        if (!isOpen) return;
        const plan = generateScheduleRebalancePlan(datasetInput, baseReports, focusModalityKey);
        setActions(plan.actions);
        setFilterKind('all');
    }, [isOpen, focusModalityKey, datasetInput.crossCoverageConfig]);

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isOpen, onClose]);

    // Live simulation reflecting user's checkboxes
    const simulation = useMemo<RebalanceSimulationResult | null>(() => {
        if (!isOpen) return null;
        return evaluateRebalancePlan(datasetInput, actions, baseReports);
    }, [isOpen, datasetInput, actions, baseReports]);

    if (!isOpen || !simulation) return null;

    const selectedCount = actions.filter(a => a.selected).length;
    const generalCount = actions.filter(a => a.kind === 'move_general' || a.kind === 'adjust_general_shift').length;
    const extendedCount = actions.filter(a => a.kind === 'move_extended_day' || a.kind === 'swap_extended_off').length;

    const visibleActions = actions.filter(a => {
        if (filterKind === 'general') return a.kind === 'move_general' || a.kind === 'adjust_general_shift';
        if (filterKind === 'extended') return a.kind === 'move_extended_day' || a.kind === 'swap_extended_off';
        return true;
    });

    const toggleAction = (id: string) => {
        setActions(prev => prev.map(a => (a.id === id ? { ...a, selected: !a.selected } : a)));
    };

    const setAllSelected = (val: boolean) => {
        setActions(prev => prev.map(a => ({ ...a, selected: val })));
    };

    const handleConfirmApply = () => {
        const picked = actions.filter(a => a.selected);
        if (picked.length === 0) return;
        onApplyActions(picked, simulation);
        onClose();
    };

    const hasRulesConfigured = simulation.modalityMetrics.length > 0;

    return (
        <div
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4 print:hidden"
            dir={dir}
            onClick={onClose}
        >
            <div
                className="bg-slate-50 border border-slate-200 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden"
                onClick={e => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-l from-slate-900 to-indigo-950 text-white flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center text-lg shrink-0">
                            <i className="fas fa-wand-magic-sparkles"></i>
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-base sm:text-lg font-black tracking-tight truncate">
                                {focusModalityKey
                                    ? isAr
                                        ? 'حل كل أيام العجز في الشهر للقسم المحدد مرة واحدة'
                                        : 'Solve Full-Month Deficit for Selected Unit'
                                    : isAr
                                    ? 'إعادة تعيين الجدول لسد العجز تلقائياً (كل الأقسام)'
                                    : 'Auto-Rebalance Full Month (All Units)'}
                            </h3>
                            <p className="text-[11px] text-white/80 truncate mt-0.5">
                                {isAr
                                    ? 'معاينة التعديلات المقترحة قبل التطبيق — يمكنك اختيار قسم واحد أو كل الأقسام معاً، مع احترام قواعد التغطية بين الأقسام.'
                                    : 'Preview exact Before → After changes for one unit or all units, strictly following your cross-coverage rules.'}
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        {onOpenCrossCoverageRules && (
                            <button
                                type="button"
                                onClick={onOpenCrossCoverageRules}
                                className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                            >
                                <i className="fas fa-diagram-project text-teal-300"></i>
                                <span>{isAr ? 'قواعد التغطية' : 'Coverage Rules'}</span>
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={onClose}
                            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer shrink-0 transition-colors"
                            aria-label={isAr ? 'إغلاق' : 'Close'}
                        >
                            <i className="fas fa-times"></i>
                        </button>
                    </div>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-4">
                    {/* Before → After KPI Summary */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                            <div className="text-[11px] font-bold text-slate-500">
                                {isAr ? 'عجز الأقسام قبل التعديل' : 'Shortage Before'}
                            </div>
                            <div className="text-2xl font-black font-mono tabular-nums text-rose-700 mt-1">
                                {simulation.beforeModalityShortageHours}h
                            </div>
                            <div className="text-[10px] font-semibold text-slate-500">
                                {isAr ? 'إجمالي ساعات العجز بالأقسام' : 'Across ruled modalities'}
                            </div>
                        </div>

                        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                            <div className="text-[11px] font-bold text-slate-500">
                                {isAr ? 'عجز الأقسام بعد التعديل' : 'Shortage After'}
                            </div>
                            <div
                                className={`text-2xl font-black font-mono tabular-nums mt-1 ${
                                    simulation.afterModalityShortageHours === 0
                                        ? 'text-emerald-700'
                                        : simulation.afterModalityShortageHours < simulation.beforeModalityShortageHours
                                        ? 'text-indigo-700'
                                        : 'text-rose-700'
                                }`}
                            >
                                {simulation.afterModalityShortageHours}h
                            </div>
                            <div className="text-[10px] font-semibold text-slate-500">
                                {simulation.afterModalityShortageHours === 0
                                    ? isAr
                                        ? 'مغطى بالكامل ✓'
                                        : 'Fully covered ✓'
                                    : isAr
                                    ? `متبقٍ ${simulation.afterModalityShortageHours} ساعة`
                                    : `${simulation.afterModalityShortageHours}h remaining`}
                            </div>
                        </div>

                        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                            <div className="text-[11px] font-bold text-slate-500">
                                {isAr ? 'الساعات التي تم سدها' : 'Hours Resolved'}
                            </div>
                            <div className="text-2xl font-black font-mono tabular-nums text-emerald-700 mt-1">
                                +{simulation.resolvedModalityHours}h
                            </div>
                            <div className="text-[10px] font-semibold text-slate-500">
                                {simulation.beforeModalityShortageHours > 0
                                    ? isAr
                                        ? `تحسن بنسبة ${simulation.improvementPct}%`
                                        : `${simulation.improvementPct}% improvement`
                                    : isAr
                                    ? 'لا يوجد عجز حالي'
                                    : 'No deficit found'}
                            </div>
                        </div>

                        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                            <div className="text-[11px] font-bold text-slate-500">
                                {isAr ? 'التعديلات المختارة' : 'Selected Changes'}
                            </div>
                            <div className="text-2xl font-black font-mono tabular-nums text-slate-900 mt-1">
                                {selectedCount} / {actions.length}
                            </div>
                            <div className="text-[10px] font-semibold text-slate-500">
                                {isAr
                                    ? `${generalCount} بالعام · ${extendedCount} بالممتدة`
                                    : `${generalCount} general · ${extendedCount} extended`}
                            </div>
                        </div>
                    </div>

                    {/* Per-Modality Before → After Breakdown (Click any unit to solve ONLY that unit for the whole month) */}
                    {hasRulesConfigured && (
                        <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h4 className="text-xs font-black text-slate-900 flex items-center gap-2">
                                    <i className="fas fa-chart-simple text-indigo-600"></i>
                                    {isAr
                                        ? 'اختر قسماً لحل كل أيام العجز به للشهر كامل، أو اختر «كل الأقسام»'
                                        : 'Pick a unit to solve all its deficit days across the month, or solve All Units'}
                                </h4>
                                <button
                                    type="button"
                                    onClick={() => setFocusModalityKey(null)}
                                    className={`px-3 py-1 rounded-lg text-[11px] font-black border cursor-pointer transition-colors ${
                                        !focusModalityKey
                                            ? 'bg-slate-900 text-white border-slate-900'
                                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                                    }`}
                                >
                                    {isAr ? 'كل الأقسام معاً' : 'All Units'}
                                </button>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                {simulation.modalityMetrics.map(m => {
                                    const diff = m.beforeShortageHours - m.afterShortageHours;
                                    const unchanged = diff === 0;
                                    const isFocused = focusModalityKey === m.key;
                                    return (
                                        <button
                                            key={m.key}
                                            type="button"
                                            onClick={() => setFocusModalityKey(isFocused ? null : m.key)}
                                            className={`w-full text-start rounded-lg border px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition-all ${
                                                isFocused
                                                    ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600'
                                                    : 'border-slate-200 bg-slate-50/70 hover:bg-white hover:border-slate-300'
                                            }`}
                                        >
                                            <div className="flex items-center gap-2 min-w-0">
                                                <span
                                                    className="w-6 h-6 rounded-md flex items-center justify-center text-white text-[10px] shrink-0"
                                                    style={{ backgroundColor: m.color }}
                                                >
                                                    <i className={`fas ${m.icon}`}></i>
                                                </span>
                                                <div className="min-w-0">
                                                    <span className="text-xs font-black text-slate-900 truncate block">
                                                        {isAr ? m.labelAr : m.labelEn}
                                                    </span>
                                                    {m.beforeShortageDays > 0 && (
                                                        <span className="text-[10px] font-bold text-slate-500">
                                                            {isAr ? `${m.beforeShortageDays} يوم عجز` : `${m.beforeShortageDays} gap days`}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-1.5 font-mono tabular-nums text-[11px] shrink-0">
                                                <span className={m.beforeShortageHours > 0 ? 'text-rose-700 font-bold' : 'text-emerald-700 font-bold'}>
                                                    {m.beforeShortageHours}h
                                                </span>
                                                <i className={`fas fa-arrow-${isAr ? 'left' : 'right'} text-[9px] text-slate-400`}></i>
                                                <span className={m.afterShortageHours > 0 ? 'text-amber-700 font-black' : 'text-emerald-700 font-black'}>
                                                    {m.afterShortageHours}h
                                                </span>
                                                {!unchanged && (
                                                    <span className="px-1 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-black">
                                                        -{diff}h
                                                    </span>
                                                )}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* Proposed Actions List */}
                    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                                <h4 className="text-xs font-black text-slate-900">
                                    {isAr ? `قائمة التعديلات المقترحة (${actions.length})` : `Proposed Reassignments (${actions.length})`}
                                </h4>
                                <div className="flex items-center gap-1 p-0.5 bg-white border border-slate-200 rounded-lg">
                                    {[
                                        { id: 'all' as const, label: isAr ? `الكل (${actions.length})` : `All (${actions.length})` },
                                        { id: 'general' as const, label: isAr ? `العام (${generalCount})` : `General (${generalCount})` },
                                        { id: 'extended' as const, label: isAr ? `الممتدة (${extendedCount})` : `Extended (${extendedCount})` },
                                    ].map(f => (
                                        <button
                                            key={f.id}
                                            type="button"
                                            onClick={() => setFilterKind(f.id)}
                                            className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                                                filterKind === f.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                                            }`}
                                        >
                                            {f.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            {actions.length > 0 && (
                                <div className="flex items-center gap-2 text-[11px] font-bold">
                                    <button
                                        type="button"
                                        onClick={() => setAllSelected(true)}
                                        className="text-indigo-700 hover:underline cursor-pointer"
                                    >
                                        {isAr ? 'تحديد الكل' : 'Select all'}
                                    </button>
                                    <span className="text-slate-300">|</span>
                                    <button
                                        type="button"
                                        onClick={() => setAllSelected(false)}
                                        className="text-slate-600 hover:underline cursor-pointer"
                                    >
                                        {isAr ? 'إلغاء الكل' : 'Clear all'}
                                    </button>
                                </div>
                            )}
                        </div>

                        {actions.length === 0 ? (
                            <div className="p-6 text-center space-y-2">
                                <div className="w-11 h-11 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto text-lg">
                                    <i className={`fas ${simulation.beforeModalityShortageHours === 0 ? 'fa-circle-check text-emerald-600' : 'fa-circle-info text-amber-600'}`}></i>
                                </div>
                                <div className="text-sm font-black text-slate-900">
                                    {simulation.beforeModalityShortageHours === 0
                                        ? isAr
                                            ? 'الجدول الحالي مغطى بالكامل وفق القواعد المحددة!'
                                            : 'Your current schedule already meets all configured coverage rules!'
                                        : isAr
                                        ? 'لا توجد عمليات نقل آمنة متاحة دون إحداث عجز في قسم آخر.'
                                        : 'No safe surplus-to-deficit moves are available without creating a new gap.'}
                                </div>
                                <p className="text-xs text-slate-500 max-w-xl mx-auto leading-relaxed">
                                    {simulation.beforeModalityShortageHours === 0
                                        ? isAr
                                            ? 'يمكنك تعديل أوقات الذروة والحد الأدنى لأي قسم من داخل بطاقته ثم إعادة المحاولة.'
                                            : 'You can customize peak hours or minimums inside any unit modal and re-run anytime.'
                                        : isAr
                                        ? 'يمكنك سد العجز المتبقي عبر ربط قسم تغطية مشتركة (مثل شفت الليل للمقطعية) أو تعديل الحد الأدنى للفترات الهادئة أو إضافة موظفين للجدول.'
                                        : 'Consider linking a shared backup shift, adjusting quiet-hour minimums, or assigning additional staff.'}
                                </p>
                            </div>
                        ) : (
                            <div className="divide-y divide-slate-100 max-h-[42vh] overflow-y-auto">
                                {visibleActions.map(action => {
                                    const km = kindMeta(action.kind, isAr);
                                    const cat = getCategoryMeta(action.category);
                                    return (
                                        <label
                                            key={action.id}
                                            className={`flex items-start gap-3 p-3.5 cursor-pointer transition-colors ${
                                                action.selected ? 'bg-white hover:bg-indigo-50/30' : 'bg-slate-50/70 opacity-70 hover:opacity-100'
                                            }`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={action.selected}
                                                onChange={() => toggleAction(action.id)}
                                                className="mt-1 w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0"
                                            />
                                            <div className="flex-1 min-w-0 space-y-1.5">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                                                        <span className="text-xs font-black text-slate-900">
                                                            {action.staffName}
                                                        </span>
                                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                                                            <span
                                                                className="w-1.5 h-1.5 rounded-xs"
                                                                style={{ backgroundColor: cat.color }}
                                                            ></span>
                                                            {isAr ? cat.shortAr : cat.shortEn}
                                                        </span>
                                                        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold ${km.cls}`}>
                                                            <i className={`fas ${km.icon} text-[9px]`}></i>
                                                            {km.label}
                                                        </span>
                                                        {action.date && (
                                                            <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px] font-mono font-bold">
                                                                {action.date}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono text-[10px] font-black shrink-0">
                                                        ~{action.hoursImpact}h {isAr ? 'مغطاة' : 'saved'}
                                                    </span>
                                                </div>

                                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                                                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                                                        {action.fromLabel}
                                                    </span>
                                                    <i className={`fas fa-arrow-${isAr ? 'left' : 'right'} text-[10px] text-indigo-500`}></i>
                                                    <span
                                                        className="px-2 py-0.5 rounded text-white"
                                                        style={{ backgroundColor: action.targetModalityColor }}
                                                    >
                                                        {action.toLabel}
                                                    </span>
                                                </div>

                                                <p className="text-[11px] text-slate-600 leading-relaxed">
                                                    {isAr ? action.reasonAr : action.reasonEn}
                                                </p>
                                            </div>
                                        </label>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Remaining Unresolvable Deficit Hints */}
                    {(isAr ? simulation.unresolvableNotesAr : simulation.unresolvableNotesEn).length > 0 && (
                        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 space-y-1.5">
                            <div className="text-xs font-black text-amber-900 flex items-center gap-2">
                                <i className="fas fa-triangle-exclamation text-amber-600"></i>
                                {isAr
                                    ? 'ملاحظات على العجز المتبقي بعد التعديلات الآمنة'
                                    : 'Remaining Deficits After Safe Reassignments'}
                            </div>
                            <ul className="space-y-1 text-[11px] font-semibold text-amber-900/90 list-disc list-inside">
                                {(isAr ? simulation.unresolvableNotesAr : simulation.unresolvableNotesEn).map((note, idx) => (
                                    <li key={idx}>{note}</li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="px-4 sm:px-5 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
                    <div className="text-[11px] text-slate-500 font-semibold">
                        {isAr
                            ? 'بعد التطبيق يمكنك التراجع بضغطة واحدة قبل حفظ أو نشر الجدول.'
                            : 'After applying, you can undo in one click before saving or publishing.'}
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                        >
                            {isAr ? 'إلغاء' : 'Cancel'}
                        </button>
                        <button
                            type="button"
                            onClick={handleConfirmApply}
                            disabled={selectedCount === 0}
                            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-black cursor-pointer inline-flex items-center gap-2 shadow-xs"
                        >
                            <i className="fas fa-check"></i>
                            <span>
                                {isAr
                                    ? `تطبيق التعديلات المختارة (${selectedCount})`
                                    : `Apply Selected Changes (${selectedCount})`}
                            </span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default RebalanceScheduleModal;
