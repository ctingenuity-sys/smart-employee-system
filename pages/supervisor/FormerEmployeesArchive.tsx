import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { db } from '../../firebase';
// @ts-ignore
import { collection, deleteDoc, doc, getDocs, setDoc } from 'firebase/firestore';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import AlumniLetterModal from '../../components/alumni/AlumniLetterModal';
import {
    ALUMNI_COLLECTION_NAME,
    ALUMNI_LOCAL_STORAGE_KEY,
    AlumniDocLink,
    AlumniLetterType,
    AlumniRecord,
    calculateTenure,
    EXIT_REASONS,
    ExitReasonKey,
    getExitReasonMeta,
    IssuedLetterLog,
    LETTER_TYPE_META,
    readPendingLocalAlumni,
    removePendingLocalAlumni,
} from '../../components/alumni/alumniTypes';

const COLLECTION_NAME = ALUMNI_COLLECTION_NAME;
const LOCAL_STORAGE_KEY = ALUMNI_LOCAL_STORAGE_KEY;

const EMPTY_FORM: Omit<AlumniRecord, 'id'> = {
    fullNameEn: '',
    fullNameAr: '',
    employeeId: '',
    gender: 'male',
    nationality: '',
    nationalId: '',
    licenseNumber: '',
    jobTitleEn: '',
    jobTitleAr: '',
    departmentEn: 'Radiology & Medical Imaging Department',
    departmentAr: 'قسم الأشعة والتصوير الطبي',
    modality: '',
    hireDate: '',
    exitDate: new Date().toISOString().slice(0, 10),
    exitReason: 'resignation',
    rehireEligible: 'yes',
    lastSalaryText: '',
    phone: '',
    email: '',
    performanceRating: 'excellent',
    strengthsText: '',
    dutiesText: '',
    internalNotes: '',
    documents: [],
    issuedLetters: [],
};

const RATING_OPTIONS: { value: NonNullable<AlumniRecord['performanceRating']>; ar: string; en: string }[] = [
    { value: 'outstanding', ar: 'ممتاز مع مرتبة الشرف', en: 'Outstanding' },
    { value: 'excellent', ar: 'ممتاز', en: 'Excellent' },
    { value: 'very_good', ar: 'جيد جداً', en: 'Very Good' },
    { value: 'good', ar: 'جيد', en: 'Good' },
    { value: 'satisfactory', ar: 'مرضٍ', en: 'Satisfactory' },
];

const FormerEmployeesArchive: React.FC = () => {
    const { user } = useAuth();
    const { dir, language } = useLanguage();
    const isAr = language === 'ar';

    const [records, setRecords] = useState<AlumniRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [storageMode, setStorageMode] = useState<'cloud' | 'local'>('cloud');
    const [toast, setToast] = useState<{ msg: string; type: 'ok' | 'err' } | null>(null);

    // Search & Filters
    const [search, setSearch] = useState('');
    const [filterReason, setFilterReason] = useState<'all' | ExitReasonKey>('all');
    const [filterYear, setFilterYear] = useState<string>('all');

    // Modals
    const [showFormModal, setShowFormModal] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [form, setForm] = useState<Omit<AlumniRecord, 'id'>>(EMPTY_FORM);
    const [isSaving, setIsSaving] = useState(false);
    const [newDocLabel, setNewDocLabel] = useState('');
    const [newDocUrl, setNewDocUrl] = useState('');

    // Delete confirm modal
    const [pendingDelete, setPendingDelete] = useState<AlumniRecord | null>(null);

    // Letter Studio modal
    const [letterRecord, setLetterRecord] = useState<AlumniRecord | null>(null);
    const [letterInitType, setLetterInitType] = useState<AlumniLetterType>('recommendation');

    // History drawer modal
    const [historyRecord, setHistoryRecord] = useState<AlumniRecord | null>(null);

    const showToast = (msg: string, type: 'ok' | 'err' = 'ok') => {
        setToast({ msg, type });
        setTimeout(() => setToast(null), 3000);
    };

    const persistLocal = (list: AlumniRecord[]) => {
        try {
            localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(list));
        } catch {}
    };

    // Load records strictly from standalone alumni_archive (NEVER reads `users`)
    useEffect(() => {
        let mounted = true;
        const load = async () => {
            setLoading(true);
            try {
                const snap = await getDocs(collection(db, COLLECTION_NAME));
                const cloudList = snap.docs
                    .map(d => ({ ...(d.data() as Omit<AlumniRecord, 'id'>), id: d.id }));
                const cloudIds = new Set(cloudList.map(r => r.id));
                // Preserve any employees archived locally during deletion if cloud write was blocked
                const pending = readPendingLocalAlumni();
                const unsyncedLocal = pending.filter(p => !cloudIds.has(p.id));
                pending.filter(p => cloudIds.has(p.id)).forEach(p => removePendingLocalAlumni(p.id));

                const list = [...unsyncedLocal, ...cloudList]
                    .sort((a, b) => (b.exitDate || '').localeCompare(a.exitDate || ''));
                if (!mounted) return;
                setRecords(list);
                setStorageMode('cloud');
                persistLocal(list);
            } catch {
                // Graceful standalone localStorage fallback if rules block new collection
                try {
                    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
                    const parsed: AlumniRecord[] = raw ? JSON.parse(raw) : [];
                    const pending = readPendingLocalAlumni();
                    const seen = new Set(parsed.map(r => r.id));
                    const merged = [...pending.filter(p => !seen.has(p.id)), ...parsed]
                        .sort((a, b) => (b.exitDate || '').localeCompare(a.exitDate || ''));
                    if (mounted) {
                        setRecords(merged);
                        setStorageMode('local');
                    }
                } catch {
                    if (mounted) setRecords([]);
                }
            } finally {
                if (mounted) setLoading(false);
            }
        };
        load();
        return () => { mounted = false; };
    }, []);

    // Derived years & stats
    const exitYears = useMemo(() => {
        const s = new Set<string>();
        records.forEach(r => {
            const y = r.exitDate?.slice(0, 4);
            if (y && /^\d{4}$/.test(y)) s.add(y);
        });
        return Array.from(s).sort((a, b) => b.localeCompare(a));
    }, [records]);

    const stats = useMemo(() => {
        const total = records.length;
        const resignations = records.filter(r => r.exitReason === 'resignation').length;
        const contractEnds = records.filter(r => r.exitReason === 'contract_end').length;
        const lettersIssued = records.reduce((a, r) => a + (r.issuedLetters?.length || 0), 0);
        const totalMonths = records.reduce((a, r) => a + calculateTenure(r.hireDate, r.exitDate).totalMonths, 0);
        const avgYears = total > 0 ? (totalMonths / total / 12).toFixed(1) : '0.0';
        return { total, resignations, contractEnds, lettersIssued, avgYears };
    }, [records]);

    const filteredRecords = useMemo(() => {
        const q = search.trim().toLowerCase();
        return records.filter(r => {
            if (filterReason !== 'all' && r.exitReason !== filterReason) return false;
            if (filterYear !== 'all' && !String(r.exitDate || '').startsWith(filterYear)) return false;
            if (!q) return true;
            return (
                (r.fullNameEn || '').toLowerCase().includes(q) ||
                (r.fullNameAr || '').toLowerCase().includes(q) ||
                (r.employeeId || '').toLowerCase().includes(q) ||
                (r.nationalId || '').toLowerCase().includes(q) ||
                (r.licenseNumber || '').toLowerCase().includes(q) ||
                (r.jobTitleEn || '').toLowerCase().includes(q) ||
                (r.jobTitleAr || '').toLowerCase().includes(q) ||
                (r.modality || '').toLowerCase().includes(q) ||
                (r.phone || '').toLowerCase().includes(q)
            );
        });
    }, [records, search, filterReason, filterYear]);

    const openAddModal = () => {
        setEditingId(null);
        setForm({ ...EMPTY_FORM, exitDate: new Date().toISOString().slice(0, 10) });
        setNewDocLabel('');
        setNewDocUrl('');
        setShowFormModal(true);
    };

    const openEditModal = (rec: AlumniRecord) => {
        setEditingId(rec.id);
        const { id: _ignore, ...rest } = rec;
        setForm({
            ...EMPTY_FORM,
            ...rest,
            documents: rec.documents ? [...rec.documents] : [],
            issuedLetters: rec.issuedLetters ? [...rec.issuedLetters] : [],
        });
        setNewDocLabel('');
        setNewDocUrl('');
        setShowFormModal(true);
    };

    const handleAddDocLink = () => {
        if (!newDocLabel.trim() || !newDocUrl.trim()) return;
        const item: AlumniDocLink = {
            id: `doc_${Date.now()}`,
            label: newDocLabel.trim(),
            url: newDocUrl.trim(),
        };
        setForm(prev => ({ ...prev, documents: [...(prev.documents || []), item] }));
        setNewDocLabel('');
        setNewDocUrl('');
    };

    const handleSaveForm = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.fullNameEn.trim() && !form.fullNameAr.trim()) {
            showToast(isAr ? 'يرجى إدخال اسم الموظف (عربي أو إنجليزي).' : 'Please enter employee name.', 'err');
            return;
        }
        setIsSaving(true);
        const nowIso = new Date().toISOString();
        const recordId = editingId || `alum_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const payload: AlumniRecord = {
            ...form,
            id: recordId,
            fullNameEn: form.fullNameEn.trim(),
            fullNameAr: form.fullNameAr.trim(),
            jobTitleEn: form.jobTitleEn.trim(),
            jobTitleAr: form.jobTitleAr.trim(),
            createdAt: editingId ? (form.createdAt || nowIso) : nowIso,
            updatedAt: nowIso,
            createdByName: editingId ? form.createdByName : (user?.displayName || user?.email || 'Supervisor'),
        };

        try {
            if (storageMode === 'cloud') {
                const { id: _omit, ...dbPayload } = payload;
                await setDoc(doc(db, COLLECTION_NAME, recordId), dbPayload);
                removePendingLocalAlumni(recordId);
            }
        } catch {
            setStorageMode('local');
        }

        const next = editingId
            ? records.map(r => (r.id === recordId ? payload : r))
            : [payload, ...records];
        next.sort((a, b) => (b.exitDate || '').localeCompare(a.exitDate || ''));
        setRecords(next);
        persistLocal(next);
        setShowFormModal(false);
        setIsSaving(false);
        showToast(editingId ? (isAr ? 'تم تحديث سجل الموظف في الأرشيف.' : 'Record updated.') : (isAr ? 'تمت إضافة الموظف إلى الأرشيف المستقل.' : 'Added to archive.'));
    };

    const confirmDelete = async () => {
        if (!pendingDelete) return;
        const delId = pendingDelete.id;
        try {
            if (storageMode === 'cloud') {
                await deleteDoc(doc(db, COLLECTION_NAME, delId));
            }
        } catch {
            setStorageMode('local');
        }
        const next = records.filter(r => r.id !== delId);
        removePendingLocalAlumni(delId);
        setRecords(next);
        persistLocal(next);
        setPendingDelete(null);
        showToast(isAr ? 'تم حذف السجل من الأرشيف.' : 'Deleted from archive.');
    };

    const handleLogIssuedLetter = async (recordId: string, log: IssuedLetterLog) => {
        const target = records.find(r => r.id === recordId);
        if (!target) return;
        const updatedRecord: AlumniRecord = {
            ...target,
            issuedLetters: [log, ...(target.issuedLetters || [])],
            updatedAt: new Date().toISOString(),
        };
        try {
            if (storageMode === 'cloud') {
                const { id: _omit, ...dbPayload } = updatedRecord;
                await setDoc(doc(db, COLLECTION_NAME, recordId), dbPayload);
            }
        } catch {
            setStorageMode('local');
        }
        const next = records.map(r => (r.id === recordId ? updatedRecord : r));
        setRecords(next);
        persistLocal(next);
        if (letterRecord?.id === recordId) setLetterRecord(updatedRecord);
    };

    const handleExportExcel = () => {
        if (records.length === 0) return;
        const data = records.map(r => ({
            'Employee ID': r.employeeId || '',
            'Full Name (EN)': r.fullNameEn,
            'Full Name (AR)': r.fullNameAr,
            'Job Title (EN)': r.jobTitleEn,
            'Job Title (AR)': r.jobTitleAr,
            'Department': r.departmentEn || r.departmentAr || '',
            'Unit / Modality': r.modality || '',
            'Nationality': r.nationality || '',
            'ID / Iqama': r.nationalId || '',
            'License / SCFHS': r.licenseNumber || '',
            'Hire Date': r.hireDate,
            'Exit Date': r.exitDate,
            'Tenure': calculateTenure(r.hireDate, r.exitDate).labelEn,
            'Exit Reason': getExitReasonMeta(r.exitReason).en,
            'Rating': r.performanceRating || '',
            'Rehire Eligible': r.rehireEligible || '',
            'Phone': r.phone || '',
            'Email': r.email || '',
            'Letters Issued': r.issuedLetters?.length || 0,
            'Notes': r.internalNotes || '',
        }));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Former Employees');
        XLSX.writeFile(wb, `Former_Employees_Archive_${new Date().toISOString().slice(0, 10)}.xlsx`);
    };

    const formTenure = useMemo(() => calculateTenure(form.hireDate, form.exitDate), [form.hireDate, form.exitDate]);

    return (
        <div className="max-w-[1440px] mx-auto space-y-5 pb-20 px-2 sm:px-0" dir={dir}>
            {/* Toast */}
            {toast && (
                <div className={`fixed bottom-5 end-5 z-50 px-4 py-3 rounded-xl shadow-xl text-xs font-black flex items-center gap-2 ${
                    toast.type === 'err' ? 'bg-rose-600 text-white' : 'bg-slate-900 text-white'
                }`}>
                    <i className={`fas ${toast.type === 'err' ? 'fa-circle-exclamation' : 'fa-check-circle text-emerald-400'}`}></i>
                    <span>{toast.msg}</span>
                </div>
            )}

            {/* Header Hero */}
            <div className="bg-gradient-to-l from-slate-900 via-indigo-950 to-slate-900 rounded-3xl p-5 sm:p-6 text-white shadow-lg">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                        <div className="w-14 h-14 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                            <i className="fas fa-box-archive text-2xl text-amber-300"></i>
                        </div>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                                    {isAr ? 'أرشيف الموظفين السابقين' : 'Former Employees Archive'}
                                </h1>
                                <span className="px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-[10px] font-black">
                                    {isAr ? 'أرشيف مستقل — منفصل تماماً عن الموظفين الحاليين' : 'Standalone — Isolated from Active Staff'}
                                </span>
                            </div>
                            <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
                                {isAr
                                    ? 'سجل مستقل للموظفين الذين غادروا القسم لإصدار وطباعة خطابات التوصية (Recommendation Letter)، شهادات الخبرة، شهادات الشكر، التعريف، ونماذج إخلاء الطرف دون أي تأثير على الجداول أو الرواتب أو الموظفين الحاليين.'
                                    : 'Independent archive for departed staff to issue Recommendation Letters, Experience & Appreciation Certificates, Verification Letters, and Clearance Forms without affecting live systems.'}
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={handleExportExcel}
                            disabled={records.length === 0}
                            className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 border border-white/20 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                        >
                            <i className="fas fa-file-excel text-emerald-400"></i>
                            <span>{isAr ? 'تصدير إكسل' : 'Export Excel'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={openAddModal}
                            className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-black cursor-pointer inline-flex items-center gap-1.5 shadow-md"
                        >
                            <i className="fas fa-user-plus"></i>
                            <span>{isAr ? 'إضافة موظف سابق' : 'Add Former Employee'}</span>
                        </button>
                    </div>
                </div>
            </div>

            {storageMode === 'local' && (
                <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-2.5 text-xs font-bold flex items-center gap-2">
                    <i className="fas fa-info-circle text-amber-600"></i>
                    <span>
                        {isAr
                            ? 'يتم حالياً حفظ الأرشيف محلياً على هذا المتصفح (بسبب صلاحيات السحابة). يمكنك تصدير نسخة إكسل احتياطية في أي وقت.'
                            : 'Archive is currently saved locally in this browser. You can export an Excel backup anytime.'}
                    </span>
                </div>
            )}

            {/* KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                {[
                    { icon: 'fa-users-slash', label: isAr ? 'إجمالي المؤرشفين' : 'Total Archived', value: stats.total, tone: 'bg-slate-100 text-slate-800' },
                    { icon: 'fa-right-from-bracket', label: isAr ? 'استقالات' : 'Resignations', value: stats.resignations, tone: 'bg-sky-100 text-sky-700' },
                    { icon: 'fa-file-contract', label: isAr ? 'انتهاء عقد' : 'Contract Ended', value: stats.contractEnds, tone: 'bg-indigo-100 text-indigo-700' },
                    { icon: 'fa-envelope-open-text', label: isAr ? 'شهادات وخطابات صادرة' : 'Letters Issued', value: stats.lettersIssued, tone: 'bg-emerald-100 text-emerald-700' },
                    { icon: 'fa-business-time', label: isAr ? 'متوسط مدة الخدمة' : 'Avg. Tenure', value: `${stats.avgYears} ${isAr ? 'سنة' : 'yrs'}`, tone: 'bg-amber-100 text-amber-800' },
                ].map((k, i) => (
                    <div key={i} className="bg-white rounded-2xl border border-slate-200 p-3.5 flex items-center gap-3 shadow-xs">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${k.tone}`}>
                            <i className={`fas ${k.icon}`}></i>
                        </div>
                        <div className="min-w-0">
                            <div className="text-xl font-black font-mono tabular-nums text-slate-900 leading-tight">{k.value}</div>
                            <div className="text-[11px] font-bold text-slate-500 truncate">{k.label}</div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Search & Filters */}
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-col md:flex-row gap-3">
                <div className="relative flex-1">
                    <i className="fas fa-search absolute top-1/2 -translate-y-1/2 start-3 text-slate-400 text-xs"></i>
                    <input
                        type="text"
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        placeholder={isAr ? 'بحث بالاسم، الرقم الوظيفي، الهوية، التصنيف المهني، المسمى أو الجوال...' : 'Search by name, ID, SCFHS, title, or phone...'}
                        className="w-full ps-9 pe-3 py-2 rounded-xl border border-slate-300 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                </div>
                <select
                    value={filterReason}
                    onChange={e => setFilterReason(e.target.value as any)}
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white md:w-48"
                >
                    <option value="all">{isAr ? 'كل أسباب المغادرة' : 'All Exit Reasons'}</option>
                    {EXIT_REASONS.map(r => (
                        <option key={r.key} value={r.key}>{isAr ? r.ar : r.en}</option>
                    ))}
                </select>
                <select
                    value={filterYear}
                    onChange={e => setFilterYear(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white md:w-36"
                >
                    <option value="all">{isAr ? 'كل السنوات' : 'All Years'}</option>
                    {exitYears.map(y => (
                        <option key={y} value={y}>{y}</option>
                    ))}
                </select>
            </div>

            {/* Archive List */}
            {loading ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm font-bold text-slate-500">
                    <i className="fas fa-spinner fa-spin me-2 text-indigo-600"></i>
                    {isAr ? 'جاري تحميل الأرشيف...' : 'Loading archive...'}
                </div>
            ) : filteredRecords.length === 0 ? (
                <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center space-y-3">
                    <div className="w-16 h-16 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto text-2xl">
                        <i className="fas fa-box-open"></i>
                    </div>
                    <h3 className="text-base font-black text-slate-800">
                        {records.length === 0
                            ? (isAr ? 'الأرشيف فارغ حالياً' : 'No Archived Employees Yet')
                            : (isAr ? 'لا توجد نتائج مطابقة للبحث' : 'No Matching Records')}
                    </h3>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                        {isAr
                            ? 'أضف أي موظف سابق يدوياً لتحتفظ بسجله الكامل وتصدر له خطاب توصية أو شهادة خبرة أو شكر وتقدير في أي وقت.'
                            : 'Manually add any departed employee to preserve their record and generate official certificates and recommendation letters anytime.'}
                    </p>
                    {records.length === 0 && (
                        <button
                            type="button"
                            onClick={openAddModal}
                            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer inline-flex items-center gap-2"
                        >
                            <i className="fas fa-plus"></i>
                            <span>{isAr ? 'إضافة أول موظف سابق' : 'Add First Record'}</span>
                        </button>
                    )}
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                    {filteredRecords.map(rec => {
                        const reason = getExitReasonMeta(rec.exitReason);
                        const tenure = calculateTenure(rec.hireDate, rec.exitDate);
                        const issuedCount = rec.issuedLetters?.length || 0;
                        return (
                            <div
                                key={rec.id}
                                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs hover:shadow-md hover:border-indigo-200 transition-all flex flex-col justify-between gap-3.5"
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex items-start gap-3 min-w-0">
                                        <div className="w-11 h-11 rounded-xl bg-slate-900 text-amber-300 flex items-center justify-center font-black text-base shrink-0">
                                            {(rec.fullNameEn || rec.fullNameAr || '?').trim().charAt(0).toUpperCase()}
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h3 className="text-sm font-black text-slate-900 truncate">
                                                    {isAr ? (rec.fullNameAr || rec.fullNameEn) : (rec.fullNameEn || rec.fullNameAr)}
                                                </h3>
                                                {rec.employeeId && (
                                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px] font-bold">
                                                        #{rec.employeeId}
                                                    </span>
                                                )}
                                            </div>
                                            {rec.fullNameEn && rec.fullNameAr && (
                                                <div className="text-[11px] font-semibold text-slate-500 truncate">
                                                    {isAr ? rec.fullNameEn : rec.fullNameAr}
                                                </div>
                                            )}
                                            <div className="text-xs font-bold text-indigo-800 mt-0.5 truncate">
                                                {isAr ? (rec.jobTitleAr || rec.jobTitleEn) : (rec.jobTitleEn || rec.jobTitleAr)}
                                                {rec.modality ? ` · ${rec.modality}` : ''}
                                            </div>
                                        </div>
                                    </div>
                                    <span className={`px-2 py-0.5 rounded-lg border text-[10px] font-black shrink-0 ${reason.cls}`}>
                                        {isAr ? reason.ar : reason.en}
                                    </span>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                                    <div>
                                        <div className="text-[9.5px] font-bold text-slate-400">{isAr ? 'تاريخ المباشرة' : 'Hire Date'}</div>
                                        <div className="font-mono font-bold text-slate-800">{rec.hireDate || '—'}</div>
                                    </div>
                                    <div>
                                        <div className="text-[9.5px] font-bold text-slate-400">{isAr ? 'آخر يوم عمل' : 'Exit Date'}</div>
                                        <div className="font-mono font-bold text-slate-800">{rec.exitDate || '—'}</div>
                                    </div>
                                    <div>
                                        <div className="text-[9.5px] font-bold text-slate-400">{isAr ? 'مدة الخدمة' : 'Tenure'}</div>
                                        <div className="font-bold text-indigo-900 truncate">{isAr ? tenure.labelAr : tenure.labelEn}</div>
                                    </div>
                                    <div>
                                        <div className="text-[9.5px] font-bold text-slate-400">{isAr ? 'الخطابات الصادرة' : 'Letters'}</div>
                                        <button
                                            type="button"
                                            onClick={() => setHistoryRecord(rec)}
                                            className="font-bold text-emerald-700 hover:underline cursor-pointer"
                                        >
                                            {issuedCount} {isAr ? 'مستند' : 'issued'}
                                        </button>
                                    </div>
                                </div>

                                {/* Document Quick Buttons */}
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => { setLetterRecord(rec); setLetterInitType('recommendation'); }}
                                            className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                                        >
                                            <i className="fas fa-envelope-open-text text-[10px]"></i>
                                            <span>{isAr ? 'خطاب توصية' : 'Recommendation'}</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => { setLetterRecord(rec); setLetterInitType('experience'); }}
                                            className="px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                                        >
                                            <i className="fas fa-file-shield text-[10px]"></i>
                                            <span>{isAr ? 'شهادة خبرة' : 'Experience'}</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => { setLetterRecord(rec); setLetterInitType('appreciation'); }}
                                            className="px-2.5 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                                        >
                                            <i className="fas fa-award text-[10px]"></i>
                                            <span>{isAr ? 'شكر وتقدير' : 'Certificate'}</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => { setLetterRecord(rec); setLetterInitType('clearance'); }}
                                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                                        >
                                            <i className="fas fa-clipboard-check text-[10px]"></i>
                                            <span>{isAr ? 'إخلاء طرف' : 'Clearance'}</span>
                                        </button>
                                    </div>
                                    <div className="flex items-center gap-1">
                                        <button
                                            type="button"
                                            onClick={() => openEditModal(rec)}
                                            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-600 hover:text-indigo-700 flex items-center justify-center cursor-pointer"
                                            title={isAr ? 'تعديل' : 'Edit'}
                                        >
                                            <i className="fas fa-pen text-xs"></i>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setPendingDelete(rec)}
                                            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-700 flex items-center justify-center cursor-pointer"
                                            title={isAr ? 'حذف' : 'Delete'}
                                        >
                                            <i className="fas fa-trash text-xs"></i>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Add / Edit Modal */}
            {showFormModal && (
                <div
                    className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
                    onClick={() => setShowFormModal(false)}
                >
                    <form
                        onSubmit={handleSaveForm}
                        onClick={e => e.stopPropagation()}
                        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden"
                    >
                        <div className="px-5 py-3.5 bg-gradient-to-l from-slate-900 to-indigo-950 text-white flex items-center justify-between gap-2">
                            <h3 className="text-base font-black">
                                {editingId ? (isAr ? 'تعديل بيانات الموظف السابق' : 'Edit Former Employee') : (isAr ? 'إضافة موظف سابق للأرشيف المستقل' : 'Add Former Employee to Archive')}
                            </h3>
                            <button type="button" onClick={() => setShowFormModal(false)} className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer">
                                <i className="fas fa-times"></i>
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <label className="space-y-1 font-bold text-slate-700">
                                    <span>{isAr ? 'الاسم الكامل (إنجليزي — للخطابات الإنجليزية) *' : 'Full Name (English) *'}</span>
                                    <input type="text" value={form.fullNameEn} onChange={e => setForm(p => ({ ...p, fullNameEn: e.target.value }))} placeholder="e.g. Sarah Ahmed Al-Harbi" className="w-full px-3 py-2 rounded-xl border border-slate-300" dir="ltr" />
                                </label>
                                <label className="space-y-1 font-bold text-slate-700">
                                    <span>{isAr ? 'الاسم الكامل (عربي) *' : 'Full Name (Arabic) *'}</span>
                                    <input type="text" value={form.fullNameAr} onChange={e => setForm(p => ({ ...p, fullNameAr: e.target.value }))} placeholder="مثال: سارة أحمد الحربي" className="w-full px-3 py-2 rounded-xl border border-slate-300" />
                                </label>
                                <label className="space-y-1 font-bold text-slate-700">
                                    <span>{isAr ? 'المسمى الوظيفي (إنجليزي)' : 'Job Title (EN)'}</span>
                                    <input type="text" value={form.jobTitleEn} onChange={e => setForm(p => ({ ...p, jobTitleEn: e.target.value }))} placeholder="e.g. Senior Radiology Technologist" className="w-full px-3 py-2 rounded-xl border border-slate-300" dir="ltr" />
                                </label>
                                <label className="space-y-1 font-bold text-slate-700">
                                    <span>{isAr ? 'المسمى الوظيفي (عربي)' : 'Job Title (AR)'}</span>
                                    <input type="text" value={form.jobTitleAr} onChange={e => setForm(p => ({ ...p, jobTitleAr: e.target.value }))} placeholder="مثال: أخصائية أشعة أول" className="w-full px-3 py-2 rounded-xl border border-slate-300" />
                                </label>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                <label className="space-y-1 font-bold text-slate-700">
                                    <span>{isAr ? 'الرقم الوظيفي' : 'Employee ID'}</span>
                                    <input type="text" value={form.employeeId || ''} onChange={e => setForm(p => ({ ...p, employeeId: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono" />
                                </label>
                                <label className="space-y-1 font-bold text-slate-700">
                                    <span>{isAr ? 'الجنس (للضمائر بالخطاب)' : 'Gender'}</span>
                                    <select value={form.gender || 'male'} onChange={e => setForm(p => ({ ...p, gender: e.target.value as 'male' | 'female' }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white">
                                        <option value="male">{isAr ? 'ذكر (He / His)' : 'Male'}</option>
                                        <option value="female">{isAr ? 'أنثى (She / Her)' : 'Female'}</option>
                                    </select>
                                </label>
                                <label className="space-y-1 font-bold text-slate-700">
                                    <span>{isAr ? 'الجنسية' : 'Nationality'}</span>
                                    <input type="text" value={form.nationality || ''} onChange={e => setForm(p => ({ ...p, nationality: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
                                </label>
                                <label className="space-y-1 font-bold text-slate-700">
                                    <span>{isAr ? 'الوحدة / الجهاز' : 'Unit / Modality'}</span>
                                    <input type="text" value={form.modality || ''} onChange={e => setForm(p => ({ ...p, modality: e.target.value }))} placeholder="MRI / CT / X-Ray..." className="w-full px-3 py-2 rounded-xl border border-slate-300" />
                                </label>
                                <label className="space-y-1 font-bold text-slate-700 col-span-2">
                                    <span>{isAr ? 'رقم الهوية / الإقامة / الجواز' : 'National ID / Iqama / Passport'}</span>
                                    <input type="text" value={form.nationalId || ''} onChange={e => setForm(p => ({ ...p, nationalId: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono" />
                                </label>
                                <label className="space-y-1 font-bold text-slate-700 col-span-2">
                                    <span>{isAr ? 'رقم التصنيف المهني (SCFHS)' : 'License / SCFHS No.'}</span>
                                    <input type="text" value={form.licenseNumber || ''} onChange={e => setForm(p => ({ ...p, licenseNumber: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono" />
                                </label>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-indigo-50/50 border border-indigo-100 rounded-xl">
                                <label className="space-y-1 font-bold text-slate-700">
                                    <span>{isAr ? 'تاريخ المباشرة' : 'Hire Date'}</span>
                                    <input type="date" value={form.hireDate} onChange={e => setForm(p => ({ ...p, hireDate: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono" />
                                </label>
                                <label className="space-y-1 font-bold text-slate-700">
                                    <span>{isAr ? 'آخر يوم عمل / المغادرة' : 'Exit Date'}</span>
                                    <input type="date" value={form.exitDate} onChange={e => setForm(p => ({ ...p, exitDate: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono" />
                                </label>
                                <div className="flex flex-col justify-center">
                                    <span className="text-[10px] font-bold text-indigo-700">{isAr ? 'مدة الخدمة المحسوبة' : 'Calculated Tenure'}</span>
                                    <span className="text-sm font-black text-indigo-950 mt-0.5">{isAr ? formTenure.labelAr : formTenure.labelEn}</span>
                                </div>
                                <label className="space-y-1 font-bold text-slate-700">
                                    <span>{isAr ? 'سبب المغادرة' : 'Exit Reason'}</span>
                                    <select value={form.exitReason} onChange={e => setForm(p => ({ ...p, exitReason: e.target.value as ExitReasonKey }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white">
                                        {EXIT_REASONS.map(r => (
                                            <option key={r.key} value={r.key}>{isAr ? r.ar : r.en}</option>
                                        ))}
                                    </select>
                                </label>
                                <label className="space-y-1 font-bold text-slate-700">
                                    <span>{isAr ? 'تقييم الأداء (يُدرج بالتوصية)' : 'Performance Rating'}</span>
                                    <select value={form.performanceRating || 'excellent'} onChange={e => setForm(p => ({ ...p, performanceRating: e.target.value as any }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white">
                                        {RATING_OPTIONS.map(o => (
                                            <option key={o.value} value={o.value}>{isAr ? o.ar : o.en}</option>
                                        ))}
                                    </select>
                                </label>
                                <label className="space-y-1 font-bold text-slate-700">
                                    <span>{isAr ? 'إمكانية إعادة التوظيف' : 'Rehire Eligible'}</span>
                                    <select value={form.rehireEligible || 'yes'} onChange={e => setForm(p => ({ ...p, rehireEligible: e.target.value as any }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white">
                                        <option value="yes">{isAr ? 'نعم' : 'Yes'}</option>
                                        <option value="conditional">{isAr ? 'بشروط / للمراجعة' : 'Conditional'}</option>
                                        <option value="no">{isAr ? 'لا' : 'No'}</option>
                                    </select>
                                </label>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <label className="space-y-1 font-bold text-slate-700">
                                    <span>{isAr ? 'رقم الجوال' : 'Phone'}</span>
                                    <input type="text" value={form.phone || ''} onChange={e => setForm(p => ({ ...p, phone: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono" dir="ltr" />
                                </label>
                                <label className="space-y-1 font-bold text-slate-700">
                                    <span>{isAr ? 'البريد الإلكتروني' : 'Email'}</span>
                                    <input type="email" value={form.email || ''} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300" dir="ltr" />
                                </label>
                                <label className="space-y-1 font-bold text-slate-700">
                                    <span>{isAr ? 'آخر راتب (اختياري للتعريف)' : 'Last Salary (optional)'}</span>
                                    <input type="text" value={form.lastSalaryText || ''} onChange={e => setForm(p => ({ ...p, lastSalaryText: e.target.value }))} placeholder="e.g. SAR 8,500" className="w-full px-3 py-2 rounded-xl border border-slate-300" dir="ltr" />
                                </label>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <label className="space-y-1 font-bold text-slate-700">
                                    <span>{isAr ? 'أبرز نقاط التميز والإنجازات (تظهر بخطاب التوصية والشكر)' : 'Strengths & Achievements (for Recommendation)'}</span>
                                    <textarea rows={3} value={form.strengthsText || ''} onChange={e => setForm(p => ({ ...p, strengthsText: e.target.value }))} placeholder={isAr ? 'مثال: إتقان أجهزة CT/MRI، سرعة الاستجابة للطوارئ، تدريب الموظفين الجدد...' : 'e.g. CT/MRI expertise, ER readiness, mentoring junior staff...'} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
                                </label>
                                <label className="space-y-1 font-bold text-slate-700">
                                    <span>{isAr ? 'المهام والمسؤوليات (تظهر بشهادة الخبرة)' : 'Main Duties (for Experience Cert)'}</span>
                                    <textarea rows={3} value={form.dutiesText || ''} onChange={e => setForm(p => ({ ...p, dutiesText: e.target.value }))} placeholder={isAr ? 'مثال: إجراء فحوصات الأشعة العادية والمقطعية والالتزام بمعايير الوقاية الإشعاعية...' : 'e.g. Performing CT & X-Ray exams, radiation safety compliance...'} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
                                </label>
                            </div>

                            <label className="block space-y-1 font-bold text-slate-700">
                                <span>{isAr ? 'ملاحظات داخلية سرية (لا تُطبع في الخطابات العامة)' : 'Private Internal Notes (not printed on letters)'}</span>
                                <textarea rows={2} value={form.internalNotes || ''} onChange={e => setForm(p => ({ ...p, internalNotes: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-amber-50/40" />
                            </label>

                            {/* External document links */}
                            <div className="space-y-2 pt-2 border-t border-slate-100">
                                <div className="font-black text-slate-800">{isAr ? 'روابط مستندات مؤرشفة (اختياري — مثل عقد أو إخلاء طرف موقع)' : 'Archived Document Links (optional)'}</div>
                                <div className="flex flex-wrap gap-2">
                                    <input type="text" placeholder={isAr ? 'اسم المستند' : 'Label'} value={newDocLabel} onChange={e => setNewDocLabel(e.target.value)} className="px-3 py-1.5 rounded-lg border border-slate-300 flex-1 min-w-[140px]" />
                                    <input type="url" placeholder="https://..." value={newDocUrl} onChange={e => setNewDocUrl(e.target.value)} className="px-3 py-1.5 rounded-lg border border-slate-300 flex-[2] min-w-[180px]" dir="ltr" />
                                    <button type="button" onClick={handleAddDocLink} className="px-3 py-1.5 rounded-lg bg-slate-800 text-white font-bold cursor-pointer">
                                        {isAr ? 'إضافة' : 'Add'}
                                    </button>
                                </div>
                                {(form.documents || []).length > 0 && (
                                    <div className="flex flex-wrap gap-2">
                                        {(form.documents || []).map(d => (
                                            <span key={d.id} className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-bold">
                                                <a href={d.url} target="_blank" rel="noreferrer" className="text-indigo-700 hover:underline">{d.label}</a>
                                                <button type="button" onClick={() => setForm(p => ({ ...p, documents: (p.documents || []).filter(x => x.id !== d.id) }))} className="text-rose-500 cursor-pointer">
                                                    <i className="fas fa-times text-[10px]"></i>
                                                </button>
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
                            <button type="button" onClick={() => setShowFormModal(false)} className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer">
                                {isAr ? 'إلغاء' : 'Cancel'}
                            </button>
                            <button type="submit" disabled={isSaving} className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer inline-flex items-center gap-2">
                                <i className="fas fa-save"></i>
                                <span>{editingId ? (isAr ? 'حفظ التعديلات' : 'Save Changes') : (isAr ? 'إضافة للأرشيف' : 'Save to Archive')}</span>
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Delete Confirm Modal */}
            {pendingDelete && (
                <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setPendingDelete(null)}>
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center">
                                <i className="fas fa-trash"></i>
                            </div>
                            <div>
                                <h3 className="text-sm font-black text-slate-900">{isAr ? 'تأكيد الحذف من الأرشيف' : 'Delete Archived Record'}</h3>
                                <p className="text-xs text-slate-500">{pendingDelete.fullNameEn || pendingDelete.fullNameAr}</p>
                            </div>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">
                            {isAr ? 'سيتم حذف هذا السجل من الأرشيف المستقل نهائياً مع سجل خطاباته الصادرة.' : 'This archived record and its letter history will be permanently removed.'}
                        </p>
                        <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setPendingDelete(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer">
                                {isAr ? 'إلغاء' : 'Cancel'}
                            </button>
                            <button type="button" onClick={confirmDelete} className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer">
                                {isAr ? 'حذف نهائي' : 'Delete'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Issued Letters History Modal */}
            {historyRecord && (
                <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setHistoryRecord(null)}>
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden" onClick={e => e.stopPropagation()}>
                        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
                            <h3 className="text-sm font-black">{isAr ? 'سجل الشهادات والخطابات الصادرة' : 'Issued Letters History'} — {historyRecord.fullNameAr || historyRecord.fullNameEn}</h3>
                            <button type="button" onClick={() => setHistoryRecord(null)} className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer">
                                <i className="fas fa-times"></i>
                            </button>
                        </div>
                        <div className="p-4 max-h-[60vh] overflow-y-auto space-y-2">
                            {(historyRecord.issuedLetters || []).length === 0 ? (
                                <div className="p-6 text-center text-xs font-bold text-slate-400">
                                    {isAr ? 'لم يتم إصدار أي خطاب أو شهادة لهذا الموظف بعد.' : 'No letters issued yet.'}
                                </div>
                            ) : (
                                (historyRecord.issuedLetters || []).map(l => {
                                    const meta = LETTER_TYPE_META.find(m => m.key === l.type);
                                    return (
                                        <div key={l.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
                                            <div>
                                                <div className="font-black text-slate-900">{meta ? (isAr ? meta.ar : meta.en) : l.type}</div>
                                                <div className="text-[11px] font-mono text-slate-500">{l.refNo} · {l.issueDate} · {l.lang.toUpperCase()}</div>
                                                {l.issuedBy && <div className="text-[10px] text-slate-400">{isAr ? 'بواسطة:' : 'By:'} {l.issuedBy}</div>}
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => { setHistoryRecord(null); setLetterRecord(historyRecord); setLetterInitType(l.type); }}
                                                className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-bold cursor-pointer text-[11px]"
                                            >
                                                {isAr ? 'إعادة فتح' : 'Open'}
                                            </button>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Official Letter / Certificate Print Studio */}
            <AlumniLetterModal
                isOpen={Boolean(letterRecord)}
                onClose={() => setLetterRecord(null)}
                record={letterRecord}
                initialType={letterInitType}
                issuedByName={user?.displayName || user?.email || undefined}
                onLogIssuedLetter={handleLogIssuedLetter}
                isAr={isAr}
                dir={dir}
            />
        </div>
    );
};

export default FormerEmployeesArchive;
