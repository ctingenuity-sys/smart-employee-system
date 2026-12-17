import {
  AppraisalCriterion,
  JobEvaluationCategory,
  MedicalCriterionItem,
  MedicalRatingValue,
  MedicalStaffEvaluationData,
  User,
} from '../types';

export interface JobEvaluationProfile {
  category: JobEvaluationCategory;
  labelAr: string;
  labelEn: string;
  badgeColor: string;
  icon: string;
  evaluationModel: 'standard' | 'medical_staff';
  isClinicalMedicalProfile?: boolean;
  formTitleEn: string;
  formTitleAr: string;
  profileSubtitleEn: string;
  profileSubtitleAr: string;
  jobDescriptionAr: string;
  jobDescriptionEn: string;
  keyDutiesAr: string[];
  keyDutiesEn: string[];

  domainATitleEn: string;
  domainATitleAr: string;
  domainACriteria: MedicalCriterionItem[];

  domainBTitleEn: string;
  domainBTitleAr: string;
  domainBSubtitleEn: string;
  domainBSafeguardsEn: string[];
  domainBCriteria: MedicalCriterionItem[];
  domainBDefaultJustification?: string;

  domainCTitleEn: string;
  domainCTitleAr: string;
  domainCSubtitleEn: string;
  domainCSafeguardsEn: string[];
  domainCReviewerLabelEn?: string;
  domainCCriteria: MedicalCriterionItem[];
  domainCDefaultJustification?: string;

  section1TitleAr?: string;
  section1TitleEn?: string;
  section2TitleAr?: string;
  section2TitleEn?: string;
  section3TitleAr?: string;
  section3TitleEn?: string;
  section1Criteria: AppraisalCriterion[];
  section2Criteria: AppraisalCriterion[];
  section3Criteria: AppraisalCriterion[];
  customStrengths?: { id: string; textAr: string; textEn: string }[];
  customImprovements?: { id: string; textAr: string; textEn: string }[];
}

const mk = (
  code: string,
  nameEn: string,
  nameAr: string,
  rating: MedicalRatingValue = 3
): MedicalCriterionItem => ({
  id: code,
  code,
  nameEn,
  nameAr,
  rating,
  evidence: '',
});

export const MEDICAL_DOMAIN_A_DEFAULT: MedicalCriterionItem[] = [
  mk('A01', 'Compliance with organizational values', 'الالتزام بالقيم التنظيمية للمنشأة'),
  mk('A02', 'Compliance with MOH ethics of healthcare practice', 'الالتزام بأخلاقيات الممارسة الصحية لوزارة الصحة'),
  mk('A03', 'Compliance with policies, procedures, clinical guidelines and evidence-based practice', 'الالتزام بالسياسات والإجراءات والأدلة السريرية والممارسة المبنية على البراهين'),
  mk('A04', 'Compliance with Infection Prevention and Control / Hand Hygiene', 'الالتزام بمعايير مكافحة العدوى ونظافة الأيدي'),
  mk('A05', 'Contribution to quality improvement projects and/or research', 'المساهمة في مشاريع تحسين الجودة و/أو الأبحاث العلمية'),
  mk('A06', 'Active participation in departmental / committee meetings', 'المشاركة الفعالة في اجتماعات القسم واللجان الطبية'),
  mk('A07', 'Responding to on-calls - Timely response to assigned on-call responsibilities (where applicable)', 'الاستجابة للمناوبات والاستدعاءات (On-Call) في الوقت المحدد'),
  mk('A08', 'Communication and rapport with patients and families; verified patient complaints', 'التواصل المهني مع المرضى وذويهم ومستوى الشكاوى المثبتة'),
];

export const MEDICAL_DOMAIN_B_DEFAULT: MedicalCriterionItem[] = [
  mk('B01', 'Assessment of patients: proper assessment - diagnostic accuracy, appropriateness and effectiveness of the plan of care', 'تقييم المرضى: دقة التقييم والتشخيص وملاءمة وفعالية الخطة العلاجية'),
  mk('B02', 'Adverse events: validated findings, prevention and response', 'الأحداث الضارة: النتائج الموثقة والوقاية وسرعة الاستجابة'),
  mk('B03', 'Moderate / deep sedation practices (if privileged and applicable)', 'ممارسات التخدير الواعي/العميق (حسب الصلاحيات السريرية المعتمدة)', 'NA'),
  mk('B04', 'Quality and completeness of medical records', 'جودة واكتمال التوثيق في السجلات والتقارير الطبية'),
  mk('B05', 'Medication safety and verified clinician-attributable medication errors', 'سلامة الأدوية والأخطاء الدوائية المنسوبة للممارس'),
  mk('B06', 'Sentinel events findings and documented safety response (if relevant)', 'نتائج الأحداث الجسيمة والاستجابة الوقائية الموثقة (إن وجدت)', 'NA'),
  mk('B07', 'Outcomes of high-risk procedures / surgeries (risk-adjusted where feasible)', 'مخرجات الإجراءات التداخلية/العمليات عالية الخطورة', 'NA'),
  mk('B08', 'Morbidity and mortality review: quality of care and improvement actions', 'مراجعة المراضة والوفيات: جودة الرعاية وإجراءات التحسين'),
  mk('B09', 'Appropriate blood and blood-product utilization', 'الاستخدام الرشيد والمناسب للدم ومشتقاته (إن وجد)', 'NA'),
  mk('B10', 'Discrepancies between preoperative and postoperative pathology diagnoses (if applicable)', 'التباين بين التشخيص قبل وبعد الإجراء/الباثولوجي (إن وجد)', 'NA'),
  mk('B11', 'Appropriateness of admissions from ER and outpatient department', 'ملاءمة قرارات التنويم والتحويل من الطوارئ والعيادات الخارجية'),
];

export const MEDICAL_DOMAIN_C_DEFAULT: MedicalCriterionItem[] = [
  mk('C01', 'Compliance with applicable CHI guidelines', 'الالتزام بأدلة وإرشادات مجلس الضمان الصحي (CHI)'),
  mk('C02', 'PROMs | PROMs results compared with relevant risk-adjusted peers (where available)', 'مخرجات المرضى المبلغة (PROMs) مقارنة بالأقران', 'NA'),
  mk('C03', 'PREMs | Press Ganey patient-experience survey results (where attributable)', 'نتائج استبيانات تجربة المريض (Press Ganey)'),
  mk('C04', 'PREMs | Internal patient-experience survey results (where attributable)', 'نتائج استبيان تجربة المريض الداخلي'),
  mk('C05', 'PREMs | Verified attributable feedback from Google Reviews', 'التقييمات الموثقة والمنسوبة للطبيب عبر Google Reviews'),
  mk('C06', 'PREMs | Validated attributable patient complaints and resolution quality', 'شكاوى المرضى المثبتة وجودة معالجتها وإغلاقها'),
  mk('C07', 'Insurance | Clinician-attributable preauthorization rejection rate', 'التأمين | نسبة رفض الموافقات المسبقة المنسوبة للطبيب'),
  mk('C08', 'Insurance | Clinician-attributable claims rejection rate', 'التأمين | نسبة رفض المطالبات المنسوبة للطبيب'),
  mk('C09', 'Resource use | Appropriate utilization; prevention of fraud, waste and abuse', 'ترشيد الموارد الطبية ومنع الهدر وسوء الاستخدام (FWA)'),
];

const RADIOLOGIST_DOMAIN_A: MedicalCriterionItem[] = [
  mk('A01', 'Compliance with organizational values & professional integrity', 'الالتزام بالقيم التنظيمية والنزاهة المهنية'),
  mk('A02', 'Compliance with MOH & NRRC medical/radiology practice ethics', 'الالتزام بأخلاقيات الممارسة الطبية ولوائح وزارة الصحة والرقابة النووية'),
  mk('A03', 'Compliance with ACR/ESR diagnostic imaging guidelines & ALARA justification', 'الالتزام بالأدلة الإشعاعية المعتمدة ومبررات الفحوصات ومبدأ ALARA'),
  mk('A04', 'Compliance with Infection Prevention and Control / Hand Hygiene (esp. US & interventional)', 'الالتزام بمكافحة العدوى ونظافة الأيدي (خصوصاً بالسونار والتداخلية)'),
  mk('A05', 'Contribution to peer-review audits, QI projects, and CME/research', 'المساهمة في مراجعة الأقران ومشاريع تحسين الجودة والتعليم المستمر'),
  mk('A06', 'Active participation in multidisciplinary tumor/clinical boards & dept. meetings', 'المشاركة الفعالة في اللجان السريرية واجتماعات القسم'),
  mk('A07', 'Timely response to STAT/ER coverage, on-call shifts & urgent tele-consults', 'سرعة الاستجابة لحالات الطوارئ (STAT) والمناوبات والاستدعاءات'),
  mk('A08', 'Effective communication with clinicians, patients & families; minimal complaints', 'التواصل المهني مع الأطباء والمرضى وذويهم وجودة التعامل'),
];

const RADIOLOGIST_DOMAIN_B: MedicalCriterionItem[] = [
  mk('B01', 'Diagnostic interpretation accuracy across assigned modalities (CT, MRI, US, X-Ray)', 'دقة التفسير والتشخيص الإشعاعي لمختلف الفحوصات الموكلة'),
  mk('B02', 'Critical findings communication: prompt verbal/documented notification to referring MD', 'الإبلاغ الفوري والموثق للنتائج الحرجة للأطباء المعالجين'),
  mk('B03', 'Structured reporting completeness, clarity, measurements & actionable impressions', 'جودة واكتمال التقارير الطبية ووضوح التوصيات التشخيصية'),
  mk('B04', 'Peer review concordance / minimal major diagnostic discrepancy rate', 'نسبة التوافق في مراجعة الأقران وانخفاض التباين التشخيصي'),
  mk('B05', 'Protocoling & contrast appropriateness (eGFR/allergy screening, dose justification)', 'دقة اعتماد البروتوكولات وسلامة الصبغات الوريدية وفحص الوظائف'),
  mk('B06', 'Ultrasound hands-on scanning & interventional biopsy/drainage safety (where privileged)', 'مهارة فحوصات السونار والإجراءات التداخلية وسلامة المرضى (إن وجدت)', 'NA'),
  mk('B07', 'Adverse contrast reactions & emergency escalation management', 'إدارة تفاعلات الصبغة والأحداث الضارة وسرعة التدخل الطبي'),
  mk('B08', 'Timely report Turnaround Time (TAT) for STAT, Inpatient & Outpatient exams', 'الالتزام بالزمن القياسي لإصدار التقارير (TAT) للطوارئ والعيادات'),
  mk('B09', 'Moderation / deep sedation supervision during imaging procedures (if applicable)', 'الإشراف على التخدير الواعي أثناء الفحوصات التخصصية (إن وجد)', 'NA'),
  mk('B10', 'Sentinel event prevention & clinical follow-up recommendation compliance', 'الوقاية من الأحداث الجسيمة ومتابعة التوصيات السريرية الحرجة'),
];

const RADIOLOGIST_DOMAIN_C: MedicalCriterionItem[] = [
  mk('C01', 'Compliance with CHI medical necessity guidelines for advanced imaging (CT/MRI)', 'الالتزام بضوابط مجلس الضمان الصحي (CHI) لمبررات الفحوصات المتقدمة'),
  mk('C02', 'PROMs / Clinical utility feedback from referring specialties', 'الأثر التشخيصي وتقييم الأطباء المحيلين لجودة التقارير', 'NA'),
  mk('C03', 'PREMs | Press Ganey / outpatient radiology experience feedback (US & interventional)', 'نتائج استبيانات تجربة المريض (Press Ganey) لفحوصات الأشعة'),
  mk('C04', 'PREMs | Internal patient-experience & comfort survey results', 'نتائج الاستبيان الداخلي لرضا المريض عن الخدمة الإشعاعية'),
  mk('C05', 'PREMs | Verified positive feedback & absence of negative reviews', 'التقييمات الموثقة للمرضى وخلوها من الشكاوى السلوكية'),
  mk('C06', 'PREMs | Validated attributable patient/physician complaints & closure quality', 'شكاوى المرضى أو الأطباء المثبتة وجودة معالجتها'),
  mk('C07', 'Insurance | Appropriateness of ICD-10 / clinical indication documentation reducing preauth denials', 'التأمين | دعم دقة المبررات السريرية لتقليل رفض الموافقات المسبقة'),
  mk('C08', 'Insurance | Low radiologist-attributable claims rejection rate', 'التأمين | انخفاض نسبة رفض المطالبات التأمينية للتقارير'),
  mk('C09', 'Resource stewardship | Preventing duplicate/unjustified imaging & FWA compliance', 'ترشيد الموارد ومنع تكرار الفحوصات غير المبررة وهدر الصبغات'),
];

const DEFAULT_NON_CLINICAL_B_SAFEGUARDS = [
  'Assess strictly within the employee’s official job description, assigned modality/workstation, and authorized privileges.',
  'Use objective audit logs, RIS/PACS/HIS records, QC sheets, and verified incident reviews rather than isolated anecdotes.',
  'Mark N/A only for duties outside this employee’s current role or facility scope, and document the rationale below.',
];

const DEFAULT_NON_CLINICAL_C_SAFEGUARDS = [
  'Evaluate patient experience, turnaround speed, billing/resource stewardship, and teamwork only on factors within the staff member’s reasonable control.',
  'Exclude hospital-wide system outages, payer policy changes, or upstream delays outside the employee’s responsibility.',
  'Unavailable KPI data must be marked N/A with an explanation rather than scored as Poor.',
];

const SHARED_SECTION3_PERSONAL: AppraisalCriterion[] = [
  { id: 's3_1', nameEn: 'Cultural Adjustment & Workplace Harmony', nameAr: 'التكيف مع بيئة العمل والانسجام الثقافي', score: 5, maxScore: 5, options: [1, 2, 3, 4, 5] },
  { id: 's3_2', nameEn: 'Organizational Loyalty & Commitment to Hospital Values', nameAr: 'الإخلاص والمسؤولية والالتزام بقيم المستشفى', score: 5, maxScore: 5, options: [1, 2, 3, 4, 5] },
  { id: 's3_3', nameEn: 'Professional Conduct with Colleagues, Supervisors & Patients', nameAr: 'حسن التعامل مع الزملاء والمشرفين والمرضى', score: 5, maxScore: 5, options: [1, 2, 3, 4, 5] },
  { id: 's3_4', nameEn: 'Attendance, Shift Punctuality & Uniform Compliance', nameAr: 'المواظبة على الحضور والانضباط بالمناوبات والمظهر المهني', score: 5, maxScore: 5, options: [1, 2, 3, 4, 5] },
];

export const MEDICAL_PERFORMANCE_DECISION_OPTIONS = [
  { id: 'feedback', labelEn: 'Feedback / counseling', labelAr: 'تغذية راجعة / توجيه مهني', starred: false },
  { id: 'reappointment', labelEn: 'Re-appointment / contract renewal recommendation', labelAr: 'توصية بتجديد التعيين / العقد والصلاحيات', starred: false },
  { id: 'improvement_plan', labelEn: 'Performance improvement plan (PIP)', labelAr: 'خطة تحسين أداء', starred: false },
  { id: 'cme', labelEn: 'Continuing education / specialized training', labelAr: 'التعليم المستمر / التدريب التخصصي', starred: false },
  { id: 'proctoring', labelEn: 'Proctoring / structured supervision', labelAr: 'إشراف ومراقبة مهنية', starred: false },
  { id: 'fppe', labelEn: 'Focused Practice / Competency Evaluation', labelAr: 'تقييم الممارسة والكفاءة المركز', starred: false },
  { id: 'recognition', labelEn: 'Recognition / merit reward*', labelAr: 'تكريم / مكافأة تميز*', starred: true },
  { id: 'privileges_review', labelEn: 'Scope / privileges review or limitation*', labelAr: 'مراجعة / تعديل المهام والصلاحيات*', starred: true },
  { id: 'contract_revocation', labelEn: 'Contract revocation / non-renewal action*', labelAr: 'إنهاء التعاقد / عدم التجديد*', starred: true },
  { id: 'other', labelEn: 'Other', labelAr: 'أخرى', starred: false },
] as const;

export const JOB_EVALUATION_PROFILES: Record<JobEvaluationCategory, JobEvaluationProfile> = {
  doctor: {
    category: 'doctor',
    labelAr: 'الأطباء والاستشاريون (الكادر الطبي)',
    labelEn: 'Medical Staff / Physicians',
    badgeColor: 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
    icon: 'fa-user-md',
    evaluationModel: 'medical_staff',
    isClinicalMedicalProfile: true,
    formTitleEn: 'MEDICAL STAFF PERFORMANCE EVALUATION',
    formTitleAr: 'نموذج تقييم أداء الكادر الطبي',
    profileSubtitleEn: 'Clinical Practitioner Profile',
    profileSubtitleAr: 'ملف الممارس الطبي السريري',
    jobDescriptionAr: 'التقييم المعتمد للكادر الطبي بمجموعة مستشفيات الجدعاني وفق المحاور الثلاثة: جودة العمل والالتزام (25%)، الأداء السريري والمخرجات (55%)، والرعاية الصحية المبنية على القيمة VBHC (20%).',
    jobDescriptionEn: 'Official Al Jedaani Medical Staff Performance Evaluation: Quality & Compliance (25%), Clinical Performance & Outcomes (55%), and Value-Based Healthcare VBHC (20%).',
    keyDutiesAr: [
      'الدقة التشخيصية وجودة التقارير والخطط العلاجية وسلامة المرضى',
      'الالتزام بسياسات مكافحة العدوى والأدلة السريرية ومناوبات الاستدعاء (On-Call)',
      'تقييم مؤشرات VBHC (رضا المرضى، رفض الموافقات والمطالبات التأمينية، وترشيد الموارد)',
    ],
    keyDutiesEn: [
      'Diagnostic accuracy, appropriateness of care plans, and medical record completeness',
      'Compliance with clinical guidelines, IPC/hand hygiene, and timely on-call response',
      'VBHC indicators: PROMs/PREMs patient experience, insurance rejections, and resource utilization',
    ],
    domainATitleEn: 'QUALITY OF WORK & COMPLIANCE',
    domainATitleAr: 'جودة العمل والالتزام المؤسسي والأخلاقي',
    domainACriteria: MEDICAL_DOMAIN_A_DEFAULT,
    domainBTitleEn: 'CLINICAL PERFORMANCE & OUTCOMES',
    domainBTitleAr: 'الأداء السريري وسلامة المرضى والمخرجات',
    domainBSubtitleEn: 'Assess only within current clinical privileges and scope. Use audit data, medical record review, peer review and validated quality measures.',
    domainBSafeguardsEn: [
      'A reported incident or serious outcome is not, by itself, proof of poor individual performance. Consider validated findings, responsibility and corrective response.',
      'Any substantiated critical safety, ethics or professional conduct concern triggers the relevant independent review pathway regardless of the numerical score.',
      'N/A examples: no sedation privilege, no operative work, or no blood-product prescribing activity. Explain each excluded item.',
    ],
    domainBCriteria: MEDICAL_DOMAIN_B_DEFAULT,
    domainBDefaultJustification: 'B03, B06, B07, B09, B10: Outside current scope / not applicable to practitioner privileges.',
    domainCTitleEn: 'VALUE-BASED HEALTHCARE (VBHC)',
    domainCTitleAr: 'الرعاية الصحية المبنية على القيمة وتجربة المريض (VBHC)',
    domainCSubtitleEn: 'Use reliable practitioner-attributable data when available. PROMs, PREMs and insurance measures must not be scored against clinicians for outcomes beyond their reasonable influence.',
    domainCSafeguardsEn: [
      'PROMs / PREMs: specify patient population, period, sample size, benchmark and attribution methodology before comparing clinicians.',
      'Insurance: verify denial reason and exclude payer / contract / coding issues not attributable to the clinician.',
      'Unavailable measures are NOT automatically rated as Poor. Record evidence gaps, obtain appropriate alternatives or defer final scoring.',
    ],
    domainCReviewerLabelEn: 'Insurance Director / Delegate',
    domainCCriteria: MEDICAL_DOMAIN_C_DEFAULT,
    domainCDefaultJustification: 'C02: PROMs not captured for this clinical cohort.',
    section1Criteria: [],
    section2Criteria: [],
    section3Criteria: SHARED_SECTION3_PERSONAL.map(c => ({ ...c })),
    customStrengths: [
      { id: 'doc_str_1', textAr: 'دقة تشخيصية متميزة وسرعة في إصدار التقارير الطبية وإبلاغ النتائج الحرجة.', textEn: 'Exceptional diagnostic accuracy and rapid critical-results communication.' },
      { id: 'doc_str_2', textAr: 'التزام عالٍ بأدلة مجلس الضمان الصحي (CHI) وانخفاض نسبة الرفض التأميني.', textEn: 'Strong compliance with CHI guidelines and minimal clinician-attributable insurance rejections.' },
      { id: 'doc_str_3', textAr: 'تقييمات ممتازة في تجربة المريض (Press Ganey / Google Reviews) والتواصل مع الأسر.', textEn: 'Outstanding PREMs / Press Ganey patient satisfaction scores and family rapport.' },
    ],
    customImprovements: [
      { id: 'doc_imp_1', textAr: 'استكمال عناصر التوثيق السريري المبرر للموافقات المسبقة وفق ضوابط CHI.', textEn: 'Strengthen clinical justification documentation to minimize insurance preauthorization rejections.' },
      { id: 'doc_imp_2', textAr: 'المشاركة المنتظمة في مشاريع تحسين الجودة ولجان مراجعة المراضة والوفيات.', textEn: 'Increase active participation in departmental QI projects and M&M / committee reviews.' },
    ],
  },

  radiologist: {
    category: 'radiologist',
    labelAr: 'طبيب وطبيبة الأشعة التشخيصية',
    labelEn: 'Diagnostic Radiology Physician',
    badgeColor: 'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800',
    icon: 'fa-x-ray',
    evaluationModel: 'medical_staff',
    isClinicalMedicalProfile: true,
    formTitleEn: 'RADIOLOGY PHYSICIAN PERFORMANCE EVALUATION',
    formTitleAr: 'نموذج تقييم أداء أطباء الأشعة التشخيصية',
    profileSubtitleEn: 'Diagnostic & Interventional Radiologist Profile',
    profileSubtitleAr: 'ملف طبيب واستشاري الأشعة',
    jobDescriptionAr: 'نموذج تقييم أداء طبيب واستشاري الأشعة وفق المحاور الثلاثة: جودة العمل والالتزام (25%)، دقة القراءات والتقارير وسرعة إبلاغ الحالات الحرجة (55%)، والرعاية المبنية على القيمة VBHC (20%).',
    jobDescriptionEn: 'Radiology Physician Performance Evaluation: Quality & Compliance (25%), Diagnostic Interpretation & Critical Results Outcomes (55%), and Value-Based Healthcare VBHC (20%).',
    keyDutiesAr: [
      'إصدار تقارير دقيقة لفحوصات الأشعة (CT, MRI, X-Ray, US) وإبلاغ النتائج الحرجة فوراً',
      'الالتزام ببروتوكولات الصبغة، الحماية الإشعاعية (ALARA) ومكافحة العدوى',
      'دعم التبرير الإكلينيكي (CHI)، رضا المرضى، ومنع تكرار الفحوصات غير المبررة',
    ],
    keyDutiesEn: [
      'Accurate diagnostic interpretation (CT, MRI, X-Ray, US) & immediate critical findings reporting',
      'Contrast safety protocoling, ALARA radiation justification & IPC hand hygiene compliance',
      'CHI medical necessity alignment, PREMs patient satisfaction & preventing duplicate exams',
    ],
    domainATitleEn: 'QUALITY, ETHICS & RADIOLOGY COMPLIANCE',
    domainATitleAr: 'جودة العمل والالتزام المهني ومكافحة العدوى',
    domainACriteria: RADIOLOGIST_DOMAIN_A,
    domainBTitleEn: 'DIAGNOSTIC INTERPRETATION & CLINICAL OUTCOMES',
    domainBTitleAr: 'دقة التشخيص الإشعاعي وسرعة التقارير وسلامة المرضى',
    domainBSubtitleEn: 'Assess based on peer-review concordance, critical finding logs, RIS/PACS TAT audits, and contrast/procedure safety within radiology privileges.',
    domainBSafeguardsEn: [
      'Evaluate diagnostic discrepancies using double-blind peer review standards adjusted for case complexity.',
      'Critical findings TAT must account for documented escalation attempts when referring physicians are unreachable.',
      'Mark B06/B09 as N/A if physician does not perform interventional radiology or sedation.',
    ],
    domainBCriteria: RADIOLOGIST_DOMAIN_B,
    domainBDefaultJustification: 'B06, B09: No interventional biopsy or sedation privileges assigned.',
    domainCTitleEn: 'VALUE-BASED RADIOLOGY & PATIENT EXPERIENCE (VBHC)',
    domainCTitleAr: 'الأشعة المبنية على القيمة وتجربة المريض والالتزام التأميني',
    domainCSubtitleEn: 'Evaluate imaging appropriateness, patient comfort during US/procedures, CHI justification support, and avoidance of unnecessary radiation/resource waste.',
    domainCSafeguardsEn: [
      'Insurance denials due to referring physician order errors or payer contract rules must not penalize the interpreting radiologist.',
      'PREMs metrics apply specifically to direct patient encounters (Ultrasound, Fluoroscopy, Interventional).',
      'Mark PROMs (C02) as N/A where standardized outcome tracking is not established.',
    ],
    domainCReviewerLabelEn: 'Insurance Director / Quality Delegate',
    domainCCriteria: RADIOLOGIST_DOMAIN_C,
    domainCDefaultJustification: 'C02: Standardized PROMs tracking not established for general diagnostic imaging.',
    section1Criteria: [],
    section2Criteria: [],
    section3Criteria: SHARED_SECTION3_PERSONAL.map(c => ({ ...c })),
    customStrengths: [
      { id: 'rad_str_1', textAr: 'دقة استثنائية في قراءة الفحوصات المعقدة وسرعة إبلاغ الحالات الحرجة للأطباء.', textEn: 'Exceptional diagnostic interpretation accuracy and rapid critical findings notification.' },
      { id: 'rad_str_2', textAr: 'تعاون متميز مع الأقسام السريرية والالتزام الفوري بزمن إصدار التقارير (TAT).', textEn: 'Outstanding clinical collaboration and consistently fast report turnaround times.' },
    ],
    customImprovements: [
      { id: 'rad_imp_1', textAr: 'تعزيز استخدام القوالب الموحدة (Structured Reporting) وتقليل زمن الحالات غير الطارئة.', textEn: 'Increase structured reporting adoption and further shorten routine outpatient TAT.' },
    ],
  },

  technologist: {
    category: 'technologist',
    labelAr: 'أخصائيو الأشعة والتقنية الطبية',
    labelEn: 'Radiology Technologist / Specialist',
    badgeColor: 'bg-cyan-100 text-cyan-800 border-cyan-300 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-800',
    icon: 'fa-user-graduate',
    evaluationModel: 'medical_staff',
    isClinicalMedicalProfile: false,
    formTitleEn: 'RADIOLOGY TECHNOLOGIST PERFORMANCE EVALUATION',
    formTitleAr: 'نموذج تقييم أداء أخصائي الأشعة',
    profileSubtitleEn: 'Imaging Technologist Competency & Quality Profile',
    profileSubtitleAr: 'ملف كفاءة أخصائي التصوير الطبي المتقدم',
    jobDescriptionAr: 'تقييم شامل لأخصائي الأشعة وفق المحاور الثلاثة: الجودة والالتزام ومكافحة العدوى (25%)، الأداء التقني المتقدم CT/MRI وسلامة الصبغة والجرعة الإشعاعية (55%)، وتجربة المريض وكفاءة التشغيل والوقت (20%).',
    jobDescriptionEn: 'Comprehensive Radiology Technologist Appraisal: Quality & IPC Compliance (25%), Advanced CT/MRI Execution, Contrast & ALARA Safety (55%), and Patient Experience & Operational Value (20%).',
    keyDutiesAr: [
      'إتقان بروتوكولات CT / MRI / Fluoroscopy وجودة الصور التشخيصية والمحاور ثلاثية الأبعاد',
      'التأكد من وظائف الكلى والحساسية وأمان منطقة الرنين قبل الفحص وتوثيق المعرّفين',
      'تطبيق ALARA وارتداء TLD ومعايرة الجودة اليومية (QC) ورفع الفحوصات على PACS/RIS',
    ],
    keyDutiesEn: [
      'Mastery of CT/MRI/Fluoroscopy protocols, 3D reconstruction & high diagnostic image quality',
      'Patient screening (eGFR, contrast allergy, MRI Zone safety & 2 identifiers)',
      'ALARA dose minimization, TLD compliance, daily QC checks & error-free PACS/RIS workflow',
    ],
    domainATitleEn: 'QUALITY, COMPLIANCE & PROFESSIONAL ETHICS',
    domainATitleAr: 'جودة العمل، مكافحة العدوى والالتزام المهني',
    domainACriteria: [
      mk('A01', 'Compliance with hospital values, professional conduct & shift punctuality', 'الالتزام بقيم المستشفى والسلوك المهني والانضباط بالمناوبات'),
      mk('A02', 'Adherence to SCFHS / MOH Allied Health ethics & patient privacy/dignity', 'الالتزام بأخلاقيات الممارسة الصحية والخصوصية وحفظ كرامة المريض'),
      mk('A03', 'Strict compliance with departmental SOPs, modality protocols & CBAHI standards', 'الالتزام بالسياسات المعتمدة وبروتوكولات الفحص ومعايير سباهي'),
      mk('A04', 'Infection Prevention & Control (IPC), hand hygiene & injector/coil disinfection', 'مكافحة العدوى ونظافة الأيدي وتطهير أجهزة الحقن والملفات'),
      mk('A05', 'Participation in departmental QI audits, reject-analysis & CME development', 'المشاركة في مشاريع تحسين الجودة وتحليل الصور المعادة والتطوير المهني'),
      mk('A06', 'Active attendance in team huddles, safety briefings & shift handover completeness', 'الحضور الفعال لاجتماعات القسم وجودة تسليم المناوبة (Handover)'),
      mk('A07', 'Reliability during on-call / emergency STAT coverage & peak-hour flexibility', 'الموثوقية في المناوبات والاستدعاءات الطارئة والمرونة وقت الذروة'),
      mk('A08', 'Clear, empathetic patient explanation prior to CT/MRI/contrast examinations', 'التواصل اللبق والشرح الواضح للمرضى لتقليل القلق قبل الفحوصات'),
    ],
    domainBTitleEn: 'TECHNICAL PERFORMANCE, IMAGING QUALITY & SAFETY',
    domainBTitleAr: 'الأداء التقني المتقدم وجودة الصور وسلامة المرضى',
    domainBSubtitleEn: 'Assess based on PACS image audits, repeat/reject logs, contrast/MRI screening audits, and daily QC records within authorized modalities.',
    domainBSafeguardsEn: DEFAULT_NON_CLINICAL_B_SAFEGUARDS,
    domainBCriteria: [
      mk('B01', 'Mastery of advanced CT / MRI / Special studies protocols, positioning & gating', 'إتقان بروتوكولات CT / MRI والفحوصات التخصصية والوضعيات التشريحية'),
      mk('B02', 'Diagnostic image quality, arterial/venous contrast timing & MPR/3D post-processing', 'جودة الصورة التشخيصية ودقة توقيت الصبغة والمعالجة ثلاثية الأبعاد'),
      mk('B03', 'Minimal repeat/reject rate & appropriate use of anatomical/laterality markers', 'انخفاض معدل إعادة الصور ودقة وضع العلامات التشريحية والبيانات'),
      mk('B04', 'Two-identifier patient verification & matching clinical order/side before scanning', 'التحقق من هوية المريض (معرّفين) ومطابقة الطلب الطبي قبل البدء'),
      mk('B05', 'Pre-contrast & MRI safety screening (eGFR, pregnancy, implants, Zone III/IV safety)', 'فحص سلامة المريض للصبغة والرنين (وظائف الكلى، الحمل، المعادن والمغناطيس)'),
      mk('B06', 'ALARA radiation dose optimization, shielding & proper CTDIvol/DLP documentation', 'تحسين الجرعة الإشعاعية (ALARA) واستخدام الواقيات وتوثيق الجرعة'),
      mk('B07', 'Accurate & timely PACS/RIS transmission, QA merge checks & zero misfiled exams', 'دقة الرفع والأرشفة على PACS/RIS وخلوها من أخطاء دمج الملفات'),
      mk('B08', 'Daily equipment QC/warm-up, phantom calibration & timely fault escalation', 'المعايرة اليومية (QC) وتشغيل الأجهزة وسرعة الإبلاغ عن الأعطال'),
      mk('B09', 'Adverse event / contrast extravasation response & incident (OVR) reporting', 'سرعة التعامل مع تسرب الصبغة أو الطوارئ والتبليغ عبر نظام OVR'),
      mk('B10', 'Mentoring radiology technicians/interns & supporting complex physician requests', 'توجيه الفنيين والمتدربين والتعاون التقني مع أطباء الأشعة'),
    ],
    domainBDefaultJustification: 'All core modality criteria assessed within assigned CT/MRI/General Imaging scope.',
    domainCTitleEn: 'PATIENT EXPERIENCE, EFFICIENCY & RESOURCE VALUE',
    domainCTitleAr: 'تجربة المريض، سرعة الإنجاز وكفاءة الموارد',
    domainCSubtitleEn: 'Measures patient comfort & waiting experience, STAT turnaround, CHI/order alignment, and contrast/consumable stewardship.',
    domainCSafeguardsEn: DEFAULT_NON_CLINICAL_C_SAFEGUARDS,
    domainCReviewerLabelEn: 'Supervisor / Quality Coordinator',
    domainCCriteria: [
      mk('C01', 'Checking physician order completeness & CHI/preauth approval prior to high-tech scan', 'التحقق من اكتمال الطلب الطبي والموافقة المسبقة قبل الفحص المتقدم'),
      mk('C02', 'Exam turnaround efficiency (table time & prep coordination without rushing safety)', 'كفاءة زمن الفحص وتجهيز الغرفة دون المساس بالسلامة'),
      mk('C03', 'PREMs | Press Ganey patient satisfaction scores for imaging experience', 'نتائج استبيان تجربة المريض (Press Ganey) لفحوصات الأشعة'),
      mk('C04', 'PREMs | Internal patient comfort & privacy survey feedback', 'الاستبيان الداخلي لرضا المريض عن الخصوصية والاهتمام'),
      mk('C05', 'STAT / ER critical exam prioritization & rapid delivery to PACS for reporting', 'إعطاء الأولوية لحالات الطوارئ وسرعة إتاحة الصور للأطباء'),
      mk('C06', 'Zero validated patient complaints & constructive handling of anxious patients', 'خلو السجل من الشكاوى المثبتة وحسن احتواء قلق المرضى'),
      mk('C07', 'Accurate RIS billing/procedure code entry preventing claim/charge discrepancies', 'دقة إدخال رموز الفحوصات في النظام لمنع أخطاء الفوترة والرفض'),
      mk('C08', 'Contrast media, tubing & film/CD optimization; avoiding preventable waste', 'ترشيد استهلاك الصبغات والمستلزمات الطبية ومنع الهدر'),
    ],
    domainCDefaultJustification: 'PREMs scores attributed per modality shift logs where available.',
    section1Criteria: [],
    section2Criteria: [],
    section3Criteria: SHARED_SECTION3_PERSONAL.map(c => ({ ...c })),
    customStrengths: [
      { id: 'tg_str_1', textAr: 'جودة صور فائقة في فحوصات CT و MRI مع انخفاض ملحوظ في معدل إعادة التصوير.', textEn: 'Outstanding CT/MRI image quality with consistently low repeat/reject rates.' },
      { id: 'tg_str_2', textAr: 'التزام نموذجي بسلامة حقن الصبغة وأمان منطقة الرنين المغناطيسي ومعايير CBAHI.', textEn: 'Exemplary adherence to IV contrast safety, MRI zone screening, and CBAHI standards.' },
    ],
    customImprovements: [
      { id: 'tg_imp_1', textAr: 'تقليل زمن انتظار الحالات المجدولة والالتزام بتوثيق الجرعة الإشعاعية لكل فحص.', textEn: 'Reduce outpatient waiting times and ensure complete dose documentation per study.' },
    ],
  },

  specialist: {
    category: 'specialist',
    labelAr: 'الأخصائيون الطبيون المتخصصون',
    labelEn: 'Medical / Allied Health Specialist',
    badgeColor: 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800',
    icon: 'fa-microscope',
    evaluationModel: 'medical_staff',
    isClinicalMedicalProfile: false,
    formTitleEn: 'MEDICAL SPECIALIST PERFORMANCE EVALUATION',
    formTitleAr: 'نموذج تقييم أداء الأخصائي الطبي',
    profileSubtitleEn: 'Allied Health Specialist Competency Profile',
    profileSubtitleAr: 'ملف كفاءة الأخصائي الطبي والفني المتخصص',
    jobDescriptionAr: 'تقييم شامل للأخصائيين وفق المحاور الثلاثة: الجودة والالتزام ومكافحة العدوى (25%)، الكفاءة التخصصية ودقة الإجراءات وسلامة المريض (55%)، وتجربة المريض وكفاءة التشغيل والموارد (20%).',
    jobDescriptionEn: 'Allied Health Specialist Appraisal: Quality & IPC Compliance (25%), Specialized Clinical/Diagnostic Competency & Safety (55%), and Patient Experience & Resource Value (20%).',
    keyDutiesAr: [
      'تنفيذ الإجراءات والفحوصات التخصصية بدقة وفق الأدلة السريرية المعتمدة',
      'التحقق من هوية المريض ومراجعة التاريخ المرضي وسلامة التوثيق في النظام',
      'ضبط جودة الأجهزة والمستلزمات وتقليل الأخطاء وتحسين تجربة المريض',
    ],
    keyDutiesEn: [
      'Accurate execution of specialized clinical/diagnostic procedures per protocols',
      'Two-identifier patient safety verification & complete HIS/RIS documentation',
      'Equipment QC assurance, low error rates & high patient satisfaction',
    ],
    domainATitleEn: 'QUALITY, ETHICS & PROFESSIONAL COMPLIANCE',
    domainATitleAr: 'جودة العمل، الأخلاقيات والالتزام التنظيمي',
    domainACriteria: [
      mk('A01', 'Compliance with organizational values, teamwork & attendance punctuality', 'الالتزام بالقيم التنظيمية وروح الفريق والانضباط بالمواعيد'),
      mk('A02', 'Adherence to MOH / SCFHS healthcare ethics & patient confidentiality', 'الالتزام بأخلاقيات الممارسة الصحية وسرية بيانات المرضى'),
      mk('A03', 'Compliance with clinical SOPs, specialized guidelines & CBAHI policies', 'الالتزام بالسياسات المعتمدة والأدلة التخصصية ومعايير سباهي'),
      mk('A04', 'Strict adherence to Infection Prevention & Control (IPC) & Hand Hygiene', 'الالتزام بمعايير مكافحة العدوى ونظافة الأيدي'),
      mk('A05', 'Contribution to quality improvement initiatives, audits & peer training', 'المساهمة في مبادرات تحسين الجودة والتدريب والبحث'),
      mk('A06', 'Active participation in departmental meetings & effective shift handovers', 'المشاركة في اجتماعات القسم وجودة تسليم النوبات'),
      mk('A07', 'Reliability in urgent/on-call coverage & rapid response to clinical calls', 'الاستجابة الفعالة للحالات العاجلة والمناوبات الموكلة'),
      mk('A08', 'Professional rapport with patients, families & multidisciplinary staff', 'التواصل المهني واللبق مع المرضى والأسر والفريق الطبي'),
    ],
    domainBTitleEn: 'SPECIALIZED COMPETENCY & PATIENT SAFETY',
    domainBTitleAr: 'الكفاءة التخصصية، الدقة السريرية وسلامة المرضى',
    domainBSubtitleEn: 'Evaluate specialized procedural accuracy, equipment readiness, quality control logs, and clinical documentation completeness.',
    domainBSafeguardsEn: DEFAULT_NON_CLINICAL_B_SAFEGUARDS,
    domainBCriteria: [
      mk('B01', 'Mastery of specialized diagnostic/clinical skills & evidence-based procedures', 'إتقان المهارات التخصصية وتنفيذ الإجراءات وفق البروتوكولات المعتمدة'),
      mk('B02', 'Diagnostic/technical output accuracy & minimal repeat/rework rate', 'دقة المخرجات الفنية/الإكلينيكية وانخفاض نسبة الإعادة والأخطاء'),
      mk('B03', 'Patient safety verification (2 identifiers, allergies, consent & prep checks)', 'فحص سلامة المريض (المعرّفين، الحساسية، الموافقات والتحضير)'),
      mk('B04', 'Completeness and accuracy of HIS / RIS / PACS records & technical notes', 'اكتمال ودقة التوثيق في الأنظمة الطبية والملاحظات المهنية'),
      mk('B05', 'Daily device QC calibration, preventive care & fault troubleshooting', 'معايرة الأجهزة اليومية وضبط الجودة وسرعة التعامل مع الأعطال'),
      mk('B06', 'Safety incident prevention, near-miss reporting (OVR) & corrective follow-up', 'الوقاية من الأخطاء والتبليغ الاستباقي عن الحوادث وتنفيذ التصحيح'),
      mk('B07', 'Emergency response readiness (BLS, acute clinical reaction escalation)', 'الجاهزية للطوارئ وسرعة التصعيد السريري عند الحاجة'),
      mk('B08', 'Coordination with physicians on complex cases & timely result delivery', 'التنسيق مع الأطباء في الحالات المعقدة وسرعة تسليم النتائج'),
      mk('B09', 'High-risk procedure assistance & aseptic technique compliance (where applicable)', 'المساعدة الآمنة في الإجراءات الدقيقة والالتزام بالتعقيم (إن وجد)', 'NA'),
      mk('B10', 'Mentoring junior colleagues & maintaining up-to-date specialty credentials', 'توجيه الزملاء الأحدث والمحافظة على التراخيص والكفاءات التخصصية'),
    ],
    domainBDefaultJustification: 'B09 applicable only to specialists assisting in invasive/aseptic procedures.',
    domainCTitleEn: 'PATIENT EXPERIENCE, EFFICIENCY & RESOURCE VALUE',
    domainCTitleAr: 'تجربة المريض، الكفاءة التشغيلية وترشيد الموارد',
    domainCSubtitleEn: 'Assesses patient experience, procedure turnaround, preauthorization verification, and consumable stewardship.',
    domainCSafeguardsEn: DEFAULT_NON_CLINICAL_C_SAFEGUARDS,
    domainCReviewerLabelEn: 'Supervisor / Quality Coordinator',
    domainCCriteria: [
      mk('C01', 'Adherence to CHI / clinical order prerequisites prior to specialized service', 'التحقق من استيفاء متطلبات الطلب الطبي والتأمين قبل الإجراء'),
      mk('C02', 'Service turnaround speed & adherence to scheduled appointment slots', 'سرعة إنجاز الخدمة والالتزام بمواعيد المرضى المجدولة'),
      mk('C03', 'PREMs | Press Ganey / external patient satisfaction contribution', 'المساهمة في نتائج استبيانات رضا المرضى (Press Ganey)'),
      mk('C04', 'PREMs | Internal patient feedback & comfort rating', 'نتائج الاستبيان الداخلي لراحة ورضا المريض'),
      mk('C05', 'Priority handling of ER / Inpatient STAT requests', 'أولوية التنفيذ لحالات الطوارئ والمنومين'),
      mk('C06', 'Low validated patient complaints & professional resolution', 'خلو الأداء من الشكاوى المثبتة وجودة معالجة الملاحظات'),
      mk('C07', 'Accurate charge capture / billing code alignment in HIS/RIS', 'دقة تسجيل رموز الإجراءات لمنع أخطاء الفوترة'),
      mk('C08', 'Efficient use of specialty consumables & prevention of waste', 'الاستخدام الرشيد للمستلزمات التخصصية ومنع الهدر'),
    ],
    domainCDefaultJustification: 'Individual PREMs attributed via appointment & procedure logs.',
    section1Criteria: [],
    section2Criteria: [],
    section3Criteria: SHARED_SECTION3_PERSONAL.map(c => ({ ...c })),
    customStrengths: [
      { id: 'sp_str_1', textAr: 'كفاءة تخصصية عالية ودقة مستمرة في تنفيذ الإجراءات وتوثيقها.', textEn: 'High specialized competency with consistently accurate procedure execution and documentation.' },
    ],
    customImprovements: [
      { id: 'sp_imp_1', textAr: 'تطوير المشاركة في مؤشرات الجودة وتقليص أوقات انتظار الحالات التخصصية.', textEn: 'Increase participation in quality audits and further reduce specialized patient wait times.' },
    ],
  },

  technician: {
    category: 'technician',
    labelAr: 'فنيو الأشعة',
    labelEn: 'Radiology Technician',
    badgeColor: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
    icon: 'fa-cogs',
    evaluationModel: 'medical_staff',
    isClinicalMedicalProfile: false,
    formTitleEn: 'RADIOLOGY TECHNICIAN PERFORMANCE EVALUATION',
    formTitleAr: 'نموذج تقييم أداء فني الأشعة',
    profileSubtitleEn: 'Radiographic Operations & Safety Profile',
    profileSubtitleAr: 'ملف أداء فني التصوير الإشعاعي',
    jobDescriptionAr: 'تقييم شامل لفني الأشعة وفق المحاور الثلاثة: الجودة والالتزام ومكافحة العدوى (25%)، مهارات التصوير X-Ray/Portable/C-Arm والوقاية الإشعاعية (55%)، وسرعة الإنجاز وتجربة المريض وترشيد الموارد (20%).',
    jobDescriptionEn: 'Radiology Technician Appraisal: Quality & IPC Compliance (25%), X-Ray / Portable / C-Arm Execution & Radiation Safety (55%), and Patient Experience, STAT Speed & Resource Value (20%).',
    keyDutiesAr: [
      'إتقان الوضعيات التشريحية في الأشعة العادية والمتنقلة (X-Ray / Portable / ER / OR)',
      'تطبيق مبادئ ALARA (Collimation & Lead Shielding) وفحص الحمل والـ TLD',
      'التحقق من المعرّفين ووضع علامات R/L وإرسال الصور بدقة إلى PACS/RIS',
    ],
    keyDutiesEn: [
      'Accurate radiographic positioning (Routine X-Ray, Portable, ER/OR C-Arm)',
      'Strict ALARA dose safety, pregnancy screening, collimation, shielding & TLD wear',
      'Two-identifier verification, R/L anatomical markers & accurate PACS/RIS upload',
    ],
    domainATitleEn: 'QUALITY, COMPLIANCE & WORKPLACE DISCIPLINE',
    domainATitleAr: 'جودة العمل، مكافحة العدوى والانضباط المهني',
    domainACriteria: [
      mk('A01', 'Compliance with organizational values, uniform/badge & shift punctuality', 'الالتزام بالقيم التنظيمية والزي الرسمي والانضباط بمواعيد المناوبات'),
      mk('A02', 'Compliance with MOH health practice ethics & patient privacy protection', 'الالتزام بأخلاقيات الممارسة الصحية وحفظ خصوصية المريض'),
      mk('A03', 'Adherence to radiography SOPs, positioning manual & hospital safety policies', 'الالتزام بسياسات القسم ودليل الوضعيات ومعايير السلامة'),
      mk('A04', 'Strict IPC hand hygiene & disinfection of cassettes/detectors/tables after each case', 'مكافحة العدوى ونظافة الأيدي وتعقيم الكاسيتات والطاولة بين كل مريض'),
      mk('A05', 'Participation in reject-film audits, QC checks & departmental training', 'المشاركة في متابعة الصور المعادة وفحوصات الجودة والتدريب'),
      mk('A06', 'Active teamwork, acceptance of supervisor feedback & smooth shift handover', 'العمل الجماعي وتقبل التوجيهات الإشرافية وجودة تسليم النوبة'),
      mk('A07', 'Availability and responsiveness during shifts, ER surges & on-call duties', 'الجاهزية وسرعة التجاوب أثناء ضغط العمل والطوارئ والمناوبات'),
      mk('A08', 'Courteous, reassuring communication with patients & assistance during transfers', 'التعامل اللطيف مع المرضى ومساعدتهم أثناء التحريك والوضعية'),
    ],
    domainBTitleEn: 'RADIOGRAPHIC EXECUTION & RADIATION PROTECTION',
    domainBTitleAr: 'مهارات التصوير الإشعاعي والوقاية من الإشعاع',
    domainBSubtitleEn: 'Evaluated from PACS image quality audits, reject-analysis logs, portable response logs, and RSO radiation safety compliance.',
    domainBSafeguardsEn: DEFAULT_NON_CLINICAL_B_SAFEGUARDS,
    domainBCriteria: [
      mk('B01', 'Accurate patient positioning, complete anatomy coverage & exposure factors (kVp/mAs)', 'دقة وضعية التصوير وتغطية العضو المطلوب وضبط عوامل التعريض'),
      mk('B02', 'Low image repeat/reject rate & consistent placement of R/L anatomical markers', 'انخفاض نسبة إعادة الصور والالتزام الدائم بوضع علامات R/L'),
      mk('B03', 'Two-identifier verification & matching requested body part/laterality before exposure', 'التحقق من المعرّفين ومطابقة الطلب والجهة قبل التعريض الإشعاعي'),
      mk('B04', 'Pregnancy screening (female patients 12-50 yrs) & documented consent/LMP check', 'فحص احتمالية الحمل وتوثيقه بدقة قبل التصوير الإشعاعي'),
      mk('B05', 'ALARA compliance: tight beam collimation, gonadal/lead shielding & consistent TLD wear', 'تطبيق ALARA: حصر الحقل الإشعاعي، واقيات الرصاص وارتداء شارة TLD'),
      mk('B06', 'Prompt execution of ER, ICU & OR portable X-Ray / C-Arm requests', 'سرعة وكفاءة تنفيذ طلبات الأشعة المتنقلة (ER / ICU / العمليات)'),
      mk('B07', 'Daily X-Ray tube warm-up, detector care & immediate defect reporting', 'إجراء التسخين اليومي (Warm-up) والحفاظ على الكاشف والإبلاغ عن الأعطال'),
      mk('B08', 'Accurate HIS/RIS exam completion, dose entry & clean PACS image orientation', 'دقة إغلاق الطلبات في RIS/HIS وإرسال الصور بوضعية صحيحة على PACS'),
      mk('B09', 'Safe transfer & immobilization of trauma, pediatric & elderly patients', 'سلامة نقل وتثبيت مرضى الحوادث والأطفال وكبار السن أثناء التصوير'),
      mk('B10', 'Incident / near-miss (OVR) reporting & cooperation with senior technologists', 'التبليغ عن الملاحظات الوقائية والتعاون مع الأخصائيين في الفحوصات المركبة'),
    ],
    domainBDefaultJustification: 'All routine and portable radiography items verified via PACS/RSO logs.',
    domainCTitleEn: 'PATIENT EXPERIENCE, TURNAROUND & RESOURCE STEWARDSHIP',
    domainCTitleAr: 'تجربة المريض، سرعة الإنجاز وكفاءة الاستخدام',
    domainCSubtitleEn: 'Focuses on outpatient wait reduction, STAT speed, avoiding repeat exposures/waste, and billing accuracy.',
    domainCSafeguardsEn: DEFAULT_NON_CLINICAL_C_SAFEGUARDS,
    domainCReviewerLabelEn: 'Supervisor / RSO / Quality Officer',
    domainCCriteria: [
      mk('C01', 'Verification of valid radiology order & insurance/payment clearance before exposure', 'التأكد من صحة الطلب والموافقة التأمينية/المالية قبل التصوير'),
      mk('C02', 'Fast room turnover & keeping outpatient X-Ray wait times within target', 'سرعة تجهيز الغرفة وتقليص مدة انتظار مرضى العيادات'),
      mk('C03', 'PREMs | Press Ganey / patient feedback on kindness, privacy & comfort', 'انطباع المرضى واستبيانات Press Ganey حول اللباقة والخصوصية'),
      mk('C04', 'PREMs | Internal patient survey & waiting-room coordination with reception', 'نتائج الاستبيان الداخلي والتنسيق السريع مع الاستقبال'),
      mk('C05', 'Rapid turnaround on STAT / ER imaging to accelerate emergency triage', 'سرعة إنجاز صور الطوارئ لتسريع قرار الطبيب المعالج'),
      mk('C06', 'Zero validated patient complaints & respectful assistance to disabled patients', 'خلو السجل من الشكاوى المثبتة ومساعدة ذوي الاحتياجات بلطف'),
      mk('C07', 'Accurate view count & billing verification (preventing unbilled/wrong views)', 'دقة تسجيل عدد الوضعيات لمنع أخطاء الفوترة التأمينية'),
      mk('C08', 'Minimizing preventable repeat exposures, detector damage & consumable waste', 'تقليل الإشعاع المكرر غير المبرر والحفاظ على الأجهزة والمستلزمات'),
    ],
    domainCDefaultJustification: 'Evaluated per departmental RIS TAT & repeat-rate reports.',
    section1Criteria: [],
    section2Criteria: [],
    section3Criteria: SHARED_SECTION3_PERSONAL.map(c => ({ ...c })),
    customStrengths: [
      { id: 'tn_str_1', textAr: 'سرعة فائقة في إنجاز حالات الطوارئ والأشعة المتنقلة مع جودة تصوير ثابتة.', textEn: 'Rapid execution of ER and portable X-Ray cases with consistently clear imaging.' },
      { id: 'tn_str_2', textAr: 'التزام صارم بوضع علامات الاتجاه وفحص الحمل والحماية الإشعاعية.', textEn: 'Consistent use of side markers, pregnancy screening, and radiation shielding.' },
    ],
    customImprovements: [
      { id: 'tn_imp_1', textAr: 'تقليل نسبة الصور المعادة عبر التدقيق في الوضعيات قبل التعريض الإشعاعي.', textEn: 'Reduce image retake ratio through careful positioning verification prior to exposure.' },
    ],
  },

  usg: {
    category: 'usg',
    labelAr: 'مساعدو السونار (الموجات فوق الصوتية)',
    labelEn: 'Ultrasound Assistant',
    badgeColor: 'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800',
    icon: 'fa-wave-square',
    evaluationModel: 'medical_staff',
    isClinicalMedicalProfile: false,
    formTitleEn: 'ULTRASOUND ASSISTANT PERFORMANCE EVALUATION',
    formTitleAr: 'نموذج تقييم أداء مساعد السونار',
    profileSubtitleEn: 'Ultrasound Room Operations & Patient Care Profile',
    profileSubtitleAr: 'ملف كفاءة مساعد الموجات فوق الصوتية',
    jobDescriptionAr: 'تقييم شامل لمساعد السونار وفق المحاور الثلاثة: الجودة ومكافحة العدوى وتعقيم المجسات (25%)، تجهيز الغرفة وتحضير المرضى والمرافقة والتشغيل (55%)، وتنظيم التدفق وتجربة المريض والمخزون (20%).',
    jobDescriptionEn: 'Ultrasound Assistant Appraisal: Quality & High-Level Probe Disinfection (25%), Room Prep, Patient Screening, Chaperoning & RIS/PACS Workflow (55%), and Flow Efficiency & Patient Experience (20%).',
    keyDutiesAr: [
      'التعقيم المعتمد لمجسات السونار (Probes HLD) وتبديل المفارش والجل بعد كل مريض',
      'التحقق من تحضير المريض (الصيام / امتلاء المثانة) وحفظ الخصوصية والمرافقة (Chaperone)',
      'تنظيم دخول الحالات على RIS/PACS ومتابعة مخزون مستلزمات غرفة السونار',
    ],
    keyDutiesEn: [
      'High-level probe disinfection (HLD) & thorough room turnover between every patient',
      'Patient prep screening (fasting/full bladder), privacy protection & chaperoning',
      'RIS/PACS queue coordination, physician assistance & room consumables control',
    ],
    domainATitleEn: 'QUALITY, INFECTION CONTROL & PRIVACY COMPLIANCE',
    domainATitleAr: 'الجودة، مكافحة العدوى وحفظ خصوصية المريض',
    domainACriteria: [
      mk('A01', 'Adherence to hospital values, punctuality & professional dress code', 'الالتزام بالقيم التنظيمية والانضباط بالمواعيد والمظهر المهني'),
      mk('A02', 'Strict protection of patient modesty, privacy & female/minor chaperoning ethics', 'الحفاظ الصارم على خصوصية المريض وستر العورة ومرافقة الحالات'),
      mk('A03', 'Compliance with ultrasound SOPs, prep checklists & CBAHI clinical support rules', 'الالتزام بسياسات السونار وقوائم التحضير ومعايير سباهي'),
      mk('A04', 'Hand hygiene & strict compliance with High-Level Disinfection (HLD) of probes', 'نظافة الأيدي والتعقيم عالي المستوى (HLD) لمجسات السونار'),
      mk('A05', 'Maintaining HLD logs, probe cover tracking & infection control audit readiness', 'توثيق سجلات التعقيم وأغطية المجسات والجاهزية لتدقيق مكافحة العدوى'),
      mk('A06', 'Active participation in dept. huddles, feedback acceptance & shift handovers', 'المشاركة في اجتماعات القسم وجودة تسليم الغرفة بين النوبات'),
      mk('A07', 'Reliability during high-volume clinic surges & multi-room support', 'الاعتمادية والسرعة أثناء ذروة عيادات السونار وتغطية الغرف'),
      mk('A08', 'Calm, empathetic communication reassuring anxious, pediatric & obstetric patients', 'التواصل الهادئ والمطمئن للمرضى والأمهات والأطفال'),
    ],
    domainBTitleEn: 'ULTRASOUND OPERATIONS & CLINICAL SUPPORT',
    domainBTitleAr: 'التشغيل الفني لغرفة السونار ودعم الفحص',
    domainBSubtitleEn: 'Assessed via IPC/HLD audits, room turnaround observations, radiologist feedback, and RIS/PACS registration logs.',
    domainBSafeguardsEn: DEFAULT_NON_CLINICAL_B_SAFEGUARDS,
    domainBCriteria: [
      mk('B01', 'Pre-clinic US machine readiness, gel warmer, probes & linens preparation', 'تجهيز جهاز السونار والجل الدافئ والمجسات والمفارش قبل بدء العيادة'),
      mk('B02', 'Proper probe handling, cable protection & zero transducer physical damage', 'العناية الفائقة بالمجسات والكابلات وحمايتها من السقوط والتلف'),
      mk('B03', 'Pre-exam patient prep check (fasting for abdomen, full bladder for pelvis/KUB)', 'التحقق المسبق من تحضير المريض (الصيام / امتلاء المثانة) بدقة'),
      mk('B04', 'Two-identifier verification & matching clinical US order before patient enters room', 'التحقق من المعرّفين ومطابقة طلب السونار قبل إدخال المريض للغرفة'),
      mk('B05', 'Accurate RIS/PACS patient registration, worklist selection & image archiving aid', 'دقة إدخال بيانات المريض على الجهاز واختياره من Worklist ورفعه على PACS'),
      mk('B06', 'Proactive assistance to radiologist/sonographer (patient positioning, screen entry)', 'المساعدة الفعالة للطبيب أثناء الفحص في وضعية المريض وإدخال القياسات'),
      mk('B07', 'Sterile tray setup & assistance during US-guided biopsies/aspirations (if applicable)', 'تحضير الأدوات المعقمة والمساعدة في عينات السونار (إن وجدت)', 'NA'),
      mk('B08', 'Endocavitary / transvaginal / rectal probe sterilization & sheath protocol adherence', 'تطبيق بروتوكول التعقيم الخاص بالمجسات التداخلية/الداخلية بدقة'),
      mk('B09', 'Immediate room wipe-down, sheet replacement & waste disposal between patients', 'تغيير المفارش وتعقيم السرير وإزالة النفايات فوراً بعد كل مريض'),
      mk('B10', 'Prompt recognition & escalation of fainting, severe pain or urgent symptoms', 'ملاحظة علامات الإغماء أو الألم الشديد وإبلاغ الطبيب والتمريض فوراً'),
    ],
    domainBDefaultJustification: 'B07 applies only if ultrasound-guided interventional procedures are scheduled in the suite.',
    domainCTitleEn: 'PATIENT FLOW, EXPERIENCE & CONSUMABLES VALUE',
    domainCTitleAr: 'تنظيم التدفق، تجربة المريض وكفاءة المخزون',
    domainCSubtitleEn: 'Evaluates queue management, proactive hydration alerts to reception, patient comfort ratings, and gel/cover inventory control.',
    domainCSafeguardsEn: DEFAULT_NON_CLINICAL_C_SAFEGUARDS,
    domainCReviewerLabelEn: 'Radiologist / Supervisor Lead',
    domainCCriteria: [
      mk('C01', 'Checking order completeness & preauth approval for Doppler / specialized US', 'التأكد من اكتمال الطلب والموافقة لفحوصات الدوبلر والتخصصي'),
      mk('C02', 'Room turnover speed & queue coordination eliminating idle gaps between scans', 'سرعة تجهيز الغرفة وتنظيم دخول المرضى دون فترات توقف'),
      mk('C03', 'PREMs | Press Ganey / patient feedback on privacy, cleanliness & kindness', 'نتائج تجربة المريض حول النظافة والخصوصية وحسن التعامل'),
      mk('C04', 'PREMs | Internal patient comfort & waiting clarity rating', 'نتائج الاستبيان الداخلي لراحة المريض ووضوح التعليمات'),
      mk('C05', 'Proactive coordination with reception for unprepared patients & ER/STAT priority', 'التنسيق المبكر مع الاستقبال للحالات غير الجاهزة وأولوية الطوارئ'),
      mk('C06', 'Zero validated complaints regarding privacy, probe hygiene or room delay', 'خلو السجل من أي شكاوى مثبتة تتعلق بالخصوصية أو النظافة أو التأخير'),
      mk('C07', 'Accurate tracking of single vs bilateral/Doppler exams in HIS/RIS', 'دقة تأكيد نوع الفحص (أحادي/ثنائي/دوبلر) لضمان دقة الفوترة'),
      mk('C08', 'Room stock control (gel, endocavitary covers, disinfectant wipes) preventing waste/stockout', 'ضبط مخزون الغرفة (الجل، الأغطية، المعقمات) ومنع الهدر أو النفاد'),
    ],
    domainCDefaultJustification: 'Assessed via clinic throughput metrics and radiologist feedback.',
    section1Criteria: [],
    section2Criteria: [],
    section3Criteria: SHARED_SECTION3_PERSONAL.map(c => ({ ...c })),
    customStrengths: [
      { id: 'usg_str_1', textAr: 'تنظيم رائع لتدفق مرضى السونار مما قلص أوقات الانتظار وزاد إنتاجية العيادة.', textEn: 'Excellent patient flow management reducing ultrasound waiting times and boosting room throughput.' },
      { id: 'usg_str_2', textAr: 'عناية فائقة بتعقيم المجسات والحفاظ على خصوصية وراحة المرضى.', textEn: 'Exemplary probe disinfection compliance and compassionate patient privacy protection.' },
    ],
    customImprovements: [
      { id: 'usg_imp_1', textAr: 'تعزيز سرعة إخطار الاستقبال بالحالات غير الجاهزة (مثل عدم امتلاء المثانة) لإعادة جدولتها بسلاسة.', textEn: 'Notify reception sooner when patients require hydration prep to keep queue moving smoothly.' },
    ],
  },

  nurse: {
    category: 'nurse',
    labelAr: 'هيئة التمريض',
    labelEn: 'Registered Nursing Staff',
    badgeColor: 'bg-purple-100 text-purple-800 border-purple-300 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800',
    icon: 'fa-user-nurse',
    evaluationModel: 'medical_staff',
    isClinicalMedicalProfile: false,
    formTitleEn: 'NURSING STAFF PERFORMANCE EVALUATION',
    formTitleAr: 'نموذج تقييم أداء الكادر التمريضي',
    profileSubtitleEn: 'Clinical Nursing Competency & Patient Safety Profile',
    profileSubtitleAr: 'ملف كفاءة التمريض وسلامة المرضى',
    jobDescriptionAr: 'تقييم شامل لهيئة التمريض وفق المحاور الثلاثة: الجودة والالتزام ومكافحة العدوى (25%)، الرعاية التمريضية وسلامة الكانيولا والصبغات وعربة الإنعاش والتوثيق SBAR (55%)، وتجربة المريض وسرعة التحضير وترشيد المستهلكات (20%).',
    jobDescriptionEn: 'Comprehensive Nursing Appraisal: Quality & IPC Compliance (25%), Clinical Nursing Care, IV Cannulation, Contrast & Crash Cart Safety (55%), and Patient Experience & Care Value (20%).',
    keyDutiesAr: [
      'تركيب القسطرة الوريدية بأمان ومراقبة موضع الحقن لمنع تسرب الصبغة',
      'تقييم العلامات الحيوية والجاهزية لعربة الإنعاش (Crash Cart) وحالات الحساسية',
      'التوثيق التمريضي الدقيق، تسليم SBAR، وتطبيق أهداف سلامة المرضى (IPSG)',
    ],
    keyDutiesEn: [
      'Safe IV cannulation, contrast/medication administration & extravasation prevention',
      'Vital signs assessment, Crash Cart daily verification & anaphylaxis readiness',
      'Complete nursing documentation, SBAR handover & IPSG compliance',
    ],
    domainATitleEn: 'QUALITY, NURSING ETHICS & INFECTION CONTROL',
    domainATitleAr: 'جودة الرعاية، الأخلاقيات التمريضية ومكافحة العدوى',
    domainACriteria: [
      mk('A01', 'Adherence to hospital values, nursing compassion & punctuality', 'الالتزام بالقيم التنظيمية والرحمة المهنية والانضباط بالمناوبات'),
      mk('A02', 'Compliance with SCFHS / MOH nursing ethics & patient advocacy/consent rights', 'الالتزام بأخلاقيات التمريض وحقوق المرضى والموافقات المستنيرة'),
      mk('A03', 'Adherence to nursing SOPs, IPSG international safety goals & CBAHI standards', 'الالتزام بأهداف سلامة المرضى الدولية (IPSG) ومعايير سباهي'),
      mk('A04', 'Strict aseptic technique, IPC hand hygiene & sharps/biohazard safety', 'التعقيم التمريضي الصارم ونظافة الأيدي وسلامة الأدوات الحادة'),
      mk('A05', 'Contribution to nursing audits, safety huddles & continuing nursing education', 'المشاركة في تدقيقات الجودة التمريضية والتطوير المستمر'),
      mk('A06', 'Active participation in unit meetings & structured SBAR shift handovers', 'المشاركة في اجتماعات الوحدة ودقة التسليم السريري بنظام SBAR'),
      mk('A07', 'Reliability during emergency codes, clinical surges & on-call assignments', 'الاعتمادية في نداءات الطوارئ (Code Blue) وضغط العمل'),
      mk('A08', 'Empathetic patient/family education & calm emotional support', 'تثقيف المريض وذويه والتعامل الإنساني لتخفيف القلق'),
    ],
    domainBTitleEn: 'CLINICAL NURSING COMPETENCY & PATIENT SAFETY',
    domainBTitleAr: 'الكفاءة التمريضية، سلامة الدواء والطوارئ',
    domainBSubtitleEn: 'Assessed from nursing chart audits, IV cannulation/extravasation tracking, Crash Cart logs, and clinical supervisor observations.',
    domainBSafeguardsEn: DEFAULT_NON_CLINICAL_B_SAFEGUARDS,
    domainBCriteria: [
      mk('B01', 'Accurate pre-procedure clinical assessment, vital signs & allergy/renal screening', 'دقة التقييم التمريضي، قياس العلامات الحيوية وفحص الحساسية ووظائف الكلى'),
      mk('B02', 'Skilled & safe IV cannulation (proper gauge/site) minimizing attempts & pain', 'مهارة تركيب الكانيولا الوريدية بأمان واختيار المقاس المناسب'),
      mk('B03', 'Contrast & medication safety (5 Rights, high-alert meds, extravasation prevention)', 'سلامة إعطاء الأدوية والصبغات ومنع التسرب الوريدي'),
      mk('B04', 'Post-procedure & post-sedation vital signs monitoring and discharge clearance', 'متابعة العلامات الحيوية بعد الإجراءات والتخدير وتقييم الجاهزية للخروج'),
      mk('B05', 'Emergency readiness: daily Crash Cart / defibrillator check & BLS/ACLS response', 'جاهزية الطوارئ: فحص عربة الإنعاش يومياً والاستجابة لحالات الحساسية الحادة'),
      mk('B06', 'Completeness and timeliness of nursing notes, consents & intake/output charts', 'اكتمال التوثيق التمريضي والموافقات المستنيرة في السجل الإلكتروني'),
      mk('B07', 'Two-identifier verification & fall-risk prevention (wheels locked, side rails)', 'التحقق من المعرّفين وتقييم ومنع مخاطر سقوط المرضى'),
      mk('B08', 'Assisting in sterile/interventional procedures (biopsy, catheterization, drainage)', 'المساعدة التمريضية المعقمة في الإجراءات التداخلية والعينات', 'NA'),
      mk('B09', 'Adverse event / needle-stick / extravasation documentation & OVR reporting', 'التعامل السريع مع الأحداث الضارة وتوثيق بلاغات السلامة (OVR)'),
      mk('B10', 'Collaboration with physicians & imaging technologists during complex cases', 'التنسيق السلس مع الأطباء وأخصائيي الأشعة في الحالات المعقدة'),
    ],
    domainBDefaultJustification: 'B08 marked N/A if nurse is assigned solely to non-interventional outpatient rooms.',
    domainCTitleEn: 'PATIENT EXPERIENCE, WORKFLOW & CARE VALUE',
    domainCTitleAr: 'تجربة المريض، انسيابية التحضير وكفاءة المستلزمات',
    domainCSubtitleEn: 'Evaluates patient comfort & pain-free cannulation feedback, timely prep minimizing room delays, and medical supply stewardship.',
    domainCSafeguardsEn: DEFAULT_NON_CLINICAL_C_SAFEGUARDS,
    domainCReviewerLabelEn: 'Nursing / Quality Supervisor',
    domainCCriteria: [
      mk('C01', 'Verification of nursing clinical prerequisites & valid orders before intervention', 'التأكد من استيفاء المتطلبات التمريضية والطلبات المعتمدة قبل الإجراء'),
      mk('C02', 'Prompt pre-scan patient preparation preventing CT/MRI/procedure room bottlenecks', 'سرعة تحضير المريض (الكانيولا والموافقة) لمنع تأخر غرف الفحص'),
      mk('C03', 'PREMs | Press Ganey nursing care, kindness & pain-control scores', 'نتائج تجربة المريض (Press Ganey) حول اللباقة وجودة الرعاية التمريضية'),
      mk('C04', 'PREMs | Internal patient survey feedback on explanation & comfort', 'نتائج الاستبيان الداخلي حول شرح الإجراءات وراحة المريض'),
      mk('C05', 'Priority stabilization & preparation for ER / critical inpatient transfers', 'أولوية التجهيز والمراقبة لحالات الطوارئ والمنومين'),
      mk('C06', 'Zero validated patient complaints & compassionate de-escalation', 'خلو السجل من الشكاوى المثبتة وحسن التعامل الإنساني'),
      mk('C07', 'Accurate recording of nursing consumables & medication charges in HIS', 'دقة تسجيل الأدوية والمستهلكات التمريضية في ملف المريض'),
      mk('C08', 'Prevention of cannula/medication expiration or unnecessary supply waste', 'مراقبة صلاحية الأدوية والمستلزمات وترشيد الاستهلاك ومنع الهدر'),
    ],
    domainCDefaultJustification: 'Nursing PREMs metrics reflect unit-assigned shifts and patient logs.',
    section1Criteria: [],
    section2Criteria: [],
    section3Criteria: SHARED_SECTION3_PERSONAL.map(c => ({ ...c })),
    customStrengths: [
      { id: 'nur_str_1', textAr: 'مهارة فائقة في تركيب الكانيولا وسرعة تحضير المرضى مع التزام تام بمعايير سباهي.', textEn: 'Exceptional IV cannulation skills and rapid patient prep with full CBAHI compliance.' },
    ],
    customImprovements: [
      { id: 'nur_imp_1', textAr: 'استكمال توثيق التقييم التمريضي الفوري ونماذج التسليم في النظام الإلكتروني.', textEn: 'Ensure immediate electronic completion of nursing assessment and handover notes.' },
    ],
  },

  reception: {
    category: 'reception',
    labelAr: 'الاستقبال وعلاقات المرضى',
    labelEn: 'Reception & Patient Relations',
    badgeColor: 'bg-teal-100 text-teal-800 border-teal-300 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800',
    icon: 'fa-concierge-bell',
    evaluationModel: 'medical_staff',
    isClinicalMedicalProfile: false,
    formTitleEn: 'RECEPTION & PATIENT RELATIONS EVALUATION',
    formTitleAr: 'نموذج تقييم أداء الاستقبال وعلاقات المرضى',
    profileSubtitleEn: 'Front-Desk, Registration & Insurance Operations Profile',
    profileSubtitleAr: 'ملف كفاءة الاستقبال والتسجيل والتنسيق التأميني',
    jobDescriptionAr: 'تقييم شامل لموظفي الاستقبال وفق المحاور الثلاثة: الجودة والسرية وحسن الاستقبال (25%)، دقة التسجيل والتأمين والموافقات وجدولة المواعيد وتسليم التقارير (55%)، وتجربة المريض وخدمة العملاء وتقليل الرفض التأميني (20%).',
    jobDescriptionEn: 'Reception & Patient Relations Appraisal: Quality, Hospitality & Confidentiality (25%), Registration, CHI Pre-Auth, Scheduling & Report Delivery (55%), and Patient Experience & Revenue Integrity (20%).',
    keyDutiesAr: [
      'التسجيل الدقيق والتحقق من الهوية والموافقات التأمينية (CHI) والفوترة',
      'جدولة المواعيد وإبلاغ تعليمات التحضير وتنظيم صالة الانتظار',
      'تسليم التقارير والأقراص المدمجة بسرية تامة وامتصاص شكاوى المراجعين',
    ],
    keyDutiesEn: [
      'Accurate two-identifier registration, insurance eligibility & CHI preauth handling',
      'Smart appointment booking, prep instructions & waiting-room queue management',
      'Confidential report/CD delivery & calm complaint resolution',
    ],
    domainATitleEn: 'QUALITY, HOSPITALITY & DATA CONFIDENTIALITY',
    domainATitleAr: 'جودة الخدمة، حسن الاستقبال وسرية البيانات',
    domainACriteria: [
      mk('A01', 'Compliance with organizational values, grooming, smile & front-desk etiquette', 'الالتزام بالقيم التنظيمية والابتسامة والمظهر المهني في الواجهة الأمامية'),
      mk('A02', 'Strict protection of patient confidentiality & privacy (HIPAA/MOH/PDPL)', 'الحفاظ التام على سرية بيانات وتقارير المرضى ومنع تسربها'),
      mk('A03', 'Compliance with registration, cashier & medical-records release SOPs', 'الالتزام بسياسات التسجيل والصندوق وتسليم التقارير المعتمدة'),
      mk('A04', 'Desk hygiene, IPC mask/hand sanitizer compliance & organized counter', 'نظافة منطقة الاستقبال وتطبيق إجراءات مكافحة العدوى وترتيب المكتب'),
      mk('A05', 'Contribution to front-desk workflow improvement & reducing patient bottlenecks', 'المساهمة في تحسين انسيابية الاستقبال وتقليل زمن التسجيل'),
      mk('A06', 'Active participation in dept. meetings & accurate handover of pending preauths', 'المشاركة في الاجتماعات ودقة تسليم الموافقات والمواعيد المعلقة'),
      mk('A07', 'Shift reliability, phone responsiveness & coverage during peak hours', 'الالتزام بالمناوبات وسرعة الرد على الهاتف وتغطية أوقات الذروة'),
      mk('A08', 'Warm greeting, empathy & respectful assistance to elderly/VIP/anxious visitors', 'الترحيب الحار والتعاطف ومساعدة كبار السن وذوي الاحتياجات'),
    ],
    domainBTitleEn: 'REGISTRATION, SCHEDULING & INSURANCE EXECUTION',
    domainBTitleAr: 'دقة التسجيل، المواعيد، الفوترة والموافقات التأمينية',
    domainBSubtitleEn: 'Assessed via HIS/RIS registration error audits, cashier reconciliation, preauth turnaround logs, and queue wait reports.',
    domainBSafeguardsEn: DEFAULT_NON_CLINICAL_B_SAFEGUARDS,
    domainBCriteria: [
      mk('B01', 'Accurate patient demographic registration & two-identifier verification', 'دقة تسجيل بيانات المريض ومطابقة الهوية (معرّفين) دون أخطاء'),
      mk('B02', 'Correct HIS/RIS exam order matching & zero duplicate/wrong-patient entries', 'مطابقة الطلب الطبي على HIS/RIS ومنع تكرار أو عكس أسماء المرضى'),
      mk('B03', 'Insurance eligibility check & timely CHI preauthorization submission/follow-up', 'التحقق من أهلية التأمين ورفع ومتابعة الموافقات المسبقة بسرعة'),
      mk('B04', 'Billing, co-pay & cashier receipt accuracy with zero end-of-shift variance', 'دقة الفوترة وتحصيل التحمل وإغلاق الصندوق دون فروقات مالية'),
      mk('B05', 'Efficient appointment scheduling & clear verbal/written prep instructions', 'كفاءة جدولة المواعيد وإعطاء تعليمات التحضير (الصيام/المثانة) بوضوح'),
      mk('B06', 'Proactive coordination with technologists, US & doctors to manage queue flow', 'التنسيق السريع مع الفنيين والسونار والأطباء لمنع تكدس صالة الانتظار'),
      mk('B07', 'Timely, verified delivery of radiology reports/CDs/links to authorized persons', 'سرعة ودقة تسليم التقارير والـ CDs بعد التحقق من هوية المستلم'),
      mk('B08', 'Handling ER / STAT walk-in registrations immediately without delay', 'سرعة تسجيل حالات الطوارئ والحالات العاجلة فوراً دون تأخير'),
      mk('B09', 'Handling phone calls, WhatsApp/booking reminders & confirmation follow-up', 'متابعة المكالمات الهاتفية وتأكيد المواعيد وتقليل نسبة التغيب (No-Show)'),
      mk('B10', 'Prompt escalation of system/PACS/printer issues or unapproved urgent requests', 'التصعيد الفوري للأعطال التقنية أو الحالات الطارئة غير الموافق عليها'),
    ],
    domainBDefaultJustification: 'All front-desk & insurance operations assessed against HIS/cashier audit logs.',
    domainCTitleEn: 'PATIENT EXPERIENCE & REVENUE / CLAIMS VALUE',
    domainCTitleAr: 'تجربة المريض، معالجة الشكاوى وسلامة المطالبات',
    domainCSubtitleEn: 'Focuses on Press Ganey front-desk scores, wait-time transparency, calm complaint de-escalation, and preventing insurance claim denials.',
    domainCSafeguardsEn: DEFAULT_NON_CLINICAL_C_SAFEGUARDS,
    domainCReviewerLabelEn: 'Insurance / Patient Experience Lead',
    domainCCriteria: [
      mk('C01', 'Compliance with CHI documentation & attachment rules at registration', 'الالتزام بمتطلبات مجلس الضمان الصحي وإرفاق المستندات عند التسجيل'),
      mk('C02', 'Average patient check-in time & waiting-lobby clarity updates', 'سرعة إنهاء إجراءات الدخول وإبلاغ المنتظرين بأي تأخير متوقع'),
      mk('C03', 'PREMs | Press Ganey reception courtesy & scheduling satisfaction score', 'نتائج استبيانات تجربة المريض (Press Ganey) لجودة الاستقبال'),
      mk('C04', 'PREMs | Internal patient survey feedback on front-desk professionalism', 'الاستبيان الداخلي لرضا المراجع عن تعامل الاستقبال'),
      mk('C05', 'PREMs | Positive Google Reviews / patient commendations mentioning front desk', 'الإشادات الموثقة بخدمة الاستقبال وتقليل التقييمات السلبية'),
      mk('C06', 'Calm de-escalation & timely resolution of patient complaints at first contact', 'احتواء الملاحظات وامتصاص غضب المراجعين وحلها من نقطة الاتصال الأولى'),
      mk('C07', 'Insurance | Zero registration/preauth coding rejections attributable to reception', 'التأمين | خلو الفواتير والموافقات من أخطاء الإدخال والتغطية المنسوبة للاستقبال'),
      mk('C08', 'Optimization of No-Show slots & prudent use of printing/stationery/CD supplies', 'استغلال المواعيد الملغاة وترشيد استهلاك المطبوعات والقرطاسية'),
    ],
    domainCDefaultJustification: 'Assessed via front-desk KPI, cashier audit, and insurance denial reports.',
    section1Criteria: [],
    section2Criteria: [],
    section3Criteria: SHARED_SECTION3_PERSONAL.map(c => ({ ...c })),
    customStrengths: [
      { id: 'rec_str_1', textAr: 'استقبال راقٍ ولباقة ممتازة ساهمت في رفع رضا المرضى وتقليص الشكاوى.', textEn: 'Warm front-desk hospitality significantly improving patient experience scores.' },
      { id: 'rec_str_2', textAr: 'دقة عالية في تدقيق الموافقات التأمينية والفواتير دون أخطاء رفض.', textEn: 'High precision in insurance preauthorization and error-free billing.' },
    ],
    customImprovements: [
      { id: 'rec_imp_1', textAr: 'إبلاغ المرضى مسبقاً بتعليمات التحضير والتأخير المتوقع لتفادي تكدس الانتظار.', textEn: 'Proactively communicate prep requirements and wait updates to prevent lobby congestion.' },
    ],
  },

  rso: {
    category: 'rso',
    labelAr: 'مسؤول الحماية من الإشعاع (RSO)',
    labelEn: 'Radiation Safety Officer (RSO)',
    badgeColor: 'bg-yellow-100 text-yellow-800 border-yellow-300 dark:bg-yellow-950/50 dark:text-yellow-300 dark:border-yellow-800',
    icon: 'fa-radiation',
    evaluationModel: 'medical_staff',
    isClinicalMedicalProfile: false,
    formTitleEn: 'RADIATION SAFETY OFFICER (RSO) EVALUATION',
    formTitleAr: 'نموذج تقييم أداء مسؤول الحماية من الإشعاع (RSO)',
    profileSubtitleEn: 'Radiation Protection Governance & Regulatory Profile',
    profileSubtitleAr: 'ملف الحوكمة الإشعاعية والالتزام التنظيمي',
    jobDescriptionAr: 'تقييم شامل لمسؤول الحماية من الإشعاع وفق المحاور الثلاثة: الجودة والأخلاقيات والتعاون مع اللجان (25%)، الرقابة الإشعاعية NRRC ومتابعة TLD والمسح الإشعاعي وفحص دروع الرصاص والتحقيق بالحوادث (55%)، والتدريب والوقاية القيمية وترشيد الجرعات (20%).',
    jobDescriptionEn: 'RSO Performance Evaluation: Quality & Governance Ethics (25%), NRRC Compliance, TLD Dosimetry, Area Surveys & Lead PPE QC (55%), and Safety Culture, Training Value & Cost Avoidance (20%).',
    keyDutiesAr: [
      'متابعة تراخيص ولوائح هيئة الرقابة النووية والإشعاعية (NRRC) والفيزياء الطبية',
      'إدارة بطاقات الجرعة الشخصية (TLD) وإجراء المسح الإشعاعي وفحص دروع الرصاص',
      'تقديم الدورات التدريبية للسلامة الإشعاعية والتحقيق في أي تعرض غير مبرر',
    ],
    keyDutiesEn: [
      'NRRC regulatory compliance, facility/operator licensing & medical physics coordination',
      'Staff TLD dosimetry management, area surveys & annual lead apron integrity QC',
      'Delivering radiation safety education & investigating ALARA dose exceedances',
    ],
    domainATitleEn: 'QUALITY, REGULATORY ETHICS & GOVERNANCE',
    domainATitleAr: 'الجودة، النزاهة الرقابية والالتزام التنظيمي',
    domainACriteria: [
      mk('A01', 'Compliance with organizational values, integrity & transparent safety reporting', 'الالتزام بالقيم التنظيمية والشفافية التامة في تقارير السلامة'),
      mk('A02', 'Adherence to NRRC / ICRP / MOH radiation ethics & public/staff protection duties', 'الالتزام بأخلاقيات السلامة النووية ومعايير حماية العاملين والجمهور'),
      mk('A03', 'Maintaining current Radiation Protection Program (RPP) manuals & SOPs', 'تحديث وتطبيق دليل وبرنامج الحماية الإشعاعية المعتمد'),
      mk('A04', 'Compliance with IPC & safe handling of equipment/lead PPE during inspections', 'مكافحة العدوى والسلامة المهنية أثناء جولات الفحص والتفتيش'),
      mk('A05', 'Leading ALARA quality improvement audits (dose tracking, repeat rate reduction)', 'قيادة مشاريع تحسين الجودة لخفض الجرعات الإشعاعية ومعدل الإعادة'),
      mk('A06', 'Active leadership/participation in Radiation Safety & Hospital Safety Committees', 'المشاركة الفاعلة في لجان السلامة الإشعاعية وسلامة المنشأة'),
      mk('A07', 'Availability for urgent radiation incident response & regulatory inspections', 'الجاهزية للتعامل مع الحوادث الإشعاعية الفورية وزيارات التفتيش'),
      mk('A08', 'Clear, supportive safety communication with staff, pregnant workers & patients', 'التواصل المهني والتوجيهي مع الموظفين والحوامل والمرضى'),
    ],
    domainBTitleEn: 'RADIATION PROTECTION OPERATIONS & NRRC COMPLIANCE',
    domainBTitleAr: 'العمليات الرقابية، القياس الإشعاعي والامتثال التنظيمي',
    domainBSubtitleEn: 'Evaluated via NRRC inspection readiness, TLD exchange logs, area survey reports, lead apron testing, and OVR follow-ups.',
    domainBSafeguardsEn: DEFAULT_NON_CLINICAL_B_SAFEGUARDS,
    domainBCriteria: [
      mk('B01', 'NRRC facility & operator licensing compliance with zero overdue renewals', 'استيفاء تراخيص هيئة الرقابة النووية للمنشأة والمشغلين دون تأخير'),
      mk('B02', 'Timely quarterly TLD dosimeter distribution, collection & dose record keeping', 'انتظام توزيع وجمع شارات الـ TLD وحفظ سجلات الجرعات الدورية'),
      mk('B03', 'Prompt investigation & corrective action for any elevated TLD/ALARA reading', 'التحقيق الفوري ووضع خطط التصحيح لأي قراءة جرعة مرتفعة'),
      mk('B04', 'Periodic area radiation surveys & shielding verification around X-Ray/CT/Cath rooms', 'إجراء المسح الإشعاعي الدوري والتحقق من كفاءة العزل الرصاصي'),
      mk('B05', 'Annual physical & radiographic integrity QC of lead aprons, thyroid collars & shields', 'الفحص الدوري والمخبري لسلامة المرايل الرصاصية وواقيات الغدة الدرقية'),
      mk('B06', 'Verification of warning lights, radiation signs, pregnancy posters & restricted access', 'التأكد من عمل لمبات التحذير واللافتات الإرشادية والتحكم بالدخول'),
      mk('B07', 'Maintenance & valid calibration of survey meters & radiation monitoring tools', 'جاهزية ومعايرة أجهزة المسح والقياس الإشعاعي دورياً'),
      mk('B08', 'Radiation incident / misadministration investigation & root-cause closure', 'التحقيق في الحوادث الإشعاعية وتحليل الأسباب الجذرية وإغلاقها'),
      mk('B09', 'Coordination of medical physics annual QC & acceptance testing for new modalities', 'التنسيق مع الفيزياء الطبية لاختبارات الجودة السنوية والأجهزة الجديدة'),
      mk('B10', 'Fetal dose assessment & workplace accommodation management for pregnant staff', 'إدارة تقييم جرعة الجنين وإجراءات الحماية للموظفات الحوامل'),
    ],
    domainBDefaultJustification: 'Assessed against NRRC audit checklist and hospital safety committee minutes.',
    domainCTitleEn: 'SAFETY CULTURE, TRAINING IMPACT & RESOURCE VALUE',
    domainCTitleAr: 'ثقافة السلامة، الأثر التدريبي وكفاءة الموارد',
    domainCSubtitleEn: 'Evaluates staff training completion, inspection penalty avoidance, DRL optimization, and radiation PPE budget efficiency.',
    domainCSafeguardsEn: DEFAULT_NON_CLINICAL_C_SAFEGUARDS,
    domainCReviewerLabelEn: 'Safety Committee / Medical Physics Lead',
    domainCCriteria: [
      mk('C01', '100% readiness for CBAHI & NRRC unannounced regulatory inspections', 'الجاهزية الكاملة لتفتيشات سباهي وهيئة الرقابة النووية المفاجئة'),
      mk('C02', 'Annual radiation safety training completion rate across all radiology & ER/OR staff', 'نسبة إتمام تدريب السلامة الإشعاعية السنوي لجميع الكوادر المعنية'),
      mk('C03', 'Tracking patient Diagnostic Reference Levels (DRLs) vs national benchmarks', 'متابعة مستويات الجرعة المرجعية للمرضى (DRLs) ومقارنتها بالمعايير'),
      mk('C04', 'Staff safety-culture feedback on accessibility & clarity of RSO guidance', 'انطباع الكوادر حول وضوح التوجيهات وسهولة الرجوع لمسؤول الحماية'),
      mk('C05', 'Rapid clearance of safety observations prior to regulatory escalation', 'سرعة معالجة ملاحظات السلامة داخلياً قبل تحولها لمخالفات'),
      mk('C06', 'Zero validated regulatory penalties or preventable staff overexposures', 'خلو السجل من المخالفات التنظيمية أو التعرضات المهنية الممكن تفاديها'),
      mk('C07', 'Accurate vendor/physics/TLD service contract & compliance documentation', 'دقة متابعة عقود خدمات الـ TLD والفيزياء الطبية والمعايرة'),
      mk('C08', 'Prudent procurement & lifecycle tracking of lead PPE & safety supplies', 'الترشيد الذكي في شراء واستبدال واقيات الرصاص ومستلزمات الحماية'),
    ],
    domainCDefaultJustification: 'Evaluated via annual NRRC/CBAHI readiness audit & training records.',
    section1Criteria: [],
    section2Criteria: [],
    section3Criteria: SHARED_SECTION3_PERSONAL.map(c => ({ ...c })),
    customStrengths: [
      { id: 'rso_str_1', textAr: 'جاهزية ممتازة لتدقيقات هيئة الرقابة النووية (NRRC) وانتظام كامل في تقارير الـ TLD.', textEn: 'Full NRRC compliance readiness and impeccable TLD dosimetry management.' },
    ],
    customImprovements: [
      { id: 'rso_imp_1', textAr: 'توسيع جلسات التوعية العملية لحماية الجرعة الإشعاعية في غرف العمليات والعناية.', textEn: 'Expand practical ALARA awareness refreshers for OR/ICU portable imaging teams.' },
    ],
  },

  worker: {
    category: 'worker',
    labelAr: 'الخدمات المساندة والعمال والمراسلون',
    labelEn: 'Support Staff / Porter / Housekeeping',
    badgeColor: 'bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
    icon: 'fa-hands-helping',
    evaluationModel: 'medical_staff',
    isClinicalMedicalProfile: false,
    formTitleEn: 'SUPPORT SERVICES & PORTER EVALUATION',
    formTitleAr: 'نموذج تقييم أداء الخدمات المساندة ونقل المرضى',
    profileSubtitleEn: 'Patient Transport, Sanitation & Logistics Support Profile',
    profileSubtitleAr: 'ملف كفاءة النقل الآمن والنظافة والخدمات المساندة',
    jobDescriptionAr: 'تقييم شامل للخدمات المساندة والعمال والمراسلين وفق المحاور الثلاثة: الانضباط، الأمانة، مكافحة العدوى وفرز النفايات (25%)، سلامة نقل المرضى ونظافة وتعقيم الغرف وسرعة الاستجابة (55%)، ورضا المرضى والفريق وترشيد مواد النظافة (20%).',
    jobDescriptionEn: 'Support Services Appraisal: Quality, Integrity, PPE & IPC Compliance (25%), Safe Patient Transport, Room Sanitation & Response Speed (55%), and Patient Comfort & Resource Stewardship (20%).',
    keyDutiesAr: [
      'نقل المرضى بأمان عبر الكراسي المتحركة والأسرة بين الأقسام مع التحقق من المعرّفين',
      'التنظيف والتعقيم المستمر لغرف الفحص ودورات المياه وصالة الانتظار',
      'فرز النفايات الطبية والعادية حسب الألوان المعتمدة وارتداء PPE بدقة',
    ],
    keyDutiesEn: [
      'Safe wheelchair/stretcher patient transport with patient identification check',
      'Continuous cleaning & disinfection of exam rooms, restrooms & waiting areas',
      'Color-coded medical waste segregation, wet-floor safety & proper PPE use',
    ],
    domainATitleEn: 'DISCIPLINE, INTEGRITY & INFECTION CONTROL',
    domainATitleAr: 'الانضباط، الأمانة المهنية ومكافحة العدوى',
    domainACriteria: [
      mk('A01', 'Attendance, shift punctuality, clean uniform & respectful workplace behavior', 'الالتزام بالحضور والمواعيد والزي النظيف والأدب المهني'),
      mk('A02', 'Honesty, trustworthiness & safeguarding patient belongings during transport', 'الأمانة والنزاهة وحفظ متعلقات المرضى أثناء النقل والتنظيف'),
      mk('A03', 'Following hospital sanitation schedules, safety signage & supervisor instructions', 'الالتزام بجداول النظافة وعلامات السلامة وتعليمات المشرف'),
      mk('A04', 'Strict adherence to PPE (gloves, mask, gown) & hand hygiene protocols', 'الالتزام بارتداء أدوات الوقاية الشخصية (PPE) ونظافة الأيدي'),
      mk('A05', 'Correct color-coded segregation of medical/sharp/general waste', 'الالتزام الصحيح بفرز النفايات الطبية والعادية حسب الألوان المعتمدة'),
      mk('A06', 'Participation in unit safety briefings & smooth shift handover of tasks', 'حضور توجيهات السلامة وتسليم المهام بوضوح عند تبديل النوبة'),
      mk('A07', 'Availability & willingness to help during busy ER/ward transport peaks', 'الاستعداد الدائم والهمة العالية خلال أوقات ذروة نقل المرضى'),
      mk('A08', 'Kind, patient & reassuring demeanor with elderly, sick & disabled patients', 'اللطف والصبر وحسن معاملة المرضى وكبار السن وذوي الاحتياجات'),
    ],
    domainBTitleEn: 'TRANSPORT SAFETY, SANITATION & LOGISTICS',
    domainBTitleAr: 'سلامة نقل المرضى، جودة التعقيم والخدمات اللوجستية',
    domainBSubtitleEn: 'Evaluated through IPC inspection rounds, transport safety checks, room turnover speed, and supervisor feedback.',
    domainBSafeguardsEn: DEFAULT_NON_CLINICAL_B_SAFEGUARDS,
    domainBCriteria: [
      mk('B01', 'Safe wheelchair/stretcher transfer technique (brakes locked, side rails, IV lines safe)', 'نقل المرضى بأمان (تثبيت الفرامل، رفع الحواجز، حماية المحاليل والأنابيب)'),
      mk('B02', 'Verifying patient name/room before transport between wards, ER & Radiology', 'التأكد من اسم المريض وغرفته قبل النقل بين الأقسام والأشعة'),
      mk('B03', 'Thorough disinfection of exam rooms, high-touch surfaces & patient toilets', 'نظافة وتعقيم غرف الفحص والأسطح الملموسة ودورات المياه باستمرار'),
      mk('B04', 'Prompt room turnover clean-up after isolation, spill, or soiled linen cases', 'سرعة تنظيف وتعقيم الغرف بعد حالات العزل أو الانسكابات وفق IPC'),
      mk('B05', 'Rapid response time to transport calls, courier deliveries & team requests', 'سرعة الاستجابة لنداءات النقل وتوصيل العينات والملفات والمستلزمات'),
      mk('B06', 'Proper dilution & safe handling of hospital disinfectants/cleaning chemicals', 'الاستخدام الآمن والتركيز الصحيح لمواد التنظيف والتعقيم المعتمدة'),
      mk('B07', 'Consistent placement of wet-floor warning signs & maintaining clutter-free corridors', 'وضع لوحات التحذير للأرضيات المبتلة وإبقاء الممرات خالية من العوائق'),
      mk('B08', 'Care & preventive upkeep of wheelchairs, stretchers & cleaning carts', 'المحافظة على سلامة ونظافة الكراسي المتحركة والأسرة وعربات التنظيف'),
      mk('B09', 'Immediate reporting of spills, broken fixtures, safety hazards or lost items', 'التبليغ الفوري عن الأعطال أو المخاطر أو المفقودات للمشرف'),
      mk('B10', 'Smooth teamwork with technicians, nurses & reception during clinical flow', 'التعاون السلس مع الفنيين والتمريض والاستقبال لتسهيل حركة القسم'),
    ],
    domainBDefaultJustification: 'Assessed via daily IPC checklists and departmental transport logs.',
    domainCTitleEn: 'PATIENT COMFORT, TURNOVER SPEED & RESOURCE VALUE',
    domainCTitleAr: 'راحة المرضى، سرعة التجهيز وترشيد المواد',
    domainCSubtitleEn: 'Measures cleanliness impression in patient surveys, zero transport delays, and responsible use of cleaning/disposable supplies.',
    domainCSafeguardsEn: DEFAULT_NON_CLINICAL_C_SAFEGUARDS,
    domainCReviewerLabelEn: 'Supervisor / Infection Control Officer',
    domainCCriteria: [
      mk('C01', 'Maintaining exam rooms & lobby clean and inspection-ready at all times', 'إبقاء الغرف والصالة نظيفة وجاهزة لمعايير التفتيش طوال الوقت'),
      mk('C02', 'Fast patient transport turnaround reducing ward-to-imaging delays', 'سرعة نقل المرضى من الأجنحة والطوارئ وتقليص تأخير الفحص'),
      mk('C03', 'PREMs | Cleanliness & environment score contribution in patient surveys', 'المساهمة الإيجابية في تقييم المرضى لنظافة البيئة والمرافق'),
      mk('C04', 'PREMs | Patient gratitude & perceived courtesy during transport assistance', 'رضا المرضى عن اللطف والمساعدة أثناء النقل والتنقل'),
      mk('C05', 'Priority transport response for ER / Critical / STAT imaging cases', 'أولوية التلبية السريعة لحالات الطوارئ والعناية المركزة'),
      mk('C06', 'Zero validated complaints regarding attitude, hygiene or rough handling', 'خلو السجل من الشكاوى المتعلقة بالسلوك أو النظافة أو طريقة النقل'),
      mk('C07', 'Accurate signing/logging of courier deliveries, waste pickups & room checklists', 'توثيق قوائم الفحص اليومية واستلام وتسليم النفايات والمراسلات'),
      mk('C08', 'Prudent use of disinfectants, paper towels, bags & gloves without waste', 'ترشيد استهلاك المنظفات والأكياس والمستلزمات ومنع الهدر'),
    ],
    domainCDefaultJustification: 'Evaluated through monthly environmental round scores & IPC reports.',
    section1Criteria: [],
    section2Criteria: [],
    section3Criteria: SHARED_SECTION3_PERSONAL.map(c => ({ ...c })),
    customStrengths: [
      { id: 'wk_str_1', textAr: 'أمانة عالية وسرعة ممتازة في نقل المرضى والمحافظة على نظافة القسم طوال المناوبة.', textEn: 'High integrity, prompt patient transport, and spotless departmental cleanliness.' },
    ],
    customImprovements: [
      { id: 'wk_imp_1', textAr: 'التأكيد الدائم على وضع علامات التحذير وتوقيع قوائم تنظيف الغرف في موعدها.', textEn: 'Consistently place wet-floor signage and sign hourly sanitation checklists on time.' },
    ],
  },

  supervisor: {
    category: 'supervisor',
    labelAr: 'المشرفون والقيادات الإدارية بالقسم',
    labelEn: 'Department Supervisor / Coordinator',
    badgeColor: 'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800',
    icon: 'fa-user-tie',
    evaluationModel: 'medical_staff',
    isClinicalMedicalProfile: false,
    formTitleEn: 'DEPARTMENT SUPERVISOR PERFORMANCE EVALUATION',
    formTitleAr: 'نموذج تقييم أداء مشرف القسم',
    profileSubtitleEn: 'Operational Leadership, Scheduling & Quality Governance Profile',
    profileSubtitleAr: 'ملف القيادة التشغيلية وإدارة الجودة والفريق',
    jobDescriptionAr: 'تقييم شامل لمشرف القسم وفق المحاور الثلاثة: النزاهة القيادية والالتزام المؤسسي (25%)، القيادة التشغيلية، جدولة القوى العاملة، مؤشرات الجودة CBAHI/KPIs، وجاهزية الأجهزة وحل المشكلات (55%)، وتجربة المريض والانضباط المالي وكفاءة الموارد (20%).',
    jobDescriptionEn: 'Department Supervisor Appraisal: Leadership Ethics & Governance (25%), Workforce Scheduling, Operational KPIs, CBAHI Readiness & Team Coaching (55%), and Patient Experience & Resource Stewardship (20%).',
    keyDutiesAr: [
      'إعداد جداول المناوبات والتدوير بعدالة وتغطية النقص والطوارئ بكفاءة',
      'متابعة مؤشرات الجودة (KPIs)، زمن الإنجاز (TAT)، والجاهزية لمعايير سباهي وNRRC',
      'تدريب وتحفيز الفريق، إغلاق البلاغات والشكاوى، ومتابعة صيانة الأجهزة والمخزون',
    ],
    keyDutiesEn: [
      'Fair shift scheduling, equitable rotation planning & shortage coverage',
      'Monitoring departmental KPIs, TAT, CBAHI/NRRC readiness & incident closure',
      'Coaching staff, resolving complaints & overseeing equipment/inventory uptime',
    ],
    domainATitleEn: 'LEADERSHIP ETHICS, GOVERNANCE & COMPLIANCE',
    domainATitleAr: 'الأخلاقيات القيادية، الحوكمة والالتزام المؤسسي',
    domainACriteria: [
      mk('A01', 'Role-modeling organizational values, fairness, accountability & integrity', 'القدوة في القيم التنظيمية والعدالة والمساءلة والنزاهة القيادية'),
      mk('A02', 'Compliance with MOH / Labor Law / HR ethics & confidentiality of staff records', 'الالتزام باللوائح العمالية وأخلاقيات الإدارة وسرية ملفات الموظفين'),
      mk('A03', 'Enforcing hospital SOPs, clinical governance & CBAHI/ISO accreditation rules', 'تطبيق سياسات المستشفى والحوكمة ومعايير الاعتماد سباهي/ISO'),
      mk('A04', 'Oversight of departmental IPC compliance, hand-hygiene audits & safety culture', 'الإشراف على التزام القسم بمكافحة العدوى ونشر ثقافة السلامة'),
      mk('A05', 'Leading departmental quality improvement projects & KPI action plans', 'قيادة مشاريع تحسين الجودة وخطط العمل المبنية على المؤشرات'),
      mk('A06', 'Active representation in hospital leadership, safety & management committees', 'التمثيل الفعال للقسم في الاجتماعات الإدارية ولجان السلامة'),
      mk('A07', 'Availability & decisive leadership during after-hours crises or staffing shortages', 'التواجد والقيادة الحاسمة في الأزمات وساعات الطوارئ ونقص الكادر'),
      mk('A08', 'Constructive, respectful communication with staff, peers & executive leadership', 'التواصل المهني البناء مع الفريق والأقسام الأخرى والإدارة العليا'),
    ],
    domainBTitleEn: 'OPERATIONAL MANAGEMENT, TEAM & QUALITY OUTCOMES',
    domainBTitleAr: 'القيادة التشغيلية، إدارة الفريق ومخرجات الجودة',
    domainBSubtitleEn: 'Assessed via monthly operational KPIs, shift coverage stability, OVR closure rates, staff retention, and accreditation readiness.',
    domainBSafeguardsEn: DEFAULT_NON_CLINICAL_B_SAFEGUARDS,
    domainBCriteria: [
      mk('B01', 'Fair, accurate monthly scheduling, rotation balance & timely leave/swap approvals', 'دقة وعدالة جداول المناوبات والتدوير وسرعة اعتماد الإجازات والتبديلات'),
      mk('B02', 'Monitoring departmental TAT, modality utilization & eliminating patient bottlenecks', 'متابعة زمن إنجاز الفحوصات واستغلال الأجهزة ومنع الاختناقات'),
      mk('B03', 'Proactive incident (OVR) investigation & timely corrective action closure', 'متابعة بلاغات الحوادث (OVR) وإغلاق الإجراءات التصحيحية في موعدها'),
      mk('B04', 'Equipment uptime oversight, PPM vendor follow-up & contingency backup plans', 'متابعة جاهزية الأجهزة والصيانة الوقائية وخطط البدائل عند الأعطال'),
      mk('B05', 'Ensuring 100% staff license, SCFHS, BLS & NRRC compliance without lapses', 'ضمان صلاحية تراخيص الموظفين والهيئة والـ BLS دون انقطاع'),
      mk('B06', 'Objective staff onboarding, competency assessment & fair annual appraisals', 'دقة تقييم الكفاءات، تدريب الجدد، وموضوعية التقييمات السنوية'),
      mk('B07', 'Conflict de-escalation, team morale building & equitable workload distribution', 'احتواء الخلافات، رفع الروح المعنوية، وعدالة توزيع الأعباء'),
      mk('B08', 'Completeness of departmental logbooks, attendance verification & payroll inputs', 'اكتمال سجلات القسم وتدقيق الحضور والانصراف وبيانات الرواتب'),
      mk('B09', 'Continuous readiness for CBAHI, NRRC & MOH unannounced audit rounds', 'الجاهزية المستمرة لجولات التفتيش المفاجئة لسباهي ووزارة الصحة'),
      mk('B10', 'Cross-departmental coordination (ER, ICU, OR, Clinics) resolving service friction', 'التنسيق الفعال مع الطوارئ والعمليات والعيادات لحل المعوقات'),
    ],
    domainBDefaultJustification: 'All supervisory criteria evaluated against monthly department KPI dashboards.',
    domainCTitleEn: 'PATIENT EXPERIENCE, EFFICIENCY & RESOURCE VALUE',
    domainCTitleAr: 'تجربة المرضى، الكفاءة التشغيلية وترشيد الميزانية',
    domainCSubtitleEn: 'Evaluates departmental Press Ganey trends, patient complaint closure, overtime optimization, and supply/budget discipline.',
    domainCSafeguardsEn: DEFAULT_NON_CLINICAL_C_SAFEGUARDS,
    domainCReviewerLabelEn: 'Head of Department / Hospital Ops',
    domainCCriteria: [
      mk('C01', 'Supporting CHI / insurance revenue integrity & minimizing dept. billing leaks', 'دعم سلامة الإيرادات التأمينية ومنع تسرب الفوترة في القسم'),
      mk('C02', 'Achieving departmental outpatient wait-time & report TAT targets', 'تحقيق المستهدف القياسي لوقت انتظار المرضى وإصدار التقارير'),
      mk('C03', 'PREMs | Improving departmental Press Ganey patient satisfaction scores', 'تحسن نتائج استبيانات تجربة المريض (Press Ganey) على مستوى القسم'),
      mk('C04', 'PREMs | Actioning internal patient survey feedback into visible service fixes', 'تحويل ملاحظات الاستبيانات الداخلية إلى تحسينات ملموسة للخدمة'),
      mk('C05', 'Rapid complaint investigation, patient call-back & root-cause prevention', 'سرعة معالجة شكاوى المرضى والتواصل معهم ومنع تكرارها'),
      mk('C06', 'Staff engagement, minimal preventable turnover & supportive retention culture', 'تعزيز رضا الفريق واستقراره وتقليل التسرب الوظيفي'),
      mk('C07', 'Control of overtime hours, locum costs & inventory stock levels', 'ضبط ساعات العمل الإضافي ومستويات المخزون والهدر التشغيلي'),
      mk('C08', 'Preventing consumable stockouts/expiries & maximizing equipment ROI', 'منع نفاد أو انتهاء صلاحية المستلزمات وتعظيم كفاءة الأصول'),
    ],
    domainCDefaultJustification: 'Measured via departmental KPIs, HR attendance & Press Ganey quarterly reports.',
    section1Criteria: [],
    section2Criteria: [],
    section3Criteria: SHARED_SECTION3_PERSONAL.map(c => ({ ...c })),
    customStrengths: [
      { id: 'sup_str_1', textAr: 'قيادة منظمة ومتميزة ساهمت في استقرار الجداول ورفع جاهزية القسم لمعايير سباهي.', textEn: 'Structured leadership improving scheduling fairness and CBAHI readiness.' },
    ],
    customImprovements: [
      { id: 'sup_imp_1', textAr: 'تعزيز المتابعة الأسبوعية لمؤشرات زمن الانتظار وإغلاق خطط التحسين المبكرة.', textEn: 'Strengthen weekly monitoring of wait-time KPIs and early preventive actions.' },
    ],
  },

  admin: {
    category: 'admin',
    labelAr: 'الإداريون والمنسقون',
    labelEn: 'Administrative Coordinator',
    badgeColor: 'bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800',
    icon: 'fa-briefcase',
    evaluationModel: 'medical_staff',
    isClinicalMedicalProfile: false,
    formTitleEn: 'ADMINISTRATIVE STAFF PERFORMANCE EVALUATION',
    formTitleAr: 'نموذج تقييم أداء الكادر الإداري والمنسقين',
    profileSubtitleEn: 'Administration, Records & Coordination Profile',
    profileSubtitleAr: 'ملف كفاءة الإدارة والتنسيق والأرشفة',
    jobDescriptionAr: 'تقييم شامل للإداريين والمنسقين وفق المحاور الثلاثة: الالتزام المؤسسي والسرية والأخلاقيات (25%)، الكفاءة الإدارية، دقة المراسلات والتقارير، الأرشفة الإلكترونية، ومتابعة العقود والطلبات (55%)، وسرعة الإنجاز ورضا المستفيدين وترشيد النفقات (20%).',
    jobDescriptionEn: 'Administrative Staff Appraisal: Ethics, Confidentiality & Compliance (25%), Reporting Accuracy, Electronic Archiving, Procurement & Workflow Execution (55%), and Service Speed, Stakeholder Satisfaction & Resource Value (20%).',
    keyDutiesAr: [
      'إعداد التقارير الإحصائية والمراسلات الرسمية والأرشفة الإلكترونية بدقة',
      'متابعة طلبات الشراء والمخزون ومراسلات الموارد البشرية واللجان',
      'حفظ السرية التامة للوثائق والالتزام بالمواعيد النهائية للمعاملات',
    ],
    keyDutiesEn: [
      'Accurate statistical reporting, official correspondence & systematic digital archiving',
      'Coordinating purchase requisitions, inventory logs & HR/committee documentation',
      'Strict confidentiality & reliable completion of administrative deadlines',
    ],
    domainATitleEn: 'QUALITY, ETHICS & INFORMATION SECURITY',
    domainATitleAr: 'جودة العمل، السرية والالتزام المؤسسي',
    domainACriteria: [
      mk('A01', 'Compliance with organizational values, punctuality & professional etiquette', 'الالتزام بالقيم التنظيمية والانضباط بالدوام واللباقة الإدارية'),
      mk('A02', 'Strict protection of confidential HR, financial & patient administrative data', 'حماية سرية البيانات الإدارية والمالية وملفات الموظفين والمرضى'),
      mk('A03', 'Adherence to administrative SOPs, document control & approval hierarchies', 'الالتزام بسياسات ضبط الوثائق وتدرج الصلاحيات الإدارية'),
      mk('A04', 'Organized workspace, workplace safety & IPC office cleanliness compliance', 'تنظيم بيئة العمل والالتزام بمعايير السلامة والنظافة المكتبية'),
      mk('A05', 'Contributing process-digitization & paperwork-reduction improvements', 'المبادرة في تطوير الإجراءات الإدارية والتحول الرقمي'),
      mk('A06', 'Active participation in administrative briefings & accurate minutes of meetings', 'المشاركة الفاعلة في الاجتماعات ودقة توثيق المحاضر'),
      mk('A07', 'Flexibility & reliability during urgent audits, accreditation or month-end close', 'المرونة والاعتمادية أثناء فترات التدقيق والإغلاق الشهري'),
      mk('A08', 'Clear, courteous communication with internal staff, vendors & management', 'التواصل الواضح واللبق مع الموظفين والموردين والإدارات'),
    ],
    domainBTitleEn: 'ADMINISTRATIVE EXECUTION & RECORDS MANAGEMENT',
    domainBTitleAr: 'الكفاءة الإدارية، التقارير والأرشفة',
    domainBSubtitleEn: 'Assessed from audit completeness of archived files, report turnaround, procurement tracking logs, and supervisor review.',
    domainBSafeguardsEn: DEFAULT_NON_CLINICAL_B_SAFEGUARDS,
    domainBCriteria: [
      mk('B01', 'Accuracy, formatting & clarity of official memos, letters & statistical reports', 'دقة وجودة صياغة المراسلات الرسمية والتقارير الإحصائية'),
      mk('B02', 'Systematic electronic & physical archiving ensuring instant file retrieval', 'تنظيم الأرشفة الإلكترونية والورقية وسرعة استرجاع الملفات'),
      mk('B03', 'Timely tracking of staff documents, license renewals & contract deadlines', 'متابعة وتحديث سجلات الموظفين وتواريخ انتهاء التراخيص والعقود'),
      mk('B04', 'Accuracy of purchase requisitions (PRs), supply requests & vendor coordination', 'دقة رفع طلبات الشراء والمستلزمات ومتابعة الموردين'),
      mk('B05', 'Meeting all administrative, HR & finance reporting deadlines reliably', 'الالتزام الدائم بالمواعيد النهائية للتقارير والمعاملات الإدارية'),
      mk('B06', 'Proficiency in MS Office, HIS/ERP portals & internal digital tools', 'إتقان أنظمة المكتب الإلكترونية وبوابات HIS / ERP والمنصات الرقمية'),
      mk('B07', 'Attendance, leave & timesheet administrative data verification accuracy', 'دقة تدقيق سجلات الدوام والإجازات والتنسيق مع الموارد البشرية'),
      mk('B08', 'Maintaining up-to-date departmental policies, circulars & training binders', 'تحديث ملفات السياسات والتعاميم وسجلات التدريب وفق سباهي'),
      mk('B09', 'Effective tracking of follow-up tasks & zero lost administrative requests', 'متابعة المعاملات العالقة حتى الإغلاق وعدم ضياع أي طلبات'),
      mk('B10', 'Willingness to cross-train & support fellow coordinators during absences', 'الاستعداد للمساندة والتغطية الإدارية أثناء إجازات الزملاء'),
    ],
    domainBDefaultJustification: 'All administrative indicators reviewed against departmental document audits.',
    domainCTitleEn: 'SERVICE VALUE, EFFICIENCY & COST DISCIPLINE',
    domainCTitleAr: 'قيمة الخدمة، سرعة الإنجاز وكفاءة التكلفة',
    domainCSubtitleEn: 'Measures internal customer satisfaction, paperwork turnaround, audit pass rates, and office/supply cost stewardship.',
    domainCSafeguardsEn: DEFAULT_NON_CLINICAL_C_SAFEGUARDS,
    domainCReviewerLabelEn: 'Dept. Head / HR Coordinator',
    domainCCriteria: [
      mk('C01', '100% readiness of administrative/HR files for CBAHI & MOH audits', 'جاهزية الملفات الإدارية والوظيفية بالكامل لتدقيق سباهي ووزارة الصحة'),
      mk('C02', 'Fast turnaround of employee requests, certificates & official clearances', 'سرعة إنجاز معاملات الموظفين والخطابات الرسمية دون تعطيل'),
      mk('C03', 'Internal stakeholder satisfaction (clinicians, supervisors, HR & finance)', 'رضا الأقسام المستفيدة والقيادات عن جودة الدعم الإداري'),
      mk('C04', 'Reduction of recurring admin follow-ups through first-time accuracy', 'تقليل إعادة المراسلات بفضل الدقة من المرة الأولى'),
      mk('C05', 'Priority processing of urgent regulatory or clinical supply requisitions', 'أولوية إنجاز الطلبات التنظيمية أو التشغيلية العاجلة'),
      mk('C06', 'Zero validated complaints regarding delays, lost files or communication tone', 'خلو السجل من الشكاوى المثبتة حول التأخير أو فقدان المعاملات'),
      mk('C07', 'Accurate invoice/PO matching & preventing duplicate orders or billing delays', 'دقة مطابقة أوامر الشراء والفواتير ومنع تكرار الطلبات'),
      mk('C08', 'Paperless optimization & prudent stewardship of office consumables', 'دعم تقليل الورق والترشيد في استهلاك اللوازم المكتبية'),
    ],
    domainCDefaultJustification: 'Assessed via internal stakeholder feedback and audit readiness reviews.',
    section1Criteria: [],
    section2Criteria: [],
    section3Criteria: SHARED_SECTION3_PERSONAL.map(c => ({ ...c })),
    customStrengths: [
      { id: 'adm_str_1', textAr: 'تنظيم إداري متقن وأرشفة إلكترونية دقيقة سهّلت استرجاع الملفات والتقارير.', textEn: 'Well-structured digital archiving and precise reporting enabling rapid retrieval.' },
    ],
    customImprovements: [
      { id: 'adm_imp_1', textAr: 'أتمتة متابعة تواريخ انتهاء التراخيص والمراسلات الدورية عبر تنبيهات مبكرة.', textEn: 'Automate tracking alerts for upcoming license expirations and recurring reports.' },
    ],
  },

  maintenance: {
    category: 'maintenance',
    labelAr: 'الصيانة الطبية والهندسة الحيوية',
    labelEn: 'Biomedical / Maintenance Technician',
    badgeColor: 'bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800',
    icon: 'fa-tools',
    evaluationModel: 'medical_staff',
    isClinicalMedicalProfile: false,
    formTitleEn: 'BIOMEDICAL & MAINTENANCE PERFORMANCE EVALUATION',
    formTitleAr: 'نموذج تقييم أداء الصيانة الطبية والهندسة الحيوية',
    profileSubtitleEn: 'Equipment Reliability, PPM & Technical Safety Profile',
    profileSubtitleAr: 'ملف كفاءة الصيانة الوقائية والسلامة الهندسية',
    jobDescriptionAr: 'تقييم شامل لفني الصيانة الطبية والهندسة الحيوية وفق المحاور الثلاثة: السلامة المهنية والالتزام (25%)، الصيانة الوقائية PPM وسرعة إصلاح الأعطال والسلامة الكهربائية والمعايرة (55%)، وتقليل زمن التوقف وكفاءة عقود الصيانة وقطع الغيار (20%).',
    jobDescriptionEn: 'Biomedical & Maintenance Appraisal: Safety & Regulatory Compliance (25%), PPM Execution, Rapid Troubleshooting, Electrical Safety & Calibration (55%), and Uptime Value & Spare-Parts Stewardship (20%).',
    keyDutiesAr: [
      'تنفيذ الصيانة الوقائية الدورية (PPM) والمعايرة للأجهزة الطبية والمرافق في موعدها',
      'سرعة تشخيص الأعطال الحرجة وتقليل زمن التوقف (Downtime) والتنسيق مع الوكلاء',
      'توثيق أوامر العمل وتطبيق معايير السلامة الكهربائية (LOTO) ومكافحة العدوى',
    ],
    keyDutiesEn: [
      'Timely Preventive Maintenance (PPM) & calibration per manufacturer schedules',
      'Rapid breakdown diagnostics, minimizing critical downtime & vendor follow-up',
      'Work-order logging, electrical/LOTO safety & IPC equipment decontamination checks',
    ],
    domainATitleEn: 'QUALITY, WORKPLACE SAFETY & COMPLIANCE',
    domainATitleAr: 'الجودة، السلامة المهنية والالتزام التنظيمي',
    domainACriteria: [
      mk('A01', 'Compliance with organizational values, accountability & shift punctuality', 'الالتزام بالقيم التنظيمية والمسؤولية والانضباط بمواعيد العمل'),
      mk('A02', 'Adherence to Biomedical / FMS ethics & honest service reporting', 'الأمانة المهنية والدقة في توثيق حالة الأعطال وقطع الغيار'),
      mk('A03', 'Compliance with FMS / CBAHI utility & medical equipment management policies', 'الالتزام بسياسات إدارة المرافق والأجهزة الطبية ومعايير سباهي'),
      mk('A04', 'Strict adherence to IPC equipment decontamination certificates & PPE', 'التحقق من تعقيم الأجهزة قبل الصيانة والالتزام بأدوات الوقاية الشخصية'),
      mk('A05', 'Contribution to equipment failure trend-analysis & reliability improvements', 'المساهمة في تحليل الأعطال المتكررة وتحسين موثوقية الأجهزة'),
      mk('A06', 'Active participation in FMS / Safety Committee meetings & tool inventories', 'المشاركة في اجتماعات السلامة وجرد أدوات الفحص والمعايرة'),
      mk('A07', 'On-call responsiveness for critical CT/MRI/UPS/medical-gas breakdowns', 'سرعة الاستجابة للاستدعاءات الطارئة عند تعطل الأجهزة الحرجة'),
      mk('A08', 'Clear, supportive technical communication & safety guidance to clinical users', 'التواصل الواضح وتوعية الكوادر الطبية بالاستخدام الآمن للأجهزة'),
    ],
    domainBTitleEn: 'BIOMEDICAL EXECUTION, PPM & TECHNICAL SAFETY',
    domainBTitleAr: 'الصيانة الوقائية، الإصلاح والسلامة الهندسية',
    domainBSubtitleEn: 'Evaluated from CMMS/PPM completion logs, uptime metrics, electrical safety test records, and end-user feedback.',
    domainBSafeguardsEn: DEFAULT_NON_CLINICAL_B_SAFEGUARDS,
    domainBCriteria: [
      mk('B01', 'On-time execution of scheduled Preventive Maintenance (PPM) & sticker tagging', 'تنفيذ الصيانة الوقائية (PPM) في موعدها وتحديث ملصقات الفحص'),
      mk('B02', 'Rapid diagnostic troubleshooting & high first-time repair success rate', 'دقة وسرعة تشخيص الأعطال ونسبة النجاح في الإصلاح من المرة الأولى'),
      mk('B03', 'Electrical safety, ground-leakage & performance calibration testing accuracy', 'دقة اختبارات السلامة الكهربائية والمعايرة الفنية للأجهزة'),
      mk('B04', 'Completeness of work orders, service reports & equipment history logs', 'اكتمال توثيق أوامر العمل وتقارير الصيانة وسجل تاريخ كل جهاز'),
      mk('B05', 'Adherence to Lock-Out/Tag-Out (LOTO) & high-voltage/radiation interlock safety', 'الالتزام بإجراءات العزل الآمن (LOTO) وقواطع الأمان الكهربائية والإشعاعية'),
      mk('B06', 'Effective supervision of external vendor engineers & acceptance testing', 'الإشراف الدقيق على مهندسي الشركات الوكيلة واختبارات الاستلام'),
      mk('B07', 'Preventive checks on environmental controls (MRI chiller/cryogen, HVAC, UPS)', 'متابعة الأنظمة المساندة الحرجة (مبردات الرنين، الهيليوم، التكييف، UPS)'),
      mk('B08', 'Proactive user training reducing operator-error breakdowns', 'توجيه المشغلين لتقليل الأعطال الناتجة عن سوء الاستخدام'),
      mk('B09', 'Immediate hazard tagging & out-of-service isolation of unsafe devices', 'عزل الأجهزة غير الآمنة فوراً ووضع ملصق خارج الخدمة وتوثيق ذلك'),
      mk('B10', 'Accurate spare-parts verification, test-equipment calibration & workshop order', 'التحقق من قطع الغيار ومعايرة أجهزة الفحص وترتيب الورشة'),
    ],
    domainBDefaultJustification: 'Assessed via CMMS PPM completion and breakdown response logs.',
    domainCTitleEn: 'UPTIME VALUE, SERVICE SPEED & COST STEWARDSHIP',
    domainCTitleAr: 'استمرارية التشغيل، سرعة الاستجابة وترشيد التكلفة',
    domainCSubtitleEn: 'Focuses on minimizing clinical downtime, safeguarding revenue-critical imaging suites, and controlling spare-parts costs.',
    domainCSafeguardsEn: DEFAULT_NON_CLINICAL_C_SAFEGUARDS,
    domainCReviewerLabelEn: 'FMS / Department Head',
    domainCCriteria: [
      mk('C01', '100% PPM & safety-test compliance readiness for CBAHI / NRRC / Civil Defense', 'الجاهزية الكاملة لسجلات الصيانة والسلامة لتفتيشات سباهي والدفاع المدني'),
      mk('C02', 'Minimizing clinical equipment downtime (< target MTTR) preventing cancellations', 'تقليص زمن توقف الأجهزة ومنع إلغاء مواعيد المرضى'),
      mk('C03', 'Clinical team satisfaction with response speed & technical reliability', 'رضا الأقسام الطبية عن سرعة الاستجابة وجودة الإصلاح'),
      mk('C04', 'Clear status updates to dept. supervisors on pending repairs & parts ETA', 'إبلاغ المشرفين بشكل مستمر بحالة الإصلاح ومواعيد وصول القطع'),
      mk('C05', 'Emergency response time for critical ER/ICU/Imaging room failures', 'سرعة التدخل لأعطال أجهزة الطوارئ والعناية والأشعة الحرجة'),
      mk('C06', 'Zero preventable safety hazards or repeat failures post-repair', 'خلو الأداء من الأعطال المتكررة لنفس السبب أو المخاطر المهملة'),
      mk('C07', 'Verification of vendor warranty/contract coverage before paid repairs', 'التحقق من الضمان وعقود الصيانة قبل طلب إصلاحات مدفوعة'),
      mk('C08', 'Cost-effective troubleshooting & prudent spare-parts inventory management', 'ترشيد تكاليف الإصلاح والإدارة الحكيمة لمخزون قطع الغيار'),
    ],
    domainCDefaultJustification: 'Evaluated via equipment uptime % and service contract utilization reports.',
    section1Criteria: [],
    section2Criteria: [],
    section3Criteria: SHARED_SECTION3_PERSONAL.map(c => ({ ...c })),
    customStrengths: [
      { id: 'mnt_str_1', textAr: 'انتظام كامل في تنفيذ الصيانة الوقائية (PPM) وسرعة استجابة قلصت توقف الأجهزة.', textEn: '100% on-time PPM completion and rapid repairs minimizing equipment downtime.' },
    ],
    customImprovements: [
      { id: 'mnt_imp_1', textAr: 'تسريع إغلاق أوامر العمل إلكترونياً وتوثيق قراءات المعايرة فور الانتهاء.', textEn: 'Close CMMS work orders promptly with attached calibration measurements.' },
    ],
  },

  other: {
    category: 'other',
    labelAr: 'التقييم العام للموظف',
    labelEn: 'General Staff Profile',
    badgeColor: 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    icon: 'fa-user',
    evaluationModel: 'medical_staff',
    isClinicalMedicalProfile: false,
    formTitleEn: 'STAFF PERFORMANCE EVALUATION',
    formTitleAr: 'نموذج تقييم الأداء الشامل للموظف',
    profileSubtitleEn: 'Comprehensive Hospital Staff Evaluation Profile',
    profileSubtitleAr: 'ملف التقييم الوظيفي الشامل للموظف',
    jobDescriptionAr: 'نموذج التقييم الشامل المعتمد للموظفين وفق المحاور الثلاثة: الجودة والالتزام ومكافحة العدوى (25%)، الكفاءة التشغيلية وجودة الإنجاز وسلامة العمل (55%)، وتجربة المستفيدين وسرعة الإنجاز وترشيد الموارد (20%).',
    jobDescriptionEn: 'Comprehensive Staff Performance Evaluation: Quality & Compliance (25%), Core Operational Competency & Safety (55%), and Service Value, Experience & Resource Stewardship (20%).',
    keyDutiesAr: [
      'أداء المهام الوظيفية الموكلة بدقة وكفاءة وفي الوقت المحدد',
      'الالتزام بسياسات المستشفى ومعايير الجودة ومكافحة العدوى وسلامة المرضى',
      'التعاون الفعال، تحسين تجربة المستفيدين، والترشيد في استخدام الموارد',
    ],
    keyDutiesEn: [
      'Executing assigned duties accurately, safely and on schedule',
      'Compliance with hospital SOPs, IPC, quality & patient safety standards',
      'Effective teamwork, beneficiary satisfaction & prudent resource use',
    ],
    domainATitleEn: 'QUALITY OF WORK & COMPLIANCE',
    domainATitleAr: 'جودة العمل والالتزام المهني والمؤسسي',
    domainACriteria: [
      mk('A01', 'Compliance with organizational values, honesty & workplace punctuality', 'الالتزام بالقيم التنظيمية والأمانة والانضباط بمواعيد العمل'),
      mk('A02', 'Adherence to healthcare workplace ethics & data confidentiality', 'الالتزام بأخلاقيات بيئة العمل الصحية وسرية المعلومات'),
      mk('A03', 'Compliance with departmental policies, SOPs & hospital guidelines', 'الالتزام بسياسات القسم ولوائح وإجراءات المستشفى'),
      mk('A04', 'Compliance with Infection Prevention & Control (IPC) & Hand Hygiene', 'الالتزام بمعايير مكافحة العدوى ونظافة الأيدي والسلامة'),
      mk('A05', 'Contribution to quality improvement initiatives & continuous learning', 'المساهمة في مبادرات تحسين الجودة والتطوير المهني المستمر'),
      mk('A06', 'Active participation in unit meetings & constructive feedback acceptance', 'المشاركة في اجتماعات القسم وتقبل التوجيهات والنقد البناء'),
      mk('A07', 'Reliability during urgent tasks, coverage needs & assigned shifts', 'الاعتمادية في المهام العاجلة وتغطية احتياجات العمل'),
      mk('A08', 'Professional, respectful communication with patients, visitors & team', 'التواصل المهني واللبق مع المرضى والمراجعين وزملاء العمل'),
    ],
    domainBTitleEn: 'CORE JOB PERFORMANCE & SAFETY OUTCOMES',
    domainBTitleAr: 'الأداء الوظيفي الأساسي وسلامة التنفيذ',
    domainBSubtitleEn: 'Assess strictly against the employee’s assigned role responsibilities, quality audits, and documented supervisor observations.',
    domainBSafeguardsEn: DEFAULT_NON_CLINICAL_B_SAFEGUARDS,
    domainBCriteria: [
      mk('B01', 'Knowledge of job duties, procedures & accurate practical application', 'المعرفة بواجبات ومسؤوليات الوظيفة والقدرة على تطبيقها بدقة'),
      mk('B02', 'Work accuracy, productivity & consistently low error/rework rate', 'دقة وجودة العمل ومستوى الإنتاجية وانخفاض الأخطاء'),
      mk('B03', 'Problem-solving ability & sound judgment in daily operational issues', 'القدرة على حل مشكلات العمل وحسن التصرف في المواقف اليومية'),
      mk('B04', 'Completeness and reliability of work logs, documentation & reporting', 'اكتمال ودقة توثيق السجلات والتقارير المرتبطة بالعمل'),
      mk('B05', 'Patient & workplace safety adherence (IPSG, emergency readiness)', 'الالتزام بمعايير سلامة المرضى والبيئة المهنية والجاهزية للطوارئ'),
      mk('B06', 'Proper handling, care & readiness of assigned tools/equipment', 'المحافظة على الأدوات والأجهزة الموكلة وضمان جاهزيتها'),
      mk('B07', 'Timely completion of tasks & effective time-management under pressure', 'إنجاز المهام في وقتها وإدارة الوقت بكفاءة تحت ضغط العمل'),
      mk('B08', 'Smooth shift handover & clear coordination with peers and supervisors', 'جودة تسليم المهام والتنسيق الفعال مع الزملاء والمشرفين'),
      mk('B09', 'Proactive reporting of defects, safety hazards or operational risks (OVR)', 'المبادرة في الإبلاغ عن المخاطر والأعطال وملاحظات السلامة'),
      mk('B10', 'Adaptability to updated workflows, systems & departmental needs', 'المرونة في التكيف مع التحديثات التقنية وتطورات العمل'),
    ],
    domainBDefaultJustification: 'Assessed against standard staff role responsibilities and supervisor observations.',
    domainCTitleEn: 'SERVICE VALUE, EXPERIENCE & RESOURCE STEWARDSHIP',
    domainCTitleAr: 'قيمة الخدمة، تجربة المستفيدين وترشيد الموارد',
    domainCSubtitleEn: 'Evaluates stakeholder/patient satisfaction, service responsiveness, teamwork impact, and avoidance of operational waste.',
    domainCSafeguardsEn: DEFAULT_NON_CLINICAL_C_SAFEGUARDS,
    domainCReviewerLabelEn: 'Supervisor / Quality Delegate',
    domainCCriteria: [
      mk('C01', 'Compliance with institutional quality, accreditation & documentation norms', 'الالتزام بمتطلبات الجودة والاعتماد في مخرجات العمل'),
      mk('C02', 'Service speed & meeting departmental turnaround expectations', 'سرعة الاستجابة وتحقيق الزمن المستهدف لتقديم الخدمة'),
      mk('C03', 'Beneficiary / patient satisfaction feedback attributable to role', 'المساهمة الإيجابية في رضا المرضى والمراجعين'),
      mk('C04', 'Internal team & cross-departmental satisfaction with service delivery', 'رضا الأقسام الداخلية والزملاء عن جودة التعاون والخدمة'),
      mk('C05', 'Supportive response during urgent departmental needs or escalations', 'المساندة السريعة في الحالات العاجلة وتذليل العقبات'),
      mk('C06', 'Zero validated complaints & constructive resolution of feedback', 'خلو السجل من الشكاوى المثبتة وحسن معالجة الملاحظات'),
      mk('C07', 'Accurate record/billing/inventory verification preventing losses', 'دقة السجلات والبيانات لمنع الهدر أو الفقدان التشغيلي'),
      mk('C08', 'Responsible use of hospital time, equipment & consumables (anti-waste)', 'الاستخدام المسؤول للموارد والمستلزمات ومنع الهدر'),
    ],
    domainCDefaultJustification: 'Evaluated using departmental service and supervisor records.',
    section1Criteria: [],
    section2Criteria: [],
    section3Criteria: SHARED_SECTION3_PERSONAL.map(c => ({ ...c })),
  },
};

const computePctFromList = (list: MedicalCriterionItem[]): number | null => {
  let c3 = 0, c2 = 0, c1 = 0;
  list.forEach((item) => {
    if (item.rating === 3) c3++;
    else if (item.rating === 2) c2++;
    else if (item.rating === 1) c1++;
  });
  const n = c3 + c2 + c1;
  if (n === 0) return null;
  const raw = 3 * c3 + 2 * c2 + c1;
  return Math.round((raw / (n * 3)) * 1000) / 10;
};

export const createDefaultMedicalStaffData = (
  year?: number,
  category: JobEvaluationCategory = 'doctor'
): MedicalStaffEvaluationData => {
  const targetYear = year || new Date().getFullYear();
  const prof = JOB_EVALUATION_PROFILES[category] || JOB_EVALUATION_PROFILES.other;
  const domainACriteria = prof.domainACriteria.map(c => ({ ...c }));
  const domainBCriteria = prof.domainBCriteria.map(c => ({ ...c }));
  const domainCCriteria = prof.domainCCriteria.map(c => ({ ...c }));

  const pctA = computePctFromList(domainACriteria);
  const pctB = computePctFromList(domainBCriteria);
  const pctC = computePctFromList(domainCCriteria);

  const wA = pctA !== null ? Math.round(pctA * 0.25 * 10) / 10 : 0;
  const wB = pctB !== null ? Math.round(pctB * 0.55 * 10) / 10 : 0;
  const wC = pctC !== null ? Math.round(pctC * 0.2 * 10) / 10 : 0;
  const isNotFinal = pctA === null || pctB === null || pctC === null;
  const overallPercentage = isNotFinal ? 0 : Math.round(((pctA ?? 0) * 0.25 + (pctB ?? 0) * 0.55 + (pctC ?? 0) * 0.2) * 10) / 10;

  return {
    formTitleEn: prof.formTitleEn,
    formTitleAr: prof.formTitleAr,
    profileSubtitleEn: prof.profileSubtitleEn,
    profileSubtitleAr: prof.profileSubtitleAr,
    isClinicalMedicalProfile: Boolean(prof.isClinicalMedicalProfile),

    specialty: '',
    scfhsNumber: '',
    evaluationPeriod: `${targetYear}-01-01 to ${targetYear}-12-31`,
    evaluationPurpose: 'annual',
    unplannedReason: '',

    domainATitleEn: prof.domainATitleEn,
    domainATitleAr: prof.domainATitleAr,
    domainACriteria,
    domainAPercentage: pctA,
    domainAWeighted: wA,

    domainBTitleEn: prof.domainBTitleEn,
    domainBTitleAr: prof.domainBTitleAr,
    domainBSubtitleEn: prof.domainBSubtitleEn,
    domainBSafeguardsEn: [...prof.domainBSafeguardsEn],
    domainBCriteria,
    domainBPercentage: pctB,
    domainBWeighted: wB,
    domainBJustification: prof.domainBDefaultJustification || '',
    clinicalReviewerName: '',
    clinicalReviewDate: new Date().toISOString().split('T')[0],

    domainCTitleEn: prof.domainCTitleEn,
    domainCTitleAr: prof.domainCTitleAr,
    domainCSubtitleEn: prof.domainCSubtitleEn,
    domainCSafeguardsEn: [...prof.domainCSafeguardsEn],
    domainCReviewerLabelEn: prof.domainCReviewerLabelEn || 'Insurance Director / Delegate',
    domainCCriteria,
    domainCPercentage: pctC,
    domainCWeighted: wC,
    vbhcRecommendations: [],
    domainCSourcePeriod: `Jan - Dec ${targetYear}`,
    domainCJustification: prof.domainCDefaultJustification || '',
    domainCHodName: '',
    insuranceDirectorName: '',

    isNotFinal,
    overallPercentage,
    performanceDecisions: ['reappointment'],
    otherDecisionText: '',
    developmentPlan: [
      { id: 'dp_1', gapOrStrength: '', actionRequired: '', owner: '', targetDate: '', followUpKpi: '' },
    ],
    includeSupervisorSignature: true,
    includeHodSignature: true,
    hodName: '',
    hodSignature: '',
    hodDate: new Date().toISOString().split('T')[0],
    hrDirectorName: '',
    hrDirectorSignature: '',
    hrDirectorDate: '',
    medicalDirectorName: '',
    medicalDirectorSignature: '',
    medicalDirectorDate: '',
  };
};

export const JOB_PROFILE_OPTIONS: { category: JobEvaluationCategory; labelAr: string; labelEn: string }[] = [
  { category: 'doctor', labelAr: 'طبيب / استشاري (الكادر الطبي)', labelEn: 'Medical Staff / Physician' },
  { category: 'radiologist', labelAr: 'طبيب / استشاري أشعة تشخيصية', labelEn: 'Radiology Consultant / Specialist' },
  { category: 'technologist', labelAr: 'أخصائي أشعة / تقنية طبية', labelEn: 'Radiology Technologist / Specialist' },
  { category: 'specialist', labelAr: 'أخصائي طبي', labelEn: 'Medical Specialist' },
  { category: 'technician', labelAr: 'فني أشعة', labelEn: 'Radiology Technician' },
  { category: 'usg', labelAr: 'مساعد سونار (الموجات فوق الصوتية)', labelEn: 'Ultrasound Assistant' },
  { category: 'nurse', labelAr: 'تمريض', labelEn: 'Registered Nurse' },
  { category: 'reception', labelAr: 'موظف استقبال وعلاقات مرضى', labelEn: 'Reception & Patient Relations' },
  { category: 'rso', labelAr: 'مسؤول الحماية من الإشعاع (RSO)', labelEn: 'Radiation Safety Officer (RSO)' },
  { category: 'worker', labelAr: 'خدمات مساندة / مراسل / عامل', labelEn: 'Support Staff / Porter / Worker' },
  { category: 'supervisor', labelAr: 'مشرف قسم', labelEn: 'Department Supervisor' },
  { category: 'admin', labelAr: 'إداري / منسق', labelEn: 'Administrative Coordinator' },
  { category: 'maintenance', labelAr: 'صيانة طبية / هندسة حيوية', labelEn: 'Biomedical / Maintenance' },
  { category: 'other', labelAr: 'نموذج عام', labelEn: 'General Staff Profile' },
];

export const resolveEmployeeJobCategory = (
  user?: Partial<User> | null,
  positionText?: string
): JobEvaluationCategory => {
  const rawCat = String(user?.jobCategory || '').trim().toLowerCase();
  if (rawCat && rawCat in JOB_EVALUATION_PROFILES) {
    return rawCat as JobEvaluationCategory;
  }

  const rawRole = String(user?.role || '').trim().toLowerCase();
  if (rawRole === 'doctor') return 'doctor';
  if (rawRole === 'supervisor' || rawRole === 'manager') return 'supervisor';

  const txt = `${rawCat} ${rawRole} ${positionText || ''}`.toLowerCase();
  if (txt.includes('radiologist') || txt.includes('طبيب أشعة') || txt.includes('استشاري أشعة')) {
    return 'radiologist';
  }
  if (txt.includes('doctor') || txt.includes('physician') || txt.includes('consultant') || txt.includes('طبيب') || txt.includes('استشاري') || txt.includes('دكتور')) {
    return 'doctor';
  }
  if (txt.includes('usg') || txt.includes('ultrasound') || txt.includes('سونار')) return 'usg';
  if (txt.includes('rso') || txt.includes('radiation safety') || txt.includes('حماية الإشعاع')) return 'rso';
  if (txt.includes('technologist') || txt.includes('أخصائي أشعة')) return 'technologist';
  if (txt.includes('specialist') || txt.includes('أخصائي')) return 'specialist';
  if (txt.includes('technician') || txt.includes('فني')) return 'technician';
  if (txt.includes('nurse') || txt.includes('تمريض') || txt.includes('ممرض')) return 'nurse';
  if (txt.includes('reception') || txt.includes('استقبال')) return 'reception';
  if (txt.includes('worker') || txt.includes('porter') || txt.includes('عامل') || txt.includes('خدمات')) return 'worker';
  if (txt.includes('maint') || txt.includes('biomed') || txt.includes('صيانة')) return 'maintenance';
  if (txt.includes('supervisor') || txt.includes('مشرف')) return 'supervisor';
  if (txt.includes('admin') || txt.includes('إداري')) return 'admin';

  return 'other';
};

export const getJobEvaluationProfile = (category?: string): JobEvaluationProfile => {
  const key = (category || 'other').toLowerCase() as JobEvaluationCategory;
  return JOB_EVALUATION_PROFILES[key] || JOB_EVALUATION_PROFILES.other;
};
