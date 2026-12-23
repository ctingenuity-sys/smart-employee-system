import React, { useState, useCallback, useEffect, useMemo } from 'react';
// @ts-ignore
import { useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { db } from '../firebase';
// @ts-ignore
import { collection, doc, getDocs, query, setDoc, where } from 'firebase/firestore';
import type { ActionLog, AttendanceLog, LeaveRequest, Schedule, User } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { useDepartment } from '../contexts/DepartmentContext';
import { PrintHeader, PrintFooter } from '../components/PrintLayout';
import EmployeeLinkModal from '../components/attendance/EmployeeLinkModal';
import {
    ComparedDailyRecord,
    ComparedEmployeeSummary,
    DailyCompareStatus,
    DEFAULT_SMART_ATTENDANCE_SETTINGS,
    formatTime12h,
    parseAttendanceExcelFile,
    ParsedAttendanceWorkbook,
    PrecautionFlag,
    runSmartAttendanceComparison,
    safeDateStr,
    SmartAttendanceSettings,
    SmartComparisonReport,
} from '../utils/smartAttendanceCompare';

const STORAGE_LINKS_KEY = 'smart_attendance_manual_links_v1';
const STORAGE_SETTINGS_KEY = 'smart_attendance_settings_v1';

// Helper to get surrounding months (prev, current, next) for every month in workbook range
const getMonthsForRange = (startDate: string, endDate: string): string[] => {
    const months = new Set<string>();
    const [sy, sm] = startDate.slice(0, 7).split('-').map(Number);
    const [ey, em] = endDate.slice(0, 7).split('-').map(Number);

    const addMonth = (y: number, m: number) => {
        const dt = new Date(Date.UTC(y, m - 1, 1));
        months.add(`${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`);
    };

    if (!isNaN(sy) && !isNaN(sm) && !isNaN(ey) && !isNaN(em)) {
        addMonth(sy, sm - 1);
        let curY = sy;
        let curM = sm;
        let guard = 0;
        while ((curY < ey || (curY === ey && curM <= em)) && guard < 12) {
            addMonth(curY, curM);
            curM++;
            if (curM > 12) { curM = 1; curY++; }
            guard++;
        }
        addMonth(ey, em + 1);
    }
    return Array.from(months);
};

// UI Status Metadata
const getStatusMeta = (status: DailyCompareStatus, isAr: boolean) => {
    switch (status) {
        case 'matched':
            return { label: isAr ? 'مطابق' : 'Matched', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: 'fa-check-circle' };
        case 'overtime':
            return { label: isAr ? 'إضافي' : 'Overtime', cls: 'bg-teal-50 text-teal-700 border-teal-200', icon: 'fa-stopwatch' };
        case 'late':
            return { label: isAr ? 'تأخير' : 'Late', cls: 'bg-amber-50 text-amber-800 border-amber-200', icon: 'fa-clock' };
        case 'early_out':
            return { label: isAr ? 'انصراف مبكر' : 'Early Out', cls: 'bg-orange-50 text-orange-800 border-orange-200', icon: 'fa-person-walking-arrow-right' };
        case 'late_and_early':
            return { label: isAr ? 'تأخير + مبكر' : 'Late & Early', cls: 'bg-orange-100 text-orange-900 border-orange-300', icon: 'fa-clock-rotate-left' };
        case 'absent':
            return { label: isAr ? 'غياب' : 'Absent', cls: 'bg-rose-100 text-rose-800 border-rose-300', icon: 'fa-user-xmark' };
        case 'missing_punch':
            return { label: isAr ? 'بصمة ناقصة' : 'Missing Punch', cls: 'bg-amber-100 text-amber-900 border-amber-300', icon: 'fa-fingerprint' };
        case 'device_anomaly':
            return { label: isAr ? 'خلل ساعة بصمة' : 'Clock Anomaly', cls: 'bg-fuchsia-100 text-fuchsia-900 border-fuchsia-300', icon: 'fa-triangle-exclamation' };
        case 'off':
            return { label: isAr ? 'راحة / أوف' : 'OFF', cls: 'bg-slate-100 text-slate-600 border-slate-200', icon: 'fa-mug-hot' };
        case 'on_leave':
            return { label: isAr ? 'إجازة معتمدة' : 'On Leave', cls: 'bg-purple-50 text-purple-700 border-purple-200', icon: 'fa-umbrella-beach' };
        case 'sick_leave':
            return { label: isAr ? 'إجازة مرضية' : 'Sick Leave', cls: 'bg-violet-50 text-violet-700 border-violet-200', icon: 'fa-notes-medical' };
        case 'worked_on_friday':
            return { label: isAr ? 'عمل جمعة' : 'Friday Duty', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200', icon: 'fa-calendar-plus' };
        case 'worked_on_off':
            return { label: isAr ? 'عمل بأوف' : 'Worked OFF', cls: 'bg-sky-50 text-sky-800 border-sky-200', icon: 'fa-business-time' };
        case 'worked_on_leave':
            return { label: isAr ? 'بصمة بإجازة!' : 'Punch on Leave!', cls: 'bg-rose-50 text-rose-800 border-rose-300', icon: 'fa-circle-exclamation' };
        case 'in_progress':
            return { label: isAr ? 'قيد الدوام' : 'In Progress', cls: 'bg-blue-50 text-blue-700 border-blue-200', icon: 'fa-spinner' };
        case 'mission':
            return { label: isAr ? 'مأمورية' : 'Mission', cls: 'bg-cyan-50 text-cyan-800 border-cyan-200', icon: 'fa-briefcase' };
        case 'suspended':
            return { label: isAr ? 'إيقاف' : 'Suspended', cls: 'bg-red-100 text-red-900 border-red-300', icon: 'fa-ban' };
        default:
            return { label: isAr ? 'غير مجدول' : 'Unscheduled', cls: 'bg-slate-50 text-slate-600 border-slate-200', icon: 'fa-circle-question' };
    }
};

const precautionBadgeClass = (sev: PrecautionFlag['severity']) => {
    switch (sev) {
        case 'critical':
            return 'bg-rose-50 text-rose-800 border-rose-200';
        case 'warning':
            return 'bg-amber-50 text-amber-800 border-amber-200';
        case 'ok':
            return 'bg-emerald-50 text-emerald-700 border-emerald-200';
        default:
            return 'bg-sky-50 text-sky-800 border-sky-200';
    }
};

const formatMinsHM = (mins: number): string => {
    if (mins <= 0) return '-';
    const h = Math.floor(mins / 60);
    const m = Math.round(mins % 60);
    if (h === 0) return `${m}د`;
    if (m === 0) return `${h}س`;
    return `${h}س ${m}د`;
};

type FilterTab =
    | 'all'
    | 'review'
    | 'absent'
    | 'anomaly'
    | 'missing'
    | 'late'
    | 'overtime'
    | 'leaves'
    | 'extra_day'
    | 'unmatched';

// --- SUB-COMPONENTS ---

const Loader: React.FC<{ label?: string }> = ({ label }) => (
    <div className="flex flex-col items-center justify-center p-12 gap-4 bg-white rounded-3xl border border-slate-200">
        <div className="relative">
            <div className="h-14 w-14 rounded-full border-t-4 border-b-4 border-indigo-600 animate-spin"></div>
            <div className="absolute inset-0 rounded-full border-4 border-indigo-100"></div>
        </div>
        <p className="text-sm font-bold text-slate-700">{label || 'جاري التحليل ومطابقة الجداول...'}</p>
    </div>
);

const KpiCard: React.FC<{
    icon: string;
    label: string;
    value: string | number;
    sub?: string;
    tone: string;
    onClick?: () => void;
    active?: boolean;
}> = ({ icon, label, value, sub, tone, onClick, active }) => (
    <button
        type="button"
        onClick={onClick}
        className={`text-start p-3.5 rounded-2xl border transition-all flex items-center gap-3 w-full ${
            onClick ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-md' : 'cursor-default'
        } ${active ? 'ring-2 ring-indigo-600 border-indigo-500 shadow-md' : 'border-slate-200 shadow-xs'} bg-white`}
    >
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-base shrink-0 ${tone}`}>
            <i className={`fas ${icon}`}></i>
        </div>
        <div className="min-w-0">
            <div className="text-xl font-black font-mono tabular-nums text-slate-900 leading-tight">{value}</div>
            <div className="text-[11px] font-bold text-slate-600 truncate">{label}</div>
            {sub && <div className="text-[10px] font-semibold text-slate-400 truncate">{sub}</div>}
        </div>
    </button>
);

const FileUploadZone: React.FC<{
    onExcelUpload: (file: File) => void;
    onJsonUpload: (file: File) => void;
    isLoading: boolean;
    isAr: boolean;
}> = ({ onExcelUpload, onJsonUpload, isLoading, isAr }) => {
    const [dragActive, setDragActive] = useState(false);

    const handleDrag = useCallback((e: React.DragEvent<HTMLDivElement | HTMLLabelElement>) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.type === 'dragenter' || e.type === 'dragover') setDragActive(true);
        else if (e.type === 'dragleave') setDragActive(false);
    }, []);

    const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement | HTMLLabelElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setDragActive(false);
        const file = e.dataTransfer.files?.[0];
        if (!file) return;
        if (file.name.toLowerCase().endsWith('.json')) onJsonUpload(file);
        else onExcelUpload(file);
    }, [onExcelUpload, onJsonUpload]);

    return (
        <div className="space-y-4 print:hidden">
            <label
                htmlFor="smart-att-excel-upload"
                onDragEnter={handleDrag}
                onDragOver={handleDrag}
                onDragLeave={handleDrag}
                onDrop={handleDrop}
                className={`relative flex flex-col items-center justify-center w-full min-h-[220px] rounded-3xl border-2 border-dashed p-6 transition-all cursor-pointer group ${
                    dragActive
                        ? 'border-indigo-500 bg-indigo-50 scale-[1.01]'
                        : 'border-slate-300 bg-slate-50/70 hover:bg-white hover:border-indigo-400'
                } ${isLoading ? 'opacity-50 pointer-events-none' : ''}`}
            >
                <div className="w-16 h-16 bg-white rounded-2xl shadow-sm border border-slate-200 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                    <i className="fas fa-file-excel text-3xl text-emerald-600"></i>
                </div>
                <span className="text-base font-black text-slate-800 text-center">
                    {isAr
                        ? 'اسحب وأفلت ملف البصمة الإكسل (Total Time Card) أو اضغط للاختيار'
                        : 'Drop Fingerprint Excel (Total Time Card) or click to browse'}
                </span>
                <span className="text-xs text-slate-500 mt-1.5 text-center max-w-xl leading-relaxed">
                    {isAr
                        ? 'يتعرف تلقائياً على الأعمدة (A..I أو غيرها)، ويقارن كل بصمة بدوام الموظف الفعلي في السيستم والإجازات والتبديلات وبصمات التطبيق، ويكشف أعطال ساعة البصمة والدوام المجزأ وعبور منتصف الليل.'
                        : 'Auto-detects columns, compares against assigned schedules, leaves, swaps & app logs, and flags device clock offsets, split shifts, and midnight crossings.'}
                </span>
                <div className="flex flex-wrap items-center justify-center gap-2 mt-3">
                    <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">
                        XLSX / XLS / CSV
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-[10px] font-bold">
                        {isAr ? 'مقارنة مع الجدول الفعلي' : 'Schedule Comparison'}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-fuchsia-50 border border-fuchsia-200 text-fuchsia-800 text-[10px] font-bold">
                        {isAr ? 'حماية من خلل ساعة البصمة' : 'Clock Offset Guard'}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-bold">
                        {isAr ? 'دوام مجزأ + منتصف الليل' : 'Split & Midnight Safe'}
                    </span>
                </div>
                <input
                    id="smart-att-excel-upload"
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="sr-only"
                    onChange={e => {
                        const f = e.target.files?.[0];
                        if (f) onExcelUpload(f);
                        e.target.value = '';
                    }}
                    disabled={isLoading}
                />
            </label>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <label className="inline-flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-white px-5 py-2.5 rounded-xl font-bold text-xs cursor-pointer transition-all shadow-sm">
                    <i className="fas fa-file-code text-amber-400"></i>
                    <span>{isAr ? 'استيراد أرشيف JSON' : 'Import JSON Archive'}</span>
                    <input
                        type="file"
                        accept=".json"
                        className="hidden"
                        onChange={e => {
                            const f = e.target.files?.[0];
                            if (f) onJsonUpload(f);
                            e.target.value = '';
                        }}
                        disabled={isLoading}
                    />
                </label>
            </div>
        </div>
    );
};

const DailyComparisonRow: React.FC<{ rec: ComparedDailyRecord; isAr: boolean }> = ({ rec, isAr }) => {
    const st = getStatusMeta(rec.status, isAr);
    const hasRawDiffFromParsed =
        rec.allRawPunches.length > 0 &&
        (rec.rawBreakOut || rec.rawBreakIn || rec.hasDeviceAnomaly || rec.precautions.some(p => p.code === 'cross_midnight_next_day' || p.code === 'cross_midnight_same_row'));

    return (
        <tr
            className={`text-xs border-b border-slate-100 last:border-0 transition-colors print:border-slate-300 ${
                rec.status === 'absent'
                    ? 'bg-rose-50/40 hover:bg-rose-50/70'
                    : rec.hasDeviceAnomaly
                    ? 'bg-fuchsia-50/40 hover:bg-fuchsia-50/70'
                    : rec.status === 'missing_punch'
                    ? 'bg-amber-50/30 hover:bg-amber-50/60'
                    : rec.status === 'off' || rec.status === 'on_leave' || rec.status === 'sick_leave'
                    ? 'bg-slate-50/60 hover:bg-slate-100/70'
                    : 'bg-white hover:bg-slate-50'
            }`}
        >
            {/* Date & Day */}
            <td className="px-3 py-2.5 whitespace-nowrap">
                <div className="font-mono font-bold text-slate-900 text-[11px]">{rec.date}</div>
                <div className="text-[10px] font-semibold text-slate-500">{rec.weekday}</div>
            </td>

            {/* Expected Schedule from System */}
            <td className="px-3 py-2.5 min-w-[140px]">
                <div className="font-bold text-slate-800 text-[11px] leading-snug">{rec.expected.shiftLabel}</div>
                {rec.expected.locationLabel && rec.expected.locationLabel !== '-' && (
                    <div className="text-[10px] text-slate-500 truncate max-w-[180px]" title={rec.expected.locationLabel}>
                        {rec.expected.locationLabel}
                    </div>
                )}
                <div className="flex flex-wrap gap-1 mt-0.5">
                    {rec.expected.isSwap && (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[9px] font-bold">
                            Swap
                        </span>
                    )}
                    {rec.expected.isExtended && (
                        <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200 text-[9px] font-bold">
                            Extended
                        </span>
                    )}
                    {rec.expected.isRamadan && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[9px] font-bold">
                            Ramadan
                        </span>
                    )}
                    {rec.expected.permissionHours > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-cyan-50 text-cyan-800 border border-cyan-200 text-[9px] font-bold">
                            {isAr ? `إذن ${rec.expected.permissionHours.toFixed(1)}س` : `Perm ${rec.expected.permissionHours.toFixed(1)}h`}
                        </span>
                    )}
                </div>
            </td>

            {/* Excel Punches (Reconstructed + Raw) */}
            <td className="px-3 py-2.5 min-w-[165px]">
                {rec.displayTimestamps.length === 0 ? (
                    <span className="text-slate-400 text-[11px]">{isAr ? '— لا توجد بصمة —' : '— No punch —'}</span>
                ) : (
                    <div className="space-y-0.5 font-mono text-[11px] font-bold text-slate-800" dir="ltr">
                        {rec.displayTimestamps.map((ts, i) => (
                            <div key={i} className={rec.hasDeviceAnomaly && i === 0 ? 'text-fuchsia-800' : ''}>
                                {ts}
                            </div>
                        ))}
                    </div>
                )}
                {hasRawDiffFromParsed && (
                    <div className="text-[9.5px] text-slate-400 font-mono mt-1" dir="ltr">
                        Raw: {[
                            rec.rawClockIn ? `In:${rec.rawClockIn}` : '',
                            rec.rawClockOut ? `Out:${rec.rawClockOut}` : '',
                            rec.rawBreakOut ? `BOut:${rec.rawBreakOut}` : '',
                            rec.rawBreakIn ? `BIn:${rec.rawBreakIn}` : '',
                        ].filter(Boolean).join(' | ')}
                    </div>
                )}
                {rec.appPunches.length > 0 && (
                    <div className="text-[9.5px] text-sky-700 font-bold mt-1 flex items-center gap-1">
                        <i className="fas fa-mobile-screen text-[9px]"></i>
                        <span dir="ltr">
                            {rec.appPunches.map(p => `${p.type}:${p.time}`).join(' · ')}
                        </span>
                    </div>
                )}
            </td>

            {/* Actual vs Scheduled Hours */}
            <td className="px-3 py-2.5 text-center font-mono tabular-nums whitespace-nowrap">
                <div className="font-black text-slate-900">{rec.actualHours > 0 ? `${rec.actualHours.toFixed(2)}h` : '-'}</div>
                {rec.expectedHours > 0 && (
                    <div className="text-[10px] text-slate-400 font-semibold">/ {rec.expectedHours.toFixed(1)}h</div>
                )}
            </td>

            {/* Late / Early */}
            <td className="px-3 py-2.5 text-center font-mono tabular-nums whitespace-nowrap">
                {rec.latenessMinutes > 0 && (
                    <div className="text-amber-700 font-black text-[11px]">
                        +{formatMinsHM(rec.latenessMinutes)}
                    </div>
                )}
                {rec.earlyDepartureMinutes > 0 && (
                    <div className="text-orange-700 font-bold text-[10px]">
                        -{formatMinsHM(rec.earlyDepartureMinutes)}
                    </div>
                )}
                {rec.latenessMinutes === 0 && rec.earlyDepartureMinutes === 0 && (
                    <span className="text-slate-300">-</span>
                )}
            </td>

            {/* OT / Short */}
            <td className="px-3 py-2.5 text-center font-mono tabular-nums whitespace-nowrap">
                {rec.overtimeHours > 0 && (
                    <div className="text-emerald-700 font-black text-[11px]">+{rec.overtimeHours.toFixed(2)}h</div>
                )}
                {rec.shortfallHours > 0 && (
                    <div className="text-rose-700 font-bold text-[10px]">-{rec.shortfallHours.toFixed(2)}h</div>
                )}
                {rec.overtimeHours === 0 && rec.shortfallHours === 0 && (
                    <span className="text-slate-300">-</span>
                )}
            </td>

            {/* Status & Precautions */}
            <td className="px-3 py-2.5 min-w-[210px]">
                <div className="flex flex-wrap items-center gap-1">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-black ${st.cls}`}>
                        <i className={`fas ${st.icon} text-[9px]`}></i>
                        {st.label}
                    </span>
                </div>
                {rec.precautions.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                        {rec.precautions
                            .filter(p => !(p.code === 'schedule_absent' && rec.status === 'absent'))
                            .map((p, idx) => (
                                <span
                                    key={idx}
                                    title={isAr ? p.detailAr : p.detailEn}
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9.5px] font-bold ${precautionBadgeClass(p.severity)}`}
                                >
                                    {isAr ? p.labelAr : p.labelEn}
                                </span>
                            ))}
                    </div>
                )}
            </td>
        </tr>
    );
};

const EmployeeCompareRow: React.FC<{
    emp: ComparedEmployeeSummary;
    isAr: boolean;
    onOpenLinkModal: () => void;
    activeFilter: FilterTab;
}> = ({ emp, isAr, onOpenLinkModal, activeFilter }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [showOnlyIssues, setShowOnlyIssues] = useState(false);

    useEffect(() => {
        if (activeFilter !== 'all' && activeFilter !== 'unmatched' && emp.needsReviewCount > 0) {
            setShowOnlyIssues(false);
        }
    }, [activeFilter, emp.needsReviewCount]);

    const visibleRecords = showOnlyIssues
        ? emp.records.filter(r => r.needsReview || r.latenessMinutes > 0 || r.earlyDepartureMinutes > 0)
        : emp.records;

    const matchBadge = !emp.matchedUser
        ? { text: isAr ? 'غير مربوط' : 'Unlinked', cls: 'bg-rose-50 text-rose-700 border-rose-200' }
        : emp.matchMethod === 'emp_number'
        ? { text: isAr ? 'رقم وظيفي' : 'Emp #', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
        : emp.matchMethod === 'manual'
        ? { text: isAr ? 'ربط يدوي' : 'Linked', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' }
        : { text: isAr ? 'مطابق بالاسم' : 'Name Match', cls: 'bg-teal-50 text-teal-700 border-teal-200' };

    return (
        <>
            <tr
                onClick={() => setIsOpen(!isOpen)}
                className={`border-b border-slate-100 cursor-pointer transition-colors print:break-inside-avoid ${
                    emp.hasCriticalAnomaly
                        ? 'bg-fuchsia-50/35 hover:bg-fuchsia-50/65'
                        : emp.absentDays > 0
                        ? 'bg-rose-50/20 hover:bg-rose-50/45'
                        : isOpen
                        ? 'bg-indigo-50/40'
                        : 'bg-white hover:bg-slate-50'
                }`}
            >
                <td className="px-4 py-3.5 min-w-[230px]">
                    <div className="flex items-center gap-3">
                        <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-black text-white shrink-0 print:hidden ${
                                emp.hasCriticalAnomaly
                                    ? 'bg-fuchsia-600'
                                    : !emp.matchedUser
                                    ? 'bg-rose-500'
                                    : emp.absentDays > 0
                                    ? 'bg-amber-600'
                                    : 'bg-indigo-600'
                            }`}
                        >
                            {(emp.displayName || '?').trim().charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-black text-slate-900 text-xs truncate">{emp.displayName}</span>
                                <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${matchBadge.cls}`}>
                                    {matchBadge.text}
                                </span>
                                {emp.excelId && (
                                    <span className="font-mono text-[9.5px] font-bold text-slate-400">#{emp.excelId}</span>
                                )}
                            </div>
                            {emp.matchedUser && emp.matchedUser.name !== emp.excelName && (
                                <div className="text-[10px] text-slate-400 truncate">Excel: {emp.excelName}</div>
                            )}
                            {emp.employeeAlerts.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-1">
                                    {emp.employeeAlerts.map((al, i) => (
                                        <span
                                            key={i}
                                            className={`px-1.5 py-0.5 rounded border text-[9.5px] font-bold ${precautionBadgeClass(al.severity)}`}
                                        >
                                            {isAr ? al.labelAr : al.labelEn}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </td>

                <td className="px-3 py-3.5 text-center font-mono tabular-nums text-xs">
                    <span className="font-black text-slate-900">{emp.totalWorkDays}</span>
                    {emp.scheduledWorkDays > 0 && (
                        <span className="text-slate-400 text-[10px]"> / {emp.scheduledWorkDays}</span>
                    )}
                </td>

                <td className="px-3 py-3.5 text-center">
                    <span className={`px-2 py-0.5 rounded-md font-mono text-xs font-black ${emp.absentDays > 0 ? 'bg-rose-100 text-rose-800' : 'text-slate-300'}`}>
                        {emp.absentDays}
                    </span>
                </td>

                <td className="px-3 py-3.5 text-center">
                    <span className={`px-2 py-0.5 rounded-md font-mono text-xs font-black ${emp.totalLatenessHours > 0 ? 'bg-amber-100 text-amber-900' : 'text-slate-300'}`}>
                        {emp.totalLatenessHours > 0 ? `${emp.totalLatenessHours.toFixed(1)}h` : '-'}
                    </span>
                    {emp.lateDays > 0 && (
                        <div className="text-[9.5px] text-amber-700 font-bold mt-0.5">{emp.lateDays} {isAr ? 'يوم' : 'd'}</div>
                    )}
                </td>

                <td className="px-3 py-3.5 text-center">
                    <span className={`px-2 py-0.5 rounded-md font-mono text-xs font-black ${emp.totalOvertimeHours > 0 ? 'bg-emerald-100 text-emerald-800' : 'text-slate-300'}`}>
                        {emp.totalOvertimeHours > 0 ? `+${emp.totalOvertimeHours.toFixed(1)}h` : '-'}
                    </span>
                    {(emp.fridaysWorked > 0 || emp.offDaysWorked > 0) && (
                        <div className="text-[9.5px] text-indigo-700 font-bold mt-0.5">
                            {emp.fridaysWorked > 0 ? `${emp.fridaysWorked}${isAr ? 'ج' : 'F'}` : ''}
                            {emp.fridaysWorked > 0 && emp.offDaysWorked > 0 ? ' · ' : ''}
                            {emp.offDaysWorked > 0 ? `${emp.offDaysWorked}${isAr ? ' أوف' : 'O'}` : ''}
                        </div>
                    )}
                </td>

                <td className="px-3 py-3.5 text-center">
                    <div className="flex flex-col items-center gap-0.5">
                        {emp.missingPunchDays > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-mono text-[10px] font-black">
                                {emp.missingPunchDays} {isAr ? 'ناقصة' : 'miss'}
                            </span>
                        )}
                        {emp.deviceAnomalyDays > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-fuchsia-100 text-fuchsia-900 font-mono text-[10px] font-black">
                                {emp.deviceAnomalyDays} {isAr ? 'شاذة' : 'anom'}
                            </span>
                        )}
                        {emp.missingPunchDays === 0 && emp.deviceAnomalyDays === 0 && (
                            <span className="text-slate-300 text-xs">-</span>
                        )}
                    </div>
                </td>

                <td className="px-3 py-3.5 text-center font-mono text-[11px] font-bold text-slate-600">
                    <div className="text-purple-700">{emp.leaveDays + emp.sickLeaveDays > 0 ? `${emp.leaveDays + emp.sickLeaveDays} ${isAr ? 'إج' : 'L'}` : ''}</div>
                    <div className="text-slate-400 text-[10px]">{emp.offDays > 0 ? `${emp.offDays} OFF` : ''}</div>
                </td>

                <td className="px-3 py-3.5 text-center print:hidden">
                    <div className="flex items-center justify-center gap-1.5">
                        {!emp.matchedUser && (
                            <button
                                type="button"
                                onClick={e => {
                                    e.stopPropagation();
                                    onOpenLinkModal();
                                }}
                                className="px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[10px] font-black cursor-pointer"
                            >
                                <i className="fas fa-link me-1"></i>
                                {isAr ? 'ربط' : 'Link'}
                            </button>
                        )}
                        <span className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center text-slate-500">
                            <i className={`fas fa-chevron-${isOpen ? 'up' : 'down'} text-[10px]`}></i>
                        </span>
                    </div>
                </td>
            </tr>

            {isOpen && (
                <tr className="print:table-row">
                    <td colSpan={8} className="p-0 bg-slate-50/90 border-b border-slate-200">
                        <div className="p-3 sm:p-4 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-700">
                                    <i className="fas fa-scale-balanced text-indigo-600"></i>
                                    <span>{isAr ? `مقارنة يومية مفصلة: ${emp.displayName}` : `Daily Comparison: ${emp.displayName}`}</span>
                                    <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px]">
                                        {isAr ? `الفعلي ${emp.totalActualHours}س` : `Actual ${emp.totalActualHours}h`}
                                        {emp.totalScheduledHours > 0 ? ` / ${isAr ? `المجدول ${emp.totalScheduledHours}س` : `Sched ${emp.totalScheduledHours}h`}` : ''}
                                    </span>
                                    {emp.splitDaysReconstructed > 0 && (
                                        <span className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 text-[10px]">
                                            {isAr ? `${emp.splitDaysReconstructed} يوم مجزأ` : `${emp.splitDaysReconstructed} split`}
                                        </span>
                                    )}
                                    {emp.crossMidnightDays > 0 && (
                                        <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 text-[10px]">
                                            {isAr ? `${emp.crossMidnightDays} منتصف ليل` : `${emp.crossMidnightDays} midnight`}
                                        </span>
                                    )}
                                    {emp.appCrossCheckHits > 0 && (
                                        <span className="px-2 py-0.5 rounded bg-cyan-50 border border-cyan-200 text-cyan-800 text-[10px]">
                                            {isAr ? `${emp.appCrossCheckHits} بصمة بالتطبيق` : `${emp.appCrossCheckHits} app logs`}
                                        </span>
                                    )}
                                </div>

                                <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 cursor-pointer print:hidden">
                                    <input
                                        type="checkbox"
                                        checked={showOnlyIssues}
                                        onChange={e => setShowOnlyIssues(e.target.checked)}
                                        className="rounded border-slate-300 text-indigo-600"
                                    />
                                    <span>{isAr ? 'عرض الملاحظات فقط' : 'Issues only'}</span>
                                </label>
                            </div>

                            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
                                <table className="w-full text-start">
                                    <thead className="bg-slate-100 text-[10px] font-black text-slate-600 uppercase border-b border-slate-200">
                                        <tr>
                                            <th className="px-3 py-2 text-start">{isAr ? 'التاريخ' : 'Date'}</th>
                                            <th className="px-3 py-2 text-start">{isAr ? 'الدوام المجدول' : 'Scheduled Shift'}</th>
                                            <th className="px-3 py-2 text-start">{isAr ? 'بصمات الإكسل (المعالجة + التطبيق)' : 'Excel & App Punches'}</th>
                                            <th className="px-3 py-2 text-center">{isAr ? 'الساعات' : 'Hours'}</th>
                                            <th className="px-3 py-2 text-center">{isAr ? 'تأخير / مبكر' : 'Late / Early'}</th>
                                            <th className="px-3 py-2 text-center">{isAr ? 'إضافي / عجز' : 'OT / Short'}</th>
                                            <th className="px-3 py-2 text-start">{isAr ? 'الحالة والاحتياطات' : 'Status & Precautions'}</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {visibleRecords.length === 0 ? (
                                            <tr>
                                                <td colSpan={7} className="p-6 text-center text-xs font-bold text-slate-400">
                                                    {isAr ? 'لا توجد ملاحظات أو مخالفات لهذا الموظف.' : 'No issues found for this employee.'}
                                                </td>
                                            </tr>
                                        ) : (
                                            visibleRecords.map(r => <DailyComparisonRow key={r.id} rec={r} isAr={isAr} />)
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </td>
                </tr>
            )}
        </>
    );
};

// ============================================================================
// MAIN PAGE
// ============================================================================

const AttendanceAnalyzer: React.FC = () => {
    const { t, dir, language } = useLanguage();
    const isAr = language === 'ar';
    const { selectedDepartmentId } = useDepartment();
    const navigate = useNavigate();

    const [stage, setStage] = useState<'upload' | 'analysis'>('upload');
    const [isLoading, setIsLoading] = useState(false);
    const [loadingMsg, setLoadingMsg] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [showSettings, setShowSettings] = useState(false);
    const [showLinkModal, setShowLinkModal] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeFilter, setActiveFilter] = useState<FilterTab>('all');

    // Settings persisted locally
    const [settings, setSettings] = useState<SmartAttendanceSettings>(() => {
        try {
            const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
            if (raw) return { ...DEFAULT_SMART_ATTENDANCE_SETTINGS, ...JSON.parse(raw) };
        } catch {}
        return DEFAULT_SMART_ATTENDANCE_SETTINGS;
    });

    // Manual employee links persisted locally
    const [manualLinks, setManualLinks] = useState<Record<string, string>>(() => {
        try {
            const raw = localStorage.getItem(STORAGE_LINKS_KEY);
            if (raw) return JSON.parse(raw);
        } catch {}
        return {};
    });

    // Loaded workbook + live Firestore context
    const [workbook, setWorkbook] = useState<ParsedAttendanceWorkbook | null>(null);
    const [systemUsers, setSystemUsers] = useState<User[]>([]);
    const [systemSchedules, setSystemSchedules] = useState<Schedule[]>([]);
    const [systemLeaves, setSystemLeaves] = useState<LeaveRequest[]>([]);
    const [systemActions, setSystemActions] = useState<ActionLog[]>([]);
    const [systemAppLogs, setSystemAppLogs] = useState<AttendanceLog[]>([]);

    // Save preferences
    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
        } catch {}
    }, [settings]);

    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_LINKS_KEY, JSON.stringify(manualLinks));
        } catch {}
    }, [manualLinks]);

    // Fetch live Firestore context for workbook date range
    const fetchSystemContext = useCallback(async (startDate: string, endDate: string) => {
        const months = getMonthsForRange(startDate, endDate);

        const [usersSnap, leavesSnap, actionsSnap, schDateSnap, schMonthSnap, logsDateSnap] = await Promise.all([
            getDocs(collection(db, 'users')),
            getDocs(collection(db, 'leaveRequests')),
            getDocs(collection(db, 'actions')),
            getDocs(query(collection(db, 'schedules'), where('date', '>=', startDate), where('date', '<=', endDate))).catch(() => null),
            months.length > 0
                ? getDocs(query(collection(db, 'schedules'), where('month', 'in', months.slice(0, 10)))).catch(() => null)
                : Promise.resolve(null),
            getDocs(query(collection(db, 'attendance_logs'), where('date', '>=', startDate), where('date', '<=', endDate))).catch(() => null),
        ]);

        const users = usersSnap.docs.map(d => ({ ...d.data(), id: d.id } as User));
        const leaves = leavesSnap.docs.map(d => ({ ...d.data(), id: d.id } as LeaveRequest));
        const actions = actionsSnap.docs.map(d => ({ ...d.data(), id: d.id } as ActionLog));

        const schMap = new Map<string, Schedule>();
        schDateSnap?.docs.forEach(d => schMap.set(d.id, { ...d.data(), id: d.id } as Schedule));
        schMonthSnap?.docs.forEach(d => schMap.set(d.id, { ...d.data(), id: d.id } as Schedule));
        const schedules = Array.from(schMap.values());

        const appLogs: AttendanceLog[] = logsDateSnap
            ? logsDateSnap.docs.map(d => ({ ...d.data(), id: d.id } as AttendanceLog))
            : [];

        setSystemUsers(users);
        setSystemLeaves(leaves);
        setSystemActions(actions);
        setSystemSchedules(schedules);
        setSystemAppLogs(appLogs);
    }, []);

    // Filter users optionally by department
    const effectiveUsers = useMemo(() => {
        if (!settings.useDepartmentFilter || !selectedDepartmentId) return systemUsers;
        return systemUsers.filter(
            u =>
                u.departmentId === selectedDepartmentId ||
                (Array.isArray(u.departments) && u.departments.includes(selectedDepartmentId))
        );
    }, [systemUsers, settings.useDepartmentFilter, selectedDepartmentId]);

    // Live comparison report (recomputes instantly when settings or manualLinks change!)
    const report = useMemo<SmartComparisonReport | null>(() => {
        if (!workbook) return null;
        return runSmartAttendanceComparison(
            workbook,
            effectiveUsers,
            systemSchedules,
            systemLeaves,
            systemActions,
            systemAppLogs,
            settings,
            manualLinks
        );
    }, [workbook, effectiveUsers, systemSchedules, systemLeaves, systemActions, systemAppLogs, settings, manualLinks]);

    // Auto-save compatible payroll summary whenever report updates
    useEffect(() => {
        if (!report || report.employees.length === 0) return;
        try {
            const yearMonth = report.workbookMeta.startDate?.slice(0, 7) || new Date().toISOString().slice(0, 7);
            const docId = `analysis_${yearMonth}`;
            const summariesPayload = report.employees.map(e => ({
                employeeName: e.displayName,
                excelName: e.excelName,
                employeeId: e.excelId,
                userId: e.matchedUser?.id || null,
                totalWorkDays: e.totalWorkDays,
                fridaysWorked: e.fridaysWorked,
                absentDays: e.absentDays,
                sickLeaveDays: e.sickLeaveDays,
                leaveDays: e.leaveDays,
                totalOvertimeHours: e.totalOvertimeHours,
                totalLatenessHours: e.totalLatenessHours,
                totalShortfallHours: e.totalShortfallHours,
                deviceAnomalyDays: e.deviceAnomalyDays,
                missingPunchDays: e.missingPunchDays,
            }));

            const payload = {
                month: yearMonth,
                startDate: report.workbookMeta.startDate,
                endDate: report.workbookMeta.endDate,
                totalEmployees: summariesPayload.length,
                summaries: summariesPayload,
                updatedAt: new Date().toISOString(),
                timestamp: Date.now(),
            };

            setDoc(doc(db, 'attendance_analysis', docId), payload).catch(() => {});
            setDoc(doc(db, 'attendance_analysis', 'analysis_latest'), payload).catch(() => {});
            localStorage.setItem(
                'smart_attendance_analysis',
                JSON.stringify({ month: yearMonth, summaries: summariesPayload })
            );
        } catch {}
    }, [report]);

    // Upload Excel handler
    const handleExcelUpload = async (file: File) => {
        setIsLoading(true);
        setError(null);
        setLoadingMsg(isAr ? 'جاري قراءة ملف الإكسل والتعرف على الأعمدة...' : 'Reading Excel & detecting columns...');

        try {
            const parsed = await parseAttendanceExcelFile(file);
            setLoadingMsg(
                isAr
                    ? `تم قراءة ${parsed.rows.length} صف (${parsed.employees.length} موظف) — جاري سحب الدوامات والإجازات وبصمات التطبيق...`
                    : `Parsed ${parsed.rows.length} rows (${parsed.employees.length} staff) — fetching schedules & logs...`
            );
            await fetchSystemContext(parsed.startDate, parsed.endDate);
            setWorkbook(parsed);
            setActiveFilter('all');
            setSearchQuery('');
            setStage('analysis');
        } catch (e: any) {
            console.error(e);
            setError(e?.message || (isAr ? 'تعذر قراءة ملف الإكسل.' : 'Failed to parse Excel file.'));
        } finally {
            setIsLoading(false);
            setLoadingMsg('');
        }
    };

    // Upload JSON Archive handler (converts to ParsedAttendanceWorkbook so it also compares with schedules!)
    const handleJsonUpload = (file: File) => {
        setIsLoading(true);
        setError(null);
        setLoadingMsg(isAr ? 'جاري قراءة ملف الأرشيف JSON...' : 'Reading JSON archive...');
        const reader = new FileReader();
        reader.onload = async ev => {
            try {
                const json = JSON.parse(String(ev.target?.result || '[]'));
                if (!Array.isArray(json)) throw new Error('تنسيق JSON غير صالح — يُتوقع مصفوفة سجلات.');

                const grouped = new Map<string, any[]>();
                json.forEach((log: any) => {
                    const name = log.userName || log.name || 'Unknown';
                    const d = log.date || safeDateStr(log.timestamp);
                    if (!d) return;
                    const k = `${name}__${d}`;
                    if (!grouped.has(k)) grouped.set(k, []);
                    grouped.get(k)!.push(log);
                });

                const rows: ParsedAttendanceWorkbook['rows'] = [];
                const empMap = new Map<string, ParsedAttendanceWorkbook['employees'][number]>();
                grouped.forEach((logs, idxKey) => {
                    logs.sort((a, b) => {
                        const ta = a.timestamp?.seconds || (new Date(a.timestamp || 0).getTime() / 1000);
                        const tb = b.timestamp?.seconds || (new Date(b.timestamp || 0).getTime() / 1000);
                        return ta - tb;
                    });
                    const fmt = (l: any) => {
                        if (!l) return null;
                        const dt = l.timestamp?.seconds ? new Date(l.timestamp.seconds * 1000) : new Date(l.timestamp);
                        if (isNaN(dt.getTime())) return null;
                        return `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
                    };
                    const name = logs[0].userName || logs[0].name || 'Unknown';
                    const date = logs[0].date || safeDateStr(logs[0].timestamp);
                    const punches = logs.map(fmt).filter(Boolean) as string[];
                    const ins = logs.filter(l => l.type === 'IN');
                    const outs = logs.filter(l => l.type === 'OUT');
                    const excelKey = `nm:${name.toLowerCase().trim()}`;

                    rows.push({
                        rowIndex: rows.length + 1,
                        employeeId: logs[0].employeeNumber || '',
                        employeeName: name,
                        department: '',
                        date,
                        weekday: new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long' }),
                        clockIn: fmt(ins[0]),
                        clockOut: fmt(outs[outs.length - 1]),
                        breakOut: outs.length > 1 ? fmt(outs[0]) : null,
                        breakIn: ins.length > 1 ? fmt(ins[1]) : null,
                        rawPunches: punches,
                    });

                    if (!empMap.has(excelKey)) {
                        empMap.set(excelKey, {
                            excelKey,
                            employeeId: logs[0].employeeNumber || '',
                            employeeName: name,
                            department: '',
                            rowCount: 0,
                            punchedDays: 0,
                        });
                    }
                    const ref = empMap.get(excelKey)!;
                    ref.rowCount++;
                    if (punches.length > 0) ref.punchedDays++;
                    void idxKey;
                });

                if (rows.length === 0) throw new Error('لا توجد سجلات صالحة داخل ملف JSON.');
                const dates = Array.from(new Set(rows.map(r => r.date))).sort();
                const parsed: ParsedAttendanceWorkbook = {
                    fileName: file.name,
                    sheetName: 'JSON_Archive',
                    exportDate: null,
                    startDate: dates[0],
                    endDate: dates[dates.length - 1],
                    allDates: dates,
                    rows,
                    employees: Array.from(empMap.values()),
                    detectedFormat: 'auto_header',
                    detectedColumns: { employeeId: -1, employeeName: 1, department: -1, date: 3, weekday: 4, clockIn: 5, clockOut: 6, breakOut: 7, breakIn: 8 },
                    duplicateRowsMerged: 0,
                    warnings: [],
                };

                await fetchSystemContext(parsed.startDate, parsed.endDate);
                setWorkbook(parsed);
                setStage('analysis');
            } catch (err: any) {
                setError(err?.message || 'فشل قراءة ملف JSON');
            } finally {
                setIsLoading(false);
                setLoadingMsg('');
            }
        };
        reader.readAsText(file);
    };

    // Filtered employee list
    const filteredEmployees = useMemo(() => {
        if (!report) return [];
        const q = searchQuery.trim().toLowerCase();
        return report.employees.filter(emp => {
            if (activeFilter === 'review' && emp.needsReviewCount === 0 && !emp.hasCriticalAnomaly) return false;
            if (activeFilter === 'absent' && emp.absentDays === 0) return false;
            if (activeFilter === 'anomaly' && emp.deviceAnomalyDays === 0) return false;
            if (activeFilter === 'missing' && emp.missingPunchDays === 0) return false;
            if (activeFilter === 'late' && emp.lateDays === 0 && emp.earlyOutDays === 0) return false;
            if (activeFilter === 'overtime' && emp.totalOvertimeHours === 0) return false;
            if (activeFilter === 'leaves' && emp.leaveDays + emp.sickLeaveDays + emp.offDays === 0) return false;
            if (activeFilter === 'extra_day' && emp.fridaysWorked + emp.offDaysWorked === 0) return false;
            if (activeFilter === 'unmatched' && emp.matchedUser !== null) return false;

            if (!q) return true;
            return (
                emp.displayName.toLowerCase().includes(q) ||
                emp.excelName.toLowerCase().includes(q) ||
                emp.excelId.toLowerCase().includes(q) ||
                emp.excelDepartment.toLowerCase().includes(q)
            );
        });
    }, [report, activeFilter, searchQuery]);

    // Multi-sheet Excel Export
    const handleExportExcel = () => {
        if (!report) return;
        const wb = XLSX.utils.book_new();

        // 1. Summary sheet
        const summarySheet = report.employees.map(e => ({
            'Employee ID': e.excelId,
            'Excel Name': e.excelName,
            'System Name': e.matchedUser?.name || 'UNLINKED',
            'Match Method': e.matchMethod,
            'Department': e.excelDepartment,
            'Scheduled Days': e.scheduledWorkDays,
            'Worked Days': e.totalWorkDays,
            'Absent Days': e.absentDays,
            'Leave Days': e.leaveDays + e.sickLeaveDays,
            'OFF Days': e.offDays,
            'Fridays Worked': e.fridaysWorked,
            'OFF Days Worked': e.offDaysWorked,
            'Late Days': e.lateDays,
            'Late Hours': e.totalLatenessHours,
            'Early Out Hours': e.totalEarlyDepartureHours,
            'Actual Hours': e.totalActualHours,
            'Scheduled Hours': e.totalScheduledHours,
            'Overtime Hours': e.totalOvertimeHours,
            'Shortfall Hours': e.totalShortfallHours,
            'Missing Punch Days': e.missingPunchDays,
            'Clock Anomaly Days': e.deviceAnomalyDays,
            'App Punch Hits': e.appCrossCheckHits,
            'Notes': e.employeeAlerts.map(a => a.labelAr).join(' | '),
        }));
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summarySheet), 'Summary');

        // 2. Daily Comparison sheet
        const dailySheet: any[] = [];
        report.employees.forEach(e => {
            e.records.forEach(r => {
                dailySheet.push({
                    'Employee': e.displayName,
                    'Excel ID': e.excelId,
                    'Date': r.date,
                    'Weekday': r.weekday,
                    'Scheduled Shift': r.expected.shiftLabel,
                    'Scheduled Location': r.expected.locationLabel,
                    'Raw Clock In': r.rawClockIn || '',
                    'Raw Clock Out': r.rawClockOut || '',
                    'Raw Break Out': r.rawBreakOut || '',
                    'Raw Break In': r.rawBreakIn || '',
                    'Processed Punches': r.displayTimestamps.join(' / '),
                    'App Punches': r.appPunches.map(p => `${p.type}:${p.time}`).join(', '),
                    'Actual Hours': r.actualHours,
                    'Expected Hours': r.expectedHours,
                    'Overtime Hours': r.overtimeHours,
                    'Shortfall Hours': r.shortfallHours,
                    'Late Minutes': r.latenessMinutes,
                    'Early Out Minutes': r.earlyDepartureMinutes,
                    'Status': getStatusMeta(r.status, true).label,
                    'Precautions': r.precautions.map(p => p.labelAr).join(' | '),
                });
            });
        });
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dailySheet), 'Daily Comparison');

        // 3. Anomalies & Review Sheet
        const reviewRows = dailySheet.filter((_, idx) => {
            // rebuild check directly
            return idx >= 0;
        });
        void reviewRows;
        const anomaliesSheet: any[] = [];
        report.employees.forEach(e => {
            e.records
                .filter(r => r.needsReview || r.hasDeviceAnomaly || r.status === 'absent' || r.status === 'missing_punch')
                .forEach(r => {
                    anomaliesSheet.push({
                        'Employee': e.displayName,
                        'Excel ID': e.excelId,
                        'Date': r.date,
                        'Status': getStatusMeta(r.status, true).label,
                        'Scheduled': r.expected.shiftLabel,
                        'Raw Punches': r.allRawPunches.join(', '),
                        'Suspected Clock In': r.suggestedClockIn || '',
                        'Details': r.precautions.map(p => p.detailAr || p.labelAr).join(' | '),
                    });
                });
        });
        if (anomaliesSheet.length > 0) {
            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(anomaliesSheet), 'Review & Anomalies');
        }

        XLSX.writeFile(wb, `Smart_Attendance_Compare_${report.workbookMeta.startDate}_to_${report.workbookMeta.endDate}.xlsx`);
    };

    const resetApp = () => {
        setStage('upload');
        setWorkbook(null);
        setError(null);
        setActiveFilter('all');
        setSearchQuery('');
    };

    const filterTabs: { id: FilterTab; label: string; count: number; cls?: string }[] = report
        ? [
              { id: 'all', label: isAr ? 'الكل' : 'All', count: report.globalStats.totalEmployees },
              { id: 'review', label: isAr ? 'يحتاج مراجعة' : 'Needs Review', count: report.employees.filter(e => e.needsReviewCount > 0 || e.hasCriticalAnomaly).length, cls: 'text-rose-700' },
              { id: 'anomaly', label: isAr ? 'خلل ساعة بصمة' : 'Clock Anomaly', count: report.globalStats.totalDeviceAnomalyEmployees, cls: 'text-fuchsia-700' },
              { id: 'absent', label: isAr ? 'غياب' : 'Absent', count: report.employees.filter(e => e.absentDays > 0).length, cls: 'text-rose-700' },
              { id: 'missing', label: isAr ? 'بصمة ناقصة' : 'Missing Punch', count: report.employees.filter(e => e.missingPunchDays > 0).length, cls: 'text-amber-700' },
              { id: 'late', label: isAr ? 'تأخير / مبكر' : 'Late / Early', count: report.employees.filter(e => e.lateDays > 0 || e.earlyOutDays > 0).length },
              { id: 'overtime', label: isAr ? 'إضافي' : 'Overtime', count: report.employees.filter(e => e.totalOvertimeHours > 0).length, cls: 'text-emerald-700' },
              { id: 'extra_day', label: isAr ? 'عمل جمعة/أوف' : 'Extra Day', count: report.employees.filter(e => e.fridaysWorked + e.offDaysWorked > 0).length },
              { id: 'leaves', label: isAr ? 'إجازات / أوف' : 'Leaves / OFF', count: report.employees.filter(e => e.leaveDays + e.sickLeaveDays + e.offDays > 0).length },
              { id: 'unmatched', label: isAr ? 'غير مربوط' : 'Unlinked', count: report.globalStats.unmatchedEmployees, cls: 'text-rose-700' },
          ]
        : [];

    return (
        <div className="max-w-[1440px] mx-auto space-y-5 pb-20 px-2 sm:px-0 print:p-0 print:max-w-none print:space-y-2" dir={dir}>
            <PrintHeader title={t('att.title')} subtitle="SCHEDULE VS FINGERPRINT AUDIT REPORT" />

            {/* Header Hero */}
            <div className="bg-gradient-to-l from-slate-900 via-indigo-950 to-sky-950 rounded-3xl p-5 sm:p-6 text-white shadow-lg print:hidden">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                        <div className="w-14 h-14 bg-white/15 rounded-2xl flex items-center justify-center border border-white/20 shrink-0">
                            <i className="fas fa-fingerprint text-2xl text-teal-300"></i>
                        </div>
                        <div className="min-w-0">
                            <h1 className="text-xl sm:text-2xl font-black tracking-tight">{t('att.title')}</h1>
                            <p className="text-xs text-sky-100/85 mt-1 max-w-2xl leading-relaxed">
                                {isAr
                                    ? 'ارفع ملف البصمة الإكسل (Total Time Card) ليتم مقارنته تلقائياً مع جدول دوام كل موظف الفعلي والإجازات والأذون والتبديلات وبصمات التطبيق مع تطبيق كل الاحتياطات.'
                                    : 'Upload a fingerprint Excel file to automatically audit punches against live schedules, approved leaves, swaps, permissions, and app logs with full safeguards.'}
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={() => setShowSettings(s => !s)}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer flex items-center gap-1.5 ${
                                showSettings
                                    ? 'bg-white text-slate-900 border-white'
                                    : 'bg-white/10 hover:bg-white/20 text-white border-white/20'
                            }`}
                        >
                            <i className="fas fa-sliders"></i>
                            <span>{isAr ? 'إعدادات الاحتياطات' : 'Safeguard Settings'}</span>
                        </button>
                        {stage === 'analysis' && (
                            <>
                                <button
                                    type="button"
                                    onClick={() => setShowLinkModal(true)}
                                    className="px-3.5 py-2 rounded-xl bg-teal-500/20 hover:bg-teal-500/30 border border-teal-300/30 text-teal-100 text-xs font-bold cursor-pointer flex items-center gap-1.5"
                                >
                                    <i className="fas fa-link"></i>
                                    <span>{isAr ? 'ربط الموظفين' : 'Link Staff'}</span>
                                    {report && report.globalStats.unmatchedEmployees > 0 && (
                                        <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black">
                                            {report.globalStats.unmatchedEmployees}
                                        </span>
                                    )}
                                </button>
                                <button
                                    type="button"
                                    onClick={resetApp}
                                    className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5"
                                >
                                    <i className="fas fa-rotate-right"></i>
                                    <span>{isAr ? 'رفع ملف جديد' : 'New File'}</span>
                                </button>
                            </>
                        )}
                    </div>
                </div>
            </div>

            {/* Settings Drawer */}
            {showSettings && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3 print:hidden">
                    <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-black text-slate-900 flex items-center gap-2">
                            <i className="fas fa-shield-halved text-indigo-600"></i>
                            {isAr ? 'ضوابط المقارنة والاحتياطات التلقائية (تُطبق فوراً)' : 'Comparison Rules & Safeguards (Applied Live)'}
                        </h3>
                        <button
                            type="button"
                            onClick={() => setSettings(DEFAULT_SMART_ATTENDANCE_SETTINGS)}
                            className="text-[11px] font-bold text-indigo-700 hover:underline cursor-pointer"
                        >
                            {isAr ? 'استعادة الافتراضي' : 'Reset Defaults'}
                        </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                        <label className="space-y-1 text-[11px] font-bold text-slate-700">
                            <span>{isAr ? 'سماح التأخير (دقيقة)' : 'Late Grace (min)'}</span>
                            <input
                                type="number"
                                min={0}
                                max={120}
                                value={settings.lateGraceMinutes}
                                onChange={e => setSettings(s => ({ ...s, lateGraceMinutes: Math.max(0, Number(e.target.value) || 0) }))}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono text-xs"
                            />
                        </label>
                        <label className="space-y-1 text-[11px] font-bold text-slate-700">
                            <span>{isAr ? 'سماح المبكر (دقيقة)' : 'Early Out Grace (min)'}</span>
                            <input
                                type="number"
                                min={0}
                                max={120}
                                value={settings.earlyOutGraceMinutes}
                                onChange={e => setSettings(s => ({ ...s, earlyOutGraceMinutes: Math.max(0, Number(e.target.value) || 0) }))}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono text-xs"
                            />
                        </label>
                        <label className="space-y-1 text-[11px] font-bold text-slate-700">
                            <span>{isAr ? 'أقل إضافي يُحسب (د)' : 'Min Overtime (min)'}</span>
                            <input
                                type="number"
                                min={0}
                                max={180}
                                value={settings.minOvertimeMinutes}
                                onChange={e => setSettings(s => ({ ...s, minOvertimeMinutes: Math.max(0, Number(e.target.value) || 0) }))}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono text-xs"
                            />
                        </label>
                        <label className="space-y-1 text-[11px] font-bold text-slate-700">
                            <span>{isAr ? 'تجاهل تكرار البصمة (د)' : 'Bounce Filter (min)'}</span>
                            <input
                                type="number"
                                min={0}
                                max={30}
                                value={settings.duplicatePunchMinutes}
                                onChange={e => setSettings(s => ({ ...s, duplicatePunchMinutes: Math.max(0, Number(e.target.value) || 0) }))}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono text-xs"
                            />
                        </label>
                        <label className="space-y-1 text-[11px] font-bold text-slate-700">
                            <span>{isAr ? 'ساعات افتراضية (غير مجدول)' : 'Fallback Hours'}</span>
                            <input
                                type="number"
                                min={4}
                                max={12}
                                value={settings.defaultShiftHours}
                                onChange={e => setSettings(s => ({ ...s, defaultShiftHours: Math.max(4, Number(e.target.value) || 8) }))}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono text-xs"
                            />
                        </label>
                        <label className="space-y-1 text-[11px] font-bold text-slate-700">
                            <span>{isAr ? 'بداية افتراضية' : 'Fallback Start'}</span>
                            <input
                                type="time"
                                value={settings.defaultStartTime}
                                onChange={e => setSettings(s => ({ ...s, defaultStartTime: e.target.value || '09:00' }))}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono text-xs"
                            />
                        </label>
                    </div>
                    <div className="flex flex-wrap gap-x-5 gap-y-2 pt-2 border-t border-slate-100 text-xs font-bold text-slate-700">
                        {[
                            { key: 'compareWithSchedule' as const, label: isAr ? 'مقارنة بالجدول والإجازات والأذون' : 'Compare w/ live schedules & leaves' },
                            { key: 'crossCheckAppLogs' as const, label: isAr ? 'مطابقة مع بصمة التطبيق' : 'Cross-check App logs' },
                            { key: 'detectDeviceClockAnomaly' as const, label: isAr ? 'كشف خلل ساعة جهاز البصمة' : 'Detect device clock offset' },
                            { key: 'protectExportDayIncomplete' as const, label: isAr ? 'حماية يوم تصدير الملف (قيد الدوام)' : 'Protect report date as in-progress' },
                            { key: 'treatFridayAsOffByDefault' as const, label: isAr ? 'الجمعة راحة افتراضياً إذا لم تُجدول' : 'Friday OFF if unscheduled' },
                            { key: 'useDepartmentFilter' as const, label: isAr ? 'حصر المطابقة بالقسم المحدد فقط' : 'Filter matching to active dept' },
                        ].map(item => (
                            <label key={item.key} className="inline-flex items-center gap-2 cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={Boolean(settings[item.key])}
                                    onChange={e => setSettings(s => ({ ...s, [item.key]: e.target.checked }))}
                                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                                />
                                <span>{item.label}</span>
                            </label>
                        ))}
                    </div>
                </div>
            )}

            {error && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl p-4 text-xs font-bold flex items-center gap-3 print:hidden">
                    <i className="fas fa-circle-exclamation text-rose-600 text-base"></i>
                    <span>{error}</span>
                </div>
            )}

            {isLoading && <Loader label={loadingMsg} />}

            {!isLoading && stage === 'upload' && (
                <div className="bg-white p-5 sm:p-8 rounded-3xl shadow-sm border border-slate-200 space-y-6 print:hidden">
                    <FileUploadZone
                        onExcelUpload={handleExcelUpload}
                        onJsonUpload={handleJsonUpload}
                        isLoading={isLoading}
                        isAr={isAr}
                    />
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-slate-100">
                        {[
                            { icon: 'fa-scale-balanced text-indigo-600', title: isAr ? 'مطابقة ذكية بالدوام الفعلي' : 'Live Schedule Audit', desc: isAr ? 'يقارن مع الورديات والتبديلات والإجازات والأذون الساعية والأوف التدويري.' : 'Matches shifts, swaps, leaves, permissions & rotating OFFs.' },
                            { icon: 'fa-triangle-exclamation text-fuchsia-600', title: isAr ? 'كشف خلل ساعة البصمة' : 'Clock Offset Guard', desc: isAr ? 'يرصد الفروقات الشاذة (مثل دخول 01:00 لدوام 09:00) ويحمي الأوفر تايم من التضخم.' : 'Detects 8h-shifted punches and prevents fake overtime.' },
                            { icon: 'fa-layer-group text-sky-600', title: isAr ? 'دوام مجزأ وعبور منتصف الليل' : 'Split & Midnight Safe', desc: isAr ? 'يرتب بصمات Break Out/In زمنياً ويفصل البصمات الوسطية ويدمج خروج بعد منتصف الليل.' : 'Reorders unsorted 4-punch splits and handles post-midnight exits.' },
                            { icon: 'fa-mobile-screen text-emerald-600', title: isAr ? 'تقاطع مع بصمة التطبيق' : 'App Log Cross-Check', desc: isAr ? 'ينبهك إذا سجل الموظف حضوره بالتطبيق رغم غياب بصمته في ملف الجهاز.' : 'Alerts when employee punched in the app despite missing Excel punch.' },
                        ].map((card, i) => (
                            <div key={i} className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-1">
                                <div className="flex items-center gap-2 text-xs font-black text-slate-900">
                                    <i className={`fas ${card.icon}`}></i>
                                    <span>{card.title}</span>
                                </div>
                                <p className="text-[11px] text-slate-500 leading-relaxed">{card.desc}</p>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {!isLoading && stage === 'analysis' && report && (
                <div className="space-y-4 print:space-y-3">
                    {/* Workbook Meta & Actions */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 print:hidden">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold inline-flex items-center gap-1.5">
                                <i className="fas fa-file-excel text-emerald-400"></i>
                                {report.workbookMeta.fileName}
                            </span>
                            <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-mono font-bold">
                                {report.workbookMeta.startDate} → {report.workbookMeta.endDate}
                            </span>
                            <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 font-bold">
                                {isAr
                                    ? `مطابق بالنظام: ${report.globalStats.matchedEmployees} / ${report.globalStats.totalEmployees}`
                                    : `Matched: ${report.globalStats.matchedEmployees} / ${report.globalStats.totalEmployees}`}
                            </span>
                            {report.workbookMeta.exportDate && (
                                <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 font-bold text-[11px]">
                                    {isAr ? `تاريخ التقرير: ${report.workbookMeta.exportDate}` : `Export: ${report.workbookMeta.exportDate}`}
                                </span>
                            )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => navigate('/supervisor/payroll')}
                                className="bg-amber-400 hover:bg-amber-500 text-slate-950 px-3.5 py-2 rounded-xl font-black text-xs cursor-pointer inline-flex items-center gap-1.5"
                            >
                                <i className="fas fa-file-invoice-dollar"></i>
                                <span>{isAr ? 'مزامنة الرواتب' : 'Payroll Sync'}</span>
                            </button>
                            <button
                                type="button"
                                onClick={handleExportExcel}
                                className="bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl font-bold text-xs cursor-pointer inline-flex items-center gap-1.5"
                            >
                                <i className="fas fa-download"></i>
                                <span>{isAr ? 'تصدير إكسل شامل' : 'Export Excel'}</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="bg-sky-600 hover:bg-sky-700 text-white px-3.5 py-2 rounded-xl font-bold text-xs cursor-pointer inline-flex items-center gap-1.5"
                            >
                                <i className="fas fa-print"></i>
                                <span>{t('print')}</span>
                            </button>
                        </div>
                    </div>

                    {/* Smart Precautions Alert Strip */}
                    {(report.globalStats.totalDeviceAnomalyDays > 0 ||
                        report.globalStats.totalSplitReconstructed > 0 ||
                        report.globalStats.totalCrossMidnight > 0 ||
                        report.globalStats.totalAppCrossCheckHits > 0 ||
                        report.globalStats.unmatchedEmployees > 0 ||
                        report.workbookMeta.warnings.length > 0) && (
                        <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-3.5 space-y-2 print:hidden">
                            <div className="text-xs font-black text-slate-900 flex items-center gap-2">
                                <i className="fas fa-shield-halved text-amber-600"></i>
                                <span>{isAr ? 'تقرير الاحتياطات التلقائية المرصودة في هذا الملف' : 'Automated Safeguards Triggered'}</span>
                            </div>
                            <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                                {report.globalStats.totalDeviceAnomalyDays > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setActiveFilter('anomaly')}
                                        className="px-2.5 py-1 rounded-lg bg-fuchsia-100 hover:bg-fuchsia-200 text-fuchsia-900 border border-fuchsia-300 cursor-pointer inline-flex items-center gap-1.5"
                                    >
                                        <i className="fas fa-triangle-exclamation"></i>
                                        <span>
                                            {isAr
                                                ? `خلل محتمل في ساعة البصمة: ${report.globalStats.totalDeviceAnomalyEmployees} موظف (${report.globalStats.totalDeviceAnomalyDays} يوم) — تمت حمايتهم من الإضافي الوهمي`
                                                : `Clock anomaly: ${report.globalStats.totalDeviceAnomalyEmployees} staff (${report.globalStats.totalDeviceAnomalyDays}d)`}
                                        </span>
                                    </button>
                                )}
                                {report.globalStats.totalSplitReconstructed > 0 && (
                                    <span className="px-2.5 py-1 rounded-lg bg-sky-100 text-sky-900 border border-sky-200 inline-flex items-center gap-1.5">
                                        <i className="fas fa-layer-group"></i>
                                        {isAr
                                            ? `تم ترتيب الدوام المجزأ (Break Out/In) في ${report.globalStats.totalSplitReconstructed} يوم`
                                            : `Reconstructed ${report.globalStats.totalSplitReconstructed} split-shift day(s)`}
                                    </span>
                                )}
                                {report.globalStats.totalCrossMidnight > 0 && (
                                    <span className="px-2.5 py-1 rounded-lg bg-indigo-100 text-indigo-900 border border-indigo-200 inline-flex items-center gap-1.5">
                                        <i className="fas fa-moon"></i>
                                        {isAr
                                            ? `تم التعامل مع ${report.globalStats.totalCrossMidnight} شفت يعبر منتصف الليل`
                                            : `${report.globalStats.totalCrossMidnight} midnight-crossing shift(s)`}
                                    </span>
                                )}
                                {report.globalStats.totalInProgressDays > 0 && (
                                    <span className="px-2.5 py-1 rounded-lg bg-blue-100 text-blue-900 border border-blue-200 inline-flex items-center gap-1.5">
                                        <i className="fas fa-hourglass-half"></i>
                                        {isAr
                                            ? `تمت حماية ${report.globalStats.totalInProgressDays} سجل في يوم التقرير (قيد الدوام)`
                                            : `${report.globalStats.totalInProgressDays} in-progress report-day punch(es)`}
                                    </span>
                                )}
                                {report.globalStats.totalAppCrossCheckHits > 0 && (
                                    <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 border border-emerald-200 inline-flex items-center gap-1.5">
                                        <i className="fas fa-mobile-screen"></i>
                                        {isAr
                                            ? `${report.globalStats.totalAppCrossCheckHits} يوم له بصمة في التطبيق رغم نقص الإكسل`
                                            : `${report.globalStats.totalAppCrossCheckHits} day(s) present in App logs`}
                                    </span>
                                )}
                                {report.globalStats.unmatchedEmployees > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setShowLinkModal(true)}
                                        className="px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-900 border border-rose-300 cursor-pointer inline-flex items-center gap-1.5"
                                    >
                                        <i className="fas fa-link"></i>
                                        <span>
                                            {isAr
                                                ? `${report.globalStats.unmatchedEmployees} موظف غير مربوط بالنظام — اضغط لربطه بجدوله`
                                                : `${report.globalStats.unmatchedEmployees} unlinked employee(s) — link now`}
                                        </span>
                                    </button>
                                )}
                                {report.workbookMeta.warnings.map((w, i) => (
                                    <span key={i} className="px-2.5 py-1 rounded-lg bg-white text-slate-700 border border-slate-300">
                                        {w}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* KPI Cards */}
                    <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-2.5 print:grid-cols-4">
                        <KpiCard
                            icon="fa-users"
                            label={isAr ? 'إجمالي الموظفين' : 'Total Staff'}
                            value={report.globalStats.totalEmployees}
                            sub={`${report.globalStats.matchedEmployees} ${isAr ? 'مطابق' : 'matched'}`}
                            tone="bg-indigo-100 text-indigo-700"
                            onClick={() => setActiveFilter('all')}
                            active={activeFilter === 'all'}
                        />
                        <KpiCard
                            icon="fa-user-xmark"
                            label={isAr ? 'أيام غياب عن جدول' : 'Absent Days'}
                            value={report.globalStats.totalAbsentDays}
                            tone="bg-rose-100 text-rose-700"
                            onClick={() => setActiveFilter('absent')}
                            active={activeFilter === 'absent'}
                        />
                        <KpiCard
                            icon="fa-triangle-exclamation"
                            label={isAr ? 'خلل ساعة بصمة' : 'Clock Anomalies'}
                            value={report.globalStats.totalDeviceAnomalyDays}
                            sub={`${report.globalStats.totalDeviceAnomalyEmployees} ${isAr ? 'موظف' : 'staff'}`}
                            tone="bg-fuchsia-100 text-fuchsia-700"
                            onClick={() => setActiveFilter('anomaly')}
                            active={activeFilter === 'anomaly'}
                        />
                        <KpiCard
                            icon="fa-fingerprint"
                            label={isAr ? 'بصمات ناقصة' : 'Missing Punches'}
                            value={report.globalStats.totalMissingPunchDays}
                            tone="bg-amber-100 text-amber-800"
                            onClick={() => setActiveFilter('missing')}
                            active={activeFilter === 'missing'}
                        />
                        <KpiCard
                            icon="fa-clock"
                            label={isAr ? 'ساعات التأخير' : 'Late Hours'}
                            value={`${report.globalStats.totalLatenessHours.toFixed(1)}h`}
                            sub={`${report.globalStats.totalLateDays} ${isAr ? 'حالة' : 'cases'}`}
                            tone="bg-orange-100 text-orange-700"
                            onClick={() => setActiveFilter('late')}
                            active={activeFilter === 'late'}
                        />
                        <KpiCard
                            icon="fa-stopwatch"
                            label={isAr ? 'إجمالي الإضافي' : 'Overtime Hours'}
                            value={`+${report.globalStats.totalOvertimeHours.toFixed(1)}h`}
                            sub={`${report.globalStats.totalFridaysWorked} ${isAr ? 'جمعة' : 'Fri'}`}
                            tone="bg-emerald-100 text-emerald-700"
                            onClick={() => setActiveFilter('overtime')}
                            active={activeFilter === 'overtime'}
                        />
                        <KpiCard
                            icon="fa-umbrella-beach"
                            label={isAr ? 'إجازات محمية' : 'Protected Leaves'}
                            value={report.globalStats.totalLeaveDays}
                            sub={`${report.globalStats.totalOffDays} OFF`}
                            tone="bg-purple-100 text-purple-700"
                            onClick={() => setActiveFilter('leaves')}
                            active={activeFilter === 'leaves'}
                        />
                    </div>

                    {/* Filters & Search */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 print:hidden">
                        <div className="flex flex-wrap items-center gap-1.5">
                            {filterTabs.map(tab => (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setActiveFilter(tab.id)}
                                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                                        activeFilter === tab.id
                                            ? 'bg-slate-900 text-white border-slate-900'
                                            : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                                    }`}
                                >
                                    <span className={activeFilter === tab.id ? '' : tab.cls || ''}>{tab.label}</span>
                                    <span
                                        className={`px-1.5 py-0.2 rounded-full font-mono text-[10px] font-black ${
                                            activeFilter === tab.id ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                                        }`}
                                    >
                                        {tab.count}
                                    </span>
                                </button>
                            ))}
                        </div>
                        <div className="relative w-full lg:w-72 shrink-0">
                            <i className="fas fa-search absolute top-1/2 -translate-y-1/2 start-3 text-slate-400 text-xs"></i>
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                                placeholder={isAr ? 'بحث باسم الموظف أو الرقم...' : 'Search employee or ID...'}
                                className="w-full ps-9 pe-3 py-2 rounded-xl border border-slate-300 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>
                    </div>

                    {/* Employees Table */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden print:shadow-none print:border-slate-800">
                        <div className="overflow-x-auto">
                            <table className="w-full text-start">
                                <thead className="bg-slate-100 border-b border-slate-200 text-[11px] font-black text-slate-700">
                                    <tr>
                                        <th className="px-4 py-3 text-start">{isAr ? 'الموظف وحالة الربط' : 'Employee & Link'}</th>
                                        <th className="px-3 py-3 text-center">{isAr ? 'أيام عمل / مجدول' : 'Worked / Sched'}</th>
                                        <th className="px-3 py-3 text-center text-rose-700">{isAr ? 'غياب' : 'Absent'}</th>
                                        <th className="px-3 py-3 text-center text-amber-700">{isAr ? 'تأخير' : 'Late'}</th>
                                        <th className="px-3 py-3 text-center text-emerald-700">{isAr ? 'إضافي' : 'Overtime'}</th>
                                        <th className="px-3 py-3 text-center text-fuchsia-700">{isAr ? 'ناقصة / شاذة' : 'Miss / Anom'}</th>
                                        <th className="px-3 py-3 text-center text-purple-700">{isAr ? 'إجازات / OFF' : 'Leave / OFF'}</th>
                                        <th className="px-3 py-3 text-center print:hidden">{isAr ? 'تفاصيل' : 'Details'}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredEmployees.length === 0 ? (
                                        <tr>
                                            <td colSpan={8} className="p-10 text-center text-xs font-bold text-slate-500">
                                                {isAr ? 'لا يوجد موظفون مطابقون للفلتر المحدد.' : 'No employees match the selected filter.'}
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredEmployees.map(emp => (
                                            <EmployeeCompareRow
                                                key={emp.excelKey}
                                                emp={emp}
                                                isAr={isAr}
                                                activeFilter={activeFilter}
                                                onOpenLinkModal={() => setShowLinkModal(true)}
                                            />
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* Manual Link Modal */}
            {report && (
                <EmployeeLinkModal
                    isOpen={showLinkModal}
                    onClose={() => setShowLinkModal(false)}
                    employees={report.employees}
                    users={systemUsers}
                    manualLinks={manualLinks}
                    onSaveLinks={setManualLinks}
                    isAr={isAr}
                    dir={dir}
                />
            )}

            <PrintFooter />
        </div>
    );
};

export default AttendanceAnalyzer;
