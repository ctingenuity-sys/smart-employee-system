import React, { useMemo, useState } from 'react';
import {
    canCrossCover,
    CrossCoverageConfig,
    isIsolatedUnit,
    makeCrossCoveragePairKey,
    ModalityKey,
} from '../../utils/coverageAnalytics';
import { AvailableModalityOption } from './ModalityDetailModal';

interface CrossCoverageRulesModalProps {
    isOpen: boolean;
    onClose: () => void;
    units: AvailableModalityOption[];
    config: CrossCoverageConfig;
    onChangeConfig: (next: CrossCoverageConfig) => void;
    isAr: boolean;
    dir: 'rtl' | 'ltr';
}

const CrossCoverageRulesModal: React.FC<CrossCoverageRulesModalProps> = ({
    isOpen,
    onClose,
    units,
    config,
    onChangeConfig,
    isAr,
    dir,
}) => {
    const [search, setSearch] = useState('');

    const filteredTargets = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return units;
        return units.filter(
            u => u.labelAr.toLowerCase().includes(q) || u.labelEn.toLowerCase().includes(q)
        );
    }, [units, search]);

    const totalAllowedPairs = useMemo(() => {
        let count = 0;
        units.forEach(target => {
            units.forEach(donor => {
                if (donor.key === target.key) return;
                if (canCrossCover(donor.key, target.key, donor.labelAr, target.labelAr, config)) {
                    count += 1;
                }
            });
        });
        return count;
    }, [units, config]);

    if (!isOpen) return null;

    const handleTogglePair = (donor: AvailableModalityOption, target: AvailableModalityOption) => {
        const key = makeCrossCoveragePairKey(donor.key, target.key);
        const currentlyAllowed = canCrossCover(donor.key, target.key, donor.labelAr, target.labelAr, config);
        onChangeConfig({
            pairs: {
                ...(config.pairs || {}),
                [key]: !currentlyAllowed,
            },
        });
    };

    const handleSetTargetAll = (target: AvailableModalityOption, allow: boolean) => {
        const nextPairs = { ...(config.pairs || {}) };
        units.forEach(donor => {
            if (donor.key === target.key) return;
            nextPairs[makeCrossCoveragePairKey(donor.key, target.key)] = allow;
        });
        onChangeConfig({ pairs: nextPairs });
    };

    const handleBlockAll = () => {
        const nextPairs: Record<string, boolean> = {};
        units.forEach(target => {
            units.forEach(donor => {
                if (donor.key === target.key) return;
                nextPairs[makeCrossCoveragePairKey(donor.key, target.key)] = false;
            });
        });
        onChangeConfig({ pairs: nextPairs });
    };

    const handleResetDefaults = () => {
        onChangeConfig({ pairs: {} });
    };

    return (
        <div
            className="fixed inset-0 z-[10060] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 print:hidden"
            dir={dir}
            onClick={e => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
                {/* Header */}
                <div className="px-5 py-4 bg-gradient-to-l from-teal-700 to-slate-900 text-white flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h3 className="text-base sm:text-lg font-black flex items-center gap-2">
                            <i className="fas fa-diagram-project text-teal-300"></i>
                            <span>
                                {isAr
                                    ? 'قواعد التغطية بين الأقسام (اختياري)'
                                    : 'Cross-Department Coverage Rules (Optional)'}
                            </span>
                        </h3>
                        <p className="text-xs text-teal-100 font-medium mt-1">
                            {isAr
                                ? 'اختر لكل قسم مين الأقسام المسموح لها بتغطيته عند العجز أو الغياب. افتراضياً: الرنين والمقطعية والكاثلاب والنظافة والاستقبال والخدمات منفصلون.'
                                : 'Choose which departments are allowed to cover each unit during deficits or absences. Defaults keep MRI, CT, Cath Lab, Cleaner, Reception, and Services standalone.'}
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

                {/* Controls Bar */}
                <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="relative flex-1 min-w-[180px] max-w-xs">
                        <i className="fas fa-search absolute right-3 top-2.5 text-slate-400 text-xs"></i>
                        <input
                            type="text"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder={isAr ? 'ابحث باسم القسم...' : 'Search unit...'}
                            className="w-full bg-white border border-slate-200 rounded-lg py-1.5 pr-8 pl-3 text-xs font-bold outline-none focus:ring-2 focus:ring-teal-200"
                        />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-bold text-slate-600 bg-white border border-slate-200 px-2.5 py-1 rounded-lg font-mono">
                            {isAr ? `روابط مفعّلة: ${totalAllowedPairs}` : `Allowed links: ${totalAllowedPairs}`}
                        </span>
                        <button
                            type="button"
                            onClick={handleBlockAll}
                            className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer transition-colors"
                        >
                            <i className="fas fa-lock me-1"></i>
                            {isAr ? 'فصل الكل' : 'Isolate All'}
                        </button>
                        <button
                            type="button"
                            onClick={handleResetDefaults}
                            className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold cursor-pointer transition-colors"
                        >
                            <i className="fas fa-rotate-left me-1"></i>
                            {isAr ? 'الوضع الافتراضي' : 'Reset Defaults'}
                        </button>
                    </div>
                </div>

                {/* Body */}
                <div className="p-4 sm:p-5 overflow-y-auto flex-1 bg-slate-50/60 space-y-3">
                    {filteredTargets.length === 0 ? (
                        <div className="py-12 text-center bg-white rounded-xl border border-dashed border-slate-200 text-xs font-bold text-slate-400">
                            {isAr ? 'لا توجد أقسام مطابقة.' : 'No matching units.'}
                        </div>
                    ) : (
                        filteredTargets.map(target => {
                            const donors = units.filter(u => u.key !== target.key);
                            const allowedCount = donors.filter(d =>
                                canCrossCover(d.key, target.key, d.labelAr, target.labelAr, config)
                            ).length;
                            const isDefaultStandalone = isIsolatedUnit(target.key, target.labelAr);

                            return (
                                <div
                                    key={target.key}
                                    className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5 shadow-2xs"
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <span
                                                className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-xs shrink-0"
                                                style={{ backgroundColor: target.color }}
                                            >
                                                <i className={`fas ${target.icon}`}></i>
                                            </span>
                                            <div className="min-w-0">
                                                <div className="text-sm font-black text-slate-900 flex flex-wrap items-center gap-2">
                                                    <span>{isAr ? target.labelAr : target.labelEn}</span>
                                                    <span
                                                        className={`text-[10px] font-black px-2 py-0.5 rounded border ${
                                                            allowedCount === 0
                                                                ? 'bg-slate-100 text-slate-600 border-slate-200'
                                                                : 'bg-teal-50 text-teal-700 border-teal-200'
                                                        }`}
                                                    >
                                                        {allowedCount === 0
                                                            ? isAr ? 'مستقل (لا يقبل تغطية من غيره)' : 'Standalone'
                                                            : isAr ? `يقبل تغطية من ${allowedCount} قسم` : `${allowedCount} donor(s)`}
                                                    </span>
                                                    {isDefaultStandalone && (
                                                        <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                                                            {isAr ? 'افتراضياً مستقل' : 'Default standalone'}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-1.5 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => handleSetTargetAll(target, false)}
                                                className="text-[10px] font-bold px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
                                            >
                                                {isAr ? 'منع الكل' : 'None'}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleSetTargetAll(target, true)}
                                                className="text-[10px] font-bold px-2 py-1 rounded bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-200 cursor-pointer"
                                            >
                                                {isAr ? 'السماح بالكل' : 'Allow all'}
                                            </button>
                                        </div>
                                    </div>

                                    <div className="pt-2 border-t border-slate-100">
                                        <div className="text-[10px] font-bold text-slate-500 mb-1.5">
                                            {isAr
                                                ? `اختر الأقسام المسموح لها بتغطية «${target.labelAr}» عند وجود عجز:`
                                                : `Select units allowed to cover ${target.labelEn}:`}
                                        </div>
                                        <div className="flex flex-wrap gap-1.5">
                                            {donors.map(donor => {
                                                const allowed = canCrossCover(
                                                    donor.key,
                                                    target.key,
                                                    donor.labelAr,
                                                    target.labelAr,
                                                    config
                                                );
                                                return (
                                                    <button
                                                        key={donor.key}
                                                        type="button"
                                                        onClick={() => handleTogglePair(donor, target)}
                                                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-all ${
                                                            allowed
                                                                ? 'bg-teal-600 text-white border-teal-600 shadow-2xs'
                                                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                                        }`}
                                                    >
                                                        <i className={`fas ${allowed ? 'fa-check' : 'fa-ban text-slate-400'} text-[10px]`}></i>
                                                        <span>{isAr ? donor.labelAr : donor.labelEn}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                {/* Footer */}
                <div className="px-5 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-500">
                        {isAr
                            ? 'يُحفظ التغيير تلقائياً ويُطبّق فوراً على تحليل التغطية، ومخاطر الغياب، والحل التلقائي لجميع أيام الشهر.'
                            : 'Saved automatically and applied across coverage, absence risk, and monthly auto-rebalancing.'}
                    </span>
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                    >
                        {isAr ? 'حفظ وإغلاق' : 'Done'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default CrossCoverageRulesModal;
