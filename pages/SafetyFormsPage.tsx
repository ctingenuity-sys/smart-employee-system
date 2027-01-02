import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
// @ts-ignore
import { doc, onSnapshot, setDoc, getDoc, getDocs, collection, updateDoc, arrayUnion, arrayRemove, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { inventoryDb } from '../firebaseInventory';
import { useAuth } from '../contexts/AuthContext';
import { useDepartment } from '../contexts/DepartmentContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import { UserRole } from '../types';
import Toast from '../components/Toast';
import Modal from '../components/Modal';

// --- Types ---
type PhysicalState = 'Gel' | 'Liquid' | 'Solid' | 'Fabric' | 'Gas' | 'Other';

interface HazMatItem {
  id: string;
  physicalState: string;
  genericName: string;
  tradeName: string;
  manufacturer: string;
  lotNumber: string;
  expireDate: string; // YYYY-MM-DD
  quantity: string;
  volume: string;
  permittedQty: string;
  healthHazard: number;
  fireHazard: number;
  reactivityHazard: number;
  specificHazard: string;
  purpose: string;
  inventoryMaterialId?: string;
  inventoryBatchKey?: string;
}

interface SignatureBlock {
  name: string;
  title: string;
}

interface HazMatInventoryDoc {
  recordType: 'hazmat_inventory';
  departmentId: string | null;
  headerDate: string;
  departmentUnit: string;
  safetyCoordinator: string;
  items: HazMatItem[];
  preparedBy: SignatureBlock;
  reviewedBy: SignatureBlock;
  approvedBy: SignatureBlock;
  updatedAt?: string;
  updatedBy?: string;
}

interface ProbeRoom {
  id: string;
  name: string;
  probeLabel: string;
  slots: string[]; // e.g. ['8:30 AM', '5:00 PM']
}

interface ProbeCheckMeta {
  done: boolean;
  by?: string;
  at?: string;
}

interface ProbeDayEntry {
  checks: Record<string, ProbeCheckMeta>; // key: `${roomId}__${slotIdx}`
  signature: string;
  note?: string;
}

interface ProbeChecklistDoc {
  recordType: 'us_probe_checklist';
  departmentId: string | null;
  monthKey: string; // YYYY-MM
  formTitle: string;
  rooms: ProbeRoom[];
  days: Record<string, ProbeDayEntry>; // key: '01'..'31'
  footerNotes: string[];
  updatedAt?: string;
  updatedBy?: string;
}

interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: string;
  departmentId?: string | null;
  permissions?: string[];
  jobCategory?: string;
}

interface InventoryPullCandidate {
  key: string;
  materialId: string | null;
  batchId: string | null;
  batchKey: string;
  batchLabel: string;
  rawName: string;
  stockQty: number;
  usedInMonth: number;
  usageCount: number;
  batchCount?: number;
  isGroupedMultiBatch?: boolean;
  stockQtyLines?: string;
  usedQtyLines?: string;
  latestExpiry: string;
  packVolume: string;
  matchedItemId: string | null;
  matchedLabel: string;
  matchType: 'id' | 'exact_trade' | 'exact_name' | 'none';
  isAmbiguousMatch: boolean;
  targetItemId: string; // '__NEW__' or existing HazMatItem.id
  selected: boolean;
  physicalState: string;
  genericName: string;
  tradeName: string;
  manufacturer: string;
  lotNumber: string;
  quantity: string;
  volume: string;
  permittedQty: string;
  healthHazard: number;
  fireHazard: number;
  reactivityHazard: number;
  specificHazard: string;
  expireDate: string;
  purpose: string;
}

// --- Exact Default Data from Official Attached Forms ---
const DEFAULT_HAZMAT_ITEMS: HazMatItem[] = [
  {
    id: 'hm-1',
    physicalState: 'Gel',
    genericName: 'Ultrasound Gel',
    tradeName: 'Transound',
    manufacturer: 'EF Medica SRL',
    lotNumber: '42023/2023',
    expireDate: '2028-04-30',
    quantity: '4',
    volume: '4L',
    permittedQty: '11',
    healthHazard: 0,
    fireHazard: 0,
    reactivityHazard: 0,
    specificHazard: '',
    purpose: 'Ultrasound exam',
  },
  {
    id: 'hm-2',
    physicalState: 'Liquid',
    genericName: 'Iohexol',
    tradeName: 'Jodascan',
    manufacturer: 'Jodas Expoim Pvt. Ltd',
    lotNumber: 'JD26098',
    expireDate: '2028-04-01',
    quantity: '150',
    volume: '50ML',
    permittedQty: '50',
    healthHazard: 0,
    fireHazard: 0,
    reactivityHazard: 0,
    specificHazard: '',
    purpose: 'Contrast Media',
  },
  {
    id: 'hm-3',
    physicalState: 'Liquid',
    genericName: 'Iohexol',
    tradeName: 'Omnipaque',
    manufacturer: 'GE Healthcare',
    lotNumber: '16117377',
    expireDate: '2026-09-30',
    quantity: '160',
    volume: '50 ml',
    permittedQty: '50',
    healthHazard: 0,
    fireHazard: 0,
    reactivityHazard: 0,
    specificHazard: '',
    purpose: 'Contrast Media',
  },
  {
    id: 'hm-4',
    physicalState: 'Liquid',
    genericName: 'Iohexol',
    tradeName: 'Omnipaque',
    manufacturer: 'GE Healthcare',
    lotNumber: '16117377',
    expireDate: '2026-09-30',
    quantity: '60',
    volume: '100 ml',
    permittedQty: '50',
    healthHazard: 0,
    fireHazard: 0,
    reactivityHazard: 0,
    specificHazard: '',
    purpose: 'Contrast Media',
  },
  {
    id: 'hm-5',
    physicalState: 'Liquid',
    genericName: 'Gadoterate meglumine',
    tradeName: 'Dotarem',
    manufacturer: 'Guerbet',
    lotNumber: '26GD0374',
    expireDate: '2029-02-01',
    quantity: '20',
    volume: '10 ml',
    permittedQty: '10',
    healthHazard: 0,
    fireHazard: 0,
    reactivityHazard: 0,
    specificHazard: '',
    purpose: 'MRI contrast Media',
  },
  {
    id: 'hm-6',
    physicalState: 'Solid',
    genericName: 'BariumSulphate',
    tradeName: 'E-Z-HD',
    manufacturer: 'EZEM Canada',
    lotNumber: '585950',
    expireDate: '2026-12-31',
    quantity: '10',
    volume: 'grms',
    permittedQty: '24',
    healthHazard: 0,
    fireHazard: 0,
    reactivityHazard: 0,
    specificHazard: '',
    purpose: 'GI studies',
  },
  {
    id: 'hm-7',
    physicalState: 'Liquid',
    genericName: 'Povidone-Iodine 10%',
    tradeName: 'Defodin',
    manufacturer: 'Deef P.I',
    lotNumber: '26158',
    expireDate: '2028-06-01',
    quantity: '3',
    volume: '135ml',
    permittedQty: '3',
    healthHazard: 2,
    fireHazard: 1,
    reactivityHazard: 0,
    specificHazard: '',
    purpose: 'Pre-procedure',
  },
  {
    id: 'hm-8',
    physicalState: 'Gel',
    genericName: 'Lubricating Gel',
    tradeName: 'K-Jelly',
    manufacturer: 'Avalon Pharma',
    lotNumber: '1375009',
    expireDate: '2028-03-01',
    quantity: '6',
    volume: '115 g',
    permittedQty: '4',
    healthHazard: 0,
    fireHazard: 0,
    reactivityHazard: 0,
    specificHazard: '',
    purpose: 'Pre-procedure',
  },
  {
    id: 'hm-9',
    physicalState: 'Liquid',
    genericName: 'Lidocaine 10%',
    tradeName: 'Avocaine® 10% Spray',
    manufacturer: 'Avalon Pharma',
    lotNumber: '585004',
    expireDate: '2028-01-01',
    quantity: '1',
    volume: '50 ml',
    permittedQty: '2',
    healthHazard: 2,
    fireHazard: 3,
    reactivityHazard: 0,
    specificHazard: '',
    purpose: 'Pre-procedure',
  },
  {
    id: 'hm-10',
    physicalState: 'Gel',
    genericName: 'Lidocaine HCl',
    tradeName: 'Liocaine',
    manufacturer: 'Hayat Pharma',
    lotNumber: '255033',
    expireDate: '2028-08-01',
    quantity: '1',
    volume: '30grms',
    permittedQty: '5',
    healthHazard: 2,
    fireHazard: 0,
    reactivityHazard: 0,
    specificHazard: '',
    purpose: 'Pre-procedure',
  },
  {
    id: 'hm-11',
    physicalState: 'Gel',
    genericName: 'Ethyl Alcohol',
    tradeName: 'Naphcare Plus',
    manufacturer: 'Naphcare',
    lotNumber: '532015',
    expireDate: '2029-09-01',
    quantity: '12',
    volume: '1L',
    permittedQty: '0',
    healthHazard: 2,
    fireHazard: 3,
    reactivityHazard: 0,
    specificHazard: '',
    purpose: 'Hand Hygiene',
  },
  {
    id: 'hm-12',
    physicalState: 'Fabric',
    genericName: 'Alcohol, Quat',
    tradeName: 'SteriPro-WHQ',
    manufacturer: 'Pharma Vitality',
    lotNumber: 'SQ60203',
    expireDate: '2029-02-01',
    quantity: '8',
    volume: '140WIPE',
    permittedQty: '8',
    healthHazard: 1,
    fireHazard: 3,
    reactivityHazard: 0,
    specificHazard: '',
    purpose: 'Disinfectant wipes',
  },
];

const DEFAULT_HAZMAT_DOC = (deptId: string | null): HazMatInventoryDoc => ({
  recordType: 'hazmat_inventory',
  departmentId: deptId,
  headerDate: '30/11/2026',
  departmentUnit: 'RADIOLOGY',
  safetyCoordinator: 'Tarek Ahmed',
  items: DEFAULT_HAZMAT_ITEMS,
  preparedBy: { name: 'tarek ahmed', title: 'Store In-Charge Staff' },
  reviewedBy: { name: 'Dr.mohammed Shafee', title: 'Director/ Head of the Department/Unit' },
  approvedBy: { name: 'Alaa Abdul Magid', title: 'Head of chemical safety department' },
});

const DEFAULT_PROBE_ROOMS: ProbeRoom[] = [
  { id: 'room-606', name: 'Room 606', probeLabel: 'Endocavitary probe', slots: ['8:30 AM', '5:00 PM'] },
  { id: 'room-607', name: 'Room 607', probeLabel: 'Endocavitary probe', slots: ['8:30 AM', '5:00 PM'] },
  { id: 'room-622', name: 'Room 622', probeLabel: 'Endocavitary probe', slots: ['8:30 AM', '5:00 PM'] },
];

const DEFAULT_PROBE_NOTES = [
  'Use SACO OPA PLUS (Ortho-Phthalaldehyde solution) high level disinfectant',
  'Critical medical Devices. Disinfection : soak for 12 minutes at 20° C',
];

const DEFAULT_PROBE_DOC = (deptId: string | null, monthKey: string): ProbeChecklistDoc => ({
  recordType: 'us_probe_checklist',
  departmentId: deptId,
  monthKey,
  formTitle: '17.13 ENDOCAVITARY ULTRASOUND PROBES DISINFECTING CLEANING CHECK LIST',
  rooms: DEFAULT_PROBE_ROOMS,
  days: {},
  footerNotes: DEFAULT_PROBE_NOTES,
});

// Used only when enabling safety_forms for a legacy user whose permissions array is empty
const BASE_EMPLOYEE_PERMS = [
  'schedule',
  'requests',
  'market',
  'incoming',
  'history',
  'profile',
  'performance',
  'appointments',
  'communications',
  'handover',
  'inventory',
  'my_custody',
  'catheter_supplies',
  'radiology_log',
  'tasks',
  'tech_support',
  'hr_assistant',
];

const PHYSICAL_STATES: PhysicalState[] = ['Gel', 'Liquid', 'Solid', 'Fabric', 'Gas', 'Other'];

const EMPTY_HAZMAT_ITEM: Omit<HazMatItem, 'id'> = {
  physicalState: 'Liquid',
  genericName: '',
  tradeName: '',
  manufacturer: '',
  lotNumber: '',
  expireDate: '',
  quantity: '',
  volume: '',
  permittedQty: '',
  healthHazard: 0,
  fireHazard: 0,
  reactivityHazard: 0,
  specificHazard: '',
  purpose: '',
};

// --- Helpers ---
const formatDateDDMMYYYY = (isoDate: string): string => {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

const getCurrentMonthKey = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

const getDaysInMonth = (monthKey: string): { day: string; dateStr: string; isToday: boolean }[] => {
  const [yStr, mStr] = monthKey.split('-');
  const year = parseInt(yStr, 10) || new Date().getFullYear();
  const month = parseInt(mStr, 10) || new Date().getMonth() + 1;
  const total = new Date(year, month, 0).getDate();
  const today = new Date();
  const todayY = today.getFullYear();
  const todayM = today.getMonth() + 1;
  const todayD = today.getDate();

  return Array.from({ length: total }, (_, idx) => {
    const d = idx + 1;
    const dd = String(d).padStart(2, '0');
    const mm = String(month).padStart(2, '0');
    return {
      day: dd,
      dateStr: `${dd}/${mm}/${year}`,
      isToday: year === todayY && month === todayM && d === todayD,
    };
  });
};

const getMonthLabel = (monthKey: string): string => {
  const [yStr, mStr] = monthKey.split('-');
  const year = parseInt(yStr, 10);
  const month = parseInt(mStr, 10) - 1;
  const d = new Date(year, month, 1);
  return d.toLocaleString('en-US', { month: 'long', year: 'numeric' }).toUpperCase();
};

const getEndOfMonthDDMMYYYY = (monthKey: string): string => {
  const [yStr, mStr] = monthKey.split('-');
  const year = parseInt(yStr, 10) || new Date().getFullYear();
  const month = parseInt(mStr, 10) || new Date().getMonth() + 1;
  const lastDay = new Date(year, month, 0).getDate();
  return `${String(lastDay).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
};

const getPreviousMonthKey = (monthKey: string): string => {
  const [yStr, mStr] = monthKey.split('-');
  const year = parseInt(yStr, 10) || new Date().getFullYear();
  const month = parseInt(mStr, 10) || new Date().getMonth() + 1;
  const d = new Date(year, month - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const splitMultilineValues = (val?: string): string[] =>
  String(val || '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

const getExpiryStatus = (isoDate: string): 'expired' | 'soon' | 'ok' | 'none' => {
  if (!isoDate) return 'none';
  const target = new Date(isoDate + 'T23:59:59');
  if (isNaN(target.getTime())) return 'none';
  const now = new Date();
  const diffDays = Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 'expired';
  if (diffDays <= 90) return 'soon';
  return 'ok';
};

const getWorstExpiryStatus = (multiIso: string): 'expired' | 'soon' | 'ok' | 'none' => {
  const lines = splitMultilineValues(multiIso);
  if (lines.length === 0) return 'none';
  let worst: 'expired' | 'soon' | 'ok' | 'none' = 'none';
  lines.forEach((line) => {
    const st = getExpiryStatus(line);
    if (st === 'expired') worst = 'expired';
    else if (st === 'soon' && worst !== 'expired') worst = 'soon';
    else if (st === 'ok' && worst === 'none') worst = 'ok';
  });
  return worst;
};

const getEarliestExpiryISO = (multiIso: string): string => {
  const valid = splitMultilineValues(multiIso).filter((line) => {
    if (!line || line === '-') return false;
    return !isNaN(new Date(line + 'T23:59:59').getTime());
  });
  if (valid.length === 0) return '9999-99-99';
  return valid.sort((a, b) => a.localeCompare(b))[0];
};

const getNumericTotalQty = (val?: string): number => {
  const lines = splitMultilineValues(val);
  if (lines.length === 0) return NaN;
  let sum = 0;
  let found = false;
  lines.forEach((line) => {
    const n = parseFloat(line);
    if (!isNaN(n)) {
      sum += n;
      found = true;
    }
  });
  return found ? Math.round(sum * 100) / 100 : NaN;
};

const csvEscape = (v: unknown): string => {
  const s = String(v ?? '');
  return `"${s.replace(/"/g, '""')}"`;
};

const downloadCSV = (filename: string, rows: string[][]) => {
  const bom = '\uFEFF';
  const content = bom + rows.map((r) => r.map(csvEscape).join(',')).join('\n');
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

// --- Component ---
const SafetyFormsPage: React.FC = () => {
  const { user, role, userName } = useAuth();
  const { selectedDepartmentId, departments } = useDepartment();
  const currentDeptName = useMemo(() => {
    const found = departments?.find((d) => d.id === selectedDepartmentId);
    return found?.name || '';
  }, [departments, selectedDepartmentId]);
  const { language } = useLanguage();
  const { isDark } = useTheme();
  const isAr = language === 'ar';

  const normalizedRole = String(role || '').trim().toLowerCase();
  const isManager =
    normalizedRole === 'admin' ||
    normalizedRole === 'supervisor' ||
    normalizedRole === 'manager' ||
    normalizedRole.includes('admin') ||
    normalizedRole.includes('supervisor') ||
    normalizedRole.includes('manager') ||
    role === UserRole.ADMIN ||
    role === UserRole.SUPERVISOR ||
    role === UserRole.MANAGER;

  const deptKey = selectedDepartmentId || 'default';
  const [activeTab, setActiveTab] = useState<'hazmat' | 'probes'>('hazmat');
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' | 'info' } | null>(null);
  const showToast = useCallback((msg: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ msg, type });
  }, []);

  // --- Shared Logo & Month Selection ---
  const [monthKey, setMonthKey] = useState<string>(getCurrentMonthKey());
  const [logoStyle, setLogoStyle] = useState<'old' | 'new'>(() => {
    try {
      const saved = localStorage.getItem('safety_forms_logo_style');
      return saved === 'new' ? 'new' : 'old';
    } catch {
      return 'old';
    }
  });
  const [showCbahi, setShowCbahi] = useState<boolean>(() => {
    try {
      return localStorage.getItem('safety_forms_show_cbahi') !== 'false';
    } catch {
      return true;
    }
  });

  const toggleLogoStyle = (style: 'old' | 'new') => {
    setLogoStyle(style);
    try {
      localStorage.setItem('safety_forms_logo_style', style);
    } catch {}
  };

  const toggleShowCbahi = () => {
    setShowCbahi((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('safety_forms_show_cbahi', String(next));
      } catch {}
      return next;
    });
  };

  const activeHospitalLogo = logoStyle === 'old' ? '/old-logo.png' : '/logo.png';

  // --- Form 1: HazMat State ---
  const [hazmatDoc, setHazmatDoc] = useState<HazMatInventoryDoc>(() => ({
    ...DEFAULT_HAZMAT_DOC(selectedDepartmentId),
    headerDate: getEndOfMonthDDMMYYYY(getCurrentMonthKey()),
  }));
  const [hazmatLoading, setHazmatLoading] = useState(true);
  const [hazmatSaving, setHazmatSaving] = useState(false);
  const [hazmatSearch, setHazmatSearch] = useState('');
  const [hazmatStateFilter, setHazmatStateFilter] = useState<string>('ALL');
  const [hazmatExpiryFilter, setHazmatExpiryFilter] = useState<'ALL' | 'ALERT' | 'HAZARD' | 'OVER'>('ALL');

  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemForm, setItemForm] = useState<Omit<HazMatItem, 'id'>>(EMPTY_HAZMAT_ITEM);
  const [isHeaderModalOpen, setIsHeaderModalOpen] = useState(false);
  const [headerDraft, setHeaderDraft] = useState({
    headerDate: '',
    departmentUnit: '',
    safetyCoordinator: '',
    preparedName: '',
    preparedTitle: '',
    reviewedName: '',
    reviewedTitle: '',
    approvedName: '',
    approvedTitle: '',
  });

  // --- Form 2: Ultrasound Probes Checklist State ---
  const [probeDoc, setProbeDoc] = useState<ProbeChecklistDoc>(() => DEFAULT_PROBE_DOC(selectedDepartmentId, getCurrentMonthKey()));
  const [probeLoading, setProbeLoading] = useState(true);
  const [probeSaving, setProbeSaving] = useState(false);
  const [probeFilter, setProbeFilter] = useState<'ALL' | 'TODAY' | 'INCOMPLETE'>('ALL');

  const [isRoomModalOpen, setIsRoomModalOpen] = useState(false);
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [roomDraft, setRoomDraft] = useState({ name: '', probeLabel: 'Endocavitary probe', slot1: '8:30 AM', slot2: '5:00 PM', extraSlots: '' });

  const [isProbeSettingsOpen, setIsProbeSettingsOpen] = useState(false);
  const [probeMetaDraft, setProbeMetaDraft] = useState({ formTitle: '', note1: '', note2: '' });

  const [noteModalDay, setNoteModalDay] = useState<string | null>(null);
  const [dayNoteDraft, setDayNoteDraft] = useState('');

  // --- Assign Responsible Staff Modal (Admin/Supervisor) ---
  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffSearch, setStaffSearch] = useState('');
  const [togglingUid, setTogglingUid] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{ title: string; message: string; onConfirm: () => Promise<void> | void } | null>(null);

  // --- Pull from Inventory Modal State ---
  const [isInvPullOpen, setIsInvPullOpen] = useState(false);
  const [invPullLoading, setInvPullLoading] = useState(false);
  const [invPullItems, setInvPullItems] = useState<InventoryPullCandidate[]>([]);
  const [invPullFilter, setInvPullFilter] = useState<'HAZMAT' | 'ALL' | 'USED_MONTH'>('HAZMAT');
  const [invQtySource, setInvQtySource] = useState<'used' | 'stock'>('stock');
  const [invVolSource, setInvVolSource] = useState<'used' | 'pack'>('pack');
  const [invMergeMode, setInvMergeMode] = useState<'merge' | 'append'>('merge');
  const [invSyncBack, setInvSyncBack] = useState(true);
  const [invPullSearch, setInvPullSearch] = useState('');
  const [invPullSaving, setInvPullSaving] = useState(false);
  const [hazmatLoadedKey, setHazmatLoadedKey] = useState<string>('');
  const [hazmatAutoSyncing, setHazmatAutoSyncing] = useState(false);
  const autoSyncedKeyRef = useRef<string>('');
  const hazmatDocRef = useRef<HazMatInventoryDoc>(hazmatDoc);
  hazmatDocRef.current = hazmatDoc;
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [dragOverItemId, setDragOverItemId] = useState<string | null>(null);

  // --- Firestore Subscriptions ---
  useEffect(() => {
    let cancelled = false;
    const currentKey = `${deptKey}_${monthKey}`;
    setHazmatLoading(true);
    setHazmatLoadedKey('');
    setHazmatAutoSyncing(false);
    const monthlyRef = doc(db, 'fms_reports', `hazmat_inventory_${currentKey}`);
    const legacyRef = doc(db, 'fms_reports', `hazmat_inventory_${deptKey}`);

    const isRadiologyDept =
      !currentDeptName ||
      currentDeptName.toLowerCase().includes('radiolog') ||
      currentDeptName.includes('أشعة') ||
      currentDeptName.includes('الأشعة');

    const buildFreshDeptDoc = (fallbackDate: string): HazMatInventoryDoc => {
      const defaults = DEFAULT_HAZMAT_DOC(selectedDepartmentId);
      return {
        ...defaults,
        departmentId: selectedDepartmentId || null,
        departmentUnit: currentDeptName || (isRadiologyDept ? defaults.departmentUnit : ''),
        headerDate: fallbackDate,
        items: isRadiologyDept && !selectedDepartmentId ? defaults.items : [],
      };
    };

    const mapHazmatData = (data: Partial<HazMatInventoryDoc>, fallbackDate: string): HazMatInventoryDoc => {
      const defaults = DEFAULT_HAZMAT_DOC(selectedDepartmentId);
      return {
        recordType: 'hazmat_inventory',
        departmentId: data.departmentId ?? selectedDepartmentId ?? null,
        headerDate: data.headerDate ?? fallbackDate,
        departmentUnit: data.departmentUnit ?? (currentDeptName || defaults.departmentUnit),
        safetyCoordinator: data.safetyCoordinator ?? defaults.safetyCoordinator,
        items: Array.isArray(data.items) ? data.items : (isRadiologyDept ? defaults.items : []),
        preparedBy: data.preparedBy ?? defaults.preparedBy,
        reviewedBy: data.reviewedBy ?? defaults.reviewedBy,
        approvedBy: data.approvedBy ?? defaults.approvedBy,
        updatedAt: data.updatedAt,
        updatedBy: data.updatedBy,
      };
    };

    const unsub = onSnapshot(
      monthlyRef,
      async (snap: any) => {
        if (cancelled) return;
        const endDate = getEndOfMonthDDMMYYYY(monthKey);
        if (snap.exists()) {
          setHazmatDoc(mapHazmatData(snap.data() as Partial<HazMatInventoryDoc>, endDate));
          setHazmatLoadedKey(currentKey);
          setHazmatLoading(false);
          return;
        }
        // Fallback to legacy base doc only for the same department
        try {
          const legacySnap = await getDoc(legacyRef);
          if (cancelled) return;
          if (legacySnap.exists()) {
            const legacyData = legacySnap.data() as Partial<HazMatInventoryDoc>;
            setHazmatDoc(mapHazmatData({ ...legacyData, headerDate: endDate }, endDate));
          } else {
            setHazmatDoc(buildFreshDeptDoc(endDate));
          }
        } catch {
          if (!cancelled) {
            setHazmatDoc(buildFreshDeptDoc(endDate));
          }
        }
        if (!cancelled) {
          setHazmatLoadedKey(currentKey);
          setHazmatLoading(false);
        }
      },
      () => {
        if (!cancelled) {
          setHazmatLoading(false);
          showToast(isAr ? 'تعذر تحميل جرد المواد الخطرة' : 'Failed to load HazMat inventory', 'error');
        }
      }
    );
    return () => {
      cancelled = true;
      unsub();
    };
  }, [deptKey, monthKey, selectedDepartmentId, currentDeptName, isAr, showToast]);

  useEffect(() => {
    setProbeLoading(true);
    const ref = doc(db, 'fms_reports', `us_probe_log_${deptKey}_${monthKey}`);
    const unsub = onSnapshot(
      ref,
      (snap: any) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<ProbeChecklistDoc>;
          const defaults = DEFAULT_PROBE_DOC(selectedDepartmentId, monthKey);
          setProbeDoc({
            recordType: 'us_probe_checklist',
            departmentId: data.departmentId ?? selectedDepartmentId ?? null,
            monthKey: data.monthKey ?? monthKey,
            formTitle: data.formTitle ?? defaults.formTitle,
            rooms: Array.isArray(data.rooms) && data.rooms.length > 0 ? data.rooms : defaults.rooms,
            days: data.days && typeof data.days === 'object' ? data.days : {},
            footerNotes:
              Array.isArray(data.footerNotes) && data.footerNotes.length > 0 ? data.footerNotes : defaults.footerNotes,
            updatedAt: data.updatedAt,
            updatedBy: data.updatedBy,
          });
        } else {
          setProbeDoc(DEFAULT_PROBE_DOC(selectedDepartmentId, monthKey));
        }
        setProbeLoading(false);
      },
      () => {
        setProbeLoading(false);
        showToast(isAr ? 'تعذر تحميل سجل تطهير السونار' : 'Failed to load probe checklist', 'error');
      }
    );
    return () => unsub();
  }, [deptKey, monthKey, selectedDepartmentId, isAr, showToast]);

  // --- Save Helpers ---
  const saveHazmatDoc = async (next: HazMatInventoryDoc, successMsg?: string) => {
    setHazmatSaving(true);
    const payload: HazMatInventoryDoc = {
      ...next,
      recordType: 'hazmat_inventory',
      departmentId: selectedDepartmentId || null,
      updatedAt: new Date().toISOString(),
      updatedBy: userName || user?.email || '',
    };
    setHazmatDoc(payload);
    try {
      await setDoc(doc(db, 'fms_reports', `hazmat_inventory_${deptKey}_${monthKey}`), payload);
      if (successMsg) showToast(successMsg, 'success');
    } catch {
      showToast(isAr ? 'فشل حفظ التعديلات' : 'Failed to save changes', 'error');
    } finally {
      setHazmatSaving(false);
    }
  };

  const handleCopyHazmatFromPrevMonth = async () => {
    const prevKey = getPreviousMonthKey(monthKey);
    try {
      const prevSnap = await getDoc(doc(db, 'fms_reports', `hazmat_inventory_${deptKey}_${prevKey}`));
      const legacySnap = prevSnap.exists() ? prevSnap : await getDoc(doc(db, 'fms_reports', `hazmat_inventory_${deptKey}`));
      if (!legacySnap.exists()) {
        showToast(isAr ? `لا يوجد سجل محفوظ لشهر ${prevKey}` : `No saved record for ${prevKey}`, 'info');
        return;
      }
      const prevData = legacySnap.data() as Partial<HazMatInventoryDoc>;
      const defaults = DEFAULT_HAZMAT_DOC(selectedDepartmentId);
      await saveHazmatDoc(
        {
          recordType: 'hazmat_inventory',
          departmentId: selectedDepartmentId || null,
          headerDate: getEndOfMonthDDMMYYYY(monthKey),
          departmentUnit: prevData.departmentUnit || defaults.departmentUnit,
          safetyCoordinator: prevData.safetyCoordinator || defaults.safetyCoordinator,
          items: Array.isArray(prevData.items) ? prevData.items : defaults.items,
          preparedBy: prevData.preparedBy || defaults.preparedBy,
          reviewedBy: prevData.reviewedBy || defaults.reviewedBy,
          approvedBy: prevData.approvedBy || defaults.approvedBy,
        },
        isAr ? `تم نسخ بيانات ${prevKey} إلى ${monthKey}` : `Copied from ${prevKey}`
      );
    } catch {
      showToast(isAr ? 'تعذر النسخ من الشهر السابق' : 'Failed to copy previous month', 'error');
    }
  };

  const saveProbeDoc = async (next: ProbeChecklistDoc, successMsg?: string) => {
    setProbeSaving(true);
    const payload: ProbeChecklistDoc = {
      ...next,
      recordType: 'us_probe_checklist',
      departmentId: selectedDepartmentId || null,
      monthKey,
      updatedAt: new Date().toISOString(),
      updatedBy: userName || user?.email || '',
    };
    setProbeDoc(payload);
    try {
      await setDoc(doc(db, 'fms_reports', `us_probe_log_${deptKey}_${monthKey}`), payload);
      if (successMsg) showToast(successMsg, 'success');
    } catch {
      showToast(isAr ? 'فشل حفظ سجل التطهير' : 'Failed to save checklist', 'error');
    } finally {
      setProbeSaving(false);
    }
  };

  // --- HazMat Computed ---
  const hazmatKPIs = useMemo(() => {
    let expired = 0;
    let expiringSoon = 0;
    let highHazard = 0;
    let overPermitted = 0;
    hazmatDoc.items.forEach((item) => {
      const exp = getWorstExpiryStatus(item.expireDate);
      if (exp === 'expired') expired++;
      if (exp === 'soon') expiringSoon++;
      if (item.healthHazard >= 2 || item.fireHazard >= 2 || item.reactivityHazard >= 2) highHazard++;
      const qty = getNumericTotalQty(item.quantity);
      const perm = parseFloat(item.permittedQty);
      if (!isNaN(qty) && !isNaN(perm) && perm >= 0 && qty > perm) overPermitted++;
    });
    return { total: hazmatDoc.items.length, expired, expiringSoon, highHazard, overPermitted };
  }, [hazmatDoc.items]);

  const filteredHazmatItems = useMemo(() => {
    const q = hazmatSearch.trim().toLowerCase();
    return hazmatDoc.items.filter((item) => {
      if (hazmatStateFilter !== 'ALL' && item.physicalState.toLowerCase() !== hazmatStateFilter.toLowerCase()) {
        return false;
      }
      if (hazmatExpiryFilter === 'ALERT') {
        const exp = getWorstExpiryStatus(item.expireDate);
        if (exp !== 'expired' && exp !== 'soon') return false;
      } else if (hazmatExpiryFilter === 'HAZARD') {
        if (!(item.healthHazard >= 2 || item.fireHazard >= 2 || item.reactivityHazard >= 2)) return false;
      } else if (hazmatExpiryFilter === 'OVER') {
        const qty = getNumericTotalQty(item.quantity);
        const perm = parseFloat(item.permittedQty);
        if (isNaN(qty) || isNaN(perm) || qty <= perm) return false;
      }
      if (q) {
        const hay = `${item.genericName} ${item.tradeName} ${item.manufacturer} ${item.lotNumber} ${item.purpose} ${item.physicalState}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [hazmatDoc.items, hazmatSearch, hazmatStateFilter, hazmatExpiryFilter]);

  // --- HazMat Actions ---
  const openAddItemModal = () => {
    setEditingItemId(null);
    setItemForm(EMPTY_HAZMAT_ITEM);
    setIsItemModalOpen(true);
  };

  const openEditItemModal = (item: HazMatItem) => {
    setEditingItemId(item.id);
    setItemForm({
      physicalState: item.physicalState,
      genericName: item.genericName,
      tradeName: item.tradeName,
      manufacturer: item.manufacturer,
      lotNumber: item.lotNumber,
      expireDate: item.expireDate,
      quantity: item.quantity,
      volume: item.volume,
      permittedQty: item.permittedQty,
      healthHazard: Number(item.healthHazard) || 0,
      fireHazard: Number(item.fireHazard) || 0,
      reactivityHazard: Number(item.reactivityHazard) || 0,
      specificHazard: item.specificHazard,
      purpose: item.purpose,
    });
    setIsItemModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemForm.genericName.trim() && !itemForm.tradeName.trim()) {
      showToast(isAr ? 'يرجى إدخال الاسم العلمي أو التجاري' : 'Enter generic or trade name', 'error');
      return;
    }
    const clampHazard = (n: number) => Math.max(0, Math.min(4, Math.round(Number(n) || 0)));
    const cleaned: Omit<HazMatItem, 'id'> = {
      ...itemForm,
      genericName: itemForm.genericName.trim(),
      tradeName: itemForm.tradeName.trim(),
      manufacturer: itemForm.manufacturer.trim(),
      lotNumber: itemForm.lotNumber.trim(),
      quantity: itemForm.quantity.trim(),
      volume: itemForm.volume.trim(),
      permittedQty: itemForm.permittedQty.trim(),
      specificHazard: itemForm.specificHazard.trim(),
      purpose: itemForm.purpose.trim(),
      healthHazard: clampHazard(itemForm.healthHazard),
      fireHazard: clampHazard(itemForm.fireHazard),
      reactivityHazard: clampHazard(itemForm.reactivityHazard),
    };

    const nextItems = editingItemId
      ? hazmatDoc.items.map((it) =>
          it.id === editingItemId
            ? {
                ...cleaned,
                id: editingItemId,
                ...(it.inventoryMaterialId ? { inventoryMaterialId: it.inventoryMaterialId } : {}),
                ...(it.inventoryBatchKey ? { inventoryBatchKey: it.inventoryBatchKey } : {}),
              }
            : it
        )
      : [...hazmatDoc.items, { ...cleaned, id: `hm-${Date.now()}` }];

    setIsItemModalOpen(false);
    await saveHazmatDoc(
      { ...hazmatDoc, items: nextItems },
      editingItemId
        ? isAr
          ? 'تم تعديل الصنف بنجاح'
          : 'Item updated'
        : isAr
        ? 'تمت إضافة الصنف بنجاح'
        : 'Item added'
    );
  };

  const handleDeleteItem = (item: HazMatItem) => {
    setConfirmDialog({
      title: isAr ? 'تأكيد الحذف' : 'Confirm Delete',
      message: isAr
        ? `هل تريد حذف "${item.tradeName || item.genericName}" من الجرد؟`
        : `Delete "${item.tradeName || item.genericName}" from inventory?`,
      onConfirm: async () => {
        const nextItems = hazmatDoc.items.filter((it) => it.id !== item.id);
        await saveHazmatDoc({ ...hazmatDoc, items: nextItems }, isAr ? 'تم حذف الصنف' : 'Item deleted');
      },
    });
  };

  const moveHazmatItem = async (itemId: string, direction: 'up' | 'down') => {
    const idx = hazmatDoc.items.findIndex((it) => it.id === itemId);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= hazmatDoc.items.length) return;
    const nextItems = [...hazmatDoc.items];
    [nextItems[idx], nextItems[swapIdx]] = [nextItems[swapIdx], nextItems[idx]];
    await saveHazmatDoc({ ...hazmatDoc, items: nextItems });
  };

  const reorderHazmatItems = async (sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const fromIdx = hazmatDoc.items.findIndex((it) => it.id === sourceId);
    const toIdx = hazmatDoc.items.findIndex((it) => it.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const nextItems = [...hazmatDoc.items];
    const [moved] = nextItems.splice(fromIdx, 1);
    nextItems.splice(toIdx, 0, moved);
    await saveHazmatDoc({ ...hazmatDoc, items: nextItems }, isAr ? 'تم تحديث ترتيب المواد' : 'Order updated');
  };

  const handleSortHazmatItems = async (
    mode: 'EXPIRY_ASC' | 'GENERIC_ASC' | 'TRADE_ASC' | 'STATE_ASC' | 'HAZARD_DESC' | 'QTY_DESC'
  ) => {
    if (hazmatDoc.items.length < 2) return;
    const nextItems = [...hazmatDoc.items];
    nextItems.sort((a, b) => {
      if (mode === 'EXPIRY_ASC') {
        const ea = getEarliestExpiryISO(a.expireDate);
        const eb = getEarliestExpiryISO(b.expireDate);
        if (ea !== eb) return ea.localeCompare(eb);
        return (a.genericName || '').localeCompare(b.genericName || '');
      }
      if (mode === 'GENERIC_ASC') {
        const c = (a.genericName || '').localeCompare(b.genericName || '', undefined, { sensitivity: 'base' });
        return c !== 0 ? c : (a.tradeName || '').localeCompare(b.tradeName || '', undefined, { sensitivity: 'base' });
      }
      if (mode === 'TRADE_ASC') {
        const ta = (a.tradeName || a.genericName || '').trim();
        const tb = (b.tradeName || b.genericName || '').trim();
        return ta.localeCompare(tb, undefined, { sensitivity: 'base' });
      }
      if (mode === 'STATE_ASC') {
        const s = (a.physicalState || '').localeCompare(b.physicalState || '', undefined, { sensitivity: 'base' });
        return s !== 0 ? s : (a.genericName || '').localeCompare(b.genericName || '', undefined, { sensitivity: 'base' });
      }
      if (mode === 'HAZARD_DESC') {
        const ha = Math.max(a.healthHazard || 0, a.fireHazard || 0, a.reactivityHazard || 0) * 10 + (a.healthHazard || 0) + (a.fireHazard || 0) + (a.reactivityHazard || 0);
        const hb = Math.max(b.healthHazard || 0, b.fireHazard || 0, b.reactivityHazard || 0) * 10 + (b.healthHazard || 0) + (b.fireHazard || 0) + (b.reactivityHazard || 0);
        if (hb !== ha) return hb - ha;
        return (a.genericName || '').localeCompare(b.genericName || '');
      }
      const qa = getNumericTotalQty(a.quantity) || 0;
      const qb = getNumericTotalQty(b.quantity) || 0;
      if (qb !== qa) return qb - qa;
      return (a.genericName || '').localeCompare(b.genericName || '');
    });
    await saveHazmatDoc({ ...hazmatDoc, items: nextItems }, isAr ? 'تم ترتيب المواد في الورقة' : 'Sheet sorted');
  };

  const openHeaderEdit = () => {
    setHeaderDraft({
      headerDate: hazmatDoc.headerDate,
      departmentUnit: hazmatDoc.departmentUnit,
      safetyCoordinator: hazmatDoc.safetyCoordinator,
      preparedName: hazmatDoc.preparedBy.name,
      preparedTitle: hazmatDoc.preparedBy.title,
      reviewedName: hazmatDoc.reviewedBy.name,
      reviewedTitle: hazmatDoc.reviewedBy.title,
      approvedName: hazmatDoc.approvedBy.name,
      approvedTitle: hazmatDoc.approvedBy.title,
    });
    setIsHeaderModalOpen(true);
  };

  const handleSaveHeader = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsHeaderModalOpen(false);
    await saveHazmatDoc(
      {
        ...hazmatDoc,
        headerDate: headerDraft.headerDate.trim(),
        departmentUnit: headerDraft.departmentUnit.trim(),
        safetyCoordinator: headerDraft.safetyCoordinator.trim(),
        preparedBy: { name: headerDraft.preparedName.trim(), title: headerDraft.preparedTitle.trim() },
        reviewedBy: { name: headerDraft.reviewedName.trim(), title: headerDraft.reviewedTitle.trim() },
        approvedBy: { name: headerDraft.approvedName.trim(), title: headerDraft.approvedTitle.trim() },
      },
      isAr ? 'تم تحديث بيانات النموذج والتوقيعات' : 'Header & signatures updated'
    );
  };

  const handleResetDefaultHazmat = () => {
    if (!isManager) return;
    setConfirmDialog({
      title: isAr ? 'استعادة البيانات الأصلية' : 'Restore Defaults',
      message: isAr
        ? 'هل تريد استعادة قائمة الـ 12 مادة الأصلية من النموذج؟ سيتم استبدال التعديلات الحالية.'
        : 'Restore the original 12 default HazMat items?',
      onConfirm: async () => {
        await saveHazmatDoc(DEFAULT_HAZMAT_DOC(selectedDepartmentId), isAr ? 'تمت استعادة البيانات الافتراضية' : 'Defaults restored');
      },
    });
  };

  const exportHazmatCSV = () => {
    const header = [
      'S.N.',
      'Physical state',
      'Generic Name',
      'Trade Name',
      'Manufacturer / Company',
      'Lot #',
      'Expire Date (dd/mm/yyyy)',
      'Quantity',
      'Volume',
      'Permitted Qty',
      'Health Hazard (0-4)',
      'Fire Hazard (0-4)',
      'Reactivity Hazard (0-4)',
      'Specific Hazard',
      'Purpose of use',
    ];
    const rows = hazmatDoc.items.map((it, idx) => [
      String(idx + 1),
      it.physicalState,
      it.genericName,
      it.tradeName,
      it.manufacturer,
      splitMultilineValues(it.lotNumber).join(' | '),
      splitMultilineValues(it.expireDate).map((d) => formatDateDDMMYYYY(d)).join(' | ') || '-',
      splitMultilineValues(it.quantity).join(' | '),
      it.volume,
      it.permittedQty,
      String(it.healthHazard),
      String(it.fireHazard),
      String(it.reactivityHazard),
      it.specificHazard,
      it.purpose,
    ]);
    downloadCSV(`hazmat_inventory_${hazmatDoc.departmentUnit || 'unit'}_${monthKey}.csv`, [header, ...rows]);
  };

  // --- Pull from Inventory Helpers & Actions ---
  const guessPhysicalState = (name: string): string => {
    const n = name.toLowerCase();
    if (n.includes('gel') || n.includes('jelly') || n.includes('جل') || n.includes('كريم')) return 'Gel';
    if (n.includes('wipe') || n.includes('fabric') || n.includes('منديل') || n.includes('مناديل')) return 'Fabric';
    if (n.includes('barium') || n.includes('powder') || n.includes('solid') || n.includes('باريوم') || n.includes('بودر')) return 'Solid';
    if (n.includes('gas') || n.includes('oxygen') || n.includes('غاز')) return 'Gas';
    return 'Liquid';
  };

  const guessPurpose = (name: string): string => {
    const n = name.toLowerCase();
    if (n.includes('dotarem') || n.includes('gadot') || n.includes('mri')) return 'MRI contrast Media';
    if (n.includes('omnipaque') || n.includes('jodascan') || n.includes('iohexol') || n.includes('contrast') || n.includes('صبغ')) return 'Contrast Media';
    if (n.includes('ultrasound') || n.includes('transound') || n.includes('سونار')) return 'Ultrasound exam';
    if (n.includes('barium') || n.includes('باريوم')) return 'GI studies';
    if (n.includes('wipe') || n.includes('steripro') || n.includes('disinf') || n.includes('مطهر')) return 'Disinfectant wipes';
    if (n.includes('alcohol') || n.includes('naphcare') || n.includes('كحول') || n.includes('معقم')) return 'Hand Hygiene';
    if (n.includes('iodine') || n.includes('defodin') || n.includes('lidocaine') || n.includes('avocaine') || n.includes('k-jelly')) return 'Pre-procedure';
    return '';
  };

  const parseFirestoreDate = (raw: any): Date | null => {
    if (!raw) return null;
    if (typeof raw.toDate === 'function') return raw.toDate();
    if (typeof raw.seconds === 'number') return new Date(raw.seconds * 1000);
    const d = new Date(raw);
    return isNaN(d.getTime()) ? null : d;
  };

  const isHazmatCandidate = useCallback(
    (item: {
      healthHazard: number;
      fireHazard: number;
      reactivityHazard: number;
      specificHazard?: string;
      permittedQty?: string;
      matchedItemId?: string | null;
    }) =>
      item.healthHazard > 0 ||
      item.fireHazard > 0 ||
      item.reactivityHazard > 0 ||
      Boolean((item.specificHazard || '').trim()) ||
      Boolean((item.permittedQty || '').trim()) ||
      Boolean(item.matchedItemId),
    []
  );

  const buildDepartmentInventoryCandidates = useCallback(
    async (
      targetDeptId: string,
      targetMonthKey: string,
      currentItems: HazMatItem[],
      qtySource: 'used' | 'stock' = 'stock',
      volSource: 'used' | 'pack' = 'pack'
    ): Promise<InventoryPullCandidate[]> => {
      // Strict per-department isolation: never query across other departments.
      if (!targetDeptId) return [];
      const qMat = query(collection(inventoryDb, 'materials'), where('departmentId', '==', targetDeptId));
      const qUse = query(collection(inventoryDb, 'usages'), where('departmentId', '==', targetDeptId));
      const qInv = query(collection(inventoryDb, 'invoices'), where('departmentId', '==', targetDeptId));

      const [matSnap, useSnap, invSnap] = await Promise.all([getDocs(qMat), getDocs(qUse), getDocs(qInv)]);

      type MatHolder = {
        materialId: string | null;
        rawName: string;
        stockQty: number;
        matMeta: any;
        latestExpiry: string;
        latestInvTs: number;
        latestInvTrade: string;
        latestInvMfg: string;
        latestInvLot: string;
        batchesById: Map<string, any>;
      };

      const matMap = new Map<string, MatHolder>();
      const ensureMat = (rawName: string): MatHolder | null => {
        const clean = String(rawName || '').trim();
        const key = clean.toLowerCase();
        if (!key) return null;
        if (!matMap.has(key)) {
          matMap.set(key, {
            materialId: null,
            rawName: clean,
            stockQty: 0,
            matMeta: null,
            latestExpiry: '',
            latestInvTs: 0,
            latestInvTrade: '',
            latestInvMfg: '',
            latestInvLot: '',
            batchesById: new Map(),
          });
        }
        return matMap.get(key)!;
      };

      matSnap.forEach((d: any) => {
        const data = d.data() || {};
        // Double-guard against mismatched department documents
        if (data.departmentId && data.departmentId !== targetDeptId) return;
        const holder = ensureMat(data.name);
        if (!holder) return;
        if (!holder.materialId) holder.materialId = d.id;
        holder.stockQty = Number(data.quantity) || 0;
        holder.matMeta = data;
        if (Array.isArray(data.batches)) {
          data.batches.forEach((b: any) => {
            if (b && b.id) holder.batchesById.set(String(b.id), b);
          });
        }
      });

      invSnap.forEach((d: any) => {
        const data = d.data() || {};
        if (data.isCorrection) return;
        if (data.departmentId && data.departmentId !== targetDeptId) return;
        const holder = ensureMat(data.material);
        if (!holder) return;
        const dt = parseFirestoreDate(data.date);
        const ts = dt ? dt.getTime() : 0;
        if (ts >= holder.latestInvTs) {
          holder.latestInvTs = ts;
          if (data.expiryDate) holder.latestExpiry = String(data.expiryDate).trim();
          if (data.tradeName) holder.latestInvTrade = String(data.tradeName).trim();
          if (data.manufacturer) holder.latestInvMfg = String(data.manufacturer).trim();
          if (data.lotNumber) holder.latestInvLot = String(data.lotNumber).trim();
        }
      });

      type BatchAgg = {
        matNameKey: string;
        rawName: string;
        materialId: string | null;
        batchId: string | null;
        batchKey: string;
        batchLabel: string;
        stockQty: number;
        usedInMonth: number;
        usageCount: number;
        tradeName: string;
        manufacturer: string;
        lotNumber: string;
        expireDate: string;
        meta: any;
        matMeta: any;
      };

      const aggMap = new Map<string, BatchAgg>();
      const ensureAgg = (
        matNameKey: string,
        holder: MatHolder,
        batchId: string | null,
        subKey: string,
        overrideMeta?: { tradeName?: string; manufacturer?: string; lotNumber?: string; expireDate?: string; batchLabel?: string; batchObj?: any }
      ): BatchAgg => {
        const compositeId = `${holder.materialId || matNameKey}::${subKey}`;
        if (!aggMap.has(compositeId)) {
          const m = holder.matMeta || {};
          const bObj = overrideMeta?.batchObj || (batchId ? holder.batchesById.get(batchId) : null) || null;
          const trade = (bObj?.tradeName || overrideMeta?.tradeName || (batchId ? '' : holder.latestInvTrade || m.tradeName || '')).toString().trim();
          const mfg = (bObj?.manufacturer || overrideMeta?.manufacturer || (batchId ? '' : holder.latestInvMfg || m.manufacturer || '')).toString().trim();
          const lot = (bObj?.lotNumber || overrideMeta?.lotNumber || (batchId ? '' : holder.latestInvLot || m.lotNumber || '')).toString().trim();
          const exp = (bObj?.expireDate || overrideMeta?.expireDate || (batchId ? '' : holder.latestExpiry || m.expireDate || '')).toString().trim();
          const labelParts: string[] = [];
          if (trade) labelParts.push(trade);
          if (mfg) labelParts.push(mfg);
          const fallbackLabel = overrideMeta?.batchLabel || labelParts.join(' • ');
          const bStock = bObj
            ? Number(bObj.quantity) || 0
            : holder.batchesById.size > 0
            ? Math.max(
                0,
                Math.round(
                  (holder.stockQty -
                    Array.from(holder.batchesById.values()).reduce((s, x) => s + (Number(x.quantity) || 0), 0)) *
                    100
                ) / 100
              )
            : holder.stockQty;
          aggMap.set(compositeId, {
            matNameKey,
            rawName: holder.rawName,
            materialId: holder.materialId,
            batchId: bObj ? String(bObj.id) : null,
            batchKey: compositeId,
            batchLabel: fallbackLabel,
            stockQty: bStock,
            usedInMonth: 0,
            usageCount: 0,
            tradeName: trade,
            manufacturer: mfg,
            lotNumber: lot,
            expireDate: exp,
            meta: bObj || m,
            matMeta: m,
          });
        }
        return aggMap.get(compositeId)!;
      };

      // Always seed all configured batches and base/unassigned stock (even when unused this month)
      matMap.forEach((holder, matNameKey) => {
        if (holder.batchesById.size > 0) {
          holder.batchesById.forEach((bObj, bId) => {
            ensureAgg(matNameKey, holder, bId, bId, { batchObj: bObj });
          });
          const sumB = Array.from(holder.batchesById.values()).reduce((s, x) => s + (Number(x.quantity) || 0), 0);
          const rem = Math.max(0, Math.round((holder.stockQty - sumB) * 100) / 100);
          if (rem > 0) {
            ensureAgg(matNameKey, holder, null, 'BASE');
          }
        } else {
          ensureAgg(matNameKey, holder, null, 'BASE');
        }
      });

      // Aggregate non-correction usages in the selected monthKey (strictly within department)
      useSnap.forEach((d: any) => {
        const data = d.data() || {};
        if (data.isCorrection) return;
        if (data.departmentId && data.departmentId !== targetDeptId) return;
        const dt = parseFirestoreDate(data.date);
        if (!dt) return;
        const mk = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
        if (mk !== targetMonthKey) return;
        const holder = ensureMat(data.material);
        if (!holder) return;
        const matNameKey = holder.rawName.toLowerCase();

        const rawBatchId = data.batchId ? String(data.batchId).trim() : '';
        const uTrade = data.tradeName ? String(data.tradeName).trim() : '';
        const uMfg = data.manufacturer ? String(data.manufacturer).trim() : '';
        const uLot = data.lotNumber ? String(data.lotNumber).trim() : '';
        const uExp = data.expireDate ? String(data.expireDate).trim() : '';

        let agg: BatchAgg;
        if (rawBatchId && holder.batchesById.has(rawBatchId)) {
          agg = ensureAgg(matNameKey, holder, rawBatchId, rawBatchId, {
            batchObj: holder.batchesById.get(rawBatchId),
          });
        } else if (rawBatchId) {
          agg = ensureAgg(matNameKey, holder, null, rawBatchId, {
            tradeName: uTrade,
            manufacturer: uMfg,
            lotNumber: uLot,
            expireDate: uExp,
            batchLabel: data.batchLabel ? String(data.batchLabel).trim() : undefined,
          });
        } else if (uTrade || uMfg || uLot) {
          const metaKey = `META_${uTrade.toLowerCase()}_${uMfg.toLowerCase()}_${uLot.toLowerCase()}`;
          agg = ensureAgg(matNameKey, holder, null, metaKey, {
            tradeName: uTrade,
            manufacturer: uMfg,
            lotNumber: uLot,
            expireDate: uExp,
          });
        } else {
          agg = ensureAgg(matNameKey, holder, null, 'BASE');
        }

        agg.usedInMonth += Number(data.amount) || 0;
        agg.usageCount += 1;
      });

      // Group entries of the SAME material + SAME brand/company with different Lot # / Expiry into ONE row
      type GroupedAgg = {
        groupKey: string;
        matNameKey: string;
        rawName: string;
        materialId: string | null;
        tradeName: string;
        manufacturer: string;
        entries: BatchAgg[];
        rawBatchKeys: Set<string>;
      };

      const groupedMap = new Map<string, GroupedAgg>();
      aggMap.forEach((entry) => {
        const matKey = entry.materialId || entry.matNameKey;
        const brandKey = `${entry.tradeName.trim().toLowerCase()}|${entry.manufacturer.trim().toLowerCase()}`;
        const groupKey = `${matKey}::GROUP::${brandKey}`;
        if (!groupedMap.has(groupKey)) {
          groupedMap.set(groupKey, {
            groupKey,
            matNameKey: entry.matNameKey,
            rawName: entry.rawName,
            materialId: entry.materialId,
            tradeName: entry.tradeName,
            manufacturer: entry.manufacturer,
            entries: [],
            rawBatchKeys: new Set(),
          });
        }
        const g = groupedMap.get(groupKey)!;
        g.entries.push(entry);
        g.rawBatchKeys.add(entry.batchKey);
      });

      const clampH = (v: any) => Math.max(0, Math.min(4, Math.round(Number(v) || 0)));
      const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
      const candidates: InventoryPullCandidate[] = [];

      groupedMap.forEach((group) => {
        // Prioritize active entries (stock > 0 or used > 0) when collecting lots/expiries; fallback to all if all empty
        const activeEntries = group.entries.filter((e) => e.stockQty > 0 || e.usedInMonth > 0);
        const displayEntries = activeEntries.length > 0 ? activeEntries : group.entries;
        const sortedEntries = [...displayEntries].sort((a, b) =>
          (a.expireDate || '9999-99-99').localeCompare(b.expireDate || '9999-99-99')
        );
        const primary = sortedEntries[0];
        const m = primary.meta || {};
        const baseM = primary.matMeta || {};

        const totalStock = round2(group.entries.reduce((s, e) => s + (Number(e.stockQty) || 0), 0));
        const totalUsed = round2(group.entries.reduce((s, e) => s + (Number(e.usedInMonth) || 0), 0));
        const totalUsageCount = group.entries.reduce((s, e) => s + (Number(e.usageCount) || 0), 0);

        // Aggregate (lot, expireDate) pairs with their per-lot stock & monthly usage so all 3 columns align vertically
        const pairMap = new Map<string, { lot: string; exp: string; stockQty: number; usedInMonth: number }>();
        sortedEntries.forEach((e) => {
          const lot = (e.lotNumber || '').trim();
          const exp = (e.expireDate || '').trim();
          if (!lot && !exp && e.stockQty === 0 && e.usedInMonth === 0) return;
          const pk = `${lot.toLowerCase()}|${exp}`;
          if (!pairMap.has(pk)) {
            pairMap.set(pk, { lot, exp, stockQty: 0, usedInMonth: 0 });
          }
          const pair = pairMap.get(pk)!;
          pair.stockQty = round2(pair.stockQty + (Number(e.stockQty) || 0));
          pair.usedInMonth = round2(pair.usedInMonth + (Number(e.usedInMonth) || 0));
        });
        const uniquePairs = Array.from(pairMap.values()).sort((a, b) =>
          (a.exp || '9999-99-99').localeCompare(b.exp || '9999-99-99')
        );

        const hasAnyLot = uniquePairs.some((p) => p.lot);
        const hasAnyExp = uniquePairs.some((p) => p.exp);
        const isMultiPair = uniquePairs.length > 1;
        const mergedLot = hasAnyLot
          ? isMultiPair
            ? uniquePairs.map((p) => p.lot || '-').join('\n')
            : uniquePairs[0].lot
          : '';
        const mergedExp = hasAnyExp
          ? isMultiPair
            ? uniquePairs.map((p) => p.exp || '-').join('\n')
            : uniquePairs[0].exp
          : '';
        const mergedStockQty = isMultiPair
          ? uniquePairs.map((p) => String(round2(p.stockQty))).join('\n')
          : String(totalStock);
        const mergedUsedQty = isMultiPair
          ? uniquePairs.map((p) => String(round2(p.usedInMonth))).join('\n')
          : String(totalUsed);

        const isGroupedMultiBatch = group.entries.length > 1;
        const singleBatchId = !isGroupedMultiBatch ? primary.batchId : null;
        const singleBatchKey = !isGroupedMultiBatch ? primary.batchKey : group.groupKey;
        const labelParts: string[] = [];
        if (group.tradeName) labelParts.push(group.tradeName);
        if (group.manufacturer) labelParts.push(group.manufacturer);
        const batchLabel = labelParts.join(' • ') || (isGroupedMultiBatch ? `${group.entries.length} lots` : primary.batchLabel);

        const invGeneric =
          group.entries.map((e) => (e.meta?.genericName || e.matMeta?.genericName || '').toString().trim()).find(Boolean) || '';
        const invPackVol =
          group.entries.map((e) => (e.meta?.volume || e.matMeta?.volume || '').toString().trim()).find(Boolean) || '';
        const invPermitted =
          group.entries.map((e) => (e.meta?.permittedQty || e.matMeta?.permittedQty || '').toString().trim()).find(Boolean) || '';
        const invSpecific =
          group.entries.map((e) => (e.meta?.specificHazard || e.matMeta?.specificHazard || '').toString().trim()).find(Boolean) || '';
        const invPurpose =
          group.entries.map((e) => (e.meta?.purpose || e.matMeta?.purpose || '').toString().trim()).find(Boolean) || '';

        const maxHazard = (field: 'healthHazard' | 'fireHazard' | 'reactivityHazard'): number | undefined => {
          let found = false;
          let maxVal = 0;
          group.entries.forEach((e) => {
            const raw = e.meta?.[field] !== undefined ? e.meta[field] : e.matMeta?.[field];
            if (raw !== undefined) {
              found = true;
              maxVal = Math.max(maxVal, clampH(raw));
            }
          });
          return found ? maxVal : undefined;
        };

        const groupHealth = maxHazard('healthHazard');
        const groupFire = maxHazard('fireHazard');
        const groupReact = maxHazard('reactivityHazard');

        // Strict deterministic matching against current department's HazMat rows
        let match: HazMatItem | undefined;
        let matchType: 'id' | 'exact_trade' | 'exact_name' | 'none' = 'none';
        let isAmbiguousMatch = false;

        // 1) Exact group key or any constituent batch key match
        const byGroupKey = currentItems.filter(
          (it) =>
            it.inventoryBatchKey &&
            (it.inventoryBatchKey === group.groupKey || group.rawBatchKeys.has(it.inventoryBatchKey))
        );
        if (byGroupKey.length === 1) {
          match = byGroupKey[0];
          matchType = 'id';
        } else if (byGroupKey.length > 1) {
          // Pick first matching row when collapsing older split lots into the new grouped row
          match = byGroupKey[0];
          matchType = 'id';
        }

        // 2) Exact material ID match (when no brand conflict)
        if (!match && !isAmbiguousMatch && group.materialId && !group.tradeName) {
          const byId = currentItems.filter(
            (it) =>
              it.inventoryMaterialId &&
              it.inventoryMaterialId === group.materialId &&
              (!it.tradeName || !it.tradeName.trim())
          );
          if (byId.length === 1) {
            match = byId[0];
            matchType = 'id';
          } else if (byId.length > 1) {
            isAmbiguousMatch = true;
          }
        }

        // 3) Exact tradeName match (unique)
        if (!match && !isAmbiguousMatch && group.tradeName) {
          const tLow = group.tradeName.toLowerCase();
          const byTrade = currentItems.filter((it) => (it.tradeName || '').trim().toLowerCase() === tLow);
          if (byTrade.length === 1) {
            match = byTrade[0];
            matchType = 'exact_trade';
          } else if (byTrade.length > 1) {
            isAmbiguousMatch = true;
          }
        }

        // 4) Exact raw name match (for unbranded base rows)
        if (!match && !isAmbiguousMatch && !group.tradeName) {
          const byExactName = currentItems.filter((it) => {
            const g = (it.genericName || '').trim().toLowerCase();
            const t = (it.tradeName || '').trim().toLowerCase();
            return (t && t === group.matNameKey) || (g && g === group.matNameKey);
          });
          if (byExactName.length === 1) {
            match = byExactName[0];
            matchType = 'exact_name';
          } else if (byExactName.length > 1) {
            isAmbiguousMatch = true;
          }
        }

        const defaultQtyLines = qtySource === 'used' ? mergedUsedQty : mergedStockQty;
        const defaultVol = volSource === 'used' ? String(totalUsed) : invPackVol || (match ? match.volume : '');

        candidates.push({
          key: singleBatchKey,
          materialId: group.materialId,
          batchId: singleBatchId,
          batchKey: singleBatchKey,
          batchLabel,
          rawName: group.rawName,
          stockQty: totalStock,
          usedInMonth: totalUsed,
          usageCount: totalUsageCount,
          batchCount: uniquePairs.length || group.entries.length,
          isGroupedMultiBatch,
          stockQtyLines: mergedStockQty,
          usedQtyLines: mergedUsedQty,
          latestExpiry: mergedExp,
          packVolume: invPackVol,
          matchedItemId: match ? match.id : null,
          matchedLabel: match ? match.tradeName || match.genericName : '',
          matchType,
          isAmbiguousMatch,
          targetItemId: match ? match.id : '__NEW__',
          selected: false,
          physicalState: m.physicalState || baseM.physicalState || (match ? match.physicalState : guessPhysicalState(group.rawName)),
          genericName: invGeneric || (match ? match.genericName : group.rawName),
          tradeName: group.tradeName || (match ? match.tradeName : ''),
          manufacturer: group.manufacturer || (match ? match.manufacturer : ''),
          lotNumber: mergedLot || (match ? match.lotNumber : ''),
          quantity: defaultQtyLines,
          volume: defaultVol,
          permittedQty: invPermitted || (match ? match.permittedQty : ''),
          healthHazard: groupHealth !== undefined ? groupHealth : match ? match.healthHazard : 0,
          fireHazard: groupFire !== undefined ? groupFire : match ? match.fireHazard : 0,
          reactivityHazard: groupReact !== undefined ? groupReact : match ? match.reactivityHazard : 0,
          specificHazard: invSpecific || (match ? match.specificHazard : ''),
          expireDate: mergedExp || (match ? match.expireDate : ''),
          purpose: invPurpose || (match ? match.purpose : guessPurpose(group.rawName)),
        });
      });

      return candidates;
    },
    []
  );

  const fetchInventoryCandidates = useCallback(
    async (
      qtySource: 'used' | 'stock' = 'stock',
      filterMode: 'HAZMAT' | 'ALL' | 'USED_MONTH' = 'HAZMAT',
      volSource: 'used' | 'pack' = 'pack',
      autoFallbackToAll: boolean = false
    ) => {
      if (!selectedDepartmentId) {
        setInvPullItems([]);
        showToast(isAr ? 'يرجى اختيار القسم أولاً لسحب مواده' : 'Please select a department first', 'info');
        return;
      }
      setInvPullLoading(true);
      try {
        const candidates = await buildDepartmentInventoryCandidates(
          selectedDepartmentId,
          monthKey,
          hazmatDoc.items,
          qtySource,
          volSource
        );

        const hasAnyHazmat = candidates.some((c) => isHazmatCandidate(c));
        const effectiveFilter: 'HAZMAT' | 'ALL' | 'USED_MONTH' =
          autoFallbackToAll && filterMode === 'HAZMAT' && !hasAnyHazmat ? 'ALL' : filterMode;

        const finalizedCandidates = candidates.map((c) => {
          const isActive = c.stockQty > 0 || c.usedInMonth > 0;
          const shouldSelect =
            effectiveFilter === 'HAZMAT'
              ? isHazmatCandidate(c) && isActive
              : effectiveFilter === 'ALL'
              ? isActive
              : c.usedInMonth > 0;
          return { ...c, selected: shouldSelect };
        });

        finalizedCandidates.sort((a, b) => {
          const ah = isHazmatCandidate(a) ? 1 : 0;
          const bh = isHazmatCandidate(b) ? 1 : 0;
          if (bh !== ah) return bh - ah;
          const aActive = a.stockQty > 0 || a.usedInMonth > 0 ? 1 : 0;
          const bActive = b.stockQty > 0 || b.usedInMonth > 0 ? 1 : 0;
          if (bActive !== aActive) return bActive - aActive;
          if (b.usedInMonth !== a.usedInMonth) return b.usedInMonth - a.usedInMonth;
          if (b.stockQty !== a.stockQty) return b.stockQty - a.stockQty;
          if (a.rawName !== b.rawName) return a.rawName.localeCompare(b.rawName);
          return a.batchLabel.localeCompare(b.batchLabel);
        });

        if (effectiveFilter !== filterMode) {
          setInvPullFilter(effectiveFilter);
        }
        setInvPullItems(finalizedCandidates);
      } catch {
        showToast(isAr ? 'تعذر قراءة بيانات مخزن القسم' : 'Failed to load department inventory', 'error');
      } finally {
        setInvPullLoading(false);
      }
    },
    [selectedDepartmentId, monthKey, hazmatDoc.items, isAr, showToast, isHazmatCandidate, buildDepartmentInventoryCandidates]
  );

  // Auto-pull current department's HazMat items (including unused stock) whenever month/department is selected
  useEffect(() => {
    const currentKey = `${deptKey}_${monthKey}`;
    if (activeTab !== 'hazmat') return;
    if (!selectedDepartmentId) return;
    if (hazmatLoading || hazmatLoadedKey !== currentKey) return;
    if (autoSyncedKeyRef.current === currentKey) return;
    autoSyncedKeyRef.current = currentKey;

    (async () => {
      setHazmatAutoSyncing(true);
      try {
        const snapshotDoc = hazmatDocRef.current;
        const candidates = await buildDepartmentInventoryCandidates(
          selectedDepartmentId,
          monthKey,
          snapshotDoc.items,
          'stock',
          'pack'
        );
        if (autoSyncedKeyRef.current !== currentKey || candidates.length === 0) return;

        const hasAnyHazmat = candidates.some((c) => isHazmatCandidate(c));
        const toSync = hasAnyHazmat
          ? candidates.filter((c) => isHazmatCandidate(c) && (c.stockQty > 0 || c.usedInMonth > 0))
          : snapshotDoc.items.length === 0
          ? candidates.filter((c) => c.stockQty > 0 || c.usedInMonth > 0)
          : [];

        if (toSync.length === 0) return;

        const nextItems: HazMatItem[] = [...snapshotDoc.items];
        const removedIds = new Set<string>();
        let changed = false;
        let addedCount = 0;
        let updatedCount = 0;

        toSync.forEach((cand, idx) => {
          // If an existing doc had older split rows for the same material+brand, merge them cleanly into one grouped row
          const sameBrandRows = nextItems.filter(
            (it) =>
              !removedIds.has(it.id) &&
              cand.materialId &&
              it.inventoryMaterialId === cand.materialId &&
              (it.tradeName || '').trim().toLowerCase() === (cand.tradeName || '').trim().toLowerCase() &&
              (it.manufacturer || '').trim().toLowerCase() === (cand.manufacturer || '').trim().toLowerCase()
          );

          const targetId = cand.matchedItemId || (sameBrandRows.length > 0 ? sameBrandRows[0].id : null);
          if (sameBrandRows.length > 1) {
            sameBrandRows.slice(1).forEach((dup) => {
              if (dup.id !== targetId) {
                removedIds.add(dup.id);
                changed = true;
              }
            });
          }

          if (targetId) {
            const targetIdx = nextItems.findIndex((it) => it.id === targetId && !removedIds.has(it.id));
            if (targetIdx !== -1) {
              const prev = nextItems[targetIdx];
              const nextQty = cand.quantity.trim() || prev.quantity;
              const nextLot = cand.lotNumber.trim() || prev.lotNumber;
              const nextExp = cand.expireDate || prev.expireDate;
              const nextVol = prev.volume.trim() || cand.volume.trim();
              const nextPerm = prev.permittedQty.trim() || cand.permittedQty.trim();
              const nextPurp = prev.purpose.trim() || cand.purpose.trim();
              const nextSpec = prev.specificHazard.trim() || cand.specificHazard.trim();
              const nextHealth = prev.healthHazard || cand.healthHazard;
              const nextFire = prev.fireHazard || cand.fireHazard;
              const nextReact = prev.reactivityHazard || cand.reactivityHazard;
              const nextMatId = cand.materialId || prev.inventoryMaterialId;
              const nextBatchKey = cand.batchKey || prev.inventoryBatchKey;

              const rowChanged =
                nextQty !== prev.quantity ||
                nextLot !== prev.lotNumber ||
                nextExp !== prev.expireDate ||
                nextVol !== prev.volume ||
                nextPerm !== prev.permittedQty ||
                nextPurp !== prev.purpose ||
                nextSpec !== prev.specificHazard ||
                nextHealth !== prev.healthHazard ||
                nextFire !== prev.fireHazard ||
                nextReact !== prev.reactivityHazard ||
                nextMatId !== prev.inventoryMaterialId ||
                nextBatchKey !== prev.inventoryBatchKey;

              if (rowChanged) {
                nextItems[targetIdx] = {
                  ...prev,
                  quantity: nextQty,
                  lotNumber: nextLot,
                  expireDate: nextExp,
                  volume: nextVol,
                  permittedQty: nextPerm,
                  purpose: nextPurp,
                  specificHazard: nextSpec,
                  healthHazard: nextHealth,
                  fireHazard: nextFire,
                  reactivityHazard: nextReact,
                  ...(nextMatId ? { inventoryMaterialId: nextMatId } : {}),
                  ...(nextBatchKey ? { inventoryBatchKey: nextBatchKey } : {}),
                };
                updatedCount++;
                changed = true;
              }
              return;
            }
          }

          nextItems.push({
            id: `hm-auto-${Date.now()}-${idx}`,
            physicalState: cand.physicalState || 'Liquid',
            genericName: cand.genericName.trim() || cand.rawName,
            tradeName: cand.tradeName.trim(),
            manufacturer: cand.manufacturer.trim(),
            lotNumber: cand.lotNumber.trim(),
            expireDate: cand.expireDate || '',
            quantity: cand.quantity.trim(),
            volume: cand.volume.trim(),
            permittedQty: cand.permittedQty.trim(),
            healthHazard: cand.healthHazard,
            fireHazard: cand.fireHazard,
            reactivityHazard: cand.reactivityHazard,
            specificHazard: cand.specificHazard.trim(),
            purpose: cand.purpose.trim(),
            ...(cand.materialId ? { inventoryMaterialId: cand.materialId } : {}),
            ...(cand.batchKey ? { inventoryBatchKey: cand.batchKey } : {}),
          });
          addedCount++;
          changed = true;
        });

        const finalItems = removedIds.size > 0 ? nextItems.filter((it) => !removedIds.has(it.id)) : nextItems;
        if (changed && autoSyncedKeyRef.current === currentKey) {
          const msgAr =
            addedCount > 0 && updatedCount > 0
              ? `تم سحب ${addedCount} مادة جديدة وتحديث ${updatedCount} من مخزن القسم تلقائياً`
              : addedCount > 0
              ? `تم سحب ${addedCount} مادة من مخزن القسم تلقائياً`
              : `تم تحديث ${updatedCount} مادة من مخزن القسم تلقائياً`;
          const msgEn = `Auto-synced ${addedCount} added, ${updatedCount} updated from department stock`;
          await saveHazmatDoc({ ...snapshotDoc, items: finalItems }, isAr ? msgAr : msgEn);
        }
      } catch {
        // Silent fail on auto-sync; user can still use the manual button
      } finally {
        if (autoSyncedKeyRef.current === currentKey) {
          setHazmatAutoSyncing(false);
        }
      }
    })();
  }, [activeTab, deptKey, monthKey, selectedDepartmentId, hazmatLoading, hazmatLoadedKey, buildDepartmentInventoryCandidates, isHazmatCandidate, isAr]);

  const openInventoryPullModal = async () => {
    setIsInvPullOpen(true);
    setInvPullSearch('');
    setInvPullFilter('HAZMAT');
    setInvQtySource('stock');
    setInvVolSource('pack');
    await fetchInventoryCandidates('stock', 'HAZMAT', 'pack', true);
  };

  const handleInvFilterChange = (nextFilter: 'HAZMAT' | 'ALL' | 'USED_MONTH') => {
    setInvPullFilter(nextFilter);
    setInvPullItems((prev) =>
      prev.map((item) => {
        const isActive = item.stockQty > 0 || item.usedInMonth > 0;
        const shouldSelect =
          nextFilter === 'HAZMAT'
            ? isHazmatCandidate(item) && isActive
            : nextFilter === 'ALL'
            ? isActive
            : item.usedInMonth > 0;
        return { ...item, selected: shouldSelect };
      })
    );
  };

  const handleInvQtySourceChange = (nextSource: 'used' | 'stock') => {
    setInvQtySource(nextSource);
    setInvPullItems((prev) =>
      prev.map((item) => ({
        ...item,
        quantity:
          nextSource === 'used'
            ? item.usedQtyLines || String(Math.round(item.usedInMonth * 100) / 100)
            : item.stockQtyLines || String(Math.round(item.stockQty * 100) / 100),
      }))
    );
  };

  const handleInvVolSourceChange = (nextSource: 'used' | 'pack') => {
    setInvVolSource(nextSource);
    setInvPullItems((prev) =>
      prev.map((item) => ({
        ...item,
        volume: nextSource === 'used' ? String(item.usedInMonth) : item.packVolume,
      }))
    );
  };

  const invFilterCounts = useMemo(() => {
    let hazmat = 0;
    let used = 0;
    invPullItems.forEach((item) => {
      if (isHazmatCandidate(item)) hazmat++;
      if (item.usedInMonth > 0) used++;
    });
    return { all: invPullItems.length, hazmat, used };
  }, [invPullItems, isHazmatCandidate]);

  const visibleInvCandidates = useMemo(() => {
    const q = invPullSearch.trim().toLowerCase();
    return invPullItems.filter((item) => {
      if (invPullFilter === 'HAZMAT' && !isHazmatCandidate(item)) return false;
      if (invPullFilter === 'USED_MONTH' && item.usedInMonth <= 0) return false;
      if (q) {
        return (
          item.rawName.toLowerCase().includes(q) ||
          item.genericName.toLowerCase().includes(q) ||
          item.tradeName.toLowerCase().includes(q) ||
          item.manufacturer.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [invPullItems, invPullFilter, invPullSearch, isHazmatCandidate]);

  const updateInvCandidate = (key: string, patch: Partial<InventoryPullCandidate>) => {
    setInvPullItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));
  };

  const toggleSelectAllVisibleInv = (checked: boolean) => {
    const visibleKeys = new Set(visibleInvCandidates.map((c) => c.key));
    setInvPullItems((prev) => prev.map((it) => (visibleKeys.has(it.key) ? { ...it, selected: checked } : it)));
  };

  const handleApplyInventoryPull = async () => {
    const selected = invPullItems.filter((it) => it.selected);
    if (selected.length === 0) {
      showToast(isAr ? 'اختر مادة واحدة على الأقل للإضافة' : 'Select at least one material', 'error');
      return;
    }
    setInvPullSaving(true);
    let nextItems = [...hazmatDoc.items];
    let updatedCount = 0;
    let addedCount = 0;
    const baseSyncByMatId = new Map<string, Record<string, any>>();
    const batchSyncByMatId = new Map<string, Map<string, Record<string, any>>>();

    selected.forEach((cand, idx) => {
      const targetId = invMergeMode === 'merge' && cand.targetItemId && cand.targetItemId !== '__NEW__' ? cand.targetItemId : null;
      const linkedMatId = cand.materialId || '';
      const linkedBatchKey = cand.batchKey || '';

      if (targetId) {
        const targetIdx = nextItems.findIndex((it) => it.id === targetId);
        if (targetIdx !== -1) {
          const prev = nextItems[targetIdx];
          nextItems[targetIdx] = {
            ...prev,
            quantity: cand.quantity.trim() || prev.quantity,
            volume: cand.volume.trim() || prev.volume,
            expireDate: cand.expireDate || prev.expireDate,
            physicalState: cand.physicalState || prev.physicalState,
            genericName: cand.genericName.trim() || prev.genericName,
            tradeName: cand.tradeName.trim() || prev.tradeName,
            manufacturer: cand.manufacturer.trim() || prev.manufacturer,
            lotNumber: cand.lotNumber.trim() || prev.lotNumber,
            permittedQty: cand.permittedQty.trim() || prev.permittedQty,
            healthHazard: cand.healthHazard !== undefined ? cand.healthHazard : prev.healthHazard,
            fireHazard: cand.fireHazard !== undefined ? cand.fireHazard : prev.fireHazard,
            reactivityHazard: cand.reactivityHazard !== undefined ? cand.reactivityHazard : prev.reactivityHazard,
            specificHazard: cand.specificHazard.trim() || prev.specificHazard,
            purpose: cand.purpose.trim() || prev.purpose,
            ...(linkedMatId || prev.inventoryMaterialId
              ? { inventoryMaterialId: linkedMatId || prev.inventoryMaterialId }
              : {}),
            ...(linkedBatchKey || prev.inventoryBatchKey
              ? { inventoryBatchKey: linkedBatchKey || prev.inventoryBatchKey }
              : {}),
          };
          updatedCount++;
        } else {
          nextItems.push({
            id: `hm-inv-${Date.now()}-${idx}`,
            physicalState: cand.physicalState || 'Liquid',
            genericName: cand.genericName.trim() || cand.rawName,
            tradeName: cand.tradeName.trim(),
            manufacturer: cand.manufacturer.trim(),
            lotNumber: cand.lotNumber.trim(),
            expireDate: cand.expireDate || '',
            quantity: cand.quantity.trim(),
            volume: cand.volume.trim(),
            permittedQty: cand.permittedQty.trim(),
            healthHazard: cand.healthHazard,
            fireHazard: cand.fireHazard,
            reactivityHazard: cand.reactivityHazard,
            specificHazard: cand.specificHazard.trim(),
            purpose: cand.purpose.trim(),
            ...(linkedMatId ? { inventoryMaterialId: linkedMatId } : {}),
            ...(linkedBatchKey ? { inventoryBatchKey: linkedBatchKey } : {}),
          });
          addedCount++;
        }
      } else {
        nextItems.push({
          id: `hm-inv-${Date.now()}-${idx}`,
          physicalState: cand.physicalState || 'Liquid',
          genericName: cand.genericName.trim() || cand.rawName,
          tradeName: cand.tradeName.trim(),
          manufacturer: cand.manufacturer.trim(),
          lotNumber: cand.lotNumber.trim(),
          expireDate: cand.expireDate || '',
          quantity: cand.quantity.trim(),
          volume: cand.volume.trim(),
          permittedQty: cand.permittedQty.trim(),
          healthHazard: cand.healthHazard,
          fireHazard: cand.fireHazard,
          reactivityHazard: cand.reactivityHazard,
          specificHazard: cand.specificHazard.trim(),
          purpose: cand.purpose.trim(),
          ...(linkedMatId ? { inventoryMaterialId: linkedMatId } : {}),
          ...(linkedBatchKey ? { inventoryBatchKey: linkedBatchKey } : {}),
        });
        addedCount++;
      }

      // Group sync-back edits per materialId so multiple batches of the same material never overwrite each other.
      // Never overwrite volume when invVolSource === 'used' (monthly used count != pack size).
      if (invSyncBack && cand.materialId) {
        const patch: Record<string, any> = {
          physicalState: cand.physicalState || 'Liquid',
          genericName: cand.genericName.trim(),
          tradeName: cand.tradeName.trim(),
          manufacturer: cand.manufacturer.trim(),
          permittedQty: cand.permittedQty.trim(),
          healthHazard: cand.healthHazard,
          fireHazard: cand.fireHazard,
          reactivityHazard: cand.reactivityHazard,
          specificHazard: cand.specificHazard.trim(),
          purpose: cand.purpose.trim(),
        };
        if (!cand.isGroupedMultiBatch) {
          patch.lotNumber = cand.lotNumber.trim();
          patch.expireDate = cand.expireDate || '';
        }
        if (invVolSource === 'pack') {
          patch.volume = cand.volume.trim();
        }
        if (cand.batchId) {
          if (!batchSyncByMatId.has(cand.materialId)) {
            batchSyncByMatId.set(cand.materialId, new Map());
          }
          batchSyncByMatId.get(cand.materialId)!.set(cand.batchId, patch);
        } else {
          baseSyncByMatId.set(cand.materialId, patch);
        }
      }
    });

    const syncPromises: Promise<any>[] = [];
    const allSyncMatIds = new Set<string>([
      ...Array.from(baseSyncByMatId.keys()),
      ...Array.from(batchSyncByMatId.keys()),
    ]);
    allSyncMatIds.forEach((matId) => {
      syncPromises.push(
        (async () => {
          const matRef = doc(inventoryDb, 'materials', matId);
          const updatePayload: Record<string, any> = { ...(baseSyncByMatId.get(matId) || {}) };
          const batchEdits = batchSyncByMatId.get(matId);
          if (batchEdits && batchEdits.size > 0) {
            const snap = await getDoc(matRef);
            if (snap.exists()) {
              const rawBatches = Array.isArray(snap.data()?.batches) ? snap.data().batches : [];
              updatePayload.batches = rawBatches.map((b: any) =>
                b && b.id && batchEdits.has(String(b.id))
                  ? { ...b, ...batchEdits.get(String(b.id)) }
                  : b
              );
            }
          }
          if (Object.keys(updatePayload).length > 0) {
            await updateDoc(matRef, updatePayload);
          }
        })()
      );
    });

    if (syncPromises.length > 0) {
      await Promise.allSettled(syncPromises);
    }

    setIsInvPullOpen(false);
    setInvPullSaving(false);
    const syncSuffixAr = invSyncBack && syncPromises.length > 0 ? ' وحُفظت بياناتها في المخزون' : '';
    const syncSuffixEn = invSyncBack && syncPromises.length > 0 ? ' (synced back to inventory)' : '';
    const summaryAr =
      updatedCount > 0 && addedCount > 0
        ? `تم تحديث ${updatedCount} مادة وإضافة ${addedCount} مادة جديدة من المخزون${syncSuffixAr}`
        : updatedCount > 0
        ? `تم تحديث ${updatedCount} مادة من المخزون${syncSuffixAr}`
        : `تمت إضافة ${addedCount} مادة جديدة من المخزون${syncSuffixAr}`;
    const summaryEn = `Updated ${updatedCount} and added ${addedCount} items from inventory${syncSuffixEn}`;
    await saveHazmatDoc({ ...hazmatDoc, items: nextItems }, isAr ? summaryAr : summaryEn);
  };

  // --- Probe Checklist Computed & Actions ---
  const monthDays = useMemo(() => getDaysInMonth(monthKey), [monthKey]);
  const totalSlotsPerDay = useMemo(
    () => probeDoc.rooms.reduce((sum, r) => sum + (r.slots?.length || 0), 0),
    [probeDoc.rooms]
  );

  const probeKPIs = useMemo(() => {
    const totalPossible = monthDays.length * totalSlotsPerDay;
    let doneCount = 0;
    let signedDays = 0;
    monthDays.forEach(({ day }) => {
      const entry = probeDoc.days[day];
      if (!entry) return;
      if (entry.signature && entry.signature.trim()) signedDays++;
      probeDoc.rooms.forEach((room) => {
        room.slots.forEach((_, idx) => {
          if (entry.checks?.[`${room.id}__${idx}`]?.done) doneCount++;
        });
      });
    });
    const pct = totalPossible > 0 ? Math.round((doneCount / totalPossible) * 100) : 0;
    return { totalDays: monthDays.length, doneCount, totalPossible, pct, signedDays };
  }, [monthDays, probeDoc.days, probeDoc.rooms, totalSlotsPerDay]);

  const visibleMonthDays = useMemo(() => {
    if (probeFilter === 'TODAY') {
      const todayRows = monthDays.filter((d) => d.isToday);
      return todayRows.length > 0 ? todayRows : monthDays;
    }
    if (probeFilter === 'INCOMPLETE') {
      return monthDays.filter(({ day }) => {
        const entry = probeDoc.days[day];
        if (!entry) return true;
        const allDone = probeDoc.rooms.every((r) =>
          r.slots.every((_, idx) => Boolean(entry.checks?.[`${r.id}__${idx}`]?.done))
        );
        return !allDone || !entry.signature?.trim();
      });
    }
    return monthDays;
  }, [monthDays, probeFilter, probeDoc.days, probeDoc.rooms]);

  const toggleProbeCheck = async (day: string, roomId: string, slotIdx: number) => {
    const key = `${roomId}__${slotIdx}`;
    const currentDay = probeDoc.days[day] || { checks: {}, signature: '' };
    const existing = currentDay.checks?.[key];
    const nextDone = !existing?.done;
    const nextDay: ProbeDayEntry = {
      ...currentDay,
      checks: {
        ...(currentDay.checks || {}),
        [key]: nextDone
          ? { done: true, by: userName || user?.email || '', at: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) }
          : { done: false },
      },
    };
    await saveProbeDoc({ ...probeDoc, days: { ...probeDoc.days, [day]: nextDay } });
  };

  const updateDaySignature = async (day: string, signature: string) => {
    const currentDay = probeDoc.days[day] || { checks: {}, signature: '' };
    if (currentDay.signature === signature) return;
    await saveProbeDoc({
      ...probeDoc,
      days: { ...probeDoc.days, [day]: { ...currentDay, signature } },
    });
  };

  const quickSignDay = async (day: string) => {
    const sigName = userName || user?.email || '';
    if (!sigName) return;
    const currentDay = probeDoc.days[day] || { checks: {}, signature: '' };
    await saveProbeDoc(
      { ...probeDoc, days: { ...probeDoc.days, [day]: { ...currentDay, signature: sigName } } },
      isAr ? `تم التوقيع ليوم ${day}` : `Signed day ${day}`
    );
  };

  const clearDayEntry = (day: string) => {
    setConfirmDialog({
      title: isAr ? 'تأكيد مسح اليوم' : 'Confirm Clear Day',
      message: isAr ? `هل تريد مسح بيانات يوم ${day} بالكامل؟` : `Clear all entries for day ${day}?`,
      onConfirm: async () => {
        const nextDays = { ...probeDoc.days };
        delete nextDays[day];
        await saveProbeDoc({ ...probeDoc, days: nextDays }, isAr ? `تم مسح يوم ${day}` : `Cleared day ${day}`);
      },
    });
  };

  const openNoteModal = (day: string) => {
    setNoteModalDay(day);
    setDayNoteDraft(probeDoc.days[day]?.note || '');
  };

  const saveDayNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteModalDay) return;
    const currentDay = probeDoc.days[noteModalDay] || { checks: {}, signature: '' };
    setNoteModalDay(null);
    await saveProbeDoc(
      {
        ...probeDoc,
        days: { ...probeDoc.days, [noteModalDay]: { ...currentDay, note: dayNoteDraft.trim() } },
      },
      isAr ? 'تم حفظ الملاحظة' : 'Note saved'
    );
  };

  const openAddRoomModal = () => {
    setEditingRoomId(null);
    setRoomDraft({ name: '', probeLabel: 'Endocavitary probe', slot1: '8:30 AM', slot2: '5:00 PM', extraSlots: '' });
    setIsRoomModalOpen(true);
  };

  const openEditRoomModal = (room: ProbeRoom) => {
    setEditingRoomId(room.id);
    setRoomDraft({
      name: room.name,
      probeLabel: room.probeLabel,
      slot1: room.slots[0] || '',
      slot2: room.slots[1] || '',
      extraSlots: room.slots.slice(2).join(', '),
    });
    setIsRoomModalOpen(true);
  };

  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomDraft.name.trim()) {
      showToast(isAr ? 'يرجى إدخال اسم الغرفة' : 'Room name required', 'error');
      return;
    }
    const extra = roomDraft.extraSlots
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const slots = [roomDraft.slot1.trim(), roomDraft.slot2.trim(), ...extra].filter(Boolean);
    if (slots.length === 0) {
      showToast(isAr ? 'أضف توقيتاً واحداً على الأقل' : 'Add at least one time slot', 'error');
      return;
    }
    const nextRoom: ProbeRoom = {
      id: editingRoomId || `room-${Date.now()}`,
      name: roomDraft.name.trim(),
      probeLabel: roomDraft.probeLabel.trim() || 'Endocavitary probe',
      slots,
    };
    const nextRooms = editingRoomId
      ? probeDoc.rooms.map((r) => (r.id === editingRoomId ? nextRoom : r))
      : [...probeDoc.rooms, nextRoom];
    setIsRoomModalOpen(false);
    await saveProbeDoc(
      { ...probeDoc, rooms: nextRooms },
      editingRoomId
        ? isAr
          ? 'تم تعديل الغرفة'
          : 'Room updated'
        : isAr
        ? 'تمت إضافة الغرفة'
        : 'Room added'
    );
  };

  const handleDeleteRoom = (room: ProbeRoom) => {
    if (probeDoc.rooms.length <= 1) {
      showToast(isAr ? 'يجب إبقاء غرفة واحدة على الأقل' : 'Keep at least one room', 'error');
      return;
    }
    setConfirmDialog({
      title: isAr ? 'تأكيد حذف الغرفة' : 'Confirm Delete Room',
      message: isAr ? `هل تريد حذف غرفة "${room.name}" من السجل؟` : `Delete "${room.name}" from checklist?`,
      onConfirm: async () => {
        await saveProbeDoc(
          { ...probeDoc, rooms: probeDoc.rooms.filter((r) => r.id !== room.id) },
          isAr ? 'تم حذف الغرفة' : 'Room deleted'
        );
      },
    });
  };

  const openProbeSettings = () => {
    setProbeMetaDraft({
      formTitle: probeDoc.formTitle,
      note1: probeDoc.footerNotes[0] || '',
      note2: probeDoc.footerNotes[1] || '',
    });
    setIsProbeSettingsOpen(true);
  };

  const handleSaveProbeSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const notes = [probeMetaDraft.note1.trim(), probeMetaDraft.note2.trim()].filter(Boolean);
    setIsProbeSettingsOpen(false);
    await saveProbeDoc(
      {
        ...probeDoc,
        formTitle: probeMetaDraft.formTitle.trim() || DEFAULT_PROBE_DOC(null, monthKey).formTitle,
        footerNotes: notes.length > 0 ? notes : DEFAULT_PROBE_NOTES,
      },
      isAr ? 'تم تحديث العنوان والملاحظات' : 'Settings updated'
    );
  };

  const exportProbeCSV = () => {
    const header = ['Date'];
    probeDoc.rooms.forEach((r) => r.slots.forEach((s) => header.push(`${r.name} (${s})`)));
    header.push('Signature', 'Notes');
    const rows = monthDays.map(({ day, dateStr }) => {
      const entry = probeDoc.days[day];
      const cells = [dateStr];
      probeDoc.rooms.forEach((r) =>
        r.slots.forEach((_, idx) => {
          cells.push(entry?.checks?.[`${r.id}__${idx}`]?.done ? '✓' : '');
        })
      );
      cells.push(entry?.signature || '', entry?.note || '');
      return cells;
    });
    downloadCSV(`us_probe_disinfection_${monthKey}.csv`, [header, ...rows]);
  };

  // --- Staff Assignment Modal ---
  const openStaffModal = async () => {
    setIsStaffModalOpen(true);
    setStaffLoading(true);
    try {
      const snap = await getDocs(collection(db, 'users'));
      const list: StaffMember[] = [];
      snap.forEach((d: any) => {
        const data = d.data() || {};
        if (selectedDepartmentId && data.departmentId && data.departmentId !== selectedDepartmentId) return;
        const r = String(data.role || '').toLowerCase();
        // Exclude admins/supervisors/managers since they automatically have access
        if (r === 'admin' || r === 'supervisor' || r === 'manager') return;
        list.push({
          id: d.id,
          name: data.name || data.email || d.id,
          email: data.email || '',
          role: data.role || 'user',
          departmentId: data.departmentId || null,
          permissions: Array.isArray(data.permissions) ? data.permissions : [],
          jobCategory: data.jobCategory || '',
        });
      });
      list.sort((a, b) => {
        const aHas = a.permissions?.includes('safety_forms') ? 0 : 1;
        const bHas = b.permissions?.includes('safety_forms') ? 0 : 1;
        if (aHas !== bHas) return aHas - bHas;
        return a.name.localeCompare(b.name);
      });
      setStaffList(list);
    } catch {
      showToast(isAr ? 'تعذر تحميل قائمة الموظفين' : 'Failed to load staff', 'error');
    } finally {
      setStaffLoading(false);
    }
  };

  const toggleStaffAccess = async (member: StaffMember) => {
    const currentlyEnabled = Boolean(member.permissions?.includes('safety_forms'));
    setTogglingUid(member.id);
    try {
      const userRef = doc(db, 'users', member.id);
      let nextPerms: string[];
      if (currentlyEnabled) {
        await updateDoc(userRef, { permissions: arrayRemove('safety_forms') });
        nextPerms = (member.permissions || []).filter((p) => p !== 'safety_forms');
      } else if (!member.permissions || member.permissions.length === 0) {
        // Legacy account with empty permissions: preserve base employee access when adding opt-in permission
        nextPerms = [...BASE_EMPLOYEE_PERMS, 'safety_forms'];
        await updateDoc(userRef, { permissions: nextPerms });
      } else {
        await updateDoc(userRef, { permissions: arrayUnion('safety_forms') });
        nextPerms = Array.from(new Set([...member.permissions, 'safety_forms']));
      }
      setStaffList((prev) => prev.map((s) => (s.id === member.id ? { ...s, permissions: nextPerms } : s)));
      showToast(
        currentlyEnabled
          ? isAr
            ? `تم إلغاء تفعيل النماذج للموظف ${member.name}`
            : `Disabled for ${member.name}`
          : isAr
          ? `تم تفعيل المسؤولية للموظف ${member.name}`
          : `Enabled for ${member.name}`,
        'success'
      );
    } catch {
      showToast(isAr ? 'فشل تحديث الصلاحية' : 'Failed to update permission', 'error');
    } finally {
      setTogglingUid(null);
    }
  };

  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    if (!q) return staffList;
    return staffList.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.jobCategory || '').toLowerCase().includes(q)
    );
  }, [staffList, staffSearch]);

  const cardBg = isDark ? 'bg-slate-800/90 border-slate-700' : 'bg-white border-slate-200';
  const subtleBg = isDark ? 'bg-slate-900/60 border-slate-700/80' : 'bg-slate-50 border-slate-200';
  const inputCls = isDark
    ? 'bg-slate-900 border-slate-700 text-slate-100 focus:ring-blue-500 focus:border-blue-500'
    : 'bg-white border-slate-300 text-slate-800 focus:ring-blue-500 focus:border-blue-500';

  return (
    <div className="p-3 sm:p-5 max-w-[1600px] mx-auto space-y-4 print:p-0 print:max-w-none print:space-y-0">
      {toast && <Toast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />}

      {/* Top Header & Actions (Hidden on Print) */}
      <div className={`rounded-2xl border p-4 shadow-sm print:hidden ${cardBg}`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-md shrink-0">
              <i className="fas fa-shield-halved text-lg"></i>
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold leading-tight">
                {isAr ? 'نماذج السلامة والتعقيم' : 'Safety & Disinfection Forms'}
              </h1>
              <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {isAr
                  ? 'جرد المواد الخطرة الشهري وسجل تطهير مجسات السونار — تعديل مباشر، حفظ فوري، وطباعة رسمية.'
                  : 'Monthly Hazardous Materials Inventory & Ultrasound Probe Disinfection Checklist.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isManager && (
              <button
                type="button"
                onClick={openStaffModal}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <i className="fas fa-user-check"></i>
                <span>{isAr ? 'تعيين الموظفين المسؤولين' : 'Assign Staff'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={activeTab === 'hazmat' ? exportHazmatCSV : exportProbeCSV}
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors flex items-center gap-1.5 cursor-pointer ${
                isDark
                  ? 'bg-slate-900 border-slate-700 text-emerald-400 hover:bg-slate-700'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              <i className="fas fa-file-excel"></i>
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <i className="fas fa-print"></i>
              <span>{isAr ? 'طباعة النموذج' : 'Print Form'}</span>
            </button>
          </div>
        </div>

        {/* Tab Switcher + Shared Month & Logo Controls */}
        <div className="mt-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-t pt-3 border-slate-200/70 dark:border-slate-700/70">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('hazmat')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'hazmat'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : isDark
                  ? 'bg-slate-900 text-slate-300 hover:bg-slate-700'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <i className="fas fa-flask-vial"></i>
              <span>{isAr ? 'جرد المواد الخطرة الشهري' : 'Monthly HazMat Inventory'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('probes')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'probes'
                  ? 'bg-teal-600 text-white shadow-sm'
                  : isDark
                  ? 'bg-slate-900 text-slate-300 hover:bg-slate-700'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <i className="fas fa-pump-medical"></i>
              <span>{isAr ? 'سجل تطهير مجسات السونار (17.13)' : '17.13 US Probe Disinfection'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Shared Month Selector */}
            <label
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold ${
                isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-slate-50 border-slate-300 text-slate-700'
              }`}
            >
              <i className="fas fa-calendar-days text-blue-500"></i>
              <span>{isAr ? 'الشهر:' : 'Month:'}</span>
              <input
                type="month"
                value={monthKey}
                onChange={(e) => e.target.value && setMonthKey(e.target.value)}
                className="bg-transparent outline-none font-extrabold text-xs cursor-pointer"
              />
            </label>

            {/* Hospital Logo Style Toggle */}
            <div
              className={`inline-flex items-center rounded-xl border p-0.5 text-[11px] font-bold ${
                isDark ? 'bg-slate-900 border-slate-700' : 'bg-slate-100 border-slate-300'
              }`}
              title={isAr ? 'اختيار شعار المستشفى' : 'Hospital Logo Style'}
            >
              <button
                type="button"
                onClick={() => toggleLogoStyle('old')}
                className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  logoStyle === 'old'
                    ? 'bg-blue-600 text-white'
                    : isDark
                    ? 'text-slate-300 hover:bg-slate-800'
                    : 'text-slate-600 hover:bg-slate-200'
                }`}
              >
                {isAr ? 'شعار كلاسيكي' : 'Classic'}
              </button>
              <button
                type="button"
                onClick={() => toggleLogoStyle('new')}
                className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  logoStyle === 'new'
                    ? 'bg-blue-600 text-white'
                    : isDark
                    ? 'text-slate-300 hover:bg-slate-800'
                    : 'text-slate-600 hover:bg-slate-200'
                }`}
              >
                {isAr ? 'شعار حديث' : 'Modern'}
              </button>
            </div>

            {/* CBAHI Toggle */}
            <button
              type="button"
              onClick={toggleShowCbahi}
              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition-colors flex items-center gap-1.5 cursor-pointer ${
                showCbahi
                  ? 'bg-teal-600/15 border-teal-500/50 text-teal-600 dark:text-teal-400'
                  : isDark
                  ? 'bg-slate-900 border-slate-700 text-slate-400'
                  : 'bg-slate-50 border-slate-300 text-slate-500'
              }`}
              title={isAr ? 'إظهار/إخفاء شعار سباهي' : 'Toggle CBAHI logo'}
            >
              <i className={`fas ${showCbahi ? 'fa-check-square' : 'fa-square'}`}></i>
              <span>CBAHI</span>
            </button>

            <div className={`text-[11px] font-medium flex items-center gap-1.5 px-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {(hazmatSaving || probeSaving) ? (
                <>
                  <i className="fas fa-spinner fa-spin text-blue-500"></i>
                  <span>{isAr ? 'حفظ...' : 'Saving...'}</span>
                </>
              ) : (
                <>
                  <i className="fas fa-circle-check text-emerald-500"></i>
                  <span className="hidden sm:inline">
                    {(activeTab === 'hazmat' ? hazmatDoc.updatedBy : probeDoc.updatedBy) || userName || '-'}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: MONTHLY HAZARDOUS MATERIALS INVENTORY                          */}
      {/* ===================================================================== */}
      {activeTab === 'hazmat' && (
        <div className="space-y-4 print:space-y-0">
          {/* KPI Strip (Hidden on Print) */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 print:hidden">
            <div className={`rounded-xl border p-3 ${cardBg}`}>
              <p className={`text-[11px] font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {isAr ? 'إجمالي المواد' : 'Total Items'}
              </p>
              <p className="text-2xl font-extrabold mt-0.5 text-blue-600">{hazmatKPIs.total}</p>
            </div>
            <div className={`rounded-xl border p-3 ${cardBg}`}>
              <p className={`text-[11px] font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {isAr ? 'منتهية الصلاحية' : 'Expired'}
              </p>
              <p className={`text-2xl font-extrabold mt-0.5 ${hazmatKPIs.expired > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                {hazmatKPIs.expired}
              </p>
            </div>
            <div className={`rounded-xl border p-3 ${cardBg}`}>
              <p className={`text-[11px] font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {isAr ? 'تنتهي خلال 90 يوم' : 'Expiring ≤ 90d'}
              </p>
              <p className={`text-2xl font-extrabold mt-0.5 ${hazmatKPIs.expiringSoon > 0 ? 'text-amber-500' : 'text-emerald-600'}`}>
                {hazmatKPIs.expiringSoon}
              </p>
            </div>
            <div className={`rounded-xl border p-3 ${cardBg}`}>
              <p className={`text-[11px] font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {isAr ? 'تجاوزت المسموح' : 'Over Permitted'}
              </p>
              <p className={`text-2xl font-extrabold mt-0.5 ${hazmatKPIs.overPermitted > 0 ? 'text-orange-500' : 'text-emerald-600'}`}>
                {hazmatKPIs.overPermitted}
              </p>
            </div>
            <div className={`rounded-xl border p-3 col-span-2 md:col-span-1 ${cardBg}`}>
              <p className={`text-[11px] font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {isAr ? 'خطورة مرتفعة (≥2)' : 'High Hazard (≥2)'}
              </p>
              <p className={`text-2xl font-extrabold mt-0.5 ${hazmatKPIs.highHazard > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                {hazmatKPIs.highHazard}
              </p>
            </div>
          </div>

          {/* Toolbar (Hidden on Print) */}
          <div className={`rounded-2xl border p-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3 print:hidden ${cardBg}`}>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <i className="fas fa-search absolute top-1/2 -translate-y-1/2 right-3 rtl:right-3 ltr:left-3 text-slate-400 text-xs"></i>
                <input
                  type="text"
                  value={hazmatSearch}
                  onChange={(e) => setHazmatSearch(e.target.value)}
                  placeholder={isAr ? 'بحث باسم المادة، الشركة، اللوت...' : 'Search name, vendor, lot...'}
                  className={`pr-8 pl-3 rtl:pr-8 rtl:pl-3 ltr:pl-8 ltr:pr-3 py-1.5 rounded-xl border text-xs w-56 outline-none ${inputCls}`}
                />
              </div>

              <div className="flex flex-wrap gap-1">
                {['ALL', 'Gel', 'Liquid', 'Solid', 'Fabric'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setHazmatStateFilter(st)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                      hazmatStateFilter === st
                        ? 'bg-blue-600 text-white'
                        : isDark
                        ? 'bg-slate-900 text-slate-300 hover:bg-slate-700'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {st === 'ALL' ? (isAr ? 'الكل' : 'All') : st}
                  </button>
                ))}
              </div>

              <select
                value={hazmatExpiryFilter}
                onChange={(e) => setHazmatExpiryFilter(e.target.value as any)}
                className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold outline-none ${inputCls}`}
              >
                <option value="ALL">{isAr ? 'كل الحالات' : 'All Status'}</option>
                <option value="ALERT">{isAr ? 'قريبة/منتهية الصلاحية' : 'Expiring / Expired'}</option>
                <option value="OVER">{isAr ? 'تجاوزت الحد المسموح' : 'Over Permitted Qty'}</option>
                <option value="HAZARD">{isAr ? 'خطورة ≥ 2' : 'Hazard ≥ 2'}</option>
              </select>

              <select
                value=""
                onChange={(e) => {
                  const val = e.target.value as 'EXPIRY_ASC' | 'GENERIC_ASC' | 'TRADE_ASC' | 'STATE_ASC' | 'HAZARD_DESC' | 'QTY_DESC' | '';
                  if (val) handleSortHazmatItems(val);
                }}
                className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold outline-none cursor-pointer ${inputCls}`}
                title={isAr ? 'ترتيب المواد في الورقة وحفظ الترتيب' : 'Sort materials on the sheet and save order'}
              >
                <option value="">{isAr ? '↕ ترتيب الورقة...' : '↕ Sort Sheet...'}</option>
                <option value="EXPIRY_ASC">{isAr ? 'الأقرب انتهاءً' : 'Expiry (Soonest first)'}</option>
                <option value="GENERIC_ASC">{isAr ? 'الاسم العلمي (A → Z)' : 'Generic Name (A–Z)'}</option>
                <option value="TRADE_ASC">{isAr ? 'الاسم التجاري (A → Z)' : 'Trade Name (A–Z)'}</option>
                <option value="STATE_ASC">{isAr ? 'الحالة الفيزيائية' : 'Physical State'}</option>
                <option value="HAZARD_DESC">{isAr ? 'الأعلى خطورة' : 'Highest Hazard'}</option>
                <option value="QTY_DESC">{isAr ? 'الأكبر كمية' : 'Largest Quantity'}</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openInventoryPullModal}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
                title={isAr ? 'سحب كل مواد الهازارد والمخزن (حتى غير المستخدمة هذا الشهر)' : 'Pull all HazMat and stock materials (including unused)'}
              >
                <i className={`fas ${hazmatAutoSyncing ? 'fa-spinner fa-spin' : 'fa-boxes-stacked'}`}></i>
                <span>
                  {hazmatAutoSyncing
                    ? isAr ? 'جاري السحب تلقائياً...' : 'Auto-syncing...'
                    : isAr ? 'سحب من المخزون' : 'Pull from Inventory'}
                </span>
              </button>
              <button
                type="button"
                onClick={handleCopyHazmatFromPrevMonth}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors flex items-center gap-1.5 cursor-pointer ${
                  isDark
                    ? 'bg-slate-900 border-blue-700/60 text-blue-400 hover:bg-slate-700'
                    : 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100'
                }`}
                title={isAr ? 'نسخ بيانات الشهر السابق إلى الشهر المحدد' : 'Copy previous month into current month'}
              >
                <i className="fas fa-copy"></i>
                <span>{isAr ? 'نسخ من الشهر السابق' : 'Copy Prev Month'}</span>
              </button>
              <button
                type="button"
                onClick={openHeaderEdit}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors flex items-center gap-1.5 cursor-pointer ${
                  isDark
                    ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-700'
                    : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <i className="fas fa-pen-to-square"></i>
                <span>{isAr ? 'تعديل الترويسة والتوقيعات' : 'Edit Header & Signatures'}</span>
              </button>
              {isManager && (
                <button
                  type="button"
                  onClick={handleResetDefaultHazmat}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors flex items-center gap-1.5 cursor-pointer ${
                    isDark
                      ? 'bg-slate-900 border-amber-700/60 text-amber-400 hover:bg-slate-700'
                      : 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                  }`}
                  title={isAr ? 'استعادة الـ 12 مادة الأصلية' : 'Restore default 12 items'}
                >
                  <i className="fas fa-rotate-left"></i>
                  <span>{isAr ? 'استعادة الأصل' : 'Restore Default'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={openAddItemModal}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <i className="fas fa-plus"></i>
                <span>{isAr ? 'إضافة مادة جديدة' : 'Add Material'}</span>
              </button>
            </div>
          </div>

          {/* Official Printable Sheet */}
          <div
            className={`rounded-2xl border shadow-sm overflow-hidden print:border-0 print:shadow-none print:rounded-none ${
              isDark ? 'bg-slate-900 border-slate-700 print:bg-white print:text-black' : 'bg-white border-slate-300 text-black'
            }`}
            dir="ltr"
          >
            {/* Hospital Letterhead with Official Hospital & CBAHI Logos */}
            <div className="p-4 border-b border-slate-300 print:p-2 print:border-black">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3 bg-white rounded-xl px-3 py-1.5 print:px-0 print:py-0 print:rounded-none">
                  <img
                    src={activeHospitalLogo}
                    alt="Al-Jedaani Hospital Logo"
                    className="h-14 sm:h-16 w-auto object-contain print:h-14"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = '/logo.png';
                    }}
                  />
                  {showCbahi && (
                    <>
                      <div className="h-10 w-px bg-slate-300 print:bg-slate-400"></div>
                      <img
                        src="/cbahi.png"
                        alt="CBAHI Accreditation Logo"
                        className="h-12 sm:h-14 w-auto object-contain print:h-12"
                      />
                    </>
                  )}
                </div>
                <div className="text-right text-xs font-bold leading-snug" dir="rtl">
                  <div>المملكة العربية السعودية</div>
                  <div>وزارة الصحة</div>
                  <div>مجموعة مستشفيات الجدعاني</div>
                  <div>إدارة السلامة العامة</div>
                </div>
              </div>

              <div className="mt-3 border-2 border-black bg-slate-100 print:bg-white text-black text-center font-extrabold text-sm sm:text-base py-1.5">
                Monthly Hazardous Materials Inventory — {getMonthLabel(monthKey)}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 border-x-2 border-b-2 border-black text-xs font-bold text-black bg-white">
                <div className="px-3 py-1.5 border-b sm:border-b-0 sm:border-r-2 border-black">
                  DATE: <span className="font-extrabold ml-1">{hazmatDoc.headerDate}</span>
                </div>
                <div className="px-3 py-1.5 border-b sm:border-b-0 sm:border-r-2 border-black">
                  Department/Unit: <span className="font-extrabold ml-1">{hazmatDoc.departmentUnit}</span>
                </div>
                <div className="px-3 py-1.5">
                  Safety Coordinator: <span className="font-extrabold ml-1">{hazmatDoc.safetyCoordinator}</span>
                </div>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              {hazmatLoading ? (
                <div className="p-10 text-center text-sm text-slate-400">
                  <i className="fas fa-spinner fa-spin mr-2"></i> Loading inventory...
                </div>
              ) : (
                <table className="w-full border-collapse text-[11px] print:text-[9px]">
                  <thead>
                    <tr className="bg-slate-100 text-black print:bg-slate-100">
                      <th className="border border-black px-1.5 py-2 font-bold">S.N.</th>
                      <th className="border border-black px-1.5 py-2 font-bold">Physical state</th>
                      <th className="border border-black px-2 py-2 font-bold">Generic Name</th>
                      <th className="border border-black px-2 py-2 font-bold">Trade Name</th>
                      <th className="border border-black px-2 py-2 font-bold">Manufacturer / Company</th>
                      <th className="border border-black px-1.5 py-2 font-bold">Lot #</th>
                      <th className="border border-black px-1.5 py-2 font-bold">Expire Date (dd/mm/yyyy)</th>
                      <th className="border border-black px-1.5 py-2 font-bold">Quantity (Gallon/Kit/Vial)</th>
                      <th className="border border-black px-1.5 py-2 font-bold">Volume (L,ml,g,etc)</th>
                      <th className="border border-black px-1.5 py-2 font-bold">Permitted Qty</th>
                      <th className="border border-black px-1.5 py-2 font-extrabold text-white" style={{ backgroundColor: '#0070c0' }}>
                        Health Hazard (0-4)
                      </th>
                      <th className="border border-black px-1.5 py-2 font-extrabold text-white" style={{ backgroundColor: '#ff0000' }}>
                        Fire Hazard (0-4)
                      </th>
                      <th className="border border-black px-1.5 py-2 font-extrabold text-black" style={{ backgroundColor: '#ffff00' }}>
                        Reactivity Hazard (0-4)
                      </th>
                      <th className="border border-black px-1.5 py-2 font-bold">Specific Hazard</th>
                      <th className="border border-black px-2 py-2 font-bold">Purpose of use</th>
                      <th className="border border-black px-2 py-2 font-bold print:hidden">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredHazmatItems.length === 0 ? (
                      <tr>
                        <td colSpan={16} className="border border-black p-6 text-center text-slate-500 font-bold">
                          {isAr ? 'لا توجد مواد مطابقة للبحث' : 'No matching materials found'}
                        </td>
                      </tr>
                    ) : (
                      filteredHazmatItems.map((item, idx) => {
                        const lotLines = splitMultilineValues(item.lotNumber);
                        const expLines = splitMultilineValues(item.expireDate);
                        const qtyLines = splitMultilineValues(item.quantity);
                        const isMultiRow = lotLines.length > 1 || expLines.length > 1 || qtyLines.length > 1;
                        const rowLineCount = isMultiRow ? Math.max(lotLines.length, expLines.length, qtyLines.length) : 1;
                        const expStatus = getWorstExpiryStatus(item.expireDate);
                        const qty = getNumericTotalQty(item.quantity);
                        const perm = parseFloat(item.permittedQty);
                        const isOver = !isNaN(qty) && !isNaN(perm) && perm >= 0 && qty > perm;
                        const fullIdx = hazmatDoc.items.findIndex((it) => it.id === item.id);
                        const isFirst = fullIdx <= 0;
                        const isLast = fullIdx === -1 || fullIdx >= hazmatDoc.items.length - 1;
                        const isDragTarget = dragOverItemId === item.id && draggedItemId && draggedItemId !== item.id;
                        return (
                          <tr
                            key={item.id}
                            draggable
                            onDragStart={(e) => {
                              setDraggedItemId(item.id);
                              e.dataTransfer.effectAllowed = 'move';
                              try {
                                e.dataTransfer.setData('text/plain', item.id);
                              } catch {}
                            }}
                            onDragOver={(e) => {
                              e.preventDefault();
                              e.dataTransfer.dropEffect = 'move';
                              if (dragOverItemId !== item.id) setDragOverItemId(item.id);
                            }}
                            onDragLeave={() => {
                              if (dragOverItemId === item.id) setDragOverItemId(null);
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              const srcId = draggedItemId || e.dataTransfer.getData('text/plain');
                              setDraggedItemId(null);
                              setDragOverItemId(null);
                              if (srcId && srcId !== item.id) {
                                reorderHazmatItems(srcId, item.id);
                              }
                            }}
                            onDragEnd={() => {
                              setDraggedItemId(null);
                              setDragOverItemId(null);
                            }}
                            className={`text-center transition-colors ${
                              draggedItemId === item.id ? 'opacity-50' : ''
                            } ${isDragTarget ? 'border-t-2 border-t-indigo-500' : ''} ${
                              isDark
                                ? 'bg-slate-900 text-slate-100 hover:bg-slate-800 print:bg-white print:text-black'
                                : 'bg-white text-black hover:bg-slate-50'
                            }`}
                          >
                            <td className="border border-black px-1.5 py-1.5 font-bold">
                              <div className="flex items-center justify-center gap-1">
                                <span
                                  className="print:hidden text-slate-400 hover:text-indigo-500 cursor-grab active:cursor-grabbing"
                                  title={isAr ? 'اسحب لتغيير الترتيب' : 'Drag to reorder'}
                                >
                                  <i className="fas fa-grip-vertical text-[10px]"></i>
                                </span>
                                <span>{idx + 1}</span>
                              </div>
                            </td>
                            <td className="border border-black px-1.5 py-1.5">{item.physicalState}</td>
                            <td className="border border-black px-2 py-1.5 font-semibold text-left">{item.genericName}</td>
                            <td className="border border-black px-2 py-1.5 text-left">{item.tradeName}</td>
                            <td className="border border-black px-2 py-1.5">{item.manufacturer}</td>
                            <td className={`border border-black px-1.5 py-1.5 font-mono text-[10px] ${isMultiRow ? 'align-top' : 'align-middle'}`}>
                              {!isMultiRow ? (
                                <span>{lotLines[0] || '-'}</span>
                              ) : (
                                <div className="flex flex-col divide-y divide-slate-300/60 print:divide-slate-400">
                                  {Array.from({ length: rowLineCount }).map((_, lIdx) => (
                                    <span key={lIdx} className="h-[22px] flex items-center justify-center leading-tight whitespace-nowrap">
                                      {lotLines[lIdx] || '-'}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td
                              className={`border border-black px-1.5 py-1.5 font-semibold whitespace-nowrap ${isMultiRow ? 'align-top' : 'align-middle'} ${
                                !isMultiRow
                                  ? expStatus === 'expired'
                                    ? 'bg-rose-100 text-rose-800 print:bg-transparent print:text-black'
                                    : expStatus === 'soon'
                                    ? 'bg-amber-100 text-amber-800 print:bg-transparent print:text-black'
                                    : ''
                                  : ''
                              }`}
                            >
                              {!isMultiRow ? (
                                <span>{formatDateDDMMYYYY(expLines[0] || '')}</span>
                              ) : (
                                <div className="flex flex-col divide-y divide-slate-300/60 print:divide-slate-400">
                                  {Array.from({ length: rowLineCount }).map((_, eIdx) => {
                                    const line = expLines[eIdx] || '';
                                    const st = getExpiryStatus(line);
                                    return (
                                      <span
                                        key={eIdx}
                                        className={`h-[22px] flex items-center justify-center px-1 leading-tight rounded-sm ${
                                          st === 'expired'
                                            ? 'bg-rose-100 text-rose-800 print:bg-transparent print:text-black'
                                            : st === 'soon'
                                            ? 'bg-amber-100 text-amber-800 print:bg-transparent print:text-black'
                                            : ''
                                        }`}
                                      >
                                        {formatDateDDMMYYYY(line)}
                                      </span>
                                    );
                                  })}
                                </div>
                              )}
                            </td>
                            <td
                              className={`border border-black px-1.5 py-1.5 font-bold ${isMultiRow ? 'align-top' : 'align-middle'} ${
                                isOver ? 'text-orange-600 print:text-black' : ''
                              }`}
                            >
                              {qtyLines.length <= 1 ? (
                                <span>{qtyLines[0] || item.quantity || '-'}</span>
                              ) : (
                                <div className="flex flex-col divide-y divide-slate-300/60 print:divide-slate-400">
                                  {Array.from({ length: rowLineCount }).map((_, qIdx) => (
                                    <span key={qIdx} className="h-[22px] flex items-center justify-center leading-tight whitespace-nowrap">
                                      {qtyLines[qIdx] || '-'}
                                    </span>
                                  ))}
                                  {!isNaN(qty) && (
                                    <span className="pt-0.5 text-[9px] font-extrabold text-slate-500 print:text-black leading-tight whitespace-nowrap">
                                      {isAr ? `المجموع: ${qty}` : `Total: ${qty}`}
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="border border-black px-1.5 py-1.5">{item.volume}</td>
                            <td className="border border-black px-1.5 py-1.5">{item.permittedQty}</td>
                            <td
                              className="border border-black px-1.5 py-1.5 font-extrabold text-black"
                              style={{ backgroundColor: '#0070c0' }}
                            >
                              <span className="text-white">{item.healthHazard}</span>
                            </td>
                            <td
                              className="border border-black px-1.5 py-1.5 font-extrabold"
                              style={{ backgroundColor: '#ff0000' }}
                            >
                              <span className="text-white">{item.fireHazard}</span>
                            </td>
                            <td
                              className="border border-black px-1.5 py-1.5 font-extrabold text-black"
                              style={{ backgroundColor: '#ffff00' }}
                            >
                              {item.reactivityHazard}
                            </td>
                            <td className="border border-black px-1.5 py-1.5">{item.specificHazard}</td>
                            <td className="border border-black px-2 py-1.5">{item.purpose}</td>
                            <td className="border border-black px-1.5 py-1.5 print:hidden whitespace-nowrap">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  disabled={isFirst}
                                  onClick={() => moveHazmatItem(item.id, 'up')}
                                  className="w-6 h-6 rounded-lg bg-slate-500/10 hover:bg-slate-500/20 disabled:opacity-30 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                                  title={isAr ? 'نقل لأعلى' : 'Move up'}
                                >
                                  <i className="fas fa-arrow-up text-[9px]"></i>
                                </button>
                                <button
                                  type="button"
                                  disabled={isLast}
                                  onClick={() => moveHazmatItem(item.id, 'down')}
                                  className="w-6 h-6 rounded-lg bg-slate-500/10 hover:bg-slate-500/20 disabled:opacity-30 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                                  title={isAr ? 'نقل لأسفل' : 'Move down'}
                                >
                                  <i className="fas fa-arrow-down text-[9px]"></i>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditItemModal(item)}
                                  className="w-7 h-7 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 text-blue-600 dark:text-blue-400 flex items-center justify-center cursor-pointer"
                                  title={isAr ? 'تعديل' : 'Edit'}
                                >
                                  <i className="fas fa-pen text-[10px]"></i>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteItem(item)}
                                  className="w-7 h-7 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 flex items-center justify-center cursor-pointer"
                                  title={isAr ? 'حذف' : 'Delete'}
                                >
                                  <i className="fas fa-trash text-[10px]"></i>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              )}
            </div>

            {/* Footer Signatures */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 border-t border-slate-300 print:border-black print:p-3 text-xs">
              <div>
                <div className="font-bold">
                  Prepared by : <span className="font-extrabold ml-1">{hazmatDoc.preparedBy.name}</span>
                </div>
                <div className={`mt-2 font-bold ${isDark ? 'text-slate-300 print:text-black' : 'text-slate-700'}`}>
                  {hazmatDoc.preparedBy.title}
                </div>
              </div>
              <div>
                <div className="font-bold">
                  Reviewed by: <span className="font-extrabold ml-1">{hazmatDoc.reviewedBy.name}</span>
                </div>
                <div className={`mt-2 font-bold ${isDark ? 'text-slate-300 print:text-black' : 'text-slate-700'}`}>
                  {hazmatDoc.reviewedBy.title}
                </div>
              </div>
              <div>
                <div className="font-bold">
                  Approved by : <span className="font-extrabold ml-1">{hazmatDoc.approvedBy.name}</span>
                </div>
                <div className={`mt-2 font-bold ${isDark ? 'text-slate-300 print:text-black' : 'text-slate-700'}`}>
                  {hazmatDoc.approvedBy.title}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: 17.13 ENDOCAVITARY ULTRASOUND PROBES CLEANING CHECKLIST        */}
      {/* ===================================================================== */}
      {activeTab === 'probes' && (
        <div className="space-y-4 print:space-y-0">
          {/* KPIs (Hidden on Print) */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 print:hidden">
            <div className={`rounded-xl border p-3 ${cardBg}`}>
              <p className={`text-[11px] font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {isAr ? 'عدد الأيام' : 'Days in Month'}
              </p>
              <p className="text-2xl font-extrabold mt-0.5 text-teal-600">{probeKPIs.totalDays}</p>
            </div>
            <div className={`rounded-xl border p-3 ${cardBg}`}>
              <p className={`text-[11px] font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {isAr ? 'نسبة الإنجاز' : 'Completion'}
              </p>
              <p className="text-2xl font-extrabold mt-0.5 text-blue-600">{probeKPIs.pct}%</p>
            </div>
            <div className={`rounded-xl border p-3 ${cardBg}`}>
              <p className={`text-[11px] font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {isAr ? 'الفحوصات المكتملة' : 'Checked Slots'}
              </p>
              <p className="text-2xl font-extrabold mt-0.5 text-emerald-600">
                {probeKPIs.doneCount} / {probeKPIs.totalPossible}
              </p>
            </div>
            <div className={`rounded-xl border p-3 ${cardBg}`}>
              <p className={`text-[11px] font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {isAr ? 'الأيام الموقّعة' : 'Signed Days'}
              </p>
              <p className="text-2xl font-extrabold mt-0.5 text-indigo-600">
                {probeKPIs.signedDays} / {probeKPIs.totalDays}
              </p>
            </div>
          </div>

          {/* Controls Toolbar (Hidden on Print) */}
          <div className={`rounded-2xl border p-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3 print:hidden ${cardBg}`}>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs font-bold flex items-center gap-2">
                <span>{isAr ? 'الشهر:' : 'Month:'}</span>
                <input
                  type="month"
                  value={monthKey}
                  onChange={(e) => e.target.value && setMonthKey(e.target.value)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold outline-none ${inputCls}`}
                />
              </label>

              <div className="flex gap-1">
                {(
                  [
                    { id: 'ALL', label: isAr ? 'كل الأيام' : 'All Days' },
                    { id: 'TODAY', label: isAr ? 'اليوم فقط' : 'Today' },
                    { id: 'INCOMPLETE', label: isAr ? 'غير المكتمل' : 'Incomplete' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setProbeFilter(f.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                      probeFilter === f.id
                        ? 'bg-teal-600 text-white'
                        : isDark
                        ? 'bg-slate-900 text-slate-300 hover:bg-slate-700'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openProbeSettings}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors flex items-center gap-1.5 cursor-pointer ${
                  isDark
                    ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-700'
                    : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <i className="fas fa-pen"></i>
                <span>{isAr ? 'تعديل العنوان والملاحظات' : 'Edit Title & Protocol'}</span>
              </button>
              <button
                type="button"
                onClick={openAddRoomModal}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <i className="fas fa-plus"></i>
                <span>{isAr ? 'إضافة غرفة' : 'Add Room'}</span>
              </button>
            </div>
          </div>

          {/* Room Chips Manager (Hidden on Print) */}
          <div className={`rounded-xl border p-2.5 flex flex-wrap items-center gap-2 print:hidden ${subtleBg}`}>
            <span className={`text-[11px] font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {isAr ? 'الغرف الحالية:' : 'Active Rooms:'}
            </span>
            {probeDoc.rooms.map((room) => (
              <div
                key={room.id}
                className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border text-xs font-bold ${
                  isDark ? 'bg-slate-800 border-slate-700 text-slate-100' : 'bg-white border-slate-300 text-slate-800'
                }`}
              >
                <span>{room.name}</span>
                <span className={`text-[10px] font-normal ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  ({room.slots.join(' / ')})
                </span>
                <button
                  type="button"
                  onClick={() => openEditRoomModal(room)}
                  className="text-blue-500 hover:text-blue-400 cursor-pointer"
                  title={isAr ? 'تعديل الغرفة' : 'Edit room'}
                >
                  <i className="fas fa-pen text-[10px]"></i>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteRoom(room)}
                  className="text-rose-500 hover:text-rose-400 cursor-pointer"
                  title={isAr ? 'حذف الغرفة' : 'Delete room'}
                >
                  <i className="fas fa-trash text-[10px]"></i>
                </button>
              </div>
            ))}
          </div>

          {/* Official Printable Probe Sheet */}
          <div
            className={`rounded-2xl border shadow-sm overflow-hidden print:border print:border-black print:shadow-none print:rounded-none print:break-inside-avoid print:page-break-inside-avoid print:w-full ${
              isDark ? 'bg-slate-900 border-slate-700 print:bg-white print:text-black' : 'bg-white border-slate-300 text-black'
            }`}
            dir="ltr"
          >
            <div className="p-4 border-b border-slate-300 print:px-2 print:py-1 print:border-black space-y-2.5 print:space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-4 print:gap-2">
                <div className="flex items-center gap-3 print:gap-2 bg-white rounded-xl px-3 py-1.5 print:px-0 print:py-0 print:rounded-none">
                  <img
                    src={activeHospitalLogo}
                    alt="Al-Jedaani Hospital Logo"
                    className="h-14 sm:h-16 w-auto object-contain print:h-9"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = '/logo.png';
                    }}
                  />
                  {showCbahi && (
                    <>
                      <div className="h-10 print:h-7 w-px bg-slate-300 print:bg-slate-400"></div>
                      <img
                        src="/cbahi.png"
                        alt="CBAHI Accreditation Logo"
                        className="h-12 sm:h-14 w-auto object-contain print:h-8"
                      />
                    </>
                  )}
                </div>
                <div className="text-right text-xs print:text-[9px] font-bold leading-snug print:leading-tight" dir="rtl">
                  <div>المملكة العربية السعودية</div>
                  <div>وزارة الصحة</div>
                  <div>مجموعة مستشفيات الجدعاني</div>
                  <div>قسم الأشعة — مكافحة العدوي</div>
                </div>
              </div>
              <div className="print:flex print:items-center print:justify-between print:gap-2">
                <div className="text-sm print:text-[10px] font-extrabold">({getMonthLabel(monthKey)})</div>
                <div className="text-sm sm:text-base print:text-[10.5px] font-extrabold mt-0.5 print:mt-0 tracking-tight print:leading-tight">
                  {probeDoc.formTitle}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              {probeLoading ? (
                <div className="p-10 text-center text-sm text-slate-400">
                  <i className="fas fa-spinner fa-spin mr-2"></i> Loading checklist...
                </div>
              ) : (
                <table className="w-full border-collapse text-xs print:text-[8.5px] print:leading-none">
                  <thead>
                    <tr className="bg-slate-100 text-black print:bg-slate-100">
                      <th rowSpan={2} className="border-2 border-black px-2 py-2 print:px-1 print:py-0.5 font-bold whitespace-nowrap">
                        Date
                      </th>
                      {probeDoc.rooms.map((room) => (
                        <th key={room.id} colSpan={room.slots.length} className="border-2 border-black px-2 py-1.5 print:px-1 print:py-0.5 font-bold text-center print:leading-tight">
                          <div>{room.probeLabel}</div>
                          <div className="font-extrabold">({room.name})</div>
                        </th>
                      ))}
                      <th rowSpan={2} className="border-2 border-black px-3 py-2 print:px-1.5 print:py-0.5 font-bold min-w-[160px] print:min-w-[115px]">
                        Signature
                      </th>
                      <th rowSpan={2} className="border-2 border-black px-2 py-2 font-bold print:hidden">
                        Note / Clear
                      </th>
                    </tr>
                    <tr className="bg-slate-50 text-black print:bg-slate-50">
                      {probeDoc.rooms.map((room) =>
                        room.slots.map((slot, idx) => (
                          <th key={`${room.id}-h-${idx}`} className="border border-black px-2 py-1 print:px-1 print:py-0.5 font-bold whitespace-nowrap">
                            {slot}
                          </th>
                        ))
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {visibleMonthDays.map(({ day, dateStr, isToday }) => {
                      const entry = probeDoc.days[day] || { checks: {}, signature: '', note: '' };
                      return (
                        <tr
                          key={day}
                          className={`print:h-[21px] ${
                            isToday
                              ? isDark
                                ? 'bg-teal-950/50 print:bg-white'
                                : 'bg-teal-50/70 print:bg-white'
                              : isDark
                              ? 'bg-slate-900 print:bg-white'
                              : 'bg-white'
                          }`}
                        >
                          <td className="border border-black px-2 py-1.5 print:px-1 print:py-0.5 font-bold text-center whitespace-nowrap">
                            <span>{dateStr}</span>
                            {isToday && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-teal-600 text-white text-[9px] font-bold print:hidden">
                                {isAr ? 'اليوم' : 'Today'}
                              </span>
                            )}
                          </td>

                          {probeDoc.rooms.map((room) =>
                            room.slots.map((_, idx) => {
                              const cellKey = `${room.id}__${idx}`;
                              const meta = entry.checks?.[cellKey];
                              const checked = Boolean(meta?.done);
                              return (
                                <td key={cellKey} className="border border-black p-0 text-center print:h-[21px]">
                                  <button
                                    type="button"
                                    onClick={() => toggleProbeCheck(day, room.id, idx)}
                                    className={`w-full h-9 flex items-center justify-center font-extrabold text-base transition-colors cursor-pointer print:hidden ${
                                      checked
                                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                        : 'hover:bg-slate-200/50 dark:hover:bg-slate-800 text-transparent'
                                    }`}
                                    title={
                                      checked && meta?.by
                                        ? `${meta.by}${meta.at ? ` (${meta.at})` : ''}`
                                        : isAr
                                        ? 'اضغط للتأشير'
                                        : 'Click to toggle'
                                    }
                                  >
                                    {checked ? '✓' : '·'}
                                  </button>
                                  <span className="hidden print:inline-flex items-center justify-center w-full h-[21px] font-black text-[11px] leading-none text-black">
                                    {checked ? '✓' : ''}
                                  </span>
                                </td>
                              );
                            })
                          )}

                          <td className="border border-black px-1.5 py-1 print:px-1 print:py-0 print:align-middle">
                            <div className="flex items-center gap-1 print:block">
                              <input
                                type="text"
                                defaultValue={entry.signature || ''}
                                key={`${day}-${entry.signature || ''}`}
                                onBlur={(e) => updateDaySignature(day, e.target.value)}
                                placeholder={isAr ? 'التوقيع...' : 'Sign...'}
                                className={`w-full px-2 py-1 text-xs rounded border border-transparent focus:border-blue-500 outline-none bg-transparent print:hidden ${
                                  isDark ? 'text-slate-100' : 'text-black'
                                }`}
                              />
                              <span className="hidden print:inline text-[8.5px] font-semibold text-black leading-none whitespace-nowrap">
                                {entry.signature || ''}
                              </span>
                              <button
                                type="button"
                                onClick={() => quickSignDay(day)}
                                className="px-1.5 py-1 rounded bg-blue-500/15 hover:bg-blue-500/25 text-blue-600 dark:text-blue-400 text-[10px] font-bold shrink-0 print:hidden cursor-pointer"
                                title={isAr ? 'توقيع باسمي' : 'Sign with my name'}
                              >
                                <i className="fas fa-signature"></i>
                              </button>
                            </div>
                          </td>

                          <td className="border border-black px-1.5 py-1 text-center print:hidden whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => openNoteModal(day)}
                                className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
                                  entry.note
                                    ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                                    : 'bg-slate-500/10 text-slate-500 hover:bg-slate-500/20'
                                }`}
                                title={entry.note || (isAr ? 'إضافة ملاحظة' : 'Add note')}
                              >
                                <i className="fas fa-note-sticky text-[10px]"></i>
                              </button>
                              <button
                                type="button"
                                onClick={() => clearDayEntry(day)}
                                className="w-7 h-7 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 text-rose-500 flex items-center justify-center cursor-pointer"
                                title={isAr ? 'مسح اليوم' : 'Clear day'}
                              >
                                <i className="fas fa-eraser text-[10px]"></i>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* Footer Protocol Notes */}
            <div className="p-4 print:px-2 print:py-1.5 text-center border-t border-slate-300 print:border-black space-y-2 print:space-y-0.5 text-xs sm:text-sm print:text-[8.5px] print:leading-tight font-semibold">
              {probeDoc.footerNotes.map((note, idx) => (
                <div key={idx}>{note}</div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: ADD / EDIT HAZMAT ITEM                                         */}
      {/* ===================================================================== */}
      <Modal
        isOpen={isItemModalOpen}
        onClose={() => setIsItemModalOpen(false)}
        title={
          editingItemId
            ? isAr
              ? 'تعديل مادة خطرة'
              : 'Edit Hazardous Material'
            : isAr
            ? 'إضافة مادة خطرة جديدة'
            : 'Add New Hazardous Material'
        }
      >
        <form onSubmit={handleSaveItem} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">Physical state</label>
              <select
                value={itemForm.physicalState}
                onChange={(e) => setItemForm({ ...itemForm, physicalState: e.target.value })}
                className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
              >
                {PHYSICAL_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Purpose of use</label>
              <input
                type="text"
                value={itemForm.purpose}
                onChange={(e) => setItemForm({ ...itemForm, purpose: e.target.value })}
                className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
                placeholder="Contrast Media, Pre-procedure..."
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Generic Name *</label>
              <input
                type="text"
                value={itemForm.genericName}
                onChange={(e) => setItemForm({ ...itemForm, genericName: e.target.value })}
                className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Trade Name</label>
              <input
                type="text"
                value={itemForm.tradeName}
                onChange={(e) => setItemForm({ ...itemForm, tradeName: e.target.value })}
                className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Manufacturer / Company</label>
              <input
                type="text"
                value={itemForm.manufacturer}
                onChange={(e) => setItemForm({ ...itemForm, manufacturer: e.target.value })}
                className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">
                {isAr ? 'Lot # (سطر لكل تشغيلة)' : 'Lot # (one per line)'}
              </label>
              <textarea
                rows={Math.max(1, Math.min(4, splitMultilineValues(itemForm.lotNumber).length || 1))}
                value={itemForm.lotNumber}
                onChange={(e) => setItemForm({ ...itemForm, lotNumber: e.target.value })}
                className={`w-full px-3 py-2 rounded-xl border text-xs font-mono ${inputCls}`}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">
                {splitMultilineValues(itemForm.expireDate).length > 1
                  ? (isAr ? 'Expire Date (سطر لكل تاريخ YYYY-MM-DD)' : 'Expire Date (YYYY-MM-DD per line)')
                  : 'Expire Date'}
              </label>
              {splitMultilineValues(itemForm.expireDate).length > 1 ? (
                <textarea
                  rows={Math.min(4, splitMultilineValues(itemForm.expireDate).length)}
                  value={itemForm.expireDate}
                  onChange={(e) => setItemForm({ ...itemForm, expireDate: e.target.value })}
                  className={`w-full px-3 py-2 rounded-xl border text-xs font-mono ${inputCls}`}
                />
              ) : (
                <input
                  type="date"
                  value={itemForm.expireDate}
                  onChange={(e) => setItemForm({ ...itemForm, expireDate: e.target.value })}
                  className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
                />
              )}
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">
                {splitMultilineValues(itemForm.quantity).length > 1
                  ? (isAr ? `Quantity (سطر لكل تشغيلة — الإجمالي: ${getNumericTotalQty(itemForm.quantity) || 0})` : `Quantity (one per lot — Total: ${getNumericTotalQty(itemForm.quantity) || 0})`)
                  : 'Quantity'}
              </label>
              {splitMultilineValues(itemForm.quantity).length > 1 || splitMultilineValues(itemForm.lotNumber).length > 1 ? (
                <textarea
                  rows={Math.max(2, Math.min(4, Math.max(splitMultilineValues(itemForm.quantity).length, splitMultilineValues(itemForm.lotNumber).length)))}
                  value={itemForm.quantity}
                  onChange={(e) => setItemForm({ ...itemForm, quantity: e.target.value })}
                  className={`w-full px-3 py-2 rounded-xl border text-xs font-mono ${inputCls}`}
                />
              ) : (
                <input
                  type="text"
                  value={itemForm.quantity}
                  onChange={(e) => setItemForm({ ...itemForm, quantity: e.target.value })}
                  className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
                />
              )}
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Volume (L, ml, g...)</label>
              <input
                type="text"
                value={itemForm.volume}
                onChange={(e) => setItemForm({ ...itemForm, volume: e.target.value })}
                className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Permitted Qty</label>
              <input
                type="text"
                value={itemForm.permittedQty}
                onChange={(e) => setItemForm({ ...itemForm, permittedQty: e.target.value })}
                className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-1">
            <div>
              <label className="block text-xs font-bold mb-1 text-blue-600">Health Hazard (0-4)</label>
              <input
                type="number"
                min={0}
                max={4}
                value={itemForm.healthHazard}
                onChange={(e) => setItemForm({ ...itemForm, healthHazard: Number(e.target.value) })}
                className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1 text-red-600">Fire Hazard (0-4)</label>
              <input
                type="number"
                min={0}
                max={4}
                value={itemForm.fireHazard}
                onChange={(e) => setItemForm({ ...itemForm, fireHazard: Number(e.target.value) })}
                className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1 text-amber-500">Reactivity (0-4)</label>
              <input
                type="number"
                min={0}
                max={4}
                value={itemForm.reactivityHazard}
                onChange={(e) => setItemForm({ ...itemForm, reactivityHazard: Number(e.target.value) })}
                className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">Specific Hazard (optional)</label>
            <input
              type="text"
              value={itemForm.specificHazard}
              onChange={(e) => setItemForm({ ...itemForm, specificHazard: e.target.value })}
              className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
              placeholder="OX, COR, W..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setIsItemModalOpen(false)}
              className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                isDark ? 'bg-slate-700 text-slate-200' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
            >
              {editingItemId ? (isAr ? 'حفظ التعديل' : 'Save Changes') : isAr ? 'إضافة' : 'Add'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ===================================================================== */}
      {/* MODAL: EDIT HAZMAT HEADER & SIGNATURES                                */}
      {/* ===================================================================== */}
      <Modal
        isOpen={isHeaderModalOpen}
        onClose={() => setIsHeaderModalOpen(false)}
        title={isAr ? 'تعديل ترويسة النموذج والتوقيعات' : 'Edit Header & Signatures'}
      >
        <form onSubmit={handleSaveHeader} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">DATE</label>
              <input
                type="text"
                value={headerDraft.headerDate}
                onChange={(e) => setHeaderDraft({ ...headerDraft, headerDate: e.target.value })}
                className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Department/Unit</label>
              <input
                type="text"
                value={headerDraft.departmentUnit}
                onChange={(e) => setHeaderDraft({ ...headerDraft, departmentUnit: e.target.value })}
                className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Safety Coordinator</label>
              <input
                type="text"
                value={headerDraft.safetyCoordinator}
                onChange={(e) => setHeaderDraft({ ...headerDraft, safetyCoordinator: e.target.value })}
                className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
              />
            </div>
          </div>

          <div className={`p-3 rounded-xl border space-y-2 ${subtleBg}`}>
            <p className="text-xs font-extrabold">{isAr ? 'التوقيعات المعتمدة' : 'Signatures'}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Prepared by (Name)"
                value={headerDraft.preparedName}
                onChange={(e) => setHeaderDraft({ ...headerDraft, preparedName: e.target.value })}
                className={`px-3 py-2 rounded-xl border text-xs ${inputCls}`}
              />
              <input
                type="text"
                placeholder="Prepared by (Title)"
                value={headerDraft.preparedTitle}
                onChange={(e) => setHeaderDraft({ ...headerDraft, preparedTitle: e.target.value })}
                className={`px-3 py-2 rounded-xl border text-xs ${inputCls}`}
              />
              <input
                type="text"
                placeholder="Reviewed by (Name)"
                value={headerDraft.reviewedName}
                onChange={(e) => setHeaderDraft({ ...headerDraft, reviewedName: e.target.value })}
                className={`px-3 py-2 rounded-xl border text-xs ${inputCls}`}
              />
              <input
                type="text"
                placeholder="Reviewed by (Title)"
                value={headerDraft.reviewedTitle}
                onChange={(e) => setHeaderDraft({ ...headerDraft, reviewedTitle: e.target.value })}
                className={`px-3 py-2 rounded-xl border text-xs ${inputCls}`}
              />
              <input
                type="text"
                placeholder="Approved by (Name)"
                value={headerDraft.approvedName}
                onChange={(e) => setHeaderDraft({ ...headerDraft, approvedName: e.target.value })}
                className={`px-3 py-2 rounded-xl border text-xs ${inputCls}`}
              />
              <input
                type="text"
                placeholder="Approved by (Title)"
                value={headerDraft.approvedTitle}
                onChange={(e) => setHeaderDraft({ ...headerDraft, approvedTitle: e.target.value })}
                className={`px-3 py-2 rounded-xl border text-xs ${inputCls}`}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsHeaderModalOpen(false)}
              className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                isDark ? 'bg-slate-700 text-slate-200' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
            >
              {isAr ? 'حفظ' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ===================================================================== */}
      {/* MODAL: ADD / EDIT PROBE ROOM                                          */}
      {/* ===================================================================== */}
      <Modal
        isOpen={isRoomModalOpen}
        onClose={() => setIsRoomModalOpen(false)}
        title={
          editingRoomId
            ? isAr
              ? 'تعديل غرفة السونار'
              : 'Edit Room'
            : isAr
            ? 'إضافة غرفة سونار جديدة'
            : 'Add New Room'
        }
      >
        <form onSubmit={handleSaveRoom} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">{isAr ? 'اسم الغرفة *' : 'Room Name *'}</label>
              <input
                type="text"
                value={roomDraft.name}
                onChange={(e) => setRoomDraft({ ...roomDraft, name: e.target.value })}
                placeholder="Room 625"
                className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">{isAr ? 'نوع المجس / الوصف' : 'Probe Label'}</label>
              <input
                type="text"
                value={roomDraft.probeLabel}
                onChange={(e) => setRoomDraft({ ...roomDraft, probeLabel: e.target.value })}
                className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">{isAr ? 'الوقت الأول' : 'Time Slot 1'}</label>
              <input
                type="text"
                value={roomDraft.slot1}
                onChange={(e) => setRoomDraft({ ...roomDraft, slot1: e.target.value })}
                placeholder="8:30 AM"
                className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">{isAr ? 'الوقت الثاني' : 'Time Slot 2'}</label>
              <input
                type="text"
                value={roomDraft.slot2}
                onChange={(e) => setRoomDraft({ ...roomDraft, slot2: e.target.value })}
                placeholder="5:00 PM"
                className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">
              {isAr ? 'أوقات إضافية (اختياري، مفصولة بفاصلة)' : 'Extra Time Slots (optional, comma-separated)'}
            </label>
            <input
              type="text"
              value={roomDraft.extraSlots}
              onChange={(e) => setRoomDraft({ ...roomDraft, extraSlots: e.target.value })}
              placeholder="11:00 PM"
              className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsRoomModalOpen(false)}
              className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                isDark ? 'bg-slate-700 text-slate-200' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white cursor-pointer"
            >
              {isAr ? 'حفظ' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ===================================================================== */}
      {/* MODAL: PROBE TITLE & PROTOCOL NOTES                                   */}
      {/* ===================================================================== */}
      <Modal
        isOpen={isProbeSettingsOpen}
        onClose={() => setIsProbeSettingsOpen(false)}
        title={isAr ? 'تعديل عنوان السجل وملاحظات البروتوكول' : 'Edit Title & Protocol Notes'}
      >
        <form onSubmit={handleSaveProbeSettings} className="space-y-3">
          <div>
            <label className="block text-xs font-bold mb-1">{isAr ? 'عنوان النموذج' : 'Form Title'}</label>
            <input
              type="text"
              value={probeMetaDraft.formTitle}
              onChange={(e) => setProbeMetaDraft({ ...probeMetaDraft, formTitle: e.target.value })}
              className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">{isAr ? 'ملاحظة البروتوكول 1' : 'Protocol Note 1'}</label>
            <input
              type="text"
              value={probeMetaDraft.note1}
              onChange={(e) => setProbeMetaDraft({ ...probeMetaDraft, note1: e.target.value })}
              className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">{isAr ? 'ملاحظة البروتوكول 2' : 'Protocol Note 2'}</label>
            <input
              type="text"
              value={probeMetaDraft.note2}
              onChange={(e) => setProbeMetaDraft({ ...probeMetaDraft, note2: e.target.value })}
              className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsProbeSettingsOpen(false)}
              className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                isDark ? 'bg-slate-700 text-slate-200' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white cursor-pointer"
            >
              {isAr ? 'حفظ' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ===================================================================== */}
      {/* MODAL: DAY NOTE                                                       */}
      {/* ===================================================================== */}
      <Modal
        isOpen={noteModalDay !== null}
        onClose={() => setNoteModalDay(null)}
        title={isAr ? `ملاحظة يوم ${noteModalDay}` : `Note for Day ${noteModalDay}`}
      >
        <form onSubmit={saveDayNote} className="space-y-3">
          <textarea
            rows={3}
            value={dayNoteDraft}
            onChange={(e) => setDayNoteDraft(e.target.value)}
            placeholder={isAr ? 'مثال: تم تغيير محلول التطهير...' : 'e.g., Disinfectant solution replaced...'}
            className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`}
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNoteModalDay(null)}
              className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                isDark ? 'bg-slate-700 text-slate-200' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white cursor-pointer"
            >
              {isAr ? 'حفظ' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ===================================================================== */}
      {/* MODAL: ASSIGN RESPONSIBLE EMPLOYEES                                   */}
      {/* ===================================================================== */}
      <Modal
        isOpen={isStaffModalOpen}
        onClose={() => setIsStaffModalOpen(false)}
        title={isAr ? 'تفعيل نماذج السلامة للموظفين المسؤولين' : 'Assign Responsible Staff'}
      >
        <div className="space-y-3">
          <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            {isAr
              ? 'فعّل الصلاحية لأي موظف ليظهر له القسمان (جرد المواد الخطرة + سجل تطهير السونار) ويكون مسؤولاً عن التعديل والتسجيل فيهما. المشرفون والمديرون لديهم وصول تلقائي.'
              : 'Enable access for any employee so they can view, update, and manage both forms. Supervisors and managers have automatic access.'}
          </p>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={staffSearch}
              onChange={(e) => setStaffSearch(e.target.value)}
              placeholder={isAr ? 'ابحث باسم الموظف أو الإيميل...' : 'Search name or email...'}
              className={`flex-1 px-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
            />
            <Link
              to="/supervisor/employees"
              className="px-3 py-2 rounded-xl text-[11px] font-bold bg-slate-700 hover:bg-slate-600 text-white whitespace-nowrap"
            >
              {isAr ? 'كل الصلاحيات' : 'All Permissions'}
            </Link>
          </div>

          <div className="max-h-80 overflow-y-auto space-y-1.5 pr-1">
            {staffLoading ? (
              <div className="py-8 text-center text-xs text-slate-400">
                <i className="fas fa-spinner fa-spin mr-2"></i> {isAr ? 'جاري التحميل...' : 'Loading...'}
              </div>
            ) : filteredStaff.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                {isAr ? 'لا يوجد موظفون مطابقون' : 'No matching employees'}
              </div>
            ) : (
              filteredStaff.map((member) => {
                const enabled = Boolean(member.permissions?.includes('safety_forms'));
                const busy = togglingUid === member.id;
                return (
                  <div
                    key={member.id}
                    className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border ${
                      enabled
                        ? isDark
                          ? 'bg-emerald-950/40 border-emerald-700/60'
                          : 'bg-emerald-50 border-emerald-200'
                        : isDark
                        ? 'bg-slate-900/60 border-slate-700'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{member.name}</div>
                      <div className={`text-[10px] truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        {member.email} {member.jobCategory ? `• ${member.jobCategory}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => toggleStaffAccess(member)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors shrink-0 cursor-pointer flex items-center gap-1.5 ${
                        enabled
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : isDark
                          ? 'bg-slate-700 hover:bg-slate-600 text-slate-200'
                          : 'bg-white border border-slate-300 hover:bg-slate-100 text-slate-700'
                      }`}
                    >
                      {busy ? (
                        <i className="fas fa-spinner fa-spin"></i>
                      ) : enabled ? (
                        <>
                          <i className="fas fa-check"></i>
                          <span>{isAr ? 'مفعّل' : 'Enabled'}</span>
                        </>
                      ) : (
                        <>
                          <i className="fas fa-plus"></i>
                          <span>{isAr ? 'تفعيل' : 'Enable'}</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </Modal>

      {/* Confirm Action Modal */}
      <Modal
        isOpen={confirmDialog !== null}
        onClose={() => setConfirmDialog(null)}
        title={confirmDialog?.title || (isAr ? 'تأكيد الإجراء' : 'Confirm')}
      >
        <div className="space-y-4">
          <p className={`text-sm ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>{confirmDialog?.message}</p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmDialog(null)}
              className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                isDark ? 'bg-slate-700 text-slate-200' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={async () => {
                const action = confirmDialog?.onConfirm;
                setConfirmDialog(null);
                if (action) await action();
              }}
              className="px-5 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
            >
              {isAr ? 'تأكيد' : 'Confirm'}
            </button>
          </div>
        </div>
      </Modal>

      {/* ===================================================================== */}
      {/* MODAL: PULL MATERIALS FROM INVENTORY                                  */}
      {/* ===================================================================== */}
      <Modal
        isOpen={isInvPullOpen}
        onClose={() => setIsInvPullOpen(false)}
        title={
          isAr
            ? `سحب المواد من المخزون (${getMonthLabel(monthKey)})`
            : `Pull Materials from Inventory (${getMonthLabel(monthKey)})`
        }
        maxWidth="max-w-5xl"
      >
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div
                className={`inline-flex rounded-xl border p-0.5 text-xs font-bold ${
                  isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-100 border-slate-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleInvFilterChange('HAZMAT')}
                  className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                    invPullFilter === 'HAZMAT' ? 'bg-rose-600 text-white' : isDark ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  {isAr ? `مواد الهازارد (${invFilterCounts.hazmat})` : `HazMat (${invFilterCounts.hazmat})`}
                </button>
                <button
                  type="button"
                  onClick={() => handleInvFilterChange('ALL')}
                  className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                    invPullFilter === 'ALL' ? 'bg-indigo-600 text-white' : isDark ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  {isAr ? `كل مواد المخزون (${invFilterCounts.all})` : `All Stock (${invFilterCounts.all})`}
                </button>
                <button
                  type="button"
                  onClick={() => handleInvFilterChange('USED_MONTH')}
                  className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                    invPullFilter === 'USED_MONTH' ? 'bg-indigo-600 text-white' : isDark ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  {isAr ? `المستخدم في ${monthKey} (${invFilterCounts.used})` : `Used ${monthKey} (${invFilterCounts.used})`}
                </button>
              </div>

              <div
                className={`inline-flex rounded-xl border p-0.5 text-[11px] font-bold ${
                  isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-100 border-slate-300'
                }`}
                title={isAr ? 'مصدر عمود الكمية (Quantity)' : 'Quantity column source'}
              >
                <span className="px-2 py-1 text-slate-400">{isAr ? 'الكمية:' : 'Qty:'}</span>
                <button
                  type="button"
                  onClick={() => handleInvQtySourceChange('used')}
                  className={`px-2 py-1 rounded-lg cursor-pointer transition-colors ${
                    invQtySource === 'used' ? 'bg-emerald-600 text-white' : isDark ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  {isAr ? 'المستخدم الشهر ده' : 'Used (Month)'}
                </button>
                <button
                  type="button"
                  onClick={() => handleInvQtySourceChange('stock')}
                  className={`px-2 py-1 rounded-lg cursor-pointer transition-colors ${
                    invQtySource === 'stock' ? 'bg-emerald-600 text-white' : isDark ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  {isAr ? 'الرصيد' : 'Stock'}
                </button>
              </div>

              <div
                className={`inline-flex rounded-xl border p-0.5 text-[11px] font-bold ${
                  isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-100 border-slate-300'
                }`}
                title={isAr ? 'مصدر عمود الحجم/الوحدة (Volume)' : 'Volume/Unit column source'}
              >
                <span className="px-2 py-1 text-slate-400">{isAr ? 'الحجم/الوحدة:' : 'Vol:'}</span>
                <button
                  type="button"
                  onClick={() => handleInvVolSourceChange('pack')}
                  className={`px-2 py-1 rounded-lg cursor-pointer transition-colors ${
                    invVolSource === 'pack' ? 'bg-blue-600 text-white' : isDark ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  {isAr ? 'حجم العبوة' : 'Pack Size'}
                </button>
                <button
                  type="button"
                  onClick={() => handleInvVolSourceChange('used')}
                  className={`px-2 py-1 rounded-lg cursor-pointer transition-colors ${
                    invVolSource === 'used' ? 'bg-blue-600 text-white' : isDark ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  {isAr ? 'عدد المستخدم' : 'Used Count'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={invPullSearch}
                onChange={(e) => setInvPullSearch(e.target.value)}
                placeholder={isAr ? 'بحث باسم المادة...' : 'Search material...'}
                className={`px-3 py-1.5 rounded-xl border text-xs outline-none w-48 ${inputCls}`}
              />
              {currentDeptName && (
                <span className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 ${
                  isDark ? 'bg-slate-800 border-slate-700 text-indigo-300' : 'bg-indigo-50 border-indigo-200 text-indigo-700'
                }`}>
                  <i className="fas fa-hospital text-[10px]"></i>
                  <span>{currentDeptName}</span>
                </span>
              )}
              <button
                type="button"
                onClick={() => fetchInventoryCandidates(invQtySource, invPullFilter, invVolSource)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer flex items-center gap-1.5 ${
                  isDark ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <i className={`fas fa-rotate ${invPullLoading ? 'fa-spin' : ''}`}></i>
                <span>{isAr ? 'تحديث' : 'Refresh'}</span>
              </button>
            </div>
          </div>

          {/* Merge / Append Option */}
          <div className={`p-2.5 rounded-xl border flex flex-col gap-2 text-xs ${subtleBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-4 font-bold">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="invMergeMode"
                    checked={invMergeMode === 'merge'}
                    onChange={() => setInvMergeMode('merge')}
                  />
                  <span>
                    {isAr
                      ? 'ربط وتحديث حسب الاختيار (بدون تخمين لتفادي التداخل)'
                      : 'Link & update by selection (no fuzzy conflicts)'}
                  </span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="invMergeMode"
                    checked={invMergeMode === 'append'}
                    onChange={() => setInvMergeMode('append')}
                  />
                  <span>{isAr ? 'إضافة الكل كصفوف جديدة' : 'Add all as new rows'}</span>
                </label>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleSelectAllVisibleInv(true)}
                  className="text-blue-600 dark:text-blue-400 font-bold hover:underline cursor-pointer"
                >
                  {isAr ? 'تحديد الكل' : 'Select All'}
                </button>
                <span className="text-slate-400">|</span>
                <button
                  type="button"
                  onClick={() => toggleSelectAllVisibleInv(false)}
                  className="text-slate-500 font-bold hover:underline cursor-pointer"
                >
                  {isAr ? 'إلغاء التحديد' : 'Clear'}
                </button>
              </div>
            </div>
            <label className="flex items-center gap-2 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 cursor-pointer">
              <input
                type="checkbox"
                checked={invSyncBack}
                onChange={(e) => setInvSyncBack(e.target.checked)}
              />
              <span>
                {isAr
                  ? 'حفظ تعديلات الماركة والشركة والهازارد في المخزون أيضاً (ليتسحب تلقائياً الشهور القادمة)'
                  : 'Save brand, company & hazard edits back to Inventory for future months'}
              </span>
            </label>
          </div>

          {/* Editable Preview Table */}
          <div className="overflow-x-auto max-h-[50vh] rounded-xl border border-slate-300 dark:border-slate-700">
            {invPullLoading ? (
              <div className="py-12 text-center text-sm text-slate-400">
                <i className="fas fa-spinner fa-spin mr-2"></i>
                {isAr ? 'جاري جلب البيانات من المخزون...' : 'Loading inventory records...'}
              </div>
            ) : visibleInvCandidates.length === 0 ? (
              <div className="py-10 text-center space-y-2 text-xs text-slate-500">
                <p className="font-bold">
                  {invPullFilter === 'HAZMAT'
                    ? isAr
                      ? 'لا توجد مواد مصنفة هازارد في المخزون حالياً (أضف درجات الخطورة أو اعرض كل مواد المخزون).'
                      : 'No HazMat-tagged materials found in inventory.'
                    : invPullFilter === 'USED_MONTH'
                    ? isAr
                      ? `لا يوجد استهلاك مسجل في المخزون خلال شهر ${monthKey}.`
                      : `No usage recorded in ${monthKey}.`
                    : isAr
                    ? 'لا توجد مواد مطابقة.'
                    : 'No matching materials.'}
                </p>
                {invPullFilter !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => handleInvFilterChange('ALL')}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-bold cursor-pointer"
                  >
                    {isAr ? 'عرض كل مواد المخزون' : 'Show All Stock Items'}
                  </button>
                )}
              </div>
            ) : (
              <table className="w-full border-collapse text-xs">
                <thead className={`sticky top-0 z-10 ${isDark ? 'bg-slate-800 text-slate-200' : 'bg-slate-100 text-slate-700'}`}>
                  <tr>
                    <th className="p-2 border-b border-slate-300 dark:border-slate-700 w-9 text-center">#</th>
                    <th className="p-2 border-b border-slate-300 dark:border-slate-700 text-start">
                      {isAr ? 'المادة في المخزون' : 'Inventory Item'}
                    </th>
                    <th className="p-2 border-b border-slate-300 dark:border-slate-700 text-start">
                      {isAr ? 'الاسم في الجدول' : 'Generic Name'}
                    </th>
                    <th className="p-2 border-b border-slate-300 dark:border-slate-700 w-24">
                      {isAr ? 'الحالة' : 'State'}
                    </th>
                    <th className="p-2 border-b border-slate-300 dark:border-slate-700 w-24">
                      {isAr ? 'الكمية' : 'Qty'}
                    </th>
                    <th className="p-2 border-b border-slate-300 dark:border-slate-700 w-24">
                      {isAr ? 'الحجم/الوحدة' : 'Volume'}
                    </th>
                    <th className="p-2 border-b border-slate-300 dark:border-slate-700 w-36">
                      {isAr ? 'تاريخ الصلاحية' : 'Expiry'}
                    </th>
                    <th className="p-2 border-b border-slate-300 dark:border-slate-700 w-36">
                      {isAr ? 'الغرض' : 'Purpose'}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visibleInvCandidates.map((item) => (
                    <tr
                      key={item.key}
                      className={`border-b border-slate-200 dark:border-slate-700/70 ${
                        item.selected
                          ? isDark
                            ? 'bg-indigo-950/30'
                            : 'bg-indigo-50/50'
                          : isDark
                          ? 'bg-slate-900'
                          : 'bg-white'
                      }`}
                    >
                      <td className="p-2 text-center">
                        <input
                          type="checkbox"
                          checked={item.selected}
                          onChange={(e) => updateInvCandidate(item.key, { selected: e.target.checked })}
                          className="cursor-pointer"
                        />
                      </td>
                      <td className="p-2 min-w-[230px]">
                        <div className="font-bold flex flex-wrap items-center gap-1.5">
                          <span>{item.rawName}</span>
                          {item.batchLabel && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                              {item.batchLabel}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px]">
                          {item.matchType === 'id' ? (
                            <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-600 dark:text-blue-300 font-bold">
                              {isAr ? '🔒 مربوط مباشرة' : '🔒 Linked by ID'}
                            </span>
                          ) : item.matchType === 'exact_trade' || item.matchType === 'exact_name' ? (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-bold">
                              {isAr ? '✓ تطابق تام' : '✓ Exact match'}
                            </span>
                          ) : item.isAmbiguousMatch ? (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold">
                              {isAr ? '⚠️ تشابه - اختر الصف' : '⚠️ Ambiguous'}
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded bg-slate-500/15 text-slate-600 dark:text-slate-300 font-bold">
                              {isAr ? 'جديد' : 'New'}
                            </span>
                          )}
                          {isHazmatCandidate(item) && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 font-bold">
                              {isAr ? 'هازارد' : 'HazMat'}
                            </span>
                          )}
                          <span className="text-slate-500">
                            {isAr ? `مستخدم: ${item.usedInMonth}` : `Used: ${item.usedInMonth}`}
                          </span>
                          <span className="text-slate-500">
                            {isAr ? `رصيد: ${item.stockQty}` : `Stock: ${item.stockQty}`}
                          </span>
                          {item.usedInMonth <= 0 && item.stockQty > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-700 dark:text-teal-300 font-bold">
                              {isAr ? 'غير مستخدم هذا الشهر' : 'Unused'}
                            </span>
                          )}
                          {item.usedInMonth <= 0 && item.stockQty <= 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-500/15 text-slate-500 font-bold">
                              {isAr ? 'رصيد 0' : 'Empty'}
                            </span>
                          )}
                        </div>
                        {invMergeMode === 'merge' && (
                          <div className="mt-1.5">
                            <select
                              value={item.targetItemId}
                              onChange={(e) => {
                                const nextId = e.target.value;
                                const picked = hazmatDoc.items.find((h) => h.id === nextId);
                                updateInvCandidate(item.key, {
                                  targetItemId: nextId,
                                  matchedItemId: picked ? picked.id : null,
                                  matchedLabel: picked ? picked.tradeName || picked.genericName : '',
                                });
                              }}
                              className={`w-full px-2 py-1 rounded-lg border text-[10px] font-bold ${
                                item.isAmbiguousMatch && item.targetItemId === '__NEW__'
                                  ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                                  : inputCls
                              }`}
                              title={isAr ? 'اختر الصف الذي سيتم ربط هذه المادة به' : 'Choose target row'}
                            >
                              <option value="__NEW__">
                                {isAr ? '➕ إضافة كمادة جديدة مستقلة' : '➕ Add as new independent row'}
                              </option>
                              {hazmatDoc.items.map((h, hIdx) => (
                                <option key={h.id} value={h.id}>
                                  {`#${hIdx + 1} • ${h.genericName}${h.tradeName ? ` (${h.tradeName})` : ''}${h.volume ? ` [${h.volume}]` : ''}`}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                        {(item.lotNumber || item.healthHazard > 0 || item.fireHazard > 0 || item.reactivityHazard > 0) && (
                          <div className="flex flex-wrap items-center gap-1 mt-1 text-[9px]">
                            {item.lotNumber && (
                              <span className="px-1 py-0.5 rounded bg-slate-500/10 text-slate-500 font-mono whitespace-pre-line">
                                #{splitMultilineValues(item.lotNumber).join(' / ')}
                              </span>
                            )}
                            <span className="inline-flex items-center rounded overflow-hidden font-black">
                              <span className="px-1 bg-blue-600 text-white">{item.healthHazard}</span>
                              <span className="px-1 bg-red-600 text-white">{item.fireHazard}</span>
                              <span className="px-1 bg-yellow-400 text-black">{item.reactivityHazard}</span>
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="p-2 min-w-[165px] space-y-1">
                        <input
                          type="text"
                          value={item.genericName}
                          onChange={(e) => updateInvCandidate(item.key, { genericName: e.target.value })}
                          placeholder={isAr ? 'الاسم العلمي' : 'Generic name'}
                          className={`w-full px-2 py-1 rounded-lg border text-xs ${inputCls}`}
                        />
                        <div className="grid grid-cols-2 gap-1">
                          <input
                            type="text"
                            value={item.tradeName}
                            onChange={(e) => updateInvCandidate(item.key, { tradeName: e.target.value })}
                            placeholder={isAr ? 'الماركة' : 'Brand'}
                            className={`w-full px-1.5 py-0.5 rounded border text-[10px] ${inputCls}`}
                          />
                          <input
                            type="text"
                            value={item.manufacturer}
                            onChange={(e) => updateInvCandidate(item.key, { manufacturer: e.target.value })}
                            placeholder={isAr ? 'الشركة' : 'Company'}
                            className={`w-full px-1.5 py-0.5 rounded border text-[10px] ${inputCls}`}
                          />
                        </div>
                      </td>
                      <td className="p-2">
                        <select
                          value={item.physicalState}
                          onChange={(e) => updateInvCandidate(item.key, { physicalState: e.target.value })}
                          className={`w-full px-1.5 py-1 rounded-lg border text-xs ${inputCls}`}
                        >
                          {PHYSICAL_STATES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-2">
                        {splitMultilineValues(item.quantity).length > 1 ? (
                          <div className="space-y-0.5">
                            <textarea
                              rows={Math.min(4, splitMultilineValues(item.quantity).length)}
                              value={item.quantity}
                              onChange={(e) => updateInvCandidate(item.key, { quantity: e.target.value })}
                              className={`w-full px-2 py-1 rounded-lg border text-[10px] font-mono font-bold ${inputCls}`}
                            />
                            <div className="text-[9px] text-slate-500 font-bold text-center">
                              {isAr ? `الإجمالي: ${getNumericTotalQty(item.quantity) || 0}` : `Total: ${getNumericTotalQty(item.quantity) || 0}`}
                            </div>
                          </div>
                        ) : (
                          <input
                            type="text"
                            value={item.quantity}
                            onChange={(e) => updateInvCandidate(item.key, { quantity: e.target.value })}
                            className={`w-full px-2 py-1 rounded-lg border text-xs font-bold ${inputCls}`}
                          />
                        )}
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={item.volume}
                          onChange={(e) => updateInvCandidate(item.key, { volume: e.target.value })}
                          placeholder="50 ml"
                          className={`w-full px-2 py-1 rounded-lg border text-xs ${inputCls}`}
                        />
                      </td>
                      <td className="p-2">
                        {splitMultilineValues(item.expireDate).length > 1 ? (
                          <div className="space-y-1">
                            <textarea
                              rows={Math.min(4, splitMultilineValues(item.expireDate).length)}
                              value={item.expireDate}
                              onChange={(e) => updateInvCandidate(item.key, { expireDate: e.target.value })}
                              className={`w-full px-2 py-1 rounded-lg border text-[10px] font-mono ${inputCls}`}
                            />
                            {splitMultilineValues(item.lotNumber).length > 1 && (
                              <div className="text-[9px] text-slate-500 font-mono leading-tight whitespace-pre-line">
                                {item.lotNumber}
                              </div>
                            )}
                          </div>
                        ) : (
                          <input
                            type="date"
                            value={item.expireDate}
                            onChange={(e) => updateInvCandidate(item.key, { expireDate: e.target.value })}
                            className={`w-full px-2 py-1 rounded-lg border text-xs ${inputCls}`}
                          />
                        )}
                      </td>
                      <td className="p-2 min-w-[130px]">
                        <input
                          type="text"
                          value={item.purpose}
                          onChange={(e) => updateInvCandidate(item.key, { purpose: e.target.value })}
                          placeholder="Contrast Media..."
                          className={`w-full px-2 py-1 rounded-lg border text-xs ${inputCls}`}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
            <span className={`text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              {isAr
                ? `تم تحديد ${invPullItems.filter((it) => it.selected).length} مادة (يمكنك التعديل بعد الإضافة في أي وقت)`
                : `${invPullItems.filter((it) => it.selected).length} selected`}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIsInvPullOpen(false)}
                className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  isDark ? 'bg-slate-700 text-slate-200' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={invPullSaving || invPullItems.filter((it) => it.selected).length === 0}
                onClick={handleApplyInventoryPull}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white cursor-pointer flex items-center gap-1.5"
              >
                <i className="fas fa-download"></i>
                <span>{isAr ? 'إضافة / تحديث في الجدول' : 'Import to Table'}</span>
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default SafetyFormsPage;
