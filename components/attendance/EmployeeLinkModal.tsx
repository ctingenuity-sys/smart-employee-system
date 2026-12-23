import React, { useMemo, useState } from 'react';
import type { User } from '../../types';
import type { ComparedEmployeeSummary } from '../../utils/smartAttendanceCompare';

interface EmployeeLinkModalProps {
    isOpen: boolean;
    onClose: () => void;
    employees: ComparedEmployeeSummary[];
    users: User[];
    manualLinks: Record<string, string>;
    onSaveLinks: (nextLinks: Record<string, string>) => void;
    isAr: boolean;
    dir: 'rtl' | 'ltr';
}

const methodLabel = (method: ComparedEmployeeSummary['matchMethod'], isAr: boolean) => {
    switch (method) {
        case 'manual':
            return { text: isAr ? 'ربط يدوي' : 'Manual', cls: 'bg-indigo-100 text-indigo-800 border-indigo-200' };
        case 'emp_number':
            return { text: isAr ? 'مطابق بالرقم الوظيفي' : 'Emp # Match', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
        case 'exact_name':
            return { text: isAr ? 'مطابق بالاسم' : 'Exact Name', cls: 'bg-teal-100 text-teal-800 border-teal-200' };
        case 'fuzzy_name':
            return { text: isAr ? 'مطابق تقريبياً' : 'Fuzzy Match', cls: 'bg-sky-100 text-sky-800 border-sky-200' };
        default:
            return { text: isAr ? 'غير مربوط' : 'Unlinked', cls: 'bg-rose-100 text-rose-800 border-rose-200' };
    }
};

export const EmployeeLinkModal: React.FC<EmployeeLinkModalProps> = ({
    isOpen,
    onClose,
    employees,
    users,
    manualLinks,
    onSaveLinks,
    isAr,
    dir,
}) => {
    const [search, setSearch] = useState('');
    const [onlyUnmatched, setOnlyUnmatched] = useState(false);
    const [draftLinks, setDraftLinks] = useState<Record<string, string>>(manualLinks);

    React.useEffect(() => {
        if (isOpen) {
            setDraftLinks(manualLinks);
            setOnlyUnmatched(employees.some(e => !e.matchedUser));
            setSearch('');
        }
    }, [isOpen, manualLinks, employees]);

    const sortedUsers = useMemo(() => {
        return [...users].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    }, [users]);

    const filteredEmployees = useMemo(() => {
        const q = search.trim().toLowerCase();
        return employees.filter(emp => {
            if (onlyUnmatched && emp.matchedUser && !draftLinks[emp.excelKey]) return false;
            if (!q) return true;
            return (
                emp.excelName.toLowerCase().includes(q) ||
                emp.excelId.toLowerCase().includes(q) ||
                emp.excelDepartment.toLowerCase().includes(q) ||
                (emp.matchedUser?.name || '').toLowerCase().includes(q)
            );
        });
    }, [employees, onlyUnmatched, search, draftLinks]);

    if (!isOpen) return null;

    const handleSelectUser = (excelKey: string, userId: string) => {
        setDraftLinks(prev => {
            const next = { ...prev };
            if (!userId) {
                delete next[excelKey];
            } else {
                next[excelKey] = userId;
            }
            return next;
        });
    };

    const handleSave = () => {
        onSaveLinks(draftLinks);
        onClose();
    };

    return (
        <div
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 print:hidden"
            dir={dir}
            onClick={onClose}
        >
            <div
                className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden"
                onClick={e => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-5 py-4 bg-gradient-to-l from-slate-900 to-indigo-950 text-white flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                            <i className="fas fa-link text-teal-300"></i>
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-base font-black truncate">
                                {isAr ? 'ربط موظفي ملف البصمة بالنظام وجداولهم الفعلية' : 'Link Excel Employees to System Accounts'}
                            </h3>
                            <p className="text-[11px] text-white/80 truncate mt-0.5">
                                {isAr
                                    ? 'يُحفظ الربط تلقائياً للمرات القادمة لضمان مقارنة دقيقة مع الدوامات والإجازات والبصمات.'
                                    : 'Manual links are saved automatically for future Excel uploads.'}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
                    >
                        <i className="fas fa-times"></i>
                    </button>
                </div>

                {/* Filter bar */}
                <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-3">
                    <div className="relative flex-1 min-w-[200px]">
                        <i className="fas fa-search absolute top-1/2 -translate-y-1/2 start-3 text-slate-400 text-xs"></i>
                        <input
                            type="text"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder={isAr ? 'بحث بالاسم أو الرقم الوظيفي...' : 'Search by name or ID...'}
                            className="w-full ps-9 pe-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                    </div>
                    <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={onlyUnmatched}
                            onChange={e => setOnlyUnmatched(e.target.checked)}
                            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>{isAr ? 'غير المربوطين فقط' : 'Unlinked only'}</span>
                    </label>
                    <button
                        type="button"
                        onClick={() => setDraftLinks({})}
                        className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                        {isAr ? 'إعادة للربط التلقائي' : 'Reset Auto-Match'}
                    </button>
                </div>

                {/* List */}
                <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                    {filteredEmployees.length === 0 ? (
                        <div className="p-8 text-center text-xs font-bold text-slate-500">
                            {isAr ? 'لا توجد نتائج مطابقة.' : 'No matching employees found.'}
                        </div>
                    ) : (
                        filteredEmployees.map(emp => {
                            const badge = methodLabel(emp.matchMethod, isAr);
                            const currentValue = draftLinks[emp.excelKey] ?? emp.matchedUser?.id ?? '';
                            return (
                                <div key={emp.excelKey} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50">
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-xs font-black text-slate-900">{emp.excelName}</span>
                                            {emp.excelId && (
                                                <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-mono text-[10px] font-bold">
                                                    ID: {emp.excelId}
                                                </span>
                                            )}
                                            {emp.excelDepartment && (
                                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">
                                                    {emp.excelDepartment}
                                                </span>
                                            )}
                                            <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${badge.cls}`}>
                                                {badge.text}
                                            </span>
                                        </div>
                                        {emp.matchedUser && (
                                            <div className="text-[11px] text-slate-500 mt-0.5">
                                                {isAr ? 'الحساب المرتبط حالياً:' : 'Currently matched:'}{' '}
                                                <span className="font-bold text-slate-700">{emp.matchedUser.name}</span>
                                                {emp.matchedUser.employeeNumber ? ` (#${emp.matchedUser.employeeNumber})` : ''}
                                            </div>
                                        )}
                                    </div>
                                    <div className="sm:w-72 shrink-0">
                                        <select
                                            value={currentValue}
                                            onChange={e => handleSelectUser(emp.excelKey, e.target.value)}
                                            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                        >
                                            <option value="">{isAr ? '— غير مربوط (اختر موظفاً) —' : '— Unlinked —'}</option>
                                            {sortedUsers.map(u => (
                                                <option key={u.id} value={u.id}>
                                                    {u.name}{u.employeeNumber ? ` (#${u.employeeNumber})` : ''}{u.role ? ` • ${u.role}` : ''}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                {/* Footer */}
                <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                        {isAr ? 'إلغاء' : 'Cancel'}
                    </button>
                    <button
                        type="button"
                        onClick={handleSave}
                        className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer inline-flex items-center gap-2 shadow-sm"
                    >
                        <i className="fas fa-check"></i>
                        <span>{isAr ? 'حفظ وإعادة المقارنة' : 'Save & Re-compare'}</span>
                    </button>
                </div>
            </div>
        </div>
    );
};

export default EmployeeLinkModal;
