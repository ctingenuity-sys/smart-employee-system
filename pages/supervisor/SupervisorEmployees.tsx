
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { auth, db as mainDb, firebaseConfig as mainConfig } from '../../firebase';
import { db as certDb } from '../../firebaseData';
// @ts-ignore
import { collection, updateDoc, deleteDoc, setDoc, doc, Timestamp, query, where, getDocs, writeBatch, limit, orderBy, addDoc, serverTimestamp, arrayUnion, arrayRemove, onSnapshot } from 'firebase/firestore';
// @ts-ignore
import { createUserWithEmailAndPassword, getAuth, signOut, sendPasswordResetEmail } from 'firebase/auth';
// @ts-ignore
import { initializeApp, deleteApp } from 'firebase/app';
import { User, LocationCheckRequest, UserDocument } from '../../types';
import { isOperationalStaff, getOperationalStaffList } from '../../utils/staffUtils';
import Modal from '../../components/Modal';
import Toast from '../../components/Toast';
import { useLanguage } from '../../contexts/LanguageContext';
import { useAuth } from '../../contexts/AuthContext';
import { useDepartment } from '../../contexts/DepartmentContext';
import { useTheme } from '../../contexts/ThemeContext';
import { UserRole } from '../../types';
// @ts-ignore
import { useNavigate, useLocation } from 'react-router-dom';
// Import the new storage service
import { uploadFile } from '../../services/storageClient';
import DocumentScanner from '../../components/DocumentScanner';
import { checkEmailStatus, sendTestEmail, EmailStatusResponse } from '../../utils/emailService';
import {
    ALUMNI_COLLECTION_NAME,
    addPendingLocalAlumni,
    buildAlumniRecordFromUser,
    EXIT_REASONS,
    ExitReasonKey,
    isArabicText,
    mapJobCategoryToTitles,
    saveLocalAlumniRecord,
} from '../../components/alumni/alumniTypes';

// Declare Html5QrcodeScanner from global scope (CDN)
declare const Html5QrcodeScanner: any;

const ALL_PERMISSIONS = [
    { key: 'schedule', label: 'الجدول (User Schedule)' },
    { key: 'requests', label: 'الطلبات (Leave/Swaps)' },
    { key: 'market', label: 'سوق الورديات (Market)' },
    { key: 'incoming', label: 'الوارد (Incoming)' },
    { key: 'history', label: 'السجل (History)' },
    { key: 'profile', label: 'الملف الشخصي (Profile)' },
    { key: 'performance', label: 'الأداء (Performance)' },
    { key: 'appointments', label: 'المواعيد (Appointments)' },
    { key: 'communications', label: 'التواصل (Comm/Log)' },
    { key: 'handover', label: 'الهاند اوفر والتواصل (Handover)' },
    { key: 'inventory', label: 'المخزون (Inventory)' },
    { key: 'my_custody', label: 'عهدتي (My Custody)' },
    { key: 'custody_distribution', label: 'توزيع العهد (Custody Distribution)' },
    { key: 'inventory_incoming', label: 'إضافة وارد / مواد جديدة (Add Incoming Stock)' },
    { key: 'catheter_supplies', label: 'مستلزمات القسطرة (Cath-Lab Supplies)' },
    { key: 'radiology_log', label: 'سجل الأشعة المستقل (Radiology Logbook)' },
    { key: 'safety_forms', label: 'نماذج السلامة والتعقيم (HazMat & Probe Log)' },
    { key: 'tasks', label: 'المهام (Tasks)' },
    { key: 'tech_support', label: 'الدعم الفني (Tech)' },
    { key: 'hr_assistant', label: 'HR Assistant' },
    { key: 'sup_schedule_builder', label: 'بناء الجدول (Schedule Builder)' },
    { key: 'sup_rotation', label: 'التدوير (Rotation)' },
    { key: 'sup_reports', label: 'التقارير (Reports)' },
    { key: 'sup_attendance', label: 'الحضور (Attendance)' },
    { key: 'sup_employees', label: 'الموظفين (Employees)' },
    { key: 'sup_swaps', label: 'التبديلات (Swaps)' },
    { key: 'sup_leaves', label: 'الإجازات (Leaves)' },
    { key: 'sup_market', label: 'سوق المشرف (Sup Market)' },
    { key: 'sup_locations', label: 'المواقع (Locations)' },
    { key: 'sup_history', label: 'سجل المشرف (Sup History)' },
    { key: 'sup_performance', label: 'أداء المشرف (Sup Performance)' },
    { key: 'sup_panic', label: 'تقارير الطوارئ (Panic Reports)' },
    { key: 'sup_archive', label: 'الأرشيف (Archive)' },
    { key: 'sup_devices', label: 'الأجهزة (Devices)' },
    { key: 'sup_fms', label: 'FMS' },
    { key: 'sup_rooms', label: 'الغرف (Rooms)' },
    { key: 'sup_logbooks', label: 'السجلات (Logbooks)' },
    { key: 'sup_penalties', label: 'الجزاءات (Penalties)' },
    { key: 'sup_payroll', label: 'مسير الرواتب (Payroll & Timesheet)' },
];

// Mapped to match the specific CSS classes requested
const JOB_CATEGORIES = [
    { id: 'supervisor', title: 'Supervisors & Admins (مشرفين وإدارة)', cssClass: 'supervisors', icon: 'fa-user-tie', cardTheme: 'bg-gradient-to-br from-indigo-600 to-purple-700 text-white border-indigo-400' },
    { id: 'doctor', title: 'Doctors (أطباء)', cssClass: 'doctors', icon: 'fa-user-md', cardTheme: 'bg-gradient-to-br from-rose-500 to-pink-600 text-white border-rose-400' },
    { id: 'technologist', title: 'Specialists (أخصائيين)', cssClass: 'technologists', icon: 'fa-user-graduate', cardTheme: 'bg-gradient-to-br from-cyan-500 to-blue-600 text-white border-cyan-400' },
    { id: 'technician', title: 'Technicians (فنيين)', cssClass: 'technicians', icon: 'fa-cogs', cardTheme: 'bg-gradient-to-br from-amber-400 to-orange-500 text-white border-amber-400' },
    { id: 'nurse', title: 'Nurses (تمريض)', cssClass: 'assistants', icon: 'fa-user-nurse', cardTheme: 'bg-gradient-to-br from-purple-500 to-fuchsia-600 text-white border-purple-400' },
    { id: 'reception', title: 'Reception (استقبال)', cssClass: 'reception', icon: 'fa-concierge-bell', cardTheme: 'bg-gradient-to-br from-teal-500 to-emerald-600 text-white border-teal-400' },
    { id: 'worker', title: 'Workers / Service (عمال ومساعدين)', cssClass: 'workers', icon: 'fa-hands-helping', cardTheme: 'bg-gradient-to-br from-slate-600 to-slate-800 text-white border-slate-500' },
    { id: 'rso', title: 'R S O (حماية الإشعاع)', cssClass: 'rso', icon: 'fa-radiation', cardTheme: 'bg-gradient-to-br from-yellow-400 to-amber-500 text-white border-yellow-400' },
    { id: 'usg', title: 'Ultrasound (سونار)', cssClass: 'technologists', icon: 'fa-wave-square', cardTheme: 'bg-gradient-to-br from-indigo-500 to-violet-600 text-white border-indigo-400' }, 
];

const styles = `
/* --------------------------------------------------------------------------------
   Updated Styles for "Dazzling" UI
-------------------------------------------------------------------------------- */
.section-circle {
    width: 260px; /* Increased Size */
    height: 260px; /* Increased Size */
    border-radius: 50%;
    color: white;
    font-size: 24px;
    font-weight: 800;
    display: flex;
    justify-content: center;
    align-items: center;
    cursor: pointer;
    box-shadow: 0 20px 40px rgba(0, 0, 0, 0.25), inset 0 0 20px rgba(255,255,255,0.2);
    transition: all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275);
    text-align: center;
    padding: 20px;
    line-height: 1.2;
    flex-direction: column;
    user-select: none;
    position: relative;
    margin: 20px; 
    border: 6px solid rgba(255,255,255,0.3);
    backdrop-filter: blur(5px);
}
.section-circle:hover {
    transform: translateY(-15px) scale(1.05);
    filter: brightness(1.1);
    box-shadow: 0 30px 60px rgba(0, 0, 0, 0.3), inset 0 0 30px rgba(255,255,255,0.4);
    z-index: 10;
}

/* Circle Colors */
.supervisors { background: linear-gradient(135deg, #4338ca, #6366f1); }
.doctors { background: linear-gradient(135deg, #ff416c, #ff4b2b); }
.technologists { background: linear-gradient(135deg, #36d1dc, #5b86e5); }
.technicians { background: linear-gradient(135deg, #fbc7aa, #f5af19); color: #333; text-shadow: none; }
.assistants { background: linear-gradient(135deg, #667eea, #764ba2); }
.reception { background: linear-gradient(135deg, #0d9488, #10b981); }
.workers { background: linear-gradient(135deg, #475569, #1e293b); }
.rso { background: linear-gradient(135deg, #f7971e, #ffd200); text-shadow: 1px 1px 2px rgba(0,0,0,0.2); }

.section-title {
    font-size: 26px;
    margin-bottom: 5px;
    text-shadow: 2px 2px 4px rgba(0,0,0,0.2);
    pointer-events: none;
    letter-spacing: -0.5px;
}
.employee-count {
    font-size: 42px;
    font-weight: 900;
    text-shadow: 2px 2px 10px rgba(0,0,0,0.3);
    pointer-events: none;
}

/* --- New Circular Warning Styles --- */
.ring-danger {
    border-color: #ef4444; 
    animation: ripple-danger 2s linear infinite;
}
.ring-warning {
    border-color: #eab308; 
    animation: ripple-warning 2s linear infinite;
}
@keyframes ripple-danger {
  0% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.4), 0 0 0 0 rgba(239, 68, 68, 0.4); }
  50% { box-shadow: 0 0 0 15px rgba(239, 68, 68, 0), 0 0 0 0 rgba(239, 68, 68, 0.4); }
  100% { box-shadow: 0 0 0 15px rgba(239, 68, 68, 0), 0 0 0 30px rgba(239, 68, 68, 0); }
}
@keyframes ripple-warning {
  0% { box-shadow: 0 0 0 0 rgba(234, 179, 8, 0.4), 0 0 0 0 rgba(234, 179, 8, 0.4); }
  50% { box-shadow: 0 0 0 15px rgba(234, 179, 8, 0), 0 0 0 0 rgba(234, 179, 8, 0.4); }
  100% { box-shadow: 0 0 0 15px rgba(234, 179, 8, 0), 0 0 0 30px rgba(234, 179, 8, 0); }
}

/* Badges */
.floating-badge {
    position: absolute;
    width: 50px;
    height: 50px;
    border-radius: 50%;
    display: flex;
    justify-content: center;
    align-items: center;
    font-size: 18px;
    font-weight: 900;
    border: 4px solid white;
    z-index: 20;
    box-shadow: 0 6px 12px rgba(0,0,0,0.3);
}
.badge-danger { background-color: #ef4444; color: white; top: -10px; right: -10px; animation: bounce-badge 2s infinite; }
.badge-warning { background-color: #eab308; color: #333; top: -10px; left: -10px; }

@keyframes bounce-badge {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(-8px); }
}

/* Document Buttons - Dazzling Style */
.dazzle-btn {
    position: relative;
    overflow: hidden;
    transition: all 0.3s ease;
    box-shadow: 0 4px 15px rgba(0,0,0,0.1);
    border: none;
    font-weight: 800;
    letter-spacing: 0.5px;
    text-transform: uppercase;
}
.dazzle-btn:hover {
    transform: translateY(-2px) scale(1.05);
    box-shadow: 0 8px 25px rgba(0,0,0,0.2);
}
.dazzle-btn::after {
    content: '';
    position: absolute;
    top: 0; left: -100%;
    width: 100%; height: 100%;
    background: linear-gradient(90deg, transparent, rgba(255,255,255,0.4), transparent);
    transition: 0.5s;
}
.dazzle-btn:hover::after {
    left: 100%;
}

/* Card Effects */
.glass-card-effect {
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);
    box-shadow: 0 8px 32px 0 rgba(31, 38, 135, 0.15);
}

/* New Input Styles */
.input-group-modern {
    position: relative;
    transition: all 0.3s ease;
}
.input-group-modern:focus-within {
    transform: translateY(-2px);
}
.input-modern {
    width: 100%;
    background: #f8fafc;
    border: 2px solid #e2e8f0;
    border-radius: 12px;
    padding: 12px 12px 12px 45px;
    font-size: 14px;
    font-weight: 600;
    color: #334155;
    transition: all 0.3s ease;
    outline: none;
}
.input-modern:focus {
    background: #fff;
    border-color: #3b82f6;
    box-shadow: 0 0 0 4px rgba(59, 130, 246, 0.1);
}
.input-icon {
    position: absolute;
    left: 15px;
    top: 50%;
    transform: translateY(-50%);
    color: #94a3b8;
    font-size: 16px;
    transition: all 0.3s ease;
}
.input-group-modern:focus-within .input-icon {
    color: #3b82f6;
}
.dark-theme .input-modern {
    background: #1e293b;
    border-color: #334155;
    color: #f1f5f9;
}
.dark-theme .input-modern:focus {
    background: #0f172a;
    border-color: #6366f1;
    box-shadow: 0 0 0 4px rgba(99, 102, 241, 0.2);
}
.dark-theme .input-icon {
    color: #64748b;
}
.dark-theme .input-group-modern:focus-within .input-icon {
    color: #818cf8;
}
`;

const SupervisorEmployees: React.FC = () => {
    const { isDark } = useTheme();
    const { t, dir } = useLanguage();
    const navigate = useNavigate();
    const location = useLocation();
    const { role: authRole, user: currentUser } = useAuth();
    const { departments, selectedDepartmentId, setSelectedDepartmentId } = useDepartment();
    
    console.log('AuthRole:', authRole, 'UserRole.ADMIN:', UserRole.ADMIN);
    const [users, setUsers] = useState<User[]>([]);
    const [selectedDepartmentFilter, setSelectedDepartmentFilter] = useState<string>(
        () => location.state?.departmentId || (authRole === UserRole.ADMIN ? 'all' : (selectedDepartmentId || 'all'))
    );

    useEffect(() => {
        if (location.state?.departmentId) {
            setSelectedDepartmentFilter(location.state.departmentId);
        } else if (authRole === UserRole.ADMIN) {
            // Keep user's chosen filter if admin explicitly chose, or sync with selectedDepartmentId if it was set
            if (selectedDepartmentId && selectedDepartmentFilter !== 'all') {
                setSelectedDepartmentFilter(selectedDepartmentId);
            }
        } else if (selectedDepartmentId) {
            setSelectedDepartmentFilter(selectedDepartmentId);
        }
    }, [selectedDepartmentId, location.state?.departmentId, authRole]);

    // When selectedDepartmentFilter is 'all', effectiveDepartmentId is null (shows ALL departments)
    const effectiveDepartmentId = useMemo(() => {
        if (!selectedDepartmentFilter || selectedDepartmentFilter === 'all') return null;
        return selectedDepartmentFilter;
    }, [selectedDepartmentFilter]);

    const activeDepartmentObj = useMemo(() => {
        if (!effectiveDepartmentId || effectiveDepartmentId === 'all') return null;
        return departments.find(d => d.id === effectiveDepartmentId) || null;
    }, [departments, effectiveDepartmentId]);

    const isUserInDepartment = useCallback((u: User, targetDeptId: string | null) => {
        if (!targetDeptId || targetDeptId === 'all') return true;
        return (
            u.departmentId === targetDeptId ||
            (Array.isArray(u.departments) && u.departments.includes(targetDeptId)) ||
            (targetDeptId === 'legacy_radiology' && !u.departmentId)
        );
    }, []);

    const [searchQuery, setSearchQuery] = useState('');
    const [sortBy, setSortBy] = useState<'name' | 'role' | 'category'>('name');
    const [roleFilter, setRoleFilter] = useState<'all' | 'staff' | 'supervisors'>('all');
    const [toast, setToast] = useState<{msg: string, type: 'success' | 'info' | 'error'} | null>(null);
    const [loading, setLoading] = useState(false);

    // Archive & Delete Modal State (automatically moves deleted employee to Former Employees Archive)
    const [deleteTargetUser, setDeleteTargetUser] = useState<User | null>(null);
    const [archiveBeforeDelete, setArchiveBeforeDelete] = useState(true);
    const [archiveExitDate, setArchiveExitDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [archiveExitReason, setArchiveExitReason] = useState<ExitReasonKey>('resignation');
    const [archiveFullNameEn, setArchiveFullNameEn] = useState('');
    const [archiveFullNameAr, setArchiveFullNameAr] = useState('');
    const [archiveJobTitleEn, setArchiveJobTitleEn] = useState('');
    const [archiveJobTitleAr, setArchiveJobTitleAr] = useState('');
    const [archiveInternalNote, setArchiveInternalNote] = useState('');
    const [openArchiveAfterDelete, setOpenArchiveAfterDelete] = useState(false);
    const [isArchivingAndDeleting, setIsArchivingAndDeleting] = useState(false);
    
    // View Mode Toggle
    const [viewMode, setViewMode] = useState<'table' | 'visual'>('visual'); 

    // Visual Mode State
    const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
    const [selectedCategoryTitle, setSelectedCategoryTitle] = useState('');
    const [selectedCategoryTheme, setSelectedCategoryTheme] = useState(''); // New for modal theme
    const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
    const [hiddenEmployeesVisible, setHiddenEmployeesVisible] = useState<boolean>(() => {
        return localStorage.getItem('show_hidden_employees') === 'true';
    });

    const toggleHiddenEmployees = () => {
        const nextVal = !hiddenEmployeesVisible;
        setHiddenEmployeesVisible(nextVal);
        localStorage.setItem('show_hidden_employees', String(nextVal));

    };

    const [offlineResult, setOfflineResult] = useState<any>(null);
    const [verificationCode, setVerificationCode] = useState('');

    // Document Upload State
    const [isUploading, setIsUploading] = useState(false);
    const [showScanner, setShowScanner] = useState(false);
    const [scannerCategory, setScannerCategory] = useState<'registration' | 'license' | 'general' | 'nrrc'>('general');
    
    // Link/Scan Modal State
    const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
    const [linkData, setLinkData] = useState({ name: '', url: '', category: 'registration' as 'registration' | 'license' | 'general' | 'nrrc', expiryDate: '' });
    const [tempExpiryDate, setTempExpiryDate] = useState('');
    const [isScanning, setIsScanning] = useState(false);
    const scannerRef = useRef<any>(null);
    
    // Missing State Definitions
    const [showCorsHelp, setShowCorsHelp] = useState(false);

    // Missing Helper Function
    const downloadCorsConfig = () => {
        const corsConfig = [
            {
                "origin": ["*"],
                "method": ["GET", "POST", "PUT", "DELETE", "HEAD", "OPTIONS"],
                "maxAgeSeconds": 3600
            }
        ];
        const blob = new Blob([JSON.stringify(corsConfig, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "cors.json";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    };

    const verifyOfflineCode = () => {
        try {
            const decodedData = atob(verificationCode);
            const [lat, lng, timestamp, userId] = decodedData.split('|');
            const date = new Date(parseInt(timestamp) * 1000);
            
            setOfflineResult({
                lat,
                lng,
                time: date.toLocaleString(),
                userId,
                isValid: true
            });
        } catch (e) {
            alert("الكود غير صالح أو غير مكتمل");
            setOfflineResult(null);
        }
    };

    const [isAddFormOpen, setIsAddFormOpen] = useState(false);
    const [isOfflineVerifierOpen, setIsOfflineVerifierOpen] = useState(false);
    // Modal States
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [editForm, setEditForm] = useState<Partial<User>>({});
    const [adminNewPassword, setAdminNewPassword] = useState('');
    const [editPasswordBusy, setEditPasswordBusy] = useState(false);
    const [editShowPassword, setEditShowPassword] = useState(false);
    const [isAddingUser, setIsAddingUser] = useState(false);

    // Bulk Admin Password Center State
    const [isBulkPasswordModalOpen, setIsBulkPasswordModalOpen] = useState(false);
    const [bulkPasswordDeptFilter, setBulkPasswordDeptFilter] = useState<string>('all');
    const [bulkPasswordSearch, setBulkPasswordSearch] = useState<string>('');
    const [bulkSelectedUserIds, setBulkSelectedUserIds] = useState<string[]>([]);
    const [bulkPasswordMode, setBulkPasswordMode] = useState<'reset_link' | 'direct_set'>('reset_link');
    const [bulkUnifiedPassword, setBulkUnifiedPassword] = useState<string>('');
    const [bulkShowPassword, setBulkShowPassword] = useState<boolean>(false);
    const [bulkNotifyInApp, setBulkNotifyInApp] = useState<boolean>(true);
    const [bulkProcessing, setBulkProcessing] = useState<boolean>(false);
    const [bulkStatusReport, setBulkStatusReport] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(null);

    // Bulk Email Editor State
    const [originalEditEmail, setOriginalEditEmail] = useState<string>('');
    const [isBulkEmailModalOpen, setIsBulkEmailModalOpen] = useState<boolean>(false);
    const [bulkEmailEdits, setBulkEmailEdits] = useState<Record<string, string>>({});
    const [bulkEmailDeptFilter, setBulkEmailDeptFilter] = useState<string>('all');
    const [bulkEmailSearch, setBulkEmailSearch] = useState<string>('');
    const [bulkEmailShowOnlyChanged, setBulkEmailShowOnlyChanged] = useState<boolean>(false);
    const [bulkEmailNotifyInApp, setBulkEmailNotifyInApp] = useState<boolean>(true);
    const [bulkEmailProcessing, setBulkEmailProcessing] = useState<boolean>(false);
    const [bulkEmailReport, setBulkEmailReport] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(null);

    // Email SMTP Status & Test Sender Modal
    const [isEmailTestModalOpen, setIsEmailTestModalOpen] = useState<boolean>(false);
    const [emailStatusLoading, setEmailStatusLoading] = useState<boolean>(false);
    const [emailStatusInfo, setEmailStatusInfo] = useState<EmailStatusResponse | null>(null);
    const [testEmailTarget, setTestEmailTarget] = useState<string>('');
    const [testEmailSending, setTestEmailSending] = useState<boolean>(false);
    const [testEmailResult, setTestEmailResult] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(null);

    const resolveNotificationDeptId = useCallback((targetUser?: Partial<User> | null) => {
        if (targetUser?.departmentId) return targetUser.departmentId;
        if (Array.isArray(targetUser?.departments) && targetUser.departments.length > 0) {
            return targetUser.departments[0];
        }
        return effectiveDepartmentId || departments[0]?.id || 'legacy_radiology';
    }, [effectiveDepartmentId, departments]);

    const writePasswordNotification = useCallback(async (
        targetUser: Partial<User>,
        title: string,
        message: string
    ) => {
        if (!targetUser.id) return;
        const senderName = localStorage.getItem('username') || 'Admin';
        await addDoc(collection(mainDb, 'notifications'), {
            userId: targetUser.id,
            departmentId: resolveNotificationDeptId(targetUser),
            title,
            message,
            type: 'warning',
            readBy: [],
            link: '/profile',
            createdBy: senderName,
            createdAt: serverTimestamp(),
        });
    }, [resolveNotificationDeptId]);

    const callAdminSetPasswordsApi = useCallback(async (updates: Array<{ uid: string; newPassword: string }>) => {
        const current = auth.currentUser;
        if (!current) {
            throw new Error('يجب تسجيل الدخول بحساب الأدمن أولاً.');
        }
        const idToken = await current.getIdToken();
        const resp = await fetch('/api/admin/set-passwords', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ updates }),
        });
        const data = await resp.json().catch(() => ({}));
        return { status: resp.status, ok: resp.ok && Boolean(data?.ok), data };
    }, []);

    const callAdminUpdateEmailsApi = useCallback(async (updates: Array<{ uid: string; newEmail: string }>) => {
        const current = auth.currentUser;
        if (!current) {
            throw new Error('يجب تسجيل الدخول بحساب الأدمن أولاً.');
        }
        const idToken = await current.getIdToken();
        const resp = await fetch('/api/admin/update-emails', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ updates }),
        });
        const data = await resp.json().catch(() => ({}));
        return { status: resp.status, ok: resp.ok && Boolean(data?.ok), data };
    }, []);
    
    // Add User Form State
    const [newUserName, setNewUserName] = useState('');
    const [newUserEmail, setNewUserEmail] = useState('');
    const [newUserPassword, setNewUserPassword] = useState('');
    const [newUserRole, setNewUserRole] = useState('user');
    const [newUserDepartment, setNewUserDepartment] = useState('');
    const [newUserSupervisor, setNewUserSupervisor] = useState('');
    const [newUserManager, setNewUserManager] = useState('');
    const [newUserPhone, setNewUserPhone] = useState('');
    const [newUserEmployeeNumber, setNewUserEmployeeNumber] = useState('');
    const [newUserCategory, setNewUserCategory] = useState('technician');
    const [newUserPermissions, setNewUserPermissions] = useState<string[]>([]);
    const [newUserGender, setNewUserGender] = useState<'male'|'female'>('male');
    const [newUserHireDate, setNewUserHireDate] = useState('');
    const [newUserHidden, setNewUserHidden] = useState(false);
    const [newUserIndividual, setNewUserIndividual] = useState(false);
    
    // Live Check Result State
    const [checkResult, setCheckResult] = useState<LocationCheckRequest | null>(null);
    const [showMapModal, setShowMapModal] = useState(false);

    const currentAdminName = localStorage.getItem('username') || 'Admin';
    const currentAdminId = auth.currentUser?.uid;

    const [mainUsers, setMainUsers] = useState<User[]>([]);
    const [certData, setCertData] = useState<Record<string, any>>({});

    // Fetch Main Users (Real-time)
    useEffect(() => {
        setLoading(true);
        const q = collection(mainDb, 'users');
            
        const unsubscribe = onSnapshot(
            q, 
            (snapshot) => {
                const usersList = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as User));
                setMainUsers(usersList);
                setLoading(false);
            },
            (error) => {
                console.error("Error fetching main users:", error);
                setToast({ msg: "Connection Issue: Running in offline mode", type: 'info' });
                setLoading(false);
            }
        );
        return () => unsubscribe();
    }, []);

    // Fetch Cert Records (Real-time)
    useEffect(() => {
        const unsubscribe = onSnapshot(
            collection(certDb, 'employee_records'), 
            (snapshot) => {
                const data: Record<string, any> = {};
                snapshot.forEach(d => { data[d.id] = d.data(); });
                setCertData(data);
            },
            (error) => {
                console.error("Error fetching cert records:", error);
                // Do not block UI if cert DB fails
            }
        );
        return () => unsubscribe();
    }, []);

    // Merge Data
    useEffect(() => {
        if (mainUsers.length > 0) {
            const merged = mainUsers.map(u => ({ 
                ...u, 
                ...(certData[u.id] || {}) 
            }));
            setUsers(merged);
        }
    }, [mainUsers, certData]);
        
    useEffect(() => {
        if (currentAdminId && auth.currentUser) {
            const qChecks = query(
                collection(mainDb, 'location_checks'), 
                where('supervisorId', '==', currentAdminId),
                where('status', '==', 'completed')
            );
            
            const unsubscribe = onSnapshot(qChecks, (snapshot) => {
                snapshot.docChanges().forEach(change => {
                    if (change.type === 'added' || change.type === 'modified') {
                        const data = change.doc.data() as LocationCheckRequest;
                        const completedTime = data.completedAt?.toDate().getTime();
                        const now = Date.now();
                        
                        if (completedTime && now - completedTime < 60000) {
                            setToast({ msg: `Check Completed for User!`, type: 'success' });
                            setCheckResult(data);
                            setShowMapModal(true);
                            setTimeout(() => {
                                setShowMapModal(false);
                                setCheckResult(null);
                            }, 60000); 
                        }
                    }
                });
            }, (err) => {
                console.warn('Location checks listener error:', err);
            });
            return () => unsubscribe();
        }
    }, [currentAdminId]);

    // Handle Scanner
    useEffect(() => {
        let scanner: any = null;

        if (isScanning && isLinkModalOpen) {
            // Wait for modal to render div
            const timer = setTimeout(() => {
                try {
                    // Ensure element exists and isn't already populated
                    const readerElem = document.getElementById("reader");
                    if (readerElem && !readerElem.innerHTML) {
                        scanner = new Html5QrcodeScanner("reader", { fps: 10, qrbox: 250 }, false);
                        scannerRef.current = scanner;
                        
                        scanner.render(
                            (decodedText: string) => {
                                setLinkData(prev => ({ ...prev, url: decodedText }));
                                setToast({ msg: "تم مسح الكود بنجاح!", type: 'success' });
                                
                                // Proper cleanup sequence
                                scanner.clear().then(() => {
                                    setIsScanning(false);
                                }).catch((err: any) => {
                                    console.error("Failed to clear", err);
                                    setIsScanning(false);
                                });
                            },
                            (error: any) => {
                                // Scanning...
                            }
                        );
                    }
                } catch (e) {
                    console.error("Scanner Error", e);
                    setToast({ msg: "خطأ في تشغيل الكاميرا", type: 'error' });
                }
            }, 300);
            return () => clearTimeout(timer);
        } else {
            // Cleanup if modal closes or scanning stops
            if (scannerRef.current) {
                scannerRef.current.clear().catch((e: any) => console.error(e));
                scannerRef.current = null;
            }
        }
    }, [isScanning, isLinkModalOpen]);

    const handleAddUser = async () => {
        const email = newUserEmail.trim();
        const password = newUserPassword.trim();

        if (!email || !password) return setToast({ msg: 'Email & Password required', type: 'error' });
        
        if (newUserRole === 'admin' && authRole?.toLowerCase() !== UserRole.ADMIN.toLowerCase()) {
            return setToast({ msg: 'Only Admins can create Admins', type: 'error' });
        }
        
        setIsAddingUser(true);
        const appName = `SecondaryApp-${Date.now()}`;
        let secondaryApp: any;
        
        try {
            secondaryApp = initializeApp(mainConfig, appName);
            const secondaryAuth = getAuth(secondaryApp);
            const userCredential = await createUserWithEmailAndPassword(secondaryAuth, email, password);
            const newUserId = userCredential.user.uid;
            
            const defaultUserPerms = ALL_PERMISSIONS.filter(p => !p.key.startsWith('sup_') && p.key !== 'custody_distribution' && p.key !== 'inventory_incoming' && p.key !== 'safety_forms').map(p => p.key);
            const defaultSupPerms = ALL_PERMISSIONS.map(p => p.key);
            const assignedPermissions = ['supervisor', 'manager', 'admin'].includes(newUserRole) ? defaultSupPerms : defaultUserPerms;

            await setDoc(doc(mainDb, 'users', newUserId), {
                uid: newUserId,
                email: email,
                name: newUserName.trim(),
                role: newUserRole,
                departmentId: newUserDepartment || null,
                supervisorId: newUserSupervisor || null,
                managerId: newUserManager || null,
                phone: newUserPhone.trim(),
                employeeNumber: newUserEmployeeNumber.trim(),
                permissions: assignedPermissions,
                jobCategory: newUserCategory || 'technician',
                gender: newUserGender || 'male',
                hireDate: newUserHireDate || '',
                isHidden: newUserHidden || false,
                isIndividualAccount: newUserIndividual || (newUserRole === 'cath_lab'),
                excludeFromCount: newUserIndividual || (newUserRole === 'cath_lab'),
                createdAt: Timestamp.now()
            });

            // Initialize Cert Record
            await setDoc(doc(certDb, 'employee_records', newUserId), {
                userId: newUserId,
                documents: [],
                createdAt: Timestamp.now()
            });
            
            setToast({ msg: 'User Added Successfully!', type: 'success' });
            setNewUserName(''); setNewUserEmail(''); setNewUserPassword(''); setNewUserPhone(''); setNewUserEmployeeNumber(''); setNewUserIndividual(false);
            
            await signOut(secondaryAuth);
            await deleteApp(secondaryApp);
        } catch (e: any) {
            console.error("Add User Error:", e);
            let errMsg = e.message;
            if (e.code === 'auth/email-already-in-use') errMsg = 'Email already exists';
            if (e.code === 'auth/weak-password') errMsg = 'Password too weak';
            if (e.code === 'auth/invalid-email') errMsg = 'Invalid email address';
            setToast({ msg: 'Error: ' + errMsg, type: 'error' });
            
            if (secondaryApp) { 
                try { await deleteApp(secondaryApp); } catch(err) { console.error("Error deleting app", err); } 
            }
        } finally {
            setIsAddingUser(false);
        }
    };

    
    const handleUpdateUser = async () => {
        if (!editForm.id) return;
        
        if (editForm.role === 'admin' && authRole?.toLowerCase() !== UserRole.ADMIN.toLowerCase()) {
            return setToast({ msg: 'Only Admins can set Admins', type: 'error' });
        }

        const cleanNewEmail = (editForm.email || '').trim().toLowerCase();
        const cleanOldEmail = (originalEditEmail || '').trim().toLowerCase();
        const emailChanged = Boolean(cleanNewEmail) && cleanNewEmail !== cleanOldEmail;

        if (emailChanged) {
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(cleanNewEmail)) {
                return setToast({ msg: 'صيغة البريد الإلكتروني غير صالحة.', type: 'error' });
            }
        }
        
        try {
            const isInd = editForm.isIndividualAccount || (editForm.role === 'cath_lab') || false;
            let authEmailSynced = false;
            let authSyncWarning = '';

            if (emailChanged && authRole?.toLowerCase() === UserRole.ADMIN.toLowerCase()) {
                try {
                    const authRes = await callAdminUpdateEmailsApi([{ uid: editForm.id, newEmail: cleanNewEmail }]);
                    const itemResult = authRes.data?.results?.[0];
                    if (authRes.ok && itemResult?.ok) {
                        authEmailSynced = true;
                    } else if (authRes.data?.code === 'SERVICE_ACCOUNT_MISSING') {
                        authSyncWarning = 'تم تحديث الإيميل في قاعدة البيانات (Firestore). لمزامنة الدخول نفسه بالبريد الجديد يلزم إضافة مفتاح الخدمة على الخادم.';
                    } else if (itemResult?.error || authRes.data?.error) {
                        return setToast({
                            msg: 'تعذر تحديث الإيميل في نظام الدخول: ' + (itemResult?.error || authRes.data?.error),
                            type: 'error',
                        });
                    }
                } catch {
                    authSyncWarning = 'تم تحديث الإيميل في قاعدة البيانات فقط.';
                }
            }

            // 1. Update Main DB (Profile)
            await updateDoc(doc(mainDb, 'users', editForm.id), {
                name: editForm.name || '',
                email: cleanNewEmail || '', 
                role: editForm.role || 'user',
                departmentId: editForm.departmentId || null,
                supervisorId: editForm.supervisorId || null,
                managerId: editForm.managerId || null,
                phone: editForm.phone || '', 
                employeeNumber: editForm.employeeNumber?.trim() || '',
                permissions: editForm.permissions || [],
                jobCategory: editForm.jobCategory || 'technician',
                nationality: editForm.nationality || '',
                gender: editForm.gender || 'male',
                hireDate: editForm.hireDate || '',
                isHidden: editForm.isHidden || false,
                isIndividualAccount: isInd,
                excludeFromCount: isInd
            });

            // 2. Update Cert DB (Certificates)
            await setDoc(doc(certDb, 'employee_records', editForm.id), {
                licenseExpiry: editForm.licenseExpiry || null,
                registrationExpiry: editForm.registrationExpiry || null,
                nrrcExpiry: editForm.nrrcExpiry || null
            }, { merge: true });

            // Update local state
            setUsers(prev => prev.map(u => u.id === editForm.id ? { ...u, ...editForm, email: cleanNewEmail || u.email, isIndividualAccount: isInd, excludeFromCount: isInd } : u));

            if (authEmailSynced) {
                setToast({ msg: 'تم تحديث بيانات الموظف ومزامنة البريد الإلكتروني في قاعدة البيانات ونظام الدخول بنجاح.', type: 'success' });
            } else if (authSyncWarning) {
                setToast({ msg: authSyncWarning, type: 'info' });
            } else {
                setToast({ msg: 'تم تحديث بيانات الموظف بنجاح', type: 'success' });
            }
            setIsEditModalOpen(false);
        } catch (e: any) {
            console.error(e);
            setToast({ msg: 'Error updating: ' + e.message, type: 'error' });
        }
    };
    

    // --- Updated File Upload Logic using Firebase Storage ---
    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, category: 'registration' | 'license' | 'general' | 'nrrc' = 'general') => {
        const file = e.target.files?.[0];
        if (!file || !editForm.id) return;

        if (file.type !== 'application/pdf') {
            setToast({ msg: 'يرجى رفع ملف PDF فقط', type: 'error' });
            return;
        }

        setIsUploading(true);
        try {
            // Upload to Firebase Storage
            // Use the user's ID as a folder structure
            const folderPath = `user_documents/${editForm.id}`;
            const downloadUrl = await uploadFile(file, folderPath);

            if (!downloadUrl) {
                // If uploadFile returns null, it handled the error/alert already
                setIsUploading(false);
                return;
            }

            const newDoc: UserDocument = {
                name: file.name,
                url: downloadUrl,
                type: 'pdf',
                category: category,
                uploadedAt: new Date().toISOString(),
                expiryDate: tempExpiryDate || undefined
            };

            const currentDocs = editForm.documents || [];
            let updatedDocs;
            if (category === 'registration' || category === 'license' || category === 'nrrc') {
                updatedDocs = [...currentDocs.filter(d => d.category !== category), newDoc];
            } else {
                updatedDocs = [...currentDocs, newDoc];
            }

            // Save the link in Cert DB
            const updatePayload: any = {
                documents: updatedDocs
            };
            
            // Also update the main expiry field if provided
            if (tempExpiryDate) {
                if (category === 'registration') updatePayload.registrationExpiry = tempExpiryDate;
                if (category === 'license') updatePayload.licenseExpiry = tempExpiryDate;
                if (category === 'nrrc') updatePayload.nrrcExpiry = tempExpiryDate;
            }

            await setDoc(doc(certDb, 'employee_records', editForm.id), updatePayload, { merge: true });

            // Update local state
            setEditForm(prev => ({
                ...prev,
                documents: updatedDocs,
                ...(tempExpiryDate ? {
                    ...(category === 'registration' ? { registrationExpiry: tempExpiryDate } : {}),
                    ...(category === 'license' ? { licenseExpiry: tempExpiryDate } : {}),
                    ...(category === 'nrrc' ? { nrrcExpiry: tempExpiryDate } : {}),
                } : {})
            }));

            setToast({ msg: 'تم رفع الملف بنجاح', type: 'success' });
            setTempExpiryDate('');
        } catch (error: any) {
            console.error("Upload error:", error);
            if (error.message === 'CORS_ERROR') {
                setShowCorsHelp(true);
            } else {
                setToast({ msg: 'فشل رفع الملف: ' + error.message, type: 'error' });
            }
        } finally {
            setIsUploading(false);
        }
    };

    const handleScannerSave = async (file: File) => {
        if (!editForm.id) return;
        setIsUploading(true);
        setShowScanner(false);
        try {
            const folderPath = `user_documents/${editForm.id}`;
            const downloadUrl = await uploadFile(file, folderPath);

            if (!downloadUrl) {
                setIsUploading(false);
                return;
            }

            const newDoc: UserDocument = {
                name: file.name,
                url: downloadUrl,
                type: 'pdf',
                category: scannerCategory,
                uploadedAt: new Date().toISOString(),
                expiryDate: tempExpiryDate || undefined
            };

            const currentDocs = editForm.documents || [];
            let updatedDocs;
            if (scannerCategory === 'registration' || scannerCategory === 'license' || scannerCategory === 'nrrc') {
                updatedDocs = [...currentDocs.filter(d => d.category !== scannerCategory), newDoc];
            } else {
                updatedDocs = [...currentDocs, newDoc];
            }

            const updatePayload: any = {
                documents: updatedDocs
            };

            if (tempExpiryDate) {
                if (scannerCategory === 'registration') updatePayload.registrationExpiry = tempExpiryDate;
                if (scannerCategory === 'license') updatePayload.licenseExpiry = tempExpiryDate;
                if (scannerCategory === 'nrrc') updatePayload.nrrcExpiry = tempExpiryDate;
            }

            await setDoc(doc(certDb, 'employee_records', editForm.id), updatePayload, { merge: true });

            setEditForm(prev => ({
                ...prev,
                documents: updatedDocs,
                ...(tempExpiryDate ? {
                    ...(scannerCategory === 'registration' ? { registrationExpiry: tempExpiryDate } : {}),
                    ...(scannerCategory === 'license' ? { licenseExpiry: tempExpiryDate } : {}),
                    ...(scannerCategory === 'nrrc' ? { nrrcExpiry: tempExpiryDate } : {}),
                } : {})
            }));

            setToast({ msg: 'تم رفع الملف بنجاح', type: 'success' });
            setTempExpiryDate('');
        } catch (error: any) {
            console.error("Upload error:", error);
            if (error.message === 'CORS_ERROR') {
                setShowCorsHelp(true);
            } else {
                setToast({ msg: 'فشل رفع الملف: ' + error.message, type: 'error' });
            }
        } finally {
            setIsUploading(false);
        }
    };

    // --- New Handler: Add Link / QR ---
    const handleAddLink = async () => {
        if (!editForm.id || !linkData.name || !linkData.url) {
            setToast({ msg: "Please fill all fields", type: 'error' });
            return;
        }

        try {
            const newDoc: UserDocument = {
                name: linkData.name,
                url: linkData.url,
                type: 'link', // Mark as link
                category: linkData.category,
                expiryDate: linkData.expiryDate || undefined, // Save expiry date if exists
                uploadedAt: new Date().toISOString()
            };

            const currentDocs = editForm.documents || [];
            let updatedDocs;
            if (linkData.category === 'registration' || linkData.category === 'license' || linkData.category === 'nrrc') {
                updatedDocs = [...currentDocs.filter(d => d.category !== linkData.category), newDoc];
            } else {
                updatedDocs = [...currentDocs, newDoc];
            }

            // Save the link in Cert DB
            const updatePayload: any = {
                documents: updatedDocs
            };

            // Also update the main expiry field if provided
            if (linkData.expiryDate) {
                if (linkData.category === 'registration') updatePayload.registrationExpiry = linkData.expiryDate;
                if (linkData.category === 'license') updatePayload.licenseExpiry = linkData.expiryDate;
                if (linkData.category === 'nrrc') updatePayload.nrrcExpiry = linkData.expiryDate;
            }

            await setDoc(doc(certDb, 'employee_records', editForm.id), updatePayload, { merge: true });

            setEditForm(prev => ({
                ...prev,
                documents: updatedDocs,
                ...(linkData.expiryDate ? {
                    ...(linkData.category === 'registration' ? { registrationExpiry: linkData.expiryDate } : {}),
                    ...(linkData.category === 'license' ? { licenseExpiry: linkData.expiryDate } : {}),
                    ...(linkData.category === 'nrrc' ? { nrrcExpiry: linkData.expiryDate } : {}),
                } : {})
            }));

            setToast({ msg: 'تم إضافة الرابط بنجاح', type: 'success' });
            setIsLinkModalOpen(false);
            setLinkData({ name: '', url: '', category: 'registration', expiryDate: '' });
            if (scannerRef.current) scannerRef.current.clear();
            setIsScanning(false);

        } catch (e: any) {
            setToast({ msg: 'Error saving link', type: 'error' });
        }
    };

    const handleDeleteDocument = async (docItem: UserDocument) => {
        if (!editForm.id || !confirm('هل أنت متأكد من حذف هذا الملف؟')) return;
        try {
            // Remove the link from Cert DB
            await updateDoc(doc(certDb, 'employee_records', editForm.id), {
                documents: arrayRemove(docItem)
            });

            setEditForm(prev => ({
                ...prev,
                documents: (prev.documents || []).filter(d => d.url !== docItem.url)
            }));
            
            setToast({ msg: 'تم حذف الملف', type: 'success' });
        } catch (error) {
            setToast({ msg: 'فشل الحذف', type: 'error' });
        }
    };

    const togglePermission = (key: string) => {
        if (authRole !== UserRole.ADMIN) return;
        const currentPerms = editForm.permissions || [];
        if (currentPerms.includes(key)) {
            setEditForm({ ...editForm, permissions: currentPerms.filter(p => p !== key) });
        } else {
            setEditForm({ ...editForm, permissions: [...currentPerms, key] });
        }
    };

    const handleDeleteUser = (user: User) => {
        const titles = mapJobCategoryToTitles(user.jobCategory, user.role);
        const rawName = String(user.name || '').trim();
        const nameIsAr = isArabicText(rawName);
        setDeleteTargetUser(user);
        setArchiveBeforeDelete(true);
        setArchiveExitDate(new Date().toISOString().slice(0, 10));
        setArchiveExitReason('resignation');
        setArchiveFullNameEn(nameIsAr ? '' : rawName);
        setArchiveFullNameAr(nameIsAr ? rawName : '');
        setArchiveJobTitleEn(titles.en);
        setArchiveJobTitleAr(titles.ar);
        setArchiveInternalNote('');
        setOpenArchiveAfterDelete(false);
    };

    const handleConfirmDeleteUser = async () => {
        if (!deleteTargetUser) return;
        const target = deleteTargetUser;
        setIsArchivingAndDeleting(true);
        setLoading(true);
        let archivedToCloud = false;
        let archivedLocally = false;

        try {
            // 1. Archive standalone snapshot FIRST before wiping live department records
            if (archiveBeforeDelete) {
                const deptName = departments.find(d => d.id === target.departmentId)?.name || '';
                const archiveRecord = buildAlumniRecordFromUser(target, {
                    fullNameEn: archiveFullNameEn,
                    fullNameAr: archiveFullNameAr,
                    jobTitleEn: archiveJobTitleEn,
                    jobTitleAr: archiveJobTitleAr,
                    departmentName: deptName,
                    exitDate: archiveExitDate || new Date().toISOString().slice(0, 10),
                    exitReason: archiveExitReason,
                    internalNote: archiveInternalNote,
                    archivedByName: currentUser?.displayName || currentUser?.email || 'Supervisor',
                });

                try {
                    const { id: _omitId, ...dbPayload } = archiveRecord;
                    await setDoc(doc(mainDb, ALUMNI_COLLECTION_NAME, archiveRecord.id), dbPayload);
                    archivedToCloud = true;
                } catch {
                    // Fallback so the archived employee always appears immediately in the Archive page
                    addPendingLocalAlumni(archiveRecord);
                    archivedLocally = true;
                }
                saveLocalAlumniRecord(archiveRecord);
            }

            // 2. Delete operational records from active department
            const batch = writeBatch(mainDb);
            const deleteByQuery = async (col: string, field: string) => {
                const q = query(collection(mainDb, col), where(field, '==', target.id));
                const snap = await getDocs(q);
                snap.docs.forEach(d => batch.delete(d.ref));
            };

            await Promise.all([
                deleteByQuery('schedules', 'userId'),
                deleteByQuery('attendance_logs', 'userId'),
                deleteByQuery('leaveRequests', 'from'),
                deleteByQuery('swapRequests', 'from'),
                deleteByQuery('swapRequests', 'to'),
                deleteByQuery('actions', 'employeeId'),
                deleteByQuery('attendance_overrides', 'userId'),
            ]);

            batch.delete(doc(mainDb, 'users', target.id));
            await batch.commit();

            // Delete from Cert DB (ignore if record does not exist)
            try {
                await deleteDoc(doc(certDb, 'employee_records', target.id));
            } catch {}

            setDeleteTargetUser(null);
            setIsEditModalOpen(false);

            if (archiveBeforeDelete) {
                if (archivedToCloud) {
                    setToast({ msg: `تم نقل (${target.name}) مباشرة إلى أرشيف الموظفين السابقين وحذفه من القسم بنجاح.`, type: 'success' });
                } else if (archivedLocally) {
                    setToast({ msg: `تم نقل (${target.name}) إلى الأرشيف المحلي وحذفه من القسم. يمكنك طباعة خطاباته من صفحة الأرشيف.`, type: 'info' });
                }
                if (openArchiveAfterDelete) {
                    navigate('/supervisor/former-employees');
                }
            } else {
                setToast({ msg: `تم حذف (${target.name}) نهائياً من القسم دون أرشفة.`, type: 'info' });
            }
        } catch (e: any) {
            setToast({ msg: 'Error: ' + e.message, type: 'error' });
        } finally {
            setIsArchivingAndDeleting(false);
            setLoading(false);
        }
    };

    const handleResetBiometric = async (user: User) => {
        if (!confirm(`هل أنت متأكد من فك ارتباط الجهاز للموظف ${user.name}؟ سيتمكن من تسجيل الدخول من جهاز جديد.`)) return;
        try {
            await updateDoc(doc(mainDb, 'users', user.id), {
                biometricId: null,
                biometricRegisteredAt: null,
                biometricPublicKey: null,
                biometricSignCount: null,
                biometricTransports: null,
                biometricDeviceFingerprint: null,
                biometricHardwareSignature: null,
                biometricMeta: null,
            });
            setToast({ msg: 'تم فك ارتباط الجهاز بنجاح', type: 'success' });
        } catch (e) { setToast({ msg: 'Error', type: 'error' }); }
    };

    const handleResetAllDevices = async () => {
        if (!confirm("⚠️ تحذير هام: هذا الإجراء سيقوم بفك ارتباط جميع الموظفين بأجهزتهم الحالية. سيحتاج الجميع لإعادة التسجيل عند الدخول القادم. هل أنت متأكد؟")) return;
        
        setLoading(true);
        try {
            const snap = await getDocs(collection(mainDb, 'users'));
            const docs = snap.docs;
            const batchSize = 450;
            let count = 0;

            for (let i = 0; i < docs.length; i += batchSize) {
                const chunk = docs.slice(i, i + batchSize);
                const batch = writeBatch(mainDb);
                
                chunk.forEach(doc => {
                    batch.update(doc.ref, { 
                        biometricId: null, 
                        biometricRegisteredAt: null,
                        biometricPublicKey: null,
                        biometricSignCount: null,
                        biometricTransports: null,
                        biometricDeviceFingerprint: null,
                        biometricHardwareSignature: null,
                        biometricMeta: null,
                    });
                    count++;
                });
                
                await batch.commit();
            }
            
            if (count > 0) {
                setToast({ msg: `تم تصفير الأجهزة لـ ${count} موظف بنجاح`, type: 'success' });
            } else {
                setToast({ msg: 'لا يوجد موظفين لتحديثهم', type: 'info' });
            }
        } catch(e: any) {
            console.error(e);
            setToast({ msg: 'حدث خطأ: ' + e.message, type: 'error' });
        } finally {
            setLoading(false);
        }
    };

    const handleUnlockAttendance = async (user: User, bypassBiometric = false) => {
        try {
            // Set validity to only 45 seconds from NOW (30 seconds for user + buffer)
            const validityDuration = 45 * 1000; 
            const expiryDate = new Date(Date.now() + validityDuration);

            await addDoc(collection(mainDb, 'attendance_overrides'), {
                userId: user.id,
                userName: user.name,
                grantedBy: currentAdminName,
                grantedAt: serverTimestamp(), // Use server timestamp for creation
                validUntil: Timestamp.fromDate(expiryDate), 
                type: 'single_use', // Mark as single use
                bypassBiometric
            });
            setToast({
                msg: bypassBiometric
                    ? '🔓 Emergency Access Granted: 30s (Location + Biometric Bypass)'
                    : '🔓 Access Granted: 30s Window (Location/Time Only - Biometric Still Required)',
                type: 'success'
            });
        } catch(e) { setToast({ msg: 'Error', type: 'error' }); }
    };

    const handleSendLiveCheck = async (user: User) => {
        try {
            await addDoc(collection(mainDb, 'location_checks'), {
                targetUserId: user.id,
                supervisorId: currentAdminId,
                status: 'pending',
                createdAt: serverTimestamp(),
                requestedAtStr: new Date().toISOString() 
            });
            
            setToast({ msg: 'تم إرسال الطلب بنجاح', type: 'success' });
        } catch (e) {
            setToast({ msg: 'فشل في الإرسال', type: 'error' });
        }
    };

    const handleDiagnoseUser = async (user: User) => {
      setLoading(true);
      try {
          let snap;
          try {
              const qLogs = query(collection(mainDb, 'attendance_logs'), where('userId', '==', user.id), orderBy('timestamp', 'desc'), limit(5));
              snap = await getDocs(qLogs);
          } catch (error: any) {
              const qFallback = query(collection(mainDb, 'attendance_logs'), where('userId', '==', user.id));
              const fullSnap = await getDocs(qFallback);
              const sortedDocs = fullSnap.docs.sort((a, b) => (b.data().timestamp?.seconds || 0) - (a.data().timestamp?.seconds || 0)).slice(0, 5);
              snap = { empty: sortedDocs.length === 0, docs: sortedDocs, size: sortedDocs.length };
          }
          
          const cryptoStatus = user.biometricPublicKey
              ? `V2 Encrypted ✅ (Counter: ${user.biometricSignCount ?? 0}${user.biometricMeta?.backedUp ? ', Synced Passkey' : ''})`
              : (user.biometricId ? 'Legacy (Reset Required ⚠️)' : 'NO ❌');
          let msg = `🔍 Report for: ${user.name}\n🆔 UID: ${user.id}\n📱 Biometric: ${cryptoStatus}\n----------------\n`;
          if (snap.empty) {
              msg += `⚠️ NO LOGS FOUND.\n`;
          } else {
              const lastLog = snap.docs[0].data();
              const lastLogTime = lastLog.timestamp?.toDate ? lastLog.timestamp.toDate() : new Date();
              msg += `✅ Last Punch: ${lastLogTime.toLocaleString()}\n📍 Loc: ${lastLog.distanceKm ? (lastLog.distanceKm * 1000).toFixed(0) + 'm' : 'N/A'}\n`;
          }
          alert(msg);
      } catch (e: any) {
          setToast({ msg: 'Error: ' + e.message, type: 'error' });
      } finally {
          setLoading(false);
      }
    };

    const filteredUsers = useMemo(() => {
        const q = searchQuery.toLowerCase().trim();
        return users.filter(u => {
            const roleS = String(u.role || '').toLowerCase();
            const catS = String(u.jobCategory || '').toLowerCase();
            const isManagementUser = roleS === 'supervisor' || roleS === 'manager' || roleS === 'admin' || catS === 'supervisor' || (u as any).isSupervisor || (u as any).isAdmin || (u as any).isManager;

            if (roleFilter === 'supervisors') {
                if (!isManagementUser) return false;
            } else if (roleFilter === 'staff') {
                if (isManagementUser) return false;
                if (!isOperationalStaff(u, departments, hiddenEmployeesVisible)) return false;
            } else {
                // 'all': Show both operational staff and management (respecting hidden toggle)
                if (!isManagementUser && !isOperationalStaff(u, departments, hiddenEmployeesVisible)) return false;
            }

            // Supervisor/Manager Isolation: Can only see users in their department or users assigned to them
            if (authRole === UserRole.SUPERVISOR) {
                const isSelf = u.id === currentUser?.uid || u.uid === currentUser?.uid;
                if (!isSelf && u.departmentId !== selectedDepartmentId && u.supervisorId !== currentUser?.uid) {
                    return false;
                }
            } else if (authRole === UserRole.MANAGER) {
                const isSelf = u.id === currentUser?.uid || u.uid === currentUser?.uid;
                if (!isSelf && u.departmentId !== selectedDepartmentId && u.managerId !== currentUser?.uid) {
                    return false;
                }
            }

            // Department Filter Logic:
            // If admin is actively searching by text, search across all departments so they never lose an account!
            if (!q && !isUserInDepartment(u, effectiveDepartmentId)) return false;

            if (!q) return true;

            const nameMatch = u.name && u.name.toLowerCase().includes(q);
            const emailMatch = u.email && u.email.toLowerCase().includes(q);
            const empNumMatch = u.employeeNumber && u.employeeNumber.toLowerCase().includes(q);
            const roleMatch = (u.role && u.role.toLowerCase().includes(q)) ||
                              (q === 'مشرف' && isManagementUser) ||
                              (q === 'ادمن' && roleS === 'admin') ||
                              (q.includes('super') && isManagementUser);
            const deptName = departments.find(d => d.id === u.departmentId)?.name || '';
            const deptMatch = deptName.toLowerCase().includes(q);

            return nameMatch || emailMatch || empNumMatch || roleMatch || deptMatch;
        }).sort((a, b) => {
            if (sortBy === 'role') {
                return (a.role || '').localeCompare(b.role || '');
            } else if (sortBy === 'category') {
                return (a.jobCategory || '').localeCompare(b.jobCategory || '');
            } else {
                return (a.name || '').localeCompare(b.name || '');
            }
        });
    }, [users, roleFilter, hiddenEmployeesVisible, departments, authRole, currentUser?.uid, selectedDepartmentId, effectiveDepartmentId, isUserInDepartment, searchQuery, sortBy]);

    const openEditModal = (user: User) => {
        const perms = user.permissions && user.permissions.length > 0 
            ? user.permissions 
            : ALL_PERMISSIONS.map(p => p.key);

        setOriginalEditEmail(user.email || '');
        setEditForm({ 
            ...user, 
            employeeNumber: user.employeeNumber || '',
            permissions: perms, 
            jobCategory: user.jobCategory || 'technician', 
            gender: user.gender || 'male', 
            hireDate: user.hireDate || '', 
            nationality: user.nationality || '', 
            isHidden: user.isHidden || false,
            isIndividualAccount: user.isIndividualAccount || user.excludeFromCount || (user.role === 'cath_lab') || false
        });
        setIsEditModalOpen(true);
    };

    // --- VISUAL VIEW HELPER FUNCTIONS ---
    const getWarningCounts = (categoryUsers: User[], categoryId: string) => {
        const today = new Date();
        today.setHours(0,0,0,0);
        const THRESHOLD = 30; // days
        let counts = { expired: 0, nearExpiry: 0 };

        categoryUsers.forEach(u => {
            const expiryKeys = ['licenseExpiry', 'registrationExpiry'];
            if(categoryId === 'rso') expiryKeys.push('nrrcExpiry'); // RSO specific

            expiryKeys.forEach(key => {
                const dateStr = (u as any)[key];
                if (dateStr) {
                    const expDate = new Date(dateStr);
                    const diff = (expDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24);
                    if (diff < 0) counts.expired++;
                    else if (diff <= THRESHOLD) counts.nearExpiry++;
                }
            });
            
            // Check Documents Expiry
            if (u.documents) {
                u.documents.forEach(doc => {
                    if (doc.expiryDate) {
                        const expDate = new Date(doc.expiryDate);
                        const diff = (expDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24);
                        if (diff < 0) counts.expired++;
                        else if (diff <= THRESHOLD) counts.nearExpiry++;
                    }
                });
            }
        });
        return counts;
    };

    const openCategoryList = (catId: string) => {
        const categoryData = JOB_CATEGORIES.find(c => c.id === catId);
        
        setSelectedCategoryId(catId);
        setSelectedCategoryTitle(categoryData?.title || '');
        setSelectedCategoryTheme(categoryData?.cardTheme || 'from-gray-50 to-gray-100 border-gray-200'); // Set theme
        // We use the CSS class name instead of gradient
        setIsCategoryModalOpen(true);
    };

    const getExpiryStatusBadge = (user: User, key: string, label: string) => {
        const dateStr = (user as any)[key];
        if (!dateStr) return (
             <span className="text-[10px] text-slate-300 font-medium bg-slate-50 px-2 py-0.5 rounded border border-slate-100 flex items-center gap-1 opacity-60">
                 <i className="fas fa-minus-circle"></i> {label} N/A
             </span>
        );
        
        const today = new Date(); today.setHours(0,0,0,0);
        const expDate = new Date(dateStr);
        const diff = (expDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24);
        
        if (diff < 0) return (
            <span className="text-[10px] text-white font-bold bg-red-500 px-2 py-0.5 rounded shadow-sm animate-pulse flex items-center gap-1">
                <i className="fas fa-exclamation-triangle"></i> {label} Exp.
            </span>
        );
        
        if (diff <= 30) return (
            <span className="text-[10px] text-yellow-800 font-bold bg-yellow-300 px-2 py-0.5 rounded shadow-sm flex items-center gap-1">
                <i className="fas fa-clock"></i> {label} {diff.toFixed(0)}d
            </span>
        );

        return (
            <span className="text-[10px] text-emerald-700 font-bold bg-emerald-100 px-2 py-0.5 rounded border border-emerald-200 flex items-center gap-1">
                <i className="fas fa-check-circle"></i> {label} OK
            </span>
        );
    };

    // Helper to calculate duration since hire date
    const calculateDuration = (dateString?: string) => {
        if (!dateString) return 'New';
        const start = new Date(dateString);
        const now = new Date();
        const diffTime = Math.abs(now.getTime() - start.getTime());
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
        
        if (diffDays < 30) return 'New Joiner';
        if (diffDays < 365) return `${Math.floor(diffDays / 30)} Months`;
        return `${Math.floor(diffDays / 365)} Years`;
    };

    // Helper to style document buttons based on expiry (Dazzling Version)
    const getDocumentButtonStyle = (doc: UserDocument) => {
        if (!doc.expiryDate) {
             return "bg-gradient-to-r from-slate-400 to-slate-600 text-white border-none dazzle-btn"; 
        }
        
        const today = new Date(); today.setHours(0,0,0,0);
        const expDate = new Date(doc.expiryDate);
        const diff = (expDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24);
        
        if (diff < 0) return "bg-gradient-to-r from-red-500 to-rose-600 text-white animate-pulse dazzle-btn border-none shadow-[0_0_10px_rgba(239,68,68,0.5)]"; // Expired
        if (diff <= 30) return "bg-gradient-to-r from-amber-400 to-orange-500 text-white dazzle-btn border-none shadow-[0_0_10px_rgba(245,158,11,0.5)]"; // Soon
        return "bg-gradient-to-r from-emerald-500 to-teal-600 text-white dazzle-btn border-none"; // Valid
    };
    
    const activeDeptStaffCount = useMemo(() => {
        return users.filter(u => {
            if (!isOperationalStaff(u, departments, hiddenEmployeesVisible)) return false;
            if (!isUserInDepartment(u, effectiveDepartmentId)) return false;
            return true;
        }).length;
    }, [users, departments, isUserInDepartment, effectiveDepartmentId, hiddenEmployeesVisible]);

    const getAvatar = (user: User) => {
        if (user.gender === 'female') return 'https://cdn-icons-png.flaticon.com/512/4140/4140047.png';
        return 'https://cdn-icons-png.flaticon.com/512/4140/4140048.png';
    }
    
    // Get document link button
    const getDocumentLink = (user: User, cat: string, label: string) => {
        const docItem = user.documents?.find(d => d.category === cat);
        if (docItem && docItem.url) {
            const resolvedExpiry = docItem.expiryDate || (cat === 'nrrc' ? user.nrrcExpiry : cat === 'license' ? user.licenseExpiry : cat === 'registration' ? user.registrationExpiry : undefined);
            const docWithExpiry = resolvedExpiry ? { ...docItem, expiryDate: resolvedExpiry } : docItem;
            return (
                <a 
                    href={docItem.url} 
                    target="_blank" 
                    rel="noreferrer" 
                    className={`flex items-center gap-1 px-3 py-1.5 rounded-full text-[10px] ${getDocumentButtonStyle(docWithExpiry)}`}
                    title={`View ${label}`}
                >
                    <i className={`fas ${docItem.type === 'link' ? 'fa-link' : 'fa-file-pdf'}`}></i> {label}
                </a>
            );
        }
        return (
            <span className="flex items-center gap-1 bg-slate-100 text-slate-400 border border-slate-200 px-3 py-1.5 rounded-full text-[10px] cursor-not-allowed opacity-60">
                 <i className="fas fa-ban"></i> {label}
            </span>
        );
    }

    const derivedCategoryUsers = useMemo(() => {
        return users.filter(u => {
            const roleS = String(u.role || '').toLowerCase();
            const catS = String(u.jobCategory || '').toLowerCase();
            const isManagementUser = roleS === 'supervisor' || roleS === 'manager' || roleS === 'admin' || catS === 'supervisor' || (u as any).isSupervisor || (u as any).isAdmin || (u as any).isManager;

            if (selectedCategoryId === 'supervisor') {
                if (!isManagementUser) return false;
                if (!isUserInDepartment(u, effectiveDepartmentId)) return false;
                return true;
            }

            // Strictly exclude Admin, Supervisor, Manager and non-operational accounts from employee categories
            if (isManagementUser) return false;
            if (!isOperationalStaff(u, departments, hiddenEmployeesVisible)) return false;

            // Supervisor/Manager Isolation
            if (authRole === UserRole.SUPERVISOR) {
                if (u.departmentId !== selectedDepartmentId && u.supervisorId !== currentUser?.uid) return false;
            } else if (authRole === UserRole.MANAGER) {
                if (u.departmentId !== selectedDepartmentId && u.managerId !== currentUser?.uid) return false;
            }

            // Department Filter Logic
            if (!isUserInDepartment(u, effectiveDepartmentId)) return false;

            const userCat = u.jobCategory || 'technician';
            const isKnownCat = JOB_CATEGORIES.some(c => c.id === userCat);
            if (isKnownCat) {
                return userCat === selectedCategoryId;
            }
            return selectedCategoryId === 'technician';
        });
    }, [users, departments, authRole, currentUser?.uid, selectedDepartmentId, effectiveDepartmentId, isUserInDepartment, selectedCategoryId, hiddenEmployeesVisible]);

    const deptManager = useMemo(() => {
        if (!activeDepartmentObj) return null;
        return users.find(u => 
            (u.departmentId === activeDepartmentObj.id && String(u.role || '').toLowerCase() === 'manager') ||
            ((u.id === activeDepartmentObj.managerId || u.uid === activeDepartmentObj.managerId) && String(u.role || '').toLowerCase() === 'manager')
        );
    }, [activeDepartmentObj, users]);

    const deptSupervisor = useMemo(() => {
        if (!activeDepartmentObj) return null;
        return users.find(u => 
            (u.departmentId === activeDepartmentObj.id && String(u.role || '').toLowerCase() === 'supervisor') ||
            ((u.id === activeDepartmentObj.managerId || u.uid === activeDepartmentObj.managerId) && String(u.role || '').toLowerCase() === 'supervisor')
        );
    }, [activeDepartmentObj, users]);

    return (
        <div className={`min-h-screen py-8 px-4 transition-colors duration-300 ${isDark ? 'dark-theme bg-slate-900 text-slate-100' : 'bg-slate-50 text-slate-800'}`} dir={dir}>
            <div className="max-w-7xl mx-auto animate-fade-in">
            <style>{styles}</style>
            {toast && <Toast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
            {loading && <div className={`fixed inset-0 ${isDark ? 'bg-slate-900/70' : 'bg-white/50'} z-50 flex items-center justify-center`}><div className="w-10 h-10 border-4 border-blue-500 rounded-full animate-spin border-t-transparent"></div></div>}

            <div className="flex flex-col md:flex-row justify-between items-center mb-8 gap-4">
                <div className="flex items-center gap-3">
                    <div>
                        <div className="flex items-center gap-2 flex-wrap">
                            <h1 className={`text-2xl font-black ${isDark ? 'text-white' : 'text-slate-800'}`}>{t('sup.tab.users')}</h1>
                            {activeDepartmentObj && (
                                <span className={`px-2.5 py-0.5 rounded-full text-xs font-black border ${isDark ? 'bg-indigo-950/80 text-indigo-300 border-indigo-700/60' : 'bg-indigo-50 text-indigo-700 border-indigo-200'}`}>
                                    <i className="fas fa-building text-[10px] mr-1"></i>
                                    {activeDepartmentObj.name}
                                </span>
                            )}
                            {deptManager && (
                                <button 
                                    onClick={() => openEditModal(deptManager)}
                                    className={`px-2.5 py-0.5 rounded-full text-xs font-black border transition-all hover:scale-105 flex items-center gap-1.5 cursor-pointer shadow-sm ${
                                        isDark ? 'bg-blue-950/80 text-blue-300 border-blue-700/60 hover:bg-blue-900/80' : 'bg-blue-50 text-blue-900 border-blue-300 hover:bg-blue-100'
                                    }`}
                                    title="فتح وتعديل حساب المدير والصلاحيات"
                                >
                                    <i className="fas fa-user-tie text-[10px] text-blue-500"></i>
                                    <span>{dir === 'rtl' ? `مدير القسم: ${deptManager.name}` : `Manager: ${deptManager.name}`}</span>
                                    <i className="fas fa-pen text-[9px] opacity-70"></i>
                                </button>
                            )}
                            {deptSupervisor && (
                                <button 
                                    onClick={() => openEditModal(deptSupervisor)}
                                    className={`px-2.5 py-0.5 rounded-full text-xs font-black border transition-all hover:scale-105 flex items-center gap-1.5 cursor-pointer shadow-sm ${
                                        isDark ? 'bg-amber-950/80 text-amber-300 border-amber-700/60 hover:bg-amber-900/80' : 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                                    }`}
                                    title="فتح وتعديل حساب المشرف والصلاحيات"
                                >
                                    <i className="fas fa-crown text-[10px] text-amber-500"></i>
                                    <span>{dir === 'rtl' ? `مشرف القسم: ${deptSupervisor.name}` : `Supervisor: ${deptSupervisor.name}`}</span>
                                    <i className="fas fa-pen text-[9px] opacity-70"></i>
                                </button>
                            )}
                            <span className={`px-2.5 py-0.5 rounded-full text-xs font-black border ${isDark ? 'bg-emerald-950/80 text-emerald-300 border-emerald-700/60' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
                                <i className="fas fa-user-check text-[10px] mr-1"></i>
                                {activeDeptStaffCount} {dir === 'rtl' ? 'موظف فعلي' : 'Active Staff'}
                            </span>
                        </div>
                        <p className={`text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'} mt-0.5`}>
                            {activeDepartmentObj 
                                ? (dir === 'rtl' ? `سجلات وتراخيص موظفي ${activeDepartmentObj.name}` : `Staff Records & Compliance - ${activeDepartmentObj.name}`) 
                                : 'Staff Records & Compliance'}
                        </p>
                    </div>
                </div>
                
                <div className="flex gap-3 items-center flex-wrap">
                    {authRole === UserRole.ADMIN && departments.length > 0 && (
                        <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border ${isDark ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-700'} shadow-sm text-xs font-bold`}>
                            <i className="fas fa-building text-indigo-500"></i>
                            <select 
                                className="bg-transparent outline-none cursor-pointer font-black"
                                value={effectiveDepartmentId || 'all'}
                                onChange={e => {
                                    const val = e.target.value;
                                    setSelectedDepartmentFilter(val);
                                    if (val !== 'all') {
                                        setSelectedDepartmentId(val);
                                    }
                                }}
                            >
                                <option value="all" className={isDark ? 'bg-slate-800 text-white' : ''}>{dir === 'rtl' ? 'جميع الأقسام' : 'All Departments'}</option>
                                {departments.map(dept => (
                                    <option key={dept.id} value={dept.id} className={isDark ? 'bg-slate-800 text-white' : ''}>{dept.name}</option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div className={`${isDark ? 'bg-slate-800 border border-slate-700' : 'bg-slate-100'} p-1 rounded-xl flex`}>
                        <button 
                            onClick={() => setViewMode('table')} 
                            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${viewMode === 'table' ? (isDark ? 'bg-slate-700 shadow text-blue-400' : 'bg-white shadow text-blue-600') : (isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-500')}`}
                        >
                            <i className="fas fa-table mr-2"></i> Table View
                        </button>
                        <button 
                            onClick={() => setViewMode('visual')} 
                            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${viewMode === 'visual' ? (isDark ? 'bg-slate-700 shadow text-purple-400' : 'bg-white shadow text-purple-600') : (isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-500')}`}
                        >
                            <i className="fas fa-project-diagram mr-2"></i> Visual View
                        </button>
                    </div>
                    {authRole?.toLowerCase() === UserRole.ADMIN.toLowerCase() && (
                        <>
                            <button 
                                onClick={() => {
                                    const map: Record<string, string> = {};
                                    users.forEach(u => {
                                        map[u.id] = u.email || '';
                                    });
                                    setBulkEmailEdits(map);
                                    setBulkEmailReport(null);
                                    setBulkEmailSearch('');
                                    setBulkEmailDeptFilter('all');
                                    setBulkEmailShowOnlyChanged(false);
                                    setIsBulkEmailModalOpen(true);
                                }}
                                className="bg-emerald-600 text-white px-4 py-2 rounded-xl font-bold shadow-lg hover:bg-emerald-700 transition-all text-xs flex items-center gap-2 cursor-pointer"
                            >
                                <i className="fas fa-envelope-open"></i>
                                <span>{dir === 'rtl' ? 'تعديل الإيميلات للجميع' : 'Bulk Emails'}</span>
                            </button>
                            <button
                                onClick={async () => {
                                    setIsEmailTestModalOpen(true);
                                    setTestEmailResult(null);
                                    setTestEmailTarget(currentUser?.email || auth.currentUser?.email || '');
                                    setEmailStatusLoading(true);
                                    const st = await checkEmailStatus(true);
                                    setEmailStatusInfo(st);
                                    setEmailStatusLoading(false);
                                }}
                                className="bg-sky-600 text-white px-4 py-2 rounded-xl font-bold shadow-lg hover:bg-sky-700 transition-all text-xs flex items-center gap-2 cursor-pointer"
                            >
                                <i className="fas fa-paper-plane"></i>
                                <span>{dir === 'rtl' ? 'فحص واختبار الإيميل' : 'Email Test'}</span>
                            </button>
                            <button 
                                onClick={() => {
                                    const initialIds = users.filter(u => u.id !== currentAdminId && Boolean(u.email)).map(u => u.id);
                                    setBulkSelectedUserIds(initialIds);
                                    setBulkStatusReport(null);
                                    setIsBulkPasswordModalOpen(true);
                                }}
                                className="bg-amber-600 text-white px-4 py-2 rounded-xl font-bold shadow-lg hover:bg-amber-700 transition-all text-xs flex items-center gap-2 cursor-pointer"
                            >
                                <i className="fas fa-key"></i>
                                <span>{dir === 'rtl' ? 'كلمات المرور للجميع' : 'Bulk Passwords'}</span>
                            </button>
                        </>
                    )}
                    <button 
                        onClick={handleResetAllDevices}
                        className="bg-red-600 text-white px-4 py-2 rounded-xl font-bold shadow-lg hover:bg-red-700 transition-all text-xs flex items-center gap-2"
                    >
                        <i className="fas fa-biohazard"></i> Reset Devices
                    </button>
                </div>
            </div>

            {/* --- TABLE VIEW --- */}
            {viewMode === 'table' && (
                <div className="grid lg:grid-cols-3 gap-8 items-start">
                    
                    <div className="lg:col-span-1 space-y-4 sticky top-4">
                        {/* Add User Accordion */}
                        <div className={`${isDark ? 'bg-slate-800/90 border-slate-700' : 'bg-white border-slate-200'} rounded-3xl shadow-sm border overflow-hidden`}>
                            <button 
                                onClick={() => setIsAddFormOpen(!isAddFormOpen)}
                                className={`w-full flex items-center justify-between p-5 ${isDark ? 'hover:bg-slate-700/50' : 'hover:bg-slate-50'} transition-colors`}
                            >
                                <div className={`flex items-center gap-3 font-bold ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
                                    <i className="fas fa-user-plus text-blue-500"></i>
                                    {t('sup.user.add')}
                                </div>
                                <i className={`fas fa-chevron-${isAddFormOpen ? 'up' : 'down'} text-slate-400 text-xs`}></i>
                            </button>
                            {isAddFormOpen && (
                                <div className={`p-6 border-t ${isDark ? 'border-slate-700 bg-slate-800/60' : 'border-slate-50 bg-slate-50/50'} space-y-5 animate-in fade-in duration-300`}>
                                    
                                    {/* Personal Info */}
                                    <div className="space-y-3">
                                        <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Personal Information</p>
                                        <div className="input-group-modern">
                                            <i className="fas fa-user input-icon"></i>
                                            <input className="input-modern" placeholder={t('sup.user.name')} value={newUserName} onChange={e => setNewUserName(e.target.value)} />
                                        </div>
                                        <div className="input-group-modern">
                                            <i className="fas fa-envelope input-icon"></i>
                                            <input className="input-modern" placeholder="Email Address" type="email" value={newUserEmail} onChange={e => setNewUserEmail(e.target.value)} />
                                        </div>
                                        <div className="input-group-modern">
                                            <i className="fas fa-lock input-icon"></i>
                                            <input className="input-modern" placeholder="Password" type="password" value={newUserPassword} onChange={e => setNewUserPassword(e.target.value)} />
                                        </div>
                                        <div className="input-group-modern">
                                            <i className="fas fa-phone input-icon"></i>
                                            <input className="input-modern" placeholder="Phone Number" value={newUserPhone} onChange={e => setNewUserPhone(e.target.value)} />
                                        </div>
                                        <div className="input-group-modern">
                                            <i className="fas fa-id-badge input-icon"></i>
                                            <input className="input-modern" placeholder="الرقم الوظيفي (Employee Number)" value={newUserEmployeeNumber} onChange={e => setNewUserEmployeeNumber(e.target.value)} />
                                        </div>
                                    </div>

                                    {/* Job Details */}
                                    <div className="space-y-3 pt-2 border-t border-slate-200">
                                        <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Job Details</p>
                                        <div className="grid grid-cols-2 gap-3">
                                             <div className="input-group-modern">
                                                <i className="fas fa-venus-mars input-icon"></i>
                                                <select className="input-modern" value={newUserGender} onChange={e => setNewUserGender(e.target.value as 'male'|'female')}>
                                                    <option value="male">Male</option>
                                                    <option value="female">Female</option>
                                                </select>
                                            </div>
                                            <div className="input-group-modern">
                                                <i className="fas fa-calendar-alt input-icon"></i>
                                                <input type="date" className="input-modern" value={newUserHireDate} onChange={e => setNewUserHireDate(e.target.value)} placeholder="Hire Date" />
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-2 gap-3">
                                            <div className="input-group-modern">
                                                <i className="fas fa-building input-icon"></i>
                                                <select className="input-modern" value={newUserDepartment} onChange={e => setNewUserDepartment(e.target.value)}>
                                                    <option value="">-- اختر القسم --</option>
                                                    {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                                                </select>
                                            </div>
                                            {newUserRole !== 'supervisor' && newUserRole !== 'manager' && newUserRole !== 'admin' && (
                                                <div className="input-group-modern">
                                                    <i className="fas fa-user-tie input-icon"></i>
                                                    <select className="input-modern" value={newUserSupervisor} onChange={e => setNewUserSupervisor(e.target.value)}>
                                                        <option value="">-- اختر المشرف --</option>
                                                        {users.filter(u => u.role === 'supervisor' || u.role === 'admin').map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                                                    </select>
                                                </div>
                                            )}
                                        </div>
                                        
                                        <div className="grid grid-cols-2 gap-3">
                                            {newUserRole !== 'manager' && newUserRole !== 'admin' && (
                                                <div className="input-group-modern">
                                                    <i className="fas fa-user-shield input-icon"></i>
                                                    <select className="input-modern" value={newUserManager} onChange={e => setNewUserManager(e.target.value)}>
                                                        <option value="">-- اختر المدير --</option>
                                                        {users.filter(u => u.role === 'manager' || u.role === 'admin').map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                                                    </select>
                                                </div>
                                            )}
                                            <div className="input-group-modern">
                                                <i className="fas fa-user-tag input-icon"></i>
                                                <select className="input-modern" value={newUserRole} onChange={e => setNewUserRole(e.target.value)}>
                                                    <option value="user">User</option>
                                                    <option value="doctor">Doctor</option>
                                                    <option value="cath_lab">Cath Lab</option>
                                                    <option value="custody_clerk">Custody Clerk (توزيع العهد)</option>
                                                    <option value="supervisor">Supervisor</option>
                                                    <option value="manager">Manager</option>
                                                    {(authRole?.toLowerCase() === UserRole.ADMIN.toLowerCase()) && <option value="admin">Admin</option>}
                                                </select>
                                            </div>
                                            <div className="input-group-modern">
                                                <i className="fas fa-briefcase input-icon"></i>
                                                <select className="input-modern" value={newUserCategory} onChange={e => setNewUserCategory(e.target.value)}>
                                                    {JOB_CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
                                                </select>
                                            </div>
                                        </div>
                                    </div>
                                    
                                    <label className={`flex items-center gap-3 p-3 ${isDark ? 'bg-indigo-950/40 border-indigo-800 hover:bg-indigo-950/60' : 'bg-indigo-50/80 border-indigo-200 hover:bg-indigo-100/70'} border rounded-xl cursor-pointer transition-colors shadow-xs mt-3`}>
                                        <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${newUserIndividual ? 'bg-indigo-600 border-indigo-600 text-white' : (isDark ? 'border-indigo-700 bg-slate-800' : 'border-indigo-300 bg-white')}`}>
                                            {newUserIndividual && <i className="fas fa-check text-xs"></i>}
                                        </div>
                                        <input type="checkbox" checked={newUserIndividual} onChange={e => setNewUserIndividual(e.target.checked)} className="hidden" />
                                        <div>
                                            <span className={`text-xs font-bold block ${isDark ? 'text-indigo-300' : 'text-indigo-950'}`}>{dir === 'rtl' ? 'حساب فردي / مستثنى من إجمالي العدد وجدول التدوير' : 'Individual Account (Excluded from Headcount & Rotation)'}</span>
                                            <span className={`text-[10px] block ${isDark ? 'text-indigo-400' : 'text-indigo-700'}`}>{dir === 'rtl' ? 'يُستخدم للحسابات الخاصة مثل حاسبة القسطرة أو الأدوات المستقلة' : 'Used for specialized accounts like Cath Lab calculator or standalone tools'}</span>
                                        </div>
                                    </label>

                                    <label className={`flex items-center gap-3 p-3 ${isDark ? 'bg-slate-700/50 border-slate-600 hover:bg-slate-700' : 'bg-white border-slate-200 hover:bg-slate-50'} border rounded-xl cursor-pointer transition-colors shadow-sm mt-3`}>
                                        <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${newUserHidden ? 'bg-blue-500 border-blue-500 text-white' : (isDark ? 'border-slate-600 bg-slate-800' : 'border-slate-300 bg-slate-100')}`}>
                                            {newUserHidden && <i className="fas fa-check text-xs"></i>}
                                        </div>
                                        <input type="checkbox" checked={newUserHidden} onChange={e => setNewUserHidden(e.target.checked)} className="hidden" />
                                        <span className={`text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>Hide from public lists (Secret Mode)</span>
                                    </label>

                                    <button 
                                        onClick={handleAddUser} 
                                        disabled={isAddingUser}
                                        className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white py-4 rounded-xl font-black hover:from-blue-700 hover:to-indigo-700 shadow-lg disabled:opacity-50 transform active:scale-[0.98] transition-all flex items-center justify-center gap-2 mt-4"
                                    >
                                        {isAddingUser ? <i className="fas fa-spinner fa-spin"></i> : <><i className="fas fa-plus-circle"></i> {t('add')}</>}
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Offline Verification */}
                        <div className="bg-slate-900 rounded-3xl shadow-lg border border-slate-800 overflow-hidden">
                            <button 
                                onClick={() => setIsOfflineVerifierOpen(!isOfflineVerifierOpen)}
                                className="w-full flex items-center justify-between p-5 hover:bg-slate-800 transition-colors"
                            >
                                <div className="flex items-center gap-3 font-bold text-white">
                                    <i className="fas fa-shield-alt text-cyan-400"></i>
                                    إثبات الموقع (أوفلاين)
                                </div>
                                <i className={`fas fa-chevron-${isOfflineVerifierOpen ? 'up' : 'down'} text-slate-500 text-xs`}></i>
                            </button>
                            {isOfflineVerifierOpen && (
                                <div className="p-5 border-t border-white/5 space-y-4 animate-in fade-in duration-300">
                                    <input 
                                        type="text"
                                        value={verificationCode}
                                        onChange={(e) => setVerificationCode(e.target.value)}
                                        placeholder="أدخل الكود المستلم..."
                                        className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white text-xs focus:ring-1 ring-cyan-500 outline-none"
                                    />
                                    <button 
                                        onClick={verifyOfflineCode}
                                        className="w-full bg-cyan-600 text-white py-3 rounded-xl font-bold hover:bg-cyan-500 transition-all active:scale-95 text-sm"
                                    >
                                        تحقق من الكود
                                    </button>

                                    {offlineResult && (
                                        <div className="p-3 bg-cyan-500/10 border border-cyan-500/20 rounded-xl space-y-2">
                                            <div className="flex justify-between text-[10px]">
                                                <span className="text-cyan-400">وقت التوليد:</span>
                                                <span className="text-white">{offlineResult.time}</span>
                                            </div>
                                            <div className="flex justify-between text-[10px]">
                                                <span className="text-cyan-400">المعرف:</span>
                                                <span className="text-white font-mono">{offlineResult.userId.substring(0,8)}...</span>
                                            </div>
                                            <a 
                                                href={`https://www.google.com/maps?q=${offlineResult.lat},${offlineResult.lng}`}
                                                target="_blank" rel="noreferrer"
                                                className="block text-center bg-white/5 hover:bg-white/10 text-white text-[10px] py-2 rounded-lg transition-colors"
                                            >
                                                <i className="fas fa-map-marker-alt text-cyan-400 mr-1"></i> فتح الموقع على الخريطة
                                            </a>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* User List */}
                    <div className="lg:col-span-2 space-y-4">
                        <div className={`${isDark ? 'bg-slate-800/90 border-slate-700' : 'bg-white border-gray-200'} rounded-3xl shadow-sm border overflow-hidden`}>
                            <div className={`p-4 border-b ${isDark ? 'border-slate-700 bg-slate-800' : 'border-gray-100 bg-gray-50'} flex items-center justify-between gap-4 flex-wrap`}>
                                <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                                    <i className="fas fa-search text-gray-400"></i>
                                    <input 
                                        className={`bg-transparent outline-none text-sm w-full font-bold ${isDark ? 'text-slate-100 placeholder-slate-400' : 'text-gray-600 placeholder-gray-400'}`}
                                        placeholder="Search Users..."
                                        value={searchQuery}
                                        onChange={e => setSearchQuery(e.target.value)}
                                    />
                                </div>
                                {authRole === UserRole.ADMIN && (
                                    <div className="flex items-center gap-2">
                                        <i className="fas fa-building text-gray-400"></i>
                                        <select 
                                            className={`bg-transparent outline-none text-sm font-bold ${isDark ? 'text-slate-200' : 'text-gray-600'} cursor-pointer`}
                                            value={effectiveDepartmentId || 'all'}
                                            onChange={e => {
                                                const val = e.target.value;
                                                setSelectedDepartmentFilter(val);
                                                if (val !== 'all') {
                                                    setSelectedDepartmentId(val);
                                                }
                                            }}
                                        >
                                            <option value="all" className={isDark ? 'bg-slate-800 text-white' : ''}>All Departments</option>
                                            {departments.map(dept => (
                                                <option key={dept.id} value={dept.id} className={isDark ? 'bg-slate-800 text-white' : ''}>{dept.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                )}
                                <div className="flex items-center gap-2">
                                    <i className="fas fa-sort text-gray-400"></i>
                                    <select 
                                        className={`${isDark ? 'bg-slate-700 border-slate-600 text-slate-200' : 'bg-white border-gray-200 text-gray-600'} border rounded-lg px-3 py-1.5 text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500/20`}
                                        value={sortBy}
                                        onChange={e => setSortBy(e.target.value as any)}
                                    >
                                        <option value="name">Name</option>
                                        <option value="role">Role</option>
                                        <option value="category">Category</option>
                                    </select>
                                </div>
                            </div>

                            {/* Role Filter Tabs */}
                            <div className={`p-3 ${isDark ? 'bg-slate-800/60 border-slate-700' : 'bg-slate-50 border-gray-100'} border-b flex items-center gap-2 overflow-x-auto`}>
                                <button
                                    type="button"
                                    onClick={() => setRoleFilter('all')}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                                        roleFilter === 'all' 
                                            ? 'bg-blue-600 text-white shadow-md' 
                                            : (isDark ? 'bg-slate-700 text-slate-300 hover:bg-slate-600' : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100')
                                    }`}
                                >
                                    <i className="fas fa-users"></i>
                                    <span>{dir === 'rtl' ? 'الكل' : 'All Accounts'}</span>
                                    <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/20 font-black">{users.length}</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setRoleFilter('supervisors')}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                                        roleFilter === 'supervisors' 
                                            ? 'bg-indigo-600 text-white shadow-md ring-2 ring-indigo-400' 
                                            : (isDark ? 'bg-indigo-950/60 text-indigo-300 border border-indigo-800 hover:bg-indigo-900/60' : 'bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100')
                                    }`}
                                >
                                    <i className="fas fa-user-shield text-amber-300"></i>
                                    <span>{dir === 'rtl' ? 'المشرفين والإدارة' : 'Supervisors & Admins'}</span>
                                    <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/20 font-black">
                                        {users.filter(u => ['supervisor','manager','admin'].includes(String(u.role||'').toLowerCase()) || (u as any).isSupervisor).length}
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setRoleFilter('staff')}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                                        roleFilter === 'staff' 
                                            ? 'bg-emerald-600 text-white shadow-md' 
                                            : (isDark ? 'bg-slate-700 text-slate-300 hover:bg-slate-600' : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100')
                                    }`}
                                >
                                    <i className="fas fa-user-check text-emerald-400"></i>
                                    <span>{dir === 'rtl' ? 'الكادر والموظفين' : 'Staff Only'}</span>
                                </button>
                            </div>

                            <div className="overflow-x-auto">
                                <table className={`w-full ${dir === 'rtl' ? 'text-right' : 'text-left'}`}>
                                    <thead className={`${isDark ? 'bg-slate-800/80 text-slate-400 border-slate-700' : 'bg-gray-50 text-gray-500 border-gray-100'} font-bold text-xs uppercase border-b`}>
                                        <tr>
                                            <th className="p-5">{t('role.user')}</th>
                                            <th className="p-5">{t('sup.user.role')}</th>
                                            <th className="p-5">Category</th>
                                            <th className="p-5">Device</th>
                                            <th className="p-5 text-center">{t('actions')}</th>
                                        </tr>
                                    </thead>
                                    <tbody className={`${isDark ? 'divide-slate-700/60' : 'divide-gray-50'} divide-y text-sm`}>
                                        {filteredUsers.map(user => (
                                            <tr key={user.id} className={`${isDark ? 'hover:bg-slate-700/40' : 'hover:bg-slate-50'} transition-colors group`}>
                                                <td className="p-4 flex items-center gap-3">
                                                    <div className={`w-8 h-8 rounded-full ${isDark ? 'bg-slate-700 text-slate-200' : 'bg-slate-100 text-slate-600'} flex items-center justify-center font-bold text-xs`}>
                                                        {user.name ? user.name.charAt(0) : '?'}
                                                    </div>
                                                    <div>
                                                        <div className="flex items-center gap-2">
                                                            <h4 className={`font-bold ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>{user.name}</h4>
                                                            {user.employeeNumber && (
                                                                <span className="text-[10px] font-black px-2 py-0.5 rounded bg-blue-100 text-blue-800 border border-blue-200" title="الرقم الوظيفي">
                                                                    #{user.employeeNumber}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className={`text-sm ${isDark ? 'text-slate-400' : 'text-slate-400'}`}>{user.email}</p>
                                                        {user.departmentId && (
                                                            <p className="text-xs text-indigo-400 font-medium mt-0.5">
                                                                <i className="fas fa-building mr-1"></i>
                                                                {departments.find(d => d.id === user.departmentId)?.name || 'Unknown Dept'}
                                                            </p>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="p-4">
                                                    <div className="flex flex-wrap gap-1 items-center">
                                                        <span className={`px-2.5 py-1 rounded-md text-[11px] font-black uppercase flex items-center gap-1 shadow-sm ${
                                                            user.role === 'admin' ? 'bg-purple-600 text-white ring-1 ring-purple-400' :
                                                            user.role === 'supervisor' ? 'bg-indigo-600 text-white ring-1 ring-indigo-400' :
                                                            user.role === 'manager' ? 'bg-blue-600 text-white ring-1 ring-blue-400' :
                                                            user.role === 'custody_clerk' ? 'bg-teal-100 text-teal-800 border border-teal-200' :
                                                            user.role === 'doctor' ? 'bg-rose-100 text-rose-700' :
                                                            user.role === 'cath_lab' ? 'bg-amber-100 text-amber-800' :
                                                            (isDark ? 'bg-slate-700 text-slate-200' : 'bg-slate-100 text-slate-700')
                                                        }`}>
                                                            {user.role === 'supervisor' && <i className="fas fa-crown text-amber-300"></i>}
                                                            {user.role === 'manager' && <i className="fas fa-user-tie text-cyan-200"></i>}
                                                            {user.role === 'admin' && <i className="fas fa-shield-alt text-yellow-300"></i>}
                                                            {user.role === 'supervisor' ? (dir === 'rtl' ? 'مشرف' : 'SUPERVISOR') : 
                                                             user.role === 'manager' ? (dir === 'rtl' ? 'مدير' : 'MANAGER') :
                                                             user.role === 'admin' ? (dir === 'rtl' ? 'مسؤول' : 'ADMIN') :
                                                             user.role === 'custody_clerk' ? 'توزيع العهد' : user.role}
                                                        </span>
                                                        {user.isHidden && (
                                                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-0.5" title="هذا الموظف مخفي من القوائم العامة">
                                                                <i className="fas fa-eye-slash text-[8px]"></i> مخفي
                                                            </span>
                                                        )}
                                                        {(user.isIndividualAccount || user.excludeFromCount || user.role === 'cath_lab') && (
                                                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-50 text-amber-800 border border-amber-300 flex items-center gap-0.5" title="حساب فردي / مستثنى من العدد والتدوير">
                                                                <i className="fas fa-calculator text-[8px]"></i> فردي
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="p-4">
                                                    <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase border ${isDark ? 'bg-blue-950/50 text-blue-300 border-blue-800' : 'bg-blue-50 text-blue-600 border-blue-100'}`}>
                                                        {JOB_CATEGORIES.find(c => c.id === user.jobCategory)?.title || user.jobCategory || 'Technician'}
                                                    </span>
                                                </td>
                                                <td className="p-4">
                                                    {user.biometricId ? (
                                                        user.biometricPublicKey ? (
                                                            <div className={`flex items-center gap-2 ${isDark ? 'text-emerald-400 bg-emerald-950/40 border-emerald-800' : 'text-emerald-600 bg-emerald-50 border-emerald-100'} px-2 py-1 rounded border w-fit`} title="مرتبط بتشفير V2 الكامل">
                                                                <i className="fas fa-shield-alt text-xs"></i> 
                                                                <span className="text-[10px] font-bold">LINKED V2</span>
                                                            </div>
                                                        ) : (
                                                            <div className={`flex items-center gap-2 ${isDark ? 'text-amber-300 bg-amber-950/40 border-amber-700' : 'text-amber-700 bg-amber-50 border-amber-200'} px-2 py-1 rounded border w-fit`} title="جهاز مسجل بالنظام القديم — يحتاج فك ارتباط لمرة واحدة">
                                                                <i className="fas fa-exclamation-triangle text-xs"></i> 
                                                                <span className="text-[10px] font-bold">LEGACY (يحتاج تصفير)</span>
                                                            </div>
                                                        )
                                                    ) : (
                                                        <span className="text-slate-400 text-xs italic">No Device</span>
                                                    )}
                                                </td>
                                                <td className="p-4">
                                                    <div className="flex justify-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                                        <button onClick={() => handleSendLiveCheck(user)} className="text-red-600 hover:bg-red-50 p-1 rounded animate-pulse" title="Live Check"><i className="fas fa-map-marker-alt"></i></button>
                                                        {user.biometricId && <button onClick={() => handleResetBiometric(user)} className="text-orange-500 hover:bg-orange-50 p-1 rounded" title="فك ارتباط الجهاز (Reset Device)"><i className="fas fa-unlock-alt"></i></button>}
                                                        <button onClick={() => handleUnlockAttendance(user, false)} className="text-purple-500 hover:bg-purple-50 p-1 rounded" title="Unlock Location/Time (30s - Biometric Still Required)"><i className="fas fa-history"></i></button>
                                                        <button onClick={() => { if (confirm(`هل أنت متأكد من منح استثناء طوارئ لـ ${user.name} بدون بصمة لمدة 30 ثانية؟`)) handleUnlockAttendance(user, true); }} className="text-amber-600 hover:bg-amber-50 p-1 rounded" title="Emergency Unlock (Bypass Biometric 30s)"><i className="fas fa-fingerprint"></i></button>
                                                        <button onClick={() => handleDiagnoseUser(user)} className="text-indigo-500 hover:bg-indigo-50 p-1 rounded" title="Diagnose"><i className="fas fa-stethoscope"></i></button>
                                                        <button onClick={() => openEditModal(user)} className="text-blue-500 hover:bg-blue-50 p-1 rounded"><i className="fas fa-pen"></i></button>
                                                        <button onClick={() => handleDeleteUser(user)} className="text-red-500 hover:bg-red-50 p-1 rounded"><i className="fas fa-trash"></i></button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* --- VISUAL VIEW (SECRET CIRCLES) --- */}
            {viewMode === 'visual' && (
                // Use a centered container
                <div className="min-h-[70vh] flex flex-col items-center justify-center animate-fade-in-up">
                    <div className="flex flex-wrap gap-8 justify-center pb-20 pt-10">
                        {JOB_CATEGORIES.filter(c => !(c as any).isHidden).map(cat => {
                            const catUsers = users.filter(u => {
                                 const roleS = String(u.role || '').toLowerCase();
                                 const catS = String(u.jobCategory || '').toLowerCase();
                                 const isManagementUser = roleS === 'supervisor' || roleS === 'manager' || roleS === 'admin' || catS === 'supervisor' || (u as any).isSupervisor || (u as any).isAdmin || (u as any).isManager;

                                 if (cat.id === 'supervisor') {
                                     if (!isManagementUser) return false;
                                     if (!isUserInDepartment(u, effectiveDepartmentId)) return false;
                                     return true;
                                 }

                                 // Strictly exclude Admin, Supervisor, Manager and non-operational accounts from employee categories
                                 if (isManagementUser) return false;
                                 if (!isOperationalStaff(u, departments, hiddenEmployeesVisible)) return false;

                                 // Supervisor/Manager Isolation
                                 if (authRole === UserRole.SUPERVISOR) {
                                     if (u.departmentId !== selectedDepartmentId && u.supervisorId !== currentUser?.uid) return false;
                                 } else if (authRole === UserRole.MANAGER) {
                                     if (u.departmentId !== selectedDepartmentId && u.managerId !== currentUser?.uid) return false;
                                 }

                                 // Department Filter Logic
                                 if (!isUserInDepartment(u, effectiveDepartmentId)) return false;

                                 const userCat = u.jobCategory || 'technician';
                                 const isKnownCat = JOB_CATEGORIES.some(c => c.id === userCat);
                                 if (isKnownCat) {
                                     return userCat === cat.id;
                                 }
                                 return cat.id === 'technician';
                            });
                            
                            // Never hide the Supervisors circle for Admin
                            if (catUsers.length === 0 && (cat.id !== 'supervisor' || authRole !== UserRole.ADMIN)) return null;
                            
                            const warningCounts = getWarningCounts(catUsers, cat.id);
                            const hasDanger = warningCounts.expired > 0;
                            const hasWarning = warningCounts.nearExpiry > 0;
                            
                            let ringClass = '';
                            if (hasDanger) ringClass = 'ring-danger';
                            else if (hasWarning) ringClass = 'ring-warning';

                            return (
                                <div 
                                    key={cat.id} 
                                    onClick={() => openCategoryList(cat.id)}
                                    className={`section-circle ${cat.cssClass} ${ringClass}`}
                                >
                                    <div className="section-title">{cat.title}</div>
                                    <div className="employee-count">{catUsers.length}</div>
                                    
                                    {/* Floating Badges */}
                                    {hasDanger && (
                                        <div className="floating-badge badge-danger">
                                            {warningCounts.expired}
                                        </div>
                                    )}
                                    
                                    {(hasWarning && !hasDanger) && (
                                        <div className="floating-badge badge-warning">
                                            {warningCounts.nearExpiry}
                                        </div>
                                    )}
                                    
                                    {/* If both exist, show warning count on left */}
                                    {hasDanger && hasWarning && (
                                        <div className="floating-badge badge-warning">
                                            {warningCounts.nearExpiry}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* --- 100% INVISIBLE SECRET TRIGGER AT BOTTOM --- */}
            <div className="pt-8 pb-4 flex justify-center items-center select-none">
                <button
                    type="button"
                    onClick={toggleHiddenEmployees}
                    className="w-32 h-8 opacity-0 cursor-default focus:outline-none border-none bg-transparent"
                    aria-hidden="true"
                    tabIndex={-1}
                />
            </div>

            {/* Edit Modal (Enhanced) */}
             {/* Edit Modal (Enhanced) */}
            <Modal isOpen={isEditModalOpen} onClose={() => setIsEditModalOpen(false)} title="تعديل بيانات الموظف">
                <div className="space-y-4 max-h-[80vh] overflow-y-auto p-1">
                    
                    {/* Admin Password Management Section */}
                    {authRole?.toLowerCase() === UserRole.ADMIN.toLowerCase() && (
                        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-3">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                                <label className="text-xs font-black text-amber-800 dark:text-amber-300 flex items-center gap-2">
                                    <i className="fas fa-key"></i>
                                    <span>إدارة كلمة مرور الموظف وإرسال إشعار</span>
                                </label>
                                <button
                                    type="button"
                                    disabled={editPasswordBusy || !editForm.email}
                                    onClick={async () => {
                                        if (!editForm.email) {
                                            setToast({ msg: 'لا يوجد بريد إلكتروني مسجل لهذا الموظف.', type: 'error' });
                                            return;
                                        }
                                        setEditPasswordBusy(true);
                                        try {
                                            await sendPasswordResetEmail(auth, editForm.email);
                                            await writePasswordNotification(
                                                editForm,
                                                'رابط إعادة تعيين كلمة المرور',
                                                `أرسل المسؤول الإداري رابط إعادة تعيين كلمة المرور إلى بريدك (${editForm.email}). يرجى فتح الرابط لاختيار كلمة مرور جديدة، مع التنويه أن كلمة مرورك القديمة تظل فعالة حتى إتمام التغيير.`
                                            );
                                            setToast({ msg: `تم إرسال رابط التعيين الرسمي وإشعار للموظف ${editForm.name}.`, type: 'success' });
                                        } catch (err: any) {
                                            setToast({ msg: 'تعذر إرسال الرابط: ' + (err?.message || 'خطأ غير معروف'), type: 'error' });
                                        } finally {
                                            setEditPasswordBusy(false);
                                        }
                                    }}
                                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-[11px] font-bold shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
                                >
                                    <i className="fas fa-envelope-open-text"></i>
                                    <span>إرسال رابط تعيين + إشعار</span>
                                </button>
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                                يمكنك إرسال رابط إعادة تعيين رسمي مباشرة لبريد الموظف مع إشعار فوري، أو تعيين كلمة مرور جديدة مباشرة (يتطلب تفعيل مفتاح الخدمة على الخادم).
                            </p>
                            <div className="flex gap-2">
                                <div className="relative flex-1">
                                    <input 
                                        type={editShowPassword ? 'text' : 'password'}
                                        placeholder="تعيين كلمة مرور جديدة مباشرة (6 أحرف على الأقل)"
                                        value={adminNewPassword}
                                        onChange={e => setAdminNewPassword(e.target.value)}
                                        className={`w-full ${isDark ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-amber-300 text-slate-800'} border rounded-xl p-2.5 pl-9 text-xs font-bold outline-none`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setEditShowPassword(v => !v)}
                                        className="absolute left-2.5 top-2.5 text-slate-400 hover:text-slate-600 text-xs"
                                        tabIndex={-1}
                                    >
                                        <i className={`fas ${editShowPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                                    </button>
                                </div>
                                <button
                                    type="button"
                                    disabled={editPasswordBusy || !adminNewPassword || adminNewPassword.length < 6}
                                    onClick={async () => {
                                        if (!editForm.id) return;
                                        if (!adminNewPassword || adminNewPassword.length < 6) {
                                            setToast({ msg: 'يجب أن تكون كلمة المرور 6 أحرف على الأقل.', type: 'error' });
                                            return;
                                        }
                                        setEditPasswordBusy(true);
                                        try {
                                            const res = await callAdminSetPasswordsApi([{ uid: editForm.id, newPassword: adminNewPassword }]);
                                            const itemResult = res.data?.results?.[0];
                                            if (res.ok && itemResult?.ok) {
                                                await writePasswordNotification(
                                                    editForm,
                                                    'تم تحديث كلمة المرور بواسطة الإدارة',
                                                    `قام المسؤول الإداري بتحديث كلمة المرور الخاصة بحسابك. يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة المستلمة من الإدارة، ويفضل تحديثها من ملفك الشخصي.`
                                                );
                                                setToast({ msg: `تم تغيير كلمة المرور فعلياً وإرسال إشعار للموظف ${editForm.name}.`, type: 'success' });
                                                setAdminNewPassword('');
                                            } else if (res.data?.code === 'SERVICE_ACCOUNT_MISSING') {
                                                setToast({
                                                    msg: 'التغيير المباشر غير مفعل على الخادم (مفتاح الخدمة غير مضاف). استخدم زر "إرسال رابط تعيين + إشعار" ليصل للموظف رابط رسمي يغيّر به كلمة المرور فوراً.',
                                                    type: 'info',
                                                });
                                            } else {
                                                setToast({
                                                    msg: 'تعذر تحديث كلمة المرور: ' + (itemResult?.error || res.data?.error || 'خطأ في الخادم'),
                                                    type: 'error',
                                                });
                                            }
                                        } catch (err: any) {
                                            setToast({ msg: 'حدث خطأ: ' + err.message, type: 'error' });
                                        } finally {
                                            setEditPasswordBusy(false);
                                        }
                                    }}
                                    className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow transition-all shrink-0 flex items-center gap-1.5 cursor-pointer"
                                >
                                    {editPasswordBusy ? <i className="fas fa-spinner fa-spin"></i> : <i className="fas fa-shield-alt"></i>}
                                    <span>تعيين مباشر وإشعار</span>
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Basic Info Section */}
                    <div className={`${isDark ? 'bg-slate-800/80 border-slate-700' : 'bg-slate-50 border-slate-200'} p-4 rounded-xl border space-y-4`}>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className={`text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'} block mb-1`}>الاسم الكامل</label>
                                <input 
                                    className={`w-full ${isDark ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-800'} border rounded-xl p-3 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 outline-none`} 
                                    value={editForm.name || ''} 
                                    onChange={e => setEditForm({...editForm, name: e.target.value})} 
                                />
                            </div>
                            <div>
                                <label className={`text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'} block mb-1`}>الرقم الوظيفي (Employee Number)</label>
                                <input 
                                    className={`w-full ${isDark ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-800'} border rounded-xl p-3 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 outline-none`} 
                                    placeholder="مثال: 10423"
                                    value={editForm.employeeNumber || ''} 
                                    onChange={e => setEditForm({...editForm, employeeNumber: e.target.value})} 
                                />
                            </div>
                            <div>
                                <label className={`text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'} block mb-1`}>الصلاحية (Role)</label>
                                <select 
                                    className={`w-full ${isDark ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-800'} border rounded-xl p-3 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 outline-none`} 
                                    value={editForm.role || 'user'} 
                                    onChange={e => setEditForm({...editForm, role: e.target.value})}
                                    disabled={authRole?.toLowerCase() !== UserRole.ADMIN.toLowerCase() && editForm.role?.toLowerCase() === UserRole.ADMIN.toLowerCase()}
                                >
                                    <option value="user">User</option>
                                    <option value="doctor">Doctor</option>
                                    <option value="cath_lab">Cath Lab</option>
                                    <option value="custody_clerk">Custody Clerk (توزيع العهد)</option>
                                    <option value="supervisor">Supervisor</option>
                                    <option value="manager">Manager</option>
                                    {(authRole?.toLowerCase() === UserRole.ADMIN.toLowerCase()) && <option value="admin">Admin</option>}
                                </select>
                            </div>
                            <div>
                                <label className={`text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'} block mb-1`}>القسم (Department)</label>
                                <select 
                                    className={`w-full ${isDark ? 'bg-slate-700 border-slate-600 text-white' : 'bg-slate-50 border-slate-200 text-slate-800'} border rounded-xl p-3 text-sm font-bold`} 
                                    value={editForm.departmentId || ''} 
                                    onChange={e => setEditForm({...editForm, departmentId: e.target.value})}
                                >
                                    <option value="">-- اختر القسم --</option>
                                    {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                                </select>
                            </div>
                            {editForm.role !== 'supervisor' && editForm.role !== 'manager' && editForm.role !== 'admin' && (
                                <div>
                                    <label className={`text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'} block mb-1`}>المشرف (Supervisor)</label>
                                    <select 
                                        className={`w-full ${isDark ? 'bg-slate-700 border-slate-600 text-white' : 'bg-slate-50 border-slate-200 text-slate-800'} border rounded-xl p-3 text-sm font-bold`} 
                                        value={editForm.supervisorId || ''} 
                                        onChange={e => setEditForm({...editForm, supervisorId: e.target.value})}
                                    >
                                        <option value="">-- اختر المشرف --</option>
                                        {users.filter(u => u.role === 'supervisor' || u.role === 'admin').map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                                    </select>
                                </div>
                            )}
                            {editForm.role !== 'manager' && editForm.role !== 'admin' && (
                                <div>
                                    <label className={`text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'} block mb-1`}>المدير (Manager)</label>
                                    <select 
                                        className={`w-full ${isDark ? 'bg-slate-700 border-slate-600 text-white' : 'bg-slate-50 border-slate-200 text-slate-800'} border rounded-xl p-3 text-sm font-bold`} 
                                        value={editForm.managerId || ''} 
                                        onChange={e => setEditForm({...editForm, managerId: e.target.value})}
                                    >
                                        <option value="">-- اختر المدير --</option>
                                        {users.filter(u => u.role === 'manager' || u.role === 'admin').map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                                    </select>
                                </div>
                            )}
                            <div>
                                <label className={`text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'} block mb-1`}>المسمى الوظيفي (Job Category)</label>
                                <select 
                                    className={`w-full ${isDark ? 'bg-slate-700 border-slate-600 text-white' : 'bg-slate-50 border-slate-200 text-slate-800'} border rounded-xl p-3 text-sm font-bold`} 
                                    value={editForm.jobCategory || 'technician'} 
                                    onChange={e => setEditForm({...editForm, jobCategory: e.target.value as any})}
                                >
                                    {JOB_CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
                                </select>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className={`text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'} block mb-1`}>البريد الإلكتروني</label>
                                <input 
                                    type="email"
                                    className={`w-full ${isDark ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-800'} border rounded-xl p-3 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 outline-none`} 
                                    value={editForm.email || ''} 
                                    onChange={e => setEditForm({...editForm, email: e.target.value})} 
                                />
                                <p className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-1 font-semibold">
                                    * يتم حفظ البريد الجديد في قاعدة البيانات ومزامنته مع حساب الدخول عند الحفظ.
                                </p>
                            </div>
                            <div>
                                <label className={`text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'} block mb-1`}>رقم الهاتف</label>
                                <input 
                                    className={`w-full ${isDark ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-800'} border rounded-xl p-3 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 outline-none`} 
                                    value={editForm.phone || ''} 
                                    onChange={e => setEditForm({...editForm, phone: e.target.value})} 
                                />
                            </div>
                        </div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="text-xs font-bold text-slate-500 block mb-1">Jinsia (Nationality)</label>
                            <input 
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-bold" 
                                placeholder="e.g. Saudi, Egyptian"
                                value={editForm.nationality || ''} 
                                onChange={e => setEditForm({...editForm, nationality: e.target.value})} 
                            />
                        </div>
                        <div>
                            <label className="text-xs font-bold text-slate-500 block mb-1">الجنس (Gender)</label>
                            <select 
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-bold" 
                                value={editForm.gender || 'male'} 
                                onChange={e => setEditForm({...editForm, gender: e.target.value as 'male' | 'female'})}
                            >
                                <option value="male">Male</option>
                                <option value="female">Female</option>
                            </select>
                        </div>
                    </div>
                    <div>
                        <label className="text-xs font-bold text-slate-500 block mb-1">تاريخ التعيين</label>
                        <input 
                            type="date" 
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-bold" 
                            value={editForm.hireDate || ''} 
                            onChange={e => setEditForm({...editForm, hireDate: e.target.value})} 
                        />
                    </div>

                    {/* PDF UPLOAD SECTION */}
                    <div className="bg-blue-50 p-4 rounded-xl border border-blue-100 space-y-3">
                        <div className="flex justify-between items-center">
                            <h4 className="font-bold text-blue-800 text-sm flex items-center gap-2"><i className="fas fa-file-pdf"></i> Documents (PDF)</h4>
                            <div className="flex items-center gap-2">
                                <label className="text-[10px] font-bold text-blue-700">Expiry Date:</label>
                                <input 
                                    type="date" 
                                    className="bg-white border border-blue-200 rounded px-2 py-0.5 text-[10px] font-bold outline-none focus:ring-1 focus:ring-blue-400"
                                    value={tempExpiryDate}
                                    onChange={e => setTempExpiryDate(e.target.value)}
                                />
                            </div>
                        </div>
                        
                        <div className="flex gap-2 flex-wrap">
                            {/* NEW BUTTON for Link/QR */}
                            <button 
                                onClick={() => { setIsLinkModalOpen(true); setIsEditModalOpen(false); }} // Close edit, open link modal (or nested)
                                className="cursor-pointer bg-white text-purple-600 px-3 py-1 rounded-lg text-[10px] font-bold border border-purple-200 hover:bg-purple-50 transition-colors flex items-center gap-1"
                            >
                                <i className="fas fa-link"></i> Link / QR
                            </button>

                            <div className="flex items-center gap-1">
                                <label className="cursor-pointer bg-white text-blue-600 px-3 py-1 rounded-lg text-[10px] font-bold border border-blue-200 hover:bg-blue-100 transition-colors flex items-center gap-1">
                                    <i className="fas fa-certificate"></i> + Reg. Certificate
                                    <input type="file" accept="application/pdf" className="hidden" onChange={(e) => handleFileUpload(e, 'registration')} disabled={isUploading} />
                                </label>
                                <button 
                                    onClick={() => { setScannerCategory('registration'); setShowScanner(true); }}
                                    className="cursor-pointer bg-white text-blue-600 px-2 py-1 rounded-lg text-[10px] font-bold border border-blue-200 hover:bg-blue-100 transition-colors flex items-center"
                                    title="Scan Reg. Certificate"
                                >
                                    <i className="fas fa-camera"></i>
                                </button>
                            </div>

                            <div className="flex items-center gap-1">
                                <label className="cursor-pointer bg-white text-emerald-600 px-3 py-1 rounded-lg text-[10px] font-bold border border-emerald-200 hover:bg-emerald-50 transition-colors flex items-center gap-1">
                                    <i className="fas fa-id-card"></i> + License
                                    <input type="file" accept="application/pdf" className="hidden" onChange={(e) => handleFileUpload(e, 'license')} disabled={isUploading} />
                                </label>
                                <button 
                                    onClick={() => { setScannerCategory('license'); setShowScanner(true); }}
                                    className="cursor-pointer bg-white text-emerald-600 px-2 py-1 rounded-lg text-[10px] font-bold border border-emerald-200 hover:bg-emerald-50 transition-colors flex items-center"
                                    title="Scan License"
                                >
                                    <i className="fas fa-camera"></i>
                                </button>
                            </div>

                            {editForm.jobCategory === 'rso' && (
                                <div className="flex items-center gap-1">
                                    <label className="cursor-pointer bg-white text-purple-700 px-3 py-1 rounded-lg text-[10px] font-bold border border-purple-200 hover:bg-purple-50 transition-colors flex items-center gap-1">
                                        <i className="fas fa-radiation"></i> + NRRC Certificate
                                        <input type="file" accept="application/pdf" className="hidden" onChange={(e) => handleFileUpload(e, 'nrrc')} disabled={isUploading} />
                                    </label>
                                    <button 
                                        type="button"
                                        onClick={() => { setScannerCategory('nrrc'); setShowScanner(true); }}
                                        className="cursor-pointer bg-white text-purple-700 px-2 py-1 rounded-lg text-[10px] font-bold border border-purple-200 hover:bg-purple-50 transition-colors flex items-center"
                                        title="Scan NRRC Certificate"
                                    >
                                        <i className="fas fa-camera"></i>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setLinkData({
                                                name: 'NRRC Certificate',
                                                url: '',
                                                category: 'nrrc',
                                                expiryDate: editForm.nrrcExpiry || tempExpiryDate || ''
                                            });
                                            setIsLinkModalOpen(true);
                                            setIsEditModalOpen(false);
                                        }}
                                        className="cursor-pointer bg-purple-600 text-white px-2.5 py-1 rounded-lg text-[10px] font-bold hover:bg-purple-700 transition-colors flex items-center gap-1"
                                        title="Add NRRC Link / QR"
                                    >
                                        <i className="fas fa-link"></i> NRRC Link
                                    </button>
                                </div>
                            )}
                        </div>
                        
                        <div className="space-y-2">
                            {editForm.documents?.map((doc, idx) => (
                                <div key={idx} className="flex justify-between items-center bg-white p-2 rounded-lg border border-blue-200 text-xs">
                                    <div className="flex items-center gap-2 overflow-hidden">
                                        <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${doc.category === 'registration' ? 'bg-blue-100 text-blue-700' : doc.category === 'license' ? 'bg-emerald-100 text-emerald-700' : doc.category === 'nrrc' ? 'bg-purple-100 text-purple-700' : 'bg-slate-100 text-slate-600'}`}>
                                            {doc.category === 'nrrc' ? 'NRRC' : (doc.category || 'General')}
                                        </span>
                                        {/* Handle Link vs File */}
                                        <a href={doc.url} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline flex items-center gap-1 font-bold truncate max-w-[150px]">
                                            <i className={`fas ${doc.type === 'link' ? 'fa-link' : 'fa-file-alt'}`}></i> {doc.name}
                                        </a>
                                    </div>
                                    <button onClick={() => handleDeleteDocument(doc)} className="text-red-400 hover:text-red-600 px-2">
                                        <i className="fas fa-trash"></i>
                                    </button>
                                </div>
                            ))}
                            {(!editForm.documents || editForm.documents.length === 0) && (
                                <p className="text-xs text-slate-400 italic text-center">No documents uploaded.</p>
                            )}
                        </div>
                        
                        {isUploading && <p className="text-center text-xs text-blue-500 animate-pulse font-bold">Uploading...</p>}
                    </div>

                    <div className="bg-amber-50 p-4 rounded-xl border border-amber-100 space-y-3">
                        <h4 className="font-bold text-amber-800 text-sm flex items-center gap-2"><i className="fas fa-file-contract"></i> Compliance Dates</h4>
                        
                        <div>
                            <label className="text-[10px] font-bold text-amber-700 block mb-1">Professional License Expiry (Registration)</label>
                            <input type="date" className="w-full bg-white border border-amber-200 rounded-lg p-2 text-sm" value={editForm.licenseExpiry || ''} onChange={e => setEditForm({...editForm, licenseExpiry: e.target.value})} />
                        </div>
                        
                        <div>
                            <label className="text-[10px] font-bold text-amber-700 block mb-1">Hospital Registration Expiry</label>
                            <input type="date" className="w-full bg-white border border-amber-200 rounded-lg p-2 text-sm" value={editForm.registrationExpiry || ''} onChange={e => setEditForm({...editForm, registrationExpiry: e.target.value})} />
                        </div>

                        {editForm.jobCategory === 'rso' && (
                            <div>
                                <label className="text-[10px] font-bold text-purple-700 block mb-1">NRRC Certificate Expiry</label>
                                <input type="date" className="w-full bg-white border border-purple-200 rounded-lg p-2 text-sm" value={editForm.nrrcExpiry || ''} onChange={e => setEditForm({...editForm, nrrcExpiry: e.target.value})} />
                            </div>
                        )}
                    </div>

                    <label className="flex items-center gap-3 p-3 bg-indigo-50 border border-indigo-200 rounded-xl cursor-pointer hover:bg-indigo-100/70 transition-colors shadow-xs">
                        <input 
                            type="checkbox" 
                            checked={editForm.isIndividualAccount || false} 
                            onChange={e => setEditForm({...editForm, isIndividualAccount: e.target.checked, excludeFromCount: e.target.checked})} 
                            className="w-4 h-4 text-indigo-600 rounded" 
                        />
                        <div>
                            <span className="text-xs text-indigo-950 font-bold block">{dir === 'rtl' ? 'حساب فردي / مستثنى من إجمالي عدد الموظفين وجدول التدوير' : 'Individual Account (Excluded from Headcount & Rotation)'}</span>
                            <span className="text-[10px] text-indigo-700 block">{dir === 'rtl' ? 'يُستخدم للحسابات الخاصة مثل حاسبة القسطرة أو الأدوات المستقلة' : 'Used for specialized accounts like Cath Lab calculator or standalone tools'}</span>
                        </div>
                    </label>

                    <label className="flex items-center gap-2 p-2 bg-slate-50 rounded-lg cursor-pointer">
                        <input type="checkbox" checked={editForm.isHidden || false} onChange={e => setEditForm({...editForm, isHidden: e.target.checked})} className="w-4 h-4 text-blue-600 rounded" />
                        <span className="text-xs text-slate-500 font-bold">Hide from lists (Secret Mode)</span>
                    </label>

                    <div className="border-t border-slate-100 pt-4">
                        <label className="text-xs font-bold text-slate-500 block mb-3">Permissions {authRole !== UserRole.ADMIN && <span className="text-red-500 font-normal">(View Only)</span>}</label>
                        <div className="grid grid-cols-2 gap-2">
                            {ALL_PERMISSIONS.map(p => (
                                <button
                                    key={p.key}
                                    onClick={() => togglePermission(p.key)}
                                    disabled={authRole !== UserRole.ADMIN}
                                    className={`px-3 py-2 rounded-lg text-xs font-bold text-left flex items-center justify-between border transition-all ${
                                        editForm.permissions?.includes(p.key) 
                                        ? 'bg-blue-50 text-blue-700 border-blue-200' 
                                        : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                                    } ${authRole !== UserRole.ADMIN ? 'opacity-70 cursor-not-allowed' : ''}`}
                                >
                                    <span>{p.label}</span>
                                    {editForm.permissions?.includes(p.key) && <i className="fas fa-check"></i>}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                        <button onClick={handleUpdateUser} className="flex-1 bg-slate-900 hover:bg-slate-800 text-white py-3 rounded-xl font-bold shadow-lg cursor-pointer">حفظ التغييرات</button>
                        {editForm.id && (
                            <button
                                type="button"
                                onClick={() => {
                                    const target = users.find(u => u.id === editForm.id);
                                    if (target) {
                                        setIsEditModalOpen(false);
                                        handleDeleteUser(target);
                                    }
                                }}
                                className="sm:w-auto px-4 py-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                                title="حذف الموظف ونقله مباشرة إلى الأرشيف"
                            >
                                <i className="fas fa-box-archive"></i>
                                <span>حذف ونقل للأرشيف</span>
                            </button>
                        )}
                    </div>
                </div>
            </Modal>

            {/* Link/QR Modal */}
            <Modal isOpen={isLinkModalOpen} onClose={() => { setIsLinkModalOpen(false); setIsEditModalOpen(true); setIsScanning(false); }} title="Add Document Link">
                <div className="space-y-4">
                    <div>
                        <label className="text-xs font-bold text-slate-500 block mb-1">Document Category</label>
                        <select 
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-bold" 
                            value={linkData.category}
                            onChange={(e) => setLinkData({...linkData, category: e.target.value as any})}
                        >
                            <option value="registration">Registration</option>
                            <option value="license">License</option>
                            <option value="nrrc">NRRC Certificate (RSO)</option>
                            <option value="general">General / Other</option>
                        </select>
                    </div>
                    <div>
                        <label className="text-xs font-bold text-slate-500 block mb-1">Document Name</label>
                        <input 
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm" 
                            placeholder="e.g. SCFHS Card"
                            value={linkData.name}
                            onChange={(e) => setLinkData({...linkData, name: e.target.value})}
                        />
                    </div>
                    
                    {/* NEW: Expiry Date Field */}
                    <div>
                        <label className="text-xs font-bold text-slate-500 block mb-1">Expiry Date (Optional)</label>
                        <input 
                            type="date"
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm" 
                            value={linkData.expiryDate}
                            onChange={(e) => setLinkData({...linkData, expiryDate: e.target.value})}
                        />
                    </div>
                    
                    <div>
                        <label className="text-xs font-bold text-slate-500 block mb-1">URL (Link)</label>
                        <div className="flex gap-2">
                            <input 
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm" 
                                placeholder="https://..."
                                value={linkData.url}
                                onChange={(e) => setLinkData({...linkData, url: e.target.value})}
                            />
                            <button 
                                onClick={() => setIsScanning(!isScanning)} 
                                className={`px-3 rounded-xl border ${isScanning ? 'bg-red-50 text-red-600 border-red-200' : 'bg-slate-100 text-slate-600 border-slate-200'}`}
                            >
                                <i className={`fas ${isScanning ? 'fa-stop' : 'fa-qrcode'}`}></i>
                            </button>
                        </div>
                    </div>

                    {isScanning && (
                        <div className="bg-slate-100 rounded-xl overflow-hidden relative h-64 w-full border border-slate-300">
                            <div className="absolute inset-0 flex items-center justify-center text-slate-400">
                                <span className="animate-pulse">جار تشغيل الكاميرا...</span>
                            </div>
                            <div id="reader" className="w-full h-full relative z-10"></div>
                        </div>
                    )}

                    <div className="flex gap-2 justify-end pt-4">
                        <button onClick={() => { setIsLinkModalOpen(false); setIsEditModalOpen(true); }} className="px-4 py-2 rounded-lg bg-slate-100 text-slate-600 text-xs font-bold">Cancel</button>
                        <button onClick={handleAddLink} className="px-6 py-2 rounded-lg bg-blue-600 text-white text-xs font-bold shadow-md hover:bg-blue-700">Add Link</button>
                    </div>
                </div>
            </Modal>

            {/* Category List Modal (New Colorful Card Layout) */}
            <Modal isOpen={isCategoryModalOpen} onClose={() => setIsCategoryModalOpen(false)} title={`${selectedCategoryTitle} List`} maxWidth="max-w-4xl">
                <div className="grid grid-cols-1 gap-6 max-h-[60vh] overflow-y-auto pr-2 pb-4 custom-scrollbar">
                    {derivedCategoryUsers.length === 0 ? (
                        <div className="col-span-1 text-center py-12 bg-slate-50 rounded-xl border border-dashed border-slate-200 text-slate-400">
                            <i className="fas fa-user-slash text-4xl mb-3 opacity-50"></i>
                            <p>No employees in this category.</p>
                        </div>
                    ) : (
                        derivedCategoryUsers.map(user => (
                            <div key={user.id} className={`group relative ${selectedCategoryTheme} rounded-[24px] p-6 shadow-lg hover:shadow-2xl transition-all duration-300 border border-white/20 overflow-hidden`}>
                                
                                {/* Background Decorative Icon */}
                                <div className="absolute -right-6 -bottom-6 text-[120px] text-white opacity-10 pointer-events-none rotate-12">
                                    <i className={`fas ${JOB_CATEGORIES.find(c => c.id === user.jobCategory)?.icon || 'fa-user'}`}></i>
                                </div>

                                {/* Header Section */}
                                <div className="flex flex-col md:flex-row gap-6 items-start relative z-10">
                                    <div className="relative shrink-0">
                                        <div className="w-20 h-20 rounded-full p-1 bg-white/20 backdrop-blur-sm shadow-inner">
                                            <img 
                                                src={getAvatar(user)} 
                                                alt={user.name} 
                                                className="w-full h-full rounded-full object-cover bg-white shadow-md" 
                                                referrerPolicy="no-referrer"
                                            />
                                        </div>
                                        <div className="absolute -bottom-2 -right-2 w-8 h-8 rounded-full flex items-center justify-center text-sm text-slate-700 shadow-lg border-2 border-white bg-white">
                                            <i className={`fas ${JOB_CATEGORIES.find(c => c.id === user.jobCategory)?.icon || 'fa-user'}`}></i>
                                        </div>
                                    </div>
                                    
                                    <div className="flex-1 w-full">
                                        <div className="flex justify-between items-start">
                                            <div>
                                                <h3 className="font-black text-white text-2xl leading-tight drop-shadow-md flex items-center gap-2">
                                                    {user.name}
                                                </h3>
                                                <p className="text-white/80 font-bold text-sm mb-1 flex items-center gap-2">
                                                    <i className="fas fa-envelope opacity-70"></i> {user.email}
                                                </p>
                                                {user.departmentId && (
                                                    <p className="text-white/90 font-medium text-xs mb-3 flex items-center gap-2 bg-black/20 w-fit px-2 py-1 rounded-md">
                                                        <i className="fas fa-building opacity-70"></i> 
                                                        {departments.find(d => d.id === user.departmentId)?.name || 'Unknown Dept'}
                                                    </p>
                                                )}
                                            </div>
                                            <button 
                                                onClick={() => { setIsCategoryModalOpen(false); openEditModal(user); }}
                                                className="w-10 h-10 rounded-full bg-white/20 hover:bg-white text-white hover:text-slate-800 transition-all shadow-lg backdrop-blur-md flex items-center justify-center border border-white/30"
                                            >
                                                <i className="fas fa-pen"></i>
                                            </button>
                                        </div>
                                        
                                        {/* Info Pills Row */}
                                        <div className="flex flex-wrap gap-2 mb-4">
                                            {/* Employee Number Pill */}
                                            {user.employeeNumber && (
                                                <span className="flex items-center gap-1 text-[11px] font-black px-3 py-1 bg-amber-400 text-slate-900 rounded-full border border-amber-300 shadow-sm font-bold">
                                                    <i className="fas fa-id-badge"></i> الرقم الوظيفي: {user.employeeNumber}
                                                </span>
                                            )}

                                             {/* Specialty Pill */}
                                             <span className="flex items-center gap-1 text-[11px] font-black px-3 py-1 bg-white/20 text-white rounded-full border border-white/30 backdrop-blur-md shadow-sm">
                                                <i className="fas fa-briefcase"></i> {JOB_CATEGORIES.find(c => c.id === user.jobCategory)?.title || user.jobCategory || 'Staff'}
                                            </span>

                                            {/* Role Pill */}
                                            {user.role === 'manager' ? (
                                                <span className="flex items-center gap-1 text-[11px] font-black px-3 py-1 bg-blue-500 text-white rounded-full border border-blue-300 shadow-md">
                                                    <i className="fas fa-user-tie text-cyan-200"></i> {dir === 'rtl' ? 'مدير القسم (Manager)' : 'Department Manager'}
                                                </span>
                                            ) : (user.role === 'supervisor' || (user as any).isSupervisor) ? (
                                                <span className="flex items-center gap-1 text-[11px] font-black px-3 py-1 bg-amber-400 text-slate-900 rounded-full border border-amber-300 shadow-md">
                                                    <i className="fas fa-crown text-amber-900"></i> {dir === 'rtl' ? 'مشرف القسم (Supervisor)' : 'Department Supervisor'}
                                                </span>
                                            ) : user.role === 'admin' ? (
                                                <span className="flex items-center gap-1 text-[11px] font-black px-3 py-1 bg-purple-600 text-white rounded-full border border-purple-300 shadow-md">
                                                    <i className="fas fa-shield-alt text-yellow-300"></i> {dir === 'rtl' ? 'مسؤول النظام (Admin)' : 'System Admin'}
                                                </span>
                                            ) : (
                                                <span className="flex items-center gap-1 text-[11px] font-black px-3 py-1 bg-white/20 text-white rounded-full border border-white/30 backdrop-blur-md shadow-sm">
                                                    <i className="fas fa-user-tag"></i> {user.role === 'custody_clerk' ? 'توزيع العهد' : user.role}
                                                </span>
                                            )}

                                            {/* Individual Account Pill */}
                                            {(user.isIndividualAccount || user.excludeFromCount || user.role === 'cath_lab') && (
                                                <span className="flex items-center gap-1 text-[11px] font-black px-3 py-1 bg-amber-400 text-slate-900 rounded-full border border-amber-300 shadow-md font-bold">
                                                    <i className="fas fa-calculator"></i> حساب فردي / مخصص
                                                </span>
                                            )}

                                            {/* Nationality Pill */}
                                            {user.nationality && (
                                                <span className="flex items-center gap-1 text-[11px] font-black px-3 py-1 bg-white/20 text-white rounded-full border border-white/30 backdrop-blur-md shadow-sm">
                                                    <i className="fas fa-globe"></i> {user.nationality}
                                                </span>
                                            )}

                                            {/* Hire Date Pill */}
                                            {user.hireDate && (
                                                <span className="flex items-center gap-1 text-[11px] font-black px-3 py-1 bg-white/20 text-white rounded-full border border-white/30 backdrop-blur-md shadow-sm">
                                                    <i className="fas fa-calendar-alt"></i> {calculateDuration(user.hireDate)}
                                                </span>
                                            )}
                                            
                                            {user.phone && (
                                                <span className="flex items-center gap-1 text-[11px] font-black px-3 py-1 bg-white/20 text-white rounded-full border border-white/30 backdrop-blur-md shadow-sm">
                                                    <i className="fas fa-phone"></i> {user.phone}
                                                </span>
                                            )}
                                        </div>

                                        {/* Certificates Section (Glass Cards) */}
                                        <div className="bg-white/10 backdrop-blur-md rounded-2xl p-4 border border-white/20 shadow-inner">
                                            <p className="text-[10px] font-black text-white/70 uppercase tracking-widest mb-3 flex items-center gap-2">
                                                <i className="fas fa-shield-alt"></i> Compliance & Documents
                                            </p>
                                            
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                                                {/* License Card */}
                                                <div className="bg-white rounded-xl p-3 shadow-lg border-l-4 border-emerald-500 relative overflow-hidden group/card">
                                                    <div className="flex items-center justify-between mb-2 relative z-10">
                                                        <span className="text-xs font-black text-slate-700 flex items-center gap-2">
                                                            <div className="w-6 h-6 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600"><i className="fas fa-id-card"></i></div>
                                                            License
                                                        </span>
                                                        {getDocumentLink(user, 'license', 'View')}
                                                    </div>
                                                    <div className="mt-1 pl-8">
                                                        {getExpiryStatusBadge(user, 'licenseExpiry', 'Exp')}
                                                    </div>
                                                </div>

                                                {/* Registration Card */}
                                                <div className="bg-white rounded-xl p-3 shadow-lg border-l-4 border-blue-500 relative overflow-hidden group/card">
                                                    <div className="flex items-center justify-between mb-2 relative z-10">
                                                        <span className="text-xs font-black text-slate-700 flex items-center gap-2">
                                                            <div className="w-6 h-6 rounded-full bg-blue-100 flex items-center justify-center text-blue-600"><i className="fas fa-file-contract"></i></div>
                                                            Registration
                                                        </span>
                                                        {getDocumentLink(user, 'registration', 'View')}
                                                    </div>
                                                    <div className="mt-1 pl-8">
                                                        {getExpiryStatusBadge(user, 'registrationExpiry', 'Exp')}
                                                    </div>
                                                </div>

                                                {/* NRRC – RSO Only */}
                                                {user.jobCategory === 'rso' && (
                                                    <div className="bg-white rounded-xl p-3 shadow-lg border-l-4 border-purple-500 relative overflow-hidden group/card sm:col-span-2">
                                                        <div className="flex items-center justify-between mb-2 relative z-10">
                                                            <span className="text-xs font-black text-slate-700 flex items-center gap-2">
                                                                <div className="w-6 h-6 rounded-full bg-purple-100 flex items-center justify-center text-purple-600"><i className="fas fa-radiation"></i></div>
                                                                NRRC Certificate
                                                            </span>
                                                            {getDocumentLink(user, 'nrrc', 'View')}
                                                        </div>
                                                        <div className="mt-1 pl-8">
                                                            {getExpiryStatusBadge(user, 'nrrcExpiry', 'Exp')}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                            
                                            {/* GENERAL / OTHER DOCUMENTS SECTION */}
                                            {(() => {
                                                const generalDocs = user.documents?.filter(d => 
                                                    d.category === 'general' || 
                                                    (d.category !== 'license' && d.category !== 'registration' && d.category !== 'nrrc')
                                                ) || [];

                                                if (generalDocs.length === 0) return null;

                                                return (
                                                    <div className="mt-3 pt-3 border-t border-white/10">
                                                        <div className="flex flex-wrap gap-2">
                                                            {generalDocs.map((doc, idx) => (
                                                                <a 
                                                                    key={idx}
                                                                    href={doc.url} 
                                                                    target="_blank" 
                                                                    rel="noreferrer"
                                                                    className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-[10px] font-bold bg-white/20 text-white hover:bg-white hover:text-slate-800 transition-all border border-white/30 shadow-sm backdrop-blur-sm"
                                                                    title={doc.name}
                                                                >
                                                                    <i className={`fas ${doc.type === 'link' ? 'fa-link' : 'fa-file-alt'}`}></i> 
                                                                    <span className="truncate max-w-[120px]">{doc.name}</span>
                                                                </a>
                                                            ))}
                                                        </div>
                                                    </div>
                                                );
                                            })()}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </Modal>

            {/* Map Modal */}
            <Modal isOpen={showMapModal} onClose={() => setShowMapModal(false)} title="Live Location Result">
                {checkResult && (
                    <div className="space-y-4 p-2">
                        <div className="text-center mb-2">
                        <h3 className="text-xl font-black text-slate-800">{checkResult.userName}</h3>
                        <span className="text-xs text-slate-500 uppercase tracking-widest">Location Verified</span>
                    </div>

                    <div className="bg-emerald-50 text-emerald-800 p-3 rounded-xl text-center font-bold text-sm border border-emerald-100">
                        Check Completed at {checkResult.completedAt?.toDate().toLocaleTimeString()}
                    </div>
                                
                        <div className="w-full h-[400px] bg-slate-100 rounded-xl overflow-hidden border border-slate-200 shadow-inner">
                            <iframe 
                                width="100%" 
                                height="100%" 
                                frameBorder="0" 
                                scrolling="no" 
                                marginHeight={0} 
                                marginWidth={0} 
                                src={`https://maps.google.com/maps?q=${checkResult.locationLat},${checkResult.locationLng}&hl=en&z=15&output=embed`}
                                title="Location Map"
                            ></iframe>
                        </div>
                        <div className="flex justify-center">
                            <a 
                                href={`https://www.google.com/maps/search/?api=1&query=${checkResult.locationLat},${checkResult.locationLng}`} 
                                target="_blank" 
                                rel="noreferrer"
                                className="text-blue-600 hover:underline text-xs font-bold flex items-center gap-1"
                            >
                                <i className="fas fa-external-link-alt"></i> Open in Google Maps
                            </a>
                        </div>
                        <div className="text-center text-xs text-slate-400">
                            Accuracy: ~{checkResult.accuracy?.toFixed(0)}m
                        </div>
                    </div>
                )}
            </Modal>
            
            {/* CORS Help Modal */}
            <Modal isOpen={showCorsHelp} onClose={() => setShowCorsHelp(false)} title="إعدادات الخادم مطلوبة (CORS)">
                <div className="space-y-4">
                    <div className="bg-amber-50 p-4 rounded-xl border border-amber-200 text-amber-900 text-sm">
                        <p className="font-bold flex items-center gap-2"><i className="fas fa-exclamation-triangle"></i> لماذا تظهر هذه الصفحة؟</p>
                        <p className="mt-2 text-xs">
                            نعتذر عن الإزعاج. قواعد البيانات (Firestore) تعمل لأنها نصوص فقط، أما <b>رفع الملفات (Storage)</b> فيتطلب إعدادات أمان خاصة من جوجل (CORS) للسماح للمتصفح برفع الملفات إلى خادم خارجي.
                        </p>
                        <p className="mt-1 text-xs font-bold">هذا الإعداد يتم مرة واحدة فقط للمشروع الجديد.</p>
                    </div>
                    
                    <div className="space-y-3">
                        <p className="text-sm font-bold text-slate-700">لحل المشكلة نهائياً، يرجى اتباع الخطوات التالية:</p>
                        
                        <div className="bg-amber-50 p-3 rounded-lg border border-amber-200">
                            <span className="text-xs font-bold text-amber-800 uppercase block mb-1">خطوة هامة جداً: تفعيل التخزين أولاً</span>
                            <p className="text-xs text-amber-900 mb-2">
                                إذا ظهر لك خطأ <span className="font-mono bg-amber-100 px-1">404 The specified bucket does not exist</span>، فهذا يعني أنك لم تفعل خدمة التخزين بعد.
                            </p>
                            <a href="https://console.firebase.google.com/project/radiology-inventory/storage" target="_blank" rel="noreferrer" className="text-amber-700 hover:underline text-xs font-bold flex items-center gap-1">
                                <i className="fas fa-database"></i> اضغط هنا واضغط على "Get Started" لإنشاء الـ Bucket
                            </a>
                            
                            <div className="mt-3 pt-3 border-t border-amber-200">
                                <p className="text-[10px] font-bold text-amber-900 mb-1">واجهت خطأ "Unknown Error" في الموقع؟</p>
                                <p className="text-[10px] text-amber-800 mb-2">لا تقلق، يمكنك إنشاؤه يدوياً. انسخ هذا الأمر وضعه في Cloud Shell قبل أمر الـ CORS:</p>
                                <div className="bg-white/50 p-2 rounded font-mono text-[10px] text-amber-900 select-all border border-amber-200" dir="ltr">
                                    gsutil mb -l us-central1 gs://radiology-inventory.appspot.com
                                </div>
                            </div>
                        </div>

                        <div className="bg-slate-100 p-3 rounded-lg border border-slate-200">
                            <span className="text-xs font-bold text-slate-500 uppercase block mb-1">الخطوة 1: فتح Cloud Shell</span>
                            <a href="https://ssh.cloud.google.com/cloudshell/editor?project=radiology-inventory" target="_blank" rel="noreferrer" className="text-purple-600 hover:underline text-xs font-bold flex items-center gap-1">
                                <i className="fas fa-terminal"></i> اضغط هنا لفتح Cloud Shell مباشرة
                            </a>
                        </div>

                        <div className="bg-slate-900 text-green-400 p-4 rounded-xl font-mono text-[10px] overflow-x-auto" dir="ltr">
                            <p className="text-slate-400 mb-2"># الخطوة 2: انسخ هذا الكود بالكامل والصقه في الـ Terminal واضغط Enter:</p>
                            <div className="select-all whitespace-pre-wrap break-all">
                                {`echo '[{"origin": ["*"],"method": ["GET", "POST", "PUT", "DELETE", "HEAD", "OPTIONS"],"maxAgeSeconds": 3600}]' > cors.json && gsutil cors set cors.json gs://radiology-inventory.appspot.com`}
                            </div>
                        </div>
                        
                        <div className="mt-2 p-2 bg-blue-50 rounded border border-blue-100">
                            <p className="text-[10px] text-blue-800 font-bold mb-1">
                                <i className="fas fa-info-circle"></i> هام لمستخدمي الخطة المجانية (Spark):
                            </p>
                            <p className="text-[10px] text-blue-800 mb-2">
                                إذا ظهر لك خطأ <span className="font-mono bg-blue-100 px-1">Billing account disabled</span> عند محاولة إنشاء الـ Bucket بالأوامر، فهذا طبيعي لأن جوجل تمنع الإنشاء اليدوي للحسابات المجانية.
                            </p>
                            <p className="text-[10px] text-blue-800 mb-2 font-bold">
                                الحل الوحيد هو إنشاؤه من خلال Firebase Console. إذا واجهت "Unknown Error":
                            </p>
                            <ul className="list-disc list-inside text-[10px] text-blue-800 space-y-1">
                                <li>جرب تحديث الصفحة (Refresh) والمحاولة مجدداً.</li>
                                <li>جرب فتح الرابط في <b>متصفح خفي (Incognito)</b>.</li>
                                <li>تأكد من تعطيل أي مانع إعلانات (AdBlock).</li>
                            </ul>
                            <div className="flex flex-col gap-2 mt-2">
                                <a href="https://console.firebase.google.com/project/radiology-inventory/storage" target="_blank" rel="noreferrer" className="text-blue-700 hover:underline text-xs font-bold flex items-center gap-1">
                                    <i className="fas fa-external-link-alt"></i> المحاولة عبر Firebase Console (الحل الوحيد)
                                </a>
                                
                                <div className="bg-red-50 p-2 rounded border border-red-100 mt-1">
                                    <p className="text-[10px] font-bold text-red-800 mb-1">
                                        <i className="fas fa-times-circle"></i> لا يمكن الإنشاء من Google Cloud Console للحسابات المجانية.
                                    </p>
                                    <p className="text-[10px] text-red-800">
                                        يجب أن تنجح في إنشائه من Firebase Console لتجاوز خطأ "Unknown Error". جرب الحلول التالية:
                                    </p>
                                    <ul className="list-decimal list-inside text-[10px] text-red-800 mt-1 space-y-1 font-bold">
                                        <li>افتح الرابط من <u>الموبايل</u> (غالباً ينجح).</li>
                                        <li>استخدم متصفح <u>Edge</u> أو <u>Safari</u> بدلاً من Chrome.</li>
                                        <li>تأكد من إغلاق أي VPN.</li>
                                    </ul>
                                </div>
                            </div>
                        </div>
                        
                        <p className="text-xs text-slate-400 mt-2">تنويه: هذا الإعداد يتم مرة واحدة فقط للمشروع.</p>
                    </div>

                    <button onClick={() => setShowCorsHelp(false)} className="w-full bg-slate-800 text-white py-3 rounded-xl font-bold">
                        حسناً، فهمت
                    </button>
                </div>
            </Modal>

            {/* Admin Bulk Password Management Modal */}
            {authRole?.toLowerCase() === UserRole.ADMIN.toLowerCase() && (
                <Modal
                    isOpen={isBulkPasswordModalOpen}
                    onClose={() => !bulkProcessing && setIsBulkPasswordModalOpen(false)}
                    title="إدارة وتغيير كلمات المرور لجميع الموظفين"
                >
                    {(() => {
                        const eligibleUsers = users.filter((u) => {
                            if (u.id === currentAdminId) return false;
                            if (bulkPasswordDeptFilter !== 'all' && !isUserInDepartment(u, bulkPasswordDeptFilter)) return false;
                            if (bulkPasswordSearch.trim()) {
                                const q = bulkPasswordSearch.trim().toLowerCase();
                                return (
                                    (u.name || '').toLowerCase().includes(q) ||
                                    (u.email || '').toLowerCase().includes(q) ||
                                    (u.employeeNumber || '').toLowerCase().includes(q)
                                );
                            }
                            return true;
                        });

                        const selectedEligibleCount = eligibleUsers.filter(u => bulkSelectedUserIds.includes(u.id)).length;
                        const allEligibleSelected = eligibleUsers.length > 0 && selectedEligibleCount === eligibleUsers.length;

                        const toggleSelectAllEligible = () => {
                            const eligibleIds = eligibleUsers.map(u => u.id);
                            if (allEligibleSelected) {
                                setBulkSelectedUserIds(prev => prev.filter(id => !eligibleIds.includes(id)));
                            } else {
                                setBulkSelectedUserIds(prev => Array.from(new Set([...prev, ...eligibleIds])));
                            }
                        };

                        const handleExecuteBulkPasswordAction = async () => {
                            const targets = users.filter(u => bulkSelectedUserIds.includes(u.id));
                            if (targets.length === 0) {
                                setBulkStatusReport({ type: 'warning', text: 'يرجى تحديد موظف واحد على الأقل.' });
                                return;
                            }
                            if (bulkPasswordMode === 'direct_set' && (!bulkUnifiedPassword || bulkUnifiedPassword.length < 6)) {
                                setBulkStatusReport({ type: 'warning', text: 'يجب إدخال كلمة مرور موحدة لا تقل عن 6 أحرف للتعيين المباشر.' });
                                return;
                            }

                            setBulkProcessing(true);
                            setBulkStatusReport(null);

                            try {
                                if (bulkPasswordMode === 'reset_link') {
                                    let sentCount = 0;
                                    let noEmailCount = 0;
                                    let failedCount = 0;

                                    for (const target of targets) {
                                        if (!target.email || !target.email.includes('@')) {
                                            noEmailCount++;
                                            continue;
                                        }
                                        try {
                                            await sendPasswordResetEmail(auth, target.email);
                                            if (bulkNotifyInApp) {
                                                await writePasswordNotification(
                                                    target,
                                                    'طلب إعادة تعيين كلمة المرور من الإدارة',
                                                    `أرسلت الإدارة رابط إعادة تعيين كلمة المرور إلى بريدك (${target.email}). يرجى فتح الرابط وتعيين كلمة مرور جديدة خاصة بك.`
                                                );
                                            }
                                            sentCount++;
                                        } catch {
                                            failedCount++;
                                        }
                                    }

                                    setBulkStatusReport({
                                        type: sentCount > 0 && failedCount === 0 ? 'success' : 'warning',
                                        text: `تم إرسال رابط التعيين${bulkNotifyInApp ? ' والإشعار' : ''} لعدد ${sentCount} موظف.${noEmailCount ? ` (${noEmailCount} بدون بريد صالح)` : ''}${failedCount ? ` (${failedCount} تعذر الإرسال)` : ''}`,
                                    });
                                } else {
                                    const res = await callAdminSetPasswordsApi(
                                        targets.map(u => ({ uid: u.id, newPassword: bulkUnifiedPassword }))
                                    );
                                    if (!res.ok) {
                                        if (res.data?.code === 'SERVICE_ACCOUNT_MISSING') {
                                            setBulkStatusReport({
                                                type: 'warning',
                                                text: 'التغيير المباشر على الخادم غير مفعل حالياً لعدم توفر بيانات حساب الخدمة. يمكنك التبديل إلى خيار "إرسال رابط إعادة تعيين رسمي + إشعار" أعلاه لتنفيذ التغيير لجميع الموظفين فوراً وبأمان.',
                                            });
                                        } else {
                                            setBulkStatusReport({
                                                type: 'error',
                                                text: res.data?.error || 'تعذر تنفيذ التحديث المباشر على الخادم.',
                                            });
                                        }
                                        return;
                                    }

                                    const results: Array<{ uid: string; ok: boolean }> = res.data?.results || [];
                                    let updatedCount = 0;
                                    let failedCount = 0;
                                    for (const item of results) {
                                        if (item.ok) {
                                            updatedCount++;
                                            if (bulkNotifyInApp) {
                                                const u = targets.find(tUser => tUser.id === item.uid);
                                                if (u) {
                                                    await writePasswordNotification(
                                                        u,
                                                        'تم تحديث كلمة المرور بواسطة الإدارة',
                                                        `قام المسؤول الإداري بتحديث كلمة المرور الخاصة بحسابك. يمكنك تسجيل الدخول الآن بكلمة المرور الجديدة المبلغة من الإدارة وتغييرها من ملفك الشخصي.`
                                                    );
                                                }
                                            }
                                        } else {
                                            failedCount++;
                                        }
                                    }

                                    setBulkStatusReport({
                                        type: updatedCount > 0 && failedCount === 0 ? 'success' : 'warning',
                                        text: `تم تحديث كلمة المرور مباشرة لعدد ${updatedCount} موظف${bulkNotifyInApp ? ' مع إرسال الإشعارات' : ''}.${failedCount ? ` (${failedCount} فشل)` : ''}`,
                                    });
                                    if (updatedCount > 0) setBulkUnifiedPassword('');
                                }
                            } catch (err: any) {
                                setBulkStatusReport({ type: 'error', text: err?.message || 'حدث خطأ أثناء التنفيذ.' });
                            } finally {
                                setBulkProcessing(false);
                            }
                        };

                        return (
                            <div className="space-y-4 max-h-[82vh] overflow-y-auto p-1" dir="rtl">
                                {/* Mode Switcher */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() => setBulkPasswordMode('reset_link')}
                                        className={`p-3 rounded-xl border text-right transition-all cursor-pointer ${
                                            bulkPasswordMode === 'reset_link'
                                                ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-500 ring-2 ring-blue-500/20'
                                                : (isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200')
                                        }`}
                                    >
                                        <div className="font-black text-xs text-blue-700 dark:text-blue-300 flex items-center gap-2">
                                            <i className="fas fa-envelope-open-text"></i>
                                            <span>رابط إعادة تعيين رسمي + إشعار (موصى به)</span>
                                        </div>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                                            يرسل رابطاً آمناً لبريد كل موظف لتعيين كلمته مع إشعار فوري داخل التطبيق.
                                        </p>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setBulkPasswordMode('direct_set')}
                                        className={`p-3 rounded-xl border text-right transition-all cursor-pointer ${
                                            bulkPasswordMode === 'direct_set'
                                                ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-500 ring-2 ring-amber-500/20'
                                                : (isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200')
                                        }`}
                                    >
                                        <div className="font-black text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
                                            <i className="fas fa-user-lock"></i>
                                            <span>تعيين كلمة مرور موحدة مباشرة + إشعار</span>
                                        </div>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                                            يفرض كلمة مرور جديدة موحدة عبر الخادم للمحددين ويرسل لهم إشعاراً فورياً.
                                        </p>
                                    </button>
                                </div>

                                {/* Direct Password Input when direct_set */}
                                {bulkPasswordMode === 'direct_set' && (
                                    <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-2">
                                        <label className="text-xs font-bold text-amber-900 dark:text-amber-300 block">
                                            كلمة المرور الموحدة الجديدة (6 أحرف على الأقل)
                                        </label>
                                        <div className="relative">
                                            <input
                                                type={bulkShowPassword ? 'text' : 'password'}
                                                value={bulkUnifiedPassword}
                                                onChange={(e) => setBulkUnifiedPassword(e.target.value)}
                                                placeholder="أدخل كلمة المرور الجديدة للمحددين..."
                                                className={`w-full ${isDark ? 'bg-slate-800 border-slate-600 text-white' : 'bg-white border-amber-300 text-slate-800'} border rounded-xl p-2.5 pl-9 text-xs font-bold outline-none`}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setBulkShowPassword(v => !v)}
                                                className="absolute left-3 top-2.5 text-slate-400 hover:text-slate-600 text-xs"
                                            >
                                                <i className={`fas ${bulkShowPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {/* Notify Toggle */}
                                <label className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer ${isDark ? 'bg-slate-800/70 border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                                    <div className="flex items-center gap-2 text-xs font-bold">
                                        <i className="fas fa-bell text-amber-500"></i>
                                        <span>إرسال إشعار داخل التطبيق لكل موظف مشمول بالتغيير</span>
                                    </div>
                                    <input
                                        type="checkbox"
                                        checked={bulkNotifyInApp}
                                        onChange={(e) => setBulkNotifyInApp(e.target.checked)}
                                        className="w-4 h-4 accent-blue-600 rounded"
                                    />
                                </label>

                                {/* Filter + Select All Bar */}
                                <div className="flex flex-wrap items-center gap-2">
                                    <input
                                        type="text"
                                        value={bulkPasswordSearch}
                                        onChange={(e) => setBulkPasswordSearch(e.target.value)}
                                        placeholder="بحث بالاسم أو البريد أو الرقم الوظيفي..."
                                        className={`flex-1 min-w-[180px] ${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-800'} border rounded-xl px-3 py-2 text-xs font-bold outline-none`}
                                    />
                                    <select
                                        value={bulkPasswordDeptFilter}
                                        onChange={(e) => setBulkPasswordDeptFilter(e.target.value)}
                                        className={`${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-800'} border rounded-xl px-3 py-2 text-xs font-bold outline-none`}
                                    >
                                        <option value="all">جميع الأقسام</option>
                                        {departments.map(d => (
                                            <option key={d.id} value={d.id}>{d.name}</option>
                                        ))}
                                    </select>
                                    <button
                                        type="button"
                                        onClick={toggleSelectAllEligible}
                                        className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer"
                                    >
                                        {allEligibleSelected ? 'إلغاء تحديد الكل' : `تحديد الكل (${eligibleUsers.length})`}
                                    </button>
                                </div>

                                {/* Employee Checklist */}
                                <div className={`border rounded-xl max-h-60 overflow-y-auto divide-y ${isDark ? 'border-slate-700 divide-slate-800 bg-slate-900/50' : 'border-slate-200 divide-slate-100 bg-white'}`}>
                                    {eligibleUsers.length === 0 ? (
                                        <div className="p-6 text-center text-xs text-slate-400 font-bold">
                                            لا يوجد موظفون مطابقون للبحث.
                                        </div>
                                    ) : (
                                        eligibleUsers.map(emp => {
                                            const checked = bulkSelectedUserIds.includes(emp.id);
                                            const deptName = departments.find(d => d.id === emp.departmentId)?.name || '—';
                                            return (
                                                <label
                                                    key={emp.id}
                                                    className={`flex items-center justify-between p-2.5 px-3 cursor-pointer transition-colors ${checked ? (isDark ? 'bg-blue-950/30' : 'bg-blue-50/70') : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}
                                                >
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            onChange={() => {
                                                                setBulkSelectedUserIds(prev =>
                                                                    prev.includes(emp.id)
                                                                        ? prev.filter(id => id !== emp.id)
                                                                        : [...prev, emp.id]
                                                                );
                                                            }}
                                                            className="w-4 h-4 accent-blue-600 rounded shrink-0"
                                                        />
                                                        <div className="min-w-0">
                                                            <div className="text-xs font-black truncate">{emp.name}</div>
                                                            <div className="text-[10px] text-slate-500 truncate">
                                                                {emp.email || 'بدون بريد'} • {deptName}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                                                        {emp.role}
                                                    </span>
                                                </label>
                                            );
                                        })
                                    )}
                                </div>

                                {bulkStatusReport && (
                                    <div
                                        className={`p-3 rounded-xl text-xs font-bold leading-relaxed border ${
                                            bulkStatusReport.type === 'success'
                                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
                                                : bulkStatusReport.type === 'warning'
                                                ? 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300'
                                                : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300'
                                        }`}
                                    >
                                        {bulkStatusReport.text}
                                    </div>
                                )}

                                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-700">
                                    <span className="text-xs font-bold text-slate-500">
                                        المحدد حالياً: <strong className="text-blue-600">{bulkSelectedUserIds.length}</strong> موظف
                                    </span>
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            disabled={bulkProcessing}
                                            onClick={() => setIsBulkPasswordModalOpen(false)}
                                            className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                                        >
                                            إغلاق
                                        </button>
                                        <button
                                            type="button"
                                            disabled={bulkProcessing || bulkSelectedUserIds.length === 0}
                                            onClick={handleExecuteBulkPasswordAction}
                                            className="px-5 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 disabled:opacity-50 text-white shadow-md flex items-center gap-2 cursor-pointer"
                                        >
                                            {bulkProcessing ? <i className="fas fa-spinner fa-spin"></i> : <i className="fas fa-paper-plane"></i>}
                                            <span>
                                                {bulkPasswordMode === 'reset_link'
                                                    ? `إرسال رابط تعيين + إشعار (${bulkSelectedUserIds.length})`
                                                    : `تعيين كلمة المرور وإشعار (${bulkSelectedUserIds.length})`}
                                            </span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    })()}
                </Modal>
            )}

            {/* Admin Bulk Email Management Modal */}
            {authRole?.toLowerCase() === UserRole.ADMIN.toLowerCase() && (
                <Modal
                    isOpen={isBulkEmailModalOpen}
                    onClose={() => !bulkEmailProcessing && setIsBulkEmailModalOpen(false)}
                    title="تعديل وتحديث البريد الإلكتروني للموظفين (قاعدة البيانات + الدخول)"
                >
                    {(() => {
                        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
                        const changedEntries = users
                            .map(u => {
                                const draft = (bulkEmailEdits[u.id] ?? u.email ?? '').trim().toLowerCase();
                                const orig = (u.email || '').trim().toLowerCase();
                                return { user: u, newEmail: draft, oldEmail: orig, isChanged: draft !== orig };
                            })
                            .filter(entry => entry.isChanged);

                        const visibleUsers = users.filter(u => {
                            if (bulkEmailDeptFilter !== 'all' && !isUserInDepartment(u, bulkEmailDeptFilter)) return false;
                            if (bulkEmailShowOnlyChanged) {
                                const draft = (bulkEmailEdits[u.id] ?? u.email ?? '').trim().toLowerCase();
                                const orig = (u.email || '').trim().toLowerCase();
                                if (draft === orig) return false;
                            }
                            if (bulkEmailSearch.trim()) {
                                const q = bulkEmailSearch.trim().toLowerCase();
                                return (
                                    (u.name || '').toLowerCase().includes(q) ||
                                    (u.email || '').toLowerCase().includes(q) ||
                                    (bulkEmailEdits[u.id] || '').toLowerCase().includes(q) ||
                                    (u.employeeNumber || '').toLowerCase().includes(q)
                                );
                            }
                            return true;
                        });

                        const handleSaveBulkEmails = async (allowFirestoreOnlyFallback = false) => {
                            if (changedEntries.length === 0) {
                                setBulkEmailReport({ type: 'warning', text: 'لم تقم بتعديل أي بريد إلكتروني بعد.' });
                                return;
                            }
                            const invalid = changedEntries.find(item => !emailRegex.test(item.newEmail));
                            if (invalid) {
                                setBulkEmailReport({
                                    type: 'error',
                                    text: `البريد الإلكتروني غير صالح للموظف (${invalid.user.name}): ${invalid.newEmail || 'فارغ'}`,
                                });
                                return;
                            }

                            setBulkEmailProcessing(true);
                            setBulkEmailReport(null);

                            try {
                                let authUpdatedIds = new Set<string>();
                                let authErrorMap: Record<string, string> = {};
                                let firestoreOnlyMode = allowFirestoreOnlyFallback;

                                if (!allowFirestoreOnlyFallback) {
                                    const res = await callAdminUpdateEmailsApi(
                                        changedEntries.map(item => ({ uid: item.user.id, newEmail: item.newEmail }))
                                    );
                                    if (!res.ok) {
                                        if (res.data?.code === 'SERVICE_ACCOUNT_MISSING') {
                                            setBulkEmailReport({
                                                type: 'warning',
                                                text: 'مفتاح الخدمة على الخادم غير مضاف لتحديث إيميلات تسجيل الدخول (Firebase Auth) مباشرة. يمكنك الضغط على "حفظ في قاعدة البيانات فقط" لتحديث جدول الموظفين فوراً، أو إضافة مفتاح الخدمة لتحديث الدخول أيضاً.',
                                            });
                                            return;
                                        }
                                        setBulkEmailReport({
                                            type: 'error',
                                            text: res.data?.error || 'تعذر تحديث الإيميلات عبر الخادم.',
                                        });
                                        return;
                                    }

                                    const results: Array<{ uid: string; ok: boolean; error?: string }> = res.data?.results || [];
                                    for (const r of results) {
                                        if (r.ok) authUpdatedIds.add(r.uid);
                                        else if (r.error) authErrorMap[r.uid] = r.error;
                                    }
                                } else {
                                    changedEntries.forEach(e => authUpdatedIds.add(e.user.id));
                                }

                                let savedDbCount = 0;
                                const failedAuthNames: string[] = [];

                                for (const item of changedEntries) {
                                    if (!authUpdatedIds.has(item.user.id)) {
                                        failedAuthNames.push(`${item.user.name} (${authErrorMap[item.user.id] || 'خطأ'})`);
                                        continue;
                                    }
                                    await updateDoc(doc(mainDb, 'users', item.user.id), {
                                        email: item.newEmail,
                                    });
                                    savedDbCount++;

                                    if (bulkEmailNotifyInApp) {
                                        await writePasswordNotification(
                                            item.user,
                                            'تم تحديث بريدك الإلكتروني',
                                            firestoreOnlyMode
                                                ? `قامت الإدارة بتحديث البريد الإلكتروني المسجل في ملفك إلى (${item.newEmail}).`
                                                : `قامت الإدارة بتحديث بريدك الإلكتروني في النظام إلى (${item.newEmail}). يرجى استخدام هذا البريد عند تسجيل الدخول مستقبلاً.`
                                        );
                                    }
                                }

                                setUsers(prev =>
                                    prev.map(u => {
                                        if (!authUpdatedIds.has(u.id)) return u;
                                        const match = changedEntries.find(c => c.user.id === u.id);
                                        return match ? { ...u, email: match.newEmail } : u;
                                    })
                                );

                                setBulkEmailReport({
                                    type: failedAuthNames.length === 0 ? 'success' : 'warning',
                                    text: firestoreOnlyMode
                                        ? `تم تحديث البريد في قاعدة البيانات (Firestore) لعدد ${savedDbCount} موظف${bulkEmailNotifyInApp ? ' وإرسال إشعار لهم' : ''}.`
                                        : `تم تحديث البريد الإلكتروني في قاعدة البيانات ونظام الدخول لعدد ${savedDbCount} موظف بنجاح.${failedAuthNames.length ? ` تعذر تحديث: ${failedAuthNames.join('، ')}` : ''}`,
                                });
                            } catch (err: any) {
                                setBulkEmailReport({
                                    type: 'error',
                                    text: err?.message || 'حدث خطأ أثناء حفظ الإيميلات.',
                                });
                            } finally {
                                setBulkEmailProcessing(false);
                            }
                        };

                        return (
                            <div className="space-y-4 max-h-[82vh] overflow-y-auto p-1" dir="rtl">
                                <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
                                    <i className="fas fa-info-circle ml-1.5 text-emerald-600"></i>
                                    عدّل البريد الإلكتروني مباشرة أمام كل موظف لاستبدال الإيميلات الوهمية بإيميلاتهم الحقيقية. سيتم التحديث في قاعدة البيانات ومزامنته مع حساب الدخول.
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                    <input
                                        type="text"
                                        value={bulkEmailSearch}
                                        onChange={(e) => setBulkEmailSearch(e.target.value)}
                                        placeholder="بحث بالاسم أو الإيميل الحالي أو الرقم الوظيفي..."
                                        className={`flex-1 min-w-[200px] ${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-800'} border rounded-xl px-3 py-2 text-xs font-bold outline-none`}
                                    />
                                    <select
                                        value={bulkEmailDeptFilter}
                                        onChange={(e) => setBulkEmailDeptFilter(e.target.value)}
                                        className={`${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-800'} border rounded-xl px-3 py-2 text-xs font-bold outline-none`}
                                    >
                                        <option value="all">جميع الأقسام</option>
                                        {departments.map(d => (
                                            <option key={d.id} value={d.id}>{d.name}</option>
                                        ))}
                                    </select>
                                    <label className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${isDark ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-slate-50 border-slate-200 text-slate-700'}`}>
                                        <input
                                            type="checkbox"
                                            checked={bulkEmailShowOnlyChanged}
                                            onChange={(e) => setBulkEmailShowOnlyChanged(e.target.checked)}
                                            className="accent-emerald-600"
                                        />
                                        <span>المعدّلة فقط ({changedEntries.length})</span>
                                    </label>
                                </div>

                                <label className={`flex items-center justify-between p-2.5 px-3 rounded-xl border cursor-pointer ${isDark ? 'bg-slate-800/70 border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                                    <div className="flex items-center gap-2 text-xs font-bold">
                                        <i className="fas fa-bell text-emerald-500"></i>
                                        <span>إرسال إشعار داخل التطبيق للموظفين بعد تعديل بريدهم الإلكتروني</span>
                                    </div>
                                    <input
                                        type="checkbox"
                                        checked={bulkEmailNotifyInApp}
                                        onChange={(e) => setBulkEmailNotifyInApp(e.target.checked)}
                                        className="w-4 h-4 accent-emerald-600 rounded"
                                    />
                                </label>

                                <div className={`border rounded-xl max-h-72 overflow-y-auto divide-y ${isDark ? 'border-slate-700 divide-slate-800 bg-slate-900/50' : 'border-slate-200 divide-slate-100 bg-white'}`}>
                                    {visibleUsers.length === 0 ? (
                                        <div className="p-6 text-center text-xs text-slate-400 font-bold">
                                            لا توجد نتائج مطابقة.
                                        </div>
                                    ) : (
                                        visibleUsers.map(emp => {
                                            const draftVal = bulkEmailEdits[emp.id] ?? emp.email ?? '';
                                            const isChanged = draftVal.trim().toLowerCase() !== (emp.email || '').trim().toLowerCase();
                                            const deptName = departments.find(d => d.id === emp.departmentId)?.name || '—';
                                            return (
                                                <div
                                                    key={emp.id}
                                                    className={`p-2.5 px-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center ${isChanged ? (isDark ? 'bg-emerald-950/25' : 'bg-emerald-50/70') : ''}`}
                                                >
                                                    <div className="sm:col-span-5 min-w-0">
                                                        <div className="text-xs font-black truncate flex items-center gap-1.5">
                                                            <span>{emp.name}</span>
                                                            {isChanged && (
                                                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-600 text-white font-bold">معدّل</span>
                                                            )}
                                                        </div>
                                                        <div className="text-[10px] text-slate-500 truncate">
                                                            الحالي: <span dir="ltr">{emp.email || '—'}</span> • {deptName}
                                                        </div>
                                                    </div>
                                                    <div className="sm:col-span-7">
                                                        <input
                                                            type="email"
                                                            dir="ltr"
                                                            value={draftVal}
                                                            onChange={(e) =>
                                                                setBulkEmailEdits(prev => ({
                                                                    ...prev,
                                                                    [emp.id]: e.target.value,
                                                                }))
                                                            }
                                                            placeholder="name@hospital.com"
                                                            className={`w-full border rounded-lg px-2.5 py-1.5 text-xs font-bold outline-none ${
                                                                isChanged
                                                                    ? 'border-emerald-500 ring-2 ring-emerald-500/20 bg-white dark:bg-slate-800 text-emerald-900 dark:text-emerald-200'
                                                                    : (isDark ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-slate-50 border-slate-200 text-slate-700')
                                                            }`}
                                                        />
                                                    </div>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>

                                {bulkEmailReport && (
                                    <div
                                        className={`p-3 rounded-xl text-xs font-bold leading-relaxed border ${
                                            bulkEmailReport.type === 'success'
                                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
                                                : bulkEmailReport.type === 'warning'
                                                ? 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300'
                                                : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300'
                                        }`}
                                    >
                                        <div>{bulkEmailReport.text}</div>
                                        {bulkEmailReport.type === 'warning' && changedEntries.length > 0 && (
                                            <button
                                                type="button"
                                                disabled={bulkEmailProcessing}
                                                onClick={() => handleSaveBulkEmails(true)}
                                                className="mt-2 px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-bold cursor-pointer"
                                            >
                                                حفظ الإيميلات المعدّلة في قاعدة البيانات (Firestore) الآن
                                            </button>
                                        )}
                                    </div>
                                )}

                                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-700">
                                    <span className="text-xs font-bold text-slate-500">
                                        التعديلات المعلقة: <strong className="text-emerald-600">{changedEntries.length}</strong> موظف
                                    </span>
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            disabled={bulkEmailProcessing}
                                            onClick={() => setIsBulkEmailModalOpen(false)}
                                            className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                                        >
                                            إغلاق
                                        </button>
                                        <button
                                            type="button"
                                            disabled={bulkEmailProcessing || changedEntries.length === 0}
                                            onClick={() => handleSaveBulkEmails(false)}
                                            className="px-5 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-50 text-white shadow-md flex items-center gap-2 cursor-pointer"
                                        >
                                            {bulkEmailProcessing ? <i className="fas fa-spinner fa-spin"></i> : <i className="fas fa-save"></i>}
                                            <span>حفظ وتحديث الإيميلات ({changedEntries.length})</span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    })()}
                </Modal>
            )}

            {isEmailTestModalOpen && (
                <Modal
                    isOpen={isEmailTestModalOpen}
                    onClose={() => setIsEmailTestModalOpen(false)}
                    title={dir === 'rtl' ? 'حالة واختبار البريد الإلكتروني (Gmail SMTP)' : 'Email Service Status & Test'}
                >
                    <div className="space-y-4 text-sm" dir={dir}>
                        <div className={`p-3.5 rounded-xl border ${
                            emailStatusLoading
                                ? 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
                                : emailStatusInfo?.configured
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
                                : 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300'
                        }`}>
                            {emailStatusLoading ? (
                                <div className="flex items-center gap-2 font-bold">
                                    <i className="fas fa-spinner fa-spin"></i>
                                    <span>{dir === 'rtl' ? 'جاري التحقق من إعدادات الخادم...' : 'Checking server email configuration...'}</span>
                                </div>
                            ) : emailStatusInfo?.configured ? (
                                <div className="space-y-1">
                                    <div className="font-black flex items-center gap-2">
                                        <i className="fas fa-check-circle"></i>
                                        <span>{dir === 'rtl' ? 'خدمة الإرسال مفعّلة وجاهزة' : 'Email service is configured and ready'}</span>
                                    </div>
                                    {emailStatusInfo.fromHint && (
                                        <div className="text-xs opacity-90">
                                            {dir === 'rtl' ? 'الحساب المرسل:' : 'Sender:'} <span className="font-mono font-bold">{emailStatusInfo.fromHint}</span>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="space-y-1.5">
                                    <div className="font-black flex items-center gap-2">
                                        <i className="fas fa-exclamation-triangle"></i>
                                        <span>{dir === 'rtl' ? 'خدمة الإرسال غير مفعّلة بعد على الخادم' : 'Email SMTP is not configured yet'}</span>
                                    </div>
                                    <p className="text-xs leading-relaxed">
                                        {dir === 'rtl'
                                            ? 'لتفعيل الإرسال المجاني عبر Gmail، أضف المتغيرين SMTP_USER (إيميل Gmail الخاص بالقسم) و SMTP_PASS (كلمة مرور التطبيقات App Password المكونة من 16 حرفاً) في إعدادات أسرار الخادم.'
                                            : 'To enable free Gmail sending, add SMTP_USER and SMTP_PASS (a 16-character Gmail App Password) in your server environment secrets.'}
                                    </p>
                                </div>
                            )}
                        </div>

                        <div className="space-y-2">
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                                {dir === 'rtl' ? 'أرسل رسالة اختبار إلى:' : 'Send a test email to:'}
                            </label>
                            <input
                                type="email"
                                value={testEmailTarget}
                                onChange={e => setTestEmailTarget(e.target.value)}
                                placeholder="name@gmail.com"
                                dir="ltr"
                                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm font-mono outline-none focus:ring-2 focus:ring-sky-500"
                            />
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {dir === 'rtl'
                                    ? 'جميع الإرسالات في الجداول والطلبات والشهادات والتعاميم والإجراءات اختيارية تماماً وتعمل فقط عند تفعيل خيار الإرسال بالإيميل.'
                                    : 'All emails across schedules, requests, certificates, memos, and actions are strictly opt-in.'}
                            </p>
                        </div>

                        {testEmailResult && (
                            <div className={`p-3 rounded-xl border text-xs font-bold ${
                                testEmailResult.type === 'success'
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
                                    : testEmailResult.type === 'warning'
                                    ? 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300'
                                    : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300'
                            }`}>
                                {testEmailResult.text}
                            </div>
                        )}

                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                            <button
                                type="button"
                                onClick={() => setIsEmailTestModalOpen(false)}
                                className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                                {dir === 'rtl' ? 'إغلاق' : 'Close'}
                            </button>
                            <button
                                type="button"
                                disabled={testEmailSending || !testEmailTarget.trim()}
                                onClick={async () => {
                                    setTestEmailSending(true);
                                    setTestEmailResult(null);
                                    const res = await sendTestEmail(testEmailTarget);
                                    setTestEmailSending(false);
                                    if (res.ok) {
                                        setTestEmailResult({
                                            type: 'success',
                                            text: dir === 'rtl'
                                                ? `تم إرسال رسالة الاختبار بنجاح إلى ${res.sentTo || testEmailTarget} — تفقد صندوق الوارد.`
                                                : `Test email sent successfully to ${res.sentTo || testEmailTarget}.`
                                        });
                                    } else {
                                        setTestEmailResult({
                                            type: res.notConfigured ? 'warning' : 'error',
                                            text: res.error || (dir === 'rtl' ? 'تعذر إرسال رسالة الاختبار.' : 'Failed to send test email.')
                                        });
                                    }
                                }}
                                className="px-5 py-2 rounded-xl text-xs font-black bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white shadow-md flex items-center gap-2 cursor-pointer"
                            >
                                {testEmailSending ? <i className="fas fa-spinner fa-spin"></i> : <i className="fas fa-paper-plane"></i>}
                                <span>{dir === 'rtl' ? 'إرسال رسالة اختبار' : 'Send Test Email'}</span>
                            </button>
                        </div>
                    </div>
                </Modal>
            )}

            {showScanner && (
                <DocumentScanner 
                    onSave={handleScannerSave} 
                    onCancel={() => setShowScanner(false)} 
                />
            )}

            {/* Archive & Delete Employee Modal */}
            {deleteTargetUser && (
                <Modal
                    isOpen={Boolean(deleteTargetUser)}
                    onClose={() => { if (!isArchivingAndDeleting) setDeleteTargetUser(null); }}
                    title={dir === 'rtl' ? 'حذف موظف ونقله للأرشيف' : 'Delete & Archive Employee'}
                >
                    <div className="space-y-4" dir="rtl">
                        <div className="flex items-start gap-3 p-3.5 rounded-xl bg-rose-50 border border-rose-200">
                            <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                                <i className="fas fa-user-minus"></i>
                            </div>
                            <div className="min-w-0 text-xs">
                                <div className="font-black text-rose-950 text-sm truncate">{deleteTargetUser.name}</div>
                                <div className="text-rose-800 font-semibold mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                                    {deleteTargetUser.employeeNumber && <span>الرقم الوظيفي: {deleteTargetUser.employeeNumber}</span>}
                                    <span>{departments.find(d => d.id === deleteTargetUser.departmentId)?.name || 'القسم الحالي'}</span>
                                    {deleteTargetUser.hireDate && <span>المباشرة: {deleteTargetUser.hireDate}</span>}
                                </div>
                                <p className="text-rose-700 mt-1 leading-relaxed">
                                    سيتم حذف الموظف وجداوله وبياناته النشطة من القسم نهائياً.
                                </p>
                            </div>
                        </div>

                        <label className="flex items-start gap-3 p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={archiveBeforeDelete}
                                onChange={e => setArchiveBeforeDelete(e.target.checked)}
                                className="w-4 h-4 mt-0.5 rounded text-indigo-600 accent-indigo-600"
                            />
                            <div className="text-xs">
                                <div className="font-black text-indigo-950">
                                    نقل الموظف مباشرة إلى أرشيف الموظفين السابقين قبل الحذف
                                </div>
                                <div className="text-indigo-700 mt-0.5">
                                    يُحفظ كسجل مستقل تماماً (باسم الموظف، المسمى، التواريخ، الجوال، البريد، والمستندات) لتتمكن من طباعة خطاب التوصية أو شهادة الخبرة في أي وقت.
                                </div>
                            </div>
                        </label>

                        {archiveBeforeDelete && (
                            <div className="space-y-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <label className="space-y-1 font-bold text-slate-700">
                                        <span>تاريخ المغادرة / آخر يوم عمل</span>
                                        <input
                                            type="date"
                                            value={archiveExitDate}
                                            onChange={e => setArchiveExitDate(e.target.value)}
                                            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono"
                                        />
                                    </label>
                                    <label className="space-y-1 font-bold text-slate-700">
                                        <span>سبب المغادرة</span>
                                        <select
                                            value={archiveExitReason}
                                            onChange={e => setArchiveExitReason(e.target.value as ExitReasonKey)}
                                            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                                        >
                                            {EXIT_REASONS.map(r => (
                                                <option key={r.key} value={r.key}>{r.ar} ({r.en})</option>
                                            ))}
                                        </select>
                                    </label>
                                    <label className="space-y-1 font-bold text-slate-700">
                                        <span>الاسم بالإنجليزية (لخطاب التوصية)</span>
                                        <input
                                            type="text"
                                            dir="ltr"
                                            value={archiveFullNameEn}
                                            onChange={e => setArchiveFullNameEn(e.target.value)}
                                            placeholder="e.g. Amira Alqarni"
                                            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                                        />
                                    </label>
                                    <label className="space-y-1 font-bold text-slate-700">
                                        <span>الاسم بالعربية</span>
                                        <input
                                            type="text"
                                            value={archiveFullNameAr}
                                            onChange={e => setArchiveFullNameAr(e.target.value)}
                                            placeholder="مثال: أميرة القرني"
                                            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                                        />
                                    </label>
                                    <label className="space-y-1 font-bold text-slate-700">
                                        <span>المسمى الوظيفي (إنجليزي)</span>
                                        <input
                                            type="text"
                                            dir="ltr"
                                            value={archiveJobTitleEn}
                                            onChange={e => setArchiveJobTitleEn(e.target.value)}
                                            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                                        />
                                    </label>
                                    <label className="space-y-1 font-bold text-slate-700">
                                        <span>المسمى الوظيفي (عربي)</span>
                                        <input
                                            type="text"
                                            value={archiveJobTitleAr}
                                            onChange={e => setArchiveJobTitleAr(e.target.value)}
                                            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                                        />
                                    </label>
                                </div>

                                <label className="block space-y-1 font-bold text-slate-700">
                                    <span>ملاحظة داخلية (اختياري)</span>
                                    <textarea
                                        rows={2}
                                        value={archiveInternalNote}
                                        onChange={e => setArchiveInternalNote(e.target.value)}
                                        placeholder="أي ملاحظة خاصة بالأرشيف (لا تُطبع في الخطابات العامة)..."
                                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                                    />
                                </label>

                                <label className="flex items-center gap-2 pt-1 text-xs font-bold text-slate-700 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={openArchiveAfterDelete}
                                        onChange={e => setOpenArchiveAfterDelete(e.target.checked)}
                                        className="w-4 h-4 rounded accent-indigo-600"
                                    />
                                    <span>فتح صفحة أرشيف الموظفين السابقين مباشرة بعد النقل</span>
                                </label>
                            </div>
                        )}

                        {!archiveBeforeDelete && (
                            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold flex items-center gap-2">
                                <i className="fas fa-triangle-exclamation text-amber-600"></i>
                                <span>تحذير: سيتم حذف الموظف نهائياً دون الاحتفاظ بسجل له في الأرشيف.</span>
                            </div>
                        )}

                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                            <button
                                type="button"
                                disabled={isArchivingAndDeleting}
                                onClick={() => setDeleteTargetUser(null)}
                                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                            >
                                إلغاء
                            </button>
                            <button
                                type="button"
                                disabled={isArchivingAndDeleting}
                                onClick={handleConfirmDeleteUser}
                                className={`px-5 py-2.5 rounded-xl text-white text-xs font-black shadow-md flex items-center gap-2 cursor-pointer disabled:opacity-50 ${
                                    archiveBeforeDelete ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-rose-600 hover:bg-rose-700'
                                }`}
                            >
                                <i className={`fas ${isArchivingAndDeleting ? 'fa-spinner fa-spin' : (archiveBeforeDelete ? 'fa-box-archive' : 'fa-trash')}`}></i>
                                <span>
                                    {isArchivingAndDeleting
                                        ? 'جاري التنفيذ...'
                                        : (archiveBeforeDelete ? 'تأكيد النقل للأرشيف والحذف من القسم' : 'تأكيد الحذف النهائي')}
                                </span>
                            </button>
                        </div>
                    </div>
                </Modal>
            )}
            </div>
        </div>
    );
};

export default SupervisorEmployees;
