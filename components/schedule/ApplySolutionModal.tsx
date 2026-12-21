import React, { useEffect, useMemo, useState } from 'react';
import {
    ActiveShiftInstance,
    DailyCoverageReport,
    DeficitSolution,
    ModalityKey,
} from '../../utils/coverageAnalytics';
import { User } from '../../types';

export interface DaySolutionApplyPayload {
    date: string;
    scope: 'day_only' | 'all_days';
    solutionType: DeficitSolution['type'];
    staffKey: string;
    userId?: string;
    staffName: string;
    source: 'general' | 'common' | 'extended' | 'friday' | 'exception' | 'new_oncall';
    fromLocation?: string;
    fromTime?: string;
    targetModalityKey: ModalityKey;
    targetLocation: string;
    newStartTime: string;
    newEndTime: string;
    note: string;
}

interface ApplySolutionModalProps {
    isOpen: boolean;
    onClose: () => void;
    solution: DeficitSolution | null;
    initialCandidateStaffKey?: string | null;
    date: string;
    dayReport: DailyCoverageReport | null;
    targetModalityKey: ModalityKey;
    targetModalityLabel: string;
    availableUnitLocations: string[];
    allUsers: User[];
    onApply: (payload: DaySolutionApplyPayload) => void;
    isAr: boolean;
    dir: 'rtl' | 'ltr';
}

const minutesToHHMM = (rawMin: number): string => {
    const wrapped = ((rawMin % 1440) + 1440) % 1440;
    const h = Math.floor(wrapped / 60);
    const m = wrapped % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

const hhmmToMinutes = (hhmm: string): number | null => {
    const m = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    const h = Number(m[1]);
    const mm = Number(m[2]);
    if (h < 0 || h > 24 || mm < 0 || mm > 59) return null;
    return (h % 24) * 60 + mm;
};

const parseWindowToHHMM = (targetWindow: string): { start: string; end: string } | null => {
    const matches = String(targetWindow || '').match(/(\d{1,2})(?::(\d{2}))?\s*(?:ص|م|AM|PM|am|pm)?/g);
    if (!matches || matches.length < 2) return null;

    const toHour24 = (token: string): string | null => {
        const clean = token.trim();
        const isPM = /م|PM|pm/i.test(clean);
        const isAM = /ص|AM|am/i.test(clean);
        const nums = clean.match(/(\d{1,2})(?::(\d{2}))?/);
        if (!nums) return null;
        let h = Number(nums[1]);
        const min = Number(nums[2] || '0');
        if (isPM && h < 12) h += 12;
        if (isAM && h === 12) h = 0;
        if (h === 24) h = 0;
        if (h < 0 || h > 23 || min < 0 || min > 59) return null;
        return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    };

    const s = toHour24(matches[0]);
    const e = toHour24(matches[1]);
    if (!s || !e) return null;
    return { start: s, end: e };
};

const SOURCE_LABELS: Record<string, { ar: string; en: string }> = {
    general: { ar: 'الجدول العام', en: 'General Duty' },
    common: { ar: 'مناوبة عامة', en: 'Common Duty' },
    extended: { ar: 'الورديات الممتدة', en: 'Extended Pool' },
    friday: { ar: 'جدول الجمعة', en: 'Friday Roster' },
    exception: { ar: 'استثناء يوم واحد', en: 'Day Exception' },
    ramadan: { ar: 'رمضان', en: 'Ramadan' },
    holiday: { ar: 'إجازة رسمية', en: 'Holiday' },
    doctor: { ar: 'جدول الأطباء', en: 'Doctor Roster' },
    new_oncall: { ar: 'تكليف جديد (إضافي)', en: 'New On-Call' },
};

const ApplySolutionModal: React.FC<ApplySolutionModalProps> = ({
    isOpen,
    onClose,
    solution,
    initialCandidateStaffKey,
    date,
    dayReport,
    targetModalityKey,
    targetModalityLabel,
    availableUnitLocations,
    allUsers,
    onApply,
    isAr,
    dir,
}) => {
    const [selectedStaffKey, setSelectedStaffKey] = useState('');
    const [scope, setScope] = useState<'day_only' | 'all_days'>('day_only');
    const [targetLocation, setTargetLocation] = useState(targetModalityLabel);
    const [newStartTime, setNewStartTime] = useState('08:00');
    const [newEndTime, setNewEndTime] = useState('16:00');
    const [note, setNote] = useState('');

    // Gather all active shifts & off staff on this exact day
    const dayShiftByKey = useMemo(() => {
        const map = new Map<string, ActiveShiftInstance>();
        if (!dayReport) return map;
        dayReport.hourly.forEach(hr => {
            hr.staff.forEach(st => {
                if (!map.has(st.staffKey)) {
                    map.set(st.staffKey, st);
                }
            });
        });
        return map;
    }, [dayReport]);

    const dayOffByKey = useMemo(() => {
        const map = new Map<string, { staffKey: string; userId?: string; name: string; groupTitle?: string; note?: string }>();
        if (!dayReport) return map;
        (dayReport.offStaff || []).forEach(o => {
            if (!map.has(o.staffKey)) map.set(o.staffKey, o);
        });
        return map;
    }, [dayReport]);

    const employeeOptions = useMemo(() => {
        const seen = new Set<string>();
        const opts: { staffKey: string; userId?: string; name: string; tag: string; isCandidate: boolean }[] = [];

        (solution?.candidates || []).forEach(c => {
            if (seen.has(c.staffKey)) return;
            seen.add(c.staffKey);
            opts.push({
                staffKey: c.staffKey,
                name: c.name,
                tag: isAr ? 'مقترح' : 'Suggested',
                isCandidate: true,
            });
        });

        dayShiftByKey.forEach((sh, key) => {
            if (seen.has(key)) return;
            seen.add(key);
            opts.push({
                staffKey: key,
                userId: sh.userId,
                name: sh.name,
                tag: `${sh.location} (${sh.shiftLabel})`,
                isCandidate: false,
            });
        });

        dayOffByKey.forEach((o, key) => {
            if (seen.has(key)) return;
            seen.add(key);
            opts.push({
                staffKey: key,
                userId: o.userId,
                name: o.name,
                tag: 'OFF',
                isCandidate: false,
            });
        });

        allUsers.forEach(u => {
            const key = u.id || u.uid || String(u.name || '').trim().toLowerCase();
            if (!key || seen.has(key)) return;
            seen.add(key);
            opts.push({
                staffKey: key,
                userId: u.id || u.uid,
                name: u.name || u.email || key,
                tag: isAr ? 'موظف بالقسم' : 'Staff',
                isCandidate: false,
            });
        });

        return opts;
    }, [solution, dayShiftByKey, dayOffByKey, allUsers, isAr]);

    const currentShift = useMemo(
        () => (selectedStaffKey ? dayShiftByKey.get(selectedStaffKey) || null : null),
        [selectedStaffKey, dayShiftByKey]
    );
    const currentOff = useMemo(
        () => (selectedStaffKey ? dayOffByKey.get(selectedStaffKey) || null : null),
        [selectedStaffKey, dayOffByKey]
    );

    const isFriday = dayReport?.dayOfWeek === 5;
    const isExtendedStaff = currentShift?.source === 'extended' || Boolean(currentOff);

    const gapWindow = useMemo(
        () => (solution ? parseWindowToHHMM(solution.targetWindow) : null),
        [solution]
    );

    const unitChoices = useMemo(() => {
        const set = new Set<string>();
        if (targetModalityLabel) set.add(targetModalityLabel);
        availableUnitLocations.forEach(l => {
            if (l && l.trim()) set.add(l.trim());
        });
        if (currentShift?.location) set.add(currentShift.location.trim());
        return Array.from(set);
    }, [targetModalityLabel, availableUnitLocations, currentShift]);

    // Initialize modal defaults when opened or solution/candidate changes
    useEffect(() => {
        if (!isOpen || !solution) return;
        const firstKey =
            (initialCandidateStaffKey && employeeOptions.some(o => o.staffKey === initialCandidateStaffKey)
                ? initialCandidateStaffKey
                : solution.candidates[0]?.staffKey || employeeOptions[0]?.staffKey) || '';

        setSelectedStaffKey(firstKey);
        setScope('day_only');

        const sh = firstKey ? dayShiftByKey.get(firstKey) : undefined;
        const win = parseWindowToHHMM(solution.targetWindow);

        if (solution.type === 'extend_shift' && sh) {
            setTargetLocation(sh.location || targetModalityLabel);
            const shStart = minutesToHHMM(sh.startMin);
            const shEnd = minutesToHHMM(sh.endMin);
            if (win) {
                const winStart = hhmmToMinutes(win.start);
                const winEnd = hhmmToMinutes(win.end);
                const sMin = sh.startMin % 1440;
                const eMin = sh.endMin % 1440;
                if (winStart !== null && winEnd !== null) {
                    // If shift starts after gap end -> move shift earlier to cover gap start
                    if (Math.abs(sMin - winEnd) <= 180) {
                        setNewStartTime(win.start);
                        setNewEndTime(minutesToHHMM(winStart + (sh.endMin - sh.startMin)));
                    } else if (Math.abs(eMin - winStart) <= 180) {
                        // If shift ends right before gap start -> shift/extend end to gap end
                        setNewStartTime(shStart);
                        setNewEndTime(win.end);
                    } else {
                        setNewStartTime(shStart);
                        setNewEndTime(shEnd);
                    }
                } else {
                    setNewStartTime(shStart);
                    setNewEndTime(shEnd);
                }
            } else {
                setNewStartTime(shStart);
                setNewEndTime(shEnd);
            }
            setNote(isAr ? `تعديل توقيت ليوم ${date} لسد عجز ${targetModalityLabel}` : `Time adjusted for ${date} to cover ${targetModalityLabel}`);
        } else if (solution.type === 'reassign_surplus' || solution.type === 'rotate_experienced') {
            setTargetLocation(targetModalityLabel);
            if (sh) {
                setNewStartTime(minutesToHHMM(sh.startMin));
                setNewEndTime(minutesToHHMM(sh.endMin));
            } else if (win) {
                setNewStartTime(win.start);
                setNewEndTime(win.end);
            }
            setNote(isAr ? `تغطية مؤقتة ليوم ${date} (بدلاً من ${sh?.location || 'وحدة أخرى'})` : `Temporary cover for ${date} (from ${sh?.location || 'other unit'})`);
        } else if (solution.type === 'call_off_staff') {
            setTargetLocation(targetModalityLabel);
            setNewStartTime(win?.start || '08:00');
            setNewEndTime(win?.end || '16:00');
            setNote(isAr ? `تكليف من أوف (${date}) — يُعوض بيوم راحة بديل` : `OFF call-in (${date}) — comp day off`);
        } else {
            setTargetLocation(targetModalityLabel);
            setNewStartTime(win?.start || '08:00');
            setNewEndTime(win?.end || '16:00');
            setNote(isAr ? `استدعاء / عمل إضافي ليوم ${date}` : `On-call / overtime for ${date}`);
        }
    }, [isOpen, solution?.id, initialCandidateStaffKey]);

    // When user switches staff inside the dropdown, refresh their shift times
    const handleStaffChange = (nextKey: string) => {
        setSelectedStaffKey(nextKey);
        const sh = dayShiftByKey.get(nextKey);
        if (sh) {
            setNewStartTime(minutesToHHMM(sh.startMin));
            setNewEndTime(minutesToHHMM(sh.endMin));
            if (solution?.type === 'extend_shift') {
                setTargetLocation(sh.location || targetModalityLabel);
            }
        }
    };

    const shiftBothBy = (deltaMinutes: number) => {
        const s = hhmmToMinutes(newStartTime);
        const e = hhmmToMinutes(newEndTime);
        if (s === null || e === null) return;
        setNewStartTime(minutesToHHMM(s + deltaMinutes));
        setNewEndTime(minutesToHHMM(e + deltaMinutes));
    };

    if (!isOpen || !solution) return null;

    const selectedOpt = employeeOptions.find(o => o.staffKey === selectedStaffKey);
    const resolvedSource: DaySolutionApplyPayload['source'] = isFriday
        ? 'friday'
        : currentOff
        ? 'extended'
        : currentShift?.source === 'extended'
        ? 'extended'
        : currentShift?.source === 'common'
        ? 'common'
        : currentShift?.source === 'exception'
        ? 'exception'
        : currentShift?.source === 'general'
        ? 'general'
        : 'new_oncall';

    const canChooseAllDays = !isFriday && !isExtendedStaff && resolvedSource !== 'exception';

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedStaffKey || !selectedOpt) return;
        if (!newStartTime || !newEndTime) return;

        onApply({
            date,
            scope: canChooseAllDays ? scope : 'day_only',
            solutionType: solution.type,
            staffKey: selectedStaffKey,
            userId: currentShift?.userId || currentOff?.userId || selectedOpt.userId,
            staffName: currentShift?.name || currentOff?.name || selectedOpt.name,
            source: resolvedSource,
            fromLocation: currentShift?.location || (currentOff ? 'OFF' : undefined),
            fromTime: currentShift
                ? `${minutesToHHMM(currentShift.startMin)} - ${minutesToHHMM(currentShift.endMin)}`
                : currentOff
                ? 'OFF'
                : undefined,
            targetModalityKey,
            targetLocation: targetLocation.trim() || targetModalityLabel,
            newStartTime,
            newEndTime,
            note: note.trim(),
        });
        onClose();
    };

    const srcMeta = SOURCE_LABELS[resolvedSource] || SOURCE_LABELS.general;

    return (
        <div
            className="fixed inset-0 z-[70] bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-3 print:hidden"
            dir={dir}
            onClick={onClose}
        >
            <form
                onSubmit={handleSubmit}
                onClick={e => e.stopPropagation()}
                className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden"
            >
                {/* Header */}
                <div className="px-5 py-4 bg-slate-900 text-white flex items-start justify-between gap-3 shrink-0">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-300">
                            <span className="px-2 py-0.5 rounded bg-white/10 font-mono">{date}</span>
                            <span>·</span>
                            <span>{targetModalityLabel}</span>
                            <span>·</span>
                            <span className="text-amber-300 font-mono">{solution.targetWindow}</span>
                        </div>
                        <h3 className="text-base font-black mt-1 leading-snug">
                            {isAr ? `تنفيذ الحل: ${solution.titleAr}` : `Apply Solution: ${solution.titleEn}`}
                        </h3>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer shrink-0"
                    >
                        <i className="fas fa-times text-xs"></i>
                    </button>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                    {/* Employee Selection */}
                    <div>
                        <label className="block text-xs font-black text-slate-700 mb-1.5">
                            {isAr ? 'اختر الموظف لتنفيذ الحل عليه:' : 'Select employee:'}
                        </label>
                        <select
                            required
                            value={selectedStaffKey}
                            onChange={e => handleStaffChange(e.target.value)}
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm font-bold text-slate-900 outline-none focus:ring-2 focus:ring-indigo-300"
                        >
                            {employeeOptions.length === 0 ? (
                                <option value="">{isAr ? 'لا يوجد موظفون متاحون' : 'No staff available'}</option>
                            ) : (
                                employeeOptions.map(opt => (
                                    <option key={opt.staffKey} value={opt.staffKey}>
                                        {opt.isCandidate ? '★ ' : ''}{opt.name} — [{opt.tag}]
                                    </option>
                                ))
                            )}
                        </select>
                    </div>

                    {/* Current Duty Banner for Selected Day */}
                    <div
                        className={`rounded-xl border p-3.5 text-xs ${
                            currentOff
                                ? 'bg-teal-50 border-teal-200 text-teal-900'
                                : currentShift
                                ? 'bg-indigo-50 border-indigo-200 text-indigo-950'
                                : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                    >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                            <span className="font-black flex items-center gap-1.5">
                                <i className={`fas ${currentOff ? 'fa-bed' : currentShift ? 'fa-user-clock' : 'fa-user-plus'}`}></i>
                                {isAr ? `دوام الموظف الفعلي في ${date}` : `Current duty on ${date}`}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-white/80 border border-slate-200 text-[10px] font-bold">
                                {isAr ? srcMeta.ar : srcMeta.en}
                            </span>
                        </div>
                        {currentShift ? (
                            <div className="flex flex-wrap items-center gap-2 font-bold">
                                <span className="px-2 py-0.5 rounded bg-white border border-indigo-200 text-indigo-900">
                                    {currentShift.location}
                                </span>
                                <span className="font-mono text-indigo-800" dir="ltr">
                                    {minutesToHHMM(currentShift.startMin)} - {minutesToHHMM(currentShift.endMin)}
                                </span>
                                {currentShift.note && (
                                    <span className="text-[11px] text-slate-600">({currentShift.note})</span>
                                )}
                            </div>
                        ) : currentOff ? (
                            <div className="font-bold">
                                {isAr
                                    ? `إجازة أسبوعية دوّارة (OFF) — سيتم تحويله لدوام في هذا اليوم فقط.`
                                    : `Weekly rotating OFF — will switch to working on this day only.`}
                            </div>
                        ) : (
                            <div className="font-semibold text-slate-600">
                                {isAr
                                    ? 'ليس له دوام مسجل في هذا اليوم — سيتم إضافته كمناوبة إضافية في هذا اليوم فقط.'
                                    : 'Not currently scheduled today — will be added as an extra shift for this day only.'}
                            </div>
                        )}
                    </div>

                    {/* Scope Selector (Day Only vs All Days) */}
                    <div>
                        <label className="block text-xs font-black text-slate-700 mb-1.5">
                            {isAr ? 'نطاق التعديل:' : 'Apply scope:'}
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => setScope('day_only')}
                                className={`p-2.5 rounded-xl border text-xs font-black flex items-center gap-2 cursor-pointer transition-all ${
                                    scope === 'day_only'
                                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                                }`}
                            >
                                <i className="fas fa-calendar-day"></i>
                                <span>{isAr ? `هذا اليوم فقط (${date})` : `This day only (${date})`}</span>
                            </button>
                            <button
                                type="button"
                                disabled={!canChooseAllDays}
                                onClick={() => setScope('all_days')}
                                className={`p-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all ${
                                    !canChooseAllDays
                                        ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                                        : scope === 'all_days'
                                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs cursor-pointer'
                                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 cursor-pointer'
                                }`}
                            >
                                <i className="fas fa-calendar-days"></i>
                                <span>
                                    {isAr
                                        ? canChooseAllDays
                                            ? 'طول فترة الجدول العام'
                                            : 'هذا اليوم محدد بالفعل'
                                        : canChooseAllDays
                                        ? 'All general schedule days'
                                        : 'Already single-day scoped'}
                                </span>
                            </button>
                        </div>
                        {scope === 'day_only' && canChooseAllDays && (
                            <p className="text-[11px] text-emerald-700 font-semibold mt-1.5">
                                <i className="fas fa-shield-halved me-1"></i>
                                {isAr
                                    ? 'سيتم إنشاء تعديل ليوم واحد فقط دون تغيير باقي أيام الشهر (مع الإبقاء على موظفي الورديات الممتدة كما هم).'
                                    : 'Creates a single-day override only without modifying the rest of the month (keeping extended shifts intact).'}
                            </p>
                        )}
                    </div>

                    {/* New Location & Quick Time Presets */}
                    <div className="space-y-3">
                        <div>
                            <label className="block text-xs font-black text-slate-700 mb-1">
                                {isAr ? 'مكان العمل الجديد في هذا اليوم:' : 'New work location:'}
                            </label>
                            <select
                                value={unitChoices.includes(targetLocation) ? targetLocation : '__custom__'}
                                onChange={e => {
                                    if (e.target.value !== '__custom__') setTargetLocation(e.target.value);
                                }}
                                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-900 outline-none focus:ring-2 focus:ring-indigo-300"
                            >
                                {unitChoices.map(u => (
                                    <option key={u} value={u}>
                                        {u}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                                <label className="text-xs font-black text-slate-700">
                                    {isAr ? 'توقيت الدوام الجديد (تقديم / تأخير / تمديد):' : 'New shift time:'}
                                </label>
                                <div className="flex flex-wrap gap-1">
                                    <button
                                        type="button"
                                        onClick={() => shiftBothBy(-120)}
                                        className="px-2 py-0.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-[10px] font-black cursor-pointer"
                                    >
                                        {isAr ? 'تقديم ساعتين' : '-2h earlier'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => shiftBothBy(-60)}
                                        className="px-2 py-0.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-[10px] font-black cursor-pointer"
                                    >
                                        {isAr ? 'تقديم ساعة' : '-1h earlier'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => shiftBothBy(60)}
                                        className="px-2 py-0.5 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-900 text-[10px] font-black cursor-pointer"
                                    >
                                        {isAr ? 'تأخير ساعة' : '+1h later'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => shiftBothBy(120)}
                                        className="px-2 py-0.5 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-900 text-[10px] font-black cursor-pointer"
                                    >
                                        {isAr ? 'تأخير ساعتين' : '+2h later'}
                                    </button>
                                    {gapWindow && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setNewStartTime(gapWindow.start);
                                                setNewEndTime(gapWindow.end);
                                            }}
                                            className="px-2 py-0.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-900 text-[10px] font-black cursor-pointer"
                                        >
                                            {isAr ? `وقت الفجوة (${gapWindow.start}-${gapWindow.end})` : `Gap (${gapWindow.start}-${gapWindow.end})`}
                                        </button>
                                    )}
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                                        {isAr ? 'من الساعة' : 'Start time'}
                                    </label>
                                    <input
                                        type="time"
                                        required
                                        value={newStartTime}
                                        onChange={e => setNewStartTime(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 font-mono text-sm font-black text-slate-900 outline-none focus:ring-2 focus:ring-indigo-300"
                                        dir="ltr"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                                        {isAr ? 'إلى الساعة' : 'End time'}
                                    </label>
                                    <input
                                        type="time"
                                        required
                                        value={newEndTime}
                                        onChange={e => setNewEndTime(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 font-mono text-sm font-black text-slate-900 outline-none focus:ring-2 focus:ring-indigo-300"
                                        dir="ltr"
                                    />
                                </div>
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-black text-slate-700 mb-1">
                                {isAr ? 'ملاحظة (اختياري):' : 'Note (optional):'}
                            </label>
                            <input
                                type="text"
                                value={note}
                                onChange={e => setNote(e.target.value)}
                                placeholder={isAr ? 'مثال: تقديم ساعتين لسد عجز المقطعية' : 'e.g. Shifted 2h earlier to cover CT'}
                                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-slate-900 outline-none focus:ring-2 focus:ring-indigo-300"
                            />
                        </div>
                    </div>

                    {/* Before -> After Live Preview */}
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div className="text-slate-700 font-bold">
                            <span className="text-slate-500">{isAr ? 'قبل:' : 'Before:'}</span>{' '}
                            {currentShift
                                ? `${currentShift.location} (${minutesToHHMM(currentShift.startMin)} - ${minutesToHHMM(currentShift.endMin)})`
                                : currentOff
                                ? 'OFF'
                                : isAr
                                ? 'بدون مناوبة'
                                : 'Unscheduled'}
                        </div>
                        <i className={`fas ${isAr ? 'fa-arrow-left' : 'fa-arrow-right'} text-emerald-600 hidden sm:inline`}></i>
                        <div className="text-emerald-900 font-black">
                            <span className="text-emerald-700">{isAr ? 'بعد:' : 'After:'}</span>{' '}
                            {targetLocation} ({newStartTime} - {newEndTime})
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                        {isAr ? 'إلغاء' : 'Cancel'}
                    </button>
                    <button
                        type="submit"
                        disabled={!selectedStaffKey || employeeOptions.length === 0}
                        className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black shadow-md flex items-center gap-2 cursor-pointer"
                    >
                        <i className="fas fa-check-circle"></i>
                        <span>
                            {scope === 'day_only' || !canChooseAllDays
                                ? isAr
                                    ? `تنفيذ في يوم ${date} فقط`
                                    : `Apply on ${date} only`
                                : isAr
                                ? 'تنفيذ على الجدول العام'
                                : 'Apply to general schedule'}
                        </span>
                    </button>
                </div>
            </form>
        </div>
    );
};

export default ApplySolutionModal;
