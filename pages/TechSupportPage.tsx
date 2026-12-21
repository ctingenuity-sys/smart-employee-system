import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import { useDepartment } from '../contexts/DepartmentContext';
import { useAuth } from '../contexts/AuthContext';
import VoiceInput from '../components/VoiceInput';
// @ts-ignore
import { addDoc, collection, deleteDoc, doc, getDocs, onSnapshot, query, Timestamp, updateDoc, where } from 'firebase/firestore';
import { auth, db } from '../firebase';
import Toast from '../components/Toast';
import EmailRecipientsModal, { getUniqueDeliverableEmails } from '../components/EmailRecipientsModal';
import { formatEmailOutcomeSuffix, sendOptionalEmail } from '../utils/emailService';
import { User, UserRole } from '../types';

type TabKey = 'chat' | 'medical' | 'tickets' | 'sbar';
type TicketStatus = 'open' | 'in_progress' | 'resolved';
type TicketPriority = 'low' | 'medium' | 'high' | 'critical';
type TicketCategory = 'device' | 'pacs' | 'network' | 'printer' | 'software';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

interface SupportTicket {
  id: string;
  title: string;
  location: string;
  category: TicketCategory;
  priority: TicketPriority;
  description: string;
  status: TicketStatus;
  departmentId?: string | null;
  createdBy: string;
  createdByName: string;
  createdAt?: any;
  updatedAt?: any;
}

const TechSupportPage: React.FC = () => {
  const { t, dir, language } = useLanguage();
  const { isDark } = useTheme();
  const { selectedDepartmentId, filterVisualUsers } = useDepartment();
  const { role } = useAuth();
  const isAr = language === 'ar';

  const [activeTab, setActiveTab] = useState<TabKey>('chat');
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'info' | 'error' } | null>(null);

  const currentUserId = auth.currentUser?.uid || '';
  const currentUserName = localStorage.getItem('username') || t('role.user');
  const isPrivileged =
    role === UserRole.ADMIN || role === UserRole.SUPERVISOR || role === UserRole.MANAGER;

  // --- Tech Support Multi-turn Chat ---
  const [techMessages, setTechMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'tech-welcome',
      role: 'assistant',
      text: isAr
        ? 'مرحباً! أنا مساعد الدعم الفني لقسم الأشعة. اسألني عن أعطال الأجهزة (CT, MRI, X-Ray) أو مشاكل PACS والشبكة.'
        : 'Hello! I am your Radiology Technical Support Copilot. Ask me about equipment errors (CT, MRI, X-Ray) or PACS/network issues.',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [techInput, setTechInput] = useState('');
  const [isTechThinking, setIsTechThinking] = useState(false);
  const techEndRef = useRef<HTMLDivElement | null>(null);

  // --- Medical Copilot Multi-turn Chat ---
  const [medMessages, setMedMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'med-welcome',
      role: 'assistant',
      text: isAr
        ? 'مرحباً! أنا المساعد الطبي لقسم الأشعة. اسألني عن بروتوكولات الفحص (CT/MRI)، حدود الصبغة (eGFR)، أو التشخيص التفريقي.'
        : 'Welcome! I am your Radiology Medical Copilot. Ask about CT/MRI protocols, contrast safety (eGFR), or differential diagnoses.',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [medInput, setMedInput] = useState('');
  const [isMedThinking, setIsMedThinking] = useState(false);
  const medEndRef = useRef<HTMLDivElement | null>(null);

  // --- Support Tickets (Firestore) ---
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(false);
  const [showNewTicketForm, setShowNewTicketForm] = useState(false);
  const [ticketSearch, setTicketSearch] = useState('');
  const [ticketStatusFilter, setTicketStatusFilter] = useState<'all' | TicketStatus>('all');
  const [newTicket, setNewTicket] = useState({
    title: '',
    location: '',
    category: 'device' as TicketCategory,
    priority: 'medium' as TicketPriority,
    description: '',
  });
  const [savingTicket, setSavingTicket] = useState(false);

  // --- SBAR Handover + Email ---
  const [sbarInput, setSbarInput] = useState('');
  const [sbarResult, setSbarResult] = useState('');
  const [isGeneratingSbar, setIsGeneratingSbar] = useState(false);
  const [savingSbar, setSavingSbar] = useState(false);
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [deptUsers, setDeptUsers] = useState<User[]>([]);
  const [loadingDeptUsers, setLoadingDeptUsers] = useState(false);
  const [selectedEmails, setSelectedEmails] = useState<string[]>([]);
  const [sendingEmail, setSendingEmail] = useState(false);

  useEffect(() => {
    techEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [techMessages, isTechThinking]);

  useEffect(() => {
    medEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [medMessages, isMedThinking]);

  // Real-time stream for supportTickets
  useEffect(() => {
    if (activeTab !== 'tickets' && tickets.length > 0) return;
    setLoadingTickets(true);
    const colRef = collection(db, 'supportTickets');
    const q = selectedDepartmentId
      ? query(colRef, where('departmentId', '==', selectedDepartmentId))
      : colRef;

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: SupportTicket[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SupportTicket, 'id'>),
        }));
        list.sort((a, b) => {
          const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
          const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
          return tb - ta;
        });
        setTickets(list);
        setLoadingTickets(false);
      },
      (err) => {
        console.warn('Could not load supportTickets:', err);
        setLoadingTickets(false);
      }
    );
    return () => unsub();
  }, [selectedDepartmentId, activeTab]);

  // Load department users on demand for SBAR email modal
  const openEmailModal = async () => {
    if (!sbarResult.trim()) {
      setToast({
        msg: isAr ? 'قم بتوليد أو كتابة نص SBAR أولاً' : 'Generate or enter SBAR text first',
        type: 'info',
      });
      return;
    }
    setEmailModalOpen(true);
    if (deptUsers.length > 0) return;
    setLoadingDeptUsers(true);
    try {
      const snap = await getDocs(collection(db, 'users'));
      const rawUsers = snap.docs.map((d) => ({ ...d.data(), id: d.id } as User));
      const filtered = filterVisualUsers(rawUsers, selectedDepartmentId);
      const finalList = filtered.length > 0 ? filtered : rawUsers;
      setDeptUsers(finalList);
      setSelectedEmails(getUniqueDeliverableEmails(finalList).slice(0, 50));
    } catch (e) {
      console.error('Failed to fetch users for email:', e);
      setToast({
        msg: isAr ? 'تعذر تحميل قائمة الموظفين' : 'Failed to load staff list',
        type: 'error',
      });
    } finally {
      setLoadingDeptUsers(false);
    }
  };

  const handleConfirmSendSbarEmail = async () => {
    if (selectedEmails.length === 0 || !sbarResult.trim()) return;
    setSendingEmail(true);
    try {
      const res = await sendOptionalEmail({
        category: 'general',
        recipients: selectedEmails,
        subject: isAr ? `تسليم SBAR — ${currentUserName}` : `SBAR Handover — ${currentUserName}`,
        title: isAr ? 'تقرير تسليم المناوبة (SBAR)' : 'SBAR Shift Handover Report',
        body: sbarResult,
        details: [
          { label: isAr ? 'المرسل' : 'Sender', value: currentUserName },
          { label: isAr ? 'المصدر' : 'Source', value: 'SBAR Handover' },
        ],
        actionPath: '/communication',
        actionLabel: isAr ? 'عرض التسليمات' : 'View Handovers',
      });
      const suffix = formatEmailOutcomeSuffix(res, isAr);
      setToast({
        msg: res.ok
          ? (isAr ? 'تم إرسال تقرير SBAR' : 'SBAR report sent') + suffix
          : res.error || (isAr ? 'تعذر إرسال الإيميل' : 'Failed to send email'),
        type: res.ok ? 'success' : 'error',
      });
      if (res.ok) setEmailModalOpen(false);
    } finally {
      setSendingEmail(false);
    }
  };

  const knowledgeBaseTech = `
    You are an expert Radiology Technical Support Copilot. Help technicians and doctors troubleshoot equipment & IT issues.
    Common issues:
    1. CT Scanner:
       - Tube Overheat: Wait 15 mins for cooling. Check cooling oil indicator.
       - Error 503 / Communication Error: Restart acquisition console. Check gantry network cable.
       - Streak Artifacts: Recalibrate detector or check for metal on patient.
    2. MRI (Siemens/GE):
       - Quench Button: DANGER! Only use if life-threatening (e.g. metal pinned patient). Helium will vent.
       - Coil Not Detected: Unplug/replug coil connector. Check bent pins.
       - Image Noise: Check RF cage door seal.
    3. PACS / Workstation:
       - Images not sending: Check 'Job Queue' in RIS. Restart DICOM service. Ping PACS server IP.
       - Frozen screen: Ctrl+Alt+Del -> Task Manager -> End 'PostProcessing.exe'.
    4. X-Ray / DR:
       - Detector Not Ready: Check wireless panel battery. Re-sync via console menu.
       - Exposure Error: Check door interlock switch.
    Reply in the same language as the user (Arabic or English). Keep answers concise, safe, and step-by-step.
    If critical hardware failure (smoke, loud noise, burning smell), advise calling Biomedical Engineering immediately.
  `;

  const knowledgeBaseMedical = `
    You are an expert Radiology Medical Consultant AI (Radiologist Copilot).
    Assist with:
    1. Protocols (CT/MRI sequences, contrast volume, rate, scan phases & delays).
    2. Differential Diagnosis (top 3 differentials, concise Radiopaedia-style).
    3. Contrast Safety (Creatinine / eGFR cutoffs, allergy premedication, MRI safety zones).
    Reply in the same language as the user (Arabic or English).
    Always conclude with a brief disclaimer that clinical correlation is required.
  `;

  const callAI = async (prompt: string): Promise<string> => {
    const res = await fetch('/api/ai/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'gemini-2.5-flash', contents: prompt }),
    });
    const rawText = await res.text();
    let data: any = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      throw new Error(
        res.status === 404
          ? isAr
            ? 'مسار خدمة الذكاء الاصطناعي (/api/ai/generate) غير متوفر على الخادم المنشور بعد.'
            : 'AI endpoint (/api/ai/generate) is not available on this deployment.'
          : isAr
          ? `خطأ من الخادم (${res.status}). يرجى التأكد من إعداد GEMINI_API_KEY.`
          : `Server error (${res.status}). Please verify GEMINI_API_KEY.`
      );
    }
    if (!res.ok) throw new Error(data.error || 'Failed to reach AI service.');
    return data.text || (isAr ? 'لم يتم توليد رد.' : 'No response generated.');
  };

  const nowTime = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const handleTechAsk = async (preset?: string) => {
    const text = (preset ?? techInput).trim();
    if (!text || isTechThinking) return;
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
      timestamp: nowTime(),
    };
    const history = [...techMessages.slice(-6), userMsg];
    setTechMessages((prev) => [...prev, userMsg]);
    if (!preset) setTechInput('');
    setIsTechThinking(true);
    try {
      const convo = history.map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`).join('\n');
      const reply = await callAI(`${knowledgeBaseTech}\n\nConversation:\n${convo}\nAssistant:`);
      setTechMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'assistant', text: reply, timestamp: nowTime() },
      ]);
    } catch (e: any) {
      setToast({ msg: e.message || 'AI error', type: 'error' });
      setTechMessages((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, role: 'assistant', text: `⚠️ ${e.message}`, timestamp: nowTime() },
      ]);
    } finally {
      setIsTechThinking(false);
    }
  };

  const handleMedAsk = async (preset?: string) => {
    const text = (preset ?? medInput).trim();
    if (!text || isMedThinking) return;
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
      timestamp: nowTime(),
    };
    const history = [...medMessages.slice(-6), userMsg];
    setMedMessages((prev) => [...prev, userMsg]);
    if (!preset) setMedInput('');
    setIsMedThinking(true);
    try {
      const convo = history.map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`).join('\n');
      const reply = await callAI(`${knowledgeBaseMedical}\n\nConversation:\n${convo}\nAssistant:`);
      setMedMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'assistant', text: reply, timestamp: nowTime() },
      ]);
    } catch (e: any) {
      setToast({ msg: e.message || 'AI error', type: 'error' });
      setMedMessages((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, role: 'assistant', text: `⚠️ ${e.message}`, timestamp: nowTime() },
      ]);
    } finally {
      setIsMedThinking(false);
    }
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setToast({ msg: isAr ? 'تم النسخ' : 'Copied to clipboard', type: 'success' });
    } catch {
      setToast({ msg: isAr ? 'تعذر النسخ' : 'Copy failed', type: 'error' });
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTicket.title.trim()) {
      setToast({ msg: isAr ? 'أدخل عنوان البلاغ' : 'Enter a ticket title', type: 'info' });
      return;
    }
    setSavingTicket(true);
    try {
      await addDoc(collection(db, 'supportTickets'), {
        title: newTicket.title.trim(),
        location: newTicket.location.trim() || (isAr ? 'غير محدد' : 'Unspecified'),
        category: newTicket.category,
        priority: newTicket.priority,
        description: newTicket.description.trim(),
        status: 'open' as TicketStatus,
        departmentId: selectedDepartmentId || null,
        createdBy: currentUserId,
        createdByName: currentUserName,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
      setNewTicket({
        title: '',
        location: '',
        category: 'device',
        priority: 'medium',
        description: '',
      });
      setShowNewTicketForm(false);
      setToast({ msg: isAr ? 'تم تسجيل بلاغ الدعم بنجاح' : 'Support ticket created', type: 'success' });
    } catch (err: any) {
      setToast({ msg: err.message || (isAr ? 'تعذر حفظ البلاغ' : 'Failed to create ticket'), type: 'error' });
    } finally {
      setSavingTicket(false);
    }
  };

  const handleUpdateTicketStatus = async (ticketId: string, nextStatus: TicketStatus) => {
    try {
      await updateDoc(doc(db, 'supportTickets', ticketId), {
        status: nextStatus,
        updatedAt: Timestamp.now(),
      });
      setToast({ msg: isAr ? 'تم تحديث حالة البلاغ' : 'Ticket status updated', type: 'success' });
    } catch (err: any) {
      setToast({ msg: err.message || (isAr ? 'تعذر تحديث البلاغ' : 'Failed to update ticket'), type: 'error' });
    }
  };

  const handleDeleteTicket = async (ticketId: string) => {
    try {
      await deleteDoc(doc(db, 'supportTickets', ticketId));
      setToast({ msg: isAr ? 'تم حذف البلاغ' : 'Ticket deleted', type: 'info' });
    } catch (err: any) {
      setToast({ msg: err.message || (isAr ? 'تعذر حذف البلاغ' : 'Failed to delete ticket'), type: 'error' });
    }
  };

  const handleGenerateSbar = async () => {
    if (!sbarInput.trim() || isGeneratingSbar) return;
    setIsGeneratingSbar(true);
    try {
      const prompt = isAr
        ? `حوّل الملاحظة التالية إلى تقرير تسليم طبي احترافي بصيغة SBAR (Situation, Background, Assessment, Recommendation) باللغة العربية الواضحة:\n"${sbarInput}"`
        : `Convert this informal note into a crisp professional SBAR handover report (Situation, Background, Assessment, Recommendation):\n"${sbarInput}"`;
      const result = await callAI(prompt);
      setSbarResult(result);
    } catch (e: any) {
      setToast({ msg: e.message || 'SBAR error', type: 'error' });
    } finally {
      setIsGeneratingSbar(false);
    }
  };

  const handleSaveSbar = async () => {
    if (!currentUserId || !sbarResult.trim()) return;
    setSavingSbar(true);
    try {
      await addDoc(collection(db, 'shiftLogs'), {
        userId: currentUserId,
        userName: currentUserName,
        location: 'Handover (SBAR)',
        content: sbarResult,
        category: 'general',
        isImportant: false,
        type: 'handover',
        departmentId: selectedDepartmentId || null,
        createdAt: Timestamp.now(),
      });
      setToast({ msg: isAr ? 'تم حفظ تقرير SBAR في سجل التسليمات' : 'SBAR saved to handover log', type: 'success' });
    } catch {
      setToast({ msg: isAr ? 'تعذر حفظ التقرير' : 'Error saving log', type: 'error' });
    } finally {
      setSavingSbar(false);
    }
  };

  const ticketStats = useMemo(() => {
    const open = tickets.filter((tk) => tk.status === 'open').length;
    const inProgress = tickets.filter((tk) => tk.status === 'in_progress').length;
    const resolved = tickets.filter((tk) => tk.status === 'resolved').length;
    const critical = tickets.filter((tk) => tk.priority === 'critical' && tk.status !== 'resolved').length;
    return { open, inProgress, resolved, critical };
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    const q = ticketSearch.trim().toLowerCase();
    return tickets.filter((tk) => {
      if (ticketStatusFilter !== 'all' && tk.status !== ticketStatusFilter) return false;
      if (q) {
        const hay = `${tk.title} ${tk.location} ${tk.description} ${tk.createdByName} ${tk.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tickets, ticketSearch, ticketStatusFilter]);

  const techChips = isAr
    ? ['سخونة أنبوبة CT', 'خطأ اتصال CT 503', 'ملف الرنين غير ظاهر', 'PACS لا يرسل الصور', 'لوحة DR غير جاهزة']
    : ['CT Tube Overheat', 'CT Error 503', 'MRI Coil Not Detected', 'PACS Not Sending', 'DR Panel Not Ready'];

  const medChips = isAr
    ? ['بروتوكول CT Liver Triphasic', 'بروتوكول MRI Brain', 'حدود وظائف الكلى eGFR', 'تشخيص تفريقي Ring Enhancing Lesion']
    : ['CT Liver Triphasic', 'MRI Brain Protocol', 'eGFR Contrast Limits', 'Ring Enhancing Lesion'];

  const categoryMeta: Record<TicketCategory, { ar: string; en: string; icon: string }> = {
    device: { ar: 'جهاز طبي', en: 'Device', icon: 'fa-x-ray' },
    pacs: { ar: 'PACS / RIS', en: 'PACS / RIS', icon: 'fa-database' },
    network: { ar: 'شبكة', en: 'Network', icon: 'fa-network-wired' },
    printer: { ar: 'طابعة', en: 'Printer', icon: 'fa-print' },
    software: { ar: 'برمجيات', en: 'Software', icon: 'fa-laptop-code' },
  };

  const priorityMeta: Record<TicketPriority, { ar: string; en: string; cls: string }> = {
    low: { ar: 'منخفضة', en: 'Low', cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' },
    medium: { ar: 'متوسطة', en: 'Medium', cls: 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300' },
    high: { ar: 'عالية', en: 'High', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300' },
    critical: { ar: 'حرجة', en: 'Critical', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300' },
  };

  const statusMeta: Record<TicketStatus, { ar: string; en: string; cls: string }> = {
    open: { ar: 'مفتوح', en: 'Open', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300' },
    in_progress: { ar: 'قيد المعالجة', en: 'In Progress', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300' },
    resolved: { ar: 'تم الحل', en: 'Resolved', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' },
  };

  const cardBg = isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200';
  const inputCls = isDark
    ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder-slate-500'
    : 'bg-slate-50 border-slate-200 text-slate-800 placeholder-slate-400';

  return (
    <div className={`min-h-screen pb-20 font-sans ${isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'}`} dir={dir}>
      {toast && <Toast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />}

      {/* Header */}
      <div className="bg-gradient-to-l from-cyan-700 via-cyan-600 to-teal-600 text-white p-6 md:p-8 mb-6 shadow-lg">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-white/15 rounded-2xl flex items-center justify-center backdrop-blur-sm border border-white/25 shrink-0">
              <i className="fas fa-microchip text-2xl"></i>
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-black mb-0.5">{t('tech.title')}</h1>
              <p className="text-cyan-100 text-sm font-medium">
                {isAr ? 'دعم الأعطال، بلاغات الصيانة، المساعد الطبي، وتسليم SBAR' : 'Troubleshooting, IT Tickets, Medical Copilot & SBAR'}
              </p>
            </div>
          </div>
          {ticketStats.open + ticketStats.inProgress > 0 && (
            <button
              onClick={() => setActiveTab('tickets')}
              className="self-start sm:self-center px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-bold flex items-center gap-2 transition cursor-pointer"
            >
              <i className="fas fa-ticket-alt"></i>
              <span>
                {isAr
                  ? `${ticketStats.open + ticketStats.inProgress} بلاغ نشط`
                  : `${ticketStats.open + ticketStats.inProgress} Active Tickets`}
              </span>
            </button>
          )}
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4">
        {/* Tabs */}
        <div className={`flex gap-2 mb-6 border-b overflow-x-auto no-scrollbar ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
          {[
            { key: 'chat' as TabKey, icon: 'fa-robot', label: isAr ? 'الدعم الفني' : 'Tech Chat', activeCls: 'border-cyan-500 text-cyan-600 dark:text-cyan-400' },
            { key: 'medical' as TabKey, icon: 'fa-user-md', label: isAr ? 'المساعد الطبي' : 'Medical Copilot', activeCls: 'border-rose-500 text-rose-600 dark:text-rose-400' },
            { key: 'tickets' as TabKey, icon: 'fa-tools', label: isAr ? `بلاغات الصيانة (${ticketStats.open + ticketStats.inProgress})` : `IT Tickets (${ticketStats.open + ticketStats.inProgress})`, activeCls: 'border-amber-500 text-amber-600 dark:text-amber-400' },
            { key: 'sbar' as TabKey, icon: 'fa-file-medical-alt', label: isAr ? 'تسليم SBAR' : 'SBAR Handover', activeCls: 'border-violet-500 text-violet-600 dark:text-violet-400' },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`pb-3 px-4 text-sm font-bold transition-all border-b-4 whitespace-nowrap flex items-center gap-2 cursor-pointer ${
                activeTab === tab.key
                  ? tab.activeCls
                  : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
            >
              <i className={`fas ${tab.icon}`}></i>
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* === TECH CHAT === */}
        {activeTab === 'chat' && (
          <div className={`rounded-3xl shadow-xl overflow-hidden border flex flex-col h-[68vh] ${cardBg}`}>
            <div className={`px-5 py-3 border-b flex items-center justify-between ${isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-100 bg-white'}`}>
              <div className="flex items-center gap-2 text-xs font-bold text-cyan-600 dark:text-cyan-400">
                <i className="fas fa-wrench"></i>
                <span>{isAr ? 'محادثة متصلة لتشخيص أعطال الأشعة' : 'Multi-turn Equipment Diagnostics'}</span>
              </div>
              <button
                onClick={() =>
                  setTechMessages([
                    {
                      id: `tech-reset-${Date.now()}`,
                      role: 'assistant',
                      text: isAr ? 'تم مسح المحادثة. كيف أساعدك؟' : 'Chat cleared. How can I help?',
                      timestamp: nowTime(),
                    },
                  ])
                }
                className="text-xs font-bold text-slate-400 hover:text-rose-500 transition flex items-center gap-1 cursor-pointer"
              >
                <i className="fas fa-trash-alt"></i>
                <span>{isAr ? 'مسح' : 'Clear'}</span>
              </button>
            </div>

            <div className={`flex-1 p-5 overflow-y-auto space-y-4 custom-scrollbar ${isDark ? 'bg-slate-950/60' : 'bg-slate-50'}`}>
              {techMessages.map((msg) => (
                <div key={msg.id} className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
                  <div
                    className={`w-9 h-9 rounded-full flex-shrink-0 flex items-center justify-center text-white text-xs shadow-sm ${
                      msg.role === 'user' ? 'bg-slate-500' : 'bg-cyan-600'
                    }`}
                  >
                    <i className={`fas ${msg.role === 'user' ? 'fa-user' : 'fa-wrench'}`}></i>
                  </div>
                  <div
                    className={`group max-w-[82%] p-4 rounded-2xl border text-sm shadow-sm ${
                      msg.role === 'user'
                        ? isDark
                          ? 'bg-cyan-950/60 border-cyan-800 text-cyan-100 rounded-tr-none'
                          : 'bg-cyan-50 border-cyan-200 text-cyan-950 rounded-tr-none'
                        : isDark
                        ? 'bg-slate-900 border-slate-800 text-slate-200 rounded-tl-none'
                        : 'bg-white border-slate-200 text-slate-800 rounded-tl-none'
                    }`}
                  >
                    <div className="whitespace-pre-wrap leading-relaxed">{msg.text}</div>
                    <div className="mt-2 flex items-center justify-between gap-3 text-[10px] text-slate-400">
                      <span>{msg.timestamp}</span>
                      {msg.role === 'assistant' && (
                        <button
                          onClick={() => handleCopy(msg.text)}
                          className="hover:text-cyan-500 transition flex items-center gap-1 cursor-pointer"
                        >
                          <i className="fas fa-copy"></i>
                          <span>{isAr ? 'نسخ' : 'Copy'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              {isTechThinking && (
                <div className="flex gap-3">
                  <div className="w-9 h-9 rounded-full bg-cyan-600 flex items-center justify-center text-white text-xs animate-pulse">
                    <i className="fas fa-wrench"></i>
                  </div>
                  <div className={`px-4 py-3 rounded-2xl rounded-tl-none border text-xs italic ${cardBg} text-slate-400`}>
                    <i className="fas fa-spinner fa-spin mr-2 ml-2"></i>
                    {isAr ? 'جاري التحليل...' : 'Analyzing issue...'}
                  </div>
                </div>
              )}
              <div ref={techEndRef} />
            </div>

            <div className={`p-4 border-t ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-100'}`}>
              <div className="flex gap-2 mb-3 overflow-x-auto no-scrollbar">
                {techChips.map((chip) => (
                  <button
                    key={chip}
                    onClick={() => handleTechAsk(chip)}
                    disabled={isTechThinking}
                    className={`text-xs px-3 py-1.5 rounded-xl border whitespace-nowrap transition cursor-pointer ${
                      isDark
                        ? 'bg-slate-800 border-slate-700 text-slate-300 hover:border-cyan-500 hover:text-cyan-300'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-cyan-50 hover:border-cyan-300 hover:text-cyan-700'
                    }`}
                  >
                    {chip}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  className={`flex-1 border rounded-2xl py-3 px-4 text-sm outline-none focus:ring-2 focus:ring-cyan-500/40 font-medium ${inputCls}`}
                  placeholder={isAr ? 'اكتب رمز الخطأ أو وصف العطل...' : t('tech.ask')}
                  value={techInput}
                  onChange={(e) => setTechInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleTechAsk()}
                />
                <button
                  onClick={() => handleTechAsk()}
                  disabled={isTechThinking || !techInput.trim()}
                  className="w-11 h-11 rounded-2xl bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white flex items-center justify-center shadow-md transition cursor-pointer shrink-0"
                >
                  <i className={`fas ${isTechThinking ? 'fa-spinner fa-spin' : 'fa-paper-plane'}`}></i>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* === MEDICAL COPILOT === */}
        {activeTab === 'medical' && (
          <div className={`rounded-3xl shadow-xl overflow-hidden border flex flex-col h-[68vh] ${cardBg}`}>
            <div className={`px-5 py-3 border-b flex items-center justify-between ${isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-100 bg-white'}`}>
              <div className="flex items-center gap-2 text-xs font-bold text-rose-600 dark:text-rose-400">
                <i className="fas fa-heartbeat"></i>
                <span>{isAr ? 'مساعد بروتوكولات الأشعة (للأطباء والأخصائيين)' : 'Protocols, Contrast Safety & Differentials'}</span>
              </div>
              <button
                onClick={() =>
                  setMedMessages([
                    {
                      id: `med-reset-${Date.now()}`,
                      role: 'assistant',
                      text: isAr ? 'تم مسح المحادثة الطبية.' : 'Medical chat cleared.',
                      timestamp: nowTime(),
                    },
                  ])
                }
                className="text-xs font-bold text-slate-400 hover:text-rose-500 transition flex items-center gap-1 cursor-pointer"
              >
                <i className="fas fa-trash-alt"></i>
                <span>{isAr ? 'مسح' : 'Clear'}</span>
              </button>
            </div>

            <div className={`flex-1 p-5 overflow-y-auto space-y-4 custom-scrollbar ${isDark ? 'bg-slate-950/60' : 'bg-slate-50'}`}>
              {medMessages.map((msg) => (
                <div key={msg.id} className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
                  <div
                    className={`w-9 h-9 rounded-full flex-shrink-0 flex items-center justify-center text-white text-xs shadow-sm ${
                      msg.role === 'user' ? 'bg-slate-500' : 'bg-rose-600'
                    }`}
                  >
                    <i className={`fas ${msg.role === 'user' ? 'fa-user' : 'fa-user-md'}`}></i>
                  </div>
                  <div
                    className={`max-w-[82%] p-4 rounded-2xl border text-sm shadow-sm ${
                      msg.role === 'user'
                        ? isDark
                          ? 'bg-rose-950/50 border-rose-800 text-rose-100 rounded-tr-none'
                          : 'bg-rose-50 border-rose-200 text-rose-950 rounded-tr-none'
                        : isDark
                        ? 'bg-slate-900 border-slate-800 text-slate-200 rounded-tl-none'
                        : 'bg-white border-slate-200 text-slate-800 rounded-tl-none'
                    }`}
                  >
                    <div className="whitespace-pre-wrap leading-relaxed">{msg.text}</div>
                    <div className="mt-2 flex items-center justify-between gap-3 text-[10px] text-slate-400">
                      <span>{msg.timestamp}</span>
                      {msg.role === 'assistant' && (
                        <button
                          onClick={() => handleCopy(msg.text)}
                          className="hover:text-rose-500 transition flex items-center gap-1 cursor-pointer"
                        >
                          <i className="fas fa-copy"></i>
                          <span>{isAr ? 'نسخ' : 'Copy'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              {isMedThinking && (
                <div className="flex gap-3">
                  <div className="w-9 h-9 rounded-full bg-rose-600 flex items-center justify-center text-white text-xs animate-pulse">
                    <i className="fas fa-heartbeat"></i>
                  </div>
                  <div className={`px-4 py-3 rounded-2xl rounded-tl-none border text-xs italic ${cardBg} text-slate-400`}>
                    <i className="fas fa-spinner fa-spin mr-2 ml-2"></i>
                    {isAr ? 'جاري مراجعة المراجع الطبية...' : 'Consulting clinical guidelines...'}
                  </div>
                </div>
              )}
              <div ref={medEndRef} />
            </div>

            <div className={`p-4 border-t ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-100'}`}>
              <div className="flex gap-2 mb-3 overflow-x-auto no-scrollbar">
                {medChips.map((chip) => (
                  <button
                    key={chip}
                    onClick={() => handleMedAsk(chip)}
                    disabled={isMedThinking}
                    className={`text-xs px-3 py-1.5 rounded-xl border whitespace-nowrap transition cursor-pointer ${
                      isDark
                        ? 'bg-slate-800 border-slate-700 text-slate-300 hover:border-rose-500 hover:text-rose-300'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700'
                    }`}
                  >
                    {chip}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  className={`flex-1 border rounded-2xl py-3 px-4 text-sm outline-none focus:ring-2 focus:ring-rose-500/40 font-medium ${inputCls}`}
                  placeholder={isAr ? 'مثال: بروتوكول CT Pancreas أو حدود الصبغة...' : 'e.g. Protocol for Pancreatic CT or eGFR limits...'}
                  value={medInput}
                  onChange={(e) => setMedInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleMedAsk()}
                />
                <button
                  onClick={() => handleMedAsk()}
                  disabled={isMedThinking || !medInput.trim()}
                  className="w-11 h-11 rounded-2xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white flex items-center justify-center shadow-md transition cursor-pointer shrink-0"
                >
                  <i className={`fas ${isMedThinking ? 'fa-spinner fa-spin' : 'fa-paper-plane'}`}></i>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* === MAINTENANCE & IT TICKETS === */}
        {activeTab === 'tickets' && (
          <div className="space-y-5">
            {/* KPI Strip */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { label: isAr ? 'بلاغات مفتوحة' : 'Open', value: ticketStats.open, icon: 'fa-exclamation-circle', color: 'text-rose-500' },
                { label: isAr ? 'قيد المعالجة' : 'In Progress', value: ticketStats.inProgress, icon: 'fa-cog', color: 'text-amber-500' },
                { label: isAr ? 'تم الحل' : 'Resolved', value: ticketStats.resolved, icon: 'fa-check-circle', color: 'text-emerald-500' },
                { label: isAr ? 'بلاغات حرجة' : 'Critical Open', value: ticketStats.critical, icon: 'fa-bolt', color: 'text-red-500' },
              ].map((stat) => (
                <div key={stat.label} className={`p-4 rounded-2xl border shadow-sm flex items-center justify-between ${cardBg}`}>
                  <div>
                    <div className="text-xs font-bold text-slate-500 dark:text-slate-400">{stat.label}</div>
                    <div className="text-2xl font-black mt-1">{stat.value}</div>
                  </div>
                  <i className={`fas ${stat.icon} text-2xl ${stat.color} opacity-80`}></i>
                </div>
              ))}
            </div>

            {/* Action & Filter Bar */}
            <div className={`p-4 rounded-2xl border shadow-sm space-y-3 ${cardBg}`}>
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <i className={`fas fa-search absolute top-1/2 -translate-y-1/2 text-slate-400 text-xs ${isAr ? 'right-3.5' : 'left-3.5'}`}></i>
                  <input
                    value={ticketSearch}
                    onChange={(e) => setTicketSearch(e.target.value)}
                    placeholder={isAr ? 'ابحث بالعطل أو الغرفة أو اسم المبلّغ...' : 'Search by issue, room, or reporter...'}
                    className={`w-full border rounded-xl py-2.5 text-xs font-bold outline-none focus:ring-2 focus:ring-amber-500/40 ${isAr ? 'pr-9 pl-3' : 'pl-9 pr-3'} ${inputCls}`}
                  />
                </div>
                <button
                  onClick={() => setShowNewTicketForm((prev) => !prev)}
                  className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black flex items-center justify-center gap-2 shadow-sm transition cursor-pointer shrink-0"
                >
                  <i className={`fas ${showNewTicketForm ? 'fa-times' : 'fa-plus'}`}></i>
                  <span>{showNewTicketForm ? (isAr ? 'إلغاء' : 'Cancel') : (isAr ? 'بلاغ صيانة جديد' : 'New Ticket')}</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(['all', 'open', 'in_progress', 'resolved'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setTicketStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      ticketStatusFilter === st
                        ? 'bg-amber-500 text-white border-amber-500'
                        : isDark
                        ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {st === 'all'
                      ? isAr ? `الكل (${tickets.length})` : `All (${tickets.length})`
                      : isAr
                      ? statusMeta[st].ar
                      : statusMeta[st].en}
                  </button>
                ))}
              </div>
            </div>

            {/* New Ticket Form */}
            {showNewTicketForm && (
              <form onSubmit={handleCreateTicket} className={`p-5 rounded-2xl border shadow-md space-y-4 ${cardBg}`}>
                <h3 className="text-sm font-black flex items-center gap-2">
                  <i className="fas fa-plus-circle text-amber-500"></i>
                  <span>{isAr ? 'تسجيل بلاغ عطل أو صيانة جديد' : 'Report Maintenance / IT Issue'}</span>
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">{isAr ? 'عنوان العطل / الجهاز *' : 'Issue / Equipment Title *'}</label>
                    <input
                      required
                      value={newTicket.title}
                      onChange={(e) => setNewTicket((p) => ({ ...p, title: e.target.value }))}
                      placeholder={isAr ? 'مثال: توقف طابعة أفلام CT' : 'e.g. CT film printer offline'}
                      className={`w-full border rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-amber-500/40 ${inputCls}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">{isAr ? 'الموقع / الغرفة' : 'Location / Room'}</label>
                    <input
                      value={newTicket.location}
                      onChange={(e) => setNewTicket((p) => ({ ...p, location: e.target.value }))}
                      placeholder={isAr ? 'مثال: غرفة CT 2' : 'e.g. CT Room 2'}
                      className={`w-full border rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-amber-500/40 ${inputCls}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">{isAr ? 'التصنيف' : 'Category'}</label>
                    <select
                      value={newTicket.category}
                      onChange={(e) => setNewTicket((p) => ({ ...p, category: e.target.value as TicketCategory }))}
                      className={`w-full border rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-amber-500/40 ${inputCls}`}
                    >
                      {(Object.keys(categoryMeta) as TicketCategory[]).map((cat) => (
                        <option key={cat} value={cat}>
                          {isAr ? categoryMeta[cat].ar : categoryMeta[cat].en}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">{isAr ? 'الأولوية' : 'Priority'}</label>
                    <select
                      value={newTicket.priority}
                      onChange={(e) => setNewTicket((p) => ({ ...p, priority: e.target.value as TicketPriority }))}
                      className={`w-full border rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-amber-500/40 ${inputCls}`}
                    >
                      {(Object.keys(priorityMeta) as TicketPriority[]).map((pr) => (
                        <option key={pr} value={pr}>
                          {isAr ? priorityMeta[pr].ar : priorityMeta[pr].en}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">{isAr ? 'وصف المشكلة' : 'Description'}</label>
                  <textarea
                    rows={3}
                    value={newTicket.description}
                    onChange={(e) => setNewTicket((p) => ({ ...p, description: e.target.value }))}
                    placeholder={isAr ? 'اكتب تفاصيل العطل أو رمز الخطأ إن وجد...' : 'Add error codes or troubleshooting already attempted...'}
                    className={`w-full border rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-amber-500/40 ${inputCls}`}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewTicketForm(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={savingTicket}
                    className="px-5 py-2 rounded-xl text-xs font-black bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white flex items-center gap-2 cursor-pointer"
                  >
                    <i className={`fas ${savingTicket ? 'fa-spinner fa-spin' : 'fa-save'}`}></i>
                    <span>{isAr ? 'إرسال البلاغ' : 'Submit Ticket'}</span>
                  </button>
                </div>
              </form>
            )}

            {/* Tickets List */}
            {loadingTickets ? (
              <div className={`p-10 rounded-2xl border text-center text-sm text-slate-400 ${cardBg}`}>
                <i className="fas fa-spinner fa-spin mr-2 ml-2"></i>
                {isAr ? 'جاري تحميل البلاغات...' : 'Loading tickets...'}
              </div>
            ) : filteredTickets.length === 0 ? (
              <div className={`p-12 rounded-2xl border text-center ${cardBg}`}>
                <i className="fas fa-clipboard-check text-4xl text-slate-300 dark:text-slate-700 mb-3"></i>
                <p className="text-sm font-bold text-slate-500">
                  {isAr ? 'لا توجد بلاغات مطابقة حالياً' : 'No matching support tickets found'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredTickets.map((tk) => {
                  const cat = categoryMeta[tk.category] || categoryMeta.device;
                  const prio = priorityMeta[tk.priority] || priorityMeta.medium;
                  const st = statusMeta[tk.status] || statusMeta.open;
                  const createdStr = tk.createdAt?.toDate
                    ? tk.createdAt.toDate().toLocaleString(isAr ? 'ar-SA' : 'en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '';
                  return (
                    <div key={tk.id} className={`p-4 rounded-2xl border shadow-sm flex flex-col justify-between gap-3 ${cardBg}`}>
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 text-xs">
                              <i className={`fas ${cat.icon}`}></i>
                            </span>
                            <h4 className="font-black text-sm truncate">{tk.title}</h4>
                          </div>
                          <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold shrink-0 ${prio.cls}`}>
                            {isAr ? prio.ar : prio.en}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className={`px-2 py-0.5 rounded-lg font-bold ${st.cls}`}>{isAr ? st.ar : st.en}</span>
                          <span><i className="fas fa-map-marker-alt ml-1 mr-1"></i>{tk.location}</span>
                          <span><i className="fas fa-user ml-1 mr-1"></i>{tk.createdByName}</span>
                          {createdStr && <span><i className="fas fa-clock ml-1 mr-1"></i>{createdStr}</span>}
                        </div>
                        {tk.description && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                            {tk.description}
                          </p>
                        )}
                      </div>

                      <div className={`pt-3 border-t flex flex-wrap items-center justify-between gap-2 ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                        <div className="flex flex-wrap gap-1.5">
                          {tk.status === 'open' && (
                            <button
                              onClick={() => handleUpdateTicketStatus(tk.id, 'in_progress')}
                              className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold cursor-pointer"
                            >
                              {isAr ? 'بدء المعالجة' : 'Start Work'}
                            </button>
                          )}
                          {tk.status !== 'resolved' && (
                            <button
                              onClick={() => handleUpdateTicketStatus(tk.id, 'resolved')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              {isAr ? 'تم الحل' : 'Resolve'}
                            </button>
                          )}
                          {tk.status === 'resolved' && (
                            <button
                              onClick={() => handleUpdateTicketStatus(tk.id, 'open')}
                              className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                            >
                              {isAr ? 'إعادة فتح' : 'Reopen'}
                            </button>
                          )}
                        </div>
                        {(isPrivileged || tk.createdBy === currentUserId) && (
                          <button
                            onClick={() => handleDeleteTicket(tk.id)}
                            className="text-slate-400 hover:text-rose-500 text-xs p-1 cursor-pointer"
                            title={isAr ? 'حذف' : 'Delete'}
                          >
                            <i className="fas fa-trash"></i>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* === SBAR HANDOVER === */}
        {activeTab === 'sbar' && (
          <div className={`rounded-3xl p-6 shadow-xl border space-y-5 ${cardBg}`}>
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-violet-100 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                <i className="fas fa-file-medical-alt text-lg"></i>
              </div>
              <div>
                <h3 className="font-black text-lg">{t('sbar.title')}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('sbar.desc')}</p>
              </div>
            </div>

            <div className="space-y-4">
              <VoiceInput
                isTextArea
                placeholder={
                  isAr
                    ? 'مثال: مريض في غرفة 4 لديه حساسية من الصبغة، تم إبلاغ الطبيب وننتظر أوامر جديدة...'
                    : 'e.g. Patient in room 4 has contrast allergy, doctor notified, waiting for new orders...'
                }
                value={sbarInput}
                onChange={setSbarInput}
                onTranscript={setSbarInput}
              />
              <button
                onClick={handleGenerateSbar}
                disabled={isGeneratingSbar || !sbarInput.trim()}
                className="w-full bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white py-3 rounded-xl font-black transition flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <i className={`fas ${isGeneratingSbar ? 'fa-spinner fa-spin' : 'fa-magic'}`}></i>
                <span>{t('sbar.gen')}</span>
              </button>
            </div>

            {sbarResult && (
              <div className={`p-4 rounded-2xl border space-y-3 ${isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black text-violet-600 dark:text-violet-400 uppercase">
                    {isAr ? 'التقرير المُنسّق (قابل للتعديل)' : 'Formatted SBAR Report (Editable)'}
                  </h4>
                  <button
                    onClick={() => handleCopy(sbarResult)}
                    className="text-xs font-bold text-slate-500 hover:text-violet-600 flex items-center gap-1 cursor-pointer"
                  >
                    <i className="fas fa-copy"></i>
                    <span>{isAr ? 'نسخ' : 'Copy'}</span>
                  </button>
                </div>
                <textarea
                  className={`w-full bg-transparent text-sm h-44 outline-none resize-y font-medium leading-relaxed ${isDark ? 'text-slate-100' : 'text-slate-800'}`}
                  value={sbarResult}
                  onChange={(e) => setSbarResult(e.target.value)}
                />
                <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    onClick={openEmailModal}
                    className="bg-sky-600 hover:bg-sky-700 text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer"
                  >
                    <i className="fas fa-envelope"></i>
                    <span>{isAr ? 'إرسال بالإيميل' : 'Send by Email'}</span>
                  </button>
                  <button
                    onClick={handleSaveSbar}
                    disabled={savingSbar}
                    className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer"
                  >
                    <i className={`fas ${savingSbar ? 'fa-spinner fa-spin' : 'fa-save'}`}></i>
                    <span>{isAr ? 'حفظ في سجل التسليمات' : 'Save to Log'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Email Recipients Modal for SBAR */}
      <EmailRecipientsModal
        isOpen={emailModalOpen}
        onClose={() => setEmailModalOpen(false)}
        users={deptUsers}
        selectedEmails={selectedEmails}
        onChangeSelectedEmails={setSelectedEmails}
        isAr={isAr}
        loadingUsers={loadingDeptUsers}
        titleAr="إرسال تقرير SBAR بالإيميل"
        titleEn="Send SBAR Report by Email"
        confirmLabelAr="إرسال التقرير الآن"
        confirmLabelEn="Send Report Now"
        onConfirm={handleConfirmSendSbarEmail}
        confirmLoading={sendingEmail}
      />
    </div>
  );
};

export default TechSupportPage;
