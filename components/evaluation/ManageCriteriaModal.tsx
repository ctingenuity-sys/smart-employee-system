import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { JobEvaluationCategory, MedicalCriterionItem } from '../../types';
import { JOB_PROFILE_OPTIONS, getJobEvaluationProfile } from '../../data/jobEvaluationProfiles';
import {
  AllCriteriaTemplatesMap,
  generateNextCriterionCode,
  getEffectiveDomainCriteria,
  resetCategoryCriteriaTemplate,
  saveCategoryCriteriaTemplate,
  subscribeCriteriaTemplates,
} from '../../services/evaluationCriteriaTemplates';
import { useLanguage } from '../../contexts/LanguageContext';
import { useAuth } from '../../contexts/AuthContext';

interface ManageCriteriaModalProps {
  onClose: () => void;
  initialCategory?: JobEvaluationCategory;
}

type DomainKey = 'domainACriteria' | 'domainBCriteria' | 'domainCCriteria';

const DOMAIN_META: Record<
  DomainKey,
  { letter: 'A' | 'B' | 'C'; weight: string; labelAr: string; labelEn: string; accent: string }
> = {
  domainACriteria: {
    letter: 'A',
    weight: '25%',
    labelAr: 'المحور A: جودة العمل والالتزام',
    labelEn: 'Domain A: Quality & Compliance',
    accent: 'blue',
  },
  domainBCriteria: {
    letter: 'B',
    weight: '55%',
    labelAr: 'المحور B: الأداء المهني والمخرجات',
    labelEn: 'Domain B: Performance & Outcomes',
    accent: 'indigo',
  },
  domainCCriteria: {
    letter: 'C',
    weight: '20%',
    labelAr: 'المحور C: القيمة وتجربة المريض',
    labelEn: 'Domain C: Value-Based (VBHC)',
    accent: 'teal',
  },
};

export const ManageCriteriaModal: React.FC<ManageCriteriaModalProps> = ({
  onClose,
  initialCategory = 'technician',
}) => {
  const { language, dir } = useLanguage();
  const isEn = language === 'en';
  const { userName } = useAuth();

  const [templatesMap, setTemplatesMap] = useState<AllCriteriaTemplatesMap>({});
  const [selectedCategory, setSelectedCategory] = useState<JobEvaluationCategory>(initialCategory);
  const [activeDomain, setActiveDomain] = useState<DomainKey>('domainACriteria');

  const [draftA, setDraftA] = useState<MedicalCriterionItem[]>([]);
  const [draftB, setDraftB] = useState<MedicalCriterionItem[]>([]);
  const [draftC, setDraftC] = useState<MedicalCriterionItem[]>([]);
  const [isDirty, setIsDirty] = useState(false);

  // Add new criterion fields
  const [newCode, setNewCode] = useState('');
  const [newNameAr, setNewNameAr] = useState('');
  const [newNameEn, setNewNameEn] = useState('');

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCode, setEditCode] = useState('');
  const [editNameAr, setEditNameAr] = useState('');
  const [editNameEn, setEditNameEn] = useState('');

  // Saving / feedback state
  const [saving, setSaving] = useState(false);
  const [resetConfirm, setResetConfirm] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const unsub = subscribeCriteriaTemplates((map) => {
      setTemplatesMap(map);
    });
    return () => unsub();
  }, []);

  // Load selected category into local drafts whenever category or saved templates change (if not actively editing)
  useEffect(() => {
    if (isDirty) return;
    const eff = getEffectiveDomainCriteria(selectedCategory, templatesMap);
    setDraftA(eff.domainACriteria);
    setDraftB(eff.domainBCriteria);
    setDraftC(eff.domainCCriteria);
  }, [selectedCategory, templatesMap, isDirty]);

  const currentList =
    activeDomain === 'domainACriteria'
      ? draftA
      : activeDomain === 'domainBCriteria'
      ? draftB
      : draftC;

  const setCurrentList = (items: MedicalCriterionItem[]) => {
    setIsDirty(true);
    setFeedback(null);
    if (activeDomain === 'domainACriteria') setDraftA(items);
    else if (activeDomain === 'domainBCriteria') setDraftB(items);
    else setDraftC(items);
  };

  const domainMeta = DOMAIN_META[activeDomain];
  const profile = getJobEvaluationProfile(selectedCategory);
  const isCategoryCustomized = Boolean(templatesMap[selectedCategory]);

  // Update suggested code when switching domain or category or list length
  useEffect(() => {
    setNewCode(generateNextCriterionCode(domainMeta.letter, currentList));
  }, [activeDomain, selectedCategory, currentList.length]);

  const handleSwitchCategory = (cat: JobEvaluationCategory) => {
    setSelectedCategory(cat);
    setIsDirty(false);
    setEditingId(null);
    setResetConfirm(false);
    setFeedback(null);
    const eff = getEffectiveDomainCriteria(cat, templatesMap);
    setDraftA(eff.domainACriteria);
    setDraftB(eff.domainBCriteria);
    setDraftC(eff.domainCCriteria);
  };

  const handleAddCriterion = () => {
    const ar = newNameAr.trim();
    const en = newNameEn.trim();
    if (!ar && !en) {
      setFeedback({
        type: 'error',
        text: isEn ? 'Please enter the criterion name in Arabic or English.' : 'يرجى كتابة اسم المعيار بالعربي أو الإنجليزي.',
      });
      return;
    }
    const code = newCode.trim() || generateNextCriterionCode(domainMeta.letter, currentList);
    const item: MedicalCriterionItem = {
      id: `custom_${domainMeta.letter.toLowerCase()}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      code,
      nameAr: ar || en,
      nameEn: en || ar,
      rating: 3,
      evidence: '',
    };
    setCurrentList([...currentList, item]);
    setNewNameAr('');
    setNewNameEn('');
    setFeedback({
      type: 'success',
      text: isEn
        ? `Criterion ${code} added. Click "Save Changes" to apply to future evaluations.`
        : `تمت إضافة المعيار (${code}) مؤقتاً — اضغط "حفظ التعديلات" لتثبيته لهذه الفئة.`,
    });
  };

  const handleDeleteCriterion = (id: string) => {
    if (currentList.length <= 1) {
      setFeedback({
        type: 'error',
        text: isEn
          ? 'Each domain must keep at least 1 criterion.'
          : 'يجب الإبقاء على معيار واحد على الأقل داخل كل محور.',
      });
      return;
    }
    setCurrentList(currentList.filter((item) => item.id !== id));
    if (editingId === id) setEditingId(null);
  };

  const startEdit = (item: MedicalCriterionItem) => {
    setEditingId(item.id);
    setEditCode(item.code);
    setEditNameAr(item.nameAr);
    setEditNameEn(item.nameEn);
  };

  const saveEdit = () => {
    if (!editingId) return;
    const ar = editNameAr.trim();
    const en = editNameEn.trim();
    if (!ar && !en) return;
    setCurrentList(
      currentList.map((item) =>
        item.id === editingId
          ? {
              ...item,
              code: editCode.trim() || item.code,
              nameAr: ar || en,
              nameEn: en || ar,
            }
          : item
      )
    );
    setEditingId(null);
  };

  const handleMove = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= currentList.length) return;
    const next = [...currentList];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    setCurrentList(next);
  };

  const handleSaveTemplate = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await saveCategoryCriteriaTemplate(
        selectedCategory,
        {
          domainACriteria: draftA,
          domainBCriteria: draftB,
          domainCCriteria: draftC,
        },
        userName || ''
      );
      setIsDirty(false);
      setFeedback({
        type: 'success',
        text: isEn
          ? 'Saved! All new evaluations for this category will now use these exact criteria.'
          : 'تم الحفظ بنجاح! جميع التقييمات الجديدة لهذه الفئة ستستخدم هذه المعايير تلقائياً.',
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: (isEn ? 'Failed to save: ' : 'تعذر الحفظ: ') + (err?.message || ''),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResetToDefault = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await resetCategoryCriteriaTemplate(selectedCategory);
      setIsDirty(false);
      setResetConfirm(false);
      const prof = getJobEvaluationProfile(selectedCategory);
      setDraftA(prof.domainACriteria.map((c) => ({ ...c })));
      setDraftB(prof.domainBCriteria.map((c) => ({ ...c })));
      setDraftC(prof.domainCCriteria.map((c) => ({ ...c })));
      setFeedback({
        type: 'success',
        text: isEn
          ? 'Category criteria reset to the original hospital default.'
          : 'تمت استعادة المعايير الأصلية المعتمدة لهذه الفئة بنجاح.',
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: (isEn ? 'Failed to reset: ' : 'تعذرت الاستعادة: ') + (err?.message || ''),
      });
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9998] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      dir={dir}
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden text-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center shrink-0">
              <i className="fas fa-sliders-h text-blue-300 text-lg"></i>
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black truncate">
                {isEn ? 'Manage Evaluation Criteria by Category' : 'إدارة معايير التقييم لكل فئة وظيفية'}
              </h2>
              <p className="text-xs text-slate-300 truncate">
                {isEn
                  ? 'Add, edit, reorder, or delete criteria for any category — changes apply automatically to new evaluations.'
                  : 'أضف أو عدّل أو احذف أي معيار لأي فئة وظيفية — تُحفظ القوالب سحابياً وتُطبق تلقائياً على التقييمات الجديدة.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-rose-600 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title={isEn ? 'Close' : 'إغلاق'}
          >
            <i className="fas fa-times"></i>
          </button>
        </div>

        {/* Category Selector Strip */}
        <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <label className="text-xs font-black text-slate-700 dark:text-slate-300 whitespace-nowrap">
              {isEn ? 'Job Category:' : 'اختر الفئة الوظيفية:'}
            </label>
            <select
              value={selectedCategory}
              onChange={(e) => handleSwitchCategory(e.target.value as JobEvaluationCategory)}
              className="flex-1 max-w-md bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              {JOB_PROFILE_OPTIONS.map((opt) => (
                <option key={opt.category} value={opt.category}>
                  {isEn ? opt.labelEn : opt.labelAr}
                  {templatesMap[opt.category] ? (isEn ? ' ★ Customized' : ' ★ مخصّص') : ''}
                </option>
              ))}
            </select>
            {isCategoryCustomized ? (
              <span className="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-700 text-[10.5px] font-black whitespace-nowrap">
                {isEn ? 'Customized Template' : 'قالب مخصّص'}
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10.5px] font-bold whitespace-nowrap">
                {isEn ? 'Default' : 'الافتراضي'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isCategoryCustomized && !resetConfirm && (
              <button
                type="button"
                onClick={() => setResetConfirm(true)}
                disabled={saving}
                className="px-3 py-2 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                <i className="fas fa-rotate-left"></i>
                <span>{isEn ? 'Reset Default' : 'استعادة الأصلي'}</span>
              </button>
            )}
            {resetConfirm && (
              <div className="flex items-center gap-1.5 bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 px-2.5 py-1 rounded-xl text-[11px]">
                <span className="font-bold text-rose-800 dark:text-rose-200">
                  {isEn ? 'Reset?' : 'تأكيد الاستعادة؟'}
                </span>
                <button
                  type="button"
                  onClick={handleResetToDefault}
                  disabled={saving}
                  className="px-2 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                >
                  {isEn ? 'Yes' : 'نعم'}
                </button>
                <button
                  type="button"
                  onClick={() => setResetConfirm(false)}
                  className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                >
                  {isEn ? 'No' : 'إلغاء'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Domain Tabs */}
        <div className="px-5 pt-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-wrap gap-2 shrink-0">
          {(['domainACriteria', 'domainBCriteria', 'domainCCriteria'] as DomainKey[]).map((key) => {
            const meta = DOMAIN_META[key];
            const count =
              key === 'domainACriteria'
                ? draftA.length
                : key === 'domainBCriteria'
                ? draftB.length
                : draftC.length;
            const active = activeDomain === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setActiveDomain(key);
                  setEditingId(null);
                }}
                className={`px-4 py-2.5 rounded-t-xl text-xs font-black border-b-2 transition-all cursor-pointer inline-flex items-center gap-2 ${
                  active
                    ? 'bg-slate-100 dark:bg-slate-800 border-blue-600 text-blue-700 dark:text-blue-300'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <span>{isEn ? meta.labelEn : meta.labelAr}</span>
                <span className="px-1.5 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-[10px] font-mono">
                  {count} · {meta.weight}
                </span>
              </button>
            );
          })}
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`mx-5 mt-3 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center justify-between gap-2 shrink-0 border ${
              feedback.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
                : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="opacity-70 hover:opacity-100 cursor-pointer"
            >
              <i className="fas fa-times"></i>
            </button>
          </div>
        )}

        {/* Body: Add Form + List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Add New Criterion Card */}
          <div className="bg-blue-50/70 dark:bg-blue-950/25 border border-blue-200 dark:border-blue-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="font-black text-xs text-blue-900 dark:text-blue-200 flex items-center gap-2">
                <i className="fas fa-plus-circle"></i>
                <span>
                  {isEn
                    ? `Add New Criterion to ${domainMeta.labelEn} (${profile.labelEn})`
                    : `إضافة معيار جديد إلى ${domainMeta.labelAr} (${profile.labelAr})`}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                placeholder={isEn ? 'Code' : 'الرمز'}
                className="sm:col-span-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-bold outline-none focus:ring-2 focus:ring-blue-500"
              />
              <input
                type="text"
                value={newNameAr}
                onChange={(e) => setNewNameAr(e.target.value)}
                placeholder={isEn ? 'Criterion name (Arabic)' : 'نص المعيار بالعربية'}
                className="sm:col-span-4 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold outline-none focus:ring-2 focus:ring-blue-500"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddCriterion();
                }}
              />
              <input
                type="text"
                value={newNameEn}
                onChange={(e) => setNewNameEn(e.target.value)}
                placeholder={isEn ? 'Criterion name (English)' : 'نص المعيار بالإنجليزية (اختياري)'}
                dir="ltr"
                className="sm:col-span-4 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold outline-none focus:ring-2 focus:ring-blue-500"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddCriterion();
                }}
              />
              <button
                type="button"
                onClick={handleAddCriterion}
                className="sm:col-span-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black cursor-pointer flex items-center justify-center gap-1.5 shadow-sm"
              >
                <i className="fas fa-plus"></i>
                <span>{isEn ? 'Add' : 'إضافة'}</span>
              </button>
            </div>
          </div>

          {/* Criteria List */}
          <div className="bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-700 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            {currentList.map((item, idx) => {
              const isEditing = editingId === item.id;
              return (
                <div
                  key={item.id}
                  className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  {isEditing ? (
                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={editCode}
                        onChange={(e) => setEditCode(e.target.value)}
                        className="sm:col-span-2 bg-white dark:bg-slate-900 border border-blue-400 rounded-lg px-2 py-1.5 text-xs font-mono font-bold outline-none"
                      />
                      <input
                        type="text"
                        value={editNameAr}
                        onChange={(e) => setEditNameAr(e.target.value)}
                        className="sm:col-span-4 bg-white dark:bg-slate-900 border border-blue-400 rounded-lg px-2 py-1.5 text-xs font-semibold outline-none"
                      />
                      <input
                        type="text"
                        value={editNameEn}
                        onChange={(e) => setEditNameEn(e.target.value)}
                        dir="ltr"
                        className="sm:col-span-4 bg-white dark:bg-slate-900 border border-blue-400 rounded-lg px-2 py-1.5 text-xs font-semibold outline-none"
                      />
                      <div className="sm:col-span-2 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={saveEdit}
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                        >
                          {isEn ? 'OK' : 'حفظ'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                        >
                          <i className="fas fa-times"></i>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono font-black text-[11px] shrink-0">
                          {item.code}
                        </span>
                        <div className="min-w-0">
                          <div className="font-bold text-xs text-slate-900 dark:text-slate-100">
                            {isEn ? item.nameEn : item.nameAr}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400" dir={isEn ? 'rtl' : 'ltr'}>
                            {isEn ? item.nameAr : item.nameEn}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleMove(idx, -1)}
                          disabled={idx === 0}
                          className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 disabled:opacity-30 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
                          title={isEn ? 'Move Up' : 'لأعلى'}
                        >
                          <i className="fas fa-arrow-up text-[10px]"></i>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMove(idx, 1)}
                          disabled={idx === currentList.length - 1}
                          className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 disabled:opacity-30 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
                          title={isEn ? 'Move Down' : 'لأسفل'}
                        >
                          <i className="fas fa-arrow-down text-[10px]"></i>
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 text-blue-600 dark:text-blue-400 flex items-center justify-center cursor-pointer"
                          title={isEn ? 'Edit' : 'تعديل'}
                        >
                          <i className="fas fa-pen text-[10px]"></i>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCriterion(item.id)}
                          disabled={currentList.length <= 1}
                          className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 disabled:opacity-30 text-rose-600 dark:text-rose-400 flex items-center justify-center cursor-pointer"
                          title={isEn ? 'Delete Criterion' : 'حذف المعيار'}
                        >
                          <i className="fas fa-trash-alt text-[10px]"></i>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs font-bold text-slate-500">
            {isDirty
              ? isEn
                ? '• Unsaved changes for this category'
                : '• يوجد تعديلات غير محفوظة لهذه الفئة'
              : isEn
              ? `Total criteria: ${draftA.length + draftB.length + draftC.length}`
              : `إجمالي المعايير للفئة: ${draftA.length + draftB.length + draftC.length} (A:${draftA.length} · B:${draftB.length} · C:${draftC.length})`}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer"
            >
              {isEn ? 'Close' : 'إغلاق'}
            </button>
            <button
              type="button"
              onClick={handleSaveTemplate}
              disabled={saving || !isDirty}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black cursor-pointer inline-flex items-center gap-2 shadow-sm"
            >
              <i className={saving ? 'fas fa-spinner fa-spin' : 'fas fa-save'}></i>
              <span>{isEn ? 'Save Category Template' : 'حفظ التعديلات لهذه الفئة'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
