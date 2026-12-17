import { AppraisalCriterion, MedicalCriterionItem, MedicalStaffEvaluationData } from '../types';
import { getJobEvaluationProfile } from '../data/jobEvaluationProfiles';

export const getDefaultSection1Criteria = (): AppraisalCriterion[] =>
  getJobEvaluationProfile('other').section1Criteria.map(c => ({ ...c }));

export const getDefaultSection2Criteria = (): AppraisalCriterion[] =>
  getJobEvaluationProfile('other').section2Criteria.map(c => ({ ...c }));

export const getDefaultSection3Criteria = (): AppraisalCriterion[] =>
  getJobEvaluationProfile('other').section3Criteria.map(c => ({ ...c }));

export const getCriteriaForJobCategory = (category?: string) => {
  const profile = getJobEvaluationProfile(category);
  return {
    profile,
    section1: profile.section1Criteria.map(c => ({ ...c })),
    section2: profile.section2Criteria.map(c => ({ ...c })),
    section3: profile.section3Criteria.map(c => ({ ...c })),
  };
};

export interface MedicalDomainStats {
  count3: number;
  count2: number;
  count1: number;
  countNA: number;
  applicableCount: number;
  rawPoints: number;
  maxPoints: number;
  percentage: number | null; // null when applicableCount === 0
}

export const calculateMedicalDomainStats = (items: MedicalCriterionItem[]): MedicalDomainStats => {
  let count3 = 0;
  let count2 = 0;
  let count1 = 0;
  let countNA = 0;

  items.forEach(item => {
    if (item.rating === 3) count3++;
    else if (item.rating === 2) count2++;
    else if (item.rating === 1) count1++;
    else countNA++;
  });

  const applicableCount = count3 + count2 + count1;
  const rawPoints = 3 * count3 + 2 * count2 + count1;
  const maxPoints = applicableCount * 3;
  const percentage =
    applicableCount > 0 ? Math.round((rawPoints / maxPoints) * 1000) / 10 : null;

  return {
    count3,
    count2,
    count1,
    countNA,
    applicableCount,
    rawPoints,
    maxPoints,
    percentage,
  };
};

export const calculateMedicalOverall = (data: MedicalStaffEvaluationData) => {
  const statsA = calculateMedicalDomainStats(data.domainACriteria || []);
  const statsB = calculateMedicalDomainStats(data.domainBCriteria || []);
  const statsC = calculateMedicalDomainStats(data.domainCCriteria || []);

  const isNotFinal =
    statsA.percentage === null ||
    statsB.percentage === null ||
    statsC.percentage === null;

  const pctA = statsA.percentage ?? 0;
  const pctB = statsB.percentage ?? 0;
  const pctC = statsC.percentage ?? 0;

  const weightedA = Math.round(pctA * 0.25 * 10) / 10;
  const weightedB = Math.round(pctB * 0.55 * 10) / 10;
  const weightedC = Math.round(pctC * 0.2 * 10) / 10;

  const overallPercentage = isNotFinal
    ? 0
    : Math.round((pctA * 0.25 + pctB * 0.55 + pctC * 0.2) * 10) / 10;

  return {
    statsA,
    statsB,
    statsC,
    weightedA,
    weightedB,
    weightedC,
    isNotFinal,
    overallPercentage,
  };
};

export const calculateRatingGrade = (totalScore: number): 'excellent' | 'very_good' | 'good' | 'fair' | 'poor' => {
  if (totalScore >= 90) return 'excellent';
  if (totalScore >= 80) return 'very_good';
  if (totalScore >= 70) return 'good';
  if (totalScore >= 60) return 'fair';
  return 'poor';
};

export const getRatingGradeLabel = (grade: 'excellent' | 'very_good' | 'good' | 'fair' | 'poor', isAr: boolean) => {
  switch (grade) {
    case 'excellent':
      return { label: isAr ? 'ممتاز (90 - 100)' : 'Excellent (90 - 100)', color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800' };
    case 'very_good':
      return { label: isAr ? 'جيد جداً (80 - 89)' : 'Very Good (80 - 89)', color: 'text-blue-600 dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800' };
    case 'good':
      return { label: isAr ? 'جيد (70 - 79)' : 'Good (70 - 79)', color: 'text-teal-600 dark:text-teal-400', bg: 'bg-teal-50 dark:bg-teal-950/40 border-teal-300 dark:border-teal-800' };
    case 'fair':
      return { label: isAr ? 'مقبول (60 - 69)' : 'Fair (60 - 69)', color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800' };
    case 'poor':
      return { label: isAr ? 'ضعيف (0 - 59)' : 'Poor (0 - 59)', color: 'text-rose-600 dark:text-rose-400', bg: 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800' };
  }
};

