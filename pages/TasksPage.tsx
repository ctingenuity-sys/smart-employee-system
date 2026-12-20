import React, { useState, useEffect, useMemo } from 'react';
import { db, auth } from '../firebase';
// @ts-ignore
import { collection, addDoc, updateDoc, deleteDoc, doc, query, orderBy, Timestamp, limit, getDocs, where } from 'firebase/firestore';
import { DepartmentTask, Location } from '../types';
import Loading from '../components/Loading';
import Toast from '../components/Toast';
import Modal from '../components/Modal';
import VoiceInput from '../components/VoiceInput';
import { useLanguage } from '../contexts/LanguageContext';
import { useDepartment } from '../contexts/DepartmentContext';
import { useTheme } from '../contexts/ThemeContext';

interface ExtendedDepartmentTask extends DepartmentTask {
    description?: string;
    dueDate?: string;
    completedAt?: any;
}

const TasksPage: React.FC = () => {
    const { t, dir } = useLanguage();
    const isAr = dir === 'rtl';
    const { isDark } = useTheme();
    const { selectedDepartmentId } = useDepartment();
    const [tasks, setTasks] = useState<ExtendedDepartmentTask[]>(() => {
        try {
            const cached = localStorage.getItem('usr_cached_tasks');
            return cached ? JSON.parse(cached) : [];
        } catch {
            return [];
        }
    });
    const [locations, setLocations] = useState<Location[]>(() => {
        try {
            const cached = localStorage.getItem('usr_cached_task_locs');
            return cached ? JSON.parse(cached) : [];
        } catch {
            return [];
        }
    });
    const [loading, setLoading] = useState(true);
    const [toast, setToast] = useState<{ msg: string; type: 'success' | 'info' | 'error' } | null>(null);
    const [refreshTrigger, setRefreshTrigger] = useState(0);

    // Add Task Form
    const [newTaskTitle, setNewTaskTitle] = useState('');
    const [newTaskDesc, setNewTaskDesc] = useState('');
    const [newTaskLocation, setNewTaskLocation] = useState('');
    const [newTaskPriority, setNewTaskPriority] = useState<'low' | 'medium' | 'high'>('medium');
    const [newTaskDueDate, setNewTaskDueDate] = useState('');
    const [showAddForm, setShowAddForm] = useState(true);

    // Edit Modal
    const [editingTask, setEditingTask] = useState<ExtendedDepartmentTask | null>(null);

    // Global Board Filters
    const [searchQuery, setSearchQuery] = useState('');
    const [priorityFilter, setPriorityFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all');
    const [locationFilter, setLocationFilter] = useState<string>('all');
    const [onlyMyTasks, setOnlyMyTasks] = useState(false);

    // Filter State for Done Column
    const [doneMonth, setDoneMonth] = useState(new Date().toISOString().slice(0, 7));
    const [useDateFilter, setUseDateFilter] = useState(true);

    const userId = auth.currentUser?.uid;
    const userName = localStorage.getItem('username') || t('role.user');
    const storedRole = localStorage.getItem('role') || 'user';
    const isSupervisor = storedRole === 'admin' || storedRole === 'supervisor' || storedRole === 'manager';

    useEffect(() => {
        try {
            localStorage.setItem('usr_cached_tasks', JSON.stringify(tasks));
        } catch { /* ignore */ }
    }, [tasks]);

    useEffect(() => {
        try {
            localStorage.setItem('usr_cached_task_locs', JSON.stringify(locations));
        } catch { /* ignore */ }
    }, [locations]);

    useEffect(() => {
        if (!selectedDepartmentId) return;
        setLoading(true);

        const qLocs = query(collection(db, 'locations'), where('departmentId', '==', selectedDepartmentId));
        getDocs(qLocs)
            .then(snap => {
                setLocations(snap.docs.map((d: any) => ({ ...d.data(), id: d.id } as Location)));
            })
            .catch(() => { /* ignore */ });

        const qTasks = query(
            collection(db, 'departmentTasks'),
            where('departmentId', '==', selectedDepartmentId),
            orderBy('createdAt', 'desc'),
            limit(200)
        );
        getDocs(qTasks)
            .then((snap: any) => {
                setTasks(snap.docs.map((d: any) => ({ ...d.data(), id: d.id } as ExtendedDepartmentTask)));
                setLoading(false);
            })
            .catch(() => {
                setLoading(false);
            });
    }, [refreshTrigger, selectedDepartmentId]);

    const formatDateObj = (ts: any): Date | null => {
        if (!ts) return null;
        if (typeof ts.toDate === 'function') return ts.toDate();
        if (typeof ts.seconds === 'number') return new Date(ts.seconds * 1000);
        const parsed = new Date(ts);
        return isNaN(parsed.getTime()) ? null : parsed;
    };

    const isOverdue = (task: ExtendedDepartmentTask) => {
        if (!task.dueDate || task.status === 'done') return false;
        const today = new Date().toISOString().split('T')[0];
        return task.dueDate < today;
    };

    const handleAddTask = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!isSupervisor) return setToast({ msg: isAr ? 'غير مصرح لك بإضافة مهام' : 'Access Denied', type: 'error' });
        if (!newTaskTitle.trim() || !newTaskLocation) {
            return setToast({ msg: isAr ? 'يرجى إدخال عنوان المهمة والموقع' : 'Title and location are required', type: 'error' });
        }

        try {
            const payload = {
                title: newTaskTitle.trim(),
                description: newTaskDesc.trim() || '',
                location: newTaskLocation,
                departmentId: selectedDepartmentId,
                priority: newTaskPriority,
                dueDate: newTaskDueDate || '',
                status: 'pending' as const,
                createdBy: userName,
                createdAt: Timestamp.now(),
            };
            const docRef = await addDoc(collection(db, 'departmentTasks'), payload);
            setTasks(prev => [{ ...payload, id: docRef.id } as ExtendedDepartmentTask, ...prev]);
            setToast({ msg: isAr ? 'تمت إضافة المهمة بنجاح' : t('save'), type: 'success' });
            setNewTaskTitle('');
            setNewTaskDesc('');
            setNewTaskDueDate('');
        } catch {
            setToast({ msg: isAr ? 'حدث خطأ أثناء حفظ المهمة' : 'Error saving task', type: 'error' });
        }
    };

    const handleSaveEditTask = async () => {
        if (!editingTask || !editingTask.title.trim()) return;
        try {
            const patch = {
                title: editingTask.title.trim(),
                description: editingTask.description?.trim() || '',
                location: editingTask.location,
                priority: editingTask.priority,
                dueDate: editingTask.dueDate || '',
            };
            await updateDoc(doc(db, 'departmentTasks', editingTask.id), patch);
            setTasks(prev => prev.map(item => (item.id === editingTask.id ? { ...item, ...patch } : item)));
            setEditingTask(null);
            setToast({ msg: isAr ? 'تم تحديث المهمة' : 'Task updated', type: 'success' });
        } catch {
            setToast({ msg: isAr ? 'تعذر تحديث المهمة' : 'Update failed', type: 'error' });
        }
    };

    const handleStartTask = async (task: ExtendedDepartmentTask) => {
        if (!userId) return;
        try {
            await updateDoc(doc(db, 'departmentTasks', task.id), {
                status: 'in_progress',
                assignedTo: userId,
                assignedByName: userName,
            });
            setTasks(prev =>
                prev.map(item =>
                    item.id === task.id
                        ? { ...item, status: 'in_progress', assignedTo: userId, assignedByName: userName }
                        : item
                )
            );
            await addDoc(collection(db, 'actions'), {
                employeeId: userId,
                type: 'positive',
                description: `Started task: ${task.title}`,
                fromDate: new Date().toISOString().split('T')[0],
                toDate: new Date().toISOString().split('T')[0],
                createdAt: Timestamp.now(),
            });
            setToast({ msg: isAr ? 'تم استلام المهمة وإضافة نقاط مبادرة!' : 'Task started! Bonus points added.', type: 'success' });
        } catch {
            setToast({ msg: isAr ? 'حدث خطأ' : 'Error', type: 'error' });
        }
    };

    const handleCompleteTask = async (taskId: string) => {
        try {
            const now = Timestamp.now();
            await updateDoc(doc(db, 'departmentTasks', taskId), { status: 'done', completedAt: now });
            setTasks(prev => prev.map(item => (item.id === taskId ? { ...item, status: 'done', completedAt: now } : item)));
            setToast({ msg: isAr ? 'أحسنت! تم إنجاز المهمة.' : 'Great job! Task completed.', type: 'success' });
        } catch {
            setToast({ msg: isAr ? 'حدث خطأ' : 'Error', type: 'error' });
        }
    };

    const handleRevertTask = async (taskId: string) => {
        try {
            await updateDoc(doc(db, 'departmentTasks', taskId), {
                status: 'pending',
                assignedTo: null,
                assignedByName: null,
            });
            setTasks(prev =>
                prev.map(item =>
                    item.id === taskId ? { ...item, status: 'pending', assignedTo: undefined, assignedByName: undefined } : item
                )
            );
            setToast({ msg: t('task.revert'), type: 'info' });
        } catch {
            setToast({ msg: isAr ? 'حدث خطأ' : 'Error', type: 'error' });
        }
    };

    const deleteTask = async (taskId: string) => {
        if (!isSupervisor) return;
        if (!confirm(t('confirm') + '?')) return;
        try {
            await deleteDoc(doc(db, 'departmentTasks', taskId));
            setTasks(prev => prev.filter(item => item.id !== taskId));
            setToast({ msg: t('delete'), type: 'success' });
        } catch {
            setToast({ msg: isAr ? 'حدث خطأ' : 'Error', type: 'error' });
        }
    };

    const handleExportCSV = () => {
        const headers = isAr
            ? ['العنوان', 'الوصف', 'الموقع', 'الأولوية', 'الحالة', 'تاريخ الاستحقاق', 'المنشئ', 'المسند إليه']
            : ['Title', 'Description', 'Location', 'Priority', 'Status', 'Due Date', 'Created By', 'Assigned To'];
        const rows = filteredTasks.map(item => [
            `"${String(item.title || '').replace(/"/g, '""')}"`,
            `"${String(item.description || '').replace(/"/g, '""')}"`,
            `"${String(item.location || '').replace(/"/g, '""')}"`,
            item.priority,
            item.status,
            item.dueDate || '',
            `"${String(item.createdBy || '').replace(/"/g, '""')}"`,
            `"${String(item.assignedByName || '').replace(/"/g, '""')}"`,
        ].join(','));
        const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `tasks-${new Date().toISOString().split('T')[0]}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const filteredTasks = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return tasks.filter(item => {
            if (priorityFilter !== 'all' && item.priority !== priorityFilter) return false;
            if (locationFilter !== 'all' && item.location !== locationFilter) return false;
            if (onlyMyTasks && item.assignedTo !== userId) return false;
            if (q) {
                const hay = `${item.title || ''} ${item.description || ''} ${item.location || ''} ${item.assignedByName || ''} ${item.createdBy || ''}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [tasks, priorityFilter, locationFilter, onlyMyTasks, searchQuery, userId]);

    const pendingTasks = useMemo(
        () => filteredTasks.filter(item => item.status === 'pending').sort((a, b) => {
            const rank = { high: 0, medium: 1, low: 2 };
            return (rank[a.priority] ?? 1) - (rank[b.priority] ?? 1);
        }),
        [filteredTasks]
    );
    const inProgressTasks = useMemo(() => filteredTasks.filter(item => item.status === 'in_progress'), [filteredTasks]);
    const doneTasks = useMemo(() => {
        return filteredTasks.filter(item => {
            if (item.status !== 'done') return false;
            if (!useDateFilter) return true;
            const d = formatDateObj(item.completedAt || item.createdAt);
            return d ? d.toISOString().slice(0, 7) === doneMonth : false;
        });
    }, [filteredTasks, useDateFilter, doneMonth]);

    const kpis = useMemo(() => {
        const total = tasks.length;
        const pending = tasks.filter(x => x.status === 'pending').length;
        const active = tasks.filter(x => x.status === 'in_progress').length;
        const done = tasks.filter(x => x.status === 'done').length;
        const urgentOpen = tasks.filter(x => x.status !== 'done' && x.priority === 'high').length;
        const overdue = tasks.filter(isOverdue).length;
        const rate = total > 0 ? Math.round((done / total) * 100) : 0;
        return { total, pending, active, done, urgentOpen, overdue, rate };
    }, [tasks]);

    const uniqueLocations = useMemo(() => {
        const set = new Set<string>(locations.map(l => l.name));
        tasks.forEach(item => item.location && set.add(item.location));
        return Array.from(set).sort();
    }, [locations, tasks]);

    const priorityBadge = (p: 'low' | 'medium' | 'high') =>
        p === 'high'
            ? isDark ? 'bg-red-950/60 text-red-400 border border-red-900/50' : 'bg-red-100 text-red-700'
            : p === 'medium'
            ? isDark ? 'bg-amber-950/60 text-amber-400 border border-amber-900/50' : 'bg-amber-100 text-amber-700'
            : isDark ? 'bg-blue-950/60 text-blue-400 border border-blue-900/50' : 'bg-blue-50 text-blue-700';

    if (loading) return <Loading />;

    return (
        <div className={`min-h-screen pb-20 font-sans transition-colors duration-200 ${isDark ? 'dark-theme bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-800'}`} dir={dir}>
            {toast && <Toast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />}

            {/* Header */}
            <div className={`p-6 md:p-8 mb-6 text-white ${isDark ? 'bg-slate-900 border-b border-slate-800' : 'bg-gradient-to-l from-amber-500 to-orange-500 shadow-lg'}`}>
                <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-3xl font-black mb-1 flex items-center gap-3">
                            <i className={`fas fa-tasks ${isDark ? 'text-amber-400' : ''}`}></i> {t('task.title')}
                        </h1>
                        <p className={`${isDark ? 'text-slate-400' : 'text-amber-100'} font-bold text-sm`}>{t('task.subtitle')}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            onClick={() => setRefreshTrigger(r => r + 1)}
                            className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                            <i className="fas fa-rotate"></i>
                            <span>{isAr ? 'تحديث' : 'Refresh'}</span>
                        </button>
                        <button
                            onClick={handleExportCSV}
                            className="px-3.5 py-2 rounded-xl bg-white text-amber-700 hover:bg-amber-50 text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer"
                        >
                            <i className="fas fa-file-csv"></i>
                            <span>{isAr ? 'تصدير إكسل' : 'Export CSV'}</span>
                        </button>
                    </div>
                </div>
            </div>

            <div className="max-w-7xl mx-auto px-4 space-y-5">
                {/* KPI Summary Bar */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    {[
                        { label: isAr ? 'قيد الانتظار' : 'Pending', value: kpis.pending, cls: isDark ? 'text-slate-200' : 'text-slate-700', icon: 'fa-hourglass-start text-slate-400' },
                        { label: isAr ? 'قيد التنفيذ' : 'In Progress', value: kpis.active, cls: 'text-blue-600', icon: 'fa-spinner text-blue-500' },
                        { label: isAr ? 'منجزة' : 'Completed', value: kpis.done, cls: 'text-emerald-600', icon: 'fa-circle-check text-emerald-500' },
                        { label: isAr ? 'نسبة الإنجاز' : 'Completion', value: `${kpis.rate}%`, cls: 'text-amber-600', icon: 'fa-chart-pie text-amber-500' },
                        { label: isAr ? 'عاجلة مفتوحة' : 'Urgent Open', value: kpis.urgentOpen, cls: kpis.urgentOpen > 0 ? 'text-rose-600' : 'text-slate-500', icon: 'fa-fire text-rose-500' },
                        { label: isAr ? 'متأخرة' : 'Overdue', value: kpis.overdue, cls: kpis.overdue > 0 ? 'text-red-600' : 'text-emerald-600', icon: 'fa-calendar-xmark text-red-500' },
                    ].map((s, idx) => (
                        <div key={idx} className={`rounded-2xl border p-3.5 ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'}`}>
                            <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
                                <span>{s.label}</span>
                                <i className={`fas ${s.icon}`}></i>
                            </div>
                            <div className={`text-2xl font-black font-mono mt-1 ${s.cls}`}>{s.value}</div>
                        </div>
                    ))}
                </div>

                {/* Add Task Form (Supervisor Only) */}
                {isSupervisor && (
                    <div className={`rounded-3xl shadow-sm border overflow-hidden ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-amber-100'}`}>
                        <button
                            type="button"
                            onClick={() => setShowAddForm(p => !p)}
                            className="w-full px-5 py-3.5 flex items-center justify-between text-start cursor-pointer"
                        >
                            <h3 className={`font-black text-base flex items-center gap-2 ${isDark ? 'text-white' : 'text-slate-800'}`}>
                                <i className="fas fa-plus-circle text-amber-500"></i> {t('task.add')}
                            </h3>
                            <i className={`fas fa-chevron-${showAddForm ? 'up' : 'down'} text-slate-400 text-xs`}></i>
                        </button>
                        {showAddForm && (
                            <form onSubmit={handleAddTask} className="px-5 pb-5 space-y-3 border-t border-slate-100 dark:border-slate-800 pt-4">
                                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                                    <div className="md:col-span-5">
                                        <label className="text-xs font-bold block mb-1 text-slate-400">{t('comm.ann.title')}</label>
                                        <VoiceInput
                                            value={newTaskTitle}
                                            onChange={setNewTaskTitle}
                                            onTranscript={setNewTaskTitle}
                                            placeholder={isAr ? 'عنوان المهمة...' : 'Task title...'}
                                        />
                                    </div>
                                    <div className="md:col-span-3">
                                        <label className="text-xs font-bold block mb-1 text-slate-400">{t('location')}</label>
                                        <select
                                            className={`w-full border rounded-xl p-2.5 text-sm font-bold outline-none cursor-pointer ${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-700'}`}
                                            value={newTaskLocation}
                                            onChange={e => setNewTaskLocation(e.target.value)}
                                        >
                                            <option value="">{isAr ? 'اختر الموقع...' : 'Select location...'}</option>
                                            {locations.map(l => <option key={l.id} value={l.name}>{l.name}</option>)}
                                        </select>
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="text-xs font-bold block mb-1 text-slate-400">{t('comm.ann.priority')}</label>
                                        <select
                                            className={`w-full border rounded-xl p-2.5 text-sm font-bold outline-none cursor-pointer ${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-700'}`}
                                            value={newTaskPriority}
                                            onChange={e => setNewTaskPriority(e.target.value as any)}
                                        >
                                            <option value="low">{t('task.priority.low')}</option>
                                            <option value="medium">{t('task.priority.medium')}</option>
                                            <option value="high">{t('task.priority.high')}</option>
                                        </select>
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="text-xs font-bold block mb-1 text-slate-400">{isAr ? 'تاريخ الاستحقاق' : 'Due Date'}</label>
                                        <input
                                            type="date"
                                            value={newTaskDueDate}
                                            onChange={e => setNewTaskDueDate(e.target.value)}
                                            className={`w-full border rounded-xl p-2.5 text-xs font-bold outline-none ${isDark ? 'bg-slate-800 border-slate-700 text-white [color-scheme:dark]' : 'bg-slate-50 border-slate-200 text-slate-700'}`}
                                        />
                                    </div>
                                </div>
                                <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-end">
                                    <div className="flex-1">
                                        <input
                                            type="text"
                                            value={newTaskDesc}
                                            onChange={e => setNewTaskDesc(e.target.value)}
                                            placeholder={isAr ? 'تفاصيل أو ملاحظات إضافية (اختياري)...' : 'Additional details or notes (optional)...'}
                                            className={`w-full border rounded-xl px-3.5 py-2.5 text-xs font-semibold outline-none ${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-700'}`}
                                        />
                                    </div>
                                    <button type="submit" className="bg-amber-600 text-white px-8 py-2.5 rounded-xl font-black text-sm hover:bg-amber-700 shadow-lg shadow-amber-600/20 cursor-pointer shrink-0">
                                        <i className="fas fa-plus me-1"></i> {t('add')}
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                )}

                {/* Search & Filter Toolbar */}
                <div className={`rounded-2xl border p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'}`}>
                    <div className="flex flex-wrap items-center gap-2 flex-1">
                        <div className="relative flex-1 min-w-[200px] max-w-sm">
                            <i className={`fas fa-search absolute ${isAr ? 'right-3' : 'left-3'} top-2.5 text-slate-400 text-xs`}></i>
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                                placeholder={isAr ? 'بحث في المهام، الموقع، أو اسم الموظف...' : 'Search tasks, location, assignee...'}
                                className={`w-full border rounded-xl py-2 text-xs font-bold outline-none ${isAr ? 'pr-8 pl-3' : 'pl-8 pr-3'} ${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-700'}`}
                            />
                        </div>
                        <select
                            value={locationFilter}
                            onChange={e => setLocationFilter(e.target.value)}
                            className={`border rounded-xl px-3 py-2 text-xs font-bold outline-none cursor-pointer ${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-700'}`}
                        >
                            <option value="all">{isAr ? 'كل المواقع' : 'All Locations'}</option>
                            {uniqueLocations.map(loc => <option key={loc} value={loc}>{loc}</option>)}
                        </select>
                        <label className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${onlyMyTasks ? 'bg-indigo-600 text-white border-indigo-600' : isDark ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'}`}>
                            <input type="checkbox" checked={onlyMyTasks} onChange={e => setOnlyMyTasks(e.target.checked)} className="hidden" />
                            <i className="fas fa-user-check text-[11px]"></i>
                            <span>{isAr ? 'مهامي فقط' : 'My Tasks'}</span>
                        </label>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {(['all', 'high', 'medium', 'low'] as const).map(p => (
                            <button
                                key={p}
                                type="button"
                                onClick={() => setPriorityFilter(p)}
                                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                                    priorityFilter === p
                                        ? 'bg-slate-900 text-white border-slate-900'
                                        : isDark ? 'bg-slate-800 text-slate-300 border-slate-700' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                }`}
                            >
                                {p === 'all' ? (isAr ? 'كل الأولويات' : 'All') : t(`task.priority.${p}`)}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Kanban Board */}
                <div className="grid md:grid-cols-3 gap-5 overflow-x-auto pb-4">
                    {/* Column 1: PENDING */}
                    <div className={`rounded-3xl p-4 min-w-[290px] h-fit border ${isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-100 border-transparent'}`}>
                        <div className="flex justify-between items-center mb-4 px-2">
                            <h4 className={`font-black flex items-center gap-2 ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                                <span className="w-3 h-3 rounded-full bg-slate-400"></span> {t('task.pending')}
                            </h4>
                            <span className={`px-2.5 py-0.5 rounded-full text-xs font-black ${isDark ? 'bg-slate-800 text-slate-300' : 'bg-white text-slate-600'}`}>
                                {pendingTasks.length}
                            </span>
                        </div>
                        <div className="space-y-3">
                            {pendingTasks.length === 0 ? (
                                <div className="text-center py-8 text-xs font-bold text-slate-400 border-2 border-dashed border-slate-300/60 rounded-2xl">
                                    {isAr ? 'لا توجد مهام معلقة' : 'No pending tasks'}
                                </div>
                            ) : pendingTasks.map(task => {
                                const overdue = isOverdue(task);
                                const created = formatDateObj(task.createdAt);
                                return (
                                    <div key={task.id} className={`p-4 rounded-2xl shadow-sm border hover:shadow-md transition-all group relative overflow-hidden ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                                        <div className={`absolute ${dir === 'rtl' ? 'left-0' : 'right-0'} top-0 bottom-0 w-1 ${task.priority === 'high' ? 'bg-red-500' : task.priority === 'medium' ? 'bg-amber-400' : 'bg-blue-400'}`}></div>
                                        <div className="flex justify-between items-start mb-2">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${priorityBadge(task.priority)}`}>
                                                    {t(`task.priority.${task.priority}`)}
                                                </span>
                                                {task.dueDate && (
                                                    <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${overdue ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                                                        <i className="fas fa-calendar-day me-1"></i>{task.dueDate}
                                                    </span>
                                                )}
                                            </div>
                                            {isSupervisor && (
                                                <div className="flex items-center gap-1">
                                                    <button onClick={() => setEditingTask(task)} className="text-slate-400 hover:text-indigo-500 p-1 cursor-pointer" title={t('edit')}><i className="fas fa-pen text-xs"></i></button>
                                                    <button onClick={() => deleteTask(task.id)} className="text-slate-400 hover:text-red-500 p-1 cursor-pointer" title={t('delete')}><i className="fas fa-trash text-xs"></i></button>
                                                </div>
                                            )}
                                        </div>
                                        <h5 className={`font-black text-sm mb-1 ${isDark ? 'text-white' : 'text-slate-800'}`}>{task.title}</h5>
                                        {task.description && <p className="text-xs text-slate-500 mb-2 leading-relaxed">{task.description}</p>}
                                        <p className="text-xs mb-3 text-slate-400 font-semibold"><i className="fas fa-map-marker-alt mx-1"></i> {task.location}</p>
                                        <div className={`flex justify-between items-center border-t pt-3 ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                                            <span className="text-[10px] text-slate-400 font-semibold">
                                                {task.createdBy}{created ? ` · ${created.toLocaleDateString()}` : ''}
                                            </span>
                                            <button onClick={() => handleStartTask(task)} className="text-xs bg-indigo-600 text-white px-3.5 py-1.5 rounded-lg hover:bg-indigo-700 font-bold shadow-sm cursor-pointer">
                                                {t('task.start')}
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Column 2: IN PROGRESS */}
                    <div className={`rounded-3xl p-4 min-w-[290px] h-fit border ${isDark ? 'bg-blue-950/20 border-blue-900/40' : 'bg-blue-50 border-transparent'}`}>
                        <div className="flex justify-between items-center mb-4 px-2">
                            <h4 className={`font-black flex items-center gap-2 ${isDark ? 'text-blue-400' : 'text-blue-800'}`}>
                                <span className="w-3 h-3 rounded-full bg-blue-500 animate-pulse"></span> {t('task.progress')}
                            </h4>
                            <span className={`px-2.5 py-0.5 rounded-full text-xs font-black ${isDark ? 'bg-slate-800 text-blue-400' : 'bg-white text-blue-600'}`}>
                                {inProgressTasks.length}
                            </span>
                        </div>
                        <div className="space-y-3">
                            {inProgressTasks.length === 0 ? (
                                <div className="text-center py-8 text-xs font-bold text-blue-400 border-2 border-dashed border-blue-200 rounded-2xl">
                                    {isAr ? 'لا توجد مهام قيد التنفيذ' : 'Nothing in progress'}
                                </div>
                            ) : inProgressTasks.map(task => {
                                const overdue = isOverdue(task);
                                return (
                                    <div key={task.id} className={`p-4 rounded-2xl shadow-md border relative group ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-blue-100'}`}>
                                        <div className="flex justify-between items-start mb-2">
                                            <div className="flex items-center gap-2">
                                                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${isDark ? 'bg-blue-900/50 text-blue-400' : 'bg-blue-100 text-blue-600'}`}>
                                                    <i className="fas fa-user-clock"></i>
                                                </div>
                                                <span className={`text-xs font-bold ${isDark ? 'text-blue-300' : 'text-blue-800'}`}>{task.assignedByName || 'Unknown'}</span>
                                            </div>
                                            {isSupervisor && (
                                                <div className="flex items-center gap-1">
                                                    <button onClick={() => setEditingTask(task)} className="text-slate-400 hover:text-indigo-500 p-1 cursor-pointer"><i className="fas fa-pen text-xs"></i></button>
                                                    <button onClick={() => deleteTask(task.id)} className="text-slate-400 hover:text-red-500 p-1 cursor-pointer"><i className="fas fa-trash text-xs"></i></button>
                                                </div>
                                            )}
                                        </div>
                                        <h5 className={`font-black text-sm mb-1 ${isDark ? 'text-white' : 'text-slate-800'}`}>{task.title}</h5>
                                        {task.description && <p className="text-xs text-slate-500 mb-2 leading-relaxed">{task.description}</p>}
                                        <div className="flex flex-wrap items-center gap-2 mb-3 text-xs">
                                            <span className="text-slate-400 font-semibold"><i className="fas fa-map-marker-alt mx-1"></i> {task.location}</span>
                                            {task.dueDate && (
                                                <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${overdue ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                                                    {task.dueDate}
                                                </span>
                                            )}
                                        </div>
                                        <div className={`flex justify-between items-center border-t pt-3 gap-2 ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                                            {(isSupervisor || task.assignedTo === userId) ? (
                                                <>
                                                    <button onClick={() => handleRevertTask(task.id)} className="text-[11px] font-bold px-2 text-slate-400 hover:text-slate-600 cursor-pointer">
                                                        {t('task.revert')}
                                                    </button>
                                                    <button onClick={() => handleCompleteTask(task.id)} className="flex-1 text-xs bg-emerald-500 text-white px-2 py-2 rounded-lg hover:bg-emerald-600 font-bold shadow-sm cursor-pointer">
                                                        {t('task.complete')} <i className="fas fa-check mx-1"></i>
                                                    </button>
                                                </>
                                            ) : (
                                                <span className="text-[10px] text-slate-400 italic w-full text-center">{isAr ? 'قيد العمل بواسطة زميل' : 'In progress by colleague'}</span>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Column 3: DONE */}
                    <div className={`rounded-3xl p-4 min-w-[290px] h-fit border ${isDark ? 'bg-emerald-950/20 border-emerald-900/40' : 'bg-emerald-50 border-transparent'}`}>
                        <div className="flex flex-col gap-3 mb-4 px-2">
                            <div className="flex justify-between items-center">
                                <h4 className={`font-black flex items-center gap-2 ${isDark ? 'text-emerald-400' : 'text-emerald-800'}`}>
                                    <span className="w-3 h-3 rounded-full bg-emerald-500"></span> {t('task.done')}
                                </h4>
                                <span className={`px-2.5 py-0.5 rounded-full text-xs font-black ${isDark ? 'bg-slate-800 text-emerald-400' : 'bg-white text-emerald-600'}`}>
                                    {doneTasks.length}
                                </span>
                            </div>
                            <div className={`flex items-center gap-2 p-1.5 rounded-xl ${isDark ? 'bg-slate-800/80 border border-slate-700' : 'bg-white/70'}`}>
                                <button
                                    onClick={() => setUseDateFilter(!useDateFilter)}
                                    className={`px-3 py-1.5 rounded-lg text-[10px] font-bold whitespace-nowrap cursor-pointer ${!useDateFilter ? 'bg-emerald-600 text-white' : isDark ? 'bg-slate-700 text-emerald-300' : 'bg-white text-emerald-600 border border-emerald-100'}`}
                                >
                                    {useDateFilter ? (isAr ? 'عرض الكل' : 'View All') : (isAr ? 'تصفية بالشهر' : 'By Month')}
                                </button>
                                {useDateFilter && (
                                    <input
                                        type="month"
                                        className={`flex-1 rounded-lg px-2 py-1 text-[10px] font-bold outline-none min-w-0 ${isDark ? 'bg-slate-900 border border-slate-700 text-emerald-300 [color-scheme:dark]' : 'bg-white border border-emerald-100 text-emerald-800'}`}
                                        value={doneMonth}
                                        onChange={e => setDoneMonth(e.target.value)}
                                    />
                                )}
                            </div>
                        </div>
                        <div className="space-y-3">
                            {doneTasks.map(task => (
                                <div key={task.id} className={`p-4 rounded-2xl shadow-sm border group opacity-85 hover:opacity-100 transition-opacity ${isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white/90 border-emerald-100'}`}>
                                    <div className="flex justify-between items-start mb-2">
                                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${priorityBadge(task.priority)}`}>
                                            {t(`task.priority.${task.priority}`)}
                                        </span>
                                        {isSupervisor && (
                                            <div className="flex items-center gap-1">
                                                <button onClick={() => handleRevertTask(task.id)} className="text-slate-400 hover:text-amber-500 p-1 cursor-pointer" title={isAr ? 'إعادة فتح' : 'Reopen'}><i className="fas fa-rotate-left text-xs"></i></button>
                                                <button onClick={() => deleteTask(task.id)} className="text-slate-400 hover:text-red-500 p-1 cursor-pointer"><i className="fas fa-trash text-xs"></i></button>
                                            </div>
                                        )}
                                    </div>
                                    <h5 className={`font-bold text-sm mb-1 line-through opacity-75 ${isDark ? 'text-slate-300' : 'text-slate-800'}`}>{task.title}</h5>
                                    <p className="text-xs mb-3 text-slate-400"><i className="fas fa-map-marker-alt mx-1"></i> {task.location}</p>
                                    <div className={`flex justify-between items-center border-t pt-2.5 ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${isDark ? 'text-emerald-400 bg-emerald-950/60' : 'text-emerald-700 bg-emerald-100'}`}>
                                            {t('task.done')}
                                        </span>
                                        <span className="text-[10px] text-slate-400 font-semibold">{task.assignedByName}</span>
                                    </div>
                                </div>
                            ))}
                            {doneTasks.length === 0 && (
                                <div className="text-center py-8 opacity-60 text-xs font-bold border-2 border-dashed border-emerald-200 rounded-2xl text-emerald-500">
                                    {isAr ? 'لا توجد مهام منجزة في هذه الفترة' : 'No completed tasks in range'}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Edit Task Modal */}
            <Modal isOpen={Boolean(editingTask)} onClose={() => setEditingTask(null)} title={isAr ? 'تعديل المهمة' : 'Edit Task'}>
                {editingTask && (
                    <div className="space-y-4">
                        <div>
                            <label className="text-xs font-bold text-slate-500 block mb-1">{isAr ? 'العنوان' : 'Title'}</label>
                            <input
                                className="w-full p-3 border border-slate-200 rounded-xl font-bold text-sm outline-none focus:ring-2 focus:ring-amber-200"
                                value={editingTask.title}
                                onChange={e => setEditingTask({ ...editingTask, title: e.target.value })}
                            />
                        </div>
                        <div>
                            <label className="text-xs font-bold text-slate-500 block mb-1">{isAr ? 'الوصف' : 'Description'}</label>
                            <textarea
                                className="w-full p-3 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-amber-200 min-h-[80px]"
                                value={editingTask.description || ''}
                                onChange={e => setEditingTask({ ...editingTask, description: e.target.value })}
                            />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                                <label className="text-xs font-bold text-slate-500 block mb-1">{t('location')}</label>
                                <select
                                    className="w-full p-2.5 border border-slate-200 rounded-xl text-xs font-bold"
                                    value={editingTask.location}
                                    onChange={e => setEditingTask({ ...editingTask, location: e.target.value })}
                                >
                                    {uniqueLocations.map(loc => <option key={loc} value={loc}>{loc}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="text-xs font-bold text-slate-500 block mb-1">{t('comm.ann.priority')}</label>
                                <select
                                    className="w-full p-2.5 border border-slate-200 rounded-xl text-xs font-bold"
                                    value={editingTask.priority}
                                    onChange={e => setEditingTask({ ...editingTask, priority: e.target.value as any })}
                                >
                                    <option value="low">{t('task.priority.low')}</option>
                                    <option value="medium">{t('task.priority.medium')}</option>
                                    <option value="high">{t('task.priority.high')}</option>
                                </select>
                            </div>
                            <div>
                                <label className="text-xs font-bold text-slate-500 block mb-1">{isAr ? 'الاستحقاق' : 'Due Date'}</label>
                                <input
                                    type="date"
                                    className="w-full p-2.5 border border-slate-200 rounded-xl text-xs font-bold"
                                    value={editingTask.dueDate || ''}
                                    onChange={e => setEditingTask({ ...editingTask, dueDate: e.target.value })}
                                />
                            </div>
                        </div>
                        <button
                            onClick={handleSaveEditTask}
                            className="w-full bg-amber-600 hover:bg-amber-700 text-white py-3 rounded-xl font-black text-sm cursor-pointer"
                        >
                            {isAr ? 'حفظ التعديلات' : 'Save Changes'}
                        </button>
                    </div>
                )}
            </Modal>
        </div>
    );
};

export default TasksPage;