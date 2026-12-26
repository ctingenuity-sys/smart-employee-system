import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    CommonDuty,
    ExtendedScheduleConfig,
    ExtendedShiftGroup,
    ExtendedDayAssignment,
    ExtendedStaffUnavailability,
    ExtendedTrimMode,
    FridayScheduleRow,
    ModalityColumn,
    ScheduleColumn,
    User,
} from '../../types';
import {
    DEFAULT_EXTENDED_GROUPS,
    computeShiftDurationHours,
    countUnavailabilityDays,
    enumerateDateRange,
    findUnavailabilityForDate,
    formatBilingualLeaveLabel,
    formatCompactShift,
    generateExtendedRotationSchedule,
    getSaudiWorkdaySlot,
    toMinutes,
    trimShiftToShortDay,
} from '../../utils/extendedScheduleGenerator';
import { PrintHeader, PrintFooter } from '../PrintLayout';
import { useLanguage } from '../../contexts/LanguageContext';
import { printExtendedRotationSchedule, ExtendedPrintGeneralRow } from '../../utils/schedulePrintGenerators';
import { FridayEntryShift, getFridayShiftsForDate, parseCoverageShifts } from '../../utils/coverageAnalytics';
import { normalizeStaffName } from '../../utils/staffUtils';
import RotationOptimizerModal from './RotationOptimizerModal';
import { buildCanonicalUnits, normalizeUnitKey } from '../../utils/extendedRotationOptimizer';

interface ExtendedRotationScheduleViewProps {
    config: ExtendedScheduleConfig;
    onChange: (next: ExtendedScheduleConfig) => void;
    isEditing: boolean;
    allUsers: User[];
    globalStartDate: string;
    globalEndDate: string;
    publishMonth: string;
    searchTerm?: string;
    generalColumns?: ModalityColumn[];
    commonDuties?: CommonDuty[];
    locations?: { id: string; name: string }[];
    generalAssignedMap?: Map<string, string>;
    onMoveFromGeneralToExtended?: (userId: string, targetGroupId: string) => void;
    onOpenStaffHistory?: (staffNameOrUser: string | any) => void;
    fridayData?: FridayScheduleRow[];
    fridayColumns?: ScheduleColumn[];
    ramadanFridayData?: FridayScheduleRow[];
    ramadanFridayColumns?: ScheduleColumn[];
    ramadanStartDate?: string;
    ramadanEndDate?: string;
}

const DAY_AR = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
const DAY_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const localizeExtendedText = (text: string | undefined, isAr: boolean): string => {
    if (!text) return '';
    const trimmed = text.trim();
    if (isAr) {
        if (
            trimmed === 'جدول الورديات الممتدة (10 ساعات + أوف دوّار)' ||
            trimmed === 'جدول الورديات الممتدة والأوف الدوّار' ||
            trimmed === 'Extended Shifts Schedule (10h + Rotating OFF)' ||
            trimmed === 'Extended Shifts & Rotating OFF Schedule' ||
            trimmed === 'Extended Shifts Schedule'
        ) {
            return 'جدول الورديات الممتدة';
        }
        if (trimmed === 'Extended Shifts Schedule (10h)') {
            return 'جدول الورديات الممتدة (10 ساعات)';
        }
        return text;
    }
    const map: Record<string, string> = {
        'جدول الورديات الممتدة': 'Extended Shifts Schedule',
        'جدول الورديات الممتدة (10 ساعات)': 'Extended Shifts Schedule (10h)',
        'جدول الورديات الممتدة (10 ساعات + أوف دوّار)': 'Extended Shifts Schedule',
        'جدول الورديات الممتدة والأوف الدوّار': 'Extended Shifts Schedule',
        'الصباح الممتد (9ص - 7م)': 'Extended Morning (9AM - 7PM)',
        'المساء والليل (5م - 3ص)': 'Evening & Night (5PM - 3AM)',
        'الفجر والضحى (2ص - 12ظ)': 'Dawn & Midday (2AM - 12PM)',
        'أوف أسبوعي دوّار': 'Weekly Rotating OFF',
        'أوف أسبوعي': 'Weekly OFF',
    };
    if (map[trimmed]) return map[trimmed];
    const reduced = trimmed.match(/^يوم مخفض\s*\((\d+(?:\.\d+)?)س\)$/);
    if (reduced) return `Reduced Day (${reduced[1]}h)`;
    const newGroup = trimmed.match(/^فترة جديدة\s*(\d+)$/);
    if (newGroup) return `New Shift Group ${newGroup[1]}`;
    return text;
};

const COMMON_MODALITY_SUGGESTIONS = [
    'CT Scan',
    'MRI',
    'Portable',
    'X-Ray',
    'ER',
    'Ultrasound',
    'Fluoroscopy',
    'Cath Lab',
    'Mammography',
];

const GROUP_COLOR_MAP: Record<
    string,
    { headerBg: string; border: string; badge: string; cell10: string; cell8: string }
> = {
    sky: {
        headerBg: 'bg-sky-50 border-sky-200 text-sky-900',
        border: 'border-sky-300',
        badge: 'bg-sky-600 text-white',
        cell10: 'bg-sky-50 text-sky-900 border-sky-200',
        cell8: 'bg-cyan-100 text-cyan-950 border-cyan-400',
    },
    indigo: {
        headerBg: 'bg-indigo-50 border-indigo-200 text-indigo-900',
        border: 'border-indigo-300',
        badge: 'bg-indigo-600 text-white',
        cell10: 'bg-indigo-50 text-indigo-900 border-indigo-200',
        cell8: 'bg-violet-100 text-violet-950 border-violet-400',
    },
    amber: {
        headerBg: 'bg-amber-50 border-amber-200 text-amber-900',
        border: 'border-amber-300',
        badge: 'bg-amber-600 text-white',
        cell10: 'bg-amber-50 text-amber-900 border-amber-200',
        cell8: 'bg-orange-100 text-orange-950 border-orange-400',
    },
    emerald: {
        headerBg: 'bg-emerald-50 border-emerald-200 text-emerald-900',
        border: 'border-emerald-300',
        badge: 'bg-emerald-600 text-white',
        cell10: 'bg-emerald-50 text-emerald-900 border-emerald-200',
        cell8: 'bg-teal-100 text-teal-950 border-teal-400',
    },
};

const COLOR_KEYS = ['sky', 'indigo', 'amber', 'emerald'];

const ExtendedRotationScheduleView: React.FC<ExtendedRotationScheduleViewProps> = ({
    config,
    onChange,
    isEditing,
    allUsers,
    globalStartDate,
    globalEndDate,
    publishMonth,
    searchTerm = '',
    generalColumns = [],
    commonDuties = [],
    locations = [],
    generalAssignedMap,
    onMoveFromGeneralToExtended,
    onOpenStaffHistory,
    fridayData = [],
    fridayColumns = [],
    ramadanFridayData = [],
    ramadanFridayColumns = [],
    ramadanStartDate = '',
    ramadanEndDate = '',
}) => {
    const { language, dir } = useLanguage();
    const isAr = language === 'ar' || dir === 'rtl';
    const dayLabels = isAr ? DAY_AR : DAY_EN;

    const [selectedCell, setSelectedCell] = useState<{ userId: string; dateStr: string } | null>(null);
    const [staffSearch, setStaffSearch] = useState<Record<string, string>>({});
    const [dragOverGroupId, setDragOverGroupId] = useState<string | null>(null);
    const [autoSyncOnEdit, setAutoSyncOnEdit] = useState<boolean>(true);
    const [hasPendingChanges, setHasPendingChanges] = useState<boolean>(false);
    const [generationFeedback, setGenerationFeedback] = useState<string | null>(null);
    const [dateRangeError, setDateRangeError] = useState<string | null>(null);
    const [blockedGeneralAlert, setBlockedGeneralAlert] = useState<{
        userId: string;
        userName: string;
        sectionTitle: string;
        targetGroupId: string;
    } | null>(null);

    const [showPrintModal, setShowPrintModal] = useState(false);
    const [printLayout, setPrintLayout] = useState<'full_month' | 'biweekly_split'>('full_month');
    const [printShowLoc, setPrintShowLoc] = useState(true);
    const [printShowTotals, setPrintShowTotals] = useState(true);
    const [printShowSigs, setPrintShowSigs] = useState(true);
    const [printGroupByShift, setPrintGroupByShift] = useState(true);
    const [printIncludeFriday, setPrintIncludeFriday] = useState(true);
    const [printIncludeGeneral, setPrintIncludeGeneral] = useState(true);
    const [showOptimizerModal, setShowOptimizerModal] = useState(false);
    const [showGeneralInMatrix, setShowGeneralInMatrix] = useState(true);
    const [matrixUnitFilters, setMatrixUnitFilters] = useState<string[]>([]);
    const [isUnitFilterOpen, setIsUnitFilterOpen] = useState(false);
    const unitFilterRef = useRef<HTMLDivElement | null>(null);
    const [showLeavePanel, setShowLeavePanel] = useState(false);
    const [leaveDraftKey, setLeaveDraftKey] = useState('');
    const [leaveDraftStart, setLeaveDraftStart] = useState('');
    const [leaveDraftEnd, setLeaveDraftEnd] = useState('');
    const [leaveDraftLabel, setLeaveDraftLabel] = useState('إجازة');
    const [leaveDraftNote, setLeaveDraftNote] = useState('');
    const [leaveDraftError, setLeaveDraftError] = useState<string | null>(null);

    useEffect(() => {
        if (!isUnitFilterOpen) return;
        const onDocClick = (ev: MouseEvent) => {
            if (unitFilterRef.current && !unitFilterRef.current.contains(ev.target as Node)) {
                setIsUnitFilterOpen(false);
            }
        };
        document.addEventListener('mousedown', onDocClick);
        return () => document.removeEventListener('mousedown', onDocClick);
    }, [isUnitFilterOpen]);

    useEffect(() => {
        const openPrint = () => {
            if (config.entries.length > 0) {
                setShowPrintModal(true);
            }
        };
        window.addEventListener('schedule-open-extended-print', openPrint);
        return () => window.removeEventListener('schedule-open-extended-print', openPrint);
    }, [config.entries.length]);

    const effectiveStart = config.startDate || globalStartDate;
    const effectiveEnd = config.endDate || globalEndDate;

    const allDates = useMemo(() => enumerateDateRange(effectiveStart, effectiveEnd), [effectiveStart, effectiveEnd]);

    const hasFridayData = fridayData.length > 0 || ramadanFridayData.length > 0;
    const fridayShiftsByDate = useMemo(() => {
        const map = new Map<string, FridayEntryShift[]>();
        if (!hasFridayData) return map;
        const friDates = allDates.filter(d => getSaudiWorkdaySlot(d) === -1);
        friDates.forEach(dStr => {
            const list = getFridayShiftsForDate({
                dateStr: dStr,
                fridayData,
                fridayColumns,
                ramadanFridayData,
                ramadanFridayColumns,
                ramadanStartDate,
                ramadanEndDate,
                fridayDatesInRange: friDates,
            });
            if (list.length > 0) map.set(dStr, list);
        });
        return map;
    }, [
        hasFridayData,
        allDates,
        fridayData,
        fridayColumns,
        ramadanFridayData,
        ramadanFridayColumns,
        ramadanStartDate,
        ramadanEndDate,
    ]);

    const getEntryFridayShifts = (entry: { userId?: string; name: string }, dStr: string): FridayEntryShift[] => {
        const allForDate = fridayShiftsByDate.get(dStr);
        if (!allForDate || allForDate.length === 0) return [];
        const normName = normalizeStaffName(entry.name);
        return allForDate.filter(sh => {
            if (entry.userId && sh.userId && entry.userId === sh.userId) return true;
            return Boolean(normName && normalizeStaffName(sh.name) === normName);
        });
    };

    const getShiftDurationHoursSafe = (startTime: string, endTime: string): number => {
        const s = toMinutes(startTime);
        const e = toMinutes(endTime);
        if (s === e) return 0;
        return Math.round((((e > s ? e - s : 1440 - s + e) / 60) * 10)) / 10;
    };

    const canonicalUnits = useMemo(
        () => buildCanonicalUnits(generalColumns, commonDuties, locations),
        [generalColumns, commonDuties, locations]
    );

    const canonicalUnitByKey = useMemo(() => {
        const m = new Map<string, (typeof canonicalUnits)[number]>();
        canonicalUnits.forEach(u => m.set(u.key, u));
        return m;
    }, [canonicalUnits]);

    const renderUnitSelectOptions = (currentVal: string, emptyLabel: string) => {
        const trimmed = (currentVal || '').trim();
        const inCanonical = !trimmed || canonicalUnits.some(u => u.label === trimmed);
        const genCols = canonicalUnits.filter(u => u.source === 'general_col');
        const duties = canonicalUnits.filter(u => u.source === 'common_duty');
        const locs = canonicalUnits.filter(u => u.source === 'location');
        return (
            <>
                <option value="">{emptyLabel}</option>
                {genCols.length > 0 && (
                    <optgroup label={isAr ? 'أماكن الجدول العام' : 'General Schedule Units'}>
                        {genCols.map(u => (
                            <option key={u.key} value={u.label}>
                                {u.label} {u.generalStaffCount > 0 ? `(${u.generalStaffCount} ${isAr ? 'عام' : 'Gen'})` : ''}
                            </option>
                        ))}
                    </optgroup>
                )}
                {duties.length > 0 && (
                    <optgroup label={isAr ? 'المناوبات المشتركة' : 'Common Duties'}>
                        {duties.map(u => (
                            <option key={u.key} value={u.label}>
                                {u.label} {u.generalStaffCount > 0 ? `(${u.generalStaffCount} ${isAr ? 'عام' : 'Gen'})` : ''}
                            </option>
                        ))}
                    </optgroup>
                )}
                {locs.length > 0 && (
                    <optgroup label={isAr ? 'أماكن الإعدادات' : 'Settings Locations'}>
                        {locs.map(u => (
                            <option key={u.key} value={u.label}>
                                {u.label}
                            </option>
                        ))}
                    </optgroup>
                )}
                {!inCanonical && (
                    <option value={trimmed}>{trimmed}</option>
                )}
            </>
        );
    };

    const locationSuggestions = useMemo(() => {
        const set = new Set<string>();
        canonicalUnits.forEach(u => set.add(u.label));
        COMMON_MODALITY_SUGGESTIONS.forEach(s => set.add(s));
        return Array.from(set);
    }, [canonicalUnits]);

    const assignedElsewhere = useMemo(() => {
        const map = new Map<string, string>();
        config.groups.forEach(g => {
            g.staffIds.forEach(uid => map.set(uid, g.id));
        });
        return map;
    }, [config.groups]);

    const totalTargetStaff = useMemo(
        () => config.groups.reduce((acc, g) => acc + (Number(g.targetCount) || 0), 0),
        [config.groups]
    );

    const totalAssignedStaff = useMemo(
        () => config.groups.reduce((acc, g) => acc + g.staffIds.length, 0),
        [config.groups]
    );

    const handleRegenerate = (overrideConfig?: ExtendedScheduleConfig, keepSelectedCell = false) => {
        const base = overrideConfig || config;
        const startCheck = base.startDate || globalStartDate;
        const endCheck = base.endDate || globalEndDate;
        if (!startCheck || !endCheck || startCheck > endCheck) {
            setDateRangeError(
                isAr
                    ? 'يرجى تحديد تاريخ بداية ونهاية صحيحين لتوليد الجدول.'
                    : 'Please specify a valid start and end date to generate the schedule.'
            );
            if (overrideConfig) {
                onChange(overrideConfig);
            }
            return;
        }
        setDateRangeError(null);
        const next = generateExtendedRotationSchedule(base, allUsers, globalStartDate, globalEndDate);
        onChange(next);
        setHasPendingChanges(false);
        setGenerationFeedback(
            next.entries.length > 0
                ? isAr
                    ? `تم توليد وتحديث الجدول بنجاح لـ ${next.entries.length} موظف`
                    : `Schedule successfully generated & updated for ${next.entries.length} staff`
                : isAr
                    ? 'تم تحديث إعدادات الجدول'
                    : 'Schedule settings updated'
        );
        if (!keepSelectedCell) {
            setSelectedCell(null);
        }
    };

    const applyConfigEdit = (
        nextConfig: ExtendedScheduleConfig,
        options?: { structural?: boolean }
    ) => {
        const isStructural = options?.structural ?? false;
        const hasExistingSchedule = nextConfig.entries.length > 0;
        const assignedCount = nextConfig.groups.reduce((acc, g) => acc + g.staffIds.length, 0);

        if (isStructural && autoSyncOnEdit && (hasExistingSchedule || assignedCount > 0)) {
            const startCheck = nextConfig.startDate || globalStartDate;
            const endCheck = nextConfig.endDate || globalEndDate;
            if (startCheck && endCheck && startCheck <= endCheck && hasExistingSchedule) {
                setDateRangeError(null);
                const regenerated = generateExtendedRotationSchedule(
                    nextConfig,
                    allUsers,
                    globalStartDate,
                    globalEndDate
                );
                onChange(regenerated);
                setHasPendingChanges(false);
                setGenerationFeedback(
                    regenerated.entries.length > 0
                        ? isAr
                            ? `تم تحديث الجدول تلقائياً لـ ${regenerated.entries.length} موظف`
                            : `Schedule auto-updated for ${regenerated.entries.length} staff`
                        : null
                );
                return;
            }
        }

        if (isStructural && hasExistingSchedule) {
            setHasPendingChanges(true);
        }
        onChange(nextConfig);
    };

    const handleUpdateGroup = (groupId: string, patch: Partial<ExtendedShiftGroup>) => {
        const nextGroups = config.groups.map(g => (g.id === groupId ? { ...g, ...patch } : g));
        const affectsSchedule =
            'startTime' in patch ||
            'endTime' in patch ||
            'trimPreference' in patch ||
            'defaultLocation' in patch ||
            'groupNote' in patch ||
            'title' in patch ||
            'targetCount' in patch;
        applyConfigEdit({ ...config, groups: nextGroups }, { structural: affectsSchedule });
    };

    const handleUpdateStaffMeta = (
        groupId: string,
        userId: string,
        field: 'location' | 'note',
        value: string
    ) => {
        const nextGroups = config.groups.map(g => {
            if (g.id !== groupId) return g;
            const currentMeta = g.staffMeta?.[userId] || {};
            return {
                ...g,
                staffMeta: {
                    ...(g.staffMeta || {}),
                    [userId]: {
                        ...currentMeta,
                        [field]: value,
                    },
                },
            };
        });

        // Immediately mirror update into generated entries so supervisor doesn't have to regenerate to keep edits
        const nextEntries = config.entries.map(entry => {
            if (entry.userId !== userId) return entry;
            const updatedEntry = {
                ...entry,
                ...(field === 'location' ? { defaultLocation: value } : { note: value }),
            };
            const nextDays: Record<string, ExtendedDayAssignment> = {};
            Object.entries(entry.days || {}).forEach(([dStr, assign]) => {
                if (assign.status === 'off' || assign.status === 'leave') {
                    nextDays[dStr] = assign;
                } else {
                    const updated: ExtendedDayAssignment = { ...assign };
                    if (field === 'location') {
                        if (value.trim()) updated.location = value.trim();
                        else delete updated.location;
                    } else {
                        const nextNote = value.trim() || (assign.status === 'work_8' ? (isAr ? `يوم مخفض (${assign.hours}س)` : `Reduced Day (${assign.hours}h)`) : '');
                        if (nextNote) updated.note = nextNote;
                        else delete updated.note;
                    }
                    nextDays[dStr] = updated;
                }
            });
            return { ...updatedEntry, days: nextDays };
        });

        onChange({ ...config, groups: nextGroups, entries: nextEntries });
    };

    const handleAddStaffToGroup = (groupId: string, userId: string) => {
        if (!userId) return;
        const generalSection = generalAssignedMap?.get(userId);
        if (generalSection) {
            const u = allUsers.find(x => x.id === userId);
            setBlockedGeneralAlert({
                userId,
                userName: u?.name || userId,
                sectionTitle: generalSection,
                targetGroupId: groupId,
            });
            return;
        }
        setBlockedGeneralAlert(null);

        let preservedMeta: { location?: string; note?: string } | undefined;
        config.groups.forEach(g => {
            if (g.staffMeta?.[userId]) {
                preservedMeta = g.staffMeta[userId];
            }
        });

        const nextGroups = config.groups.map(g => {
            const cleaned = g.staffIds.filter(id => id !== userId);
            const nextMeta = { ...(g.staffMeta || {}) };
            if (g.id === groupId) {
                if (preservedMeta) nextMeta[userId] = preservedMeta;
                return { ...g, staffIds: [...cleaned, userId], staffMeta: nextMeta };
            }
            delete nextMeta[userId];
            return { ...g, staffIds: cleaned, staffMeta: nextMeta };
        });
        applyConfigEdit({ ...config, enabled: true, groups: nextGroups }, { structural: true });
    };

    const handleGroupDragOver = (e: React.DragEvent, groupId: string) => {
        if (!isEditing) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        if (dragOverGroupId !== groupId) {
            setDragOverGroupId(groupId);
        }
    };

    const handleGroupDragLeave = (e: React.DragEvent, groupId: string) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            if (dragOverGroupId === groupId) {
                setDragOverGroupId(null);
            }
        }
    };

    const handleGroupDrop = (e: React.DragEvent, targetGroupId: string) => {
        if (!isEditing) return;
        e.preventDefault();
        e.stopPropagation();
        setDragOverGroupId(null);

        let droppedUserId = '';

        // 1. From StaffSidebar (application/react-dnd-staff)
        const rawStaff = e.dataTransfer.getData('application/react-dnd-staff');
        if (rawStaff) {
            try {
                const parsed = JSON.parse(rawStaff);
                if (parsed?.id) {
                    droppedUserId = parsed.id;
                } else if (parsed?.name) {
                    const found = allUsers.find(
                        u => (u.name || '').trim().toLowerCase() === String(parsed.name).trim().toLowerCase()
                    );
                    if (found) droppedUserId = found.id;
                }
            } catch {}
        }

        // 2. Plain text fallback
        if (!droppedUserId) {
            const plain = e.dataTransfer.getData('text/plain');
            if (plain) {
                const found = allUsers.find(
                    u => (u.name || '').trim().toLowerCase() === plain.trim().toLowerCase()
                );
                if (found) droppedUserId = found.id;
            }
        }

        if (droppedUserId) {
            handleAddStaffToGroup(targetGroupId, droppedUserId);
        }
    };

    const handleRemoveStaffFromGroup = (groupId: string, userId: string) => {
        const nextGroups = config.groups.map(g => {
            if (g.id !== groupId) return g;
            const nextMeta = { ...(g.staffMeta || {}) };
            delete nextMeta[userId];
            return {
                ...g,
                staffIds: g.staffIds.filter(id => id !== userId),
                staffMeta: nextMeta,
            };
        });
        const nextEntries = config.entries.filter(e => e.userId !== userId);
        applyConfigEdit(
            { ...config, groups: nextGroups, entries: nextEntries },
            { structural: true }
        );
    };

    const handleAddGroup = () => {
        const idx = config.groups.length;
        const newGrp: ExtendedShiftGroup = {
            id: `ext_${Date.now()}`,
            title: isAr ? `فترة جديدة ${idx + 1}` : `New Shift Group ${idx + 1}`,
            startTime: '09:00',
            endTime: '19:00',
            targetCount: 2,
            colorClass: COLOR_KEYS[idx % COLOR_KEYS.length],
            trimPreference: 'inherit',
            defaultLocation: '',
            groupNote: '',
            staffMeta: {},
            staffIds: [],
        };
        onChange({ ...config, enabled: true, groups: [...config.groups, newGrp] });
    };

    const handleRemoveGroup = (groupId: string) => {
        if (config.groups.length <= 1) return;
        applyConfigEdit(
            {
                ...config,
                groups: config.groups.filter(g => g.id !== groupId),
            },
            { structural: true }
        );
    };

    const handleResetPreset = () => {
        const currentPool = config.groups.flatMap(g => g.staffIds);
        const allMeta: Record<string, { location?: string; note?: string }> = {};
        config.groups.forEach(g => {
            Object.entries(g.staffMeta || {}).forEach(([uid, m]) => {
                allMeta[uid] = m;
            });
        });

        let cursor = 0;
        const presetGroups = DEFAULT_EXTENDED_GROUPS.map(g => {
            const slice = currentPool.slice(cursor, cursor + g.targetCount);
            cursor += slice.length;
            const sliceMeta: Record<string, { location?: string; note?: string }> = {};
            slice.forEach(uid => {
                if (allMeta[uid]) sliceMeta[uid] = allMeta[uid];
            });
            return { ...g, staffIds: slice, staffMeta: sliceMeta };
        });
        const nextCfg: ExtendedScheduleConfig = {
            ...config,
            enabled: true,
            groups: presetGroups,
        };
        handleRegenerate(nextCfg);
    };

    const handleCellMutation = (
        userId: string,
        dateStr: string,
        status: 'work_10' | 'work_8' | 'off' | 'leave',
        trimModeOverride?: ExtendedTrimMode,
        shiftGroupIdOverride?: string,
        locationOverride?: string,
        noteOverride?: string,
        leaveLabelOverride?: string
    ) => {
        const nextEntries = config.entries.map(entry => {
            if (entry.userId !== userId) return entry;
            const existing = entry.days[dateStr];
            const grpId = shiftGroupIdOverride || existing?.shiftGroupId || entry.initialGroupId;
            const grp = config.groups.find(g => g.id === grpId) || config.groups[0];
            if (!grp) return entry;

            const resolvedLocation =
                locationOverride !== undefined
                    ? locationOverride
                    : existing?.location ?? entry.defaultLocation ?? grp.defaultLocation;

            const resolvedNote =
                noteOverride !== undefined ? noteOverride : existing?.note;

            let nextDay: ExtendedDayAssignment;
            if (status === 'leave') {
                const lbl = (leaveLabelOverride ?? existing?.leaveLabel ?? (isAr ? 'إجازة' : 'Leave')).trim() || (isAr ? 'إجازة' : 'Leave');
                nextDay = {
                    shiftGroupId: grp.id,
                    shiftTitle: grp.title,
                    startTime: '',
                    endTime: '',
                    hours: 0,
                    status: 'leave',
                    leaveLabel: lbl,
                    note: noteOverride !== undefined ? noteOverride : (existing?.status === 'leave' ? existing.note : lbl),
                };
            } else if (status === 'off') {
                nextDay = {
                    shiftGroupId: grp.id,
                    shiftTitle: grp.title,
                    startTime: '',
                    endTime: '',
                    hours: 0,
                    status: 'off',
                    note: noteOverride !== undefined ? noteOverride : (isAr ? 'أوف أسبوعي' : 'Weekly OFF'),
                };
            } else if (status === 'work_8') {
                const effTrim: ExtendedTrimMode =
                    trimModeOverride ||
                    (grp.trimPreference && grp.trimPreference !== 'inherit'
                        ? grp.trimPreference
                        : config.trimPreference);
                const trimmed = trimShiftToShortDay(grp.startTime, grp.endTime, effTrim);
                const cleanLoc = resolvedLocation?.trim();
                nextDay = {
                    shiftGroupId: grp.id,
                    shiftTitle: grp.title,
                    startTime: trimmed.startTime,
                    endTime: trimmed.endTime,
                    hours: trimmed.hours,
                    status: 'work_8',
                    trimMode: effTrim,
                    ...(cleanLoc ? { location: cleanLoc } : {}),
                    note: resolvedNote?.trim() || (isAr ? `يوم مخفض (${trimmed.hours}س)` : `Reduced Day (${trimmed.hours}h)`),
                };
            } else {
                const fullHours = computeShiftDurationHours(grp.startTime, grp.endTime);
                const cleanLoc = resolvedLocation?.trim();
                const cleanNote = resolvedNote?.trim() || entry.note;
                nextDay = {
                    shiftGroupId: grp.id,
                    shiftTitle: grp.title,
                    startTime: grp.startTime,
                    endTime: grp.endTime,
                    hours: fullHours,
                    status: 'work_10',
                    ...(cleanLoc ? { location: cleanLoc } : {}),
                    ...(cleanNote ? { note: cleanNote } : {}),
                };
            }

            return {
                ...entry,
                days: {
                    ...entry.days,
                    [dateStr]: nextDay,
                },
            };
        });

        onChange({ ...config, enabled: true, entries: nextEntries });
    };

    const unavailabilities = useMemo(
        () => (Array.isArray(config.unavailabilities) ? config.unavailabilities : []),
        [config.unavailabilities]
    );

    const leaveQuickLabels = [
        'إجازة / Leave',
        'إجازة سنوية / Annual Leave',
        'إجازة مرضية / Sick Leave',
        'غير متاح / Unavailable',
        'دورة / مهمة (Training / Mission)',
    ];

    const leaveDraftDaysCount = useMemo(
        () => countUnavailabilityDays(leaveDraftStart, leaveDraftEnd),
        [leaveDraftStart, leaveDraftEnd]
    );

    const handleOpenLeaveForEmployee = (userId: string) => {
        setLeaveDraftKey(userId);
        if (!leaveDraftStart) setLeaveDraftStart(effectiveStart || '');
        if (!leaveDraftEnd) setLeaveDraftEnd(effectiveStart || '');
        setLeaveDraftError(null);
        setShowLeavePanel(true);
    };

    const handleAddUnavailability = () => {
        const key = leaveDraftKey.trim();
        if (!key) {
            setLeaveDraftError(isAr ? 'اختر الموظف أولاً.' : 'Please select an employee first.');
            return;
        }
        if (!leaveDraftStart || !leaveDraftEnd) {
            setLeaveDraftError(isAr ? 'حدد تاريخ البداية والنهاية.' : 'Select both start and end dates.');
            return;
        }
        if (leaveDraftStart > leaveDraftEnd) {
            setLeaveDraftError(isAr ? 'تاريخ النهاية يجب أن يكون بعد أو مساوياً للبداية.' : 'End date must be on or after start date.');
            return;
        }

        const extUser = config.entries.find(e => e.userId === key);
        const sysUser = allUsers.find(u => u.id === key);
        const genMatch = integratedGeneralRows.find(g => (g.userId || g.id) === key);
        const staffName = extUser?.name || sysUser?.name || genMatch?.name || key;
        const resolvedUserId = extUser?.userId || sysUser?.id || genMatch?.userId || undefined;
        const label = leaveDraftLabel.trim() || (isAr ? 'إجازة' : 'Leave');
        const note = leaveDraftNote.trim();

        const newItem: ExtendedStaffUnavailability = {
            id: `unavail_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            ...(resolvedUserId ? { userId: resolvedUserId } : {}),
            staffName,
            startDate: leaveDraftStart,
            endDate: leaveDraftEnd,
            label,
            ...(note ? { note } : {}),
        };

        const nextUnavailabilities = [...unavailabilities, newItem];

        // Apply immediately onto matching Extended Schedule entries for every Sat–Thu day in range
        const nextEntries = config.entries.map(entry => {
            const normEntry = normalizeStaffName(entry.name);
            const normTarget = normalizeStaffName(staffName);
            const matches =
                (resolvedUserId && entry.userId === resolvedUserId) ||
                Boolean(normEntry && normTarget && normEntry === normTarget);
            if (!matches) return entry;

            const nextDays = { ...entry.days };
            enumerateDateRange(leaveDraftStart, leaveDraftEnd).forEach(dStr => {
                if (getSaudiWorkdaySlot(dStr) === -1) return;
                const existing = nextDays[dStr];
                const grpId = existing?.shiftGroupId || entry.initialGroupId;
                const grp = config.groups.find(g => g.id === grpId) || config.groups[0];
                nextDays[dStr] = {
                    shiftGroupId: grp?.id || grpId,
                    shiftTitle: grp?.title || existing?.shiftTitle || '',
                    startTime: '',
                    endTime: '',
                    hours: 0,
                    status: 'leave',
                    leaveLabel: label,
                    note: note || label,
                };
            });
            return { ...entry, days: nextDays };
        });

        onChange({
            ...config,
            enabled: true,
            unavailabilities: nextUnavailabilities,
            entries: nextEntries,
        });

        setLeaveDraftError(null);
        setLeaveDraftNote('');
        const daysNum = countUnavailabilityDays(leaveDraftStart, leaveDraftEnd);
        setGenerationFeedback(
            isAr
                ? `تم تسجيل «${label}» للموظف ${staffName} (${daysNum} أيام: ${leaveDraftStart} ← ${leaveDraftEnd}).`
                : `Recorded "${label}" for ${staffName} (${daysNum} days: ${leaveDraftStart} → ${leaveDraftEnd}).`
        );
    };

    const handleRemoveUnavailability = (itemId: string) => {
        const nextUnavailabilities = unavailabilities.filter(u => u.id !== itemId);
        const nextCfg: ExtendedScheduleConfig = {
            ...config,
            unavailabilities: nextUnavailabilities,
        };
        if (totalAssignedStaff > 0 && effectiveStart && effectiveEnd && effectiveStart <= effectiveEnd) {
            const regenerated = generateExtendedRotationSchedule(nextCfg, allUsers, effectiveStart, effectiveEnd);
            onChange(regenerated);
        } else {
            onChange(nextCfg);
        }
    };

    const getEmployeeLeaveDaysCount = (staff: { userId?: string; name: string }): number => {
        let count = 0;
        allDates.forEach(dStr => {
            if (findUnavailabilityForDate(unavailabilities, staff, dStr)) count++;
        });
        return count;
    };

    // Build read-only General Schedule rows (deduplicated against Extended Schedule staff)
    // so supervisors see the ENTIRE day across every unit inside the final Extended Schedule view.
    const integratedGeneralRows = useMemo<ExtendedPrintGeneralRow[]>(() => {
        const extIds = new Set(config.entries.map(e => e.userId).filter(Boolean));
        const extNames = new Set(config.entries.map(e => normalizeStaffName(e.name)).filter(Boolean));
        const rows: ExtendedPrintGeneralRow[] = [];
        const seenKeys = new Set<string>();

        const pushList = (
            list: { name: string; userId?: string; time?: string; note?: string }[] | undefined,
            unitLabel: string,
            fallbackTime: string,
            prefix: string
        ) => {
            if (!Array.isArray(list)) return;
            list.forEach((st, idx) => {
                const rawName = (st?.name || '').trim();
                if (!rawName || /^[-_—–.]+$/.test(rawName) || /^(tbd|tba|empty|vacant|none)$/i.test(rawName)) {
                    return;
                }
                const normName = normalizeStaffName(rawName);
                if (st.userId && extIds.has(st.userId)) return;
                if (normName && extNames.has(normName)) return;

                const loc = (unitLabel || '').trim() || (isAr ? 'عام' : 'General');
                const dedupeKey = `${st.userId || normName}__${normalizeUnitKey(loc)}`;
                if (seenKeys.has(dedupeKey)) return;
                seenKeys.add(dedupeKey);

                const rawTime = st.time && st.time.trim() ? st.time : fallbackTime;
                const parsed = parseCoverageShifts(rawTime);
                const fallbackParsed = parsed.length > 0 ? parsed : parseCoverageShifts(fallbackTime);
                const effective =
                    fallbackParsed.length > 0
                        ? fallbackParsed
                        : [{ start: '08:00', end: '16:00' }];
                const shifts = effective.map(sh => ({
                    startTime: sh.start,
                    endTime: sh.end,
                    hours: getShiftDurationHoursSafe(sh.start, sh.end),
                }));
                const dailyHours = Math.round(shifts.reduce((s, x) => s + x.hours, 0) * 10) / 10;

                rows.push({
                    id: `${prefix}_${st.userId || normName}_${idx}`,
                    userId: st.userId,
                    name: rawName,
                    location: loc,
                    note: st.note,
                    shifts,
                    dailyHours,
                });
            });
        };

        generalColumns.forEach(col => {
            const fb = col.defaultTime && col.defaultTime.trim() ? col.defaultTime : '08:00 - 16:00';
            pushList(col.staff, col.title, fb, `gcol_${col.id}`);
        });
        commonDuties.forEach((duty, dIdx) => {
            const fb = duty.time && duty.time.trim() ? duty.time : '23:00 - 08:00';
            pushList(duty.staff, duty.section, fb, `gduty_${dIdx}`);
        });

        return rows;
    }, [generalColumns, commonDuties, config.entries, isAr]);

    const matrixFilterUnits = useMemo(() => {
        const map = new Map<string, { label: string; extCount: number; genCount: number }>();
        const ensure = (raw: string) => {
            const label = raw.trim();
            if (!label) return null;
            const key = normalizeUnitKey(label);
            if (!map.has(key)) map.set(key, { label, extCount: 0, genCount: 0 });
            return map.get(key)!;
        };

        config.entries.forEach(e => {
            const grp = config.groups.find(g => g.id === e.initialGroupId);
            const mainLoc = (e.defaultLocation || grp?.defaultLocation || '').trim();
            const seenForEmp = new Set<string>();
            if (mainLoc) {
                seenForEmp.add(normalizeUnitKey(mainLoc));
                ensure(mainLoc);
            }
            Object.values(e.days || {}).forEach(a => {
                if (a && a.status !== 'off' && a.status !== 'leave' && a.location && a.location.trim()) {
                    seenForEmp.add(normalizeUnitKey(a.location));
                    ensure(a.location);
                }
            });
            seenForEmp.forEach(k => {
                const rec = map.get(k);
                if (rec) rec.extCount += 1;
            });
        });

        integratedGeneralRows.forEach(r => {
            const rec = ensure(r.location);
            if (rec) rec.genCount += 1;
        });

        return Array.from(map.values());
    }, [config.entries, config.groups, integratedGeneralRows]);

    const activeUnitFilterKeys = useMemo(
        () => new Set(matrixUnitFilters.map(u => normalizeUnitKey(u))),
        [matrixUnitFilters]
    );

    const toggleMatrixUnitFilter = (label: string) => {
        const k = normalizeUnitKey(label);
        setMatrixUnitFilters(prev => {
            const exists = prev.some(x => normalizeUnitKey(x) === k);
            if (exists) return prev.filter(x => normalizeUnitKey(x) !== k);
            return [...prev, label];
        });
    };

    const filteredEntries = useMemo(() => {
        const term = searchTerm.trim().toLowerCase();
        const hasUnitFilter = activeUnitFilterKeys.size > 0;
        return config.entries.filter(e => {
            const grp = config.groups.find(g => g.id === e.initialGroupId);
            const mainLoc = (e.defaultLocation || grp?.defaultLocation || '').trim();
            if (term) {
                const matchText =
                    e.name.toLowerCase().includes(term) ||
                    mainLoc.toLowerCase().includes(term) ||
                    (e.note || '').toLowerCase().includes(term);
                if (!matchText) return false;
            }
            if (hasUnitFilter) {
                const matchMain = activeUnitFilterKeys.has(normalizeUnitKey(mainLoc));
                const matchAnyDay = Object.values(e.days || {}).some(
                    a => a && a.status !== 'off' && a.status !== 'leave' && activeUnitFilterKeys.has(normalizeUnitKey(a.location || mainLoc))
                );
                if (!matchMain && !matchAnyDay) return false;
            }
            return true;
        });
    }, [config.entries, config.groups, searchTerm, activeUnitFilterKeys]);

    const filteredGeneralRows = useMemo(() => {
        if (!showGeneralInMatrix) return [];
        const term = searchTerm.trim().toLowerCase();
        const hasUnitFilter = activeUnitFilterKeys.size > 0;
        return integratedGeneralRows.filter(r => {
            if (term) {
                const matchText =
                    r.name.toLowerCase().includes(term) ||
                    r.location.toLowerCase().includes(term) ||
                    (r.note || '').toLowerCase().includes(term);
                if (!matchText) return false;
            }
            if (hasUnitFilter && !activeUnitFilterKeys.has(normalizeUnitKey(r.location))) return false;
            return true;
        });
    }, [integratedGeneralRows, showGeneralInMatrix, searchTerm, activeUnitFilterKeys]);

    // Calculate daily coverage for footer (Extended + General when enabled, excluding leaves)
    const dailyStats = useMemo(() => {
        const stats: Record<
            string,
            { working: number; genWorking: number; off: number; leave: number; byGroup: Record<string, number> }
        > = {};
        allDates.forEach(d => {
            const byGroup: Record<string, number> = {};
            config.groups.forEach(g => (byGroup[g.id] = 0));
            let working = 0;
            let off = 0;
            let leave = 0;
            filteredEntries.forEach(e => {
                const assign = e.days[d];
                if (assign) {
                    if (assign.status === 'leave') {
                        leave++;
                        return;
                    }
                    if (assign.status === 'off') off++;
                    else {
                        working++;
                        byGroup[assign.shiftGroupId] = (byGroup[assign.shiftGroupId] || 0) + 1;
                    }
                    return;
                }
                const rangeLeave = findUnavailabilityForDate(unavailabilities, { userId: e.userId, name: e.name }, d);
                if (rangeLeave) leave++;
            });
            let genWorking = 0;
            if (getSaudiWorkdaySlot(d) !== -1) {
                filteredGeneralRows.forEach(gr => {
                    if (findUnavailabilityForDate(unavailabilities, { userId: gr.userId, name: gr.name }, d)) {
                        leave++;
                    } else {
                        genWorking++;
                    }
                });
            }
            stats[d] = { working, genWorking, off, leave, byGroup };
        });
        return stats;
    }, [allDates, filteredEntries, filteredGeneralRows, config.groups, unavailabilities]);

    const getGroupColor = (groupId: string) => {
        const grp = config.groups.find(g => g.id === groupId);
        return GROUP_COLOR_MAP[grp?.colorClass || 'sky'] || GROUP_COLOR_MAP.sky;
    };

    // Live hourly coverage & same-group OFF/SHORT collision diagnostics
    const rotationHealth = useMemo(() => {
        const satThuDates = allDates.filter(d => getSaudiWorkdaySlot(d) !== -1);
        if (satThuDates.length === 0 || config.entries.length === 0) {
            return {
                hasData: false,
                offShortCollisions: 0,
                doubleOffCollisions: 0,
                sampleIssue: '',
                hours: [] as Array<{ h: number; minTotal: number; maxTotal: number; minExt: number; gen: number }>,
            };
        }

        // 1) Detect same-group OFF+SHORT collisions and double-OFFs on all Sat–Thu dates
        let offShortCollisions = 0;
        let doubleOffCollisions = 0;
        let sampleIssue = '';
        const groupSizeMap = new Map<string, number>();
        config.entries.forEach(e => {
            groupSizeMap.set(e.initialGroupId, (groupSizeMap.get(e.initialGroupId) || 0) + 1);
        });

        for (const dStr of satThuDates) {
            const perGrp = new Map<string, { off: number; short: number; total: number; title: string }>();
            config.entries.forEach(e => {
                const a = e.days[dStr];
                if (!a) return;
                const cur = perGrp.get(a.shiftGroupId) || {
                    off: 0,
                    short: 0,
                    total: 0,
                    title: a.shiftTitle || config.groups.find(g => g.id === a.shiftGroupId)?.title || '',
                };
                cur.total++;
                if (a.status === 'off') cur.off++;
                else if (a.status === 'work_8') cur.short++;
                perGrp.set(a.shiftGroupId, cur);
            });

            perGrp.forEach((info, gId) => {
                const total = info.total || groupSizeMap.get(gId) || 0;
                if (info.off >= 2 && total <= 6) {
                    doubleOffCollisions++;
                    if (!sampleIssue) {
                        sampleIssue = isAr
                            ? `${dStr}: ${info.off} أوف في نفس اليوم بمجموعة «${info.title}»`
                            : `${dStr}: ${info.off} OFF together in "${info.title}"`;
                    }
                }
                if (info.off >= 1 && info.short >= 1 && total <= 5) {
                    offShortCollisions++;
                    if (!sampleIssue) {
                        sampleIssue = isAr
                            ? `${dStr}: أوف + يوم مخفّض (8س) معاً في «${info.title}»`
                            : `${dStr}: OFF + 8h short day colliding in "${info.title}"`;
                    }
                }
            });
        }

        // 2) Compute exact hourly headcount (0..23) across Sat–Thu for filtered staff (with overnight carry-over)
        const genByHourByDate = new Map<string, number[]>();
        satThuDates.forEach(dStr => genByHourByDate.set(dStr, Array(24).fill(0)));
        const genByHour = Array(24).fill(0);
        if (showGeneralInMatrix) {
            filteredGeneralRows.forEach(gr => {
                const coveredSet = new Set<number>();
                gr.shifts.forEach(sh => {
                    const sMin = toMinutes(sh.startTime);
                    const eRaw = toMinutes(sh.endTime);
                    if (sMin === eRaw) return;
                    const durMin = eRaw > sMin ? eRaw - sMin : 1440 - sMin + eRaw;
                    for (let m = sMin; m < sMin + durMin; m += 60) {
                        coveredSet.add(Math.floor(m / 60) % 24);
                    }
                    const endOffset = (sMin + durMin - 1) % 1440;
                    coveredSet.add(Math.floor(endOffset / 60) % 24);
                });
                coveredSet.forEach(h => { genByHour[h] += 1; });
                satThuDates.forEach(dStr => {
                    if (findUnavailabilityForDate(unavailabilities, { userId: gr.userId, name: gr.name }, dStr)) {
                        return;
                    }
                    const arr = genByHourByDate.get(dStr)!;
                    coveredSet.forEach(h => { arr[h] += 1; });
                });
            });
        }

        // Build per-date extended hourly matrix (including overnight carryover from previous calendar date)
        const extByDate = new Map<string, number[]>();
        satThuDates.forEach(dStr => extByDate.set(dStr, Array(24).fill(0)));

        const addSpan = (dateKey: string, startMin: number, endMin: number) => {
            const arr = extByDate.get(dateKey);
            if (!arr || endMin <= startMin) return;
            const hStart = Math.max(0, Math.floor(startMin / 60));
            const hEnd = Math.min(24, Math.ceil(endMin / 60));
            for (let h = hStart; h < hEnd; h++) arr[h] += 1;
        };

        filteredEntries.forEach(e => {
            allDates.forEach((dStr, idx) => {
                const a = e.days[dStr];
                if (!a || a.status === 'off' || a.status === 'leave' || !a.startTime || !a.endTime) return;
                const sMin = toMinutes(a.startTime);
                const eRaw = toMinutes(a.endTime);
                if (sMin === eRaw) return;
                if (eRaw > sMin) {
                    addSpan(dStr, sMin, Math.min(1440, eRaw));
                } else {
                    addSpan(dStr, sMin, 1440);
                    const nextDate = allDates[idx + 1];
                    if (nextDate && extByDate.has(nextDate)) {
                        addSpan(nextDate, 0, eRaw);
                    }
                }
            });
        });

        const hours = Array.from({ length: 24 }, (_, h) => {
            let minExt = Infinity;
            let minTotal = Infinity;
            let maxTotal = 0;
            satThuDates.forEach(dStr => {
                const vExt = extByDate.get(dStr)?.[h] ?? 0;
                const vGen = genByHourByDate.get(dStr)?.[h] ?? 0;
                const vTot = vExt + vGen;
                if (vExt < minExt) minExt = vExt;
                if (vTot < minTotal) minTotal = vTot;
                if (vTot > maxTotal) maxTotal = vTot;
            });
            const safeMinExt = minExt === Infinity ? 0 : minExt;
            const safeMinTotal = minTotal === Infinity ? 0 : minTotal;
            return {
                h,
                minExt: safeMinExt,
                gen: genByHour[h],
                minTotal: safeMinTotal,
                maxTotal,
            };
        });

        return {
            hasData: true,
            offShortCollisions,
            doubleOffCollisions,
            sampleIssue,
            hours,
        };
    }, [allDates, config.entries, config.groups, filteredEntries, filteredGeneralRows, showGeneralInMatrix, isAr, unavailabilities]);

    const selectedEntry = selectedCell
        ? config.entries.find(e => e.userId === selectedCell.userId)
        : undefined;
    const selectedDayAssign =
        selectedEntry && selectedCell ? selectedEntry.days[selectedCell.dateStr] : undefined;

    return (
        <div className="space-y-6" dir={dir}>
            {/* Shared Datalist for Location / Modality Suggestions */}
            <datalist id="extended-locations-list">
                {locationSuggestions.map(loc => (
                    <option key={loc} value={loc} />
                ))}
            </datalist>

            {/* Print Header when viewing or printing */}
            <div className="hidden print:block">
                <PrintHeader
                    title={localizeExtendedText(config.title, isAr) || (isAr ? 'جدول الورديات الممتدة' : 'Extended Shifts Schedule')}
                    subtitle={
                        isAr
                            ? `الفترة من ${effectiveStart} إلى ${effectiveEnd} — جدول الجمعة منفصل`
                            : `Period: ${effectiveStart} to ${effectiveEnd} — Friday roster managed separately`
                    }
                    month={publishMonth}
                />
            </div>

            {/* EDITOR CONTROLS (Hidden on Print & Read-Only Mode) */}
            {isEditing && (
                <div className="space-y-5 print:hidden">
                    {/* Top Enable & Rules Card */}
                    <div className="bg-gradient-to-br from-slate-50 to-indigo-50/40 border border-slate-200 rounded-2xl p-4 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
                                    <i className="fas fa-sync-alt"></i>
                                </div>
                                <div>
                                    <h3 className="text-sm font-black text-slate-800">
                                        {isAr
                                            ? 'جدول الورديات الممتدة (10 ساعات / 48 ساعة أسبوعياً)'
                                            : 'Extended Shifts Schedule (10h / 48h Weekly)'}
                                    </h3>
                                    <p className="text-[11px] font-semibold text-slate-500">
                                        {isAr
                                            ? 'يعمل بالتوازي مع الجدول العام (4 أيام × 10س + 1 يوم × 8س + 1 أوف دوّار من السبت للخميس، مع أماكن العمل والملاحظات)'
                                            : 'Runs alongside General Duty (4×10h + 1×8h + 1 Rotating OFF Sat–Thu, with assigned unit & notes)'}
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-center gap-2">
                                <label className="flex items-center gap-2 bg-white border border-slate-200 px-3 py-2 rounded-xl cursor-pointer select-none shadow-2xs">
                                    <input
                                        type="checkbox"
                                        checked={config.enabled}
                                        onChange={e => onChange({ ...config, enabled: e.target.checked })}
                                        className="w-4 h-4 text-indigo-600 rounded"
                                    />
                                    <span className="text-xs font-black text-slate-700">
                                        {isAr ? 'تفعيل هذا الجدول عند النشر' : 'Enable on Publish'}
                                    </span>
                                </label>
                                <button
                                    type="button"
                                    onClick={() => setShowOptimizerModal(true)}
                                    className="bg-gradient-to-l from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
                                    title={isAr ? 'مُقترح الروتيشن الذكي لحساب أفضل توزيع (12س / 10س / 8س / مختلط) لتحقيق أقل عدد تغطية' : 'Smart rotation optimizer for 12h / 10h / 8h / hybrid mixes'}
                                >
                                    <i className="fas fa-wand-magic-sparkles"></i>
                                    {isAr ? 'مُقترح الروتيشن الذكي' : 'Smart Optimizer'}
                                </button>
                                <button
                                    type="button"
                                    onClick={handleResetPreset}
                                    className="bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 px-3 py-2 rounded-xl text-xs font-black flex items-center gap-1.5"
                                    title={isAr ? 'إعادة ضبط القالب الافتراضي (4 صباح / 6 مساء / 2 فجر)' : 'Reset to default preset (4 Morning / 6 Evening / 2 Dawn)'}
                                >
                                    <i className="fas fa-magic text-indigo-500"></i>
                                    {isAr ? 'قالب 4 / 6 / 2' : '4 / 6 / 2 Preset'}
                                </button>
                            </div>
                        </div>

                        {/* Rule Controls */}
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-200/70">
                            <div>
                                <label className="block text-[11px] font-black text-slate-500 mb-1">
                                    {isAr ? 'عنوان الجدول' : 'Schedule Title'}
                                </label>
                                <input
                                    type="text"
                                    value={localizeExtendedText(config.title, isAr)}
                                    onChange={e => onChange({ ...config, title: e.target.value })}
                                    placeholder={isAr ? 'جدول الورديات الممتدة' : 'Extended Shifts Schedule'}
                                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-200"
                                />
                            </div>

                            <div>
                                <label className="block text-[11px] font-black text-slate-500 mb-1">
                                    {isAr ? 'تقليص الساعتين (يوم الـ 8 ساعات)' : '2-Hour Trim (8h Short Day)'}
                                </label>
                                <select
                                    value={config.trimPreference}
                                    onChange={e =>
                                        applyConfigEdit(
                                            {
                                                ...config,
                                                trimPreference: e.target.value as ExtendedTrimMode,
                                            },
                                            { structural: true }
                                        )
                                    }
                                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-black text-slate-800 outline-none focus:ring-2 focus:ring-indigo-200"
                                >
                                    <option value="trim_end">
                                        {isAr ? 'تقليص من نهاية الشفت (مثال: 9ص-5م / 5م-1ص)' : 'Trim Shift End (e.g. 9a-5p / 5p-1a)'}
                                    </option>
                                    <option value="trim_start">
                                        {isAr ? 'تقليص من بداية الشفت (مثال: 11ص-7م / 7م-3ص)' : 'Trim Shift Start (e.g. 11a-7p / 7p-3a)'}
                                    </option>
                                </select>
                            </div>

                            <div>
                                <label className="block text-[11px] font-black text-slate-500 mb-1">
                                    {isAr ? 'نظام المجموعات خلال الشهر' : 'Monthly Group Pattern'}
                                </label>
                                <select
                                    value={config.rotateGroupsWeekly ? 'rotate' : 'fixed'}
                                    onChange={e =>
                                        applyConfigEdit(
                                            {
                                                ...config,
                                                rotateGroupsWeekly: e.target.value === 'rotate',
                                            },
                                            { structural: true }
                                        )
                                    }
                                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-black text-slate-800 outline-none focus:ring-2 focus:ring-indigo-200"
                                >
                                    <option value="fixed">
                                        {isAr ? 'ثابت في نفس الدوام طوال الشهر (افتراضي)' : 'Fixed Shift All Month (Default)'}
                                    </option>
                                    <option value="rotate">
                                        {isAr ? 'تدوير المجموعات أسبوعياً (خيار احتياطي)' : 'Rotate Shift Groups Weekly (Backup)'}
                                    </option>
                                </select>
                            </div>

                            <div className="flex flex-col justify-end gap-1.5">
                                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={config.autoRotateOffDay}
                                        onChange={e =>
                                            applyConfigEdit(
                                                { ...config, autoRotateOffDay: e.target.checked },
                                                { structural: true }
                                            )
                                        }
                                        className="w-3.5 h-3.5 text-indigo-600 rounded"
                                    />
                                    {isAr ? 'روتيشن أوتوماتيكي ليوم الأوف' : 'Auto-rotate weekly OFF day'}
                                </label>
                                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={config.autoRotateShortDay}
                                        onChange={e =>
                                            applyConfigEdit(
                                                { ...config, autoRotateShortDay: e.target.checked },
                                                { structural: true }
                                            )
                                        }
                                        className="w-3.5 h-3.5 text-indigo-600 rounded"
                                    />
                                    {isAr ? 'تدوير يوم الـ 8 ساعات تلقائياً' : 'Auto-rotate 8h short day'}
                                </label>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/70">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="text-[11px] font-black text-slate-500">
                                    {isAr ? 'نطاق التوليد:' : 'Date Range:'}
                                </span>
                                <input
                                    type="date"
                                    value={effectiveStart}
                                    onChange={e => {
                                        const newStart = e.target.value;
                                        let nextEnd = effectiveEnd;
                                        if (newStart && (!nextEnd || newStart > nextEnd)) {
                                            const [yStr, mStr] = newStart.split('-');
                                            const lastDay = new Date(parseInt(yStr, 10), parseInt(mStr, 10), 0).getDate();
                                            nextEnd = `${yStr}-${mStr}-${String(lastDay).padStart(2, '0')}`;
                                        }
                                        setDateRangeError(null);
                                        applyConfigEdit(
                                            { ...config, startDate: newStart, endDate: nextEnd },
                                            { structural: true }
                                        );
                                    }}
                                    className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-700"
                                />
                                <span className="text-slate-400">{isAr ? '←' : '→'}</span>
                                <input
                                    type="date"
                                    value={effectiveEnd}
                                    onChange={e => {
                                        const newEnd = e.target.value;
                                        if (effectiveStart && newEnd && effectiveStart > newEnd) {
                                            setDateRangeError(
                                                isAr
                                                    ? 'تاريخ النهاية يجب أن يكون مساوياً أو بعد تاريخ البداية.'
                                                    : 'End date must be on or after the start date.'
                                            );
                                        } else {
                                            setDateRangeError(null);
                                        }
                                        applyConfigEdit(
                                            { ...config, startDate: effectiveStart, endDate: newEnd },
                                            { structural: true }
                                        );
                                    }}
                                    className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-700"
                                />
                                {(effectiveStart !== globalStartDate || effectiveEnd !== globalEndDate) &&
                                    globalStartDate &&
                                    globalEndDate && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setDateRangeError(null);
                                                const syncedCfg: ExtendedScheduleConfig = {
                                                    ...config,
                                                    startDate: globalStartDate,
                                                    endDate: globalEndDate,
                                                };
                                                if (totalAssignedStaff > 0) {
                                                    handleRegenerate(syncedCfg);
                                                } else {
                                                    onChange(syncedCfg);
                                                }
                                            }}
                                            className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-2.5 py-1 rounded-lg text-[11px] font-black"
                                            title={
                                                isAr
                                                    ? `توحيد النطاق مع تاريخ الشهر المحدد بالأعلى (${globalStartDate} إلى ${globalEndDate})`
                                                    : `Sync range with header dates (${globalStartDate} to ${globalEndDate})`
                                            }
                                        >
                                            <i className="fas fa-calendar-check me-1"></i>
                                            {isAr ? 'توحيد مع تاريخ الشهر' : 'Sync Month Dates'}
                                        </button>
                                    )}
                                <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-black text-slate-600 tabular-nums">
                                    {isAr
                                        ? `المعيّنون: ${totalAssignedStaff} / ${totalTargetStaff} موظف`
                                        : `Assigned: ${totalAssignedStaff} / ${totalTargetStaff} staff`}
                                </span>
                                <label
                                    className="flex items-center gap-1.5 bg-white border border-slate-200 px-2.5 py-1 rounded-lg cursor-pointer select-none"
                                    title={
                                        isAr
                                            ? 'عند تفعيله يتم تحديث الجدول تلقائياً بمجرد إضافة أو تعديل الأسماء أو الأوقات'
                                            : 'Automatically regenerate schedule when staff or shift rules change'
                                    }
                                >
                                    <input
                                        type="checkbox"
                                        checked={autoSyncOnEdit}
                                        onChange={e => setAutoSyncOnEdit(e.target.checked)}
                                        className="w-3.5 h-3.5 text-indigo-600 rounded"
                                    />
                                    <span className="text-[11px] font-bold text-slate-700">
                                        {isAr ? 'تحديث تلقائي مع كل تعديل' : 'Auto-sync on edit'}
                                    </span>
                                </label>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (!leaveDraftStart) setLeaveDraftStart(effectiveStart || '');
                                        if (!leaveDraftEnd) setLeaveDraftEnd(effectiveStart || '');
                                        setLeaveDraftError(null);
                                        setShowLeavePanel(v => !v);
                                    }}
                                    className={`border px-3 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors ${
                                        showLeavePanel || unavailabilities.length > 0
                                            ? 'bg-orange-50 border-orange-300 text-orange-900 hover:bg-orange-100'
                                            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                                    }`}
                                >
                                    <i className="fas fa-calendar-xmark text-orange-600"></i>
                                    {isAr ? 'الإجازات / غير متاح' : 'Leave / Unavailable'}
                                    {unavailabilities.length > 0 && (
                                        <span className="px-1.5 py-0.5 rounded-full bg-orange-600 text-white text-[9.5px] font-black tabular-nums leading-none">
                                            {unavailabilities.length}
                                        </span>
                                    )}
                                </button>
                                <button
                                    type="button"
                                    onClick={handleAddGroup}
                                    className="bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 px-3 py-2 rounded-xl text-xs font-black flex items-center gap-1.5"
                                >
                                    <i className="fas fa-plus"></i>
                                    {isAr ? 'إضافة فترة' : 'Add Shift Group'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleRegenerate()}
                                    disabled={totalAssignedStaff === 0}
                                    className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white px-4 py-2 rounded-xl text-xs font-black flex items-center gap-2 shadow-sm transition-all"
                                >
                                    <i className="fas fa-sync-alt"></i>
                                    {config.entries.length > 0
                                        ? isAr ? 'إعادة توليد الجدول' : 'Regenerate Schedule'
                                        : isAr ? 'توليد الجدول الأوتوماتيكي' : 'Generate Schedule'}
                                </button>
                            </div>
                        </div>

                        {/* Employee Leave & Unavailability Manager */}
                        {showLeavePanel && (
                            <div className="bg-orange-50/70 border border-orange-200 rounded-2xl p-3.5 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 text-xs font-black text-orange-950">
                                        <span className="w-6 h-6 rounded-lg bg-orange-600 text-white flex items-center justify-center text-[10px]">
                                            <i className="fas fa-calendar-xmark"></i>
                                        </span>
                                        <div>
                                            <div>{isAr ? 'تسجيل إجازات أو فترات عدم توفر الموظفين' : 'Employee Leave & Unavailability Ranges'}</div>
                                            <div className="text-[10px] font-semibold text-orange-800/80">
                                                {isAr
                                                    ? 'اختر الموظف وحدد الفترة (من – إلى) لتظهر تلقائياً في الجدول والطباعة وتُستبعد من التغطية.'
                                                    : 'Pick a staff member and date range to mark them unavailable in the table, print layout, and coverage math.'}
                                            </div>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setShowLeavePanel(false)}
                                        className="w-7 h-7 rounded-lg bg-white border border-orange-200 text-orange-700 hover:bg-orange-100 flex items-center justify-center cursor-pointer"
                                    >
                                        <i className="fas fa-times text-xs"></i>
                                    </button>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end bg-white border border-orange-200/80 rounded-xl p-2.5">
                                    <div className="md:col-span-3">
                                        <label className="block text-[10px] font-black text-slate-600 mb-1">
                                            {isAr ? 'الموظف' : 'Employee'}
                                        </label>
                                        <select
                                            value={leaveDraftKey}
                                            onChange={e => setLeaveDraftKey(e.target.value)}
                                            className="w-full bg-slate-50 border border-slate-200 focus:border-orange-400 rounded-lg px-2.5 py-1.5 text-[11px] font-black text-slate-800 outline-none cursor-pointer"
                                        >
                                            <option value="">{isAr ? '— اختر موظفاً —' : '— Select staff —'}</option>
                                            {config.groups.flatMap(g => g.staffIds).length > 0 && (
                                                <optgroup label={isAr ? 'موظفو الجدول الممتد' : 'Extended Schedule Staff'}>
                                                    {Array.from(new Set(config.groups.flatMap(g => g.staffIds))).map(uid => {
                                                        const u = allUsers.find(x => x.id === uid);
                                                        const entry = config.entries.find(e => e.userId === uid);
                                                        const nm = u?.name || entry?.name || uid;
                                                        return (
                                                            <option key={`ext_${uid}`} value={uid}>
                                                                {nm}
                                                            </option>
                                                        );
                                                    })}
                                                </optgroup>
                                            )}
                                            {integratedGeneralRows.length > 0 && (
                                                <optgroup label={isAr ? 'موظفو الجدول العام' : 'General Duty Staff'}>
                                                    {integratedGeneralRows.map(gr => (
                                                        <option key={`gen_${gr.id}`} value={gr.userId || gr.id}>
                                                            {gr.name} ({gr.location})
                                                        </option>
                                                    ))}
                                                </optgroup>
                                            )}
                                        </select>
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-[10px] font-black text-slate-600 mb-1">
                                            {isAr ? 'من تاريخ' : 'From'}
                                        </label>
                                        <input
                                            type="date"
                                            value={leaveDraftStart}
                                            onChange={e => {
                                                const v = e.target.value;
                                                setLeaveDraftStart(v);
                                                if (!leaveDraftEnd || (v && v > leaveDraftEnd)) setLeaveDraftEnd(v);
                                                setLeaveDraftError(null);
                                            }}
                                            className="w-full bg-slate-50 border border-slate-200 focus:border-orange-400 rounded-lg px-2 py-1.5 text-[11px] font-bold text-slate-800 outline-none"
                                        />
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="flex items-center justify-between text-[10px] font-black text-slate-600 mb-1">
                                            <span>{isAr ? 'إلى تاريخ' : 'To'}</span>
                                            {leaveDraftDaysCount > 0 && (
                                                <span className="text-orange-700 tabular-nums">
                                                    {leaveDraftDaysCount} {isAr ? (leaveDraftDaysCount === 1 ? 'يوم' : 'أيام') : (leaveDraftDaysCount === 1 ? 'day' : 'days')}
                                                </span>
                                            )}
                                        </label>
                                        <input
                                            type="date"
                                            value={leaveDraftEnd}
                                            onChange={e => {
                                                setLeaveDraftEnd(e.target.value);
                                                setLeaveDraftError(null);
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
                                            value={leaveDraftLabel}
                                            onChange={e => setLeaveDraftLabel(e.target.value)}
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
                                            value={leaveDraftNote}
                                            onChange={e => setLeaveDraftNote(e.target.value)}
                                            placeholder={isAr ? 'تفاصيل إضافية...' : 'Details...'}
                                            className="w-full bg-slate-50 border border-slate-200 focus:border-orange-400 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 outline-none"
                                        />
                                    </div>
                                    <div className="md:col-span-1">
                                        <button
                                            type="button"
                                            onClick={handleAddUnavailability}
                                            className="w-full bg-orange-600 hover:bg-orange-700 text-white px-2.5 py-1.5 rounded-lg text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer shadow-2xs"
                                        >
                                            <i className="fas fa-plus text-[10px]"></i>
                                            {isAr ? 'إضافة' : 'Add'}
                                        </button>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-[10px] font-black text-orange-900/70">
                                        {isAr ? 'اختيار سريع:' : 'Quick labels:'}
                                    </span>
                                    {leaveQuickLabels.map(lbl => (
                                        <button
                                            key={lbl}
                                            type="button"
                                            onClick={() => setLeaveDraftLabel(lbl)}
                                            className={`px-2 py-0.5 rounded-md text-[10px] font-black border cursor-pointer transition-colors ${
                                                leaveDraftLabel === lbl
                                                    ? 'bg-orange-600 text-white border-orange-700'
                                                    : 'bg-white text-orange-900 border-orange-200 hover:bg-orange-100'
                                            }`}
                                        >
                                            {lbl}
                                        </button>
                                    ))}
                                </div>

                                {leaveDraftError && (
                                    <div className="text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                                        <i className="fas fa-exclamation-circle"></i>
                                        {leaveDraftError}
                                    </div>
                                )}

                                {unavailabilities.length > 0 ? (
                                    <div className="space-y-1.5 max-h-44 overflow-y-auto">
                                        {unavailabilities.map(item => {
                                            const daysCount = countUnavailabilityDays(item.startDate, item.endDate);
                                            return (
                                                <div
                                                    key={item.id}
                                                    className="flex flex-wrap items-center justify-between gap-2 bg-white border border-orange-200 rounded-xl px-3 py-1.5 text-[11px]"
                                                >
                                                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                                                        <span className="font-black text-slate-900">{item.staffName}</span>
                                                        <span className="px-2 py-0.5 rounded-md bg-orange-100 border border-orange-300 text-orange-900 text-[9.5px] font-black">
                                                            {formatBilingualLeaveLabel(item.label)}
                                                        </span>
                                                        <span className="font-mono text-[10px] font-bold text-slate-600 tabular-nums">
                                                            {item.startDate} → {item.endDate}
                                                        </span>
                                                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[9.5px] font-black tabular-nums">
                                                            {daysCount} {isAr ? (daysCount === 1 ? 'يوم' : 'أيام') : (daysCount === 1 ? 'day' : 'days')}
                                                        </span>
                                                        {item.note && item.note !== item.label && (
                                                            <span className="text-[10px] text-slate-500 font-semibold truncate max-w-[180px]" title={item.note}>
                                                                ({item.note})
                                                            </span>
                                                        )}
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveUnavailability(item.id)}
                                                        className="px-2 py-0.5 rounded-md text-rose-600 hover:bg-rose-50 text-[10px] font-black cursor-pointer inline-flex items-center gap-1"
                                                        title={isAr ? 'حذف الإجازة وإرجاع دوام الموظف' : 'Remove leave and restore shifts'}
                                                    >
                                                        <i className="fas fa-trash-alt text-[9px]"></i>
                                                        {isAr ? 'حذف' : 'Remove'}
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="text-[10.5px] font-semibold text-orange-800/70 text-center py-2">
                                        {isAr
                                            ? 'لا توجد إجازات مسجّلة حالياً في هذا الجدول.'
                                            : 'No leave or unavailability periods recorded yet.'}
                                    </div>
                                )}
                            </div>
                        )}

                        {(dateRangeError || generationFeedback) && (
                            <div
                                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-between gap-2 ${
                                    dateRangeError
                                        ? 'bg-rose-50 border border-rose-200 text-rose-700'
                                        : 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                                }`}
                            >
                                <span className="flex items-center gap-2">
                                    <i
                                        className={`fas ${
                                            dateRangeError ? 'fa-exclamation-triangle' : 'fa-check-circle'
                                        }`}
                                    ></i>
                                    {dateRangeError || generationFeedback}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setDateRangeError(null);
                                        setGenerationFeedback(null);
                                    }}
                                    className="text-xs opacity-60 hover:opacity-100"
                                >
                                    <i className="fas fa-times"></i>
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Blocked General Schedule Conflict Alert */}
                    {blockedGeneralAlert && (
                        <div className="bg-rose-50 border border-rose-300 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2 text-xs font-black text-rose-900">
                                <i className="fas fa-ban text-rose-600"></i>
                                <span>
                                    {isAr
                                        ? `لا يمكن إضافة «${blockedGeneralAlert.userName}» هنا لأنه مضاف حالياً في الجدول العام (${blockedGeneralAlert.sectionTitle}).`
                                        : `Cannot add "${blockedGeneralAlert.userName}" here because they are currently assigned in General Duty (${blockedGeneralAlert.sectionTitle}).`}
                                </span>
                            </div>
                            <div className="flex items-center gap-2">
                                {onMoveFromGeneralToExtended && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            onMoveFromGeneralToExtended(
                                                blockedGeneralAlert.userId,
                                                blockedGeneralAlert.targetGroupId
                                            );
                                            setBlockedGeneralAlert(null);
                                        }}
                                        className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5"
                                    >
                                        <i className="fas fa-exchange-alt"></i>
                                        {isAr ? 'نقل من الجدول العام إلى هذه الفترة' : 'Move from General Duty'}
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setBlockedGeneralAlert(null)}
                                    className="text-rose-500 hover:text-rose-700 text-xs font-bold px-2"
                                >
                                    {isAr ? 'إغلاق' : 'Close'}
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Groups Configuration Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {config.groups.map(grp => {
                            const theme = GROUP_COLOR_MAP[grp.colorClass || 'sky'] || GROUP_COLOR_MAP.sky;
                            const duration = computeShiftDurationHours(grp.startTime, grp.endTime);
                            const q = (staffSearch[grp.id] || '').trim().toLowerCase();
                            const availableUsers = allUsers.filter(u => {
                                const assignedGrp = assignedElsewhere.get(u.id);
                                if (assignedGrp) return false;
                                if (generalAssignedMap?.has(u.id)) return false;
                                if (!q) return true;
                                return (u.name || '').toLowerCase().includes(q);
                            });
                            const isFull = grp.targetCount > 0 && grp.staffIds.length >= grp.targetCount;
                            const grpUnitMatch = canonicalUnitByKey.get(normalizeUnitKey(grp.defaultLocation));
                            const isDropTarget = dragOverGroupId === grp.id;

                            return (
                                <div
                                    key={grp.id}
                                    onDragOver={e => handleGroupDragOver(e, grp.id)}
                                    onDragLeave={e => handleGroupDragLeave(e, grp.id)}
                                    onDrop={e => handleGroupDrop(e, grp.id)}
                                    className={`bg-white border-2 rounded-2xl overflow-hidden shadow-xs flex flex-col transition-all ${theme.border} ${
                                        isDropTarget ? 'ring-4 ring-indigo-300/70 bg-indigo-50/30 scale-[1.01] shadow-lg' : 'hover:shadow-sm'
                                    }`}
                                >
                                    {/* Group Card Header */}
                                    <div className={`px-3.5 py-2.5 border-b flex items-center justify-between gap-2 ${theme.headerBg}`}>
                                        <div className="flex items-center gap-2 flex-1 min-w-0">
                                            <span className={`w-2.5 h-2.5 rounded-full shrink-0 shadow-2xs ${theme.badge}`}></span>
                                            <input
                                                type="text"
                                                value={grp.title}
                                                onChange={e => handleUpdateGroup(grp.id, { title: e.target.value })}
                                                className="bg-white/85 focus:bg-white border border-black/10 focus:border-indigo-400 rounded-lg px-2.5 py-1 text-xs font-black flex-1 min-w-0 outline-none shadow-2xs transition-colors"
                                            />
                                        </div>
                                        <span
                                            className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-black shrink-0 tabular-nums shadow-2xs ${
                                                isFull ? 'bg-emerald-600 text-white' : theme.badge
                                            }`}
                                            title={isAr ? 'العدد المعيّن / المطلوب' : 'Assigned / Target'}
                                        >
                                            {grp.staffIds.length} / {grp.targetCount}
                                        </span>
                                        {config.groups.length > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveGroup(grp.id)}
                                                className="w-6 h-6 rounded-lg flex items-center justify-center text-rose-500 hover:text-white hover:bg-rose-500 transition-colors cursor-pointer shrink-0"
                                                title={isAr ? 'حذف الفترة' : 'Remove Shift Group'}
                                            >
                                                <i className="fas fa-trash-can text-[10.5px]"></i>
                                            </button>
                                        )}
                                    </div>

                                    <div className="p-3.5 space-y-3 flex-1 flex flex-col">
                                        {/* Shift Times & Target Count */}
                                        <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl p-2.5 grid grid-cols-12 gap-2 items-end">
                                            <div className="col-span-4">
                                                <label className="block text-[10px] font-black text-slate-500 mb-1">
                                                    <i className="far fa-clock me-1 opacity-70"></i>
                                                    {isAr ? 'من' : 'From'}
                                                </label>
                                                <input
                                                    type="time"
                                                    value={grp.startTime}
                                                    onChange={e => handleUpdateGroup(grp.id, { startTime: e.target.value })}
                                                    className="w-full bg-white border border-slate-200 focus:border-indigo-400 rounded-lg px-2 py-1.5 text-xs font-mono font-black tabular-nums outline-none"
                                                />
                                            </div>
                                            <div className="col-span-4">
                                                <label className="block text-[10px] font-black text-slate-500 mb-1">
                                                    <i className="far fa-clock me-1 opacity-70"></i>
                                                    {isAr ? 'إلى' : 'To'}
                                                </label>
                                                <input
                                                    type="time"
                                                    value={grp.endTime}
                                                    onChange={e => handleUpdateGroup(grp.id, { endTime: e.target.value })}
                                                    className="w-full bg-white border border-slate-200 focus:border-indigo-400 rounded-lg px-2 py-1.5 text-xs font-mono font-black tabular-nums outline-none"
                                                />
                                            </div>
                                            <div className="col-span-4">
                                                <label className="block text-[10px] font-black text-slate-500 mb-1 tabular-nums truncate">
                                                    {isAr ? `العدد (${duration}س)` : `Target (${duration}h)`}
                                                </label>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    max={50}
                                                    value={grp.targetCount}
                                                    onChange={e =>
                                                        handleUpdateGroup(grp.id, {
                                                            targetCount: Math.max(0, parseInt(e.target.value, 10) || 0),
                                                        })
                                                    }
                                                    className="w-full bg-white border border-slate-200 focus:border-indigo-400 rounded-lg px-2 py-1.5 text-xs font-black text-center tabular-nums outline-none"
                                                />
                                            </div>
                                        </div>

                                        {/* Location & Trim Rules (Full-width clean location box) */}
                                        <div className="bg-indigo-50/40 border border-indigo-200/70 rounded-xl p-2.5 space-y-2">
                                            <div>
                                                <div className="flex items-center justify-between gap-2 mb-1">
                                                    <label className="text-[10.5px] font-black text-indigo-950 flex items-center gap-1.5">
                                                        <i className="fas fa-location-dot text-indigo-600 text-[10px]"></i>
                                                        <span>{isAr ? 'مكان العمل الافتراضي للفترة' : 'Default Shift Unit'}</span>
                                                    </label>
                                                    {grpUnitMatch && grpUnitMatch.generalStaffCount > 0 && (
                                                        <span className="px-1.5 py-0.5 rounded-md bg-white border border-indigo-200 text-[9px] font-black text-indigo-700 tabular-nums">
                                                            {isAr ? `${grpUnitMatch.generalStaffCount} بالعام` : `${grpUnitMatch.generalStaffCount} in Gen`}
                                                        </span>
                                                    )}
                                                </div>
                                                <select
                                                    value={grp.defaultLocation || ''}
                                                    onChange={e =>
                                                        handleUpdateGroup(grp.id, { defaultLocation: e.target.value })
                                                    }
                                                    className="w-full bg-white border border-indigo-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 rounded-lg px-2.5 py-1.5 text-[11.5px] font-black text-slate-800 outline-none transition-all cursor-pointer"
                                                >
                                                    {renderUnitSelectOptions(
                                                        grp.defaultLocation || '',
                                                        isAr ? '— اختر مكان العمل من الجدول العام —' : '— Select General unit —'
                                                    )}
                                                </select>
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                <div>
                                                    <label className="block text-[9.5px] font-black text-slate-500 mb-0.5">
                                                        {isAr ? 'تقليص الساعتين (8س)' : '2h Trim Rule (8h)'}
                                                    </label>
                                                    <select
                                                        value={grp.trimPreference || 'inherit'}
                                                        onChange={e =>
                                                            handleUpdateGroup(grp.id, {
                                                                trimPreference: e.target.value as any,
                                                            })
                                                        }
                                                        className="w-full bg-white border border-slate-200 focus:border-indigo-400 rounded-lg px-2 py-1.5 text-[10.5px] font-bold text-slate-700 outline-none cursor-pointer"
                                                    >
                                                        <option value="inherit">{isAr ? 'اتباع الإعداد العام' : 'Follow Global Rule'}</option>
                                                        <option value="trim_end">{isAr ? 'من نهاية الشفت' : 'Trim End'}</option>
                                                        <option value="trim_start">{isAr ? 'من بداية الشفت' : 'Trim Start'}</option>
                                                    </select>
                                                </div>
                                                <div>
                                                    <label className="block text-[9.5px] font-black text-slate-500 mb-0.5">
                                                        {isAr ? 'ملاحظة عامة للفترة' : 'Group Note'}
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={grp.groupNote || ''}
                                                        onChange={e => handleUpdateGroup(grp.id, { groupNote: e.target.value })}
                                                        placeholder={isAr ? 'مثال: طوارئ / بورتابل' : 'e.g. ER / Portable'}
                                                        className="w-full bg-white border border-slate-200 focus:border-indigo-400 rounded-lg px-2 py-1.5 text-[10.5px] font-semibold text-slate-700 outline-none"
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        {/* Assigned Staff List — Clean Individual Employee Cards */}
                                        <div className="space-y-1.5 flex-1 flex flex-col">
                                            <div className="text-[10.5px] font-black text-slate-600 flex items-center justify-between px-0.5">
                                                <span className="flex items-center gap-1.5">
                                                    <i className="fas fa-users text-slate-400 text-[10px]"></i>
                                                    {isAr
                                                        ? `موظفو الفترة (${grp.staffIds.length})`
                                                        : `Assigned Staff (${grp.staffIds.length})`}
                                                </span>
                                                {dragOverGroupId === grp.id && (
                                                    <span className="text-indigo-600 animate-pulse text-[10px]">
                                                        {isAr ? 'أفلت هنا للإضافة' : 'Drop to add'}
                                                    </span>
                                                )}
                                            </div>
                                            <div
                                                className={`space-y-2 min-h-[76px] flex-1 p-2 rounded-xl border-2 border-dashed transition-colors max-h-[340px] overflow-y-auto ${
                                                    dragOverGroupId === grp.id
                                                        ? 'bg-indigo-50/70 border-indigo-400'
                                                        : 'bg-slate-50/80 border-slate-200'
                                                }`}
                                            >
                                                {grp.staffIds.length === 0 && (
                                                    <div className="text-[11px] font-bold text-slate-400 py-5 px-3 text-center flex flex-col items-center justify-center gap-1.5">
                                                        <i className="fas fa-user-plus text-indigo-300 text-lg"></i>
                                                        <span>
                                                            {isAr
                                                                ? 'اسحب الموظف هنا أو اختره من الأسفل'
                                                                : 'Drag staff here or select below'}
                                                        </span>
                                                    </div>
                                                )}
                                                {grp.staffIds.map(uid => {
                                                    const u = allUsers.find(x => x.id === uid);
                                                    const label = u?.name || uid;
                                                    const meta = grp.staffMeta?.[uid] || {};
                                                    const hasCustomLoc = Boolean(meta.location && meta.location.trim());
                                                    return (
                                                        <div
                                                            key={uid}
                                                            draggable={isEditing}
                                                            onDragStart={e => {
                                                                e.stopPropagation();
                                                                e.dataTransfer.setData(
                                                                    'application/react-dnd-staff',
                                                                    JSON.stringify({ id: uid, name: label, gender: u?.gender })
                                                                );
                                                                e.dataTransfer.setData('text/plain', label);
                                                                e.dataTransfer.effectAllowed = 'copyMove';
                                                            }}
                                                            className={`relative rounded-xl border shadow-2xs p-2.5 space-y-2 cursor-grab active:cursor-grabbing transition-all group/card ${
                                                                hasCustomLoc
                                                                    ? 'bg-indigo-50/40 border-indigo-200 hover:border-indigo-400'
                                                                    : 'bg-white border-slate-200 hover:border-indigo-300'
                                                            }`}
                                                        >
                                                            {/* Colored edge accent */}
                                                            <div
                                                                className={`absolute top-2 bottom-2 w-1 rounded-full ${theme.badge} ${
                                                                    isAr ? 'right-1' : 'left-1'
                                                                }`}
                                                            ></div>

                                                            <div className="ps-2 flex items-center justify-between gap-2">
                                                                <div className="flex items-center gap-1.5 min-w-0">
                                                                    <i className="fas fa-grip-vertical text-slate-300 group-hover/card:text-slate-400 text-[10px] shrink-0"></i>
                                                                    <span className="text-[11.5px] font-black text-slate-900 truncate" title={label}>
                                                                        {label}
                                                                    </span>
                                                                    {hasCustomLoc && (
                                                                        <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[9px] font-black shrink-0">
                                                                            {meta.location}
                                                                        </span>
                                                                    )}
                                                                    {(() => {
                                                                        const lvCnt = getEmployeeLeaveDaysCount({ userId: uid, name: label });
                                                                        return lvCnt > 0 ? (
                                                                            <span className="px-1.5 py-0.5 rounded bg-orange-100 border border-orange-300 text-orange-900 text-[8.5px] font-black shrink-0 tabular-nums">
                                                                                {isAr ? `${lvCnt} إجازة` : `${lvCnt}d Leave`}
                                                                            </span>
                                                                        ) : null;
                                                                    })()}
                                                                </div>
                                                                <div className="flex items-center gap-1 shrink-0">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleOpenLeaveForEmployee(uid)}
                                                                        className="w-6 h-6 rounded-md flex items-center justify-center text-orange-500 hover:bg-orange-100 hover:text-orange-700 cursor-pointer"
                                                                        title={isAr ? 'تسجيل إجازة أو عدم توفر للموظف' : 'Mark leave or unavailable dates'}
                                                                    >
                                                                        <i className="fas fa-calendar-xmark text-[10px]"></i>
                                                                    </button>
                                                                    {onOpenStaffHistory && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => onOpenStaffHistory(u || label)}
                                                                            className="w-6 h-6 rounded-md flex items-center justify-center text-indigo-500 hover:bg-indigo-100 hover:text-indigo-700 cursor-pointer"
                                                                            title={isAr ? 'سجل الروتيشن' : 'Rotation History'}
                                                                        >
                                                                            <i className="fas fa-history text-[10px]"></i>
                                                                        </button>
                                                                    )}
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleRemoveStaffFromGroup(grp.id, uid)}
                                                                        className="w-6 h-6 rounded-md flex items-center justify-center text-rose-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                                                                        title={isAr ? 'إزالة الموظف' : 'Remove Staff'}
                                                                    >
                                                                        <i className="fas fa-times text-[10.5px]"></i>
                                                                    </button>
                                                                </div>
                                                            </div>

                                                            {/* Full-width Location & Note fields */}
                                                            <div className="ps-2 space-y-1.5">
                                                                <div className="relative">
                                                                    <i className={`fas fa-location-dot text-indigo-500 text-[9.5px] absolute top-1/2 -translate-y-1/2 pointer-events-none ${isAr ? 'right-2.5' : 'left-2.5'}`}></i>
                                                                    <select
                                                                        value={meta.location || ''}
                                                                        onChange={e =>
                                                                            handleUpdateStaffMeta(
                                                                                grp.id,
                                                                                uid,
                                                                                'location',
                                                                                e.target.value
                                                                            )
                                                                        }
                                                                        className={`w-full bg-slate-50 focus:bg-white border border-slate-200 focus:border-indigo-400 rounded-lg py-1.5 text-[10.5px] font-bold text-indigo-900 outline-none cursor-pointer transition-colors ${
                                                                            isAr ? 'pr-7 pl-2' : 'pl-7 pr-2'
                                                                        }`}
                                                                    >
                                                                        {renderUnitSelectOptions(
                                                                            meta.location || '',
                                                                            grp.defaultLocation
                                                                                ? (isAr ? `افتراضي: ${grp.defaultLocation}` : `Default: ${grp.defaultLocation}`)
                                                                                : (isAr ? 'اختر مكان العمل...' : 'Select unit...')
                                                                        )}
                                                                    </select>
                                                                </div>
                                                                <input
                                                                    type="text"
                                                                    value={meta.note || ''}
                                                                    onChange={e =>
                                                                        handleUpdateStaffMeta(
                                                                            grp.id,
                                                                            uid,
                                                                            'note',
                                                                            e.target.value
                                                                        )
                                                                    }
                                                                    placeholder={isAr ? 'ملاحظة خاصة بالموظف (اختياري)...' : 'Employee note (optional)...'}
                                                                    className="w-full bg-slate-50 focus:bg-white border border-slate-200 focus:border-indigo-400 rounded-lg px-2.5 py-1 text-[10px] font-semibold text-slate-700 outline-none transition-colors"
                                                                />
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                        {/* Quick Add Staff Selector (Clean stacked layout) */}
                                        <div className="pt-2 border-t border-slate-100 space-y-1.5">
                                            <div className="flex gap-1.5">
                                                <div className="relative w-32 shrink-0">
                                                    <i className={`fas fa-magnifying-glass text-slate-400 text-[10px] absolute top-1/2 -translate-y-1/2 pointer-events-none ${isAr ? 'right-2.5' : 'left-2.5'}`}></i>
                                                    <input
                                                        type="text"
                                                        value={staffSearch[grp.id] || ''}
                                                        onChange={e =>
                                                            setStaffSearch(prev => ({ ...prev, [grp.id]: e.target.value }))
                                                        }
                                                        placeholder={isAr ? 'بحث...' : 'Search...'}
                                                        className={`w-full bg-slate-50 focus:bg-white border border-slate-200 focus:border-indigo-400 rounded-lg py-1.5 text-[11px] font-semibold outline-none ${
                                                            isAr ? 'pr-7 pl-2' : 'pl-7 pr-2'
                                                        }`}
                                                    />
                                                </div>
                                                <select
                                                    value=""
                                                    onChange={e => handleAddStaffToGroup(grp.id, e.target.value)}
                                                    className="flex-1 min-w-0 bg-indigo-50 hover:bg-indigo-100/80 border border-indigo-200 focus:border-indigo-500 rounded-lg px-2.5 py-1.5 text-[11px] font-black text-indigo-900 outline-none cursor-pointer transition-colors"
                                                >
                                                    <option value="">
                                                        {isAr
                                                            ? `+ إضافة موظف (${availableUsers.length})`
                                                            : `+ Add staff (${availableUsers.length})`}
                                                    </option>
                                                    {availableUsers.map(u => (
                                                        <option key={u.id} value={u.id}>
                                                            {u.name}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* INLINE CELL EDITOR POPOVER */}
            {isEditing && selectedCell && selectedEntry && (
                <div className="bg-amber-50/90 border border-amber-300 rounded-2xl p-3.5 space-y-2.5 print:hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-black text-amber-950">
                            {isAr ? 'تعديل يوم' : 'Edit Date'}{' '}
                            <span className="font-mono mx-1 tabular-nums">{selectedCell.dateStr}</span>{' '}
                            {isAr ? 'للموظف:' : 'for:'}{' '}
                            <span className="text-indigo-700">{selectedEntry.name}</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setSelectedCell(null)}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white border border-slate-300 text-slate-600"
                        >
                            {isAr ? 'إغلاق' : 'Close'}
                        </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => handleCellMutation(selectedCell.userId, selectedCell.dateStr, 'work_10')}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-black bg-indigo-600 text-white hover:bg-indigo-700"
                        >
                            {isAr ? 'دوام كامل (10س)' : 'Full Shift (10h)'}
                        </button>
                        <button
                            type="button"
                            onClick={() =>
                                handleCellMutation(selectedCell.userId, selectedCell.dateStr, 'work_8', 'trim_end')
                            }
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-black bg-cyan-600 text-white hover:bg-cyan-700"
                        >
                            {isAr ? 'يوم 8س (تقليص النهاية)' : '8h Day (Trim End)'}
                        </button>
                        <button
                            type="button"
                            onClick={() =>
                                handleCellMutation(selectedCell.userId, selectedCell.dateStr, 'work_8', 'trim_start')
                            }
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-black bg-teal-600 text-white hover:bg-teal-700"
                        >
                            {isAr ? 'يوم 8س (تقليص البداية)' : '8h Day (Trim Start)'}
                        </button>
                        <button
                            type="button"
                            onClick={() => handleCellMutation(selectedCell.userId, selectedCell.dateStr, 'off')}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-black bg-rose-600 text-white hover:bg-rose-700"
                        >
                            {isAr ? 'يوم أوف (OFF)' : 'Day OFF'}
                        </button>
                        <button
                            type="button"
                            onClick={() => handleCellMutation(selectedCell.userId, selectedCell.dateStr, 'leave', undefined, undefined, undefined, undefined, isAr ? 'إجازة' : 'Leave')}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-black bg-orange-600 text-white hover:bg-orange-700 inline-flex items-center gap-1"
                        >
                            <i className="fas fa-calendar-xmark text-[10px]"></i>
                            {isAr ? 'إجازة / غير متاح' : 'Leave / Unavailable'}
                        </button>
                        <select
                            value={selectedDayAssign?.shiftGroupId || selectedEntry.initialGroupId}
                            onChange={e =>
                                handleCellMutation(
                                    selectedCell.userId,
                                    selectedCell.dateStr,
                                    selectedDayAssign?.status === 'off' || selectedDayAssign?.status === 'leave' ? 'work_10' : (selectedDayAssign?.status || 'work_10'),
                                    selectedDayAssign?.trimMode,
                                    e.target.value
                                )
                            }
                            className="px-2 py-1.5 rounded-lg text-[11px] font-bold bg-white border border-amber-300 text-slate-800"
                        >
                            {config.groups.map(g => (
                                <option key={g.id} value={g.id}>
                                    {isAr ? 'تبديل الفترة:' : 'Switch Shift:'} {localizeExtendedText(g.title, isAr)}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-amber-200/80">
                        <div className="flex items-center gap-2">
                            <span className="text-[11px] font-black text-amber-900 shrink-0">
                                {selectedDayAssign?.status === 'leave'
                                    ? (isAr ? 'مسمّى الإجازة:' : 'Leave Label:')
                                    : (isAr ? 'مكان اليوم:' : 'Day Unit:')}
                            </span>
                            {selectedDayAssign?.status === 'leave' ? (
                                <input
                                    type="text"
                                    value={selectedDayAssign.leaveLabel || ''}
                                    onChange={e =>
                                        handleCellMutation(
                                            selectedCell.userId,
                                            selectedCell.dateStr,
                                            'leave',
                                            undefined,
                                            undefined,
                                            undefined,
                                            selectedDayAssign.note,
                                            e.target.value
                                        )
                                    }
                                    placeholder={isAr ? 'إجازة / غير متاح / مرضية...' : 'Leave / Unavailable...'}
                                    className="flex-1 bg-white border border-orange-300 rounded-lg px-2.5 py-1 text-[11px] font-black text-orange-900 outline-none"
                                />
                            ) : (
                                <select
                                    value={selectedDayAssign?.location || ''}
                                    onChange={e =>
                                        handleCellMutation(
                                            selectedCell.userId,
                                            selectedCell.dateStr,
                                            selectedDayAssign?.status === 'off' ? 'work_10' : (selectedDayAssign?.status || 'work_10'),
                                            selectedDayAssign?.trimMode,
                                            undefined,
                                            e.target.value
                                        )
                                    }
                                    className="flex-1 bg-white border border-amber-300 rounded-lg px-2.5 py-1 text-[11px] font-bold text-slate-800 outline-none"
                                >
                                    {renderUnitSelectOptions(
                                        selectedDayAssign?.location || '',
                                        isAr ? '— نفس مكان الموظف/الفترة —' : '— Inherit staff/group unit —'
                                    )}
                                </select>
                            )}
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-[11px] font-black text-amber-900 shrink-0">
                                {isAr ? 'ملاحظة اليوم:' : 'Day Note:'}
                            </span>
                            <input
                                type="text"
                                value={selectedDayAssign?.note || ''}
                                onChange={e =>
                                    handleCellMutation(
                                        selectedCell.userId,
                                        selectedCell.dateStr,
                                        selectedDayAssign?.status || 'work_10',
                                        selectedDayAssign?.trimMode,
                                        undefined,
                                        undefined,
                                        e.target.value
                                    )
                                }
                                placeholder={isAr ? 'ملاحظة خاصة بهذا اليوم...' : 'Special note for this day...'}
                                className="flex-1 bg-white border border-amber-300 rounded-lg px-2.5 py-1 text-[11px] text-slate-800 outline-none"
                            />
                        </div>
                    </div>
                </div>
            )}

            {/* MATRIX SCHEDULE TABLE */}
            {isEditing && hasPendingChanges && totalAssignedStaff > 0 && (
                <div className="bg-amber-50 border border-amber-300 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 print:hidden">
                    <div className="flex items-center gap-2 text-xs font-black text-amber-900">
                        <i className="fas fa-exclamation-circle text-amber-600"></i>
                        <span>
                            {isAr
                                ? 'تم إجراء تعديلات على الأسماء أو الإعدادات لم تُطبَّق بعد على جدول الأيام'
                                : 'Recent staff or rule edits have not yet been applied to the schedule matrix'}
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={() => handleRegenerate()}
                        className="bg-amber-600 hover:bg-amber-700 text-white px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-2xs"
                    >
                        <i className="fas fa-sync-alt"></i>
                        {isAr ? 'إعادة توليد الجدول بالتعديلات الآن' : 'Regenerate Matrix Now'}
                    </button>
                </div>
            )}

            {filteredEntries.length === 0 && filteredGeneralRows.length === 0 ? (
                <div className="text-center py-12 bg-slate-50 rounded-2xl border border-dashed border-slate-300 text-slate-500 space-y-3">
                    <i className="fas fa-calendar-plus text-3xl text-indigo-400"></i>
                    <p className="font-black text-sm text-slate-700">
                        {config.entries.length === 0
                            ? isAr
                                ? 'اختر الموظفين ومكان العمل في الفترات بالأعلى ثم اضغط توليد الجدول'
                                : 'Assign staff and units in the shift groups above, then click Generate Schedule'
                            : isAr
                                ? 'لا توجد نتائج مطابقة للبحث'
                                : 'No matching staff found'}
                    </p>
                    {isEditing && config.entries.length === 0 && (
                        <div className="flex flex-wrap items-center justify-center gap-2.5">
                            <button
                                type="button"
                                onClick={() => setShowOptimizerModal(true)}
                                className="inline-flex items-center gap-2 bg-gradient-to-l from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white px-5 py-2.5 rounded-xl text-xs font-black shadow-sm cursor-pointer"
                            >
                                <i className="fas fa-wand-magic-sparkles"></i>
                                {isAr ? 'مُقترح الروتيشن الذكي' : 'Smart Rotation Optimizer'}
                            </button>
                            {totalAssignedStaff > 0 && (
                                <button
                                    type="button"
                                    onClick={() => handleRegenerate()}
                                    className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl text-xs font-black shadow-sm cursor-pointer"
                                >
                                    <i className="fas fa-bolt"></i>
                                    {isAr
                                        ? `توليد الجدول الآن (${totalAssignedStaff} موظف)`
                                        : `Generate Schedule Now (${totalAssignedStaff} staff)`}
                                </button>
                            )}
                        </div>
                    )}
                </div>
            ) : (
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                    {/* Legend */}
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex flex-wrap items-center gap-2.5">
                            <span className="font-black text-slate-800">
                                {localizeExtendedText(config.title, isAr) || (isAr ? 'جدول الورديات الممتدة' : 'Extended Shifts Schedule')}
                            </span>
                            {isEditing && totalAssignedStaff > 0 && (
                                <button
                                    type="button"
                                    onClick={() => handleRegenerate()}
                                    className="print:hidden inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1 rounded-lg text-[11px] font-black shadow-2xs transition-all cursor-pointer"
                                    title={isAr ? 'إعادة حساب وتوليد الجدول بناءً على الأسماء والإعدادات الحالية' : 'Recalculate and regenerate matrix with current staff & settings'}
                                >
                                    <i className="fas fa-sync-alt"></i>
                                    {isAr ? 'إعادة توليد الجدول' : 'Regenerate Schedule'}
                                </button>
                            )}
                            <button
                                type="button"
                                disabled={filteredEntries.length === 0 && filteredGeneralRows.length === 0}
                                onClick={() => setShowPrintModal(true)}
                                className="print:hidden inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-white px-3 py-1 rounded-lg text-[11px] font-black shadow-2xs transition-all cursor-pointer"
                                title={isAr ? 'طباعة جدول الشهر الممتد بشكل واضح ومقروء (A4 عرضي)' : 'Print full extended month schedule cleanly (A4 Landscape)'}
                            >
                                <i className="fas fa-print"></i>
                                {isAr ? 'طباعة الجدول' : 'Print Schedule'}
                            </button>

                            {integratedGeneralRows.length > 0 && (
                                <label className="print:hidden inline-flex items-center gap-1.5 bg-teal-50 border border-teal-300 text-teal-900 px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer select-none">
                                    <input
                                        type="checkbox"
                                        checked={showGeneralInMatrix}
                                        onChange={e => setShowGeneralInMatrix(e.target.checked)}
                                        className="w-3.5 h-3.5 rounded text-teal-600"
                                    />
                                    <span>
                                        {isAr
                                            ? `إظهار موظفي الجدول العام (${integratedGeneralRows.length})`
                                            : `Show General Staff (${integratedGeneralRows.length})`}
                                    </span>
                                </label>
                            )}

                            {matrixFilterUnits.length > 0 && (
                                <div className="relative print:hidden flex flex-wrap items-center gap-1.5" ref={unitFilterRef}>
                                    <button
                                        type="button"
                                        onClick={() => setIsUnitFilterOpen(v => !v)}
                                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-black cursor-pointer transition-colors ${
                                            matrixUnitFilters.length > 0
                                                ? 'bg-indigo-600 text-white border-indigo-700'
                                                : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
                                        }`}
                                        title={isAr ? 'اختر مكان واحد أو أكثر للعرض معاً' : 'Select one or more units to view together'}
                                    >
                                        <i className="fas fa-filter text-[10px]"></i>
                                        <span>
                                            {matrixUnitFilters.length === 0
                                                ? (isAr ? 'تصفية الأماكن: الكل' : 'Units: All')
                                                : isAr
                                                ? `الأماكن (${matrixUnitFilters.length})`
                                                : `Units (${matrixUnitFilters.length})`}
                                        </span>
                                        <i className={`fas fa-chevron-${isUnitFilterOpen ? 'up' : 'down'} text-[9px] opacity-80`}></i>
                                    </button>

                                    {matrixUnitFilters.map(label => (
                                        <button
                                            key={label}
                                            type="button"
                                            onClick={() => toggleMatrixUnitFilter(label)}
                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-900 border border-indigo-200 text-[10px] font-black hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 cursor-pointer transition-colors"
                                            title={isAr ? 'إزالة من الفلتر' : 'Remove from filter'}
                                        >
                                            <span>{label}</span>
                                            <i className="fas fa-times text-[8.5px]"></i>
                                        </button>
                                    ))}

                                    {matrixUnitFilters.length > 1 && (
                                        <button
                                            type="button"
                                            onClick={() => setMatrixUnitFilters([])}
                                            className="text-[10px] font-black text-rose-600 hover:text-rose-800 px-1 cursor-pointer"
                                        >
                                            {isAr ? 'مسح الكل' : 'Clear'}
                                        </button>
                                    )}

                                    {isUnitFilterOpen && (
                                        <div
                                            className={`absolute top-full mt-1.5 z-40 w-64 bg-white border border-slate-200 rounded-xl shadow-xl p-2 space-y-1.5 ${
                                                isAr ? 'right-0' : 'left-0'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between px-1 pb-1.5 border-b border-slate-100 text-[10px] font-black">
                                                <span className="text-slate-700">
                                                    {isAr ? 'اختر الأماكن المطلوبة:' : 'Select units:'}
                                                </span>
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => setMatrixUnitFilters(matrixFilterUnits.map(u => u.label))}
                                                        className="text-indigo-600 hover:text-indigo-800 cursor-pointer"
                                                    >
                                                        {isAr ? 'الكل' : 'All'}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setMatrixUnitFilters([])}
                                                        className="text-rose-600 hover:text-rose-800 cursor-pointer"
                                                    >
                                                        {isAr ? 'مسح' : 'Clear'}
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="max-h-56 overflow-y-auto space-y-0.5">
                                                {matrixFilterUnits.map(u => {
                                                    const checked = activeUnitFilterKeys.has(normalizeUnitKey(u.label));
                                                    return (
                                                        <label
                                                            key={u.label}
                                                            className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg cursor-pointer text-[11px] font-bold transition-colors ${
                                                                checked ? 'bg-indigo-50 text-indigo-950' : 'hover:bg-slate-50 text-slate-700'
                                                            }`}
                                                        >
                                                            <span className="flex items-center gap-2 min-w-0">
                                                                <input
                                                                    type="checkbox"
                                                                    checked={checked}
                                                                    onChange={() => toggleMatrixUnitFilter(u.label)}
                                                                    className="w-3.5 h-3.5 rounded text-indigo-600 shrink-0"
                                                                />
                                                                <span className="truncate">{u.label}</span>
                                                            </span>
                                                            <span className="text-[9.5px] font-black text-slate-500 tabular-nums shrink-0">
                                                                {u.extCount > 0 ? `${u.extCount}${isAr ? 'م' : 'E'}` : ''}
                                                                {u.extCount > 0 && u.genCount > 0 ? '+' : ''}
                                                                {u.genCount > 0 ? `${u.genCount}${isAr ? 'ع' : 'G'}` : ''}
                                                            </span>
                                                        </label>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 font-bold">
                            <span className="inline-flex items-center gap-1.5">
                                <span className="w-3 h-3 rounded bg-violet-200 border border-violet-500"></span>
                                {isAr ? 'شفت 12 ساعة' : '12h Shift'}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <span className="w-3 h-3 rounded bg-sky-100 border border-sky-300"></span>
                                {isAr ? 'دوام 10 ساعات' : '10h Shift'}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <span className="w-3 h-3 rounded bg-cyan-200 border border-cyan-500"></span>
                                {isAr ? 'يوم 8 ساعات' : '8h Day'}
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-teal-900">
                                <span className="w-3 h-3 rounded bg-teal-100 border border-teal-500"></span>
                                {isAr ? 'موظفو الجدول العام' : 'General Duty Staff'}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <span className="w-3 h-3 rounded bg-rose-100 border border-rose-300"></span>
                                {isAr ? 'أوف دوّار (OFF)' : 'Rotating OFF'}
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-orange-900">
                                <span className="w-3 h-3 rounded bg-orange-100 border border-orange-400"></span>
                                {isAr ? 'إجازة / غير متاح' : 'Leave / Unavailable'}
                            </span>
                            {hasFridayData ? (
                                <span className="inline-flex items-center gap-1.5 text-amber-800">
                                    <span className="w-3 h-3 rounded bg-amber-100 border border-amber-500"></span>
                                    {isAr ? 'دوام الجمعة (من جدول الجمع)' : 'Friday Duty (Roster)'}
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1.5 text-slate-500">
                                    <span className="w-3 h-3 rounded bg-slate-200 border border-slate-300"></span>
                                    {isAr ? 'الجمعة (جدول منفصل)' : 'Friday (Separate)'}
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Live Hourly Coverage & Rotation Balance Strip */}
                    {rotationHealth.hasData && (
                        <div className="print:hidden px-4 py-2.5 bg-white border-b border-slate-200 space-y-2">
                            {(rotationHealth.offShortCollisions > 0 || rotationHealth.doubleOffCollisions > 0) && (
                                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-[11px]">
                                    <div className="flex items-center gap-2 font-bold min-w-0">
                                        <i className="fas fa-triangle-exclamation text-amber-600 shrink-0"></i>
                                        <span className="truncate">
                                            {isAr
                                                ? `تنبيه تداخل في الجدول الحالي (${rotationHealth.offShortCollisions + rotationHealth.doubleOffCollisions} يوم): ${rotationHealth.sampleIssue}`
                                                : `Rotation overlap detected (${rotationHealth.offShortCollisions + rotationHealth.doubleOffCollisions} days): ${rotationHealth.sampleIssue}`}
                                        </span>
                                    </div>
                                    {isEditing && totalAssignedStaff > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => handleRegenerate()}
                                            className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[10.5px] font-black cursor-pointer shrink-0 inline-flex items-center gap-1.5"
                                        >
                                            <i className="fas fa-wand-magic-sparkles"></i>
                                            {isAr ? 'إعادة ترتيب بدون تعارض' : 'Rebalance Without Conflicts'}
                                        </button>
                                    )}
                                </div>
                            )}

                            <div className="space-y-1">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold text-slate-600">
                                    <span className="inline-flex items-center gap-1.5">
                                        <i className="fas fa-chart-simple text-indigo-600"></i>
                                        {isAr
                                            ? `أقل عدد فعلي متواجد في كل ساعة (السبت–الخميس)${showGeneralInMatrix && filteredGeneralRows.length > 0 ? ' — ممتد + عام' : ' — ممتد فقط'}:`
                                            : `Worst-case staff count per hour (Sat–Thu)${showGeneralInMatrix && filteredGeneralRows.length > 0 ? ' — Ext + Gen' : ' — Ext only'}:`}
                                    </span>
                                    <div className="flex items-center gap-2.5 text-[9.5px]">
                                        <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-slate-200"></span>0</span>
                                        <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-rose-500"></span>1</span>
                                        <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-amber-400"></span>2</span>
                                        <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-500"></span>3+</span>
                                    </div>
                                </div>
                                <div className="grid grid-cols-12 sm:grid-cols-[repeat(24,minmax(0,1fr))] gap-[2px]">
                                    {rotationHealth.hours.map(pt => {
                                        const cls =
                                            pt.minTotal === 0
                                                ? 'bg-slate-100 text-slate-400'
                                                : pt.minTotal === 1
                                                ? 'bg-rose-500 text-white'
                                                : pt.minTotal === 2
                                                ? 'bg-amber-400 text-slate-950'
                                                : 'bg-emerald-500 text-white';
                                        const hLbl = `${String(pt.h).padStart(2, '0')}:00`;
                                        return (
                                            <div
                                                key={pt.h}
                                                className={`rounded-[4px] py-1 text-center leading-none tabular-nums ${cls}`}
                                                title={
                                                    isAr
                                                        ? `الساعة ${hLbl} — أقل تغطية: ${pt.minTotal} (أقصى: ${pt.maxTotal})${pt.gen > 0 ? ` | ممتد: ${pt.minExt} + عام: ${pt.gen}` : ''}`
                                                        : `${hLbl} — Min: ${pt.minTotal} (Max: ${pt.maxTotal})${pt.gen > 0 ? ` | Ext: ${pt.minExt} + Gen: ${pt.gen}` : ''}`
                                                }
                                            >
                                                <div className="text-[9.5px] font-black">{pt.minTotal}</div>
                                                <div className="text-[7px] opacity-80 mt-0.5">{pt.h}</div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="overflow-x-auto">
                        <table className="w-full text-[10.5px] border-collapse">
                            <thead>
                                <tr className="bg-slate-900 text-white">
                                    <th className={`sticky ${isAr ? 'right-0' : 'left-0'} z-20 bg-slate-900 px-3 py-2.5 text-start font-black min-w-[164px] border-b-2 border-slate-700 border-s border-slate-700`}>
                                        {isAr ? 'الموظف' : 'Employee'}
                                    </th>
                                    <th className="px-2.5 py-2.5 text-center font-black min-w-[128px] border-b-2 border-slate-700 border-s border-slate-700">
                                        {isAr ? 'مكان العمل / ملاحظة' : 'Unit / Note'}
                                    </th>
                                    <th className="px-2 py-2.5 text-center font-black min-w-[84px] border-b-2 border-slate-700 border-s border-slate-700">
                                        {isAr ? 'الإجمالي' : 'Totals'}
                                    </th>
                                    {allDates.map(dStr => {
                                        const dt = new Date(`${dStr}T12:00:00`);
                                        const dow = dt.getDay();
                                        const isFri = dow === 5;
                                        const isWeekStart = dow === 6;
                                        return (
                                            <th
                                                key={dStr}
                                                className={`px-1 py-2 text-center border-b-2 border-slate-700 min-w-[78px] ${
                                                    isWeekStart ? 'border-s-2 border-s-slate-400' : 'border-s border-s-slate-700'
                                                } ${isFri ? 'bg-slate-800 text-amber-300' : ''}`}
                                            >
                                                <div className="font-black text-[10px] leading-tight">{dayLabels[dow]}</div>
                                                <div className="font-mono text-[9.5px] opacity-85 tabular-nums mt-0.5">
                                                    {dStr.slice(8, 10)}/{dStr.slice(5, 7)}
                                                </div>
                                            </th>
                                        );
                                    })}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200">
                                {filteredEntries.map((entry, rowIdx) => {
                                    let totalHours = 0;
                                    let offCount = 0;
                                    let leaveCount = 0;
                                    let shortCount = 0;
                                    let workDays = 0;
                                    let friCount = 0;

                                    Object.entries(entry.days).forEach(([, day]) => {
                                        if (day.status === 'leave') {
                                            leaveCount++;
                                        } else if (day.status === 'off') {
                                            offCount++;
                                        } else {
                                            workDays++;
                                            totalHours += day.hours || 0;
                                            if (day.status === 'work_8') shortCount++;
                                        }
                                    });

                                    if (hasFridayData) {
                                        allDates.forEach(dStr => {
                                            if (getSaudiWorkdaySlot(dStr) !== -1) return;
                                            const fShifts = getEntryFridayShifts(entry, dStr);
                                            if (fShifts.length > 0) {
                                                friCount++;
                                                fShifts.forEach(sh => {
                                                    totalHours += getShiftDurationHoursSafe(sh.startTime, sh.endTime);
                                                });
                                            }
                                        });
                                        totalHours = Math.round(totalHours * 10) / 10;
                                    }

                                    const initGrp = config.groups.find(g => g.id === entry.initialGroupId);
                                    const initTheme = getGroupColor(entry.initialGroupId);
                                    const displayLocation =
                                        entry.defaultLocation || initGrp?.defaultLocation || '';
                                    const displayNote = entry.note || initGrp?.groupNote || '';
                                    const isAlt = rowIdx % 2 === 1;

                                    return (
                                        <tr key={entry.userId} className={`transition-colors hover:bg-indigo-50/35 ${isAlt ? 'bg-slate-50/40' : 'bg-white'}`}>
                                            <td className={`sticky ${isAr ? 'right-0' : 'left-0'} z-10 px-3 py-2 border-s border-slate-200 font-black text-slate-900 ${isAlt ? 'bg-slate-50' : 'bg-white'}`}>
                                                <div className="flex items-center gap-2 min-w-0">
                                                    {initGrp && (
                                                        <span className={`w-1.5 h-6 rounded-full shrink-0 ${initTheme.badge}`}></span>
                                                    )}
                                                    <div className="min-w-0 flex-1">
                                                        <div className="truncate max-w-[138px] text-[11px] leading-tight" title={entry.name}>
                                                            {entry.name}
                                                        </div>
                                                        {initGrp && (
                                                            <div className="text-[8.5px] font-bold text-slate-400 truncate max-w-[138px] mt-0.5">
                                                                {localizeExtendedText(initGrp.title, isAr)}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-2 py-1.5 text-center border-s border-slate-200">
                                                {displayLocation ? (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-900 border border-indigo-200 font-black text-[10px] leading-tight whitespace-nowrap shadow-2xs">
                                                        <i className="fas fa-location-dot text-indigo-500 text-[8.5px]"></i>
                                                        {displayLocation}
                                                    </span>
                                                ) : (
                                                    <div className="text-[9.5px] text-slate-300">—</div>
                                                )}
                                                {displayNote && (
                                                    <div
                                                        className="text-[8.5px] font-semibold text-slate-500 truncate max-w-[118px] mx-auto mt-0.5"
                                                        title={localizeExtendedText(displayNote, isAr)}
                                                    >
                                                        {localizeExtendedText(displayNote, isAr)}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-2 py-1.5 text-center border-s border-slate-200 bg-slate-50/80 font-bold text-slate-700 whitespace-nowrap tabular-nums">
                                                <div className="font-black text-[11px] text-indigo-800 leading-tight">
                                                    {totalHours}{isAr ? 'س' : 'h'}
                                                </div>
                                                <div className="flex flex-wrap items-center justify-center gap-1 mt-0.5 text-[8.5px] font-black">
                                                    <span className="px-1 rounded bg-emerald-100 text-emerald-800">{workDays}{isAr ? 'ع' : 'd'}</span>
                                                    <span className="px-1 rounded bg-rose-100 text-rose-700">{offCount}{isAr ? 'أ' : 'o'}</span>
                                                    {leaveCount > 0 && (
                                                        <span className="px-1 rounded bg-orange-100 border border-orange-300 text-orange-900">{leaveCount}{isAr ? 'إج' : 'L'}</span>
                                                    )}
                                                    {friCount > 0 && (
                                                        <span className="px-1 rounded bg-amber-100 text-amber-800">{friCount}{isAr ? 'ج' : 'F'}</span>
                                                    )}
                                                </div>
                                            </td>
                                            {allDates.map(dStr => {
                                                const dow = new Date(`${dStr}T12:00:00`).getDay();
                                                const isFri = dow === 5;
                                                const weekSep = dow === 6 ? 'border-s-2 border-s-slate-400' : 'border-s border-s-slate-200';
                                                if (isFri) {
                                                    const friLeave = findUnavailabilityForDate(unavailabilities, { userId: entry.userId, name: entry.name }, dStr);
                                                    if (friLeave) {
                                                        return (
                                                            <td
                                                                key={dStr}
                                                                title={`${formatBilingualLeaveLabel(friLeave.label)}${friLeave.note ? ` — ${friLeave.note}` : ''}`}
                                                                className={`text-center ${weekSep} bg-orange-100/85 text-orange-950 font-black px-1 py-1`}
                                                            >
                                                                <span className="inline-block px-1 py-0.5 rounded-md bg-orange-200/80 border border-orange-300 text-[7.5px] font-black leading-tight whitespace-normal max-w-[78px]">
                                                                    {formatBilingualLeaveLabel(friLeave.label)}
                                                                </span>
                                                            </td>
                                                        );
                                                    }
                                                    const fShifts = hasFridayData ? getEntryFridayShifts(entry, dStr) : [];
                                                    if (fShifts.length > 0) {
                                                        return (
                                                            <td
                                                                key={dStr}
                                                                className={`bg-amber-100/90 text-amber-950 text-center ${weekSep} px-1 py-1.5`}
                                                                title={fShifts
                                                                    .map(sh => `${isAr ? 'الجمعة' : 'Friday'}${sh.shiftLabel ? ` (${sh.shiftLabel})` : ''}: ${sh.startTime} - ${sh.endTime}${sh.note ? ` — ${sh.note}` : ''}`)
                                                                    .join('\n')}
                                                            >
                                                                {fShifts.map((sh, sIdx) => (
                                                                    <div key={sIdx} className="font-mono text-[9px] font-black leading-tight tracking-tight tabular-nums">
                                                                        {formatCompactShift(sh.startTime, sh.endTime)}
                                                                    </div>
                                                                ))}
                                                                <span className="mt-0.5 inline-block px-1.5 py-[1px] rounded bg-amber-500 text-white text-[7.5px] font-black leading-none">
                                                                    {isAr ? 'جمعة' : 'Fri'}
                                                                </span>
                                                            </td>
                                                        );
                                                    }
                                                    return (
                                                        <td
                                                            key={dStr}
                                                            className={`bg-slate-100/90 text-slate-400 text-center ${weekSep} text-[9px] font-bold`}
                                                            title={hasFridayData ? (isAr ? 'لا توجد نوباتجية جمعة' : 'No Friday shift') : (isAr ? 'الجمعة لها جدول منفصل' : 'Friday has a separate roster')}
                                                        >
                                                            {isAr ? 'جمعة' : 'Fri'}
                                                        </td>
                                                    );
                                                }

                                                const assign = entry.days[dStr];
                                                const matchedUnavail = !assign
                                                    ? findUnavailabilityForDate(unavailabilities, { userId: entry.userId, name: entry.name }, dStr)
                                                    : undefined;
                                                const isSel =
                                                    selectedCell?.userId === entry.userId &&
                                                    selectedCell?.dateStr === dStr;

                                                if (assign?.status === 'leave' || matchedUnavail) {
                                                    const rawLbl = assign?.leaveLabel || matchedUnavail?.label;
                                                    const lbl = formatBilingualLeaveLabel(rawLbl);
                                                    const tip = assign?.note || matchedUnavail?.note || lbl;
                                                    return (
                                                        <td
                                                            key={dStr}
                                                            onClick={() =>
                                                                isEditing &&
                                                                setSelectedCell({ userId: entry.userId, dateStr: dStr })
                                                            }
                                                            title={`${lbl}${tip && tip !== rawLbl && tip !== lbl ? ` — ${tip}` : ''}`}
                                                            className={`text-center ${weekSep} bg-orange-100/90 text-orange-950 font-black px-1 py-1 ${
                                                                isEditing ? 'cursor-pointer hover:bg-orange-200/80' : ''
                                                            } ${isSel ? 'ring-2 ring-inset ring-amber-500' : ''}`}
                                                        >
                                                            <span className="inline-flex items-center justify-center px-1 py-0.5 rounded-md bg-white/85 border border-orange-300 text-[7.5px] font-black leading-tight text-orange-900 whitespace-normal max-w-[78px]">
                                                                {lbl}
                                                            </span>
                                                        </td>
                                                    );
                                                }

                                                if (!assign) {
                                                    return (
                                                        <td
                                                            key={dStr}
                                                            className={`text-center ${weekSep} text-slate-300`}
                                                        >
                                                            —
                                                        </td>
                                                    );
                                                }

                                                const theme = getGroupColor(assign.shiftGroupId);

                                                if (assign.status === 'off') {
                                                    return (
                                                        <td
                                                            key={dStr}
                                                            onClick={() =>
                                                                isEditing &&
                                                                setSelectedCell({ userId: entry.userId, dateStr: dStr })
                                                            }
                                                            title={localizeExtendedText(assign.note, isAr) || 'OFF'}
                                                            className={`text-center ${weekSep} bg-rose-50/90 text-rose-700 font-black ${
                                                                isEditing ? 'cursor-pointer hover:bg-rose-100' : ''
                                                            } ${isSel ? 'ring-2 ring-inset ring-amber-500' : ''}`}
                                                        >
                                                            <span className="inline-block px-2 py-0.5 rounded-md bg-rose-100/90 border border-rose-200 text-[9.5px] font-black tracking-wide">
                                                                OFF
                                                            </span>
                                                        </td>
                                                    );
                                                }

                                                const cellColor =
                                                    assign.hours >= 12
                                                        ? 'bg-violet-100/90 text-violet-950'
                                                        : assign.status === 'work_8'
                                                        ? theme.cell8
                                                        : theme.cell10;
                                                const cellLoc = assign.location || displayLocation;
                                                const hrUnit = isAr ? 'س' : 'h';

                                                return (
                                                    <td
                                                        key={dStr}
                                                        onClick={() =>
                                                            isEditing &&
                                                            setSelectedCell({ userId: entry.userId, dateStr: dStr })
                                                        }
                                                        title={`${localizeExtendedText(assign.shiftTitle, isAr)}${cellLoc ? ` (${cellLoc})` : ''}: ${assign.startTime} - ${assign.endTime} (${assign.hours}h)${assign.note ? ` — ${localizeExtendedText(assign.note, isAr)}` : ''}`}
                                                        className={`text-center ${weekSep} px-1 py-1.5 ${cellColor} ${
                                                            isEditing ? 'cursor-pointer hover:brightness-95' : ''
                                                        } ${isSel ? 'ring-2 ring-inset ring-amber-500' : ''}`}
                                                    >
                                                        <div className="font-mono text-[9.5px] font-black leading-tight tracking-tight tabular-nums whitespace-nowrap">
                                                            {formatCompactShift(assign.startTime, assign.endTime)}
                                                        </div>
                                                        <div className="mt-0.5 flex flex-wrap items-center justify-center gap-0.5">
                                                            <span
                                                                className={`px-1 py-[0.5px] rounded text-[7.5px] font-black leading-tight ${
                                                                    assign.hours >= 12
                                                                        ? 'bg-violet-600 text-white'
                                                                        : assign.status === 'work_8'
                                                                        ? 'bg-cyan-700 text-white'
                                                                        : 'bg-black/10 text-slate-800'
                                                                }`}
                                                            >
                                                                {assign.hours}{hrUnit}
                                                            </span>
                                                            {cellLoc && (
                                                                <span
                                                                    className="px-1 py-[0.5px] rounded bg-white/85 border border-black/10 text-[7.8px] font-black leading-tight text-slate-900 max-w-[68px] truncate"
                                                                    title={cellLoc}
                                                                >
                                                                    {cellLoc}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    );
                                })}

                                {/* Integrated Read-Only General Schedule Staff Section */}
                                {filteredGeneralRows.length > 0 && (
                                    <>
                                        <tr className="bg-teal-50/95 border-t-2 border-teal-500">
                                            <td
                                                colSpan={3 + allDates.length}
                                                className="px-3.5 py-2 text-[11px] font-black text-teal-900"
                                            >
                                                <div className="flex items-center gap-2">
                                                    <span className="w-5 h-5 rounded-md bg-teal-600 text-white flex items-center justify-center text-[9px] shrink-0">
                                                        <i className="fas fa-link"></i>
                                                    </span>
                                                    <span>
                                                        {isAr
                                                            ? `موظفو الجدول العام — مدمجون للعرض لتوضيح تغطية اليوم كاملة`
                                                            : `General Duty Staff — Combined Read-Only Full Day View`}
                                                    </span>
                                                    <span className="px-1.5 py-0.5 rounded-full bg-teal-100 border border-teal-300 text-teal-800 text-[9.5px] font-black tabular-nums">
                                                        {filteredGeneralRows.length} {isAr ? 'موظف' : 'staff'}
                                                    </span>
                                                </div>
                                            </td>
                                        </tr>
                                        {filteredGeneralRows.map(gr => {
                                            let totalHours = 0;
                                            let workDays = 0;
                                            let leaveCount = 0;
                                            let friCount = 0;
                                            allDates.forEach(dStr => {
                                                const grLeave = findUnavailabilityForDate(unavailabilities, { userId: gr.userId, name: gr.name }, dStr);
                                                if (getSaudiWorkdaySlot(dStr) === -1) {
                                                    if (grLeave) return;
                                                    if (hasFridayData) {
                                                        const fs = getEntryFridayShifts({ userId: gr.userId, name: gr.name }, dStr);
                                                        if (fs.length > 0) {
                                                            friCount++;
                                                            fs.forEach(sh => {
                                                                totalHours += getShiftDurationHoursSafe(sh.startTime, sh.endTime);
                                                            });
                                                        }
                                                    }
                                                    return;
                                                }
                                                if (grLeave) {
                                                    leaveCount++;
                                                    return;
                                                }
                                                workDays++;
                                                totalHours += gr.dailyHours || 0;
                                            });
                                            totalHours = Math.round(totalHours * 10) / 10;

                                            return (
                                                <tr key={gr.id} className="bg-teal-50/20 hover:bg-teal-50/55 transition-colors">
                                                    <td className={`sticky ${isAr ? 'right-0' : 'left-0'} z-10 bg-teal-50/95 px-2.5 py-2 border-s border-slate-200 font-black text-teal-950 shadow-[1px_0_0_0_rgba(203,213,225,0.7)]`}>
                                                        <div className="flex items-center justify-between gap-1.5">
                                                            <div className="flex items-center gap-1.5 min-w-0">
                                                                <span className="w-1 h-6 rounded-full bg-teal-500 shrink-0" />
                                                                <span className="truncate max-w-[105px] text-[11px]" title={gr.name}>
                                                                    {gr.name}
                                                                </span>
                                                            </div>
                                                            <span className="px-1.5 py-0.5 rounded-md bg-teal-600 text-white text-[8px] font-black shrink-0">
                                                                {isAr ? 'عام' : 'GEN'}
                                                            </span>
                                                        </div>
                                                    </td>
                                                    <td className="px-2 py-1.5 text-center border-s border-slate-200 bg-teal-50/35">
                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-100/90 text-teal-900 border border-teal-300 font-black text-[9.5px] leading-tight whitespace-nowrap max-w-[116px]" title={gr.location}>
                                                            <i className="fas fa-map-marker-alt text-[8px] text-teal-600 shrink-0"></i>
                                                            <span className="truncate">{gr.location}</span>
                                                        </span>
                                                        {gr.note && (
                                                            <div
                                                                className="text-[8px] font-semibold text-slate-500 truncate max-w-[112px] mx-auto mt-0.5"
                                                                title={gr.note}
                                                            >
                                                                {gr.note}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-1.5 py-1.5 text-center border-s border-slate-200 bg-teal-50/45 font-bold text-teal-900 whitespace-nowrap tabular-nums">
                                                        <div className="text-[11px] font-black text-teal-700 leading-tight">
                                                            {totalHours}{isAr ? 'س' : 'h'}
                                                        </div>
                                                        <div className="mt-0.5 flex flex-wrap items-center justify-center gap-0.5 text-[8.5px] font-black">
                                                            <span className="px-1 py-[0.5px] rounded bg-teal-100 text-teal-800">
                                                                {workDays}{isAr ? 'ع' : 'd'}
                                                            </span>
                                                            {leaveCount > 0 && (
                                                                <span className="px-1 py-[0.5px] rounded bg-orange-100 border border-orange-300 text-orange-900">
                                                                    {leaveCount}{isAr ? 'إج' : 'L'}
                                                                </span>
                                                            )}
                                                            {friCount > 0 && (
                                                                <span className="px-1 py-[0.5px] rounded bg-amber-100 text-amber-800">
                                                                    {friCount}{isAr ? 'ج' : 'F'}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    {allDates.map(dStr => {
                                                        const dow = new Date(`${dStr}T12:00:00`).getDay();
                                                        const isFri = dow === 5;
                                                        const weekSep = dow === 6 ? 'border-s-2 border-s-slate-400' : 'border-s border-slate-200';
                                                        const grLeave = findUnavailabilityForDate(unavailabilities, { userId: gr.userId, name: gr.name }, dStr);
                                                        if (grLeave) {
                                                            return (
                                                                <td
                                                                    key={dStr}
                                                                    title={`${formatBilingualLeaveLabel(grLeave.label)}${grLeave.note ? ` — ${grLeave.note}` : ''}`}
                                                                    className={`text-center ${weekSep} bg-orange-100/90 text-orange-950 font-black px-1 py-1`}
                                                                >
                                                                    <span className="inline-block px-1 py-0.5 rounded-md bg-white/85 border border-orange-300 text-[7.5px] font-black leading-tight text-orange-900 whitespace-normal max-w-[78px]">
                                                                        {formatBilingualLeaveLabel(grLeave.label)}
                                                                    </span>
                                                                </td>
                                                            );
                                                        }
                                                        if (isFri) {
                                                            const fShifts = hasFridayData
                                                                ? getEntryFridayShifts({ userId: gr.userId, name: gr.name }, dStr)
                                                                : [];
                                                            if (fShifts.length > 0) {
                                                                return (
                                                                    <td
                                                                        key={dStr}
                                                                        className={`bg-amber-100/90 text-amber-950 text-center ${weekSep} px-1 py-1.5`}
                                                                    >
                                                                        {fShifts.map((sh, sIdx) => (
                                                                            <div key={sIdx} className="font-mono text-[9px] font-black leading-tight tracking-tight tabular-nums whitespace-nowrap">
                                                                                {formatCompactShift(sh.startTime, sh.endTime)}
                                                                            </div>
                                                                        ))}
                                                                        <div className="inline-block px-1 py-[0.5px] rounded bg-amber-500/20 text-[7.5px] font-black text-amber-900 leading-none mt-0.5">
                                                                            {isAr ? 'جمعة' : 'Fri'}
                                                                        </div>
                                                                    </td>
                                                                );
                                                            }
                                                            return (
                                                                <td
                                                                    key={dStr}
                                                                    className={`bg-slate-100/90 text-slate-400 text-center ${weekSep} text-[9px] font-bold`}
                                                                >
                                                                    {isAr ? 'جمعة' : 'Fri'}
                                                                </td>
                                                            );
                                                        }
                                                        return (
                                                            <td
                                                                key={dStr}
                                                                className={`text-center ${weekSep} px-1 py-1.5 bg-teal-50/75 text-teal-950`}
                                                                title={`${isAr ? 'الجدول العام' : 'General Duty'} — ${gr.location}: ${gr.shifts.map(sh => `${sh.startTime}-${sh.endTime}`).join(' / ')}`}
                                                            >
                                                                {gr.shifts.map((sh, sIdx) => (
                                                                    <div key={sIdx} className="font-mono text-[9.2px] font-black leading-tight tracking-tight tabular-nums whitespace-nowrap">
                                                                        {formatCompactShift(sh.startTime, sh.endTime)}
                                                                    </div>
                                                                ))}
                                                                <div
                                                                    className="mt-0.5 inline-block px-1 py-[0.5px] rounded bg-white/90 border border-teal-200 text-[7.8px] font-black leading-tight text-teal-900 max-w-[68px] truncate"
                                                                    title={gr.location}
                                                                >
                                                                    {gr.location}
                                                                </div>
                                                            </td>
                                                        );
                                                    })}
                                                </tr>
                                            );
                                        })}
                                    </>
                                )}
                            </tbody>
                            {/* Daily Coverage Summary Footer */}
                            <tfoot>
                                <tr className="bg-slate-100/95 border-t-2 border-slate-400 font-black text-slate-800">
                                    <td className={`sticky ${isAr ? 'right-0' : 'left-0'} z-10 bg-slate-100 px-3 py-2.5 border-s border-slate-300 shadow-[1px_0_0_0_rgba(148,163,184,0.7)]`}>
                                        <div className="flex items-center gap-1.5 text-[11px]">
                                            <i className="fas fa-users text-slate-500 text-[10px]"></i>
                                            <span>{isAr ? 'التغطية اليومية' : 'Daily Coverage'}</span>
                                        </div>
                                    </td>
                                    <td className="px-2 py-2 text-center border-s border-slate-300 text-[9px] text-slate-500 tabular-nums">
                                        {filteredEntries.length + filteredGeneralRows.length} {isAr ? 'موظف' : 'staff'}
                                    </td>
                                    <td className="px-1.5 py-2 text-center border-s border-slate-300 text-[8.5px] text-slate-500 leading-tight">
                                        <div className="text-emerald-700 font-black">{isAr ? 'حضور' : 'On'}</div>
                                        <div className="text-rose-600 font-bold">{isAr ? 'أوف' : 'OFF'}</div>
                                    </td>
                                    {allDates.map(dStr => {
                                        const dow = new Date(`${dStr}T12:00:00`).getDay();
                                        const isFri = dow === 5;
                                        const weekSep = dow === 6 ? 'border-s-2 border-s-slate-400' : 'border-s border-slate-300';
                                        if (isFri) {
                                            if (hasFridayData) {
                                                const friAll = fridayShiftsByDate.get(dStr) || [];
                                                const matchedCount = filteredEntries.filter(e => getEntryFridayShifts(e, dStr).length > 0).length;
                                                const totalUnique = new Set(friAll.map(s => s.userId || normalizeStaffName(s.name))).size;
                                                if (matchedCount > 0 || totalUnique > 0) {
                                                    return (
                                                        <td
                                                            key={dStr}
                                                            className={`bg-amber-50 text-center ${weekSep} py-1.5 px-1 tabular-nums`}
                                                            title={isAr ? `من الممتد: ${matchedCount} | إجمالي جدول الجمعة: ${totalUnique}` : `Extended on Friday: ${matchedCount} | Total Friday roster: ${totalUnique}`}
                                                        >
                                                            <div className="inline-block px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-[10px] text-amber-900 leading-none font-black">
                                                                {matchedCount}
                                                            </div>
                                                            <div className="text-[7.5px] text-amber-700 leading-none mt-0.5 font-bold">
                                                                /{totalUnique} {isAr ? 'ج' : 'F'}
                                                            </div>
                                                        </td>
                                                    );
                                                }
                                            }
                                            return (
                                                <td
                                                    key={dStr}
                                                    className={`bg-slate-200/80 text-center ${weekSep} text-[9px] text-slate-400`}
                                                >
                                                    —
                                                </td>
                                            );
                                        }
                                        const st = dailyStats[dStr];
                                        const totalOn = (st?.working ?? 0) + (st?.genWorking ?? 0);
                                        return (
                                            <td
                                                key={dStr}
                                                className={`text-center ${weekSep} py-1.5 px-1 tabular-nums`}
                                                title={
                                                    [
                                                        ...config.groups.map(g => `${localizeExtendedText(g.title, isAr)}: ${st?.byGroup[g.id] || 0}`),
                                                        st?.genWorking ? `${isAr ? 'الجدول العام' : 'General'}: ${st.genWorking}` : '',
                                                    ]
                                                        .filter(Boolean)
                                                        .join(' | ')
                                                }
                                            >
                                                <div className="inline-block min-w-[22px] px-1 py-0.5 rounded bg-emerald-100 border border-emerald-200 text-[10px] text-emerald-800 leading-none font-black">
                                                    {totalOn}
                                                </div>
                                                {st?.genWorking > 0 && (
                                                    <div className="text-[7.5px] text-teal-700 leading-none mt-0.5 font-bold">
                                                        {st.working}{isAr ? 'م' : 'E'}+{st.genWorking}{isAr ? 'ع' : 'G'}
                                                    </div>
                                                )}
                                                <div className="text-[8px] text-rose-600 leading-none mt-0.5 font-bold">
                                                    -{st?.off ?? 0} {isAr ? 'أوف' : 'OFF'}
                                                </div>
                                                {(st?.leave ?? 0) > 0 && (
                                                    <div className="text-[7.5px] text-orange-700 leading-none mt-0.5 font-black">
                                                        -{st.leave} {isAr ? 'إج' : 'L'}
                                                    </div>
                                                )}
                                            </td>
                                        );
                                    })}
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </div>
            )}

            {/* SCHEDULE-WIDE NOTES BLOCK */}
            {(isEditing || (config.notes && config.notes.trim() !== '')) && (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
                    <label className="block text-xs font-black text-slate-700 mb-1.5 flex items-center gap-2">
                        <i className="fas fa-sticky-note text-amber-500"></i>
                        {isAr ? 'ملاحظات وتعليمات الجدول:' : 'Schedule Notes & Instructions:'}
                    </label>
                    {isEditing ? (
                        <textarea
                            rows={2}
                            value={config.notes || ''}
                            onChange={e => onChange({ ...config, notes: e.target.value })}
                            placeholder={
                                isAr
                                    ? 'أضف أي ملاحظات عامة للموظفين (مثل: تعليمات استلام الأجهزة، تغطية البورتابل والطوارئ...)'
                                    : 'Add general notes for staff (e.g. equipment handover, portable & ER coverage...)'
                            }
                            className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-xs font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-200"
                        />
                    ) : (
                        <p className="text-xs font-semibold text-slate-700 whitespace-pre-line">
                            {config.notes}
                        </p>
                    )}
                </div>
            )}

            <div className="hidden print:block mt-4">
                <PrintFooter />
            </div>

            {/* Print Options Modal */}
            {showPrintModal && (
                <div
                    className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4 print:hidden"
                    dir={isAr ? 'rtl' : 'ltr'}
                    onClick={() => setShowPrintModal(false)}
                >
                    <div
                        className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center">
                                    <i className="fas fa-print text-sm"></i>
                                </div>
                                <div>
                                    <h3 className="text-sm font-black">
                                        {isAr ? 'طباعة جدول الشهر الممتد' : 'Print Extended Month Schedule'}
                                    </h3>
                                    <p className="text-[11px] text-slate-300 tabular-nums">
                                        {effectiveStart} → {effectiveEnd} ({allDates.length} {isAr ? 'يوم' : 'days'}) · {filteredEntries.length} {isAr ? 'موظف' : 'staff'}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowPrintModal(false)}
                                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
                            >
                                <i className="fas fa-times"></i>
                            </button>
                        </div>

                        <div className="p-5 space-y-4">
                            <div>
                                <div className="text-xs font-black text-slate-800 mb-2">
                                    {isAr ? 'اختر شكل الطباعة (A4 عرضي):' : 'Choose print layout (A4 Landscape):'}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() => setPrintLayout('full_month')}
                                        className={`p-3 rounded-xl border-2 text-start transition-all cursor-pointer ${
                                            printLayout === 'full_month'
                                                ? 'border-indigo-600 bg-indigo-50/70'
                                                : 'border-slate-200 hover:border-slate-300 bg-white'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between mb-1">
                                            <span className="text-xs font-black text-slate-900">
                                                {isAr ? 'الشهر كامل (صفحة واحدة)' : 'Full Month (1 Page)'}
                                            </span>
                                            <i className={`fas fa-check-circle text-sm ${printLayout === 'full_month' ? 'text-indigo-600' : 'text-slate-200'}`}></i>
                                        </div>
                                        <p className="text-[10px] text-slate-600 leading-relaxed">
                                            {isAr
                                                ? 'جميع أيام الشهر من أول يوم لآخر يوم في ورقة A4 عرضية واحدة بدون أي قص.'
                                                : 'Every day of the month fits cleanly on a single A4 Landscape sheet.'}
                                        </p>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setPrintLayout('biweekly_split')}
                                        className={`p-3 rounded-xl border-2 text-start transition-all cursor-pointer ${
                                            printLayout === 'biweekly_split'
                                                ? 'border-indigo-600 bg-indigo-50/70'
                                                : 'border-slate-200 hover:border-slate-300 bg-white'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between mb-1">
                                            <span className="text-xs font-black text-slate-900">
                                                {isAr ? 'مقسّم صفحتين (خط أكبر)' : 'Split 2 Pages (Larger Text)'}
                                            </span>
                                            <i className={`fas fa-check-circle text-sm ${printLayout === 'biweekly_split' ? 'text-indigo-600' : 'text-slate-200'}`}></i>
                                        </div>
                                        <p className="text-[10px] text-slate-600 leading-relaxed">
                                            {isAr
                                                ? 'مثالي للوحة الإعلانات؛ يقسم الشهر إلى نصفين بخط أوضح مع اسم المكان.'
                                                : 'Ideal for notice boards; splits the month into 2 legible halves.'}
                                        </p>
                                    </button>
                                </div>
                            </div>

                            <div className="space-y-2 pt-2 border-t border-slate-100">
                                <div className="text-xs font-black text-slate-800 mb-1.5">
                                    {isAr ? 'خيارات إضافية:' : 'Display options:'}
                                </div>
                                <label className="flex items-center gap-2.5 text-xs font-bold text-slate-700 cursor-pointer select-none">
                                    <input
                                        type="checkbox"
                                        checked={printGroupByShift}
                                        onChange={e => setPrintGroupByShift(e.target.checked)}
                                        className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                                    />
                                    <span>{isAr ? 'تجميع الموظفين حسب الشفت (مع فواصل ملونة واضحة)' : 'Group staff by shift with color-coded headers'}</span>
                                </label>
                                <label className="flex items-center gap-2.5 text-xs font-bold text-slate-700 cursor-pointer select-none">
                                    <input
                                        type="checkbox"
                                        checked={printShowLoc}
                                        onChange={e => setPrintShowLoc(e.target.checked)}
                                        className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                                    />
                                    <span>
                                        {isAr
                                            ? 'إظهار اسم مكان العمل داخل كل خلية في الجدول المطبوع'
                                            : 'Show unit/location name inside every cell'}
                                    </span>
                                </label>
                                <label className={`flex items-center gap-2.5 text-xs font-bold cursor-pointer select-none ${integratedGeneralRows.length > 0 ? 'text-teal-900' : 'text-slate-400'}`}>
                                    <input
                                        type="checkbox"
                                        checked={printIncludeGeneral && integratedGeneralRows.length > 0}
                                        disabled={integratedGeneralRows.length === 0}
                                        onChange={e => setPrintIncludeGeneral(e.target.checked)}
                                        className="w-4 h-4 rounded text-teal-600 focus:ring-teal-500 disabled:opacity-50"
                                    />
                                    <span>
                                        {integratedGeneralRows.length > 0
                                            ? isAr
                                                ? `إدراج باقي موظفي الجدول العام في الطباعة (${integratedGeneralRows.length} موظف) لتوضيح اليوم كامل`
                                                : `Include General Duty staff in print (${integratedGeneralRows.length} staff)`
                                            : isAr
                                            ? 'إدراج موظفي الجدول العام (لا توجد بيانات في الجدول العام)'
                                            : 'Include General Duty staff (none available)'}
                                    </span>
                                </label>
                                <label className="flex items-center gap-2.5 text-xs font-bold text-slate-700 cursor-pointer select-none">
                                    <input
                                        type="checkbox"
                                        checked={printShowTotals}
                                        onChange={e => setPrintShowTotals(e.target.checked)}
                                        className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                                    />
                                    <span>{isAr ? 'إظهار صف التغطية اليومية (حضور / أوف)' : 'Include daily coverage summary footer row'}</span>
                                </label>
                                <label className="flex items-center gap-2.5 text-xs font-bold text-slate-700 cursor-pointer select-none">
                                    <input
                                        type="checkbox"
                                        checked={printShowSigs}
                                        onChange={e => setPrintShowSigs(e.target.checked)}
                                        className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                                    />
                                    <span>{isAr ? 'إظهار خانات التوقيع والاعتماد أسفل الصفحة' : 'Include signature lines at bottom'}</span>
                                </label>
                                <label className={`flex items-center gap-2.5 text-xs font-bold cursor-pointer select-none ${hasFridayData ? 'text-amber-900' : 'text-slate-400'}`}>
                                    <input
                                        type="checkbox"
                                        checked={printIncludeFriday && hasFridayData}
                                        disabled={!hasFridayData}
                                        onChange={e => setPrintIncludeFriday(e.target.checked)}
                                        className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500 disabled:opacity-50"
                                    />
                                    <span>
                                        {hasFridayData
                                            ? isAr
                                                ? `إظهار دوامات الجمعة من جدول الجمع داخل عمود الجمعة (${fridayShiftsByDate.size} جمعة)`
                                                : `Include Friday shifts from Friday roster (${fridayShiftsByDate.size} Fridays)`
                                            : isAr
                                            ? 'إظهار دوامات الجمعة (لا توجد بيانات في جدول الجمع بعد)'
                                            : 'Include Friday shifts (no Friday roster data yet)'}
                                    </span>
                                </label>
                            </div>
                        </div>

                        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setShowPrintModal(false)}
                                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200 transition-colors cursor-pointer"
                            >
                                {isAr ? 'إلغاء' : 'Cancel'}
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    const printConfig =
                                        matrixUnitFilters.length > 0
                                            ? {
                                                  ...config,
                                                  title: `${localizeExtendedText(config.title, isAr) || (isAr ? 'جدول الورديات الممتدة' : 'Extended Shifts Schedule')} (${matrixUnitFilters.join(' + ')})`,
                                                  entries: filteredEntries,
                                              }
                                            : config;
                                    const printGeneral =
                                        matrixUnitFilters.length > 0
                                            ? filteredGeneralRows
                                            : integratedGeneralRows;
                                    printExtendedRotationSchedule(printConfig, {
                                        layout: printLayout,
                                        showLocationInCell: printShowLoc,
                                        showDailyTotals: printShowTotals,
                                        showSignatures: printShowSigs,
                                        groupByShift: printGroupByShift,
                                        isAr,
                                        publishMonth,
                                        effectiveStart,
                                        effectiveEnd,
                                        searchTerm,
                                        fridayData,
                                        fridayColumns,
                                        ramadanFridayData,
                                        ramadanFridayColumns,
                                        ramadanStartDate,
                                        ramadanEndDate,
                                        includeFridayRoster: printIncludeFriday,
                                        generalRows: printGeneral,
                                        includeGeneralStaff: printIncludeGeneral,
                                    });
                                    setShowPrintModal(false);
                                }}
                                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-black bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-all cursor-pointer"
                            >
                                <i className="fas fa-print"></i>
                                {isAr ? 'طباعة الآن' : 'Print Now'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <RotationOptimizerModal
                isOpen={showOptimizerModal}
                onClose={() => setShowOptimizerModal(false)}
                config={config}
                allUsers={allUsers}
                globalStartDate={effectiveStart}
                globalEndDate={effectiveEnd}
                generalColumns={generalColumns}
                commonDuties={commonDuties}
                locations={locations}
                unitSuggestions={locationSuggestions}
                isAr={isAr}
                onApply={(nextCfg, msg) => {
                    onChange(nextCfg);
                    setHasPendingChanges(false);
                    setDateRangeError(null);
                    setGenerationFeedback(msg);
                    setSelectedCell(null);
                }}
            />
        </div>
    );
};

export default ExtendedRotationScheduleView;
