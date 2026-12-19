
import React, { useState, useEffect } from 'react';
import { db, auth } from '../firebase';
// @ts-ignore
import { collection, addDoc, getDocs, getDoc, doc, Timestamp, query, where } from 'firebase/firestore';
import { User } from '../types';
import Toast from '../components/Toast';
import EmailSendToggle from '../components/EmailSendToggle';
import { formatEmailOutcomeSuffix, sendOptionalEmail } from '../utils/emailService';
import { useLanguage } from '../contexts/LanguageContext';
import { useDepartment } from '../contexts/DepartmentContext';
// @ts-ignore
import { useNavigate } from 'react-router-dom';

const UserRequests: React.FC = () => {
    const { t, dir } = useLanguage();
    const { selectedDepartmentId } = useDepartment();
    const navigate = useNavigate();
    const currentUserId = auth.currentUser?.uid;
    
    const [users, setUsers] = useState<User[]>(() => {
        const cached = localStorage.getItem('usr_cached_users');
        return cached ? JSON.parse(cached) : [];
    });
    const [toast, setToast] = useState<{msg: string, type: 'success' | 'info' | 'error'} | null>(null);
    const [refreshTrigger, setRefreshTrigger] = useState(0);
    const [currentUserData, setCurrentUserData] = useState<User | null>(null);

    // Swap Form
    const [targetUser, setTargetUser] = useState('');
    const [swapType, setSwapType] = useState('day');
    const [swapDate, setSwapDate] = useState('');
    const [swapEndDate, setSwapEndDate] = useState('');
    const [swapDetails, setSwapDetails] = useState('');
    const [swapErrors, setSwapErrors] = useState<{target?: string, date?: string, endDate?: string}>({});
    const [sendSwapEmail, setSendSwapEmail] = useState(false);

    // Leave Form
    const [leaveType, setLeaveType] = useState('Annual');
    const [leaveStart, setLeaveStart] = useState('');
    const [leaveEnd, setLeaveEnd] = useState('');
    const [leaveDuration, setLeaveDuration] = useState('');
    const [leaveReason, setLeaveReason] = useState('');
    const [relieverIds, setRelieverIds] = useState<string[]>([]);
    const [selectedManagerId, setSelectedManagerId] = useState('');
    const [selectedSupervisorId, setSelectedSupervisorId] = useState('');
    const [dateHired, setDateHired] = useState('');
    const [dueDateForLeave, setDueDateForLeave] = useState('');
    const [leaveErrors, setLeaveErrors] = useState<{start?: string, end?: string, reason?: string, relievers?: string, manager?: string, supervisor?: string}>({});
    const [sendLeaveEmail, setSendLeaveEmail] = useState(false);

    useEffect(() => {
        localStorage.setItem('usr_cached_users', JSON.stringify(users));
    }, [users]);

    useEffect(() => {
        if (currentUserId) {
            getDoc(doc(db, 'users', currentUserId)).then((uDoc) => {
                if (uDoc.exists()) {
                    const uData = { ...uDoc.data(), id: uDoc.id } as User;
                    setCurrentUserData(uData);
                    if (uData.managerId) setSelectedManagerId(uData.managerId);
                    if (uData.supervisorId) setSelectedSupervisorId(uData.supervisorId);
                }
            }).catch(console.error);
        }

        const qUsers = selectedDepartmentId 
            ? query(collection(db, 'users'), where('departmentId', '==', selectedDepartmentId))
            : collection(db, 'users');

        getDocs(qUsers).then((snap) => {
            const allUsers = snap.docs.map(d => ({ ...d.data(), id: d.id } as User));
            setUsers(allUsers);
        }).catch(console.error);
    }, [refreshTrigger, currentUserId, selectedDepartmentId]);

    const validateSwap = () => {
        const errs: any = {};
        if (!targetUser) errs.target = 'Please select a colleague';
        if (!swapDate) errs.date = 'Start date is required';
        if (swapType === 'period' && !swapEndDate) errs.endDate = 'End date is required';
        setSwapErrors(errs);
        return Object.keys(errs).length === 0;
    };

    const validateLeave = () => {
        const errs: any = {};
        if (!leaveStart) errs.start = 'Start date required';
        if (!leaveEnd) errs.end = 'End date required';
        if (!leaveReason) errs.reason = 'Reason is required';
        if (relieverIds.length === 0) errs.relievers = 'Please select at least one reliever';
        if (leaveStart && leaveEnd && leaveStart > leaveEnd) errs.end = 'End date cannot be before start date';

        setLeaveErrors(errs);
        return Object.keys(errs).length === 0;
    };

    const handleSwapSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!validateSwap()) return;
        if (!currentUserId) return;
        
        try {
            // Validate if both users have a shift on the swap date
            if (swapType === 'day' && swapDate) {
                const targetMonth = swapDate.slice(0, 7);
                const qSch = query(collection(db, 'schedules'), where('userId', 'in', [currentUserId, targetUser]), where('month', '==', targetMonth));
                const snap = await getDocs(qSch);
                const allSchedules = snap.docs.map(d => d.data() as any);
                
                // Helper to resolve shift (similar to SupervisorSwaps)
                const resolveShift = (dateStr: string, schedules: any[]) => {
                    const dayOfWeek = new Date(dateStr).getDay();
                    const specific = schedules.find(s => s.date === dateStr);
                    if (specific) return specific;
                    return schedules.find(sch => {
                        if (sch.date) return false;
                        let applies = false;
                        const isFri = sch.locationId?.toLowerCase().includes('friday') || sch.note?.toLowerCase().includes('friday');
                        if (dayOfWeek === 5) { if (isFri) applies = true; } else { if (!isFri && !(sch.locationId || '').includes('Holiday')) applies = true; }
                        if (applies) {
                            if (sch.validFrom && dateStr < sch.validFrom) applies = false;
                            if (sch.validTo && dateStr > sch.validTo) applies = false;
                        }
                        return applies;
                    });
                };

                // Validate current user
                const currentShift = resolveShift(swapDate, allSchedules.filter(s => s.userId === currentUserId));
                if (!currentShift || currentShift.locationId?.includes('Off')) {
                    setSwapErrors({ ...swapErrors, target: t('user.req.error.noShift') });
                    return;
                }

                // Validate target user
                const targetShift = resolveShift(swapDate, allSchedules.filter(s => s.userId === targetUser));
                if (!targetShift || targetShift.locationId?.includes('Off')) {
                    setSwapErrors({ ...swapErrors, target: t('user.req.error.targetNoShift') });
                    return;
                }
            }

            await addDoc(collection(db, 'swapRequests'), {
                from: currentUserId,
                to: targetUser,
                type: swapType,
                details: swapDetails,
                startDate: swapDate,
                endDate: swapType === 'period' ? swapEndDate : null,
                departmentId: currentUserData?.departmentId || null,
                status: 'pending',
                createdAt: Timestamp.now()
            });

            // Notify Target User
            await addDoc(collection(db, 'notifications'), {
                userId: targetUser,
                departmentId: currentUserData?.departmentId || null,
                title: 'طلب تبديل جديد',
                message: `لديك طلب تبديل جديد من ${currentUserData?.name || 'زميل'}`,
                link: '/incoming',
                readBy: [],
                createdAt: Timestamp.now(),
                type: 'request'
            });

            // Notify Supervisor
            await addDoc(collection(db, 'notifications'), {
                departmentId: currentUserData?.departmentId || null,
                targetRole: 'supervisor',
                title: 'طلب تبديل جديد',
                message: `طلب تبديل جديد من ${currentUserData?.name || 'زميل'}`,
                link: '/supervisor/swaps',
                readBy: [],
                createdAt: Timestamp.now(),
                type: 'request'
            });
            let emailNote = '';
            if (sendSwapEmail) {
                const targetObj = users.find(u => u.id === targetUser);
                const recipientEmails = [targetObj?.email].filter((e): e is string => Boolean(e));
                const emailRes = await sendOptionalEmail({
                    category: 'swap',
                    recipients: recipientEmails,
                    subject: `طلب تبديل وردية جديد من ${currentUserData?.name || 'زميل'}`,
                    title: 'لديك طلب تبديل وردية جديد',
                    body: `أرسل لك ${currentUserData?.name || 'زميلك'} طلب تبديل وردية عبر نظام جدول الأشعة. يمكنك مراجعة الطلب والموافقة أو الرفض من صفحة الطلبات الواردة.`,
                    details: [
                        { label: 'مقدم الطلب', value: currentUserData?.name || '-' },
                        { label: 'نوع التبديل', value: swapType === 'period' ? 'فترة' : swapType === 'month' ? 'شهر' : 'يوم واحد' },
                        { label: 'التاريخ', value: swapType === 'period' && swapEndDate ? `${swapDate} ← ${swapEndDate}` : swapDate || '-' },
                        ...(swapDetails.trim() ? [{ label: 'ملاحظات', value: swapDetails.trim() }] : []),
                    ],
                    actionPath: '/user/incoming',
                    actionLabel: 'فتح طلب التبديل',
                });
                emailNote = formatEmailOutcomeSuffix(emailRes, dir === 'rtl');
            }
            setToast({ msg: `${t('save')}${emailNote}`, type: 'success' });
            setTargetUser(''); setSwapDetails(''); setSwapDate(''); setSwapEndDate('');
            setTimeout(() => navigate('/user/history'), 1500);
        } catch (e) {
            console.error("Error in handleSwapSubmit:", e);
            setToast({ msg: `Error sending request: ${e instanceof Error ? e.message : String(e)}`, type: 'error' });
        }
    };

    const handleLeaveSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!validateLeave()) return;
        if (!currentUserId) return;
        
        try {
          const hasSupervisors = users.some(u => u.role === 'supervisor');
          const hasManagers = users.some(u => u.role === 'manager');
          
          let initialStatus = 'pending_reliever';
          if (!relieverIds || relieverIds.length === 0) {
              initialStatus = hasSupervisors ? 'pending_supervisor' : (hasManagers ? 'pending_manager' : 'approved');
          }

          const uName = currentUserData?.name || auth.currentUser?.displayName || auth.currentUser?.email?.split('@')[0] || currentUserId;
          const uEmail = currentUserData?.email || auth.currentUser?.email || '';

          await addDoc(collection(db, 'leaveRequests'), { 
              from: currentUserId, 
              userId: currentUserId,
              employeeId: currentUserId,
              userName: uName,
              userEmail: uEmail,
              employeeName: uName,
              typeOfLeave: leaveType,
              startDate: leaveStart, 
              endDate: leaveEnd, 
              duration: leaveDuration,
              reason: leaveReason, 
              relieverIds: relieverIds,
              dueDateForLeave: dueDateForLeave,
              hasSupervisors: hasSupervisors,
              hasManagers: hasManagers,
              departmentId: currentUserData?.departmentId || selectedDepartmentId || null,
              status: initialStatus, 
              createdAt: Timestamp.now() 
          });

          // Notify Supervisors if pending supervisor, or Relievers if pending reliever
          if (initialStatus === 'pending_reliever' && relieverIds.length > 0) {
              for (const rId of relieverIds) {
                  await addDoc(collection(db, 'notifications'), {
                      userId: rId,
                      departmentId: currentUserData?.departmentId || null,
                      title: 'طلب تغطية إجازة',
                      message: `طلب تغطية إجازة جديد من ${currentUserData?.name || 'زميل'}`,
                      link: '/user/incoming',
                      readBy: [],
                      createdAt: Timestamp.now(),
                      type: 'request'
                  });
              }
          } else if (initialStatus === 'pending_supervisor') {
              await addDoc(collection(db, 'notifications'), {
                  targetRole: 'supervisor',
                  departmentId: currentUserData?.departmentId || null,
                  title: 'طلب إجازة جديد',
                  message: `طلب إجازة جديد من ${currentUserData?.name || 'موظف'}`,
                  link: '/user/incoming',
                  readBy: [],
                  createdAt: Timestamp.now(),
                  type: 'request'
              });
          }
          let emailNote = '';
          if (sendLeaveEmail) {
              const targetEmails =
                  initialStatus === 'pending_reliever' && relieverIds.length > 0
                      ? users.filter(u => relieverIds.includes(u.id)).map(u => u.email).filter((e): e is string => Boolean(e))
                      : users.filter(u => u.role === 'supervisor').slice(0, 5).map(u => u.email).filter((e): e is string => Boolean(e));
              const emailRes = await sendOptionalEmail({
                  category: 'leave',
                  recipients: targetEmails,
                  subject: `طلب ${initialStatus === 'pending_reliever' ? 'تغطية إجازة' : 'إجازة'} من ${uName}`,
                  title: initialStatus === 'pending_reliever' ? 'طلب تغطية إجازة جديد' : 'طلب إجازة جديد',
                  body: `أرسل لك ${uName} طلب إجازة عبر نظام جدول قسم الأشعة للمراجعة والاعتماد.`,
                  details: [
                      { label: 'الموظف', value: uName },
                      { label: 'نوع الإجازة', value: leaveType },
                      { label: 'الفترة', value: `${leaveStart || '-'} ← ${leaveEnd || '-'}` },
                      ...(leaveDuration ? [{ label: 'المدة', value: leaveDuration }] : []),
                      ...(leaveReason.trim() ? [{ label: 'السبب', value: leaveReason.trim() }] : []),
                  ],
                  actionPath: '/user/incoming',
                  actionLabel: 'مراجعة الطلب',
              });
              emailNote = formatEmailOutcomeSuffix(emailRes, dir === 'rtl');
          }
          setToast({ msg: `${t('save')}${emailNote}`, type: 'success' });
          setLeaveStart(''); setLeaveEnd(''); setLeaveReason(''); setLeaveDuration(''); setRelieverIds([]); setDateHired(''); setDueDateForLeave('');
          setTimeout(() => navigate('/user/history'), 1500);
        } catch (e) { 
            console.error("Error in handleLeaveSubmit:", e);
            setToast({ msg: `Error sending request: ${e instanceof Error ? e.message : String(e)}`, type: 'error' }); 
        }
    };

    return (
        <div className="max-w-4xl mx-auto px-4 py-8 animate-fade-in" dir={dir}>
            {toast && <Toast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
            
            <div className="flex items-center gap-4 mb-8">
                <button onClick={() => navigate('/user')} className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-300 transition-colors">
                    <i className="fas fa-arrow-left rtl:rotate-180"></i>
                </button>
                <h1 className="text-2xl font-black text-slate-800">{t('user.tab.requests')}</h1>
            </div>

            <div className="grid md:grid-cols-2 gap-8">
                {/* Swap Request Form */}
                <div className="bg-white p-6 rounded-3xl shadow-lg border border-indigo-50 relative overflow-hidden">
                        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-indigo-500 to-purple-500"></div>
                    <div className="flex justify-between items-center mb-6">
                        <h3 className="font-bold text-slate-800 text-lg flex items-center gap-2">
                            <span className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center"><i className="fas fa-exchange-alt"></i></span>
                            {t('user.req.swap')}
                        </h3>
                    </div>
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
                                    className={`w-full bg-slate-50 border-none rounded-xl text-sm font-bold text-slate-600 py-2.5 focus:ring-2 focus:ring-indigo-100 ${swapErrors.date ? 'ring-2 ring-red-200 bg-red-50' : ''}`}
                                    value={swapDate}
                                    onChange={e => { setSwapDate(e.target.value); setSwapErrors({...swapErrors, date:''}) }}
                                />
                                {swapErrors.date && <p className="text-[10px] text-red-500 mt-1 ml-1">{swapErrors.date}</p>}
                                {swapType === 'period' && (
                                    <div className="mt-2">
                                        <label className="block text-xs font-bold text-slate-400 mb-1">End Date</label>
                                        <input 
                                            type="date"
                                            className={`w-full bg-slate-50 border-none rounded-xl text-sm font-bold text-slate-600 py-2.5 focus:ring-2 focus:ring-indigo-100 ${swapErrors.endDate ? 'ring-2 ring-red-200 bg-red-50' : ''}`}
                                            value={swapEndDate}
                                            onChange={e => { setSwapEndDate(e.target.value); setSwapErrors({...swapErrors, endDate:''}) }}
                                        />
                                        {swapErrors.endDate && <p className="text-[10px] text-red-500 mt-1 ml-1">{swapErrors.endDate}</p>}
                                    </div>
                                )}
                            </div>
                        </div>
                        <div>
                            <label className="text-xs font-bold text-slate-400 mb-1 block">{t('user.req.colleague')}</label>
                            <select 
                                className={`w-full bg-slate-50 border-none rounded-xl text-sm font-bold text-slate-600 py-3 focus:ring-2 focus:ring-indigo-100 ${swapErrors.target ? 'ring-2 ring-red-200 bg-red-50' : ''}`}
                                value={targetUser}
                                onChange={e => { setTargetUser(e.target.value); setSwapErrors({...swapErrors, target:''}) }}
                            >
                                <option value="">{t('user.req.colleague')}...</option>
                                {users.filter(u => {
                                    if (u.id === currentUserId) return false;
                                    if (['admin', 'supervisor', 'manager'].includes(u.role)) return false;
                                    
                                    const myCategory = currentUserData?.jobCategory?.toLowerCase();
                                    const uCategory = u.jobCategory?.toLowerCase();
                                    const uRole = u.role?.toLowerCase();
                                    const isUDoctor = uCategory === 'doctor' || uRole === 'doctor';
                                    
                                    if (myCategory === 'doctor') {
                                        return isUDoctor;
                                    } else if (myCategory === 'technician' || myCategory === 'technologist') {
                                        if (isUDoctor) return false;
                                        return uCategory === 'technician' || uCategory === 'technologist';
                                    } else if (myCategory === 'usg') {
                                        if (isUDoctor) return false;
                                        return uCategory === 'usg';
                                    }
                                    
                                    // For any other category (nurse, etc.), exclude doctors
                                    return !isUDoctor;
                                }).map(u => (
                                    <option key={u.id} value={u.id}>{u.name || u.email}</option>
                                ))}
                            </select>
                            {swapErrors.target && <p className="text-[10px] text-red-500 mt-1 ml-1">{swapErrors.target}</p>}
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
                        <div className="flex justify-start">
                            <EmailSendToggle
                                checked={sendSwapEmail}
                                onChange={setSendSwapEmail}
                                isAr={dir === 'rtl'}
                                labelAr="إرسال نسخة بالإيميل للزميل أيضاً"
                                labelEn="Also notify colleague by email"
                            />
                        </div>
                        <button type="submit" className="w-full bg-slate-900 text-white py-3 rounded-xl font-bold shadow-lg shadow-slate-300 hover:bg-slate-800 transition-all active:scale-95">
                            {t('user.req.send')}
                        </button>
                    </form>
                </div>

                {/* Leave Request Form */}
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
                                <input type="date" className={`w-full bg-slate-50 border-none rounded-xl text-sm font-bold text-slate-600 py-2.5 focus:ring-2 focus:ring-rose-100 ${leaveErrors.start ? 'ring-2 ring-red-200' : ''}`} value={leaveStart} onChange={e => {setLeaveStart(e.target.value); setLeaveErrors({...leaveErrors, start:''})}} />
                                {leaveErrors.start && <p className="text-[10px] text-red-500 mt-1">{leaveErrors.start}</p>}
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-400 mb-1">{t('user.req.to')}</label>
                                <input type="date" className={`w-full bg-slate-50 border-none rounded-xl text-sm font-bold text-slate-600 py-2.5 focus:ring-2 focus:ring-rose-100 ${leaveErrors.end ? 'ring-2 ring-red-200' : ''}`} value={leaveEnd} onChange={e => {setLeaveEnd(e.target.value); setLeaveErrors({...leaveErrors, end:''})}} />
                                {leaveErrors.end && <p className="text-[10px] text-red-500 mt-1">{leaveErrors.end}</p>}
                            </div>
                            <div className="col-span-2">
                                <label className="block text-xs font-bold text-slate-400 mb-1">{t('user.req.duration')}</label>
                                <input type="text" placeholder="e.g., 5 days" className="w-full bg-slate-50 border-none rounded-xl text-sm font-bold text-slate-600 py-2.5 focus:ring-2 focus:ring-rose-100" value={leaveDuration} onChange={e => setLeaveDuration(e.target.value)} />
                            </div>
                            <div className="col-span-2">
                                <label className="block text-xs font-bold text-slate-400 mb-1">{t('user.req.relievers')}</label>
                                <select multiple className={`w-full bg-slate-50 border-none rounded-xl text-sm font-bold text-slate-600 py-2.5 focus:ring-2 focus:ring-rose-100 min-h-[100px] ${leaveErrors.relievers ? 'ring-2 ring-red-200' : ''}`} value={relieverIds} onChange={e => {
                                    const selected = Array.from(e.target.selectedOptions, option => option.value);
                                    setRelieverIds(selected);
                                    setLeaveErrors({...leaveErrors, relievers:''});
                                }}>
                                    {users.filter(u => {
                                        if (u.id === currentUserId) return false;
                                        if (['admin', 'supervisor', 'manager'].includes(u.role)) return false;
                                        
                                        const myCategory = currentUserData?.jobCategory?.toLowerCase();
                                        const uCategory = u.jobCategory?.toLowerCase();
                                        const uRole = u.role?.toLowerCase();
                                        const isUDoctor = uCategory === 'doctor' || uRole === 'doctor';
                                        
                                        if (myCategory === 'doctor') {
                                            return isUDoctor;
                                        } else if (myCategory === 'technician' || myCategory === 'technologist') {
                                            if (isUDoctor) return false;
                                            return uCategory === 'technician' || uCategory === 'technologist';
                                        } else if (myCategory === 'usg') {
                                            if (isUDoctor) return false;
                                            return uCategory === 'usg';
                                        }
                                        
                                        // For any other category (nurse, etc.), exclude doctors
                                        return !isUDoctor;
                                    }).map(u => (
                                        <option key={u.id} value={u.id}>{u.name || u.email}</option>
                                    ))}
                                </select>
                                <p className="text-[10px] text-slate-400 mt-1">{t('user.req.holdCtrl')}</p>
                                {leaveErrors.relievers && <p className="text-[10px] text-red-500 mt-1">{leaveErrors.relievers}</p>}
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-400 mb-1">{t('user.req.dueDateForLeave')}</label>
                                <input type="date" className="w-full bg-slate-50 border-none rounded-xl text-sm font-bold text-slate-600 py-2.5 focus:ring-2 focus:ring-rose-100" value={dueDateForLeave} onChange={e => setDueDateForLeave(e.target.value)} />
                            </div>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-400 mb-1">{t('user.req.reason')}</label>
                            <textarea className={`w-full bg-slate-50 border-none rounded-xl text-sm p-3 focus:ring-2 focus:ring-rose-100 min-h-[80px] ${leaveErrors.reason ? 'ring-2 ring-red-200' : ''}`} placeholder="..." value={leaveReason} onChange={e => {setLeaveReason(e.target.value); setLeaveErrors({...leaveErrors, reason:''})}}></textarea>
                            {leaveErrors.reason && <p className="text-[10px] text-red-500 mt-1">{leaveErrors.reason}</p>}
                        </div>
                        <div className="flex justify-start">
                            <EmailSendToggle
                                checked={sendLeaveEmail}
                                onChange={setSendLeaveEmail}
                                isAr={dir === 'rtl'}
                                labelAr="إرسال نسخة بالإيميل للبديل / المشرف أيضاً"
                                labelEn="Also notify reliever / supervisor by email"
                            />
                        </div>
                        <button type="submit" className="w-full bg-white border-2 border-slate-100 text-slate-600 py-3 rounded-xl font-bold hover:bg-slate-50 hover:text-rose-600 hover:border-rose-100 transition-all active:scale-95">
                            {t('user.req.apply')}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
};

export default UserRequests;
