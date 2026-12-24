import React from 'react';
import { AnnualEvaluation, MedicalCriterionItem } from '../../types';
import { calculateMedicalOverall, MedicalDomainStats } from '../../services/evaluationService';
import { MEDICAL_PERFORMANCE_DECISION_OPTIONS, getJobEvaluationProfile } from '../../data/jobEvaluationProfiles';

interface MedicalStaffPrintPagesProps {
  evaluation: AnnualEvaluation;
  resolvedDeptName: string;
}

const stripDomainPrefix = (title: string, letter: string) => {
  const trimmed = (title || '').trim();
  if (trimmed.toUpperCase().startsWith(`${letter.toUpperCase()} `)) {
    return trimmed.slice(2).trim();
  }
  return trimmed;
};

const Letterhead: React.FC = () => (
  <div className="fixed-print-header flex justify-between items-center pb-2.5 border-b-2 border-slate-900 mb-3">
    <div className="text-left w-[38%] leading-snug font-serif">
      <div className="font-bold text-[14px] text-slate-900">Al Jedaani Group of Hospitals</div>
      <div className="text-[11px] text-slate-700">Kingdom of Saudi Arabia</div>
      <div className="text-[11px] text-slate-700">P.O. Box 7500, Jeddah 21462</div>
    </div>
    <div className="w-[24%] flex justify-center">
      <img
        src="/old-logo.png"
        alt="Al Jedaani Logo"
        className="h-14 w-14 object-contain"
        onError={(e) => {
          (e.target as HTMLImageElement).src = '/logo.png';
        }}
      />
    </div>
    <div className="text-right w-[38%] leading-snug" dir="rtl">
      <div className="font-bold text-[14px] text-slate-900">مجموعة مستشفيات الجدعاني</div>
      <div className="text-[11px] text-slate-700">المملكة العربية السعودية</div>
      <div className="text-[11px] text-slate-700">ص.ب. 7500، جـــــدة 21462</div>
    </div>
  </div>
);

const CheckBoxBox: React.FC<{ checked?: boolean; label?: string }> = ({ checked, label }) => (
  <span className="inline-flex items-center gap-1.5 mr-3">
    <span
      className={`inline-flex items-center justify-center w-4 h-4 border border-slate-900 text-[10.5px] font-black leading-none shrink-0 ${
        checked ? 'bg-slate-900 text-white' : 'bg-white text-transparent'
      }`}
    >
      {checked ? '✓' : ' '}
    </span>
    {label && <span>{label}</span>}
  </span>
);

const DomainCriteriaTable: React.FC<{
  items: MedicalCriterionItem[];
  domainLetter: 'A' | 'B' | 'C';
  stats: MedicalDomainStats;
}> = ({ items, domainLetter, stats }) => (
  <>
    <table className="w-full border-collapse border border-slate-900 text-[10.8px] mb-2">
      <thead>
        <tr className="bg-slate-100 border-b border-slate-900 font-bold text-slate-900">
          <th className="py-1.5 px-1.5 w-10 border-r border-slate-900 text-center">#</th>
          <th className="py-1.5 px-2 border-r border-slate-900 text-left">Criteria</th>
          <th className="py-1.5 px-1 w-8 border-r border-slate-900 text-center">3</th>
          <th className="py-1.5 px-1 w-8 border-r border-slate-900 text-center">2</th>
          <th className="py-1.5 px-1 w-8 border-r border-slate-900 text-center">1</th>
          <th className="py-1.5 px-1 w-10 border-r border-slate-900 text-center">N/A</th>
          <th className="py-1.5 px-2 w-36 text-left">Evidence / Ref.</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.id} className="border-b border-slate-400">
            <td className="py-1 px-1.5 border-r border-slate-900 text-center font-bold">{item.code}</td>
            <td className="py-1 px-2 border-r border-slate-900 text-left leading-snug">{item.nameEn}</td>
            <td className="py-1 px-1 border-r border-slate-900 text-center font-black text-[12px]">
              {item.rating === 3 ? '☑' : '☐'}
            </td>
            <td className="py-1 px-1 border-r border-slate-900 text-center font-black text-[12px]">
              {item.rating === 2 ? '☑' : '☐'}
            </td>
            <td className="py-1 px-1 border-r border-slate-900 text-center font-black text-[12px]">
              {item.rating === 1 ? '☑' : '☐'}
            </td>
            <td className="py-1 px-1 border-r border-slate-900 text-center font-black text-[12px]">
              {item.rating === 'NA' ? '☑' : '☐'}
            </td>
            <td className="py-1 px-2 text-left text-[10px] text-slate-700">{item.evidence || ''}</td>
          </tr>
        ))}
      </tbody>
    </table>

    <table className="w-full border-collapse border border-slate-900 text-[10.8px] mb-1.5 text-center">
      <thead>
        <tr className="bg-slate-100 border-b border-slate-900 font-bold">
          <th className="py-1 px-2 border-r border-slate-900">{domainLetter} - Rating counts</th>
          <th className="py-1 px-2 border-r border-slate-900">Very Good (3)</th>
          <th className="py-1 px-2 border-r border-slate-900">Good (2)</th>
          <th className="py-1 px-2 border-r border-slate-900">Poor (1)</th>
          <th className="py-1 px-2 border-r border-slate-900">N/A</th>
          <th className="py-1 px-2">Applicable (n)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td className="py-1 px-2 border-r border-slate-900 font-semibold">COUNT</td>
          <td className="py-1 px-2 border-r border-slate-900 font-bold">{stats.count3}</td>
          <td className="py-1 px-2 border-r border-slate-900 font-bold">{stats.count2}</td>
          <td className="py-1 px-2 border-r border-slate-900 font-bold">{stats.count1}</td>
          <td className="py-1 px-2 border-r border-slate-900 font-bold">{stats.countNA}</td>
          <td className="py-1 px-2 font-black">{stats.applicableCount}</td>
        </tr>
      </tbody>
    </table>

    <div className="text-[11px] font-bold text-slate-900 mb-2">
      Domain {domainLetter}: Points = 3×(No. of 3s) + 2×(No. of 2s) + (No. of 1s) ={' '}
      <span className="underline px-1">{stats.rawPoints}</span> / (total score applicable{' '}
      <span className="underline px-1">{stats.maxPoints}</span>) × 100 ={' '}
      <span className="underline px-1 font-black">
        {stats.percentage !== null ? `${stats.percentage}%` : 'Not final'}
      </span>
    </div>
  </>
);

const PageFooter: React.FC<{ pageNum: number; title: string }> = ({ pageNum, title }) => (
  <div className="flex justify-between items-center pt-2 mt-2.5 border-t border-slate-300 text-[10px] text-slate-600 font-semibold">
    <span className="uppercase">{title}</span>
    <span>Page {pageNum} of 4</span>
  </div>
);

export const MedicalStaffPrintPages: React.FC<MedicalStaffPrintPagesProps> = ({
  evaluation,
  resolvedDeptName,
}) => {
  const med = evaluation.medicalData!;
  const profile = getJobEvaluationProfile(evaluation.jobCategory);
  const computed = calculateMedicalOverall(med);

  const formTitleEn = med.formTitleEn || profile.formTitleEn;
  const profileSubtitleEn = med.profileSubtitleEn || profile.profileSubtitleEn;
  const isClinical = med.isClinicalMedicalProfile ?? profile.isClinicalMedicalProfile;

  const domainATitleEn = med.domainATitleEn || profile.domainATitleEn;
  const domainBTitleEn = med.domainBTitleEn || profile.domainBTitleEn;
  const domainBSubtitleEn = med.domainBSubtitleEn || profile.domainBSubtitleEn;
  const domainBSafeguardsEn =
    med.domainBSafeguardsEn && med.domainBSafeguardsEn.length > 0
      ? med.domainBSafeguardsEn
      : profile.domainBSafeguardsEn;

  const domainCTitleEn = med.domainCTitleEn || profile.domainCTitleEn;
  const domainCSubtitleEn = med.domainCSubtitleEn || profile.domainCSubtitleEn;
  const domainCSafeguardsEn =
    med.domainCSafeguardsEn && med.domainCSafeguardsEn.length > 0
      ? med.domainCSafeguardsEn
      : profile.domainCSafeguardsEn;
  const domainCReviewerLabelEn = med.domainCReviewerLabelEn || profile.domainCReviewerLabelEn;

  const showSupervisor = med.includeSupervisorSignature !== false;
  const showHod = med.includeHodSignature !== false;

  // Reviewer displayed on Page 2 never falls back to supervisorName if supervisor signature is removed
  const page2ReviewerName =
    med.clinicalReviewerName ||
    (showHod && med.hodName ? med.hodName : '') ||
    (showSupervisor ? evaluation.supervisorName || '' : '');

  const hodSignatureDisplay = med.hodSignature
    ? `✓ ${med.hodSignature}`
    : med.hodName && (evaluation.status !== 'draft' || evaluation.supervisorSigned)
    ? `✓ ${med.hodName}`
    : '';

  return (
    <div dir="ltr" className="text-left font-sans text-slate-900">
      {/* ================= PAGE 1 OF 4 ================= */}
      <div className="eval-page-1 relative">
        <Letterhead />

        <div className="text-center mb-2.5">
          <h1 className="text-[15.5px] font-black tracking-wide uppercase">
            {formTitleEn}
          </h1>
          <div className="text-[11.5px] font-semibold text-slate-700">
            {profileSubtitleEn}
          </div>
        </div>

        {/* 01 Staff / Practitioner and evaluation details */}
        <div className="font-bold text-[12px] mb-1">
          {isClinical ? '01 Practitioner and evaluation details' : '01 Staff member and evaluation details'}
        </div>
        <table className="w-full border-collapse border border-slate-900 text-[11px] mb-2.5">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-900 font-bold">
              <th className="py-1 px-2 border-r border-slate-900 w-1/2 text-left">
                {isClinical ? 'Practitioner details' : 'Staff member details'}
              </th>
              <th className="py-1 px-2 w-1/2 text-left">Administrative details</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-slate-400">
              <td className="py-1 px-2 border-r border-slate-900">
                <span className="font-semibold">{isClinical ? 'Practitioner name:' : 'Employee name:'}</span>{' '}
                <span className="font-bold">{evaluation.employeeName}</span>
              </td>
              <td className="py-1 px-2">
                <span className="font-semibold">Department:</span>{' '}
                <span className="font-bold">{resolvedDeptName}</span>
              </td>
            </tr>
            <tr className="border-b border-slate-400">
              <td className="py-1 px-2 border-r border-slate-900">
                <span className="font-semibold">{isClinical ? 'Specialty:' : 'Job role / Scope:'}</span>{' '}
                <span className="font-bold">{med.specialty || evaluation.position || '—'}</span>
              </td>
              <td className="py-1 px-2">
                <span className="font-semibold">{isClinical ? 'SCFHS number:' : 'Employee ID / License:'}</span>{' '}
                <span className="font-bold">{med.scfhsNumber || evaluation.employeeNumber || '—'}</span>
              </td>
            </tr>
            <tr className="border-b border-slate-400">
              <td className="py-1 px-2 border-r border-slate-900">
                <span className="font-semibold">Evaluation date:</span>{' '}
                <span className="font-bold">{evaluation.evaluationDate}</span>
              </td>
              <td className="py-1 px-2">
                <span className="font-semibold">Evaluation period:</span>{' '}
                <span className="font-bold">{med.evaluationPeriod || `${evaluation.evaluationYear}`}</span>
              </td>
            </tr>
            <tr>
              <td className="py-1 px-2 border-r border-slate-900">
                <span className="font-semibold mr-2">Evaluation purpose:</span>
                <CheckBoxBox checked={med.evaluationPurpose === 'probation'} label="Probation" />
                <CheckBoxBox checked={med.evaluationPurpose === 'annual'} label="Annual" />
                <CheckBoxBox checked={med.evaluationPurpose === 'unplanned'} label="Unplanned" />
              </td>
              <td className="py-1 px-2">
                <span className="font-semibold">Reason (if unplanned):</span>{' '}
                <span>{med.unplannedReason || '—'}</span>
              </td>
            </tr>
          </tbody>
        </table>

        {/* 02 Rating scale & application rules */}
        <div className="font-bold text-[12px] mb-1">02 Rating scale &amp; application rules</div>
        <table className="w-full border-collapse border border-slate-900 text-[10.2px] mb-1">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-900 font-bold">
              <th className="py-0.5 px-2 border-r border-slate-900 w-14 text-center">Rating</th>
              <th className="py-0.5 px-2 border-r border-slate-900 w-28 text-left">Description</th>
              <th className="py-0.5 px-2 text-left">Evidence-based interpretation</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-slate-300">
              <td className="py-0.5 px-2 border-r border-slate-900 text-center font-bold">3</td>
              <td className="py-0.5 px-2 border-r border-slate-900 font-bold">VERY GOOD</td>
              <td className="py-0.5 px-2">Consistently meets/exceeds the expected standard; supported by evidence.</td>
            </tr>
            <tr className="border-b border-slate-300">
              <td className="py-0.5 px-2 border-r border-slate-900 text-center font-bold">2</td>
              <td className="py-0.5 px-2 border-r border-slate-900 font-bold">GOOD</td>
              <td className="py-0.5 px-2">Generally meets the expected standard; minor improvement needed.</td>
            </tr>
            <tr className="border-b border-slate-300">
              <td className="py-0.5 px-2 border-r border-slate-900 text-center font-bold">1</td>
              <td className="py-0.5 px-2 border-r border-slate-900 font-bold">POOR</td>
              <td className="py-0.5 px-2">Does not reliably meet the standard; documented material gaps.</td>
            </tr>
            <tr>
              <td className="py-0.5 px-2 border-r border-slate-900 text-center font-bold">N/A</td>
              <td className="py-0.5 px-2 border-r border-slate-900 font-bold">NOT APPLICABLE</td>
              <td className="py-0.5 px-2">
                {isClinical
                  ? "Outside the practitioner's authorized scope. Document rationale; exclude from denominator."
                  : 'Outside authorized job duties. Document rationale; exclude from denominator.'}
              </td>
            </tr>
          </tbody>
        </table>
        <p className="text-[9.5px] text-rose-700 font-medium mb-2">
          Each applicable criterion has equal weight within its domain. Do not use N/A for missing evidence. Record insufficient evidence separately and complete review before finalizing. One rating per criterion.
        </p>

        {/* Domain A */}
        <div className="font-black text-[12px] uppercase">{domainATitleEn}</div>
        <div className="text-[10px] text-slate-600 mb-1">
          {med.domainACriteria.length} criteria • Domain A score is independently normalized to 100%.
        </div>
        <DomainCriteriaTable items={med.domainACriteria} domainLetter="A" stats={computed.statsA} />

        <PageFooter pageNum={1} title={formTitleEn} />
      </div>

      {/* ================= PAGE 2 OF 4 ================= */}
      <div className="eval-page-2 relative">
        <Letterhead />

        <div className="font-black text-[12px] uppercase">{domainBTitleEn}</div>
        <div className="text-[10px] text-slate-600 mb-0.5">
          {med.domainBCriteria.length} criteria • Domain B score is independently normalized to 100%.
        </div>
        <div className="text-[10px] text-slate-700 mb-1.5">
          {domainBSubtitleEn}
        </div>

        <DomainCriteriaTable items={med.domainBCriteria} domainLetter="B" stats={computed.statsB} />

        <div className="mt-2.5 space-y-1 text-[10px]">
          <div className="font-bold text-[11px]">
            {isClinical ? 'Clinical safety & fairness safeguards' : 'Operational quality & fairness safeguards'}
          </div>
          <ul className="list-disc list-inside space-y-0.5 text-slate-700">
            {domainBSafeguardsEn.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>

        <div className="mt-2.5 border-t border-slate-300 pt-2 text-[10.5px] space-y-1.5">
          <div className="font-bold text-[11px]">N/A / incomplete-evidence justification</div>
          <div className="p-2.5 border border-slate-400 rounded min-h-[44px] bg-slate-50/50 text-[10px]">
            <span className="font-semibold">Criteria IDs and reasons:</span> {med.domainBJustification || '—'}
          </div>
          <div className="flex justify-between pt-1">
            {page2ReviewerName ? (
              <span>
                <span className="font-semibold">{isClinical ? 'Clinical reviewer / HOD:' : 'Reviewer / HOD:'}</span>{' '}
                <span className="font-bold">{page2ReviewerName}</span>
              </span>
            ) : (
              <span />
            )}
            <span>
              <span className="font-semibold">Review date:</span>{' '}
              <span className="font-bold">{med.clinicalReviewDate || evaluation.evaluationDate || '—'}</span>
            </span>
          </div>
        </div>

        <PageFooter pageNum={2} title={formTitleEn} />
      </div>

      {/* ================= PAGE 3 OF 4 ================= */}
      <div className="eval-page-2 relative">
        <Letterhead />

        <div className="font-black text-[12px] uppercase">{domainCTitleEn}</div>
        <div className="text-[10px] text-slate-600 mb-0.5">
          {med.domainCCriteria.length} criteria • Domain C score is independently normalized to 100%.
        </div>
        <div className="text-[10px] text-slate-700 mb-1.5">
          {domainCSubtitleEn}
        </div>

        <DomainCriteriaTable items={med.domainCCriteria} domainLetter="C" stats={computed.statsC} />

        <div className="text-[10.8px] font-bold my-2">
          <span className="mr-3">Recommendations based on Domain C evaluation:</span>
          <CheckBoxBox checked={med.vbhcRecommendations.includes('recognition')} label="Recognition" />
          <CheckBoxBox checked={med.vbhcRecommendations.includes('rewarding')} label="Rewarding" />
          <CheckBoxBox checked={med.vbhcRecommendations.includes('financial_incentives')} label="Financial incentives" />
        </div>

        <div className="mt-2.5 space-y-1 text-[10px]">
          <div className="font-bold text-[11px]">Domain C data &amp; attribution safeguards</div>
          <ul className="list-disc list-inside space-y-0.5 text-slate-700">
            {domainCSafeguardsEn.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>

        <div className="mt-2.5 border-t border-slate-300 pt-2 text-[10.5px] space-y-1.5">
          <div className="font-bold text-[11px]">Evidence sources / N/A justifications</div>
          <div className="text-[10px]">
            <span className="font-semibold">Source / reporting period:</span> {med.domainCSourcePeriod || '—'}
          </div>
          <div className="p-2.5 border border-slate-400 rounded min-h-[42px] bg-slate-50/50 text-[10px]">
            <span className="font-semibold">N/A criterion IDs and reasons:</span> {med.domainCJustification || '—'}
          </div>
          <div className="flex justify-between pt-1">
            {showHod ? (
              <span>
                <span className="font-semibold">HOD:</span>{' '}
                <span className="font-bold">{med.domainCHodName || med.hodName || '—'}</span>
              </span>
            ) : (
              <span />
            )}
            <span>
              <span className="font-semibold">{domainCReviewerLabelEn}:</span>{' '}
              <span className="font-bold">{med.insuranceDirectorName || '—'}</span>
            </span>
          </div>
        </div>

        <PageFooter pageNum={3} title={formTitleEn} />
      </div>

      {/* ================= PAGE 4 OF 4 ================= */}
      <div className="eval-page-2 relative">
        <Letterhead />

        {/* 03 Consolidated performance scorecard */}
        <div className="font-bold text-[12px] mb-0.5">03 Consolidated performance scorecard</div>
        <div className="text-[10px] text-slate-600 mb-1.5">
          Each Domain A, B and C is independently calculated out of 100% before applying the overall weight.
        </div>

        <table className="w-full border-collapse border border-slate-900 text-[11px] mb-2">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-900 font-bold">
              <th className="py-1 px-2 border-r border-slate-900 w-14 text-center">Domain</th>
              <th className="py-1 px-2 border-r border-slate-900 text-left">Dimension</th>
              <th className="py-1 px-2 border-r border-slate-900 w-24 text-center">Domain /100%</th>
              <th className="py-1 px-2 border-r border-slate-900 w-24 text-center">Overall weight*</th>
              <th className="py-1 px-2 w-24 text-center">Weighted points</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-slate-400">
              <td className="py-1 px-2 border-r border-slate-900 text-center font-bold">A</td>
              <td className="py-1 px-2 border-r border-slate-900">{stripDomainPrefix(domainATitleEn, 'A')}</td>
              <td className="py-1 px-2 border-r border-slate-900 text-center font-bold">
                {computed.statsA.percentage !== null ? `${computed.statsA.percentage}%` : 'Not final'}
              </td>
              <td className="py-1 px-2 border-r border-slate-900 text-center">25%</td>
              <td className="py-1 px-2 text-center font-bold">
                {computed.statsA.percentage !== null ? `${computed.weightedA} /25` : '—'}
              </td>
            </tr>
            <tr className="border-b border-slate-400">
              <td className="py-1 px-2 border-r border-slate-900 text-center font-bold">B</td>
              <td className="py-1 px-2 border-r border-slate-900">{stripDomainPrefix(domainBTitleEn, 'B')}</td>
              <td className="py-1 px-2 border-r border-slate-900 text-center font-bold">
                {computed.statsB.percentage !== null ? `${computed.statsB.percentage}%` : 'Not final'}
              </td>
              <td className="py-1 px-2 border-r border-slate-900 text-center">55%</td>
              <td className="py-1 px-2 text-center font-bold">
                {computed.statsB.percentage !== null ? `${computed.weightedB} /55` : '—'}
              </td>
            </tr>
            <tr className="border-b border-slate-900">
              <td className="py-1 px-2 border-r border-slate-900 text-center font-bold">C</td>
              <td className="py-1 px-2 border-r border-slate-900">{stripDomainPrefix(domainCTitleEn, 'C')}</td>
              <td className="py-1 px-2 border-r border-slate-900 text-center font-bold">
                {computed.statsC.percentage !== null ? `${computed.statsC.percentage}%` : 'Not final'}
              </td>
              <td className="py-1 px-2 border-r border-slate-900 text-center">20%</td>
              <td className="py-1 px-2 text-center font-bold">
                {computed.statsC.percentage !== null ? `${computed.weightedC} /20` : '—'}
              </td>
            </tr>
            <tr className="bg-slate-100 font-black">
              <td colSpan={3} className="py-1.5 px-2 border-r border-slate-900 text-right">
                OVERALL PERFORMANCE SCORE
              </td>
              <td className="py-1.5 px-2 border-r border-slate-900 text-center">100%</td>
              <td className="py-1.5 px-2 text-center">
                {computed.isNotFinal ? 'Not final' : `${computed.overallPercentage} /100`}
              </td>
            </tr>
          </tbody>
        </table>
        <div className="text-[10px] text-slate-700 mb-2.5">
          <div>* Domain weights: A = 25%, B = 55%, C = 20%. Overall % = (A × 0.25) + (B × 0.55) + (C × 0.20)</div>
          <div className="text-[9.5px] text-rose-700">
            When a whole domain has no valid assessed criteria, mark &ldquo;Not final&rdquo; and escalate; do not silently substitute 0% or reweight.
          </div>
        </div>

        {/* 04 Performance decisions & development plan */}
        <div className="font-bold text-[12px] mb-1">04 Performance decisions &amp; development plan</div>
        <div className="text-[10.2px] leading-relaxed mb-1.5">
          {MEDICAL_PERFORMANCE_DECISION_OPTIONS.map((opt) => (
            <span key={opt.id} className="inline-flex items-center mr-3 mb-0.5">
              <CheckBoxBox
                checked={med.performanceDecisions.includes(opt.id)}
                label={
                  opt.id === 'other' && med.otherDecisionText
                    ? `Other: ${med.otherDecisionText}`
                    : opt.labelEn
                }
              />
            </span>
          ))}
        </div>
        <p className="text-[9.2px] text-rose-700 mb-2">
          {isClinical
            ? '* Subject to relevant medical staff bylaws, credentialing / privileging processes, HR policy and due process; numerical score alone is not a privileges decision.'
            : '* Subject to Al Jedaani Hospital HR policy, approved job description standards and due process.'}
        </p>

        <table className="w-full border-collapse border border-slate-900 text-[10.2px] mb-3">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-900 font-bold">
              <th className="py-1 px-1.5 border-r border-slate-900 text-left">Priority performance gap / strength</th>
              <th className="py-1 px-1.5 border-r border-slate-900 text-left">Action / support required</th>
              <th className="py-1 px-1.5 border-r border-slate-900 w-24 text-left">Owner</th>
              <th className="py-1 px-1.5 border-r border-slate-900 w-20 text-left">Target date</th>
              <th className="py-1 px-1.5 w-28 text-left">Follow-up KPI</th>
            </tr>
          </thead>
          <tbody>
            {(med.developmentPlan && med.developmentPlan.length > 0
              ? med.developmentPlan
              : [{ id: 'empty', gapOrStrength: '', actionRequired: '', owner: '', targetDate: '', followUpKpi: '' }]
            ).map((row) => (
              <tr key={row.id} className="border-b border-slate-300 h-5">
                <td className="py-1 px-1.5 border-r border-slate-900">{row.gapOrStrength || ''}</td>
                <td className="py-1 px-1.5 border-r border-slate-900">{row.actionRequired || ''}</td>
                <td className="py-1 px-1.5 border-r border-slate-900">{row.owner || ''}</td>
                <td className="py-1 px-1.5 border-r border-slate-900">{row.targetDate || ''}</td>
                <td className="py-1 px-1.5">{row.followUpKpi || ''}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Strength & Weakness Summary if filled */}
        {(evaluation.strengthPoints || evaluation.weaknessPoints) && (
          <div className="grid grid-cols-2 gap-2 mb-2 text-[8.5px]">
            <div className="border border-slate-400 p-1.5 rounded bg-slate-50/50">
              <span className="font-bold">Strengths: </span>
              {evaluation.strengthPoints || '—'}
            </div>
            <div className="border border-slate-400 p-1.5 rounded bg-slate-50/50">
              <span className="font-bold">Improvement Notes: </span>
              {evaluation.weaknessPoints || '—'}
            </div>
          </div>
        )}

        {/* 05 Acknowledgement & authorizations */}
        <div className="font-bold text-[12px] mb-1">05 Acknowledgement &amp; authorizations</div>
        <div className="text-[10.8px] mb-1.5">
          <span className="font-semibold mr-2">Employee:</span>
          <CheckBoxBox
            checked={evaluation.employeeSigned && evaluation.employeeObjectionStatus === 'none'}
            label="I acknowledge the result"
          />
          <CheckBoxBox
            checked={evaluation.employeeSigned && evaluation.employeeObjectionStatus === 'has_objections'}
            label="I have objections / comments (specify below)."
          />
        </div>
        <div className="text-[10.2px] border border-slate-400 p-2 min-h-[36px] mb-2 bg-slate-50/50">
          <span className="font-semibold">Employee comments: </span>
          {evaluation.employeeComments || ''}
        </div>
        <div className="text-[10.8px] font-semibold mb-2">
          Employee name and signature:{' '}
          <span className="font-bold italic text-blue-900 ml-2">
            {evaluation.employeeSigned
              ? `✓ ${evaluation.employeeSignature || evaluation.employeeName} (${evaluation.employeeSignedDate || ''})`
              : '__________________________________________'}
          </span>
        </div>

        <table className="w-full border-collapse border border-slate-900 text-[10.8px]">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-900 font-bold text-center">
              <th className="py-1 px-2 border-r border-slate-900 w-1/4">Role</th>
              <th className="py-1 px-2 border-r border-slate-900 w-1/3">Name</th>
              <th className="py-1 px-2 border-r border-slate-900 w-1/4">Signature</th>
              <th className="py-1 px-2">Date</th>
            </tr>
          </thead>
          <tbody>
            {showSupervisor && (
              <tr className="border-b border-slate-400">
                <td className="py-1 px-2 border-r border-slate-900 text-center font-semibold">Department Supervisor</td>
                <td className="py-1 px-2 border-r border-slate-900 text-center font-bold">
                  {evaluation.supervisorName || ''}
                </td>
                <td className="py-1 px-2 border-r border-slate-900 text-center italic text-blue-900 font-bold">
                  {evaluation.supervisorSigned && evaluation.supervisorName ? `✓ ${evaluation.supervisorName}` : ''}
                </td>
                <td className="py-1 px-2 text-center">{evaluation.supervisorSignatureDate || ''}</td>
              </tr>
            )}
            {showHod && (
              <tr className="border-b border-slate-400">
                <td className="py-1 px-2 border-r border-slate-900 text-center font-semibold">Head of Department</td>
                <td className="py-1 px-2 border-r border-slate-900 text-center font-bold">
                  {med.hodName || ''}
                </td>
                <td className="py-1 px-2 border-r border-slate-900 text-center italic text-blue-900 font-bold">
                  {hodSignatureDisplay}
                </td>
                <td className="py-1 px-2 text-center">{med.hodDate || ''}</td>
              </tr>
            )}
            <tr className="border-b border-slate-400">
              <td className="py-1 px-2 border-r border-slate-900 text-center font-semibold">HR Director</td>
              <td className="py-1 px-2 border-r border-slate-900 text-center font-bold">{med.hrDirectorName || ''}</td>
              <td className="py-1 px-2 border-r border-slate-900 text-center">{med.hrDirectorSignature || ''}</td>
              <td className="py-1 px-2 text-center">{med.hrDirectorDate || ''}</td>
            </tr>
            <tr>
              <td className="py-1 px-2 border-r border-slate-900 text-center font-semibold">
                {isClinical ? 'Medical Director' : 'Hospital Director'}
              </td>
              <td className="py-1 px-2 border-r border-slate-900 text-center font-bold">{med.medicalDirectorName || ''}</td>
              <td className="py-1 px-2 border-r border-slate-900 text-center">{med.medicalDirectorSignature || ''}</td>
              <td className="py-1 px-2 text-center">{med.medicalDirectorDate || ''}</td>
            </tr>
          </tbody>
        </table>

        <PageFooter pageNum={4} title={formTitleEn} />
      </div>
    </div>
  );
};
