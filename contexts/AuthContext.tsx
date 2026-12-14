
import React, { createContext, useContext, useState, useEffect } from 'react';
import { auth, db } from '../firebase';
// @ts-ignore
import { doc, getDoc, collection, addDoc, serverTimestamp, Timestamp, updateDoc, arrayUnion, query, where, getDocs, setDoc } from 'firebase/firestore';
import { UserRole } from '../types';

// --- Offline Punch Sync Logic ---
const OFFLINE_PUNCHES_KEY = 'offline_punches';

const syncOfflinePunches = async () => {
    if (typeof window === 'undefined' || !navigator.onLine) return;
    let existingStr: string | null = null;
    try {
        existingStr = localStorage.getItem(OFFLINE_PUNCHES_KEY);
    } catch (e) {
        return;
    }
    if (!existingStr) return;
    let existing: any[] = [];
    try {
        existing = JSON.parse(existingStr || '[]');
    } catch (e) {
        return;
    }
    if (!Array.isArray(existing) || existing.length === 0) return;

    const successfulSyncs: number[] = [];

    let realTimeMs = Date.now();
    try {
        const resp = await fetch('/api/attendance/server-time');
        if (resp.ok) {
            const data = await resp.json();
            if (typeof data.serverTimeMs === 'number') {
                realTimeMs = data.serverTimeMs;
            }
        }
    } catch {}

    const isDeviceTimeManipulated = Math.abs(Date.now() - realTimeMs) / (1000 * 60) > 5;
    
    for (let i = 0; i < existing.length; i++) {
        const p = existing[i];
        try {
            if (isDeviceTimeManipulated) {
                successfulSyncs.push(i);
                window.dispatchEvent(new CustomEvent('offline-sync-rejected', {
                    detail: 'تم إلغاء بصمة أوفلاين بسبب تلاعب في وقت الجهاز'
                }));
                continue;
            }

            const payload = { ...p };
            const offlineId = payload._offlineTimestamp;
            delete payload._offlineTimestamp;
            
            if (payload.clientTimestampMs) {
                payload.clientTimestamp = Timestamp.fromMillis(payload.clientTimestampMs);
                payload.timestamp = Timestamp.fromMillis(payload.clientTimestampMs);
                delete payload.clientTimestampMs;
            } else {
                payload.timestamp = serverTimestamp();
            }
            
            payload.isOfflineSync = true;
            payload.offlineId = offlineId;
            payload.syncedAt = serverTimestamp();

            await addDoc(collection(db, 'attendance_logs'), payload);
            successfulSyncs.push(i);
        } catch (e) {
            console.error("Failed to sync offline punch", e);
        }
    }
    
    if (successfulSyncs.length > 0) {
        const remaining = existing.filter((_: any, idx: number) => !successfulSyncs.includes(idx));
        try {
            localStorage.setItem(OFFLINE_PUNCHES_KEY, JSON.stringify(remaining));
            window.dispatchEvent(new Event('offline-sync-complete'));
        } catch (e) {}
    }
};

interface AuthContextType {
  user: any;
  role: string | null;
  userName: string;
  departmentId?: string;
  loading: boolean;
  permissions: string[];
}

const AuthContext = createContext<AuthContextType>({ 
    user: null, 
    role: null, 
    userName: '', 
    loading: true, 
    permissions: [] 
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<any>(null);
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [userName, setUserName] = useState('');
  const [departmentId, setDepartmentId] = useState<string|undefined>(undefined);
  const [permissions, setPermissions] = useState<string[]>([]);

  useEffect(() => {
    let isResolved = false;
    // Guaranteed fallback timeout to prevent any infinite freeze in iframes
    const safetyTimer = setTimeout(() => {
      if (!isResolved) {
        isResolved = true;
        setLoading(false);
      }
    }, 2500);

    const handleOnline = () => {
        syncOfflinePunches();
    };
    window.addEventListener('online', handleOnline);
    syncOfflinePunches();

    const unsubscribe = auth.onAuthStateChanged(async (currentUser) => {
      if (currentUser) {
        // Safe optimistic check
        try {
          const cachedRole = localStorage.getItem("role");
          const cachedName = localStorage.getItem("username");
          if(cachedRole) setRole(cachedRole);
          if(cachedName) setUserName(cachedName);
        } catch (e) {}
        setUser(currentUser);

        try {
          const userRef = doc(db, 'users', currentUser.uid);
          let userSnap = await getDoc(userRef);
          let data: any = null;
          let activeDocRef = userRef;

          if (userSnap.exists()) {
            data = userSnap.data();
          } else if (currentUser.email) {
            // Fallback: search by email if document UID doesn't match auth UID
            try {
              const currentEmailLower = (currentUser.email || '').toLowerCase().trim();
              const emailsToMatch = [currentEmailLower];
              if (currentEmailLower === 'cath@gmail.com') emailsToMatch.push('cathlab@gmail.com');
              if (currentEmailLower === 'cathlab@gmail.com') emailsToMatch.push('cath@gmail.com');

              // Case-insensitive search across users
              const allSnap = await getDocs(collection(db, 'users'));
              const matched = allSnap.docs.find(d => {
                const docEmail = (d.data().email || '').toLowerCase().trim();
                const docRole = (d.data().role || '').toLowerCase().trim();
                return emailsToMatch.includes(docEmail) || 
                       (currentEmailLower.includes('cath') && docRole === 'cath_lab');
              });

              if (matched) {
                data = matched.data();
                activeDocRef = doc(db, 'users', matched.id);
                // Also link to currentUser.uid for fast subsequent lookups
                setDoc(userRef, { ...data, uid: currentUser.uid }, { merge: true }).catch(() => {});
              }
            } catch (err) {
              console.warn("Error in fallback user lookup:", err);
            }
          }
          
          if (data) {
            let userRole = data?.role || null;
            if (userRole === 'cath' || userRole === 'cathlab') {
              userRole = UserRole.CATH_LAB;
            }
            const name = data?.name || data?.email;
            
            let userPerms = data?.permissions || [];

            // If user is Cath-Lab, ensure catheter_supplies permission is ALWAYS granted
            const isCathLab = userRole === UserRole.CATH_LAB || userRole === 'cath_lab' || 
                              String(userRole).toLowerCase().includes('cath') || 
                              (currentUser.email || '').toLowerCase().includes('cath');
            if (isCathLab) {
              userRole = UserRole.CATH_LAB;
              if (!userPerms.includes('catheter_supplies')) {
                userPerms = [...userPerms, 'catheter_supplies'];
                try {
                  updateDoc(activeDocRef, { permissions: arrayUnion('catheter_supplies') }).catch(() => {});
                  if (activeDocRef.id !== userRef.id) {
                    updateDoc(userRef, { permissions: arrayUnion('catheter_supplies') }).catch(() => {});
                  }
                } catch (err) {
                  console.warn("Could not auto-update cath permissions in Firestore:", err);
                }
              }
            }
            
            // If user is a Supervisor or Manager, ensure all supervisor tools (including sup_payroll, sup_attendance) are granted
            const isManagement = userRole === UserRole.SUPERVISOR || userRole === UserRole.MANAGER || userRole === UserRole.ADMIN || String(userRole).toLowerCase().includes('supervisor');
            if (isManagement) {
              const essentialSupervisorPerms = [
                'sup_payroll', 
                'sup_attendance', 
                'sup_employees', 
                'sup_schedule_builder', 
                'sup_reports', 
                'sup_leaves', 
                'sup_swaps', 
                'sup_rotation', 
                'sup_history', 
                'sup_performance',
                'sup_market',
                'sup_locations',
                'sup_devices',
                'sup_fms',
                'sup_rooms',
                'sup_logbooks',
                'sup_penalties',
                'sup_archive',
                'radiology_log',
                'communications',
                'inventory',
                'tasks',
                'tech_support',
                'appointments',
                'handover'
              ];
              const missing = essentialSupervisorPerms.filter(k => !userPerms.includes(k));
              if (missing.length > 0) {
                userPerms = [...userPerms, ...missing];
                try {
                  updateDoc(activeDocRef, { permissions: arrayUnion(...missing) });
                  if (activeDocRef.id !== userRef.id) {
                    updateDoc(userRef, { permissions: arrayUnion(...missing) }).catch(() => {});
                  }
                } catch (err) {
                  console.warn("Could not auto-update supervisor permissions in Firestore:", err);
                }
              }
            }

            setRole(userRole);
            setUserName(name);
            setDepartmentId(data?.departmentId);
            setPermissions(userPerms); 
            
            try {
              localStorage.setItem("role", userRole);
              localStorage.setItem("username", name);
            } catch (e) {}
          } else {
            setRole(null);
            setUserName(currentUser.email || '');
            setPermissions([]);
          }
        } catch (e) {
          console.error('Error fetching role', e);
          setRole(null);
        }
      } else {
        setUser(null);
        setRole(null);
        setUserName('');
        setDepartmentId(undefined);
        setPermissions([]);
        try {
          localStorage.removeItem("role");
          localStorage.removeItem("username");
        } catch (e) {}
      }
      isResolved = true;
      clearTimeout(safetyTimer);
      setLoading(false);
    });

    return () => {
        isResolved = true;
        clearTimeout(safetyTimer);
        unsubscribe();
        window.removeEventListener('online', handleOnline);
    };
  }, []);

  if (loading) {
      return (
          <div className="min-h-screen flex flex-col items-center justify-center bg-slate-900 text-slate-100 p-6" dir="rtl">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center shadow-lg shadow-blue-500/30 mb-5 animate-pulse">
                  <i className="fas fa-hospital-user text-2xl text-white"></i>
              </div>
              <div className="w-10 h-10 border-4 border-slate-700 border-t-blue-500 rounded-full animate-spin mb-4"></div>
              <p className="text-base font-bold text-slate-200">جاري التحقق من الحساب وتسجيل الدخول...</p>
              <p className="text-xs text-slate-400 mt-2">نظام الموظفين الذكي</p>
          </div>
      );
  }

  return (
      <AuthContext.Provider value={{ user, role, userName, departmentId, loading, permissions }}>
          {children}
      </AuthContext.Provider>
  );
};
