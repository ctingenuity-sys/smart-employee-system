
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { db } from '../firebase';
// @ts-ignore
import { collection, addDoc, getDocs, Timestamp, query, where, writeBatch, doc, deleteDoc, updateDoc, orderBy, setDoc, getDoc } from 'firebase/firestore';
import { ModalityColumn, CommonDuty, FridayScheduleRow, HolidayScheduleRow, SavedTemplate, User, Location, VisualStaff, DoctorScheduleRow, DoctorFridayRow, ScheduleColumn, DateException, Schedule, ExtendedScheduleConfig, ExtendedStaffUnavailability } from '../types';
import { isOperationalStaff } from '../utils/staffUtils';
import { createDefaultExtendedSchedule, enumerateDateRange, generateExtendedRotationSchedule, getSaudiWorkdaySlot } from '../utils/extendedScheduleGenerator';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { useDepartment } from '../contexts/DepartmentContext';
import { useFilteredUsers } from '../hooks/useFilteredUsers';
import GeneralScheduleView from '../components/schedule/GeneralScheduleView';
import FridayScheduleView from '../components/schedule/FridayScheduleView';
import HolidayScheduleView from '../components/schedule/HolidayScheduleView';
import DoctorScheduleView from '../components/schedule/DoctorScheduleView';
import DoctorFridayScheduleView from '../components/schedule/DoctorFridayScheduleView';
import ExceptionScheduleView from '../components/schedule/ExceptionScheduleView';
import RamadanScheduleView from '../components/schedule/RamadanScheduleView';
import ExtendedRotationScheduleView from '../components/schedule/ExtendedRotationScheduleView';
import CoverageAnalyticsView from '../components/schedule/CoverageAnalyticsView';
import StaffUnavailabilityBar from '../components/schedule/StaffUnavailabilityBar';
import { DaySolutionApplyPayload } from '../components/schedule/ApplySolutionModal';
import {
    applyRebalanceActions,
    RebalanceAction,
    RebalanceAppliedState,
    RebalanceSimulationResult,
} from '../utils/scheduleRebalancer';
import StaffSidebar from '../components/schedule/StaffSidebar';
import { QuickStaffRotationPopover } from '../components/schedule/QuickStaffRotationPopover';
import { StaffSixMonthHistoryModal } from '../components/schedule/StaffSixMonthHistoryModal';
import Loading from '../components/Loading';
import Toast from '../components/Toast';
import Modal from '../components/Modal';
import EmailSendToggle from '../components/EmailSendToggle';
import EmailRecipientsModal, { getUniqueDeliverableEmails } from '../components/EmailRecipientsModal';
import { EmailTableSection, formatEmailOutcomeSuffix, sendOptionalEmail } from '../utils/emailService';
// @ts-ignore
import { useNavigate } from 'react-router-dom';

// ... (Keep existing Helper Functions: convertTo24Hour, parseMultiShifts, normalizeDigits, extractDateFromText)
const normalizeDigits = (str: string) => {
    return str.replace(/[٠-٩]/g, d => "0123456789"["٠١٢٣٤٥٦٧٨٩".indexOf(d)]);
};

const convertTo24Hour = (timeStr: string): string | undefined => {
    if (!timeStr) return undefined; // بدلاً من null
    let s = normalizeDigits(String(timeStr).toLowerCase().trim());
    
    s = s.replace(/12mn0/g, '24:00'); 
    s = s.replace(/12mn/g, '24:00');

    s = s.replace(/(\d+)\.(\d+)/, '$1:$2');
    if (s.match(/\b12\s*:?\s*0{0,2}\s*mn\b/) || s.includes('midnight')) return '24:00';
    if (s.match(/\b12\s*:?\s*0{0,2}\s*n\b/) || s.includes('noon')) return '12:00';
    
    let modifier = null;
    if (s.includes('pm') || s.includes('p.m') || s.includes('م') || s.includes('مساء')) modifier = 'pm';
    else if (s.includes('am') || s.includes('a.m') || s.includes('ص') || s.includes('صباح')) modifier = 'am';
    
    const cleanTime = s.replace(/[^\d:]/g, ''); 
    const parts = cleanTime.split(':');
    
    if (parts.length === 0 || parts[0] === '') return undefined;
    
    let h = parseInt(parts[0], 10);
    let m = parts[1] ? parseInt(parts[1], 10) : 0;
    
    if (modifier) {
        if (modifier === 'pm' && h < 12) h += 12;
        if (modifier === 'am' && h === 12) h = 0;
    }
    
    if (h > 24) return undefined; // بدلاً من null
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
};
    

const parseMultiShifts = (text: string) => {
    if (!text) return [];
    let cleanText = normalizeDigits(text.replace(/[()（）]/g, ' ').trim());
    const segments = cleanText.split(/[\/,]|\s+and\s+|&|\s+(?=\d{1,2}(?::\d{2})?\s*(?:am|pm|mn|noon))/i);
    const shifts: { start: string, end: string }[] = [];
    
    // Helper to check if string contains AM/PM
    const hasAmPm = (str: string) => /am|pm|ص|م|مساء|صباح/i.test(str);

    segments.forEach(seg => {
        const trimmed = seg.trim();
        if(!trimmed) return;
        const rangeParts = trimmed.split(/\s*(?:[-–—]|\bto\b|الى|إلى)\s*/i);
        if (rangeParts.length >= 2) {
            const startStr = rangeParts[0].trim();
            const endStr = rangeParts[rangeParts.length - 1].trim(); 
            let s = convertTo24Hour(startStr);
            let e = convertTo24Hour(endStr);
            
            if (s && e) {
                // Logic to fix 8-4 to 08:00-16:00
                const startHour = parseInt(s.split(':')[0]);
                const endHour = parseInt(e.split(':')[0]);

                if (!hasAmPm(startStr) && !hasAmPm(endStr)) {
                    if (endHour < startHour) {
                        // Add 12 hours to end
                        let newEndHour = endHour + 12;
                        if (newEndHour > 24) newEndHour -= 24;
                        e = `${newEndHour.toString().padStart(2, '0')}:${e.split(':')[1]}`;
                    }
                }
                shifts.push({ start: s, end: e });
            }
        }
    });
    return shifts;
};

const extractDateFromText = (input: string, defaultYear?: number): string | undefined => {
    if (!input) return undefined; // بدلاً من null
    let text = normalizeDigits(input).trim();
    const year = defaultYear || new Date().getFullYear();

    const dmyFull = text.match(/(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{4})/);
    if (dmyFull) {
        return `${dmyFull[3]}-${dmyFull[2].padStart(2, '0')}-${dmyFull[1].padStart(2, '0')}`;
    }

    const ymdFull = text.match(/(\d{4})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{1,2})/);
    if (ymdFull) {
         return `${ymdFull[1]}-${ymdFull[2].padStart(2, '0')}-${ymdFull[3].padStart(2, '0')}`;
    }
    
    const dmShort = text.match(/(\d{1,2})\s*[-/.]\s*(\d{1,2})/);
    if (dmShort) {
        const d = parseInt(dmShort[1]);
        const m = parseInt(dmShort[2]);
        if (m <= 12 && d <= 31) {
            return `${year}-${m.toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
        }
    }

    return undefined;
};

// ... (Keep Default Columns definitions)
const defaultFridayCols: ScheduleColumn[] = [
    { id: 'morning', title: 'MORNING', time: '08:00 - 17:00' },
    { id: 'evening', title: 'EVENING', time: '15:00 - 24:00' },
    { id: 'broken', title: 'BROKEN', time: '09:00 - 13:00, 17:00 - 22:00' },
    { id: 'cathLab', title: 'CATH LAB', time: '08:00 - 20:00' },
    { id: 'mri', title: 'MRI', time: '09:00 - 13:00, 17:00 - 22:00' },
    { id: 'night', title: 'NIGHT', time: '23:00 - 08:00' }
];

const defaultHolidayCols: ScheduleColumn[] = [
    { id: 'morning', title: 'MORNING', time: '08:00 - 20:00' },
    { id: 'evening', title: 'EVENING', time: '20:00 - 08:00' },
    { id: 'broken', title: 'BROKEN', time: '' },
    { id: 'cathLab', title: 'CATH LAB', time: '' },
    { id: 'mri', title: 'MRI', time: '' },
    { id: 'night', title: 'NIGHT', time: '' }
];

const defaultDoctorCols: ScheduleColumn[] = [
    { id: 'broken1', title: 'BROKEN SHIFT', subTitle: '9am-1pm & 5pm-9pm\nCT AND MRI', time: '09:00 - 13:00, 17:00 - 21:00' },
    { id: 'broken2', title: 'BROKEN SHIFT', subTitle: '9am-1pm & 5pm-9pm\nXRAYS + USG', time: '09:00 - 13:00, 17:00 - 21:00' },
    { id: 'morning', title: 'STRAIGHT MORNING', subTitle: '9am-5pm\nXRAYS + USG', time: '09:00 - 17:00' },
    { id: 'evening', title: 'STRAIGHT EVENING', subTitle: '5pm-1am\nXRAYS + USG', time: '17:00 - 01:00' },
    { id: 'night', title: 'NIGHT SHIFT', subTitle: '1am-9am', time: '01:00 - 09:00' }
];

const defaultDoctorFridayCols: ScheduleColumn[] = [
    { id: 'col1', title: 'CT & MRI', time: '09:00 - 13:00, 17:00 - 21:00' },
    { id: 'col2', title: 'ROUTINE + USG', time: '09:00 - 13:00, 17:00 - 21:00' },
    { id: 'col3', title: 'ROUTINE + USG', time: '13:00 - 21:00' },
    { id: 'col4', title: 'NIGHT SHIFT', time: '21:00 - 09:00' }
];

// Helper to batch delete large sets of docs
const deleteDocsInBatches = async (docs: any[]) => {
    const chunkSize = 400; 
    for (let i = 0; i < docs.length; i += chunkSize) {
        const batch = writeBatch(db);
        const chunk = docs.slice(i, i + chunkSize);
        chunk.forEach(d => batch.delete(d.ref));
        await batch.commit();
    }
};

// In-memory + localStorage workspace persistence so navigating away and returning keeps the open schedule exactly as-is
const WORKSPACE_STORAGE_PREFIX = 'schedule_builder_workspace_v1_';
const workspaceMemoryCache = new Map<string, any>();

const getWorkspaceKey = (deptId?: string | null) => `${WORKSPACE_STORAGE_PREFIX}${deptId || 'default'}`;

const readSavedWorkspace = (deptId?: string | null): any | null => {
    const key = getWorkspaceKey(deptId);
    if (workspaceMemoryCache.has(key)) {
        return workspaceMemoryCache.get(key);
    }
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
            workspaceMemoryCache.set(key, parsed);
            return parsed;
        }
    } catch {}
    return null;
};

const writeSavedWorkspace = (deptId: string | null | undefined, snapshot: any): void => {
    const key = getWorkspaceKey(deptId);
    workspaceMemoryCache.set(key, snapshot);
    try {
        localStorage.setItem(key, JSON.stringify(snapshot));
    } catch {
        // Memory cache still preserves the exact workspace across in-app navigation
    }
};

const getDefaultGeneralData = (): ModalityColumn[] => [
    { id: '1', title: 'MRI', defaultTime: '8 AM - 8 PM', colorClass: 'bg-blue-100 text-blue-900', staff: [] },
    { id: '2', title: 'CT Scan', defaultTime: '24 Hours', colorClass: 'bg-green-100 text-green-900', staff: [] }
];

const getDefaultCommonDuties = (): CommonDuty[] => [
    { section: 'Night Shift', time: '11 PM - 8 AM', staff: [] }
];

const getDefaultRamadanData = (): ModalityColumn[] => [
    { id: '1', title: 'MRI', defaultTime: '10:00 - 16:00, 21:00 - 02:00', colorClass: 'bg-blue-100', staff: [] }
];

const getDefaultRamadanCommonDuties = (): CommonDuty[] => [
    { section: 'Night Shift (Ramadan)', time: '01:00 - 09:00', staff: [] }
];

const ScheduleBuilder: React.FC = () => {
    // ... (Keep existing State Hooks)
    const { t, dir, language } = useLanguage();
    const { selectedDepartmentId } = useDepartment();
    const navigate = useNavigate();
    const [visualSubTab, setVisualSubTab] = useState<'general' | 'extended' | 'analytics' | 'friday' | 'holiday' | 'ramadan' | 'doctor' | 'doctor_friday' | 'exceptions'>(() => readSavedWorkspace(selectedDepartmentId)?.visualSubTab || 'general');
    const [analyticsFocus, setAnalyticsFocus] = useState<{
        period: 'general' | 'ramadan' | 'exceptions';
        scope: 'day' | 'week' | 'month';
        date?: string;
        trigger: number;
    }>({ period: 'general', scope: 'day', trigger: 0 });
    const openAnalyticsWithFocus = (
        period: 'general' | 'ramadan' | 'exceptions',
        scope: 'day' | 'week' | 'month' = 'month',
        date?: string
    ) => {
        setAnalyticsFocus({ period, scope, date, trigger: Date.now() });
        setVisualSubTab('analytics');
    };
    const [isEditingVisual, setIsEditingVisual] = useState<boolean>(() => readSavedWorkspace(selectedDepartmentId)?.isEditingVisual ?? true);
    const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() => readSavedWorkspace(selectedDepartmentId)?.isSidebarOpen ?? true);
    const [activeTemplateId, setActiveTemplateId] = useState<string | undefined>(() => readSavedWorkspace(selectedDepartmentId)?.activeTemplateId);
    const [activeTemplateName, setActiveTemplateName] = useState<string>(() => readSavedWorkspace(selectedDepartmentId)?.activeTemplateName || '');
    const [activePublishId, setActivePublishId] = useState<string | undefined>(() => readSavedWorkspace(selectedDepartmentId)?.activePublishId);
    const [generalData, setGeneralData] = useState<ModalityColumn[]>(() => readSavedWorkspace(selectedDepartmentId)?.generalData || getDefaultGeneralData());
    const [commonDuties, setCommonDuties] = useState<CommonDuty[]>(() => readSavedWorkspace(selectedDepartmentId)?.commonDuties || getDefaultCommonDuties());
    const [extendedSchedule, setExtendedSchedule] = useState<ExtendedScheduleConfig>(() => readSavedWorkspace(selectedDepartmentId)?.extendedSchedule || createDefaultExtendedSchedule());
    const sharedUnavailabilities = useMemo(
        () => (Array.isArray(extendedSchedule.unavailabilities) ? extendedSchedule.unavailabilities : []),
        [extendedSchedule.unavailabilities]
    );
    const handleUpdateUnavailabilities = (nextList: ExtendedStaffUnavailability[], feedbackMsg?: string) => {
        setExtendedSchedule(prev => {
            const prevList = Array.isArray(prev.unavailabilities) ? prev.unavailabilities : [];
            const removed = prevList.length > nextList.length;
            const nextCfg: ExtendedScheduleConfig = { ...prev, unavailabilities: nextList };
            const effStart = prev.startDate || globalStartDate;
            const effEnd = prev.endDate || globalEndDate;

            if (removed && prev.groups.some(g => g.staffIds.length > 0) && effStart && effEnd && effStart <= effEnd) {
                return generateExtendedRotationSchedule(nextCfg, employees, effStart, effEnd);
            }

            // Stamp any newly added leave ranges directly onto matching Extended entries
            const nextEntries = prev.entries.map(entry => {
                const normEntry = (entry.name || '').trim().toLowerCase();
                let changed = false;
                const nextDays = { ...entry.days };
                nextList.forEach(item => {
                    const isNew = !prevList.some(p => p.id === item.id);
                    if (!isNew) return;
                    const normTarget = (item.staffName || '').trim().toLowerCase();
                    const matches =
                        (item.userId && entry.userId === item.userId) ||
                        Boolean(normEntry && normTarget && normEntry === normTarget);
                    if (!matches) return;
                    enumerateDateRange(item.startDate, item.endDate).forEach(dStr => {
                        if (getSaudiWorkdaySlot(dStr) === -1) return;
                        const existing = nextDays[dStr];
                        const grpId = existing?.shiftGroupId || entry.initialGroupId;
                        const grp = prev.groups.find(g => g.id === grpId) || prev.groups[0];
                        nextDays[dStr] = {
                            shiftGroupId: grp?.id || grpId,
                            shiftTitle: grp?.title || existing?.shiftTitle || '',
                            startTime: '',
                            endTime: '',
                            hours: 0,
                            status: 'leave',
                            leaveLabel: item.label || 'إجازة',
                            note: item.note || item.label || 'إجازة',
                        };
                        changed = true;
                    });
                });
                return changed ? { ...entry, days: nextDays } : entry;
            });

            return { ...nextCfg, entries: nextEntries };
        });
        if (feedbackMsg) setToast({ msg: feedbackMsg, type: 'success' });
    };
    const [ramadanData, setRamadanData] = useState<ModalityColumn[]>(() => readSavedWorkspace(selectedDepartmentId)?.ramadanData || getDefaultRamadanData());
    const [ramadanCommonDuties, setRamadanCommonDuties] = useState<CommonDuty[]>(() => readSavedWorkspace(selectedDepartmentId)?.ramadanCommonDuties || getDefaultRamadanCommonDuties());
    const [ramadanFridayData, setRamadanFridayData] = useState<FridayScheduleRow[]>(() => readSavedWorkspace(selectedDepartmentId)?.ramadanFridayData || []);
    const [ramadanFridayColumns, setRamadanFridayColumns] = useState<ScheduleColumn[]>(() => readSavedWorkspace(selectedDepartmentId)?.ramadanFridayColumns || defaultFridayCols);
    const [ramadanStartDate, setRamadanStartDate] = useState<string>(() => readSavedWorkspace(selectedDepartmentId)?.ramadanStartDate || '');
    const [ramadanEndDate, setRamadanEndDate] = useState<string>(() => readSavedWorkspace(selectedDepartmentId)?.ramadanEndDate || '');
    const [fridayData, setFridayData] = useState<FridayScheduleRow[]>(() => readSavedWorkspace(selectedDepartmentId)?.fridayData || []);
    const [holidayData, setHolidayData] = useState<HolidayScheduleRow[]>(() => readSavedWorkspace(selectedDepartmentId)?.holidayData || []);
    const [doctorData, setDoctorData] = useState<DoctorScheduleRow[]>(() => readSavedWorkspace(selectedDepartmentId)?.doctorData || []);
    const [doctorFridayData, setDoctorFridayData] = useState<DoctorFridayRow[]>(() => readSavedWorkspace(selectedDepartmentId)?.doctorFridayData || []);
    const [exceptions, setExceptions] = useState<DateException[]>(() => readSavedWorkspace(selectedDepartmentId)?.exceptions || []); 
    const [fridayColumns, setFridayColumns] = useState<ScheduleColumn[]>(() => readSavedWorkspace(selectedDepartmentId)?.fridayColumns || defaultFridayCols);
    const [holidayColumns, setHolidayColumns] = useState<ScheduleColumn[]>(() => readSavedWorkspace(selectedDepartmentId)?.holidayColumns || defaultHolidayCols);
    const [doctorColumns, setDoctorColumns] = useState<ScheduleColumn[]>(() => readSavedWorkspace(selectedDepartmentId)?.doctorColumns || defaultDoctorCols);
    const [doctorFridayColumns, setDoctorFridayColumns] = useState<ScheduleColumn[]>(() => readSavedWorkspace(selectedDepartmentId)?.doctorFridayColumns || defaultDoctorFridayCols);
    const [allEmployees, setAllEmployees] = useState<User[]>([]);
    const employees = useFilteredUsers(allEmployees);
    const [allLocations, setAllLocations] = useState<Location[]>([]);
    const [savedTemplates, setSavedTemplates] = useState<SavedTemplate[]>([]);
    const [loading, setLoading] = useState(true);
    const [publishMonth, setPublishMonth] = useState<string>(() => readSavedWorkspace(selectedDepartmentId)?.publishMonth || new Date().toISOString().slice(0, 7));
    const [globalStartDate, setGlobalStartDate] = useState<string>(() => readSavedWorkspace(selectedDepartmentId)?.globalStartDate ?? new Date().toISOString().slice(0, 10));
    const [globalEndDate, setGlobalEndDate] = useState<string>(() => readSavedWorkspace(selectedDepartmentId)?.globalEndDate ?? new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).toISOString().slice(0, 10));

    const getMonthBounds = (ym: string): { start: string; end: string } | null => {
        if (!/^\d{4}-\d{2}$/.test(ym)) return null;
        const [yStr, mStr] = ym.split('-');
        const y = parseInt(yStr, 10);
        const m = parseInt(mStr, 10);
        const lastDay = new Date(y, m, 0).getDate();
        return {
            start: `${yStr}-${mStr}-01`,
            end: `${yStr}-${mStr}-${String(lastDay).padStart(2, '0')}`,
        };
    };

    const syncExtendedDates = (nextStart: string, nextEnd: string) => {
        setExtendedSchedule(prev => {
            const updated: ExtendedScheduleConfig = {
                ...prev,
                startDate: nextStart,
                endDate: nextEnd,
            };
            const hasStaff = prev.groups.some(g => g.staffIds.length > 0);
            if (prev.entries.length > 0 && hasStaff && nextStart && nextEnd && nextStart <= nextEnd) {
                return generateExtendedRotationSchedule(updated, employees, nextStart, nextEnd);
            }
            return updated;
        });
    };

    const handlePublishMonthChange = (nextMonth: string) => {
        setPublishMonth(nextMonth);
        const bounds = getMonthBounds(nextMonth);
        if (bounds) {
            setGlobalStartDate(bounds.start);
            setGlobalEndDate(bounds.end);
            syncExtendedDates(bounds.start, bounds.end);
        }
    };

    const handleGlobalStartDateChange = (nextStart: string) => {
        setGlobalStartDate(nextStart);
        let nextEnd = globalEndDate;
        if (nextStart && (!nextEnd || nextStart > nextEnd)) {
            const bounds = getMonthBounds(nextStart.slice(0, 7));
            nextEnd = bounds ? bounds.end : nextStart;
            setGlobalEndDate(nextEnd);
        }
        syncExtendedDates(nextStart, nextEnd);
    };

    const handleGlobalEndDateChange = (nextEnd: string) => {
        setGlobalEndDate(nextEnd);
        syncExtendedDates(globalStartDate, nextEnd);
    };

    // Mutual exclusion maps between General Schedule (columns + common duties) and Extended 10h Schedule
    const {
        generalAssignedMap,
        generalAssignedNames,
        extendedAssignedMap,
        extendedAssignedNames,
        crossScheduleConflicts,
    } = useMemo(() => {
        const gMap = new Map<string, string>();
        const gNames = new Map<string, string>();
        const eMap = new Map<string, string>();
        const eNames = new Map<string, string>();

        const cleanStr = (s?: string) =>
            (s || '').replace(/[（(].*?[）)]/g, '').trim().toLowerCase();

        const registerGeneral = (staff: VisualStaff, sectionLabel: string) => {
            const rawName = (staff.name || '').trim();
            if (!rawName || rawName === 'New Staff') return;
            const cName = cleanStr(rawName);
            if (cName && !gNames.has(cName)) gNames.set(cName, sectionLabel);

            let resolvedId = staff.userId;
            if (!resolvedId && cName) {
                const matched = employees.find(
                    u => (u.name || '').trim().toLowerCase() === cName
                );
                if (matched) resolvedId = matched.id;
            }
            if (resolvedId && !gMap.has(resolvedId)) {
                gMap.set(resolvedId, sectionLabel);
            }
        };

        generalData.forEach(col => {
            col.staff.forEach(st => registerGeneral(st, col.title || 'General'));
        });
        commonDuties.forEach(duty => {
            duty.staff.forEach(st => registerGeneral(st, duty.section || 'Common Duty'));
        });

        extendedSchedule.groups.forEach(grp => {
            grp.staffIds.forEach(uid => {
                if (!eMap.has(uid)) eMap.set(uid, grp.title);
                const u = employees.find(x => x.id === uid);
                const cName = cleanStr(u?.name);
                if (cName && !eNames.has(cName)) eNames.set(cName, grp.title);
            });
        });

        const conflicts: {
            userId: string;
            name: string;
            generalSection: string;
            extendedGroup: string;
        }[] = [];

        eMap.forEach((extendedGroup, uid) => {
            const u = employees.find(x => x.id === uid);
            const cName = cleanStr(u?.name);
            const generalSection =
                gMap.get(uid) || (cName ? gNames.get(cName) : undefined);
            if (generalSection) {
                conflicts.push({
                    userId: uid,
                    name: u?.name || uid,
                    generalSection,
                    extendedGroup,
                });
            }
        });

        return {
            generalAssignedMap: gMap,
            generalAssignedNames: gNames,
            extendedAssignedMap: eMap,
            extendedAssignedNames: eNames,
            crossScheduleConflicts: conflicts,
        };
    }, [generalData, commonDuties, extendedSchedule.groups, employees]);

    const removeUserFromGeneralSchedule = (userId: string) => {
        const u = employees.find(x => x.id === userId);
        const cleanTargetName = (u?.name || '').replace(/[（(].*?[）)]/g, '').trim().toLowerCase();
        const matchesUser = (s: VisualStaff) => {
            if (s.userId && s.userId === userId) return true;
            const sClean = (s.name || '').replace(/[（(].*?[）)]/g, '').trim().toLowerCase();
            return Boolean(cleanTargetName && sClean === cleanTargetName);
        };
        setGeneralData(prev =>
            prev.map(col => ({ ...col, staff: col.staff.filter(s => !matchesUser(s)) }))
        );
        setCommonDuties(prev =>
            prev.map(duty => ({ ...duty, staff: duty.staff.filter(s => !matchesUser(s)) }))
        );
    };

    const removeUserFromExtendedSchedule = (userId: string) => {
        setExtendedSchedule(prev => {
            const nextGroups = prev.groups.map(g => {
                const nextMeta = { ...(g.staffMeta || {}) };
                delete nextMeta[userId];
                return {
                    ...g,
                    staffIds: g.staffIds.filter(id => id !== userId),
                    staffMeta: nextMeta,
                };
            });
            const nextEntries = prev.entries.filter(e => e.userId !== userId);
            const nextCfg: ExtendedScheduleConfig = {
                ...prev,
                groups: nextGroups,
                entries: nextEntries,
            };
            const effStart = nextCfg.startDate || globalStartDate;
            const effEnd = nextCfg.endDate || globalEndDate;
            if (nextEntries.length > 0 && effStart && effEnd && effStart <= effEnd) {
                return generateExtendedRotationSchedule(nextCfg, employees, globalStartDate, globalEndDate);
            }
            return nextCfg;
        });
    };

    const handleMoveFromGeneralToExtended = (userId: string, targetGroupId: string) => {
        const u = employees.find(x => x.id === userId);
        removeUserFromGeneralSchedule(userId);
        setExtendedSchedule(prev => {
            const nextGroups = prev.groups.map(g => {
                const cleaned = g.staffIds.filter(id => id !== userId);
                if (g.id === targetGroupId) {
                    return { ...g, staffIds: [...cleaned, userId] };
                }
                return { ...g, staffIds: cleaned };
            });
            const nextCfg: ExtendedScheduleConfig = {
                ...prev,
                enabled: true,
                groups: nextGroups,
            };
            const effStart = nextCfg.startDate || globalStartDate;
            const effEnd = nextCfg.endDate || globalEndDate;
            if (prev.entries.length > 0 && effStart && effEnd && effStart <= effEnd) {
                return generateExtendedRotationSchedule(nextCfg, employees, globalStartDate, globalEndDate);
            }
            return nextCfg;
        });
        setToast({
            msg: language === 'ar'
                ? `تم نقل «${u?.name || userId}» من الجدول العام إلى الورديات الممتدة`
                : `Moved "${u?.name || userId}" from General Duty to Extended Shifts`,
            type: 'success',
        });
    };

    const handleMoveFromExtendedToGeneral = (
        userId: string,
        target: { type: 'column'; colIndex: number } | { type: 'duty'; dutyIndex: number }
    ) => {
        const u = employees.find(x => x.id === userId);
        if (!u) return;
        removeUserFromExtendedSchedule(userId);
        const newVisual: VisualStaff = {
            name: u.name || u.email,
            userId: u.id,
            gender: u.gender,
        };
        if (target.type === 'column') {
            setGeneralData(prev =>
                prev.map((col, idx) =>
                    idx === target.colIndex ? { ...col, staff: [...col.staff, newVisual] } : col
                )
            );
        } else {
            setCommonDuties(prev =>
                prev.map((duty, idx) =>
                    idx === target.dutyIndex ? { ...duty, staff: [...duty.staff, newVisual] } : duty
                )
            );
        }
        setToast({
            msg: language === 'ar'
                ? `تم نقل «${u.name || userId}» من الورديات الممتدة إلى الجدول العام`
                : `Moved "${u.name || userId}" from Extended Shifts to General Duty`,
            type: 'success',
        });
    };

    const [rebalanceUndoSnapshot, setRebalanceUndoSnapshot] = useState<
        (RebalanceAppliedState & { exceptions?: DateException[]; fridayData?: FridayScheduleRow[] }) | null
    >(null);
    const [lastRebalanceSummary, setLastRebalanceSummary] = useState<{ count: number; resolvedHours: number } | null>(null);

    const handleApplyRebalance = (selectedActions: RebalanceAction[], summary: RebalanceSimulationResult) => {
        if (selectedActions.length === 0) return;
        const snapshot: RebalanceAppliedState & { exceptions?: DateException[]; fridayData?: FridayScheduleRow[] } = {
            generalData: JSON.parse(JSON.stringify(generalData)),
            commonDuties: JSON.parse(JSON.stringify(commonDuties)),
            extendedSchedule: JSON.parse(JSON.stringify(extendedSchedule)),
            exceptions: JSON.parse(JSON.stringify(exceptions)),
            fridayData: JSON.parse(JSON.stringify(fridayData)),
        };
        const updated = applyRebalanceActions(snapshot, selectedActions);
        setRebalanceUndoSnapshot(snapshot);
        setGeneralData(updated.generalData);
        setCommonDuties(updated.commonDuties);
        setExtendedSchedule(updated.extendedSchedule);
        setLastRebalanceSummary({
            count: selectedActions.length,
            resolvedHours: summary.resolvedModalityHours,
        });
        setToast({
            msg:
                language === 'ar'
                    ? `تم إعادة تعيين الجدول (${selectedActions.length} تعديل · سد ${summary.resolvedModalityHours} ساعة عجز). يمكنك التراجع قبل الحفظ.`
                    : `Schedule rebalanced (${selectedActions.length} changes · ${summary.resolvedModalityHours}h resolved). You can undo before saving.`,
            type: 'success',
        });
    };

    const handleApplyDaySolution = (payload: DaySolutionApplyPayload) => {
        const isAr = language === 'ar';
        const snapshot = {
            generalData: JSON.parse(JSON.stringify(generalData)),
            commonDuties: JSON.parse(JSON.stringify(commonDuties)),
            extendedSchedule: JSON.parse(JSON.stringify(extendedSchedule)),
            exceptions: JSON.parse(JSON.stringify(exceptions)),
            fridayData: JSON.parse(JSON.stringify(fridayData)),
        };

        const norm = (s?: string) => String(s || '').trim().toLowerCase();
        const matchesStaff = (s: VisualStaff) =>
            (payload.userId && s.userId && s.userId === payload.userId) ||
            norm(s.name) === norm(payload.staffName);

        const timeStr = `${payload.newStartTime} - ${payload.newEndTime}`;
        const calcHours = (start: string, end: string) => {
            const [sh, sm] = start.split(':').map(Number);
            const [eh, em] = end.split(':').map(Number);
            if ([sh, sm, eh, em].some(Number.isNaN)) return 8;
            let diff = eh * 60 + em - (sh * 60 + sm);
            if (diff <= 0) diff += 1440;
            return Math.round((diff / 60) * 10) / 10;
        };

        // 1) Extended-pool staff: update ONLY that single date entry
        if (payload.source === 'extended') {
            const nextExt = JSON.parse(JSON.stringify(extendedSchedule)) as ExtendedScheduleConfig;
            const entry = nextExt.entries.find(
                e =>
                    (payload.userId && e.userId === payload.userId) ||
                    norm(e.name) === norm(payload.staffName)
            );
            if (entry) {
                const hrs = calcHours(payload.newStartTime, payload.newEndTime);
                const prevDay = entry.days?.[payload.date];
                const fallbackGroupId = prevDay?.shiftGroupId || entry.initialGroupId || nextExt.groups[0]?.id || 'default';
                entry.days = {
                    ...(entry.days || {}),
                    [payload.date]: {
                        shiftGroupId: fallbackGroupId,
                        shiftTitle: prevDay?.shiftTitle || payload.targetLocation,
                        startTime: payload.newStartTime,
                        endTime: payload.newEndTime,
                        hours: hrs,
                        status: hrs >= 9.5 ? 'work_10' : 'work_8',
                        location: payload.targetLocation,
                        note: payload.note,
                    },
                };
                setRebalanceUndoSnapshot(snapshot);
                setExtendedSchedule(nextExt);
                setLastRebalanceSummary({ count: 1, resolvedHours: Math.round(hrs) });
                setToast({
                    msg: isAr
                        ? `تم تعديل دوام «${payload.staffName}» في يوم ${payload.date} فقط: ${payload.targetLocation} (${timeStr})`
                        : `Updated ${payload.staffName} on ${payload.date} only: ${payload.targetLocation} (${timeStr})`,
                    type: 'success',
                });
                return;
            }
        }

        // 2) Friday roster: update ONLY that specific Friday row
        if (payload.source === 'friday') {
            const fallbackYear = parseInt((payload.date || publishMonth).split('-')[0], 10) || new Date().getFullYear();
            const nextFri = JSON.parse(JSON.stringify(fridayData)) as FridayScheduleRow[];
            let row = nextFri.find(r => (extractDateFromText(r.date || '', fallbackYear) || r.date) === payload.date);
            if (!row) {
                row = { id: `fri_${Date.now()}`, date: payload.date };
                nextFri.push(row);
            }
            // Remove from previous Friday columns on this row
            fridayColumns.forEach(c => {
                if (Array.isArray(row![c.id])) {
                    row![c.id] = (row![c.id] as VisualStaff[]).filter(s => !matchesStaff(s));
                }
            });
            // Match target column by title or fallback to first column
            const targetCol =
                fridayColumns.find(c => norm(c.title) === norm(payload.targetLocation)) ||
                fridayColumns.find(c => norm(payload.targetLocation).includes(norm(c.title)) || norm(c.title).includes(norm(payload.targetLocation))) ||
                fridayColumns[0];
            if (targetCol) {
                const list = Array.isArray(row[targetCol.id]) ? (row[targetCol.id] as VisualStaff[]) : [];
                list.push({
                    name: payload.staffName,
                    userId: payload.userId,
                    time: timeStr,
                    note: payload.note || payload.targetLocation,
                });
                row[targetCol.id] = list;
                setRebalanceUndoSnapshot(snapshot);
                setFridayData(nextFri);
                setLastRebalanceSummary({ count: 1, resolvedHours: Math.round(calcHours(payload.newStartTime, payload.newEndTime)) });
                setToast({
                    msg: isAr
                        ? `تم تعديل جمعة ${payload.date} لـ «${payload.staffName}» (${timeStr})`
                        : `Updated Friday ${payload.date} for ${payload.staffName} (${timeStr})`,
                    type: 'success',
                });
                return;
            }
        }

        // Helper to apply move/time edit onto a pair of columns + commonDuties
        const mutateColumnsAndDuties = (cols: ModalityColumn[], duties: CommonDuty[]) => {
            const locNorm = norm(payload.targetLocation);
            // Capture existing staff metadata before removing
            let existingUserId: string | undefined;
            let existingEntry: VisualStaff | null = null;
            cols.forEach(c => {
                const found = (c.staff || []).find(matchesStaff);
                if (found && !existingEntry) {
                    existingEntry = { ...found };
                    existingUserId = found.userId;
                }
                c.staff = (c.staff || []).filter(s => !matchesStaff(s));
            });
            duties.forEach(d => {
                const found = (d.staff || []).find(matchesStaff);
                if (found && !existingEntry) {
                    existingEntry = { ...found };
                    existingUserId = found.userId;
                }
                d.staff = (d.staff || []).filter(s => !matchesStaff(s));
            });

            const baseStaff: Partial<VisualStaff> = existingEntry || {};
            const updatedStaff: VisualStaff = {
                ...baseStaff,
                name: payload.staffName,
                userId: payload.userId || existingUserId,
                time: timeStr,
                note: payload.note,
            };

            const matchCol =
                cols.find(c => norm(c.title) === locNorm) ||
                cols.find(c => locNorm.includes(norm(c.title)) || norm(c.title).includes(locNorm));
            if (matchCol) {
                matchCol.staff = [...(matchCol.staff || []), updatedStaff];
                return;
            }
            const matchDuty =
                duties.find(d => norm(d.section) === locNorm) ||
                duties.find(d => locNorm.includes(norm(d.section)) || norm(d.section).includes(locNorm));
            if (matchDuty) {
                matchDuty.staff = [...(matchDuty.staff || []), updatedStaff];
                return;
            }
            // Otherwise create a dedicated column for the target unit
            cols.push({
                id: `col_${Date.now()}`,
                title: payload.targetLocation,
                defaultTime: timeStr,
                colorClass: 'bg-sky-100 text-sky-900',
                staff: [updatedStaff],
            });
        };

        // 3) Single-day override via DateException (DEFAULT — does NOT touch other days!)
        if (payload.scope === 'day_only') {
            const nextExceptions = JSON.parse(JSON.stringify(exceptions)) as DateException[];
            let ex = nextExceptions.find(item => item.date === payload.date);
            if (!ex) {
                ex = {
                    id: `ex_${payload.date}_${Date.now()}`,
                    date: payload.date,
                    note: isAr ? `تعديل تغطية يوم ${payload.date}` : `Coverage override ${payload.date}`,
                    columns: JSON.parse(JSON.stringify(generalData)),
                    commonDuties: JSON.parse(JSON.stringify(commonDuties)),
                    doctorData: JSON.parse(JSON.stringify(doctorData)),
                    doctorColumns: JSON.parse(JSON.stringify(doctorColumns)),
                    includeExtended: true,
                };
                nextExceptions.push(ex);
            } else {
                if (!ex.commonDuties) ex.commonDuties = JSON.parse(JSON.stringify(commonDuties));
                if (ex.includeExtended === undefined) ex.includeExtended = true;
            }
            mutateColumnsAndDuties(ex.columns, ex.commonDuties!);
            setRebalanceUndoSnapshot(snapshot);
            setExceptions(nextExceptions);
            setLastRebalanceSummary({ count: 1, resolvedHours: Math.round(calcHours(payload.newStartTime, payload.newEndTime)) });
            setToast({
                msg: isAr
                    ? `تم تنفيذ التعديل لـ «${payload.staffName}» في يوم ${payload.date} فقط: ${payload.targetLocation} (${timeStr})`
                    : `Applied override for ${payload.staffName} on ${payload.date} only: ${payload.targetLocation} (${timeStr})`,
                type: 'success',
            });
            return;
        }

        // 4) All general schedule days (only if user explicitly chose it)
        const nextCols = JSON.parse(JSON.stringify(generalData)) as ModalityColumn[];
        const nextDuties = JSON.parse(JSON.stringify(commonDuties)) as CommonDuty[];
        mutateColumnsAndDuties(nextCols, nextDuties);
        setRebalanceUndoSnapshot(snapshot);
        setGeneralData(nextCols);
        setCommonDuties(nextDuties);
        setLastRebalanceSummary({ count: 1, resolvedHours: Math.round(calcHours(payload.newStartTime, payload.newEndTime)) });
        setToast({
            msg: isAr
                ? `تم تحديث الجدول العام لـ «${payload.staffName}»: ${payload.targetLocation} (${timeStr})`
                : `Updated general schedule for ${payload.staffName}: ${payload.targetLocation} (${timeStr})`,
            type: 'success',
        });
    };

    const handleUndoRebalance = () => {
        if (!rebalanceUndoSnapshot) return;
        setGeneralData(rebalanceUndoSnapshot.generalData);
        setCommonDuties(rebalanceUndoSnapshot.commonDuties);
        setExtendedSchedule(rebalanceUndoSnapshot.extendedSchedule);
        if (rebalanceUndoSnapshot.exceptions) {
            setExceptions(rebalanceUndoSnapshot.exceptions);
        }
        if (rebalanceUndoSnapshot.fridayData) {
            setFridayData(rebalanceUndoSnapshot.fridayData);
        }
        setRebalanceUndoSnapshot(null);
        setLastRebalanceSummary(null);
        setToast({
            msg: language === 'ar' ? 'تم التراجع واستعادة الجدول السابق بالكامل' : 'Reverted to the previous schedule',
            type: 'success',
        });
    };
    const [mergeMode, setMergeMode] = useState<boolean>(() => readSavedWorkspace(selectedDepartmentId)?.mergeMode ?? false); 
    const [sendScheduleEmail, setSendScheduleEmail] = useState(false);
    const [customScheduleEmailRecipients, setCustomScheduleEmailRecipients] = useState<string[] | null>(null);
    const [isScheduleRecipientsModalOpen, setIsScheduleRecipientsModalOpen] = useState(false);
    const [isSendOnlyModalOpen, setIsSendOnlyModalOpen] = useState(false);
    const [sendOnlyEmails, setSendOnlyEmails] = useState<string[]>([]);
    const [isSendingDraftEmail, setIsSendingDraftEmail] = useState(false);
    const [scheduleNote, setScheduleNote] = useState<string>(() => readSavedWorkspace(selectedDepartmentId)?.scheduleNote || ''); 
    const [doctorScheduleNote, setDoctorScheduleNote] = useState<string>(() => readSavedWorkspace(selectedDepartmentId)?.doctorScheduleNote || '');
    const [ramadanScheduleNote, setRamadanScheduleNote] = useState<string>(() => readSavedWorkspace(selectedDepartmentId)?.ramadanScheduleNote || '');
    const [holidayScheduleNote, setHolidayScheduleNote] = useState<string>(() => readSavedWorkspace(selectedDepartmentId)?.holidayScheduleNote || '');
    const [searchTerm, setSearchTerm] = useState<string>(() => readSavedWorkspace(selectedDepartmentId)?.searchTerm || '');
    const [toast, setToast] = useState<{msg: string, type: 'success'|'error'|'info'} | null>(null);
    const [confirmation, setConfirmation] = useState<{isOpen: boolean, title: string, message: string, onConfirm: () => void}>({
        isOpen: false, title: '', message: '', onConfirm: () => {}
    });
    const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
    const [newTemplateName, setNewTemplateName] = useState('');
    const [isTemplatesOpen, setIsTemplatesOpen] = useState(false);
    const [templateSearch, setTemplateSearch] = useState('');
    const [templateTypeFilter, setTemplateTypeFilter] = useState<'all' | 'active' | 'general' | 'ramadan' | 'extended' | 'doctor' | 'holiday'>(() => readSavedWorkspace(selectedDepartmentId)?.templateTypeFilter || 'all');
    const [templateMonthFilter, setTemplateMonthFilter] = useState<string>(() => readSavedWorkspace(selectedDepartmentId)?.templateMonthFilter || 'all');
    const [templateSort, setTemplateSort] = useState<'newest' | 'oldest' | 'name' | 'month'>(() => readSavedWorkspace(selectedDepartmentId)?.templateSort || 'newest');
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [availableMonthsToDelete, setAvailableMonthsToDelete] = useState<string[]>([]);
    const [isFetchingMonths, setIsFetchingMonths] = useState(false);

    // 6-Month Rotation Quick Popover & Full Modal State
    const [monthlyPublishes, setMonthlyPublishes] = useState<Record<string, any>>({});
    const [schedulesList, setSchedulesList] = useState<Schedule[]>([]);
    const [leaveRequestsList, setLeaveRequestsList] = useState<any[]>([]);
    const [quickHistoryUser, setQuickHistoryUser] = useState<User | null>(null);
    const [quickHistoryStaffName, setQuickHistoryStaffName] = useState<string | undefined>(undefined);
    const [isQuickHistoryOpen, setIsQuickHistoryOpen] = useState(false);
    const [selectedStaffForFullHistory, setSelectedStaffForFullHistory] = useState<User | null>(null);
    const [isFullHistoryModalOpen, setIsFullHistoryModalOpen] = useState(false);

    const handleOpenStaffHistory = (staffNameOrUser: string | any) => {
        if (!staffNameOrUser) return;
        if (typeof staffNameOrUser === 'string') {
            const trimmed = staffNameOrUser.trim();
            const found = allEmployees.find(u => (u.name || '').trim().toLowerCase() === trimmed.toLowerCase());
            if (found) {
                setQuickHistoryUser(found);
                setQuickHistoryStaffName(undefined);
            } else {
                setQuickHistoryUser(null);
                setQuickHistoryStaffName(trimmed);
            }
        } else if (staffNameOrUser && typeof staffNameOrUser === 'object') {
            setQuickHistoryUser(staffNameOrUser);
            setQuickHistoryStaffName(undefined);
        }
        setIsQuickHistoryOpen(true);
    };

    const handleOpenFullModalFromQuick = (user: User) => {
        setIsQuickHistoryOpen(false);
        setSelectedStaffForFullHistory(user);
        setIsFullHistoryModalOpen(true);
    };

    // Keep the open schedule & workspace exact state saved per department across route navigation
    const currentWorkspaceSnapshot = useMemo(() => ({
        visualSubTab,
        isEditingVisual,
        isSidebarOpen,
        activeTemplateId,
        activeTemplateName,
        activePublishId,
        publishMonth,
        globalStartDate,
        globalEndDate,
        generalData,
        commonDuties,
        extendedSchedule,
        ramadanData,
        ramadanCommonDuties,
        ramadanFridayData,
        ramadanFridayColumns,
        ramadanStartDate,
        ramadanEndDate,
        fridayData,
        holidayData,
        doctorData,
        doctorFridayData,
        exceptions,
        fridayColumns,
        holidayColumns,
        doctorColumns,
        doctorFridayColumns,
        scheduleNote,
        doctorScheduleNote,
        ramadanScheduleNote,
        holidayScheduleNote,
        mergeMode,
        searchTerm,
        templateTypeFilter,
        templateMonthFilter,
        templateSort,
        savedAt: Date.now(),
    }), [
        visualSubTab,
        isEditingVisual,
        isSidebarOpen,
        activeTemplateId,
        activeTemplateName,
        activePublishId,
        publishMonth,
        globalStartDate,
        globalEndDate,
        generalData,
        commonDuties,
        extendedSchedule,
        ramadanData,
        ramadanCommonDuties,
        ramadanFridayData,
        ramadanFridayColumns,
        ramadanStartDate,
        ramadanEndDate,
        fridayData,
        holidayData,
        doctorData,
        doctorFridayData,
        exceptions,
        fridayColumns,
        holidayColumns,
        doctorColumns,
        doctorFridayColumns,
        scheduleNote,
        doctorScheduleNote,
        ramadanScheduleNote,
        holidayScheduleNote,
        mergeMode,
        searchTerm,
        templateTypeFilter,
        templateMonthFilter,
        templateSort,
    ]);

    const latestWorkspaceRef = useRef(currentWorkspaceSnapshot);
    latestWorkspaceRef.current = currentWorkspaceSnapshot;

    const lastDeptIdRef = useRef<string | null | undefined>(selectedDepartmentId);
    const skipNextSaveRef = useRef(false);

    // Switch restored workspace cleanly when the active department changes
    useEffect(() => {
        if (lastDeptIdRef.current === selectedDepartmentId) return;
        // Flush previous department's snapshot before switching
        writeSavedWorkspace(lastDeptIdRef.current, latestWorkspaceRef.current);
        lastDeptIdRef.current = selectedDepartmentId;
        skipNextSaveRef.current = true;

        const saved = readSavedWorkspace(selectedDepartmentId);
        if (saved) {
            setVisualSubTab(saved.visualSubTab || 'general');
            setIsEditingVisual(saved.isEditingVisual ?? true);
            setIsSidebarOpen(saved.isSidebarOpen ?? true);
            setActiveTemplateId(saved.activeTemplateId);
            setActiveTemplateName(saved.activeTemplateName || '');
            setActivePublishId(saved.activePublishId);
            setPublishMonth(saved.publishMonth || new Date().toISOString().slice(0, 7));
            setGlobalStartDate(saved.globalStartDate ?? new Date().toISOString().slice(0, 10));
            setGlobalEndDate(saved.globalEndDate ?? new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).toISOString().slice(0, 10));
            setGeneralData(saved.generalData || getDefaultGeneralData());
            setCommonDuties(saved.commonDuties || getDefaultCommonDuties());
            setExtendedSchedule(saved.extendedSchedule || createDefaultExtendedSchedule());
            setRamadanData(saved.ramadanData || getDefaultRamadanData());
            setRamadanCommonDuties(saved.ramadanCommonDuties || getDefaultRamadanCommonDuties());
            setRamadanFridayData(saved.ramadanFridayData || []);
            setRamadanFridayColumns(saved.ramadanFridayColumns || defaultFridayCols);
            setRamadanStartDate(saved.ramadanStartDate || '');
            setRamadanEndDate(saved.ramadanEndDate || '');
            setFridayData(saved.fridayData || []);
            setHolidayData(saved.holidayData || []);
            setDoctorData(saved.doctorData || []);
            setDoctorFridayData(saved.doctorFridayData || []);
            setExceptions(saved.exceptions || []);
            setFridayColumns(saved.fridayColumns || defaultFridayCols);
            setHolidayColumns(saved.holidayColumns || defaultHolidayCols);
            setDoctorColumns(saved.doctorColumns || defaultDoctorCols);
            setDoctorFridayColumns(saved.doctorFridayColumns || defaultDoctorFridayCols);
            setScheduleNote(saved.scheduleNote || '');
            setDoctorScheduleNote(saved.doctorScheduleNote || '');
            setRamadanScheduleNote(saved.ramadanScheduleNote || '');
            setHolidayScheduleNote(saved.holidayScheduleNote || '');
            setMergeMode(saved.mergeMode ?? false);
            setSearchTerm(saved.searchTerm || '');
            setTemplateTypeFilter(saved.templateTypeFilter || 'all');
            setTemplateMonthFilter(saved.templateMonthFilter || 'all');
            setTemplateSort(saved.templateSort || 'newest');
        } else {
            setVisualSubTab('general');
            setIsEditingVisual(true);
            setIsSidebarOpen(true);
            setActiveTemplateId(undefined);
            setActiveTemplateName('');
            setActivePublishId(undefined);
            setPublishMonth(new Date().toISOString().slice(0, 7));
            setGlobalStartDate(new Date().toISOString().slice(0, 10));
            setGlobalEndDate(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).toISOString().slice(0, 10));
            setGeneralData(getDefaultGeneralData());
            setCommonDuties(getDefaultCommonDuties());
            setExtendedSchedule(createDefaultExtendedSchedule());
            setRamadanData(getDefaultRamadanData());
            setRamadanCommonDuties(getDefaultRamadanCommonDuties());
            setRamadanFridayData([]);
            setRamadanFridayColumns(defaultFridayCols);
            setRamadanStartDate('');
            setRamadanEndDate('');
            setFridayData([]);
            setHolidayData([]);
            setDoctorData([]);
            setDoctorFridayData([]);
            setExceptions([]);
            setFridayColumns(defaultFridayCols);
            setHolidayColumns(defaultHolidayCols);
            setDoctorColumns(defaultDoctorCols);
            setDoctorFridayColumns(defaultDoctorFridayCols);
            setScheduleNote('');
            setDoctorScheduleNote('');
            setRamadanScheduleNote('');
            setHolidayScheduleNote('');
            setMergeMode(false);
            setSearchTerm('');
            setTemplateTypeFilter('all');
            setTemplateMonthFilter('all');
            setTemplateSort('newest');
        }
    }, [selectedDepartmentId]);

    // Debounced auto-save whenever any schedule workspace state changes
    useEffect(() => {
        if (skipNextSaveRef.current) {
            skipNextSaveRef.current = false;
            return;
        }
        const timer = window.setTimeout(() => {
            writeSavedWorkspace(lastDeptIdRef.current, latestWorkspaceRef.current);
        }, 180);
        return () => window.clearTimeout(timer);
    }, [currentWorkspaceSnapshot]);

    // Flush immediately when leaving the page or closing the tab
    useEffect(() => {
        const handleBeforeUnload = () => {
            writeSavedWorkspace(lastDeptIdRef.current, latestWorkspaceRef.current);
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => {
            window.removeEventListener('beforeunload', handleBeforeUnload);
            writeSavedWorkspace(lastDeptIdRef.current, latestWorkspaceRef.current);
        };
    }, []);

    // ... (Keep useEffect for initData)
    useEffect(() => {
        const initData = async () => {
            setLoading(true);
            try {
                const uSnap = await getDocs(collection(db, "users"));
                const fetchedUsers = uSnap.docs.map((d: any) => ({ ...(d.data() as any), id: d.id } as User));
                setAllEmployees(fetchedUsers.filter(u => {
                    if (!isOperationalStaff(u)) return false;

                    if (selectedDepartmentId) {
                        return (
                            u.departmentId === selectedDepartmentId ||
                            (Array.isArray(u.departments) && u.departments.includes(selectedDepartmentId)) ||
                            (selectedDepartmentId === 'legacy_radiology' && (!u.departmentId || u.departmentId === 'radiology' || u.departmentId === 'legacy_radiology')) ||
                            (selectedDepartmentId === 'radiology' && (!u.departmentId || u.departmentId === 'radiology' || u.departmentId === 'legacy_radiology'))
                        );
                    }
                    return true;
                }));
                const lSnap = await getDocs(query(collection(db, "locations"), where('departmentId', '==', selectedDepartmentId)));
                setAllLocations(lSnap.docs.map((d: any) => ({ ...(d.data() as any), id: d.id } as Location)));
                const tSnap = await getDocs(query(collection(db, "schedule_templates"), where('departmentId', '==', selectedDepartmentId)));
                setSavedTemplates(tSnap.docs.map((d: any) => ({ ...(d.data() as any), id: d.id } as SavedTemplate)));

                // Fetch monthly_publishes and schedules for rotation history inspection
                const pubSnap = await getDocs(collection(db, "monthly_publishes"));
                const pubMap: Record<string, any> = {};
                pubSnap.docs.forEach((d: any) => {
                    pubMap[d.id] = d.data();
                });
                setMonthlyPublishes(pubMap);

                const schedSnap = await getDocs(collection(db, "schedules"));
                setSchedulesList(schedSnap.docs.map((d: any) => ({ ...(d.data() as any), id: d.id } as Schedule)));

                try {
                    const lrSnap = await getDocs(collection(db, "leaveRequests"));
                    setLeaveRequestsList(lrSnap.docs.map((d: any) => ({ ...(d.data() as any), id: d.id })));
                } catch (e) {
                    console.error("Error loading leaves in schedule builder:", e);
                }
            } catch (error: any) {
                setToast({ msg: 'Error loading data: ' + error.message, type: 'error' });
            } finally {
                setLoading(false);
            }
        };
        initData();
    }, [selectedDepartmentId]);

    // ... (Keep existing Column Handlers: handleAddColumn, handleRemoveColumn, handleUpdateColumn)
    const handleAddColumn = (type: 'friday' | 'holiday' | 'doctor' | 'doctor_friday') => {
        const newCol: ScheduleColumn = { id: `col_${Date.now()}`, title: 'NEW SECTION', time: '' };
        if (type === 'friday') setFridayColumns([...fridayColumns, newCol]);
        if (type === 'holiday') setHolidayColumns([...holidayColumns, newCol]);
        if (type === 'doctor') setDoctorColumns([...doctorColumns, newCol]);
        if (type === 'doctor_friday') setDoctorFridayColumns([...doctorFridayColumns, newCol]);
    };

    const handleRemoveColumn = (type: 'friday' | 'holiday' | 'doctor' | 'doctor_friday', colId: string) => {
        if (!confirm('Are you sure? Data in this column will be hidden/lost.')) return;
        if (type === 'friday') setFridayColumns(fridayColumns.filter(c => c.id !== colId));
        if (type === 'holiday') setHolidayColumns(holidayColumns.filter(c => c.id !== colId));
        if (type === 'doctor') setDoctorColumns(doctorColumns.filter(c => c.id !== colId));
        if (type === 'doctor_friday') setDoctorFridayColumns(doctorFridayColumns.filter(c => c.id !== colId));
    };

    const handleUpdateColumn = (type: 'friday' | 'holiday' | 'doctor' | 'doctor_friday', colIndex: number, newCol: ScheduleColumn) => {
        if (type === 'friday') { const n = [...fridayColumns]; n[colIndex] = newCol; setFridayColumns(n); }
        if (type === 'holiday') { const n = [...holidayColumns]; n[colIndex] = newCol; setHolidayColumns(n); }
        if (type === 'doctor') { const n = [...doctorColumns]; n[colIndex] = newCol; setDoctorColumns(n); }
        if (type === 'doctor_friday') { const n = [...doctorFridayColumns]; n[colIndex] = newCol; setDoctorFridayColumns(n); }
    };

    // ... (Keep Template Handlers: handleSaveTemplate, confirmSaveTemplate, handleDeleteTemplate, handleLoadTemplate)
    const handleSaveTemplate = () => {
        if (activeTemplateId) {
            setNewTemplateName(activeTemplateName);
        } else if (activePublishId) {
            setNewTemplateName(`Schedule ${activePublishId}`);
        } else {
            setNewTemplateName(`Schedule ${new Date().toLocaleDateString()}`);
        }
        setIsSaveModalOpen(true);
    };

    // Strip undefined fields recursively so Firestore setDoc/addDoc/updateDoc never fail
    const stripUndefinedDeep = (val: any): any => {
        if (val === undefined) return undefined;
        if (val === null || typeof val !== 'object') return val;
        if (val instanceof Timestamp || val instanceof Date || typeof val?.toDate === 'function') {
            return val;
        }
        if (Array.isArray(val)) {
            return val.map(stripUndefinedDeep).filter(item => item !== undefined);
        }
        const out: Record<string, any> = {};
        Object.keys(val).forEach(k => {
            const cleaned = stripUndefinedDeep(val[k]);
            if (cleaned !== undefined) {
                out[k] = cleaned;
            }
        });
        return out;
    };

    const confirmSaveTemplate = async (isNew: boolean = false) => {
        if (!newTemplateName) return;
        setIsSaveModalOpen(false);
        setLoading(true);
        try {
            const templateData: any = {
                name: newTemplateName,
                targetMonth: publishMonth,
                generalData,
                commonDuties,
                fridayData,
                holidayData,
                doctorData,
                doctorFridayData,
                exceptions,
                ramadanData,
                ramadanCommonDuties,
                ramadanFridayData,
                ramadanFridayColumns,
                fridayColumns,
                holidayColumns,
                doctorColumns,
                doctorFridayColumns,
                globalStartDate,
                globalEndDate,
                scheduleNote,
                ramadanScheduleNote,
                holidayScheduleNote,
                extendedSchedule,
                staffUnavailabilities: sharedUnavailabilities,
                departmentId: selectedDepartmentId
            };

            const cleanTemplate = stripUndefinedDeep(templateData);

            if (activeTemplateId && !isNew) {
                await updateDoc(doc(db, 'schedule_templates', activeTemplateId), { ...cleanTemplate, updatedAt: Timestamp.now() });
                setSavedTemplates(prev => prev.map(t => t.id === activeTemplateId ? { ...t, ...cleanTemplate } : t));
                setToast({ msg: t('update'), type: 'success' });
            } else {
                const docRef = await addDoc(collection(db, 'schedule_templates'), { ...cleanTemplate, updatedAt: Timestamp.now(), createdAt: Timestamp.now() });
                const newTpl = { id: docRef.id, ...cleanTemplate, updatedAt: Timestamp.now(), createdAt: Timestamp.now() };
                setSavedTemplates([...savedTemplates, newTpl]);
                setActiveTemplateId(docRef.id);
                setActiveTemplateName(newTemplateName);
                setToast({ msg: t('save'), type: 'success' });
            }
        } catch (e) {
            setToast({ msg: 'Error', type: 'error' });
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteTemplate = async (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        if(!confirm(t('confirm') + '?')) return;
        try {
            await deleteDoc(doc(db, 'schedule_templates', id));
            setSavedTemplates(prev => prev.filter(t => t.id !== id));
            if (activeTemplateId === id) {
                setActiveTemplateId(undefined);
                setActiveTemplateName('');
            }
            setToast({ msg: t('delete'), type: 'success' });
        } catch (error) {
            setToast({ msg: 'Error deleting template', type: 'error' });
        }
    };

    const loadStateFromTemplate = (tpl: SavedTemplate) => {
        setGeneralData(JSON.parse(JSON.stringify(tpl.generalData || [])));
        setCommonDuties(JSON.parse(JSON.stringify(tpl.commonDuties || [])));
        setFridayData(JSON.parse(JSON.stringify(tpl.fridayData || [])));
        setHolidayData(JSON.parse(JSON.stringify(tpl.holidayData || [])));
        setDoctorData(JSON.parse(JSON.stringify(tpl.doctorData || [])));
        setDoctorFridayData(JSON.parse(JSON.stringify(tpl.doctorFridayData || [])));
        setExceptions(JSON.parse(JSON.stringify(tpl.exceptions || []))); 
        
        if (tpl.ramadanData) setRamadanData(JSON.parse(JSON.stringify(tpl.ramadanData)));
        if (tpl.ramadanCommonDuties) setRamadanCommonDuties(JSON.parse(JSON.stringify(tpl.ramadanCommonDuties)));
        if (tpl.ramadanFridayData) setRamadanFridayData(JSON.parse(JSON.stringify(tpl.ramadanFridayData)));
        if (tpl.ramadanFridayColumns) setRamadanFridayColumns(JSON.parse(JSON.stringify(tpl.ramadanFridayColumns)));

        setFridayColumns(tpl.fridayColumns ? JSON.parse(JSON.stringify(tpl.fridayColumns)) : defaultFridayCols);
        setHolidayColumns(tpl.holidayColumns ? JSON.parse(JSON.stringify(tpl.holidayColumns)) : defaultHolidayCols);
        setDoctorColumns(tpl.doctorColumns ? JSON.parse(JSON.stringify(tpl.doctorColumns)) : defaultDoctorCols);
        setDoctorFridayColumns(tpl.doctorFridayColumns ? JSON.parse(JSON.stringify(tpl.doctorFridayColumns)) : defaultDoctorFridayCols);

        if(tpl.targetMonth) setPublishMonth(tpl.targetMonth);
        setGlobalStartDate(tpl.globalStartDate || '');
        setGlobalEndDate(tpl.globalEndDate || '');
        setScheduleNote(tpl.scheduleNote || '');
        setRamadanScheduleNote(tpl.ramadanScheduleNote || ''); 
        setHolidayScheduleNote(tpl.holidayScheduleNote || '');
        if (tpl.extendedSchedule) {
            const loadedExt: ExtendedScheduleConfig = JSON.parse(JSON.stringify(tpl.extendedSchedule));
            if (loadedExt.title && loadedExt.title.includes('الورديات الممتدة') && (loadedExt.title.includes('أوف دوّار') || loadedExt.title.includes('الأوف الدوّار') || loadedExt.title.includes('أوف دوار'))) {
                loadedExt.title = 'جدول الورديات الممتدة';
            }
            if ((!loadedExt.unavailabilities || loadedExt.unavailabilities.length === 0) && Array.isArray(tpl.staffUnavailabilities) && tpl.staffUnavailabilities.length > 0) {
                loadedExt.unavailabilities = JSON.parse(JSON.stringify(tpl.staffUnavailabilities));
            }
            setExtendedSchedule(loadedExt);
        } else {
            const freshExt = createDefaultExtendedSchedule(tpl.globalStartDate || '', tpl.globalEndDate || '');
            if (Array.isArray(tpl.staffUnavailabilities) && tpl.staffUnavailabilities.length > 0) {
                freshExt.unavailabilities = JSON.parse(JSON.stringify(tpl.staffUnavailabilities));
            }
            setExtendedSchedule(freshExt);
        }
    };

    const handleLoadTemplate = (tpl: SavedTemplate) => {
        setConfirmation({
            isOpen: true,
            title: t('confirm'),
            message: `Load "${tpl.name}"? Unsaved changes will be lost.`,
            onConfirm: () => {
                setActiveTemplateId(tpl.id);
                setActiveTemplateName(tpl.name);
                setActivePublishId(undefined);
                loadStateFromTemplate(tpl);
                setConfirmation(prev => ({ ...prev, isOpen: false }));
                setIsTemplatesOpen(false); 
                setToast({ msg: 'Loaded', type: 'success' });
            }
        });
    };

    // --- NEW: Load from Published Schedule ---
    const handleLoadPublished = async () => {
        if (!publishMonth) {
            setToast({ msg: 'Please select a Month ID to load.', type: 'error' });
            return;
        }
        
        setConfirmation({
            isOpen: true,
            title: 'Load Published Schedule?',
            message: `This will overwrite your current workspace with the live schedule data for ${publishMonth}. Unsaved changes will be lost.`,
            onConfirm: async () => {
                setConfirmation(prev => ({ ...prev, isOpen: false }));
                setLoading(true);
                try {
                    const docRef = doc(db, 'monthly_publishes', `${selectedDepartmentId}_${publishMonth}`);
                    const docSnap = await getDoc(docRef);
                    if (docSnap.exists()) {
                        const data = docSnap.data() as SavedTemplate;
                        if (data.departmentId && data.departmentId !== selectedDepartmentId) {
                            setToast({ msg: 'You are not authorized to load this schedule.', type: 'error' });
                            return;
                        }
                        loadStateFromTemplate(data);
                        setActivePublishId(publishMonth);
                        setActiveTemplateId(undefined);
                        setActiveTemplateName('');
                        setToast({ msg: `Successfully loaded published schedule for ${publishMonth}`, type: 'success' });
                    } else {
                        setToast({ msg: `No published schedule found for ID: ${publishMonth}`, type: 'error' });
                    }
                } catch (error: any) {
                    setToast({ msg: 'Error loading published schedule: ' + error.message, type: 'error' });
                } finally {
                    setLoading(false);
                }
            }
        });
    };

    // ... (Keep Delete Modal Handlers)
    const handleOpenDeleteModal = async () => {
        setIsFetchingMonths(true);
        setIsDeleteModalOpen(true);
        try {
            // First check monthly_publishes collection as it is the source of truth for full schedules
            const qPub = query(collection(db, 'monthly_publishes'));
            const snapPub = await getDocs(qPub);
            const months = new Set<string>();
            
            snapPub.docs.forEach(d => {
                if (d.id.startsWith(`${selectedDepartmentId}_`)) {
                    months.add(d.id.replace(`${selectedDepartmentId}_`, ''));
                }
            });
            
            // Fallback: Check schedules collection if monthly_publishes is empty/unsynced
            const qSch = query(collection(db, 'schedules'), where('departmentId', '==', selectedDepartmentId));
            const snapshot = await getDocs(qSch);
            snapshot.docs.forEach(d => {
                const m = d.data().month;
                if (m) months.add(m);
            });
            
            setAvailableMonthsToDelete(Array.from(months).sort().reverse());
        } catch (e) {
            console.error(e);
            setToast({msg: 'Error fetching history', type: 'error'});
        } finally {
            setIsFetchingMonths(false);
        }
    };

    const handleDeleteMonth = (monthToDelete: string) => {
        if (!confirm(`Are you sure you want to DELETE ALL schedules for ${monthToDelete}? This is irreversible.`)) return;
        
        setLoading(true);
        
        // 1. Delete tickets by explicit month field
        const q1 = query(collection(db, 'schedules'), where('month', '==', monthToDelete));
        
        // 2. Delete tickets by sourcePublishId field (Newly added to solve the zombie ticket issue)
        const q2 = query(collection(db, 'schedules'), where('sourcePublishId', '==', monthToDelete));

        Promise.all([getDocs(q1), getDocs(q2)]).then(async ([snap1, snap2]) => {
            const allDocs = [...snap1.docs, ...snap2.docs];
            
            // Filter unique docs and by department
            const uniqueDocsMap = new Map();
            allDocs.forEach(d => {
                const data = d.data();
                const belongsToDept = !data.departmentId || data.departmentId === selectedDepartmentId;
                if (belongsToDept) {
                    uniqueDocsMap.set(d.id, d);
                }
            });
            const uniqueDocs = Array.from(uniqueDocsMap.values());
            
            // USE BATCH DELETE FUNCTION
            await deleteDocsInBatches(uniqueDocs);
            
            // Also remove from published views (Snapshot)
            // Separate single delete for the snapshot document
            await deleteDoc(doc(db, 'monthly_publishes', `${selectedDepartmentId}_${monthToDelete}`));

            setToast({ msg: `Deleted schedule for ${monthToDelete} (${uniqueDocs.length} tickets removed)`, type: 'success' });
            setAvailableMonthsToDelete(prev => prev.filter(m => m !== monthToDelete));
            setLoading(false);
        }).catch(err => {
            console.error(err);
            setToast({ msg: 'Error deleting', type: 'error' });
            setLoading(false);
        });
    };

    const handlePublishSchedule = () => {
        if (!publishMonth) return setToast({ msg: 'Select Month Group', type: 'error' });
        if (!globalStartDate || !globalEndDate) return setToast({ msg: 'Define Range', type: 'error' });
        if (extendedSchedule.enabled && crossScheduleConflicts.length > 0) {
            const names = crossScheduleConflicts.map(c => c.name).join(language === 'ar' ? '، ' : ', ');
            return setToast({
                msg: language === 'ar'
                    ? `لا يمكن النشر: الموظفون (${names}) موجودون في الجدول العام والورديات الممتدة معاً. يرجى إزالتهم من أحد الجدولين أولاً.`
                    : `Cannot publish: (${names}) are assigned in both General Duty and Extended Shifts. Please remove them from one schedule first.`,
                type: 'error',
            });
        }
        
        let confirmMsg = `Publish schedule from ${globalStartDate} to ${globalEndDate}?`;
        if (mergeMode) {
            confirmMsg += `\n⚠️ MERGE MODE ACTIVE: Existing schedules for this period will NOT be deleted. New data will be added on top.`;
        } else {
            confirmMsg += `\n⚠️ STANDARD MODE: All existing data for ID ${publishMonth} will be DELETED first (Swaps will be preserved).`;
        }

        setConfirmation({
            isOpen: true,
            title: t('sb.publish'),
            message: confirmMsg,
            onConfirm: async () => {
                setConfirmation(prev => ({ ...prev, isOpen: false }));
                executePublish();
            }
        });
    };

    const executePublish = async () => {
        setLoading(true);
        try {
            // Auto-sync extended schedule entries if enabled and staff exist in groups
            let effectiveExtendedSchedule = extendedSchedule;
            const assignedExtendedIds = extendedSchedule.groups.flatMap(g => g.staffIds);
            const hasUnbuiltExtendedStaff =
                extendedSchedule.enabled &&
                assignedExtendedIds.length > 0 &&
                (extendedSchedule.entries.length === 0 ||
                    assignedExtendedIds.some(
                        uid => !extendedSchedule.entries.some(e => e.userId === uid)
                    ));
            if (hasUnbuiltExtendedStaff) {
                effectiveExtendedSchedule = generateExtendedRotationSchedule(
                    extendedSchedule,
                    employees,
                    globalStartDate,
                    globalEndDate
                );
                setExtendedSchedule(effectiveExtendedSchedule);
            }

            // *** 1. Save Visual Snapshot for Employee View (Exact Replica) ***
            // This acts as "Updating the old file" if publishMonth is the same.
            const visualSnapshot: any = {
                name: `Published ${publishMonth}`,
                targetMonth: publishMonth,
                generalData,
                commonDuties,
                fridayData,
                holidayData,
                doctorData,
                doctorFridayData,
                exceptions,
                ramadanData,
                ramadanCommonDuties,
                ramadanFridayData,
                ramadanFridayColumns,
                fridayColumns,
                holidayColumns,
                doctorColumns,
                doctorFridayColumns,
                globalStartDate,
                globalEndDate,
                scheduleNote,
                ramadanScheduleNote, 
                holidayScheduleNote,
                extendedSchedule: effectiveExtendedSchedule,
                staffUnavailabilities: effectiveExtendedSchedule.unavailabilities || [],
                publishedAt: Timestamp.now(),
                departmentId: selectedDepartmentId
            };

            await setDoc(
                doc(db, 'monthly_publishes', `${selectedDepartmentId}_${publishMonth}`),
                stripUndefinedDeep(visualSnapshot)
            );
            
            // *** 2. Standard Individual Ticket Generation (For My Schedule & Logic) ***
            if (!mergeMode) {
                // Delete based on BOTH month AND sourcePublishId to catch everything
                
                const q = query(collection(db, 'schedules'), where('month', '==', publishMonth));
                // We also check for any tickets that claim to be from this source ID even if month differs
                const qSource = query(collection(db, 'schedules'), where('sourcePublishId', '==', publishMonth));
                
                const [snap1, snap2] = await Promise.all([getDocs(q), getDocs(qSource)]);
                
                const docsToDelete: any[] = [];
                const processedDeletes = new Set<string>();

                const processDelete = (docs: any[]) => {
                    docs.forEach(docSnap => {
                        if (processedDeletes.has(docSnap.id)) return;
                        
                        const sData = docSnap.data();
                        
                        // PROTECT SWAPS: If it's a swap, SKIP deletion
                        const isSwap = (sData.locationId && sData.locationId.toString().includes('Swap')) || 
                                       (sData.note && sData.note.toString().includes('Swap'));
                        
                        // PROTECT LEAVES
                        const isLeave = sData.locationId === 'LEAVE_ACTION';

                        // Robust deletion: Only delete if it belongs to this department OR has no departmentId (legacy cleanup)
                        const belongsToDept = !sData.departmentId || sData.departmentId === selectedDepartmentId;

                        if (!isSwap && !isLeave && belongsToDept) {
                            docsToDelete.push(docSnap);
                            processedDeletes.add(docSnap.id);
                        }
                    });
                };

                processDelete(snap1.docs);
                processDelete(snap2.docs);

                if (docsToDelete.length > 0) {
                    // USE BATCH DELETE HELPER
                    await deleteDocsInBatches(docsToDelete);
                }
            }

            let batch = writeBatch(db);
            const scheduleRef = collection(db, 'schedules');
            let opCount = 0;
            
            const checkBatch = async () => {
                opCount++;
                if (opCount >= 450) {
                    await batch.commit();
                    batch = writeBatch(db);
                    opCount = 0;
                }
            };

            const resolveStaff = (staff: VisualStaff): { id: string, name: string } | null => {
                if (!staff.name || staff.name.trim() === '') return null;
                let id = staff.userId;
                if (!id) {
                    const cleanName = staff.name.replace(/[（(].*?[）)]/g, '').trim().toLowerCase();
                    const found = employees.find(u => (u.name && String(u.name).toLowerCase().trim() === cleanName) || (u.email && String(u.email).toLowerCase().trim() === cleanName));
                    if (found) id = found.id;
                }
                if (!id) id = `unlinked_${staff.name.replace(/\s+/g, '_').toLowerCase()}_${Date.now()}`;
                return { id, name: staff.name };
            };

            // Generic Save Function
            // Added uniqueSuffix to generate deterministic IDs for specific dates
            const saveStaff = async (staffList: VisualStaff[], locId: string, notePrefix: string, time: string, isExceptionDate?: string, userType: string = 'user', forcedStart?: string, forcedEnd?: string, overrideMonth?: string, isRamadanFlag: boolean = false, activeTitle?: string, uniqueSuffix?: string, isExceptionFlag: boolean = false) => {
                const parsed = parseMultiShifts(time);
                const shifts = (parsed && parsed.length > 0) ? parsed : [{ start: '08:00', end: '16:00' }];
                
                for (const staff of staffList) {
                    const resolved = resolveStaff(staff);
                    if (resolved) {
                        const payload: any = {
                            userId: resolved.id,
                            staffName: resolved.name, 
                            locationId: locId,
                            month: overrideMonth || publishMonth,
                            sourcePublishId: publishMonth, // CRITICAL: Tag every ticket with the ID of this publish action
                            departmentId: selectedDepartmentId, // NEW: Added departmentId
                            userType: userType,
                            shifts: (staff.time && staff.time.trim() !== '') ? parseMultiShifts(staff.time) : shifts,
                            note: staff.note ? `${notePrefix} - ${staff.note}` : notePrefix,
                            createdAt: Timestamp.now(),
                            periodName: activeTitle || scheduleNote, 
                            isRamadan: isRamadanFlag,
                            isException: isExceptionFlag
                        };
                        
                        let docId = null;
                        if (isExceptionDate) {
                            payload.date = isExceptionDate;
                            // PREVENT DUPLICATES: Generate ID from User + Date + Suffix
                            if (uniqueSuffix) {
                                // Clean locId for safety in ID
                                const safeLoc = locId.replace(/[^a-zA-Z0-9]/g, '');
                                // Format: USERID_DATE_SUFFIX
                                docId = `${resolved.id}_${isExceptionDate}_${uniqueSuffix}`;
                            }
                        } else {
                            payload.validFrom = staff.startDate || forcedStart || globalStartDate;
                            payload.validTo = staff.endDate || forcedEnd || globalEndDate;
                            payload.week = 'all';
                        }
                        
                        // Use set with specific ID if available, else standard add/set with auto-id
                        const cleanPayload = stripUndefinedDeep(payload);
                        if (docId) {
                            batch.set(doc(db, 'schedules', docId), cleanPayload);
                        } else {
                            batch.set(doc(scheduleRef), cleanPayload);
                        }
                        await checkBatch();
                    }
                }
            };

            // 1. General & Common (Recurring)
            for (const col of generalData) {
                await saveStaff(col.staff, col.title, col.title, col.defaultTime, undefined, 'user', undefined, undefined, undefined, false, scheduleNote);
            }
            for (const duty of commonDuties) {
                await saveStaff(duty.staff, 'common_duty', duty.section, duty.time, undefined, 'user', undefined, undefined, undefined, false, scheduleNote);
            }

            // 1B. Extended 10h / 8h + Weekly Rotating OFF Schedule (Sat-Thu per-day docs; Friday stays separate)
            if (effectiveExtendedSchedule.enabled && effectiveExtendedSchedule.entries.length > 0) {
                for (const entry of effectiveExtendedSchedule.entries) {
                    const resolved = resolveStaff({ userId: entry.userId, name: entry.name });
                    if (!resolved) continue;

                    const dayEntries = Object.entries(entry.days || {});
                    for (const [dateStr, assign] of dayEntries) {
                        // Never overwrite Friday: Friday has its own dedicated tab & overtime rules
                        if (getSaudiWorkdaySlot(dateStr) === -1) continue;

                        const docId = `${resolved.id}_${dateStr}_Extended`;
                        const monthKey = dateStr.slice(0, 7);
                        const isOffDay = assign.status === 'off';
                        const activeGroup = effectiveExtendedSchedule.groups.find(g => g.id === assign.shiftGroupId);
                        const workLocation = (
                            assign.location ||
                            entry.defaultLocation ||
                            activeGroup?.defaultLocation ||
                            assign.shiftTitle
                        ).trim();
                        const customNote = (assign.note || entry.note || activeGroup?.groupNote || '').trim();

                        const payload: any = {
                            userId: resolved.id,
                            staffName: resolved.name,
                            locationId: isOffDay ? 'Rotating Off' : workLocation,
                            month: monthKey,
                            sourcePublishId: publishMonth,
                            departmentId: selectedDepartmentId,
                            userType: 'user',
                            date: dateStr,
                            validFrom: dateStr,
                            validTo: dateStr,
                            shifts: isOffDay ? [] : [{ start: assign.startTime, end: assign.endTime }],
                            isExtendedPool: true,
                            isRotatingOff: isOffDay,
                            isShortDay: assign.status === 'work_8',
                            scheduledHours: assign.hours,
                            shiftType: assign.hours >= 10 ? 'long_duty' : 'straight',
                            note: isOffDay
                                ? (customNote && customNote !== 'أوف أسبوعي دوّار' ? `OFF - Weekly Rotation - ${customNote}` : 'OFF - Weekly Rotation')
                                : [assign.shiftTitle, `${assign.hours}h`, customNote].filter(Boolean).join(' - '),
                            periodName: (() => {
                                const rawTitle = (extendedSchedule.title || '').trim();
                                if (!rawTitle) return scheduleNote || 'جدول الورديات الممتدة';
                                if (rawTitle.includes('الورديات الممتدة') && (rawTitle.includes('أوف دوّار') || rawTitle.includes('الأوف الدوّار') || rawTitle.includes('أوف دوار'))) {
                                    return 'جدول الورديات الممتدة';
                                }
                                return rawTitle;
                            })(),
                            isRamadan: false,
                            isException: false,
                            createdAt: Timestamp.now(),
                        };

                        batch.set(doc(db, 'schedules', docId), stripUndefinedDeep(payload));
                        await checkBatch();
                    }
                }
            }

            // 2. RAMADAN
            const hasRamadanContent = ramadanData.some(c => c.staff.length > 0) || ramadanCommonDuties.some(d => d.staff.length > 0) || ramadanFridayData.length > 0;
            if (hasRamadanContent) {
                const rStart = ramadanStartDate || globalStartDate;
                const rEnd = ramadanEndDate || globalEndDate;
                // FIX: Use publishMonth as the month key even for Ramadan, unless it's a specific date ticket.
                // This ensures deletion works simply by month.
                // OR better: Rely on sourcePublishId for deletion.
                const ramadanMonthGroup = rStart ? rStart.slice(0, 7) : publishMonth;
                const rTitle = ramadanScheduleNote || "RAMADAN SCHEDULE";

                for (const col of ramadanData) {
                    await saveStaff(col.staff, col.title, `RAMADAN - ${col.title}`, col.defaultTime, undefined, 'user', rStart, rEnd, ramadanMonthGroup, true, rTitle);
                }
                for (const duty of ramadanCommonDuties) {
                    await saveStaff(duty.staff, 'common_duty', `RAMADAN - ${duty.section}`, duty.time, undefined, 'user', rStart, rEnd, ramadanMonthGroup, true, rTitle);
                }
                for (const row of ramadanFridayData) {
                    if (!row.date) continue;
                    const fallbackYear = parseInt(ramadanStartDate.split('-')[0]) || new Date().getFullYear();
                    const date = extractDateFromText(row.date, fallbackYear) || row.date; 
                    const rowMonth = date.match(/^\d{4}-\d{2}/) ? date.slice(0, 7) : ramadanMonthGroup; 
                    for (const col of ramadanFridayColumns) {
                        const staffList = row[col.id] as VisualStaff[];
                        if (staffList && Array.isArray(staffList)) {
                            // DETERMINISTIC ID for Ramadan Friday: User + Date + ColID
                            await saveStaff(staffList, 'Friday Shift', `RAMADAN FRIDAY - ${col.title}`, col.time || '08:00 - 16:00', date, 'user', undefined, undefined, rowMonth, true, rTitle, `RamadanFriday_${col.id}`);
                        }
                    }
                }
            }

            // 3. Friday Schedule
            for (const row of fridayData) {
                if(!row.date) continue;
                const fallbackYear = parseInt(globalStartDate.split('-')[0]) || new Date().getFullYear();
                const date = extractDateFromText(row.date, fallbackYear) || row.date;
                const rowMonth = date.match(/^\d{4}-\d{2}/) ? date.slice(0, 7) : publishMonth;

                for (const col of fridayColumns) {
                    const staffList = row[col.id] as VisualStaff[];
                    if (staffList && Array.isArray(staffList)) {
                        // DETERMINISTIC ID for Friday: User + Date + ColID
                        await saveStaff(staffList, 'Friday Shift', `Friday - ${col.title}`, col.time || '08:00 - 16:00', date, 'user', undefined, undefined, rowMonth, false, scheduleNote, `Friday_${col.id}`);
                    }
                }
            }

            // 4. Holiday Schedule
             for (const row of holidayData) {
                for (const col of holidayColumns) {
                     const staffList = row[col.id] as VisualStaff[];
                     if (staffList && Array.isArray(staffList)) {
                         let shifts = parseMultiShifts(col.time || '08:00 - 20:00');
                         if (shifts.length === 0) shifts = [{start:'08:00', end:'20:00'}];
                         let possibleDate = row.date;
                         if (!possibleDate) {
                             const fallbackYear = parseInt(globalStartDate.split('-')[0]) || new Date().getFullYear();
                             possibleDate = extractDateFromText(row.occasion, fallbackYear);
                         }
                         const occ = row.occasion;
                         for (const staff of staffList) {
                             const resolved = resolveStaff(staff);
                             if (resolved) {
                                 const specificMonth = possibleDate ? possibleDate.slice(0, 7) : publishMonth;
                                 const payload: any = {
                                     userId: resolved.id,
                                     staffName: resolved.name,
                                     locationId: 'Holiday Shift',
                                     month: specificMonth, 
                                     sourcePublishId: publishMonth, // TAGGING
                                     userType: 'user',
                                     shifts: staff.time ? parseMultiShifts(staff.time) : shifts,
                                     note: staff.note ? `${occ} - ${col.title} - ${staff.note}` : `${occ} - ${col.title}`,
                                     createdAt: Timestamp.now(),
                                     periodName: holidayScheduleNote || scheduleNote, 
                                     isRamadan: false,
                                     isException: false // Explicitly false for holidays
                                 };
                                 
                                 let docId = null;
                                 if (possibleDate) {
                                     payload.date = possibleDate;
                                     // DETERMINISTIC ID for Holiday
                                     docId = `${resolved.id}_${possibleDate}_Holiday_${col.id}`;
                                 } else {
                                     payload.validFrom = globalStartDate;
                                     payload.validTo = globalEndDate;
                                 }
                                 
                                 if (docId) {
                                     batch.set(doc(db, 'schedules', docId), payload);
                                 } else {
                                     batch.set(doc(scheduleRef), payload);
                                 }
                                 await checkBatch();
                             }
                         }
                     }
                }
            }

            // 5. EXCEPTIONS
            for (const ex of exceptions) {
                if (!ex.date) continue;
                const exMonth = ex.date.match(/^\d{4}-\d{2}/) ? ex.date.slice(0, 7) : publishMonth;
                const exceptionTitle = ex.note || "EXCEPTION DAY"; // Use the specific exception note

                if (ex.columns) {
                    for (const col of ex.columns) {
                        // Deterministic for Exception Columns
                        await saveStaff(col.staff, col.title, col.title, col.defaultTime, ex.date, 'user', undefined, undefined, exMonth, false, exceptionTitle, `Exception_${col.id}`, true);
                    }
                }
                if (ex.commonDuties) {
                    for (const duty of ex.commonDuties) {
                         // Deterministic for Exception Duties
                        await saveStaff(duty.staff, 'common_duty', duty.section, duty.time, ex.date, 'user', undefined, undefined, exMonth, false, exceptionTitle, `Exception_Duty_${duty.section.replace(/\s+/g, '')}`, true);
                    }
                }
                if (ex.doctorData && ex.doctorData.length > 0) {
                     const row = ex.doctorData[0];
                     const cols = ex.doctorColumns || defaultDoctorCols;
                     for (const col of cols) {
                         const staffList = row[col.id] as VisualStaff[];
                         if (staffList && Array.isArray(staffList)) {
                             // Deterministic for Doctor Exception
                             await saveStaff(staffList, 'Doctor Schedule', `Exception - ${col.title}`, col.time || '', ex.date, 'doctor', undefined, undefined, exMonth, false, exceptionTitle, `Exception_Dr_${col.id}`, true);
                         }
                     }
                }
            }

            // 6. Doctor Schedule
            for (const row of doctorData) {
                const sDate = row.startDate || globalStartDate;
                const eDate = row.endDate || globalEndDate;
                // For night shifts, if they have specific overrides
                const nStart = row.nightStartDate || sDate;
                const nEnd = row.nightEndDate || eDate;

                for (const col of doctorColumns) {
                    const staffList = row[col.id] as VisualStaff[];
                    if (staffList && Array.isArray(staffList)) {
                        const isNight = col.title.toLowerCase().includes('night');
                        const rStart = isNight ? nStart : sDate;
                        const rEnd = isNight ? nEnd : eDate;
                        const rowMonth = rStart ? rStart.slice(0, 7) : publishMonth;
                        const combinedNote = row.note ? (scheduleNote ? `${scheduleNote} - ${row.note}` : row.note) : scheduleNote;
                        await saveStaff(staffList, 'Doctor Schedule', col.title, col.time || '08:00 - 16:00', undefined, 'doctor', rStart, rEnd, rowMonth, false, combinedNote);
                    }
                }
            }

            // 7. Doctor Friday Schedule
            for (const row of doctorFridayData) {
                if (!row.date) continue;
                const fallbackYear = parseInt(globalStartDate.split('-')[0]) || new Date().getFullYear();
                const date = extractDateFromText(row.date, fallbackYear) || row.date;
                const rowMonth = date.match(/^\d{4}-\d{2}/) ? date.slice(0, 7) : publishMonth;

                for (const col of doctorFridayColumns) {
                    const staffList = row[col.id] as VisualStaff[];
                    if (staffList && Array.isArray(staffList)) {
                        const combinedNote = row.note ? (scheduleNote ? `${scheduleNote} - ${row.note}` : row.note) : scheduleNote;
                        await saveStaff(staffList, 'Doctor Friday', `Friday - ${col.title}`, col.time || '08:00 - 16:00', date, 'doctor', undefined, undefined, rowMonth, false, combinedNote, `DrFriday_${col.id}`);
                    }
                }
            }

            await batch.commit();
            
            // Notify all users in the department
            await addDoc(collection(db, 'notifications'), {
                departmentId: selectedDepartmentId,
                title: 'notif.schedule.new',
                message: `notif.schedule.msg|mode:${mergeMode ? 'updated' : 'published'}|month:${publishMonth}`,
                link: '/user/schedule',
                readBy: [],
                createdAt: Timestamp.now(),
                type: 'schedule'
            });

            let emailNote = '';
            if (sendScheduleEmail) {
                const isAr = language === 'ar';
                const allValidEmails = getUniqueDeliverableEmails(employees);
                const recipients = customScheduleEmailRecipients === null
                    ? allValidEmails
                    : customScheduleEmailRecipients;
                if (recipients.length === 0) {
                    emailNote = isAr ? ' (لم يتم تحديد أي مستلم بإيميل صالح)' : ' (No valid email recipients selected)';
                } else {
                    const emailRes = await sendOptionalEmail({
                        category: 'schedule',
                        recipients,
                        subject: mergeMode
                            ? (isAr ? `تحديث جدول المناوبات — ${publishMonth}` : `Schedule Updated — ${publishMonth}`)
                            : (isAr ? `نشر جدول المناوبات الجديد — ${publishMonth}` : `New Schedule Published — ${publishMonth}`),
                        title: mergeMode
                            ? (isAr ? 'تم تحديث جدول المناوبات' : 'Duty Schedule Updated')
                            : (isAr ? 'تم نشر جدول المناوبات' : 'Duty Schedule Published'),
                        body: isAr
                            ? `تم ${mergeMode ? 'دمج وتحديث' : 'نشر وتثبيت'} جدول المناوبات لشهر ${publishMonth}. يرجى الدخول إلى النظام للاطلاع على وردياتك ومواعيد عملك.`
                            : `The duty schedule for ${publishMonth} has been ${mergeMode ? 'updated' : 'published'}. Please open the portal to view your shifts.`,
                        details: [
                            { label: isAr ? 'الشهر' : 'Month', value: publishMonth },
                            { label: isAr ? 'العملية' : 'Action', value: mergeMode ? (isAr ? 'تحديث ودمج' : 'Merge & Update') : (isAr ? 'نشر رسمي' : 'Official Publish') },
                        ],
                        actionPath: '/user/schedule',
                        actionLabel: isAr ? 'عرض جدولي الآن' : 'View My Schedule',
                    });
                    emailNote = formatEmailOutcomeSuffix(emailRes, isAr);
                }
            }

            setToast({
                msg: (mergeMode ? (language === 'ar' ? 'تم الدمج والنشر بنجاح!' : 'Merged Successfully!') : (language === 'ar' ? 'تم النشر والتثبيت بنجاح!' : 'Published Successfully!')) + emailNote,
                type: 'success'
            });
        } catch (e: any) {
            setToast({ msg: 'Error: ' + e.message, type: 'error' });
        } finally {
            setLoading(false);
        }
    };

    const handleSendDraftScheduleOnly = async () => {
        const isAr = language === 'ar';
        if (sendOnlyEmails.length === 0) {
            setToast({
                msg: isAr ? 'يرجى اختيار مستلم واحد على الأقل' : 'Please select at least one recipient',
                type: 'info',
            });
            return;
        }
        setIsSendingDraftEmail(true);
        try {
            const directory = allEmployees.length > 0 ? allEmployees : employees;
            const norm = (s?: string) => String(s || '').trim().toLowerCase();

            const buildPersonalSchedule = (targetEmail: string) => {
                const emailNorm = norm(targetEmail);
                const targetUser = directory.find(u => norm(u.email) === emailNorm);
                const targetUid = targetUser?.id || targetUser?.uid;
                const targetNameNorm = norm(targetUser?.name);
                const displayName = targetUser?.name || targetEmail;

                const matchesPerson = (s: any) => {
                    if (!s) return false;
                    if (typeof s === 'string') {
                        return Boolean(targetNameNorm && norm(s) === targetNameNorm);
                    }
                    if (targetUid && s.userId && s.userId === targetUid) return true;
                    if (targetNameNorm && norm(s.name) === targetNameNorm) return true;
                    return false;
                };

                const fmtPeriod = (start?: string, end?: string, fallback?: string) => {
                    if (start && end) return start === end ? start : `${start} → ${end}`;
                    if (start) return start;
                    if (end) return end;
                    return fallback || '—';
                };

                // 1) Regular Month rows (generalData + commonDuties + doctorData)
                const regularRows: string[][] = [];
                generalData.forEach(col => {
                    (col.staff || []).forEach(s => {
                        if (!matchesPerson(s)) return;
                        regularRows.push([
                            col.title,
                            s.time || col.defaultTime || '—',
                            fmtPeriod(s.startDate, s.endDate, fmtPeriod(globalStartDate, globalEndDate)),
                            s.note || '—',
                        ]);
                    });
                });
                commonDuties.forEach(duty => {
                    (duty.staff || []).forEach(s => {
                        if (!matchesPerson(s)) return;
                        regularRows.push([
                            duty.section,
                            s.time || duty.time || '—',
                            fmtPeriod(s.startDate, s.endDate, fmtPeriod(globalStartDate, globalEndDate)),
                            s.note || '—',
                        ]);
                    });
                });
                doctorData.forEach(row => {
                    doctorColumns.forEach(col => {
                        const staffList = row[col.id];
                        if (!Array.isArray(staffList)) return;
                        staffList.forEach((s: any) => {
                            if (!matchesPerson(s)) return;
                            const isNight = col.title.toLowerCase().includes('night');
                            const rStart = s.startDate || (isNight ? (row.nightStartDate || row.startDate) : row.startDate) || globalStartDate;
                            const rEnd = s.endDate || (isNight ? (row.nightEndDate || row.endDate) : row.endDate) || globalEndDate;
                            regularRows.push([
                                col.title,
                                s.time || col.time || '—',
                                fmtPeriod(rStart, rEnd, row.dateRange || '—'),
                                [s.note, row.note].filter(Boolean).join(' - ') || '—',
                            ]);
                        });
                    });
                });

                // 2) Friday rows (fridayData + doctorFridayData)
                const fridayRows: string[][] = [];
                const fallbackYear = parseInt((globalStartDate || publishMonth).split('-')[0], 10) || new Date().getFullYear();
                fridayData.forEach(row => {
                    if (!row.date) return;
                    const rowDate = extractDateFromText(row.date, fallbackYear) || row.date;
                    fridayColumns.forEach(col => {
                        const staffList = row[col.id];
                        if (!Array.isArray(staffList)) return;
                        staffList.forEach((s: any) => {
                            if (!matchesPerson(s)) return;
                            fridayRows.push([
                                rowDate,
                                col.title,
                                s.time || col.time || '—',
                                s.note || '—',
                            ]);
                        });
                    });
                });
                doctorFridayData.forEach(row => {
                    if (!row.date) return;
                    const rowDate = extractDateFromText(row.date, fallbackYear) || row.date;
                    doctorFridayColumns.forEach(col => {
                        const staffList = row[col.id];
                        if (!Array.isArray(staffList)) return;
                        staffList.forEach((s: any) => {
                            if (!matchesPerson(s)) return;
                            fridayRows.push([
                                rowDate,
                                col.title,
                                s.time || col.time || '—',
                                [s.note, row.note].filter(Boolean).join(' - ') || '—',
                            ]);
                        });
                    });
                });
                fridayRows.sort((a, b) => a[0].localeCompare(b[0]));

                // 3) Ramadan rows (regular + Fridays) if any
                const ramadanRows: string[][] = [];
                ramadanData.forEach(col => {
                    (col.staff || []).forEach(s => {
                        if (!matchesPerson(s)) return;
                        ramadanRows.push([
                            col.title,
                            s.time || col.defaultTime || '—',
                            fmtPeriod(s.startDate, s.endDate, fmtPeriod(ramadanStartDate || globalStartDate, ramadanEndDate || globalEndDate)),
                            s.note || '—',
                        ]);
                    });
                });
                ramadanCommonDuties.forEach(duty => {
                    (duty.staff || []).forEach(s => {
                        if (!matchesPerson(s)) return;
                        ramadanRows.push([
                            duty.section,
                            s.time || duty.time || '—',
                            fmtPeriod(s.startDate, s.endDate, fmtPeriod(ramadanStartDate || globalStartDate, ramadanEndDate || globalEndDate)),
                            s.note || '—',
                        ]);
                    });
                });
                const ramadanFridayRows: string[][] = [];
                const rFallbackYear = parseInt((ramadanStartDate || globalStartDate || publishMonth).split('-')[0], 10) || new Date().getFullYear();
                ramadanFridayData.forEach(row => {
                    if (!row.date) return;
                    const rowDate = extractDateFromText(row.date, rFallbackYear) || row.date;
                    ramadanFridayColumns.forEach(col => {
                        const staffList = row[col.id];
                        if (!Array.isArray(staffList)) return;
                        staffList.forEach((s: any) => {
                            if (!matchesPerson(s)) return;
                            ramadanFridayRows.push([
                                rowDate,
                                col.title,
                                s.time || col.time || '—',
                                s.note || '—',
                            ]);
                        });
                    });
                });
                ramadanFridayRows.sort((a, b) => a[0].localeCompare(b[0]));

                // 4) Holidays & Exceptions if any
                const specialRows: string[][] = [];
                holidayData.forEach(row => {
                    holidayColumns.forEach(col => {
                        const staffList = row[col.id];
                        if (!Array.isArray(staffList)) return;
                        staffList.forEach((s: any) => {
                            if (!matchesPerson(s)) return;
                            specialRows.push([
                                row.date || row.occasion || '—',
                                `${row.occasion || (isAr ? 'إجازة رسمية' : 'Holiday')} — ${col.title}`,
                                s.time || col.time || '—',
                                s.note || '—',
                            ]);
                        });
                    });
                });
                exceptions.forEach(ex => {
                    if (!ex.date) return;
                    (ex.columns || []).forEach(col => {
                        (col.staff || []).forEach(s => {
                            if (!matchesPerson(s)) return;
                            specialRows.push([
                                ex.date,
                                `${ex.note || (isAr ? 'استثناء' : 'Exception')} — ${col.title}`,
                                s.time || col.defaultTime || '—',
                                s.note || '—',
                            ]);
                        });
                    });
                    (ex.commonDuties || []).forEach(duty => {
                        (duty.staff || []).forEach(s => {
                            if (!matchesPerson(s)) return;
                            specialRows.push([
                                ex.date,
                                `${ex.note || (isAr ? 'استثناء' : 'Exception')} — ${duty.section}`,
                                s.time || duty.time || '—',
                                s.note || '—',
                            ]);
                        });
                    });
                    if (ex.doctorData && ex.doctorData.length > 0) {
                        const drCols = ex.doctorColumns || defaultDoctorCols;
                        drCols.forEach(col => {
                            const list = ex.doctorData![0][col.id];
                            if (!Array.isArray(list)) return;
                            list.forEach((s: any) => {
                                if (!matchesPerson(s)) return;
                                specialRows.push([
                                    ex.date,
                                    `${ex.note || (isAr ? 'استثناء' : 'Exception')} — ${col.title}`,
                                    s.time || col.time || '—',
                                    s.note || '—',
                                ]);
                            });
                        });
                    }
                });
                specialRows.sort((a, b) => a[0].localeCompare(b[0]));

                // 5) Extended Shifts Pool (if this person is enrolled)
                const extendedRows: string[][] = [];
                if (extendedSchedule.enabled && Array.isArray(extendedSchedule.entries)) {
                    const entry = extendedSchedule.entries.find(e =>
                        (targetUid && e.userId === targetUid) ||
                        (targetNameNorm && norm(e.name) === targetNameNorm)
                    );
                    if (entry && entry.days) {
                        Object.entries(entry.days)
                            .sort(([a], [b]) => a.localeCompare(b))
                            .forEach(([dateStr, assign]) => {
                                if (getSaudiWorkdaySlot(dateStr) === -1) return;
                                const isOff = assign.status === 'off';
                                extendedRows.push([
                                    dateStr,
                                    isOff ? (isAr ? 'إجازة دوّارة (OFF)' : 'Rotating OFF') : (assign.location || entry.defaultLocation || assign.shiftTitle),
                                    isOff ? '—' : `${assign.startTime} - ${assign.endTime} (${assign.hours}h)`,
                                    assign.note || entry.note || '—',
                                ]);
                            });
                    }
                }

                const formatReadableFriday = (dateStr: string) => {
                    const clean = String(dateStr || '').trim();
                    const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
                    if (!m) return clean;
                    const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
                    if (Number.isNaN(dt.getTime())) return clean;
                    const dayName = dt.toLocaleDateString(isAr ? 'ar-SA' : 'en-US', { weekday: 'long' });
                    return `${dayName} — ${clean}`;
                };

                // Assemble HTML tables
                const tables: EmailTableSection[] = [];
                if (regularRows.length > 0) {
                    tables.push({
                        title: isAr ? `📅 جدول الشهر العادي — أماكن وأوقات العمل (${regularRows.length})` : `📅 Regular Month — Places & Times (${regularRows.length})`,
                        accent: '#1d4ed8',
                        headers: isAr ? ['مكان العمل / الوحدة', 'وقت الشغل', 'الفترة', 'ملاحظات'] : ['Work Place / Unit', 'Shift Time', 'Period', 'Notes'],
                        rows: regularRows,
                    });
                }
                if (fridayRows.length > 0) {
                    const niceFridays = fridayRows.map(r => [formatReadableFriday(r[0]), r[1], r[2], r[3]]);
                    tables.push({
                        title: isAr ? `🗓️ جدول أيام الجمعة (${fridayRows.length})` : `🗓️ Friday Shifts (${fridayRows.length})`,
                        accent: '#b45309',
                        headers: isAr ? ['تاريخ الجمعة', 'مكان العمل', 'وقت الشغل', 'ملاحظات'] : ['Friday Date', 'Work Place', 'Shift Time', 'Notes'],
                        rows: niceFridays,
                    });
                }
                if (ramadanRows.length > 0) {
                    tables.push({
                        title: isAr ? `🌙 جدول رمضان (${ramadanRows.length})` : `🌙 Ramadan Schedule (${ramadanRows.length})`,
                        accent: '#047857',
                        headers: isAr ? ['مكان العمل / الوحدة', 'وقت الشغل', 'الفترة', 'ملاحظات'] : ['Work Place / Unit', 'Shift Time', 'Period', 'Notes'],
                        rows: ramadanRows,
                    });
                }
                if (ramadanFridayRows.length > 0) {
                    const niceRamFridays = ramadanFridayRows.map(r => [formatReadableFriday(r[0]), r[1], r[2], r[3]]);
                    tables.push({
                        title: isAr ? `🌙 جمعات رمضان (${ramadanFridayRows.length})` : `🌙 Ramadan Fridays (${ramadanFridayRows.length})`,
                        accent: '#0f766e',
                        headers: isAr ? ['تاريخ الجمعة', 'مكان العمل', 'وقت الشغل', 'ملاحظات'] : ['Friday Date', 'Work Place', 'Shift Time', 'Notes'],
                        rows: niceRamFridays,
                    });
                }
                if (specialRows.length > 0) {
                    tables.push({
                        title: isAr ? `⭐ الإجازات والاستثناءات (${specialRows.length})` : `⭐ Holidays & Exceptions (${specialRows.length})`,
                        accent: '#7c3aed',
                        headers: isAr ? ['التاريخ', 'المناسبة / مكان العمل', 'وقت الشغل', 'ملاحظات'] : ['Date', 'Occasion / Place', 'Shift Time', 'Notes'],
                        rows: specialRows,
                    });
                }
                if (extendedRows.length > 0) {
                    tables.push({
                        title: isAr ? `⏱️ جدول الورديات الممتدة (${extendedRows.length} يوم)` : `⏱️ Extended Shifts (${extendedRows.length} days)`,
                        accent: '#4338ca',
                        headers: isAr ? ['التاريخ', 'مكان العمل / الحالة', 'وقت الشغل', 'ملاحظات'] : ['Date', 'Place / Status', 'Shift Time', 'Notes'],
                        rows: extendedRows,
                    });
                }

                // Clean formatted text summary (always shown as fallback if an older server/client skips HTML tables)
                const fallbackSections: string[] = [];
                if (regularRows.length > 0) {
                    fallbackSections.push(
                        (isAr ? '— جدول الشهر العادي (مكان ووقت الشغل) —' : '— Regular Month (Place & Time) —') +
                        '\n' +
                        regularRows
                            .map(r => `• ${r[0]}  |  ${r[1]}${r[2] && r[2] !== '—' ? `  |  ${r[2]}` : ''}${r[3] && r[3] !== '—' ? ` (${r[3]})` : ''}`)
                            .join('\n')
                    );
                }
                if (fridayRows.length > 0) {
                    fallbackSections.push(
                        (isAr ? '— أيام الجمعة وتوقيتاتها —' : '— Friday Dates & Times —') +
                        '\n' +
                        fridayRows
                            .map(r => `• ${formatReadableFriday(r[0])}  |  ${r[1]}  |  ${r[2]}${r[3] && r[3] !== '—' ? ` (${r[3]})` : ''}`)
                            .join('\n')
                    );
                }
                if (ramadanRows.length > 0) {
                    fallbackSections.push(
                        (isAr ? '— جدول رمضان —' : '— Ramadan Schedule —') +
                        '\n' +
                        ramadanRows
                            .map(r => `• ${r[0]}  |  ${r[1]}${r[2] && r[2] !== '—' ? `  |  ${r[2]}` : ''}${r[3] && r[3] !== '—' ? ` (${r[3]})` : ''}`)
                            .join('\n')
                    );
                }
                if (ramadanFridayRows.length > 0) {
                    fallbackSections.push(
                        (isAr ? '— جمعات رمضان —' : '— Ramadan Fridays —') +
                        '\n' +
                        ramadanFridayRows
                            .map(r => `• ${formatReadableFriday(r[0])}  |  ${r[1]}  |  ${r[2]}${r[3] && r[3] !== '—' ? ` (${r[3]})` : ''}`)
                            .join('\n')
                    );
                }
                if (specialRows.length > 0) {
                    fallbackSections.push(
                        (isAr ? '— الإجازات والاستثناءات —' : '— Holidays & Exceptions —') +
                        '\n' +
                        specialRows
                            .map(r => `• ${r[0]}  |  ${r[1]}  |  ${r[2]}${r[3] && r[3] !== '—' ? ` (${r[3]})` : ''}`)
                            .join('\n')
                    );
                }
                if (extendedRows.length > 0) {
                    fallbackSections.push(
                        (isAr ? '— الورديات الممتدة —' : '— Extended Shifts —') +
                        '\n' +
                        extendedRows
                            .map(r => `• ${r[0]}  |  ${r[1]}  |  ${r[2]}${r[3] && r[3] !== '—' ? ` (${r[3]})` : ''}`)
                            .join('\n')
                    );
                }

                const totalShifts = regularRows.length + fridayRows.length + ramadanRows.length + ramadanFridayRows.length + specialRows.length + extendedRows.length;
                return { displayName, tables, totalShifts, fallbackSummary: fallbackSections.join('\n\n') };
            };

            let sentCount = 0;
            const noShiftNames: string[] = [];
            const failedNames: string[] = [];
            let lastError = '';

            for (const email of sendOnlyEmails) {
                const { displayName, tables, totalShifts, fallbackSummary } = buildPersonalSchedule(email);
                if (totalShifts === 0) {
                    noShiftNames.push(displayName);
                    continue;
                }

                const intro = isAr
                    ? `مرحباً ${displayName}،\nفيما يلي جدولك الشخصي لشهر ${publishMonth} موضحاً به أماكن وأوقات العمل وتواريخ أيام الجمعة المسجلة لك (نسخة خاصة قبل النشر الرسمي).`
                    : `Hello ${displayName},\nBelow is your personal duty schedule for ${publishMonth}, showing your work places, shift times, and Friday dates (private draft copy before publishing).`;

                const noteLine = scheduleNote.trim()
                    ? `\n\n${isAr ? 'ملاحظات عامة: ' : 'General Notes: '}${scheduleNote.trim()}`
                    : '';

                const shortBody = `${intro}${noteLine}`;
                const fullBody = `${intro}\n\n${fallbackSummary}${noteLine}`.slice(0, 3950);

                const res = await sendOptionalEmail({
                    category: 'schedule',
                    recipients: [email],
                    subject: isAr
                        ? `جدولك الشخصي — ${publishMonth} (${displayName})`
                        : `Your Personal Schedule — ${publishMonth} (${displayName})`,
                    title: isAr
                        ? `الجدول الشخصي — ${displayName}`
                        : `Personal Schedule — ${displayName}`,
                    body: fullBody,
                    shortBody,
                    details: [
                        { label: isAr ? 'الموظف' : 'Employee', value: displayName },
                        { label: isAr ? 'الشهر' : 'Month', value: publishMonth },
                        { label: isAr ? 'الفترة' : 'Period', value: `${globalStartDate || '-'} → ${globalEndDate || '-'}` },
                        { label: isAr ? 'الحالة' : 'Status', value: isAr ? 'مسودة شخصية (غير منشور)' : 'Personal Draft (Unpublished)' },
                    ],
                    tables,
                });

                if (res.ok && (res.sent || 0) > 0) {
                    sentCount += res.sent || 1;
                } else {
                    failedNames.push(displayName);
                    lastError = res.error || formatEmailOutcomeSuffix(res, isAr);
                }
            }

            if (sentCount > 0) {
                const extraParts: string[] = [];
                if (noShiftNames.length > 0) {
                    extraParts.push(isAr ? `بدون مناوبات في المسودة: ${noShiftNames.join('، ')}` : `No shifts found: ${noShiftNames.join(', ')}`);
                }
                if (failedNames.length > 0) {
                    extraParts.push(isAr ? `تعذر الإرسال إلى: ${failedNames.join('، ')}` : `Failed: ${failedNames.join(', ')}`);
                }
                setToast({
                    msg:
                        (isAr
                            ? `تم إرسال الجدول الشخصي بنجاح (${sentCount}) بدون نشره`
                            : `Personal schedule emailed (${sentCount}) without publishing`) +
                        (extraParts.length ? ` — ${extraParts.join(' | ')}` : ''),
                    type: 'success',
                });
                setIsSendOnlyModalOpen(false);
                setSendOnlyEmails([]);
            } else if (noShiftNames.length > 0 && failedNames.length === 0) {
                setToast({
                    msg: isAr
                        ? `لا توجد مناوبات مسجلة حالياً في المسودة لـ: ${noShiftNames.join('، ')}`
                        : `No shifts found in current draft for: ${noShiftNames.join(', ')}`,
                    type: 'info',
                });
            } else {
                setToast({
                    msg: lastError || (isAr ? 'تعذر إرسال الجدول بالإيميل' : 'Failed to email schedule'),
                    type: 'error',
                });
            }
        } catch (e: any) {
            setToast({ msg: 'Error: ' + e.message, type: 'error' });
        } finally {
            setIsSendingDraftEmail(false);
        }
    };

    // ... (Return JSX is almost same, ensure save to monthly_publishes is handled in executePublish)
    return (
        <div className="flex h-screen overflow-hidden bg-slate-50 print:bg-white print:h-auto print:overflow-visible" dir={dir}>
            {toast && <Toast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
            
            {isSidebarOpen && (
                <StaffSidebar
                    users={employees}
                    onOpenStaffHistory={handleOpenStaffHistory}
                    generalAssignedMap={generalAssignedMap}
                    extendedAssignedMap={extendedAssignedMap}
                    activeScheduleTab={visualSubTab}
                />
            )}

            <div className="flex-1 flex flex-col h-full overflow-hidden print:h-auto print:overflow-visible relative">
                {/* Modern Schedule Builder Top Bar */}
                <div className="bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 py-3 flex flex-col xl:flex-row justify-between items-center gap-4 print:hidden shadow-xs z-10">
                    <div className="flex items-center gap-3 w-full xl:w-auto">
                        <button 
                            onClick={() => setIsSidebarOpen(!isSidebarOpen)} 
                            className={`p-2.5 rounded-xl transition-all font-bold ${isSidebarOpen ? 'bg-indigo-50 text-indigo-700 shadow-2xs' : 'text-slate-500 hover:bg-slate-100'}`}
                            title={isSidebarOpen ? 'إخفاء قائمة الموظفين' : 'إظهار قائمة الموظفين'}
                        >
                            <i className="fas fa-users text-sm"></i>
                        </button>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-base font-black text-slate-800 tracking-tight flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full bg-indigo-600 animate-pulse"></span>
                                    {language === 'ar' ? 'صانع الجداول الذكي' : 'Smart Schedule Builder'}
                                </h1>
                                {activeTemplateName && (
                                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-indigo-50 text-indigo-700 border border-indigo-200">
                                        {activeTemplateName}
                                    </span>
                                )}
                            </div>
                            <p className="text-[11px] font-semibold text-slate-400">
                                {language === 'ar' 
                                    ? 'بناء وتوزيع الورديات مع فحص مباشر لروتيشن آخر 6 شهور' 
                                    : 'Build schedules with live 6-month rotation history tracking'}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap gap-2 items-center">
                         <button 
                            onClick={() => setIsTemplatesOpen(!isTemplatesOpen)} 
                            className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer ${isTemplatesOpen ? 'bg-indigo-700 text-white shadow-md' : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200'}`}
                            title={t('sb.btn.saved') || 'الجداول المحفوظة'}
                        >
                            <i className="fas fa-folder-open"></i> 
                            <span>{t('sb.btn.saved') || 'الجداول المحفوظة'}</span>
                            {savedTemplates.length > 0 && (
                                <span className="bg-indigo-600 text-white text-[10px] px-2 py-0.2 rounded-full font-black">
                                    {savedTemplates.length}
                                </span>
                            )}
                        </button>
                         <button 
                            onClick={() => setIsEditingVisual(!isEditingVisual)} 
                            className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all ${isEditingVisual ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                        >
                            <i className={`fas ${isEditingVisual ? 'fa-edit' : 'fa-eye'}`}></i>
                            {isEditingVisual ? 'وضع التعديل' : 'وضع المعاينة'}
                        </button>
                        <button 
                            onClick={handleSaveTemplate} 
                            className="bg-blue-600 text-white px-3.5 py-2 rounded-xl text-xs font-black hover:bg-blue-700 flex items-center gap-1.5 shadow-sm transition-all"
                        >
                            <i className="fas fa-save"></i> {t('save')}
                        </button>
                        <button 
                            onClick={() => {
                                if (visualSubTab === 'extended') {
                                    window.dispatchEvent(new CustomEvent('schedule-open-extended-print'));
                                } else if (visualSubTab === 'analytics') {
                                    window.dispatchEvent(new CustomEvent('schedule-open-coverage-print'));
                                } else {
                                    window.print();
                                }
                            }} 
                            className="bg-slate-100 text-slate-600 px-3.5 py-2 rounded-xl text-xs font-black hover:bg-slate-200 flex items-center gap-1.5 transition-all cursor-pointer"
                        >
                            <i className="fas fa-print"></i> طباعة
                        </button>
                        
                        <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
                            <input 
                                type="checkbox" 
                                id="mergeMode"
                                checked={mergeMode}
                                onChange={(e) => setMergeMode(e.target.checked)}
                                className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer"
                            />
                            <label htmlFor="mergeMode" className="text-xs font-bold text-slate-700 cursor-pointer select-none">
                                وضع الدمج (Merge)
                            </label>
                        </div>

                        <EmailSendToggle
                            checked={sendScheduleEmail}
                            onChange={setSendScheduleEmail}
                            isAr={language === 'ar'}
                            compact
                            labelAr="إرسال بالإيميل"
                            labelEn="Email staff"
                        />

                        {sendScheduleEmail && (() => {
                            const validCount = getUniqueDeliverableEmails(employees).length;
                            const chosenCount = customScheduleEmailRecipients === null
                                ? validCount
                                : customScheduleEmailRecipients.length;
                            return (
                                <button
                                    type="button"
                                    onClick={() => setIsScheduleRecipientsModalOpen(true)}
                                    className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-sky-600 hover:bg-sky-700 text-white shadow-sm flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                                    title={language === 'ar' ? 'اختر الموظفين الذين ستصلهم رسالة الإيميل' : 'Choose which employees receive the email'}
                                >
                                    <i className="fas fa-user-check text-[10px]"></i>
                                    <span>
                                        {language === 'ar'
                                            ? `المستلمون (${chosenCount}/${validCount})`
                                            : `Recipients (${chosenCount}/${validCount})`}
                                    </span>
                                </button>
                            );
                        })()}

                        <button 
                            type="button"
                            onClick={() => {
                                setSendOnlyEmails([]);
                                setIsSendOnlyModalOpen(true);
                            }}
                            className="bg-sky-600 hover:bg-sky-700 text-white px-3 py-2 rounded-xl text-xs font-black shadow-md shadow-sky-200 flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                            title={language === 'ar' ? 'إرسال نسخة من الجدول لشخص أو أكثر بالإيميل دون نشره' : 'Email draft schedule without publishing'}
                        >
                            <i className="fas fa-paper-plane"></i> {language === 'ar' ? 'إرسال بدون نشر' : 'Email Only'}
                        </button>

                        <button 
                            onClick={handlePublishSchedule} 
                            className={`text-white px-4 py-2 rounded-xl text-xs font-black shadow-md flex items-center gap-1.5 transition-all ${mergeMode ? 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-200' : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-200'}`}
                        >
                            <i className="fas fa-upload"></i> {mergeMode ? 'دمج ونشر' : 'نشر وتثبيت'}
                        </button>
                        
                        <button 
                            onClick={handleOpenDeleteModal} 
                            className="bg-rose-50 text-rose-600 px-3 py-2 rounded-xl text-xs font-black hover:bg-rose-100 flex items-center gap-1.5 transition-all"
                        >
                            <i className="fas fa-trash"></i> حذف منشور
                        </button>
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto p-5 bg-slate-50/70 print:p-0 print:bg-white print:overflow-visible">
                    
                    {/* Month & Period Selector Card with Pro Aesthetics */}
                    <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200/80 mb-5 flex flex-wrap gap-5 items-end justify-between print:hidden">
                        <div className="flex flex-wrap gap-5 items-end">
                            <div className="flex flex-col gap-1.5">
                                 <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                                    <i className="fas fa-calendar-alt text-indigo-500"></i>
                                    شهر الجدول (Database Key)
                                 </label>
                                 <div className="flex gap-2">
                                     <input 
                                        type="month" 
                                        value={publishMonth} 
                                        onChange={e => handlePublishMonthChange(e.target.value)} 
                                        className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-black text-slate-800 w-40 focus:ring-2 focus:ring-indigo-100 outline-none"
                                        title="Group ID"
                                    />
                                    <button 
                                        onClick={handleLoadPublished}
                                        className="bg-indigo-50 text-indigo-700 border border-indigo-200 px-3 py-2 rounded-xl text-xs font-black hover:bg-indigo-100 flex items-center gap-1.5 transition-all shadow-2xs"
                                        title="Load existing data for this month from database to edit"
                                    >
                                        <i className="fas fa-cloud-download-alt"></i> {language === 'en' ? 'Import Published' : 'استيراد المنشور'}
                                    </button>
                                 </div>
                            </div>
                            
                            <div className="flex gap-2 items-end">
                                <div>
                                    <label className="text-[11px] font-black text-indigo-600 uppercase tracking-wider block mb-1.5">
                                        تاريخ البداية (Start)
                                    </label>
                                    <input 
                                        type="date" 
                                        value={globalStartDate} 
                                        onChange={e => handleGlobalStartDateChange(e.target.value)} 
                                        className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-black text-indigo-900 focus:outline-none focus:ring-2 focus:ring-indigo-100" 
                                    />
                                </div>
                                <div className="pb-2.5 text-slate-300 font-black"><i className="fas fa-arrow-right"></i></div>
                                <div>
                                    <label className="text-[11px] font-black text-indigo-600 uppercase tracking-wider block mb-1.5">
                                        تاريخ النهاية (End)
                                    </label>
                                    <input 
                                        type="date" 
                                        value={globalEndDate} 
                                        onChange={e => handleGlobalEndDateChange(e.target.value)} 
                                        className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-black text-indigo-900 focus:outline-none focus:ring-2 focus:ring-indigo-100" 
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Quick Help / Rotation Tip Pill */}
                        <div className="bg-gradient-to-r from-indigo-50 to-purple-50 border border-indigo-100/80 rounded-xl px-3.5 py-2.5 text-xs text-indigo-950 flex items-center gap-2.5">
                            <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0 text-[11px] shadow-2xs font-bold">
                                <i className="fas fa-history"></i>
                            </span>
                            <div>
                                <p className="font-black text-[11px] text-indigo-900 leading-tight">
                                    فحص سجل الروتيشن الفوري
                                </p>
                                <p className="text-[10px] text-indigo-600 font-semibold leading-tight mt-0.5">
                                    اضغط على زر <i className="fas fa-history text-[9px] mx-0.5"></i> بجانب أي موظف لمعاينة آخر 6 شهور
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Schedule Builder Sub-Tabs */}
                    <div className="flex gap-2 mb-4 overflow-x-auto pb-2 print:hidden scrollbar-thin">
                        {[
                            { id: 'general', label: language === 'ar' ? 'الجدول العام (General Duty)' : 'General Duty', icon: 'fa-calendar-week' },
                            { id: 'extended', label: language === 'ar' ? 'جدول الورديات الممتدة (10h)' : 'Extended Shifts Schedule (10h)', icon: 'fa-sync-alt', isExtended: true },
                            { id: 'analytics', label: language === 'ar' ? 'تحليل التغطية والعجز' : 'Coverage Analytics', icon: 'fa-chart-area', isAnalytics: true },
                            { id: 'friday', label: language === 'ar' ? 'ورديات الجمعة (Friday)' : 'Friday Shifts', icon: 'fa-mosque' },
                            { id: 'holiday', label: language === 'ar' ? 'ورديات العيد (Holiday)' : 'Holiday Shifts', icon: 'fa-star' },
                            { id: 'ramadan', label: language === 'ar' ? 'جدول رمضان (Ramadan)' : 'Ramadan Schedule', icon: 'fa-moon', isSpecial: true }, 
                            { id: 'exceptions', label: language === 'ar' ? 'استثناءات الأيام (Exceptions)' : 'Day Exceptions', icon: 'fa-exclamation-circle' },
                            { id: 'doctor', label: language === 'ar' ? 'الأطباء أسبوعي (Doctors)' : 'Doctors Weekly', icon: 'fa-user-md' },
                            { id: 'doctor_friday', label: language === 'ar' ? 'جمعات الأطباء (Dr. Friday)' : 'Doctors Friday', icon: 'fa-stethoscope' }
                        ].map(tab => (
                            <button
                                key={tab.id}
                                onClick={() => setVisualSubTab(tab.id as any)}
                                className={`px-4 py-2.5 rounded-xl text-xs font-black whitespace-nowrap transition-all flex items-center gap-2 cursor-pointer ${
                                    (visualSubTab as string) === tab.id 
                                        ? 'bg-slate-900 text-white shadow-md shadow-slate-900/10 scale-[1.02]' 
                                        : 'bg-white text-slate-600 border border-slate-200/80 hover:bg-slate-100/70 hover:text-slate-800'
                                } ${tab.isSpecial ? 'border-amber-300 text-amber-900' : ''} ${(tab as any).isExtended && visualSubTab !== tab.id ? 'border-indigo-300 text-indigo-800' : ''} ${(tab as any).isAnalytics && visualSubTab !== tab.id ? 'border-emerald-300 text-emerald-800' : ''}`}
                            >
                                <i className={`fas ${tab.icon} ${tab.isSpecial ? 'text-amber-500' : (tab as any).isExtended && visualSubTab !== tab.id ? 'text-indigo-500' : (tab as any).isAnalytics && visualSubTab !== tab.id ? 'text-emerald-600' : (visualSubTab === tab.id ? 'text-indigo-400' : 'text-slate-400')}`}></i>
                                <span>{tab.label}</span>
                            </button>
                        ))}
                    </div>

                    {/* Cross-Schedule Overlap Banner (only shown if legacy template/data had overlap) */}
                    {crossScheduleConflicts.length > 0 && (
                        <div className="bg-rose-50 border border-rose-300 rounded-2xl p-3.5 mb-4 print:hidden space-y-2" dir={dir}>
                            <div className="flex items-center gap-2 text-xs font-black text-rose-900">
                                <i className="fas fa-exclamation-triangle text-rose-600"></i>
                                <span>
                                    {language === 'ar'
                                        ? `تنبيه تعارض: يوجد ${crossScheduleConflicts.length} موظف مكرر بين الجدول العام وجدول الورديات الممتدة (لا يمكن أن يكون الموظف في الجدولين معاً):`
                                        : `Overlap Warning: ${crossScheduleConflicts.length} staff member(s) are assigned to both General Duty and Extended Shifts:`}
                                </span>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {crossScheduleConflicts.map(c => (
                                    <div
                                        key={c.userId}
                                        className="bg-white border border-rose-200 rounded-xl px-2.5 py-1.5 text-[11px] flex items-center gap-2 shadow-2xs"
                                    >
                                        <span className="font-black text-slate-800">{c.name}</span>
                                        <span className="text-[10px] text-slate-500">
                                            ({c.generalSection} ↔ {c.extendedGroup})
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => removeUserFromExtendedSchedule(c.userId)}
                                            className="px-2 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-black text-[10px]"
                                        >
                                            {language === 'ar' ? 'إبقاء في العام' : 'Keep in General'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => removeUserFromGeneralSchedule(c.userId)}
                                            className="px-2 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-black text-[10px]"
                                        >
                                            {language === 'ar' ? 'إبقاء في الممتدة' : 'Keep in Extended'}
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Global Employee Leave / Unavailability Bar — Available Across ALL Schedules */}
                    <StaffUnavailabilityBar
                        unavailabilities={sharedUnavailabilities}
                        onChange={handleUpdateUnavailabilities}
                        isEditing={isEditingVisual}
                        allUsers={employees}
                        rangeStart={visualSubTab === 'ramadan' ? (ramadanStartDate || globalStartDate) : globalStartDate}
                        rangeEnd={visualSubTab === 'ramadan' ? (ramadanEndDate || globalEndDate) : globalEndDate}
                        publishMonth={publishMonth}
                    />

                    <div className="bg-white rounded-2xl shadow-xs border border-slate-200/80 p-5 min-h-[500px] print:shadow-none print:border-none print:p-0">
                        {isEditingVisual && visualSubTab !== 'general' && visualSubTab !== 'extended' && visualSubTab !== 'analytics' && visualSubTab !== 'exceptions' && visualSubTab !== 'ramadan' && (
                            <div className="mb-4 p-3 bg-slate-50 rounded-xl border border-dashed border-slate-300 flex items-center justify-between print:hidden">
                                <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">Column Manager</span>
                                <button 
                                    onClick={() => handleAddColumn(visualSubTab as any)}
                                    className="bg-white border border-slate-300 text-slate-600 hover:text-blue-600 hover:border-blue-300 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 transition-all"
                                >
                                    <i className="fas fa-plus-circle"></i> Add Column
                                </button>
                            </div>
                        )}
                        
                        {visualSubTab === 'general' && (
                            <GeneralScheduleView 
                                data={generalData} commonDuties={commonDuties} isEditing={isEditingVisual}
                                publishMonth={publishMonth} globalStartDate={globalStartDate} globalEndDate={globalEndDate}
                                setGlobalStartDate={handleGlobalStartDateChange} setGlobalEndDate={handleGlobalEndDateChange}
                                scheduleNote={scheduleNote} setScheduleNote={setScheduleNote}
                                onOpenStaffHistory={handleOpenStaffHistory}
                                extendedAssignedMap={extendedAssignedMap}
                                extendedAssignedNames={extendedAssignedNames}
                                onMoveFromExtendedToGeneral={handleMoveFromExtendedToGeneral}
                                onUpdateColumn={(i, d) => { const n = [...generalData]; n[i] = d; setGeneralData(n); }}
                                onUpdateDuty={(i, d) => { const n = [...commonDuties]; n[i] = d; setCommonDuties(n); }}
                                onAddColumn={() => setGeneralData([...generalData, { id: Date.now().toString(), title: 'New', defaultTime: '', colorClass: 'bg-blue-100 text-blue-900', staff: [] }])}
                                onRemoveColumn={(i) => setGeneralData(generalData.filter((_, idx) => idx !== i))}
                                onReorderColumns={(from, to) => { const n = [...generalData]; const [rem] = n.splice(from, 1); n.splice(to, 0, rem); setGeneralData(n); }}
                                onAddDuty={() => setCommonDuties([...commonDuties, { section: 'New Duty', time: '', staff: [] }])}
                                onRemoveDuty={(i) => setCommonDuties(commonDuties.filter((_, idx) => idx !== i))}
                                locations={allLocations} allUsers={employees} searchTerm={searchTerm}
                                unavailabilities={sharedUnavailabilities}
                            />
                        )}

                        {visualSubTab === 'extended' && (
                            <ExtendedRotationScheduleView
                                config={extendedSchedule}
                                onChange={setExtendedSchedule}
                                isEditing={isEditingVisual}
                                allUsers={employees}
                                globalStartDate={globalStartDate}
                                globalEndDate={globalEndDate}
                                publishMonth={publishMonth}
                                searchTerm={searchTerm}
                                generalColumns={generalData}
                                commonDuties={commonDuties}
                                locations={allLocations}
                                generalAssignedMap={generalAssignedMap}
                                onMoveFromGeneralToExtended={handleMoveFromGeneralToExtended}
                                onOpenStaffHistory={handleOpenStaffHistory}
                                fridayData={fridayData}
                                fridayColumns={fridayColumns}
                                ramadanFridayData={ramadanFridayData}
                                ramadanFridayColumns={ramadanFridayColumns}
                                ramadanStartDate={ramadanStartDate}
                                ramadanEndDate={ramadanEndDate}
                            />
                        )}

                        {visualSubTab === 'analytics' && (
                            <CoverageAnalyticsView
                                publishMonth={publishMonth}
                                globalStartDate={globalStartDate}
                                globalEndDate={globalEndDate}
                                generalData={generalData}
                                commonDuties={commonDuties}
                                extendedSchedule={extendedSchedule}
                                fridayData={fridayData}
                                fridayColumns={fridayColumns}
                                holidayData={holidayData}
                                holidayColumns={holidayColumns}
                                ramadanData={ramadanData}
                                ramadanCommonDuties={ramadanCommonDuties}
                                ramadanFridayData={ramadanFridayData}
                                ramadanFridayColumns={ramadanFridayColumns}
                                ramadanStartDate={ramadanStartDate}
                                ramadanEndDate={ramadanEndDate}
                                exceptions={exceptions}
                                doctorData={doctorData}
                                doctorColumns={doctorColumns}
                                doctorFridayData={doctorFridayData}
                                doctorFridayColumns={doctorFridayColumns}
                                allUsers={employees}
                                onApplyRebalance={handleApplyRebalance}
                                onApplyDaySolution={handleApplyDaySolution}
                                canUndoRebalance={Boolean(rebalanceUndoSnapshot)}
                                onUndoRebalance={handleUndoRebalance}
                                lastRebalanceSummary={lastRebalanceSummary}
                                initialAnalysisPeriod={analyticsFocus.period}
                                initialScope={analyticsFocus.scope}
                                initialFocusDate={analyticsFocus.date}
                                focusTrigger={analyticsFocus.trigger}
                                onOpenRamadanTab={() => setVisualSubTab('ramadan')}
                                onOpenExceptionsTab={() => setVisualSubTab('exceptions')}
                            />
                        )}
                        
                        {visualSubTab === 'ramadan' && (
                            <RamadanScheduleView
                                ramadanData={ramadanData}
                                setRamadanData={setRamadanData}
                                ramadanCommonDuties={ramadanCommonDuties}
                                setRamadanCommonDuties={setRamadanCommonDuties}
                                
                                ramadanFridayData={ramadanFridayData}
                                setRamadanFridayData={setRamadanFridayData}
                                ramadanFridayColumns={ramadanFridayColumns}
                                setRamadanFridayColumns={setRamadanFridayColumns}

                                ramadanStartDate={ramadanStartDate}
                                setRamadanStartDate={setRamadanStartDate}
                                ramadanEndDate={ramadanEndDate}
                                setRamadanEndDate={setRamadanEndDate}
                                
                                scheduleNote={ramadanScheduleNote}
                                setScheduleNote={setRamadanScheduleNote}

                                isEditing={isEditingVisual}
                                allUsers={employees}
                                locations={allLocations}
                                savedTemplates={savedTemplates}
                                unavailabilities={sharedUnavailabilities}
                                onOpenAnalytics={() => openAnalyticsWithFocus('ramadan', 'month')}
                            />
                        )}

                        {visualSubTab === 'friday' && (
                            <FridayScheduleView 
                                data={fridayData} isEditing={isEditingVisual} allUsers={employees} publishMonth={publishMonth}
                                onOpenStaffHistory={handleOpenStaffHistory}
                                onUpdateRow={(i, d) => { const n = [...fridayData]; n[i] = d; setFridayData(n); }}
                                onAddRow={() => setFridayData([...fridayData, { id: Date.now().toString(), date: '' }])}
                                onRemoveRow={(i) => setFridayData(fridayData.filter((_, idx) => idx !== i))}
                                columns={fridayColumns}
                                onUpdateColumn={(idx, col) => handleUpdateColumn('friday', idx, col)}
                                onRemoveColumn={(id) => handleRemoveColumn('friday', id)}
                                searchTerm={searchTerm}
                                unavailabilities={sharedUnavailabilities}
                            />
                        )}
                        {visualSubTab === 'holiday' && (
                            <HolidayScheduleView 
                                data={holidayData} isEditing={isEditingVisual} allUsers={employees} publishMonth={publishMonth}
                                onUpdateRow={(i, d) => { const n = [...holidayData]; n[i] = d; setHolidayData(n); }}
                                onAddRow={() => setHolidayData([...holidayData, { id: Date.now().toString(), occasion: '' }])}
                                onRemoveRow={(i) => setHolidayData(holidayData.filter((_, idx) => idx !== i))}
                                columns={holidayColumns}
                                onUpdateColumn={(idx, col) => handleUpdateColumn('holiday', idx, col)}
                                onRemoveColumn={(id) => handleRemoveColumn('holiday', id)}
                                searchTerm={searchTerm}
                                scheduleNote={holidayScheduleNote} 
                                setScheduleNote={setHolidayScheduleNote}
                                unavailabilities={sharedUnavailabilities}
                            />
                        )}
                        {visualSubTab === 'exceptions' && (
                            <ExceptionScheduleView 
                                exceptions={exceptions}
                                setExceptions={setExceptions}
                                isEditing={isEditingVisual}
                                allUsers={employees}
                                locations={allLocations}
                                savedTemplates={savedTemplates}
                                unavailabilities={sharedUnavailabilities}
                                onOpenAnalytics={(focusDate) => openAnalyticsWithFocus('exceptions', focusDate ? 'day' : 'month', focusDate)}
                            />
                        )}
                        {visualSubTab === 'doctor' && (
                            <DoctorScheduleView 
                                data={doctorData} 
                                isEditing={isEditingVisual} 
                                allUsers={employees} 
                                publishMonth={publishMonth}
                                onOpenStaffHistory={handleOpenStaffHistory}
                                onUpdateRow={(i, d) => { const n = [...doctorData]; n[i] = d; setDoctorData(n); }}
                                onAddRow={() => setDoctorData([...doctorData, { id: Date.now().toString(), dateRange: '' }])}
                                onRemoveRow={(i) => setDoctorData(doctorData.filter((_, idx) => idx !== i))}
                                columns={doctorColumns}
                                onUpdateColumn={(idx, col) => handleUpdateColumn('doctor', idx, col)}
                                onRemoveColumn={(id) => handleRemoveColumn('doctor', id)}
                                onAddColumn={() => handleAddColumn('doctor')}
                                searchTerm={searchTerm}
                                scheduleNote={doctorScheduleNote}
                                setScheduleNote={setDoctorScheduleNote}
                                globalStartDate={globalStartDate}
                                globalEndDate={globalEndDate}
                                unavailabilities={sharedUnavailabilities}
                            />
                        )}
                        {visualSubTab === 'doctor_friday' && (
                            <DoctorFridayScheduleView 
                                data={doctorFridayData} isEditing={isEditingVisual} allUsers={employees} publishMonth={publishMonth}
                                onUpdateRow={(i, d) => { const n = [...doctorFridayData]; n[i] = d; setDoctorFridayData(n); }}
                                onAddRow={() => setDoctorFridayData([...doctorFridayData, { id: Date.now().toString(), date: '' }])}
                                onRemoveRow={(i) => setDoctorFridayData(doctorFridayData.filter((_, idx) => idx !== i))}
                                columns={doctorFridayColumns}
                                onUpdateColumn={(idx, col) => handleUpdateColumn('doctor_friday', idx, col)}
                                onRemoveColumn={(id) => handleRemoveColumn('doctor_friday', id)}
                                searchTerm={searchTerm}
                                unavailabilities={sharedUnavailabilities}
                            />
                        )}
                    </div>
                </div>

                {/* Saved Templates Modal */}
                <Modal 
                    isOpen={isTemplatesOpen} 
                    onClose={() => setIsTemplatesOpen(false)} 
                    title={t('sb.btn.saved') || 'الجداول المحفوظة'}
                    maxWidth="max-w-2xl"
                >
                    {(() => {
                        const isAr = dir === 'rtl';
                        const hasRamadan = (tpl: SavedTemplate) =>
                            Boolean((tpl.ramadanData || []).some(c => (c.staff || []).length > 0) || (tpl.ramadanFridayData || []).length > 0);
                        const hasExtended = (tpl: SavedTemplate) =>
                            Boolean(tpl.extendedSchedule?.enabled || (tpl.extendedSchedule?.entries || []).length > 0 || (tpl.extendedSchedule?.groups || []).some(g => (g.staffIds || []).length > 0));
                        const hasDoctor = (tpl: SavedTemplate) =>
                            Boolean((tpl.doctorData || []).length > 0 || (tpl.doctorFridayData || []).length > 0);
                        const hasHoliday = (tpl: SavedTemplate) =>
                            Boolean((tpl.holidayData || []).length > 0 || (tpl.exceptions || []).length > 0);
                        const getStaffCount = (tpl: SavedTemplate) => {
                            const names = new Set<string>();
                            (tpl.generalData || []).forEach(c => (c.staff || []).forEach(s => s?.name && names.add(s.name.trim().toLowerCase())));
                            (tpl.commonDuties || []).forEach(d => (d.staff || []).forEach(s => s?.name && names.add(s.name.trim().toLowerCase())));
                            (tpl.extendedSchedule?.entries || []).forEach(e => e?.name && names.add(e.name.trim().toLowerCase()));
                            return names.size;
                        };
                        const getCreatedMs = (tpl: SavedTemplate) => {
                            const c = tpl.createdAt;
                            if (!c) return 0;
                            if (typeof c === 'number') return c;
                            if (typeof c === 'string') return Date.parse(c) || 0;
                            if (typeof c.toMillis === 'function') return c.toMillis();
                            if (typeof c.seconds === 'number') return c.seconds * 1000;
                            return 0;
                        };

                        const availableMonths = Array.from(
                            new Set(savedTemplates.map(tpl => tpl.targetMonth).filter((m): m is string => Boolean(m)))
                        ).sort().reverse();

                        const q = templateSearch.trim().toLowerCase();
                        const filteredTemplates = savedTemplates
                            .filter(tpl => {
                                if (templateMonthFilter !== 'all' && tpl.targetMonth !== templateMonthFilter) return false;
                                if (templateTypeFilter === 'active' && activeTemplateId !== tpl.id) return false;
                                if (templateTypeFilter === 'ramadan' && !hasRamadan(tpl)) return false;
                                if (templateTypeFilter === 'extended' && !hasExtended(tpl)) return false;
                                if (templateTypeFilter === 'doctor' && !hasDoctor(tpl)) return false;
                                if (templateTypeFilter === 'holiday' && !hasHoliday(tpl)) return false;
                                if (templateTypeFilter === 'general' && !((tpl.generalData || []).length > 0)) return false;
                                if (!q) return true;
                                return (
                                    (tpl.name && String(tpl.name).toLowerCase().includes(q)) ||
                                    (tpl.targetMonth && String(tpl.targetMonth).toLowerCase().includes(q)) ||
                                    (tpl.scheduleNote && String(tpl.scheduleNote).toLowerCase().includes(q))
                                );
                            })
                            .sort((a, b) => {
                                if (templateSort === 'name') return String(a.name || '').localeCompare(String(b.name || ''), 'ar');
                                if (templateSort === 'month') return String(b.targetMonth || '').localeCompare(String(a.targetMonth || ''));
                                if (templateSort === 'oldest') return getCreatedMs(a) - getCreatedMs(b);
                                return getCreatedMs(b) - getCreatedMs(a);
                            });

                        const filterChips: { id: typeof templateTypeFilter; label: string; count: number; icon: string }[] = [
                            { id: 'all', label: isAr ? 'الكل' : 'All', count: savedTemplates.length, icon: 'fa-layer-group' },
                            { id: 'general', label: isAr ? 'عام' : 'General', count: savedTemplates.filter(x => (x.generalData || []).length > 0).length, icon: 'fa-table' },
                            { id: 'extended', label: isAr ? 'ممتدة' : 'Extended', count: savedTemplates.filter(hasExtended).length, icon: 'fa-clock' },
                            { id: 'ramadan', label: isAr ? 'رمضان' : 'Ramadan', count: savedTemplates.filter(hasRamadan).length, icon: 'fa-moon' },
                            { id: 'doctor', label: isAr ? 'أطباء' : 'Doctors', count: savedTemplates.filter(hasDoctor).length, icon: 'fa-user-md' },
                            { id: 'holiday', label: isAr ? 'إجازات/استثناء' : 'Holidays', count: savedTemplates.filter(hasHoliday).length, icon: 'fa-calendar-star' },
                        ];

                        const hasActiveFilter = templateSearch.trim() !== '' || templateTypeFilter !== 'all' || templateMonthFilter !== 'all';

                        return (
                            <div className="space-y-3.5">
                                {/* Search + Month + Sort Controls */}
                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                    <div className="relative sm:col-span-6">
                                        <i className={`fas fa-search absolute ${isAr ? 'right-3' : 'left-3'} top-2.5 text-slate-400 text-xs`}></i>
                                        <input 
                                            className={`w-full bg-slate-50 border border-slate-200 rounded-xl py-2 text-xs font-bold outline-none focus:ring-2 focus:ring-indigo-100 ${isAr ? 'pr-8 pl-7' : 'pl-8 pr-7'}`} 
                                            placeholder={isAr ? 'بحث بالاسم أو الشهر أو الملاحظة...' : 'Search by name, month, or note...'} 
                                            value={templateSearch} 
                                            onChange={e => setTemplateSearch(e.target.value)} 
                                        />
                                        {templateSearch && (
                                            <button
                                                type="button"
                                                onClick={() => setTemplateSearch('')}
                                                className={`absolute ${isAr ? 'left-2.5' : 'right-2.5'} top-2 text-slate-400 hover:text-slate-700 text-xs cursor-pointer`}
                                                aria-label="Clear search"
                                            >
                                                <i className="fas fa-times"></i>
                                            </button>
                                        )}
                                    </div>
                                    <select
                                        value={templateMonthFilter}
                                        onChange={e => setTemplateMonthFilter(e.target.value)}
                                        className="sm:col-span-3 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-100 cursor-pointer"
                                    >
                                        <option value="all">{isAr ? 'كل الشهور' : 'All Months'}</option>
                                        {availableMonths.map(m => (
                                            <option key={m} value={m}>{m}</option>
                                        ))}
                                    </select>
                                    <select
                                        value={templateSort}
                                        onChange={e => setTemplateSort(e.target.value as any)}
                                        className="sm:col-span-3 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-100 cursor-pointer"
                                    >
                                        <option value="newest">{isAr ? 'الأحدث أولاً' : 'Newest'}</option>
                                        <option value="oldest">{isAr ? 'الأقدم أولاً' : 'Oldest'}</option>
                                        <option value="name">{isAr ? 'الاسم (أ-ي)' : 'Name (A-Z)'}</option>
                                        <option value="month">{isAr ? 'الشهر' : 'By Month'}</option>
                                    </select>
                                </div>

                                {/* Type Filter Chips */}
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap gap-1.5">
                                        {filterChips.map(chip => {
                                            const active = templateTypeFilter === chip.id;
                                            return (
                                                <button
                                                    key={chip.id}
                                                    type="button"
                                                    onClick={() => setTemplateTypeFilter(chip.id)}
                                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                                                        active
                                                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                                    }`}
                                                >
                                                    <i className={`fas ${chip.icon} text-[10px]`}></i>
                                                    <span>{chip.label}</span>
                                                    <span className={`px-1.5 py-0.2 rounded font-mono text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'}`}>
                                                        {chip.count}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                    {hasActiveFilter && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setTemplateSearch('');
                                                setTemplateTypeFilter('all');
                                                setTemplateMonthFilter('all');
                                            }}
                                            className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                                        >
                                            {isAr ? 'مسح الفلاتر' : 'Reset'}
                                        </button>
                                    )}
                                </div>

                                {/* Results List */}
                                {savedTemplates.length === 0 ? (
                                    <div className="text-center py-8 text-slate-400">
                                        <i className="fas fa-folder-open text-3xl mb-2 text-slate-300 block"></i>
                                        <p className="text-xs">{t('sb.empty') || 'لا توجد جداول محفوظة'}</p>
                                    </div>
                                ) : filteredTemplates.length === 0 ? (
                                    <div className="text-center py-8 text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                                        <i className="fas fa-filter text-2xl mb-2 text-slate-300 block"></i>
                                        <p className="text-xs font-bold">{isAr ? 'لا توجد قوالب مطابقة للفلتر الحالي' : 'No templates match your filters'}</p>
                                    </div>
                                ) : (
                                    <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-1">
                                        {filteredTemplates.map(tpl => {
                                            const staffCount = getStaffCount(tpl);
                                            const createdMs = getCreatedMs(tpl);
                                            return (
                                                <div 
                                                    key={tpl.id} 
                                                    className={`p-3.5 rounded-xl border transition-all flex items-center justify-between gap-2 group ${
                                                        activeTemplateId === tpl.id 
                                                            ? 'bg-indigo-50 border-indigo-300 text-indigo-900 shadow-sm' 
                                                            : 'bg-slate-50 border-slate-200 hover:bg-indigo-50/40 hover:border-indigo-200'
                                                    }`}
                                                >
                                                    <div 
                                                        onClick={() => {
                                                            handleLoadTemplate(tpl);
                                                            setIsTemplatesOpen(false);
                                                        }} 
                                                        className="cursor-pointer flex-1 min-w-0 space-y-1.5"
                                                    >
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <i className="fas fa-calendar-alt text-indigo-500 text-xs shrink-0"></i>
                                                            <h4 className="font-bold text-sm text-slate-800 truncate">{tpl.name}</h4>
                                                            {activeTemplateId === tpl.id && (
                                                                <span className="text-[10px] bg-indigo-600 text-white px-2 py-0.5 rounded-full font-bold">
                                                                    {isAr ? 'نشط الآن' : 'Active'}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                                                            {tpl.targetMonth && (
                                                                <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600 font-mono">
                                                                    {tpl.targetMonth}
                                                                </span>
                                                            )}
                                                            {staffCount > 0 && (
                                                                <span className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-700">
                                                                    <i className="fas fa-users me-1"></i>{staffCount}
                                                                </span>
                                                            )}
                                                            {hasExtended(tpl) && (
                                                                <span className="px-2 py-0.5 rounded bg-teal-50 border border-teal-200 text-teal-700">
                                                                    {isAr ? 'ممتدة' : 'Extended'}
                                                                </span>
                                                            )}
                                                            {hasRamadan(tpl) && (
                                                                <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-700">
                                                                    {isAr ? 'رمضان' : 'Ramadan'}
                                                                </span>
                                                            )}
                                                            {hasDoctor(tpl) && (
                                                                <span className="px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700">
                                                                    {isAr ? 'أطباء' : 'Doctors'}
                                                                </span>
                                                            )}
                                                            {hasHoliday(tpl) && (
                                                                <span className="px-2 py-0.5 rounded bg-purple-50 border border-purple-200 text-purple-700">
                                                                    {isAr ? 'إجازات' : 'Holidays'}
                                                                </span>
                                                            )}
                                                            {createdMs > 0 && (
                                                                <span className="text-slate-400 font-medium ms-auto font-mono">
                                                                    {new Date(createdMs).toLocaleDateString()}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <button 
                                                        onClick={(e) => handleDeleteTemplate(e, tpl.id)} 
                                                        className="text-slate-400 hover:text-red-500 p-2 transition-colors rounded-lg hover:bg-red-50 shrink-0 cursor-pointer"
                                                        title={isAr ? 'حذف الجدول' : 'Delete template'}
                                                    >
                                                        <i className="fas fa-trash-alt text-xs"></i>
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        );
                    })()}
                </Modal>
            </div>

            {/* Save Template Modal */}
            <Modal isOpen={isSaveModalOpen} onClose={() => setIsSaveModalOpen(false)} title={activeTemplateId ? t('sb.updateExisting') : (activePublishId ? 'Update Published Schedule' : t('sb.newTemplateName'))}>
                <div className="space-y-6">
                    <div>
                        <label className="text-xs font-bold text-slate-500 mb-2 block">{t('sb.newTemplateName')}</label>
                        <input className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-bold outline-none focus:ring-2 focus:ring-blue-100" value={newTemplateName} onChange={e => setNewTemplateName(e.target.value)} />
                    </div>

                    {activeTemplateId && (
                        <div className="p-4 bg-blue-50 rounded-xl border border-blue-100 space-y-4">
                            <button onClick={() => confirmSaveTemplate(false)} className="w-full bg-blue-600 text-white py-3 rounded-xl font-black shadow-lg hover:bg-blue-700 flex items-center justify-center gap-2">
                                <i className="fas fa-sync-alt"></i> {t('sb.updateExisting')}
                            </button>
                            <div className="relative text-center">
                                <span className="bg-blue-50 px-2 text-[10px] font-bold text-blue-400 relative z-10">أو</span>
                                <div className="absolute top-1/2 left-0 w-full h-px bg-blue-200"></div>
                            </div>
                            <button onClick={() => confirmSaveTemplate(true)} className="w-full bg-white border-2 border-blue-200 text-blue-600 py-3 rounded-xl font-bold hover:bg-white/50 flex items-center justify-center gap-2">
                                <i className="fas fa-copy"></i> {t('sb.saveAsNew')}
                            </button>
                        </div>
                    )}

                    {activePublishId && !activeTemplateId && (
                         <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-100 space-y-4">
                            <div className="text-xs text-emerald-800 mb-2 font-bold">
                                <i className="fas fa-info-circle mr-1"></i> You are editing a published schedule ({activePublishId}).
                            </div>
                            <button 
                                onClick={() => {
                                    setIsSaveModalOpen(false);
                                    handlePublishSchedule();
                                }} 
                                className="w-full bg-emerald-600 text-white py-3 rounded-xl font-black shadow-lg hover:bg-emerald-700 flex items-center justify-center gap-2"
                            >
                                <i className="fas fa-upload"></i> Update Published Schedule (Re-Publish)
                            </button>
                            <div className="relative text-center">
                                <span className="bg-emerald-50 px-2 text-[10px] font-bold text-emerald-400 relative z-10">OR</span>
                                <div className="absolute top-1/2 left-0 w-full h-px bg-emerald-200"></div>
                            </div>
                            <button onClick={() => confirmSaveTemplate(true)} className="w-full bg-white border-2 border-emerald-200 text-emerald-600 py-3 rounded-xl font-bold hover:bg-white/50 flex items-center justify-center gap-2">
                                <i className="fas fa-save"></i> Save as New Template
                            </button>
                        </div>
                    )}

                    {!activeTemplateId && !activePublishId && (
                        <button onClick={() => confirmSaveTemplate(false)} className="w-full bg-slate-900 text-white py-4 rounded-xl font-black shadow-lg hover:bg-black">
                            {t('save')}
                        </button>
                    )}
                </div>
            </Modal>

            {/* Confirmation Modal */}
            <Modal isOpen={confirmation.isOpen} onClose={() => setConfirmation({...confirmation, isOpen: false})} title={confirmation.title}>
                <div className="space-y-4">
                    <p className="text-slate-600 font-medium whitespace-pre-line">{confirmation.message}</p>
                    <div className="flex gap-3">
                        <button onClick={confirmation.onConfirm} className="flex-1 bg-emerald-500 text-white py-2 rounded-lg font-bold hover:bg-emerald-600">{t('confirm')}</button>
                        <button onClick={() => setConfirmation({...confirmation, isOpen: false})} className="flex-1 bg-slate-100 text-slate-600 py-2 rounded-lg font-bold hover:bg-slate-200">{t('cancel')}</button>
                    </div>
                </div>
            </Modal>

            {/* DELETE SCHEDULE MODAL */}
            <Modal isOpen={isDeleteModalOpen} onClose={() => setIsDeleteModalOpen(false)} title="Delete Published Schedule">
                <div className="space-y-4">
                    <div className="bg-red-50 text-red-800 p-3 rounded-lg border border-red-100 text-sm">
                        <i className="fas fa-exclamation-triangle mr-1"></i> Warning: This action is irreversible. It will delete all schedules associated with the selected month ID.
                    </div>
                    
                    {isFetchingMonths ? (
                        <p className="text-center py-4 text-slate-500">Scanning database...</p>
                    ) : availableMonthsToDelete.length === 0 ? (
                        <p className="text-center py-4 text-slate-400">No published schedules found.</p>
                    ) : (
                        <div className="max-h-[300px] overflow-y-auto space-y-2">
                            {availableMonthsToDelete.map(month => (
                                <div key={month} className="flex items-center justify-between p-3 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 group">
                                    <span className="font-bold text-slate-700">{month}</span>
                                    <button 
                                        onClick={() => handleDeleteMonth(month)}
                                        className="text-xs bg-red-100 text-red-600 px-3 py-1.5 rounded-lg font-bold hover:bg-red-200 transition-colors"
                                    >
                                        Delete
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                    
                    <button onClick={() => setIsDeleteModalOpen(false)} className="w-full bg-slate-100 text-slate-600 py-3 rounded-xl font-bold mt-2">
                        Close
                    </button>
                </div>
            </Modal>

            {/* QUICK ROTATION HISTORY POPOVER */}
            <QuickStaffRotationPopover
                user={quickHistoryUser}
                staffName={quickHistoryStaffName}
                isOpen={isQuickHistoryOpen}
                onClose={() => setIsQuickHistoryOpen(false)}
                onOpenFullHistory={handleOpenFullModalFromQuick}
                monthlyPublishes={monthlyPublishes}
                schedules={schedulesList}
                leaveRequests={leaveRequestsList}
                allUsers={allEmployees}
                locations={allLocations}
                referenceMonth={publishMonth}
                dir={dir as 'rtl' | 'ltr'}
                isDark={false}
            />

            {/* FULL 6-MONTH ROTATION HISTORY MODAL */}
            {selectedStaffForFullHistory && (
                <StaffSixMonthHistoryModal
                    user={selectedStaffForFullHistory}
                    isOpen={isFullHistoryModalOpen}
                    onClose={() => setIsFullHistoryModalOpen(false)}
                    monthlyPublishes={monthlyPublishes}
                    schedules={schedulesList}
                    leaveRequests={leaveRequestsList}
                    allUsers={allEmployees}
                    locations={allLocations}
                    initialReferenceMonth={publishMonth}
                    selectedDepartmentId={selectedDepartmentId}
                    dir={dir as 'rtl' | 'ltr'}
                    isDark={false}
                />
            )}

            <EmailRecipientsModal
                isOpen={isScheduleRecipientsModalOpen}
                onClose={() => setIsScheduleRecipientsModalOpen(false)}
                users={employees}
                selectedEmails={
                    customScheduleEmailRecipients === null
                        ? getUniqueDeliverableEmails(employees)
                        : customScheduleEmailRecipients
                }
                onChangeSelectedEmails={setCustomScheduleEmailRecipients}
                isAr={language === 'ar'}
                titleAr="اختيار موظفي إرسال الجدول بالإيميل"
                titleEn="Select Schedule Email Recipients"
            />

            <EmailRecipientsModal
                isOpen={isSendOnlyModalOpen}
                onClose={() => setIsSendOnlyModalOpen(false)}
                users={allEmployees.length > 0 ? allEmployees : employees}
                selectedEmails={sendOnlyEmails}
                onChangeSelectedEmails={setSendOnlyEmails}
                isAr={language === 'ar'}
                titleAr="إرسال مسودة الجدول بالإيميل (بدون نشر)"
                titleEn="Email Draft Schedule (Without Publishing)"
                confirmLabelAr="إرسال بدون نشر"
                confirmLabelEn="Send Without Publishing"
                onConfirm={handleSendDraftScheduleOnly}
                confirmLoading={isSendingDraftEmail}
            />

        </div>
    );
};

export default ScheduleBuilder;
