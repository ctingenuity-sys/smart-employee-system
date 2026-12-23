export type ExitReasonKey =
    | 'resignation'
    | 'contract_end'
    | 'transfer'
    | 'termination'
    | 'retirement'
    | 'study_leave'
    | 'other';

export interface ExitReasonMeta {
    key: ExitReasonKey;
    ar: string;
    en: string;
    cls: string;
}

export const EXIT_REASONS: ExitReasonMeta[] = [
    { key: 'resignation', ar: 'استقالة', en: 'Resignation', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
    { key: 'contract_end', ar: 'انتهاء عقد', en: 'End of Contract', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
    { key: 'transfer', ar: 'نقل / انتقال', en: 'Transfer', cls: 'bg-teal-50 text-teal-800 border-teal-200' },
    { key: 'retirement', ar: 'تقاعد', en: 'Retirement', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
    { key: 'study_leave', ar: 'ابتعاث / دراسة', en: 'Further Studies', cls: 'bg-purple-50 text-purple-800 border-purple-200' },
    { key: 'termination', ar: 'إنهاء خدمات', en: 'Termination', cls: 'bg-rose-50 text-rose-800 border-rose-200' },
    { key: 'other', ar: 'أخرى', en: 'Other', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
];

export const getExitReasonMeta = (key: ExitReasonKey): ExitReasonMeta =>
    EXIT_REASONS.find(r => r.key === key) || EXIT_REASONS[EXIT_REASONS.length - 1];

export type AlumniLetterType =
    | 'recommendation'
    | 'experience'
    | 'appreciation'
    | 'verification'
    | 'clearance'
    | 'profile';

export type AlumniLetterLang = 'en' | 'ar' | 'both';

export interface IssuedLetterLog {
    id: string;
    type: AlumniLetterType;
    lang: AlumniLetterLang;
    refNo: string;
    issueDate: string; // YYYY-MM-DD
    addressee?: string;
    issuedBy?: string;
    note?: string;
}

export interface AlumniDocLink {
    id: string;
    label: string;
    url: string;
}

export interface AlumniRecord {
    id: string;
    // Basic Identity (100% standalone — NOT linked to active `users`)
    fullNameEn: string;
    fullNameAr: string;
    employeeId?: string;
    gender?: 'male' | 'female';
    nationality?: string;
    nationalId?: string; // Iqama / National ID / Passport
    licenseNumber?: string; // SCFHS / Professional License
    // Role & Tenure
    jobTitleEn: string;
    jobTitleAr: string;
    departmentEn?: string;
    departmentAr?: string;
    modality?: string; // e.g., CT / MRI / X-Ray / Ultrasound / Cath Lab / Nursing / Reception
    hireDate: string; // YYYY-MM-DD
    exitDate: string; // YYYY-MM-DD
    exitReason: ExitReasonKey;
    rehireEligible?: 'yes' | 'conditional' | 'no';
    lastSalaryText?: string; // Optional text e.g. "SAR 8,500" for verification letters
    // Contact
    phone?: string;
    email?: string;
    // Performance & Letter Content Helpers
    performanceRating?: 'outstanding' | 'excellent' | 'very_good' | 'good' | 'satisfactory';
    strengthsText?: string; // Used in recommendation letters
    dutiesText?: string;    // Used in experience certificates
    internalNotes?: string; // Private notes (never printed on public certificates)
    // Optional attachment links & history
    documents?: AlumniDocLink[];
    issuedLetters?: IssuedLetterLog[];
    // Meta
    createdAt?: string;
    updatedAt?: string;
    createdByName?: string;
}

export interface AlumniLetterheadConfig {
    hospitalNameEn: string;
    hospitalNameAr: string;
    districtEn: string;
    districtAr: string;
    departmentEn: string;
    departmentAr: string;
    contactLine: string;
    showHospitalLogo: boolean;
    showCbahiLogo: boolean;
    signatory1Name: string;
    signatory1TitleEn: string;
    signatory1TitleAr: string;
    signatory1SignatureUrl?: string;
    signatory2Enabled: boolean;
    signatory2Name: string;
    signatory2TitleEn: string;
    signatory2TitleAr: string;
    signatory2SignatureUrl?: string;
    stampUrl?: string;
}

export const DEFAULT_LETTERHEAD_CONFIG: AlumniLetterheadConfig = {
    hospitalNameEn: 'AL JEDAANI HOSPITAL',
    hospitalNameAr: 'مستشفى الجدعاني',
    districtEn: 'AL SAFA DISTRICT — JEDDAH',
    districtAr: 'حي الصفا — جدة',
    departmentEn: 'Department of Radiology & Medical Imaging',
    departmentAr: 'قسم الأشعة والتصوير الطبي',
    contactLine: 'Jeddah, Kingdom of Saudi Arabia  |  Department Official Archive',
    showHospitalLogo: true,
    showCbahiLogo: true,
    signatory1Name: '',
    signatory1TitleEn: 'Radiology Department Supervisor',
    signatory1TitleAr: 'مشرف قسم الأشعة',
    signatory2Enabled: true,
    signatory2Name: '',
    signatory2TitleEn: 'Head of Radiology Department',
    signatory2TitleAr: 'رئيس قسم الأشعة',
};

export interface TenureBreakdown {
    years: number;
    months: number;
    days: number;
    totalMonths: number;
    labelEn: string;
    labelAr: string;
}

export const calculateTenure = (hireDate?: string, exitDate?: string): TenureBreakdown => {
    const empty: TenureBreakdown = { years: 0, months: 0, days: 0, totalMonths: 0, labelEn: '-', labelAr: '-' };
    if (!hireDate || !exitDate) return empty;
    const start = new Date(`${hireDate}T00:00:00Z`);
    const end = new Date(`${exitDate}T00:00:00Z`);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) return empty;

    let years = end.getUTCFullYear() - start.getUTCFullYear();
    let months = end.getUTCMonth() - start.getUTCMonth();
    let days = end.getUTCDate() - start.getUTCDate();

    if (days < 0) {
        months -= 1;
        const prevMonth = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 0));
        days += prevMonth.getUTCDate();
    }
    if (months < 0) {
        years -= 1;
        months += 12;
    }

    const totalMonths = Math.max(0, years * 12 + months);
    const partsEn: string[] = [];
    if (years > 0) partsEn.push(`${years} ${years === 1 ? 'year' : 'years'}`);
    if (months > 0) partsEn.push(`${months} ${months === 1 ? 'month' : 'months'}`);
    if (days > 0 && years === 0) partsEn.push(`${days} ${days === 1 ? 'day' : 'days'}`);

    const partsAr: string[] = [];
    if (years > 0) partsAr.push(years === 1 ? 'سنة واحدة' : years === 2 ? 'سنتان' : years <= 10 ? `${years} سنوات` : `${years} سنة`);
    if (months > 0) partsAr.push(months === 1 ? 'شهر واحد' : months === 2 ? 'شهران' : months <= 10 ? `${months} أشهر` : `${months} شهراً`);
    if (days > 0 && years === 0) partsAr.push(days === 1 ? 'يوم واحد' : days === 2 ? 'يومان' : days <= 10 ? `${days} أيام` : `${days} يوماً`);

    return {
        years,
        months,
        days,
        totalMonths,
        labelEn: partsEn.join(', ') || 'Less than 1 day',
        labelAr: partsAr.join(' و ') || 'أقل من يوم',
    };
};

export const formatDateLong = (dateStr?: string, lang: 'en' | 'ar' = 'en'): string => {
    if (!dateStr) return '—';
    const dt = new Date(`${dateStr}T00:00:00`);
    if (isNaN(dt.getTime())) return dateStr;
    return dt.toLocaleDateString(lang === 'ar' ? 'ar-SA' : 'en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
    });
};

export const generateLetterRefNo = (type: AlumniLetterType): string => {
    const year = new Date().getFullYear();
    const codeMap: Record<AlumniLetterType, string> = {
        recommendation: 'REC',
        experience: 'EXP',
        appreciation: 'APP',
        verification: 'VER',
        clearance: 'CLR',
        profile: 'DOC',
    };
    const rand = Math.floor(1000 + Math.random() * 9000);
    return `AJH-${codeMap[type]}-${year}-${rand}`;
};

export const getPronouns = (gender?: 'male' | 'female') => {
    if (gender === 'female') {
        return {
            titleEn: 'Ms.',
            subjEn: 'she',
            SubjEn: 'She',
            objEn: 'her',
            possEn: 'her',
            PossEn: 'Her',
            titleAr: 'الأستاذة',
            workedAr: 'عملت',
            wasAr: 'كانت',
            demonstratedAr: 'أظهرت',
            recommendedAr: 'أوصي بها',
            wishAr: 'لها',
            hisHerAr: 'ها',
            empAr: 'الموظفة',
        };
    }
    return {
        titleEn: 'Mr.',
        subjEn: 'he',
        SubjEn: 'He',
        objEn: 'him',
        possEn: 'his',
        PossEn: 'His',
        titleAr: 'الأستاذ',
        workedAr: 'عمل',
        wasAr: 'كان',
        demonstratedAr: 'أظهر',
        recommendedAr: 'أوصي به',
        wishAr: 'له',
        hisHerAr: 'ه',
        empAr: 'الموظف',
    };
};

export const LETTER_TYPE_META: { key: AlumniLetterType; ar: string; en: string; icon: string }[] = [
    { key: 'recommendation', ar: 'خطاب توصية', en: 'Recommendation Letter', icon: 'fa-envelope-open-text' },
    { key: 'experience', ar: 'شهادة خبرة', en: 'Experience Certificate', icon: 'fa-file-shield' },
    { key: 'appreciation', ar: 'شهادة شكر وتقدير', en: 'Appreciation Certificate', icon: 'fa-award' },
    { key: 'verification', ar: 'تعريف عمل سابق', en: 'Employment Verification', icon: 'fa-id-card-clip' },
    { key: 'clearance', ar: 'إخلاء طرف وإنهاء خدمة', en: 'Clearance Form', icon: 'fa-clipboard-check' },
    { key: 'profile', ar: 'ملف الموظف المؤرشف', en: 'Archived Dossier', icon: 'fa-folder-open' },
];

export const ALUMNI_COLLECTION_NAME = 'alumni_archive';
export const ALUMNI_LOCAL_STORAGE_KEY = 'alumni_archive_standalone_v1';
export const ALUMNI_LOCAL_PENDING_KEY = 'alumni_archive_local_pending_v1';

export const mapJobCategoryToTitles = (jobCategory?: string, role?: string): { en: string; ar: string } => {
    const cat = String(jobCategory || '').toLowerCase();
    const r = String(role || '').toLowerCase();
    switch (cat) {
        case 'doctor':
            return { en: 'Radiology Physician', ar: 'طبيب أشعة' };
        case 'technologist':
        case 'specialist':
            return { en: 'Radiology Specialist', ar: 'أخصائي أشعة' };
        case 'technician':
            return { en: 'Radiology Technician', ar: 'فني أشعة' };
        case 'nurse':
            return { en: 'Nurse', ar: 'تمريض' };
        case 'reception':
            return { en: 'Receptionist', ar: 'موظف استقبال' };
        case 'worker':
            return { en: 'Service Worker', ar: 'عامل خدمات' };
        case 'rso':
            return { en: 'Radiation Safety Officer (RSO)', ar: 'مسؤول الحماية من الإشعاع' };
        case 'usg':
            return { en: 'Ultrasound Specialist', ar: 'أخصائي سونار' };
        case 'maintenance':
            return { en: 'Biomedical / Maintenance Staff', ar: 'صيانة' };
        case 'admin':
            return { en: 'Administrator', ar: 'إداري' };
        default:
            if (r === 'doctor') return { en: 'Radiology Physician', ar: 'طبيب أشعة' };
            if (r === 'supervisor') return { en: 'Department Supervisor', ar: 'مشرف قسم' };
            if (r === 'manager') return { en: 'Department Manager', ar: 'مدير قسم' };
            if (r === 'admin') return { en: 'Administrator', ar: 'إداري' };
            if (r === 'cath_lab') return { en: 'Cath Lab Staff', ar: 'موظف قسطرة قلبية' };
            return { en: 'Radiology Staff', ar: 'موظف قسم الأشعة' };
    }
};

export const isArabicText = (text?: string): boolean => /[\u0600-\u06FF]/.test(String(text || ''));

export interface ArchiveUserSource {
    id: string;
    name?: string;
    email?: string;
    phone?: string;
    employeeNumber?: string;
    jobCategory?: string;
    role?: string;
    gender?: 'male' | 'female';
    nationality?: string;
    hireDate?: string;
    departmentId?: string;
    documents?: { name?: string; url?: string; verificationLink?: string }[];
}

export interface ArchiveFromUserOptions {
    fullNameEn?: string;
    fullNameAr?: string;
    jobTitleEn?: string;
    jobTitleAr?: string;
    departmentName?: string;
    exitDate?: string;
    exitReason?: ExitReasonKey;
    internalNote?: string;
    archivedByName?: string;
    rehireEligible?: 'yes' | 'conditional' | 'no';
}

export const buildAlumniRecordFromUser = (
    src: ArchiveUserSource,
    opts: ArchiveFromUserOptions = {}
): AlumniRecord => {
    const nowIso = new Date().toISOString();
    const today = nowIso.slice(0, 10);
    const rawName = String(src.name || '').trim();
    const defaultTitles = mapJobCategoryToTitles(src.jobCategory, src.role);
    const nameIsAr = isArabicText(rawName);

    const docs: AlumniDocLink[] = (src.documents || [])
        .map((d, idx) => {
            const href = (d.url || d.verificationLink || '').trim();
            if (!href) return null;
            return {
                id: `doc_${Date.now()}_${idx}`,
                label: (d.name || `Document ${idx + 1}`).trim(),
                url: href,
            };
        })
        .filter((d): d is AlumniDocLink => Boolean(d));

    const deptLabel = (opts.departmentName || '').trim();
    const deptIsAr = isArabicText(deptLabel);
    const noteParts: string[] = [];
    if (opts.internalNote?.trim()) noteParts.push(opts.internalNote.trim());
    noteParts.push(`تم النقل تلقائياً من القسم بتاريخ ${today}${deptLabel ? ` (${deptLabel})` : ''}.`);

    const uniqueId = `alum_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    return {
        id: uniqueId,
        fullNameEn: (opts.fullNameEn ?? (nameIsAr ? '' : rawName)).trim(),
        fullNameAr: (opts.fullNameAr ?? (nameIsAr ? rawName : '')).trim(),
        employeeId: (src.employeeNumber || '').trim(),
        gender: src.gender === 'female' ? 'female' : 'male',
        nationality: (src.nationality || '').trim(),
        nationalId: '',
        licenseNumber: '',
        jobTitleEn: (opts.jobTitleEn ?? defaultTitles.en).trim(),
        jobTitleAr: (opts.jobTitleAr ?? defaultTitles.ar).trim(),
        departmentEn: deptLabel ? (deptIsAr ? 'Radiology & Medical Imaging Department' : deptLabel) : 'Radiology & Medical Imaging Department',
        departmentAr: deptLabel ? (deptIsAr ? deptLabel : `قسم ${deptLabel}`) : 'قسم الأشعة والتصوير الطبي',
        modality: '',
        hireDate: src.hireDate || '',
        exitDate: opts.exitDate || today,
        exitReason: opts.exitReason || 'resignation',
        rehireEligible: opts.rehireEligible || 'yes',
        lastSalaryText: '',
        phone: (src.phone || '').trim(),
        email: (src.email || '').trim(),
        performanceRating: 'excellent',
        strengthsText: '',
        dutiesText: '',
        internalNotes: noteParts.join('\n'),
        documents: docs,
        issuedLetters: [],
        createdAt: nowIso,
        updatedAt: nowIso,
        createdByName: opts.archivedByName || 'Supervisor',
    };
};

export const readLocalAlumni = (): AlumniRecord[] => {
    try {
        const raw = localStorage.getItem(ALUMNI_LOCAL_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

export const saveLocalAlumniRecord = (record: AlumniRecord): void => {
    try {
        const current = readLocalAlumni();
        const next = [record, ...current.filter(r => r.id !== record.id)];
        next.sort((a, b) => (b.exitDate || '').localeCompare(a.exitDate || ''));
        localStorage.setItem(ALUMNI_LOCAL_STORAGE_KEY, JSON.stringify(next));
    } catch {}
};

export const readPendingLocalAlumni = (): AlumniRecord[] => {
    try {
        const raw = localStorage.getItem(ALUMNI_LOCAL_PENDING_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

export const addPendingLocalAlumni = (record: AlumniRecord): void => {
    try {
        const current = readPendingLocalAlumni();
        const next = [record, ...current.filter(r => r.id !== record.id)];
        localStorage.setItem(ALUMNI_LOCAL_PENDING_KEY, JSON.stringify(next));
    } catch {}
};

export const removePendingLocalAlumni = (id: string): void => {
    try {
        const current = readPendingLocalAlumni();
        const next = current.filter(r => r.id !== id);
        localStorage.setItem(ALUMNI_LOCAL_PENDING_KEY, JSON.stringify(next));
    } catch {}
};

