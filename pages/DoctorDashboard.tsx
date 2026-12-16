
import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { db, auth } from '../firebase';
import { Schedule, User, UserRole, SwapRequest, LeaveRequest, Location, Announcement, OpenShift, ActionLog, PeerRecognition, AttendanceLog, SavedTemplate } from '../types';
import Loading from '../components/Loading';
import Modal from '../components/Modal';
import Toast from '../components/Toast';
import { useLanguage } from '../contexts/LanguageContext';
import { useDepartment } from '../contexts/DepartmentContext';
import { useTheme } from '../contexts/ThemeContext';
import GeneralScheduleView from '../components/schedule/GeneralScheduleView';
import FridayScheduleView from '../components/schedule/FridayScheduleView';
import HolidayScheduleView from '../components/schedule/HolidayScheduleView';
import DoctorScheduleView from '../components/schedule/DoctorScheduleView';
import DoctorFridayScheduleView from '../components/schedule/DoctorFridayScheduleView';
import ExceptionScheduleView from '../components/schedule/ExceptionScheduleView';
import RamadanScheduleView from '../components/schedule/RamadanScheduleView';
import { StaffSixMonthHistoryModal } from '../components/schedule/StaffSixMonthHistoryModal';
import { detectShiftPeriod, unpackTimingIntervals, getSoftStaffColor } from '../components/schedule/scheduleColorUtils';

// @ts-ignore
import { collection, getDocs, addDoc, query, where, doc, getDoc, updateDoc, Timestamp, orderBy, limit, onSnapshot } from 'firebase/firestore';

interface SwapRequestWithUser extends SwapRequest {
  id: string;
  fromUser: { id: string, name: string };
}
interface LeaveRequestWithId extends LeaveRequest {
  id: string;
}
interface LocationData extends Location {
  id: string;
}

interface DisplaySwapItem extends SwapRequest {
  id: string;
  otherUserName: string;
  isOutgoing: boolean;
}

interface UnifiedHistoryItem {
  id: string;
  rawType: 'swap' | 'leave';
  displayType: string;
  date: string;
  details: string;
  status: string;
  createdAt: any;
  isOutgoing?: boolean; 
}

const convertTo24Hour = (timeStr: string): string | null => {
    if (!timeStr) return null;
    let s = timeStr.toLowerCase().trim();
    s = s.replace(/(\d+)\.(\d+)/, '$1:$2');
    if (s.match(/\b12\s*:?\s*0{0,2}\s*mn\b/) || s.includes('midnight') || s.includes('12mn')) return '24:00';
    if (s.match(/\b12\s*:?\s*0{0,2}\s*n\b/) || s.includes('noon')) return '12:00';
    let modifier = null;
    if (s.includes('pm') || s.includes('p.m') || s.includes('م') || s.includes('مساء')) modifier = 'pm';
    else if (s.includes('am') || s.includes('a.m') || s.includes('ص') || s.includes('صباح')) modifier = 'am';
    const cleanTime = s.replace(/[^\d:]/g, ''); 
    const parts = cleanTime.split(':');
    if (parts.length === 0 || parts[0] === '') return null;
    let h = parseInt(parts[0], 10);
    let m = parts[1] ? parseInt(parts[1], 10) : 0;
    if (modifier) {
        if (modifier === 'pm' && h < 12) h += 12;
        if (modifier === 'am' && h === 12) h = 0;
    }
    if (h === 24) return '24:00';
    if (h > 24) return null;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
};

const parseMultiShifts = (text: string) => {
    if (!text) return [];
    let cleanText = text.trim();
    const segments = cleanText.split(/[\/,]|\s+and\s+|&|\s+(?=\d{1,2}(?::\d{2})?\s*(?:am|pm|mn|noon))/i);
    const shifts: { start: string, end: string }[] = [];
    segments.forEach(seg => {
        const trimmed = seg.trim();
        if(!trimmed) return;
        if (trimmed.toLowerCase().includes('starting')) return;

        const rangeParts = trimmed.replace(/[()]/g, '').split(/\s*(?:[-–—]|\bto\b)\s*/i);
        if (rangeParts.length >= 2) {
            const startStr = rangeParts[0].trim();
            const endStr = rangeParts[rangeParts.length - 1].trim(); 
            const s = convertTo24Hour(startStr);
            const e = convertTo24Hour(endStr);
            if (s && e) {
                shifts.push({ start: s, end: e });
            }
        }
    });
    return shifts;
};

const SHIFT_DESCRIPTIONS: Record<string, string> = {
    'Straight Morning': '9am-5pm\nXRAYS + USG',
    'Straight Evening': '5pm-1am\nXRAYS + USG',
    'Night Shift': '(SAT-THUR) (1am-9am)\n(FRIDAY 9pm-9am)',
    'Broken 1 (CT/MRI)': '9am-1pm & 5pm-9pm',
    'Broken 2 (Xray)': '9am-1pm & 5pm-9pm',
    'Broken 1': '9am-1pm & 5pm-9pm',
    'Broken 2': '9am-1pm & 5pm-9pm'
};

const formatTime12 = (time24: string) => {
  if (!time24) return '';
  if (time24 === '00:00' || time24 === '24:00') return '12:00 AM'; 
  try {
    const [hStr, mStr] = time24.split(':');
    let h = parseInt(hStr);
    const m = mStr || '00';
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12;
    h = h ? h : 12;
    return `${h}:${m} ${ampm}`;
  } catch (e) {
    return time24;
  }
};

const formatTime12Ar = (time24: string) => {
  if (!time24) return '';
  if (time24 === '00:00' || time24 === '24:00') return '12:00 ص';
  try {
    const [hStr, mStr] = time24.split(':');
    let h = parseInt(hStr, 10);
    const m = mStr ? `:${mStr.padStart(2, '0')}` : ':00';
    const ampm = h >= 12 ? 'م' : 'ص';
    h = h % 12;
    h = h ? h : 12;
    return `${h}${m} ${ampm}`;
  } catch (e) {
    return time24;
  }
};

export interface AnalyzedInterval {
  start: string;
  end: string;
  start12: string;
  end12: string;
  start12Ar: string;
  end12Ar: string;
  formattedAr: string;
  formattedEn: string;
  periodLabelAr: string;
  periodLabelEn: string;
  icon: string;
  periodType: 'morning' | 'evening' | 'night';
}

export interface AnalyzedDoctorSchedule {
  isSplit: boolean;
  shiftType: 'morning' | 'evening' | 'night' | 'split' | 'friday';
  periodBadge: {
    labelAr: string;
    labelEn: string;
    icon: string;
    bg: string;
    accent: string;
  };
  displayShifts: { start: string; end: string }[];
  intervals: AnalyzedInterval[];
  customNote: string;
  detailedDesc: string;
  isPP: boolean;
}

export const analyzeDoctorSchedule = (sch: Schedule): AnalyzedDoctorSchedule => {
  const isPP = !!((sch.staffName && ppRegex.test(sch.staffName)) || (sch.note && ppRegex.test(sch.note)));
  const detailedDesc = sch.note && SHIFT_DESCRIPTIONS[sch.note] ? SHIFT_DESCRIPTIONS[sch.note] : '';
  
  let customNote = '';
  if (sch.note && !SHIFT_DESCRIPTIONS[sch.note]) {
    const parts = sch.note.split(' - ');
    if (parts.length > 1) { 
      customNote = parts.slice(1).join(' - '); 
    } else if (sch.note !== sch.locationId) { 
      customNote = sch.note; 
    }
  }

  // 1. Resolve shifts array
  let displayShifts: { start: string; end: string }[] = sch.shifts ? [...sch.shifts] : [];
  if (!displayShifts || displayShifts.length === 0 || (displayShifts.length === 1 && displayShifts[0].start === '08:00' && displayShifts[0].end === '16:00' && sch.note && sch.note.match(/\d/))) {
    const extracted = parseMultiShifts(sch.note || '');
    if (extracted.length > 0) displayShifts = extracted;
  }

  // 2. Check for Split / Broken
  const noteUpper = (sch.note || '').toUpperCase();
  const locUpper = (sch.locationId || '').toUpperCase();
  const customUpper = customNote.toUpperCase();
  const shiftTypeStr = ((sch as any).shiftType || '').toLowerCase();

  const isBrokenText = 
    noteUpper.includes('BROKEN') || 
    locUpper.includes('BROKEN') || 
    customUpper.includes('BROKEN') ||
    noteUpper.includes('مقسم') || 
    locUpper.includes('مقسم') || 
    noteUpper.includes('فترتين') || 
    noteUpper.includes('مجزء') ||
    shiftTypeStr === 'broken' || 
    shiftTypeStr === 'high_broken' ||
    displayShifts.length > 1;

  const isFriday = locUpper.includes('FRIDAY') || noteUpper.includes('FRIDAY') || locUpper.includes('جمعة') || noteUpper.includes('جمعة');

  let isSplit = isBrokenText;
  
  // If explicitly broken but only 1 or 0 shifts given in array, assign standard broken slots (9am-1pm & 5pm-9pm)
  if (isSplit && displayShifts.length < 2) {
    if (detailedDesc && detailedDesc.includes('&')) {
      const parsedDesc = parseMultiShifts(detailedDesc);
      if (parsedDesc.length >= 2) {
        displayShifts = parsedDesc;
      } else {
        displayShifts = [{ start: '09:00', end: '13:00' }, { start: '17:00', end: '21:00' }];
      }
    } else {
      displayShifts = [{ start: '09:00', end: '13:00' }, { start: '17:00', end: '21:00' }];
    }
  }

  // 3. Build interval metadata
  const intervals: AnalyzedInterval[] = displayShifts.map((s, idx) => {
    const sH = parseInt((s.start || '09:00').split(':')[0], 10);
    const isNight = sH >= 20 || sH < 6;
    const isEve = !isNight && sH >= 12;
    const periodType: 'morning' | 'evening' | 'night' = isNight ? 'night' : isEve ? 'evening' : 'morning';

    const s12 = formatTime12(s.start);
    const e12 = formatTime12(s.end);
    const s12Ar = formatTime12Ar(s.start);
    const e12Ar = formatTime12Ar(s.end);

    const periodLabelAr = idx === 0 
      ? (periodType === 'morning' ? 'الفترة الأولى (صباحي)' : periodType === 'evening' ? 'الفترة الأولى (مسائي)' : 'الفترة الأولى (ليلي)')
      : (periodType === 'evening' ? 'الفترة الثانية (مسائي)' : periodType === 'night' ? 'الفترة الثانية (ليلي)' : 'الفترة الثانية (صباحي)');

    const periodLabelEn = idx === 0 
      ? (periodType === 'morning' ? 'Period 1 (Morning)' : periodType === 'evening' ? 'Period 1 (Evening)' : 'Period 1 (Night)')
      : (periodType === 'evening' ? 'Period 2 (Evening)' : periodType === 'night' ? 'Period 2 (Night)' : 'Period 2 (Morning)');

    const icon = periodType === 'morning' ? 'fa-sun text-amber-500' : periodType === 'evening' ? 'fa-cloud-sun text-orange-500' : 'fa-moon text-indigo-500';

    return {
      start: s.start,
      end: s.end,
      start12: s12,
      end12: e12,
      start12Ar: s12Ar,
      end12Ar: e12Ar,
      formattedAr: `من ${s12Ar} إلى ${e12Ar}`,
      formattedEn: `From ${s12} to ${e12}`,
      periodLabelAr,
      periodLabelEn,
      icon,
      periodType
    };
  });

  // 4. Overall classification and styling badge
  let shiftType: 'morning' | 'evening' | 'night' | 'split' | 'friday' = 'morning';
  let periodBadge = {
    labelAr: 'مناوبة صباحية',
    labelEn: 'Morning Shift',
    icon: 'fa-sun',
    bg: 'bg-amber-100 text-amber-800 border-amber-200',
    accent: 'bg-amber-500'
  };

  if (isSplit) {
    shiftType = 'split';
    periodBadge = {
      labelAr: 'دوام مقسم / فترتين',
      labelEn: 'Split Shift',
      icon: 'fa-layer-group',
      bg: 'bg-purple-100 text-purple-800 border-purple-200',
      accent: 'bg-purple-600'
    };
  } else if (isFriday) {
    shiftType = 'friday';
    periodBadge = {
      labelAr: 'مناوبة الجمعة',
      labelEn: 'Friday Duty',
      icon: 'fa-mosque',
      bg: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      accent: 'bg-emerald-600'
    };
  } else {
    const firstH = displayShifts.length > 0 ? parseInt(displayShifts[0].start.split(':')[0], 10) : 9;
    const isNight = firstH >= 20 || firstH < 6 || noteUpper.includes('NIGHT') || noteUpper.includes('ليلي') || noteUpper.includes('سهر');
    const isEve = !isNight && (firstH >= 12 || noteUpper.includes('EVENING') || noteUpper.includes('مسائي') || noteUpper.includes('مساء'));

    if (isNight) {
      shiftType = 'night';
      periodBadge = {
        labelAr: 'مناوبة ليلية',
        labelEn: 'Night Shift',
        icon: 'fa-moon',
        bg: 'bg-indigo-100 text-indigo-800 border-indigo-200',
        accent: 'bg-indigo-600'
      };
    } else if (isEve) {
      shiftType = 'evening';
      periodBadge = {
        labelAr: 'مناوبة مسائية',
        labelEn: 'Evening Shift',
        icon: 'fa-cloud-sun',
        bg: 'bg-orange-100 text-orange-800 border-orange-200',
        accent: 'bg-orange-500'
      };
    } else {
      shiftType = 'morning';
      periodBadge = {
        labelAr: 'مناوبة صباحية',
        labelEn: 'Morning Shift',
        icon: 'fa-sun',
        bg: 'bg-amber-100 text-amber-800 border-amber-200',
        accent: 'bg-amber-500'
      };
    }
  }

  return {
    isSplit,
    shiftType,
    periodBadge,
    displayShifts,
    intervals,
    customNote,
    detailedDesc,
    isPP
  };
};

const padTime = (time: string) => {
  if (!time) return '00:00';
  const [h, m] = time.split(':');
  return `${h.padStart(2, '0')}:${m.padStart(2, '0')}`;
};

const getLocalDateStr = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const PersonalNotepad: React.FC = () => {
    const [note, setNote] = useState('');
    useEffect(() => {
        const saved = localStorage.getItem('dr_personal_note');
        if (saved) setNote(saved);
    }, []);
    const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        const val = e.target.value;
        setNote(val);
        localStorage.setItem('dr_personal_note', val);
    };
    return (
        <div className="bg-yellow-50 rounded-2xl p-4 shadow-inner border border-yellow-200 relative group h-full transition-all animate-fade-in-down">
            <div className="flex justify-between items-center mb-2">
                <h4 className="font-bold text-yellow-800 text-sm flex items-center gap-2"><i className="fas fa-sticky-note"></i> Personal Notes</h4>
                <div className="w-2 h-2 bg-yellow-400 rounded-full animate-pulse"></div>
            </div>
            <textarea className="w-full bg-transparent border-none resize-none text-sm text-slate-700 focus:ring-0 min-h-[100px] font-medium leading-relaxed placeholder-yellow-300/50" placeholder="Write private reminders here... (Auto-saved)" value={note} onChange={handleChange} />
        </div>
    );
};

// Expanded Regex
const ppRegex = /(?:\(|\[|\{)\s*pp\s*(?:\)|\]|\})|(?:\bPP\b)/i;

// Helper to strictly identify doctors
const isUserDoctor = (u: User): boolean => {
  if (!u) return false;
  if (u.role?.toLowerCase() === 'doctor' || (u.role as any) === UserRole.DOCTOR) return true;
  if (u.jobCategory === 'doctor') return true;
  const name = (u.name || '').trim().toLowerCase();
  if (/^(د\.|د\/|دكتور|dr\.|dr\s+|doctor\s+)/i.test(name)) return true;
  if (name.includes('استشاري') || name.includes('أخصائي') || name.includes('طبيب')) return true;
  return false;
};

// Helper to format doctor display name cleanly without duplicate 'د. د.'
const formatDoctorDisplayName = (nameOrEmail: string) => {
  const clean = (nameOrEmail || '').trim();
  if (!clean) return '';
  if (/^(د\.|د\/|دكتور|dr\.|dr\s+|doctor\s+)/i.test(clean)) {
    return clean;
  }
  return `${clean}`;
};

const DoctorDashboard: React.FC = () => {
  const { t, dir } = useLanguage();
  const { selectedDepartmentId, departments } = useDepartment();
  const { isDark } = useTheme();
  
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));

  const [users, setUsers] = useState<User[]>([]);
  const [locations, setLocations] = useState<LocationData[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);

  const [activeTab, setActiveTab] = useState('schedule');

  const [incomingSwaps, setIncomingSwaps] = useState<SwapRequestWithUser[]>([]);
  const [sentHistory, setSentHistory] = useState<DisplaySwapItem[]>([]);
  const [receivedHistory, setReceivedHistory] = useState<DisplaySwapItem[]>([]);
  const [leaveHistory, setLeaveHistory] = useState<LeaveRequestWithId[]>([]);

  const [histFilterType, setHistFilterType] = useState<'all' | 'swap' | 'leave'>('all');
  const [histFilterStatus, setHistFilterStatus] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [histFilterMonth, setHistFilterMonth] = useState('');

  const [toast, setToast] = useState<{msg: string, type: 'success' | 'info' | 'error', duration?: number} | null>(null);
  const isFirstLoad = useRef(true);

  const [targetUser, setTargetUser] = useState('');
  const [swapType, setSwapType] = useState('day');
  const [swapDate, setSwapDate] = useState('');
  const [swapEndDate, setSwapEndDate] = useState('');
  const [swapDetails, setSwapDetails] = useState('');

  const [leaveStart, setLeaveStart] = useState('');
  const [leaveEnd, setLeaveEnd] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveType, setLeaveType] = useState('Annual');
  const [leaveDuration, setLeaveDuration] = useState('');
  const [relieverIds, setRelieverIds] = useState<string[]>([]);
  const [selectedManagerId, setSelectedManagerId] = useState('');
  const [selectedSupervisorId, setSelectedSupervisorId] = useState('');
  const [dateHired, setDateHired] = useState('');
  const [dueDateForLeave, setDueDateForLeave] = useState('');
  const [currentUserData, setCurrentUserData] = useState<User | null>(null);

  const [onShiftNow, setOnShiftNow] = useState<{name: string, location: string, time: string, phone?: string, role?: string, isPP: boolean, isPresent: boolean}[]>([]);
  const [currentSchedules, setCurrentSchedules] = useState<Schedule[]>([]);
  const [todayAbsences, setTodayAbsences] = useState<Set<string>>(new Set());
  const [isShiftWidgetOpen, setIsShiftWidgetOpen] = useState(false);
  const [isNoteOpen, setIsNoteOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'cards' | 'doctor' | 'doctorFriday' | 'full'>('cards');
  const [publishedData, setPublishedData] = useState<SavedTemplate | null>(null);
  const [shiftFilterMode, setShiftFilterMode] = useState<'present' | 'all'>('present');
  const [staffHistoryModal, setStaffHistoryModal] = useState<{ isOpen: boolean; staffName: string; userObj?: User }>({
    isOpen: false,
    staffName: ''
  });
  const [allMonthlyPublishes, setAllMonthlyPublishes] = useState<Record<string, any>>({});
  
  // Real-time live clock for shifts countdown
  const [liveNow, setLiveNow] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setLiveNow(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);

  // NEW: State for all logs today
  const [allTodayLogs, setAllTodayLogs] = useState<AttendanceLog[]>([]);

  const [confirmModal, setConfirmModal] = useState<{isOpen: boolean, title: string, message: string, onConfirm: () => void}>({
    isOpen: false, title: '', message: '', onConfirm: () => {}
  });

  const currentUserId = auth.currentUser?.uid;
  const currentUserName = localStorage.getItem('username') || 'Doctor';

    // ... (filteredHistory memo remains same) ...
    const filteredHistory = useMemo(() => {
    const swaps: UnifiedHistoryItem[] = [...sentHistory, ...receivedHistory].map(s => ({ id: s.id, rawType: 'swap', displayType: s.type, date: s.endDate ? `${s.startDate} > ${s.endDate}` : (s.startDate || ''), details: `${s.isOutgoing ? t('user.req.to') : t('user.req.from')}: ${s.otherUserName} ${s.details ? `(${s.details})` : ''}`, status: s.status, createdAt: s.createdAt, isOutgoing: s.isOutgoing }));
    const leaves: UnifiedHistoryItem[] = leaveHistory.map(l => ({ id: l.id, rawType: 'leave', displayType: 'Leave', date: `${l.startDate} > ${l.endDate}`, details: l.reason, status: l.status, createdAt: l.createdAt }));
    let combined = [...swaps, ...leaves];
    combined.sort((a, b) => { const ta = a.createdAt?.seconds || 0; const tb = b.createdAt?.seconds || 0; return tb - ta; });
    return combined.filter(item => {
      if (histFilterType !== 'all' && item.rawType !== histFilterType) return false;
      if (histFilterStatus !== 'all') {
        const s = (item.status || '').toLowerCase();
        if (histFilterStatus === 'approved' && !s.includes('approved')) return false;
        if (histFilterStatus === 'rejected' && !s.includes('rejected')) return false;
        if (histFilterStatus === 'pending' && s !== 'pending' && s !== 'approvedbyuser') return false;
      }
      if (histFilterMonth && !item.date.startsWith(histFilterMonth)) return false;
      return true;
    });
  }, [sentHistory, receivedHistory, leaveHistory, histFilterType, histFilterStatus, histFilterMonth, t]);

  const [refreshTrigger, setRefreshTrigger] = useState(0);

  useEffect(() => {
    // ... (Initial Data loading - users, locations, announcements) ...
    setLoading(true);
    getDocs(collection(db, 'users')).then((snap) => {
        const userList = snap.docs.map(d => ({ ...d.data(), id: d.id } as User));
        setUsers(userList);
        const me = userList.find(u => u.uid === currentUserId || u.id === currentUserId);
        if (me) {
            setCurrentUserData(me);
            if (me.managerId) setSelectedManagerId(me.managerId);
            if (me.supervisorId) setSelectedSupervisorId(me.supervisorId);
        }
    });
    getDocs(collection(db, 'locations')).then((snap) => {
        setLocations(snap.docs.map(d => ({ ...d.data(), id: d.id } as LocationData)));
    });
    getDocs(collection(db, 'monthly_publishes')).then((snap) => {
        const pubMap: Record<string, any> = {};
        snap.docs.forEach(doc => {
            pubMap[doc.id] = doc.data();
        });
        setAllMonthlyPublishes(pubMap);
    }).catch(err => console.error("Error fetching monthly publishes", err));
    
    if (!selectedDepartmentId || !auth.currentUser) return;

    const qAnnounce = query(collection(db, 'announcements'), where('isActive', '==', true), where('departmentId', '==', selectedDepartmentId));
    
    const unsubAnnounce = onSnapshot(qAnnounce, (snap) => {
      const now = new Date();
      const cutoffTime = new Date(now.getTime() - 48 * 60 * 60 * 1000); 
      const list = snap.docs
        .map(d => ({ ...d.data(), id: d.id } as Announcement))
        .filter(ann => {
          if (!ann.createdAt) return false;
          const createdDate = ann.createdAt.toDate ? ann.createdAt.toDate() : new Date(ann.createdAt);
          return createdDate >= cutoffTime;
        });
      list.sort((a, b) => { const ta = a.createdAt?.seconds || 0; const tb = b.createdAt?.seconds || 0; return tb - ta; });
      setAnnouncements(list);
    }, (err) => {
      console.warn('Doctor announcements listener error:', err);
    });

    return () => {
        unsubAnnounce();
    };
  }, [refreshTrigger, selectedDepartmentId]);

  useEffect(() => {
      if (viewMode !== 'cards') {
          setLoading(true);
          const docRef = doc(db, 'monthly_publishes', selectedMonth);
          getDoc(docRef).then((docSnap) => {
              if (docSnap.exists()) {
                  setPublishedData(docSnap.data() as SavedTemplate);
              } else {
                  setPublishedData(null);
              }
              setLoading(false);
          }).catch((error) => {
              console.error("Error watching published schedule", error);
              setLoading(false);
          });
      }
  }, [viewMode, selectedMonth, refreshTrigger]);

  // ... (Schedules loading useEffect) ...
  useEffect(() => {
    if (!currentUserId) return;
    setLoading(true);
    
    // Add Prev & Next Months for overlapping logic
    const currentMonth = selectedMonth;
    const prevDate = new Date(currentMonth + "-01"); prevDate.setMonth(prevDate.getMonth() - 1);
    const prevMonth = prevDate.toISOString().slice(0, 7);
    const nextDate = new Date(currentMonth + "-01"); nextDate.setMonth(nextDate.getMonth() + 1);
    const nextMonth = nextDate.toISOString().slice(0, 7);

    const q = query(
      collection(db, 'schedules'),
      where('userId', '==', currentUserId),
      where('month', 'in', [prevMonth, currentMonth, nextMonth])
    );
    getDocs(q).then(snap => {
      const fetchedData = snap.docs.map(d => ({ ...d.data(), id: d.id } as Schedule));
      
      const [selY, selM] = selectedMonth.split('-').map(Number);
      const lastDay = new Date(selY, selM, 0).getDate(); 
      const monthStart = `${selectedMonth}-01`;
      const monthEnd = `${selectedMonth}-${lastDay}`;
      
      const data = fetchedData.filter(sch => {
          if (sch.month === selectedMonth) return true;
          if (sch.date) return sch.date.startsWith(selectedMonth);
          if (sch.validFrom) {
              const vFrom = sch.validFrom;
              const vTo = sch.validTo || '9999-99-99';
              return vFrom <= monthEnd && vTo >= monthStart;
          }
          return false;
      });

      data.sort((a, b) => {
        const aIsSwap = a.locationId === 'Swap' || (a.note && a.note.startsWith('Swap'));
        const bIsSwap = b.locationId === 'Swap' || (b.note && b.note.startsWith('Swap'));
        if (aIsSwap && !bIsSwap) return -1;
        if (!aIsSwap && bIsSwap) return 1;
        const getTimestamp = (item: Schedule) => {
            if (item.date) return new Date(item.date).getTime();
            if (item.validFrom) return new Date(item.validFrom).getTime();
            return 8640000000000000;
        };
        return getTimestamp(a) - getTimestamp(b);
      });
      setSchedules(data);
      setLoading(false);
    });
  }, [selectedMonth, currentUserId, refreshTrigger]);

  const getUserName = useCallback((userId: string) => {
    const user = users.find(u => u.id === userId);
    return user ? (user.name || user.email) : 'Unknown';
  }, [users]);

  // Extract doctor's department to filter requests and relievers
  const doctorDepartment = useMemo(() => {
    return currentUserData?.departmentId || (currentUserData?.departments && currentUserData.departments[0]) || selectedDepartmentId || '';
  }, [currentUserData, selectedDepartmentId]);

  // Resolve human-readable department name
  const departmentName = useMemo(() => {
    const deptId = currentUserData?.departmentId || (currentUserData?.departments && currentUserData.departments[0]) || selectedDepartmentId || '';
    const found = (departments || []).find(d => d.id === deptId);
    if (found && found.name) return found.name;
    if (deptId && !/^[0-9a-zA-Z]{15,}$/.test(deptId)) return deptId;
    return dir === 'rtl' ? 'القسم الطبي' : 'Medical Department';
  }, [currentUserData, selectedDepartmentId, departments, dir]);

  // Filter department doctors only for swap requests and leave relievers
  const departmentDoctors = useMemo(() => {
    return users.filter(u => {
      if (u.id === currentUserId) return false;
      if (doctorDepartment) {
        const matchesDept = u.departmentId === doctorDepartment || (u.departments && u.departments.includes(doctorDepartment));
        if (!matchesDept) return false;
      }
      return isUserDoctor(u);
    });
  }, [users, currentUserId, doctorDepartment]);

  // Filter department supervisors/managers
  const departmentManagers = useMemo(() => {
    return users.filter(u => {
      const isManagerRole = u.role === 'supervisor' || u.role === 'admin' || u.role === 'manager';
      if (!isManagerRole) return false;
      if (doctorDepartment) {
        const matchesDept = u.departmentId === doctorDepartment || (u.departments && u.departments.includes(doctorDepartment));
        return matchesDept || u.role === 'admin';
      }
      return true;
    });
  }, [users, doctorDepartment]);

  const getLocationName = useCallback((sch: Schedule) => {
    if (sch.locationId.startsWith('Swap Duty')) {
        const parts = sch.locationId.split(' - ');
        const realLoc = parts[1] || 'Swap';
        const loc = locations.find(l => l.id === realLoc);
        return `Swap: ${loc ? loc.name : realLoc}`;
    }
    if (sch.locationId === 'common_duty' && sch.note) {
        return sch.note.split(' - ')[0]; 
    }
    const loc = locations.find(l => l.id === sch.locationId);
    return loc ? loc.name : (sch.locationId === 'common_duty' ? 'Common Duty' : sch.locationId);
  }, [locations]);

  const getTicketStatus = useCallback((sch: Schedule) => {
    if (!sch.date) {
      if(sch.locationId === 'Doctor Schedule') return { label: 'Weekly Roster', theme: 'cyan', icon: 'fa-user-md' };
      if((sch.locationId || '').includes('Friday')) return { label: 'Friday Duty', theme: 'teal', icon: 'fa-mosque' };
      return { label: 'Recurring', theme: 'blue', icon: 'fa-calendar' };
    }
    const shiftDate = new Date(sch.date);
    const today = new Date(); today.setHours(0,0,0,0); shiftDate.setHours(0,0,0,0);
    if (shiftDate < today) return { label: 'Completed', theme: 'slate', icon: 'fa-check-circle', grayscale: true };
    if (shiftDate.getTime() === today.getTime()) return { label: 'Today', theme: 'amber', icon: 'fa-briefcase', pulse: true };
    return { label: 'Upcoming', theme: 'sky', icon: 'fa-calendar-day' };
  }, []);

  const getThemeClasses = useCallback((theme: string, isGrayscale: boolean) => {
      const themes: Record<string, any> = {
          cyan: { bg: 'bg-cyan-600', light: 'bg-cyan-50', text: 'text-cyan-700', border: 'border-cyan-200' },
          teal: { bg: 'bg-teal-600', light: 'bg-teal-50', text: 'text-teal-700', border: 'border-teal-200' },
          blue: { bg: 'bg-blue-600', light: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
          slate: { bg: 'bg-slate-500', light: 'bg-slate-50', text: 'text-slate-600', border: 'border-slate-200' },
          amber: { bg: 'bg-amber-500', light: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
          sky: { bg: 'bg-sky-600', light: 'bg-sky-50', text: 'text-sky-700', border: 'border-sky-200' },
      };
      const t = themes[theme] || themes.blue;
      if (isGrayscale) { return { bg: 'bg-slate-400', light: 'bg-slate-50', text: 'text-slate-500', border: 'border-slate-200' }; }
      return t;
  }, []);

  // Timeline analysis for distinct cards: Active (شغال حالياً), Next Up (عليه الدور), Completed (خلصان), and Future
  const scheduleCardsWithTimeline = useMemo(() => {
    const todayStr = getLocalDateStr(new Date());

    const enriched = schedules.map(sch => {
      const analysis = analyzeDoctorSchedule(sch);
      const status = getTicketStatus(sch);
      const theme = getThemeClasses(status.theme || 'blue', status.grayscale || false);

      // Date boundaries
      let startDate = sch.date || sch.validFrom || (sch.month ? `${sch.month}-01` : '');
      let endDate = sch.date || sch.validTo || (sch.validFrom ? sch.validFrom : (sch.month ? `${sch.month}-31` : ''));

      // Parse single date info if applicable
      let dateInfo = null;
      if (sch.date) {
        const d = new Date(sch.date);
        if (!isNaN(d.getTime())) {
          const now = new Date();
          const isToday = d.toDateString() === now.toDateString();
          const isPast = d < new Date(now.setHours(0, 0, 0, 0));
          dateInfo = {
            dayNum: d.getDate(),
            weekdayAr: d.toLocaleDateString('ar-EG', { weekday: 'long' }),
            weekdayEn: d.toLocaleDateString('en-US', { weekday: 'short' }),
            monthAr: d.toLocaleDateString('ar-EG', { month: 'short' }),
            monthEn: d.toLocaleDateString('en-US', { month: 'short' }),
            isToday,
            isPast
          };
        }
      }

      // Active week/shift check
      let isCurrentActive = false;
      if (sch.date) {
        isCurrentActive = (sch.date === todayStr);
      } else if (sch.validFrom) {
        const vTo = sch.validTo || sch.validFrom;
        isCurrentActive = (todayStr >= sch.validFrom && todayStr <= vTo);
      } else if (sch.month) {
        isCurrentActive = todayStr.startsWith(sch.month);
      }

      // Finished / Past check
      let isCompleted = false;
      if (sch.date) {
        isCompleted = sch.date < todayStr;
      } else if (sch.validTo) {
        isCompleted = sch.validTo < todayStr;
      } else if (sch.validFrom) {
        isCompleted = sch.validFrom < todayStr && !isCurrentActive;
      } else if (sch.month) {
        isCompleted = sch.month < todayStr.slice(0, 7);
      }

      // Strictly Future check
      let isFuture = false;
      if (sch.date) {
        isFuture = sch.date > todayStr;
      } else if (sch.validFrom) {
        isFuture = sch.validFrom > todayStr;
      } else if (sch.month) {
        isFuture = sch.month > todayStr.slice(0, 7);
      }

      return {
        sch,
        analysis,
        status,
        theme,
        dateInfo,
        startDate,
        endDate,
        isCurrentActive,
        isCompleted,
        isFuture,
        isNextInTurn: false
      };
    });

    // Find the single future item that is "Next in Turn" (اللي عليه الدور)
    const futureList = enriched.filter(e => e.isFuture);
    if (futureList.length > 0) {
      futureList.sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));
      futureList[0].isNextInTurn = true;
    }

    return enriched;
  }, [schedules, locations]);

  // ... (Requests loading useEffects) ...
  useEffect(() => {
    if (!currentUserId) return;
    const qIncoming = query(collection(db, 'swapRequests'), where('to', '==', currentUserId), where('status', '==', 'pending'));
    getDocs(qIncoming).then((snap) => {
      const reqs = snap.docs.map(d => {
        const data = d.data() as SwapRequest;
        return { ...data, id: d.id, fromUser: { id: data.from, name: getUserName(data.from) } };
      });
      setIncomingSwaps(reqs);
    });
    const qSent = query(collection(db, 'swapRequests'), where('from', '==', currentUserId));
    getDocs(qSent).then((snap) => {
      const list = snap.docs.map(d => { const data = d.data() as SwapRequest; return { ...data, id: d.id, isOutgoing: true, otherUserName: getUserName(data.to) }; });
      setSentHistory(list);
    });
    const qReceived = query(collection(db, 'swapRequests'), where('to', '==', currentUserId));
    getDocs(qReceived).then((snap) => {
      const list = snap.docs.filter(d => d.data().status !== 'pending').map(d => { const data = d.data() as SwapRequest; return { ...data, id: d.id, isOutgoing: false, otherUserName: getUserName(data.from) }; });
      setReceivedHistory(list);
    });
    const qLeaves = query(collection(db, 'leaveRequests'), where('from', '==', currentUserId));
    getDocs(qLeaves).then((snap) => {
      setLeaveHistory(snap.docs.map(d => ({ ...d.data(), id: d.id } as LeaveRequestWithId)).reverse());
    });
  }, [currentUserId, users, refreshTrigger]);

  useEffect(() => {
      const now = new Date();
      const currentMonth = now.toISOString().slice(0, 7);
      const currentDayStr = getLocalDateStr(now);
      const qActions = query(collection(db, 'actions'), where('toDate', '>=', currentDayStr));
      getDocs(qActions).then((snap) => {
          const absentIds = new Set<string>();
          snap.docs.forEach(doc => {
              const data = doc.data() as ActionLog;
              if (data.fromDate <= currentDayStr) {
                  if (['annual_leave', 'sick_leave', 'unjustified_absence', 'justified_absence'].includes(data.type)) { absentIds.add(data.employeeId); }
              }
          });
          setTodayAbsences(absentIds);
      });
      const qSchedule = query(collection(db, 'schedules'), where('month', '==', currentMonth));
      getDocs(qSchedule).then((snap) => {
          setCurrentSchedules(snap.docs.map(d => d.data() as Schedule));
      });
      
      // NEW: Fetch ALL Logs for Today for "On Shift" Widget
      const qAllLogs = query(collection(db, 'attendance_logs'), where('date', '==', currentDayStr));
      getDocs(qAllLogs).then((snap) => {
          setAllTodayLogs(snap.docs.map(d => d.data() as AttendanceLog));
      });

  }, [refreshTrigger]);

  // Updated On Shift Logic
  useEffect(() => {
      const now = new Date();
      const currentDayStr = getLocalDateStr(now);
      const activePeople: any[] = [];
      const dayOfWeek = now.getDay(); 
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      
      const toMinutes = (timeStr: string) => {
          if (!timeStr) return 0;
          let cleanStr = timeStr.toLowerCase().trim();
          if(cleanStr.includes('mn') || cleanStr === '24:00') return 1440; 
          const parts = cleanStr.replace(/[a-zم ص]/g, '').split(/[:.]/);
          let h = parseInt(parts[0]);
          let m = parts[1] ? parseInt(parts[1]) : 0;
          if (cleanStr.includes('pm') && h < 12) h += 12;
          if (cleanStr.includes('am') && h === 12) h = 0;
          return h * 60 + m;
      };

      // Determine Present Users (Logic similar to other dashboards)
      const presentUserIds = new Set<string>();
      const logsByUser: Record<string, AttendanceLog[]> = {};
      allTodayLogs.forEach(log => {
          if(!logsByUser[log.userId]) logsByUser[log.userId] = [];
          logsByUser[log.userId].push(log);
      });
      Object.entries(logsByUser).forEach(([uid, userLogs]) => {
          userLogs.sort((a,b) => (a.timestamp?.seconds || 0) - (b.timestamp?.seconds || 0));
          const lastLog = userLogs[userLogs.length - 1];
          if (lastLog && lastLog.type === 'IN') {
              presentUserIds.add(uid);
          }
      });

      currentSchedules.forEach(sch => {
          if (todayAbsences.has(sch.userId)) return;
          
          let appliesToday = false;
          // ** LOGIC UPDATE: Better night shift detection for today **
          if (sch.date === currentDayStr) {
              appliesToday = true;
          } else if (!sch.date) {
              // Recurring
              const isFriday = (sch.locationId || '').toLowerCase().includes('friday') || (sch.note && sch.note.toLowerCase().includes('friday'));
              if (dayOfWeek === 5) {
                  if (isFriday) appliesToday = true;
              } else {
                  if (!isFriday && !(sch.locationId || '').includes('Holiday')) appliesToday = true;
              }
              if (appliesToday && sch.validFrom && currentDayStr < sch.validFrom) appliesToday = false;
              if (appliesToday && sch.validTo && currentDayStr > sch.validTo) appliesToday = false;
          }
          
          if (appliesToday) {
              let effectiveShifts = sch.shifts || parseMultiShifts(sch.note || "") || [{start: '08:00', end: '16:00'}];
              
              effectiveShifts.forEach(shift => {
                  const startM = toMinutes(shift.start);
                  let endM = toMinutes(shift.end);
                  // Cross midnight
                  if (endM < startM) endM += 1440;

                  // Normalize current minutes if shift crosses midnight and we are in early morning
                  let adjustedCurrentMinutes = currentMinutes;
                  if (endM > 1440 && currentMinutes < endM - 1440) {
                      adjustedCurrentMinutes += 1440;
                  }

                  if (adjustedCurrentMinutes >= startM && adjustedCurrentMinutes < endM) {
                      const uData = users.find(u => u.id === sch.userId);
                      
                      // Snapshot Name Check
                      const snapshotName = (sch as any).staffName || "";
                      // Check for PP in snapshot name OR note
                      const isPP = ppRegex.test(snapshotName) || ppRegex.test(sch.note || '');
                      
                      // Clean Name
                      let rawName = uData ? (uData.name || uData.email) : snapshotName;
                      let name = rawName.replace(ppRegex, '').trim();

                      const role = uData ? uData.role : "user";
                      const isPresent = presentUserIds.has(sch.userId);

                      let shouldShow = false;
                      if (shiftFilterMode === 'present') {
                          shouldShow = (role === 'doctor') || isPresent;
                      } else {
                          shouldShow = true;
                      }

                      if (shouldShow) {
                        activePeople.push({ 
                            name, 
                            location: getLocationName(sch), 
                            time: `${formatTime12(shift.start)} - ${formatTime12(shift.end)}`, 
                            phone: uData?.phone, 
                            role,
                            isPP,
                            isPresent // Pass presence status
                        });
                      }
                  }
              });
          }
      });
      const unique = activePeople.filter((v,i,a)=>a.findIndex(t=>(t.name===v.name))===i);
      setOnShiftNow(unique);
  }, [currentSchedules, todayAbsences, users, locations, allTodayLogs, shiftFilterMode]);

  // --- SMART HERO LOGIC: OVERLAP RESOLUTION ---
  const getHeroInfo = () => {
    const now = new Date();
    const activeLeave = leaveHistory.find(l => { if(l.status !== 'approved') return false; const start = new Date(l.startDate); const end = new Date(l.endDate); start.setHours(0,0,0,0); end.setHours(23,59,59,999); return now >= start && now <= end; });
    if (activeLeave) { return { mode: 'leave', title: t('user.hero.leave'), subtitle: 'Enjoy!', location: 'Holiday', dateObj: now }; }
    
    // Dates for checking
    const todayDateStr = getLocalDateStr(now);
    const yesterday = new Date(now); yesterday.setDate(yesterday.getDate() - 1);
    const tomorrow = new Date(now); tomorrow.setDate(tomorrow.getDate() + 1);
    
    const flatShifts: any[] = [];

    // Filter Logic: If we have specific date schedules (swaps), filter out recurring schedules for that day
    const specificDates = new Set(schedules.filter(s => s.date).map(s => s.date));

    schedules.forEach(sch => {
        const locationId = (sch.locationId || '').toLowerCase();
        const note = (sch.note || '').toLowerCase();
        const isFridayShift = locationId.includes('friday') || note.includes('friday');
        const isNightShift = note.includes('night') || locationId.includes('night');
        
        let effectiveShifts = sch.shifts;
        if (!effectiveShifts || effectiveShifts.length === 0) {
             const parsed = parseMultiShifts(sch.note || "");
             if (parsed.length > 0) effectiveShifts = parsed;
             else effectiveShifts = [{start: '08:00', end: '16:00'}];
        }

        // Process Yesterday, Today, Tomorrow
        [yesterday, now, tomorrow].forEach(checkDate => {
            const dateStr = getLocalDateStr(checkDate);
            const dayOfWeek = checkDate.getDay(); 
            
            let applies = false;
            
            if (sch.date) {
                if (sch.date === dateStr) applies = true;
            } else {
                // IMPORTANT: If there is a specific schedule for this date, ignore recurring
                if (specificDates.has(dateStr)) {
                    applies = false;
                } else {
                    const hasSpecific = schedules.some(s => s.date === dateStr);
                    if (!hasSpecific) {
                        if (isFridayShift) { if (dayOfWeek === 5) applies = true; }
                        else { if (!isFridayShift && !(sch.locationId || '').includes('Holiday')) applies = true; } // Standard applies all days
                        
                        if (sch.validFrom && dateStr < sch.validFrom) applies = false;
                        if (sch.validTo && dateStr > sch.validTo) applies = false;
                    }
                }
            }

            if (applies) {
                effectiveShifts.forEach(s => {
                    const startStr = `${dateStr}T${padTime(s.start)}`;
                    const startD = new Date(startStr);
                    let endD = new Date(`${dateStr}T${padTime(s.end)}`);
                    
                    // --- KEY FIX: HANDLING LATE NIGHT SHIFTS (e.g., 1AM - 9AM) ---
                    // If a shift starts between 00:00 and 11:00 AM, and it's a "Night Shift", 
                    // it implies it starts the NEXT day relative to the schedule row date.
                    // E.g., Thursday Night Schedule = Starts Thursday night OR Friday morning 1AM.
                    
                    const startH = parseInt(s.start.split(':')[0]);
                    
                    if (isNightShift && startH < 12) {
                        // This shift block actually starts the next day
                        startD.setDate(startD.getDate() + 1);
                        endD.setDate(endD.getDate() + 1);
                    }

                    // Handle standard crossing midnight
                    if (endD <= startD && !(s.start === '00:00' && s.end === '00:00')) {
                        endD.setDate(endD.getDate() + 1);
                    } else if (s.start === '00:00' && s.end === '00:00') {
                        endD.setDate(endD.getDate() + 1);
                    }

                    flatShifts.push({
                        ...s,
                        date: dateStr,
                        locationId: sch.locationId,
                        startObj: startD,
                        endObj: endD,
                        isRecurring: !sch.date,
                        schedule: sch
                    });
                });
            }
        });
    });

    // Sort strictly by time
    flatShifts.sort((a, b) => a.startObj.getTime() - b.startObj.getTime());
    
    // Find Active Shift
    const active = flatShifts.find(s => now >= s.startObj && now < s.endObj);
    
    if (active) { 
        const diffMs = active.endObj.getTime() - now.getTime();
        const diffHrs = Math.floor(diffMs / (1000 * 60 * 60));
        const diffMins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
        const countdownText = diffHrs > 0 ? `${diffHrs}h ${diffMins}m remaining` : `${diffMins}m remaining`;

        return { 
            mode: 'active', 
            title: t('user.hero.currentStatus'), 
            subtitle: `${formatTime12(active.start)} - ${formatTime12(active.end)}`, 
            location: getLocationName(active.schedule), 
            dateObj: active.startObj,
            endObj: active.endObj,
            countdownText,
            shiftObj: active
        }; 
    }
    
    const next = flatShifts.find(s => s.startObj > now);
    if (next) {
        let sub = ''; 
        const tom = new Date(now); tom.setDate(tom.getDate() + 1);
        const isToday = next.startObj.getDate() === now.getDate(); 
        const isTom = next.startObj.getDate() === tom.getDate();
        
        if (isToday) sub = `Today ${formatTime12(next.start)}`; 
        else if (isTom) sub = `Tomorrow ${formatTime12(next.start)}`; 
        else sub = `${next.startObj.toLocaleDateString()} ${formatTime12(next.start)}`;

        const diffMs = next.startObj.getTime() - now.getTime();
        const diffHrs = Math.floor(diffMs / (1000 * 60 * 60));
        const diffMins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
        const countdownText = diffHrs > 24 
            ? `in ${Math.floor(diffHrs/24)}d ${diffHrs%24}h` 
            : diffHrs > 0 
                ? `in ${diffHrs}h ${diffMins}m` 
                : `in ${diffMins}m`;
        
        return { 
            mode: 'upcoming', 
            title: t('user.hero.nextShift'), 
            subtitle: sub, 
            location: getLocationName(next.schedule), 
            dateObj: next.startObj,
            endObj: next.endObj,
            countdownText,
            shiftObj: next
        };
    }

    return null;
  };

  const heroInfo = getHeroInfo();

  // Compute monthly stats for the doctor
  const doctorMonthlyStats = useMemo(() => {
    let morning = 0;
    let evening = 0;
    let night = 0;
    let split = 0;
    let friday = 0;

    schedules.forEach(sch => {
        const analysis = analyzeDoctorSchedule(sch);
        if (analysis.isSplit) {
          split++;
        } else if (analysis.shiftType === 'friday') {
          friday++;
        } else if (analysis.shiftType === 'night') {
          night++;
        } else if (analysis.shiftType === 'evening') {
          evening++;
        } else {
          morning++;
        }
    });

    return {
        total: schedules.length,
        morning,
        evening,
        night,
        split,
        friday
    };
  }, [schedules]);

  // ... (Rest of UI methods like getTicketStatus, getThemeClasses, handlers) ...
  const handleSwapSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || !targetUser) return setToast({ msg: 'Select colleague', type: 'error' });
    if (!swapDate) return setToast({ msg: 'Select start date', type: 'error' });
    
    if (swapType === 'period' && !swapEndDate) {
        return setToast({ msg: 'Select end date', type: 'error' });
    }

    try {
        await addDoc(collection(db, 'swapRequests'), {
            from: currentUserId,
            to: targetUser,
            type: swapType,
            details: swapDetails,
            startDate: swapDate,
            endDate: swapType === 'period' ? swapEndDate : null,
            status: 'pending',
            createdAt: Timestamp.now()
        });
        setToast({ msg: t('save'), type: 'success' });
        setTargetUser(''); setSwapDetails(''); setSwapDate(''); setSwapEndDate('');
    } catch (e) {
        setToast({ msg: 'Error', type: 'error' });
    }
  };

  const handleLeaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId) return;
    
    const targetManagerId = selectedManagerId || currentUserData?.managerId || null;
    const targetSupervisorId = selectedSupervisorId || currentUserData?.supervisorId || null;

    if (!targetManagerId) {
        setToast({ msg: 'Please select a manager', type: 'error' });
        return;
    }
    if (!targetSupervisorId) {
        setToast({ msg: 'Please select a supervisor', type: 'error' });
        return;
    }
    if (relieverIds.length === 0) {
        setToast({ msg: 'Please select at least one reliever', type: 'error' });
        return;
    }

    try {
      // If supervisor and manager are the same, skip supervisor step
      const skipSupervisor = !targetSupervisorId || targetSupervisorId === targetManagerId;
      
      const status = relieverIds.length > 0 ? 'pending_reliever' : (skipSupervisor ? 'pending_manager' : 'pending_supervisor');
      
      await addDoc(collection(db, 'leaveRequests'), { 
          from: currentUserId, 
          typeOfLeave: leaveType,
          startDate: leaveStart, 
          endDate: leaveEnd, 
          duration: leaveDuration,
          reason: leaveReason, 
          relieverIds: relieverIds,
          supervisorId: targetSupervisorId,
          managerId: targetManagerId,
          departmentId: currentUserData?.departmentId || null,
          dateHired: dateHired,
          dueDateForLeave: dueDateForLeave,
          status: status, 
          createdAt: Timestamp.now() 
      });
      setToast({ msg: t('save'), type: 'success' });
      setLeaveStart(''); setLeaveEnd(''); setLeaveReason(''); setLeaveDuration(''); setRelieverIds([]); setDateHired(''); setDueDateForLeave(''); setSelectedManagerId(''); setSelectedSupervisorId('');
    } catch (e) { 
        setToast({ msg: 'Error sending request', type: 'error' }); 
    }
  };

  const handleSwapAction = async (id:string, act:string) => {
    setConfirmModal({
        isOpen: true, 
        title: act === 'approved' ? t('user.incoming.accept') : t('sup.reject'), 
        message: t('confirm') + '?',
        onConfirm: async () => {
          setConfirmModal(prev => ({...prev, isOpen: false}));
          try { 
              const newStatus = act === 'approved' ? 'approvedByUser' : 'rejected'; 
              await updateDoc(doc(db, 'swapRequests', id), { status: newStatus, processedAt: Timestamp.now() }); 
              setToast({ msg: 'Success', type: 'success' }); 
          } catch (e) { 
              setToast({ msg: 'Error processing request', type: 'error' }); 
          }
        }
      });
  };

    const RenderFullVisualSchedule = () => {
        if (!publishedData) {
            return (
                <div className="text-center py-20 text-slate-400">
                    <i className="fas fa-file-excel text-4xl mb-4 opacity-50"></i>
                    <p className="font-bold">No Published Schedule found for {selectedMonth}</p>
                    <p className="text-xs mt-2">The supervisor hasn't published the official schedule yet.</p>
                </div>
            );
        }

        const hasRamadan = publishedData.ramadanData && publishedData.ramadanData.some((c: any) => c.staff.length > 0);

        return (
            <div className="space-y-12">
                <div className="break-after-page">
                    <GeneralScheduleView 
                        data={publishedData.generalData} 
                        commonDuties={publishedData.commonDuties} 
                        isEditing={false} 
                        publishMonth={publishedData.targetMonth || selectedMonth} 
                        globalStartDate={publishedData.globalStartDate || ''} 
                        globalEndDate={publishedData.globalEndDate || ''}
                        setGlobalStartDate={()=>{}} setGlobalEndDate={()=>{}}
                        scheduleNote={publishedData.scheduleNote || ''} setScheduleNote={()=>{}}
                        onUpdateColumn={()=>{}} onUpdateDuty={()=>{}} onAddColumn={()=>{}} onRemoveColumn={()=>{}} onReorderColumns={()=>{}} onAddDuty={()=>{}} onRemoveDuty={()=>{}}
                        locations={[]} allUsers={[]} searchTerm=""
                    />
                </div>
                {hasRamadan && (
                     <div className="break-after-page">
                         <RamadanScheduleView
                            ramadanData={publishedData.ramadanData || []}
                            setRamadanData={()=>{}}
                            ramadanCommonDuties={publishedData.ramadanCommonDuties || []}
                            setRamadanCommonDuties={()=>{}}
                            ramadanFridayData={publishedData.ramadanFridayData || []}
                            setRamadanFridayData={()=>{}}
                            ramadanFridayColumns={publishedData.ramadanFridayColumns || []}
                            setRamadanFridayColumns={()=>{}}
                            ramadanStartDate="" setRamadanStartDate={()=>{}}
                            ramadanEndDate="" setRamadanEndDate={()=>{}}
                            scheduleNote={publishedData.ramadanScheduleNote || ''} setScheduleNote={()=>{}}
                            isEditing={false}
                            allUsers={[]} locations={[]} savedTemplates={[]}
                         />
                     </div>
                )}
                <div className="break-after-page">
                     <FridayScheduleView 
                        data={publishedData.fridayData} 
                        isEditing={false} 
                        allUsers={[]} 
                        publishMonth={publishedData.targetMonth || selectedMonth}
                        onUpdateRow={()=>{}} onAddRow={()=>{}} onRemoveRow={()=>{}}
                        columns={publishedData.fridayColumns || []}
                        onUpdateColumn={()=>{}} onRemoveColumn={()=>{}}
                        searchTerm=""
                    />
                </div>
                <div className="break-after-page">
                     <HolidayScheduleView 
                        data={publishedData.holidayData} 
                        isEditing={false} 
                        allUsers={[]} 
                        publishMonth={publishedData.targetMonth || selectedMonth}
                        onUpdateRow={()=>{}} onAddRow={()=>{}} onRemoveRow={()=>{}}
                        columns={publishedData.holidayColumns || []}
                        onUpdateColumn={()=>{}} onRemoveColumn={()=>{}}
                        searchTerm=""
                        scheduleNote={publishedData.holidayScheduleNote || ''} 
                        setScheduleNote={()=>{}} 
                    />
                </div>
                {(publishedData.exceptions || []).length > 0 && (
                     <div className="break-after-page">
                        <ExceptionScheduleView 
                            exceptions={publishedData.exceptions || []}
                            setExceptions={()=>{}}
                            isEditing={false}
                            allUsers={[]} locations={[]} savedTemplates={[]}
                        />
                     </div>
                )}
                <div className="break-after-page">
                    <DoctorScheduleView 
                        data={publishedData.doctorData || []} 
                        isEditing={false} 
                        allUsers={[]} 
                        publishMonth={publishedData.targetMonth || selectedMonth}
                        onUpdateRow={()=>{}} onAddRow={()=>{}} onRemoveRow={()=>{}}
                        columns={publishedData.doctorColumns || []}
                        onUpdateColumn={()=>{}} onRemoveColumn={()=>{}}
                        searchTerm=""
                    />
                </div>
                <div className="break-after-page">
                    <DoctorFridayScheduleView 
                        data={publishedData.doctorFridayData || []} 
                        isEditing={false} 
                        allUsers={[]} 
                        publishMonth={publishedData.targetMonth || selectedMonth}
                        onUpdateRow={()=>{}} onAddRow={()=>{}} onRemoveRow={()=>{}}
                        columns={publishedData.doctorFridayColumns || []}
                        onUpdateColumn={()=>{}} onRemoveColumn={()=>{}}
                        searchTerm=""
                    />
                </div>
            </div>
        );
    };

  return (
    <div className="min-h-screen bg-slate-50/50 pb-20 font-sans" dir={dir}>

      {toast && <Toast message={toast.msg} type={toast.type} duration={toast.duration} onClose={() => setToast(null)} />}

      {/* Announcements */}
      {announcements.length > 0 && (
        <div className="bg-slate-900 text-white overflow-hidden py-2 relative z-50 shadow-sm">
          <div className="flex animate-marquee whitespace-nowrap gap-16 px-4">
            {announcements.map((ann, i) => (
              <div key={i} className="flex items-center gap-3">
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${ann.priority === 'critical' ? 'bg-red-500 animate-pulse' : ann.priority === 'urgent' ? 'bg-amber-500' : 'bg-blue-500'}`}>
                  {ann.priority}
                </span>
                <span className="font-bold text-sm">{ann.title}:</span>
                <span className="text-sm opacity-90">{ann.content}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Hero */}
      <div className="bg-gradient-to-br from-slate-900 via-teal-950 to-cyan-950 text-white rounded-b-[2.5rem] shadow-2xl relative overflow-hidden mb-6 border-b border-teal-500/20">
        {/* Background glow effects */}
        <div className="absolute -top-32 -right-32 w-96 h-96 bg-cyan-500/15 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute -bottom-32 -left-32 w-96 h-96 bg-teal-500/15 rounded-full blur-3xl pointer-events-none"></div>

        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-7 pb-9 relative z-10">
          <div className="flex flex-col lg:flex-row justify-between items-center gap-6">
            <div className={`text-center ${dir === 'rtl' ? 'lg:text-right' : 'lg:text-left'} flex-1`}>
              <div className="flex flex-wrap items-center gap-2 justify-center lg:justify-start mb-2.5">
                <span className="bg-cyan-500/20 text-cyan-300 border border-cyan-400/30 px-3 py-1 rounded-full text-xs font-black tracking-wider uppercase flex items-center gap-1.5 shadow-sm">
                  <i className="fas fa-stethoscope text-[11px] text-cyan-400"></i>
                  {t('role.doctor')}
                </span>
                <span className="bg-teal-500/20 text-teal-200 border border-teal-400/30 px-3 py-1 rounded-full text-xs font-black flex items-center gap-1.5 shadow-sm">
                  <i className="fas fa-hospital text-[11px] text-teal-400"></i>
                  {departmentName}
                </span>
              </div>
              
              <div className="flex flex-col">
                  <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white flex flex-wrap items-center justify-center lg:justify-start gap-2 sm:gap-3">
                    <span className="text-white">{formatDoctorDisplayName(currentUserName)}</span>
                    <span className="text-teal-300/60 font-light hidden sm:inline">|</span>
                    <span className="text-teal-300 text-lg sm:text-xl font-medium hidden sm:inline">Dr. {currentUserName.replace(/^(د\.|د\/|دكتور|dr\.|dr\s+|doctor\s+)/i, '').trim()}</span>
                  </h1>
                  
                  {heroInfo && (
                      <div className={`flex flex-wrap items-center gap-2 mt-2.5 justify-center ${dir === 'rtl' ? 'lg:justify-start' : 'lg:justify-start'}`}>
                          <span className={`text-xs font-black px-3.5 py-1 rounded-full flex items-center gap-2 shadow-sm ${
                            heroInfo.mode === 'active' 
                              ? 'bg-emerald-500 text-white animate-pulse' 
                              : heroInfo.mode === 'leave' 
                                ? 'bg-amber-500 text-white' 
                                : 'bg-cyan-500/30 text-cyan-200 border border-cyan-400/30'
                          }`}>
                              <i className={`fas ${heroInfo.mode === 'active' ? 'fa-bolt' : heroInfo.mode === 'leave' ? 'fa-umbrella-beach' : 'fa-clock'}`}></i>
                              {heroInfo.mode === 'active' ? (dir === 'rtl' ? 'على رأس العمل الآن' : 'On Duty Now') : heroInfo.subtitle}
                          </span>

                          {heroInfo.countdownText && (
                            <span className="bg-black/40 text-emerald-300 border border-emerald-500/30 px-3 py-1 rounded-full text-xs font-mono font-bold flex items-center gap-1.5 shadow-inner">
                              <i className="fas fa-stopwatch text-[11px]"></i>
                              {heroInfo.countdownText}
                            </span>
                          )}
                      </div>
                  )}
              </div>

              {/* Action Buttons */}
              <div className={`flex flex-wrap items-center gap-3 mt-5 justify-center ${dir === 'rtl' ? 'lg:justify-start' : 'lg:justify-start'}`}>
                {/* Personal Notes */}
                <button 
                  onClick={() => setIsNoteOpen(!isNoteOpen)}
                  className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 border shadow-sm backdrop-blur-md hover:scale-105 active:scale-95 ${
                    isNoteOpen 
                      ? 'bg-amber-400 text-slate-900 border-amber-300 shadow-amber-400/30 font-black ring-2 ring-amber-300/50' 
                      : 'bg-white/10 hover:bg-white/20 text-white border-white/20'
                  }`}
                  title="Toggle Personal Notes"
                >
                  <i className="fas fa-sticky-note text-amber-300"></i>
                  <span>{isNoteOpen ? (dir === 'rtl' ? 'إخفاء الملاحظات' : 'Hide Notes') : (dir === 'rtl' ? 'ملاحظاتي الشخصية' : 'My Notes')}</span>
                </button>

                {/* Open IHMS */}
                <a 
                    href="http://192.168.0.8" 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 shadow-lg shadow-emerald-950/40 hover:scale-105 active:scale-95 border border-emerald-400/30"
                >
                    <i className="fas fa-desktop"></i>
                    <span>Open IHMS</span>
                </a>
              </div>
            </div>

            {/* Current / Next Shift Card */}
            <div className="bg-white/10 backdrop-blur-xl border border-white/20 p-5 rounded-3xl w-full lg:w-80 shadow-2xl transition-all hover:bg-white/15 shrink-0">
              {heroInfo ? (
                <div className="flex items-center gap-4">
                  <div className={`rounded-2xl w-14 h-14 flex flex-col items-center justify-center font-bold shadow-lg shrink-0 ${
                    heroInfo.mode === 'active' 
                      ? 'bg-emerald-500 text-white shadow-emerald-500/40' 
                      : heroInfo.mode === 'leave' 
                        ? 'bg-amber-400 text-slate-900 shadow-amber-400/40' 
                        : 'bg-cyan-500 text-white shadow-cyan-500/40'
                  }`}>
                      {heroInfo.mode === 'leave' ? (
                        <i className="fas fa-umbrella-beach text-2xl"></i>
                      ) : heroInfo.mode === 'active' ? (
                        <i className="fas fa-heartbeat text-2xl animate-pulse"></i>
                      ) : (
                        <i className="fas fa-calendar-check text-2xl"></i>
                      )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] font-black text-teal-200/80 uppercase tracking-wider block">
                      {heroInfo.title}
                    </span>
                    <h3 className={`font-black text-base truncate ${heroInfo.mode === 'active' ? 'text-emerald-300' : 'text-white'}`}>
                      {heroInfo.location || 'Hospital'}
                    </h3>
                    <p className={`text-xs font-bold mt-0.5 ${heroInfo.mode === 'active' ? 'text-emerald-200' : 'text-cyan-200'}`}>
                      {heroInfo.subtitle}
                    </p>
                    {heroInfo.countdownText && (
                      <p className="text-[10px] font-mono text-white/80 mt-1 flex items-center gap-1">
                        <i className="fas fa-hourglass-half text-[9px] text-teal-300"></i>
                        {heroInfo.countdownText}
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3 text-cyan-100 py-1">
                  <div className="w-12 h-12 rounded-2xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center text-teal-300">
                    <i className="fas fa-user-md text-2xl"></i>
                  </div>
                  <div>
                    <h4 className="font-black text-sm text-white">{dir === 'rtl' ? 'جاهز للمناوبة' : 'Ready for Duty'}</h4>
                    <p className="text-xs text-teal-200/70 font-medium">{dir === 'rtl' ? 'لا توجد مناوبات مسجلة لليوم' : 'No active shifts scheduled today'}</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 relative z-20">

        {/* Doctor Shift Summary KPI Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
          <div className="bg-white p-3.5 sm:p-4 rounded-2xl shadow-sm border border-slate-200/80 hover:shadow-md hover:border-cyan-300 transition-all flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-cyan-50 text-cyan-700 flex items-center justify-center font-black text-lg shrink-0 border border-cyan-100">
              <i className="fas fa-calendar-alt"></i>
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-bold text-slate-400 block">{dir === 'rtl' ? 'إجمالي المناوبات' : 'Total Shifts'}</span>
              <span className="text-xl font-black text-slate-800">{doctorMonthlyStats.total}</span>
            </div>
          </div>

          <div className="bg-white p-3.5 sm:p-4 rounded-2xl shadow-sm border border-slate-200/80 hover:shadow-md hover:border-amber-300 transition-all flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-black text-lg shrink-0 border border-amber-100">
              <i className="fas fa-sun"></i>
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-bold text-slate-400 block">{dir === 'rtl' ? 'صباحي' : 'Morning'}</span>
              <span className="text-xl font-black text-slate-800">{doctorMonthlyStats.morning}</span>
            </div>
          </div>

          <div className="bg-white p-3.5 sm:p-4 rounded-2xl shadow-sm border border-slate-200/80 hover:shadow-md hover:border-orange-300 transition-all flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center font-black text-lg shrink-0 border border-orange-100">
              <i className="fas fa-cloud-sun"></i>
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-bold text-slate-400 block">{dir === 'rtl' ? 'مسائي' : 'Evening'}</span>
              <span className="text-xl font-black text-slate-800">{doctorMonthlyStats.evening}</span>
            </div>
          </div>

          <div className="bg-white p-3.5 sm:p-4 rounded-2xl shadow-sm border border-slate-200/80 hover:shadow-md hover:border-purple-300 transition-all flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-black text-lg shrink-0 border border-purple-100">
              <i className="fas fa-layer-group"></i>
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-bold text-slate-400 block">{dir === 'rtl' ? 'دوام مقسم' : 'Split/Broken'}</span>
              <span className="text-xl font-black text-slate-800">{doctorMonthlyStats.split}</span>
            </div>
          </div>

          <div className="bg-white p-3.5 sm:p-4 rounded-2xl shadow-sm border border-slate-200/80 hover:shadow-md hover:border-indigo-300 transition-all flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center font-black text-lg shrink-0 border border-indigo-100">
              <i className="fas fa-moon"></i>
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-bold text-slate-400 block">{dir === 'rtl' ? 'ليلي' : 'Night'}</span>
              <span className="text-xl font-black text-slate-800">{doctorMonthlyStats.night}</span>
            </div>
          </div>

          <div className="bg-white p-3.5 sm:p-4 rounded-2xl shadow-sm border border-slate-200/80 hover:shadow-md hover:border-emerald-300 transition-all flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-black text-lg shrink-0 border border-emerald-100">
              <i className="fas fa-mosque"></i>
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-bold text-slate-400 block">{dir === 'rtl' ? 'جمعات' : 'Fridays'}</span>
              <span className="text-xl font-black text-slate-800">{doctorMonthlyStats.friday}</span>
            </div>
          </div>
        </div>

        {/* Main Tabs */}
        <div className="bg-white rounded-2xl shadow-sm p-1.5 flex flex-wrap md:justify-start gap-2 overflow-x-auto no-scrollbar mb-8 border border-slate-200/80">
          {[
            { id: 'schedule', icon: 'fa-calendar-alt', label: dir === 'rtl' ? 'جدول الورديات' : 'My Schedule' },
            { id: 'requests', icon: 'fa-paper-plane', label: dir === 'rtl' ? 'تقديم الطلبات' : 'Submit Requests' },
            { id: 'incoming', icon: 'fa-inbox', label: dir === 'rtl' ? 'الطلبات الواردة' : 'Incoming Requests', badge: incomingSwaps.length },
            { id: 'history', icon: 'fa-history', label: dir === 'rtl' ? 'الأرشيف والسجل' : 'Requests History' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 md:flex-none min-w-fit flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl text-sm font-black transition-all duration-200 relative
              ${activeTab === tab.id
                ? 'bg-gradient-to-r from-teal-800 to-cyan-800 text-white shadow-md shadow-teal-950/20 scale-[1.01]'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}
            >
              <i className={`fas ${tab.icon} ${activeTab === tab.id ? 'text-teal-200' : 'text-slate-400'}`}></i>
              <span>{tab.label}</span>
              {tab.badge ? (
                <span className="bg-rose-500 text-white text-[11px] font-bold px-2 py-0.5 rounded-full border border-white shadow-sm animate-pulse">
                  {tab.badge}
                </span>
              ) : null}
            </button>
          ))}
        </div>

        <div className="animate-fade-in-up">

          {activeTab === 'schedule' && (
            <div className="space-y-6 animate-fade-in">
              {/* Controls Bar */}
              <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center bg-white p-4 rounded-2xl shadow-sm border border-slate-100 gap-4">
                
                {/* View Mode Switcher */}
                <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1.5 rounded-xl">
                    <button 
                        onClick={() => setViewMode('cards')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 ${
                          viewMode === 'cards' 
                            ? 'bg-white shadow text-cyan-700' 
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        <i className="fas fa-ticket-alt"></i>
                        <span>{dir === 'rtl' ? 'كروت الدوام' : 'My Tickets'}</span>
                    </button>

                    <button 
                        onClick={() => setViewMode('doctor')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 ${
                          viewMode === 'doctor' 
                            ? 'bg-white shadow text-teal-700' 
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        <i className="fas fa-user-md"></i>
                        <span>{dir === 'rtl' ? 'جدول الأطباء' : 'Doctor Schedule'}</span>
                    </button>

                    <button 
                        onClick={() => setViewMode('doctorFriday')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 ${
                          viewMode === 'doctorFriday' 
                            ? 'bg-white shadow text-emerald-700' 
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        <i className="fas fa-mosque"></i>
                        <span>{dir === 'rtl' ? 'جمعات الأطباء' : 'Doctor Fridays'}</span>
                    </button>

                    <button 
                        onClick={() => setViewMode('full')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 ${
                          viewMode === 'full' 
                            ? 'bg-white shadow text-purple-700' 
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        <i className="fas fa-table"></i>
                        <span>{dir === 'rtl' ? 'الجدول الشامل' : 'Full Roster'}</span>
                    </button>
                </div>

                {/* Right controls: Print & Month picker */}
                <div className="flex items-center gap-3 self-end lg:self-auto">
                  {viewMode !== 'cards' && (
                    <button 
                      onClick={() => window.print()} 
                      className="bg-slate-800 text-white px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-slate-700 shadow-sm"
                    >
                        <i className="fas fa-print"></i>
                        <span>{dir === 'rtl' ? 'طباعة' : 'Print'}</span>
                    </button>
                  )}

                  <div className="flex items-center gap-2 bg-slate-50 p-1 rounded-xl border border-slate-200">
                    <button onClick={() => {
                        const d = new Date(selectedMonth);
                        d.setMonth(d.getMonth() - 1);
                        setSelectedMonth(d.toISOString().slice(0, 7));
                    }} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-white hover:shadow-sm text-slate-500 transition-all">
                        <i className="fas fa-chevron-right rtl:rotate-180"></i>
                    </button>
                    <input
                      type="month"
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(e.target.value)}
                      className="bg-transparent border-none font-bold text-slate-700 text-sm focus:ring-0 cursor-pointer"
                    />
                    <button onClick={() => {
                        const d = new Date(selectedMonth);
                        d.setMonth(d.getMonth() + 1);
                        setSelectedMonth(d.toISOString().slice(0, 7));
                    }} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-white hover:shadow-sm text-slate-500 transition-all">
                        <i className="fas fa-chevron-left rtl:rotate-180"></i>
                    </button>
                  </div>
                </div>
              </div>

              {/* Personal Notes Card */}
              {isNoteOpen && (
                  <div className="bg-white p-4 rounded-3xl shadow-sm border border-slate-100 mb-6 animate-fade-in-down">
                      <PersonalNotepad />
                  </div>
              )}

              {/* VIEW: Doctor Schedule */}
              {viewMode === 'doctor' && (
                <div className="bg-white rounded-3xl shadow-sm border border-slate-100 p-4 sm:p-6">
                  {loading ? (
                    <Loading />
                  ) : !publishedData ? (
                    <div className="text-center py-20 text-slate-400">
                      <i className="fas fa-file-excel text-4xl mb-4 opacity-50"></i>
                      <p className="font-bold">No Published Schedule found for {selectedMonth}</p>
                      <p className="text-xs mt-2">The supervisor hasn't published the official schedule yet.</p>
                    </div>
                  ) : (
                    <DoctorScheduleView 
                      data={publishedData.doctorData || []} 
                      isEditing={false} 
                      allUsers={users} 
                      publishMonth={publishedData.targetMonth || selectedMonth}
                      onUpdateRow={()=>{}} 
                      onAddRow={()=>{}} 
                      onRemoveRow={()=>{}}
                      columns={publishedData.doctorColumns || []}
                      onUpdateColumn={()=>{}} 
                      onRemoveColumn={()=>{}}
                      searchTerm=""
                      onOpenStaffHistory={(staffName) => setStaffHistoryModal({ isOpen: true, staffName })}
                    />
                  )}
                </div>
              )}

              {/* VIEW: Doctor Friday Schedule */}
              {viewMode === 'doctorFriday' && (
                <div className="bg-white rounded-3xl shadow-sm border border-slate-100 p-4 sm:p-6">
                  {loading ? (
                    <Loading />
                  ) : !publishedData ? (
                    <div className="text-center py-20 text-slate-400">
                      <i className="fas fa-file-excel text-4xl mb-4 opacity-50"></i>
                      <p className="font-bold">No Published Schedule found for {selectedMonth}</p>
                      <p className="text-xs mt-2">The supervisor hasn't published the official schedule yet.</p>
                    </div>
                  ) : (
                    <DoctorFridayScheduleView 
                      data={publishedData.doctorFridayData || []} 
                      isEditing={false} 
                      allUsers={users} 
                      publishMonth={publishedData.targetMonth || selectedMonth}
                      onUpdateRow={()=>{}} 
                      onAddRow={()=>{}} 
                      onRemoveRow={()=>{}}
                      columns={publishedData.doctorFridayColumns || []}
                      onUpdateColumn={()=>{}} 
                      onRemoveColumn={()=>{}}
                      searchTerm=""
                    />
                  )}
                </div>
              )}

              {/* VIEW: Full Visual Schedule */}
              {viewMode === 'full' && (
                <RenderFullVisualSchedule />
              )}

              {/* VIEW: My Tickets (Cards) */}
              {viewMode === 'cards' && (
                  loading ? <Loading /> : scheduleCardsWithTimeline.length === 0 ? (
                    <div className="text-center py-20 bg-white rounded-3xl shadow-sm border border-dashed border-slate-200">
                      <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-300">
                        <i className="fas fa-calendar-times text-3xl"></i>
                      </div>
                      <p className="text-slate-500 font-bold">{t('user.hero.noShift')}</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                      {scheduleCardsWithTimeline.map((item) => {
                        const { sch, analysis, status, dateInfo, isCurrentActive, isCompleted, isNextInTurn } = item;
                        const { isSplit, shiftType, periodBadge, intervals, customNote, detailedDesc, isPP } = analysis;

                        // Timeline styles and distinct status visuals
                        let cardContainerStyle = 'bg-white border-slate-200/90 shadow-sm hover:shadow-xl hover:border-slate-300';
                        let accentBarStyle = isSplit ? 'bg-purple-600' : shiftType === 'night' ? 'bg-indigo-600' : shiftType === 'evening' ? 'bg-orange-500' : shiftType === 'friday' ? 'bg-emerald-600' : 'bg-amber-500';
                        let dateBoxStyle = 'bg-slate-50 text-slate-800 border-slate-200';
                        let footerBgStyle = 'bg-slate-50 border-t border-slate-100';
                        let footerStatusLabel = status.label;
                        let timelineBadge = null;

                        if (isCurrentActive) {
                          cardContainerStyle = 'bg-gradient-to-b from-emerald-50/60 via-white to-white border-emerald-400 ring-2 ring-emerald-500/80 shadow-2xl shadow-emerald-500/15';
                          accentBarStyle = 'bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 h-2';
                          dateBoxStyle = 'bg-gradient-to-br from-emerald-600 to-teal-700 text-white border-emerald-500 shadow-md shadow-emerald-600/25';
                          footerBgStyle = 'bg-emerald-50/80 border-t border-emerald-200';
                          footerStatusLabel = dir === 'rtl' ? '🟢 االأسبوع الحالي' : '🟢 Active Shift • Ongoing';
                          timelineBadge = (
                            <span className="bg-emerald-600 text-white text-[11px] font-black px-3 py-1 rounded-full shadow-md shadow-emerald-600/30 flex items-center gap-1.5 animate-pulse">
                              <span className="relative flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-80"></span>
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
                              </span>
                              <span>{dir === 'rtl' ? 'الأسبوع الحالي' : 'Active This Week'}</span>
                            </span>
                          );
                        } else if (isNextInTurn) {
                          cardContainerStyle = 'bg-gradient-to-b from-amber-50/50 via-white to-white border-amber-400 ring-2 ring-amber-400/90 shadow-xl shadow-amber-400/15';
                          accentBarStyle = 'bg-gradient-to-r from-amber-400 via-orange-400 to-amber-500 h-2';
                          dateBoxStyle = 'bg-gradient-to-br from-amber-500 to-amber-600 text-white border-amber-400 shadow-md shadow-amber-500/25';
                          footerBgStyle = 'bg-amber-50/80 border-t border-amber-200';
                          footerStatusLabel = dir === 'rtl' ? '⏳ المناوبة القادمة' : '⏳ Next In Turn • Upcoming';
                          timelineBadge = (
                            <span className="bg-gradient-to-r from-amber-500 to-amber-600 text-white text-[11px] font-black px-3 py-1 rounded-full shadow-md shadow-amber-500/30 flex items-center gap-1.5">
                              <i className="fas fa-hourglass-half text-[10px]"></i>
                              <span>{dir === 'rtl' ? 'المناوبة القادمة' : 'Next In Turn'}</span>
                            </span>
                          );
                        } else if (isCompleted) {
                          cardContainerStyle = 'bg-slate-50/80 border-slate-200/80 shadow-xs opacity-75 hover:opacity-100 transition-opacity';
                          accentBarStyle = 'bg-slate-300 h-1.5';
                          dateBoxStyle = 'bg-slate-200 text-slate-600 border-slate-300';
                          footerBgStyle = 'bg-slate-100/70 border-t border-slate-200';
                          footerStatusLabel = dir === 'rtl' ? '✔ منتهي  ' : '✔ Completed / Past';
                          timelineBadge = (
                            <span className="bg-slate-200 text-slate-700 text-[10px] font-bold px-2.5 py-0.5 rounded-full border border-slate-300 flex items-center gap-1">
                              <i className="fas fa-check-circle text-emerald-600 text-[10px]"></i>
                              <span>{dir === 'rtl' ? 'منتهي  ' : 'Finished'}</span>
                            </span>
                          );
                        } else {
                          timelineBadge = (
                            <span className="bg-sky-50 text-sky-700 text-[10px] font-bold px-2.5 py-0.5 rounded-full border border-sky-200 flex items-center gap-1">
                              <i className="fas fa-calendar text-sky-500 text-[9px]"></i>
                              <span>{dir === 'rtl' ? 'مجدول' : 'Scheduled'}</span>
                            </span>
                          );
                        }

                        return (
                          <div 
                            key={sch.id} 
                            className={`relative rounded-3xl border overflow-hidden transition-all duration-300 flex flex-col justify-between ${cardContainerStyle}`}
                          >
                            {/* Top colored accent bar */}
                            <div className={`w-full ${accentBarStyle}`}></div>

                            <div className="p-5 sm:p-6 space-y-4 flex-1">
                              {/* Header: Date badge + Timeline status + Period Tags */}
                              <div className="flex items-start justify-between gap-3">
                                {/* Date display */}
                                {dateInfo ? (
                                  <div className="flex items-center gap-3">
                                    <div className={`w-14 h-14 rounded-2xl flex flex-col items-center justify-center font-black text-center shadow-sm shrink-0 border ${dateBoxStyle}`}>
                                      <span className="text-[10px] font-bold uppercase opacity-80 leading-none">
                                        {dir === 'rtl' ? dateInfo.weekdayAr : dateInfo.weekdayEn}
                                      </span>
                                      <span className="text-xl font-black leading-none mt-1">
                                        {dateInfo.dayNum}
                                      </span>
                                    </div>

                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="text-xs font-black text-slate-700">
                                          {dir === 'rtl' ? `${dateInfo.weekdayAr}، ${dateInfo.dayNum} ${dateInfo.monthAr}` : `${dateInfo.weekdayEn}, ${dateInfo.monthEn} ${dateInfo.dayNum}`}
                                        </span>
                                        {timelineBadge}
                                      </div>
                                      <span className="text-[11px] font-bold text-slate-400 block mt-0.5">
                                        {sch.date}
                                      </span>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-3">
                                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-xl shrink-0 border ${
                                      isCurrentActive ? 'bg-emerald-600 text-white border-emerald-500 shadow-md' :
                                      isNextInTurn ? 'bg-amber-500 text-white border-amber-400 shadow-md' :
                                      isCompleted ? 'bg-slate-200 text-slate-600 border-slate-300' :
                                      'bg-cyan-50 text-cyan-700 border-cyan-200'
                                    }`}>
                                      <i className="fas fa-calendar-alt"></i>
                                    </div>
                                    <div>
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="text-xs font-black text-slate-700 block">
                                          {sch.validFrom ? `${sch.validFrom} ➔ ${sch.validTo || 'End of Month'}` : (dir === 'rtl' ? 'مناوبة شهرية' : 'Monthly Schedule')}
                                        </span>
                                        {timelineBadge}
                                      </div>
                                      <span className="text-[10px] font-bold text-slate-400 block mt-0.5">
                                        {selectedMonth}
                                      </span>
                                    </div>
                                  </div>
                                )}

                                {/* Period Badge */}
                                <div className="flex flex-col items-end gap-1.5">
                                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-black border flex items-center gap-1.5 shadow-xs ${periodBadge.bg}`}>
                                    <i className={`fas ${periodBadge.icon} text-[10px]`}></i>
                                    <span>{dir === 'rtl' ? periodBadge.labelAr : periodBadge.labelEn}</span>
                                  </span>

                                  {isPP && (
                                    <span className="bg-amber-400 text-slate-950 font-black text-[9px] px-2 py-0.5 rounded-md border border-amber-500 shadow-xs flex items-center gap-1 tracking-wider uppercase">
                                      <i className="fas fa-procedures text-[9px]"></i>
                                      <span>PP</span>
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Location and station details */}
                              <div className="bg-slate-50/80 rounded-2xl p-4 border border-slate-100">
                                <div className="flex items-start gap-3">
                                  <div className="w-9 h-9 rounded-xl bg-white shadow-xs border border-slate-200 flex items-center justify-center text-cyan-700 shrink-0 mt-0.5">
                                    <i className="fas fa-hospital text-sm"></i>
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                                      {dir === 'rtl' ? 'مكان ومقر المناوبة' : 'Duty Location / Station'}
                                    </span>
                                    <h4 className="text-base sm:text-lg font-black text-slate-800 leading-snug mt-0.5">
                                      {getLocationName(sch)}
                                    </h4>
                                    
                                    {sch.note && !customNote && (
                                      <p className="text-xs font-bold text-slate-600 mt-1 flex items-center gap-1.5">
                                        <i className="fas fa-info-circle text-cyan-600 text-[11px]"></i>
                                        <span>{sch.note}</span>
                                      </p>
                                    )}

                                    {customNote && (
                                      <div className="mt-2 bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-2">
                                        <i className="fas fa-sticky-note text-amber-600"></i>
                                        <span>{customNote}</span>
                                      </div>
                                    )}

                                    {detailedDesc && (
                                      <div className="mt-2 text-xs text-slate-600 font-medium whitespace-pre-wrap leading-relaxed border-s-2 border-cyan-400 ps-2.5">
                                        {detailedDesc}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Shift Timing Section */}
                              <div className="pt-1">
                                {isSplit && intervals.length > 1 ? (
                                  /* Broken / Split Shifts Breakdown - 2 Sleek Cards */
                                  <div className="space-y-2">
                                    <span className="text-[10px] font-black text-purple-700 uppercase tracking-wider block">
                                      {dir === 'rtl' ? 'مواعيد الفترتين (دوام مقسم):' : 'Two-Period Shift Schedule:'}
                                    </span>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      {intervals.map((interval, idx) => (
                                        <div key={idx} className="bg-purple-50/70 border border-purple-200/80 rounded-2xl p-3 flex flex-col justify-between">
                                          <div className="flex items-center justify-between gap-2 mb-1.5">
                                            <span className="text-[11px] font-black text-purple-900 flex items-center gap-1.5">
                                              <i className={`fas ${idx === 0 ? 'fa-sun text-amber-500' : 'fa-moon text-purple-600'} text-xs`}></i>
                                              <span>{dir === 'rtl' ? interval.periodLabelAr : interval.periodLabelEn}</span>
                                            </span>
                                            <span className="w-5 h-5 rounded-full bg-purple-200 text-purple-900 text-[10px] font-black flex items-center justify-center shrink-0">
                                              {idx + 1}
                                            </span>
                                          </div>
                                          <div className="bg-white rounded-xl px-2.5 py-1.5 border border-purple-100 font-mono font-black text-xs text-purple-900 dir-ltr text-center shadow-xs">
                                            {dir === 'rtl' ? interval.formattedAr : interval.formattedEn}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                ) : (
                                  /* Standard shift timing bar */
                                  <div className="space-y-1.5">
                                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                                      {dir === 'rtl' ? 'توقيت المناوبة:' : 'Shift Timing:'}
                                    </span>
                                    {intervals.map((s, i) => (
                                      <div key={i} className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3 flex items-center justify-between gap-3">
                                        <div className="flex items-center gap-2">
                                          <div className="w-7 h-7 rounded-lg bg-cyan-100 text-cyan-800 flex items-center justify-center text-xs">
                                            <i className="far fa-clock"></i>
                                          </div>
                                          <span className="text-xs font-black text-slate-700 dir-ltr font-mono">
                                            {dir === 'rtl' ? s.start12Ar : s.start12}
                                          </span>
                                        </div>

                                        <div className="flex-1 flex items-center justify-center px-2">
                                          <div className="h-0.5 w-full bg-slate-200 relative flex items-center justify-center">
                                            <span className="bg-slate-100 text-slate-500 text-[9px] font-black px-2 py-0.5 rounded-full border border-slate-200">
                                              {dir === 'rtl' ? 'إلى' : 'TO'}
                                            </span>
                                          </div>
                                        </div>

                                        <div className="flex items-center gap-2">
                                          <span className="text-xs font-black text-slate-700 dir-ltr font-mono">
                                            {dir === 'rtl' ? s.end12Ar : s.end12}
                                          </span>
                                          <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center text-xs">
                                            <i className="fas fa-check text-[10px]"></i>
                                          </div>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Card Footer */}
                            <div className={`px-5 py-3 flex items-center justify-between text-xs font-bold ${footerBgStyle}`}>
                              <span className="flex items-center gap-1.5 text-[11px] text-slate-500">
                                <i className="fas fa-ticket-alt text-[10px]"></i>
                                <span>{dir === 'rtl' ? 'تذكرة دوام رسمية' : 'Official Shift Ticket'}</span>
                              </span>
                              <span className="text-xs font-black text-slate-800">
                                {footerStatusLabel}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )
              )}
          </div>
        )}
        
        {activeTab === 'requests' && (
                <div className="space-y-8 animate-fade-in">
                    <div className="grid md:grid-cols-2 gap-8">
                        {/* Swap Request Form */}
                        <div className="bg-white p-6 rounded-3xl shadow-lg border border-indigo-50 relative overflow-hidden">
                             <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-indigo-500 to-purple-500"></div>
                            <h3 className="font-bold text-slate-800 text-lg mb-6 flex items-center gap-2">
                                <span className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center"><i className="fas fa-exchange-alt"></i></span>
                                {t('user.req.swap')}
                            </h3>
                            <form onSubmit={handleSwapSubmit} className="space-y-4 relative z-10">
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-400 mb-1">{t('user.req.type')}</label>
                                        <div className="flex bg-slate-50 p-1 rounded-xl">
                                            <button type="button" onClick={() => setSwapType('day')} className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${swapType === 'day' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-400'}`}>{t('user.req.day')}</button>
                                            <button type="button" onClick={() => setSwapType('month')} className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${swapType === 'month' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-400'}`}>{t('user.req.month')}</button>
                                            <button type="button" onClick={() => setSwapType('period')} className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${swapType === 'period' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-400'}`}>Period</button>
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-400 mb-1">{swapType === 'day' ? 'Date' : swapType === 'month' ? 'Month' : 'Start Date'}</label>
                                        <input 
                                            type={swapType === 'month' ? 'month' : 'date'} 
                                            className="w-full bg-slate-50 border-none rounded-xl text-sm font-bold text-slate-600 py-2.5 focus:ring-2 focus:ring-indigo-100"
                                            value={swapDate}
                                            onChange={e => setSwapDate(e.target.value)}
                                            required
                                        />
                                        {swapType === 'period' && (
                                            <div className="mt-2">
                                                <label className="block text-xs font-bold text-slate-400 mb-1">End Date</label>
                                                <input 
                                                    type="date" 
                                                    className="w-full bg-slate-50 border-none rounded-xl text-sm font-bold text-slate-600 py-2.5 focus:ring-2 focus:ring-indigo-100"
                                                    value={swapEndDate}
                                                    onChange={e => setSwapEndDate(e.target.value)}
                                                    required
                                                />
                                            </div>
                                        )}
                                    </div>
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-slate-500 mb-1.5 flex items-center justify-between">
                                      <span>{t('user.req.colleague')}</span>
                                      <span className="text-[11px] text-teal-700 font-bold bg-teal-50 border border-teal-100 px-2 py-0.5 rounded-lg">
                                        {dir === 'rtl' ? 'أطباء القسم فقط' : 'Department Doctors Only'}
                                      </span>
                                    </label>
                                    <select 
                                        className="w-full bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 p-3 focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition-all"
                                        value={targetUser}
                                        onChange={e => setTargetUser(e.target.value)}
                                        required
                                    >
                                        <option value="">{dir === 'rtl' ? 'اختر طبيباً من أطباء القسم...' : 'Select a department doctor...'}</option>
                                        {departmentDoctors.map(u => (
                                            <option key={u.id} value={u.id}>
                                              {formatDoctorDisplayName(u.name || u.email)} {u.employeeNumber ? `(${u.employeeNumber})` : ''}
                                            </option>
                                        ))}
                                    </select>
                                    {departmentDoctors.length === 0 && (
                                      <p className="text-[11px] text-amber-600 mt-1 font-medium">
                                        {dir === 'rtl' ? 'لا يوجد أطباء آخرون مسجلون بنفس القسم حالياً' : 'No other doctors currently registered in this department'}
                                      </p>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-400 mb-1">{t('notes')}</label>
                                    <textarea 
                                        className="w-full bg-slate-50 border-none rounded-xl text-sm p-3 focus:ring-2 focus:ring-indigo-100 min-h-[80px]"
                                        placeholder="..."
                                        value={swapDetails}
                                        onChange={e => setSwapDetails(e.target.value)}
                                    ></textarea>
                                </div>
                                <button type="submit" className="w-full bg-slate-900 text-white py-3 rounded-xl font-bold shadow-lg shadow-slate-300 hover:bg-slate-800 transition-all active:scale-95">
                                    {t('user.req.send')}
                                </button>
                            </form>
                        </div>

                        <div className="bg-white p-6 rounded-3xl shadow-lg border border-red-50 relative overflow-hidden">
                             <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-rose-500 to-orange-500"></div>
                            <h3 className="font-bold text-slate-800 text-lg mb-6 flex items-center gap-2">
                                <span className="w-8 h-8 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center"><i className="fas fa-umbrella-beach"></i></span>
                                {t('user.req.leave')}
                            </h3>
                            <form onSubmit={handleLeaveSubmit} className="space-y-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="col-span-2">
                                        <label className="block text-xs font-bold text-slate-400 mb-1">{t('user.req.leaveType')}</label>
                                        <select className="w-full bg-slate-50 border-none rounded-xl text-sm font-bold text-slate-600 py-2.5 focus:ring-2 focus:ring-rose-100" value={leaveType} onChange={e => setLeaveType(e.target.value)}>
                                            <option value="Annual">{t('action.annual_leave')}</option>
                                            <option value="Sick">{t('action.sick_leave')}</option>
                                            <option value="Emergency">Emergency Leave</option>
                                            <option value="Unpaid">Unpaid Leave</option>
                                            <option value="1-hour-exit">1-hour exit permission</option>
                                            <option value="Other">Other</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-400 mb-1">{t('user.req.from')}</label>
                                        <input type="date" className="w-full bg-slate-50 border-none rounded-xl text-sm font-bold text-slate-600 py-2.5 focus:ring-2 focus:ring-rose-100" value={leaveStart} onChange={e => setLeaveStart(e.target.value)} required />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-400 mb-1">{t('user.req.to')}</label>
                                        <input type="date" className="w-full bg-slate-50 border-none rounded-xl text-sm font-bold text-slate-600 py-2.5 focus:ring-2 focus:ring-rose-100" value={leaveEnd} onChange={e => setLeaveEnd(e.target.value)} required />
                                    </div>
                                    <div className="col-span-2">
                                        <label className="block text-xs font-bold text-slate-400 mb-1">{t('user.req.duration')}</label>
                                        <input type="text" placeholder="e.g., 5 days" className="w-full bg-slate-50 border-none rounded-xl text-sm font-bold text-slate-600 py-2.5 focus:ring-2 focus:ring-rose-100" value={leaveDuration} onChange={e => setLeaveDuration(e.target.value)} />
                                    </div>
                                    <div className="col-span-2">
                                        <label className="text-xs font-bold text-slate-500 mb-1.5 flex items-center justify-between">
                                          <span>{t('user.req.relievers')}</span>
                                          <span className="text-[11px] text-rose-700 font-bold bg-rose-50 border border-rose-100 px-2 py-0.5 rounded-lg">
                                            {dir === 'rtl' ? 'أطباء القسم فقط' : 'Department Doctors Only'}
                                          </span>
                                        </label>
                                        <select 
                                          multiple 
                                          className="w-full bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 p-2.5 focus:ring-2 focus:ring-rose-500 focus:border-rose-500 min-h-[110px] transition-all" 
                                          value={relieverIds} 
                                          onChange={e => {
                                            const selected = Array.from(e.target.selectedOptions, option => option.value);
                                            setRelieverIds(selected);
                                          }}
                                        >
                                            {departmentDoctors.map(u => (
                                                <option key={u.id} value={u.id} className="py-1 px-2 rounded hover:bg-slate-100">
                                                  {formatDoctorDisplayName(u.name || u.email)} {u.employeeNumber ? `(${u.employeeNumber})` : ''}
                                                </option>
                                            ))}
                                        </select>
                                        <p className="text-[10px] text-slate-400 mt-1">{t('user.req.holdCtrl')}</p>
                                    </div>
                                    <div className="col-span-2">
                                        <label className="block text-xs font-bold text-slate-400 mb-1">Select Manager</label>
                                        {currentUserData?.managerId ? (
                                            <div className="bg-slate-50 p-3 rounded-xl text-sm font-bold text-slate-600 border border-slate-100 flex items-center justify-between">
                                                <span>{users.find(u => u.id === currentUserData.managerId)?.name || 'Assigned Manager'}</span>
                                                <span className="text-[10px] bg-indigo-100 text-indigo-600 px-2 py-0.5 rounded-full">Assigned</span>
                                            </div>
                                        ) : (
                                            <select className="w-full bg-slate-50 border-none rounded-xl text-sm font-bold text-slate-600 py-2.5 focus:ring-2 focus:ring-rose-100" value={selectedManagerId} onChange={e => setSelectedManagerId(e.target.value)}>
                                                <option value="">Select Manager...</option>
                                                {departmentManagers.map(u => (
                                                    <option key={u.id} value={u.id}>{u.name || u.email}</option>
                                                ))}
                                            </select>
                                        )}
                                    </div>
                                    <div className="col-span-2">
                                        <label className="block text-xs font-bold text-slate-400 mb-1">Select Supervisor</label>
                                        {currentUserData?.supervisorId ? (
                                            <div className="bg-slate-50 p-3 rounded-xl text-sm font-bold text-slate-600 border border-slate-100 flex items-center justify-between">
                                                <span>{users.find(u => u.id === currentUserData.supervisorId)?.name || 'Assigned Supervisor'}</span>
                                                <span className="text-[10px] bg-emerald-100 text-emerald-600 px-2 py-0.5 rounded-full">Assigned</span>
                                            </div>
                                        ) : (
                                            <select className="w-full bg-slate-50 border-none rounded-xl text-sm font-bold text-slate-600 py-2.5 focus:ring-2 focus:ring-rose-100" value={selectedSupervisorId} onChange={e => setSelectedSupervisorId(e.target.value)}>
                                                <option value="">Select Supervisor...</option>
                                                {departmentManagers.map(u => (
                                                    <option key={u.id} value={u.id}>{u.name || u.email}</option>
                                                ))}
                                            </select>
                                        )}
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-400 mb-1">{t('user.req.dateHired')}</label>
                                        <input type="date" className="w-full bg-slate-50 border-none rounded-xl text-sm font-bold text-slate-600 py-2.5 focus:ring-2 focus:ring-rose-100" value={dateHired} onChange={e => setDateHired(e.target.value)} />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-400 mb-1">{t('user.req.dueDateForLeave')}</label>
                                        <input type="date" className="w-full bg-slate-50 border-none rounded-xl text-sm font-bold text-slate-600 py-2.5 focus:ring-2 focus:ring-rose-100" value={dueDateForLeave} onChange={e => setDueDateForLeave(e.target.value)} />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-400 mb-1">{t('user.req.reason')}</label>
                                    <textarea className="w-full bg-slate-50 border-none rounded-xl text-sm p-3 focus:ring-2 focus:ring-rose-100 min-h-[80px]" placeholder="..." value={leaveReason} onChange={e => setLeaveReason(e.target.value)} required></textarea>
                                </div>
                                <button type="submit" className="w-full bg-white border-2 border-slate-100 text-slate-600 py-3 rounded-xl font-bold hover:bg-slate-50 hover:text-rose-600 hover:border-rose-100 transition-all active:scale-95">
                                    {t('user.req.apply')}
                                </button>
                            </form>
                        </div>
                    </div>
                </div>
            )}

            {activeTab === 'incoming' && (
                <div className="space-y-4 animate-fade-in">
                  {incomingSwaps.length === 0 ? (
                    <div className="text-center py-20 bg-white rounded-3xl border-2 border-dashed border-slate-100">
                        <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-300">
                            <i className="fas fa-inbox text-3xl"></i>
                        </div>
                        <p className="text-slate-400 font-bold">{t('user.incoming.empty')}</p>
                    </div>
                  ) : (
                    incomingSwaps.map(req => (
                      <div key={req.id} className="bg-white p-6 rounded-3xl shadow-sm border border-indigo-50 flex flex-col md:flex-row justify-between items-center gap-6 relative overflow-hidden group">
                        <div className="absolute left-0 top-0 bottom-0 w-1 bg-indigo-500 group-hover:w-2 transition-all"></div>
                        <div className="flex items-center gap-4 pl-4">
                            <div className="w-12 h-12 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center text-xl font-bold shadow-sm">
                                {req.fromUser.name.charAt(0)}
                            </div>
                            <div>
                                <h4 className="font-bold text-slate-800 text-lg">{req.fromUser.name}</h4>
                                <p className="text-sm text-slate-500">{t('user.req.swap')} • <span className="font-mono bg-slate-100 px-2 rounded text-slate-600">{req.startDate}</span></p>
                                {req.details && <p className="text-xs text-slate-400 mt-1 italic">"{req.details}"</p>}
                            </div>
                        </div>
                        <div className="flex gap-3 w-full md:w-auto">
                            <button onClick={() => handleSwapAction(req.id, 'approved')} className="flex-1 md:flex-none bg-emerald-500 text-white px-6 py-2.5 rounded-xl font-bold shadow-lg shadow-emerald-200 hover:bg-emerald-600 transition-all">
                                {t('user.incoming.accept')} <i className="fas fa-check ml-2"></i>
                            </button>
                            <button onClick={() => handleSwapAction(req.id, 'rejected')} className="flex-1 md:flex-none bg-white border border-red-200 text-red-500 px-6 py-2.5 rounded-xl font-bold hover:bg-red-50 transition-all">
                                {t('sup.reject')} <i className="fas fa-times ml-2"></i>
                            </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
            )}

            {activeTab === 'history' && (
                <div className="bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden animate-fade-in">
                    {/* ... History Filter & Table ... */}
                    <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-4 items-center">
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-400 uppercase">Filter By:</span>
                            <select className="bg-white border-none rounded-lg text-xs font-bold text-slate-600 py-1.5 focus:ring-0" value={histFilterType} onChange={e => setHistFilterType(e.target.value as any)}>
                                <option value="all">All Types</option>
                                <option value="swap">Swaps</option>
                                <option value="leave">Leaves</option>
                            </select>
                        </div>
                        <div className="flex items-center gap-2">
                            <select className="bg-white border-none rounded-lg text-xs font-bold text-slate-600 py-1.5 focus:ring-0" value={histFilterStatus} onChange={e => setHistFilterStatus(e.target.value as any)}>
                                <option value="all">All Status</option>
                                <option value="approved">Approved</option>
                                <option value="pending">Pending</option>
                                <option value="rejected">Rejected</option>
                            </select>
                        </div>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-white text-slate-500 font-bold border-b border-slate-100">
                                <tr>
                                    <th className="p-4 w-10"></th>
                                    <th className="p-4">{t('user.req.type')}</th>
                                    <th className="p-4">{t('details')}</th>
                                    <th className="p-4">{t('date')}</th>
                                    <th className="p-4 text-center">{t('status')}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50">
                                {filteredHistory.map(item => (
                                    <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                                        <td className="p-4 text-center">
                                            <div className={`w-2 h-2 rounded-full ${item.status.includes('approved') ? 'bg-emerald-500' : item.status.includes('rejected') ? 'bg-red-500' : 'bg-amber-500'}`}></div>
                                        </td>
                                        <td className="p-4">
                                            <span className={`px-2 py-1 rounded text-xs font-bold uppercase ${item.rawType === 'swap' ? 'bg-indigo-50 text-indigo-600' : 'bg-rose-50 text-rose-600'}`}>
                                                {item.rawType === 'swap' ? (item.isOutgoing ? 'Sent Swap' : 'Received Swap') : 'Leave'}
                                            </span>
                                        </td>
                                        <td className="p-4 text-slate-600 font-medium">
                                            {item.details}
                                        </td>
                                        <td className="p-4 font-mono text-xs text-slate-500">
                                            {item.date}
                                        </td>
                                        <td className="p-4 text-center">
                                            <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wide border ${
                                                item.status.includes('approved') ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 
                                                item.status.includes('rejected') ? 'bg-red-50 text-red-600 border-red-100' : 
                                                'bg-amber-50 text-amber-600 border-amber-100'
                                            }`}>
                                                {item.status === 'approvedByUser' ? 'Waiting Supervisor' : item.status}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

        </div>

      <Modal isOpen={confirmModal.isOpen} onClose={() => setConfirmModal({...confirmModal, isOpen: false})} title={confirmModal.title}>
          <div className="space-y-4">
              <p className="text-slate-600 font-medium">{confirmModal.message}</p>
              <div className="flex gap-3 pt-2">
                  <button onClick={confirmModal.onConfirm} className="flex-1 bg-slate-900 text-white py-2.5 rounded-xl font-bold shadow-lg hover:bg-slate-800 transition-all">{t('confirm')}</button>
                  <button onClick={() => setConfirmModal({...confirmModal, isOpen: false})} className="flex-1 bg-slate-100 text-slate-600 py-2.5 rounded-xl font-bold hover:bg-slate-200 transition-all">{t('cancel')}</button>
              </div>
          </div>
      </Modal>

        {/* 9. Floating On Shift Monitor Capsule */}
        <div className={`fixed bottom-4 ${dir === 'rtl' ? 'left-3 sm:left-5' : 'right-3 sm:right-5'} z-[10010] transition-all duration-300 ${onShiftNow.length > 0 || isShiftWidgetOpen ? 'translate-y-0 opacity-100' : 'translate-y-20 opacity-0 pointer-events-none'}`}>
            <div className={`backdrop-blur-2xl transition-all duration-300 overflow-hidden ${
                isDark 
                    ? 'bg-slate-900/95 shadow-[0_15px_35px_rgba(0,0,0,0.85)] border border-slate-700/80' 
                    : 'bg-white/95 shadow-[0_15px_35px_rgba(0,0,0,0.15)] border border-slate-300'
            } ${isShiftWidgetOpen ? 'rounded-2xl w-[calc(100vw-24px)] sm:w-72 max-w-[280px]' : 'rounded-full hover:scale-105'}`}>
                
                <div 
                    onClick={() => setIsShiftWidgetOpen(!isShiftWidgetOpen)}
                    className={`cursor-pointer flex items-center justify-between select-none ${
                        isShiftWidgetOpen 
                            ? (isDark ? 'p-2.5 bg-slate-950/80 border-b border-white/10' : 'p-2.5 bg-slate-100 border-b border-slate-200') 
                            : (isDark ? 'px-3.5 py-2 bg-slate-900 border border-slate-700 text-white shadow-xl' : 'px-3.5 py-2 bg-slate-900 text-white shadow-xl')
                    }`}
                >
                    <div className="flex items-center gap-2">
                        <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 bg-emerald-400"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500 shadow-[0_0_8px_#10b981]"></span>
                        </span>
                        <h4 className={`font-black text-xs uppercase tracking-wider ${isDark ? 'text-white' : (isShiftWidgetOpen ? 'text-slate-900' : 'text-white')}`}>
                            {t('dash.onShift') || 'المناوبون الآن'}
                        </h4>
                    </div>
                    
                    {isShiftWidgetOpen ? (
                        <i className={`fas fa-chevron-down text-[10px] ${isDark ? 'text-white/50' : 'text-slate-400'}`}></i>
                    ) : (
                        <span className="ml-2 rtl:ml-0 rtl:mr-2 text-[10px] font-mono font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded-full">
                            {onShiftNow.length}
                        </span>
                    )}
                </div>
                
                {isShiftWidgetOpen && (
                    <div className="flex flex-col">
                        {/* Filter Toggle */}
                        <div className={`flex p-1.5 border-b gap-1 ${isDark ? 'bg-slate-950/50 border-white/10' : 'bg-slate-50 border-slate-200'}`}>
                            <button 
                                onClick={(e) => { e.stopPropagation(); setShiftFilterMode('present'); }} 
                                className={`flex-1 py-1 text-[9px] font-bold rounded-lg transition-all cursor-pointer ${
                                    shiftFilterMode === 'present' 
                                        ? 'bg-emerald-500 text-slate-950 font-black shadow-xs' 
                                        : (isDark ? 'text-white/60 hover:text-white hover:bg-white/5' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60')
                                }`}
                            >
                                <i className="fas fa-check-circle mr-0.5"></i> {t('dash.filterActive') || 'الحاضرون الآن'}
                            </button>
                            <button 
                                onClick={(e) => { e.stopPropagation(); setShiftFilterMode('all'); }} 
                                className={`flex-1 py-1 text-[9px] font-bold rounded-lg transition-all cursor-pointer ${
                                    shiftFilterMode === 'all' 
                                        ? 'bg-cyan-500 text-slate-950 font-black shadow-xs' 
                                        : (isDark ? 'text-white/60 hover:text-white hover:bg-white/5' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60')
                                }`}
                            >
                                <i className="fas fa-list mr-0.5"></i> {t('dash.filterAll') || 'كل المجدولين'}
                            </button>
                        </div>

                        <div className="space-y-1 max-h-[220px] overflow-y-auto custom-scrollbar-dark p-2">
                            {onShiftNow.length === 0 ? (
                                <div className={`text-center py-4 text-[11px] font-bold ${isDark ? 'text-white/40' : 'text-slate-400'}`}>
                                    {t('dash.noActiveStaff') || 'لا يوجد أطباء أو مناوبون حالياً'}
                                </div>
                            ) : (
                                onShiftNow.map((p, i) => (
                                    <div key={i} className={`flex items-center justify-between p-2 rounded-xl transition-colors border ${
                                        p.role === 'doctor' 
                                            ? (isDark ? 'bg-cyan-950/30 border-cyan-500/30' : 'bg-cyan-50 border-cyan-200') 
                                            : (isDark ? 'bg-white/5 border-white/5 hover:bg-white/10' : 'bg-slate-50 border-slate-200 hover:bg-slate-100')
                                    }`}>
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-1">
                                                <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${p.isPresent ? 'bg-emerald-500 shadow-[0_0_6px_#10b981] animate-pulse' : (isDark ? 'bg-white/30' : 'bg-slate-300')}`}></div>
                                                <span className={`font-bold text-[11px] truncate max-w-[110px] ${
                                                    p.role === 'doctor' 
                                                        ? (isDark ? 'text-cyan-200' : 'text-cyan-800') 
                                                        : (isDark ? 'text-white' : 'text-slate-800')
                                                }`}>
                                                    {p.name}
                                                </span>
                                                {p.role === 'doctor' && <i className="fas fa-user-md text-[9px] text-cyan-500 shrink-0"></i>}
                                                {p.isPP && (
                                                    <span className="shrink-0 text-[7px] bg-yellow-400 text-black px-1 rounded font-black border border-yellow-600" title="Portable & Procedure">
                                                        PP
                                                    </span>
                                                )}
                                            </div>
                                            <span className={`text-[9px] block truncate max-w-[130px] pl-2 rtl:pl-0 rtl:pr-2 mt-0.5 ${isDark ? 'text-white/40' : 'text-slate-500'}`}>{p.location}</span>
                                        </div>
                                        <div className="flex flex-col items-end gap-0.5 shrink-0 pl-1.5 rtl:pl-0 rtl:pr-1.5">
                                            <div className={`text-[8px] px-1.5 py-0.5 rounded font-mono whitespace-nowrap ${
                                                isDark ? 'bg-black/40 text-slate-300' : 'bg-slate-200/70 text-slate-700'
                                            }`}>
                                                {p.time}
                                            </div>
                                            <div className="flex items-center gap-1">
                                                {p.isPresent ? (
                                                    <span className="text-[7px] font-bold text-emerald-600 bg-emerald-50 px-1 py-0.2 rounded border border-emerald-100 flex items-center gap-0.5">
                                                        <i className="fas fa-check-circle text-[6px]"></i> {t('status.in') || 'حاضر'}
                                                    </span>
                                                ) : (
                                                    <span className={`text-[7px] font-bold px-1 py-0.2 rounded border ${
                                                        isDark ? 'text-white/40 bg-white/5 border-white/10' : 'text-slate-400 bg-slate-50 border-slate-100'
                                                    }`}>
                                                        {t('status.notyet') || 'لم يحضر'}
                                                    </span>
                                                )}
                                                {p.phone && (
                                                    <a 
                                                        href={`tel:${p.phone}`}
                                                        className="w-4 h-4 flex items-center justify-center rounded bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/40 border border-emerald-500/30 transition-colors cursor-pointer"
                                                        title={t('dash.call') || 'اتصال'}
                                                    >
                                                        <i className="fas fa-phone text-[8px]"></i>
                                                    </a>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>

        </div>

        {/* 6-Month Rotation History Modal */}
        {staffHistoryModal.isOpen && (
            <StaffSixMonthHistoryModal 
                isOpen={staffHistoryModal.isOpen}
                onClose={() => setStaffHistoryModal({ isOpen: false, staffName: '' })}
                user={staffHistoryModal.userObj || users.find(u => u.name === staffHistoryModal.staffName || u.email === staffHistoryModal.staffName || u.id === staffHistoryModal.staffName) || currentUserData}
                allUsers={users}
                locations={locations.map(l => ({ ...l, id: l.id, name: l.name || '' })) as any}
                monthlyPublishes={allMonthlyPublishes}
                schedules={currentSchedules}
                leaveRequests={leaveHistory}
                selectedDepartmentId={selectedDepartmentId}
                initialReferenceMonth={selectedMonth}
                isDark={false}
                dir={dir}
            />
        )}

        {/* Confirm Modal */}
        {confirmModal.isOpen && (
            <Modal isOpen={confirmModal.isOpen} onClose={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))} title={confirmModal.title}>
                <div className="p-4 space-y-4">
                    <p className="text-slate-600 font-bold">{confirmModal.message}</p>
                    <div className="flex justify-end gap-2 pt-2">
                        <button 
                            onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100"
                        >
                            Cancel
                        </button>
                        <button 
                            onClick={() => {
                                confirmModal.onConfirm();
                                setConfirmModal(prev => ({ ...prev, isOpen: false }));
                            }}
                            className="px-4 py-2 rounded-xl text-xs font-bold bg-red-600 text-white hover:bg-red-700 shadow-md"
                        >
                            Confirm
                        </button>
                    </div>
                </div>
            </Modal>
        )}
    </div>
  );
};

export default DoctorDashboard;
