import React, { useState } from 'react';
import {
  MedicalCriterionItem,
  MedicalRatingValue,
  MedicalStaffEvaluationData,
  DevelopmentPlanRow,
} from '../../types';
import { MEDICAL_PERFORMANCE_DECISION_OPTIONS, JobEvaluationProfile } from '../../data/jobEvaluationProfiles';
import { calculateMedicalOverall, MedicalDomainStats } from '../../services/evaluationService';
import { generateNextCriterionCode, recalculateMedicalData } from '../../services/evaluationCriteriaTemplates';

interface MedicalStaffEvaluationTabsProps {
  medicalData: MedicalStaffEvaluationData;
  onChange: (updated: MedicalStaffEvaluationData) => void;
  activeTab: 'domainA' | 'domainB' | 'domainC' | 'summary';
  isEn: boolean;
  profile?: JobEvaluationProfile;
  onSaveAsCategoryTemplate?: () => void;
  savingTemplate?: boolean;
}

const RatingButtons: React.FC<{
  value: MedicalRatingValue;
  onSelect: (v: MedicalRatingValue) => void;
}> = ({ value, onSelect }) => {
  const opts: { val: MedicalRatingValue; label: string; activeClass: string }[] = [
    { val: 3, label: '3', activeClass: 'bg-emerald-600 text-white ring-2 ring-emerald-400/50 shadow' },
    { val: 2, label: '2', activeClass: 'bg-blue-600 text-white ring-2 ring-blue-400/50 shadow' },
    { val: 1, label: '1', activeClass: 'bg-rose-600 text-white ring-2 ring-rose-400/50 shadow' },
    { val: 'NA', label: 'N/A', activeClass: 'bg-slate-600 text-white ring-2 ring-slate-400/50 shadow' },
  ];

  return (
    <div className="flex items-center gap-1.5 shrink-0">
      {opts.map((o) => (
        <button
          key={String(o.val)}
          type="button"
          onClick={() => onSelect(o.val)}
          className={`px-2.5 h-8 min-w-[36px] rounded-lg font-black text-xs transition-all cursor-pointer ${
            value === o.val
              ? o.activeClass
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
};

const DomainStatsFooter: React.FC<{
  domainLetter: 'A' | 'B' | 'C';
  stats: MedicalDomainStats;
  isEn: boolean;
}> = ({ domainLetter, stats, isEn }) => (
  <div className="bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-700 p-3 space-y-2 text-xs">
    <div className="grid grid-cols-5 gap-2 text-center">
      <div className="bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200 dark:border-slate-700">
        <div className="text-[10px] text-slate-400 font-bold">Very Good (3)</div>
        <div className="font-black text-emerald-600 dark:text-emerald-400 text-sm">{stats.count3}</div>
      </div>
      <div className="bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200 dark:border-slate-700">
        <div className="text-[10px] text-slate-400 font-bold">Good (2)</div>
        <div className="font-black text-blue-600 dark:text-blue-400 text-sm">{stats.count2}</div>
      </div>
      <div className="bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200 dark:border-slate-700">
        <div className="text-[10px] text-slate-400 font-bold">Poor (1)</div>
        <div className="font-black text-rose-600 dark:text-rose-400 text-sm">{stats.count1}</div>
      </div>
      <div className="bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200 dark:border-slate-700">
        <div className="text-[10px] text-slate-400 font-bold">N/A</div>
        <div className="font-black text-slate-500 text-sm">{stats.countNA}</div>
      </div>
      <div className="bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200 dark:border-slate-700">
        <div className="text-[10px] text-slate-400 font-bold">Applicable (n)</div>
        <div className="font-black text-slate-800 dark:text-white text-sm">{stats.applicableCount}</div>
      </div>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] font-bold text-slate-700 dark:text-slate-300">
      <span>
        Domain {domainLetter}: Points = 3×({stats.count3}) + 2×({stats.count2}) + ({stats.count1}) ={' '}
        <span className="text-blue-600 dark:text-blue-400">{stats.rawPoints}</span> / {stats.maxPoints}
      </span>
      <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-white font-black">
        {stats.percentage !== null ? `${stats.percentage}%` : (isEn ? 'Not final (0 applicable)' : 'غير نهائي (لا يوجد بنود مفعّلة)')}
      </span>
    </div>
  </div>
);

export const MedicalStaffEvaluationTabs: React.FC<MedicalStaffEvaluationTabsProps> = ({
  medicalData,
  onChange,
  activeTab,
  isEn,
  profile,
  onSaveAsCategoryTemplate,
  savingTemplate,
}) => {
  type DomainKey = 'domainACriteria' | 'domainBCriteria' | 'domainCCriteria';
  const [addingDomain, setAddingDomain] = useState<DomainKey | null>(null);
  const [newCode, setNewCode] = useState('');
  const [newNameAr, setNewNameAr] = useState('');
  const [newNameEn, setNewNameEn] = useState('');
  const [newRating, setNewRating] = useState<MedicalRatingValue>(3);

  const computed = calculateMedicalOverall(medicalData);
  const domainATitle = isEn
    ? (medicalData.domainATitleEn || profile?.domainATitleEn || 'QUALITY OF WORK & COMPLIANCE')
    : (medicalData.domainATitleAr || profile?.domainATitleAr || 'جودة العمل والالتزام');
  const domainBTitle = isEn
    ? (medicalData.domainBTitleEn || profile?.domainBTitleEn || 'CLINICAL PERFORMANCE & OUTCOMES')
    : (medicalData.domainBTitleAr || profile?.domainBTitleAr || 'الأداء المهني والمخرجات');
  const domainCTitle = isEn
    ? (medicalData.domainCTitleEn || profile?.domainCTitleEn || 'VALUE-BASED HEALTHCARE (VBHC)')
    : (medicalData.domainCTitleAr || profile?.domainCTitleAr || 'تجربة المريض والقيمة والترشيد');
  const domainBSafeguards = medicalData.domainBSafeguardsEn?.length
    ? medicalData.domainBSafeguardsEn
    : (profile?.domainBSafeguardsEn || [
        'Assess only within current scope and authorized privileges using objective audit data and validated quality measures.',
        'A reported incident or serious outcome is not, by itself, proof of poor individual performance.',
        'Explain each N/A excluded criterion clearly in the justification box below.',
      ]);
  const domainCSafeguards = medicalData.domainCSafeguardsEn?.length
    ? medicalData.domainCSafeguardsEn
    : (profile?.domainCSafeguardsEn || [
        'Specify patient population, period, sample size, and attribution before comparing staff.',
        'Exclude system/payer/upstream issues not attributable to the employee.',
        'Unavailable measures are marked N/A rather than automatically rated as Poor.',
      ]);
  const domainCReviewerLabel =
    medicalData.domainCReviewerLabelEn || profile?.domainCReviewerLabelEn || 'Insurance Director / Delegate';
  const profileBadgeTitle = isEn
    ? (medicalData.profileSubtitleEn || profile?.profileSubtitleEn || 'Staff Performance Profile')
    : (medicalData.profileSubtitleAr || profile?.profileSubtitleAr || 'ملف تقييم الأداء الشامل');

  const updateCriterion = (
    domainKey: DomainKey,
    id: string,
    patch: Partial<MedicalCriterionItem>
  ) => {
    const nextList = medicalData[domainKey].map((item) =>
      item.id === id ? { ...item, ...patch } : item
    );
    onChange(recalculateMedicalData({ ...medicalData, [domainKey]: nextList }));
  };

  const openAddCriterion = (domainKey: DomainKey, letter: 'A' | 'B' | 'C') => {
    if (addingDomain === domainKey) {
      setAddingDomain(null);
      return;
    }
    setAddingDomain(domainKey);
    setNewCode(generateNextCriterionCode(letter, medicalData[domainKey]));
    setNewNameAr('');
    setNewNameEn('');
    setNewRating(3);
  };

  const confirmAddCriterion = (domainKey: DomainKey, letter: 'A' | 'B' | 'C') => {
    const ar = newNameAr.trim();
    const en = newNameEn.trim();
    if (!ar && !en) return;
    const item: MedicalCriterionItem = {
      id: `custom_${letter.toLowerCase()}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      code: newCode.trim() || generateNextCriterionCode(letter, medicalData[domainKey]),
      nameAr: ar || en,
      nameEn: en || ar,
      rating: newRating,
      evidence: '',
    };
    const nextList = [...medicalData[domainKey], item];
    onChange(recalculateMedicalData({ ...medicalData, [domainKey]: nextList }));
    setNewCode(generateNextCriterionCode(letter, nextList));
    setNewNameAr('');
    setNewNameEn('');
    setAddingDomain(null);
  };

  const removeCriterion = (domainKey: DomainKey, id: string) => {
    if (medicalData[domainKey].length <= 1) return;
    const nextList = medicalData[domainKey].filter((item) => item.id !== id);
    onChange(recalculateMedicalData({ ...medicalData, [domainKey]: nextList }));
  };

  const renderInlineAddForm = (domainKey: DomainKey, letter: 'A' | 'B' | 'C') => {
    if (addingDomain !== domainKey) return null;
    return (
      <div className="p-3 bg-blue-50/80 dark:bg-blue-950/30 border-b border-blue-200 dark:border-blue-800 space-y-2">
        <div className="text-[11px] font-black text-blue-900 dark:text-blue-200 flex items-center justify-between">
          <span>
            {isEn ? `Add Criterion to Domain ${letter}` : `إضافة معيار جديد للمحور ${letter}`}
          </span>
          <button
            type="button"
            onClick={() => setAddingDomain(null)}
            className="text-slate-500 hover:text-rose-600 cursor-pointer"
          >
            <i className="fas fa-times"></i>
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input
            type="text"
            value={newCode}
            onChange={(e) => setNewCode(e.target.value)}
            placeholder={isEn ? 'Code' : 'الرمز'}
            className="sm:col-span-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold outline-none focus:ring-2 focus:ring-blue-500"
          />
          <input
            type="text"
            value={newNameAr}
            onChange={(e) => setNewNameAr(e.target.value)}
            placeholder={isEn ? 'Criterion name (Arabic)' : 'اسم المعيار بالعربي'}
            className="sm:col-span-4 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs outline-none focus:ring-2 focus:ring-blue-500"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                confirmAddCriterion(domainKey, letter);
              }
            }}
          />
          <input
            type="text"
            value={newNameEn}
            onChange={(e) => setNewNameEn(e.target.value)}
            placeholder={isEn ? 'Criterion name (English)' : 'اسم المعيار بالإنجليزي (اختياري)'}
            dir="ltr"
            className="sm:col-span-3 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs outline-none focus:ring-2 focus:ring-blue-500"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                confirmAddCriterion(domainKey, letter);
              }
            }}
          />
          <select
            value={String(newRating)}
            onChange={(e) => {
              const v = e.target.value;
              setNewRating(v === 'NA' ? 'NA' : (Number(v) as 1 | 2 | 3));
            }}
            className="sm:col-span-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-1.5 py-1.5 text-xs font-bold outline-none"
          >
            <option value="3">3</option>
            <option value="2">2</option>
            <option value="1">1</option>
            <option value="NA">N/A</option>
          </select>
          <button
            type="button"
            onClick={() => confirmAddCriterion(domainKey, letter)}
            disabled={!newNameAr.trim() && !newNameEn.trim()}
            className="sm:col-span-2 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-black cursor-pointer flex items-center justify-center gap-1"
          >
            <i className="fas fa-plus"></i>
            <span>{isEn ? 'Add' : 'إضافة'}</span>
          </button>
        </div>
      </div>
    );
  };

  const toggleVbhcRec = (rec: 'recognition' | 'rewarding' | 'financial_incentives') => {
    const exists = medicalData.vbhcRecommendations.includes(rec);
    onChange({
      ...medicalData,
      vbhcRecommendations: exists
        ? medicalData.vbhcRecommendations.filter((r) => r !== rec)
        : [...medicalData.vbhcRecommendations, rec],
    });
  };

  const toggleDecision = (id: string) => {
    const exists = medicalData.performanceDecisions.includes(id);
    onChange({
      ...medicalData,
      performanceDecisions: exists
        ? medicalData.performanceDecisions.filter((d) => d !== id)
        : [...medicalData.performanceDecisions, id],
    });
  };

  const addDevRow = () => {
    const row: DevelopmentPlanRow = {
      id: `dp_${Date.now()}`,
      gapOrStrength: '',
      actionRequired: '',
      owner: '',
      targetDate: '',
      followUpKpi: '',
    };
    onChange({ ...medicalData, developmentPlan: [...medicalData.developmentPlan, row] });
  };

  const updateDevRow = (id: string, field: keyof DevelopmentPlanRow, value: string) => {
    onChange({
      ...medicalData,
      developmentPlan: medicalData.developmentPlan.map((r) =>
        r.id === id ? { ...r, [field]: value } : r
      ),
    });
  };

  const removeDevRow = (id: string) => {
    onChange({
      ...medicalData,
      developmentPlan: medicalData.developmentPlan.filter((r) => r.id !== id),
    });
  };

  if (activeTab === 'domainA') {
    return (
      <div className="space-y-4">
        {/* Rating Scale Rules */}
        <div className="bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-xl p-3 text-[11px] space-y-1.5">
          <div className="font-black text-blue-900 dark:text-blue-200 flex items-center gap-2">
            <i className="fas fa-balance-scale"></i>
            <span>
              {isEn
                ? `02 Rating Scale & Application Rules (${profileBadgeTitle})`
                : `مقياس التقييم وقواعد التطبيق (${profileBadgeTitle})`}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            <div className="bg-white dark:bg-slate-900 p-2 rounded-lg border border-emerald-200 dark:border-emerald-800">
              <span className="font-black text-emerald-700 dark:text-emerald-400">3 • VERY GOOD</span>
              <p className="text-[10px] text-slate-500 mt-0.5">Consistently meets/exceeds standard; supported by evidence.</p>
            </div>
            <div className="bg-white dark:bg-slate-900 p-2 rounded-lg border border-blue-200 dark:border-blue-800">
              <span className="font-black text-blue-700 dark:text-blue-400">2 • GOOD</span>
              <p className="text-[10px] text-slate-500 mt-0.5">Generally meets standard; minor improvement needed.</p>
            </div>
            <div className="bg-white dark:bg-slate-900 p-2 rounded-lg border border-rose-200 dark:border-rose-800">
              <span className="font-black text-rose-700 dark:text-rose-400">1 • POOR</span>
              <p className="text-[10px] text-slate-500 mt-0.5">Does not reliably meet standard; documented material gaps.</p>
            </div>
            <div className="bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200 dark:border-slate-700">
              <span className="font-black text-slate-700 dark:text-slate-300">N/A • NOT APPLICABLE</span>
              <p className="text-[10px] text-slate-500 mt-0.5">Outside authorized scope; excluded from denominator.</p>
            </div>
          </div>
        </div>

        {/* Domain A Table */}
        <div className="bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-sm">
          <div className="bg-gradient-to-r from-slate-900 to-blue-950 text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-black text-sm">A. {domainATitle} (Weight: 25%)</h4>
              <p className="text-[11px] text-blue-200">
                {isEn
                  ? `${medicalData.domainACriteria.length} criteria • Normalized independently to 100%`
                  : `المحور الأول (${medicalData.domainACriteria.length} معايير • الوزن 25%)`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openAddCriterion('domainACriteria', 'A')}
                className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-black cursor-pointer inline-flex items-center gap-1"
              >
                <i className="fas fa-plus"></i>
                <span>{isEn ? 'Add Criterion' : 'إضافة معيار'}</span>
              </button>
              {onSaveAsCategoryTemplate && (
                <button
                  type="button"
                  onClick={onSaveAsCategoryTemplate}
                  disabled={savingTemplate}
                  className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                  title={isEn ? 'Save current criteria as default for this category' : 'تثبيت المعايير الحالية كقالب افتراضي لهذه الفئة'}
                >
                  <i className={savingTemplate ? 'fas fa-spinner fa-spin' : 'fas fa-bookmark'}></i>
                  <span className="hidden sm:inline">{isEn ? 'Save as Default' : 'تثبيت للفئة'}</span>
                </button>
              )}
              <span className="px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/40 text-blue-100 font-black text-xs">
                {computed.statsA.percentage !== null ? `${computed.statsA.percentage}% (${computed.weightedA}/25)` : 'Not final'}
              </span>
            </div>
          </div>

          {renderInlineAddForm('domainACriteria', 'A')}

          <div className="divide-y divide-slate-100 dark:divide-slate-800 p-3 space-y-2">
            {medicalData.domainACriteria.map((c) => (
              <div key={c.id} className="pt-2 first:pt-0 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-start gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono font-black text-[11px] shrink-0">
                      {c.code}
                    </span>
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-100 text-xs">{isEn ? c.nameEn : c.nameAr}</p>
                      <p className="text-[11px] text-slate-500">{isEn ? c.nameAr : c.nameEn}</p>
                    </div>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                  <RatingButtons
                    value={c.rating}
                    onSelect={(v) => updateCriterion('domainACriteria', c.id, { rating: v })}
                  />
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={c.evidence || ''}
                      onChange={(e) => updateCriterion('domainACriteria', c.id, { evidence: e.target.value })}
                      placeholder={isEn ? 'Evidence / Ref...' : 'الدليل / المرجع...'}
                      className="w-full sm:w-40 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => removeCriterion('domainACriteria', c.id)}
                      disabled={medicalData.domainACriteria.length <= 1}
                      className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 disabled:opacity-30 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 cursor-pointer"
                      title={isEn ? 'Delete Criterion' : 'حذف المعيار'}
                    >
                      <i className="fas fa-trash-alt text-[10px]"></i>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <DomainStatsFooter domainLetter="A" stats={computed.statsA} isEn={isEn} />
        </div>
      </div>
    );
  }

  if (activeTab === 'domainB') {
    return (
      <div className="space-y-4">
        <div className="bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 rounded-xl p-3 text-[11px] text-indigo-900 dark:text-indigo-200">
          <div className="font-black flex items-center gap-2 mb-1">
            <i className="fas fa-shield-alt"></i>
            <span>{isEn ? 'Safety & Fairness Safeguards' : 'ضوابط التقييم العادل والسلامة المهنية'}</span>
          </div>
          <ul className="list-disc list-inside space-y-0.5 text-[10px]">
            {domainBSafeguards.map((sg, idx) => (
              <li key={idx}>{sg}</li>
            ))}
          </ul>
        </div>

        <div className="bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-sm">
          <div className="bg-gradient-to-r from-slate-900 to-indigo-950 text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-black text-sm">B. {domainBTitle} (Weight: 55%)</h4>
              <p className="text-[11px] text-indigo-200">
                {isEn
                  ? `${medicalData.domainBCriteria.length} criteria • Normalized independently to 100%`
                  : `المحور الثاني (${medicalData.domainBCriteria.length} معايير • الوزن 55%)`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openAddCriterion('domainBCriteria', 'B')}
                className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-black cursor-pointer inline-flex items-center gap-1"
              >
                <i className="fas fa-plus"></i>
                <span>{isEn ? 'Add Criterion' : 'إضافة معيار'}</span>
              </button>
              {onSaveAsCategoryTemplate && (
                <button
                  type="button"
                  onClick={onSaveAsCategoryTemplate}
                  disabled={savingTemplate}
                  className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                  title={isEn ? 'Save current criteria as default for this category' : 'تثبيت المعايير الحالية كقالب افتراضي لهذه الفئة'}
                >
                  <i className={savingTemplate ? 'fas fa-spinner fa-spin' : 'fas fa-bookmark'}></i>
                  <span className="hidden sm:inline">{isEn ? 'Save as Default' : 'تثبيت للفئة'}</span>
                </button>
              )}
              <span className="px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-indigo-100 font-black text-xs">
                {computed.statsB.percentage !== null ? `${computed.statsB.percentage}% (${computed.weightedB}/55)` : 'Not final'}
              </span>
            </div>
          </div>

          {renderInlineAddForm('domainBCriteria', 'B')}

          <div className="divide-y divide-slate-100 dark:divide-slate-800 p-3 space-y-2">
            {medicalData.domainBCriteria.map((c) => (
              <div key={c.id} className="pt-2 first:pt-0 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-start gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono font-black text-[11px] shrink-0">
                      {c.code}
                    </span>
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-100 text-xs">{isEn ? c.nameEn : c.nameAr}</p>
                      <p className="text-[11px] text-slate-500">{isEn ? c.nameAr : c.nameEn}</p>
                    </div>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                  <RatingButtons
                    value={c.rating}
                    onSelect={(v) => updateCriterion('domainBCriteria', c.id, { rating: v })}
                  />
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={c.evidence || ''}
                      onChange={(e) => updateCriterion('domainBCriteria', c.id, { evidence: e.target.value })}
                      placeholder={isEn ? 'Evidence / Ref...' : 'الدليل / المرجع...'}
                      className="w-full sm:w-40 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => removeCriterion('domainBCriteria', c.id)}
                      disabled={medicalData.domainBCriteria.length <= 1}
                      className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 disabled:opacity-30 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 cursor-pointer"
                      title={isEn ? 'Delete Criterion' : 'حذف المعيار'}
                    >
                      <i className="fas fa-trash-alt text-[10px]"></i>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <DomainStatsFooter domainLetter="B" stats={computed.statsB} isEn={isEn} />
        </div>

        {/* N/A / incomplete-evidence justification */}
        <div className="bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3">
          <h4 className="font-bold text-xs text-slate-800 dark:text-slate-200">
            {isEn ? 'N/A / Incomplete-Evidence Justification & Clinical Reviewer' : 'مبررات بنود (N/A) ونقص الأدلة والمراجع السريري'}
          </h4>
          <textarea
            rows={2}
            value={medicalData.domainBJustification || ''}
            onChange={(e) => onChange({ ...medicalData, domainBJustification: e.target.value })}
            placeholder="Criteria IDs and reasons (e.g., B03, B07, B09: No sedation/operative/blood privileges)..."
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2.5 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                Clinical Reviewer / HOD:
              </label>
              <input
                type="text"
                value={medicalData.clinicalReviewerName || ''}
                onChange={(e) => onChange({ ...medicalData, clinicalReviewerName: e.target.value })}
                placeholder={isEn ? 'Name of Clinical Reviewer / HOD' : 'اسم المراجع السريري / رئيس القسم'}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                Review Date:
              </label>
              <input
                type="date"
                value={medicalData.clinicalReviewDate || ''}
                onChange={(e) => onChange({ ...medicalData, clinicalReviewDate: e.target.value })}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs outline-none"
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === 'domainC') {
    return (
      <div className="space-y-4">
        <div className="bg-teal-50/80 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 rounded-xl p-3 text-[11px] text-teal-900 dark:text-teal-200">
          <div className="font-black flex items-center gap-2 mb-1">
            <i className="fas fa-chart-pie"></i>
            <span>{isEn ? 'Data & Attribution Safeguards' : 'ضوابط بيانات القيمة وتجربة المريض'}</span>
          </div>
          <ul className="list-disc list-inside space-y-0.5 text-[10px]">
            {domainCSafeguards.map((sg, idx) => (
              <li key={idx}>{sg}</li>
            ))}
          </ul>
        </div>

        <div className="bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-sm">
          <div className="bg-gradient-to-r from-slate-900 to-teal-950 text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-black text-sm">C. {domainCTitle} (Weight: 20%)</h4>
              <p className="text-[11px] text-teal-200">
                {isEn
                  ? `${medicalData.domainCCriteria.length} criteria • Normalized independently to 100%`
                  : `المحور الثالث (${medicalData.domainCCriteria.length} معايير • الوزن 20%)`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openAddCriterion('domainCCriteria', 'C')}
                className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-black cursor-pointer inline-flex items-center gap-1"
              >
                <i className="fas fa-plus"></i>
                <span>{isEn ? 'Add Criterion' : 'إضافة معيار'}</span>
              </button>
              {onSaveAsCategoryTemplate && (
                <button
                  type="button"
                  onClick={onSaveAsCategoryTemplate}
                  disabled={savingTemplate}
                  className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                  title={isEn ? 'Save current criteria as default for this category' : 'تثبيت المعايير الحالية كقالب افتراضي لهذه الفئة'}
                >
                  <i className={savingTemplate ? 'fas fa-spinner fa-spin' : 'fas fa-bookmark'}></i>
                  <span className="hidden sm:inline">{isEn ? 'Save as Default' : 'تثبيت للفئة'}</span>
                </button>
              )}
              <span className="px-3 py-1 rounded-full bg-teal-500/20 border border-teal-400/40 text-teal-100 font-black text-xs">
                {computed.statsC.percentage !== null ? `${computed.statsC.percentage}% (${computed.weightedC}/20)` : 'Not final'}
              </span>
            </div>
          </div>

          {renderInlineAddForm('domainCCriteria', 'C')}

          <div className="divide-y divide-slate-100 dark:divide-slate-800 p-3 space-y-2">
            {medicalData.domainCCriteria.map((c) => (
              <div key={c.id} className="pt-2 first:pt-0 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-start gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono font-black text-[11px] shrink-0">
                      {c.code}
                    </span>
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-100 text-xs">{isEn ? c.nameEn : c.nameAr}</p>
                      <p className="text-[11px] text-slate-500">{isEn ? c.nameAr : c.nameEn}</p>
                    </div>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                  <RatingButtons
                    value={c.rating}
                    onSelect={(v) => updateCriterion('domainCCriteria', c.id, { rating: v })}
                  />
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={c.evidence || ''}
                      onChange={(e) => updateCriterion('domainCCriteria', c.id, { evidence: e.target.value })}
                      placeholder={isEn ? 'Evidence / Ref...' : 'الدليل / المرجع...'}
                      className="w-full sm:w-40 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] outline-none focus:ring-2 focus:ring-teal-500"
                    />
                    <button
                      type="button"
                      onClick={() => removeCriterion('domainCCriteria', c.id)}
                      disabled={medicalData.domainCCriteria.length <= 1}
                      className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 disabled:opacity-30 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 cursor-pointer"
                      title={isEn ? 'Delete Criterion' : 'حذف المعيار'}
                    >
                      <i className="fas fa-trash-alt text-[10px]"></i>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <DomainStatsFooter domainLetter="C" stats={computed.statsC} isEn={isEn} />
        </div>

        {/* VBHC Recommendations & Sources */}
        <div className="bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3">
          <div>
            <label className="block font-bold text-xs text-slate-800 dark:text-slate-200 mb-2">
              {isEn ? 'Recommendations based on VBHC evaluation:' : 'التوصيات بناءً على تقييم VBHC:'}
            </label>
            <div className="flex flex-wrap gap-3">
              {[
                { id: 'recognition' as const, label: isEn ? 'Recognition' : 'تقدير وتكريم (Recognition)' },
                { id: 'rewarding' as const, label: isEn ? 'Rewarding' : 'مكافأة تشجيعية (Rewarding)' },
                { id: 'financial_incentives' as const, label: isEn ? 'Financial incentives' : 'حوافز مالية (Financial incentives)' },
              ].map((opt) => (
                <label
                  key={opt.id}
                  className={`px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer flex items-center gap-2 transition-all ${
                    medicalData.vbhcRecommendations.includes(opt.id)
                      ? 'bg-teal-50 dark:bg-teal-950/40 border-teal-500 text-teal-800 dark:text-teal-200'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={medicalData.vbhcRecommendations.includes(opt.id)}
                    onChange={() => toggleVbhcRec(opt.id)}
                    className="w-4 h-4 rounded text-teal-600"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                Source / Reporting Period:
              </label>
              <input
                type="text"
                value={medicalData.domainCSourcePeriod || ''}
                onChange={(e) => onChange({ ...medicalData, domainCSourcePeriod: e.target.value })}
                placeholder="e.g., Press Ganey / CHI Q1-Q4"
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                {domainCReviewerLabel}:
              </label>
              <input
                type="text"
                value={medicalData.insuranceDirectorName || ''}
                onChange={(e) => onChange({ ...medicalData, insuranceDirectorName: e.target.value })}
                placeholder={isEn ? `${domainCReviewerLabel} Name` : `اسم (${domainCReviewerLabel})`}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
              N/A Criterion IDs and Reasons:
            </label>
            <textarea
              rows={2}
              value={medicalData.domainCJustification || ''}
              onChange={(e) => onChange({ ...medicalData, domainCJustification: e.target.value })}
              placeholder="e.g., C02: PROMs not captured for radiology outpatient visits..."
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs outline-none"
            />
          </div>
        </div>
      </div>
    );
  }

  // activeTab === 'summary' (03 Scorecard, 04 Decisions & Development Plan, 05 Authorizations)
  return (
    <div className="space-y-5">
      {/* 03 Consolidated Performance Scorecard */}
      <div className="bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-sm">
        <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between">
          <h4 className="font-black text-sm">03 Consolidated Performance Scorecard</h4>
          <span className="text-xs font-bold text-slate-300">
            Overall % = (A × 0.25) + (B × 0.55) + (C × 0.20)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 font-bold text-slate-600 dark:text-slate-300">
              <tr>
                <th className="p-2.5">Domain</th>
                <th className="p-2.5">Dimension</th>
                <th className="p-2.5 text-center">Domain /100%</th>
                <th className="p-2.5 text-center">Overall Weight*</th>
                <th className="p-2.5 text-center">Weighted Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              <tr>
                <td className="p-2.5 font-black">A</td>
                <td className="p-2.5 font-semibold">{domainATitle}</td>
                <td className="p-2.5 text-center font-mono font-bold">
                  {computed.statsA.percentage !== null ? `${computed.statsA.percentage}%` : 'Not final'}
                </td>
                <td className="p-2.5 text-center">25%</td>
                <td className="p-2.5 text-center font-black text-blue-600 dark:text-blue-400">
                  {computed.statsA.percentage !== null ? `${computed.weightedA} / 25` : '—'}
                </td>
              </tr>
              <tr>
                <td className="p-2.5 font-black">B</td>
                <td className="p-2.5 font-semibold">{domainBTitle}</td>
                <td className="p-2.5 text-center font-mono font-bold">
                  {computed.statsB.percentage !== null ? `${computed.statsB.percentage}%` : 'Not final'}
                </td>
                <td className="p-2.5 text-center">55%</td>
                <td className="p-2.5 text-center font-black text-indigo-600 dark:text-indigo-400">
                  {computed.statsB.percentage !== null ? `${computed.weightedB} / 55` : '—'}
                </td>
              </tr>
              <tr>
                <td className="p-2.5 font-black">C</td>
                <td className="p-2.5 font-semibold">{domainCTitle}</td>
                <td className="p-2.5 text-center font-mono font-bold">
                  {computed.statsC.percentage !== null ? `${computed.statsC.percentage}%` : 'Not final'}
                </td>
                <td className="p-2.5 text-center">20%</td>
                <td className="p-2.5 text-center font-black text-teal-600 dark:text-teal-400">
                  {computed.statsC.percentage !== null ? `${computed.weightedC} / 20` : '—'}
                </td>
              </tr>
              <tr className="bg-slate-100 dark:bg-slate-800/80 font-black">
                <td colSpan={3} className="p-3 text-slate-900 dark:text-white">
                  OVERALL PERFORMANCE SCORE
                </td>
                <td className="p-3 text-center">100%</td>
                <td className="p-3 text-center text-base">
                  {computed.isNotFinal ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-xs">
                      Not final
                    </span>
                  ) : (
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {computed.overallPercentage} / 100
                    </span>
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {computed.isNotFinal && (
          <div className="bg-rose-50 dark:bg-rose-950/40 border-t border-rose-200 dark:border-rose-800 px-4 py-2.5 text-[11px] font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <i className="fas fa-exclamation-triangle"></i>
            <span>
              When a whole domain has no valid assessed criteria, mark &ldquo;Not final&rdquo; and escalate; do not silently substitute 0% or reweight.
            </span>
          </div>
        )}
      </div>

      {/* 04 Performance Decisions & Development Plan */}
      <div className="bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-4">
        <div>
          <h4 className="font-black text-sm text-slate-900 dark:text-white mb-2">
            04 Performance Decisions &amp; Development Plan
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {MEDICAL_PERFORMANCE_DECISION_OPTIONS.map((opt) => (
              <label
                key={opt.id}
                className={`p-2.5 rounded-lg border text-xs flex items-start gap-2 cursor-pointer transition-all ${
                  medicalData.performanceDecisions.includes(opt.id)
                    ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-500 text-blue-900 dark:text-blue-200 font-bold'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <input
                  type="checkbox"
                  checked={medicalData.performanceDecisions.includes(opt.id)}
                  onChange={() => toggleDecision(opt.id)}
                  className="w-4 h-4 mt-0.5 rounded text-blue-600 shrink-0"
                />
                <span>{isEn ? opt.labelEn : `${opt.labelAr} (${opt.labelEn})`}</span>
              </label>
            ))}
          </div>

          {medicalData.performanceDecisions.includes('other') && (
            <input
              type="text"
              value={medicalData.otherDecisionText || ''}
              onChange={(e) => onChange({ ...medicalData, otherDecisionText: e.target.value })}
              placeholder="Specify other decision..."
              className="mt-2 w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-xs outline-none"
            />
          )}

          <p className="text-[10px] text-rose-700 dark:text-rose-400 mt-2 font-medium">
            * Subject to relevant medical staff bylaws, credentialing / privileging processes, HR policy and due process; numerical score alone is not a privileges decision.
          </p>
        </div>

        {/* Development Plan Table */}
        <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <span className="font-bold text-xs text-slate-800 dark:text-slate-200">
              {isEn ? 'Action & Development Plan Rows' : 'جدول خطة التطوير والمتابعة (Development Plan)'}
            </span>
            <button
              type="button"
              onClick={addDevRow}
              className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1"
            >
              <i className="fas fa-plus"></i>
              <span>{isEn ? 'Add Row' : 'إضافة صف'}</span>
            </button>
          </div>

          <div className="space-y-2">
            {medicalData.developmentPlan.map((row) => (
              <div
                key={row.id}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 bg-slate-50 dark:bg-slate-800/70 rounded-xl border border-slate-200 dark:border-slate-700 items-center"
              >
                <input
                  type="text"
                  value={row.gapOrStrength}
                  onChange={(e) => updateDevRow(row.id, 'gapOrStrength', e.target.value)}
                  placeholder="Priority gap / strength"
                  className="sm:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs outline-none"
                />
                <input
                  type="text"
                  value={row.actionRequired}
                  onChange={(e) => updateDevRow(row.id, 'actionRequired', e.target.value)}
                  placeholder="Action / support required"
                  className="sm:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs outline-none"
                />
                <input
                  type="text"
                  value={row.owner}
                  onChange={(e) => updateDevRow(row.id, 'owner', e.target.value)}
                  placeholder="Owner"
                  className="sm:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs outline-none"
                />
                <input
                  type="date"
                  value={row.targetDate}
                  onChange={(e) => updateDevRow(row.id, 'targetDate', e.target.value)}
                  className="sm:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs outline-none"
                />
                <div className="sm:col-span-2 flex items-center gap-1.5">
                  <input
                    type="text"
                    value={row.followUpKpi}
                    onChange={(e) => updateDevRow(row.id, 'followUpKpi', e.target.value)}
                    placeholder="Follow-up KPI"
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs outline-none"
                  />
                  {medicalData.developmentPlan.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeDevRow(row.id)}
                      className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 hover:bg-rose-100 flex items-center justify-center shrink-0"
                    >
                      <i className="fas fa-trash-alt text-[10px]"></i>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 05 Authorizations Table */}
      <div className="bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h4 className="font-black text-sm text-slate-900 dark:text-white">
            05 Authorizations &amp; Signatures
          </h4>
          <div className="flex flex-wrap items-center gap-2">
            <label className={`flex items-center gap-1.5 cursor-pointer font-bold text-xs px-3 py-1.5 rounded-lg border transition-all ${
              medicalData.includeSupervisorSignature !== false
                ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-400 text-blue-800 dark:text-blue-200'
                : 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 text-rose-700 dark:text-rose-300'
            }`}>
              <input
                type="checkbox"
                checked={medicalData.includeSupervisorSignature !== false}
                onChange={(e) => onChange({ ...medicalData, includeSupervisorSignature: e.target.checked })}
                className="w-4 h-4 rounded text-blue-600"
              />
              <span>{isEn ? 'Include Supervisor Sig.' : 'تضمين توقيع واسم المشرف'}</span>
            </label>
            <label className={`flex items-center gap-1.5 cursor-pointer font-bold text-xs px-3 py-1.5 rounded-lg border transition-all ${
              medicalData.includeHodSignature !== false
                ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-400 text-indigo-800 dark:text-indigo-200'
                : 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 text-rose-700 dark:text-rose-300'
            }`}>
              <input
                type="checkbox"
                checked={medicalData.includeHodSignature !== false}
                onChange={(e) => onChange({ ...medicalData, includeHodSignature: e.target.checked })}
                className="w-4 h-4 rounded text-indigo-600"
              />
              <span>{isEn ? 'Include HOD / Manager Sig.' : 'تضمين توقيع واسم مدير القسم'}</span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* HOD */}
          <div className={`p-3 rounded-xl border space-y-2 transition-opacity ${
            medicalData.includeHodSignature !== false
              ? 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
              : 'bg-slate-100/50 dark:bg-slate-900/50 border-dashed border-rose-300 opacity-60'
          }`}>
            <div className="flex items-center justify-between">
              <span className="font-black text-xs text-slate-800 dark:text-slate-200">Head of Department (HOD)</span>
              {medicalData.includeHodSignature === false && (
                <span className="text-[10px] font-bold text-rose-600">{isEn ? 'Hidden in Print' : 'مخفي بالطباعة'}</span>
              )}
            </div>
            <input
              type="text"
              disabled={medicalData.includeHodSignature === false}
              value={medicalData.hodName || ''}
              onChange={(e) => onChange({ ...medicalData, hodName: e.target.value })}
              placeholder={isEn ? 'Head of Department Name' : 'اسم مدير القسم'}
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs outline-none disabled:opacity-60"
            />
            <input
              type="date"
              disabled={medicalData.includeHodSignature === false}
              value={medicalData.hodDate || ''}
              onChange={(e) => onChange({ ...medicalData, hodDate: e.target.value })}
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs outline-none disabled:opacity-60"
            />
          </div>

          {/* HR Director */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
            <span className="font-black text-xs text-slate-800 dark:text-slate-200 block">HR Director</span>
            <input
              type="text"
              value={medicalData.hrDirectorName || ''}
              onChange={(e) => onChange({ ...medicalData, hrDirectorName: e.target.value })}
              placeholder="Name"
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs outline-none"
            />
            <input
              type="date"
              value={medicalData.hrDirectorDate || ''}
              onChange={(e) => onChange({ ...medicalData, hrDirectorDate: e.target.value })}
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs outline-none"
            />
          </div>

          {/* Medical Director */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
            <span className="font-black text-xs text-slate-800 dark:text-slate-200 block">Medical Director</span>
            <input
              type="text"
              value={medicalData.medicalDirectorName || ''}
              onChange={(e) => onChange({ ...medicalData, medicalDirectorName: e.target.value })}
              placeholder="Name (e.g., Dr. Ibrahim Tamam)"
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs outline-none"
            />
            <input
              type="date"
              value={medicalData.medicalDirectorDate || ''}
              onChange={(e) => onChange({ ...medicalData, medicalDirectorDate: e.target.value })}
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs outline-none"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
