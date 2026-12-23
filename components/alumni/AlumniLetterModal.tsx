import React, { useEffect, useMemo, useState } from 'react';
import {
    AlumniLetterheadConfig,
    AlumniLetterLang,
    AlumniLetterType,
    AlumniRecord,
    calculateTenure,
    DEFAULT_LETTERHEAD_CONFIG,
    formatDateLong,
    generateLetterRefNo,
    getExitReasonMeta,
    getPronouns,
    IssuedLetterLog,
    LETTER_TYPE_META,
} from './alumniTypes';

const STORAGE_LETTERHEAD_KEY = 'alumni_archive_letterhead_v1';

interface AlumniLetterModalProps {
    isOpen: boolean;
    onClose: () => void;
    record: AlumniRecord | null;
    initialType?: AlumniLetterType;
    issuedByName?: string;
    onLogIssuedLetter: (recordId: string, log: IssuedLetterLog) => Promise<void> | void;
    isAr: boolean;
    dir: 'rtl' | 'ltr';
}

const buildRatingPhrase = (rating?: AlumniRecord['performanceRating']) => {
    switch (rating) {
        case 'outstanding':
            return { en: 'outstanding professionalism, clinical excellence, and remarkable leadership', ar: 'مستوىً استثنائياً من الاحترافية والتميز المهني وروح القيادة العالية' };
        case 'excellent':
            return { en: 'excellent technical competence, strong commitment, and exemplary teamwork', ar: 'كفاءة مهنية ممتازة والتزاماً عالياً وروح عمل جماعي متميزة' };
        case 'very_good':
            return { en: 'very good performance, dependability, and consistent dedication', ar: 'أداءً جيداً جداً وموثوقية عالية وتفانياً مستمراً في العمل' };
        case 'good':
            return { en: 'good professional conduct, reliability, and cooperative attitude', ar: 'سلوكاً مهنياً جيداً وموثوقية وتعاوناً مستمراً مع فريق العمل' };
        default:
            return { en: 'satisfactory performance and adherence to departmental protocols', ar: 'أداءً مرضياً والتزاماً بأنظمة وسياسات القسم' };
    }
};

const formatDateSlash = (dateStr?: string): string => {
    if (!dateStr) return '—';
    const m = String(dateStr).match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!m) return dateStr;
    return `${parseInt(m[2], 10)}/${parseInt(m[3], 10)}/${m[1]}`;
};

// Safe React renderer converting **bold** markers into <strong> elements
const renderFormattedText = (text: string): React.ReactNode => {
    const parts = text.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
            return (
                <strong key={i} className="font-bold text-slate-950">
                    {part.slice(2, -2)}
                </strong>
            );
        }
        return <React.Fragment key={i}>{part}</React.Fragment>;
    });
};

const generateDefaultBody = (record: AlumniRecord, type: AlumniLetterType, lang: AlumniLetterLang) => {
    const p = getPronouns(record.gender);
    const tenure = calculateTenure(record.hireDate, record.exitDate);
    const rating = buildRatingPhrase(record.performanceRating);
    const nameEn = record.fullNameEn || record.fullNameAr || 'Employee Name';
    const firstNameEn = nameEn.trim().split(/\s+/)[0] || nameEn;
    const nameAr = record.fullNameAr || record.fullNameEn || 'اسم الموظف';
    const firstNameAr = nameAr.trim().split(/\s+/)[0] || nameAr;
    const titleEn = record.jobTitleEn || record.jobTitleAr || 'Radiology Specialist';
    const titleAr = record.jobTitleAr || record.jobTitleEn || 'أخصائي أشعة';
    const deptEn = record.departmentEn || 'Radiology Department';
    const deptAr = record.departmentAr || 'قسم الأشعة والتصوير الطبي';
    const fromEn = formatDateLong(record.hireDate, 'en');
    const toEn = formatDateLong(record.exitDate, 'en');
    const fromSlash = formatDateSlash(record.hireDate);
    const toSlash = formatDateSlash(record.exitDate);
    const fromAr = formatDateLong(record.hireDate, 'ar');
    const toAr = formatDateLong(record.exitDate, 'ar');
    const idLineEn = record.nationalId ? ` (ID/Passport No.: ${record.nationalId})` : '';
    const idLineAr = record.nationalId ? ` (رقم الهوية / الإقامة: ${record.nationalId})` : '';
    const licLineEn = record.licenseNumber ? ` | SCFHS / License No.: ${record.licenseNumber}` : '';
    const licLineAr = record.licenseNumber ? ` | رقم التصنيف المهني: ${record.licenseNumber}` : '';
    const duties = (record.dutiesText || '').trim();
    const strengths = (record.strengthsText || '').trim();

    if (type === 'recommendation') {
        const en = [
            `It is my pleasure to write this letter of recommendation for **${nameEn}**, who has worked with us in the Radiology Department at Al-Jedaani Hospital (Al-Safa) as a **${titleEn}** from **${fromSlash}** to **${toSlash}**.`,
            `During ${p.possEn} tenure in our department, **${nameEn}** consistently demonstrated a high level of professionalism, dedication, and strong technical competence in handling daily clinical workflows and diagnostic imaging procedures. ${p.SubjEn} maintained strict adherence to hospital safety standards, patient care protocols, and departmental policies, while working effectively within a multidisciplinary team under high-pressure, 24-hour operational environments.`,
            `Beyond ${p.possEn} core responsibilities, **${firstNameEn}** showed notable reliability, punctuality, and a collaborative attitude toward colleagues and patients alike.${strengths ? ` In particular, ${p.subjEn} excelled in ${strengths}.` : ''} ${p.PossEn} contributions were valuable in ensuring smooth service delivery and maintaining the quality standards of our department.`,
            `I am confident that **${nameEn}** will be a strong asset to any healthcare institution ${p.subjEn} joins, and I wholeheartedly recommend ${p.objEn} for future opportunities. Please feel free to contact me should you require any further information.`,
        ].join('\n\n');

        const ar = [
            `يسعدني أن أقدم خطاب التوصية هذا عن **${nameAr}**، والذي ${p.workedAr} معنا في ${deptAr} بمستشفى الجدعاني (الصفا) بمسمى **${titleAr}** خلال الفترة من **${fromSlash}** إلى **${toSlash}**.`,
            `خلال فترة عمل${p.hisHerAr} في القسم، أظهر${record.gender === 'female' ? 'ت' : ''} **${nameAr}** باستمرار مستوىً عالياً من الاحترافية والتفاني والكفاءة الفنية في إدارة سير العمل السريري اليومي وإجراءات التصوير التشخيصي. كما التزم${record.gender === 'female' ? 'ت' : ''} التزاماً تاماً بمعايير السلامة بالمستشفى وبروتوكولات رعاية المرضى وسياسات القسم، وعمل${record.gender === 'female' ? 'ت' : ''} بفعالية ضمن فريق متعدد التخصصات في بيئة عمل متواصلة على مدار 24 ساعة.`,
            `وإلى جانب مسؤوليات${p.hisHerAr} الأساسية، أبد${record.gender === 'female' ? 'ت' : 'ى'} **${firstNameAr}** موثوقية ملحوظة والتزاماً بالمواعيد وروح تعاون إيجابية تجاه الزملاء والمرضى على حد سواء.${strengths ? ` وقد تميز${record.gender === 'female' ? 'ت' : ''} بشكل خاص في: ${strengths}.` : ''} وكانت مساهمات${p.hisHerAr} قيّمة في ضمان سلاسة تقديم الخدمة والحفاظ على معايير الجودة بالقسم.`,
            `إنني على ثقة بأن **${nameAr}** سيكون إضافة قوية لأي منشأة صحية ينضم إليها، و${p.recommendedAr} بكل ثقة للفرص المستقبلية. لا تترددوا في التواصل معي إذا احتجتم إلى أي معلومات إضافية.`,
        ].join('\n\n');

        return {
            subjectEn: 'Subject: Letter of Recommendation',
            subjectAr: 'الموضوع: خطاب توصية',
            addresseeEn: 'To Whom It May Concern,',
            addresseeAr: 'إلى من يهمه الأمر،،،',
            bodyEn: en,
            bodyAr: ar,
        };
    }

    if (type === 'experience') {
        const en = [
            `This is to certify that ${p.titleEn} ${nameEn}${idLineEn}${record.nationality ? `, ${record.nationality} national` : ''}${licLineEn}, was employed in the ${deptEn} as a ${titleEn} from ${fromEn} to ${toEn} (Total Service: ${tenure.labelEn}).`,
            duties
                ? `During ${p.possEn} employment, ${p.possEn} principal duties and responsibilities included:\n${duties}`
                : `During ${p.possEn} tenure, ${p.subjEn} performed ${p.possEn} assigned clinical and departmental duties professionally and in full accordance with hospital policies and accreditation standards.`,
            `We confirm that ${p.subjEn} left the organization following ${getExitReasonMeta(record.exitReason).en.toLowerCase()} in good standing. This certificate is issued upon ${p.possEn} request without any legal or financial obligation on the hospital.`,
        ].join('\n\n');

        const ar = [
            `يشهد ${deptAr} بأن ${p.titleAr} / ${nameAr}${idLineAr}${record.nationality ? `، الجنسية: ${record.nationality}` : ''}${licLineAr}، قد ${p.workedAr} لدينا بمسمى (${titleAr}) وذلك خلال الفترة من ${fromAr} وحتى ${toAr} (إجمالي مدة الخدمة: ${tenure.labelAr}).`,
            duties
                ? `وقد شملت أبرز مهام${p.hisHerAr} ومسؤوليات${p.hisHerAr} الوظيفية خلال هذه الفترة ما يلي:\n${duties}`
                : `وقد قام${record.gender === 'female' ? 'ت' : ''} بأداء المهام الموكلة إلي${p.hisHerAr} بكل كفاءة ومهنية ووفق أنظمة وسياسات المستشفى ومعايير الجودة.`,
            `وقد أُعطيت ${p.wishAr} هذه الشهادة بناءً على طلب${p.hisHerAr} لتقديمها لمن يهمه الأمر دون أدنى مسؤولية مالية أو قانونية على المستشفى.`,
        ].join('\n\n');

        return {
            subjectEn: 'EXPERIENCE / SERVICE CERTIFICATE',
            subjectAr: 'شهادة خبرة وعمل',
            addresseeEn: 'To Whom It May Concern,',
            addresseeAr: 'إلى من يهمه الأمر،،،',
            bodyEn: en,
            bodyAr: ar,
        };
    }

    if (type === 'appreciation') {
        const en = `In sincere recognition and appreciation of the dedicated service, professionalism, and valuable contributions rendered as ${titleEn} in the ${deptEn} during the period from ${fromEn} to ${toEn} (${tenure.labelEn}).\n${strengths ? `Recognized for: ${strengths}.` : 'We wish you continued success, health, and excellence in all future endeavors.'}`;
        const ar = `يتقدم ${deptAr} بخالص الشكر وعظيم التقدير إلى ${p.titleAr} / ${nameAr} تقديراً لجهود${p.hisHerAr} المخلصة وعطائ${p.hisHerAr} المتميز خلال فترة العمل بمسمى (${titleAr}) من ${fromAr} إلى ${toAr} (${tenure.labelAr}).\n${strengths ? `وتثميناً لـ: ${strengths}.` : 'مع أطيب الأمنيات بدوام التوفيق والنجاح في مسيرتكم المهنية القادمة.'}`;
        return {
            subjectEn: 'CERTIFICATE OF APPRECIATION',
            subjectAr: 'شهادة شكر وتقدير',
            addresseeEn: `${p.titleEn} ${nameEn}`,
            addresseeAr: `${p.titleAr} / ${nameAr}`,
            bodyEn: en,
            bodyAr: ar,
        };
    }

    if (type === 'verification') {
        const salaryEn = record.lastSalaryText ? `\nLast recorded monthly package: ${record.lastSalaryText}.` : '';
        const salaryAr = record.lastSalaryText ? `\nآخر راتب شهري مسجل: ${record.lastSalaryText}.` : '';
        const en = `This letter confirms that ${p.titleEn} ${nameEn}${idLineEn}${licLineEn} was formerly employed by our department as a ${titleEn} from ${fromEn} to ${toEn} (${tenure.labelEn}).${salaryEn}\n\nReason for separation: ${getExitReasonMeta(record.exitReason).en}.\nThis verification is issued strictly for official reference purposes upon request.`;
        const ar = `نفيدكم بأن ${p.titleAr} / ${nameAr}${idLineAr}${licLineAr} قد سبق وأن ${p.workedAr} لدينا في ${deptAr} بمسمى (${titleAr}) خلال الفترة من ${fromAr} إلى ${toAr} (${tenure.labelAr}).${salaryAr}\n\nسبب انتهاء الخدمة: ${getExitReasonMeta(record.exitReason).ar}.\nوقد أُصدر هذا التعريف بناءً على طلب ${p.empAr} لتقديمه للجهات المختصة.`;
        return {
            subjectEn: 'FORMER EMPLOYMENT VERIFICATION LETTER',
            subjectAr: 'خطاب تعريف بالعمل السابق',
            addresseeEn: 'To Whom It May Concern,',
            addresseeAr: 'إلى من يهمه الأمر،،،',
            bodyEn: en,
            bodyAr: ar,
        };
    }

    void lang;
    return {
        subjectEn: type === 'clearance' ? 'DEPARTMENT CLEARANCE & END OF SERVICE' : 'ARCHIVED EMPLOYEE DOSSIER',
        subjectAr: type === 'clearance' ? 'نموذج إخلاء طرف وإنهاء خدمة' : 'ملف الموظف السابق المؤرشف',
        addresseeEn: '',
        addresseeAr: '',
        bodyEn: '',
        bodyAr: '',
    };
};

const CLEARANCE_ITEMS = [
    { ar: 'تسليم بطاقة العمل والباج الأمني', en: 'Hospital ID Badge & Access Card' },
    { ar: 'تسليم مفاتيح الغرف والخزائن', en: 'Room / Locker / Cabinet Keys' },
    { ar: 'تسليم العهد الطبية والأجهزة المحمولة / Dosimeter (TLD)', en: 'Assigned Devices / Custody / TLD Badge' },
    { ar: 'إيقاف حساب النظام والبريد و PACS / RIS', en: 'System, Email & PACS / RIS Access Deactivation' },
    { ar: 'إخلاء مسؤولية الملفات والتقارير والتسليمات المعلقة', en: 'Handover of Pending Tasks & Reports' },
    { ar: 'تسليم الزي الرسمي والمستلزمات المستردة', en: 'Uniform & Returnable Items' },
    { ar: 'مراجعة إدارة الموارد البشرية والمالية', en: 'HR & Finance Final Settlement Clearance' },
];

export const AlumniLetterModal: React.FC<AlumniLetterModalProps> = ({
    isOpen,
    onClose,
    record,
    initialType = 'recommendation',
    issuedByName,
    onLogIssuedLetter,
    isAr,
    dir,
}) => {
    const [letterType, setLetterType] = useState<AlumniLetterType>(initialType);
    const [lang, setLang] = useState<AlumniLetterLang>('en');
    const [designStyle, setDesignStyle] = useState<'executive_pdf' | 'hospital_full'>(
        initialType === 'recommendation' ? 'executive_pdf' : 'hospital_full'
    );
    const [refNo, setRefNo] = useState('');
    const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
    const [subjectEn, setSubjectEn] = useState('');
    const [subjectAr, setSubjectAr] = useState('');
    const [addresseeEn, setAddresseeEn] = useState('');
    const [addresseeAr, setAddresseeAr] = useState('');
    const [bodyEn, setBodyEn] = useState('');
    const [bodyAr, setBodyAr] = useState('');
    const [showLetterheadSettings, setShowLetterheadSettings] = useState(false);
    const [clearanceChecks, setClearanceChecks] = useState<Record<number, boolean>>({});
    const [savedToast, setSavedToast] = useState(false);

    const [letterhead, setLetterhead] = useState<AlumniLetterheadConfig>(() => {
        try {
            const raw = localStorage.getItem(STORAGE_LETTERHEAD_KEY);
            if (raw) return { ...DEFAULT_LETTERHEAD_CONFIG, ...JSON.parse(raw) };
        } catch {}
        return DEFAULT_LETTERHEAD_CONFIG;
    });

    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_LETTERHEAD_KEY, JSON.stringify(letterhead));
        } catch {}
    }, [letterhead]);

    // Sync template defaults when opened or type changes
    useEffect(() => {
        if (!isOpen || !record) return;
        setLetterType(initialType);
        setDesignStyle(initialType === 'recommendation' ? 'executive_pdf' : 'hospital_full');
    }, [isOpen, record?.id, initialType]);

    useEffect(() => {
        if (!isOpen || !record) return;
        const tpl = generateDefaultBody(record, letterType, lang);
        setSubjectEn(tpl.subjectEn);
        setSubjectAr(tpl.subjectAr);
        setAddresseeEn(tpl.addresseeEn);
        setAddresseeAr(tpl.addresseeAr);
        setBodyEn(tpl.bodyEn);
        setBodyAr(tpl.bodyAr);
        setRefNo(generateLetterRefNo(letterType));
        setIssueDate(new Date().toISOString().slice(0, 10));
        setSavedToast(false);
        if (letterType === 'recommendation') setDesignStyle('executive_pdf');
        else if (letterType === 'appreciation' || letterType === 'clearance' || letterType === 'profile') setDesignStyle('hospital_full');
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, record?.id, letterType]);

    const tenure = useMemo(() => calculateTenure(record?.hireDate, record?.exitDate), [record?.hireDate, record?.exitDate]);

    if (!isOpen || !record) return null;

    const handleImageUpload = (file: File, target: 'signatory1SignatureUrl' | 'signatory2SignatureUrl' | 'stampUrl') => {
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') {
                setLetterhead(prev => ({ ...prev, [target]: reader.result as string }));
            }
        };
        reader.readAsDataURL(file);
    };

    const handleSaveLog = async () => {
        const log: IssuedLetterLog = {
            id: `ltr_${Date.now()}`,
            type: letterType,
            lang,
            refNo,
            issueDate,
            addressee: (lang === 'ar' ? addresseeAr : addresseeEn) || undefined,
            issuedBy: issuedByName || undefined,
        };
        await onLogIssuedLetter(record.id, log);
        setSavedToast(true);
        setTimeout(() => setSavedToast(false), 2500);
    };

    const handlePrint = async () => {
        await handleSaveLog();
        setTimeout(() => window.print(), 120);
    };

    const showEn = lang === 'en' || lang === 'both';
    const showAr = lang === 'ar' || lang === 'both';

    return (
        <div
            className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block"
            dir={dir}
        >
            {/* Dedicated print stylesheet isolating ONLY the A4 document */}
            <style>{`
                @media print {
                    body * { visibility: hidden !important; }
                    #alumni-printable-sheet, #alumni-printable-sheet * { visibility: visible !important; }
                    #alumni-printable-sheet {
                        position: fixed !important;
                        inset: 0 !important;
                        width: 100% !important;
                        max-width: 100% !important;
                        margin: 0 !important;
                        padding: 14mm 15mm !important;
                        box-shadow: none !important;
                        border: none !important;
                        background: #ffffff !important;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    @page { size: A4; margin: 0; }
                }
            `}</style>

            <div className="bg-slate-100 rounded-2xl border border-slate-300 shadow-2xl w-full max-w-[1320px] max-h-[95vh] flex flex-col overflow-hidden print:max-h-none print:border-0 print:shadow-none print:bg-white">
                {/* Modal Top Bar */}
                <div className="px-4 sm:px-5 py-3 bg-gradient-to-l from-slate-900 to-indigo-950 text-white flex flex-wrap items-center justify-between gap-2 shrink-0 print:hidden">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                            <i className="fas fa-print text-teal-300"></i>
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-sm sm:text-base font-black truncate">
                                {isAr ? 'استوديو الشهادات والخطابات الرسمية' : 'Official Certificates & Letters Studio'} — {record.fullNameEn || record.fullNameAr}
                            </h3>
                            <p className="text-[11px] text-white/75 truncate">
                                {isAr ? 'يمكنك تعديل النص أو الترويسة أو التوقيع قبل الطباعة مباشرةً.' : 'Edit text, letterhead, or signatures live before printing.'}
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={() => setShowLetterheadSettings(s => !s)}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                                showLetterheadSettings ? 'bg-white text-slate-900 border-white' : 'bg-white/10 hover:bg-white/20 text-white border-white/20'
                            }`}
                        >
                            <i className="fas fa-stamp me-1"></i>
                            {isAr ? 'الترويسة والختم' : 'Letterhead'}
                        </button>
                        <button
                            type="button"
                            onClick={handleSaveLog}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                        >
                            <i className="fas fa-bookmark"></i>
                            <span>{savedToast ? (isAr ? 'تم الحفظ!' : 'Saved!') : (isAr ? 'تسجيل بالسجل' : 'Log Copy')}</span>
                        </button>
                        <button
                            type="button"
                            onClick={handlePrint}
                            className="px-4 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-950 text-[11px] font-black cursor-pointer inline-flex items-center gap-1.5"
                        >
                            <i className="fas fa-print"></i>
                            <span>{isAr ? 'طباعة / PDF' : 'Print / PDF'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                        >
                            <i className="fas fa-times"></i>
                        </button>
                    </div>
                </div>

                {/* Split Layout: Editor Left / Live A4 Preview Right */}
                <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 print:block">
                    {/* Controls Sidebar */}
                    <div className="lg:col-span-4 bg-white border-e border-slate-200 p-4 space-y-4 overflow-y-auto print:hidden">
                        {/* Template Picker */}
                        <div className="space-y-1.5">
                            <label className="text-[11px] font-black text-slate-700 uppercase">
                                {isAr ? 'نوع المستند' : 'Document Type'}
                            </label>
                            <div className="grid grid-cols-2 gap-1.5">
                                {LETTER_TYPE_META.map(item => (
                                    <button
                                        key={item.key}
                                        type="button"
                                        onClick={() => setLetterType(item.key)}
                                        className={`p-2 rounded-xl border text-start text-[11px] font-bold flex items-center gap-2 cursor-pointer transition-colors ${
                                            letterType === item.key
                                                ? 'bg-indigo-600 text-white border-indigo-600'
                                                : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                                        }`}
                                    >
                                        <i className={`fas ${item.icon} shrink-0`}></i>
                                        <span className="truncate">{isAr ? item.ar : item.en}</span>
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Language Selector */}
                        <div className="space-y-1.5">
                            <label className="text-[11px] font-black text-slate-700 uppercase">
                                {isAr ? 'لغة المستند' : 'Document Language'}
                            </label>
                            <div className="grid grid-cols-3 gap-1.5">
                                {[
                                    { id: 'en' as const, label: 'English' },
                                    { id: 'ar' as const, label: 'العربية' },
                                    { id: 'both' as const, label: isAr ? 'ثنائي اللغة' : 'Bilingual' },
                                ].map(opt => (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => setLang(opt.id)}
                                        className={`py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                                            lang === opt.id
                                                ? 'bg-slate-900 text-white border-slate-900'
                                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Layout Design Switcher for Letters */}
                        {(letterType === 'recommendation' || letterType === 'experience' || letterType === 'verification') && (
                            <div className="space-y-1.5">
                                <label className="text-[11px] font-black text-slate-700 uppercase">
                                    {isAr ? 'تصميم الخطاب' : 'Letter Design'}
                                </label>
                                <div className="grid grid-cols-2 gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => setDesignStyle('executive_pdf')}
                                        className={`py-1.5 px-2 rounded-lg border text-[10.5px] font-bold cursor-pointer ${
                                            designStyle === 'executive_pdf'
                                                ? 'bg-[#0f4c5c] text-white border-[#0f4c5c]'
                                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                                        }`}
                                    >
                                        {isAr ? 'تنفيذي بسيط (مثل النموذج)' : 'Executive Minimal'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setDesignStyle('hospital_full')}
                                        className={`py-1.5 px-2 rounded-lg border text-[10.5px] font-bold cursor-pointer ${
                                            designStyle === 'hospital_full'
                                                ? 'bg-indigo-700 text-white border-indigo-700'
                                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                                        }`}
                                    >
                                        {isAr ? 'ترويسة المستشفى بالشعارات' : 'Full Hospital Header'}
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Ref & Date */}
                        <div className="grid grid-cols-2 gap-2">
                            <label className="space-y-1 text-[11px] font-bold text-slate-700">
                                <span>{isAr ? 'الرقم المرجعي' : 'Ref No.'}</span>
                                <input
                                    type="text"
                                    value={refNo}
                                    onChange={e => setRefNo(e.target.value)}
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono text-[11px]"
                                />
                            </label>
                            <label className="space-y-1 text-[11px] font-bold text-slate-700">
                                <span>{isAr ? 'تاريخ الإصدار' : 'Issue Date'}</span>
                                <input
                                    type="date"
                                    value={issueDate}
                                    onChange={e => setIssueDate(e.target.value)}
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono text-[11px]"
                                />
                            </label>
                        </div>

                        {/* Letterhead Customization Panel */}
                        {showLetterheadSettings && (
                            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
                                <div className="text-[11px] font-black text-slate-900">
                                    {isAr ? 'إعدادات الترويسة والتوقيعات (محفوظة تلقائياً)' : 'Letterhead & Signatures (Auto-saved)'}
                                </div>
                                <div className="grid grid-cols-1 gap-2">
                                    <input
                                        type="text"
                                        placeholder="Hospital Name (EN)"
                                        value={letterhead.hospitalNameEn}
                                        onChange={e => setLetterhead(p => ({ ...p, hospitalNameEn: e.target.value }))}
                                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px] font-bold"
                                    />
                                    <input
                                        type="text"
                                        placeholder="اسم المستشفى (عربي)"
                                        value={letterhead.hospitalNameAr}
                                        onChange={e => setLetterhead(p => ({ ...p, hospitalNameAr: e.target.value }))}
                                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px] font-bold"
                                    />
                                    <input
                                        type="text"
                                        placeholder="Department (EN)"
                                        value={letterhead.departmentEn}
                                        onChange={e => setLetterhead(p => ({ ...p, departmentEn: e.target.value }))}
                                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px]"
                                    />
                                    <input
                                        type="text"
                                        placeholder="القسم (عربي)"
                                        value={letterhead.departmentAr}
                                        onChange={e => setLetterhead(p => ({ ...p, departmentAr: e.target.value }))}
                                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px]"
                                    />
                                    <div className="grid grid-cols-2 gap-1.5 text-[10px] font-bold text-slate-700 pt-1">
                                        <label className="flex items-center gap-1.5 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={letterhead.showHospitalLogo}
                                                onChange={e => setLetterhead(p => ({ ...p, showHospitalLogo: e.target.checked }))}
                                            />
                                            <span>{isAr ? 'شعار المستشفى' : 'Hospital Logo'}</span>
                                        </label>
                                        <label className="flex items-center gap-1.5 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={letterhead.showCbahiLogo}
                                                onChange={e => setLetterhead(p => ({ ...p, showCbahiLogo: e.target.checked }))}
                                            />
                                            <span>{isAr ? 'شعار سباهي' : 'CBAHI Logo'}</span>
                                        </label>
                                    </div>
                                    <div className="pt-2 border-t border-slate-200 space-y-1.5">
                                        <input
                                            type="text"
                                            placeholder={isAr ? 'اسم الموقّع الأول' : 'Signatory 1 Name'}
                                            value={letterhead.signatory1Name}
                                            onChange={e => setLetterhead(p => ({ ...p, signatory1Name: e.target.value }))}
                                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px]"
                                        />
                                        <input
                                            type="text"
                                            placeholder={isAr ? 'المسمى الوظيفي (EN)' : 'Signatory 1 Title (EN)'}
                                            value={letterhead.signatory1TitleEn}
                                            onChange={e => setLetterhead(p => ({ ...p, signatory1TitleEn: e.target.value }))}
                                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px]"
                                        />
                                        <label className="inline-flex items-center gap-2 text-[10px] font-bold text-indigo-700 cursor-pointer">
                                            <i className="fas fa-signature"></i>
                                            <span>{isAr ? 'رفع صورة توقيع 1' : 'Upload Sig 1'}</span>
                                            <input type="file" accept="image/*" className="hidden" onChange={e => e.target.files?.[0] && handleImageUpload(e.target.files[0], 'signatory1SignatureUrl')} />
                                        </label>
                                    </div>
                                    <div className="pt-2 border-t border-slate-200 space-y-1.5">
                                        <label className="flex items-center gap-1.5 text-[10px] font-bold text-slate-700 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={letterhead.signatory2Enabled}
                                                onChange={e => setLetterhead(p => ({ ...p, signatory2Enabled: e.target.checked }))}
                                            />
                                            <span>{isAr ? 'إظهار التوقيع الثاني' : 'Show 2nd Signatory'}</span>
                                        </label>
                                        {letterhead.signatory2Enabled && (
                                            <>
                                                <input
                                                    type="text"
                                                    placeholder={isAr ? 'اسم الموقّع الثاني' : 'Signatory 2 Name'}
                                                    value={letterhead.signatory2Name}
                                                    onChange={e => setLetterhead(p => ({ ...p, signatory2Name: e.target.value }))}
                                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px]"
                                                />
                                                <input
                                                    type="text"
                                                    placeholder={isAr ? 'المسمى الوظيفي (EN)' : 'Signatory 2 Title (EN)'}
                                                    value={letterhead.signatory2TitleEn}
                                                    onChange={e => setLetterhead(p => ({ ...p, signatory2TitleEn: e.target.value }))}
                                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px]"
                                                />
                                                <label className="inline-flex items-center gap-2 text-[10px] font-bold text-indigo-700 cursor-pointer">
                                                    <i className="fas fa-signature"></i>
                                                    <span>{isAr ? 'رفع صورة توقيع 2' : 'Upload Sig 2'}</span>
                                                    <input type="file" accept="image/*" className="hidden" onChange={e => e.target.files?.[0] && handleImageUpload(e.target.files[0], 'signatory2SignatureUrl')} />
                                                </label>
                                            </>
                                        )}
                                    </div>
                                    <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
                                        <label className="inline-flex items-center gap-2 text-[10px] font-bold text-indigo-700 cursor-pointer">
                                            <i className="fas fa-stamp"></i>
                                            <span>{isAr ? 'رفع صورة الختم الرسمي' : 'Upload Official Stamp'}</span>
                                            <input type="file" accept="image/*" className="hidden" onChange={e => e.target.files?.[0] && handleImageUpload(e.target.files[0], 'stampUrl')} />
                                        </label>
                                        {letterhead.stampUrl && (
                                            <button
                                                type="button"
                                                onClick={() => setLetterhead(p => ({ ...p, stampUrl: undefined }))}
                                                className="text-[10px] font-bold text-rose-600 cursor-pointer"
                                            >
                                                {isAr ? 'حذف' : 'Clear'}
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Editable Text Fields for Letter/Certificate Types */}
                        {letterType !== 'clearance' && letterType !== 'profile' && (
                            <div className="space-y-3 pt-2 border-t border-slate-100">
                                {showEn && (
                                    <div className="space-y-1.5" dir="ltr">
                                        <div className="text-[10px] font-black text-indigo-700 uppercase">English Text (Editable)</div>
                                        <input
                                            type="text"
                                            value={subjectEn}
                                            onChange={e => setSubjectEn(e.target.value)}
                                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold"
                                            placeholder="Subject"
                                        />
                                        {letterType !== 'appreciation' && (
                                            <input
                                                type="text"
                                                value={addresseeEn}
                                                onChange={e => setAddresseeEn(e.target.value)}
                                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                                                placeholder="To Whom It May Concern,"
                                            />
                                        )}
                                        <textarea
                                            rows={8}
                                            value={bodyEn}
                                            onChange={e => setBodyEn(e.target.value)}
                                            className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs leading-relaxed"
                                        />
                                    </div>
                                )}

                                {showAr && (
                                    <div className="space-y-1.5" dir="rtl">
                                        <div className="text-[10px] font-black text-teal-700">النص العربي (قابل للتعديل)</div>
                                        <input
                                            type="text"
                                            value={subjectAr}
                                            onChange={e => setSubjectAr(e.target.value)}
                                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold"
                                            placeholder="عنوان الخطاب"
                                        />
                                        {letterType !== 'appreciation' && (
                                            <input
                                                type="text"
                                                value={addresseeAr}
                                                onChange={e => setAddresseeAr(e.target.value)}
                                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                                                placeholder="إلى من يهمه الأمر"
                                            />
                                        )}
                                        <textarea
                                            rows={8}
                                            value={bodyAr}
                                            onChange={e => setBodyAr(e.target.value)}
                                            className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs leading-relaxed"
                                        />
                                    </div>
                                )}
                            </div>
                        )}

                        {letterType === 'clearance' && (
                            <div className="space-y-1.5 pt-2 border-t border-slate-100">
                                <div className="text-[11px] font-black text-slate-800">
                                    {isAr ? 'بنود إخلاء الطرف (يمكنك تأشير المكتمل)' : 'Clearance Checklist'}
                                </div>
                                {CLEARANCE_ITEMS.map((it, idx) => (
                                    <label key={idx} className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={Boolean(clearanceChecks[idx])}
                                            onChange={e => setClearanceChecks(prev => ({ ...prev, [idx]: e.target.checked }))}
                                            className="mt-0.5 rounded border-slate-300 text-emerald-600"
                                        />
                                        <span>{isAr ? it.ar : it.en}</span>
                                    </label>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Live A4 Preview Area */}
                    <div className="lg:col-span-8 p-4 sm:p-6 flex justify-center bg-slate-200/80 overflow-y-auto print:bg-white print:p-0">
                        <div
                            id="alumni-printable-sheet"
                            className={`bg-white w-full max-w-[794px] min-h-[1040px] shadow-xl rounded-sm flex flex-col justify-between text-slate-900 font-serif relative ${
                                letterType === 'appreciation'
                                    ? 'p-8 sm:p-11 border-[10px] border-double border-amber-700/80'
                                    : designStyle === 'executive_pdf'
                                    ? 'px-10 sm:px-14 py-12 sm:py-16 border border-slate-200'
                                    : 'p-8 sm:p-11 border border-slate-300'
                            }`}
                            dir={lang === 'ar' ? 'rtl' : 'ltr'}
                        >
                            {/* Top Letterhead */}
                            <div>
                                {designStyle === 'executive_pdf' && (letterType === 'recommendation' || letterType === 'experience' || letterType === 'verification') ? (
                                    <div className="mb-8" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
                                        <div className="text-[13px] font-bold tracking-[0.06em] uppercase text-[#0f4c5c] mb-3.5 font-sans">
                                            {lang === 'ar'
                                                ? `التاريخ: ${formatDateLong(issueDate, 'ar')}`
                                                : `DATE: ${formatDateLong(issueDate, 'en').toUpperCase()}`}
                                        </div>
                                        <div className="w-full h-[2.5px] bg-[#0f4c5c]"></div>
                                    </div>
                                ) : (
                                    <>
                                        {letterType !== 'appreciation' && (
                                            <div className="h-1.5 w-full bg-gradient-to-r from-indigo-900 via-sky-800 to-teal-700 mb-5 rounded-full"></div>
                                        )}

                                        <div className="flex items-center justify-between gap-4 border-b-2 border-slate-800 pb-4 mb-6" dir="ltr">
                                            <div className="flex items-center gap-3">
                                                {letterhead.showHospitalLogo && (
                                                    <img src="/logo.png" alt="Logo" className="w-16 h-16 object-contain" />
                                                )}
                                                <div>
                                                    <div className="text-lg font-black text-indigo-950 tracking-tight leading-tight">
                                                        {letterhead.hospitalNameEn}
                                                    </div>
                                                    <div className="text-[10px] font-bold text-slate-600 tracking-widest uppercase">
                                                        {letterhead.districtEn}
                                                    </div>
                                                    <div className="text-[11px] font-bold text-sky-900 mt-0.5">
                                                        {letterhead.departmentEn}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-3 text-right" dir="rtl">
                                                <div>
                                                    <div className="text-lg font-black text-indigo-950 leading-tight">
                                                        {letterhead.hospitalNameAr}
                                                    </div>
                                                    <div className="text-[11px] font-bold text-slate-600">
                                                        {letterhead.districtAr}
                                                    </div>
                                                    <div className="text-[11px] font-bold text-sky-900 mt-0.5">
                                                        {letterhead.departmentAr}
                                                    </div>
                                                </div>
                                                {letterhead.showCbahiLogo && (
                                                    <img src="/cbahi.png" alt="CBAHI" className="w-14 h-14 object-contain" />
                                                )}
                                            </div>
                                        </div>

                                        {/* Ref & Date Meta Row */}
                                        <div className="flex items-center justify-between text-[11px] font-sans font-bold text-slate-600 mb-6 px-1" dir="ltr">
                                            <div>
                                                Ref No.: <span className="font-mono text-slate-900">{refNo}</span>
                                            </div>
                                            <div>
                                                Date: <span className="font-mono text-slate-900">{formatDateLong(issueDate, 'en')}</span>
                                            </div>
                                        </div>
                                    </>
                                )}

                                {/* ====== APPRECIATION CERTIFICATE LAYOUT ====== */}
                                {letterType === 'appreciation' && (
                                    <div className="text-center py-6 space-y-6">
                                        <div className="space-y-1.5">
                                            {showEn && (
                                                <h2 className="text-3xl font-black tracking-wider text-amber-800 uppercase">
                                                    {subjectEn || 'CERTIFICATE OF APPRECIATION'}
                                                </h2>
                                            )}
                                            {showAr && (
                                                <h2 className="text-2xl font-black text-slate-900" dir="rtl">
                                                    {subjectAr || 'شهادة شكر وتقدير'}
                                                </h2>
                                            )}
                                            <div className="w-32 h-1 bg-amber-600 mx-auto rounded-full mt-2"></div>
                                        </div>

                                        <div className="space-y-1">
                                            <div className="text-xs font-sans uppercase tracking-[0.25em] text-slate-500">
                                                {lang === 'ar' ? 'تُمنح بكل فخر وتقدير إلى' : 'PROUDLY PRESENTED TO'}
                                            </div>
                                            <div className="text-3xl sm:text-4xl font-black text-indigo-950 border-b-2 border-amber-500/60 inline-block px-8 pb-2 pt-1">
                                                {lang === 'ar' ? record.fullNameAr || record.fullNameEn : record.fullNameEn || record.fullNameAr}
                                            </div>
                                            <div className="text-sm font-bold text-slate-600 pt-1">
                                                {lang === 'ar' ? record.jobTitleAr || record.jobTitleEn : record.jobTitleEn || record.jobTitleAr}
                                            </div>
                                        </div>

                                        <div className="max-w-2xl mx-auto space-y-4 text-[14px] leading-8 text-slate-800">
                                            {showEn && <p className="whitespace-pre-line" dir="ltr">{bodyEn}</p>}
                                            {showAr && <p className="whitespace-pre-line font-sans" dir="rtl">{bodyAr}</p>}
                                        </div>
                                    </div>
                                )}

                                {/* ====== STANDARD LETTER / EXPERIENCE / VERIFICATION ====== */}
                                {(letterType === 'recommendation' || letterType === 'experience' || letterType === 'verification') && (
                                    <div className={designStyle === 'executive_pdf' ? 'space-y-6' : 'space-y-5'}>
                                        {designStyle === 'executive_pdf' ? (
                                            <>
                                                {/* Executive PDF Addressee + Accent-bar Subject Box */}
                                                {showEn && addresseeEn && (
                                                    <p className="font-bold text-[15px] text-slate-950" dir="ltr">
                                                        {addresseeEn}
                                                    </p>
                                                )}
                                                {lang === 'ar' && addresseeAr && (
                                                    <p className="font-bold text-[15px] text-slate-950 font-sans" dir="rtl">
                                                        {addresseeAr}
                                                    </p>
                                                )}

                                                <div
                                                    className={`bg-[#f4f7f8] py-3 px-4 ${
                                                        lang === 'ar' ? 'border-r-4 border-[#0f4c5c]' : 'border-l-4 border-[#0f4c5c]'
                                                    }`}
                                                >
                                                    {showEn && (
                                                        <h2 className="text-[14.5px] font-black text-slate-950 font-sans" dir="ltr">
                                                            {subjectEn}
                                                        </h2>
                                                    )}
                                                    {showAr && (
                                                        <h2 className="text-[14.5px] font-black text-slate-950 font-sans mt-0.5" dir="rtl">
                                                            {subjectAr}
                                                        </h2>
                                                    )}
                                                </div>
                                            </>
                                        ) : (
                                            /* Classic Full-Header Title Banner */
                                            <div className="text-center py-2.5 bg-slate-50 border-y border-slate-300">
                                                {showEn && (
                                                    <h2 className="text-lg font-black tracking-widest text-indigo-950 uppercase" dir="ltr">
                                                        {subjectEn}
                                                    </h2>
                                                )}
                                                {showAr && (
                                                    <h2 className="text-lg font-black text-indigo-950 font-sans mt-0.5" dir="rtl">
                                                        {subjectAr}
                                                    </h2>
                                                )}
                                            </div>
                                        )}

                                        {/* Quick Details Box for Experience & Verification */}
                                        {(letterType === 'experience' || letterType === 'verification') && (
                                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-sans border border-slate-300 rounded-md p-3 bg-slate-50/60" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
                                                <div>
                                                    <div className="text-slate-500 font-bold">{lang === 'ar' ? 'الاسم' : 'Name'}</div>
                                                    <div className="font-black text-slate-900">{lang === 'ar' ? record.fullNameAr || record.fullNameEn : record.fullNameEn || record.fullNameAr}</div>
                                                </div>
                                                <div>
                                                    <div className="text-slate-500 font-bold">{lang === 'ar' ? 'المسمى' : 'Title'}</div>
                                                    <div className="font-bold text-slate-800">{lang === 'ar' ? record.jobTitleAr || record.jobTitleEn : record.jobTitleEn || record.jobTitleAr}</div>
                                                </div>
                                                <div>
                                                    <div className="text-slate-500 font-bold">{lang === 'ar' ? 'فترة العمل' : 'Period'}</div>
                                                    <div className="font-mono font-bold text-slate-800 text-[10px]">{record.hireDate} → {record.exitDate}</div>
                                                </div>
                                                <div>
                                                    <div className="text-slate-500 font-bold">{lang === 'ar' ? 'مدة الخدمة' : 'Tenure'}</div>
                                                    <div className="font-bold text-indigo-900">{lang === 'ar' ? tenure.labelAr : tenure.labelEn}</div>
                                                </div>
                                            </div>
                                        )}

                                        {/* Body EN */}
                                        {showEn && (
                                            <div className="space-y-4 text-[14.5px] leading-[1.9] text-slate-900 text-left" dir="ltr">
                                                {designStyle !== 'executive_pdf' && addresseeEn && <p className="font-bold text-slate-950">{addresseeEn}</p>}
                                                {bodyEn.split(/\n\s*\n/).map((para, idx) => (
                                                    <p key={idx} className="whitespace-pre-line">
                                                        {renderFormattedText(para)}
                                                    </p>
                                                ))}
                                            </div>
                                        )}

                                        {lang === 'both' && <hr className="border-dashed border-slate-300 my-4" />}

                                        {/* Body AR */}
                                        {showAr && (
                                            <div className="space-y-4 text-[14px] leading-[2.05] text-slate-900 text-right font-sans" dir="rtl">
                                                {designStyle !== 'executive_pdf' && addresseeAr && <p className="font-bold text-slate-950">{addresseeAr}</p>}
                                                {lang === 'both' && addresseeAr && designStyle === 'executive_pdf' && <p className="font-bold text-slate-950">{addresseeAr}</p>}
                                                {bodyAr.split(/\n\s*\n/).map((para, idx) => (
                                                    <p key={idx} className="whitespace-pre-line">
                                                        {renderFormattedText(para)}
                                                    </p>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* ====== CLEARANCE & END OF SERVICE FORM ====== */}
                                {letterType === 'clearance' && (
                                    <div className="space-y-5 font-sans" dir="rtl">
                                        <div className="text-center py-2.5 bg-slate-50 border-y border-slate-300">
                                            <h2 className="text-lg font-black text-indigo-950">نموذج إخلاء طرف وإنهاء خدمة</h2>
                                            <div className="text-xs font-bold text-slate-500 tracking-wider uppercase">DEPARTMENT CLEARANCE & END OF SERVICE FORM</div>
                                        </div>

                                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs border border-slate-300 rounded-md p-3.5 bg-slate-50/60">
                                            <div><span className="text-slate-500 font-bold">الاسم: </span><span className="font-black">{record.fullNameAr || record.fullNameEn}</span></div>
                                            <div><span className="text-slate-500 font-bold">الرقم الوظيفي: </span><span className="font-mono font-bold">{record.employeeId || '—'}</span></div>
                                            <div><span className="text-slate-500 font-bold">رقم الهوية: </span><span className="font-mono font-bold">{record.nationalId || '—'}</span></div>
                                            <div><span className="text-slate-500 font-bold">المسمى: </span><span className="font-bold">{record.jobTitleAr || record.jobTitleEn}</span></div>
                                            <div><span className="text-slate-500 font-bold">تاريخ المباشرة: </span><span className="font-mono font-bold">{record.hireDate || '—'}</span></div>
                                            <div><span className="text-slate-500 font-bold">آخر يوم عمل: </span><span className="font-mono font-bold">{record.exitDate || '—'}</span></div>
                                            <div><span className="text-slate-500 font-bold">مدة الخدمة: </span><span className="font-bold">{tenure.labelAr}</span></div>
                                            <div><span className="text-slate-500 font-bold">السبب: </span><span className="font-bold">{getExitReasonMeta(record.exitReason).ar}</span></div>
                                        </div>

                                        <table className="w-full text-xs border-collapse border border-slate-400">
                                            <thead>
                                                <tr className="bg-slate-100">
                                                    <th className="border border-slate-400 px-2.5 py-2 text-center w-10">#</th>
                                                    <th className="border border-slate-400 px-3 py-2 text-start">بند إخلاء الطرف</th>
                                                    <th className="border border-slate-400 px-2.5 py-2 text-center w-24">الحالة</th>
                                                    <th className="border border-slate-400 px-3 py-2 text-center w-40">التوقيع / ملاحظة</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {CLEARANCE_ITEMS.map((item, idx) => (
                                                    <tr key={idx}>
                                                        <td className="border border-slate-400 px-2 py-2.5 text-center font-mono">{idx + 1}</td>
                                                        <td className="border border-slate-400 px-3 py-2.5">
                                                            <div className="font-bold text-slate-900">{item.ar}</div>
                                                            <div className="text-[10px] text-slate-500">{item.en}</div>
                                                        </td>
                                                        <td className="border border-slate-400 px-2 py-2.5 text-center font-bold">
                                                            {clearanceChecks[idx] ? '✓ مكتمل' : '☐'}
                                                        </td>
                                                        <td className="border border-slate-400 px-3 py-2.5"></td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}

                                {/* ====== ARCHIVED DOSSIER PROFILE ====== */}
                                {letterType === 'profile' && (
                                    <div className="space-y-4 font-sans text-xs" dir="rtl">
                                        <div className="text-center py-2.5 bg-slate-50 border-y border-slate-300">
                                            <h2 className="text-lg font-black text-indigo-950">ملف موظف سابق (أرشيف مستقل)</h2>
                                            <div className="text-[11px] font-bold text-slate-500">ARCHIVED FORMER EMPLOYEE RECORD</div>
                                        </div>

                                        <div className="grid grid-cols-2 gap-3 border border-slate-300 rounded-md p-4">
                                            <div><span className="text-slate-500 font-bold">الاسم (عربي): </span><span className="font-black">{record.fullNameAr || '—'}</span></div>
                                            <div><span className="text-slate-500 font-bold">الاسم (EN): </span><span className="font-black">{record.fullNameEn || '—'}</span></div>
                                            <div><span className="text-slate-500 font-bold">الرقم الوظيفي: </span><span className="font-mono font-bold">{record.employeeId || '—'}</span></div>
                                            <div><span className="text-slate-500 font-bold">رقم الهوية/الإقامة: </span><span className="font-mono font-bold">{record.nationalId || '—'}</span></div>
                                            <div><span className="text-slate-500 font-bold">التصنيف المهني: </span><span className="font-mono font-bold">{record.licenseNumber || '—'}</span></div>
                                            <div><span className="text-slate-500 font-bold">الجنسية: </span><span className="font-bold">{record.nationality || '—'}</span></div>
                                            <div><span className="text-slate-500 font-bold">المسمى الوظيفي: </span><span className="font-bold">{record.jobTitleAr || record.jobTitleEn}</span></div>
                                            <div><span className="text-slate-500 font-bold">الوحدة / القسم: </span><span className="font-bold">{record.modality || record.departmentAr || record.departmentEn || '—'}</span></div>
                                            <div><span className="text-slate-500 font-bold">تاريخ المباشرة: </span><span className="font-mono font-bold">{record.hireDate || '—'}</span></div>
                                            <div><span className="text-slate-500 font-bold">تاريخ انتهاء العمل: </span><span className="font-mono font-bold">{record.exitDate || '—'}</span></div>
                                            <div><span className="text-slate-500 font-bold">مدة الخدمة: </span><span className="font-bold">{tenure.labelAr}</span></div>
                                            <div><span className="text-slate-500 font-bold">سبب المغادرة: </span><span className="font-bold">{getExitReasonMeta(record.exitReason).ar}</span></div>
                                            <div><span className="text-slate-500 font-bold">الهاتف: </span><span className="font-mono">{record.phone || '—'}</span></div>
                                            <div><span className="text-slate-500 font-bold">البريد الإلكتروني: </span><span className="font-mono">{record.email || '—'}</span></div>
                                        </div>

                                        {record.dutiesText && (
                                            <div className="border border-slate-200 rounded-md p-3">
                                                <div className="font-black text-slate-800 mb-1">المهام والمسؤوليات:</div>
                                                <p className="whitespace-pre-line text-slate-700 leading-relaxed">{record.dutiesText}</p>
                                            </div>
                                        )}
                                        {record.strengthsText && (
                                            <div className="border border-slate-200 rounded-md p-3">
                                                <div className="font-black text-slate-800 mb-1">نقاط التميز والإنجازات:</div>
                                                <p className="whitespace-pre-line text-slate-700 leading-relaxed">{record.strengthsText}</p>
                                            </div>
                                        )}
                                        {record.internalNotes && (
                                            <div className="border border-amber-200 bg-amber-50/50 rounded-md p-3">
                                                <div className="font-black text-amber-900 mb-1">ملاحظات داخلية:</div>
                                                <p className="whitespace-pre-line text-slate-700 leading-relaxed">{record.internalNotes}</p>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Bottom Signatures & Stamp */}
                            {designStyle === 'executive_pdf' && (letterType === 'recommendation' || letterType === 'experience' || letterType === 'verification') ? (
                                <div className="mt-12 pt-2 space-y-10" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
                                    <div className="flex items-end justify-between gap-6">
                                        <div className="space-y-1 w-72">
                                            <div className="text-[14px] text-slate-900 mb-6">
                                                {lang === 'ar' ? 'مع خالص التحية والتقدير،' : 'Sincerely,'}
                                            </div>
                                            <div className="h-14 flex items-end pb-1">
                                                {letterhead.signatory1SignatureUrl && (
                                                    <img src={letterhead.signatory1SignatureUrl} alt="Signature" className="max-h-14 object-contain" />
                                                )}
                                            </div>
                                            <div className="w-60 border-t-[1.5px] border-slate-800 pt-2 space-y-1">
                                                <div className="text-[16px] font-black text-[#0f4c5c] leading-tight">
                                                    {letterhead.signatory1Name || (lang === 'ar' ? 'د. أمير أحمد' : 'Dr. Amir Ahmed')}
                                                </div>
                                                <div className="text-[12.5px] text-slate-700 leading-snug">
                                                    {lang === 'ar' ? 'مجموعة مستشفيات الجدعاني – الصفا' : 'Al-Jedaani Group of Hospitals – Al-Safa'}
                                                </div>
                                                <div className="text-[12.5px] text-slate-700 leading-snug">
                                                    {lang === 'ar' ? 'جدة، المملكة العربية السعودية' : 'Jeddah, Saudi Arabia'}
                                                </div>
                                            </div>
                                        </div>

                                        {letterhead.stampUrl && (
                                            <div className="w-28 h-24 flex items-center justify-center">
                                                <img src={letterhead.stampUrl} alt="Official Stamp" className="max-h-24 max-w-28 object-contain opacity-90" />
                                            </div>
                                        )}
                                    </div>

                                    <div className="pt-2 border-t border-slate-300 text-[10.5px] font-sans text-slate-500 flex items-center justify-between" dir="ltr">
                                        <span>Page 1 of 1</span>
                                        {refNo && <span className="font-mono">{refNo}</span>}
                                    </div>
                                </div>
                            ) : (
                                <div className="mt-10 pt-4">
                                    <div className="flex items-end justify-between gap-6 px-2" dir="ltr">
                                        {/* Signatory 1 */}
                                        <div className="text-center w-52">
                                            <div className="h-16 flex items-end justify-center pb-1">
                                                {letterhead.signatory1SignatureUrl && (
                                                    <img src={letterhead.signatory1SignatureUrl} alt="Signature 1" className="max-h-14 object-contain" />
                                                )}
                                            </div>
                                            <div className="border-t border-slate-800 pt-1.5">
                                                {letterhead.signatory1Name && (
                                                    <div className="text-xs font-black text-slate-900">{letterhead.signatory1Name}</div>
                                                )}
                                                <div className="text-[10px] font-sans font-bold text-slate-700 uppercase">
                                                    {lang === 'ar' ? letterhead.signatory1TitleAr : letterhead.signatory1TitleEn}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Official Stamp */}
                                        <div className="w-28 h-24 flex items-center justify-center">
                                            {letterhead.stampUrl ? (
                                                <img src={letterhead.stampUrl} alt="Official Stamp" className="max-h-24 max-w-28 object-contain opacity-90" />
                                            ) : (
                                                <div className="w-20 h-20 rounded-full border border-dashed border-slate-300 flex items-center justify-center text-[8px] font-sans font-bold text-slate-300 uppercase text-center leading-tight">
                                                    Official<br />Stamp
                                                </div>
                                            )}
                                        </div>

                                        {/* Signatory 2 */}
                                        {letterhead.signatory2Enabled ? (
                                            <div className="text-center w-52">
                                                <div className="h-16 flex items-end justify-center pb-1">
                                                    {letterhead.signatory2SignatureUrl && (
                                                        <img src={letterhead.signatory2SignatureUrl} alt="Signature 2" className="max-h-14 object-contain" />
                                                    )}
                                                </div>
                                                <div className="border-t border-slate-800 pt-1.5">
                                                    {letterhead.signatory2Name && (
                                                        <div className="text-xs font-black text-slate-900">{letterhead.signatory2Name}</div>
                                                    )}
                                                    <div className="text-[10px] font-sans font-bold text-slate-700 uppercase">
                                                        {lang === 'ar' ? letterhead.signatory2TitleAr : letterhead.signatory2TitleEn}
                                                    </div>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="w-52"></div>
                                        )}
                                    </div>

                                    <div className="mt-6 pt-2 border-t border-slate-300 text-center text-[9.5px] font-sans font-semibold text-slate-500">
                                        {letterhead.contactLine}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AlumniLetterModal;
