import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
// @ts-ignore
import { collection, addDoc, doc, updateDoc, deleteDoc, onSnapshot, query, where, Timestamp, getDocs } from 'firebase/firestore';
import { useDepartment } from '../contexts/DepartmentContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import Toast from '../components/Toast';
import { PrintHeader, PrintFooter } from '../components/PrintLayout';

interface Supply {
    id: string;
    type: 'stent' | 'balloon' | 'dcb' | 'other' | 'doctor' | 'procedure';
    name: string;
}

interface UsedSupply {
    name: string;
    size: string;
    count: number;
}

interface CathLabRecord {
    id: string;
    patientFileNumber: string;
    patientName: string;
    doctorName: string;
    date: string;
    procedureType?: string;
    stentType: string;
    stentCount?: number;
    balloonType: string;
    balloonCount?: number;
    usedDcbPrevial?: boolean;
    dcbPrevialCount?: number;
    stents?: UsedSupply[];
    balloons?: UsedSupply[];
    dcbs?: UsedSupply[];
    otherSupplies?: UsedSupply[];
    // Hotline (STEMI / Emergency) Fields
    isHotline?: boolean;
    nationality?: string;
    coverageType?: 'cash' | 'company' | 'ministry' | string;
    firstEcgTime?: string;
    arrivedCathLabTime?: string;
    vascularAccessTime?: string;
    doorToDeviceTime?: string;
    endingProcedureTime?: string;
    conclusion?: string;
    departmentId: string;
    createdAt: any;
    createdBy: string;
    updatedAt?: any;
    updatedBy?: string;
}

const CathLabUsage: React.FC = () => {
    const { selectedDepartmentId } = useDepartment();
    const { t, language } = useLanguage();
    const [supplies, setSupplies] = useState<Supply[]>([]);
    const [records, setRecords] = useState<CathLabRecord[]>([]);
    const [toast, setToast] = useState<{msg: string, type: 'success' | 'error'} | null>(null);

    const [activeTab, setActiveTab] = useState<'form' | 'report' | 'manage'>('form');

    // User State from AuthContext with fallback
    const { role: authRole, userName: authUserName } = useAuth();
    const [userRole, setUserRole] = useState(authRole || 'user');
    const [userName, setUserName] = useState(authUserName || '');

    useEffect(() => {
        if (authRole) setUserRole(authRole);
        if (authUserName) setUserName(authUserName);
    }, [authRole, authUserName]);

    // Management State
    const [newSupplyName, setNewSupplyName] = useState('');
    const [newSupplyType, setNewSupplyType] = useState<'stent' | 'balloon' | 'dcb' | 'other' | 'doctor' | 'procedure'>('stent');

    // Filtered supplies
    const stents = supplies.filter(s => s.type === 'stent');
    const balloons = supplies.filter(s => s.type === 'balloon');
    const dcbs = supplies.filter(s => s.type === 'dcb');
    const otherSupplies = supplies.filter(s => s.type === 'other');
    const doctors = supplies.filter(s => s.type === 'doctor');
    const procedures = supplies.filter(s => s.type === 'procedure');

    // Form State
    const [patientFile, setPatientFile] = useState('');
    const [patientName, setPatientName] = useState('');
    const [doctorName, setDoctorName] = useState('');
    const [recordDate, setRecordDate] = useState(new Date().toISOString().split('T')[0]);
    const [procedureType, setProcedureType] = useState('CAG');
    const [customProcedureType, setCustomProcedureType] = useState('');
    const [showSupplies, setShowSupplies] = useState(false);
    const [selectedDcbsMap, setSelectedDcbsMap] = useState<Record<string, { checked: boolean, size: string, count: number|'' }>>({});
    const [selectedOthersMap, setSelectedOthersMap] = useState<Record<string, { checked: boolean, size: string, count: number|'' }>>({});
    const [stentsList, setStentsList] = useState<{name: string, size: string, count: number|'', isCustom?: boolean}[]>([{name: '', size: '', count: '', isCustom: false}]);
    const [balloonsList, setBalloonsList] = useState<{name: string, size: string, count: number|'', isCustom?: boolean}[]>([{name: '', size: '', count: '', isCustom: false}]);

    // Hotline Form State
    const [isHotline, setIsHotline] = useState(false);
    const [nationality, setNationality] = useState('');
    const [coverageType, setCoverageType] = useState<'cash' | 'company' | 'ministry' | ''>('');
    const [firstEcgTime, setFirstEcgTime] = useState('');
    const [arrivedCathLabTime, setArrivedCathLabTime] = useState('');
    const [vascularAccessTime, setVascularAccessTime] = useState('');
    const [doorToDeviceTime, setDoorToDeviceTime] = useState('');
    const [endingProcedureTime, setEndingProcedureTime] = useState('');
    const [conclusion, setConclusion] = useState('');

    // Edit Modal State (Supervisor / Admin)
    const [editingRecord, setEditingRecord] = useState<CathLabRecord | null>(null);
    const [editPatientFile, setEditPatientFile] = useState('');
    const [editPatientName, setEditPatientName] = useState('');
    const [editDoctorName, setEditDoctorName] = useState('');
    const [editRecordDate, setEditRecordDate] = useState('');
    const [editProcedureType, setEditProcedureType] = useState('');
    const [editIsHotline, setEditIsHotline] = useState(false);
    const [editNationality, setEditNationality] = useState('');
    const [editCoverageType, setEditCoverageType] = useState<'cash' | 'company' | 'ministry' | ''>('');
    const [editFirstEcgTime, setEditFirstEcgTime] = useState('');
    const [editArrivedCathLabTime, setEditArrivedCathLabTime] = useState('');
    const [editVascularAccessTime, setEditVascularAccessTime] = useState('');
    const [editDoorToDeviceTime, setEditDoorToDeviceTime] = useState('');
    const [editEndingProcedureTime, setEditEndingProcedureTime] = useState('');
    const [editConclusion, setEditConclusion] = useState('');
    const [isSavingEdit, setIsSavingEdit] = useState(false);

    // Quick-View Modal State
    const [viewingHotlineRecord, setViewingHotlineRecord] = useState<CathLabRecord | null>(null);

    // Report Hotline Filter
    const [reportHotlineFilter, setReportHotlineFilter] = useState<'all' | 'hotline' | 'regular'>('all');
    const [recordsRefreshTrigger, setRecordsRefreshTrigger] = useState(0);

    // Helpers
    const getCurrentTimeString = () => {
        const now = new Date();
        const hours = String(now.getHours()).padStart(2, '0');
        const minutes = String(now.getMinutes()).padStart(2, '0');
        return `${hours}:${minutes}`;
    };

    const formatCoverageLabel = (type?: string) => {
        if (!type) return '-';
        switch (type) {
            case 'cash': return language === 'en' ? 'Cash' : 'كاش (نقدي)';
            case 'company': return language === 'en' ? 'Company / Ins.' : 'شركة / تأمين';
            case 'ministry': return language === 'en' ? 'Ministry of Health' : 'وزارة الصحة';
            default: return type;
        }
    };

    useEffect(() => {
        if (procedureType && (procedureType === 'CAG+PCI' || procedureType.toLowerCase().includes('pci'))) {
            setShowSupplies(true);
        } else {
            setShowSupplies(false);
        }
    }, [procedureType]);

    // Report State
    const [reportStart, setReportStart] = useState(new Date().toISOString().split('T')[0]);
    const [reportEnd, setReportEnd] = useState(new Date().toISOString().split('T')[0]);
    const [reportMode, setReportMode] = useState<'records' | 'summary'>('records');
    const [reportProcedureType, setReportProcedureType] = useState('all');
    const [reportDoctorName, setReportDoctorName] = useState('all');
    const [reportSearch, setReportSearch] = useState('');

    useEffect(() => {
        const unsubSupplies = onSnapshot(query(collection(db, 'cath_lab_supplies')), (snap: any) => {
            setSupplies(snap.docs.map((d: any) => ({ ...d.data(), id: d.id } as Supply)));
        }, (err: any) => {
            console.warn("Cath supplies listener error:", err);
        });

        return () => {
            unsubSupplies();
        };
    }, []);

    useEffect(() => {
        if (activeTab !== 'report') return;
        
        const fetchRecords = async () => {
            try {
                const q = query(
                    collection(db, 'cath_lab_records'), 
                    ... (selectedDepartmentId ? [where('departmentId', '==', selectedDepartmentId)] : []),
                    where('date', '>=', reportStart),
                    where('date', '<=', reportEnd)
                );
                const snap = await getDocs(q);
                let fetched = snap.docs.map((d: any) => ({ ...d.data(), id: d.id } as CathLabRecord));
                fetched.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
                setRecords(fetched);
            } catch (err: any) {
                console.warn("Cath records fetch error:", err);
            }
        };
        fetchRecords();
    }, [selectedDepartmentId, reportStart, reportEnd, activeTab, recordsRefreshTrigger]);

    const handleAddSupply = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newSupplyName) return;
        try {
            await addDoc(collection(db, 'cath_lab_supplies'), {
                name: newSupplyName,
                type: newSupplyType,
            });
            setNewSupplyName('');
            setToast({ msg: t('cath.msgAdded'), type: 'success' });
        } catch (error) {
            setToast({ msg: t('cath.msgErr'), type: 'error' });
        }
    };

    const handleDeleteSupply = async (id: string) => {
        if (!window.confirm(t('cath.confirmDel'))) return;
        try {
            await deleteDoc(doc(db, 'cath_lab_supplies', id));
            setToast({ msg: t('cath.msgDeleted'), type: 'success' });
        } catch (error) {
            setToast({ msg: t('cath.msgErr'), type: 'error' });
        }
    };

    const handleAddRecord = async (e: React.FormEvent) => {
        e.preventDefault();
        const finalProcedure = procedureType === '__custom__' ? customProcedureType : procedureType;
        const validStents = showSupplies ? stentsList.filter(s => s.name) : [];
        const validBalloons = showSupplies ? balloonsList.filter(b => b.name) : [];
        
        const validDcbs = showSupplies 
            ? Object.entries(selectedDcbsMap)
                .filter(([_, val]) => val.checked)
                .map(([id, val]) => {
                    const supplyItem = dcbs.find(d => d.id === id);
                    return {
                        name: supplyItem ? supplyItem.name : 'DCB',
                        size: val.size,
                        count: Number(val.count) || 1
                    };
                })
            : [];
        
        const validOthers = showSupplies
            ? Object.entries(selectedOthersMap)
                .filter(([_, val]) => val.checked)
                .map(([id, val]) => {
                    const supplyItem = otherSupplies.find(o => o.id === id);
                    return {
                        name: supplyItem ? supplyItem.name : 'Supply',
                        size: val.size,
                        count: Number(val.count) || 1
                    };
                })
            : [];
        
        const dcbPrevialItem = validDcbs.find(d => d.name.toLowerCase().includes('previal') || d.name.toLowerCase().includes('dcb previal'));
        const finalUsedDcbPrevial = !!dcbPrevialItem;
        const finalDcbPrevialCount = dcbPrevialItem ? (Number(dcbPrevialItem.count) || 1) : 0;

        if (!patientFile || !patientName || !doctorName || (showSupplies && validStents.length === 0 && validBalloons.length === 0 && !finalUsedDcbPrevial && validDcbs.length === 0 && validOthers.length === 0)) {
            setToast({ msg: t('cath.msgReq'), type: 'error' });
            return;
        }

        if (isHotline && (!nationality.trim() || !coverageType)) {
            setToast({ msg: 'يرجى إدخال جنسية المريض ونوع التغطية (كاش أو شركة أو وزارة) لحالات الخط الساخن (Hotline)', type: 'error' });
            return;
        }

        try {
            await addDoc(collection(db, 'cath_lab_records'), {
                patientFileNumber: patientFile,
                patientName: patientName,
                doctorName: doctorName,
                date: recordDate,
                procedureType: finalProcedure,
                // Hotline Fields
                isHotline: !!isHotline,
                nationality: isHotline ? nationality.trim() : '',
                coverageType: isHotline ? coverageType : '',
                firstEcgTime: isHotline ? firstEcgTime : '',
                arrivedCathLabTime: isHotline ? arrivedCathLabTime : '',
                vascularAccessTime: isHotline ? vascularAccessTime : '',
                doorToDeviceTime: isHotline ? doorToDeviceTime : '',
                endingProcedureTime: isHotline ? endingProcedureTime : '',
                conclusion: isHotline ? conclusion.trim() : '',

                usedDcbPrevial: showSupplies ? finalUsedDcbPrevial : false,
                dcbPrevialCount: showSupplies && finalUsedDcbPrevial ? finalDcbPrevialCount : 0,
                stents: showSupplies ? validStents.map(s => ({name: s.name, size: s.size, count: Number(s.count) || 1})) : [],
                balloons: showSupplies ? validBalloons.map(b => ({name: b.name, size: b.size, count: Number(b.count) || 1})) : [],
                dcbs: showSupplies ? validDcbs.map(d => ({name: d.name, size: d.size, count: Number(d.count) || 1})) : [],
                otherSupplies: showSupplies ? validOthers.map(o => ({name: o.name, size: o.size, count: Number(o.count) || 1})) : [],
                stentType: showSupplies && validStents.length > 0 ? validStents.map(s => s.name).join(', ') : '',
                stentCount: showSupplies ? validStents.reduce((acc, curr) => acc + (Number(curr.count) || 1), 0) : 0,
                balloonType: showSupplies && balloonsList.length > 0 ? balloonsList.filter(b => b.name).map(b => b.name).join(', ') : '',
                balloonCount: showSupplies ? validBalloons.reduce((acc, curr) => acc + (Number(curr.count) || 1), 0) : 0,
                departmentId: selectedDepartmentId || 'default',
                createdAt: Timestamp.now(),
                createdBy: userName || 'User'
            });
            setPatientFile('');
            setPatientName('');
            setDoctorName('');
            setProcedureType('CAG');
            setCustomProcedureType('');
            setSelectedDcbsMap({});
            setSelectedOthersMap({});
            setStentsList([{name: '', size: '', count: '', isCustom: false}]);
            setBalloonsList([{name: '', size: '', count: '', isCustom: false}]);

            // Reset Hotline Form
            setIsHotline(false);
            setNationality('');
            setCoverageType('');
            setFirstEcgTime('');
            setArrivedCathLabTime('');
            setVascularAccessTime('');
            setDoorToDeviceTime('');
            setEndingProcedureTime('');
            setConclusion('');

            setRecordsRefreshTrigger(prev => prev + 1);
            setToast({ msg: t('cath.msgSaved'), type: 'success' });
        } catch (error) {
            setToast({ msg: t('cath.msgSaveErr'), type: 'error' });
        }
    };

    const handleDeleteRecord = async (id: string) => {
        if (!window.confirm(t('cath.confirmDel'))) return;
        try {
            await deleteDoc(doc(db, 'cath_lab_records', id));
            setRecords(records.filter(r => r.id !== id));
            setToast({ msg: t('cath.msgDeleted'), type: 'success' });
        } catch (error) {
            setToast({ msg: t('cath.msgErr'), type: 'error' });
        }
    };

    const handleOpenEdit = (rec: CathLabRecord) => {
        setEditingRecord(rec);
        setEditPatientFile(rec.patientFileNumber || '');
        setEditPatientName(rec.patientName || '');
        setEditDoctorName(rec.doctorName || '');
        setEditRecordDate(rec.date || '');
        setEditProcedureType(rec.procedureType || 'CAG');
        setEditIsHotline(!!rec.isHotline);
        setEditNationality(rec.nationality || '');
        setEditCoverageType((rec.coverageType as any) || '');
        setEditFirstEcgTime(rec.firstEcgTime || '');
        setEditArrivedCathLabTime(rec.arrivedCathLabTime || '');
        setEditVascularAccessTime(rec.vascularAccessTime || '');
        setEditDoorToDeviceTime(rec.doorToDeviceTime || '');
        setEditEndingProcedureTime(rec.endingProcedureTime || '');
        setEditConclusion(rec.conclusion || '');
    };

    const handleSaveEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingRecord) return;
        if (!editPatientFile.trim() || !editPatientName.trim() || !editDoctorName) {
            setToast({ msg: 'يرجى ملء جميع الحقول الإلزامية', type: 'error' });
            return;
        }
        if (editIsHotline && (!editNationality.trim() || !editCoverageType)) {
            setToast({ msg: 'لحالات الخط الساخن، يرجى ملء الجنسية ونوع التغطية (كاش أو شركة أو وزارة)', type: 'error' });
            return;
        }

        setIsSavingEdit(true);
        try {
            const updatedData: Partial<CathLabRecord> = {
                patientFileNumber: editPatientFile.trim(),
                patientName: editPatientName.trim(),
                doctorName: editDoctorName,
                date: editRecordDate,
                procedureType: editProcedureType,
                isHotline: !!editIsHotline,
                nationality: editIsHotline ? editNationality.trim() : '',
                coverageType: editIsHotline ? editCoverageType : '',
                firstEcgTime: editIsHotline ? editFirstEcgTime : '',
                arrivedCathLabTime: editIsHotline ? editArrivedCathLabTime : '',
                vascularAccessTime: editIsHotline ? editVascularAccessTime : '',
                doorToDeviceTime: editIsHotline ? editDoorToDeviceTime : '',
                endingProcedureTime: editIsHotline ? editEndingProcedureTime : '',
                conclusion: editIsHotline ? editConclusion.trim() : '',
                updatedAt: Timestamp.now(),
                updatedBy: userName || 'Supervisor'
            };

            await updateDoc(doc(db, 'cath_lab_records', editingRecord.id), updatedData);
            setRecords(prev => prev.map(r => r.id === editingRecord.id ? { ...r, ...updatedData } as CathLabRecord : r));
            setEditingRecord(null);
            setToast({ msg: 'تم تحديث بيانات الحالة والأوقات بنجاح من طرف المشرف', type: 'success' });
        } catch (error: any) {
            console.error("Error updating record:", error);
            setToast({ msg: 'حدث خطأ أثناء تعديل الحالة', type: 'error' });
        } finally {
            setIsSavingEdit(false);
        }
    };

    const isAdmin = userRole === 'admin' || userRole === 'supervisor' || userRole === 'manager' || userRole === 'cath_lab' || (userRole && (userRole.toLowerCase().includes('admin') || userRole.toLowerCase().includes('supervisor') || userRole.toLowerCase().includes('manager') || userRole.toLowerCase().includes('مشرف')));
    const hasAnyDcb = Object.values(selectedDcbsMap).some(d => d.checked);
    const hasAnyOther = Object.values(selectedOthersMap).some(o => o.checked);

    const uniqueProcedures = React.useMemo(() => {
        const setOfProcs = new Set<string>();
        setOfProcs.add('CAG');
        setOfProcs.add('CAG+PCI');
        records.forEach(r => {
            if (r.procedureType) {
                setOfProcs.add(r.procedureType);
            }
        });
        procedures.forEach(p => {
            if (p.name) {
                setOfProcs.add(p.name);
            }
        });
        return Array.from(setOfProcs);
    }, [records, procedures]);

    const uniqueDoctors = React.useMemo(() => {
        const setOfDocs = new Set<string>();
        doctors.forEach(d => {
            if (d.name) {
                setOfDocs.add(d.name);
            }
        });
        records.forEach(r => {
            if (r.doctorName) {
                setOfDocs.add(r.doctorName);
            }
        });
        return Array.from(setOfDocs);
    }, [records, doctors]);

    const filteredRecords = records.filter(r => {
        const typeMatch = reportProcedureType === 'all' || r.procedureType === reportProcedureType;
        const doctorMatch = reportDoctorName === 'all' || r.doctorName === reportDoctorName;
        const searchMatch = !reportSearch || r.patientFileNumber.toLowerCase().includes(reportSearch.toLowerCase()) || (r.patientName && r.patientName.toLowerCase().includes(reportSearch.toLowerCase()));
        const hotlineMatch = reportHotlineFilter === 'all' 
            ? true 
            : reportHotlineFilter === 'hotline' 
                ? !!r.isHotline 
                : !r.isHotline;
        return typeMatch && doctorMatch && searchMatch && hotlineMatch;
    });

    const getSummaryData = () => {
        const summary: Record<string, {category: string, name: string, size: string, count: number}> = {};
        filteredRecords.forEach(r => {
            if (r.stents && r.stents.length > 0) {
                r.stents.forEach(s => {
                    const key = `stent_${s.name}_${s.size||'no-size'}`;
                    if (!summary[key]) summary[key] = { category: t('cath.typeStent'), name: s.name, size: s.size||'-', count: 0 };
                    summary[key].count += (Number(s.count) || 1);
                });
            } else if (r.stentType) {
                const types = r.stentType.split(', ');
                types.forEach(name => {
                    if(!name) return;
                    const key = `stent_${name}_old`;
                    if (!summary[key]) summary[key] = { category: t('cath.typeStent'), name: name, size: '-', count: 0 };
                    summary[key].count += types.length === 1 ? (r.stentCount || 1) : 1; 
                });
            }

            if (r.dcbs && r.dcbs.length > 0) {
                r.dcbs.forEach(d => {
                    const key = `dcb_${d.name}_${d.size||'no-size'}`;
                    if (!summary[key]) summary[key] = { category: t('cath.typeDcb') || 'DCB', name: d.name, size: d.size||'-', count: 0 };
                    summary[key].count += (Number(d.count) || 1);
                });
            } else if (r.usedDcbPrevial) {
                const key = `dcb_DCB_PREVIAL_no-size`;
                if (!summary[key]) summary[key] = { category: t('cath.typeDcb') || 'DCB', name: 'DCB PREVIAL', size: '-', count: 0 };
                summary[key].count += (Number(r.dcbPrevialCount) || 1);
            }

            if (r.balloons && r.balloons.length > 0) {
                r.balloons.forEach(s => {
                    const key = `balloon_${s.name}_${s.size||'no-size'}`;
                    if (!summary[key]) summary[key] = { category: t('cath.typeBalloon'), name: s.name, size: s.size||'-', count: 0 };
                    summary[key].count += (Number(s.count) || 1);
                });
            } else if (r.balloonType) {
                const types = r.balloonType.split(', ');
                types.forEach(name => {
                    if(!name) return;
                    const key = `balloon_${name}_old`;
                    if (!summary[key]) summary[key] = { category: t('cath.typeBalloon'), name: name, size: '-', count: 0 };
                    summary[key].count += types.length === 1 ? (r.balloonCount || 1) : 1;
                });
            }

            if (r.otherSupplies && r.otherSupplies.length > 0) {
                r.otherSupplies.forEach(o => {
                    const key = `other_${o.name}_${o.size||'no-size'}`;
                    if (!summary[key]) summary[key] = { category: t('cath.typeOther') || 'Other Supplies', name: o.name, size: o.size||'-', count: 0 };
                    summary[key].count += (Number(o.count) || 1);
                });
            }
        });
        return Object.values(summary).sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
    };

    return (
        <div className="p-6 max-w-7xl mx-auto space-y-6">
            <style>
                {`
                @media print {
                    @page {
                        size: portrait;
                    }
                }
                `}
            </style>
            {toast && <Toast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
            
            <div className="flex flex-wrap gap-2 mb-6 rtl:space-x-reverse print:hidden">
                <button onClick={() => setActiveTab('form')} className={`px-4 py-2 rounded-lg font-bold transition-colors ${activeTab === 'form' ? 'bg-indigo-600 text-white shadow' : 'bg-white text-slate-600 hover:bg-slate-50 border'}`}>
                    {t('cath.tabForm')}
                </button>
                <button onClick={() => setActiveTab('report')} className={`px-4 py-2 rounded-lg font-bold transition-colors ${activeTab === 'report' ? 'bg-indigo-600 text-white shadow' : 'bg-white text-slate-600 hover:bg-slate-50 border'}`}>
                    {t('cath.tabReport')}
                </button>
                {isAdmin && (
                    <button onClick={() => setActiveTab('manage')} className={`px-4 py-2 rounded-lg font-bold transition-colors ${activeTab === 'manage' ? 'bg-indigo-600 text-white shadow' : 'bg-white text-slate-600 hover:bg-slate-50 border'}`}>
                        {t('cath.tabManage')}
                    </button>
                )}
            </div>

            {activeTab === 'form' && (
                <div className="bg-white p-6 md:p-8 rounded-2xl shadow-sm border border-slate-200 animate-fade-in-up">
                    <h2 className="text-2xl font-black text-slate-800 mb-6 flex items-center gap-3">
                        <i className="fas fa-file-medical text-indigo-500"></i> {t('cath.titleForm')}
                    </h2>
                    <form onSubmit={handleAddRecord} className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-2">{t('cath.fileId')}</label>
                                <input required type="text" className="w-full border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-indigo-500 font-mono" value={patientFile} onChange={e => setPatientFile(e.target.value)} />
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-2">{t('cath.patientName')}</label>
                                <input required type="text" className="w-full border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-indigo-500 font-bold" value={patientName} onChange={e => setPatientName(e.target.value)} />
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-2">{t('cath.doctorName')}</label>
                                <select required className="w-full border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-indigo-500 font-bold" value={doctorName} onChange={e => setDoctorName(e.target.value)}>
                                    <option value="">{t('cath.doctorNone')}</option>
                                    {doctors.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-2">{t('cath.date')}</label>
                                <input required type="date" className="w-full border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-indigo-500 font-bold" value={recordDate} onChange={e => setRecordDate(e.target.value)} />
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-2">{t('cath.procedureType')}</label>
                                <select required className="w-full border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-indigo-500 font-bold" value={procedureType} onChange={e => {
                                    setProcedureType(e.target.value);
                                    if (e.target.value !== '__custom__') {
                                        setCustomProcedureType('');
                                    }
                                }}>
                                    <option value="CAG">CAG</option>
                                    <option value="CAG+PCI">CAG+PCI</option>
                                    {procedures.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
                                    <option value="__custom__">{t('cath.procedureOther')}</option>
                                </select>
                                {procedureType === '__custom__' && (
                                    <div className="mt-3">
                                        <input required type="text" className="w-full border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-indigo-500 font-bold" value={customProcedureType} onChange={e => setCustomProcedureType(e.target.value)} placeholder={t('cath.procedurePlaceholder')} />
                                    </div>
                                )}
                            </div>

                            {/* Hotline Toggle & Protocol Fields Section */}
                            <div className="md:col-span-2">
                                <div className={`p-5 rounded-2xl border-2 transition-all ${isHotline ? 'bg-gradient-to-r from-rose-50/90 via-red-50/70 to-amber-50/60 border-rose-400 shadow-sm' : 'bg-slate-50 border-slate-200 hover:border-slate-300'}`}>
                                    <div className="flex flex-wrap items-center justify-between gap-4">
                                        <div className="flex items-center gap-3">
                                            <div className={`w-11 h-11 rounded-xl flex items-center justify-center font-bold text-lg shadow-sm transition-all ${isHotline ? 'bg-rose-600 text-white animate-pulse' : 'bg-slate-200 text-slate-500'}`}>
                                                <i className="fas fa-bolt"></i>
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <span className="text-base font-black text-slate-800">
                                                        {language === 'en' ? 'Hotline Emergency Protocol' : 'خيار الخط الساخن (Hotline)'}
                                                    </span>
                                                    {isHotline && (
                                                        <span className="bg-rose-600 text-white text-xs px-2.5 py-0.5 rounded-full font-bold shadow-sm">
                                                            {language === 'en' ? 'Active' : 'مفعل'}
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-xs text-slate-500 font-medium">
                                                    {language === 'en' 
                                                        ? 'Enable to log nationality, coverage (cash, company, ministry), timestamps and conclusion' 
                                                        : 'تفعيل لتسجيل الجنسية، التغطية (كاش، شركة، وزارة)، مسار الأوقات والخلاصة'}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <button
                                                type="button"
                                                onClick={() => setIsHotline(!isHotline)}
                                                className={`px-4 py-2.5 rounded-xl font-bold text-sm transition-all shadow-sm flex items-center gap-2 cursor-pointer ${
                                                    isHotline 
                                                        ? 'bg-rose-600 text-white hover:bg-rose-700' 
                                                        : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                                                }`}
                                            >
                                                <i className={isHotline ? "fas fa-check-circle" : "far fa-circle"}></i>
                                                <span>{isHotline ? (language === 'en' ? 'Hotline Enabled' : 'تم تفعيل الخط الساخن') : (language === 'en' ? 'Enable Hotline' : 'تفعيل Hotline')}</span>
                                            </button>
                                        </div>
                                    </div>

                                    {/* Expanded Hotline Fields */}
                                    {isHotline && (
                                        <div className="mt-6 pt-5 border-t border-rose-200/80 space-y-5 animate-fade-in">
                                            {/* 1. Nationality & Coverage */}
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 bg-white p-4 rounded-xl border border-rose-200 shadow-sm">
                                                <div>
                                                    <label className="block text-sm font-black text-slate-800 mb-2">
                                                        <i className="fas fa-globe text-rose-500 rtl:ml-1.5 ltr:mr-1.5"></i>
                                                        {language === 'en' ? 'Nationality' : 'الجنسية'}
                                                        <span className="text-rose-500 mx-1">*</span>
                                                    </label>
                                                    <div className="flex gap-2">
                                                        <input
                                                            type="text"
                                                            required={isHotline}
                                                            placeholder={language === 'en' ? 'e.g. Saudi, Egyptian...' : 'مثال: سعودي، مصري، يمني، سوري...'}
                                                            className="flex-1 border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-rose-500 font-bold bg-white text-slate-800 text-sm"
                                                            value={nationality}
                                                            onChange={e => setNationality(e.target.value)}
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => setNationality('سعودي')}
                                                            className="px-3 py-1.5 text-xs font-bold rounded-xl bg-slate-100 hover:bg-rose-100 text-slate-700 border border-slate-200 transition-colors"
                                                        >
                                                            سعودي
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setNationality('مقيم')}
                                                            className="px-3 py-1.5 text-xs font-bold rounded-xl bg-slate-100 hover:bg-rose-100 text-slate-700 border border-slate-200 transition-colors"
                                                        >
                                                            مقيم
                                                        </button>
                                                    </div>
                                                </div>

                                                <div>
                                                    <label className="block text-sm font-black text-slate-800 mb-2">
                                                        <i className="fas fa-file-invoice-dollar text-rose-500 rtl:ml-1.5 ltr:mr-1.5"></i>
                                                        {language === 'en' ? 'Coverage Type' : 'كاش ولا شركة ولا وزارة'}
                                                        <span className="text-rose-500 mx-1">*</span>
                                                    </label>
                                                    <div className="grid grid-cols-3 gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => setCoverageType('cash')}
                                                            className={`p-2.5 rounded-xl border text-center font-bold text-xs md:text-sm transition-all cursor-pointer ${
                                                                coverageType === 'cash'
                                                                    ? 'bg-rose-600 text-white border-rose-600 shadow'
                                                                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                                                            }`}
                                                        >
                                                            <i className="fas fa-money-bill-wave block mb-1"></i>
                                                            {language === 'en' ? 'Cash' : 'كاش'}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setCoverageType('company')}
                                                            className={`p-2.5 rounded-xl border text-center font-bold text-xs md:text-sm transition-all cursor-pointer ${
                                                                coverageType === 'company'
                                                                    ? 'bg-rose-600 text-white border-rose-600 shadow'
                                                                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                                                            }`}
                                                        >
                                                            <i className="fas fa-building block mb-1"></i>
                                                            {language === 'en' ? 'Company / Ins.' : 'شركة / تأمين'}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setCoverageType('ministry')}
                                                            className={`p-2.5 rounded-xl border text-center font-bold text-xs md:text-sm transition-all cursor-pointer ${
                                                                coverageType === 'ministry'
                                                                    ? 'bg-rose-600 text-white border-rose-600 shadow'
                                                                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                                                            }`}
                                                        >
                                                            <i className="fas fa-hospital block mb-1"></i>
                                                            {language === 'en' ? 'Ministry' : 'وزارة'}
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* 2. Protocol Timestamps */}
                                            <div className="bg-white p-4 rounded-xl border border-rose-200 shadow-sm space-y-3">
                                                <div className="flex items-center justify-between">
                                                    <h4 className="text-sm font-black text-slate-800 flex items-center gap-2">
                                                        <i className="fas fa-stopwatch text-rose-500"></i>
                                                        {language === 'en' ? 'Hotline Protocol Timestamps' : 'سلسلة أوقات مسار الخط الساخن (بالأوقات)'}
                                                    </h4>
                                                    <span className="text-xs text-slate-500 font-medium">
                                                        {language === 'en' ? 'Tap "Now" to set current time' : 'يمكن الضغط على "الآن" لضبط الوقت الحالي'}
                                                    </span>
                                                </div>

                                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                                                    {/* first ecg time */}
                                                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                                                        <div className="flex items-center justify-between mb-1.5">
                                                            <label className="text-xs font-black text-slate-700">First ECG Time</label>
                                                            <button
                                                                type="button"
                                                                onClick={() => setFirstEcgTime(getCurrentTimeString())}
                                                                className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700 hover:bg-rose-200 transition-colors"
                                                            >
                                                                الآن
                                                            </button>
                                                        </div>
                                                        <input
                                                            type="time"
                                                            className="w-full border border-slate-300 rounded-lg p-2 font-mono font-bold text-sm bg-white"
                                                            value={firstEcgTime}
                                                            onChange={e => setFirstEcgTime(e.target.value)}
                                                        />
                                                        <span className="block text-[10px] text-slate-400 mt-1">أول تخطيط قلب</span>
                                                    </div>

                                                    {/* arrived cath lab */}
                                                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                                                        <div className="flex items-center justify-between mb-1.5">
                                                            <label className="text-xs font-black text-slate-700">Arrived Cath Lab</label>
                                                            <button
                                                                type="button"
                                                                onClick={() => setArrivedCathLabTime(getCurrentTimeString())}
                                                                className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700 hover:bg-rose-200 transition-colors"
                                                            >
                                                                الآن
                                                            </button>
                                                        </div>
                                                        <input
                                                            type="time"
                                                            className="w-full border border-slate-300 rounded-lg p-2 font-mono font-bold text-sm bg-white"
                                                            value={arrivedCathLabTime}
                                                            onChange={e => setArrivedCathLabTime(e.target.value)}
                                                        />
                                                        <span className="block text-[10px] text-slate-400 mt-1">الوصول للمعمل</span>
                                                    </div>

                                                    {/* vascular access */}
                                                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                                                        <div className="flex items-center justify-between mb-1.5">
                                                            <label className="text-xs font-black text-slate-700">Vascular Access</label>
                                                            <button
                                                                type="button"
                                                                onClick={() => setVascularAccessTime(getCurrentTimeString())}
                                                                className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700 hover:bg-rose-200 transition-colors"
                                                            >
                                                                الآن
                                                            </button>
                                                        </div>
                                                        <input
                                                            type="time"
                                                            className="w-full border border-slate-300 rounded-lg p-2 font-mono font-bold text-sm bg-white"
                                                            value={vascularAccessTime}
                                                            onChange={e => setVascularAccessTime(e.target.value)}
                                                        />
                                                        <span className="block text-[10px] text-slate-400 mt-1">الدخول الوعائي</span>
                                                    </div>

                                                    {/* door to device */}
                                                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                                                        <div className="flex items-center justify-between mb-1.5">
                                                            <label className="text-xs font-black text-slate-700">Door to Device</label>
                                                            <button
                                                                type="button"
                                                                onClick={() => setDoorToDeviceTime(getCurrentTimeString())}
                                                                className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700 hover:bg-rose-200 transition-colors"
                                                            >
                                                                الآن
                                                            </button>
                                                        </div>
                                                        <input
                                                            type="time"
                                                            className="w-full border border-slate-300 rounded-lg p-2 font-mono font-bold text-sm bg-white"
                                                            value={doorToDeviceTime}
                                                            onChange={e => setDoorToDeviceTime(e.target.value)}
                                                        />
                                                        <span className="block text-[10px] text-slate-400 mt-1">من الباب للجهاز</span>
                                                    </div>

                                                    {/* time of ending procedure */}
                                                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                                                        <div className="flex items-center justify-between mb-1.5">
                                                            <label className="text-xs font-black text-slate-700">Ending Procedure</label>
                                                            <button
                                                                type="button"
                                                                onClick={() => setEndingProcedureTime(getCurrentTimeString())}
                                                                className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700 hover:bg-rose-200 transition-colors"
                                                            >
                                                                الآن
                                                            </button>
                                                        </div>
                                                        <input
                                                            type="time"
                                                            className="w-full border border-slate-300 rounded-lg p-2 font-mono font-bold text-sm bg-white"
                                                            value={endingProcedureTime}
                                                            onChange={e => setEndingProcedureTime(e.target.value)}
                                                        />
                                                        <span className="block text-[10px] text-slate-400 mt-1">انتهاء الإجراء</span>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* 3. Conclusion (الخلاصة والكتابة) */}
                                            <div className="bg-white p-4 rounded-xl border border-rose-200 shadow-sm">
                                                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                                    <label className="block text-sm font-black text-slate-800">
                                                        <i className="fas fa-clipboard-check text-rose-500 rtl:ml-1.5 ltr:mr-1.5"></i>
                                                        Conclusion (الخلاصة والكتابة الطبية)
                                                    </label>
                                                    <div className="flex flex-wrap gap-1.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => setConclusion(prev => (prev ? prev + ' - Successful Primary PCI, TIMI 3 flow' : 'Successful Primary PCI, TIMI 3 flow'))}
                                                            className="text-[11px] font-bold px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg hover:bg-rose-50 border border-slate-200 transition-colors"
                                                        >
                                                            + TIMI 3 flow
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setConclusion(prev => (prev ? prev + ' - No complications' : 'No complications'))}
                                                            className="text-[11px] font-bold px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg hover:bg-rose-50 border border-slate-200 transition-colors"
                                                        >
                                                            + بدون مضاعفات
                                                        </button>
                                                    </div>
                                                </div>
                                                <textarea
                                                    rows={3}
                                                    placeholder="اكتب خلاصة الحالة والنتيجة الطبية وملاحظات الإجراء هنا..."
                                                    className="w-full border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-rose-500 font-medium text-sm text-slate-800 bg-white"
                                                    value={conclusion}
                                                    onChange={e => setConclusion(e.target.value)}
                                                />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="md:col-span-2">
                                <label className="flex items-center gap-3 text-sm font-bold text-slate-700 cursor-pointer bg-slate-50 p-3 rounded-xl border border-slate-200 hover:bg-slate-100 transition-colors">
                                    <input type="checkbox" className="w-5 h-5 text-indigo-600 border-slate-300 rounded focus:ring-indigo-500 cursor-pointer" checked={showSupplies} onChange={e => setShowSupplies(e.target.checked)} />
                                    <span>
                                        {language === 'en' 
                                            ? 'Does this procedure require consumable logging (stents, balloons, DCB)?' 
                                            : 'هل يتطلب هذا الفحص تسجيل مستلزمات (دعامات، بالونات، DCB)؟'}
                                    </span>
                                </label>
                            </div>

                            {showSupplies && (
                                <>
                                    <div className="md:col-span-2 bg-indigo-50/10 p-5 rounded-2xl border border-indigo-100/50">
                                        <label className="block text-sm font-bold text-slate-800 mb-3">{t('cath.typeDcb') || 'بالون مغلف بالدواء (DCB)'}</label>
                                        {dcbs.length === 0 ? (
                                            <div className="p-4 bg-slate-50 text-slate-500 rounded-xl border border-slate-200 text-sm font-bold text-center">
                                                {t('cath.noDcbsAvailable') || 'لم يتم إضافة بالونات DCB بعد. يمكنك إضافتها من تبويب إدارة المستلزمات.'}
                                            </div>
                                        ) : (
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                {dcbs.map(dcb => {
                                                    const mapVal = selectedDcbsMap[dcb.id] || { checked: false, size: '', count: '' };
                                                    return (
                                                        <div key={dcb.id} className="p-4 bg-indigo-50/50 rounded-xl border border-indigo-100 flex flex-col justify-between">
                                                            <label className="flex items-center gap-3 text-sm font-bold text-indigo-950 cursor-pointer select-none">
                                                                <input
                                                                    type="checkbox"
                                                                    className="w-5 h-5 text-indigo-600 border-indigo-300 rounded focus:ring-indigo-500 cursor-pointer"
                                                                    checked={mapVal.checked}
                                                                    onChange={e => {
                                                                        setSelectedDcbsMap(prev => ({
                                                                            ...prev,
                                                                            [dcb.id]: {
                                                                                ...mapVal,
                                                                                checked: e.target.checked,
                                                                                count: e.target.checked && mapVal.count === '' ? 1 : mapVal.count
                                                                            }
                                                                        }));
                                                                    }}
                                                                />
                                                                <span>{dcb.name}</span>
                                                            </label>
                                                            {mapVal.checked && (
                                                                <div className="mt-3 ml-8 rtl:mr-8 rtl:ml-0 flex gap-2">
                                                                    <div className="flex-1">
                                                                        <input
                                                                            type="text"
                                                                            placeholder={t('cath.sizeEx')}
                                                                            className="w-full border border-slate-300 rounded-xl p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-center text-sm"
                                                                            value={mapVal.size}
                                                                            onChange={e => {
                                                                                setSelectedDcbsMap(prev => ({
                                                                                    ...prev,
                                                                                    [dcb.id]: {
                                                                                        ...mapVal,
                                                                                        size: e.target.value
                                                                                    }
                                                                                }));
                                                                            }}
                                                                        />
                                                                    </div>
                                                                    <div className="w-20">
                                                                        <input
                                                                            required
                                                                            type="number"
                                                                            min="1"
                                                                            placeholder={t('cath.count')}
                                                                            className="w-full border border-slate-300 rounded-xl p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-center text-sm"
                                                                            value={mapVal.count}
                                                                            onChange={e => {
                                                                                setSelectedDcbsMap(prev => ({
                                                                                    ...prev,
                                                                                    [dcb.id]: {
                                                                                        ...mapVal,
                                                                                        count: e.target.value === '' ? '' : parseInt(e.target.value)
                                                                                    }
                                                                                }));
                                                                            }}
                                                                        />
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>

                                    <div className="md:col-span-2 bg-teal-50/10 p-5 rounded-2xl border border-teal-100/50">
                                        <label className="block text-sm font-bold text-slate-800 mb-3">{t('cath.typeOther') || 'مستلزمات أخرى'}</label>
                                        {otherSupplies.length === 0 ? (
                                            <div className="p-4 bg-slate-50 text-slate-500 rounded-xl border border-slate-200 text-sm font-bold text-center">
                                                {t('cath.noOthersAvailable') || 'لم يتم إضافة مستلزمات أخرى بعد. يمكنك إضافتها من تبويب إدارة المستلزمات.'}
                                            </div>
                                        ) : (
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                {otherSupplies.map(o => {
                                                    const mapVal = selectedOthersMap[o.id] || { checked: false, size: '', count: '' };
                                                    return (
                                                        <div key={o.id} className="p-4 bg-teal-50/50 rounded-xl border border-teal-100 flex flex-col justify-between">
                                                            <label className="flex items-center gap-3 text-sm font-bold text-teal-950 cursor-pointer select-none">
                                                                <input
                                                                    type="checkbox"
                                                                    className="w-5 h-5 text-teal-600 border-teal-300 rounded focus:ring-teal-500 cursor-pointer"
                                                                    checked={mapVal.checked}
                                                                    onChange={e => {
                                                                        setSelectedOthersMap(prev => ({
                                                                            ...prev,
                                                                            [o.id]: {
                                                                                ...mapVal,
                                                                                checked: e.target.checked,
                                                                                count: e.target.checked && mapVal.count === '' ? 1 : mapVal.count
                                                                            }
                                                                        }));
                                                                    }}
                                                                />
                                                                <span>{o.name}</span>
                                                            </label>
                                                            {mapVal.checked && (
                                                                <div className="mt-3 ml-8 rtl:mr-8 rtl:ml-0 flex gap-2">
                                                                    <div className="flex-1">
                                                                        <input
                                                                            type="text"
                                                                            placeholder={t('cath.sizeEx')}
                                                                            className="w-full border border-slate-300 rounded-xl p-2 outline-none focus:ring-2 focus:ring-teal-500 font-bold text-center text-sm"
                                                                            value={mapVal.size}
                                                                            onChange={e => {
                                                                                setSelectedOthersMap(prev => ({
                                                                                    ...prev,
                                                                                    [o.id]: {
                                                                                        ...mapVal,
                                                                                        size: e.target.value
                                                                                    }
                                                                                }));
                                                                            }}
                                                                        />
                                                                    </div>
                                                                    <div className="w-20">
                                                                        <input
                                                                            required
                                                                            type="number"
                                                                            min="1"
                                                                            placeholder={t('cath.count')}
                                                                            className="w-full border border-slate-300 rounded-xl p-2 outline-none focus:ring-2 focus:ring-teal-500 font-bold text-center text-sm"
                                                                            value={mapVal.count}
                                                                            onChange={e => {
                                                                                setSelectedOthersMap(prev => ({
                                                                                    ...prev,
                                                                                    [o.id]: {
                                                                                        ...mapVal,
                                                                                        count: e.target.value === '' ? '' : parseInt(e.target.value)
                                                                                    }
                                                                                }));
                                                                            }}
                                                                        />
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>

                                    <div>
                                        <label className="block text-sm font-bold text-slate-700 mb-2">{t('cath.stentType')}</label>
                                        {stentsList.map((stent, index) => (
                                            <div key={index} className="flex flex-wrap md:flex-nowrap gap-2 mb-2 items-center">
                                                {stent.isCustom ? (
                                                    <input
                                                        required={index === 0 && stentsList.length === 1 && balloonsList[0].name === '' && !hasAnyDcb && !hasAnyOther}
                                                        type="text"
                                                        placeholder={t('cath.customStentPlaceholder')}
                                                        className="flex-1 w-full border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
                                                        value={stent.name}
                                                        onChange={e => {
                                                            const newL = [...stentsList];
                                                            newL[index].name = e.target.value;
                                                            setStentsList(newL);
                                                        }}
                                                    />
                                                ) : (
                                                    <select
                                                        required={index === 0 && stentsList.length === 1 && balloonsList[0].name === '' && !hasAnyDcb && !hasAnyOther}
                                                        className="flex-1 w-full border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
                                                        value={stent.name}
                                                        onChange={e => {
                                                            const newL = [...stentsList];
                                                            newL[index].name = e.target.value;
                                                            setStentsList(newL);
                                                        }}
                                                    >
                                                        <option value="">{t('cath.stentNone')}</option>
                                                        {stents.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
                                                    </select>
                                                )}
                                                <button
                                                    type="button"
                                                    title={stent.isCustom ? t('cath.toggleSelect') : t('cath.toggleManual')}
                                                    onClick={() => {
                                                        const newL = [...stentsList];
                                                        newL[index].isCustom = !stent.isCustom;
                                                        newL[index].name = '';
                                                        setStentsList(newL);
                                                    }}
                                                    className="p-3 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl border border-slate-200 cursor-pointer"
                                                >
                                                    <i className={stent.isCustom ? "fas fa-list" : "fas fa-keyboard"}></i>
                                                </button>
                                                <input type="text" placeholder={t('cath.sizeEx')} className="w-24 flex-none border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-indigo-500" value={stent.size} onChange={e => { const newL = [...stentsList]; newL[index].size = e.target.value; setStentsList(newL); }} />
                                                <input type="number" min="1" placeholder={t('cath.count')} className="w-20 flex-none border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-indigo-500" value={stent.count} onChange={e => { const newL = [...stentsList]; newL[index].count = e.target.value === '' ? '' : parseInt(e.target.value); setStentsList(newL); }} />
                                                {index > 0 && <button type="button" onClick={() => setStentsList(stentsList.filter((_, i) => i !== index))} className="text-red-500 px-3 hover:bg-red-50 rounded-lg cursor-pointer"><i className="fas fa-trash"></i></button>}
                                            </div>
                                        ))}
                                        <button type="button" onClick={() => setStentsList([...stentsList, {name:'', size:'', count:'', isCustom: false}])} className="text-indigo-600 text-sm font-bold mt-1 bg-indigo-50 px-3 py-1 rounded-lg hover:bg-indigo-100 transition-colors cursor-pointer"><i className="fas fa-plus"></i> {t('cath.addStent')}</button>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-bold text-slate-700 mb-2">{t('cath.balloonType')}</label>
                                        {balloonsList.map((balloon, index) => (
                                            <div key={index} className="flex flex-wrap md:flex-nowrap gap-2 mb-2 items-center">
                                                {balloon.isCustom ? (
                                                    <input
                                                        type="text"
                                                        placeholder={t('cath.customBalloonPlaceholder')}
                                                        className="flex-1 w-full border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
                                                        value={balloon.name}
                                                        onChange={e => {
                                                            const newL = [...balloonsList];
                                                            newL[index].name = e.target.value;
                                                            setBalloonsList(newL);
                                                        }}
                                                    />
                                                ) : (
                                                    <select
                                                        className="flex-1 w-full border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
                                                        value={balloon.name}
                                                        onChange={e => {
                                                            const newL = [...balloonsList];
                                                            newL[index].name = e.target.value;
                                                            setBalloonsList(newL);
                                                        }}
                                                    >
                                                        <option value="">{t('cath.balloonNone')}</option>
                                                        {balloons.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
                                                    </select>
                                                )}
                                                <button
                                                    type="button"
                                                    title={balloon.isCustom ? t('cath.toggleSelect') : t('cath.toggleManual')}
                                                    onClick={() => {
                                                        const newL = [...balloonsList];
                                                        newL[index].isCustom = !balloon.isCustom;
                                                        newL[index].name = '';
                                                        setBalloonsList(newL);
                                                    }}
                                                    className="p-3 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl border border-slate-200 cursor-pointer"
                                                >
                                                    <i className={balloon.isCustom ? "fas fa-list" : "fas fa-keyboard"}></i>
                                                </button>
                                                <input type="text" placeholder={t('cath.sizeEx')} className="w-24 flex-none border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-indigo-500" value={balloon.size} onChange={e => { const newL = [...balloonsList]; newL[index].size = e.target.value; setBalloonsList(newL); }} />
                                                <input type="number" min="1" placeholder={t('cath.count')} className="w-20 flex-none border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-indigo-500" value={balloon.count} onChange={e => { const newL = [...balloonsList]; newL[index].count = e.target.value === '' ? '' : parseInt(e.target.value); setBalloonsList(newL); }} />
                                                {index > 0 && <button type="button" onClick={() => setBalloonsList(balloonsList.filter((_, i) => i !== index))} className="text-red-500 px-3 hover:bg-red-50 rounded-lg cursor-pointer"><i className="fas fa-trash"></i></button>}
                                            </div>
                                        ))}
                                        <button type="button" onClick={() => setBalloonsList([...balloonsList, {name:'', size:'', count:'', isCustom: false}])} className="text-indigo-600 text-sm font-bold mt-1 bg-indigo-50 px-3 py-1 rounded-lg hover:bg-indigo-100 transition-colors cursor-pointer"><i className="fas fa-plus"></i> {t('cath.addBalloon')}</button>
                                    </div>
                                </>
                            )}
                        </div>
                        <button type="submit" className="w-full md:w-auto bg-indigo-600 text-white px-8 py-3 rounded-xl font-bold shadow-md hover:bg-indigo-700 transition-colors cursor-pointer flex items-center justify-center gap-2">
                            <i className="fas fa-check"></i>
                            <span>{t('cath.save')}</span>
                        </button>
                    </form>
                </div>
            )}

            {activeTab === 'manage' && isAdmin && (
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 animate-fade-in-up">
                    <h2 className="text-xl font-black text-slate-800 mb-6 flex items-center gap-3">
                        <i className="fas fa-boxes text-emerald-500"></i> {t('cath.titleManage')}
                    </h2>
                    <form onSubmit={handleAddSupply} className="flex flex-wrap gap-4 items-end mb-8">
                        <div className="flex-1 min-w-[200px]">
                            <label className="block text-sm font-bold text-slate-700 mb-2">{t('cath.manageName')}</label>
                            <input required type="text" className="w-full border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-emerald-500" value={newSupplyName} onChange={e => setNewSupplyName(e.target.value)} placeholder={t('cath.manageEx')} />
                        </div>
                        <div className="w-full md:w-1/3">
                            <label className="block text-sm font-bold text-slate-700 mb-2">{t('cath.manageType')}</label>
                            <select className="w-full border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-emerald-500 font-bold" value={newSupplyType} onChange={e => setNewSupplyType(e.target.value as 'stent'|'balloon'|'dcb'|'other'|'doctor'|'procedure')}>
                                <option value="stent">{t('cath.typeStent')}</option>
                                <option value="balloon">{t('cath.typeBalloon')}</option>
                                <option value="dcb">{t('cath.typeDcb') || 'بالون (DCB)'}</option>
                                <option value="other">{t('cath.typeOther') || 'مستلزمات أخرى'}</option>
                                <option value="doctor">{t('cath.typeDoctor')}</option>
                                <option value="procedure">{t('cath.typeProcedure')}</option>
                            </select>
                        </div>
                        <button type="submit" className="bg-emerald-600 text-white px-6 py-3 rounded-xl font-bold shadow-md hover:bg-emerald-700 cursor-pointer">{t('cath.add')}</button>
                    </form>

                    <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
                        <div>
                            <h3 className="font-bold text-slate-700 mb-4 bg-slate-100 p-2 rounded-lg text-center text-xs md:text-sm">{t('cath.listStents')}</h3>
                            <ul className="space-y-2">
                                {stents.map(s => (
                                    <li key={s.id} className="flex justify-between items-center p-3 border border-slate-200 rounded-lg bg-slate-50">
                                        <span className="font-bold text-xs md:text-sm">{s.name}</span>
                                        <button type="button" onClick={() => handleDeleteSupply(s.id)} className="text-red-500 hover:text-red-700 cursor-pointer"><i className="fas fa-trash"></i></button>
                                    </li>
                                ))}
                            </ul>
                        </div>
                        <div>
                            <h3 className="font-bold text-slate-700 mb-4 bg-slate-100 p-2 rounded-lg text-center text-xs md:text-sm">{t('cath.listBalloons')}</h3>
                            <ul className="space-y-2">
                                {balloons.map(s => (
                                    <li key={s.id} className="flex justify-between items-center p-3 border border-slate-200 rounded-lg bg-slate-50">
                                        <span className="font-bold text-xs md:text-sm">{s.name}</span>
                                        <button type="button" onClick={() => handleDeleteSupply(s.id)} className="text-red-500 hover:text-red-700 cursor-pointer"><i className="fas fa-trash"></i></button>
                                    </li>
                                ))}
                            </ul>
                        </div>
                        <div>
                            <h3 className="font-bold text-slate-700 mb-4 bg-slate-100 p-2 rounded-lg text-center text-xs md:text-sm">{t('cath.listDcbs') || 'بالونات (DCB)'}</h3>
                            <ul className="space-y-2">
                                {dcbs.map(s => (
                                    <li key={s.id} className="flex justify-between items-center p-3 border border-slate-200 rounded-lg bg-slate-50">
                                        <span className="font-bold text-xs md:text-sm">{s.name}</span>
                                        <button type="button" onClick={() => handleDeleteSupply(s.id)} className="text-red-500 hover:text-red-700 cursor-pointer"><i className="fas fa-trash"></i></button>
                                    </li>
                                ))}
                            </ul>
                        </div>
                        <div>
                            <h3 className="font-bold text-slate-700 mb-4 bg-slate-100 p-2 rounded-lg text-center text-xs md:text-sm">{t('cath.listOthers') || 'مستلزمات أخرى'}</h3>
                            <ul className="space-y-2">
                                {otherSupplies.map(o => (
                                    <li key={o.id} className="flex justify-between items-center p-3 border border-slate-200 rounded-lg bg-slate-50">
                                        <span className="font-bold text-xs md:text-sm">{o.name}</span>
                                        <button type="button" onClick={() => handleDeleteSupply(o.id)} className="text-red-500 hover:text-red-700 cursor-pointer"><i className="fas fa-trash"></i></button>
                                    </li>
                                ))}
                            </ul>
                        </div>
                        <div>
                            <h3 className="font-bold text-slate-700 mb-4 bg-slate-100 p-2 rounded-lg text-center text-xs md:text-sm">{t('cath.listDoctors')}</h3>
                            <ul className="space-y-2">
                                {doctors.map(s => (
                                    <li key={s.id} className="flex justify-between items-center p-3 border border-slate-200 rounded-lg bg-slate-50">
                                        <span className="font-bold text-xs md:text-sm">{s.name}</span>
                                        <button type="button" onClick={() => handleDeleteSupply(s.id)} className="text-red-500 hover:text-red-700 cursor-pointer"><i className="fas fa-trash"></i></button>
                                    </li>
                                ))}
                            </ul>
                        </div>
                        <div>
                            <h3 className="font-bold text-slate-700 mb-4 bg-slate-100 p-2 rounded-lg text-center text-xs md:text-sm">{t('cath.listProcedures')}</h3>
                            <ul className="space-y-2">
                                {procedures.map(s => (
                                    <li key={s.id} className="flex justify-between items-center p-3 border border-slate-200 rounded-lg bg-slate-50">
                                        <span className="font-bold text-xs md:text-sm">{s.name}</span>
                                        <button type="button" onClick={() => handleDeleteSupply(s.id)} className="text-red-500 hover:text-red-700 cursor-pointer"><i className="fas fa-trash"></i></button>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </div>
                </div>
            )}

            {activeTab === 'report' && (
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 animate-fade-in-up">
                    <PrintHeader
                        compact={true}
                        useOldLogo={true}
                        title={t('cath.repTitle')}
                        subtitle={`${t('cath.repFrom')} ${reportStart} ${t('cath.repTo')} ${reportEnd}${reportDoctorName !== 'all' ? ` | ${t('cath.doctorName')}: ${reportDoctorName}` : ''}${reportProcedureType !== 'all' ? ` | ${t('cath.procedureType')}: ${reportProcedureType}` : ''}${reportHotlineFilter !== 'all' ? (reportHotlineFilter === 'hotline' ? ' | حالات الخط الساخن (Hotline)' : ' | الحالات العادية') : ''} | ${language === 'en' ? 'Total Cases' : 'إجمالي الحالات'}: ${filteredRecords.length}`}
                    />
                    
                    <div className="flex flex-wrap justify-between items-center gap-4 mb-6 print:hidden bg-slate-50 p-4 rounded-xl border border-slate-200">
                        <div className="flex flex-wrap items-end gap-3">
                            <div className="flex bg-white rounded-lg p-1 border border-slate-300 self-center">
                                <button onClick={() => setReportMode('records')} className={`px-4 py-1.5 rounded-md text-sm font-bold cursor-pointer ${reportMode === 'records' ? 'bg-indigo-100 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'}`}>{t('cath.repModeRecords')}</button>
                                <button onClick={() => setReportMode('summary')} className={`px-4 py-1.5 rounded-md text-sm font-bold cursor-pointer ${reportMode === 'summary' ? 'bg-indigo-100 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'}`}>{t('cath.repModeSummary')}</button>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 mb-1">تصنيف الحالة</label>
                                <select 
                                    className="border border-slate-300 rounded-lg p-1.5 outline-none focus:ring-2 focus:ring-rose-500 font-bold bg-white text-slate-700 text-sm"
                                    value={reportHotlineFilter}
                                    onChange={e => setReportHotlineFilter(e.target.value as any)}
                                >
                                    <option value="all">كل الحالات (All)</option>
                                    <option value="hotline">🔥 حالات الخط الساخن (Hotline) فقط</option>
                                    <option value="regular">الحالات العادية فقط</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 mb-1">{t('cath.doctorName')}</label>
                                <select className="border border-slate-300 rounded-lg p-1.5 outline-none focus:ring-2 focus:ring-indigo-500 font-bold bg-white min-w-[140px]" value={reportDoctorName} onChange={e => setReportDoctorName(e.target.value)}>
                                    <option value="all">{language === 'en' ? 'All Doctors' : 'كل الأطباء'}</option>
                                    {uniqueDoctors.map(docName => (
                                        <option key={docName} value={docName}>{docName}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 mb-1">{t('cath.procedureType')}</label>
                                <select className="border border-slate-300 rounded-lg p-1.5 outline-none focus:ring-2 focus:ring-blue-500 font-bold bg-white" value={reportProcedureType} onChange={e => setReportProcedureType(e.target.value)}>
                                    <option value="all">{t('cath.procAll')}</option>
                                    {uniqueProcedures.map(p => (
                                        <option key={p} value={p}>{p}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 mb-1">{t('cath.repFrom')}</label>
                                <input type="date" className="border border-slate-300 rounded-lg p-1.5 outline-none focus:ring-2 focus:ring-blue-500 bg-white" value={reportStart} onChange={e => setReportStart(e.target.value)} />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 mb-1">{t('cath.repTo')}</label>
                                <input type="date" className="border border-slate-300 rounded-lg p-1.5 outline-none focus:ring-2 focus:ring-blue-500 bg-white" value={reportEnd} onChange={e => setReportEnd(e.target.value)} />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 mb-1">{t('cath.searchFileId')}</label>
                                <div className="relative border border-slate-300 rounded-lg bg-white overflow-hidden focus-within:ring-2 focus-within:ring-blue-500">
                                    <i className="fas fa-search absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 rtl:right-auto rtl:left-3"></i>
                                    <input type="text" className="w-36 p-1.5 pl-3 rtl:pl-9 rtl:pr-3 outline-none" value={reportSearch} onChange={e => setReportSearch(e.target.value)} />
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            <div className="px-3.5 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 font-bold text-sm flex items-center gap-2">
                                <i className="fas fa-user-md"></i>
                                <span>{language === 'en' ? 'Cases:' : 'عدد الحالات:'}</span>
                                <span className="font-black text-base">{filteredRecords.length}</span>
                            </div>
                            <button onClick={() => window.print()} className="bg-slate-800 text-white px-6 py-2 rounded-xl font-bold hover:bg-slate-700 flex items-center gap-2 cursor-pointer">
                                <i className="fas fa-print"></i> {t('cath.repPrint')}
                            </button>
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        {reportMode === 'records' ? (
                        <table className="w-full text-sm rtl:text-right ltr:text-left">
                            <thead className="bg-slate-100 text-slate-600 border-y-2 border-slate-800 print:text-black">
                                <tr>
                                    <th className="p-3">{t('cath.date')}</th>
                                    <th className="p-3">{t('cath.procedureType')}</th>
                                    <th className="p-3">{t('cath.fileId')}</th>
                                    <th className="p-3">{t('cath.patientName')}</th>
                                    <th className="p-3 whitespace-nowrap">الخط الساخن والتغطية</th>
                                    <th className="p-3">{t('cath.stentType')}</th>
                                    <th className="p-3">{t('cath.balloonType')}</th>
                                    {dcbs.map(d => (
                                        <th key={d.id} className="p-3 whitespace-nowrap">{d.name}</th>
                                    ))}
                                    {otherSupplies.map(o => (
                                        <th key={o.id} className="p-3 whitespace-nowrap text-teal-700">{o.name}</th>
                                    ))}
                                    <th className="p-3">{t('cath.doctorName')}</th>
                                    <th className="p-3 print:hidden">{t('cath.by')}</th>
                                    {isAdmin && <th className="p-3 print:hidden text-center">إجراءات المشرف</th>}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 print:divide-slate-400 print:text-black">
                                {filteredRecords.length === 0 ? (
                                    <tr>
                                        <td colSpan={8 + dcbs.length + otherSupplies.length + 1 + (isAdmin ? 1 : 0)} className="p-8 text-center text-slate-500 font-bold">{t('cath.repEmpty')}</td>
                                    </tr>
                                ) : (
                                    filteredRecords.map(r => (
                                        <tr key={r.id} className={r.isHotline ? 'bg-rose-50/20 hover:bg-rose-50/40 transition-colors' : 'hover:bg-slate-50 transition-colors'}>
                                            <td className="p-3 whitespace-nowrap">{r.date}</td>
                                            <td className="p-3 font-bold text-indigo-600">{r.procedureType || 'CAG+PCI'}</td>
                                            <td className="p-3 font-mono">{r.patientFileNumber}</td>
                                            <td className="p-3 font-bold text-slate-800 print:text-black">{r.patientName}</td>
                                            
                                            {/* Hotline & Coverage Column */}
                                            <td className="p-3">
                                                {r.isHotline ? (
                                                    <div className="flex flex-col gap-1 items-start">
                                                        <button
                                                            type="button"
                                                            onClick={() => setViewingHotlineRecord(r)}
                                                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-100 text-rose-700 text-xs font-black hover:bg-rose-200 transition-colors cursor-pointer print:border print:border-rose-400"
                                                            title="انقر لعرض تفاصيل الخط الساخن والأوقات والتقرير"
                                                        >
                                                            <i className="fas fa-bolt text-rose-600"></i>
                                                            <span>Hotline</span>
                                                        </button>
                                                        <div className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                                                            <span className="text-slate-500">التغطية:</span>
                                                            <span className="text-rose-800 font-black">{formatCoverageLabel(r.coverageType)}</span>
                                                        </div>
                                                        {r.nationality && (
                                                            <span className="text-[10px] text-slate-500 font-medium">({r.nationality})</span>
                                                        )}
                                                        {r.doorToDeviceTime && (
                                                            <span className="text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-mono font-bold">
                                                                D2D: {r.doorToDeviceTime}
                                                            </span>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <span className="text-slate-400 text-xs">-</span>
                                                )}
                                            </td>

                                            <td className="p-3">
                                                {r.stents && r.stents.length > 0 ? (
                                                    r.stents.map((s, i) => <div key={i}>{s.name} {s.size ? `[${s.size}]` : ''} (x{s.count})</div>)
                                                ) : (
                                                    r.stentType ? `${r.stentType} ${r.stentCount && r.stentCount > 0 ? `(x${r.stentCount})` : ''}` : '-'
                                                )}
                                            </td>
                                            <td className="p-3">
                                                {r.balloons && r.balloons.length > 0 ? (
                                                    r.balloons.map((s, i) => <div key={i}>{s.name} {s.size ? `[${s.size}]` : ''} (x{s.count})</div>)
                                                ) : (
                                                    r.balloonType ? `${r.balloonType} ${r.balloonCount && r.balloonCount > 0 ? `(x${r.balloonCount})` : ''}` : '-'
                                                )}
                                            </td>
                                            {dcbs.map(d => {
                                                const recordDcb = r.dcbs?.find(rd => rd.name.toLowerCase() === d.name.toLowerCase());
                                                const isPrevial = d.name.toLowerCase().includes('previal') || d.name.toLowerCase().includes('dcb previal');
                                                const isUsedPrevial = isPrevial && r.usedDcbPrevial;
                                                const count = recordDcb ? recordDcb.count : (isUsedPrevial ? r.dcbPrevialCount : 0);
                                                const size = recordDcb ? recordDcb.size : '';

                                                return (
                                                    <td key={d.id} className="p-3">
                                                        {count && count > 0 ? (
                                                            <div className="font-bold text-indigo-700">
                                                                {size ? `[${size}] ` : ''}(x{count})
                                                            </div>
                                                        ) : (
                                                            '-'
                                                        )}
                                                    </td>
                                                );
                                            })}
                                            {otherSupplies.map(o => {
                                                const recordOther = r.otherSupplies?.find(ro => ro.name.toLowerCase() === o.name.toLowerCase());
                                                const count = recordOther ? recordOther.count : 0;
                                                const size = recordOther ? recordOther.size : '';

                                                return (
                                                    <td key={o.id} className="p-3">
                                                        {count && count > 0 ? (
                                                            <div className="font-bold text-teal-700">
                                                                {size ? `[${size}] ` : ''}(x{count})
                                                            </div>
                                                        ) : (
                                                            '-'
                                                        )}
                                                    </td>
                                                );
                                            })}
                                            <td className="p-3">{r.doctorName}</td>
                                            <td className="p-3 print:hidden text-xs text-slate-500">{r.createdBy}</td>
                                            {isAdmin && (
                                                <td className="p-3 print:hidden text-center whitespace-nowrap">
                                                    <div className="inline-flex items-center gap-1.5">
                                                        <button 
                                                            type="button" 
                                                            onClick={() => handleOpenEdit(r)} 
                                                            className="p-1.5 px-2 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer border border-indigo-200 text-xs font-bold flex items-center gap-1"
                                                            title="تعديل بيانات الحالة والأوقات والكتابة"
                                                        >
                                                            <i className="fas fa-edit"></i>
                                                            <span>تعديل</span>
                                                        </button>
                                                        <button 
                                                            type="button" 
                                                            onClick={() => handleDeleteRecord(r.id)} 
                                                            className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                                            title="حذف الحالة"
                                                        >
                                                            <i className="fas fa-trash"></i>
                                                        </button>
                                                    </div>
                                                </td>
                                            )}
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                        ) : (
                        <table className="w-full text-sm rtl:text-right ltr:text-left">
                            <thead className="bg-slate-100 text-slate-600 border-y-2 border-slate-800 print:text-black">
                                <tr>
                                    <th className="p-3">{t('cath.summaryType')}</th>
                                    <th className="p-3">{t('cath.summaryName')}</th>
                                    <th className="p-3">{t('cath.summarySize')}</th>
                                    <th className="p-3 text-center w-32">{t('cath.summaryCount')}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 print:divide-slate-400 print:text-black">
                                {getSummaryData().length === 0 ? (
                                    <tr>
                                        <td colSpan={4} className="p-8 text-center text-slate-500 font-bold">{t('cath.repEmpty')}</td>
                                    </tr>
                                ) : (
                                    getSummaryData().map((s, idx) => (
                                        <tr key={idx}>
                                            <td className="p-3 font-bold text-slate-700 whitespace-nowrap">{s.category}</td>
                                            <td className="p-3 font-medium">{s.name}</td>
                                            <td className="p-3 text-slate-600 font-mono">{s.size}</td>
                                            <td className="p-3 font-bold text-lg text-indigo-600 bg-indigo-50 text-center">{s.count}</td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                        )}
                    </div>
                    <PrintFooter />
                </div>
            )}

            {/* Quick View Hotline Modal */}
            {viewingHotlineRecord && (
                <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto animate-scale-up">
                        <div className="flex items-center justify-between border-b pb-4 mb-4">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center font-bold text-lg">
                                    <i className="fas fa-bolt"></i>
                                </div>
                                <div>
                                    <h3 className="font-black text-lg text-slate-800">
                                        تفاصيل حالة الخط الساخن (Hotline Protocol)
                                    </h3>
                                    <p className="text-xs text-slate-500 font-medium">
                                        الملف: {viewingHotlineRecord.patientFileNumber} | المريض: {viewingHotlineRecord.patientName}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setViewingHotlineRecord(null)}
                                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
                            >
                                <i className="fas fa-times"></i>
                            </button>
                        </div>

                        <div className="space-y-4">
                            {/* General & Coverage Info */}
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                                <div>
                                    <span className="block text-xs font-bold text-slate-500">الجنسية</span>
                                    <span className="font-black text-slate-800 text-sm">{viewingHotlineRecord.nationality || '-'}</span>
                                </div>
                                <div>
                                    <span className="block text-xs font-bold text-slate-500">جهة التغطية</span>
                                    <span className="font-black text-rose-600 text-sm">{formatCoverageLabel(viewingHotlineRecord.coverageType)}</span>
                                </div>
                                <div>
                                    <span className="block text-xs font-bold text-slate-500">الطبيب المعالج</span>
                                    <span className="font-black text-slate-800 text-sm">{viewingHotlineRecord.doctorName || '-'}</span>
                                </div>
                                <div>
                                    <span className="block text-xs font-bold text-slate-500">التاريخ</span>
                                    <span className="font-black text-slate-800 text-sm font-mono">{viewingHotlineRecord.date}</span>
                                </div>
                            </div>

                            {/* Timestamps Timeline */}
                            <div className="border border-rose-200 bg-rose-50/30 p-4 rounded-xl">
                                <h4 className="font-black text-slate-800 text-sm mb-3 flex items-center gap-2">
                                    <i className="fas fa-stopwatch text-rose-500"></i>
                                    سلسلة الأوقات المسجلة
                                </h4>
                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2.5">
                                    <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm text-center">
                                        <span className="block text-[11px] font-bold text-slate-500 mb-1">First ECG Time</span>
                                        <span className="font-mono font-black text-base text-slate-800">{viewingHotlineRecord.firstEcgTime || '-'}</span>
                                        <span className="block text-[10px] text-slate-400 mt-0.5">أول تخطيط قلب</span>
                                    </div>
                                    <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm text-center">
                                        <span className="block text-[11px] font-bold text-slate-500 mb-1">Arrived Cath Lab</span>
                                        <span className="font-mono font-black text-base text-slate-800">{viewingHotlineRecord.arrivedCathLabTime || '-'}</span>
                                        <span className="block text-[10px] text-slate-400 mt-0.5">الوصول للمعمل</span>
                                    </div>
                                    <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm text-center">
                                        <span className="block text-[11px] font-bold text-slate-500 mb-1">Vascular Access</span>
                                        <span className="font-mono font-black text-base text-slate-800">{viewingHotlineRecord.vascularAccessTime || '-'}</span>
                                        <span className="block text-[10px] text-slate-400 mt-0.5">الدخول الوعائي</span>
                                    </div>
                                    <div className="bg-white p-3 rounded-lg border border-rose-300 shadow-sm text-center bg-rose-50/50">
                                        <span className="block text-[11px] font-bold text-rose-700 mb-1">Door to Device</span>
                                        <span className="font-mono font-black text-base text-rose-700">{viewingHotlineRecord.doorToDeviceTime || '-'}</span>
                                        <span className="block text-[10px] text-rose-500 mt-0.5">الباب للجهاز</span>
                                    </div>
                                    <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm text-center">
                                        <span className="block text-[11px] font-bold text-slate-500 mb-1">Ending Procedure</span>
                                        <span className="font-mono font-black text-base text-slate-800">{viewingHotlineRecord.endingProcedureTime || '-'}</span>
                                        <span className="block text-[10px] text-slate-400 mt-0.5">انتهاء الإجراء</span>
                                    </div>
                                </div>
                            </div>

                            {/* Conclusion */}
                            <div className="border border-slate-200 p-4 rounded-xl bg-white">
                                <span className="block text-xs font-black text-slate-700 mb-1">
                                    <i className="fas fa-clipboard-check text-rose-500 rtl:ml-1 ltr:mr-1"></i>
                                    الخلاصة والتقرير الطبي (Conclusion):
                                </span>
                                <p className="text-sm font-medium text-slate-800 bg-slate-50 p-3 rounded-lg whitespace-pre-wrap">
                                    {viewingHotlineRecord.conclusion || 'لا توجد خلاصة مسجلة لهذه الحالة بعد.'}
                                </p>
                            </div>

                            {viewingHotlineRecord.updatedAt && (
                                <div className="text-[11px] text-slate-400 text-left rtl:text-right">
                                    آخر تعديل من قِبل: <span className="font-bold text-slate-600">{viewingHotlineRecord.updatedBy || 'المشرف'}</span>
                                </div>
                            )}
                        </div>

                        <div className="mt-6 flex justify-between items-center border-t pt-4">
                            {isAdmin && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        const rec = viewingHotlineRecord;
                                        setViewingHotlineRecord(null);
                                        handleOpenEdit(rec);
                                    }}
                                    className="px-4 py-2 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold text-sm hover:bg-indigo-100 flex items-center gap-2 cursor-pointer"
                                >
                                    <i className="fas fa-edit"></i>
                                    <span>تعديل بيانات وأوقات هذه الحالة</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setViewingHotlineRecord(null)}
                                className="px-5 py-2 rounded-xl bg-slate-800 text-white font-bold text-sm hover:bg-slate-700 cursor-pointer ml-auto rtl:mr-auto rtl:ml-0"
                            >
                                إغلاق
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Edit Modal (Supervisor / Admin) */}
            {editingRecord && (
                <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
                    <div className="bg-white rounded-2xl max-w-3xl w-full p-6 md:p-8 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto animate-scale-up">
                        <div className="flex items-center justify-between border-b pb-4 mb-6">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center font-bold text-lg">
                                    <i className="fas fa-user-shield"></i>
                                </div>
                                <div>
                                    <h3 className="font-black text-xl text-slate-800">
                                        تعديل بيانات الحالة والأوقات (خاص بالمشرف)
                                    </h3>
                                    <p className="text-xs text-slate-500 font-medium">
                                        يمكن للمشرف تعديل نصوص التقرير، الجنسية، التغطية، وكافة الأوقات والبيانات
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setEditingRecord(null)}
                                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
                            >
                                <i className="fas fa-times"></i>
                            </button>
                        </div>

                        <form onSubmit={handleSaveEdit} className="space-y-6">
                            {/* Basic Details */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">رقم الملف</label>
                                    <input
                                        required
                                        type="text"
                                        className="w-full border border-slate-300 rounded-xl p-2.5 font-mono text-sm outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
                                        value={editPatientFile}
                                        onChange={e => setEditPatientFile(e.target.value)}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">اسم المريض</label>
                                    <input
                                        required
                                        type="text"
                                        className="w-full border border-slate-300 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
                                        value={editPatientName}
                                        onChange={e => setEditPatientName(e.target.value)}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">اسم الطبيب</label>
                                    <select
                                        required
                                        className="w-full border border-slate-300 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
                                        value={editDoctorName}
                                        onChange={e => setEditDoctorName(e.target.value)}
                                    >
                                        <option value="">اختر الطبيب</option>
                                        {uniqueDoctors.map(docName => (
                                            <option key={docName} value={docName}>{docName}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">التاريخ</label>
                                    <input
                                        required
                                        type="date"
                                        className="w-full border border-slate-300 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
                                        value={editRecordDate}
                                        onChange={e => setEditRecordDate(e.target.value)}
                                    />
                                </div>
                                <div className="md:col-span-2">
                                    <label className="block text-xs font-bold text-slate-700 mb-1">نوع الإجراء</label>
                                    <input
                                        type="text"
                                        className="w-full border border-slate-300 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
                                        value={editProcedureType}
                                        onChange={e => setEditProcedureType(e.target.value)}
                                    />
                                </div>
                            </div>

                            {/* Hotline Toggle in Edit */}
                            <div className="p-4 rounded-xl border-2 border-rose-300 bg-rose-50/40 space-y-4">
                                <div className="flex items-center justify-between">
                                    <label className="flex items-center gap-3 cursor-pointer select-none">
                                        <input
                                            type="checkbox"
                                            checked={editIsHotline}
                                            onChange={e => setEditIsHotline(e.target.checked)}
                                            className="w-5 h-5 text-rose-600 rounded focus:ring-rose-500 cursor-pointer"
                                        />
                                        <div>
                                            <span className="font-black text-slate-800 text-sm">
                                                تفعيل خيار الخط الساخن (Hotline) لهذه الحالة
                                            </span>
                                            <p className="text-[11px] text-slate-500">
                                                يمكن للمشرف تحويل الحالة إلى خط ساخن أو تعديل أوقات الإنعاش والتقرير
                                            </p>
                                        </div>
                                    </label>
                                    {editIsHotline && (
                                        <span className="bg-rose-600 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                                            Hotline مفعل
                                        </span>
                                    )}
                                </div>

                                {editIsHotline && (
                                    <div className="space-y-4 pt-3 border-t border-rose-200 animate-fade-in">
                                        {/* Nationality & Coverage */}
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-white p-3 rounded-xl border border-rose-200">
                                            <div>
                                                <label className="block text-xs font-black text-slate-700 mb-1">الجنسية</label>
                                                <div className="flex gap-2">
                                                    <input
                                                        type="text"
                                                        placeholder="سعودي، مقيم، إلخ..."
                                                        className="flex-1 border border-slate-300 rounded-xl p-2 text-sm font-bold outline-none focus:ring-2 focus:ring-rose-500"
                                                        value={editNationality}
                                                        onChange={e => setEditNationality(e.target.value)}
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => setEditNationality('سعودي')}
                                                        className="px-2.5 py-1 text-xs font-bold rounded-lg bg-slate-100 hover:bg-rose-100 text-slate-700 border"
                                                    >
                                                        سعودي
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setEditNationality('مقيم')}
                                                        className="px-2.5 py-1 text-xs font-bold rounded-lg bg-slate-100 hover:bg-rose-100 text-slate-700 border"
                                                    >
                                                        مقيم
                                                    </button>
                                                </div>
                                            </div>

                                            <div>
                                                <label className="block text-xs font-black text-slate-700 mb-1">جهة التغطية</label>
                                                <div className="grid grid-cols-3 gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => setEditCoverageType('cash')}
                                                        className={`p-2 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                                                            editCoverageType === 'cash' ? 'bg-rose-600 text-white border-rose-600 shadow' : 'bg-white text-slate-700 border-slate-300'
                                                        }`}
                                                    >
                                                        كاش
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setEditCoverageType('company')}
                                                        className={`p-2 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                                                            editCoverageType === 'company' ? 'bg-rose-600 text-white border-rose-600 shadow' : 'bg-white text-slate-700 border-slate-300'
                                                        }`}
                                                    >
                                                        شركة
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setEditCoverageType('ministry')}
                                                        className={`p-2 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                                                            editCoverageType === 'ministry' ? 'bg-rose-600 text-white border-rose-600 shadow' : 'bg-white text-slate-700 border-slate-300'
                                                        }`}
                                                    >
                                                        وزارة
                                                    </button>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Timestamps with Now buttons */}
                                        <div className="bg-white p-3 rounded-xl border border-rose-200 space-y-2">
                                            <div className="flex items-center justify-between">
                                                <span className="text-xs font-black text-slate-700">تعديل الأوقات بدقة (بالساعة والدقيقة)</span>
                                                <span className="text-[10px] text-slate-500">اضغط "الآن" لضبط الوقت تلقائياً</span>
                                            </div>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2.5">
                                                <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                                                    <div className="flex items-center justify-between mb-1">
                                                        <label className="text-[11px] font-bold text-slate-600">First ECG</label>
                                                        <button type="button" onClick={() => setEditFirstEcgTime(getCurrentTimeString())} className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">الآن</button>
                                                    </div>
                                                    <input type="time" className="w-full border border-slate-300 rounded p-1.5 font-mono text-xs font-bold" value={editFirstEcgTime} onChange={e => setEditFirstEcgTime(e.target.value)} />
                                                </div>
                                                <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                                                    <div className="flex items-center justify-between mb-1">
                                                        <label className="text-[11px] font-bold text-slate-600">Arrived Cath</label>
                                                        <button type="button" onClick={() => setEditArrivedCathLabTime(getCurrentTimeString())} className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">الآن</button>
                                                    </div>
                                                    <input type="time" className="w-full border border-slate-300 rounded p-1.5 font-mono text-xs font-bold" value={editArrivedCathLabTime} onChange={e => setEditArrivedCathLabTime(e.target.value)} />
                                                </div>
                                                <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                                                    <div className="flex items-center justify-between mb-1">
                                                        <label className="text-[11px] font-bold text-slate-600">Vascular Access</label>
                                                        <button type="button" onClick={() => setEditVascularAccessTime(getCurrentTimeString())} className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">الآن</button>
                                                    </div>
                                                    <input type="time" className="w-full border border-slate-300 rounded p-1.5 font-mono text-xs font-bold" value={editVascularAccessTime} onChange={e => setEditVascularAccessTime(e.target.value)} />
                                                </div>
                                                <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                                                    <div className="flex items-center justify-between mb-1">
                                                        <label className="text-[11px] font-bold text-slate-600">Door to Device</label>
                                                        <button type="button" onClick={() => setEditDoorToDeviceTime(getCurrentTimeString())} className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">الآن</button>
                                                    </div>
                                                    <input type="time" className="w-full border border-slate-300 rounded p-1.5 font-mono text-xs font-bold" value={editDoorToDeviceTime} onChange={e => setEditDoorToDeviceTime(e.target.value)} />
                                                </div>
                                                <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                                                    <div className="flex items-center justify-between mb-1">
                                                        <label className="text-[11px] font-bold text-slate-600">Ending Proc.</label>
                                                        <button type="button" onClick={() => setEditEndingProcedureTime(getCurrentTimeString())} className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">الآن</button>
                                                    </div>
                                                    <input type="time" className="w-full border border-slate-300 rounded p-1.5 font-mono text-xs font-bold" value={editEndingProcedureTime} onChange={e => setEditEndingProcedureTime(e.target.value)} />
                                                </div>
                                            </div>
                                        </div>

                                        {/* Conclusion in Edit */}
                                        <div className="bg-white p-3 rounded-xl border border-rose-200">
                                            <label className="block text-xs font-black text-slate-700 mb-1">
                                                الخلاصة والتقرير الطبي (Conclusion):
                                            </label>
                                            <textarea
                                                rows={3}
                                                className="w-full border border-slate-300 rounded-xl p-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-rose-500"
                                                value={editConclusion}
                                                onChange={e => setEditConclusion(e.target.value)}
                                                placeholder="اكتب خلاصة الحالة والنتيجة الطبية..."
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="flex items-center justify-end gap-3 pt-4 border-t">
                                <button
                                    type="button"
                                    onClick={() => setEditingRecord(null)}
                                    className="px-5 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                                >
                                    إلغاء
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSavingEdit}
                                    className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-md cursor-pointer flex items-center gap-2 disabled:opacity-50"
                                >
                                    {isSavingEdit ? (
                                        <>
                                            <i className="fas fa-spinner fa-spin"></i>
                                            <span>جاري الحفظ...</span>
                                        </>
                                    ) : (
                                        <>
                                            <i className="fas fa-save"></i>
                                            <span>حفظ التعديلات</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default CathLabUsage;
