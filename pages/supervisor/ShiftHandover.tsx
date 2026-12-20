import React, { useState, useEffect } from 'react';
import { db, auth } from '../../firebase';
import { collection, addDoc, query, where, orderBy, onSnapshot, Timestamp, getDocs } from 'firebase/firestore';
import { ShiftLog, User } from '../../types';
import Toast from '../../components/Toast';
import Modal from '../../components/Modal';
import EmailSendToggle from '../../components/EmailSendToggle';
import EmailRecipientsModal, { getUniqueDeliverableEmails } from '../../components/EmailRecipientsModal';
import { formatEmailOutcomeSuffix, sendOptionalEmail } from '../../utils/emailService';
import { useLanguage } from '../../contexts/LanguageContext';
import { useDepartment } from '../../contexts/DepartmentContext';

const ShiftHandover: React.FC = () => {
    const { t, dir } = useLanguage();
    const isAr = dir === 'rtl';
    const { selectedDepartmentId, departments } = useDepartment();
    const currentDept = departments.find(d => d.id === selectedDepartmentId);
    const [logs, setLogs] = useState<ShiftLog[]>([]);
    const [deptUsers, setDeptUsers] = useState<User[]>([]);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [newLog, setNewLog] = useState({ content: '', type: 'handover' as 'handover' | 'issue' | 'note', category: 'general' as 'machine' | 'patient' | 'supply' | 'general', isImportant: false });
    const [sendEmail, setSendEmail] = useState(false);
    const [selectedEmails, setSelectedEmails] = useState<string[] | null>(null);
    const [isPickerOpen, setIsPickerOpen] = useState(false);
    const [emailLogModal, setEmailLogModal] = useState<{ isOpen: boolean; log: ShiftLog | null }>({ isOpen: false, log: null });
    const [resendEmails, setResendEmails] = useState<string[]>([]);
    const [isSending, setIsSending] = useState(false);
    const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

    useEffect(() => {
        if (!selectedDepartmentId || !auth.currentUser) return;
        const q = query(collection(db, 'shiftHandovers'), where('departmentId', '==', selectedDepartmentId), orderBy('createdAt', 'desc'));
        const unsub = onSnapshot(q, (snap) => {
            setLogs(snap.docs.map(d => ({ ...d.data(), id: d.id } as ShiftLog)));
        }, (err) => {
            console.warn('Shift handover listener error:', err);
        });
        return unsub;
    }, [selectedDepartmentId]);

    useEffect(() => {
        if (!selectedDepartmentId) return;
        getDocs(query(collection(db, 'users'), where('departmentId', '==', selectedDepartmentId)))
            .then(snap => setDeptUsers(snap.docs.map(d => ({ ...d.data(), id: d.id } as User))))
            .catch(() => setDeptUsers([]));
    }, [selectedDepartmentId]);

    const handleSubmit = async () => {
        if (!newLog.content || !selectedDepartmentId) return;
        try {
            const userName = auth.currentUser?.displayName || localStorage.getItem('username') || 'Staff';
            await addDoc(collection(db, 'shiftHandovers'), {
                ...newLog,
                userId: auth.currentUser?.uid,
                userName,
                departmentId: selectedDepartmentId,
                createdAt: Timestamp.now()
            });
            let msg = isAr ? 'تم إضافة الملاحظة بنجاح' : 'Handover saved successfully';
            if (sendEmail) {
                const recipients = selectedEmails !== null ? selectedEmails : getUniqueDeliverableEmails(deptUsers);
                if (recipients.length > 0) {
                    const res = await sendOptionalEmail({
                        category: 'general',
                        recipients,
                        subject: `${newLog.isImportant ? '⚠️ [عاجل] ' : ''}تسليم وردية - ${currentDept?.name || 'القسم'}`,
                        title: newLog.isImportant ? (isAr ? 'ملاحظة تسليم وردية هامة' : 'Important Shift Handover') : (isAr ? 'ملاحظة تسليم وردية' : 'Shift Handover Note'),
                        body: newLog.content,
                        details: [
                            { label: isAr ? 'المرسل' : 'From', value: userName },
                            { label: isAr ? 'النوع' : 'Type', value: newLog.type },
                            { label: isAr ? 'التصنيف' : 'Category', value: newLog.category },
                        ],
                        actionPath: '/communication',
                        actionLabel: isAr ? 'فتح صفحة التواصل' : 'Open Communication',
                    });
                    msg += formatEmailOutcomeSuffix(res, isAr);
                }
            }
            setToast({ msg, type: 'success' });
            setIsModalOpen(false);
            setNewLog({ content: '', type: 'handover', category: 'general', isImportant: false });
            setSendEmail(false);
            setSelectedEmails(null);
        } catch {
            setToast({ msg: isAr ? 'فشل إضافة الملاحظة' : 'Failed to save handover', type: 'error' });
        }
    };

    const handleOpenResendModal = (log: ShiftLog) => {
        setResendEmails(getUniqueDeliverableEmails(deptUsers));
        setEmailLogModal({ isOpen: true, log });
    };

    const handleConfirmResend = async () => {
        if (!emailLogModal.log || resendEmails.length === 0) return;
        setIsSending(true);
        try {
            const log = emailLogModal.log;
            const res = await sendOptionalEmail({
                category: 'general',
                recipients: resendEmails,
                subject: `${log.isImportant ? '⚠️ [عاجل] ' : ''}تسليم وردية - ${currentDept?.name || 'القسم'}`,
                title: log.isImportant ? (isAr ? 'ملاحظة تسليم وردية هامة' : 'Important Shift Handover') : (isAr ? 'تقرير تسليم وردية' : 'Shift Handover Report'),
                body: log.content,
                details: [
                    { label: isAr ? 'المرسل' : 'From', value: log.userName || 'Staff' },
                    { label: isAr ? 'النوع' : 'Type', value: log.type },
                    { label: isAr ? 'التصنيف' : 'Category', value: log.category || 'general' },
                ],
                actionPath: '/communication',
                actionLabel: isAr ? 'فتح صفحة التواصل' : 'Open Communication',
            });
            if (res.ok && (res.sent || 0) > 0) {
                setToast({ msg: isAr ? `تم الإرسال بالإيميل (${res.sent})` : `Emailed (${res.sent})`, type: 'success' });
                setEmailLogModal({ isOpen: false, log: null });
            } else {
                setToast({ msg: res.error || formatEmailOutcomeSuffix(res, isAr), type: 'error' });
            }
        } finally {
            setIsSending(false);
        }
    };

    return (
        <div className="p-6" dir={dir}>
            {toast && <Toast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
            <div className="flex justify-between items-center mb-6">
                <h1 className="text-2xl font-bold">{t('shift.handover.title')}</h1>
                <button onClick={() => setIsModalOpen(true)} className="bg-indigo-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-indigo-700 cursor-pointer">
                    + {isAr ? 'إضافة ملاحظة' : 'Add Note'}
                </button>
            </div>

            <div className="space-y-4">
                {logs.map(log => (
                    <div key={log.id} className={`p-4 rounded-xl border ${log.isImportant ? 'bg-red-50 border-red-200' : 'bg-white border-slate-200'}`}>
                        <div className="flex justify-between items-start gap-2 mb-2">
                            <span className="font-bold text-slate-800">{log.userName}</span>
                            <div className="flex items-center gap-2">
                                <span className="text-xs text-slate-500">{log.createdAt?.toDate ? log.createdAt.toDate().toLocaleString() : ''}</span>
                                <button
                                    type="button"
                                    onClick={() => handleOpenResendModal(log)}
                                    className="px-2 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                                    title={isAr ? 'إرسال بالإيميل' : 'Send by Email'}
                                >
                                    <i className="fas fa-envelope text-[10px]"></i>
                                    <span className="hidden sm:inline">{isAr ? 'إيميل' : 'Email'}</span>
                                </button>
                            </div>
                        </div>
                        <p className="text-sm text-slate-700 whitespace-pre-wrap">{log.content}</p>
                        <div className="mt-2 flex gap-2">
                            <span className="text-[10px] bg-slate-100 px-2 py-1 rounded">{log.type}</span>
                            <span className="text-[10px] bg-slate-100 px-2 py-1 rounded">{log.category}</span>
                        </div>
                    </div>
                ))}
            </div>

            <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={isAr ? 'إضافة ملاحظة تسليم وردية' : 'Add Shift Handover Note'}>
                <div className="space-y-4">
                    <textarea 
                        className="w-full p-3 border rounded-xl min-h-[110px]"
                        placeholder={isAr ? 'اكتب الملاحظة هنا...' : 'Write handover note...'}
                        value={newLog.content}
                        onChange={e => setNewLog({ ...newLog, content: e.target.value })}
                    />
                    <select className="w-full p-3 border rounded-xl" value={newLog.type} onChange={e => setNewLog({ ...newLog, type: e.target.value as any })}>
                        <option value="handover">{isAr ? 'تسليم' : 'Handover'}</option>
                        <option value="issue">{isAr ? 'مشكلة' : 'Issue'}</option>
                        <option value="note">{isAr ? 'ملاحظة' : 'Note'}</option>
                    </select>
                    <select className="w-full p-3 border rounded-xl" value={newLog.category} onChange={e => setNewLog({ ...newLog, category: e.target.value as any })}>
                        <option value="general">{isAr ? 'عام' : 'General'}</option>
                        <option value="patient">{isAr ? 'مريض' : 'Patient'}</option>
                        <option value="machine">{isAr ? 'جهاز' : 'Machine'}</option>
                        <option value="supply">{isAr ? 'مستلزمات' : 'Supply'}</option>
                    </select>
                    <label className="flex items-center gap-2 font-bold text-sm">
                        <input type="checkbox" checked={newLog.isImportant} onChange={e => setNewLog({ ...newLog, isImportant: e.target.checked })} />
                        {isAr ? 'ملاحظة هامة' : 'Important'}
                    </label>
                    <EmailSendToggle
                        checked={sendEmail}
                        onChange={setSendEmail}
                        isAr={isAr}
                        className="w-full justify-center"
                        labelAr="إرسال الملاحظة بالإيميل أيضاً (اختياري)"
                        labelEn="Also email this handover (optional)"
                    />
                    {sendEmail && (
                        <button
                            type="button"
                            onClick={() => setIsPickerOpen(true)}
                            className="w-full py-2 px-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 text-xs font-bold hover:bg-sky-100 cursor-pointer"
                        >
                            <i className="fas fa-user-check me-1"></i>
                            {isAr
                                ? `تحديد المستلمين (${selectedEmails !== null ? selectedEmails.length : getUniqueDeliverableEmails(deptUsers).length})`
                                : `Choose Recipients (${selectedEmails !== null ? selectedEmails.length : getUniqueDeliverableEmails(deptUsers).length})`}
                        </button>
                    )}
                    <button onClick={handleSubmit} className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 cursor-pointer">
                        {isAr ? 'حفظ' : 'Save'}
                    </button>
                </div>
            </Modal>

            <EmailRecipientsModal
                isOpen={isPickerOpen}
                onClose={() => setIsPickerOpen(false)}
                users={deptUsers}
                selectedEmails={selectedEmails !== null ? selectedEmails : getUniqueDeliverableEmails(deptUsers)}
                onChangeSelectedEmails={setSelectedEmails}
                isAr={isAr}
                titleAr="اختيار مستلمي تسليم الوردية"
                titleEn="Select Handover Email Recipients"
            />

            <EmailRecipientsModal
                isOpen={emailLogModal.isOpen}
                onClose={() => setEmailLogModal({ isOpen: false, log: null })}
                users={deptUsers}
                selectedEmails={resendEmails}
                onChangeSelectedEmails={setResendEmails}
                isAr={isAr}
                titleAr="إرسال تقرير الهاند أوفر بالإيميل"
                titleEn="Email Handover Report"
                confirmLabelAr="إرسال الآن"
                confirmLabelEn="Send Now"
                onConfirm={handleConfirmResend}
                confirmLoading={isSending}
            />
        </div>
    );
};

export default ShiftHandover;
