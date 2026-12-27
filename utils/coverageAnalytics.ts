import {
    CommonDuty,
    DateException,
    DoctorFridayRow,
    DoctorScheduleRow,
    ExtendedScheduleConfig,
    FridayScheduleRow,
    HolidayScheduleRow,
    ModalityColumn,
    ScheduleColumn,
    User,
    VisualStaff,
} from '../types';
import { enumerateDateRange, findUnavailabilityForDate, getSaudiWorkdaySlot, toMinutes } from './extendedScheduleGenerator';
import { normalizeStaffName } from './staffUtils';

export type StaffCategoryKey =
    | 'tech_pool'
    | 'usg'
    | 'reception'
    | 'doctor'
    | 'nurse'
    | 'worker'
    | 'other';

export type CategoryFilterKey = 'all' | StaffCategoryKey;

export interface CoverageTargets {
    morning: number; // 08:00 - 15:59
    evening: number; // 16:00 - 23:59
    night: number;   // 00:00 - 07:59
    friday: number;  // All hours on Friday
}

export type CategoryTargetsMap = Record<StaffCategoryKey, CoverageTargets>;

export const DEFAULT_CATEGORY_TARGETS: CategoryTargetsMap = {
    tech_pool: { morning: 3, evening: 3, night: 2, friday: 2 },
    usg: { morning: 1, evening: 1, night: 0, friday: 0 },
    reception: { morning: 1, evening: 1, night: 0, friday: 0 },
    doctor: { morning: 2, evening: 1, night: 1, friday: 1 },
    nurse: { morning: 1, evening: 1, night: 0, friday: 0 },
    worker: { morning: 1, evening: 1, night: 0, friday: 0 },
    other: { morning: 0, evening: 0, night: 0, friday: 0 },
};

export interface CategoryMeta {
    key: StaffCategoryKey;
    ar: string;
    en: string;
    shortAr: string;
    shortEn: string;
    color: string;
    softBg: string;
    border: string;
    text: string;
}

export const STAFF_CATEGORIES: CategoryMeta[] = [
    {
        key: 'tech_pool',
        ar: 'الفنيين والأخصائيين',
        en: 'Techs & Specialists',
        shortAr: 'فنيين/أخصائيين',
        shortEn: 'Techs/Spec',
        color: '#0284c7',
        softBg: 'bg-sky-50',
        border: 'border-sky-200',
        text: 'text-sky-800',
    },
    {
        key: 'usg',
        ar: 'مساعدين السونار',
        en: 'USG Assistants',
        shortAr: 'مساعدين سونار',
        shortEn: 'USG Asst',
        color: '#6366f1',
        softBg: 'bg-indigo-50',
        border: 'border-indigo-200',
        text: 'text-indigo-800',
    },
    {
        key: 'reception',
        ar: 'الاستقبال',
        en: 'Reception',
        shortAr: 'الاستقبال',
        shortEn: 'Reception',
        color: '#0d9488',
        softBg: 'bg-teal-50',
        border: 'border-teal-200',
        text: 'text-teal-800',
    },
    {
        key: 'doctor',
        ar: 'الأطباء',
        en: 'Doctors',
        shortAr: 'الأطباء',
        shortEn: 'Doctors',
        color: '#e11d48',
        softBg: 'bg-rose-50',
        border: 'border-rose-200',
        text: 'text-rose-800',
    },
    {
        key: 'nurse',
        ar: 'التمريض',
        en: 'Nurses',
        shortAr: 'التمريض',
        shortEn: 'Nurses',
        color: '#9333ea',
        softBg: 'bg-purple-50',
        border: 'border-purple-200',
        text: 'text-purple-800',
    },
    {
        key: 'worker',
        ar: 'العمال والخدمات',
        en: 'Workers & Support',
        shortAr: 'عمال/خدمات',
        shortEn: 'Workers',
        color: '#d97706',
        softBg: 'bg-amber-50',
        border: 'border-amber-200',
        text: 'text-amber-800',
    },
    {
        key: 'other',
        ar: 'أخرى',
        en: 'Other',
        shortAr: 'أخرى',
        shortEn: 'Other',
        color: '#64748b',
        softBg: 'bg-slate-100',
        border: 'border-slate-200',
        text: 'text-slate-700',
    },
];

export type CoverageSourceType =
    | 'general'
    | 'common'
    | 'extended'
    | 'friday'
    | 'holiday'
    | 'ramadan'
    | 'exception'
    | 'doctor';

export interface ActiveShiftInstance {
    staffKey: string;
    userId?: string;
    name: string;
    category: StaffCategoryKey;
    location: string;
    source: CoverageSourceType;
    shiftLabel: string;
    startMin: number;
    endMin: number;
    isCarryOver?: boolean;
    isShortDay?: boolean;
    isNightUniversal?: boolean;
    note?: string;
}

export interface OffStaffEntry {
    staffKey: string;
    userId?: string;
    name: string;
    category: StaffCategoryKey;
    groupTitle?: string;
    note?: string;
}

export interface HourlyCoveragePoint {
    hour: number;
    hourLabel: string;
    shortLabel: string;
    period: 'night' | 'morning' | 'evening';
    totalCount: number;
    techPoolCount: number;
    usgCount: number;
    receptionCount: number;
    doctorCount: number;
    nurseCount: number;
    workerCount: number;
    otherCount: number;
    generalCount: number;
    extendedCount: number;
    specialCount: number;
    target: number;
    deficit: number;
    status: 'shortage' | 'tight' | 'covered' | 'peak';
    staff: ActiveShiftInstance[];
}

export interface ShortageWindow {
    startHour: number;
    endHour: number;
    label: string;
    minCount: number;
    target: number;
    maxDeficit: number;
    periodLabels: string[];
}

export interface OverlapWindow {
    startHour: number;
    endHour: number;
    label: string;
    maxCount: number;
}

export type DayModeType = 'normal' | 'friday' | 'ramadan' | 'ramadan_friday' | 'holiday' | 'exception';

export type BuiltinModalityKey =
    | 'xray'
    | 'ct'
    | 'mri'
    | 'usg'
    | 'mammo'
    | 'fluoro'
    | 'cath'
    | 'c_arm'
    | 'or_room'
    | 'lithotripsy'
    | 'dexa'
    | 'portable_er'
    | 'dental'
    | 'reception';

export type ModalityKey = BuiltinModalityKey | (string & {});

export interface ModalityMeta {
    key: ModalityKey;
    ar: string;
    en: string;
    shortAr: string;
    shortEn: string;
    color: string;
    icon: string;
}

export const RADIOLOGY_MODALITIES: ModalityMeta[] = [
    { key: 'xray', ar: 'الأشعة العادية', en: 'General X-Ray', shortAr: 'عادية X-Ray', shortEn: 'X-Ray', color: '#0284c7', icon: 'fa-x-ray' },
    { key: 'ct', ar: 'الأشعة المقطعية', en: 'CT Scan', shortAr: 'مقطعية CT', shortEn: 'CT', color: '#7c3aed', icon: 'fa-circle-notch' },
    { key: 'mri', ar: 'الرنين المغناطيسي', en: 'MRI', shortAr: 'رنين MRI', shortEn: 'MRI', color: '#4f46e5', icon: 'fa-magnet' },
    { key: 'usg', ar: 'الموجات فوق الصوتية', en: 'Ultrasound (USG)', shortAr: 'سونار USG', shortEn: 'USG', color: '#0d9488', icon: 'fa-wave-square' },
    { key: 'mammo', ar: 'الماموجرام', en: 'Mammography', shortAr: 'ماموجرام', shortEn: 'Mammo', color: '#db2777', icon: 'fa-ribbon' },
    { key: 'fluoro', ar: 'الفلوروسكوبي / الصبغة', en: 'Fluoroscopy', shortAr: 'فلوروسكوبي', shortEn: 'Fluoro', color: '#ea580c', icon: 'fa-radiation' },
    { key: 'cath', ar: 'القسطرة والتدخلية', en: 'Cath Lab / IR', shortAr: 'قسطرة', shortEn: 'Cath Lab', color: '#dc2626', icon: 'fa-heart-pulse' },
    { key: 'c_arm', ar: 'C-ARM / الذراع القوسي', en: 'C-ARM', shortAr: 'C-ARM', shortEn: 'C-ARM', color: '#9333ea', icon: 'fa-crosshairs' },
    { key: 'or_room', ar: 'العمليات (OR)', en: 'Operating Room (OR)', shortAr: 'العمليات OR', shortEn: 'OR', color: '#be123c', icon: 'fa-procedures' },
    { key: 'lithotripsy', ar: 'تفتيت الحصوات (ESWL)', en: 'Lithotripsy / ESWL', shortAr: 'تفتيت', shortEn: 'ESWL', color: '#0e7490', icon: 'fa-bullseye' },
    { key: 'portable_er', ar: 'الطوارئ والبورتابل', en: 'ER / Portable', shortAr: 'طوارئ/بورتابل', shortEn: 'ER/Port.', color: '#b45309', icon: 'fa-truck-medical' },
    { key: 'dexa', ar: 'هشاشة العظام', en: 'DEXA / BMD', shortAr: 'هشاشة DEXA', shortEn: 'DEXA', color: '#65a30d', icon: 'fa-bone' },
    { key: 'dental', ar: 'البانوراما والأسنان', en: 'Panorama / Dental', shortAr: 'بانوراما', shortEn: 'Dental', color: '#0891b2', icon: 'fa-tooth' },
    { key: 'reception', ar: 'الاستقبال والخدمات', en: 'Reception / Admin', shortAr: 'استقبال', shortEn: 'Reception', color: '#475569', icon: 'fa-concierge-bell' },
];

export const MODALITY_META_MAP: Record<string, ModalityMeta> = RADIOLOGY_MODALITIES.reduce(
    (acc, m) => {
        acc[m.key] = m;
        return acc;
    },
    {} as Record<string, ModalityMeta>
);

export interface CrossCoverageConfig {
    /**
     * Explicit override per `${sourceKey}__to__${targetKey}` pair:
     * true  = explicitly ALLOWED (even if normally standalone)
     * false = explicitly BLOCKED
     * undefined = falls back to default (isolated units blocked, general clinical units allowed)
     */
    pairs: Record<string, boolean>;
}

export const makeCrossCoveragePairKey = (
    sourceKey: ModalityKey | string,
    targetKey: ModalityKey | string
): string => `${sourceKey}__to__${targetKey}`;

// Standalone / isolated departments by default (can be overridden by user in CrossCoverageConfig)
export const isIsolatedUnit = (key?: ModalityKey | string, label?: string): boolean => {
    const k = (key || '').toLowerCase();
    if (k === 'mri' || k === 'ct' || k === 'cath' || k === 'reception') return true;
    const normalized = `${k} ${label || ''}`.toLowerCase().replace(/[_:/-]+/g, ' ');
    return (
        /\b(mri|ct|cath|cathlab|cath lab|cleaner|cleaners|cleaning|housekeeping|janitor|reception|services|service)\b/.test(normalized) ||
        /رنين|مقطع|مقطعي|قسطر|كاثلاب|نظاف|عامل|عمال|استقبال|خدمات|خدمه|خدمة/.test(normalized)
    );
};

export const canCrossCover = (
    sourceKey?: ModalityKey | string,
    targetKey?: ModalityKey | string,
    sourceLabel?: string,
    targetLabel?: string,
    config?: CrossCoverageConfig
): boolean => {
    if (!sourceKey || !targetKey || sourceKey === targetKey) return false;
    const pairKey = makeCrossCoveragePairKey(sourceKey, targetKey);
    if (config?.pairs && Object.prototype.hasOwnProperty.call(config.pairs, pairKey)) {
        return Boolean(config.pairs[pairKey]);
    }
    if (isIsolatedUnit(sourceKey, sourceLabel) || isIsolatedUnit(targetKey, targetLabel)) {
        return false;
    }
    return true;
};

const CUSTOM_UNIT_PALETTE = [
    '#0369a1',
    '#6d28d9',
    '#0f766e',
    '#b45309',
    '#be185d',
    '#1d4ed8',
    '#4338ca',
    '#15803d',
    '#c2410c',
    '#475569',
];

const hashString = (str: string): number => {
    let h = 0;
    for (let i = 0; i < str.length; i++) {
        h = (h * 31 + str.charCodeAt(i)) | 0;
    }
    return Math.abs(h);
};

export const cleanCustomUnitTitle = (raw: string): string => {
    const cleaned = (raw || '')
        .replace(/[\u200e\u200f\u202a-\u202e\ufeff]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    if (!cleaned) return 'وحدة أخرى';
    // Strip trailing pure time block in parens like "Night Shift (11pm-8am)" only when keeping readable name
    return cleaned;
};

export const makeCustomModalityKey = (rawTitle: string): ModalityKey => {
    const norm = normalizeModalityText(rawTitle)
        .replace(/\s+/g, '_')
        .replace(/[^a-z0-9\u0600-\u06ff_]/g, '')
        .slice(0, 48);
    return `custom:${norm || 'unit'}`;
};

const pickCustomUnitIcon = (label: string): string => {
    const low = label.toLowerCase();
    if (/night|ليل|نايت/.test(low)) return 'fa-moon';
    if (/evening|مساء|مسائي/.test(low)) return 'fa-cloud-sun';
    if (/morning|صباح|صباحي/.test(low)) return 'fa-sun';
    if (/broken|مقسم|فترتين|shift|مناوب|ورديه|وردية/.test(low)) return 'fa-clock';
    if (/arm|قوس/.test(low)) return 'fa-crosshairs';
    if (/lab|معمل|مختبر/.test(low)) return 'fa-flask';
    if (/ward|جناح|room|غرفه|غرفة/.test(low)) return 'fa-hospital-user';
    if (/doctor|dr|طبيب|استشاري/.test(low)) return 'fa-user-doctor';
    if (/nurse|تمريض|ممرض/.test(low)) return 'fa-user-nurse';
    return 'fa-stethoscope';
};

export const getModalityMeta = (key: ModalityKey, fallbackLabel?: string): ModalityMeta => {
    if (MODALITY_META_MAP[key]) return MODALITY_META_MAP[key];
    const label = cleanCustomUnitTitle(
        fallbackLabel || key.replace(/^custom:/, '').replace(/_/g, ' ')
    );
    const color = CUSTOM_UNIT_PALETTE[hashString(key) % CUSTOM_UNIT_PALETTE.length];
    const icon = pickCustomUnitIcon(label);
    return {
        key,
        ar: label,
        en: label,
        shortAr: label.length > 18 ? `${label.slice(0, 17)}…` : label,
        shortEn: label.length > 18 ? `${label.slice(0, 17)}…` : label,
        color,
        icon,
    };
};

const normalizeModalityText = (input: string): string =>
    (input || '')
        .toLowerCase()
        .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // strip Arabic diacritics & tatweel
        .replace(/[\u200e\u200f\u202a-\u202e\ufeff]/g, '') // strip bidi marks & BOM
        .replace(/[أإآٱ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي')
        .replace(/\bc\s*\.\s*t\.?(?=\s|$|[^a-z])/g, ' ct ')
        .replace(/\bc\s*\/\s*t(?=\s|$|[^a-z])/g, ' ct ')
        .replace(/\bm\s*\.\s*r\.?\s*i\.?(?=\s|$|[^a-z])/g, ' mri ')
        .replace(/\bu\s*\.\s*s\.?\s*g\.?(?=\s|$|[^a-z])/g, ' usg ')
        .replace(/\bu\s*\/\s*s(?=\s|$|[^a-z])/g, ' usg ')
        .replace(/\be\s*\.\s*r\.?(?=\s|$|[^a-z])/g, ' er ')
        .replace(/\bi\s*\.\s*r\.?(?=\s|$|[^a-z])/g, ' ir ')
        .replace(/\bc\s*\.\s*r\.?(?=\s|$|[^a-z])/g, ' cr ')
        .replace(/[\s_/\\|,;+()[\]&:–—-]+/g, ' ')
        .replace(/\bct(\d+)\b/g, 'ct $1')
        .replace(/\bmri(\d+)\b/g, 'mri $1')
        .replace(/\busg(\d+)\b/g, 'usg $1')
        .replace(/\bc\s+t\b/g, ' ct ')
        .replace(/\s+/g, ' ')
        .trim();

const matchModalitiesInText = (rawText: string): ModalityKey[] => {
    const raw = normalizeModalityText(rawText);
    if (!raw) return [];

    // Reception/Admin roles take precedence (e.g. "CT Reception" / "مكتب المقطعية" / "الاستقبال" is Reception, not scanner tech)
    if (/(^|\s)(reception|receptionist|desk|coord|coordinator|admin|secretary|(ال)?استقبال|(ال)?مكتب|(ال)?منسق|(ال)?اداري|(ال)?سكرتاريه|(ال)?سكرتير)(\s|$)/.test(raw)) {
        return ['reception'];
    }

    const found: ModalityKey[] = [];
    const add = (k: ModalityKey) => {
        if (!found.includes(k)) found.push(k);
    };

    // Dental / CBCT first so "cbct" does not falsely trigger "ct"
    if (/panoram|\bopg\b|\bcbct\b|dental|بانوراما|اسنان/.test(raw)) add('dental');
    const rawNoCbct = raw.replace(/\bcbct\b/g, ' ');

    // CT Scan (catches CT, CT 1, CT1, C.T, C/T, CTSCAN, MSCT, MDCT, CTA, Computed Tomography, CAT Scan, مقطعية/مقطعي/مقطعى)
    if (
        /\bct\b|\bctscan\b|\bmsct\b|\bmdct\b|\bcta\b|cat\s*scan|catscan|computed\s*tomo|tomograph|مقطعي/.test(rawNoCbct)
    ) {
        add('ct');
    }

    // MRI
    if (/\bmri\b|\bmriscan\b|\bmr\b|\bmra\b|magnetic|رنين|مغناطيسي/.test(raw)) add('mri');

    // Ultrasound / USG
    if (/\busg\b|\bus\s*\d\b|\bu\s+s\b|ultrasound|\bsonar\b|\becho\b|doppler|سونار|موجات|ايكو|دوبلر/.test(raw)) {
        add('usg');
    }

    // Mammography
    if (/mammo|مامو|ثدي|breast/.test(raw)) add('mammo');

    // Cath Lab / IR (avoid hijacking "CT Angio" into Cath Lab)
    const rawNoCta = raw.replace(/\bct\s+angio\w*/g, ' ').replace(/\bcta\b/g, ' ');
    if (/cath|intervent|قسطره|تدخليه|\bir\b|\bangi(o|ography)?\b/.test(rawNoCta)) add('cath');

    // Fluoroscopy / Contrast (only match "صبغة/contrast" if NOT already matched as CT/MRI/Cath!)
    const hasContrastMod = found.includes('ct') || found.includes('mri') || found.includes('cath');
    if (
        /fluoro|فلورو|barium|باريوم|\bhsg\b|\bivp\b|\bvcug\b/.test(raw) ||
        (!hasContrastMod && /صبغه|contrast/.test(raw))
    ) {
        add('fluoro');
    }

    // C-ARM (matches C ARM, C-ARM, C.ARM, CARM, سي ارم, الذراع القوسي)
    if (/\bc\s*arm\b|\bcarm\b|سي\s*ارم|ذراع\s*قوسي/.test(raw)) add('c_arm');

    // Operating Room (OR)
    if (/\bor\s*room\b|operating\s*room|\btheatre\b|\btheater\b|\bo\s+r\b|(^|\s)(ال)?عمليات(\s|$)|غرفه\s*عمليات/.test(raw)) {
        add('or_room');
    }

    // Lithotripsy / ESWL
    if (/litho|\beswl\b|تفتيت/.test(raw)) add('lithotripsy');

    // DEXA / BMD
    if (/dexa|\bbmd\b|bone\s*dens|هشاشه|كثافه\s*عظام/.test(raw)) add('dexa');

    // Portable / Mobile / ICU / ER
    if (/portable|mobile|بورتابل|متنقل|\bicu\b|عنايه|\ber\b|emergency|طوارئ|طواري|حوادث/.test(raw)) {
        add('portable_er');
    }

    // General X-Ray / Plain / Routine CR
    if (/x\s*rays?|plain|general\s*rad|\bcr\b|عادي|سيني|اشعه\s*عامه|routine|روتين/.test(raw)) {
        add('xray');
    }

    return found;
};

export const isNightTimingLabel = (text?: string): boolean => {
    if (!text) return false;
    const raw = normalizeModalityText(text);
    if (!raw) return false;
    // If the text already names a specific modality (e.g. "CT Night", "MRI Night"), treat it as that modality — not universal
    if (matchModalitiesInText(raw).length > 0) return false;
    return /(^|\s)(night|nights|nightly|night\s*shift|night\s*duty|night\s*call|night\s*cover|on\s*call\s*night|الليل|ليل|ليلي|ليلى|شفت\s*ليل|شفت\s*الليل|مناوبه\s*ليليه|ورديه\s*ليليه|خفاره\s*ليليه)(\s|$)/.test(raw);
};

export interface ClassifiedModalityMatch {
    key: ModalityKey;
    label?: string;
}

export const classifyModalityEntries = (
    location: string,
    _source?: CoverageSourceType,
    fallbackHint?: string
): ClassifiedModalityMatch[] => {
    const primary = matchModalitiesInText(location);
    if (primary.length > 0) return primary.map(key => ({ key }));

    if (fallbackHint) {
        const fromHint = matchModalitiesInText(fallbackHint);
        if (fromHint.length > 0) return fromHint.map(key => ({ key }));
    }

    // No more generic "أخرى / عام" bucket — create a dedicated named section directly from the real unit title!
    const cleanTitle = cleanCustomUnitTitle(location || fallbackHint || 'General');
    return [{ key: makeCustomModalityKey(cleanTitle), label: cleanTitle }];
};

export const classifyModalityGroups = (
    location: string,
    source?: CoverageSourceType,
    fallbackHint?: string
): ModalityKey[] => classifyModalityEntries(location, source, fallbackHint).map(e => e.key);

export const classifyModalityGroup = (
    location: string,
    source?: CoverageSourceType,
    fallbackHint?: string
): ModalityKey => classifyModalityGroups(location, source, fallbackHint)[0];

export type TimeRuleDayScope = 'all' | 'sat_thu' | 'friday';

export interface ModalityTimeRule {
    id: string;
    label: string;
    startHour: number; // 0..23
    endHour: number;   // 1..24 (if <= startHour, wraps overnight e.g. 23 -> 8)
    minRequired: number; // 0 = no minimum required (no deficit)
    dayScope: TimeRuleDayScope;
    sharedFromUnits?: ModalityKey[]; // Optional backup units covering this slot (e.g. Night Shift covering CT)
}

export type ModalityTimeRulesMap = Record<string, ModalityTimeRule[]>;

export const getDefaultTimeRulesForModality = (key: ModalityKey): ModalityTimeRule[] => {
    const mk = (
        suffix: string,
        label: string,
        startHour: number,
        endHour: number,
        minRequired: number,
        dayScope: TimeRuleDayScope
    ): ModalityTimeRule => ({
        id: `${key}_${suffix}`,
        label,
        startHour,
        endHour,
        minRequired,
        dayScope,
        sharedFromUnits: [],
    });

    switch (key) {
        case 'xray':
            return [
                mk('peak_m', 'ذروة صباحية', 8, 16, 2, 'sat_thu'),
                mk('eve', 'مساء', 16, 24, 2, 'sat_thu'),
                mk('night', 'ليل', 0, 8, 1, 'sat_thu'),
                mk('fri', 'الجمعة', 0, 24, 1, 'friday'),
            ];
        case 'ct':
            return [
                mk('m', 'صباح', 8, 16, 1, 'sat_thu'),
                mk('e', 'مساء', 16, 23, 1, 'sat_thu'),
                mk('n', 'ليل (مستقل)', 23, 8, 0, 'sat_thu'),
                mk('fri', 'الجمعة', 0, 24, 1, 'friday'),
            ];
        case 'mri':
        case 'usg':
            return [
                mk('m', 'صباح', 8, 16, 1, 'sat_thu'),
                mk('e', 'مساء', 16, 22, 1, 'sat_thu'),
                mk('n', 'ليل (خفيف)', 22, 8, 0, 'sat_thu'),
            ];
        case 'portable_er':
            return [
                mk('m', 'صباح', 8, 16, 1, 'sat_thu'),
                mk('e', 'مساء', 16, 24, 1, 'sat_thu'),
                mk('n', 'ليل', 0, 8, 1, 'sat_thu'),
                mk('fri', 'الجمعة', 0, 24, 1, 'friday'),
            ];
        case 'reception':
            return [
                mk('m', 'صباح', 8, 16, 1, 'sat_thu'),
                mk('e', 'مساء', 16, 22, 1, 'sat_thu'),
            ];
        case 'mammo':
        case 'fluoro':
        case 'cath':
        case 'c_arm':
        case 'or_room':
        case 'lithotripsy':
        case 'dexa':
        case 'dental':
            return [mk('m', 'دوام صباحي', 8, 16, 1, 'sat_thu')];
        default:
            // Custom dynamic units start with no false-alarm deficit until the user configures peak/off-peak windows once
            return [];
    }
};

export const getEffectiveTimeRules = (
    key: ModalityKey,
    rulesMap?: ModalityTimeRulesMap
): ModalityTimeRule[] => {
    if (rulesMap && Object.prototype.hasOwnProperty.call(rulesMap, key)) {
        return rulesMap[key] || [];
    }
    return getDefaultTimeRulesForModality(key);
};

export const hourMatchesRule = (rule: ModalityTimeRule, hour: number, isFriday: boolean): boolean => {
    if (rule.dayScope === 'friday' && !isFriday) return false;
    if (rule.dayScope === 'sat_thu' && isFriday) return false;
    const s = Math.max(0, Math.min(23, Math.floor(rule.startHour)));
    const e = Math.max(0, Math.min(24, Math.floor(rule.endHour)));
    if (s === e) return true; // full 24h
    if (s < e) return hour >= s && hour < e;
    // Overnight wrap e.g. 23 -> 8 matches 23, 0, 1, 2, 3, 4, 5, 6, 7
    return hour >= s || hour < e;
};

export const resolveHourRuleFromRules = (
    rules: ModalityTimeRule[],
    hour: number,
    isFriday: boolean
): {
    target: number;
    label: string;
    sharedFromUnits: ModalityKey[];
    ruleId?: string;
} => {
    const matching = (rules || []).filter(r => hourMatchesRule(r, hour, isFriday));
    if (matching.length === 0) {
        return { target: 0, label: '', sharedFromUnits: [] };
    }
    // Prefer day-specific rules ('friday' / 'sat_thu') over 'all', then higher minRequired
    const sorted = [...matching].sort((a, b) => {
        const specA = a.dayScope === 'all' ? 0 : 1;
        const specB = b.dayScope === 'all' ? 0 : 1;
        if (specB !== specA) return specB - specA;
        return b.minRequired - a.minRequired;
    });
    const best = sorted[0];
    return {
        target: Math.max(0, Number(best.minRequired) || 0),
        label: best.label || '',
        sharedFromUnits: best.sharedFromUnits || [],
        ruleId: best.id,
    };
};

export type ModalityTargetsMap = Record<string, CoverageTargets>;

export const DEFAULT_MODALITY_TARGETS: ModalityTargetsMap = {
    xray: { morning: 2, evening: 2, night: 1, friday: 1 },
    ct: { morning: 1, evening: 1, night: 0, friday: 1 },
    mri: { morning: 1, evening: 1, night: 0, friday: 0 },
    usg: { morning: 1, evening: 1, night: 0, friday: 0 },
    mammo: { morning: 1, evening: 0, night: 0, friday: 0 },
    fluoro: { morning: 1, evening: 0, night: 0, friday: 0 },
    cath: { morning: 1, evening: 0, night: 0, friday: 0 },
    c_arm: { morning: 1, evening: 0, night: 0, friday: 0 },
    or_room: { morning: 1, evening: 0, night: 0, friday: 0 },
    lithotripsy: { morning: 1, evening: 0, night: 0, friday: 0 },
    portable_er: { morning: 1, evening: 1, night: 1, friday: 1 },
    dexa: { morning: 1, evening: 0, night: 0, friday: 0 },
    dental: { morning: 1, evening: 0, night: 0, friday: 0 },
    reception: { morning: 1, evening: 1, night: 0, friday: 0 },
};

export interface ModalityBreakdownEntry {
    key: ModalityKey;
    labelAr: string;
    labelEn: string;
    color: string;
    icon: string;
    totalUnique: number;
    morningCount: number;
    eveningCount: number;
    nightCount: number;
    rawUnits: string[];
    staffNames: string[];
    staffShifts: ActiveShiftInstance[];
}

export interface DailyCoverageReport {
    date: string;
    dayOfWeek: number;
    dayMode: DayModeType;
    occasionLabel?: string;
    hourly: HourlyCoveragePoint[];
    shortageWindows: ShortageWindow[];
    overlapWindows: OverlapWindow[];
    shortageHoursCount: number;
    coveredHoursCount: number;
    minStaffCount: number;
    maxStaffCount: number;
    avgStaffCount: number;
    maxDeficit: number;
    uniqueActiveCount: number;
    offStaff: OffStaffEntry[];
    unitBreakdown: { unit: string; count: number }[];
    modalityBreakdown: ModalityBreakdownEntry[];
    categoryCounts: Record<StaffCategoryKey, number>;
}

export interface CoverageDatasetInput {
    startDate: string;
    endDate: string;
    generalData: ModalityColumn[];
    commonDuties: CommonDuty[];
    extendedSchedule: ExtendedScheduleConfig;
    fridayData: FridayScheduleRow[];
    fridayColumns: ScheduleColumn[];
    holidayData: HolidayScheduleRow[];
    holidayColumns: ScheduleColumn[];
    ramadanData: ModalityColumn[];
    ramadanCommonDuties: CommonDuty[];
    ramadanFridayData: FridayScheduleRow[];
    ramadanFridayColumns: ScheduleColumn[];
    ramadanStartDate: string;
    ramadanEndDate: string;
    exceptions: DateException[];
    doctorData: DoctorScheduleRow[];
    doctorColumns: ScheduleColumn[];
    doctorFridayData: DoctorFridayRow[];
    doctorFridayColumns: ScheduleColumn[];
    allUsers: User[];
    categoryFilter: CategoryFilterKey;
    sourceFilter?: 'all' | 'general_only' | 'extended_only' | 'ramadan_only';
    categoryTargets: CategoryTargetsMap;
    forceRamadan?: boolean;
    targetDates?: string[];
}

const normalizeDigits = (str: string): string =>
    str
        .replace(/[\u200e\u200f\u202a-\u202e\ufeff]/g, '')
        .replace(/[٠-٩]/g, d => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)])
        .replace(/[۰-۹]/g, d => '0123456789'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)]);

const convertTo24Hour = (timeStr: string): string | undefined => {
    if (!timeStr) return undefined;
    let s = normalizeDigits(String(timeStr).toLowerCase().trim());
    s = s.replace(/12mn0/g, '24:00').replace(/12mn/g, '24:00');
    s = s.replace(/(\d+)\.(\d+)/, '$1:$2');
    if (s.match(/\b12\s*:?\s*0{0,2}\s*mn\b/) || s.includes('midnight')) return '24:00';
    if (s.match(/\b12\s*:?\s*0{0,2}\s*n\b/) || s.includes('noon')) return '12:00';

    let modifier: 'am' | 'pm' | null = null;
    if (s.includes('pm') || s.includes('p.m') || s.includes('م') || s.includes('مساء')) modifier = 'pm';
    else if (s.includes('am') || s.includes('a.m') || s.includes('ص') || s.includes('صباح')) modifier = 'am';

    const cleanTime = s.replace(/[^\d:]/g, '');
    const parts = cleanTime.split(':');
    if (parts.length === 0 || parts[0] === '') return undefined;

    let h = parseInt(parts[0], 10);
    const m = parts[1] ? parseInt(parts[1], 10) : 0;
    if (isNaN(h) || isNaN(m)) return undefined;

    if (modifier) {
        if (modifier === 'pm' && h < 12) h += 12;
        if (modifier === 'am' && h === 12) h = 0;
    }

    if (h > 24) return undefined;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

export const parseCoverageShifts = (text?: string): { start: string; end: string }[] => {
    if (!text) return [];
    const normalized = normalizeDigits(text).toLowerCase().trim();
    if (
        normalized.includes('24 hour') ||
        normalized.includes('24 hr') ||
        normalized === '24h' ||
        normalized.includes('24 ساعة') ||
        normalized.includes('24 ساعه') ||
        normalized.includes('full day') ||
        normalized.includes('يوم كامل')
    ) {
        return [{ start: '00:00', end: '24:00' }];
    }

    const cleanText = normalized.replace(/[()（）]/g, ' ').trim();
    const segments = cleanText.split(
        /[\n;\/,]|\s+and\s+|\s+و\s+|&|\s+(?=\d{1,2}(?::\d{2})?\s*(?:am|pm|mn|noon))/i
    );
    const shifts: { start: string; end: string }[] = [];
    const hasAmPm = (str: string) => /am|pm|ص|م|مساء|صباح|mn|midnight|noon/i.test(str);

    segments.forEach(seg => {
        const trimmed = seg.trim();
        if (!trimmed) return;
        const rangeParts = trimmed.split(/\s*(?:[-–—]|\bto\b|الى|إلى)\s*/i);
        if (rangeParts.length >= 2) {
            const startStr = rangeParts[0].trim();
            const endStr = rangeParts[rangeParts.length - 1].trim();
            let s = convertTo24Hour(startStr);
            let e = convertTo24Hour(endStr);
            if (s && e) {
                // "12mn - 8am" should start at 00:00 of the same day, not 24:00 (wrapping to next day)
                if (s === '24:00' && e !== '24:00') {
                    s = '00:00';
                }
                let startHour = parseInt(s.split(':')[0], 10);
                let endHour = parseInt(e.split(':')[0], 10);
                if (!hasAmPm(startStr) && !hasAmPm(endStr)) {
                    if (endHour < startHour) {
                        let newEndHour = endHour + 12;
                        if (newEndHour > 24) newEndHour -= 24;
                        e = `${String(newEndHour).padStart(2, '0')}:${e.split(':')[1]}`;
                        endHour = parseInt(e.split(':')[0], 10);
                    } else if (
                        shifts.length > 0 &&
                        parseInt(shifts[shifts.length - 1].end.split(':')[0], 10) <= 15 &&
                        startHour >= 1 &&
                        startHour <= 11 &&
                        endHour >= 1 &&
                        endHour <= 11
                    ) {
                        // Second segment of a broken shift written without AM/PM, e.g. "9-1, 5-9"
                        startHour += 12;
                        endHour += 12;
                        s = `${String(startHour).padStart(2, '0')}:${s.split(':')[1]}`;
                        e = `${String(endHour).padStart(2, '0')}:${e.split(':')[1]}`;
                    }
                }
                shifts.push({ start: s, end: e });
            }
        }
    });

    return shifts;
};

const MONTH_NAME_MAP: Record<string, number> = {
    jan: 1, january: 1, 'يناير': 1, 'كانون الثاني': 1,
    feb: 2, february: 2, 'فبراير': 2, 'شباط': 2,
    mar: 3, march: 3, 'مارس': 3, 'آذار': 3, 'اذار': 3,
    apr: 4, april: 4, 'أبريل': 4, 'ابريل': 4, 'نيسان': 4,
    may: 5, 'مايو': 5, 'أيار': 5, 'ايار': 5,
    jun: 6, june: 6, 'يونيو': 6, 'حزيران': 6,
    jul: 7, july: 7, 'يوليو': 7, 'تموز': 7,
    aug: 8, august: 8, 'أغسطس': 8, 'اغسطس': 8, 'آب': 8, 'اب': 8,
    sep: 9, sept: 9, september: 9, 'سبتمبر': 9, 'أيلول': 9, 'ايلول': 9,
    oct: 10, october: 10, 'أكتوبر': 10, 'اكتوبر': 10, 'تشرين الأول': 10, 'تشرين الاول': 10,
    nov: 11, november: 11, 'نوفمبر': 11, 'تشرين الثاني': 11,
    dec: 12, december: 12, 'ديسمبر': 12, 'كانون الأول': 12, 'كانون الاول': 12,
};

const MONTH_NAME_PATTERN = Object.keys(MONTH_NAME_MAP)
    .sort((a, b) => b.length - a.length)
    .map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');

const extractDateCandidatesFromText = (
    input: string,
    defaultYear?: number
): { primary: string[]; swapped: string[]; dayOnly?: number } => {
    const primary: string[] = [];
    const swapped: string[] = [];
    if (!input) return { primary, swapped };

    const text = normalizeDigits(input).trim();
    if (!text) return { primary, swapped };
    const year = defaultYear || new Date().getFullYear();

    const pushValid = (arr: string[], y: number, m: number, d: number) => {
        if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return;
        const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        if (!arr.includes(iso)) arr.push(iso);
    };

    // 1. YYYY-MM-DD / YYYY/MM/DD / YYYY.MM.DD
    const ymdFull = text.match(/\b(\d{4})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{1,2})\b/);
    if (ymdFull) {
        const y = parseInt(ymdFull[1], 10);
        const m = parseInt(ymdFull[2], 10);
        const d = parseInt(ymdFull[3], 10);
        pushValid(primary, y, m, d);
        if (m !== d) pushValid(swapped, y, d, m);
        return { primary, swapped };
    }

    // 2. DD-MM-YYYY / DD/MM/YYYY / DD.MM.YYYY
    const dmyFull = text.match(/\b(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{4})\b/);
    if (dmyFull) {
        const d = parseInt(dmyFull[1], 10);
        const m = parseInt(dmyFull[2], 10);
        const y = parseInt(dmyFull[3], 10);
        pushValid(primary, y, m, d);
        if (m !== d) pushValid(swapped, y, d, m);
        return { primary, swapped };
    }

    // 3. DD-MM-YY or YY-MM-DD (2-digit year)
    const threePartShort = text.match(/\b(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{2})\b/);
    if (threePartShort) {
        const a = parseInt(threePartShort[1], 10);
        const b = parseInt(threePartShort[2], 10);
        const c = parseInt(threePartShort[3], 10);
        // Assume DD-MM-YY first
        pushValid(primary, 2000 + c, b, a);
        if (a !== b) pushValid(swapped, 2000 + c, a, b);
        // Also support YY-MM-DD if year looks like 202x/203x
        if (a >= 20 && a <= 40) {
            pushValid(swapped, 2000 + a, b, c);
        }
        return { primary, swapped };
    }

    // 4. Text month names: "4 Dec 2026", "Dec 4, 2026", "4 ديسمبر 2026", "04-Dec"
    const lowerText = text.toLowerCase();
    const dmMonthRe = new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?[\\s,./-]*(${MONTH_NAME_PATTERN})(?:[\\s,./-]*(\\d{2,4}))?`, 'i');
    const mdMonthRe = new RegExp(`(${MONTH_NAME_PATTERN})[\\s,./-]*(\\d{1,2})(?:st|nd|rd|th)?(?:[\\s,./-]*(\\d{2,4}))?`, 'i');
    const dmM = lowerText.match(dmMonthRe);
    const mdM = !dmM ? lowerText.match(mdMonthRe) : null;
    if (dmM) {
        const d = parseInt(dmM[1], 10);
        const m = MONTH_NAME_MAP[dmM[2].toLowerCase()];
        const rawY = dmM[3] ? parseInt(dmM[3], 10) : year;
        const y = rawY < 100 ? 2000 + rawY : rawY;
        if (m) {
            pushValid(primary, y, m, d);
            return { primary, swapped };
        }
    }
    if (mdM) {
        const m = MONTH_NAME_MAP[mdM[1].toLowerCase()];
        const d = parseInt(mdM[2], 10);
        const rawY = mdM[3] ? parseInt(mdM[3], 10) : year;
        const y = rawY < 100 ? 2000 + rawY : rawY;
        if (m) {
            pushValid(primary, y, m, d);
            return { primary, swapped };
        }
    }

    // 5. DD-MM / DD/MM / DD.MM (no year)
    const dmShort = text.match(/(\d{1,2})\s*[-/.]\s*(\d{1,2})/);
    if (dmShort) {
        const d = parseInt(dmShort[1], 10);
        const m = parseInt(dmShort[2], 10);
        pushValid(primary, year, m, d);
        if (m !== d) pushValid(swapped, year, d, m);
        return { primary, swapped };
    }

    // 6. Standalone day-of-month (e.g. "4", "11", "الجمعة 18", "Fri 25")
    const dayOnlyMatch = text.match(/^\s*(?:friday|fri|الجمعة|الجمعه|جمعة|جمعه)?\s*[:\-]?\s*(\d{1,2})(?:st|nd|rd|th)?\s*$/i);
    if (dayOnlyMatch) {
        const day = parseInt(dayOnlyMatch[1], 10);
        if (day >= 1 && day <= 31) {
            return { primary, swapped, dayOnly: day };
        }
    }

    return { primary, swapped };
};

export const extractDateFromText = (input: string, defaultYear?: number): string | undefined => {
    const res = extractDateCandidatesFromText(input, defaultYear);
    return res.primary[0];
};

export const extractHolidayDatesFromRows = (
    holidayData: HolidayScheduleRow[],
    defaultYear: number
): string[] => {
    const found = new Set<string>();
    (holidayData || []).forEach(row => {
        const d = row.date
            ? extractDateFromText(row.date, defaultYear) || (/^\d{4}-\d{2}-\d{2}$/.test(row.date.trim()) ? row.date.trim() : undefined)
            : extractDateFromText(row.occasion || '', defaultYear);
        if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
            found.add(d);
        }
    });
    return Array.from(found).sort();
};

const matchRowsForTargetDate = <T extends { date?: string }>(
    rows: T[],
    targetDateStr: string,
    defaultYear: number,
    options?: { allowDayOnly?: boolean; fridayDatesInRange?: string[] }
): T[] => {
    if (!rows || rows.length === 0) return [];
    const targetDay = parseInt(targetDateStr.slice(8, 10), 10);
    const targetMonth = parseInt(targetDateStr.slice(5, 7), 10);
    const targetYear = parseInt(targetDateStr.slice(0, 4), 10);

    const exactMatches: T[] = [];
    const swappedMatches: T[] = [];
    const dayOnlyMatches: T[] = [];
    const unparseableRows: { row: T; index: number }[] = [];

    rows.forEach((row, idx) => {
        const raw = row.date || '';
        const parsed = extractDateCandidatesFromText(raw, targetYear || defaultYear);
        const parsedFallback =
            defaultYear !== targetYear ? extractDateCandidatesFromText(raw, defaultYear) : parsed;

        const allPrimary = Array.from(new Set([...parsed.primary, ...parsedFallback.primary]));
        const allSwapped = Array.from(new Set([...parsed.swapped, ...parsedFallback.swapped]));

        if (allPrimary.includes(targetDateStr)) {
            exactMatches.push(row);
        } else if (allSwapped.includes(targetDateStr)) {
            swappedMatches.push(row);
        } else if (options?.allowDayOnly && parsed.dayOnly === targetDay && targetMonth >= 1) {
            dayOnlyMatches.push(row);
        } else if (allPrimary.length === 0 && allSwapped.length === 0 && parsed.dayOnly === undefined) {
            unparseableRows.push({ row, index: idx });
        }
    });

    if (exactMatches.length > 0) return exactMatches;
    if (swappedMatches.length > 0) return swappedMatches;
    if (dayOnlyMatches.length > 0) return dayOnlyMatches;

    // Positional fallback for Friday rows whose date cell is blank or non-date text (e.g. "Friday 1" / "الجمعة الأولى")
    if (options?.fridayDatesInRange && unparseableRows.length > 0) {
        const friIdx = options.fridayDatesInRange.indexOf(targetDateStr);
        if (friIdx !== -1) {
            const byIndex = unparseableRows.find(u => u.index === friIdx);
            if (byIndex) return [byIndex.row];
        }
    }

    return [];
};

const inferFallbackTimeForColumn = (
    colTitle: string,
    shiftType?: string,
    defaultFallback = '08:00 - 16:00'
): string => {
    const hint = `${shiftType || ''} ${colTitle || ''}`.toLowerCase();
    if (/night|ليل|نايت/.test(hint)) return '23:00 - 08:00';
    if (/evening|مساء|مسائي/.test(hint)) return '15:00 - 24:00';
    if (/broken|مقسم|فترتين/.test(hint)) return '09:00 - 13:00, 17:00 - 22:00';
    if (/morning|صباح|صباحي/.test(hint)) return '08:00 - 17:00';
    if (/cath|قسطرة|قسطره/.test(hint)) return '08:00 - 20:00';
    if (/mri|رنين/.test(hint)) return '09:00 - 13:00, 17:00 - 22:00';
    return defaultFallback;
};

const isPlaceholderStaffName = (name: string): boolean => {
    const n = name.trim().toLowerCase();
    return !n || n === 'new staff' || n === 'staff name' || n === 'new dr' || n === 'new doctor';
};

const addDaysIso = (dateStr: string, delta: number): string => {
    const dt = new Date(`${dateStr}T12:00:00`);
    dt.setDate(dt.getDate() + delta);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

const formatHourRangeLabel = (startHour: number, endHour: number): string => {
    const f = (h: number) => `${String(h % 24).padStart(2, '0')}:00`;
    return `${f(startHour)} – ${endHour === 24 ? '24:00' : f(endHour)}`;
};

export const formatHour12Compact = (hour: number, isAr: boolean): string => {
    const normalized = ((hour % 24) + 24) % 24;
    if (normalized === 0) return isAr ? '12ص' : '12a';
    if (normalized === 12) return isAr ? '12م' : '12p';
    if (normalized < 12) return `${normalized}${isAr ? 'ص' : 'a'}`;
    return `${normalized - 12}${isAr ? 'م' : 'p'}`;
};

export const mapJobCategoryToGroup = (cat?: string): StaffCategoryKey | null => {
    if (!cat) return null;
    const c = cat.toLowerCase().trim();
    if (['technician', 'technologist', 'specialist', 'tech', 'فني', 'أخصائي', 'اخصائي'].some(k => c.includes(k))) {
        return 'tech_pool';
    }
    if (['usg', 'ultrasound', 'sonar', 'سونار', 'موجات'].some(k => c.includes(k))) {
        return 'usg';
    }
    if (['reception', 'receptionist', 'استقبال', 'admin'].some(k => c.includes(k))) {
        return 'reception';
    }
    if (['doctor', 'consultant', 'طبيب', 'استشاري'].some(k => c.includes(k))) {
        return 'doctor';
    }
    if (['nurse', 'nursing', 'تمريض', 'ممرض'].some(k => c.includes(k))) {
        return 'nurse';
    }
    if (['worker', 'cleaner', 'service', 'housekeeping', 'عامل', 'خدمات'].some(k => c.includes(k))) {
        return 'worker';
    }
    if (['rso', 'maintenance', 'engineer', 'other'].some(k => c.includes(k))) {
        return 'other';
    }
    return null;
};

interface UserLookupIndex {
    byId: Map<string, User>;
    byNormName: Map<string, User>;
}

const buildUserIndex = (users: User[]): UserLookupIndex => {
    const byId = new Map<string, User>();
    const byNormName = new Map<string, User>();
    (users || []).forEach(u => {
        if (u.id) byId.set(u.id, u);
        if (u.uid) byId.set(u.uid, u);
        if (u.name) byNormName.set(normalizeStaffName(u.name), u);
    });
    return { byId, byNormName };
};

export const resolveStaffCategory = (
    userId: string | undefined,
    name: string,
    location: string,
    source: CoverageSourceType,
    index: UserLookupIndex
): StaffCategoryKey => {
    if (source === 'doctor') return 'doctor';

    const matchedUser =
        (userId ? index.byId.get(userId) : undefined) ||
        index.byNormName.get(normalizeStaffName(name));

    if (matchedUser) {
        const r = String(matchedUser.role || '').toLowerCase().trim();
        if (r === 'doctor') return 'doctor';
        const fromCat = mapJobCategoryToGroup(matchedUser.jobCategory);
        if (fromCat) return fromCat;
    }

    const nameLow = (name || '').toLowerCase();
    if (/^(dr\.|dr\s|د\.|د\/|دكتور)/.test(nameLow)) return 'doctor';

    const locLow = (location || '').toLowerCase();
    if (/usg|ultrasound|sonar|سونار|موجات/.test(locLow)) return 'usg';
    if (/reception|استقبال|desk/.test(locLow)) return 'reception';
    if (/nurse|تمريض|ممرض/.test(locLow)) return 'nurse';
    if (/worker|cleaner|عامل|خدمات/.test(locLow)) return 'worker';

    return 'tech_pool';
};

interface RawShiftSegment {
    staffKey: string;
    userId?: string;
    name: string;
    category: StaffCategoryKey;
    location: string;
    source: CoverageSourceType;
    startTime: string;
    endTime: string;
    isShortDay?: boolean;
    note?: string;
}

const staffMatchesDateBounds = (staff: VisualStaff, dateStr: string): boolean => {
    if (staff.startDate && dateStr < staff.startDate) return false;
    if (staff.endDate && dateStr > staff.endDate) return false;
    return true;
};

const getRawShiftsForDate = (
    dateStr: string,
    input: CoverageDatasetInput,
    userIndex: UserLookupIndex,
    fridayDatesInRange: string[] = []
): {
    dayMode: DayModeType;
    occasionLabel?: string;
    segments: RawShiftSegment[];
    offStaff: OffStaffEntry[];
} => {
    const dObj = new Date(`${dateStr}T12:00:00`);
    const dow = dObj.getDay();
    const isFriday = dow === 5;
    const defaultYear = parseInt(dateStr.slice(0, 4), 10);
    const segments: RawShiftSegment[] = [];
    const offStaff: OffStaffEntry[] = [];

    const sourceFilter = input.sourceFilter || 'all';
    const allowGeneralFamily = sourceFilter === 'all' || sourceFilter === 'general_only' || sourceFilter === 'ramadan_only';
    const allowExtended = sourceFilter === 'all' || sourceFilter === 'extended_only';
    // Friday has a single unified roster separate from both General & Extended,
    // so ALWAYS pull Friday staff on Fridays to prevent false full-day deficits.
    const allowFridayRoster = true;

    const pushVisualStaff = (
        list: VisualStaff[] | undefined,
        location: string,
        fallbackTime: string,
        source: CoverageSourceType
    ) => {
        if (!list || !Array.isArray(list)) return;
        list.forEach(s => {
            if (!s?.name || isPlaceholderStaffName(s.name)) return;
            if (!staffMatchesDateBounds(s, dateStr)) return;
            const category = resolveStaffCategory(s.userId, s.name, location, source, userIndex);
            if (input.categoryFilter !== 'all' && category !== input.categoryFilter) return;

            const activeLeave = findUnavailabilityForDate(
                input.extendedSchedule?.unavailabilities,
                { userId: s.userId, name: s.name },
                dateStr
            );
            if (activeLeave) {
                offStaff.push({
                    staffKey: s.userId || normalizeStaffName(s.name),
                    userId: s.userId,
                    name: s.name,
                    category,
                    groupTitle: location,
                    note: activeLeave.label || activeLeave.note || 'إجازة',
                });
                return;
            }

            const effectiveFallback = inferFallbackTimeForColumn(location, s.shiftType, fallbackTime);
            const rawTime = s.time && s.time.trim() ? s.time : effectiveFallback;
            const parsed = parseCoverageShifts(rawTime);
            const effective =
                parsed.length > 0
                    ? parsed
                    : parseCoverageShifts(effectiveFallback).length > 0
                    ? parseCoverageShifts(effectiveFallback)
                    : [{ start: '08:00', end: '16:00' }];
            effective.forEach(sh => {
                segments.push({
                    staffKey: s.userId || normalizeStaffName(s.name),
                    userId: s.userId,
                    name: s.name,
                    category,
                    location: location || 'General',
                    source,
                    startTime: sh.start,
                    endTime: sh.end,
                    note: s.note,
                });
            });
        });
    };

    const formatScheduleColLabel = (col: ScheduleColumn): string => {
        const title = (col.title || '').trim();
        const sub = (col.subTitle || '').replace(/\s*\n\s*/g, ' ').trim();
        if (!sub) return title;
        if (!title) return sub;
        return `${title} — ${sub}`;
    };

    const pushDynamicRowStaff = (
        row: Record<string, any>,
        columns: ScheduleColumn[],
        defaultFallbackTime: string,
        source: CoverageSourceType
    ) => {
        const handledKeys = new Set<string>(['id', 'date', 'note', 'title', 'occasion']);
        columns.forEach(col => {
            handledKeys.add(col.id);
            const list = row[col.id] as VisualStaff[] | undefined;
            const colLabel = formatScheduleColLabel(col);
            const colFallback =
                col.time && col.time.trim()
                    ? col.time
                    : inferFallbackTimeForColumn(colLabel, undefined, defaultFallbackTime);
            pushVisualStaff(list, colLabel, colFallback, source);
        });
        // Also rescue any staff arrays stored under row keys missing from columns
        Object.keys(row).forEach(key => {
            if (handledKeys.has(key)) return;
            const val = row[key];
            if (!Array.isArray(val) || val.length === 0) return;
            const first = val[0];
            if (first && typeof first === 'object' && 'name' in first) {
                const colFallback = inferFallbackTimeForColumn(key, undefined, defaultFallbackTime);
                pushVisualStaff(val as VisualStaff[], key.toUpperCase(), colFallback, source);
            }
        });
    };

    const pushExtendedStaffForDate = () => {
        if (
            allowExtended &&
            (input.extendedSchedule.enabled || input.extendedSchedule.entries.length > 0) &&
            getSaudiWorkdaySlot(dateStr) !== -1
        ) {
            input.extendedSchedule.entries.forEach(entry => {
                const assign = entry.days?.[dateStr];
                if (!assign) return;
                const grp = input.extendedSchedule.groups.find(g => g.id === assign.shiftGroupId);
                const loc = (assign.location || entry.defaultLocation || grp?.defaultLocation || assign.shiftTitle || 'Extended').trim();
                const category = resolveStaffCategory(entry.userId, entry.name, loc, 'extended', userIndex);
                if (input.categoryFilter !== 'all' && category !== input.categoryFilter) return;

                if (assign.status === 'off' || assign.status === 'leave') {
                    offStaff.push({
                        staffKey: entry.userId || normalizeStaffName(entry.name),
                        userId: entry.userId,
                        name: entry.name,
                        category,
                        groupTitle: assign.shiftTitle || grp?.title,
                        note: assign.status === 'leave' ? (assign.leaveLabel || assign.note || 'إجازة') : assign.note,
                    });
                    return;
                }
                segments.push({
                    staffKey: entry.userId || normalizeStaffName(entry.name),
                    userId: entry.userId,
                    name: entry.name,
                    category,
                    location: loc,
                    source: 'extended',
                    startTime: assign.startTime,
                    endTime: assign.endTime,
                    isShortDay: assign.status === 'work_8',
                    note: assign.note || entry.note || grp?.groupNote,
                });
            });
        }
    };

    // 1. Check Exception Day
    const matchedEx = input.exceptions.find(ex => ex.date === dateStr);
    if (matchedEx) {
        if (allowGeneralFamily) {
            matchedEx.columns?.forEach(col => pushVisualStaff(col.staff, col.title, col.defaultTime, 'exception'));
            matchedEx.commonDuties?.forEach(duty => pushVisualStaff(duty.staff, duty.section, duty.time, 'exception'));
        }
        if (allowGeneralFamily && matchedEx.doctorData && matchedEx.doctorColumns) {
            matchedEx.doctorData.forEach(row => {
                matchedEx.doctorColumns?.forEach(col => {
                    const list = row[col.id] as VisualStaff[] | undefined;
                    pushVisualStaff(list, formatScheduleColLabel(col), col.time || '09:00 - 17:00', 'doctor');
                });
            });
        }
        if (matchedEx.includeExtended) {
            pushExtendedStaffForDate();
        }
        return {
            dayMode: 'exception',
            occasionLabel: matchedEx.note || 'Exception Day',
            segments,
            offStaff,
        };
    }

    // 2. Check Holiday Row matching exact date
    const matchedHoliday = input.holidayData.find(row => {
        const d = row.date
            ? extractDateFromText(row.date, defaultYear) || row.date
            : extractDateFromText(row.occasion || '', defaultYear);
        return d === dateStr;
    });
    if (matchedHoliday) {
        if (allowGeneralFamily) {
            pushDynamicRowStaff(matchedHoliday, input.holidayColumns, '08:00 - 20:00', 'holiday');
        }
        return {
            dayMode: 'holiday',
            occasionLabel: matchedHoliday.occasion || 'Holiday',
            segments,
            offStaff,
        };
    }

    // 3. Check Ramadan range (or explicit forceRamadan / ramadan_only analysis mode)
    const hasRamadanContent =
        input.ramadanData.some(c => c.staff.length > 0) ||
        input.ramadanCommonDuties.some(d => d.staff.length > 0) ||
        input.ramadanFridayData.length > 0;
    const isRamadanDay = Boolean(
        input.forceRamadan ||
        sourceFilter === 'ramadan_only' ||
        (hasRamadanContent &&
            input.ramadanStartDate &&
            input.ramadanEndDate &&
            dateStr >= input.ramadanStartDate &&
            dateStr <= input.ramadanEndDate)
    );

    if (isRamadanDay && isFriday) {
        if (allowFridayRoster) {
            const matchedRamadanFriRows = matchRowsForTargetDate(
                input.ramadanFridayData,
                dateStr,
                defaultYear,
                { allowDayOnly: true, fridayDatesInRange }
            );
            if (matchedRamadanFriRows.length > 0) {
                matchedRamadanFriRows.forEach(rFriRow => {
                    pushDynamicRowStaff(rFriRow, input.ramadanFridayColumns, '08:00 - 16:00', 'ramadan');
                });
            } else {
                // Fallback to regular Friday roster if Ramadan Friday sheet doesn't cover this date
                const matchedFriRows = matchRowsForTargetDate(
                    input.fridayData,
                    dateStr,
                    defaultYear,
                    { allowDayOnly: true, fridayDatesInRange }
                );
                matchedFriRows.forEach(friRow => {
                    pushDynamicRowStaff(friRow, input.fridayColumns, '08:00 - 16:00', 'friday');
                });
            }

            const matchedDrFriRows = matchRowsForTargetDate(
                input.doctorFridayData,
                dateStr,
                defaultYear,
                { allowDayOnly: true, fridayDatesInRange }
            );
            matchedDrFriRows.forEach(drFriRow => {
                pushDynamicRowStaff(drFriRow, input.doctorFridayColumns, '09:00 - 21:00', 'doctor');
            });
        }
        return { dayMode: 'ramadan_friday', segments, offStaff };
    }

    if (isRamadanDay) {
        if (allowGeneralFamily) {
            input.ramadanData.forEach(col => pushVisualStaff(col.staff, col.title, col.defaultTime, 'ramadan'));
            input.ramadanCommonDuties.forEach(duty => pushVisualStaff(duty.staff, duty.section, duty.time, 'ramadan'));

            // Pull doctor weekly schedule during Ramadan too if ramadanData has no doctor entries
            const hasRamadanDoctors = segments.some(seg => seg.category === 'doctor');
            if (!hasRamadanDoctors) {
                input.doctorData.forEach(row => {
                    const sD = row.startDate;
                    const eD = row.endDate;
                    if (sD && dateStr < sD) return;
                    if (eD && dateStr > eD) return;
                    input.doctorColumns.forEach(col => {
                        const list = row[col.id] as VisualStaff[] | undefined;
                        pushVisualStaff(list, formatScheduleColLabel(col), col.time || '09:00 - 17:00', 'doctor');
                    });
                });
            }
        }
        return { dayMode: 'ramadan', segments, offStaff };
    }

    // 4. Friday Schedule
    if (isFriday) {
        if (allowFridayRoster) {
            const matchedFriRows = matchRowsForTargetDate(
                input.fridayData,
                dateStr,
                defaultYear,
                { allowDayOnly: true, fridayDatesInRange }
            );
            matchedFriRows.forEach(friRow => {
                pushDynamicRowStaff(friRow, input.fridayColumns, '08:00 - 16:00', 'friday');
            });

            const matchedDrFriRows = matchRowsForTargetDate(
                input.doctorFridayData,
                dateStr,
                defaultYear,
                { allowDayOnly: true, fridayDatesInRange }
            );
            matchedDrFriRows.forEach(drFriRow => {
                pushDynamicRowStaff(drFriRow, input.doctorFridayColumns, '09:00 - 21:00', 'doctor');
            });
        }
        return { dayMode: 'friday', segments, offStaff };
    }

    // 5. Regular Sat–Thu: General Duty + Extended Rotation + Doctors Weekly
    if (allowGeneralFamily) {
        input.generalData.forEach(col => pushVisualStaff(col.staff, col.title, col.defaultTime, 'general'));
        input.commonDuties.forEach(duty => pushVisualStaff(duty.staff, duty.section, duty.time, 'common'));

        input.doctorData.forEach(row => {
            const sD = row.startDate;
            const eD = row.endDate;
            if (sD && dateStr < sD) return;
            if (eD && dateStr > eD) return;
            input.doctorColumns.forEach(col => {
                const list = row[col.id] as VisualStaff[] | undefined;
                pushVisualStaff(list, formatScheduleColLabel(col), col.time || '09:00 - 17:00', 'doctor');
            });
        });
    }

    pushExtendedStaffForDate();

    return { dayMode: 'normal', segments, offStaff };
};

export const computeTargetForHour = (
    categoryFilter: CategoryFilterKey,
    period: 'night' | 'morning' | 'evening',
    isFriday: boolean,
    categoryTargets: CategoryTargetsMap,
    activeCategoriesInSchedule: Set<StaffCategoryKey>
): number => {
    const pick = (t: CoverageTargets) =>
        isFriday ? t.friday : period === 'morning' ? t.morning : period === 'evening' ? t.evening : t.night;

    if (categoryFilter !== 'all') {
        return pick(categoryTargets[categoryFilter]);
    }
    let sum = 0;
    activeCategoriesInSchedule.forEach(cat => {
        sum += pick(categoryTargets[cat]);
    });
    return sum;
};

export const analyzeScheduleCoverage = (input: CoverageDatasetInput): DailyCoverageReport[] => {
    const dates =
        input.targetDates && input.targetDates.length > 0
            ? Array.from(new Set(input.targetDates.filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)))).sort()
            : enumerateDateRange(input.startDate, input.endDate);
    if (dates.length === 0) return [];

    const userIndex = buildUserIndex(input.allUsers);
    const fridayDatesInRange = dates.filter(d => new Date(`${d}T12:00:00`).getDay() === 5);
    const cache = new Map<string, ReturnType<typeof getRawShiftsForDate>>();

    const getCached = (d: string) => {
        if (!cache.has(d)) {
            cache.set(d, getRawShiftsForDate(d, input, userIndex, fridayDatesInRange));
        }
        return cache.get(d)!;
    };

    dates.forEach(d => {
        getCached(addDaysIso(d, -1));
        getCached(d);
    });

    // Discover which categories appear anywhere in the dataset so 'all' target sums only relevant roles
    const activeCategoriesInSchedule = new Set<StaffCategoryKey>();
    dates.forEach(d => {
        getCached(d).segments.forEach(seg => activeCategoriesInSchedule.add(seg.category));
    });
    if (activeCategoriesInSchedule.size === 0) {
        activeCategoriesInSchedule.add('tech_pool');
    }

    // Pre-scan all active clinical modalities in this schedule (excluding Reception & pure NIGHT timing buckets)
    // so blank-note NIGHT staff automatically cover every real imaging modality in the department.
    const activeClinicalModalities = new Map<ModalityKey, string | undefined>();
    dates.forEach(d => {
        getCached(d).segments.forEach(seg => {
            if (isNightTimingLabel(seg.location)) {
                const noteMods = seg.note ? matchModalitiesInText(seg.note) : [];
                noteMods.forEach(mk => {
                    if (mk !== 'reception' && !activeClinicalModalities.has(mk)) {
                        activeClinicalModalities.set(mk, undefined);
                    }
                });
                return;
            }
            classifyModalityEntries(seg.location, seg.source, seg.note).forEach(({ key: mk, label }) => {
                if (mk !== 'reception' && !activeClinicalModalities.has(mk)) {
                    activeClinicalModalities.set(mk, label);
                }
            });
        });
    });
    if (activeClinicalModalities.size === 0) {
        (['xray', 'ct', 'mri', 'usg', 'fluoro', 'portable_er'] as ModalityKey[]).forEach(mk => {
            activeClinicalModalities.set(mk, undefined);
        });
    }

    return dates.map(dateStr => {
        const cur = getCached(dateStr);
        const prev = getCached(addDaysIso(dateStr, -1));
        const dObj = new Date(`${dateStr}T12:00:00`);
        const dow = dObj.getDay();
        const isFriday = dow === 5;

        const todayInstances: ActiveShiftInstance[] = [];

        cur.segments.forEach(seg => {
            const sMin = toMinutes(seg.startTime);
            const rawEMin = toMinutes(seg.endTime);
            const isOvernight = rawEMin <= sMin;
            const eMinSameDay = isOvernight ? 1440 : Math.min(1440, rawEMin);
            if (eMinSameDay > sMin) {
                todayInstances.push({
                    staffKey: seg.staffKey,
                    userId: seg.userId,
                    name: seg.name,
                    category: seg.category,
                    location: seg.location,
                    source: seg.source,
                    shiftLabel: `${seg.startTime}–${seg.endTime}`,
                    startMin: sMin,
                    endMin: eMinSameDay,
                    isCarryOver: false,
                    isShortDay: seg.isShortDay,
                    note: seg.note,
                });
            }
        });

        prev.segments.forEach(seg => {
            const sMin = toMinutes(seg.startTime);
            const rawEMin = toMinutes(seg.endTime);
            if (rawEMin <= sMin && rawEMin > 0) {
                todayInstances.push({
                    staffKey: seg.staffKey,
                    userId: seg.userId,
                    name: seg.name,
                    category: seg.category,
                    location: seg.location,
                    source: seg.source,
                    shiftLabel: `${seg.startTime}–${seg.endTime}`,
                    startMin: 0,
                    endMin: rawEMin,
                    isCarryOver: true,
                    isShortDay: seg.isShortDay,
                    note: seg.note,
                });
            }
        });

        const hourly: HourlyCoveragePoint[] = [];
        for (let h = 0; h < 24; h++) {
            const hStart = h * 60;
            const hEnd = (h + 1) * 60;
            const seenInHour = new Map<string, ActiveShiftInstance>();

            todayInstances.forEach(inst => {
                if (inst.startMin < hEnd && inst.endMin > hStart) {
                    if (!seenInHour.has(inst.staffKey)) {
                        seenInHour.set(inst.staffKey, inst);
                    }
                }
            });

            const activeList = Array.from(seenInHour.values());
            const period: 'night' | 'morning' | 'evening' =
                h < 8 ? 'night' : h < 16 ? 'morning' : 'evening';
            const target = computeTargetForHour(
                input.categoryFilter,
                period,
                isFriday,
                input.categoryTargets,
                activeCategoriesInSchedule
            );

            let techPoolCount = 0;
            let usgCount = 0;
            let receptionCount = 0;
            let doctorCount = 0;
            let nurseCount = 0;
            let workerCount = 0;
            let otherCount = 0;

            let generalCount = 0;
            let extendedCount = 0;
            let specialCount = 0;

            activeList.forEach(a => {
                if (a.category === 'tech_pool') techPoolCount++;
                else if (a.category === 'usg') usgCount++;
                else if (a.category === 'reception') receptionCount++;
                else if (a.category === 'doctor') doctorCount++;
                else if (a.category === 'nurse') nurseCount++;
                else if (a.category === 'worker') workerCount++;
                else otherCount++;

                if (a.source === 'general' || a.source === 'common') generalCount++;
                else if (a.source === 'extended') extendedCount++;
                else specialCount++;
            });

            const totalCount = activeList.length;
            const deficit = Math.max(0, target - totalCount);

            let status: HourlyCoveragePoint['status'] = 'covered';
            if (totalCount < target) status = 'shortage';
            else if (totalCount === target) status = 'tight';
            else if (totalCount >= target + 2) status = 'peak';

            hourly.push({
                hour: h,
                hourLabel: `${String(h).padStart(2, '0')}:00`,
                shortLabel: `${String(h).padStart(2, '0')}`,
                period,
                totalCount,
                techPoolCount,
                usgCount,
                receptionCount,
                doctorCount,
                nurseCount,
                workerCount,
                otherCount,
                generalCount,
                extendedCount,
                specialCount,
                target,
                deficit,
                status,
                staff: activeList,
            });
        }

        const shortageWindows: ShortageWindow[] = [];
        let curShortage: ShortageWindow | null = null;
        hourly.forEach(pt => {
            if (pt.deficit > 0) {
                if (!curShortage) {
                    curShortage = {
                        startHour: pt.hour,
                        endHour: pt.hour + 1,
                        label: formatHourRangeLabel(pt.hour, pt.hour + 1),
                        minCount: pt.totalCount,
                        target: pt.target,
                        maxDeficit: pt.deficit,
                        periodLabels: [pt.period],
                    };
                } else {
                    curShortage.endHour = pt.hour + 1;
                    curShortage.label = formatHourRangeLabel(curShortage.startHour, curShortage.endHour);
                    curShortage.minCount = Math.min(curShortage.minCount, pt.totalCount);
                    curShortage.target = Math.max(curShortage.target, pt.target);
                    curShortage.maxDeficit = Math.max(curShortage.maxDeficit, pt.deficit);
                    if (!curShortage.periodLabels.includes(pt.period)) {
                        curShortage.periodLabels.push(pt.period);
                    }
                }
            } else if (curShortage) {
                shortageWindows.push(curShortage);
                curShortage = null;
            }
        });
        if (curShortage) shortageWindows.push(curShortage);

        const maxHourly = hourly.reduce((mx, p) => Math.max(mx, p.totalCount), 0);
        const overlapWindows: OverlapWindow[] = [];
        let curOverlap: OverlapWindow | null = null;
        hourly.forEach(pt => {
            if (pt.totalCount >= pt.target + 2 && pt.totalCount >= Math.max(3, maxHourly - 2)) {
                if (!curOverlap) {
                    curOverlap = {
                        startHour: pt.hour,
                        endHour: pt.hour + 1,
                        label: formatHourRangeLabel(pt.hour, pt.hour + 1),
                        maxCount: pt.totalCount,
                    };
                } else {
                    curOverlap.endHour = pt.hour + 1;
                    curOverlap.label = formatHourRangeLabel(curOverlap.startHour, curOverlap.endHour);
                    curOverlap.maxCount = Math.max(curOverlap.maxCount, pt.totalCount);
                }
            } else if (curOverlap) {
                overlapWindows.push(curOverlap);
                curOverlap = null;
            }
        });
        if (curOverlap) overlapWindows.push(curOverlap);

        const shortageHoursCount = hourly.filter(h => h.deficit > 0).length;
        const coveredHoursCount = 24 - shortageHoursCount;
        const minStaffCount = hourly.reduce((mn, h) => Math.min(mn, h.totalCount), Infinity);
        const maxStaffCount = maxHourly;
        const avgStaffCount = Math.round((hourly.reduce((s, h) => s + h.totalCount, 0) / 24) * 10) / 10;
        const maxDeficit = hourly.reduce((mx, h) => Math.max(mx, h.deficit), 0);

        const uniqueActive = new Set<string>();
        const unitMap = new Map<string, Set<string>>();
        const catSets: Record<StaffCategoryKey, Set<string>> = {
            tech_pool: new Set(),
            usg: new Set(),
            reception: new Set(),
            doctor: new Set(),
            nurse: new Set(),
            worker: new Set(),
            other: new Set(),
        };

        cur.segments.forEach(seg => {
            uniqueActive.add(seg.staffKey);
            catSets[seg.category].add(seg.staffKey);
            const unitKey = seg.location || 'General';
            if (!unitMap.has(unitKey)) unitMap.set(unitKey, new Set());
            unitMap.get(unitKey)!.add(seg.staffKey);
        });

        const unitBreakdown = Array.from(unitMap.entries())
            .map(([unit, set]) => ({ unit, count: set.size }))
            .sort((a, b) => b.count - a.count);

        // Group shifts into radiology modalities and dynamic named units (no generic "Other" bucket!)
        const modBuckets = new Map<
            ModalityKey,
            {
                customLabel?: string;
                allKeys: Set<string>;
                morningKeys: Set<string>;
                eveningKeys: Set<string>;
                nightKeys: Set<string>;
                rawUnits: Set<string>;
                staffNames: Map<string, string>;
                staffShifts: ActiveShiftInstance[];
            }
        >();

        const ensureBucket = (key: ModalityKey, customLabel?: string) => {
            if (!modBuckets.has(key)) {
                modBuckets.set(key, {
                    customLabel,
                    allKeys: new Set(),
                    morningKeys: new Set(),
                    eveningKeys: new Set(),
                    nightKeys: new Set(),
                    rawUnits: new Set(),
                    staffNames: new Map(),
                    staffShifts: [],
                });
            }
            const b = modBuckets.get(key)!;
            if (!b.customLabel && customLabel) b.customLabel = customLabel;
            return b;
        };

        const addToModBucket = (
            mKey: ModalityKey,
            inst: ActiveShiftInstance,
            customLabel?: string
        ) => {
            const bucket = ensureBucket(mKey, customLabel);
            bucket.allKeys.add(inst.staffKey);
            if (inst.location) bucket.rawUnits.add(inst.location);
            if (inst.name && !bucket.staffNames.has(inst.staffKey)) {
                bucket.staffNames.set(inst.staffKey, inst.name);
            }
            bucket.staffShifts.push(inst);
            // Period overlap: Night 00-08 (0..480), Morning 08-16 (480..960), Evening 16-24 (960..1440)
            if (inst.startMin < 480 && inst.endMin > 0) bucket.nightKeys.add(inst.staffKey);
            if (inst.startMin < 960 && inst.endMin > 480) bucket.morningKeys.add(inst.staffKey);
            if (inst.startMin < 1440 && inst.endMin > 960) bucket.eveningKeys.add(inst.staffKey);
        };

        todayInstances.forEach(inst => {
            if (isNightTimingLabel(inst.location)) {
                const noteMods = inst.note ? matchModalitiesInText(inst.note) : [];
                if (noteMods.length > 0) {
                    // Explicit modality written in note (e.g. "رنين" -> MRI, "CT" -> CT)
                    noteMods.forEach(mk => addToModBucket(mk, inst));
                } else if (inst.category === 'reception') {
                    addToModBucket('reception', inst);
                } else {
                    // Blank note in NIGHT timing column -> covers ALL active clinical imaging modalities
                    const universalInst: ActiveShiftInstance = { ...inst, isNightUniversal: true };
                    activeClinicalModalities.forEach((customLabel, mk) => {
                        addToModBucket(mk, universalInst, customLabel);
                    });
                }
                return;
            }
            const matches = classifyModalityEntries(inst.location, inst.source, inst.note);
            matches.forEach(({ key: mKey, label }) => {
                addToModBucket(mKey, inst, label);
            });
        });

        const orderMap = new Map<ModalityKey, number>();
        RADIOLOGY_MODALITIES.forEach((m, i) => orderMap.set(m.key, i));

        const modalityBreakdown: ModalityBreakdownEntry[] = Array.from(modBuckets.entries())
            .map(([key, b]) => {
                const meta = getModalityMeta(key, b.customLabel || Array.from(b.rawUnits)[0]);
                return {
                    key,
                    labelAr: meta.ar,
                    labelEn: meta.en,
                    color: meta.color,
                    icon: meta.icon,
                    totalUnique: b.allKeys.size,
                    morningCount: b.morningKeys.size,
                    eveningCount: b.eveningKeys.size,
                    nightCount: b.nightKeys.size,
                    rawUnits: Array.from(b.rawUnits),
                    staffNames: Array.from(b.staffNames.values()),
                    staffShifts: b.staffShifts,
                };
            })
            .sort((a, b) => {
                const oa = orderMap.get(a.key) ?? 999;
                const ob = orderMap.get(b.key) ?? 999;
                if (oa !== ob) return oa - ob;
                return a.labelAr.localeCompare(b.labelAr, 'ar');
            });

        return {
            date: dateStr,
            dayOfWeek: dow,
            dayMode: cur.dayMode,
            occasionLabel: cur.occasionLabel,
            hourly,
            shortageWindows,
            overlapWindows,
            shortageHoursCount,
            coveredHoursCount,
            minStaffCount: minStaffCount === Infinity ? 0 : minStaffCount,
            maxStaffCount,
            avgStaffCount,
            maxDeficit,
            uniqueActiveCount: uniqueActive.size,
            offStaff: cur.offStaff,
            unitBreakdown,
            modalityBreakdown,
            categoryCounts: {
                tech_pool: catSets.tech_pool.size,
                usg: catSets.usg.size,
                reception: catSets.reception.size,
                doctor: catSets.doctor.size,
                nurse: catSets.nurse.size,
                worker: catSets.worker.size,
                other: catSets.other.size,
            },
        };
    });
};

export interface FridayEntryShift {
    userId?: string;
    name: string;
    shiftLabel: string;
    startTime: string;
    endTime: string;
    note?: string;
}

/**
 * Extracts all scheduled Friday shifts for a single Friday date (YYYY-MM-DD),
 * supporting Ramadan Friday sheets (with fallback to regular Friday rows),
 * flexible date formats, positional fallback, and blank-time inference.
 */
export function getFridayShiftsForDate(params: {
    dateStr: string;
    fridayData?: FridayScheduleRow[];
    fridayColumns?: ScheduleColumn[];
    ramadanFridayData?: FridayScheduleRow[];
    ramadanFridayColumns?: ScheduleColumn[];
    ramadanStartDate?: string;
    ramadanEndDate?: string;
    fridayDatesInRange?: string[];
}): FridayEntryShift[] {
    const {
        dateStr,
        fridayData = [],
        fridayColumns = [],
        ramadanFridayData = [],
        ramadanFridayColumns = [],
        ramadanStartDate = '',
        ramadanEndDate = '',
        fridayDatesInRange = [],
    } = params;

    if (!dateStr) return [];
    const defaultYear = parseInt(dateStr.slice(0, 4), 10) || new Date().getFullYear();
    const results: FridayEntryShift[] = [];

    const extractFromRows = (rows: FridayScheduleRow[], columns: ScheduleColumn[], defaultFallback: string) => {
        const matched = matchRowsForTargetDate(rows, dateStr, defaultYear, {
            allowDayOnly: true,
            fridayDatesInRange,
        });
        matched.forEach(row => {
            const handledKeys = new Set<string>(['id', 'date', 'note', 'title', 'occasion']);

            const pushList = (list: VisualStaff[] | undefined, colTitle: string, colTime?: string) => {
                if (!list || !Array.isArray(list)) return;
                const fallbackBase =
                    colTime && colTime.trim()
                        ? colTime
                        : inferFallbackTimeForColumn(colTitle, undefined, defaultFallback);
                list.forEach(s => {
                    if (!s?.name || isPlaceholderStaffName(s.name)) return;
                    const effectiveFallback = inferFallbackTimeForColumn(colTitle, s.shiftType, fallbackBase);
                    const rawTime = s.time && s.time.trim() ? s.time : effectiveFallback;
                    const parsed = parseCoverageShifts(rawTime);
                    const effective =
                        parsed.length > 0
                            ? parsed
                            : parseCoverageShifts(effectiveFallback).length > 0
                            ? parseCoverageShifts(effectiveFallback)
                            : [{ start: '08:00', end: '16:00' }];
                    effective.forEach(sh => {
                        results.push({
                            userId: s.userId,
                            name: s.name.trim(),
                            shiftLabel: (colTitle || '').trim(),
                            startTime: sh.start,
                            endTime: sh.end,
                            note: s.note,
                        });
                    });
                });
            };

            columns.forEach(col => {
                handledKeys.add(col.id);
                pushList(row[col.id] as VisualStaff[] | undefined, col.title, col.time);
            });

            Object.keys(row).forEach(key => {
                if (handledKeys.has(key)) return;
                const val = row[key];
                if (!Array.isArray(val) || val.length === 0) return;
                const first = val[0];
                if (first && typeof first === 'object' && 'name' in first) {
                    pushList(val as VisualStaff[], key.toUpperCase());
                }
            });
        });
        return matched.length > 0;
    };

    const isRamadanFri = Boolean(
        ramadanFridayData.length > 0 &&
            ramadanStartDate &&
            ramadanEndDate &&
            dateStr >= ramadanStartDate &&
            dateStr <= ramadanEndDate
    );

    if (isRamadanFri) {
        const hadRamadanMatch = extractFromRows(ramadanFridayData, ramadanFridayColumns, '08:00 - 16:00');
        if (!hadRamadanMatch && fridayData.length > 0) {
            extractFromRows(fridayData, fridayColumns, '08:00 - 16:00');
        }
    } else if (fridayData.length > 0) {
        extractFromRows(fridayData, fridayColumns, '08:00 - 16:00');
    }

    return results;
}

export interface AggregatedModalitySummary {
    key: ModalityKey;
    labelAr: string;
    labelEn: string;
    color: string;
    icon: string;
    totalStaffDays: number;
    coveredDays: number;
    zeroDays: number;
    avgPerDay: number;
    maxPerDay: number;
    avgMorning: number;
    avgEvening: number;
    avgNight: number;
    rawUnits: string[];
}

export function aggregateModalitiesAcrossReports(
    reports: DailyCoverageReport[]
): AggregatedModalitySummary[] {
    if (!reports || reports.length === 0) return [];
    const totalDays = reports.length;
    const agg = new Map<
        ModalityKey,
        {
            labelAr?: string;
            labelEn?: string;
            color?: string;
            icon?: string;
            totalStaffDays: number;
            coveredDays: number;
            maxPerDay: number;
            sumMorning: number;
            sumEvening: number;
            sumNight: number;
            rawUnits: Set<string>;
        }
    >();

    reports.forEach(rep => {
        (rep.modalityBreakdown || []).forEach(m => {
            if (!agg.has(m.key)) {
                agg.set(m.key, {
                    labelAr: m.labelAr,
                    labelEn: m.labelEn,
                    color: m.color,
                    icon: m.icon,
                    totalStaffDays: 0,
                    coveredDays: 0,
                    maxPerDay: 0,
                    sumMorning: 0,
                    sumEvening: 0,
                    sumNight: 0,
                    rawUnits: new Set(),
                });
            }
            const cur = agg.get(m.key)!;
            cur.totalStaffDays += m.totalUnique;
            if (m.totalUnique > 0) cur.coveredDays += 1;
            cur.maxPerDay = Math.max(cur.maxPerDay, m.totalUnique);
            cur.sumMorning += m.morningCount;
            cur.sumEvening += m.eveningCount;
            cur.sumNight += m.nightCount;
            m.rawUnits.forEach(u => cur.rawUnits.add(u));
        });
    });

    const orderMap = new Map<ModalityKey, number>();
    RADIOLOGY_MODALITIES.forEach((m, i) => orderMap.set(m.key, i));

    return Array.from(agg.entries())
        .map(([key, d]) => {
            const meta = getModalityMeta(key, d.labelAr || Array.from(d.rawUnits)[0]);
            return {
                key,
                labelAr: d.labelAr || meta.ar,
                labelEn: d.labelEn || meta.en,
                color: d.color || meta.color,
                icon: d.icon || meta.icon,
                totalStaffDays: d.totalStaffDays,
                coveredDays: d.coveredDays,
                zeroDays: Math.max(0, totalDays - d.coveredDays),
                avgPerDay: Math.round((d.totalStaffDays / totalDays) * 10) / 10,
                maxPerDay: d.maxPerDay,
                avgMorning: Math.round((d.sumMorning / totalDays) * 10) / 10,
                avgEvening: Math.round((d.sumEvening / totalDays) * 10) / 10,
                avgNight: Math.round((d.sumNight / totalDays) * 10) / 10,
                rawUnits: Array.from(d.rawUnits),
            };
        })
        .sort((a, b) => {
            const oa = orderMap.get(a.key) ?? 999;
            const ob = orderMap.get(b.key) ?? 999;
            if (oa !== ob) return oa - ob;
            return a.labelAr.localeCompare(b.labelAr, 'ar');
        });
}

export type DeficitSolutionType =
    | 'call_off_staff'
    | 'reassign_surplus'
    | 'rotate_experienced'
    | 'extend_shift'
    | 'overtime_oncall';

export interface DeficitSolutionCandidate {
    staffKey: string;
    name: string;
    currentLocation?: string;
    shiftLabel?: string;
    experienced?: boolean;
}

export interface DeficitSolution {
    id: string;
    type: DeficitSolutionType;
    priority: 'high' | 'medium' | 'low';
    targetWindow: string;
    deficitCount: number;
    coversCount: number;
    titleAr: string;
    titleEn: string;
    detailAr: string;
    detailEn: string;
    candidates: DeficitSolutionCandidate[];
}

export interface ModalityHourlyStaffEntry extends ActiveShiftInstance {
    isSharedCoverage?: boolean;
    sharedFromLabel?: string;
}

export interface ModalityHourlyPoint {
    hour: number;
    hourLabel: string;
    shortLabel: string;
    period: 'night' | 'morning' | 'evening';
    ruleLabel?: string;
    directCount: number;
    sharedCount: number;
    count: number;
    target: number;
    deficit: number;
    status: 'shortage' | 'tight' | 'covered' | 'peak' | 'no_target';
    staff: ModalityHourlyStaffEntry[];
}

export interface ModalityDayStaffMember {
    staffKey: string;
    name: string;
    category: StaffCategoryKey;
    locations: string[];
    shifts: {
        shiftLabel: string;
        location: string;
        source: CoverageSourceType;
        startMin: number;
        endMin: number;
        isCarryOver?: boolean;
        isShortDay?: boolean;
    }[];
    worksMorning: boolean;
    worksEvening: boolean;
    worksNight: boolean;
}

export interface ModalityDayDetail {
    date: string;
    dayOfWeek: number;
    dayMode: DayModeType;
    occasionLabel?: string;
    hourly: ModalityHourlyPoint[];
    shortageWindows: ShortageWindow[];
    shortageHoursCount: number;
    coveredHoursCount: number;
    minCount: number;
    maxCount: number;
    avgCount: number;
    maxDeficit: number;
    uniqueStaffCount: number;
    morningCount: number;
    eveningCount: number;
    nightCount: number;
    rawUnits: string[];
    staffList: ModalityDayStaffMember[];
    morningStaff: ModalityDayStaffMember[];
    eveningStaff: ModalityDayStaffMember[];
    nightStaff: ModalityDayStaffMember[];
    solutions: DeficitSolution[];
}

export interface ModalityFrequentStaff {
    staffKey: string;
    name: string;
    category: StaffCategoryKey;
    daysCount: number;
    morningDays: number;
    eveningDays: number;
    nightDays: number;
    locations: string[];
}

export interface ModalityRecurringWindow {
    label: string;
    startHour: number;
    endHour: number;
    daysCount: number;
    maxDeficit: number;
    period: 'night' | 'morning' | 'evening' | 'mixed';
}

export interface ModalityPeriodSummary {
    days: ModalityDayDetail[];
    totalHours: number;
    coveredHours: number;
    shortageHours: number;
    shortageDays: number;
    zeroDays: number;
    readinessPct: number;
    avgActivePerDay: number;
    avgMorning: number;
    avgEvening: number;
    avgNight: number;
    peakCount: number;
    totalStaffDays: number;
    worstDay: ModalityDayDetail | null;
    frequentStaff: ModalityFrequentStaff[];
    recurringWindows: ModalityRecurringWindow[];
    summarySolutions: DeficitSolution[];
}

export interface ModalityDeepDiveResult {
    key: ModalityKey;
    meta: ModalityMeta;
    rules: ModalityTimeRule[];
    allRawUnits: string[];
    days: ModalityDayDetail[];
    activeDay: ModalityDayDetail | null;
    weekSummary: ModalityPeriodSummary;
    monthSummary: ModalityPeriodSummary;
}

const getPeriodLabelAr = (p: 'night' | 'morning' | 'evening' | 'mixed') =>
    p === 'morning' ? 'صباحي' : p === 'evening' ? 'مسائي' : p === 'night' ? 'ليلي' : 'متعدد الفترات';

const getPeriodLabelEn = (p: 'night' | 'morning' | 'evening' | 'mixed') =>
    p === 'morning' ? 'Morning' : p === 'evening' ? 'Evening' : p === 'night' ? 'Night' : 'Multi-period';

const buildDeficitSolutionsForDay = (
    modalityKey: ModalityKey,
    meta: ModalityMeta,
    dayReport: DailyCoverageReport,
    shortageWindows: ShortageWindow[],
    staffList: ModalityDayStaffMember[],
    frequentStaffKeys: Set<string>,
    allRules: ModalityTimeRulesMap,
    crossCoverageConfig?: CrossCoverageConfig
): DeficitSolution[] => {
    if (shortageWindows.length === 0) return [];
    const isFriday = dayReport.dayOfWeek === 5;
    const solutions: DeficitSolution[] = [];
    const currentModKeys = new Set(staffList.map(s => s.staffKey));

    // Strictly match role families and never cross-suggest between Cleaner, Reception/Services, and clinical units
    const lowerUnitLabel = `${modalityKey} ${meta.ar} ${meta.en}`.toLowerCase();
    const isCleanerUnit = /cleaner|cleaning|housekeeping|janitor|نظاف|عامل|عمال/.test(lowerUnitLabel);
    const isServicesUnit = /services|service|خدمات|خدمة|خدمه/.test(lowerUnitLabel);
    const isReceptionUnit = modalityKey === 'reception' || /reception|استقبال/.test(lowerUnitLabel);
    const isClinicalMod = !isCleanerUnit && !isReceptionUnit && !isServicesUnit;
    const isEligibleCategory = (cat: StaffCategoryKey) => {
        if (isCleanerUnit) return cat === 'worker';
        if (isReceptionUnit || isServicesUnit) return cat === 'reception';
        if (modalityKey === 'usg') return cat === 'usg' || cat === 'tech_pool' || cat === 'doctor';
        if (isClinicalMod) return cat === 'tech_pool' || cat === 'usg';
        return true;
    };

    // 1. Experienced staff who are on Weekly OFF today
    const eligibleOff = (dayReport.offStaff || []).filter(
        o => !currentModKeys.has(o.staffKey) && isEligibleCategory(o.category)
    );
    const experiencedOff = eligibleOff.filter(o => frequentStaffKeys.has(o.staffKey));
    const orderedOff = [...experiencedOff, ...eligibleOff.filter(o => !frequentStaffKeys.has(o.staffKey))];

    // Precompute other active modalities on this day for surplus/rotation lookup (respecting cross-coverage rules)
    const otherModalities = (dayReport.modalityBreakdown || []).filter(m =>
        canCrossCover(m.key, modalityKey, m.labelAr, meta.ar, crossCoverageConfig)
    );

    shortageWindows.forEach((win, winIdx) => {
        const wStartMin = win.startHour * 60;
        const wEndMin = win.endHour * 60;
        const rawPeriod = win.periodLabels.length === 1 ? win.periodLabels[0] : 'mixed';
        const primaryPeriod: 'night' | 'morning' | 'evening' | 'mixed' =
            rawPeriod === 'morning' || rawPeriod === 'evening' || rawPeriod === 'night' ? rawPeriod : 'mixed';
        let windowHasConcreteOption = false;

        // Option A: Reassign surplus staff from another modality active during these exact shortage hours
        const surplusCandidates: DeficitSolutionCandidate[] = [];
        const seenSurplus = new Set<string>();
        otherModalities.forEach(other => {
            if (other.key === 'reception' && isClinicalMod) return;
            const otherRules = getEffectiveTimeRules(other.key, allRules);

            // Check minimum concurrent surplus in the other modality across this shortage window
            let minOverlap = Infinity;
            let maxOtherTarget = 1;
            for (let h = win.startHour; h < win.endHour; h++) {
                const hs = h * 60;
                const he = (h + 1) * 60;
                const uniq = new Set<string>();
                (other.staffShifts || []).forEach(sh => {
                    if (sh.startMin < he && sh.endMin > hs) uniq.add(sh.staffKey);
                });
                const resolved = resolveHourRuleFromRules(otherRules, h, isFriday);
                maxOtherTarget = Math.max(maxOtherTarget, resolved.target);
                minOverlap = Math.min(minOverlap, uniq.size);
            }
            const minSafeKeep = Math.max(1, maxOtherTarget);

            if (minOverlap > minSafeKeep) {
                (other.staffShifts || []).forEach(sh => {
                    if (
                        seenSurplus.has(sh.staffKey) ||
                        currentModKeys.has(sh.staffKey) ||
                        !isEligibleCategory(sh.category)
                    ) {
                        return;
                    }
                    if (sh.startMin < wEndMin && sh.endMin > wStartMin) {
                        seenSurplus.add(sh.staffKey);
                        surplusCandidates.push({
                            staffKey: sh.staffKey,
                            name: sh.name,
                            currentLocation: `${other.labelAr} (${sh.location})`,
                            shiftLabel: sh.shiftLabel,
                            experienced: frequentStaffKeys.has(sh.staffKey),
                        });
                    }
                });
            }
        });

        surplusCandidates.sort((a, b) => Number(!!b.experienced) - Number(!!a.experienced));
        if (surplusCandidates.length > 0) {
            windowHasConcreteOption = true;
            const top = surplusCandidates.slice(0, 4);
            solutions.push({
                id: `surplus_${winIdx}`,
                type: 'reassign_surplus',
                priority: 'high',
                targetWindow: win.label,
                deficitCount: win.maxDeficit,
                coversCount: Math.min(win.maxDeficit, top.length),
                titleAr: `تغطية من فائض وحدة أخرى (${win.label})`,
                titleEn: `Reassign Surplus Staff (${win.label})`,
                detailAr: `يوجد موظفون في وحدات بها فائض متزامن مع فترة العجز (${getPeriodLabelAr(primaryPeriod)}) ويمكن إسناد ${Math.min(win.maxDeficit, top.length)} منهم مؤقتاً إلى «${meta.ar}» دون التأثير على وحداتهم.`,
                detailEn: `Staff are available in surplus units during ${win.label} (${getPeriodLabelEn(primaryPeriod)}) and ${Math.min(win.maxDeficit, top.length)} can temporarily cover ${meta.en} without creating a gap.`,
                candidates: top,
            });
        }

        // Option B: Experienced staff of this modality working elsewhere today (rotation rebalance)
        const experiencedElsewhere: DeficitSolutionCandidate[] = [];
        const seenExp = new Set<string>();
        otherModalities.forEach(other => {
            (other.staffShifts || []).forEach(sh => {
                if (
                    seenExp.has(sh.staffKey) ||
                    seenSurplus.has(sh.staffKey) ||
                    currentModKeys.has(sh.staffKey) ||
                    !frequentStaffKeys.has(sh.staffKey)
                ) {
                    return;
                }
                if (sh.startMin < wEndMin && sh.endMin > wStartMin) {
                    seenExp.add(sh.staffKey);
                    experiencedElsewhere.push({
                        staffKey: sh.staffKey,
                        name: sh.name,
                        currentLocation: `${other.labelAr} (${sh.location})`,
                        shiftLabel: sh.shiftLabel,
                        experienced: true,
                    });
                }
            });
        });
        if (experiencedElsewhere.length > 0) {
            windowHasConcreteOption = true;
            const top = experiencedElsewhere.slice(0, 4);
            solutions.push({
                id: `rotate_${winIdx}`,
                type: 'rotate_experienced',
                priority: 'medium',
                targetWindow: win.label,
                deficitCount: win.maxDeficit,
                coversCount: Math.min(win.maxDeficit, top.length),
                titleAr: `تبديل موظف خبرة في «${meta.ar}» (${win.label})`,
                titleEn: `Rotate Experienced ${meta.en} Staff (${win.label})`,
                detailAr: `هؤلاء الموظفون يداومون في «${meta.ar}» بأيام أخرى هذا الشهر وموجودون اليوم في أقسام أخرى بنفس الوقت؛ يمكن عمل تبديل داخلي (Swap) لتغطية النقص.`,
                detailEn: `These staff work in ${meta.en} on other days this month and are on duty elsewhere during ${win.label}; consider an internal swap.`,
                candidates: top,
            });
        }

        // Option C: Extend or shift an existing shift in THIS SAME modality adjacent to the shortage window
        const adjacentStaff: DeficitSolutionCandidate[] = [];
        const seenAdj = new Set<string>();
        staffList.forEach(st => {
            st.shifts.forEach(sh => {
                if (seenAdj.has(st.staffKey)) return;
                const endsNearStart = sh.endMin >= wStartMin - 120 && sh.endMin <= wStartMin && sh.endMin < wEndMin;
                const startsNearEnd = sh.startMin >= wEndMin && sh.startMin <= wEndMin + 120 && sh.startMin > wStartMin;
                if (endsNearStart || startsNearEnd) {
                    seenAdj.add(st.staffKey);
                    adjacentStaff.push({
                        staffKey: st.staffKey,
                        name: st.name,
                        currentLocation: sh.location,
                        shiftLabel: sh.shiftLabel,
                        experienced: true,
                    });
                }
            });
        });
        if (adjacentStaff.length > 0 && win.endHour - win.startHour <= 6) {
            windowHasConcreteOption = true;
            const hrs = win.endHour - win.startHour;
            solutions.push({
                id: `extend_${winIdx}`,
                type: 'extend_shift',
                priority: 'medium',
                targetWindow: win.label,
                deficitCount: win.maxDeficit,
                coversCount: Math.min(win.maxDeficit, adjacentStaff.length),
                titleAr: `تمديد / تعديل توقيت وردية قائمة (${win.label})`,
                titleEn: `Extend / Shift Existing Duty (${win.label})`,
                detailAr: `فجوة العجز قصيرة (${hrs} ${hrs === 1 ? 'ساعة' : 'ساعات'}) ومجاورة لوردية موظف موجود بالفعل في «${meta.ar}»؛ يمكن تمديدها أو ترحيل بدايتها/نهايتها مؤقتاً لسد الفجوة.`,
                detailEn: `The gap is short (${hrs}h) and directly adjacent to an active ${meta.en} shift; extend or stagger start/end time slightly to close it.`,
                candidates: adjacentStaff.slice(0, 4),
            });
        }

        // Option D: Call in Weekly OFF staff (only once per window, prioritizing experienced)
        if (orderedOff.length > 0) {
            windowHasConcreteOption = true;
            const topOff = orderedOff.slice(0, 5);
            solutions.push({
                id: `off_${winIdx}`,
                type: 'call_off_staff',
                priority: experiencedOff.length > 0 ? 'high' : 'medium',
                targetWindow: win.label,
                deficitCount: win.maxDeficit,
                coversCount: Math.min(win.maxDeficit, topOff.length),
                titleAr: `استبدال إجازة أسبوعية (OFF) أو إضافي (${win.label})`,
                titleEn: `Call-in Weekly OFF Staff (${win.label})`,
                detailAr:
                    experiencedOff.length > 0
                        ? `يوجد ${experiencedOff.length} موظف من ذوي الخبرة في «${meta.ar}» في يوم أوف اليوم؛ يمكن تكليفهم مع تعويض بيوم أوف بديل خلال نفس الأسبوع.`
                        : `يوجد ${topOff.length} موظف مؤهل في يوم أوف اليوم يمكن تكليفهم بتغطية «${meta.ar}» مع تعويض راحة بديلة.`,
                detailEn:
                    experiencedOff.length > 0
                        ? `${experiencedOff.length} experienced ${meta.en} staff are on Weekly OFF today and can cover with a replacement day off.`
                        : `${topOff.length} eligible staff are on Weekly OFF today and can cover ${meta.en} with a compensatory day off.`,
                candidates: topOff.map(o => ({
                    staffKey: o.staffKey,
                    name: o.name,
                    currentLocation: o.groupTitle || 'OFF',
                    experienced: frequentStaffKeys.has(o.staffKey),
                })),
            });
        }

        // Option E: Fallback On-call / Overtime when no internal coverage exists
        if (!windowHasConcreteOption) {
            solutions.push({
                id: `oncall_${winIdx}`,
                type: 'overtime_oncall',
                priority: 'high',
                targetWindow: win.label,
                deficitCount: win.maxDeficit,
                coversCount: win.maxDeficit,
                titleAr: `تكليف استدعاء (On-Call) أو عمل إضافي (${win.label})`,
                titleEn: `Assign On-Call / Overtime (${win.label})`,
                detailAr: `لا يوجد فائض متاح في الوحدات الأخرى أو موظفون في يوم أوف متوافقون مع وقت العجز (${win.label}). يوصى بتفعيل نداء الاستدعاء أو ساعات إضافية أو مراجعة الحد الأدنى المطلوب للفترة ${getPeriodLabelAr(primaryPeriod)}.`,
                detailEn: `No surplus unit staff or eligible OFF staff are available during ${win.label}. Activate on-call/overtime coverage or review the minimum target for this ${getPeriodLabelEn(primaryPeriod)} window.`,
                candidates: [],
            });
        }
    });

    // Deduplicate identical off-staff/oncall noise if many windows exist: keep top 8 highest-value
    const priorityRank = { high: 0, medium: 1, low: 2 };
    return solutions.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]).slice(0, 10);
};

const summarizeModalityDays = (
    days: ModalityDayDetail[],
    modalityKey: ModalityKey,
    rules: ModalityTimeRule[],
    fallbackLabel?: string
): ModalityPeriodSummary => {
    if (days.length === 0) {
        return {
            days: [],
            totalHours: 0,
            coveredHours: 0,
            shortageHours: 0,
            shortageDays: 0,
            zeroDays: 0,
            readinessPct: 100,
            avgActivePerDay: 0,
            avgMorning: 0,
            avgEvening: 0,
            avgNight: 0,
            peakCount: 0,
            totalStaffDays: 0,
            worstDay: null,
            frequentStaff: [],
            recurringWindows: [],
            summarySolutions: [],
        };
    }

    const totalHours = days.length * 24;
    const coveredHours = days.reduce((s, d) => s + d.coveredHoursCount, 0);
    const shortageHours = totalHours - coveredHours;
    const shortageDays = days.filter(d => d.shortageHoursCount > 0).length;
    const zeroDays = days.filter(d => d.uniqueStaffCount === 0).length;
    const readinessPct = totalHours > 0 ? Math.round((coveredHours / totalHours) * 100) : 100;
    const totalStaffDays = days.reduce((s, d) => s + d.uniqueStaffCount, 0);
    const avgActivePerDay = Math.round((totalStaffDays / days.length) * 10) / 10;
    const avgMorning = Math.round((days.reduce((s, d) => s + d.morningCount, 0) / days.length) * 10) / 10;
    const avgEvening = Math.round((days.reduce((s, d) => s + d.eveningCount, 0) / days.length) * 10) / 10;
    const avgNight = Math.round((days.reduce((s, d) => s + d.nightCount, 0) / days.length) * 10) / 10;
    const peakCount = days.reduce((mx, d) => Math.max(mx, d.maxCount), 0);

    let worstDay: ModalityDayDetail | null = null;
    days.forEach(d => {
        if (d.shortageHoursCount > 0) {
            if (
                !worstDay ||
                d.maxDeficit > worstDay.maxDeficit ||
                (d.maxDeficit === worstDay.maxDeficit && d.shortageHoursCount > worstDay.shortageHoursCount)
            ) {
                worstDay = d;
            }
        }
    });

    // Frequent staff roster
    const staffAgg = new Map<
        string,
        {
            staffKey: string;
            name: string;
            category: StaffCategoryKey;
            daysCount: number;
            morningDays: number;
            eveningDays: number;
            nightDays: number;
            locations: Set<string>;
        }
    >();
    days.forEach(d => {
        d.staffList.forEach(st => {
            if (!staffAgg.has(st.staffKey)) {
                staffAgg.set(st.staffKey, {
                    staffKey: st.staffKey,
                    name: st.name,
                    category: st.category,
                    daysCount: 0,
                    morningDays: 0,
                    eveningDays: 0,
                    nightDays: 0,
                    locations: new Set(),
                });
            }
            const cur = staffAgg.get(st.staffKey)!;
            cur.daysCount += 1;
            if (st.worksMorning) cur.morningDays += 1;
            if (st.worksEvening) cur.eveningDays += 1;
            if (st.worksNight) cur.nightDays += 1;
            st.locations.forEach(l => cur.locations.add(l));
        });
    });
    const frequentStaff: ModalityFrequentStaff[] = Array.from(staffAgg.values())
        .map(s => ({
            staffKey: s.staffKey,
            name: s.name,
            category: s.category,
            daysCount: s.daysCount,
            morningDays: s.morningDays,
            eveningDays: s.eveningDays,
            nightDays: s.nightDays,
            locations: Array.from(s.locations),
        }))
        .sort((a, b) => b.daysCount - a.daysCount);

    // Recurring shortage windows
    const winMap = new Map<
        string,
        { label: string; startHour: number; endHour: number; daysCount: number; maxDeficit: number; period: 'night' | 'morning' | 'evening' | 'mixed' }
    >();
    days.forEach(d => {
        d.shortageWindows.forEach(w => {
            const rawP = w.periodLabels.length === 1 ? w.periodLabels[0] : 'mixed';
            const p: 'night' | 'morning' | 'evening' | 'mixed' =
                rawP === 'morning' || rawP === 'evening' || rawP === 'night' ? rawP : 'mixed';
            if (!winMap.has(w.label)) {
                winMap.set(w.label, {
                    label: w.label,
                    startHour: w.startHour,
                    endHour: w.endHour,
                    daysCount: 0,
                    maxDeficit: 0,
                    period: p,
                });
            }
            const cur = winMap.get(w.label)!;
            cur.daysCount += 1;
            cur.maxDeficit = Math.max(cur.maxDeficit, w.maxDeficit);
        });
    });
    const recurringWindows = Array.from(winMap.values())
        .sort((a, b) => b.daysCount - a.daysCount || b.maxDeficit - a.maxDeficit)
        .slice(0, 6);

    // Period-level strategic solutions aggregated from shortage days
    const meta = getModalityMeta(modalityKey, fallbackLabel);
    const fridayMaxTarget = [0, 6, 12, 18].reduce(
        (mx, h) => Math.max(mx, resolveHourRuleFromRules(rules, h, true).target),
        0
    );
    const hasFridayRule = fridayMaxTarget > 0;
    const nightMaxTarget = [0, 2, 4, 6].reduce(
        (mx, h) => Math.max(mx, resolveHourRuleFromRules(rules, h, false).target),
        0
    );
    const hasNightRule = nightMaxTarget > 0;
    const summarySolutions: DeficitSolution[] = [];
    if (shortageHours > 0) {
        const morningGapDays = days.filter(d => d.hourly.some(h => h.period === 'morning' && h.deficit > 0)).length;
        const eveningGapDays = days.filter(d => d.hourly.some(h => h.period === 'evening' && h.deficit > 0)).length;
        const nightGapDays = days.filter(d => d.hourly.some(h => h.period === 'night' && h.deficit > 0)).length;
        const fridayGapDays = days.filter(d => d.dayOfWeek === 5 && d.shortageHoursCount > 0).length;

        if (recurringWindows.length > 0) {
            const topW = recurringWindows[0];
            summarySolutions.push({
                id: 'strat_top_window',
                type: 'extend_shift',
                priority: 'high',
                targetWindow: topW.label,
                deficitCount: topW.maxDeficit,
                coversCount: topW.maxDeficit,
                titleAr: `معالجة أكثر فترة يتكرر فيها العجز (${topW.label})`,
                titleEn: `Fix Top Recurring Gap (${topW.label})`,
                detailAr: `هذه الفترة تتكرر في ${topW.daysCount} يوم من أصل ${days.length} يوم (أقصى نقص ${topW.maxDeficit}). يوصى بإنشاء مناوبة ثابتة أو تعديل أوقات الوردية لتغطيتها بشكل دائم بدلاً من الحلول اليومية المؤقتة.`,
                detailEn: `This window falls short on ${topW.daysCount} of ${days.length} days (max deficit ${topW.maxDeficit}). Create a standing shift or adjust start/end times to close it permanently.`,
                candidates: [],
            });
        }

        const solutionTypeCounts = new Map<DeficitSolutionType, { count: number; staff: Map<string, DeficitSolutionCandidate> }>();
        days.forEach(d => {
            d.solutions.forEach(sol => {
                if (!solutionTypeCounts.has(sol.type)) {
                    solutionTypeCounts.set(sol.type, { count: 0, staff: new Map() });
                }
                const bucket = solutionTypeCounts.get(sol.type)!;
                bucket.count += 1;
                sol.candidates.forEach(c => {
                    if (!bucket.staff.has(c.staffKey)) bucket.staff.set(c.staffKey, c);
                });
            });
        });

        const surplusStats = solutionTypeCounts.get('reassign_surplus');
        if (surplusStats && surplusStats.count > 0) {
            summarySolutions.push({
                id: 'strat_surplus',
                type: 'reassign_surplus',
                priority: 'high',
                targetWindow: isArLabel(morningGapDays, eveningGapDays, nightGapDays),
                deficitCount: shortageDays,
                coversCount: surplusStats.staff.size,
                titleAr: `إعادة توزيع الفائض من الأقسام الأخرى (${surplusStats.count} فرصة)`,
                titleEn: `Cross-Unit Rebalancing (${surplusStats.count} opportunities)`,
                detailAr: `تم رصد ${surplusStats.count} حالة خلال الفترة يمكن فيها نقل موظف مؤقتاً من قسم آخر به فائض لتغطية عجز «${meta.ar}» دون التأثير على التغطية.`,
                detailEn: `Detected ${surplusStats.count} slots where surplus staff from other units can cover ${meta.en} gaps without hurting those units.`,
                candidates: Array.from(surplusStats.staff.values()).slice(0, 6),
            });
        }

        const offStats = solutionTypeCounts.get('call_off_staff');
        if (offStats && offStats.count > 0) {
            summarySolutions.push({
                id: 'strat_off',
                type: 'call_off_staff',
                priority: 'medium',
                targetWindow: `${shortageDays}d`,
                deficitCount: shortageDays,
                coversCount: offStats.staff.size,
                titleAr: `تدوير أيام الأوف (OFF) لسد ${shortageDays} أيام عجز`,
                titleEn: `Rebalance Rotating OFF Days (${shortageDays} gap days)`,
                detailAr: `إعادة جدولة أيام الراحة الأسبوعية للموظفين المسجلين في «${meta.ar}» لتجنب اجتماع أكثر من موظف أوف في نفس اليوم.`,
                detailEn: `Stagger weekly OFF days among ${meta.en} staff to prevent multiple overlapping days off during shortage periods.`,
                candidates: Array.from(offStats.staff.values()).slice(0, 6),
            });
        }

        if (fridayGapDays > 0 && hasFridayRule) {
            summarySolutions.push({
                id: 'strat_friday',
                type: 'overtime_oncall',
                priority: 'high',
                targetWindow: 'Friday',
                deficitCount: fridayMaxTarget,
                coversCount: fridayMaxTarget,
                titleAr: `تغطية جدول الجمعة لقسم «${meta.ar}» (${fridayGapDays} جمعة)`,
                titleEn: `Close Friday Coverage Gaps (${fridayGapDays} Fridays)`,
                detailAr: `يوجد عجز في ${fridayGapDays} يوم جمعة مقارنة بالحد الأدنى المحدد (${fridayMaxTarget}). أضف موظفاً في عمود «${meta.ar}» ضمن جدول الجمعة أو عدّل قاعدة الجمعة لهذا القسم.`,
                detailEn: `${fridayGapDays} Friday(s) fall below the target of ${fridayMaxTarget}. Assign staff in the Friday roster or adjust this modality's Friday rule.`,
                candidates: frequentStaff.slice(0, 4).map(f => ({
                    staffKey: f.staffKey,
                    name: f.name,
                    experienced: true,
                })),
            });
        }

        if (nightGapDays > 0 && hasNightRule) {
            summarySolutions.push({
                id: 'strat_night',
                type: 'overtime_oncall',
                priority: 'medium',
                targetWindow: '00:00 – 08:00',
                deficitCount: nightMaxTarget,
                coversCount: nightMaxTarget,
                titleAr: `تغطية الفترة الليلية (${nightGapDays} ليلة بها نقص)`,
                titleEn: `Night Shift Reinforcement (${nightGapDays} nights)`,
                detailAr: `تكرر النقص في الفترة الليلية (${nightGapDays} يوم). إذا كانت الوحدة تُغطى من شفت الليل المشترك، اختر «تغطية مشتركة من قسم آخر» في إعدادات الذروة أعلاه أو اجعل الحد الأدنى الليلي 0.`,
                detailEn: `Night coverage fell short on ${nightGapDays} day(s). If shared with Night Shift, link that backup unit in the Time Rules editor above or set night target to 0.`,
                candidates: frequentStaff.slice(0, 4).map(f => ({
                    staffKey: f.staffKey,
                    name: f.name,
                    experienced: true,
                })),
            });
        }
    }

    return {
        days,
        totalHours,
        coveredHours,
        shortageHours,
        shortageDays,
        zeroDays,
        readinessPct,
        avgActivePerDay,
        avgMorning,
        avgEvening,
        avgNight,
        peakCount,
        totalStaffDays,
        worstDay,
        frequentStaff,
        recurringWindows,
        summarySolutions,
    };
};

const isArLabel = (m: number, e: number, n: number) => {
    const parts: string[] = [];
    if (m > 0) parts.push(`ص:${m}`);
    if (e > 0) parts.push(`م:${e}`);
    if (n > 0) parts.push(`ل:${n}`);
    return parts.join(' · ') || '—';
};

export function computeModalityShortageSummary(
    reports: DailyCoverageReport[],
    modalityKey: ModalityKey,
    allRules: ModalityTimeRulesMap,
    crossCoverageConfig?: CrossCoverageConfig
): { shortageHours: number; shortageDays: number; hasActiveRules: boolean } {
    const rules = getEffectiveTimeRules(modalityKey, allRules);
    const hasActiveRules = rules.some(r => r.minRequired > 0);
    if (!hasActiveRules || reports.length === 0) {
        return { shortageHours: 0, shortageDays: 0, hasActiveRules };
    }
    let shortageHours = 0;
    let shortageDays = 0;
    reports.forEach(rep => {
        const isFriday = rep.dayOfWeek === 5;
        const entry = (rep.modalityBreakdown || []).find(m => m.key === modalityKey);
        const directShifts = entry?.staffShifts || [];
        let dayHasGap = false;
        for (let h = 0; h < 24; h++) {
            const resolved = resolveHourRuleFromRules(rules, h, isFriday);
            if (resolved.target <= 0) continue;
            const hStart = h * 60;
            const hEnd = (h + 1) * 60;
            const seen = new Set<string>();
            directShifts.forEach(sh => {
                if (sh.startMin < hEnd && sh.endMin > hStart) seen.add(sh.staffKey);
            });
            if (resolved.sharedFromUnits.length > 0) {
                resolved.sharedFromUnits.forEach(bk => {
                    if (!canCrossCover(bk, modalityKey, undefined, undefined, crossCoverageConfig)) return;
                    const backupEntry = (rep.modalityBreakdown || []).find(m => m.key === bk);
                    if (!backupEntry || !canCrossCover(bk, modalityKey, backupEntry.labelAr, undefined, crossCoverageConfig)) return;
                    (backupEntry.staffShifts || []).forEach(sh => {
                        if (sh.startMin < hEnd && sh.endMin > hStart) seen.add(sh.staffKey);
                    });
                });
            }
            if (seen.size < resolved.target) {
                shortageHours += 1;
                dayHasGap = true;
            }
        }
        if (dayHasGap) shortageDays += 1;
    });
    return { shortageHours, shortageDays, hasActiveRules };
}

export function analyzeModalityDeepDive(params: {
    modalityKey: ModalityKey;
    reports: DailyCoverageReport[];
    selectedDate: string;
    selectedWeekDates: string[];
    allRules: ModalityTimeRulesMap;
    crossCoverageConfig?: CrossCoverageConfig;
}): ModalityDeepDiveResult {
    const { modalityKey, reports, selectedDate, selectedWeekDates, allRules, crossCoverageConfig } = params;
    const rules = getEffectiveTimeRules(modalityKey, allRules);

    // Collect frequent staff, real display label, and raw units across the whole month for this modality
    const frequentStaffKeys = new Set<string>();
    const rawUnitsSet = new Set<string>();
    let discoveredLabel: string | undefined;
    reports.forEach(rep => {
        const entry = (rep.modalityBreakdown || []).find(m => m.key === modalityKey);
        if (!entry) return;
        if (!discoveredLabel && entry.labelAr) discoveredLabel = entry.labelAr;
        entry.rawUnits.forEach(u => rawUnitsSet.add(u));
        (entry.staffShifts || []).forEach(sh => frequentStaffKeys.add(sh.staffKey));
    });
    const meta = getModalityMeta(modalityKey, discoveredLabel || Array.from(rawUnitsSet)[0]);

    const days: ModalityDayDetail[] = reports.map(rep => {
        const isFriday = rep.dayOfWeek === 5;
        const entry = (rep.modalityBreakdown || []).find(m => m.key === modalityKey);
        const shifts: ActiveShiftInstance[] = entry?.staffShifts || [];

        const hourly: ModalityHourlyPoint[] = [];
        for (let h = 0; h < 24; h++) {
            const hStart = h * 60;
            const hEnd = (h + 1) * 60;
            const resolved = resolveHourRuleFromRules(rules, h, isFriday);

            const seen = new Map<string, ModalityHourlyStaffEntry>();
            let directCount = 0;
            let sharedCount = 0;

            shifts.forEach(sh => {
                if (sh.startMin < hEnd && sh.endMin > hStart && !seen.has(sh.staffKey)) {
                    seen.set(sh.staffKey, { ...sh, isSharedCoverage: false });
                    directCount += 1;
                }
            });

            // Include optional shared backup coverage configured by the user (respecting cross-coverage rules)
            if (resolved.sharedFromUnits.length > 0) {
                resolved.sharedFromUnits.forEach(bk => {
                    if (!canCrossCover(bk, modalityKey, undefined, meta.ar, crossCoverageConfig)) return;
                    const backupEntry = (rep.modalityBreakdown || []).find(m => m.key === bk);
                    if (!backupEntry || !canCrossCover(bk, modalityKey, backupEntry.labelAr, meta.ar, crossCoverageConfig)) return;
                    (backupEntry.staffShifts || []).forEach(sh => {
                        if (sh.startMin < hEnd && sh.endMin > hStart && !seen.has(sh.staffKey)) {
                            seen.set(sh.staffKey, {
                                ...sh,
                                isSharedCoverage: true,
                                sharedFromLabel: backupEntry.labelAr,
                            });
                            sharedCount += 1;
                        }
                    });
                });
            }

            const staffInHour = Array.from(seen.values());
            const period: 'night' | 'morning' | 'evening' = h < 8 ? 'night' : h < 16 ? 'morning' : 'evening';
            const target = resolved.target;
            const count = staffInHour.length;
            const deficit = target > 0 ? Math.max(0, target - count) : 0;

            let status: ModalityHourlyPoint['status'] = 'covered';
            if (target === 0) status = 'no_target';
            else if (count < target) status = 'shortage';
            else if (count === target) status = 'tight';
            else if (count >= target + 2) status = 'peak';

            hourly.push({
                hour: h,
                hourLabel: `${String(h).padStart(2, '0')}:00`,
                shortLabel: `${String(h).padStart(2, '0')}`,
                period,
                ruleLabel: resolved.label,
                directCount,
                sharedCount,
                count,
                target,
                deficit,
                status,
                staff: staffInHour,
            });
        }

        const shortageWindows: ShortageWindow[] = [];
        let curShortage: ShortageWindow | null = null;
        hourly.forEach(pt => {
            if (pt.deficit > 0) {
                if (!curShortage) {
                    curShortage = {
                        startHour: pt.hour,
                        endHour: pt.hour + 1,
                        label: formatHourRangeLabel(pt.hour, pt.hour + 1),
                        minCount: pt.count,
                        target: pt.target,
                        maxDeficit: pt.deficit,
                        periodLabels: [pt.period],
                    };
                } else {
                    curShortage.endHour = pt.hour + 1;
                    curShortage.label = formatHourRangeLabel(curShortage.startHour, curShortage.endHour);
                    curShortage.minCount = Math.min(curShortage.minCount, pt.count);
                    curShortage.target = Math.max(curShortage.target, pt.target);
                    curShortage.maxDeficit = Math.max(curShortage.maxDeficit, pt.deficit);
                    if (!curShortage.periodLabels.includes(pt.period)) {
                        curShortage.periodLabels.push(pt.period);
                    }
                }
            } else if (curShortage) {
                shortageWindows.push(curShortage);
                curShortage = null;
            }
        });
        if (curShortage) shortageWindows.push(curShortage);

        // Unique staff working directly in this modality today
        const staffMap = new Map<string, ModalityDayStaffMember>();
        shifts.forEach(sh => {
            if (!staffMap.has(sh.staffKey)) {
                staffMap.set(sh.staffKey, {
                    staffKey: sh.staffKey,
                    name: sh.name,
                    category: sh.category,
                    locations: [],
                    shifts: [],
                    worksMorning: false,
                    worksEvening: false,
                    worksNight: false,
                });
            }
            const item = staffMap.get(sh.staffKey)!;
            if (sh.location && !item.locations.includes(sh.location)) item.locations.push(sh.location);
            item.shifts.push({
                shiftLabel: sh.shiftLabel,
                location: sh.location,
                source: sh.source,
                startMin: sh.startMin,
                endMin: sh.endMin,
                isCarryOver: sh.isCarryOver,
                isShortDay: sh.isShortDay,
            });
            if (sh.startMin < 480 && sh.endMin > 0) item.worksNight = true;
            if (sh.startMin < 960 && sh.endMin > 480) item.worksMorning = true;
            if (sh.startMin < 1440 && sh.endMin > 960) item.worksEvening = true;
        });

        const staffList = Array.from(staffMap.values());
        const morningStaff = staffList.filter(s => s.worksMorning);
        const eveningStaff = staffList.filter(s => s.worksEvening);
        const nightStaff = staffList.filter(s => s.worksNight);

        const shortageHoursCount = hourly.filter(h => h.deficit > 0).length;
        const coveredHoursCount = 24 - shortageHoursCount;
        const minCount = hourly.reduce((mn, h) => Math.min(mn, h.count), Infinity);
        const maxCount = hourly.reduce((mx, h) => Math.max(mx, h.count), 0);
        const avgCount = Math.round((hourly.reduce((s, h) => s + h.count, 0) / 24) * 10) / 10;
        const maxDeficit = hourly.reduce((mx, h) => Math.max(mx, h.deficit), 0);

        const solutions = buildDeficitSolutionsForDay(
            modalityKey,
            meta,
            rep,
            shortageWindows,
            staffList,
            frequentStaffKeys,
            allRules,
            crossCoverageConfig
        );

        return {
            date: rep.date,
            dayOfWeek: rep.dayOfWeek,
            dayMode: rep.dayMode,
            occasionLabel: rep.occasionLabel,
            hourly,
            shortageWindows,
            shortageHoursCount,
            coveredHoursCount,
            minCount: minCount === Infinity ? 0 : minCount,
            maxCount,
            avgCount,
            maxDeficit,
            uniqueStaffCount: staffList.length,
            morningCount: morningStaff.length,
            eveningCount: eveningStaff.length,
            nightCount: nightStaff.length,
            rawUnits: entry?.rawUnits || [],
            staffList,
            morningStaff,
            eveningStaff,
            nightStaff,
            solutions,
        };
    });

    const activeDay = days.find(d => d.date === selectedDate) || days[0] || null;
    const weekSet = new Set(selectedWeekDates);
    const weekDays = weekSet.size > 0 ? days.filter(d => weekSet.has(d.date)) : days.slice(0, 7);

    return {
        key: modalityKey,
        meta,
        rules,
        allRawUnits: Array.from(rawUnitsSet),
        days,
        activeDay,
        weekSummary: summarizeModalityDays(weekDays, modalityKey, rules, meta.ar),
        monthSummary: summarizeModalityDays(days, modalityKey, rules, meta.ar),
    };
}

// --- Absence Risk & Single-Point-of-Failure (SPOF) Analysis ---

export interface AbsenceRiskStaffRef {
    staffKey: string;
    name: string;
    category: StaffCategoryKey;
}

export interface AbsenceRiskBackupCandidate {
    staffKey: string;
    name: string;
    category: StaffCategoryKey;
    source: 'off' | 'surplus';
    fromUnit?: string;
    experienced?: boolean;
}

export interface AbsenceFragileWindow {
    id: string;
    date: string;
    dayOfWeek: number;
    dayMode: DayModeType;
    unitKey: string;
    unitLabelAr: string;
    unitLabelEn: string;
    unitColor: string;
    isCategoryLevel: boolean;
    startHour: number;
    endHour: number;
    durationHours: number;
    label: string;
    minCount: number;
    target: number;
    status: 'already_short' | 'spof';
    soleStaff: AbsenceRiskStaffRef[];
    suggestedBackups: AbsenceRiskBackupCandidate[];
}

export interface KeyStaffRiskEntry {
    staffKey: string;
    name: string;
    category: StaffCategoryKey;
    criticalHours: number;
    criticalDays: number;
    affectedUnits: { key: string; labelAr: string; labelEn: string; color: string; hours: number }[];
    sampleWindows: {
        date: string;
        label: string;
        unitKey: string;
        unitLabelAr: string;
        unitLabelEn: string;
        isCategoryLevel: boolean;
        ratio: string;
        startHour: number;
    }[];
}

export interface AbsenceRiskDaySummary {
    date: string;
    dayOfWeek: number;
    spofHours: number;
    alreadyShortHours: number;
    affectedUnitsCount: number;
}

export interface AbsenceRiskReport {
    totalEvaluatedHours: number;
    alreadyShortHours: number;
    spofHours: number;
    safeHours: number;
    riskPct: number;
    categorySpofWindows: AbsenceFragileWindow[];
    unitSpofWindows: AbsenceFragileWindow[];
    alreadyShortWindows: AbsenceFragileWindow[];
    keyStaff: KeyStaffRiskEntry[];
    riskiestDays: AbsenceRiskDaySummary[];
}

const formatWindowLabelArEn = (startHour: number, endHour: number, isAr: boolean): string => {
    const startLbl = formatHour12Compact(startHour, isAr);
    const endLbl = formatHour12Compact(endHour % 24, isAr);
    return `${startLbl} – ${endLbl}`;
};

export function analyzeAbsenceRisk(params: {
    allReports: DailyCoverageReport[];
    unfilteredReports?: DailyCoverageReport[];
    scopeReports: DailyCoverageReport[];
    categoryFilter: CategoryFilterKey;
    allRules: ModalityTimeRulesMap;
    crossCoverageConfig?: CrossCoverageConfig;
    isAr?: boolean;
}): AbsenceRiskReport {
    const { allReports, unfilteredReports, scopeReports, categoryFilter, allRules, crossCoverageConfig, isAr = true } = params;
    const baseReports = unfilteredReports && unfilteredReports.length > 0 ? unfilteredReports : allReports;

    if (scopeReports.length === 0) {
        return {
            totalEvaluatedHours: 0,
            alreadyShortHours: 0,
            spofHours: 0,
            safeHours: 0,
            riskPct: 0,
            categorySpofWindows: [],
            unitSpofWindows: [],
            alreadyShortWindows: [],
            keyStaff: [],
            riskiestDays: [],
        };
    }

    // Build experience, metadata, and role-presence indices from unfiltered reports so headcounts are always accurate
    const unitExperience = new Map<string, Set<string>>();
    const unitRolesMap = new Map<string, Set<StaffCategoryKey>>();
    const unitMetaMap = new Map<string, { labelAr: string; labelEn: string; color: string }>();
    const unfilteredByDate = new Map<string, DailyCoverageReport>();

    baseReports.forEach(rep => {
        unfilteredByDate.set(rep.date, rep);
        (rep.modalityBreakdown || []).forEach(entry => {
            if (!unitMetaMap.has(entry.key)) {
                const meta = getModalityMeta(entry.key, entry.labelAr);
                unitMetaMap.set(entry.key, {
                    labelAr: entry.labelAr || meta.ar,
                    labelEn: entry.labelEn || meta.en,
                    color: entry.color || meta.color,
                });
            }
            let set = unitExperience.get(entry.key);
            if (!set) {
                set = new Set<string>();
                unitExperience.set(entry.key, set);
            }
            let rSet = unitRolesMap.get(entry.key);
            if (!rSet) {
                rSet = new Set<StaffCategoryKey>();
                unitRolesMap.set(entry.key, rSet);
            }
            (entry.staffShifts || []).forEach(sh => {
                set!.add(sh.staffKey);
                rSet!.add(sh.category);
            });
        });
    });

    // Also include any modality keys that have rules configured
    Object.keys(allRules || {}).forEach(k => {
        if (!unitMetaMap.has(k)) {
            const meta = getModalityMeta(k);
            unitMetaMap.set(k, { labelAr: meta.ar, labelEn: meta.en, color: meta.color });
        }
    });

    const activeModalityKeys = Array.from(unitMetaMap.keys()).filter(k => {
        const rules = getEffectiveTimeRules(k, allRules);
        return rules.some(r => r.minRequired > 0);
    });

    const unitBelongsToCategory = (modKey: string, cat: StaffCategoryKey): boolean => {
        const roles = unitRolesMap.get(modKey);
        const meta = unitMetaMap.get(modKey);
        const text = `${modKey} ${meta?.labelAr || ''} ${meta?.labelEn || ''}`.toLowerCase();
        const isCleanerUnit = /cleaner|cleaning|housekeeping|janitor|نظاف|عامل|عمال/.test(text);
        const isReceptionOrServices =
            modKey === 'reception' || /reception|services|service|استقبال|خدمات|خدمة|خدمه/.test(text);

        if (cat === 'tech_pool') {
            if (roles?.has('tech_pool')) return true;
            return !isCleanerUnit && !isReceptionOrServices && modKey !== 'usg';
        }
        if (cat === 'usg') {
            return modKey === 'usg' || Boolean(roles?.has('usg'));
        }
        if (cat === 'reception') {
            return isReceptionOrServices || Boolean(roles?.has('reception'));
        }
        if (cat === 'worker') {
            return isCleanerUnit || Boolean(roles?.has('worker'));
        }
        return Boolean(roles?.has(cat));
    };

    const relevantModalityKeys =
        categoryFilter === 'all'
            ? activeModalityKeys
            : activeModalityKeys.filter(k => unitBelongsToCategory(k, categoryFilter));

    // When a specific category has matching units (e.g. tech_pool), drive headline KPIs from those unit checks so totals match "All Categories"
    const useUnitsForTotals = categoryFilter === 'all' || relevantModalityKeys.length > 0;

    // When filtering a specific category, compute category-level fragility too
    const catMeta = categoryFilter !== 'all'
        ? STAFF_CATEGORIES.find(c => c.key === categoryFilter) || null
        : null;

    let totalEvaluatedHours = 0;
    let alreadyShortHours = 0;
    let spofHours = 0;
    let safeHours = 0;

    const categorySpofWindows: AbsenceFragileWindow[] = [];
    const unitSpofWindows: AbsenceFragileWindow[] = [];
    const alreadyShortWindows: AbsenceFragileWindow[] = [];

    const dayRiskMap = new Map<string, { dayOfWeek: number; spofHours: number; alreadyShortHours: number; units: Set<string> }>();
    const staffImpactMap = new Map<string, {
        staffKey: string;
        name: string;
        category: StaffCategoryKey;
        hours: number;
        days: Set<string>;
        units: Map<string, { key: string; labelAr: string; labelEn: string; color: string; hours: number }>;
        samples: KeyStaffRiskEntry['sampleWindows'];
    }>();

    const recordStaffImpact = (
        person: AbsenceRiskStaffRef,
        date: string,
        unitKey: string,
        unitLabelAr: string,
        unitLabelEn: string,
        unitColor: string,
        isCategoryLevel: boolean,
        hoursCount: number,
        winLabel: string,
        ratio: string,
        startHour: number
    ) => {
        let entry = staffImpactMap.get(person.staffKey);
        if (!entry) {
            entry = {
                staffKey: person.staffKey,
                name: person.name,
                category: person.category,
                hours: 0,
                days: new Set<string>(),
                units: new Map(),
                samples: [],
            };
            staffImpactMap.set(person.staffKey, entry);
        }
        entry.hours += hoursCount;
        entry.days.add(date);
        const uPrev = entry.units.get(unitKey);
        if (uPrev) uPrev.hours += hoursCount;
        else entry.units.set(unitKey, { key: unitKey, labelAr: unitLabelAr, labelEn: unitLabelEn, color: unitColor, hours: hoursCount });
        if (entry.samples.length < 12) {
            entry.samples.push({
                date,
                label: winLabel,
                unitKey,
                unitLabelAr,
                unitLabelEn,
                isCategoryLevel,
                ratio,
                startHour,
            });
        }
    };

    const ensureDayRisk = (date: string, dayOfWeek: number) => {
        let d = dayRiskMap.get(date);
        if (!d) {
            d = { dayOfWeek, spofHours: 0, alreadyShortHours: 0, units: new Set() };
            dayRiskMap.set(date, d);
        }
        return d;
    };

    const buildOffBackups = (
        rep: DailyCoverageReport,
        targetCategory: StaffCategoryKey | null,
        unitKey: string | null,
        excludeKeys: Set<string>
    ): AbsenceRiskBackupCandidate[] => {
        const expSet = unitKey ? unitExperience.get(unitKey) : undefined;
        const unitMeta = unitKey ? unitMetaMap.get(unitKey) : undefined;
        const uText = `${unitKey || ''} ${unitMeta?.labelAr || ''} ${unitMeta?.labelEn || ''}`.toLowerCase();
        const isCleanerUnit = /cleaner|cleaning|housekeeping|janitor|نظاف|عامل|عمال/.test(uText);
        const isReceptionOrServices =
            unitKey === 'reception' || /reception|services|service|استقبال|خدمات|خدمة|خدمه/.test(uText);
        const isIsolatedTarget = unitKey ? isIsolatedUnit(unitKey, unitMeta?.labelAr) : false;

        const candidates: AbsenceRiskBackupCandidate[] = [];
        (rep.offStaff || []).forEach(off => {
            if (excludeKeys.has(off.staffKey)) return;
            if (targetCategory) {
                if (off.category !== targetCategory) return;
            } else if (unitKey) {
                // Keep Cleaner, Reception/Services, and Clinical units strictly separated
                if (isCleanerUnit && off.category !== 'worker') return;
                if (isReceptionOrServices && off.category !== 'reception') return;
                if (!isCleanerUnit && !isReceptionOrServices && (off.category === 'worker' || off.category === 'reception')) return;
            }
            const experienced = expSet ? expSet.has(off.staffKey) : false;
            // For isolated standalone units (MRI, CT, Cath Lab, Cleaner, Reception, Services), only suggest staff experienced in that same unit
            if (isIsolatedTarget && expSet && expSet.size > 0 && !experienced) return;
            candidates.push({
                staffKey: off.staffKey,
                name: off.name,
                category: off.category,
                source: 'off',
                experienced,
            });
        });
        candidates.sort((a, b) => Number(Boolean(b.experienced)) - Number(Boolean(a.experienced)));
        return candidates.slice(0, 6);
    };

    const buildSurplusBackupsForUnit = (
        rep: DailyCoverageReport,
        targetUnitKey: string,
        startHour: number,
        endHour: number,
        excludeKeys: Set<string>
    ): AbsenceRiskBackupCandidate[] => {
        const expSet = unitExperience.get(targetUnitKey);
        const hStart = startHour * 60;
        const hEnd = endHour * 60;
        const found = new Map<string, AbsenceRiskBackupCandidate>();
        const isFriday = rep.dayOfWeek === 5;

        const targetMeta = unitMetaMap.get(targetUnitKey);

        (rep.modalityBreakdown || []).forEach(entry => {
            if (!canCrossCover(entry.key, targetUnitKey, entry.labelAr, targetMeta?.labelAr, crossCoverageConfig)) return;
            const otherRules = getEffectiveTimeRules(entry.key, allRules);
            const midHour = Math.floor((startHour + endHour - 1) / 2);
            const otherResolved = resolveHourRuleFromRules(otherRules, midHour, isFriday);
            const otherActive = (entry.staffShifts || []).filter(sh => sh.startMin < hEnd && sh.endMin > hStart);
            // Deduplicate by staffKey
            const uniqueActive = new Map<string, ActiveShiftInstance>();
            otherActive.forEach(sh => {
                if (!uniqueActive.has(sh.staffKey)) uniqueActive.set(sh.staffKey, sh);
            });
            // Only suggest from units that have at least 1 surplus over their target
            if (otherResolved.target > 0 && uniqueActive.size <= otherResolved.target) return;
            uniqueActive.forEach(sh => {
                if (excludeKeys.has(sh.staffKey) || found.has(sh.staffKey)) return;
                found.set(sh.staffKey, {
                    staffKey: sh.staffKey,
                    name: sh.name,
                    category: sh.category,
                    source: 'surplus',
                    fromUnit: isAr ? entry.labelAr : entry.labelEn,
                    experienced: expSet ? expSet.has(sh.staffKey) : false,
                });
            });
        });

        return Array.from(found.values())
            .sort((a, b) => Number(Boolean(b.experienced)) - Number(Boolean(a.experienced)))
            .slice(0, 4);
    };

    const mergeHourlyFlags = (
        date: string,
        dayOfWeek: number,
        dayMode: DayModeType,
        rep: DailyCoverageReport,
        unitKey: string,
        unitLabelAr: string,
        unitLabelEn: string,
        unitColor: string,
        isCategoryLevel: boolean,
        targetCategory: StaffCategoryKey | null,
        hourSlots: {
            hour: number;
            count: number;
            target: number;
            status: 'already_short' | 'spof' | 'safe';
            staff: AbsenceRiskStaffRef[];
        }[]
    ) => {
        let cur: {
            status: 'already_short' | 'spof';
            startHour: number;
            endHour: number;
            minCount: number;
            target: number;
            staffMap: Map<string, AbsenceRiskStaffRef>;
        } | null = null;

        const flush = () => {
            if (!cur) return;
            const durationHours = cur.endHour - cur.startHour;
            const label = formatWindowLabelArEn(cur.startHour, cur.endHour, isAr);
            const soleStaff = Array.from(cur.staffMap.values());
            const excludeSet = new Set(soleStaff.map(s => s.staffKey));

            const offBackups = buildOffBackups(
                rep,
                targetCategory,
                isCategoryLevel ? null : unitKey,
                excludeSet
            );
            const surplusBackups = isCategoryLevel
                ? []
                : buildSurplusBackupsForUnit(rep, unitKey, cur.startHour, cur.endHour, excludeSet);
            const suggestedBackups = [...surplusBackups, ...offBackups].slice(0, 6);

            const win: AbsenceFragileWindow = {
                id: `${date}_${unitKey}_${cur.status}_${cur.startHour}`,
                date,
                dayOfWeek,
                dayMode,
                unitKey,
                unitLabelAr,
                unitLabelEn,
                unitColor,
                isCategoryLevel,
                startHour: cur.startHour,
                endHour: cur.endHour,
                durationHours,
                label,
                minCount: cur.minCount,
                target: cur.target,
                status: cur.status,
                soleStaff,
                suggestedBackups,
            };

            if (cur.status === 'already_short') {
                alreadyShortWindows.push(win);
            } else {
                if (isCategoryLevel) categorySpofWindows.push(win);
                else unitSpofWindows.push(win);

                const ratio = `${cur.minCount}/${cur.target}`;
                soleStaff.forEach(person => {
                    recordStaffImpact(
                        person,
                        date,
                        unitKey,
                        unitLabelAr,
                        unitLabelEn,
                        unitColor,
                        isCategoryLevel,
                        durationHours,
                        label,
                        ratio,
                        cur!.startHour
                    );
                });
            }
            cur = null;
        };

        for (let i = 0; i < hourSlots.length; i++) {
            const slot = hourSlots[i];
            if (slot.status === 'safe') {
                flush();
                continue;
            }
            if (
                cur &&
                cur.status === slot.status &&
                cur.endHour === slot.hour &&
                cur.target === slot.target
            ) {
                cur.endHour = slot.hour + 1;
                cur.minCount = Math.min(cur.minCount, slot.count);
                slot.staff.forEach(s => {
                    if (!cur!.staffMap.has(s.staffKey)) cur!.staffMap.set(s.staffKey, s);
                });
            } else {
                flush();
                const sMap = new Map<string, AbsenceRiskStaffRef>();
                slot.staff.forEach(s => sMap.set(s.staffKey, s));
                cur = {
                    status: slot.status,
                    startHour: slot.hour,
                    endHour: slot.hour + 1,
                    minCount: slot.count,
                    target: slot.target,
                    staffMap: sMap,
                };
            }
        }
        flush();
    };

    // Main scan across scopeReports
    scopeReports.forEach(rep => {
        const isFriday = rep.dayOfWeek === 5;
        const dayRisk = ensureDayRisk(rep.date, rep.dayOfWeek);

        // 1) Category-level evaluation (when a specific role like Nurse is selected)
        if (categoryFilter !== 'all' && catMeta) {
            const catSlots: {
                hour: number;
                count: number;
                target: number;
                status: 'already_short' | 'spof' | 'safe';
                staff: AbsenceRiskStaffRef[];
            }[] = [];

            rep.hourly.forEach(pt => {
                if (pt.target <= 0) return;
                if (!useUnitsForTotals) totalEvaluatedHours += 1;
                let st: 'already_short' | 'spof' | 'safe' = 'safe';
                if (pt.totalCount < pt.target) {
                    st = 'already_short';
                    if (!useUnitsForTotals) {
                        alreadyShortHours += 1;
                        dayRisk.alreadyShortHours += 1;
                        dayRisk.units.add(`__cat_${categoryFilter}`);
                    }
                } else if (pt.totalCount === pt.target) {
                    st = 'spof';
                    if (!useUnitsForTotals) {
                        spofHours += 1;
                        dayRisk.spofHours += 1;
                        dayRisk.units.add(`__cat_${categoryFilter}`);
                    }
                } else if (!useUnitsForTotals) {
                    safeHours += 1;
                }
                const seen = new Map<string, AbsenceRiskStaffRef>();
                pt.staff.forEach(sh => {
                    if (!seen.has(sh.staffKey)) {
                        seen.set(sh.staffKey, { staffKey: sh.staffKey, name: sh.name, category: sh.category });
                    }
                });
                catSlots.push({
                    hour: pt.hour,
                    count: pt.totalCount,
                    target: pt.target,
                    status: st,
                    staff: Array.from(seen.values()),
                });
            });

            mergeHourlyFlags(
                rep.date,
                rep.dayOfWeek,
                rep.dayMode,
                rep,
                `__cat_${categoryFilter}`,
                `${catMeta.ar} (إجمالي الفئة)`,
                `${catMeta.en} (Total)`,
                catMeta.color,
                true,
                categoryFilter,
                catSlots
            );
        }

        // 2) Per-Modality / Unit evaluation using UNFILTERED true headcounts for all units belonging to the selected view
        const unitRep = unfilteredByDate.get(rep.date) || rep;
        relevantModalityKeys.forEach(modKey => {
            const rules = getEffectiveTimeRules(modKey, allRules);
            const entry = (unitRep.modalityBreakdown || []).find(m => m.key === modKey);
            const fallbackMeta = getModalityMeta(modKey);
            const meta = unitMetaMap.get(modKey) || {
                labelAr: fallbackMeta.ar,
                labelEn: fallbackMeta.en,
                color: fallbackMeta.color,
            };
            const directShifts = entry?.staffShifts || [];

            const unitSlots: {
                hour: number;
                count: number;
                target: number;
                status: 'already_short' | 'spof' | 'safe';
                staff: AbsenceRiskStaffRef[];
            }[] = [];

            for (let h = 0; h < 24; h++) {
                const resolved = resolveHourRuleFromRules(rules, h, isFriday);
                if (resolved.target <= 0) continue;
                const hStart = h * 60;
                const hEnd = (h + 1) * 60;
                const seen = new Map<string, AbsenceRiskStaffRef>();

                directShifts.forEach(sh => {
                    if (sh.startMin < hEnd && sh.endMin > hStart && !seen.has(sh.staffKey)) {
                        seen.set(sh.staffKey, { staffKey: sh.staffKey, name: sh.name, category: sh.category });
                    }
                });
                if (resolved.sharedFromUnits.length > 0) {
                    resolved.sharedFromUnits.forEach(bk => {
                        if (!canCrossCover(bk, modKey, undefined, meta.labelAr, crossCoverageConfig)) return;
                        const bEntry = (unitRep.modalityBreakdown || []).find(m => m.key === bk);
                        if (!bEntry || !canCrossCover(bk, modKey, bEntry.labelAr, meta.labelAr, crossCoverageConfig)) return;
                        (bEntry.staffShifts || []).forEach(sh => {
                            if (sh.startMin < hEnd && sh.endMin > hStart && !seen.has(sh.staffKey)) {
                                seen.set(sh.staffKey, { staffKey: sh.staffKey, name: sh.name, category: sh.category });
                            }
                        });
                    });
                }

                const effectiveCount = seen.size;
                let st: 'already_short' | 'spof' | 'safe' = 'safe';
                totalEvaluatedHours += 1;
                if (effectiveCount < resolved.target) {
                    st = 'already_short';
                    alreadyShortHours += 1;
                    dayRisk.alreadyShortHours += 1;
                    dayRisk.units.add(modKey);
                } else if (effectiveCount === resolved.target) {
                    st = 'spof';
                    spofHours += 1;
                    dayRisk.spofHours += 1;
                    dayRisk.units.add(modKey);
                } else {
                    safeHours += 1;
                }

                unitSlots.push({
                    hour: h,
                    count: effectiveCount,
                    target: resolved.target,
                    status: st,
                    staff: Array.from(seen.values()),
                });
            }

            mergeHourlyFlags(
                rep.date,
                rep.dayOfWeek,
                rep.dayMode,
                unitRep,
                modKey,
                meta.labelAr,
                meta.labelEn,
                meta.color,
                false,
                categoryFilter === 'all' ? null : categoryFilter,
                unitSlots
            );
        });
    });

    const keyStaff: KeyStaffRiskEntry[] = Array.from(staffImpactMap.values())
        .filter(item => categoryFilter === 'all' || item.category === categoryFilter)
        .map(item => ({
            staffKey: item.staffKey,
            name: item.name,
            category: item.category,
            criticalHours: item.hours,
            criticalDays: item.days.size,
            affectedUnits: Array.from(item.units.values()).sort((a, b) => b.hours - a.hours),
            sampleWindows: item.samples,
        }))
        .sort((a, b) => b.criticalHours - a.criticalHours || b.criticalDays - a.criticalDays);

    const riskiestDays: AbsenceRiskDaySummary[] = Array.from(dayRiskMap.entries())
        .map(([date, info]) => ({
            date,
            dayOfWeek: info.dayOfWeek,
            spofHours: info.spofHours,
            alreadyShortHours: info.alreadyShortHours,
            affectedUnitsCount: info.units.size,
        }))
        .filter(d => d.spofHours > 0 || d.alreadyShortHours > 0)
        .sort((a, b) => (b.alreadyShortHours * 2 + b.spofHours) - (a.alreadyShortHours * 2 + a.spofHours));

    const riskPct = totalEvaluatedHours > 0
        ? Math.round(((spofHours + alreadyShortHours) / totalEvaluatedHours) * 100)
        : 0;

    return {
        totalEvaluatedHours,
        alreadyShortHours,
        spofHours,
        safeHours,
        riskPct,
        categorySpofWindows,
        unitSpofWindows,
        alreadyShortWindows,
        keyStaff,
        riskiestDays,
    };
}



