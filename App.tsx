
import React, { Suspense, useEffect } from 'react';
// @ts-ignore
import { HashRouter as Router, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { auth } from './firebase';
import Loading from './components/Loading';
import ErrorBoundary from './components/ErrorBoundary';
// @ts-ignore
import ReloadPrompt from './components/ReloadPrompt';
import { UserRole } from './types';
import { LanguageProvider } from './contexts/LanguageContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { DepartmentProvider } from './contexts/DepartmentContext';
import Layout from './components/Layout';
import Login from './pages/Login';

// --- Lazy Loading Pages (Code Splitting) ---
const SupervisorDashboard = React.lazy(() => import('./pages/SupervisorDashboard'));
const SupervisorAttendance = React.lazy(() => import('./pages/supervisor/SupervisorAttendance'));
const SupervisorEmployees = React.lazy(() => import('./pages/supervisor/SupervisorEmployees'));
const SupervisorSwaps = React.lazy(() => import('./pages/supervisor/SupervisorSwaps'));
const SupervisorLeaves = React.lazy(() => import('./pages/supervisor/SupervisorLeaves'));
const SupervisorMarket = React.lazy(() => import('./pages/supervisor/SupervisorMarket'));
const SupervisorLocations = React.lazy(() => import('./pages/supervisor/SupervisorLocations'));
const SupervisorHistory = React.lazy(() => import('./pages/supervisor/SupervisorHistory'));
const SupervisorPerformance = React.lazy(() => import('./pages/supervisor/SupervisorPerformance'));
const SupervisorRotation = React.lazy(() => import('./pages/supervisor/SupervisorRotation'));
const PanicReportsPage = React.lazy(() => import('./pages/supervisor/PanicReportsPage'));
const SupervisorPenalties = React.lazy(() => import('./pages/supervisor/SupervisorPenalties'));
const OnCallManagement = React.lazy(() => import('./pages/supervisor/OnCallManagement'));
const SupervisorPayroll = React.lazy(() => import('./pages/supervisor/SupervisorPayroll'));
const SupervisorCertificates = React.lazy(() => import('./pages/supervisor/SupervisorCertificates'));

// NEW ADMIN PAGE
const DepartmentsPage = React.lazy(() => import('./pages/admin/DepartmentsPage'));

// NEW PAGES
const DeviceInventory = React.lazy(() => import('./pages/supervisor/DeviceInventory'));
const FMSReports = React.lazy(() => import('./pages/supervisor/FMSReports'));
const RoomReports = React.lazy(() => import('./pages/supervisor/RoomReports'));

const UserDashboard = React.lazy(() => import('./pages/UserDashboard'));
const UserSchedule = React.lazy(() => import('./pages/UserSchedule'));
const UserRequests = React.lazy(() => import('./pages/UserRequests'));
const UserMarket = React.lazy(() => import('./pages/UserMarket'));
const UserIncoming = React.lazy(() => import('./pages/UserIncoming'));
const UserHistory = React.lazy(() => import('./pages/UserHistory'));
const UserProfile = React.lazy(() => import('./pages/UserProfile'));
const UserPerformance = React.lazy(() => import('./pages/UserPerformance'));
const UserPenalties = React.lazy(() => import('./pages/UserPenalties'));

const ScheduleBuilder = React.lazy(() => import('./pages/ScheduleBuilder'));
const Reports = React.lazy(() => import('./pages/Reports'));
const AttendanceAnalyzer = React.lazy(() => import('./pages/AttendanceAnalyzer'));
const InventoryPage = React.lazy(() => import('./pages/InventoryPage'));
const CathLabUsage = React.lazy(() => import('./pages/CathLabUsage'));
const CommunicationPage = React.lazy(() => import('./pages/CommunicationPage'));
const TasksPage = React.lazy(() => import('./pages/TasksPage'));
const TechSupportPage = React.lazy(() => import('./pages/TechSupportPage'));
const HRAssistantPage = React.lazy(() => import('./pages/HRAssistantPage'));
const DoctorDashboard = React.lazy(() => import('./pages/DoctorDashboard'));
const AttendancePage = React.lazy(() => import('./pages/AttendancePage'));
const AppointmentsPage = React.lazy(() => import('./pages/AppointmentsPage'));
const PatientTicket = React.lazy(() => import('./pages/PatientTicket'));
const PublicReportViewer = React.lazy(() => import('./pages/PublicReportViewer'));
const DataArchiver = React.lazy(() => import('./pages/DataArchiver'));
const FormerEmployeesArchive = React.lazy(() => import('./pages/supervisor/FormerEmployeesArchive'));
const DepartmentBookings = React.lazy(() => import('./pages/DepartmentBookings'));
const CTConsentPage = React.lazy(() => import('./pages/CTConsentPage'));

const ModalityLogbook = React.lazy(() => import('./pages/ModalityLogbook'));
const StandaloneRadiologyLogbook = React.lazy(() => import('./pages/StandaloneRadiologyLogbook'));
const SafetyFormsPage = React.lazy(() => import('./pages/SafetyFormsPage'));
const RadiologyFormsLibrary = React.lazy(() => import('./pages/RadiologyFormsLibrary'));
const AnnualEvaluationsPage = React.lazy(() => import('./pages/AnnualEvaluationsPage').then(m => ({ default: m.AnnualEvaluationsPage })));

// --- Protected Route Component ---
interface ProtectedRouteProps {
  children?: React.ReactNode; 
  allowedRoles?: any[]; 
  requiredPermission?: string | string[]; 
}

const ProtectedRoute = ({ children, allowedRoles, requiredPermission }: ProtectedRouteProps) => {
    const { user, role, userName, permissions } = useAuth();

    if (!user) return <Navigate to="/login" replace />;
    
    // Robust role normalization
    const normalizedRole = (role || '').trim().toLowerCase();
    const isAdmin = normalizedRole === 'admin' || normalizedRole === UserRole.ADMIN.toLowerCase();
    const isSupervisorOrManager = normalizedRole === 'supervisor' || normalizedRole === 'manager' || 
                                  normalizedRole === UserRole.SUPERVISOR.toLowerCase() || normalizedRole === UserRole.MANAGER.toLowerCase() ||
                                  normalizedRole.includes('supervisor') || normalizedRole.includes('manager');
    const isCathLab = normalizedRole === UserRole.CATH_LAB.toLowerCase() || 
                      normalizedRole === 'cath_lab' || 
                      normalizedRole === 'cath' || 
                      normalizedRole === 'cathlab' || 
                      (user?.email || '').toLowerCase().includes('cath');

    // FIX: Strictly check if role exists when allowedRoles are defined
    if (allowedRoles) {
        const allowed = allowedRoles.map(r => String(r).toLowerCase());
        const hasRoleAccess = isAdmin || 
                              (isSupervisorOrManager && (allowed.includes('supervisor') || allowed.includes('manager'))) || 
                              (isCathLab && (allowed.includes('cath_lab') || allowed.includes('cath') || allowed.includes('cathlab'))) ||
                              allowed.includes(normalizedRole);
        
        if (!hasRoleAccess) {
            if (isCathLab) return <Navigate to="/cath-lab-usage" replace />;
            if (normalizedRole === UserRole.USER.toLowerCase()) return <Navigate to="/user" replace />;
            if (normalizedRole === UserRole.DOCTOR.toLowerCase()) return <Navigate to="/doctor" replace />;
            if (isSupervisorOrManager) return <Navigate to="/supervisor" replace />;
            return <Navigate to="/login" replace />;
        }
    }

    // Permission verification
    if (requiredPermission && !isAdmin) {
        // Supervisors and Managers have default access to all operational & supervisor tools
        if (isSupervisorOrManager) {
            // Unconditionally allow supervisor/manager to access all supervisor pages and tools
            // (e.g. sup_payroll, sup_attendance, radiology_log, inventory, appointments, communications, etc.)
        } else if (isCathLab && (requiredPermission === 'catheter_supplies' || (Array.isArray(requiredPermission) && requiredPermission.includes('catheter_supplies')))) {
            // Unconditionally allow cath_lab to access catheter supplies page
        } else {
            const requiredPerms = Array.isArray(requiredPermission) ? requiredPermission : [requiredPermission];
            const isStrictOptIn = requiredPerms.length === 1 && requiredPerms[0] === 'safety_forms';
            const isLegacyUser = !isStrictOptIn && (!permissions || permissions.length === 0);
            const hasAnyPerm = isLegacyUser || (Array.isArray(permissions) && requiredPerms.some(p => permissions.includes(p)));

            if (!hasAnyPerm) {
                 return (
                     <Layout userRole={role || ''} userName={userName} permissions={permissions}>
                        <div className="flex flex-col items-center justify-center h-[60vh] text-center p-6">
                            <div className="w-20 h-20 bg-slate-200 rounded-full flex items-center justify-center mb-4">
                                <i className="fas fa-lock text-3xl text-slate-400"></i>
                            </div>
                            <h2 className="text-xl font-bold text-slate-700">Access Restricted</h2>
                            <p className="text-slate-500 mt-2">You do not have permission to view this page. Contact your administrator.</p>
                        </div>
                     </Layout>
                 );
            }
        }
    }

    return (
        <Layout userRole={role || ''} userName={userName} permissions={permissions}>
            <Suspense fallback={<div className="p-8"><Loading /></div>}>
                {children}
            </Suspense>
        </Layout>
    );
};

const resolvePublicRouteFromUrl = (rawUrl: string): string | null => {
  try {
    const parsed = new URL(rawUrl, window.location.origin);
    if (parsed.origin !== window.location.origin) return null;
    if (parsed.hash && parsed.hash.startsWith('#/public')) {
      return parsed.hash.slice(1);
    }
    if (parsed.hash && parsed.hash.startsWith('#/ticket/')) {
      return parsed.hash.slice(1);
    }
    if (parsed.pathname && (parsed.pathname.startsWith('/public') || parsed.pathname.startsWith('/ticket/'))) {
      return `${parsed.pathname}${parsed.search || ''}`;
    }
    const qDev = parsed.searchParams.get('deviceId') || parsed.searchParams.get('reportId') || parsed.searchParams.get('roomId');
    const qType = parsed.searchParams.get('report') || parsed.searchParams.get('type');
    if (qDev) {
      return `/public/report/${encodeURIComponent(qDev)}${qType ? `/${encodeURIComponent(qType)}` : ''}`;
    }
  } catch {}
  return null;
};

const DeepLinkLaunchHandler: React.FC = () => {
  const navigate = useNavigate();

  useEffect(() => {
    // 1. Check current window URL on mount in case pathname or query carries a public report link
    const directTarget = resolvePublicRouteFromUrl(window.location.href);
    if (directTarget) {
      const currentHashPath = window.location.hash.replace(/^#/, '');
      if (currentHashPath !== directTarget) {
        navigate(directTarget, { replace: true });
      }
    }

    // 2. Listen to Web App Launch Handler (PWA launchQueue) when Android/Chrome opens a scanned link into an installed PWA
    const w = window as any;
    if (w.launchQueue && typeof w.launchQueue.setConsumer === 'function') {
      try {
        w.launchQueue.setConsumer((launchParams: any) => {
          if (launchParams?.targetURL) {
            const targetRoute = resolvePublicRouteFromUrl(launchParams.targetURL);
            if (targetRoute) {
              navigate(targetRoute, { replace: true });
            }
          }
        });
      } catch {}
    }
  }, [navigate]);

  return null;
};

const RootEntryRedirect: React.FC = () => {
  const directTarget = typeof window !== 'undefined' ? resolvePublicRouteFromUrl(window.location.href) : null;
  if (directTarget) {
    return <Navigate to={directTarget} replace />;
  }
  return <Navigate to="/login" replace />;
};

const AppRoutes: React.FC = () => {
  const { user, role } = useAuth();
  const normalizedRole = role?.toLowerCase();

  return (
    <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ErrorBoundary>
        <DeepLinkLaunchHandler />
        <ReloadPrompt />
        <Routes>
          <Route path="/" element={<RootEntryRedirect />} />
          {/* Public Routes */}
          <Route path="/ticket/:id" element={<Suspense fallback={<Loading />}><PatientTicket /></Suspense>} />
          <Route path="/public/report/:deviceId/:reportType" element={<Suspense fallback={<Loading />}><PublicReportViewer /></Suspense>} />
          <Route path="/public/report/:deviceId" element={<Suspense fallback={<Loading />}><PublicReportViewer /></Suspense>} />
          <Route path="/public/device/:deviceId" element={<Suspense fallback={<Loading />}><PublicReportViewer /></Suspense>} />
          <Route path="/public/room/:deviceId" element={<Suspense fallback={<Loading />}><PublicReportViewer /></Suspense>} />
          <Route path="/public/room/:deviceId/:reportType" element={<Suspense fallback={<Loading />}><PublicReportViewer /></Suspense>} />
          <Route path="/public-report" element={<Suspense fallback={<Loading />}><PublicReportViewer /></Suspense>} />
          <Route path="/radiology-logbook" element={<Suspense fallback={<Loading />}><StandaloneRadiologyLogbook /></Suspense>} />
          <Route path="/standalone-logbook" element={<Suspense fallback={<Loading />}><StandaloneRadiologyLogbook /></Suspense>} />
          <Route path="/pacs-audit" element={<Navigate to="/supervisor" replace />} />

          <Route
            path="/login"
            element={
              <Suspense fallback={<Loading />}>
                  {!user ? <Login /> : 
                  normalizedRole === UserRole.DOCTOR.toLowerCase() ? <Navigate to="/doctor" replace /> :
                  normalizedRole === UserRole.USER.toLowerCase() ? <Navigate to="/user" replace /> :
                  (normalizedRole === UserRole.CATH_LAB.toLowerCase() || normalizedRole === 'cath_lab' || normalizedRole === 'cath' || normalizedRole === 'cathlab' || (user?.email || '').toLowerCase().includes('cath')) ? <Navigate to="/cath-lab-usage" replace /> :
                  normalizedRole === UserRole.CUSTODY_CLERK.toLowerCase() ? <Navigate to="/inventory" replace /> :
                  normalizedRole === UserRole.ADMIN.toLowerCase() || 
                  normalizedRole === UserRole.SUPERVISOR.toLowerCase() || 
                  normalizedRole === UserRole.MANAGER.toLowerCase() ||
                  (normalizedRole && (normalizedRole.includes('supervisor') || normalizedRole.includes('manager') || normalizedRole.includes('مشرف') || normalizedRole.includes('مدير') || normalizedRole.includes('admin'))) ? <Navigate to="/supervisor" replace /> :
                  <div className="flex items-center justify-center min-h-screen bg-slate-950 p-4" dir="rtl">
                      <div className="text-center p-8 bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl max-w-md w-full">
                          <div className="w-16 h-16 bg-red-500/10 border border-red-500/30 rounded-2xl flex items-center justify-center mx-auto mb-4">
                              <i className="fas fa-user-slash text-2xl text-red-400"></i>
                          </div>
                          <h2 className="text-xl font-bold text-white mb-2">الحساب غير مسجل أو قيد المراجعة</h2>
                          <p className="text-slate-400 text-sm mb-6">بيانات حسابك غير مكتملة، يرجى التواصل مع المشرف لتفعيل الدور أو تسجيل الخروج.</p>
                          <button onClick={() => auth.signOut()} className="w-full px-6 py-3 bg-red-600 text-white rounded-xl font-bold hover:bg-red-500 transition-colors shadow-lg shadow-red-600/30">
                              تسجيل الخروج
                          </button>
                      </div>
                  </div>
                  }
              </Suspense>
            }
          />

          {/* Supervisor Routes */}
          <Route path="/supervisor" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]}><SupervisorDashboard /></ProtectedRoute>} />
          <Route path="/supervisor/attendance" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_attendance"><SupervisorAttendance /></ProtectedRoute>} />
          <Route path="/supervisor/employees" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_employees"><SupervisorEmployees /></ProtectedRoute>} />
          <Route path="/supervisor/swaps" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_swaps"><SupervisorSwaps /></ProtectedRoute>} />
          <Route path="/supervisor/leaves" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_leaves"><SupervisorLeaves /></ProtectedRoute>} />
          <Route path="/supervisor/market" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_market"><SupervisorMarket /></ProtectedRoute>} />
          <Route path="/supervisor/locations" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_locations"><SupervisorLocations /></ProtectedRoute>} />
          <Route path="/supervisor/history" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_history"><SupervisorHistory /></ProtectedRoute>} />
          <Route path="/supervisor/performance" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_performance"><SupervisorPerformance /></ProtectedRoute>} />
          <Route path="/supervisor/certificates" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_performance"><SupervisorCertificates /></ProtectedRoute>} />
          <Route path="/supervisor/panic-reports" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_panic"><PanicReportsPage /></ProtectedRoute>} />
          <Route path="/supervisor/rotation" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_rotation"><SupervisorRotation /></ProtectedRoute>} />
          <Route path="/supervisor/penalties" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_penalties"><SupervisorPenalties /></ProtectedRoute>} />
          <Route path="/supervisor/payroll" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_payroll"><SupervisorPayroll /></ProtectedRoute>} />
          <Route path="/supervisor/oncall" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER, UserRole.USER, UserRole.DOCTOR]}><OnCallManagement /></ProtectedRoute>} />

          {/* --- Departments Management (ADMIN ONLY) --- */}
          <Route path="/admin/departments" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN]}><DepartmentsPage /></ProtectedRoute>} />

          {/* NEW ROUTES FOR DEVICES, FMS, ROOMS */}
          <Route path="/supervisor/devices" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_devices"><DeviceInventory /></ProtectedRoute>} />
          <Route path="/supervisor/fms" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_fms"><FMSReports /></ProtectedRoute>} />
          <Route path="/supervisor/rooms" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_rooms"><RoomReports /></ProtectedRoute>} />

          {/* NEW: Data Archiver Route */}
          <Route path="/supervisor/archive" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_archive"><DataArchiver /></ProtectedRoute>} />
          <Route path="/supervisor/former-employees" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_archive"><FormerEmployeesArchive /></ProtectedRoute>} />

          {/* --- MODALITY LOGBOOKS (New Pages) --- */}
          <Route path="/logbook/mri" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_logbooks"><ModalityLogbook type="MRI" title="MRI Department" colorTheme="blue" /></ProtectedRoute>} />
          <Route path="/logbook/ct" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_logbooks"><ModalityLogbook type="CT" title="CT Department" colorTheme="emerald" /></ProtectedRoute>} />
          <Route path="/logbook/us" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_logbooks"><ModalityLogbook type="US" title="Ultrasound" colorTheme="indigo" /></ProtectedRoute>} />
          <Route path="/logbook/xray" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_logbooks"><ModalityLogbook type="X-RAY" title="X-Ray & General" colorTheme="slate" /></ProtectedRoute>} />

          {/* User Routes */}
          <Route path="/user" element={<ProtectedRoute allowedRoles={[UserRole.USER]}><UserDashboard /></ProtectedRoute>} />
          <Route path="/user/schedule" element={<ProtectedRoute allowedRoles={[UserRole.USER]} requiredPermission="schedule"><UserSchedule /></ProtectedRoute>} />
          <Route path="/user/requests" element={<ProtectedRoute allowedRoles={[UserRole.USER]} requiredPermission="requests"><UserRequests /></ProtectedRoute>} />
          <Route path="/user/market" element={<ProtectedRoute allowedRoles={[UserRole.USER]} requiredPermission="market"><UserMarket /></ProtectedRoute>} />
          <Route path="/user/incoming" element={<ProtectedRoute allowedRoles={[UserRole.USER]} requiredPermission="incoming"><UserIncoming /></ProtectedRoute>} />
          <Route path="/user/history" element={<ProtectedRoute allowedRoles={[UserRole.USER]} requiredPermission="history"><UserHistory /></ProtectedRoute>} />
          <Route path="/user/profile" element={<ProtectedRoute allowedRoles={[UserRole.USER, UserRole.DOCTOR]} requiredPermission="profile"><UserProfile /></ProtectedRoute>} />
          <Route path="/user/performance" element={<ProtectedRoute allowedRoles={[UserRole.USER]} requiredPermission="performance"><UserPerformance /></ProtectedRoute>} />
          <Route path="/user/penalties" element={<ProtectedRoute allowedRoles={[UserRole.USER]} requiredPermission="profile"><UserPenalties /></ProtectedRoute>} />

          {/* Other Routes */}
          <Route path="/schedule-builder" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_schedule_builder"><ScheduleBuilder /></ProtectedRoute>} />
          <Route path="/reports" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_reports"><Reports /></ProtectedRoute>} />
          <Route path="/attendance" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]} requiredPermission="sup_attendance"><AttendanceAnalyzer /></ProtectedRoute>} />

          <Route path="/attendance-punch" element={
              <Suspense fallback={<Loading />}>
                  {user ? <AttendancePage /> : <Navigate to="/login" replace />}
              </Suspense>
          } />

          <Route path="/doctor" element={<ProtectedRoute allowedRoles={[UserRole.DOCTOR]}><DoctorDashboard /></ProtectedRoute>} />

          {/* Shared Routes with Permissions */}
          <Route path="/radiology-logbook" element={<ProtectedRoute requiredPermission="radiology_log"><StandaloneRadiologyLogbook /></ProtectedRoute>} />
          <Route path="/safety-forms" element={<ProtectedRoute requiredPermission="safety_forms"><SafetyFormsPage /></ProtectedRoute>} />
          <Route path="/radiology-forms" element={<ProtectedRoute><RadiologyFormsLibrary /></ProtectedRoute>} />
          <Route path="/communications" element={<ProtectedRoute requiredPermission="communications"><CommunicationPage /></ProtectedRoute>} />
          <Route path="/inventory" element={<ProtectedRoute requiredPermission={['inventory', 'custody_distribution', 'my_custody', 'inventory_incoming']}><InventoryPage /></ProtectedRoute>} />
          <Route path="/cath-lab-usage" element={<ProtectedRoute allowedRoles={[UserRole.CATH_LAB, UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER, UserRole.USER, UserRole.DOCTOR, 'cath_lab', 'cath', 'cathlab']} requiredPermission="catheter_supplies"><CathLabUsage /></ProtectedRoute>} />
          <Route path="/tasks" element={<ProtectedRoute requiredPermission="tasks"><TasksPage /></ProtectedRoute>} />
          <Route path="/tech-support" element={<ProtectedRoute requiredPermission="tech_support"><TechSupportPage /></ProtectedRoute>} />
          <Route path="/hr-assistant" element={<ProtectedRoute requiredPermission="hr_assistant"><HRAssistantPage /></ProtectedRoute>} />
          <Route path="/appointments" element={<ProtectedRoute requiredPermission="appointments"><AppointmentsPage /></ProtectedRoute>} />
          <Route path="/department-bookings" element={<ProtectedRoute requiredPermission="appointments"><DepartmentBookings /></ProtectedRoute>} />
          <Route path="/ct-consent" element={<ProtectedRoute requiredPermission="appointments"><CTConsentPage /></ProtectedRoute>} />

          {/* Annual Employee Evaluations Routes */}
          <Route path="/evaluations" element={<ProtectedRoute><AnnualEvaluationsPage /></ProtectedRoute>} />
          <Route path="/supervisor/evaluations" element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.MANAGER]}><AnnualEvaluationsPage /></ProtectedRoute>} />
          <Route path="/user/evaluations" element={<ProtectedRoute allowedRoles={[UserRole.USER, UserRole.DOCTOR]}><AnnualEvaluationsPage /></ProtectedRoute>} />

          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </ErrorBoundary>
    </Router>
  );
};

const App: React.FC = () => {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <DepartmentProvider>
            <AppRoutes />
          </DepartmentProvider>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
};

export default App;
