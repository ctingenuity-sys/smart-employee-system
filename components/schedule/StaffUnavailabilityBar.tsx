import React, { useMemo, useState } from 'react';
import { ExtendedStaffUnavailability, User } from '../../types';
import {
    countUnavailabilityDays,
    formatBilingualLeaveLabel,
    formatShortLeaveDate,
    getMonthBoundsFromYYYYMM,
    getOverlappingUnavailabilities,
} from '../../utils/extendedScheduleGenerator';
import { useLanguage } from '../../contexts/LanguageContext';

interface StaffUnavailabilityBarProps {
    unavailabilities: ExtendedStaffUnavailability[];
    onChange?: (next: ExtendedStaffUnavailability[], feedbackMsg?: string) => void;
    isEditing: boolean;
    allUsers: User[];
    rangeStart?: string;
    rangeEnd?: string;
    publishMonth?: string;
    compact?: boolean;
}

export const StaffLeaveInlineBadge: React.FC<{
    unavailabilities?: ExtendedStaffUnavailability[];
    userId?: string;
    name?: string;
    dateStr?: string;
    rangeStart?: string;
    rangeEnd?: string;
    publishMonth?: string;
    compact?: boolean;
}> = ({ unavailabilities, userId, name, dateStr, rangeStart, rangeEnd, publishMonth, compact = false }) => {
    const { language, dir } = useLanguage();
    const isAr = language === 'ar' || dir === 'rtl';

    const matches = useMemo(() => {
        if (!Array.isArray(unavailabilities) || unavailabilities.length === 0) return [];
        if (!name && !userId) return [];
        if (dateStr) {
            return getOverlappingUnavailabilities(unavailabilities, { userId, name }, dateStr, dateStr);
        }
        const bounds = getMonthBoundsFromYYYYMM(publishMonth);
        return getOverlappingUnavailabilities(
            unavailabilities,
            { userId, name },
            rangeStart || bounds.start || undefined,
            rangeEnd || bounds.end || undefined
        );
    }, [unavailabilities, userId, name, dateStr, rangeStart, rangeEnd, publishMonth]);

    if (matches.length === 0) return null;

    const first = matches[0];
    const spanText =
        first.startDate === first.endDate
            ? formatShortLeaveDate(first.startDate)
            : `${formatShortLeaveDate(first.startDate)}–${formatShortLeaveDate(first.endDate)}`;
    const tooltip = matches
        .map(m => {
            const cnt = countUnavailabilityDays(m.startDate, m.endDate);
            const biLabel = formatBilingualLeaveLabel(m.label);
            return `${biLabel}: ${m.startDate} → ${m.endDate} (${cnt}${isAr ? 'ي' : 'd'})${m.note && m.note !== m.label ? ` — ${m.note}` : ''}`;
        })
        .join('\n');

    const displayLabel = formatBilingualLeaveLabel(first.label);

    return (
        <span
            title={tooltip}
            style={{
                WebkitPrintColorAdjust: 'exact',
                printColorAdjust: 'exact',
            }}
            className={`inline-flex flex-wrap items-center justify-center gap-x-1 gap-y-0.5 rounded-md bg-orange-100 border border-orange-300 text-orange-950 font-black leading-tight text-center max-w-full print:bg-orange-100 print:border-orange-400 print:text-orange-950 ${
                compact ? 'px-1 py-[1px] text-[7.5px]' : 'px-1.5 py-[1.5px] text-[8.5px]'
            }`}
        >
            <i className="fas fa-calendar-xmark text-orange-600 text-[7.5px] print:text-orange-700 shrink-0"></i>
            <span className="break-words">{displayLabel}</span>
            {!dateStr && (
                <span className="font-mono text-[7.5px] text-orange-800/90 print:text-orange-950 tabular-nums whitespace-nowrap">
                    {spanText}
                </span>
            )}
            {matches.length > 1 && <span className="text-orange-700">+{matches.length - 1}</span>}
        </span>
    );
};

const StaffUnavailabilityBar: React.FC<StaffUnavailabilityBarProps> = ({
    unavailabilities,
    onChange,
    isEditing,
    allUsers,
    rangeStart,
    rangeEnd,
    publishMonth,
    compact = false,
}) => {
    const { language, dir } = useLanguage();
    const isAr = language === 'ar' || dir === 'rtl';

    const monthBounds = useMemo(() => getMonthBoundsFromYYYYMM(publishMonth), [publishMonth]);
    const effectiveStart = rangeStart || monthBounds.start || new Date().toISOString().slice(0, 10);
    const effectiveEnd = rangeEnd || monthBounds.end || effectiveStart;

    const [isOpen, setIsOpen] = useState(false);
    const [draftUserId, setDraftUserId] = useState('');
    const [draftCustomName, setDraftCustomName] = useState('');
    const [draftStart, setDraftStart] = useState(effectiveStart);
    const [draftEnd, setDraftEnd] = useState(effectiveStart);
    const [draftLabel, setDraftLabel] = useState('إجازة / Leave');
    const [draftNote, setDraftNote] = useState('');
    const [draftError, setDraftError] = useState<string | null>(null);

    const quickLabels = [
        'إجازة / Leave',
        'إجازة سنوية / Annual Leave',
        'إجازة مرضية / Sick Leave',
        'غير متاح / Unavailable',
        'دورة / مهمة (Training / Mission)',
    ];

    const daysCount = useMemo(
        () => countUnavailabilityDays(draftStart, draftEnd),
        [draftStart, draftEnd]
    );

    const visibleItems = useMemo(() => {
        if (!Array.isArray(unavailabilities)) return [];
        if (!rangeStart && !rangeEnd && !monthBounds.start) return unavailabilities;
        return unavailabilities.filter(u => {
            if (!u.startDate || !u.endDate) return false;
            if (effectiveStart && u.endDate < effectiveStart) return false;
            if (effectiveEnd && u.startDate > effectiveEnd) return false;
            return true;
        });
    }, [unavailabilities, effectiveStart, effectiveEnd, rangeStart, rangeEnd, monthBounds.start]);

    const sortedUsers = useMemo(
        () => [...allUsers].sort((a, b) => (a.name || '').localeCompare(b.name || '')),
        [allUsers]
    );

    const handleAdd = () => {
        if (!onChange) return;
        const selectedUser = allUsers.find(u => u.id === draftUserId);
        const finalName = (selectedUser?.name || draftCustomName).trim();
        if (!finalName) {
            setDraftError(isAr ? 'اختر الموظف أو اكتب اسمه أولاً.' : 'Select a staff member or enter a name.');
            return;
        }
        if (!draftStart || !draftEnd) {
            setDraftError(isAr ? 'حدد تاريخ البداية والنهاية.' : 'Select start and end dates.');
            return;
        }
        if (draftStart > draftEnd) {
            setDraftError(isAr ? 'تاريخ النهاية يجب أن يكون بعد أو مساوياً للبداية.' : 'End date must be on or after start date.');
            return;
        }

        const label = draftLabel.trim() || (isAr ? 'إجازة' : 'Leave');
        const note = draftNote.trim();
        const newItem: ExtendedStaffUnavailability = {
            id: `unavail_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            ...(selectedUser?.id ? { userId: selectedUser.id } : {}),
            staffName: finalName,
            startDate: draftStart,
            endDate: draftEnd,
            label,
            ...(note ? { note } : {}),
        };

        const cnt = countUnavailabilityDays(draftStart, draftEnd);
        const msg = isAr
            ? `تم تسجيل «${label}» لـ ${finalName} (${cnt} أيام: ${draftStart} ← ${draftEnd})`
            : `Recorded "${label}" for ${finalName} (${cnt} days: ${draftStart} → ${draftEnd})`;

        onChange([...unavailabilities, newItem], msg);
        setDraftUserId('');
        setDraftCustomName('');
        setDraftNote('');
        setDraftError(null);
    };

    const handleRemove = (id: string) => {
        if (!onChange) return;
        onChange(unavailabilities.filter(x => x.id !== id));
    };

    if (!isEditing && visibleItems.length === 0) return null;

    return (
        <div className="mb-3 space-y-2 print:hidden" dir={dir}>
            {/* Top summary & toggle bar (screen only — leaves print directly inside each staff/doctor card) */}
            <div
                className={`rounded-2xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 transition-colors ${
                    visibleItems.length > 0
                        ? 'bg-orange-50/85 border-orange-300/80'
                        : 'bg-white border-slate-200/90'
                } ${compact ? 'px-2.5 py-1.5' : ''}`}
            >
                <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-orange-950 shrink-0">
                        <span className="w-5 h-5 rounded-md bg-orange-600 text-white flex items-center justify-center text-[9px] shrink-0">
                            <i className="fas fa-calendar-xmark"></i>
                        </span>
                        <span>
                            {isAr ? 'الإجازات وعدم التوفر:' : 'Leaves & Unavailable:'}
                        </span>
                    </span>

                    {visibleItems.length === 0 ? (
                        <span className="text-[10.5px] font-semibold text-slate-400">
                            {isAr
                                ? 'لا توجد إجازات مسجّلة — أضف أي إجازة لتظهر تلقائياً في جميع الجداول والطباعة.'
                                : 'No leaves recorded — add any leave range to show across all schedules and prints.'}
                        </span>
                    ) : (
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            {visibleItems.map(item => {
                                const cnt = countUnavailabilityDays(item.startDate, item.endDate);
                                return (
                                    <span
                                        key={item.id}
                                        title={item.note && item.note !== item.label ? item.note : undefined}
                                        className="inline-flex items-center gap-1.5 bg-white border border-orange-300 rounded-lg px-2 py-0.5 text-[10px] font-black text-slate-900 shadow-2xs"
                                    >
                                        <span>{item.staffName}</span>
                                        <span className="px-1 py-[0.5px] rounded bg-orange-100 text-orange-900 text-[8.5px]">
                                            {formatBilingualLeaveLabel(item.label)}
                                        </span>
                                        <span className="font-mono text-[9px] text-slate-600 tabular-nums">
                                            {formatShortLeaveDate(item.startDate)}→{formatShortLeaveDate(item.endDate)}
                                        </span>
                                        <span className="text-[8.5px] text-orange-700 tabular-nums">
                                            ({cnt}{isAr ? 'ي' : 'd'})
                                        </span>
                                        {isEditing && onChange && (
                                            <button
                                                type="button"
                                                onClick={() => handleRemove(item.id)}
                                                className="print:hidden text-rose-500 hover:text-rose-700 ms-0.5 cursor-pointer"
                                                title={isAr ? 'حذف الإجازة' : 'Remove leave'}
                                            >
                                                <i className="fas fa-times text-[9px]"></i>
                                            </button>
                                        )}
                                    </span>
                                );
                            })}
                        </div>
                    )}
                </div>

                {isEditing && onChange && (
                    <button
                        type="button"
                        onClick={() => {
                            if (!isOpen) {
                                setDraftStart(prev => prev || effectiveStart);
                                setDraftEnd(prev => prev || effectiveStart);
                            }
                            setDraftError(null);
                            setIsOpen(v => !v);
                        }}
                        className={`print:hidden px-3 py-1.5 rounded-xl text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors ${
                            isOpen
                                ? 'bg-orange-700 text-white'
                                : 'bg-orange-600 hover:bg-orange-700 text-white'
                        }`}
                    >
                        <i className={`fas ${isOpen ? 'fa-chevron-up' : 'fa-plus'} text-[10px]`}></i>
                        {isOpen
                            ? (isAr ? 'إغلاق' : 'Close')
                            : (isAr ? 'إضافة إجازة / غير متاح' : 'Add Leave / Unavailable')}
                    </button>
                )}
            </div>

            {/* Expandable Form */}
            {isEditing && onChange && isOpen && (
                <div className="print:hidden bg-orange-50/70 border border-orange-200 rounded-2xl p-3 space-y-2.5">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end bg-white border border-orange-200/80 rounded-xl p-2.5">
                        <div className="md:col-span-3 space-y-1">
                            <label className="block text-[10px] font-black text-slate-600">
                                {isAr ? 'الموظف / الطبيب' : 'Staff / Doctor'}
                            </label>
                            <select
                                value={draftUserId}
                                onChange={e => {
                                    setDraftUserId(e.target.value);
                                    if (e.target.value) setDraftCustomName('');
                                    setDraftError(null);
                                }}
                                className="w-full bg-slate-50 border border-slate-200 focus:border-orange-400 rounded-lg px-2 py-1.5 text-[11px] font-black text-slate-800 outline-none cursor-pointer"
                            >
                                <option value="">{isAr ? '— اختر من القائمة —' : '— Select staff —'}</option>
                                {sortedUsers.map(u => (
                                    <option key={u.id} value={u.id}>
                                        {u.name}
                                    </option>
                                ))}
                            </select>
                            {!draftUserId && (
                                <input
                                    type="text"
                                    value={draftCustomName}
                                    onChange={e => {
                                        setDraftCustomName(e.target.value);
                                        setDraftError(null);
                                    }}
                                    placeholder={isAr ? 'أو اكتب الاسم يدوياً...' : 'Or type name...'}
                                    className="w-full bg-slate-50 border border-dashed border-slate-300 focus:border-orange-400 rounded-lg px-2 py-1 text-[10.5px] font-semibold text-slate-700 outline-none"
                                />
                            )}
                        </div>

                        <div className="md:col-span-2">
                            <label className="block text-[10px] font-black text-slate-600 mb-1">
                                {isAr ? 'من تاريخ' : 'From'}
                            </label>
                            <input
                                type="date"
                                value={draftStart}
                                onChange={e => {
                                    const v = e.target.value;
                                    setDraftStart(v);
                                    if (!draftEnd || (v && v > draftEnd)) setDraftEnd(v);
                                    setDraftError(null);
                                }}
                                className="w-full bg-slate-50 border border-slate-200 focus:border-orange-400 rounded-lg px-2 py-1.5 text-[11px] font-bold text-slate-800 outline-none"
                            />
                        </div>

                        <div className="md:col-span-2">
                            <label className="flex items-center justify-between text-[10px] font-black text-slate-600 mb-1">
                                <span>{isAr ? 'إلى تاريخ' : 'To'}</span>
                                {daysCount > 0 && (
                                    <span className="text-orange-700 tabular-nums">
                                        {daysCount} {isAr ? (daysCount === 1 ? 'يوم' : 'أيام') : (daysCount === 1 ? 'day' : 'days')}
                                    </span>
                                )}
                            </label>
                            <input
                                type="date"
                                value={draftEnd}
                                onChange={e => {
                                    setDraftEnd(e.target.value);
                                    setDraftError(null);
                                }}
                                className="w-full bg-slate-50 border border-slate-200 focus:border-orange-400 rounded-lg px-2 py-1.5 text-[11px] font-bold text-slate-800 outline-none"
                            />
                        </div>

                        <div className="md:col-span-2">
                            <label className="block text-[10px] font-black text-slate-600 mb-1">
                                {isAr ? 'الحالة / المسمّى' : 'Status Label'}
                            </label>
                            <input
                                type="text"
                                value={draftLabel}
                                onChange={e => setDraftLabel(e.target.value)}
                                placeholder={isAr ? 'إجازة / غير متاح' : 'Leave / Unavailable'}
                                className="w-full bg-slate-50 border border-slate-200 focus:border-orange-400 rounded-lg px-2.5 py-1.5 text-[11px] font-black text-orange-900 outline-none"
                            />
                        </div>

                        <div className="md:col-span-2">
                            <label className="block text-[10px] font-black text-slate-600 mb-1">
                                {isAr ? 'ملاحظة (اختياري)' : 'Note (optional)'}
                            </label>
                            <input
                                type="text"
                                value={draftNote}
                                onChange={e => setDraftNote(e.target.value)}
                                placeholder={isAr ? 'تفاصيل إضافية...' : 'Details...'}
                                className="w-full bg-slate-50 border border-slate-200 focus:border-orange-400 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 outline-none"
                            />
                        </div>

                        <div className="md:col-span-1">
                            <button
                                type="button"
                                onClick={handleAdd}
                                className="w-full bg-orange-600 hover:bg-orange-700 text-white px-2.5 py-1.5 rounded-lg text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer shadow-2xs"
                            >
                                <i className="fas fa-plus text-[10px]"></i>
                                {isAr ? 'حفظ' : 'Add'}
                            </button>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-black text-orange-900/70">
                            {isAr ? 'اختيار سريع:' : 'Quick labels:'}
                        </span>
                        {quickLabels.map(lbl => (
                            <button
                                key={lbl}
                                type="button"
                                onClick={() => setDraftLabel(lbl)}
                                className={`px-2 py-0.5 rounded-md text-[10px] font-black border cursor-pointer transition-colors ${
                                    draftLabel === lbl
                                        ? 'bg-orange-600 text-white border-orange-700'
                                        : 'bg-white text-orange-900 border-orange-200 hover:bg-orange-100'
                                }`}
                            >
                                {lbl}
                            </button>
                        ))}
                        <span className="text-[9.5px] font-semibold text-orange-800/75 ms-auto">
                            {isAr
                                ? 'يُطبَّق تلقائياً على: العام، الممتد، الجمعة، رمضان، العيد، الأطباء، وتحليل التغطية.'
                                : 'Applies automatically to General, Extended, Friday, Ramadan, Holiday, Doctors & Analytics.'}
                        </span>
                    </div>

                    {draftError && (
                        <div className="text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                            <i className="fas fa-exclamation-circle"></i>
                            {draftError}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default StaffUnavailabilityBar;
