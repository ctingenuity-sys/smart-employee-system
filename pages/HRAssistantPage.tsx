import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import Toast from '../components/Toast';

type HRTab = 'chat' | 'policies' | 'calculators';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

interface PolicyItem {
  id: string;
  category: 'leave' | 'attendance' | 'pay' | 'conduct';
  icon: string;
  color: string;
  titleAr: string;
  titleEn: string;
  summaryAr: string;
  summaryEn: string;
  detailsAr: string[];
  detailsEn: string[];
}

const POLICIES: PolicyItem[] = [
  {
    id: 'annual-leave',
    category: 'leave',
    icon: 'fa-umbrella-beach',
    color: 'text-emerald-500 bg-emerald-100 dark:bg-emerald-950/60',
    titleAr: 'الإجازة السنوية',
    titleEn: 'Annual Leave',
    summaryAr: '30 يوماً مدفوعة الأجر سنوياً وفق سياسة المستشفى ونظام العمل.',
    summaryEn: '30 paid days per year per hospital policy and Saudi Labor Law.',
    detailsAr: [
      'يُفضّل تقديم الطلب قبل موعد الإجازة بأسبوعين على الأقل.',
      'تُعتمد الإجازة حسب جدول المناوبات وتغطية القسم.',
      'لا يجوز التنازل عنها أو استبدالها نقداً إلا عند انتهاء الخدمة.',
    ],
    detailsEn: [
      'Request at least 2 weeks in advance.',
      'Approval depends on shift coverage balance.',
      'Unused balance is compensated upon end of service.',
    ],
  },
  {
    id: 'sick-leave',
    category: 'leave',
    icon: 'fa-notes-medical',
    color: 'text-rose-500 bg-rose-100 dark:bg-rose-950/60',
    titleAr: 'الإجازة المرضية (المادة 117)',
    titleEn: 'Sick Leave (Art. 117)',
    summaryAr: 'تصل إلى 120 يوماً في السنة بنظام الشرائح المتدرجة.',
    summaryEn: 'Up to 120 days per year on a tiered pay schedule.',
    detailsAr: [
      'أول 30 يوماً: بأجر كامل (100%).',
      'الـ 60 يوماً التالية: بثلاثة أرباع الأجر (75%).',
      'الـ 30 يوماً الأخيرة: بدون أجر (0%).',
      'يلزم تقديم تقرير طبي معتمد خلال 48 ساعة.',
    ],
    detailsEn: [
      'First 30 days: 100% full pay.',
      'Next 60 days: 75% pay.',
      'Final 30 days: Unpaid (0%).',
      'Authorized medical report required within 48 hours.',
    ],
  },
  {
    id: 'special-leaves',
    category: 'leave',
    icon: 'fa-heart',
    color: 'text-pink-500 bg-pink-100 dark:bg-pink-950/60',
    titleAr: 'الإجازات الخاصة (زواج / وفاة / مولود)',
    titleEn: 'Special Leaves (Marriage / Bereavement / Paternity)',
    summaryAr: 'إجازات مدفوعة الأجر للمناسبات العائلية والطارئة.',
    summaryEn: 'Paid leave entitlements for family milestones and emergencies.',
    detailsAr: [
      'الزواج: 5 أيام مدفوعة الأجر.',
      'وفاة الزوج أو أحد الأصول أو الفروع: 5 أيام مدفوعة الأجر.',
      'ولادة مولود: 3 أيام مدفوعة الأجر.',
      'أداء الامتحانات الدراسية للمنتسبين وفق موافقة مسبقة.',
    ],
    detailsEn: [
      'Marriage: 5 paid days.',
      'Bereavement (spouse, parents, children): 5 paid days.',
      'Paternity (newborn): 3 paid days.',
      'Exam leave with prior academic approval.',
    ],
  },
  {
    id: 'overtime',
    category: 'pay',
    icon: 'fa-business-time',
    color: 'text-amber-500 bg-amber-100 dark:bg-amber-950/60',
    titleAr: 'ساعات العمل الإضافي',
    titleEn: 'Overtime Policy',
    summaryAr: 'يُحسب الأجر الإضافي بمعدل 1.5× من أجر الساعة الأساسي.',
    summaryEn: 'Calculated at 1.5× the basic hourly rate.',
    detailsAr: [
      'يشترط الحصول على موافقة مسبقة من المشرف قبل التكليف.',
      'أيام الأعياد والإجازات الرسمية تُحتسب كعمل إضافي.',
      'أجر الساعة = الراتب الأساسي ÷ ساعات العمل الشهرية (افتراضياً 240).',
    ],
    detailsEn: [
      'Requires prior written supervisor approval.',
      'Official holidays count as overtime hours.',
      'Hourly rate = basic salary ÷ monthly hours (default 240).',
    ],
  },
  {
    id: 'shift-swap',
    category: 'attendance',
    icon: 'fa-exchange-alt',
    color: 'text-indigo-500 bg-indigo-100 dark:bg-indigo-950/60',
    titleAr: 'تبديل المناوبات (الشفتات)',
    titleEn: 'Shift Swap Policy',
    summaryAr: 'مسموح مرتين شهرياً بموافقة الطرفين والمشرف.',
    summaryEn: 'Up to twice per month with mutual and supervisor approval.',
    detailsAr: [
      'يجب رفع الطلب عبر النظام قبل بدء المناوبة بوقت كافٍ.',
      'يشترط تطابق الفئة الوظيفية أو صلاحية التغطية لنفس الوحدة.',
      'لا يُعتبر التبديل نافذاً قبل اعتماد المشرف.',
    ],
    detailsEn: [
      'Submit request through the app ahead of the shift.',
      'Both staff must be qualified for the assigned unit.',
      'Swap is not valid until supervisor approves.',
    ],
  },
  {
    id: 'late-attendance',
    category: 'attendance',
    icon: 'fa-user-clock',
    color: 'text-orange-500 bg-orange-100 dark:bg-orange-950/60',
    titleAr: 'التأخير والحضور والانصراف',
    titleEn: 'Late Attendance & Grace Period',
    summaryAr: 'فترة سماح 15 دقيقة بحد أقصى 3 مرات شهرياً.',
    summaryEn: '15-minute grace period, max 3 times per month.',
    detailsAr: [
      'التأخير 1–15 دقيقة: ضمن السماح (حتى 3 مرات في الشهر).',
      'التأخير أكثر من 15 دقيقة: يُخصم من الراتب أو رصيد الساعات.',
      'يجب تسجيل البصمة عند الحضور والانصراف عبر التطبيق أو الجهاز.',
    ],
    detailsEn: [
      '1–15 mins late: grace period (up to 3 times/month).',
      '15+ mins late: deducted from pay or overtime balance.',
      'Check-in/out must be recorded via app or terminal.',
    ],
  },
  {
    id: 'working-hours',
    category: 'attendance',
    icon: 'fa-clock',
    color: 'text-sky-500 bg-sky-100 dark:bg-sky-950/60',
    titleAr: 'ساعات العمل الأسبوعية',
    titleEn: 'Working Hours',
    summaryAr: '8 ساعات يومياً أو 48 ساعة أسبوعياً (36 ساعة في رمضان للمسلمين).',
    summaryEn: '8 hrs/day or 48 hrs/week (36 hrs/week during Ramadan).',
    detailsAr: [
      'تُراعى فترات الراحة والصلاة داخل المناوبات الممتدة.',
      'في شهر رمضان تُخفض ساعات العمل للموظفين المسلمين وفق النظام.',
    ],
    detailsEn: [
      'Meal and prayer breaks are accommodated during extended shifts.',
      'Reduced working hours apply during Ramadan per labor law.',
    ],
  },
  {
    id: 'dress-code',
    category: 'conduct',
    icon: 'fa-user-nurse',
    color: 'text-teal-500 bg-teal-100 dark:bg-teal-950/60',
    titleAr: 'الزي الرسمي والسلامة الإشعاعية',
    titleEn: 'Dress Code & Radiation Safety',
    summaryAr: 'الالتزام بالزي الطبي والبطاقة التعريفية ومقياس الإشعاع.',
    summaryEn: 'Medical attire, ID badge, and dosimeter compliance.',
    detailsAr: [
      'الفنيون والأخصائيون والتمريض: سكراب طبي معتمد مع حذاء مغلق.',
      'الأطباء: معطف المختبر فوق الملابس الرسمية.',
      'ارتداء شارة قياس الإشعاع (TLD) إلزامي في جميع مناطق الأشعة.',
    ],
    detailsEn: [
      'Technologists & nurses: approved scrubs and closed shoes.',
      'Physicians: lab coat over formal attire.',
      'TLD radiation badge is mandatory in all imaging zones.',
    ],
  },
];

const HRAssistantPage: React.FC = () => {
  const { dir, language } = useLanguage();
  const { isDark } = useTheme();
  const isAr = language === 'ar';

  const [activeTab, setActiveTab] = useState<HRTab>('chat');
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'info' | 'error' } | null>(null);

  // --- Multi-turn Chat State ---
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'hr-welcome',
      role: 'assistant',
      text: isAr
        ? 'أهلاً بك! أنا مساعد الموارد البشرية. اسألني عن الإجازات، الإضافي، تبديل الشفت، أو سياسات العمل.'
        : 'Welcome! I am your HR Assistant. Ask me about leaves, overtime, shift swaps, or hospital policies.',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [query, setQuery] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  // --- Policy Handbook State ---
  const [policySearch, setPolicySearch] = useState('');
  const [policyCategory, setPolicyCategory] = useState<'all' | PolicyItem['category']>('all');

  // --- HR Calculators State ---
  const [otSalary, setOtSalary] = useState<string>('8000');
  const [otMonthlyHours, setOtMonthlyHours] = useState<string>('240');
  const [otHours, setOtHours] = useState<string>('10');

  const [eosWage, setEosWage] = useState<string>('10000');
  const [eosYears, setEosYears] = useState<string>('4');
  const [eosReason, setEosReason] = useState<'termination' | 'resignation'>('termination');

  const [sickDaysUsed, setSickDaysUsed] = useState<string>('20');

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking]);

  const policyContext = `
    You are an expert HR Assistant for a Hospital. Answer based on Saudi Labor Law and standard Hospital policies:
    1. Annual Leave: 30 days/year. Request 2 weeks in advance.
    2. Sick Leave (Art. 117): First 30 days 100% pay, next 60 days 75% pay, final 30 days unpaid. Medical report within 48 hours.
    3. Special Leaves: Marriage 5 days, Bereavement 5 days, Paternity 3 days.
    4. Overtime: 1.5x basic hourly rate (basic salary / monthly hours). Requires prior supervisor approval.
    5. Shift Swap: Twice per month, approved by both parties and supervisor.
    6. Dress Code: Scrubs for techs/nurses, lab coat + formal wear for doctors, TLD badge mandatory.
    7. Late Attendance: 1-15 min grace (max 3x/month); 15+ min deducted.
    8. Working Hours: 8h/day (48h/week), reduced during Ramadan (36h/week).
    Answer in the same language as the user (Arabic or English). Be concise, empathetic, and clear.
  `;

  const nowTime = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const handleAsk = async (preset?: string) => {
    const text = (preset ?? query).trim();
    if (!text || isThinking) return;
    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text, timestamp: nowTime() };
    const history = [...messages.slice(-6), userMsg];
    setMessages((prev) => [...prev, userMsg]);
    if (!preset) setQuery('');
    setIsThinking(true);
    try {
      const convo = history.map((m) => `${m.role === 'user' ? 'Employee' : 'HR'}: ${m.text}`).join('\n');
      const res = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'gemini-2.5-flash',
          contents: `${policyContext}\n\nConversation:\n${convo}\nHR:`,
        }),
      });
      const rawText = await res.text();
      let result: any = {};
      try {
        result = rawText ? JSON.parse(rawText) : {};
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
      if (!res.ok) throw new Error(result.error || 'API request failed');
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: result.text || (isAr ? 'عذراً، لم أتمكن من توليد إجابة.' : 'Sorry, I could not generate an answer.'),
          timestamp: nowTime(),
        },
      ]);
    } catch (e: any) {
      setToast({ msg: e.message || 'Error', type: 'error' });
      setMessages((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, role: 'assistant', text: `⚠️ ${e.message}`, timestamp: nowTime() },
      ]);
    } finally {
      setIsThinking(false);
    }
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setToast({ msg: isAr ? 'تم النسخ' : 'Copied', type: 'success' });
    } catch {
      setToast({ msg: isAr ? 'تعذر النسخ' : 'Copy failed', type: 'error' });
    }
  };

  const filteredPolicies = useMemo(() => {
    const q = policySearch.trim().toLowerCase();
    return POLICIES.filter((p) => {
      if (policyCategory !== 'all' && p.category !== policyCategory) return false;
      if (q) {
        const hay = `${p.titleAr} ${p.titleEn} ${p.summaryAr} ${p.summaryEn} ${p.detailsAr.join(' ')} ${p.detailsEn.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [policySearch, policyCategory]);

  // Overtime Calculation
  const otCalc = useMemo(() => {
    const sal = Math.max(0, Number(otSalary) || 0);
    const mHrs = Math.max(1, Number(otMonthlyHours) || 240);
    const hrs = Math.max(0, Number(otHours) || 0);
    const hourly = sal / mHrs;
    const otRate = hourly * 1.5;
    const total = otRate * hrs;
    return { hourly, otRate, total };
  }, [otSalary, otMonthlyHours, otHours]);

  // EOSB Calculation (Saudi Labor Law Art. 84 & 85)
  const eosCalc = useMemo(() => {
    const wage = Math.max(0, Number(eosWage) || 0);
    const years = Math.max(0, Number(eosYears) || 0);
    const firstFive = Math.min(years, 5);
    const beyondFive = Math.max(0, years - 5);
    const fullReward = firstFive * (wage * 0.5) + beyondFive * wage;

    let factor = 1;
    let ruleLabelAr = 'مكافأة كاملة (100%) — إنهاء خدمة أو انتهاء عقد';
    let ruleLabelEn = 'Full reward (100%) — Termination / contract end';

    if (eosReason === 'resignation') {
      if (years < 2) {
        factor = 0;
        ruleLabelAr = 'استقالة قبل إتمام سنتين: لا يستحق مكافأة (0%)';
        ruleLabelEn = 'Resignation under 2 years: Not eligible (0%)';
      } else if (years < 5) {
        factor = 1 / 3;
        ruleLabelAr = 'استقالة بين 2 و 5 سنوات: يستحق ثلث المكافأة (33.3%)';
        ruleLabelEn = 'Resignation (2–5 years): 1/3 of full reward';
      } else if (years < 10) {
        factor = 2 / 3;
        ruleLabelAr = 'استقالة بين 5 و 10 سنوات: يستحق ثلثي المكافأة (66.7%)';
        ruleLabelEn = 'Resignation (5–10 years): 2/3 of full reward';
      } else {
        factor = 1;
        ruleLabelAr = 'استقالة بعد 10 سنوات فأكثر: مكافأة كاملة (100%)';
        ruleLabelEn = 'Resignation (10+ years): Full reward (100%)';
      }
    }

    return { fullReward, factor, payout: fullReward * factor, ruleLabelAr, ruleLabelEn };
  }, [eosWage, eosYears, eosReason]);

  // Sick Leave Calculation
  const sickCalc = useMemo(() => {
    const used = Math.min(120, Math.max(0, Math.floor(Number(sickDaysUsed) || 0)));
    const rem100 = Math.max(0, 30 - used);
    const used75 = Math.max(0, Math.min(60, used - 30));
    const rem75 = Math.max(0, 60 - used75);
    const used0 = Math.max(0, Math.min(30, used - 90));
    const rem0 = Math.max(0, 30 - used0);
    return { used, rem100, rem75, rem0, remainingTotal: 120 - used };
  }, [sickDaysUsed]);

  const quickChips = isAr
    ? ['حساب الإضافي', 'الإجازة المرضية', 'تبديل الشفت', 'قواعد التأخير', 'الإجازة السنوية']
    : ['Overtime Policy', 'Sick Leave Rules', 'Shift Swap', 'Late Attendance', 'Annual Leave'];

  const cardBg = isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200';
  const inputCls = isDark
    ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder-slate-500'
    : 'bg-slate-50 border-slate-200 text-slate-800 placeholder-slate-400';

  return (
    <div className={`min-h-screen pb-20 font-sans ${isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'}`} dir={dir}>
      {toast && <Toast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />}

      {/* Header */}
      <div className="bg-gradient-to-l from-pink-700 via-pink-600 to-rose-600 text-white p-6 md:p-8 mb-6 shadow-lg">
        <div className="max-w-5xl mx-auto flex items-center gap-4">
          <div className="w-14 h-14 bg-white/15 rounded-2xl flex items-center justify-center backdrop-blur-sm border border-white/25 shrink-0">
            <i className="fas fa-user-tie text-2xl"></i>
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-black mb-0.5">
              {isAr ? 'مساعد الموارد البشرية' : 'HR Assistant'}
            </h1>
            <p className="text-pink-100 text-sm font-medium">
              {isAr ? 'الاستفسارات الذكية، دليل السياسات، وحاسبات المستحقات' : 'Smart HR Chat, Policy Handbook & Entitlement Calculators'}
            </p>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4">
        {/* Tabs */}
        <div className={`flex gap-2 mb-6 border-b overflow-x-auto no-scrollbar ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
          {[
            { key: 'chat' as HRTab, icon: 'fa-comments', label: isAr ? 'المساعد الذكي' : 'HR Chat', activeCls: 'border-pink-500 text-pink-600 dark:text-pink-400' },
            { key: 'policies' as HRTab, icon: 'fa-book-open', label: isAr ? 'دليل السياسات' : 'Policy Handbook', activeCls: 'border-indigo-500 text-indigo-600 dark:text-indigo-400' },
            { key: 'calculators' as HRTab, icon: 'fa-calculator', label: isAr ? 'حاسبات HR' : 'HR Calculators', activeCls: 'border-emerald-500 text-emerald-600 dark:text-emerald-400' },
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

        {/* === HR CHAT === */}
        {activeTab === 'chat' && (
          <div className={`rounded-3xl shadow-xl overflow-hidden border flex flex-col h-[68vh] ${cardBg}`}>
            <div className={`px-5 py-3 border-b flex items-center justify-between ${isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-100 bg-white'}`}>
              <span className="text-xs font-bold text-pink-600 dark:text-pink-400 flex items-center gap-2">
                <i className="fas fa-robot"></i>
                {isAr ? 'استفسارات نظام العمل وسياسات المستشفى' : 'Saudi Labor Law & Hospital Policies'}
              </span>
              <button
                onClick={() =>
                  setMessages([
                    {
                      id: `hr-reset-${Date.now()}`,
                      role: 'assistant',
                      text: isAr ? 'تم مسح المحادثة. كيف أساعدك؟' : 'Chat cleared. How can I help?',
                      timestamp: nowTime(),
                    },
                  ])
                }
                className="text-xs font-bold text-slate-400 hover:text-rose-500 flex items-center gap-1 cursor-pointer"
              >
                <i className="fas fa-trash-alt"></i>
                <span>{isAr ? 'مسح' : 'Clear'}</span>
              </button>
            </div>

            <div className={`flex-1 p-5 overflow-y-auto space-y-4 custom-scrollbar ${isDark ? 'bg-slate-950/60' : 'bg-slate-50'}`}>
              {messages.map((msg) => (
                <div key={msg.id} className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
                  <div
                    className={`w-9 h-9 rounded-full flex-shrink-0 flex items-center justify-center text-white text-xs shadow-sm ${
                      msg.role === 'user' ? 'bg-slate-500' : 'bg-pink-600'
                    }`}
                  >
                    <i className={`fas ${msg.role === 'user' ? 'fa-user' : 'fa-robot'}`}></i>
                  </div>
                  <div
                    className={`max-w-[82%] p-4 rounded-2xl border text-sm shadow-sm ${
                      msg.role === 'user'
                        ? isDark
                          ? 'bg-pink-950/50 border-pink-800 text-pink-100 rounded-tr-none'
                          : 'bg-pink-50 border-pink-200 text-pink-950 rounded-tr-none'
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
                          className="hover:text-pink-500 transition flex items-center gap-1 cursor-pointer"
                        >
                          <i className="fas fa-copy"></i>
                          <span>{isAr ? 'نسخ' : 'Copy'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              {isThinking && (
                <div className="flex gap-3">
                  <div className="w-9 h-9 rounded-full bg-pink-600 flex items-center justify-center text-white text-xs animate-pulse">
                    <i className="fas fa-robot"></i>
                  </div>
                  <div className={`px-4 py-3 rounded-2xl rounded-tl-none border text-xs italic ${cardBg} text-slate-400`}>
                    <i className="fas fa-spinner fa-spin mr-2 ml-2"></i>
                    {isAr ? 'جاري مراجعة السياسات...' : 'Consulting policy handbook...'}
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>

            <div className={`p-4 border-t ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-100'}`}>
              <div className="flex gap-2 mb-3 overflow-x-auto no-scrollbar">
                {quickChips.map((chip) => (
                  <button
                    key={chip}
                    onClick={() => handleAsk(chip)}
                    disabled={isThinking}
                    className={`text-xs px-3 py-1.5 rounded-xl border whitespace-nowrap transition cursor-pointer ${
                      isDark
                        ? 'bg-slate-800 border-slate-700 text-slate-300 hover:border-pink-500 hover:text-pink-300'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-pink-50 hover:border-pink-300 hover:text-pink-700'
                    }`}
                  >
                    {chip}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  className={`flex-1 border rounded-2xl py-3 px-4 text-sm outline-none focus:ring-2 focus:ring-pink-500/40 font-medium ${inputCls}`}
                  placeholder={isAr ? 'مثال: كيف يُحسب الإضافي أو رصيد الإجازات؟' : 'e.g. How is overtime calculated?'}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAsk()}
                />
                <button
                  onClick={() => handleAsk()}
                  disabled={isThinking || !query.trim()}
                  className="w-11 h-11 rounded-2xl bg-pink-600 hover:bg-pink-700 disabled:opacity-50 text-white flex items-center justify-center shadow-md transition cursor-pointer shrink-0"
                >
                  <i className={`fas ${isThinking ? 'fa-spinner fa-spin' : 'fa-paper-plane'}`}></i>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* === POLICY HANDBOOK === */}
        {activeTab === 'policies' && (
          <div className="space-y-5">
            <div className={`p-4 rounded-2xl border shadow-sm space-y-3 ${cardBg}`}>
              <div className="relative">
                <i className={`fas fa-search absolute top-1/2 -translate-y-1/2 text-slate-400 text-xs ${isAr ? 'right-3.5' : 'left-3.5'}`}></i>
                <input
                  value={policySearch}
                  onChange={(e) => setPolicySearch(e.target.value)}
                  placeholder={isAr ? 'ابحث في سياسات الموارد البشرية...' : 'Search HR policies...'}
                  className={`w-full border rounded-xl py-2.5 text-xs font-bold outline-none focus:ring-2 focus:ring-indigo-500/40 ${isAr ? 'pr-9 pl-3' : 'pl-9 pr-3'} ${inputCls}`}
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all', ar: 'الكل', en: 'All' },
                  { id: 'leave', ar: 'الإجازات', en: 'Leaves' },
                  { id: 'attendance', ar: 'الحضور والمناوبات', en: 'Attendance & Shifts' },
                  { id: 'pay', ar: 'الأجور والإضافي', en: 'Pay & Overtime' },
                  { id: 'conduct', ar: 'الزي والسلامة', en: 'Dress & Safety' },
                ].map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setPolicyCategory(c.id as any)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      policyCategory === c.id
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : isDark
                        ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {isAr ? c.ar : c.en}
                  </button>
                ))}
              </div>
            </div>

            {filteredPolicies.length === 0 ? (
              <div className={`p-10 rounded-2xl border text-center text-sm text-slate-500 ${cardBg}`}>
                {isAr ? 'لا توجد سياسات مطابقة للبحث.' : 'No matching policies found.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredPolicies.map((p) => (
                  <div key={p.id} className={`p-5 rounded-2xl border shadow-sm space-y-3 ${cardBg}`}>
                    <div className="flex items-start gap-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${p.color}`}>
                        <i className={`fas ${p.icon}`}></i>
                      </div>
                      <div>
                        <h3 className="font-black text-base">{isAr ? p.titleAr : p.titleEn}</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {isAr ? p.summaryAr : p.summaryEn}
                        </p>
                      </div>
                    </div>
                    <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 pr-1 pl-1">
                      {(isAr ? p.detailsAr : p.detailsEn).map((line, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <i className="fas fa-check-circle text-emerald-500 mt-0.5 text-[10px] shrink-0"></i>
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* === HR CALCULATORS === */}
        {activeTab === 'calculators' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* 1. Overtime Calculator */}
            <div className={`p-5 rounded-2xl border shadow-sm space-y-4 ${cardBg}`}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <i className="fas fa-business-time"></i>
                </div>
                <div>
                  <h3 className="font-black text-base">{isAr ? 'حاسبة العمل الإضافي (1.5×)' : 'Overtime Calculator (1.5×)'}</h3>
                  <p className="text-xs text-slate-500">{isAr ? 'احسب قيمة الساعات الإضافية فوراً' : 'Instant overtime payout estimate'}</p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">{isAr ? 'الراتب الأساسي' : 'Basic Salary'}</label>
                  <input
                    type="number"
                    min="0"
                    value={otSalary}
                    onChange={(e) => setOtSalary(e.target.value)}
                    className={`w-full border rounded-xl px-3 py-2 text-sm font-bold outline-none focus:ring-2 focus:ring-amber-500/40 ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">{isAr ? 'ساعات الشهر' : 'Monthly Hrs'}</label>
                  <input
                    type="number"
                    min="1"
                    value={otMonthlyHours}
                    onChange={(e) => setOtMonthlyHours(e.target.value)}
                    className={`w-full border rounded-xl px-3 py-2 text-sm font-bold outline-none focus:ring-2 focus:ring-amber-500/40 ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">{isAr ? 'الساعات الإضافية' : 'OT Hours'}</label>
                  <input
                    type="number"
                    min="0"
                    value={otHours}
                    onChange={(e) => setOtHours(e.target.value)}
                    className={`w-full border rounded-xl px-3 py-2 text-sm font-bold outline-none focus:ring-2 focus:ring-amber-500/40 ${inputCls}`}
                  />
                </div>
              </div>
              <div className={`p-4 rounded-xl border grid grid-cols-3 gap-2 text-center ${isDark ? 'bg-slate-950 border-slate-800' : 'bg-amber-50/70 border-amber-100'}`}>
                <div>
                  <div className="text-[10px] font-bold text-slate-500">{isAr ? 'أجر الساعة' : 'Hourly'}</div>
                  <div className="text-sm font-black mt-0.5">{otCalc.hourly.toFixed(2)}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-slate-500">{isAr ? 'ساعة الإضافي' : 'OT Rate'}</div>
                  <div className="text-sm font-black text-amber-600 dark:text-amber-400 mt-0.5">{otCalc.otRate.toFixed(2)}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-slate-500">{isAr ? 'الإجمالي المستحق' : 'Total Payout'}</div>
                  <div className="text-base font-black text-emerald-600 dark:text-emerald-400 mt-0.5">{otCalc.total.toFixed(2)}</div>
                </div>
              </div>
            </div>

            {/* 2. Sick Leave Breakdown */}
            <div className={`p-5 rounded-2xl border shadow-sm space-y-4 ${cardBg}`}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <i className="fas fa-notes-medical"></i>
                </div>
                <div>
                  <h3 className="font-black text-base">{isAr ? 'رصيد الإجازة المرضية' : 'Sick Leave Pay Breakdown'}</h3>
                  <p className="text-xs text-slate-500">{isAr ? 'حسب المادة 117 (120 يوماً سنوياً)' : 'Article 117 (120 days/year)'}</p>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-500">{isAr ? 'الأيام المستخدمة خلال السنة' : 'Days Used This Year'}</label>
                  <span className="text-xs font-black text-rose-600 dark:text-rose-400">{sickCalc.used} / 120</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="120"
                  value={sickCalc.used}
                  onChange={(e) => setSickDaysUsed(e.target.value)}
                  className="w-full accent-rose-500 cursor-pointer"
                />
                <input
                  type="number"
                  min="0"
                  max="120"
                  value={sickDaysUsed}
                  onChange={(e) => setSickDaysUsed(e.target.value)}
                  className={`mt-2 w-28 border rounded-xl px-3 py-1.5 text-sm font-bold outline-none focus:ring-2 focus:ring-rose-500/40 ${inputCls}`}
                />
              </div>
              <div className="w-full h-3 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-800 flex">
                <div className="bg-emerald-500 h-full" style={{ width: `${((30 - sickCalc.rem100) / 120) * 100}%` }} />
                <div className="bg-amber-500 h-full" style={{ width: `${((60 - sickCalc.rem75) / 120) * 100}%` }} />
                <div className="bg-rose-500 h-full" style={{ width: `${((30 - sickCalc.rem0) / 120) * 100}%` }} />
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className={`p-3 rounded-xl border ${isDark ? 'bg-emerald-950/30 border-emerald-900' : 'bg-emerald-50 border-emerald-100'}`}>
                  <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">{isAr ? 'متبقي 100%' : 'Left @100%'}</div>
                  <div className="text-lg font-black text-emerald-600 dark:text-emerald-400">{sickCalc.rem100}</div>
                </div>
                <div className={`p-3 rounded-xl border ${isDark ? 'bg-amber-950/30 border-amber-900' : 'bg-amber-50 border-amber-100'}`}>
                  <div className="text-[10px] font-bold text-amber-700 dark:text-amber-300">{isAr ? 'متبقي 75%' : 'Left @75%'}</div>
                  <div className="text-lg font-black text-amber-600 dark:text-amber-400">{sickCalc.rem75}</div>
                </div>
                <div className={`p-3 rounded-xl border ${isDark ? 'bg-rose-950/30 border-rose-900' : 'bg-rose-50 border-rose-100'}`}>
                  <div className="text-[10px] font-bold text-rose-700 dark:text-rose-300">{isAr ? 'متبقي 0%' : 'Left @0%'}</div>
                  <div className="text-lg font-black text-rose-600 dark:text-rose-400">{sickCalc.rem0}</div>
                </div>
              </div>
            </div>

            {/* 3. End of Service (EOSB) Calculator */}
            <div className={`lg:col-span-2 p-5 rounded-2xl border shadow-sm space-y-4 ${cardBg}`}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <i className="fas fa-award"></i>
                </div>
                <div>
                  <h3 className="font-black text-base">{isAr ? 'حاسبة مكافأة نهاية الخدمة (المادة 84 / 85)' : 'End of Service Benefits (Art. 84 / 85)'}</h3>
                  <p className="text-xs text-slate-500">
                    {isAr ? 'نصف راتب عن كل سنة من أول 5 سنوات، وراتب كامل عمّا زاد عنها.' : 'Half month/yr for first 5 years, full month/yr thereafter.'}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">{isAr ? 'الأجر الشهري الفعلي (ريال)' : 'Monthly Wage'}</label>
                  <input
                    type="number"
                    min="0"
                    value={eosWage}
                    onChange={(e) => setEosWage(e.target.value)}
                    className={`w-full border rounded-xl px-3 py-2.5 text-sm font-bold outline-none focus:ring-2 focus:ring-emerald-500/40 ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">{isAr ? 'سنوات الخدمة' : 'Years of Service'}</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={eosYears}
                    onChange={(e) => setEosYears(e.target.value)}
                    className={`w-full border rounded-xl px-3 py-2.5 text-sm font-bold outline-none focus:ring-2 focus:ring-emerald-500/40 ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">{isAr ? 'سبب انتهاء العلاقة' : 'Separation Reason'}</label>
                  <select
                    value={eosReason}
                    onChange={(e) => setEosReason(e.target.value as 'termination' | 'resignation')}
                    className={`w-full border rounded-xl px-3 py-2.5 text-sm font-bold outline-none focus:ring-2 focus:ring-emerald-500/40 ${inputCls}`}
                  >
                    <option value="termination">{isAr ? 'إنهاء خدمة / انتهاء عقد' : 'Termination / Contract End'}</option>
                    <option value="resignation">{isAr ? 'استقالة' : 'Resignation'}</option>
                  </select>
                </div>
              </div>
              <div className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${isDark ? 'bg-slate-950 border-slate-800' : 'bg-emerald-50/70 border-emerald-100'}`}>
                <div>
                  <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    {isAr ? eosCalc.ruleLabelAr : eosCalc.ruleLabelEn}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {isAr
                      ? `قيمة المكافأة الكاملة قبل النسبة: ${eosCalc.fullReward.toLocaleString(undefined, { maximumFractionDigits: 2 })}`
                      : `Full gratuity before ratio: ${eosCalc.fullReward.toLocaleString(undefined, { maximumFractionDigits: 2 })}`}
                  </div>
                </div>
                <div className="text-left sm:text-right">
                  <div className="text-[10px] font-bold text-slate-500">{isAr ? 'المبلغ المستحق التقديري' : 'Estimated EOSB Payout'}</div>
                  <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                    {eosCalc.payout.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default HRAssistantPage;