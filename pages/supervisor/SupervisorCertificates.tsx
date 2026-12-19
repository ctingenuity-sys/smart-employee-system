import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
// @ts-ignore
import { useNavigate, useSearchParams } from 'react-router-dom';
import { db, auth } from '../../firebase';
import { appointmentsDb } from '../../firebaseAppointments';
// @ts-ignore
import { collection, query, where, getDocs, addDoc, deleteDoc, doc, getDoc, setDoc, updateDoc, Timestamp, orderBy, limit } from 'firebase/firestore';
import { User } from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import { useDepartment } from '../../contexts/DepartmentContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useTheme } from '../../contexts/ThemeContext';
import Toast from '../../components/Toast';
import Loading from '../../components/Loading';
import EmailSendToggle from '../../components/EmailSendToggle';
import { formatEmailOutcomeSuffix, sendOptionalEmail } from '../../utils/emailService';
import {
  CertificateTemplate,
  CertificateConfig,
  CertificateType,
  CertificateTheme,
  CertificateLanguageMode,
  LogoStyle,
  LogoPlacement,
  SignatoryProfile,
  DEFAULT_SIGNATORIES,
  CERTIFICATE_THEMES,
  CERTIFICATE_PRESETS,
} from '../../components/certificates/CertificateTemplate';
import { SignatoryModal } from '../../components/certificates/SignatoryModal';
import { cleanSignatureImage } from '../../utils/signatureCleaner';

const JOB_CATEGORY_LABELS: Record<string, { ar: string; en: string }> = {
  doctor: { ar: 'طبيب / استشاري', en: 'Physician / Radiologist' },
  technologist: { ar: 'أخصائي أشعة', en: 'Radiology Technologist' },
  specialist: { ar: 'أخصائي', en: 'Medical Specialist' },
  technician: { ar: 'فني أشعة', en: 'Radiology Technician' },
  usg: { ar: 'مساعد سونار', en: 'Ultrasound Assistant' },
  nurse: { ar: 'تمريض', en: 'Registered Nurse' },
  reception: { ar: 'موظف استقبال', en: 'Reception & Patient Relations' },
  rso: { ar: 'مسؤول الحماية من الإشعاع', en: 'Radiation Safety Officer (RSO)' },
  admin: { ar: 'إداري القسم', en: 'Department Coordinator' },
  maintenance: { ar: 'فني صيانة', en: 'Biomedical / Maintenance' },
  worker: { ar: 'خدمات مساندة', en: 'Support Services' },
  other: { ar: 'موظف متميز', en: 'Department Staff' },
};

const formatMonthLabels = (yyyyMm: string) => {
  const [yStr, mStr] = (yyyyMm || new Date().toISOString().slice(0, 7)).split('-');
  const year = parseInt(yStr, 10) || new Date().getFullYear();
  const monthIdx = Math.max(0, Math.min(11, (parseInt(mStr, 10) || 1) - 1));
  const dateObj = new Date(year, monthIdx, 1);
  const ar = dateObj.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
  const en = dateObj.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  return { ar, en };
};

const generateSerial = (yyyyMm: string) => {
  const ym = (yyyyMm || new Date().toISOString().slice(0, 7)).replace('-', '');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `AJH-CERT-${ym}-${rand}`;
};

interface TopPerformerCandidate {
  userId: string;
  name: string;
  cases: number;
  punches: number;
  jobCategory?: string;
  employeeNumber?: string;
}

interface IssuedCertificateRecord {
  id: string;
  toUserId?: string;
  toUserName: string;
  type: CertificateType;
  month?: string;
  serialNumber?: string;
  departmentId?: string;
  notifiedEmployee?: boolean;
  createdAt?: any;
  certificateConfig?: CertificateConfig;
}

const SIGNATORIES_STORAGE_KEY = 'ajh_certificate_signatories_v1';
const ROLE_SIGS_STORAGE_KEY = 'ajh_certificate_role_sigs_v1';

const SupervisorCertificates: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, userName, role } = useAuth();
  const { departments, selectedDepartmentId, filterVisualUsers } = useDepartment();
  const { dir, language } = useLanguage();
  const { isDark } = useTheme();
  const isAr = language === 'ar';

  const initialMonth = searchParams.get('month') || new Date().toISOString().slice(0, 7);
  const initialTypeParam = (searchParams.get('type') as CertificateType) || 'employee_of_month';
  const validInitialType: CertificateType = CERTIFICATE_PRESETS[initialTypeParam] ? initialTypeParam : 'employee_of_month';

  const [selectedMonth, setSelectedMonth] = useState(initialMonth);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [deptUsers, setDeptUsers] = useState<User[]>([]);
  const [topPerformers, setTopPerformers] = useState<TopPerformerCandidate[]>([]);
  const [issuedHistory, setIssuedHistory] = useState<IssuedCertificateRecord[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [activeControlTab, setActiveControlTab] = useState<'award' | 'logos' | 'text'>('award');
  const [studioSection, setStudioSection] = useState<'designer' | 'history'>('designer');
  const [selectedUserId, setSelectedUserId] = useState<string>(searchParams.get('userId') || '');
  const [userSearch, setUserSearch] = useState('');
  const [isCustomRecipient, setIsCustomRecipient] = useState(false);

  const [batchQueue, setBatchQueue] = useState<CertificateConfig[]>([]);
  const [isPrinting, setIsPrinting] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [sendCertEmail, setSendCertEmail] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'info' | 'error' } | null>(null);

  // Signatories Directory (pre-loaded with Dr. Ibrahim Tammam & Dr. Nehal Nasr, editable & persisted)
  const [signatories, setSignatories] = useState<SignatoryProfile[]>(() => {
    try {
      const saved = localStorage.getItem(SIGNATORIES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return DEFAULT_SIGNATORIES;
  });

  // Saved signature graphics per department head / supervisor ID
  const [roleSigs, setRoleSigs] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem(ROLE_SIGS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (e) {}
    return {};
  });
  const [selectedHeadUserId, setSelectedHeadUserId] = useState<string>('');

  const [sigModalState, setSigModalState] = useState<{
    isOpen: boolean;
    target: 'extra' | 'supervisor' | 'director';
    profile: SignatoryProfile | null;
    isNew: boolean;
  }>({
    isOpen: false,
    target: 'extra',
    profile: null,
    isNew: false,
  });

  // Preview Zoom / Responsive Scale
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const hiddenCaptureRef = useRef<HTMLDivElement>(null);
  const [fitScale, setFitScale] = useState(0.72);
  const [manualZoom, setManualZoom] = useState<'fit' | number>('fit');

  const activeDept = useMemo(
    () => departments.find((d) => d.id === selectedDepartmentId) || departments[0] || null,
    [departments, selectedDepartmentId]
  );

  const deptHeadCandidates = useMemo(() => {
    if (allUsers.length === 0) return [] as User[];
    if (!activeDept) return allUsers.filter((u) => String(u.role || '').toLowerCase() === 'manager');

    const staffManagerIds = new Set(deptUsers.map((s) => s.managerId).filter(Boolean));
    const matches: User[] = [];
    const seen = new Set<string>();
    const addUnique = (u?: User | null) => {
      if (!u || seen.has(u.id)) return;
      seen.add(u.id);
      matches.push(u);
    };

    // 1. Explicit managerId on department document (role === manager)
    if (activeDept.managerId) {
      addUnique(
        allUsers.find(
          (u) =>
            (u.id === activeDept.managerId || u.uid === activeDept.managerId) &&
            String(u.role || '').toLowerCase() === 'manager'
        )
      );
    }

    // 2. Any user with role === 'manager' linked to activeDept
    allUsers
      .filter(
        (u) =>
          String(u.role || '').toLowerCase() === 'manager' &&
          (u.departmentId === activeDept.id || (Array.isArray(u.departments) && u.departments.includes(activeDept.id)))
      )
      .forEach(addUnique);

    // 3. Manager referenced by staff.managerId inside activeDept
    if (staffManagerIds.size > 0) {
      allUsers
        .filter(
          (u) =>
            String(u.role || '').toLowerCase() === 'manager' &&
            (staffManagerIds.has(u.id) || (u.uid && staffManagerIds.has(u.uid)))
        )
        .forEach(addUnique);
    }

    // 4. Fallback: activeDept.managerId if non-supervisor (e.g. doctor acting as department head)
    if (matches.length === 0 && activeDept.managerId) {
      addUnique(
        allUsers.find(
          (u) =>
            (u.id === activeDept.managerId || u.uid === activeDept.managerId) &&
            String(u.role || '').toLowerCase() !== 'supervisor'
        )
      );
    }

    return matches;
  }, [allUsers, deptUsers, activeDept]);

  const deptHeadUser = deptHeadCandidates[0] || null;

  const deptSupervisorUser = useMemo(() => {
    if (allUsers.length === 0 || !activeDept) return null;
    return (
      allUsers.find(
        (u) =>
          String(u.role || '').toLowerCase() === 'supervisor' &&
          (u.departmentId === activeDept.id ||
            (Array.isArray(u.departments) && u.departments.includes(activeDept.id)) ||
            (activeDept.managerId && (u.id === activeDept.managerId || u.uid === activeDept.managerId)))
      ) || null
    );
  }, [allUsers, activeDept]);

  const allSystemManagers = useMemo(
    () =>
      allUsers
        .filter((u) => String(u.role || '').toLowerCase() === 'manager')
        .sort((a, b) => (a.name || '').localeCompare(b.name || '')),
    [allUsers]
  );

  const deptNames = useMemo(() => {
    const raw = activeDept?.name || 'قسم الأشعة والتصوير الطبي';
    if (raw.includes('(')) {
      const parts = raw.split('(');
      return {
        ar: parts[0].trim(),
        en: parts[1].replace(')', '').trim() || 'Medical Department',
      };
    }
    return { ar: raw, en: raw };
  }, [activeDept]);

  const initialLabels = formatMonthLabels(initialMonth);
  const initialPreset = CERTIFICATE_PRESETS[validInitialType];
  const initialCases = searchParams.get('cases');
  const initialRank = searchParams.get('rank');

  const [config, setConfig] = useState<CertificateConfig>({
    type: validInitialType,
    theme: initialPreset.recommendedTheme,
    languageMode: 'bilingual',
    logoStyle: 'new',
    showCbahiLogo: true,
    logoPlacement: 'split_header',
    hospitalNameAr: 'مستشفى الجدعاني',
    hospitalNameEn: 'AL JEDAANI HOSPITAL',
    hospitalSubAr: 'حي الصفــــا',
    hospitalSubEn: 'AL SAFA DISTRICT',
    departmentNameAr: deptNames.ar,
    departmentNameEn: deptNames.en,
    titleAr: initialPreset.titleAr,
    titleEn: initialPreset.titleEn,
    subtitleAr: initialPreset.subtitleAr,
    subtitleEn: initialPreset.subtitleEn,
    recipientName: searchParams.get('name') || '',
    recipientTitleAr: 'أخصائي / موظف بالقسم',
    recipientTitleEn: 'Department Staff Member',
    employeeNumber: '',
    monthLabelAr: initialLabels.ar,
    monthLabelEn: initialLabels.en,
    citationAr: initialPreset.citationAr,
    citationEn: initialPreset.citationEn,
    achievementBadge: initialCases
      ? `${initialCases} حالة منجزة${initialRank === '1' ? ' • المركز الأول' : ''}`
      : 'أداء متميز والتزام كامل بمعايير الجودة',
    showAchievementBadge: Boolean(initialCases),
    showWatermark: true,
    showOfficialSeal: true,
    showQrVerification: true,
    issueDate: new Date().toISOString().split('T')[0],
    serialNumber: generateSerial(initialMonth),
    supervisorName: userName || auth.currentUser?.displayName || 'مشرف القسم',
    supervisorTitleAr: 'مشرف القسم',
    supervisorTitleEn: 'Department Supervisor',
    supervisorSignatureUrl: '',
    supervisorSignatureScale: 1,
    showSupervisorSignature: true,
    directorName: 'رئيس القسم',
    directorTitleAr: 'رئيس القسم',
    directorTitleEn: 'Head of Department',
    directorSignatureUrl: '',
    directorSignatureScale: 1,
    showDirectorSignature: true,
    extraSignatories: [],
    signatureScale: 1,
    useDigitalStamp: false,
  });

  // Load persisted signatories directory & per-role signatures from Firestore
  useEffect(() => {
    if (!user?.uid) return;
    let cancelled = false;
    getDoc(doc(db, 'system_sync', 'certificate_signatories'))
      .then((snap) => {
        if (cancelled) return;
        if (snap.exists()) {
          const data = snap.data() as any;
          if (Array.isArray(data?.list) && data.list.length > 0) {
            setSignatories(data.list);
            try {
              localStorage.setItem(SIGNATORIES_STORAGE_KEY, JSON.stringify(data.list));
            } catch (e) {}
          }
          if (data?.roleSigs && typeof data.roleSigs === 'object') {
            setRoleSigs(data.roleSigs);
            try {
              localStorage.setItem(ROLE_SIGS_STORAGE_KEY, JSON.stringify(data.roleSigs));
            } catch (e) {}
          }
        }
      })
      .catch((err) => console.warn('Could not load saved signatories:', err));
    return () => {
      cancelled = true;
    };
  }, [user?.uid]);

  const persistRoleSig = async (roleKey: string, sigUrl: string) => {
    const nextMap = { ...roleSigs, [roleKey]: sigUrl };
    setRoleSigs(nextMap);
    try {
      localStorage.setItem(ROLE_SIGS_STORAGE_KEY, JSON.stringify(nextMap));
    } catch (e) {}
    try {
      await setDoc(
        doc(db, 'system_sync', 'certificate_signatories'),
        { roleSigs: nextMap, updatedAt: Timestamp.now(), updatedBy: user?.uid || null },
        { merge: true }
      );
    } catch (e) {
      console.warn('Could not sync role signature to Firestore:', e);
    }
  };

  const persistSignatories = async (nextList: SignatoryProfile[]) => {
    setSignatories(nextList);
    try {
      localStorage.setItem(SIGNATORIES_STORAGE_KEY, JSON.stringify(nextList));
    } catch (e) {}
    try {
      await setDoc(
        doc(db, 'system_sync', 'certificate_signatories'),
        { list: nextList, updatedAt: Timestamp.now(), updatedBy: user?.uid || null },
        { merge: true }
      );
    } catch (e) {
      console.warn('Could not sync signatories to Firestore:', e);
    }
  };

  const toggleExtraSignatory = (sig: SignatoryProfile) => {
    setConfig((prev) => {
      const current = prev.extraSignatories || [];
      const exists = current.some((s) => s.id === sig.id);
      const next = exists ? current.filter((s) => s.id !== sig.id) : [...current, sig];
      return { ...prev, extraSignatories: next };
    });
  };

  const updateExtraSigScale = (sigId: string, scale: number, commitToDb = false) => {
    const nextList = signatories.map((s) => (s.id === sigId ? { ...s, signatureScale: scale } : s));
    setSignatories(nextList);
    try {
      localStorage.setItem(SIGNATORIES_STORAGE_KEY, JSON.stringify(nextList));
    } catch (e) {}
    setConfig((prev) => ({
      ...prev,
      extraSignatories: (prev.extraSignatories || []).map((s) =>
        s.id === sigId ? { ...s, signatureScale: scale } : s
      ),
    }));
    if (commitToDb) {
      persistSignatories(nextList);
    }
  };

  const handleSaveSignatoryModal = async (savedProfile: SignatoryProfile) => {
    if (sigModalState.target === 'supervisor') {
      const nextUrl = savedProfile.signatureUrl || '';
      const supKey = `sup:${deptSupervisorUser?.id || activeDept?.id || user?.uid || 'default'}`;
      setConfig((prev) => ({
        ...prev,
        supervisorSignatureUrl: nextUrl,
      }));
      await persistRoleSig(supKey, nextUrl);
      setSigModalState({ isOpen: false, target: 'extra', profile: null, isNew: false });
      setToast({ msg: isAr ? 'تم تحديث توقيع المشرف وحفظه للقسم' : 'Supervisor signature updated & saved', type: 'success' });
      return;
    }

    if (sigModalState.target === 'director') {
      const nextUrl = savedProfile.signatureUrl || '';
      const headKey = `head:${selectedHeadUserId || deptHeadUser?.id || activeDept?.id || 'default'}`;
      setConfig((prev) => ({
        ...prev,
        directorSignatureUrl: nextUrl,
      }));
      await persistRoleSig(headKey, nextUrl);
      setSigModalState({ isOpen: false, target: 'extra', profile: null, isNew: false });
      setToast({ msg: isAr ? 'تم تحديث توقيع رئيس القسم وحفظه' : 'Head of Department signature updated & saved', type: 'success' });
      return;
    }

    // Extra leadership signatory (add or update)
    const nextList = sigModalState.isNew
      ? [...signatories, savedProfile]
      : signatories.map((s) => (s.id === savedProfile.id ? savedProfile : s));

    await persistSignatories(nextList);

    // Sync active certificate if included or auto-include newly added signatory
    setConfig((prev) => {
      const current = prev.extraSignatories || [];
      if (sigModalState.isNew) {
        return { ...prev, extraSignatories: [...current, savedProfile] };
      }
      return {
        ...prev,
        extraSignatories: current.map((s) => (s.id === savedProfile.id ? savedProfile : s)),
      };
    });

    setSigModalState({ isOpen: false, target: 'extra', profile: null, isNew: false });
    setToast({
      msg: isAr ? 'تم حفظ بيانات المنصب والتوقيع بنجاح' : 'Signatory & position saved',
      type: 'success',
    });
  };

  const handleDeleteSignatory = async (id: string) => {
    const nextList = signatories.filter((s) => s.id !== id);
    await persistSignatories(nextList);
    setConfig((prev) => ({
      ...prev,
      extraSignatories: (prev.extraSignatories || []).filter((s) => s.id !== id),
    }));
    setToast({ msg: isAr ? 'تم حذف التوقيع من القائمة' : 'Signatory removed', type: 'info' });
  };

  const handleRestoreDefaultSignatories = async () => {
    const merged = [...DEFAULT_SIGNATORIES];
    signatories.forEach((existing) => {
      if (!merged.some((d) => d.id === existing.id)) {
        merged.push(existing);
      }
    });
    await persistSignatories(merged);
    setConfig((prev) => ({
      ...prev,
      extraSignatories: (prev.extraSignatories || []).map((s) => merged.find((m) => m.id === s.id) || s),
    }));
    setToast({ msg: isAr ? 'تمت استعادة التوقيعات الافتراضية' : 'Default signatories restored', type: 'success' });
  };

  const lastAutoSyncRef = useRef<{ deptId?: string; headId?: string; supId?: string }>({});

  // Auto-sync department name, Head of Department (manager), and supervisor when department or users load/change
  useEffect(() => {
    const deptId = activeDept?.id || '';
    const headId = deptHeadUser?.id || '';
    const isSupRole = String(role || '').toLowerCase() === 'supervisor';
    const resolvedSupName =
      deptSupervisorUser?.name ||
      (isSupRole ? userName : '') ||
      userName ||
      'مشرف القسم';
    const supKeyId = deptSupervisorUser?.id || activeDept?.id || user?.uid || 'default';

    const prevSync = lastAutoSyncRef.current;
    const deptChanged = prevSync.deptId !== undefined && prevSync.deptId !== deptId;
    const headChanged = prevSync.headId !== headId;
    const supChanged = prevSync.supId !== supKeyId;

    const headKey = `head:${headId || deptId || 'default'}`;
    const supKey = `sup:${supKeyId}`;

    const headStampFallback =
      deptHeadUser?.stamp && /^(https?:|data:image|\/)/.test(deptHeadUser.stamp) ? deptHeadUser.stamp : '';
    const resolvedHeadSig = roleSigs[headKey] ?? headStampFallback;
    const supStampFallback =
      deptSupervisorUser?.stamp && /^(https?:|data:image|\/)/.test(deptSupervisorUser.stamp)
        ? deptSupervisorUser.stamp
        : '';
    const resolvedSupSig = roleSigs[supKey] ?? supStampFallback;

    if (headId) {
      setSelectedHeadUserId(headId);
    } else if (deptChanged) {
      setSelectedHeadUserId('');
    }

    setConfig((prev) => {
      const next = { ...prev };

      if (deptChanged || !prev.departmentNameAr || prev.departmentNameAr === 'قسم الأشعة والتصوير الطبي') {
        next.departmentNameAr = deptNames.ar;
      }
      if (deptChanged || !prev.departmentNameEn || prev.departmentNameEn === 'Medical Department') {
        next.departmentNameEn = deptNames.en;
      }

      if (deptChanged || supChanged || !prev.supervisorName || prev.supervisorName === 'مشرف القسم') {
        next.supervisorName = resolvedSupName;
      }
      if ((deptChanged || supChanged || !prev.supervisorSignatureUrl) && resolvedSupSig) {
        next.supervisorSignatureUrl = resolvedSupSig;
      } else if (deptChanged && !resolvedSupSig) {
        next.supervisorSignatureUrl = '';
      }

      if (deptHeadUser && (deptChanged || headChanged || !prev.directorName || prev.directorName === 'رئيس القسم' || prev.directorName === 'إدارة القسم / المدير الطبي')) {
        next.directorName = deptHeadUser.name || deptHeadUser.email || 'رئيس القسم';
        next.directorTitleAr = 'رئيس القسم';
        next.directorTitleEn = 'Head of Department';
      } else if (deptChanged && !deptHeadUser) {
        next.directorName = 'رئيس القسم';
        next.directorTitleAr = 'رئيس القسم';
        next.directorTitleEn = 'Head of Department';
      }

      if ((deptChanged || headChanged || !prev.directorSignatureUrl) && resolvedHeadSig) {
        next.directorSignatureUrl = resolvedHeadSig;
      } else if (deptChanged && !resolvedHeadSig) {
        next.directorSignatureUrl = '';
      }

      return next;
    });

    lastAutoSyncRef.current = { deptId, headId, supId: supKeyId };
  }, [activeDept?.id, deptNames.ar, deptNames.en, deptHeadUser, deptSupervisorUser, role, userName, user?.uid, roleSigs]);

  // Update month labels when selectedMonth changes
  useEffect(() => {
    const labels = formatMonthLabels(selectedMonth);
    setConfig((prev) => ({
      ...prev,
      monthLabelAr: labels.ar,
      monthLabelEn: labels.en,
    }));
  }, [selectedMonth]);

  // Responsive preview scaling
  useEffect(() => {
    const el = previewContainerRef.current;
    if (!el) return;
    const updateScale = () => {
      const availW = Math.max(280, el.clientWidth - 28);
      const nextFit = Math.min(1, availW / 1122);
      setFitScale(nextFit);
    };
    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(el);
    return () => ro.disconnect();
  }, [studioSection]);

  const effectiveScale = manualZoom === 'fit' ? fitScale : manualZoom;

  // Fetch Department Staff & Monthly Top Performers
  useEffect(() => {
    if (!user?.uid) return;
    let cancelled = false;

    const loadStaffAndStats = async () => {
      setLoadingData(true);
      try {
        const usersSnap = await getDocs(collection(db, 'users'));
        if (cancelled) return;
        const allFetched = usersSnap.docs.map((d) => ({ ...d.data(), id: d.id } as User));
        setAllUsers(allFetched);
        const visualUsers = filterVisualUsers(allFetched, selectedDepartmentId);
        const sortedUsers = [...visualUsers].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        setDeptUsers(sortedUsers);

        // Preselect user from URL param if provided
        const paramUid = searchParams.get('userId');
        if (paramUid && !selectedUserId) {
          const found = sortedUsers.find((u) => u.id === paramUid);
          if (found) {
            applyEmployeeToConfig(found);
          }
        } else if (!config.recipientName && sortedUsers.length > 0 && !paramUid) {
          // Wait for top performers below before defaulting
        }

        // Compute top performers for selectedMonth from appointments & attendance_logs
        const startOfMonth = `${selectedMonth}-01`;
        const [y, m] = selectedMonth.split('-');
        const nextMonth = new Date(parseInt(y, 10), parseInt(m, 10), 1).toISOString().split('T')[0];

        const validIds = new Set(sortedUsers.map((u) => u.id));
        const nameToUser = new Map<string, User>();
        sortedUsers.forEach((u) => {
          if (u.name) nameToUser.set(u.name.toLowerCase().trim(), u);
        });

        const countsByUid: Record<string, { cases: number; punches: number }> = {};
        sortedUsers.forEach((u) => {
          countsByUid[u.id] = { cases: 0, punches: 0 };
        });

        try {
          const qAppt = query(
            collection(appointmentsDb, 'appointments'),
            where('status', '==', 'done'),
            where('date', '>=', startOfMonth)
          );
          const apptSnap = await getDocs(qAppt);
          apptSnap.docs.forEach((d) => {
            const data = d.data() as any;
            if (!data.date || data.date < startOfMonth || data.date >= nextMonth) return;
            let matchedId = validIds.has(data.performedBy) ? data.performedBy : null;
            if (!matchedId && data.performedByName) {
              matchedId = nameToUser.get(String(data.performedByName).toLowerCase().trim())?.id || null;
            }
            if (matchedId && countsByUid[matchedId]) {
              countsByUid[matchedId].cases += 1;
            }
          });
        } catch (err) {
          console.warn('Could not fetch appointment KPIs for certificates:', err);
        }

        try {
          const qLogs = query(
            collection(db, 'attendance_logs'),
            where('date', '>=', startOfMonth),
            where('date', '<', nextMonth)
          );
          const logsSnap = await getDocs(qLogs);
          logsSnap.docs.forEach((d) => {
            const data = d.data() as any;
            if (data.type !== 'IN') return;
            if (!data.date || data.date < startOfMonth || data.date >= nextMonth) return;
            if (data.userId && countsByUid[data.userId]) {
              countsByUid[data.userId].punches += 1;
            }
          });
        } catch (err) {
          console.warn('Could not fetch attendance punches for certificates:', err);
        }

        if (cancelled) return;

        const candidates: TopPerformerCandidate[] = sortedUsers
          .map((u) => ({
            userId: u.id,
            name: u.name || u.email,
            cases: countsByUid[u.id]?.cases || 0,
            punches: countsByUid[u.id]?.punches || 0,
            jobCategory: u.jobCategory,
            employeeNumber: u.employeeNumber,
          }))
          .sort((a, b) => b.cases - a.cases || b.punches - a.punches);

        setTopPerformers(candidates);
      } catch (e) {
        console.error('Error loading certificate staff data:', e);
      } finally {
        if (!cancelled) setLoadingData(false);
      }
    };

    loadStaffAndStats();
    return () => {
      cancelled = true;
    };
  }, [user?.uid, selectedDepartmentId, selectedMonth]);

  // Fetch Issued Certificates History from Firestore (peer_recognition)
  const fetchIssuedHistory = useCallback(async () => {
    if (!user?.uid) return;
    setLoadingHistory(true);
    try {
      const qHist = query(
        collection(db, 'peer_recognition'),
        where('category', '==', 'certificate'),
        orderBy('createdAt', 'desc'),
        limit(40)
      );
      const snap = await getDocs(qHist);
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as any) } as IssuedCertificateRecord))
        .filter((item) => !selectedDepartmentId || !item.departmentId || item.departmentId === selectedDepartmentId);
      setIssuedHistory(list);
    } catch (e) {
      // Fallback query without composite index if needed
      try {
        const qFallback = query(collection(db, 'peer_recognition'), where('category', '==', 'certificate'), limit(40));
        const snap = await getDocs(qFallback);
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as any) } as IssuedCertificateRecord))
          .filter((item) => !selectedDepartmentId || !item.departmentId || item.departmentId === selectedDepartmentId)
          .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        setIssuedHistory(list);
      } catch (innerErr) {
        console.warn('Could not load certificate history:', innerErr);
      }
    } finally {
      setLoadingHistory(false);
    }
  }, [user?.uid, selectedDepartmentId]);

  useEffect(() => {
    fetchIssuedHistory();
  }, [fetchIssuedHistory]);

  const applyEmployeeToConfig = (emp: User, statsCandidate?: TopPerformerCandidate) => {
    const jobInfo = JOB_CATEGORY_LABELS[emp.jobCategory || 'other'] || JOB_CATEGORY_LABELS.other;
    setSelectedUserId(emp.id);
    setIsCustomRecipient(false);
    const badgeText =
      statsCandidate && statsCandidate.cases > 0
        ? `${statsCandidate.cases} حالة منجزة خلال الشهر`
        : statsCandidate && statsCandidate.punches > 0
        ? `${statsCandidate.punches} يوم حضور وانضباط مثالي`
        : 'أداء متميز والتزام كامل بمعايير الجودة';
    setConfig((prev) => ({
      ...prev,
      recipientName: emp.name || emp.email,
      recipientTitleAr: jobInfo.ar,
      recipientTitleEn: jobInfo.en,
      employeeNumber: emp.employeeNumber || '',
      achievementBadge: badgeText,
    }));
  };

  const handleSelectCertificateType = (type: CertificateType) => {
    const preset = CERTIFICATE_PRESETS[type];
    setConfig((prev) => ({
      ...prev,
      type,
      theme: preset.recommendedTheme,
      titleAr: preset.titleAr,
      titleEn: preset.titleEn,
      subtitleAr: preset.subtitleAr,
      subtitleEn: preset.subtitleEn,
      citationAr: preset.citationAr,
      citationEn: preset.citationEn,
    }));
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return deptUsers;
    return deptUsers.filter(
      (u) =>
        (u.name || '').toLowerCase().includes(q) ||
        (u.employeeNumber || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q)
    );
  }, [deptUsers, userSearch]);

  // Add current certificate to batch print queue
  const handleAddToBatch = () => {
    if (!config.recipientName.trim()) {
      setToast({ msg: isAr ? 'يرجى إدخال اسم الموظف أولاً' : 'Please enter recipient name first', type: 'error' });
      return;
    }
    const itemCopy: CertificateConfig = {
      ...config,
      id: `batch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    setBatchQueue((prev) => [...prev, itemCopy]);
    // Generate fresh serial for the next certificate
    setConfig((prev) => ({ ...prev, serialNumber: generateSerial(selectedMonth) }));
    setToast({
      msg: isAr ? `تمت إضافة شهادة "${config.recipientName}" إلى قائمة الطباعة` : `Added "${config.recipientName}" to batch print queue`,
      type: 'success',
    });
  };

  // Isolated A4 Landscape Print (Supports Single or Batch Queue)
  const handlePrint = async (printBatchOnly = false) => {
    const containerId = printBatchOnly && batchQueue.length > 0 ? 'cert-batch-print-source' : 'cert-single-print-source';
    const sourceEl = document.getElementById(containerId);
    if (!sourceEl) return;

    setIsPrinting(true);
    try {
      let iframe = document.getElementById('cert-isolated-print-iframe') as HTMLIFrameElement;
      if (!iframe) {
        iframe = document.createElement('iframe');
        iframe.id = 'cert-isolated-print-iframe';
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0px';
        iframe.style.height = '0px';
        iframe.style.border = 'none';
        iframe.style.zIndex = '-9999';
        document.body.appendChild(iframe);
      }

      const docWindow = iframe.contentWindow;
      const printDoc = docWindow?.document || iframe.contentDocument;
      if (!printDoc || !docWindow) {
        window.print();
        return;
      }

      // Resolve relative /logo.png, /old-logo.png, /cbahi.png URLs cleanly for iframe context
      const origin = window.location.origin;
      const rawHtml = sourceEl.innerHTML.replace(/src="\//g, `src="${origin}/`);

      printDoc.open();
      printDoc.write(`
        <!DOCTYPE html>
        <html lang="${config.languageMode === 'en' ? 'en' : 'ar'}">
        <head>
          <meta charset="utf-8" />
          <title>Certificate - ${config.recipientName || 'Recognition'}</title>
          <link rel="preconnect" href="https://fonts.googleapis.com">
          <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
          <link href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Cairo:wght@400;600;700;800;900&family=Cormorant+Garamond:ital,wght@0,600;0,700;1,600&family=Playfair+Display:wght@600;700;800&display=swap" rel="stylesheet">
          <style>
            @page {
              size: A4 landscape !important;
              margin: 0 !important;
            }
            * {
              box-sizing: border-box !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            html, body {
              margin: 0 !important;
              padding: 0 !important;
              background: #ffffff !important;
              font-family: 'Cairo', 'Amiri', sans-serif !important;
            }
            .cert-print-page {
              width: 297mm !important;
              height: 210mm !important;
              display: flex !important;
              align-items: center !important;
              justify-content: center !important;
              page-break-after: always !important;
              break-after: page !important;
              overflow: hidden !important;
              margin: 0 !important;
              padding: 0 !important;
            }
            .cert-print-page:last-child {
              page-break-after: auto !important;
              break-after: auto !important;
            }
            .cert-a4-sheet {
              width: 297mm !important;
              height: 210mm !important;
            }
          </style>
        </head>
        <body>
          ${rawHtml}
        </body>
        </html>
      `);
      printDoc.close();

      // Wait for images & fonts inside iframe before printing
      const imgs = Array.from(printDoc.images || []);
      await Promise.all(
        imgs.map(
          (img) =>
            img.complete
              ? Promise.resolve()
              : new Promise<void>((res) => {
                  img.onload = () => res();
                  img.onerror = () => res();
                  setTimeout(res, 1500);
                })
        )
      );
      await new Promise((resolve) => setTimeout(resolve, 450));
      docWindow.focus();
      docWindow.print();
    } catch (e) {
      console.error('Print error:', e);
      setToast({ msg: isAr ? 'تعذر بدء الطباعة' : 'Failed to initialize print', type: 'error' });
    } finally {
      setIsPrinting(false);
    }
  };

  // Export High-Resolution PNG via html2canvas
  const handleDownloadPng = async () => {
    const target = hiddenCaptureRef.current?.querySelector('.cert-a4-sheet') as HTMLElement | null;
    const html2canvasFn = (window as any).html2canvas;
    if (!target || !html2canvasFn) {
      setToast({
        msg: isAr ? 'أداة التحويل قيد التحميل، استخدم الطباعة (حفظ PDF) كبديل سريع' : 'Image exporter loading; try A4 Print to PDF',
        type: 'info',
      });
      return;
    }

    setIsDownloading(true);
    try {
      const palettePrimary = CERTIFICATE_THEMES[config.theme]?.primary || '#0F2547';
      const sigUrls = [
        config.supervisorSignatureUrl,
        config.directorSignatureUrl,
        ...(config.extraSignatories || []).map((s) => s.signatureUrl),
      ].filter((u): u is string => Boolean(u));

      await Promise.all([
        ...sigUrls.map((u) => cleanSignatureImage(u, palettePrimary)),
        (document as any).fonts?.ready || Promise.resolve(),
      ]);

      // Give React one frame to swap cleaned PNG data URLs into the offscreen certificate DOM
      await new Promise((res) => setTimeout(res, 120));

      const imgs = Array.from(target.querySelectorAll('img'));
      await Promise.all(
        imgs.map((img) => {
          if (img.complete && typeof img.decode === 'function') {
            return img.decode().catch(() => {});
          }
          return Promise.resolve();
        })
      );

      const canvas = await html2canvasFn(target, {
        scale: 2,
        useCORS: true,
        backgroundColor: CERTIFICATE_THEMES[config.theme]?.paperBg || '#ffffff',
        logging: false,
      });
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      const safeName = (config.recipientName || 'Certificate').replace(/[^\w\u0600-\u06FF\s-]/g, '').trim() || 'Certificate';
      link.download = `${safeName}_${selectedMonth}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setToast({ msg: isAr ? 'تم تحميل الشهادة كصورة عالية الدقة' : 'High-resolution PNG downloaded', type: 'success' });
    } catch (e) {
      console.error('PNG export error:', e);
      setToast({ msg: isAr ? 'حدث خطأ أثناء تصدير الصورة' : 'PNG export error', type: 'error' });
    } finally {
      setIsDownloading(false);
    }
  };

  const resolveFreshEmployeeEmail = async (uid: string): Promise<string> => {
    try {
      const snap = await getDoc(doc(db, 'users', uid));
      if (snap.exists()) {
        const freshEmail = String(snap.data()?.email || '').trim().toLowerCase();
        if (freshEmail) return freshEmail;
      }
    } catch {
      // Fallback to in-memory staff list if direct read fails
    }
    const cached =
      deptUsers.find(u => u.id === uid || (u as any).uid === uid) ||
      allUsers.find(u => u.id === uid || (u as any).uid === uid);
    return String(cached?.email || '').trim().toLowerCase();
  };

  // Save Certificate Record to Firestore (optionally with or without sending employee notification)
  const handleSaveCertificate = async (sendNotification: boolean) => {
    if (!config.recipientName.trim()) {
      setToast({ msg: isAr ? 'يرجى كتابة اسم الموظف أولاً' : 'Please enter recipient name first', type: 'error' });
      return;
    }

    setIsSaving(true);
    try {
      const willNotify = Boolean(sendNotification && !isCustomRecipient && selectedUserId);
      const payload = {
        category: 'certificate',
        fromUserId: user?.uid || 'supervisor',
        fromUserName: userName || config.supervisorName || 'Supervisor',
        toUserId: !isCustomRecipient && selectedUserId ? selectedUserId : 'external',
        toUserName: config.recipientName.trim(),
        departmentId: selectedDepartmentId || null,
        type: config.type,
        month: selectedMonth,
        serialNumber: config.serialNumber,
        notifiedEmployee: willNotify,
        message: `${config.titleAr} (${config.monthLabelAr}) — ${config.citationAr}`,
        certificateConfig: config,
        createdAt: Timestamp.now(),
      };

      await addDoc(collection(db, 'peer_recognition'), payload);

      // Send congratulatory notification only when requested & linked to an employee account
      if (willNotify) {
        await addDoc(collection(db, 'notifications'), {
          userId: selectedUserId,
          departmentId: selectedDepartmentId || null,
          title: '🏆 مبروك! تم منحك شهادة تقدير وتميز',
          message: `أصدر لك المشرف ${userName || ''} "${config.titleAr}" عن شهر ${config.monthLabelAr}. رقم الشهادة: ${config.serialNumber}`,
          type: 'normal',
          readBy: [],
          createdAt: Timestamp.now(),
        });
      }

      let emailNote = '';
      if (willNotify && sendCertEmail) {
        const targetEmail = await resolveFreshEmployeeEmail(selectedUserId);
        if (targetEmail) {
          const emailRes = await sendOptionalEmail({
            category: 'certificate',
            recipients: [targetEmail],
            subject: isAr
              ? `مبروك! شهادة تقدير وتميز — ${config.monthLabelAr}`
              : `Congratulations! Appreciation Certificate — ${config.monthLabelEn || config.monthLabelAr}`,
            title: isAr ? '🏆 مبروك! تم منحك شهادة تقدير' : '🏆 Congratulations! Certificate Awarded',
            body: isAr
              ? `تقديراً لجهودك المتميزة، أصدر لك المشرف ${userName || ''} "${config.titleAr}" عن شهر ${config.monthLabelAr}.`
              : `In recognition of your dedication, ${userName || 'your supervisor'} issued "${config.titleEn || config.titleAr}" for ${config.monthLabelEn || config.monthLabelAr}.`,
            details: [
              { label: isAr ? 'المكرم' : 'Recipient', value: config.recipientName.trim() },
              { label: isAr ? 'نوع الشهادة' : 'Certificate', value: isAr ? config.titleAr : (config.titleEn || config.titleAr) },
              { label: isAr ? 'الرقم المرجعي' : 'Serial No.', value: config.serialNumber || '-' },
            ],
            actionPath: '/user/dashboard',
            actionLabel: isAr ? 'الدخول للنظام' : 'Open Portal',
          });
          if (emailRes.ok && (emailRes.sent || 0) === 0) {
            emailNote = isAr
              ? ` (الإيميل المسجل غير صالح أو تجريبي: ${targetEmail})`
              : ` (Stored email is invalid/placeholder: ${targetEmail})`;
          } else {
            emailNote = formatEmailOutcomeSuffix(emailRes, isAr);
          }
        } else {
          emailNote = isAr ? ' (لا يوجد إيميل مسجل للموظف)' : ' (No email on file)';
        }
      }

      setToast({
        msg: (willNotify
          ? isAr
            ? 'تم حفظ الشهادة في الأرشيف وإرسال تهنئة للموظف ✅'
            : 'Certificate saved & notification sent ✅'
          : isAr
          ? 'تم حفظ الشهادة في الأرشيف فقط (بدون إرسال إشعار) ✅'
          : 'Certificate saved to archive without sending notification ✅') + emailNote,
        type: 'success',
      });
      fetchIssuedHistory();
    } catch (e) {
      console.error('Error archiving certificate:', e);
      setToast({ msg: isAr ? 'تعذر حفظ الشهادة في قاعدة البيانات' : 'Failed to save certificate', type: 'error' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendLateNotification = async (rec: IssuedCertificateRecord) => {
    if (!rec.toUserId || rec.toUserId === 'external') return;
    try {
      const certTitle = rec.certificateConfig?.titleAr || CERTIFICATE_PRESETS[rec.type]?.titleAr || 'شهادة تقدير';
      const monthLabel = rec.certificateConfig?.monthLabelAr || rec.month || '';
      await addDoc(collection(db, 'notifications'), {
        userId: rec.toUserId,
        departmentId: rec.departmentId || selectedDepartmentId || null,
        title: '🏆 مبروك! تم منحك شهادة تقدير وتميز',
        message: `أصدر لك المشرف ${userName || ''} "${certTitle}" عن شهر ${monthLabel}. رقم الشهادة: ${rec.serialNumber || ''}`,
        type: 'normal',
        readBy: [],
        createdAt: Timestamp.now(),
      });
      await updateDoc(doc(db, 'peer_recognition', rec.id), { notifiedEmployee: true });
      setIssuedHistory((prev) => prev.map((item) => (item.id === rec.id ? { ...item, notifiedEmployee: true } : item)));
      let emailNote = '';
      if (sendCertEmail) {
        const targetEmail = await resolveFreshEmployeeEmail(rec.toUserId);
        if (targetEmail) {
          const emailRes = await sendOptionalEmail({
            category: 'certificate',
            recipients: [targetEmail],
            subject: isAr
              ? `مبروك! شهادة تقدير وتميز — ${monthLabel}`
              : `Congratulations! Appreciation Certificate — ${monthLabel}`,
            title: isAr ? '🏆 مبروك! تم منحك شهادة تقدير' : '🏆 Congratulations! Certificate Awarded',
            body: isAr
              ? `أصدر لك المشرف ${userName || ''} "${certTitle}" عن شهر ${monthLabel}.`
              : `${userName || 'Your supervisor'} issued "${certTitle}" for ${monthLabel}.`,
            details: [
              { label: isAr ? 'المكرم' : 'Recipient', value: rec.toUserName },
              { label: isAr ? 'الرقم المرجعي' : 'Serial No.', value: rec.serialNumber || '-' },
            ],
            actionPath: '/user/dashboard',
            actionLabel: isAr ? 'الدخول للنظام' : 'Open Portal',
          });
          if (emailRes.ok && (emailRes.sent || 0) === 0) {
            emailNote = isAr
              ? ` (الإيميل المسجل غير صالح أو تجريبي: ${targetEmail})`
              : ` (Stored email is invalid/placeholder: ${targetEmail})`;
          } else {
            emailNote = formatEmailOutcomeSuffix(emailRes, isAr);
          }
        } else {
          emailNote = isAr ? ' (لا يوجد إيميل مسجل للموظف)' : ' (No email on file)';
        }
      }
      setToast({ msg: (isAr ? `تم إرسال إشعار التهنئة إلى ${rec.toUserName} 🎉` : `Notification sent to ${rec.toUserName}`) + emailNote, type: 'success' });
    } catch (e) {
      setToast({ msg: isAr ? 'تعذر إرسال الإشعار' : 'Failed to send notification', type: 'error' });
    }
  };

  const handleLoadFromHistory = (rec: IssuedCertificateRecord) => {
    if (rec.certificateConfig) {
      setConfig(rec.certificateConfig);
      if (rec.month) setSelectedMonth(rec.month);
      if (rec.toUserId && rec.toUserId !== 'external') {
        setSelectedUserId(rec.toUserId);
        setIsCustomRecipient(false);
      } else {
        setIsCustomRecipient(true);
      }
      setStudioSection('designer');
      setToast({ msg: isAr ? `تم تحميل شهادة "${rec.toUserName}" للمعاينة والطباعة` : `Loaded certificate for "${rec.toUserName}"`, type: 'info' });
    }
  };

  const handleDeleteHistory = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'peer_recognition', id));
      setIssuedHistory((prev) => prev.filter((item) => item.id !== id));
      setToast({ msg: isAr ? 'تم حذف السجل' : 'Record removed', type: 'info' });
    } catch (e) {
      setToast({ msg: isAr ? 'تعذر الحذف' : 'Could not delete record', type: 'error' });
    }
  };

  return (
    <div className={`min-h-screen pb-16 font-sans ${isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-100 text-slate-800'}`} dir={dir}>
      {toast && <Toast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />}

      {/* ================= TOP STUDIO HEADER ================= */}
      <div className={`border-b px-4 sm:px-6 py-4 sticky top-0 z-30 backdrop-blur-md ${isDark ? 'bg-slate-900/95 border-slate-800' : 'bg-white/95 border-slate-200'}`}>
        <div className="max-w-[1600px] mx-auto flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <button
              onClick={() => navigate('/supervisor')}
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-200' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'}`}
              title={isAr ? 'عودة للوحة المشرف' : 'Back to Dashboard'}
            >
              <i className="fas fa-arrow-left rtl:rotate-180"></i>
            </button>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className={`text-xl sm:text-2xl font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {isAr ? 'استوديو شهادات التقدير والتميز' : 'Recognition & Certificate Studio'}
                </h1>
                <span className="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30">
                  A4 Landscape • CBAHI Ready
                </span>
              </div>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {isAr
                  ? 'تصميم وطباعة شهادات أفضل موظف والموظف الاستثنائي باللوجو الحديث أو القديم وشعار سباهي'
                  : 'Design & print Employee of the Month and Exceptional Staff certificates with Modern/Classic & CBAHI logos'}
              </p>
            </div>
          </div>

          {/* Primary Actions Bar */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Switch between Designer & Archive */}
            <div className={`flex p-1 rounded-xl border ${isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-100 border-slate-200'}`}>
              <button
                onClick={() => setStudioSection('designer')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  studioSection === 'designer'
                    ? isDark
                      ? 'bg-slate-950 text-amber-300 shadow'
                      : 'bg-white text-slate-900 shadow'
                    : isDark
                    ? 'text-slate-400'
                    : 'text-slate-500'
                }`}
              >
                <i className="fas fa-wand-magic-sparkles"></i>
                <span>{isAr ? 'المصمم' : 'Designer'}</span>
              </button>
              <button
                onClick={() => setStudioSection('history')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  studioSection === 'history'
                    ? isDark
                      ? 'bg-slate-950 text-amber-300 shadow'
                      : 'bg-white text-slate-900 shadow'
                    : isDark
                    ? 'text-slate-400'
                    : 'text-slate-500'
                }`}
              >
                <i className="fas fa-history"></i>
                <span>{isAr ? `السجل (${issuedHistory.length})` : `Issued (${issuedHistory.length})`}</span>
              </button>
            </div>

            <button
              onClick={handleAddToBatch}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 ${
                isDark
                  ? 'bg-slate-800 border-slate-700 hover:bg-slate-700 text-slate-200'
                  : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
              }`}
            >
              <i className="fas fa-layer-group text-indigo-500"></i>
              <span>{isAr ? 'أضف للدفعة' : 'Add to Batch'}</span>
              {batchQueue.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-indigo-600 text-white text-[10px] font-black">{batchQueue.length}</span>
              )}
            </button>

            <button
              onClick={() => handleSaveCertificate(false)}
              disabled={isSaving}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 disabled:opacity-60 ${
                isDark
                  ? 'bg-slate-800 border-slate-700 hover:bg-slate-700 text-slate-100'
                  : 'bg-slate-100 border-slate-300 hover:bg-slate-200 text-slate-800'
              }`}
              title={isAr ? 'حفظ الشهادة في الأرشيف بدون إرسال إشعار للموظف' : 'Save to archive without sending notification'}
            >
              <i className={`fas ${isSaving ? 'fa-spinner fa-spin' : 'fa-bookmark'} text-amber-500`}></i>
              <span>{isAr ? 'حفظ بدون إرسال' : 'Save Only'}</span>
            </button>

            <button
              onClick={() => handleSaveCertificate(true)}
              disabled={isSaving}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-all flex items-center gap-1.5 disabled:opacity-60"
            >
              <i className={`fas ${isSaving ? 'fa-spinner fa-spin' : 'fa-paper-plane'}`}></i>
              <span>{isAr ? 'حفظ وإرسال تهنئة' : 'Save & Notify'}</span>
            </button>

            <EmailSendToggle
              checked={sendCertEmail}
              onChange={setSendCertEmail}
              isAr={isAr}
              compact
              labelAr="إرسال بالإيميل"
              labelEn="Email too"
            />

            <button
              onClick={handleDownloadPng}
              disabled={isDownloading}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 ${
                isDark
                  ? 'bg-slate-800 border-slate-700 hover:bg-slate-700 text-cyan-300'
                  : 'bg-cyan-50 border-cyan-200 hover:bg-cyan-100 text-cyan-800'
              }`}
            >
              <i className={`fas ${isDownloading ? 'fa-spinner fa-spin' : 'fa-image'}`}></i>
              <span>{isAr ? 'تحميل صورة PNG' : 'Save PNG'}</span>
            </button>

            <button
              onClick={() => handlePrint(false)}
              disabled={isPrinting}
              className="px-4 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white shadow-md shadow-amber-500/20 transition-all flex items-center gap-2 disabled:opacity-60"
            >
              <i className={`fas ${isPrinting ? 'fa-spinner fa-spin' : 'fa-print'}`}></i>
              <span>{isAr ? 'طباعة الشهادة (A4)' : 'Print Certificate (A4)'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ================= MAIN WORKSPACE ================= */}
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 pt-6">
        {studioSection === 'history' ? (
          /* ================= ISSUED CERTIFICATES ARCHIVE ================= */
          <div className={`rounded-3xl border p-6 shadow-sm ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
              <div>
                <h2 className="text-lg font-black flex items-center gap-2">
                  <i className="fas fa-award text-amber-500"></i>
                  <span>{isAr ? 'أرشيف شهادات التقدير الصادرة' : 'Issued Recognition Certificates Archive'}</span>
                </h2>
                <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {isAr ? 'يمكنك إعادة تحميل أي شهادة سابقة لتعديلها أو إعادة طباعتها مباشرة' : 'Reload any previously issued certificate to edit or reprint'}
                </p>
              </div>
              <button
                onClick={fetchIssuedHistory}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${isDark ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-600'}`}
              >
                <i className="fas fa-rotate mr-1.5 ml-1.5"></i>
                {isAr ? 'تحديث السجل' : 'Refresh'}
              </button>
            </div>

            {loadingHistory ? (
              <Loading />
            ) : issuedHistory.length === 0 ? (
              <div className="py-16 text-center">
                <div className="w-16 h-16 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center text-2xl mx-auto mb-3">
                  <i className="fas fa-certificate"></i>
                </div>
                <p className="font-bold text-sm">{isAr ? 'لا توجد شهادات محفوظة في الأرشيف بعد' : 'No archived certificates yet'}</p>
                <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {isAr ? 'صمم الشهادة ثم اضغط "حفظ وإرسال تهنئة" لتوثيقها هنا.' : 'Design a certificate and click "Save & Notify" to archive it here.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {issuedHistory.map((rec) => {
                  const preset = CERTIFICATE_PRESETS[rec.type] || CERTIFICATE_PRESETS.custom;
                  return (
                    <div
                      key={rec.id}
                      className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 transition-all ${
                        isDark ? 'bg-slate-800/60 border-slate-700 hover:border-amber-500/50' : 'bg-slate-50 border-slate-200 hover:border-amber-400'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/20">
                            {isAr ? preset.labelAr : preset.labelEn}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">{rec.month || ''}</span>
                        </div>
                        <h3 className="font-black text-base">{rec.toUserName}</h3>
                        <div className="flex items-center justify-between gap-2 mt-1">
                          {rec.serialNumber && <p className="text-[11px] font-mono text-slate-400">{rec.serialNumber}</p>}
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              rec.notifiedEmployee === false
                                ? 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                                : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                            }`}
                          >
                            {rec.notifiedEmployee === false
                              ? isAr
                                ? 'محفوظ بدون إرسال'
                                : 'Saved Only'
                              : isAr
                              ? 'تم إرسال تهنئة'
                              : 'Notified'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-700 gap-2">
                        <button
                          onClick={() => handleLoadFromHistory(rec)}
                          disabled={!rec.certificateConfig}
                          className="flex-1 py-1.5 px-3 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition-colors disabled:opacity-40"
                        >
                          <i className="fas fa-eye mr-1.5 ml-1.5"></i>
                          {isAr ? 'عرض وطباعة' : 'Load & Print'}
                        </button>
                        {rec.notifiedEmployee === false && rec.toUserId && rec.toUserId !== 'external' && (
                          <button
                            onClick={() => handleSendLateNotification(rec)}
                            className="py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                            title={isAr ? 'إرسال إشعار التهنئة للموظف الآن' : 'Send notification now'}
                          >
                            <i className="fas fa-paper-plane"></i>
                          </button>
                        )}
                        <button
                          onClick={() => handleDeleteHistory(rec.id)}
                          className="py-1.5 px-2.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-xs font-bold transition-colors"
                          title={isAr ? 'حذف' : 'Delete'}
                        >
                          <i className="fas fa-trash"></i>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* ================= DESIGNER WORKSPACE ================= */
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* LEFT CONTROLS PANEL (4 cols on XL) */}
            <div className={`xl:col-span-4 rounded-3xl border shadow-sm overflow-hidden ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
              {/* Panel Tabs */}
              <div className={`grid grid-cols-3 border-b ${isDark ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-slate-50'}`}>
                {[
                  { id: 'award' as const, icon: 'fa-trophy', labelAr: 'الموظف والنوع', labelEn: 'Award & Staff' },
                  { id: 'logos' as const, icon: 'fa-palette', labelAr: 'الشعارات والثيم', labelEn: 'Logos & Theme' },
                  { id: 'text' as const, icon: 'fa-pen-nib', labelAr: 'النص والتوقيع', labelEn: 'Text & Sign' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveControlTab(tab.id)}
                    className={`py-3.5 px-2 text-xs font-bold flex items-center justify-center gap-1.5 border-b-2 transition-all ${
                      activeControlTab === tab.id
                        ? 'border-amber-500 text-amber-500 bg-amber-500/5'
                        : isDark
                        ? 'border-transparent text-slate-400 hover:text-slate-200'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <i className={`fas ${tab.icon}`}></i>
                    <span>{isAr ? tab.labelAr : tab.labelEn}</span>
                  </button>
                ))}
              </div>

              <div className="p-5 space-y-5 max-h-[calc(100vh-195px)] overflow-y-auto">
                {/* ---------- TAB 1: AWARD TYPE & RECIPIENT ---------- */}
                {activeControlTab === 'award' && (
                  <>
                    {/* Month Selector */}
                    <div>
                      <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                        {isAr ? 'شهر التكريم (Month)' : 'Recognition Month'}
                      </label>
                      <input
                        type="month"
                        value={selectedMonth}
                        onChange={(e) => setSelectedMonth(e.target.value)}
                        className={`w-full rounded-xl px-3.5 py-2.5 text-sm font-bold border outline-none focus:ring-2 focus:ring-amber-500/30 ${
                          isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-800'
                        }`}
                      />
                    </div>

                    {/* Certificate Type Cards */}
                    <div>
                      <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-2">
                        {isAr ? 'نوع الشهادة (Template)' : 'Certificate Category'}
                      </label>
                      <div className="space-y-2">
                        {(Object.keys(CERTIFICATE_PRESETS) as CertificateType[]).map((key) => {
                          const preset = CERTIFICATE_PRESETS[key];
                          const active = config.type === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => handleSelectCertificateType(key)}
                              className={`w-full text-start p-3 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                                active
                                  ? 'border-amber-500 bg-amber-500/10 ring-1 ring-amber-500/40'
                                  : isDark
                                  ? 'border-slate-800 bg-slate-800/50 hover:border-slate-700'
                                  : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                              }`}
                            >
                              <div>
                                <div className={`text-xs font-black ${active ? 'text-amber-500' : ''}`}>
                                  {isAr ? preset.labelAr : preset.labelEn}
                                </div>
                                <div className="text-[11px] text-slate-400 mt-0.5">{isAr ? preset.labelEn : preset.labelAr}</div>
                              </div>
                              {active && <i className="fas fa-check-circle text-amber-500 text-base"></i>}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Smart Top Performers Strip */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <i className="fas fa-crown text-amber-500"></i>
                          <span>{isAr ? 'ترشيح أوائل الشهر تلقائياً' : 'Top Performers This Month'}</span>
                        </label>
                        {loadingData && <i className="fas fa-spinner fa-spin text-xs text-slate-400"></i>}
                      </div>

                      {topPerformers.length > 0 ? (
                        <div className="grid grid-cols-1 gap-2">
                          {topPerformers.slice(0, 3).map((tp, idx) => {
                            const empObj = deptUsers.find((u) => u.id === tp.userId);
                            const isSelected = selectedUserId === tp.userId && !isCustomRecipient;
                            const medalColors = [
                              'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/40',
                              'bg-slate-400/15 text-slate-600 dark:text-slate-300 border-slate-400/40',
                              'bg-orange-500/15 text-orange-600 dark:text-orange-300 border-orange-500/40',
                            ];
                            return (
                              <button
                                key={tp.userId}
                                type="button"
                                onClick={() => empObj && applyEmployeeToConfig(empObj, tp)}
                                className={`p-2.5 rounded-xl border text-start flex items-center justify-between gap-2 transition-all ${
                                  isSelected
                                    ? 'border-emerald-500 bg-emerald-500/10'
                                    : isDark
                                    ? 'border-slate-800 bg-slate-800/40 hover:bg-slate-800'
                                    : 'border-slate-200 bg-white hover:bg-slate-50'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className={`w-7 h-7 rounded-lg border flex items-center justify-center text-xs font-black shrink-0 ${medalColors[idx]}`}>
                                    #{idx + 1}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="text-xs font-black truncate">{tp.name}</div>
                                    <div className="text-[10px] text-slate-400">
                                      {tp.cases > 0 ? `${tp.cases} ${isAr ? 'حالة' : 'cases'}` : `${tp.punches} ${isAr ? 'يوم حضور' : 'punches'}`}
                                    </div>
                                  </div>
                                </div>
                                <span className="text-[11px] font-bold text-amber-500 shrink-0">
                                  {isAr ? 'اختيار' : 'Select'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="text-xs text-slate-400 py-2">{isAr ? 'اختر الموظف من القائمة أدناه' : 'Pick staff from dropdown below'}</div>
                      )}
                    </div>

                    {/* Recipient Picker or Custom Name */}
                    <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-slate-500 dark:text-slate-400">
                          {isAr ? 'اختيار الموظف المكرم' : 'Select Honoree'}
                        </label>
                        <button
                          type="button"
                          onClick={() => setIsCustomRecipient((prev) => !prev)}
                          className="text-[11px] font-bold text-indigo-500 hover:underline"
                        >
                          {isCustomRecipient
                            ? isAr
                              ? 'اختيار من موظفي القسم'
                              : 'Pick from Staff List'
                            : isAr
                            ? '+ إدخال اسم يدوي'
                            : '+ Custom Name'}
                        </button>
                      </div>

                      {!isCustomRecipient ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={userSearch}
                            onChange={(e) => setUserSearch(e.target.value)}
                            placeholder={isAr ? 'بحث بالاسم أو الرقم الوظيفي...' : 'Search name or ID...'}
                            className={`w-full rounded-xl px-3 py-2 text-xs border outline-none ${
                              isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'
                            }`}
                          />
                          <select
                            value={selectedUserId}
                            onChange={(e) => {
                              const emp = deptUsers.find((u) => u.id === e.target.value);
                              if (emp) {
                                const stats = topPerformers.find((p) => p.userId === emp.id);
                                applyEmployeeToConfig(emp, stats);
                              }
                            }}
                            className={`w-full rounded-xl px-3 py-2.5 text-sm font-bold border outline-none ${
                              isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-800'
                            }`}
                          >
                            <option value="">{isAr ? '-- اختر الموظف --' : '-- Choose Employee --'}</option>
                            {filteredUsers.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.name || u.email} {u.employeeNumber ? `(${u.employeeNumber})` : ''}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <input
                          type="text"
                          value={config.recipientName}
                          onChange={(e) => setConfig((prev) => ({ ...prev, recipientName: e.target.value }))}
                          placeholder={isAr ? 'اكتب اسم الموظف الكامل...' : 'Full recipient name...'}
                          className={`w-full rounded-xl px-3 py-2.5 text-sm font-bold border outline-none ${
                            isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'
                          }`}
                        />
                      )}

                      {/* Editable Display Name & Job Titles */}
                      <div>
                        <label className="text-[11px] font-bold text-slate-400 block mb-1">
                          {isAr ? 'الاسم كما يظهر على الشهادة' : 'Display Name on Certificate'}
                        </label>
                        <input
                          type="text"
                          value={config.recipientName}
                          onChange={(e) => setConfig((prev) => ({ ...prev, recipientName: e.target.value }))}
                          className={`w-full rounded-xl px-3 py-2 text-sm font-bold border outline-none ${
                            isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'
                          }`}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[11px] font-bold text-slate-400 block mb-1">
                            {isAr ? 'المسمى الوظيفي (عربي)' : 'Job Title (AR)'}
                          </label>
                          <input
                            type="text"
                            value={config.recipientTitleAr}
                            onChange={(e) => setConfig((prev) => ({ ...prev, recipientTitleAr: e.target.value }))}
                            className={`w-full rounded-xl px-2.5 py-2 text-xs font-bold border outline-none ${
                              isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'
                            }`}
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-bold text-slate-400 block mb-1">
                            {isAr ? 'المسمى (إنجليزي)' : 'Job Title (EN)'}
                          </label>
                          <input
                            type="text"
                            value={config.recipientTitleEn}
                            onChange={(e) => setConfig((prev) => ({ ...prev, recipientTitleEn: e.target.value }))}
                            className={`w-full rounded-xl px-2.5 py-2 text-xs font-bold border outline-none ${
                              isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'
                            }`}
                          />
                        </div>
                      </div>

                      {/* Optional Achievement Highlight */}
                      <div className={`p-3 rounded-xl border ${isDark ? 'bg-slate-800/40 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                        <label className="flex items-center justify-between cursor-pointer mb-2">
                          <span className="text-xs font-bold">{isAr ? 'إظهار وسام/إنجاز بارز' : 'Show Achievement Highlight'}</span>
                          <input
                            type="checkbox"
                            checked={config.showAchievementBadge}
                            onChange={(e) => setConfig((prev) => ({ ...prev, showAchievementBadge: e.target.checked }))}
                            className="w-4 h-4 accent-amber-500"
                          />
                        </label>
                        {config.showAchievementBadge && (
                          <input
                            type="text"
                            value={config.achievementBadge || ''}
                            onChange={(e) => setConfig((prev) => ({ ...prev, achievementBadge: e.target.value }))}
                            placeholder={isAr ? 'مثال: 145 حالة منجزة • التزام 100%' : 'e.g. 145 Cases Completed • 100% Punctuality'}
                            className={`w-full rounded-lg px-2.5 py-1.5 text-xs font-bold border outline-none ${
                              isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200'
                            }`}
                          />
                        )}
                      </div>
                    </div>
                  </>
                )}

                {/* ---------- TAB 2: LOGOS & VISUAL DESIGN ---------- */}
                {activeControlTab === 'logos' && (
                  <>
                    {/* Hospital Logo Picker (New vs Old) */}
                    <div>
                      <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-2">
                        {isAr ? 'اختيار شعار المستشفى (الحديث أو القديم)' : 'Hospital Logo Style'}
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        {[
                          { id: 'new' as LogoStyle, src: '/logo.png', titleAr: 'الشعار الحديث', titleEn: 'Modern Logo' },
                          { id: 'old' as LogoStyle, src: '/old-logo.png', titleAr: 'الشعار القديم', titleEn: 'Classic Heritage' },
                        ].map((opt) => {
                          const active = config.logoStyle === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setConfig((prev) => ({ ...prev, logoStyle: opt.id }))}
                              className={`p-3 rounded-2xl border flex flex-col items-center gap-2 transition-all ${
                                active
                                  ? 'border-amber-500 bg-amber-500/10 ring-1 ring-amber-500/40'
                                  : isDark
                                  ? 'border-slate-800 bg-slate-800/50 hover:border-slate-700'
                                  : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                              }`}
                            >
                              <div className="w-14 h-14 rounded-xl bg-white p-1.5 border border-slate-200 flex items-center justify-center">
                                <img
                                  src={opt.src}
                                  alt={opt.titleEn}
                                  onError={(e) => {
                                    (e.target as HTMLImageElement).src = '/logo.png';
                                  }}
                                  className="max-w-full max-h-full object-contain"
                                />
                              </div>
                              <div className="text-center">
                                <div className="text-xs font-black">{isAr ? opt.titleAr : opt.titleEn}</div>
                                <div className="text-[10px] text-slate-400">{isAr ? opt.titleEn : opt.titleAr}</div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* CBAHI Logo Integration */}
                    <div className={`p-3.5 rounded-2xl border space-y-3 ${isDark ? 'bg-slate-800/50 border-slate-700' : 'bg-emerald-50/60 border-emerald-200'}`}>
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-11 h-11 rounded-xl bg-white p-1 border border-slate-200 flex items-center justify-center shrink-0">
                            <img src="/cbahi.png" alt="CBAHI Logo" className="max-w-full max-h-full object-contain" />
                          </div>
                          <div>
                            <div className="text-xs font-black">{isAr ? 'شعار سباهي (CBAHI)' : 'CBAHI Accreditation Logo'}</div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400">
                              {isAr ? 'إظهاره بجانب شعار المستشفى' : 'Displayed alongside hospital logo'}
                            </div>
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={config.showCbahiLogo}
                          onChange={(e) => setConfig((prev) => ({ ...prev, showCbahiLogo: e.target.checked }))}
                          className="w-5 h-5 accent-emerald-600 cursor-pointer"
                        />
                      </div>

                      {config.showCbahiLogo && (
                        <div>
                          <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                            {isAr ? 'تنسيق الشعارات في الترويسة' : 'Header Logo Arrangement'}
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setConfig((prev) => ({ ...prev, logoPlacement: 'split_header' }))}
                              className={`py-2 px-2 rounded-lg text-[11px] font-bold border transition-all ${
                                config.logoPlacement === 'split_header'
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : isDark
                                  ? 'bg-slate-900 border-slate-700 text-slate-300'
                                  : 'bg-white border-slate-200 text-slate-700'
                              }`}
                            >
                              {isAr ? 'متقابل (يمين ويسار)' : 'Split Corners'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfig((prev) => ({ ...prev, logoPlacement: 'paired_top' }))}
                              className={`py-2 px-2 rounded-lg text-[11px] font-bold border transition-all ${
                                config.logoPlacement === 'paired_top'
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : isDark
                                  ? 'bg-slate-900 border-slate-700 text-slate-300'
                                  : 'bg-white border-slate-200 text-slate-700'
                              }`}
                            >
                              {isAr ? 'متجاور في المنتصف' : 'Paired Center'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Institutional Color Theme Picker */}
                    <div>
                      <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-2">
                        {isAr ? 'ثيم وألوان الشهادة الفاخرة' : 'Certificate Frame Theme'}
                      </label>
                      <div className="grid grid-cols-2 gap-2.5">
                        {(Object.keys(CERTIFICATE_THEMES) as CertificateTheme[]).map((themeKey) => {
                          const th = CERTIFICATE_THEMES[themeKey];
                          const active = config.theme === themeKey;
                          return (
                            <button
                              key={themeKey}
                              type="button"
                              onClick={() => setConfig((prev) => ({ ...prev, theme: themeKey }))}
                              className={`p-2.5 rounded-xl border text-start transition-all ${
                                active
                                  ? 'border-amber-500 ring-2 ring-amber-500/30'
                                  : isDark
                                  ? 'border-slate-800 bg-slate-800/40'
                                  : 'border-slate-200 bg-white'
                              }`}
                            >
                              <div className="flex items-center gap-2 mb-1.5">
                                <span
                                  className="w-5 h-5 rounded-full border border-black/10"
                                  style={{ backgroundColor: th.primary }}
                                />
                                <span
                                  className="w-5 h-5 rounded-full border border-black/10"
                                  style={{ backgroundColor: th.accent }}
                                />
                                <span
                                  className="w-5 h-5 rounded-full border border-black/15"
                                  style={{ backgroundColor: th.paperBg }}
                                />
                              </div>
                              <div className="text-xs font-black">{isAr ? th.nameAr : th.nameEn}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Certificate Language Mode */}
                    <div>
                      <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-2">
                        {isAr ? 'لغة الشهادة' : 'Certificate Language'}
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { id: 'bilingual' as CertificateLanguageMode, label: isAr ? 'ثنائي (AR+EN)' : 'Bilingual' },
                          { id: 'ar' as CertificateLanguageMode, label: 'العربية' },
                          { id: 'en' as CertificateLanguageMode, label: 'English' },
                        ].map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setConfig((prev) => ({ ...prev, languageMode: m.id }))}
                            className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all ${
                              config.languageMode === m.id
                                ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                                : isDark
                                ? 'bg-slate-800 border-slate-700 text-slate-300'
                                : 'bg-slate-50 border-slate-200 text-slate-700'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Visual Embellishments */}
                    <div className={`p-3.5 rounded-2xl border space-y-2.5 ${isDark ? 'bg-slate-800/40 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                      {[
                        { key: 'showOfficialSeal' as const, label: isAr ? 'الختم الذهبي وشرائط التميز' : 'Official Foil Excellence Seal' },
                        { key: 'showWatermark' as const, label: isAr ? 'العلامة المائية للشعار بالخلفية' : 'Faint Logo Watermark' },
                        { key: 'showQrVerification' as const, label: isAr ? 'كود التحقق والتسلسل المرجعي' : 'Verification QR & Serial Stamp' },
                        { key: 'useDigitalStamp' as const, label: isAr ? 'إظهار التوقيع الإلكتروني (نصي)' : 'Show Digital Script Signatures' },
                      ].map((item) => (
                        <label key={item.key} className="flex items-center justify-between cursor-pointer text-xs font-bold">
                          <span>{item.label}</span>
                          <input
                            type="checkbox"
                            checked={Boolean(config[item.key])}
                            onChange={(e) => setConfig((prev) => ({ ...prev, [item.key]: e.target.checked }))}
                            className="w-4 h-4 accent-amber-500"
                          />
                        </label>
                      ))}
                    </div>
                  </>
                )}

                {/* ---------- TAB 3: TEXTS & SIGNATURES ---------- */}
                {activeControlTab === 'text' && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] font-bold text-slate-400 block mb-1">
                          {isAr ? 'العنوان الرئيسي (AR)' : 'Heading (AR)'}
                        </label>
                        <input
                          type="text"
                          value={config.titleAr}
                          onChange={(e) => setConfig((prev) => ({ ...prev, titleAr: e.target.value }))}
                          className={`w-full rounded-xl px-2.5 py-2 text-xs font-bold border outline-none ${
                            isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-400 block mb-1">
                          {isAr ? 'العنوان الرئيسي (EN)' : 'Heading (EN)'}
                        </label>
                        <input
                          type="text"
                          value={config.titleEn}
                          onChange={(e) => setConfig((prev) => ({ ...prev, titleEn: e.target.value }))}
                          className={`w-full rounded-xl px-2.5 py-2 text-xs font-bold border outline-none ${
                            isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'
                          }`}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-bold text-slate-400">{isAr ? 'نص التقدير (عربي)' : 'Citation Text (AR)'}</label>
                        <button
                          type="button"
                          onClick={() => {
                            const preset = CERTIFICATE_PRESETS[config.type];
                            setConfig((prev) => ({ ...prev, citationAr: preset.citationAr, citationEn: preset.citationEn }));
                          }}
                          className="text-[10px] font-bold text-amber-500 hover:underline"
                        >
                          {isAr ? 'استعادة النص المقترح' : 'Reset Default Text'}
                        </button>
                      </div>
                      <textarea
                        rows={3}
                        value={config.citationAr}
                        onChange={(e) => setConfig((prev) => ({ ...prev, citationAr: e.target.value }))}
                        className={`w-full rounded-xl px-3 py-2 text-xs font-medium border outline-none leading-relaxed ${
                          isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'
                        }`}
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-slate-400 block mb-1">{isAr ? 'نص التقدير (إنجليزي)' : 'Citation Text (EN)'}</label>
                      <textarea
                        rows={3}
                        dir="ltr"
                        value={config.citationEn}
                        onChange={(e) => setConfig((prev) => ({ ...prev, citationEn: e.target.value }))}
                        className={`w-full rounded-xl px-3 py-2 text-xs font-medium border outline-none leading-relaxed ${
                          isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'
                        }`}
                      />
                    </div>

                    {/* Department & Hospital Override */}
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <div>
                        <label className="text-[11px] font-bold text-slate-400 block mb-1">{isAr ? 'اسم القسم (عربي)' : 'Department (AR)'}</label>
                        <input
                          type="text"
                          value={config.departmentNameAr}
                          onChange={(e) => setConfig((prev) => ({ ...prev, departmentNameAr: e.target.value }))}
                          className={`w-full rounded-xl px-2.5 py-2 text-xs font-bold border outline-none ${
                            isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-400 block mb-1">{isAr ? 'اسم القسم (EN)' : 'Department (EN)'}</label>
                        <input
                          type="text"
                          value={config.departmentNameEn}
                          onChange={(e) => setConfig((prev) => ({ ...prev, departmentNameEn: e.target.value }))}
                          className={`w-full rounded-xl px-2.5 py-2 text-xs font-bold border outline-none ${
                            isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'
                          }`}
                        />
                      </div>
                    </div>

                    {/* Signatures: Supervisor, Dept Head, and Extra Leadership Signatories */}
                    <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                      {/* Master Signature Size Control */}
                      <div className={`p-3 rounded-2xl border space-y-2 ${isDark ? 'bg-indigo-950/25 border-indigo-800/50' : 'bg-indigo-50/70 border-indigo-200'}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black flex items-center gap-1.5">
                            <i className="fas fa-expand-alt text-indigo-500"></i>
                            <span>{isAr ? 'حجم التوقيعات العام على الشهادة' : 'Overall Signature Size'}</span>
                          </span>
                          <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-indigo-500 text-white" dir="ltr">
                            {Math.round((config.signatureScale ?? 1) * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.6}
                          max={1.8}
                          step={0.05}
                          value={config.signatureScale ?? 1}
                          onChange={(e) => setConfig((prev) => ({ ...prev, signatureScale: parseFloat(e.target.value) }))}
                          className="w-full accent-indigo-500 cursor-pointer"
                        />
                        <div className="grid grid-cols-4 gap-1.5">
                          {[
                            { val: 0.75, ar: 'صغير', en: 'Small' },
                            { val: 1, ar: 'قياسي', en: 'Normal' },
                            { val: 1.3, ar: 'كبير', en: 'Large' },
                            { val: 1.6, ar: 'كبير جداً', en: 'XL' },
                          ].map((preset) => {
                            const active = Math.abs((config.signatureScale ?? 1) - preset.val) < 0.03;
                            return (
                              <button
                                key={preset.val}
                                type="button"
                                onClick={() => setConfig((prev) => ({ ...prev, signatureScale: preset.val }))}
                                className={`py-1 rounded-lg text-[10px] font-bold border transition-all ${
                                  active
                                    ? 'bg-indigo-600 text-white border-indigo-600'
                                    : isDark
                                    ? 'bg-slate-900 border-slate-700 text-slate-300 hover:border-indigo-500'
                                    : 'bg-white border-slate-200 text-slate-600 hover:border-indigo-400'
                                }`}
                              >
                                {isAr ? preset.ar : preset.en}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* 1. Supervisor Signature Slot */}
                      <div className={`p-3 rounded-2xl border space-y-2 ${isDark ? 'bg-slate-800/40 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black">{isAr ? 'توقيع المشرف' : 'Supervisor Signature'}</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setSigModalState({
                                  isOpen: true,
                                  target: 'supervisor',
                                  isNew: false,
                                  profile: {
                                    id: 'supervisor',
                                    nameAr: config.supervisorName,
                                    nameEn: config.supervisorName,
                                    titleAr: config.supervisorTitleAr,
                                    titleEn: config.supervisorTitleEn,
                                    signatureUrl: config.supervisorSignatureUrl || '',
                                  },
                                })
                              }
                              className="text-[11px] font-bold text-indigo-500 hover:underline"
                            >
                              {config.supervisorSignatureUrl
                                ? isAr
                                  ? 'تعديل صورة التوقيع'
                                  : 'Edit Sig Graphic'
                                : isAr
                                ? '+ إرفاق/رسم توقيع'
                                : '+ Add Sig Graphic'}
                            </button>
                            <input
                              type="checkbox"
                              checked={config.showSupervisorSignature}
                              onChange={(e) => setConfig((prev) => ({ ...prev, showSupervisorSignature: e.target.checked }))}
                              className="w-4 h-4 accent-amber-500"
                            />
                          </div>
                        </div>
                        {config.showSupervisorSignature && (
                          <div className="space-y-2">
                            <input
                              type="text"
                              value={config.supervisorName}
                              onChange={(e) => setConfig((prev) => ({ ...prev, supervisorName: e.target.value }))}
                              placeholder={isAr ? 'اسم المشرف' : 'Supervisor Name'}
                              className={`w-full rounded-xl px-2.5 py-2 text-xs font-bold border outline-none ${
                                isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200'
                              }`}
                            />
                            <div className="grid grid-cols-2 gap-2">
                              <input
                                type="text"
                                value={config.supervisorTitleAr}
                                onChange={(e) => setConfig((prev) => ({ ...prev, supervisorTitleAr: e.target.value }))}
                                placeholder={isAr ? 'المنصب (عربي)' : 'Title (AR)'}
                                className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold border outline-none ${
                                  isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200'
                                }`}
                              />
                              <input
                                type="text"
                                dir="ltr"
                                value={config.supervisorTitleEn}
                                onChange={(e) => setConfig((prev) => ({ ...prev, supervisorTitleEn: e.target.value }))}
                                placeholder="Title (EN)"
                                className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold border outline-none ${
                                  isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200'
                                }`}
                              />
                            </div>
                            {(config.supervisorSignatureUrl || config.useDigitalStamp) && (
                              <div className="flex items-center gap-2 pt-1">
                                <span className="text-[10px] font-bold text-slate-400 shrink-0">
                                  {isAr ? 'حجم توقيع المشرف:' : 'Size:'}
                                </span>
                                <input
                                  type="range"
                                  min={0.6}
                                  max={1.8}
                                  step={0.05}
                                  value={config.supervisorSignatureScale ?? 1}
                                  onChange={(e) =>
                                    setConfig((prev) => ({
                                      ...prev,
                                      supervisorSignatureScale: parseFloat(e.target.value),
                                    }))
                                  }
                                  className="flex-1 accent-amber-500 cursor-pointer"
                                />
                                <span className="text-[10px] font-bold text-slate-500 w-9 text-center" dir="ltr">
                                  {Math.round((config.supervisorSignatureScale ?? 1) * 100)}%
                                </span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* 2. Department Head / Director Signature Slot */}
                      <div className={`p-3 rounded-2xl border space-y-2 ${isDark ? 'bg-slate-800/40 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-black">{isAr ? 'رئيس / مدير القسم (Head of Dept)' : 'Head of Department'}</span>
                            {deptHeadUser ? (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                {isAr ? `مسحوب تلقائياً: ${deptHeadUser.name}` : `Auto: ${deptHeadUser.name}`}
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                                {isAr ? 'غير مرتبط بالقسم' : 'Not linked'}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setSigModalState({
                                  isOpen: true,
                                  target: 'director',
                                  isNew: false,
                                  profile: {
                                    id: 'director',
                                    nameAr: config.directorName,
                                    nameEn: config.directorName,
                                    titleAr: config.directorTitleAr,
                                    titleEn: config.directorTitleEn,
                                    signatureUrl: config.directorSignatureUrl || '',
                                  },
                                })
                              }
                              className="text-[11px] font-bold text-indigo-500 hover:underline"
                            >
                              {config.directorSignatureUrl
                                ? isAr
                                  ? 'تعديل صورة التوقيع'
                                  : 'Edit Sig Graphic'
                                : isAr
                                ? '+ إرفاق/رسم توقيع'
                                : '+ Add Sig Graphic'}
                            </button>
                            <input
                              type="checkbox"
                              checked={config.showDirectorSignature}
                              onChange={(e) => setConfig((prev) => ({ ...prev, showDirectorSignature: e.target.checked }))}
                              className="w-4 h-4 accent-amber-500"
                            />
                          </div>
                        </div>
                        {config.showDirectorSignature && (
                          <div className="space-y-2">
                            {allSystemManagers.length > 0 && (
                              <select
                                value={selectedHeadUserId}
                                onChange={(e) => {
                                  const uid = e.target.value;
                                  setSelectedHeadUserId(uid);
                                  const picked = allSystemManagers.find((m) => m.id === uid);
                                  if (picked) {
                                    const stampUrl =
                                      picked.stamp && /^(https?:|data:image|\/)/.test(picked.stamp) ? picked.stamp : '';
                                    const savedSig = roleSigs[`head:${picked.id}`] ?? stampUrl;
                                    setConfig((prev) => ({
                                      ...prev,
                                      directorName: picked.name || picked.email,
                                      directorTitleAr: 'رئيس القسم',
                                      directorTitleEn: 'Head of Department',
                                      directorSignatureUrl: savedSig || '',
                                    }));
                                  }
                                }}
                                className={`w-full rounded-xl px-2.5 py-2 text-xs font-bold border outline-none ${
                                  isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200'
                                }`}
                              >
                                <option value="">
                                  {isAr ? '-- اختيار مدير / رئيس قسم من البرنامج --' : '-- Select Head of Department --'}
                                </option>
                                {allSystemManagers.map((mgr) => {
                                  const mgrDept = departments.find(
                                    (d) => d.id === mgr.departmentId || d.managerId === mgr.id || d.managerId === mgr.uid
                                  );
                                  return (
                                    <option key={mgr.id} value={mgr.id}>
                                      {mgr.name || mgr.email}
                                      {mgrDept ? ` (${mgrDept.name})` : ''}
                                    </option>
                                  );
                                })}
                              </select>
                            )}
                            <input
                              type="text"
                              value={config.directorName}
                              onChange={(e) => setConfig((prev) => ({ ...prev, directorName: e.target.value }))}
                              placeholder={isAr ? 'اسم مدير/رئيس القسم' : 'Head of Department Name'}
                              className={`w-full rounded-xl px-2.5 py-2 text-xs font-bold border outline-none ${
                                isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200'
                              }`}
                            />
                            <div className="grid grid-cols-2 gap-2">
                              <input
                                type="text"
                                value={config.directorTitleAr}
                                onChange={(e) => setConfig((prev) => ({ ...prev, directorTitleAr: e.target.value }))}
                                placeholder={isAr ? 'المنصب (عربي)' : 'Title (AR)'}
                                className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold border outline-none ${
                                  isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200'
                                }`}
                              />
                              <input
                                type="text"
                                dir="ltr"
                                value={config.directorTitleEn}
                                onChange={(e) => setConfig((prev) => ({ ...prev, directorTitleEn: e.target.value }))}
                                placeholder="Title (EN)"
                                className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold border outline-none ${
                                  isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200'
                                }`}
                              />
                            </div>
                            {(config.directorSignatureUrl || config.useDigitalStamp) && (
                              <div className="flex items-center gap-2 pt-1">
                                <span className="text-[10px] font-bold text-slate-400 shrink-0">
                                  {isAr ? 'حجم توقيع رئيس القسم:' : 'Size:'}
                                </span>
                                <input
                                  type="range"
                                  min={0.6}
                                  max={1.8}
                                  step={0.05}
                                  value={config.directorSignatureScale ?? 1}
                                  onChange={(e) =>
                                    setConfig((prev) => ({
                                      ...prev,
                                      directorSignatureScale: parseFloat(e.target.value),
                                    }))
                                  }
                                  className="flex-1 accent-amber-500 cursor-pointer"
                                />
                                <span className="text-[10px] font-bold text-slate-500 w-9 text-center" dir="ltr">
                                  {Math.round((config.directorSignatureScale ?? 1) * 100)}%
                                </span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* 3. Leadership / Additional Approved Signatories (Dr. Ibrahim, Dr. Nehal, & Custom) */}
                      <div className={`p-3 rounded-2xl border space-y-2.5 ${isDark ? 'bg-amber-950/15 border-amber-800/40' : 'bg-amber-50/60 border-amber-200'}`}>
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-black flex items-center gap-1.5">
                              <i className="fas fa-file-signature text-amber-500"></i>
                              <span>{isAr ? 'توقيعات الإدارة والجودة المعتمدة' : 'Leadership & Quality Signatures'}</span>
                            </div>
                            <p className="text-[10px] text-slate-400">
                              {isAr ? 'اختر لإضافتها بجانب المشرف والمدير، أو عدّل أي منصب/توقيع' : 'Check to add to certificate, or edit any position/signature'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setSigModalState({
                                isOpen: true,
                                target: 'extra',
                                isNew: true,
                                profile: {
                                  id: `sig_${Date.now()}`,
                                  nameAr: '',
                                  nameEn: '',
                                  titleAr: '',
                                  titleEn: '',
                                  signatureUrl: '',
                                },
                              })
                            }
                            className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold shrink-0"
                          >
                            + {isAr ? 'إضافة' : 'Add'}
                          </button>
                        </div>

                        <div className="space-y-2">
                          {signatories.map((sig) => {
                            const isChecked = (config.extraSignatories || []).some((s) => s.id === sig.id);
                            return (
                              <div
                                key={sig.id}
                                className={`p-2.5 rounded-xl border transition-all ${
                                  isChecked
                                    ? 'border-amber-500 bg-amber-500/10'
                                    : isDark
                                    ? 'border-slate-800 bg-slate-900/70'
                                    : 'border-slate-200 bg-white'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() => toggleExtraSignatory(sig)}
                                      className="w-4 h-4 accent-amber-500 shrink-0"
                                    />
                                    <div className="min-w-0">
                                      <div className="text-xs font-black truncate">
                                        {isAr ? sig.nameAr || sig.nameEn : sig.nameEn || sig.nameAr}
                                      </div>
                                      <div className="text-[10px] text-slate-400 truncate">
                                        {sig.titleAr} {sig.titleAr && sig.titleEn ? '•' : ''} {sig.titleEn}
                                      </div>
                                    </div>
                                  </label>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {sig.signatureUrl && (
                                      <div className="w-16 h-8 rounded bg-white border border-slate-200 p-0.5 flex items-center justify-center overflow-hidden">
                                        <img
                                          src={sig.signatureUrl}
                                          alt={sig.nameEn}
                                          className="max-h-full max-w-full object-contain"
                                          style={{ mixBlendMode: 'multiply' }}
                                        />
                                      </div>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSigModalState({
                                          isOpen: true,
                                          target: 'extra',
                                          isNew: false,
                                          profile: { ...sig },
                                        })
                                      }
                                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-[11px] border ${
                                        isDark ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-amber-400' : 'bg-slate-100 border-slate-200 text-slate-600 hover:text-amber-600'
                                      }`}
                                      title={isAr ? 'تعديل المنصب أو التوقيع' : 'Edit position or signature'}
                                    >
                                      <i className="fas fa-pen"></i>
                                    </button>
                                      {!DEFAULT_SIGNATORIES.some((d) => d.id === sig.id) && (
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteSignatory(sig.id)}
                                          className="w-7 h-7 rounded-lg flex items-center justify-center text-[11px] bg-rose-500/10 text-rose-500 hover:bg-rose-500/20"
                                          title={isAr ? 'حذف' : 'Delete'}
                                        >
                                          <i className="fas fa-trash"></i>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  {isChecked && (
                                    <div className="flex items-center gap-2 mt-2 pt-2 border-t border-amber-500/20">
                                      <span className="text-[10px] font-bold text-slate-400 shrink-0">
                                        {isAr ? 'حجم التوقيع:' : 'Sig Size:'}
                                      </span>
                                      <input
                                        type="range"
                                        min={0.6}
                                        max={1.8}
                                        step={0.05}
                                        value={sig.signatureScale ?? 1}
                                        onChange={(e) => updateExtraSigScale(sig.id, parseFloat(e.target.value), false)}
                                        onMouseUp={(e) =>
                                          updateExtraSigScale(sig.id, parseFloat((e.target as HTMLInputElement).value), true)
                                        }
                                        onTouchEnd={(e) =>
                                          updateExtraSigScale(sig.id, parseFloat((e.target as HTMLInputElement).value), true)
                                        }
                                        className="flex-1 accent-amber-500 cursor-pointer"
                                      />
                                      <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 w-9 text-center" dir="ltr">
                                        {Math.round((sig.signatureScale ?? 1) * 100)}%
                                      </span>
                                    </div>
                                  )}
                                </div>
                              );
                          })}
                        </div>

                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={handleRestoreDefaultSignatories}
                            className="text-[10px] font-bold text-slate-400 hover:text-amber-500 underline"
                          >
                            {isAr ? 'استعادة التوقيعات الافتراضية' : 'Restore Default Signatures'}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Issue Date & Serial */}
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <div>
                        <label className="text-[11px] font-bold text-slate-400 block mb-1">{isAr ? 'تاريخ الإصدار' : 'Issue Date'}</label>
                        <input
                          type="date"
                          value={config.issueDate}
                          onChange={(e) => setConfig((prev) => ({ ...prev, issueDate: e.target.value }))}
                          className={`w-full rounded-xl px-2.5 py-2 text-xs font-bold border outline-none ${
                            isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-400 block mb-1">{isAr ? 'الرقم المرجعي' : 'Serial No.'}</label>
                        <div className="flex gap-1">
                          <input
                            type="text"
                            value={config.serialNumber}
                            onChange={(e) => setConfig((prev) => ({ ...prev, serialNumber: e.target.value }))}
                            className={`w-full rounded-xl px-2.5 py-2 text-[11px] font-mono font-bold border outline-none ${
                              isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => setConfig((prev) => ({ ...prev, serialNumber: generateSerial(selectedMonth) }))}
                            className={`px-2.5 rounded-xl border text-xs ${isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-100 border-slate-200'}`}
                            title={isAr ? 'توليد رقم جديد' : 'Regenerate'}
                          >
                            <i className="fas fa-sync-alt"></i>
                          </button>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* RIGHT LIVE A4 PREVIEW STAGE (8 cols on XL) */}
            <div className="xl:col-span-8 space-y-4">
              {/* Preview Toolbar */}
              <div className={`rounded-2xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                <div className="flex items-center gap-2 text-xs font-bold">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                  <span>{isAr ? 'معاينة حية مطابقة للطباعة (A4 أفقي)' : 'Live Print Preview (A4 Landscape)'}</span>
                  <span className="text-[11px] text-slate-400 font-mono">({Math.round(effectiveScale * 100)}%)</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setManualZoom('fit')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                      manualZoom === 'fit'
                        ? 'bg-amber-500 text-white border-amber-500'
                        : isDark
                        ? 'bg-slate-800 border-slate-700 text-slate-300'
                        : 'bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                  >
                    {isAr ? 'ملاءمة الشاشة' : 'Fit'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setManualZoom(0.75)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                      manualZoom === 0.75
                        ? 'bg-amber-500 text-white border-amber-500'
                        : isDark
                        ? 'bg-slate-800 border-slate-700 text-slate-300'
                        : 'bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                  >
                    75%
                  </button>
                  <button
                    type="button"
                    onClick={() => setManualZoom(1)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                      manualZoom === 1
                        ? 'bg-amber-500 text-white border-amber-500'
                        : isDark
                        ? 'bg-slate-800 border-slate-700 text-slate-300'
                        : 'bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                  >
                    100%
                  </button>
                </div>
              </div>

              {/* Scaled Preview Stage */}
              <div
                ref={previewContainerRef}
                className={`rounded-3xl border p-4 overflow-auto flex justify-center items-start ${
                  isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-200/75 border-slate-300'
                }`}
              >
                <div
                  style={{
                    width: `${Math.round(1122 * effectiveScale)}px`,
                    height: `${Math.round(794 * effectiveScale)}px`,
                    position: 'relative',
                    flexShrink: 0,
                  }}
                >
                  <div
                    style={{
                      transform: `scale(${effectiveScale})`,
                      transformOrigin: 'top left',
                      width: '1122px',
                      height: '794px',
                      boxShadow: '0 24px 60px -15px rgba(15, 23, 42, 0.35)',
                      borderRadius: '4px',
                      overflow: 'hidden',
                    }}
                    dir="ltr"
                  >
                    <CertificateTemplate config={config} />
                  </div>
                </div>
              </div>

              {/* Batch Print Queue Tray */}
              {batchQueue.length > 0 && (
                <div className={`rounded-2xl border p-4 ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                    <div className="flex items-center gap-2">
                      <i className="fas fa-layer-group text-indigo-500"></i>
                      <h3 className="text-sm font-black">
                        {isAr ? `قائمة الطباعة الجماعية (${batchQueue.length} شهادة)` : `Batch Print Queue (${batchQueue.length})`}
                      </h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setBatchQueue([])}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold text-rose-500 hover:bg-rose-500/10 transition-colors"
                      >
                        {isAr ? 'إفراغ القائمة' : 'Clear All'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrint(true)}
                        className="px-4 py-1.5 rounded-xl text-xs font-black bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm flex items-center gap-1.5"
                      >
                        <i className="fas fa-print"></i>
                        <span>{isAr ? `طباعة الكل (${batchQueue.length})` : `Print All (${batchQueue.length})`}</span>
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {batchQueue.map((item, index) => (
                      <div
                        key={item.id || index}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                          isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <span className="w-5 h-5 rounded-full bg-indigo-500/15 text-indigo-500 flex items-center justify-center text-[10px] font-black">
                          {index + 1}
                        </span>
                        <span>{item.recipientName}</span>
                        <span className="text-[10px] text-slate-400">
                          ({isAr ? CERTIFICATE_PRESETS[item.type].labelAr : CERTIFICATE_PRESETS[item.type].labelEn})
                        </span>
                        <button
                          type="button"
                          onClick={() => setBatchQueue((prev) => prev.filter((_, idx) => idx !== index))}
                          className="text-rose-500 hover:text-rose-600 ms-1"
                        >
                          <i className="fas fa-times"></i>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ================= HIDDEN FULL-RES PRINT & EXPORT SOURCES ================= */}
      <div
        ref={hiddenCaptureRef}
        aria-hidden="true"
        style={{ position: 'fixed', left: '-99999px', top: 0, pointerEvents: 'none', opacity: 1, zIndex: -1 }}
      >
        <div id="cert-single-print-source">
          <div className="cert-print-page">
            <CertificateTemplate config={config} />
          </div>
        </div>
        <div id="cert-batch-print-source">
          {batchQueue.map((item, idx) => (
            <div key={item.id || idx} className="cert-print-page">
              <CertificateTemplate config={item} />
            </div>
          ))}
        </div>
      </div>
      {/* Signatory Edit / Draw / Upload Modal */}
      <SignatoryModal
        isOpen={sigModalState.isOpen}
        isAr={isAr}
        isDark={isDark}
        initialProfile={sigModalState.profile}
        isNew={sigModalState.isNew}
        hideNamesAndTitles={sigModalState.target !== 'extra'}
        modalTitle={
          sigModalState.target === 'supervisor'
            ? isAr
              ? 'صورة توقيع المشرف'
              : 'Supervisor Signature Graphic'
            : sigModalState.target === 'director'
            ? isAr
              ? 'صورة توقيع رئيس / مدير القسم'
              : 'Director Signature Graphic'
            : undefined
        }
        onClose={() => setSigModalState({ isOpen: false, target: 'extra', profile: null, isNew: false })}
        onSave={handleSaveSignatoryModal}
      />
    </div>
  );
};

export default SupervisorCertificates;
