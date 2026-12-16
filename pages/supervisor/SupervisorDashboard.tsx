
// ... existing imports
import React, { useState, useEffect, useMemo } from 'react';
import { db, auth } from '../../firebase';
import { db as certDb } from '../../firebaseData';
// @ts-ignore
import { collection, query, where, getDocs, orderBy, limit, Timestamp, addDoc, writeBatch, doc, QuerySnapshot, DocumentData, onSnapshot } from 'firebase/firestore';
import { User, SwapRequest, LeaveRequest, AttendanceLog, Schedule } from '../../types';
import { isOperationalStaff, getOperationalStaffList } from '../../utils/staffUtils';
import Toast from '../../components/Toast';
import Modal from '../../components/Modal';
import { useLanguage } from '../../contexts/LanguageContext';
import { useTheme } from '../../contexts/ThemeContext';
import { PrintHeader } from '../../components/PrintLayout';
// @ts-ignore
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useDepartment } from '../../contexts/DepartmentContext';
import { UserRole } from '../../types';

interface DashboardAlert {
    id: string;
    title: string;
    subtitle: string;
    date: string;
    type: 'warning' | 'danger';
    link: string;
    icon: string;
}

const convertTo24Hour = (timeStr: string): string | null => {
    if (!timeStr) return null;
    let s = timeStr.toLowerCase().trim();
    if (/^\d{1,2}$/.test(s)) return `${s.padStart(2, '0')}:00`;
    s = s.replace(/(\d+)\.(\d+)/, '$1:$2');
    if (s.match(/\b12\s*:?\s*0{0,2}\s*mn\b/) || s.includes('midnight')) return '24:00';
    if (s.match(/\b12\s*:?\s*0{0,2}\s*n\b/) || s.includes('noon')) return '12:00';
    let modifier = null;
    if (s.includes('pm')) modifier = 'pm'; else if (s.includes('am')) modifier = 'am';
    const cleanTime = s.replace(/[^\d:]/g, ''); 
    const parts = cleanTime.split(':');
    if (parts.length === 0) return null;
    let h = parseInt(parts[0], 10);
    let m = parts[1] ? parseInt(parts[1], 10) : 0;
    if (modifier) { if (modifier === 'pm' && h < 12) h += 12; if (modifier === 'am' && h === 12) h = 0; }
    if (h === 24) return '24:00';
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
};

const parseMultiShifts = (text: string) => {
    if (!text) return [];
    let cleanText = text.trim();
    const segments = cleanText.split(/[\/,]|\s+and\s+|&|\s+(?=\d{1,2}(?::\d{2})?\s*(?:am|pm|mn|noon))/i);
    const shifts: { start: string, end: string }[] = [];
    segments.forEach(seg => {
        const trimmed = seg.trim();
        const rangeParts = trimmed.replace(/[()]/g, '').split(/\s*(?:[-–—]|\bto\b)\s*/i);
        if (rangeParts.length >= 2) {
            const startStr = rangeParts[0].trim();
            const endStr = rangeParts[rangeParts.length - 1].trim(); 
            const s = convertTo24Hour(startStr);
            const e = convertTo24Hour(endStr);
            if (s && e) shifts.push({ start: s, end: e });
        }
    });
    return shifts;
};

// Expanded Regex to match (PP), [PP], {PP} or standalone PP
const ppRegex = /(?:\(|\[|\{)\s*pp\s*(?:\)|\]|\})|(?:\bPP\b)/i;

const SupervisorDashboard: React.FC = () => {
  const { t, dir } = useLanguage();
  const { isDark } = useTheme();
  const navigate = useNavigate();
  const { role: authRole, permissions } = useAuth();
  const { selectedDepartmentId, departments } = useDepartment();
  
  const canAccess = (feature: string) => {
      if (authRole === UserRole.ADMIN) return true;
      if (!permissions) return true; // Legacy users
      return permissions.includes(feature);
  };

  const [users, setUsers] = useState<User[]>([]);
  const [swapRequestsCount, setSwapRequestsCount] = useState(0);
  const [leaveRequestsCount, setLeaveRequestsCount] = useState(0);
  const [openShiftsCount, setOpenShiftsCount] = useState(0);
  const [todayApptCount, setTodayApptCount] = useState(0);
  const [todayLogs, setTodayLogs] = useState<AttendanceLog[]>([]);
  const [allTodayLogs, setAllTodayLogs] = useState<AttendanceLog[]>([]); // For logic calculation
  
  // Who's on Shift State
  const [onShiftNow, setOnShiftNow] = useState<{name: string, location: string, time: string, role?: string, phone?: string, isPresent: boolean, isPP: boolean}[]>([]);
  const [isShiftWidgetOpen, setIsShiftWidgetOpen] = useState(false);
  const [shiftFilterMode, setShiftFilterMode] = useState<'present' | 'all'>('present'); // 'present' = active only, 'all' = everyone scheduled
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  
  const [selectedEmpForAction, setSelectedEmpForAction] = useState('');
  const [feedbackModal, setFeedbackModal] = useState<{isOpen: boolean, type: 'kudos' | 'flag', userId: string}>({
      isOpen: false, type: 'kudos', userId: ''
  });
  const [feedbackForm, setFeedbackForm] = useState({ message: '', category: '' });
  const [toast, setToast] = useState<{msg: string, type: 'success' | 'info' | 'error', duration?: number} | null>(null);
  const [alerts, setAlerts] = useState<DashboardAlert[]>([]);

  const currentAdminName = localStorage.getItem('username') || 'Admin';
  const currentAdminId = auth.currentUser?.uid;

  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // --- Data Loading (Overview Only) ---
  useEffect(() => {
      if (!auth.currentUser) return;
      // 1. Users Count & List
      const qUsers = query(collection(db, 'users'));
      getDocs(qUsers).then(snap => {
          const fetchedUsers = snap.docs.map(d => ({id: d.id, ...d.data()} as User));
          let filtered = fetchedUsers.filter(u => isOperationalStaff(u, departments));
          
          if (authRole === UserRole.SUPERVISOR) {
              filtered = filtered.filter(u => u.departmentId === selectedDepartmentId || u.supervisorId === currentAdminId);
          } else if (authRole === UserRole.MANAGER) {
              filtered = filtered.filter(u => u.departmentId === selectedDepartmentId || u.managerId === currentAdminId);
          } else if (authRole === UserRole.ADMIN && selectedDepartmentId) {
              filtered = filtered.filter(u => u.departmentId === selectedDepartmentId);
          }
          
          setUsers(filtered);
      }).catch(err => console.warn('Users fetch error:', err));

      // 2. Pending Requests Counts
      let unsubSwaps: any;
      let unsubLeavesSup: any;
      let unsubLeavesMan: any;
      let unsubMarket: any;
      let unsubAppt: any;

      let qSwaps;
      if (!selectedDepartmentId) {
          qSwaps = query(collection(db, 'swapRequests'), where('status', '==', 'approvedByUser'));
      } else {
          qSwaps = query(collection(db, 'swapRequests'), where('status', '==', 'approvedByUser'), where('departmentId', '==', selectedDepartmentId));
      }
      unsubSwaps = onSnapshot(qSwaps, (snap: QuerySnapshot<DocumentData>) => setSwapRequestsCount(snap.size), (err) => console.warn('Swaps listener error:', err));

      const role = localStorage.getItem('role');
      
      let qLeavesSup;
      if (!selectedDepartmentId) {
          qLeavesSup = query(collection(db, 'leaveRequests'), where('status', '==', 'pending_supervisor'));
      } else {
          qLeavesSup = query(collection(db, 'leaveRequests'), where('status', '==', 'pending_supervisor'), where('departmentId', '==', selectedDepartmentId));
      }

      let supCount = 0;
      let manCount = 0;
      const updateLeaveCount = () => setLeaveRequestsCount(supCount + manCount);

      unsubLeavesSup = onSnapshot(qLeavesSup, (snap: QuerySnapshot<DocumentData>) => {
          supCount = snap.size;
          updateLeaveCount();
      }, (err) => console.warn('Leaves supervisor listener error:', err));

      let qLeavesMan;
      if (!selectedDepartmentId) {
          qLeavesMan = query(collection(db, 'leaveRequests'), where('status', '==', 'pending_manager'));
      } else {
          qLeavesMan = query(collection(db, 'leaveRequests'), where('status', '==', 'pending_manager'), where('departmentId', '==', selectedDepartmentId));
      }
      
      unsubLeavesMan = onSnapshot(qLeavesMan, (snap: QuerySnapshot<DocumentData>) => {
          manCount = snap.size;
          updateLeaveCount();
      }, (err) => console.warn('Leaves manager listener error:', err));

      let qMarket;
      if (!selectedDepartmentId) {
          qMarket = query(collection(db, 'openShifts'), where('status', '==', 'claimed'));
      } else {
          qMarket = query(collection(db, 'openShifts'), where('status', '==', 'claimed'), where('departmentId', '==', selectedDepartmentId));
      }
      unsubMarket = onSnapshot(qMarket, (snap: QuerySnapshot<DocumentData>) => setOpenShiftsCount(snap.size), (err) => console.warn('Market listener error:', err));

      // 3. Today's Appointments
      const todayDate = new Date().toISOString().split('T')[0];
      const qAppt = query(collection(db, 'appointments'), where('date', '==', todayDate));
      unsubAppt = onSnapshot(qAppt, (snap: QuerySnapshot<DocumentData>) => setTodayApptCount(snap.size), (err) => console.warn('Appointments listener error:', err));

      // 4. Live Logs (Fetch ALL for today to calculate presence)
      let qLogs;
      if (!selectedDepartmentId) {
          qLogs = query(collection(db, 'attendance_logs'), where('date', '==', todayDate)); 
      } else {
          qLogs = query(collection(db, 'attendance_logs'), where('date', '==', todayDate), where('departmentId', '==', selectedDepartmentId));
      }
      getDocs(qLogs).then((snap: QuerySnapshot<DocumentData>) => {
          const logs = snap.docs.map(d => d.data() as AttendanceLog);
          // Sort for the feed
          const sortedLogs = [...logs].sort((a,b) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));
          setTodayLogs(sortedLogs.slice(0, 20)); // Limit feed display
          setAllTodayLogs(logs); // Keep all for logic
      }).catch(err => console.warn('Logs fetch error:', err));

      // 5. Schedules for "Who is on shift" - UPDATED to fetch surrounding months
      const now = new Date();
      const currentMonth = now.toISOString().slice(0, 7);
      
      const prevMonthDate = new Date(now);
      prevMonthDate.setMonth(now.getMonth() - 1);
      const prevMonth = prevMonthDate.toISOString().slice(0, 7);

      const nextMonthDate = new Date(now);
      nextMonthDate.setMonth(now.getMonth() + 1);
      const nextMonth = nextMonthDate.toISOString().slice(0, 7);

      let qSch;
      if (!selectedDepartmentId) {
          qSch = query(collection(db, 'schedules'), where('month', 'in', [prevMonth, currentMonth, nextMonth]));
      } else {
          qSch = query(collection(db, 'schedules'), where('month', 'in', [prevMonth, currentMonth, nextMonth]), where('departmentId', '==', selectedDepartmentId));
      }
      getDocs(qSch).then(snap => {
          setSchedules(snap.docs.map(d => d.data() as Schedule));
      });

      return () => {
          if (unsubSwaps) unsubSwaps();
          if (unsubLeavesSup) unsubLeavesSup();
          if (unsubLeavesMan) unsubLeavesMan();
          if (unsubMarket) unsubMarket();
          if (unsubAppt) unsubAppt();
      };
  }, [refreshTrigger, currentAdminId]);

  // --- Fetch Expiry Alerts ---
  useEffect(() => {
      if (users.length === 0) return;

      const fetchAlerts = async () => {
          const newAlerts: DashboardAlert[] = [];
          const today = new Date();
          const thirtyDaysFromNow = new Date();
          thirtyDaysFromNow.setDate(today.getDate() + 30);

          const checkExpiry = (dateStr: string | undefined, title: string, subtitle: string, link: string, icon: string) => {
              if (!dateStr) return;
              const expiry = new Date(dateStr);
              if (isNaN(expiry.getTime())) return;

              if (expiry < today) {
                  newAlerts.push({ id: Math.random().toString(), title, subtitle, date: dateStr, type: 'danger', link, icon });
              } else if (expiry <= thirtyDaysFromNow) {
                  newAlerts.push({ id: Math.random().toString(), title, subtitle, date: dateStr, type: 'warning', link, icon });
              }
          };

          try {
              // 1. Employee Certificates
              const empSnap = await getDocs(collection(certDb, 'employee_records'));
              empSnap.forEach(doc => {
                  const data = doc.data();
                  const userName = users.find(u => u.id === doc.id)?.name || 'Employee';
                  
                  checkExpiry(data.licenseExpiry, 'License Expiry', userName, '/supervisor/employees', 'fa-id-card');
                  checkExpiry(data.registrationExpiry, 'Registration Expiry', userName, '/supervisor/employees', 'fa-file-contract');
                  checkExpiry(data.nrrcExpiry, 'NRRC Expiry', userName, '/supervisor/employees', 'fa-radiation');
                  
                  if (data.documents && Array.isArray(data.documents)) {
                      data.documents.forEach((d: any) => {
                          if (d.expiryDate) {
                              checkExpiry(d.expiryDate, `Document: ${d.name}`, userName, '/supervisor/employees', 'fa-file-alt');
                          }
                      });
                  }
              });

              // 2. Device Inventory
              const devSnap = await getDocs(collection(certDb, 'inventory_devices'));
              devSnap.forEach(doc => {
                  const data = doc.data();
                  checkExpiry(data.maintDate, 'Device PPM Expiry', data.name || `Device ${data.serial}`, '/supervisor/devices', 'fa-tools');
                  checkExpiry(data.qualDate, 'Device QA Expiry', data.name || `Device ${data.serial}`, '/supervisor/devices', 'fa-microscope');
              });

              // 3. FMS Reports
              const fmsSnap = await getDocs(collection(certDb, 'fms_reports'));
              fmsSnap.forEach(doc => {
                  const data = doc.data();
                  if (data.items && data.items.length > 0) {
                      const sortedItems = data.items.sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime());
                      const latestDate = sortedItems[0].date;
                      checkExpiry(latestDate, 'FMS Report Expiry', data.name || 'Report', '/supervisor/fms', 'fa-fire-extinguisher');
                  }
              });

              // 4. Room Reports
              const roomSnap = await getDocs(collection(certDb, 'room_reports'));
              roomSnap.forEach(doc => {
                  const data = doc.data();
                  if (data.surveyDate) {
                      const expiry = new Date(data.surveyDate);
                      expiry.setFullYear(expiry.getFullYear() + 1); // 1 year validity
                      checkExpiry(expiry.toISOString().split('T')[0], 'Room Survey Expiry', `Room ${data.number}`, '/supervisor/rooms', 'fa-door-open');
                  }
              });

              // Sort alerts: danger first, then warning, then by date
              newAlerts.sort((a, b) => {
                  if (a.type === 'danger' && b.type === 'warning') return -1;
                  if (a.type === 'warning' && b.type === 'danger') return 1;
                  return new Date(a.date).getTime() - new Date(b.date).getTime();
              });

              setAlerts(newAlerts);
          } catch (error) {
              console.error("Error fetching alerts:", error);
          }
      };

      fetchAlerts();
  }, [users]);

  // --- On Shift Logic (Updated for Presence) ---
  useEffect(() => {
      if (schedules.length === 0 || users.length === 0) return;

      const now = new Date();
      const currentDayStr = now.toISOString().split('T')[0];
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      const dayOfWeek = now.getDay();
      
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

      // Determine who is physically present based on logs
      const presentUserIds = new Set<string>();
      
      // Group logs by user
      const logsByUser: Record<string, AttendanceLog[]> = {};
      allTodayLogs.forEach(log => {
          if(!logsByUser[log.userId]) logsByUser[log.userId] = [];
          logsByUser[log.userId].push(log);
      });

      // Check last status for each user
      Object.entries(logsByUser).forEach(([uid, userLogs]) => {
          // Sort by time ascending
          userLogs.sort((a,b) => (a.timestamp?.seconds || 0) - (b.timestamp?.seconds || 0));
          const lastLog = userLogs[userLogs.length - 1];
          if (lastLog && lastLog.type === 'IN') {
              presentUserIds.add(uid);
          }
      });

      const activePeople: any[] = [];

      schedules.forEach(sch => {
          let appliesToday = false;
          if (sch.date === currentDayStr) {
              appliesToday = true;
          } else if (!sch.date) {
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
              effectiveShifts.forEach((shift: any) => {
                  const startM = toMinutes(shift.start);
                  let endM = toMinutes(shift.end);
                  if (endM < startM) endM += 1440; // Cross midnight

                  let adjustedCurrent = currentMinutes;
                  // Handle midnight crossing context
                  if (endM > 1440 && currentMinutes < endM - 1440) adjustedCurrent += 1440;

                  if (adjustedCurrent >= startM && adjustedCurrent < endM) {
                      const uData = users.find(u => u.id === sch.userId);
                      
                      // Check PP in snapshot name (from schedule) OR note
                      // This ensures even if user is linked, we check the schedule-specific name for (PP)
                      const snapshotName = (sch as any).staffName || "";
                      const isPP = ppRegex.test(snapshotName) || ppRegex.test(sch.note || '');
                      
                      // Clean name: Prefer User Profile Name if linked, otherwise snapshot name
                      let rawName = uData ? (uData.name || uData.email) : snapshotName;
                      let name = rawName.replace(ppRegex, '').trim();

                      const role = uData?.role;
                      const isPresent = presentUserIds.has(sch.userId);

                      // LOGIC: Show based on Filter Mode
                      // If 'present': Show doctors OR actively present staff
                      // If 'all': Show everyone scheduled
                      let shouldShow = false;
                      if (shiftFilterMode === 'present') {
                          shouldShow = (role === 'doctor') || isPresent;
                      } else {
                          shouldShow = true;
                      }

                      // Exclude if already added
                      if (shouldShow && !activePeople.some(p => p.name === name)) {
                          activePeople.push({ 
                              name, 
                              location: sch.locationId === 'common_duty' && sch.note ? sch.note.split('-')[0] : sch.locationId, 
                              time: `${shift.start} - ${shift.end}`,
                              role: role,
                              phone: uData?.phone,
                              isPresent: isPresent,
                              isPP: isPP
                          });
                      }
                  }
              });
          }
      });
      setOnShiftNow(activePeople);
  }, [schedules, users, allTodayLogs, shiftFilterMode]);

  const activeNowCount = onShiftNow.length;

  const handleSubmitFeedback = async () => {
      if(!feedbackModal.userId || !feedbackForm.message) return setToast({msg: 'Please select user and message', type: 'error'});
      
      const targetUser = users.find(u => u.id === feedbackModal.userId);
      const targetName = targetUser ? (targetUser.name || targetUser.email) : 'Employee';
      const todayStr = new Date().toISOString().split('T')[0];

      try {
          if (feedbackModal.type === 'kudos') {
              await addDoc(collection(db, 'peer_recognition'), {
                  fromUserId: currentAdminId || 'supervisor',
                  fromUserName: currentAdminName,
                  toUserId: feedbackModal.userId,
                  toUserName: targetName,
                  type: feedbackForm.category || 'hero',
                  message: feedbackForm.message,
                  createdAt: Timestamp.now()
              });
              setToast({ msg: `Appreciation sent to ${targetName} 🎉`, type: 'success' });
          } else {
              await addDoc(collection(db, 'actions'), {
                  employeeId: feedbackModal.userId,
                  type: feedbackForm.category || 'violation',
                  description: feedbackForm.message,
                  fromDate: todayStr,
                  toDate: todayStr,
                  createdAt: Timestamp.now()
              });
              setToast({ msg: `Flag recorded for ${targetName}`, type: 'info' });
          }
          setFeedbackModal({ ...feedbackModal, isOpen: false });
          setFeedbackForm({ message: '', category: '' });
      } catch(e) {
          console.error(e);
          setToast({ msg: 'Error saving feedback', type: 'error' });
      }
  };

  const menuItems = [
      { id: 'attendance', title: 'Smart Analyzer', icon: 'fa-chart-pie', path: '/supervisor/attendance', color: 'bg-indigo-600', permission: 'sup_attendance' },
      { id: 'appointments', title: t('nav.appointments'), icon: 'fa-calendar-check', path: '/appointments', badge: todayApptCount, color: 'bg-cyan-600', permission: 'appointments' },
      { id: 'employees', title: t('sup.tab.users'), icon: 'fa-users', path: '/supervisor/employees', color: 'bg-blue-600', permission: 'sup_employees' },
      { id: 'rotations', title: 'Rotations', icon: 'fa-sync-alt', path: '/supervisor/rotation', color: 'bg-teal-600', permission: 'sup_rotation' },
      { id: 'swaps', title: t('sup.tab.swaps'), icon: 'fa-exchange-alt', path: '/supervisor/swaps', badge: swapRequestsCount, color: 'bg-purple-600', permission: 'sup_swaps' },
      { id: 'leaves', title: t('sup.tab.leaves'), icon: 'fa-umbrella-beach', path: '/supervisor/leaves', badge: leaveRequestsCount, color: 'bg-rose-600', permission: 'sup_leaves' },
      { id: 'market', title: t('sup.tab.market'), icon: 'fa-store', path: '/supervisor/market', badge: openShiftsCount, color: 'bg-amber-500', permission: 'sup_market' },
      { id: 'panic', title: 'Panic Reports', icon: 'fa-exclamation-triangle', path: '/supervisor/panic-reports', color: 'bg-red-600', permission: 'sup_panic' },
      { id: 'locations', title: t('sup.tab.locations'), icon: 'fa-map-marker-alt', path: '/supervisor/locations', color: 'bg-emerald-600', permission: 'sup_locations' },
      { id: 'history', title: 'History', icon: 'fa-history', path: '/supervisor/history', color: 'bg-slate-600', permission: 'sup_history' },
      { id: 'performance', title: 'Performance', icon: 'fa-chart-bar', path: '/supervisor/performance', color: 'bg-violet-600', permission: 'sup_performance' },
      { id: 'archive', title: 'Data Archiver', icon: 'fa-box-archive', path: '/supervisor/archive', color: 'bg-slate-800', permission: 'sup_archive' },
      { id: 'reports', title: t('sup.tab.reports'), icon: 'fa-file-alt', path: '/reports', color: 'bg-emerald-600', permission: 'sup_reports' },
  ].filter(item => canAccess(item.permission));

  // New Buttons for Safety & Facility Management
  const safetyItems = [
      { id: 'devices', title: 'Device Inventory', icon: 'fa-microscope', path: '/supervisor/devices', color: 'bg-sky-600', permission: 'sup_devices' },
      { id: 'fms', title: 'FMS Reports', icon: 'fa-fire-extinguisher', path: '/supervisor/fms', color: 'bg-orange-600', permission: 'sup_fms' },
      { id: 'rooms', title: 'Room Reports', icon: 'fa-door-open', path: '/supervisor/rooms', color: 'bg-indigo-600', permission: 'sup_rooms' },
  ].filter(item => canAccess(item.permission));

  const logbookItems = [
      { id: 'mri', title: 'MRI Log', icon: 'fa-magnet', path: '/logbook/mri', color: 'bg-blue-700', permission: 'sup_logbooks' },
      { id: 'ct', title: 'CT Log', icon: 'fa-ring', path: '/logbook/ct', color: 'bg-emerald-600', permission: 'sup_logbooks' },
      { id: 'us', title: 'Ultrasound Log', icon: 'fa-wave-square', path: '/logbook/us', color: 'bg-indigo-600', permission: 'sup_logbooks' },
      { id: 'xray', title: 'X-Ray / Gen Log', icon: 'fa-x-ray', path: '/logbook/xray', color: 'bg-slate-600', permission: 'sup_logbooks' },
  ].filter(item => canAccess(item.permission));

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-20" dir={dir}>
        
        {toast && <Toast message={toast.msg} type={toast.type} duration={toast.duration} onClose={() => setToast(null)} />}

        {/* Header */}
        <div className="bg-white shadow-sm border-b border-gray-200 py-6 px-6 md:px-12 mb-8">
            <div className="max-w-6xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
                <div>
                    <h1 className="text-3xl font-black text-slate-800 tracking-tight">{t('nav.dashboard')}</h1>
                    <p className="text-slate-500 mt-1">{t('welcome')}, {currentAdminName}.</p>
                </div>
            </div>
        </div>

        <div className="max-w-6xl mx-auto px-4 md:px-8 animate-fade-in relative">
            
            {/* 1. Hero Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
                <div className="bg-gradient-to-br from-indigo-600 to-blue-700 rounded-[2rem] p-6 text-white shadow-xl shadow-indigo-200 relative overflow-hidden group hover:scale-[1.02] transition-transform">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-white opacity-10 rounded-full -mr-10 -mt-10 blur-xl"></div>
                    <div className="flex justify-between items-start relative z-10">
                        <div>
                            <p className="text-indigo-100 font-bold text-xs uppercase tracking-widest mb-1">{t('sup.totalEmp')}</p>
                            <h3 className="text-4xl font-black">{users.length}</h3>
                        </div>
                        <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center text-2xl backdrop-blur-md">
                            <i className="fas fa-users"></i>
                        </div>
                    </div>
                </div>

                <div className="bg-gradient-to-br from-amber-500 to-orange-600 rounded-[2rem] p-6 text-white shadow-xl shadow-orange-200 relative overflow-hidden group hover:scale-[1.02] transition-transform">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-white opacity-10 rounded-full -mr-10 -mt-10 blur-xl"></div>
                    <div className="flex justify-between items-start relative z-10">
                        <div>
                            <p className="text-orange-100 font-bold text-xs uppercase tracking-widest mb-1">{t('sup.pending')}</p>
                            <h3 className="text-4xl font-black">{swapRequestsCount + leaveRequestsCount + openShiftsCount}</h3>
                        </div>
                        <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center text-2xl backdrop-blur-md animate-pulse">
                            <i className="fas fa-bell"></i>
                        </div>
                    </div>
                </div>

                <div className="bg-gradient-to-br from-cyan-500 to-blue-500 rounded-[2rem] p-6 text-white shadow-xl shadow-cyan-200 relative overflow-hidden group hover:scale-[1.02] transition-transform">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-white opacity-10 rounded-full -mr-10 -mt-10 blur-xl"></div>
                    <div className="flex justify-between items-start relative z-10">
                        <div>
                            <p className="text-cyan-100 font-bold text-xs uppercase tracking-widest mb-1">{t('nav.appointments')}</p>
                            <h3 className="text-4xl font-black">{todayApptCount}</h3>
                        </div>
                        <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center text-2xl backdrop-blur-md">
                            <i className="fas fa-calendar-check"></i>
                        </div>
                    </div>
                </div>

                <div className="bg-gradient-to-br from-emerald-500 to-teal-600 rounded-[2rem] p-6 text-white shadow-xl shadow-emerald-200 relative overflow-hidden group hover:scale-[1.02] transition-transform">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-white opacity-10 rounded-full -mr-10 -mt-10 blur-xl"></div>
                    <div className="flex justify-between items-start relative z-10">
                        <div>
                            <p className="text-emerald-100 font-bold text-xs uppercase tracking-widest mb-1">{t('dash.activeNow')}</p>
                            <h3 className="text-4xl font-black">{activeNowCount}</h3>
                        </div>
                        <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center text-2xl backdrop-blur-md">
                            <i className="fas fa-fingerprint"></i>
                        </div>
                    </div>
                </div>
            </div>
            
            {/* Safety & Facility Management Section (NEW) */}
            {safetyItems.length > 0 && (
            <div className="mb-8">
                 <h3 className="text-xl font-black text-slate-800 mb-4 flex items-center gap-2">
                    <i className="fas fa-hard-hat text-orange-500"></i> Facility & Safety Management
                 </h3>
                 <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                     {safetyItems.map(item => (
                         <button 
                             key={item.id}
                             onClick={() => navigate(item.path)}
                             className="bg-white p-4 rounded-2xl shadow-sm border border-slate-100 flex flex-row items-center gap-4 transition-all hover:shadow-md hover:-translate-y-1 group relative overflow-hidden text-left"
                         >
                            <div className={`w-12 h-12 ${item.color} rounded-xl flex items-center justify-center text-white text-xl shadow-lg`}>
                                <i className={`fas ${item.icon}`}></i>
                            </div>
                            <div>
                                <h3 className="font-bold text-slate-700 text-lg">{item.title}</h3>
                                <p className="text-xs text-slate-400 font-bold uppercase">View Reports</p>
                            </div>
                         </button>
                     ))}
                 </div>
            </div>
            )}
            
            {/* Logbooks Shortcut Section */}
            {logbookItems.length > 0 && (
            <div className="mb-8">
                 <h3 className="text-xl font-black text-slate-800 mb-4 flex items-center gap-2">
                    <i className="fas fa-book-medical text-indigo-500"></i> Department Logbooks
                 </h3>
                 <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                     {logbookItems.map(item => (
                         <button 
                             key={item.id}
                             onClick={() => navigate(item.path)}
                             className="bg-white p-4 rounded-2xl shadow-sm border border-slate-100 flex flex-col items-center justify-center gap-3 transition-all hover:shadow-md hover:-translate-y-1 group relative overflow-hidden"
                         >
                            <div className={`absolute top-0 left-0 w-1 h-full ${item.color}`}></div>
                            <div className={`w-12 h-12 ${item.color} rounded-xl flex items-center justify-center text-white text-xl shadow-lg`}>
                                <i className={`fas ${item.icon}`}></i>
                            </div>
                            <h3 className="font-bold text-slate-700 text-sm">{item.title}</h3>
                         </button>
                     ))}
                 </div>
            </div>
            )}

            {/* 2. Navigation Menu */}
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-4 gap-4 mb-8">
                {menuItems.map((item) => (
                    <button
                        key={item.id}
                        onClick={() => navigate(item.path)}
                        className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col items-center justify-center gap-3 transition-all hover:shadow-md hover:-translate-y-1 group relative overflow-hidden"
                    >
                        <div className={`w-14 h-14 ${item.color} rounded-xl flex items-center justify-center text-white text-2xl shadow-lg group-hover:scale-110 transition-transform`}>
                            <i className={`fas ${item.icon}`}></i>
                        </div>
                        <h3 className="font-bold text-slate-700 group-hover:text-slate-900">{item.title}</h3>
                        {item.badge ? (
                            <span className="absolute top-3 right-3 bg-red-500 text-white text-xs font-bold w-6 h-6 flex items-center justify-center rounded-full animate-bounce shadow-sm border-2 border-white">
                                {item.badge}
                            </span>
                        ) : null}
                    </button>
                ))}
            </div>

            {/* 3. Quick Action & Live Feed */}
            <div className="grid lg:grid-cols-3 gap-8">
                {/* Quick Action */}
                <div className="lg:col-span-2 bg-white rounded-[2rem] shadow-sm border border-slate-200 p-8 relative overflow-hidden">
                    <h3 className="text-xl font-black text-slate-800 mb-6 flex items-center gap-2 relative z-10">
                        <i className="fas fa-bolt text-amber-500"></i> Quick Action Center
                    </h3>
                    <div className="flex flex-col gap-4 relative z-10">
                        <div className="flex flex-col md:flex-row gap-4 items-end">
                            <div className="flex-1 w-full">
                                <label className="text-xs font-bold text-slate-400 uppercase mb-2 block">Select Employee</label>
                                <select 
                                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-100 transition-all cursor-pointer hover:bg-slate-100"
                                    value={selectedEmpForAction}
                                    onChange={e => setSelectedEmpForAction(e.target.value)}
                                >
                                    <option value="">-- Choose Employee --</option>
                                    {users.map(u => <option key={u.id} value={u.id}>{u.name || u.email}</option>)}
                                </select>
                            </div>
                            <button 
                                disabled={!selectedEmpForAction}
                                onClick={() => setFeedbackModal({isOpen: true, type: 'kudos', userId: selectedEmpForAction})}
                                className="flex-1 md:flex-none px-6 py-4 bg-emerald-50 text-emerald-600 border border-emerald-100 rounded-xl font-bold hover:bg-emerald-100 hover:shadow-lg hover:-translate-y-1 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                            >
                                <i className="fas fa-heart text-lg"></i> Send Kudos
                            </button>
                            <button 
                                disabled={!selectedEmpForAction}
                                onClick={() => setFeedbackModal({isOpen: true, type: 'flag', userId: selectedEmpForAction})}
                                className="flex-1 md:flex-none px-6 py-4 bg-red-50 text-red-600 border border-red-100 rounded-xl font-bold hover:bg-red-100 hover:shadow-lg hover:-translate-y-1 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                            >
                                <i className="fas fa-flag text-lg"></i> Flag Issue
                            </button>
                        </div>
                        
                    </div>
                </div>

                {/* Live Feed */}
                <div className="bg-slate-900 rounded-[2rem] p-6 text-white shadow-xl flex flex-col h-[300px]">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="font-bold text-lg flex items-center gap-2">
                            <span className="relative flex h-3 w-3">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                            </span>
                            {t('dash.liveActivity')}
                        </h3>
                        <button 
                            onClick={() => {
                                if (allTodayLogs.length === 0) return;
                                const dataToExport = allTodayLogs.map(log => ({
                                    Employee: log.userName,
                                    Type: log.type,
                                    Time: log.timestamp?.toDate ? log.timestamp.toDate().toLocaleTimeString() : '',
                                    Date: log.date
                                }));
                                const csvContent = "data:text/csv;charset=utf-8,\uFEFF" 
                                    + Object.keys(dataToExport[0]).join(",") + "\n"
                                    + dataToExport.map(e => Object.values(e).map(v => `"${v || ''}"`).join(",")).join("\n");
                                const encodedUri = encodeURI(csvContent);
                                const link = document.createElement("a");
                                link.setAttribute("href", encodedUri);
                                link.setAttribute("download", `live_activity_${new Date().toISOString().split('T')[0]}.csv`);
                                document.body.appendChild(link);
                                link.click();
                                document.body.removeChild(link);
                            }}
                            className="bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-2"
                        >
                            <i className="fas fa-file-excel"></i> {t('export')}
                        </button>
                    </div>
                    <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar-dark space-y-3">
                        {todayLogs.map((log, i) => (
                            <div key={i} className="flex items-center gap-3 p-3 bg-white/5 rounded-xl border border-white/10 hover:bg-white/10 transition-colors">
                                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${log.type === 'IN' ? 'bg-emerald-500 text-white' : 'bg-red-500 text-white'}`}>
                                    {log.type}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-xs font-bold truncate text-slate-200">{log.userName}</p>
                                    <p className="text-[10px] text-slate-400 font-mono">
                                        {log.timestamp?.toDate ? log.timestamp.toDate().toLocaleTimeString('en-US', {hour:'2-digit', minute:'2-digit'}) : ''}
                                    </p>
                                </div>
                            </div>
                        ))}
                        {todayLogs.length === 0 && <p className="text-center text-slate-500 text-xs py-10">{t('dash.noActivity')}</p>}
                    </div>
                </div>
            </div>

            {/* Expiry Alerts */}
            {alerts.length > 0 && (
                <div className="mt-8 bg-white rounded-[2rem] shadow-sm border border-slate-200 p-8 relative overflow-hidden">
                    <h3 className="text-xl font-black text-slate-800 mb-6 flex items-center gap-2 relative z-10">
                        <i className="fas fa-exclamation-triangle text-red-500"></i> Expiry Alerts
                        <span className="bg-red-100 text-red-600 text-xs px-2 py-1 rounded-full">{alerts.length}</span>
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-h-[400px] overflow-y-auto custom-scrollbar pr-2">
                        {alerts.map(alert => (
                            <div key={alert.id} onClick={() => navigate(alert.link)} className={`cursor-pointer p-4 rounded-xl border ${alert.type === 'danger' ? 'bg-red-50 border-red-200 hover:bg-red-100' : 'bg-amber-50 border-amber-200 hover:bg-amber-100'} transition-colors flex items-start gap-3`}>
                                <div className={`w-10 h-10 rounded-full flex items-center justify-center text-lg shrink-0 ${alert.type === 'danger' ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-600'}`}>
                                    <i className={`fas ${alert.icon}`}></i>
                                </div>
                                <div className="flex-1 min-w-0">
                                    <h4 className={`font-bold text-sm truncate ${alert.type === 'danger' ? 'text-red-800' : 'text-amber-800'}`}>{alert.title}</h4>
                                    <p className={`text-xs truncate ${alert.type === 'danger' ? 'text-red-600' : 'text-amber-600'}`}>{alert.subtitle}</p>
                                    <p className={`text-[10px] font-mono mt-1 ${alert.type === 'danger' ? 'text-red-500' : 'text-amber-500'}`}>
                                        {alert.type === 'danger' ? 'Expired: ' : 'Expires: '} {alert.date}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Floating On Shift Monitor Capsule */}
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
                                        {t('dash.noActiveStaff') || 'لا يوجد موظفون في هذا الفلتر حالياً'}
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
                                                    {p.role !== 'doctor' && (
                                                        <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${p.isPresent ? 'bg-emerald-500 shadow-[0_0_6px_#10b981] animate-pulse' : (isDark ? 'bg-white/30' : 'bg-slate-300')}`}></div>
                                                    )}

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

        {/* Modal: Feedback (Kudos / Flag) */}
        <Modal isOpen={feedbackModal.isOpen} onClose={() => setFeedbackModal({...feedbackModal, isOpen: false})} title={feedbackModal.type === 'kudos' ? 'Send Appreciation' : 'Issue Flag'}>
            <div className="space-y-4">
                <div className={`p-4 rounded-xl border ${feedbackModal.type === 'kudos' ? 'bg-emerald-50 border-emerald-100 text-emerald-800' : 'bg-red-50 border-red-100 text-red-800'}`}>
                    <div className="flex items-center gap-3 mb-2">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center text-xl bg-white shadow-sm`}>
                            {feedbackModal.type === 'kudos' ? '🎉' : '⚠️'}
                        </div>
                        <div>
                            <h4 className="font-bold">{feedbackModal.type === 'kudos' ? 'Send Kudos' : 'Record Violation'}</h4>
                        </div>
                    </div>
                </div>

                <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">Category</label>
                    <select 
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-bold outline-none"
                        value={feedbackForm.category}
                        onChange={e => setFeedbackForm({...feedbackForm, category: e.target.value})}
                    >
                        <option value="">Select...</option>
                        {feedbackModal.type === 'kudos' ? (
                            <>
                                <option value="hero">Super Hero</option>
                                <option value="thankyou">Thank You</option>
                                <option value="teamplayer">Team Player</option>
                            </>
                        ) : (
                            <>
                                <option value="late">Late Arrival</option>
                                <option value="violation">Behavior Violation</option>
                                <option value="unjustified_absence">Unjustified Absence</option>
                            </>
                        )}
                    </select>
                </div>

                <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">Message / Details</label>
                    <textarea 
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm outline-none min-h-[100px]"
                        placeholder="Write details..."
                        value={feedbackForm.message}
                        onChange={e => setFeedbackForm({...feedbackForm, message: e.target.value})}
                    ></textarea>
                </div>

                <button 
                    onClick={handleSubmitFeedback}
                    className={`w-full py-3 rounded-xl font-bold text-white shadow-lg ${feedbackModal.type === 'kudos' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'}`}
                >
                    Submit
                </button>
            </div>
        </Modal>

    </div>
  );
};

export default SupervisorDashboard;
