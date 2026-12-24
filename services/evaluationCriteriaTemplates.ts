import { db } from '../firebase';
// @ts-ignore
import { doc, getDoc, onSnapshot, setDoc, deleteField } from 'firebase/firestore';
import {
  JobEvaluationCategory,
  MedicalCriterionItem,
  MedicalStaffEvaluationData,
} from '../types';
import { getJobEvaluationProfile } from '../data/jobEvaluationProfiles';
import { calculateMedicalOverall } from './evaluationService';

const TEMPLATES_DOC_REF = () => doc(db, 'system_sync', 'evaluation_criteria_templates');

export interface CategoryCriteriaOverride {
  domainACriteria: MedicalCriterionItem[];
  domainBCriteria: MedicalCriterionItem[];
  domainCCriteria: MedicalCriterionItem[];
  updatedAt?: string;
  updatedBy?: string;
}

export type AllCriteriaTemplatesMap = Partial<Record<JobEvaluationCategory, CategoryCriteriaOverride>>;

const cloneCriteriaList = (items: MedicalCriterionItem[]): MedicalCriterionItem[] =>
  items.map((c) => ({
    id: c.id,
    code: c.code,
    nameEn: c.nameEn,
    nameAr: c.nameAr,
    rating: c.rating ?? 3,
    evidence: c.evidence || '',
  }));

export const sanitizeCriteriaForTemplate = (items: MedicalCriterionItem[]): MedicalCriterionItem[] =>
  items.map((c) => ({
    id: c.id,
    code: c.code,
    nameEn: c.nameEn.trim(),
    nameAr: c.nameAr.trim(),
    rating: 3,
    evidence: '',
  }));

export const generateNextCriterionCode = (
  prefix: 'A' | 'B' | 'C',
  items: MedicalCriterionItem[]
): string => {
  let maxNum = 0;
  const regex = new RegExp(`^${prefix}(\\d+)$`, 'i');
  items.forEach((item) => {
    const match = (item.code || '').trim().match(regex);
    if (match) {
      const n = parseInt(match[1], 10);
      if (!Number.isNaN(n) && n > maxNum) maxNum = n;
    }
  });
  const next = Math.max(maxNum + 1, items.length + 1);
  return `${prefix}${String(next).padStart(2, '0')}`;
};

export const recalculateMedicalData = (
  data: MedicalStaffEvaluationData
): MedicalStaffEvaluationData => {
  const comp = calculateMedicalOverall(data);
  return {
    ...data,
    domainAPercentage: comp.statsA.percentage,
    domainAWeighted: comp.weightedA,
    domainBPercentage: comp.statsB.percentage,
    domainBWeighted: comp.weightedB,
    domainCPercentage: comp.statsC.percentage,
    domainCWeighted: comp.weightedC,
    isNotFinal: comp.isNotFinal,
    overallPercentage: comp.overallPercentage,
  };
};

export const getEffectiveDomainCriteria = (
  category: JobEvaluationCategory,
  templates: AllCriteriaTemplatesMap
): {
  domainACriteria: MedicalCriterionItem[];
  domainBCriteria: MedicalCriterionItem[];
  domainCCriteria: MedicalCriterionItem[];
  isCustomized: boolean;
} => {
  const override = templates[category];
  if (override && (override.domainACriteria?.length || override.domainBCriteria?.length || override.domainCCriteria?.length)) {
    return {
      domainACriteria: cloneCriteriaList(override.domainACriteria || []),
      domainBCriteria: cloneCriteriaList(override.domainBCriteria || []),
      domainCCriteria: cloneCriteriaList(override.domainCCriteria || []),
      isCustomized: true,
    };
  }
  const prof = getJobEvaluationProfile(category);
  return {
    domainACriteria: cloneCriteriaList(prof.domainACriteria || []),
    domainBCriteria: cloneCriteriaList(prof.domainBCriteria || []),
    domainCCriteria: cloneCriteriaList(prof.domainCCriteria || []),
    isCustomized: false,
  };
};

export const applyTemplateToMedicalData = (
  base: MedicalStaffEvaluationData,
  category: JobEvaluationCategory,
  templates: AllCriteriaTemplatesMap
): MedicalStaffEvaluationData => {
  const effective = getEffectiveDomainCriteria(category, templates);
  return recalculateMedicalData({
    ...base,
    domainACriteria: effective.domainACriteria,
    domainBCriteria: effective.domainBCriteria,
    domainCCriteria: effective.domainCCriteria,
  });
};

export const fetchCriteriaTemplates = async (): Promise<AllCriteriaTemplatesMap> => {
  try {
    const snap = await getDoc(TEMPLATES_DOC_REF());
    if (!snap.exists()) return {};
    return (snap.data() || {}) as AllCriteriaTemplatesMap;
  } catch (err) {
    console.error('Failed to fetch evaluation criteria templates:', err);
    return {};
  }
};

export const subscribeCriteriaTemplates = (
  onUpdate: (templates: AllCriteriaTemplatesMap) => void
): (() => void) => {
  return onSnapshot(
    TEMPLATES_DOC_REF(),
    (snap: any) => {
      if (!snap.exists()) {
        onUpdate({});
        return;
      }
      onUpdate((snap.data() || {}) as AllCriteriaTemplatesMap);
    },
    (err: any) => {
      console.error('Criteria templates subscription error:', err);
    }
  );
};

export const saveCategoryCriteriaTemplate = async (
  category: JobEvaluationCategory,
  payload: {
    domainACriteria: MedicalCriterionItem[];
    domainBCriteria: MedicalCriterionItem[];
    domainCCriteria: MedicalCriterionItem[];
  },
  updatedBy?: string
): Promise<void> => {
  const entry: CategoryCriteriaOverride = {
    domainACriteria: sanitizeCriteriaForTemplate(payload.domainACriteria),
    domainBCriteria: sanitizeCriteriaForTemplate(payload.domainBCriteria),
    domainCCriteria: sanitizeCriteriaForTemplate(payload.domainCCriteria),
    updatedAt: new Date().toISOString(),
    updatedBy: updatedBy || '',
  };
  await setDoc(TEMPLATES_DOC_REF(), { [category]: entry }, { merge: true });
};

export const resetCategoryCriteriaTemplate = async (
  category: JobEvaluationCategory
): Promise<void> => {
  await setDoc(TEMPLATES_DOC_REF(), { [category]: deleteField() }, { merge: true });
};
