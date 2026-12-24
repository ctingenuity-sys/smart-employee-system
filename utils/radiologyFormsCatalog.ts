export type FormCategoryKey =
  | 'requests'
  | 'safety_consent'
  | 'preparation'
  | 'patient_info'
  | 'procedures'
  | 'emergency_qc';

export type PrintModeKey = 'duplex' | 'single' | 'booklet';

export type FormTemplateId =
  | 'req_general'
  | 'req_mri_bmd'
  | 'req_histopathology'
  | 'safety_mri_screening'
  | 'consent_radiology'
  | 'consent_pregnancy'
  | 'safety_cardiac_ct'
  | 'prep_gi'
  | 'prep_us_abd_pelvis'
  | 'prep_ob_us'
  | 'prep_ivp'
  | 'prep_ctca'
  | 'info_contrast'
  | 'info_ctca_leaflet'
  | 'info_ct'
  | 'info_mammo'
  | 'proc_hsg_sedation'
  | 'proc_invasive_duplex'
  | 'proc_checklist_outside_or'
  | 'proc_interventional_eval'
  | 'crash_cart';

export type FormSourceType = 'recreated_from_original' | 'recreated_missing';

export interface RadiologyFormEntry {
  id: string;
  indexNo: string; // e.g. "153", "162", or "مكمّل"
  indexNoEn?: string;
  indexPages?: string; // e.g. "577–578"
  indexPagesEn?: string;
  titleEn: string;
  titleAr: string;
  category: FormCategoryKey;
  sourceType: FormSourceType;
  printMode: PrintModeKey;
  pageCount: number;
  sheetsNeeded: number;
  hasLandscapePage?: boolean;
  supportsQuickFill?: boolean;
  printNoteAr: string;
  printNoteEn: string;
  descriptionAr: string;
  descriptionEn: string;
  /** Original uploaded filename documented for audit reference only (no PDF stored) */
  originalFileName?: string;
  /** True when the original PDF filename didn't match its actual inside title */
  filenameMismatchNote?: string;
  filenameMismatchNoteEn?: string;
  /** Note about duplicate uploads mapped to this same form */
  duplicateNote?: string;
  duplicateNoteEn?: string;
  /** Note when the original PDF had out-of-order or rotated pages */
  pageOrderNote?: string;
  pageOrderNoteEn?: string;
  /** Native crisp A4 HTML/React template ID */
  templateId: FormTemplateId;
  /** Tags for quick search */
  keywords: string[];
}

export interface UploadedFileAuditRow {
  fileName: string;
  pages: number;
  trueTitleEn: string;
  trueTitleAr: string;
  status: 'matched' | 'renamed' | 'reordered' | 'duplicate';
  noteAr: string;
  noteEn: string;
  linkedFormId: string;
}

export interface PartXVIOfficialIndexRow {
  no: string;
  pages: string;
  titleEn: string;
  titleAr: string;
  printMode: PrintModeKey;
  sourceStatus: 'recreated_from_original' | 'recreated_missing';
  formId: string;
  imageGroup: 1 | 2;
}

export const FORM_CATEGORIES: {
  key: FormCategoryKey;
  ar: string;
  en: string;
  icon: string;
  badgeCls: string;
}[] = [
  {
    key: 'requests',
    ar: 'طلبات الفحوصات والأكواد',
    en: 'Request Forms & Codes',
    icon: 'fa-file-signature',
    badgeCls: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  {
    key: 'safety_consent',
    ar: 'السلامة والموافقات',
    en: 'Safety & Consents',
    icon: 'fa-shield-halved',
    badgeCls: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  {
    key: 'preparation',
    ar: 'مواعيد وتحضير الفحوصات',
    en: 'Appointment & Prep',
    icon: 'fa-calendar-check',
    badgeCls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  {
    key: 'patient_info',
    ar: 'نشرات معلومات المريض',
    en: 'Patient Info Leaflets',
    icon: 'fa-circle-info',
    badgeCls: 'bg-teal-50 text-teal-800 border-teal-200',
  },
  {
    key: 'procedures',
    ar: 'الإجراءات التداخلية والتخدير',
    en: 'Procedures & Sedation',
    icon: 'fa-syringe',
    badgeCls: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  {
    key: 'emergency_qc',
    ar: 'عربة الطوارئ وقوائم التحقق',
    en: 'Crash Cart & Checklists',
    icon: 'fa-kit-medical',
    badgeCls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
];

export const getCategoryMeta = (key: FormCategoryKey) =>
  FORM_CATEGORIES.find(c => c.key === key) || FORM_CATEGORIES[0];

export const PRINT_MODE_META: Record<
  PrintModeKey,
  { ar: string; en: string; shortAr: string; shortEn: string; cls: string; icon: string }
> = {
  duplex: {
    ar: 'وش وضهر (صفحتان لكل ورقة)',
    en: 'Duplex (Double-Sided)',
    shortAr: 'وش وضهر',
    shortEn: 'Duplex',
    cls: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    icon: 'fa-copy',
  },
  single: {
    ar: 'وش واحد فقط (صفحة واحدة)',
    en: 'Single-Sided (1 Page)',
    shortAr: 'وش واحد',
    shortEn: 'Single-Sided',
    cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: 'fa-file',
  },
  booklet: {
    ar: 'كتيب / ملف متعدد الأوراق (وش وضهر)',
    en: 'Multi-Sheet Packet (Duplex)',
    shortAr: 'كتيب وش وضهر',
    shortEn: 'Duplex Packet',
    cls: 'bg-purple-50 text-purple-800 border-purple-200',
    icon: 'fa-book-open',
  },
};

export const RADIOLOGY_FORMS_CATALOG: RadiologyFormEntry[] = [
  // ==================== REQUEST FORMS ====================
  {
    id: 'req-general-xray-ct-us',
    indexNo: '153',
    indexPages: '577–578',
    titleEn: 'X-Rays, Procedure, CT & Ultrasound Request Form',
    titleAr: 'نموذج طلب الأشعة العادية والمقطعية والملونة والموجات الصوتية',
    category: 'requests',
    sourceType: 'recreated_missing',
    printMode: 'duplex',
    pageCount: 2,
    sheetsNeeded: 1,
    supportsQuickFill: true,
    printNoteAr:
      'تُطبع وش وضهر على ورقة واحدة: الوجه الأول بيانات المريض والتاريخ السريري وتاريخ الحساسية، الوجه الخلفي القائمة الشاملة الكاملة لجميع فحوصات الأشعة العادية والمقطعية والسونار والدوبلر والإجراءات الخاصة.',
    printNoteEn:
      'Print double-sided on 1 sheet: Patient info & clinical details on front, complete X-Ray / CT / US / Doppler / Fluoroscopy checklist on back.',
    descriptionAr:
      'نموذج مفقود من الملفات المرفقة ومذكور في الفهرس (رقم 153). تم إنشاؤه من جديد بتصميم مستشفى الجدعاني الرسمي متضمناً جميع فحوصات الأشعة العادية والمقطعية والسونار والملونة.',
    descriptionEn:
      'Missing from the original uploads and listed in Part XVI index (#153). Recreated in official Al-Jedaani Hospital A4 format with comprehensive Plain X-Ray, CT, US/Doppler, and special procedure checklists.',
    templateId: 'req_general',
    keywords: [
      'request',
      'xray',
      'x-ray',
      'ct',
      'ultrasound',
      'doppler',
      'procedure',
      '153',
      'طلب',
      'اشعة عادية',
      'مقطعية',
      'سونار',
      'دوبلر',
    ],
  },
  {
    id: 'req-mri-bmd',
    indexNo: '154',
    indexPages: '579–580',
    titleEn: 'MRI & BMD Request Form (with Service Codes)',
    titleAr: 'نموذج طلب أشعة الرنين المغناطيسي وهشاشة العظام (مع قائمة الأكواد)',
    category: 'requests',
    sourceType: 'recreated_from_original',
    printMode: 'duplex',
    pageCount: 2,
    sheetsNeeded: 1,
    supportsQuickFill: true,
    printNoteAr:
      'تُطبع وش وضهر على ورقة واحدة: نموذج الطلب بالوجه الأمامي (ص1) وقائمة أكواد MRI و BMD الكاملة بالوجه الخلفي (ص2).',
    printNoteEn:
      'Print double-sided on 1 sheet: Request Form on front, complete MRI (020300–020378) & BMD (020201–020205) service codes on back.',
    descriptionAr:
      'منقول ومُعاد إنشاؤه بالكامل بتنسيق أبيض نقي للطباعة: يشمل بيانات المريض وموانع الرنين المغناطيسي (A–K) وجميع أكواد MRI (020300–020378) وBMD (020201–020205).',
    descriptionEn:
      'Recreated faithfully from the original PDF in crisp classic ruled layout: patient details, MRI contraindications (A–K), BMD measurements, and full MRI (020300–020378) & BMD (020201–020205) service codes.',
    originalFileName: 'compressed-Mri_request_953c273e.pdf',
    pageOrderNote:
      'تم تصحيح ترتيب الأصل أثناء إعادة الإنشاء ليبدأ بنموذج الطلب على الوجه الأول وتأتي قائمة الأكواد على الوجه الخلفي.',
    pageOrderNoteEn:
      'Reordered during recreation so the Request Form prints on the front and the Service Codes print on the back.',
    templateId: 'req_mri_bmd',
    keywords: ['mri', 'bmd', 'request', 'codes', '154', 'رنين', 'هشاشة عظام', 'أكواد', 'طلب رنين'],
  },
  {
    id: 'req-histopathology',
    indexNo: 'مكمّل',
    indexNoEn: 'Supp.',
    indexPages: '—',
    titleEn: 'Histopathology Request Form',
    titleAr: 'نموذج طلب فحص أنسجة (Histopathology)',
    category: 'requests',
    sourceType: 'recreated_from_original',
    printMode: 'single',
    pageCount: 1,
    sheetsNeeded: 1,
    supportsQuickFill: true,
    printNoteAr: 'تُطبع وش واحد فقط (صفحة واحدة A4).',
    printNoteEn: 'Print single-sided (1 A4 page).',
    descriptionAr:
      'منقول ومُعاد إنشاؤه بتصميم نقي للطباعة: يشمل مكان الملصق والتاريخ السريري والتشخيص والنتائج الإشعاعية والعمليات وتوقيع الجراح وختمه.',
    descriptionEn:
      'Recreated in crisp A4 format with sticker box, brief clinical history, clinical diagnosis, radiological/operative findings, and surgeon signature/stamp.',
    originalFileName: 'compressed-Hsg__1__8a77ce8b.pdf',
    filenameMismatchNote:
      'كان اسم الملف المرفق «Hsg (1)»، لكن محتواه الفعلي من الداخل هو نموذج طلب تحليل أنسجة (Histopathology Request Form).',
    filenameMismatchNoteEn:
      'Originally uploaded as "Hsg (1)", but the actual content inside is the Histopathology Request Form.',
    templateId: 'req_histopathology',
    keywords: ['histopathology', 'pathology', 'biopsy', 'tissue', 'أنسجة', 'خزعة', 'باثولوجي', 'hsg'],
  },

  // ==================== SAFETY & CONSENTS ====================
  {
    id: 'safety-mri-screening',
    indexNo: '155',
    indexPages: '581–582',
    titleEn: 'MRI Safety Screening Form (Arabic & English)',
    titleAr: 'استمارة فحص السلامة للتصوير بالرنين المغناطيسي (عربي + إنجليزي)',
    category: 'safety_consent',
    sourceType: 'recreated_from_original',
    printMode: 'duplex',
    pageCount: 2,
    sheetsNeeded: 1,
    supportsQuickFill: true,
    printNoteAr:
      'تُطبع وش وضهر على ورقة واحدة: النسخة العربية على الوجه الأول والنسخة الإنجليزية على الوجه الخلفي.',
    printNoteEn: 'Print double-sided on 1 sheet: Arabic on front, English on back.',
    descriptionAr:
      'مُعادة الإنشاء بتصميم أبيض نقي للطباعة: تشمل أسئلة السلامة الـ 15 الكاملة وجدول النساء وتوقيع المريض وفني الأشعة.',
    descriptionEn:
      'Recreated in crisp A4 duplex format with all 15 safety screening questions, female patient section, and patient/radiographer signature lines.',
    originalFileName: 'compressed-Mri_saftey_a589aa12.pdf',
    duplicateNote:
      'تم دمج النسخة الإنجليزية المكررة التي كانت مرفقة باسم «GI_prep (1)» داخل هذا النموذج الموحد.',
    duplicateNoteEn:
      'Merged the duplicate English-only scan previously mislabeled as "GI_prep (1)" into this unified duplex form.',
    templateId: 'safety_mri_screening',
    keywords: ['mri', 'safety', 'screening', 'pacemaker', '155', 'رنين', 'سلامة', 'استمارة سلامة', 'فحص سلامة'],
  },
  {
    id: 'consent-radiology-general',
    indexNo: '160',
    indexPages: '587–588',
    titleEn: 'Radiology Consent Form (Contrast & Procedures)',
    titleAr: 'نموذج الإقرار والموافقة لإجراء فحوصات الأشعة والصبغة',
    category: 'safety_consent',
    sourceType: 'recreated_missing',
    printMode: 'duplex',
    pageCount: 2,
    sheetsNeeded: 1,
    supportsQuickFill: true,
    printNoteAr:
      'تُطبع وش وضهر على ورقة واحدة: الإقرار باللغة الإنجليزية على الوجه الأول وبالعربية على الوجه الخلفي.',
    printNoteEn: 'Print double-sided on 1 sheet: English on front, Arabic on back.',
    descriptionAr:
      'نموذج مفقود من الملفات المرفقة ومذكور في الفهرس (رقم 160). تم إنشاؤه من جديد متضمناً فحص الحساسية والكلى وموافقة المريض والطبيب والشاهد.',
    descriptionEn:
      'Missing from original uploads (#160). Recreated with allergy/renal screening checkboxes and patient, physician, and witness signature blocks.',
    templateId: 'consent_radiology',
    keywords: ['consent', 'radiology', 'contrast', '160', 'موافقة', 'إقرار', 'صبغة', 'توقيع مريض'],
  },
  {
    id: 'consent-ct-xray-pregnancy',
    indexNo: '161',
    indexPages: '589',
    titleEn: 'CT / X-Ray Pregnancy Consent Form',
    titleAr: 'نموذج موافقة للحامل لإجراء أشعة عادية أو مقطعية',
    category: 'safety_consent',
    sourceType: 'recreated_from_original',
    printMode: 'single',
    pageCount: 1,
    sheetsNeeded: 1,
    supportsQuickFill: true,
    printNoteAr: 'تُطبع وش واحد فقط (ورقة واحدة ثنائية اللغة: إنجليزي وعربي جنباً إلى جنب).',
    printNoteEn: 'Print single-sided (1 bilingual EN/AR page).',
    descriptionAr:
      'منقول حرفياً بتصميم طباعة نقي ثنائي اللغة لجميع النساء من عمر 16 إلى 50 سنة قبل الأشعة العادية أو المقطعية.',
    descriptionEn:
      'Recreated verbatim in bilingual side-by-side EN/AR layout for all female patients aged 16–50 prior to CT or X-ray imaging.',
    originalFileName: 'compressed-Pregnancy_e2f896ea.pdf',
    templateId: 'consent_pregnancy',
    keywords: ['pregnancy', 'consent', 'ct', 'xray', 'lmp', '161', 'حمل', 'حامل', 'موافقة حامل', 'دورة'],
  },
  {
    id: 'safety-cardiac-ct-questionnaire',
    indexNo: '164 مكمّل',
    indexNoEn: '164 Supp.',
    indexPages: 'ملحق CTCA',
    indexPagesEn: 'CTCA Annex',
    titleEn: 'Cardiac CT Patient Safety Questionnaire & Worksheet',
    titleAr: 'استبيان سلامة المريض وورقة عمل الأشعة المقطعية للقلب (Cardiac CT)',
    category: 'safety_consent',
    sourceType: 'recreated_from_original',
    printMode: 'duplex',
    pageCount: 3,
    sheetsNeeded: 2,
    supportsQuickFill: true,
    printNoteAr:
      'تُطبع على ورقتين (وش وضهر): الورقة 1 تحتوي ص1 (بيانات المريض وأسئلة القلب) + ص2 (الموانع والتوقيع)، والورقة 2 وجه واحد لورقة عمل الطبيب والفني (ص3).',
    printNoteEn:
      'Print duplex on 2 sheets: Sheet 1 (p.1 front + p.2 back Questionnaire), Sheet 2 (p.3 Worksheet).',
    descriptionAr:
      'منقول ومُعاد ترتيبه تلقائياً (1←2←3) بتصميم أبيض واضح للطباعة شامل جدول البيتا بلوكر والـ GTN والميتفورمين والفيراباميل وورقة عمل القياسات الحيوية.',
    descriptionEn:
      'Recreated in corrected order (1→2→3) covering beta-blocker, GTN, metformin, and verapamil contraindications plus the Cardiac CT vitals/drugs worksheet.',
    originalFileName: 'compressed-Cardiac_a362c49a.pdf',
    pageOrderNote:
      'الأصل كان يبدأ بالصفحة 3 ثم 1 ثم 2 — تم إعادة ترتيبه تلقائياً أثناء الإنشاء إلى 1 ← 2 ← 3.',
    pageOrderNoteEn:
      'Original scan started with page 3, then 1, then 2 — reordered cleanly to 1 → 2 → 3.',
    templateId: 'safety_cardiac_ct',
    keywords: [
      'cardiac',
      'ct',
      'ctca',
      'questionnaire',
      'worksheet',
      'beta blocker',
      'gtn',
      'قلب',
      'شرايين',
      'استبيان قلب',
    ],
  },

  // ==================== PREPARATION & APPOINTMENTS ====================
  {
    id: 'prep-gi-studies',
    indexNo: '156',
    indexPages: '583',
    titleEn: 'Appointment & Preparation for GI Studies',
    titleAr: 'موعد وتحضير فحوصات الجهاز الهضمي الملونة (GI Studies)',
    category: 'preparation',
    sourceType: 'recreated_missing',
    printMode: 'single',
    pageCount: 1,
    sheetsNeeded: 1,
    supportsQuickFill: true,
    printNoteAr: 'تُطبع وش واحد فقط (ورقة واحدة ثنائية اللغة: إنجليزي وعربي جنباً إلى جنب).',
    printNoteEn: 'Print single-sided (1 bilingual EN/AR page).',
    descriptionAr:
      'نموذج مفقود من الملفات المرفقة (الملف المسمى GI_prep كان استمارة سلامة رنين!). تم إنشاؤه شاملاً Barium Swallow / Meal / Follow-Through / Enema.',
    descriptionEn:
      'Missing from original uploads (the file named GI_prep was actually an MRI safety form). Recreated covering Barium Swallow, Meal, Follow-Through, and Enema.',
    templateId: 'prep_gi',
    keywords: ['gi', 'barium', 'swallow', 'meal', 'enema', 'prep', '156', 'تحضير', 'جهاز هضمي', 'باريوم', 'معدة'],
  },
  {
    id: 'prep-us-abdomen-pelvis',
    indexNo: '157',
    indexPages: '584',
    titleEn: 'Appointment & Preparation for Ultrasound Abdomen & Pelvis',
    titleAr: 'موعد وتحضير الموجات الصوتية للبطن والحوض (Ultrasound)',
    category: 'preparation',
    sourceType: 'recreated_from_original',
    printMode: 'single',
    pageCount: 1,
    sheetsNeeded: 1,
    supportsQuickFill: true,
    printNoteAr: 'تُطبع وش واحد فقط (ورقة واحدة ثنائية اللغة: إنجليزي وعربي جنباً إلى جنب).',
    printNoteEn: 'Print single-sided (1 bilingual EN/AR page).',
    descriptionAr:
      'منقول حرفياً بتصميم طباعة نقي: تعليمات الصيام لأعلى البطن بعد الساعة 10 مساءً وشرب الماء لامتلاء المثانة عند فحص الحوض.',
    descriptionEn:
      'Recreated verbatim in bilingual EN/AR layout: fasting after 10:00 PM for upper abdomen and full bladder instructions for pelvis ultrasound.',
    originalFileName: 'compressed-Abd_pel_prep_c26899d3.pdf',
    templateId: 'prep_us_abd_pelvis',
    keywords: ['ultrasound', 'abdomen', 'pelvis', 'prep', 'fasting', '157', 'سونار', 'بطن', 'حوض', 'تحضير سونار'],
  },
  {
    id: 'prep-us-obstetrics',
    indexNo: '158',
    indexPages: '585',
    titleEn: 'Appointment & Preparation for Ultrasound Obstetrics',
    titleAr: 'موعد وتحضير الموجات الصوتية للحمل والنساء (Obstetrics US)',
    category: 'preparation',
    sourceType: 'recreated_missing',
    printMode: 'single',
    pageCount: 1,
    sheetsNeeded: 1,
    supportsQuickFill: true,
    printNoteAr: 'تُطبع وش واحد فقط (ورقة واحدة ثنائية اللغة: إنجليزي وعربي جنباً إلى جنب).',
    printNoteEn: 'Print single-sided (1 bilingual EN/AR page).',
    descriptionAr:
      'نموذج مفقود من الملفات المرفقة ومذكور في الفهرس (رقم 158). تم إنشاؤه لتعليمات الثلث الأول والثاني والثالث من الحمل.',
    descriptionEn:
      'Missing from original uploads (#158). Recreated with 1st, 2nd, and 3rd trimester preparation instructions in bilingual EN/AR format.',
    templateId: 'prep_ob_us',
    keywords: ['obstetrics', 'pregnancy', 'ultrasound', 'prep', '158', 'سونار حمل', 'نساء وتوليد', 'حمل', 'تحضير'],
  },
  {
    id: 'prep-ivp',
    indexNo: '159',
    indexPages: '586',
    titleEn: 'Appointment & Preparation for I.V.P.',
    titleAr: 'موعد وتحضير الأشعة الملونة للمسالك البولية (I.V.P.)',
    category: 'preparation',
    sourceType: 'recreated_from_original',
    printMode: 'single',
    pageCount: 1,
    sheetsNeeded: 1,
    supportsQuickFill: true,
    printNoteAr: 'تُطبع وش واحد فقط (ورقة واحدة ثنائية اللغة: إنجليزي وعربي جنباً إلى جنب).',
    printNoteEn: 'Print single-sided (1 bilingual EN/AR page).',
    descriptionAr:
      'منقول حرفياً بتصميم نقي للطباعة: تعليمات حمية السوائل وزيت الخروع الساعة 9 مساءً والصيام بعد منتصف الليل وتوقيع الموافقة وإحضار الأشعة السابقة.',
    descriptionEn:
      'Recreated verbatim: clear-fluid diet, castor oil at 9:00 PM, NPO after midnight, signed consent, and bringing prior X-rays.',
    originalFileName: 'compressed-Ivp_e7c2c146.pdf',
    templateId: 'prep_ivp',
    keywords: ['ivp', 'urogram', 'kidney', 'castor oil', 'prep', '159', 'مسالك', 'كلى', 'زيت خروع', 'تحضير'],
  },
  {
    id: 'prep-ctca',
    indexNo: '164',
    indexPages: '611',
    titleEn: 'Appointment & Preparation for CTCA (CT Coronary Angiography)',
    titleAr: 'موعد وتحضير الأشعة المقطعية لتصوير الأوعية التاجية للقلب (CTCA)',
    category: 'preparation',
    sourceType: 'recreated_from_original',
    printMode: 'single',
    pageCount: 1,
    sheetsNeeded: 1,
    supportsQuickFill: true,
    printNoteAr: 'تُطبع وش واحد فقط (ورقة واحدة ثنائية اللغة: إنجليزي وعربي جنباً إلى جنب).',
    printNoteEn: 'Print single-sided (1 bilingual EN/AR page).',
    descriptionAr:
      'منقول حرفياً بجميع البنود الـ 10 (استشارة القلب والبيتا بلوكر ومنع الكافيين 24 ساعة وشرب السوائل وتوقيع إقرار الصبغة وإحضار التقارير السابقة).',
    descriptionEn:
      'Recreated verbatim with all 10 bilingual instructions: cardiac consult, 3 days beta blockers, 24h caffeine avoidance, hydration, consent, and prior reports.',
    originalFileName: 'compressed-Cronoray_9c5699cf.pdf',
    templateId: 'prep_ctca',
    keywords: ['ctca', 'coronary', 'angiography', 'prep', 'caffeine', '164', 'تاجية', 'شرايين', 'كافيين', 'تحضير قلب'],
  },

  // ==================== PATIENT INFO LEAFLETS ====================
  {
    id: 'info-iodinated-contrast',
    indexNo: '163',
    indexPages: '598',
    titleEn: 'Patient Information Regarding Iodinated Contrast Injections',
    titleAr: 'معلومات للمريض بخصوص حقن صبغة اليود في الوريد أو المفصل',
    category: 'patient_info',
    sourceType: 'recreated_from_original',
    printMode: 'single',
    pageCount: 1,
    sheetsNeeded: 1,
    supportsQuickFill: true,
    printNoteAr: 'تُطبع وش واحد فقط (ورقة واحدة ثنائية اللغة مع مكان توقيع المريض/ولي الأمر).',
    printNoteEn: 'Print single-sided (1 bilingual EN/AR page with patient signature line).',
    descriptionAr:
      'منقول حرفياً بتصميم طباعة أبيض نقي: شرح فائدة الصبغة والأعراض الطبيعية ومخاطر الحساسية وتوقيع المريض وولي الأمر.',
    descriptionEn:
      'Recreated verbatim in bilingual EN/AR layout explaining contrast purpose, normal warm flush sensations, allergy risks, and patient/guardian signature.',
    originalFileName: 'compressed-Patient_8699172d.pdf',
    duplicateNote:
      'كان هناك ملف مطابق مرفق باسم «Patient (1)» — تم دمجهما في هذا النموذج الواحد.',
    duplicateNoteEn:
      'A duplicate upload named "Patient (1)" was identical and merged into this single form.',
    templateId: 'info_contrast',
    keywords: ['contrast', 'iodine', 'dye', 'patient info', '163', 'صبغة', 'يود', 'معلومات صبغة', 'حساسية'],
  },
  {
    id: 'info-ctca-leaflet',
    indexNo: '164 مكمّل',
    indexNoEn: '164 Supp.',
    indexPages: 'نشرة 4 ص',
    indexPagesEn: '4-p Leaflet',
    titleEn: 'Computed Tomography Coronary Angiogram (CTCA) — Patient Information Leaflet',
    titleAr: 'نشرة معلومات المريض — الأشعة المقطعية للشرايين التاجية (CTCA)',
    category: 'patient_info',
    sourceType: 'recreated_from_original',
    printMode: 'duplex',
    pageCount: 4,
    sheetsNeeded: 2,
    printNoteAr: 'تُطبع وش وضهر على ورقتين (4 صفحات مرتبة 1 ← 2 ← 3 ← 4).',
    printNoteEn: 'Print double-sided on 2 sheets (ordered Pages 1 → 2 → 3 → 4).',
    descriptionAr:
      'منقولة حرفياً ومرتبة بشكل صحيح من 1 إلى 4: تشرح ما هو الفحص، التحضير، خطوات الفحص، المدة، الفوائد والمخاطر، وما بعد الفحص.',
    descriptionEn:
      'Recreated verbatim in proper order (1→2→3→4): explains CT/CTCA, preparation, during scan, duration, aftercare, benefits, and risks.',
    originalFileName: 'compressed-CTCA_66636ae7.pdf',
    pageOrderNote:
      'الأصل كان مرتباً بشكل خاطئ (ص3، ص1، ص2، ص4) — تم إعادة إنشائه بترتيب صحيح 1 ← 2 ← 3 ← 4.',
    pageOrderNoteEn:
      'Original scan was out of order (3, 1, 2, 4) — recreated in correct sequence 1 → 2 → 3 → 4.',
    templateId: 'info_ctca_leaflet',
    keywords: ['ctca', 'leaflet', 'coronary', 'patient information', 'نشرة', 'معلومات مريض', 'شرايين تاجية'],
  },
  {
    id: 'info-ct-scanning',
    indexNo: '164',
    indexPages: '612–613',
    titleEn: 'CT Scanning Patient Information',
    titleAr: 'نشرة معلومات المريض — فحص الأشعة المقطعية (CT Scan)',
    category: 'patient_info',
    sourceType: 'recreated_missing',
    printMode: 'duplex',
    pageCount: 2,
    sheetsNeeded: 1,
    printNoteAr: 'تُطبع وش وضهر على ورقة واحدة: الإنجليزي على الوجه الأول والعربي على الوجه الخلفي.',
    printNoteEn: 'Print double-sided on 1 sheet: English on front, Arabic on back.',
    descriptionAr:
      'نموذج مفقود من الملفات المرفقة ومذكور في الفهرس (رقم 164، ص 612–613). تم إنشاؤه كاملاً بالعربي والإنجليزي.',
    descriptionEn:
      'Missing from original uploads (#164, pp. 612–613). Recreated completely in English (front) and Arabic (back).',
    templateId: 'info_ct',
    keywords: ['ct', 'scanning', 'patient info', 'leaflet', '612', 'مقطعية', 'معلومات مريض', 'نشرة'],
  },
  {
    id: 'info-mammography',
    indexNo: '165',
    indexPages: '614–615',
    titleEn: 'Mammography Information Leaflet',
    titleAr: 'نشرة معلومات المريضة — فحص الماموجرام (أشعة الثدي)',
    category: 'patient_info',
    sourceType: 'recreated_missing',
    printMode: 'duplex',
    pageCount: 2,
    sheetsNeeded: 1,
    printNoteAr: 'تُطبع وش وضهر على ورقة واحدة: الإنجليزي على الوجه الأول والعربي على الوجه الخلفي.',
    printNoteEn: 'Print double-sided on 1 sheet: English on front, Arabic on back.',
    descriptionAr:
      'نموذج مفقود من الملفات المرفقة ومذكور في الفهرس (رقم 165، ص 614–615). تم إنشاؤه بتعليمات التحضير وما بعد الفحص.',
    descriptionEn:
      'Missing from original uploads (#165, pp. 614–615). Recreated with preparation, exam steps, and aftercare in English (front) and Arabic (back).',
    templateId: 'info_mammo',
    keywords: ['mammography', 'breast', 'mammogram', 'leaflet', '614', 'ماموجرام', 'ثدي', 'نشرة'],
  },

  // ==================== PROCEDURES & SEDATION ====================
  {
    id: 'proc-hsg-ct-sedation',
    indexNo: '162',
    indexPages: '590–597',
    titleEn: 'Hysterosalpingography / C.T. Scans — Conscious Sedation Record',
    titleAr: 'ملف التخدير الواعي — أشعة الصبغة للرحم والأشعة المقطعية (HSG / CT)',
    category: 'procedures',
    sourceType: 'recreated_from_original',
    printMode: 'booklet',
    pageCount: 6,
    sheetsNeeded: 3,
    hasLandscapePage: true,
    supportsQuickFill: true,
    printNoteAr:
      'كتيب من 6 صفحات (3 أوراق وش وضهر): الغلاف، إذن الدخول، الفحص السريري وأوامر الطبيب، الموافقة العربية، الموافقة الإنجليزية + MRF-017، وجدول متابعة التخدير الواعي (بالعرض Landscape تلقائياً).',
    printNoteEn:
      '6-page packet (3 duplex sheets): Cover, Admission, Exam/Orders, Arabic Consent, EN Consent + MRF-017, and Landscape Sedation Flow Sheet.',
    descriptionAr:
      'مُعاد إنشاؤه بالكامل من جديد (6 صفحات مرتبة ومعتدلة بدون أي ميلان أو تصوير) شاملاً نموذج MRF-017 وجدول مراقبة التخدير كل 5 دقائق بالوضع الأفقي.',
    descriptionEn:
      'Completely rebuilt (6 upright ordered pages) including Admission Sheet, Doctors’ Order, bilingual Consents, Pre-Anesthetic Evaluation (MRF-017), and Landscape Sedation Flow Sheet.',
    originalFileName: 'compressed-Hsg_3ff909d7.pdf',
    pageOrderNote:
      'الأصل كان يحتوي صفحات مائلة 90° ومعكوسة الترتيب — تم بناؤه من جديد مرتباً ومعتدلاً من ص1 إلى ص6.',
    pageOrderNoteEn:
      'Original scan had pages rotated 90° and reversed — rebuilt upright and properly ordered from page 1 to 6.',
    templateId: 'proc_hsg_sedation',
    keywords: ['hsg', 'sedation', 'conscious', 'anesthesia', 'mrf-017', '162', 'تخدير', 'رحم', 'صبغة رحم', 'ملف تخدير'],
  },
  {
    id: 'proc-invasive-notes-duplex',
    indexNo: '164 + 165',
    indexPages: '599–600',
    titleEn: 'Invasive Procedure Notes & Pre-Procedure Checklist (Time-Out)',
    titleAr: 'ملاحظات الإجراءات التداخلية + قائمة التحقق والـ Time-Out (وش وضهر)',
    category: 'procedures',
    sourceType: 'recreated_from_original',
    printMode: 'duplex',
    pageCount: 2,
    sheetsNeeded: 1,
    supportsQuickFill: true,
    printNoteAr:
      'تُطبع وش وضهر على ورقة واحدة: الوجه الأول Invasive Procedure Notes والوجه الخلفي Checklist / Time-Out كما ينص النموذج نفسه.',
    printNoteEn:
      'Print double-sided on 1 sheet: Invasive Procedure Notes front, Verification & Time-Out Checklist back.',
    descriptionAr:
      'منقول ومُعاد إنشاؤه بتنسيق نقي للطباعة: توثيق الإجراءات التداخلية والنتائج والمضاعفات والعينات، ومعه على الظهر قائمة التحقق وخطوات Time-Out.',
    descriptionEn:
      'Recreated in crisp duplex A4 format: Invasive Procedure Notes on the front and Pre-Procedure Verification & Time-Out Checklist on the back.',
    originalFileName: 'compressed-Invasive_41d27df0.pdf',
    templateId: 'proc_invasive_duplex',
    keywords: ['invasive', 'procedure', 'notes', 'timeout', 'time-out', '164', '165', 'تداخلي', 'ملاحظات', 'تايم اوت'],
  },

  // ==================== CHECKLISTS & CRASH CART ====================
  {
    id: 'proc-checklist-outside-or',
    indexNo: '165',
    indexPages: '600',
    titleEn: 'Checklist for Invasive Procedures (Outside O.R.)',
    titleAr: 'قائمة التحقق للإجراءات التداخلية خارج غرفة العمليات (Outside O.R.)',
    category: 'emergency_qc',
    sourceType: 'recreated_from_original',
    printMode: 'single',
    pageCount: 1,
    sheetsNeeded: 1,
    supportsQuickFill: true,
    printNoteAr:
      'تُطبع وش واحد فقط (نسخة مستقلة خارج العمليات)، أو تُستخدم كظهر لنموذج Invasive Procedure Notes.',
    printNoteEn: 'Print single-sided (standalone copy, Date: 01-06-2018).',
    descriptionAr:
      'منقولة ومُعادة الإنشاء بتصميم نقي للطباعة: تحديد الهوية، الموافقة، تعليم الموقع، وخطوات الـ Time-Out (المؤرخة 01-06-2018).',
    descriptionEn:
      'Standalone recreated checklist (Date: 01-06-2018) covering two-identifier verification, consent, site marking, and verbal Time-Out steps.',
    originalFileName: 'compressed-Checklist_ac37479e.pdf',
    templateId: 'proc_checklist_outside_or',
    keywords: ['checklist', 'outside or', 'invasive', 'timeout', '165', 'خارج العمليات', 'قائمة تحقق'],
  },
  {
    id: 'proc-interventional-evaluation',
    indexNo: '162 (م2)',
    indexNoEn: '162 (p.2)',
    indexPages: '601',
    titleEn: 'Interventional Procedure Evaluation Checklist',
    titleAr: 'قائمة تقييم إجراءات الأشعة التداخلية',
    category: 'emergency_qc',
    sourceType: 'recreated_from_original',
    printMode: 'single',
    pageCount: 1,
    sheetsNeeded: 1,
    supportsQuickFill: true,
    printNoteAr: 'تُطبع وش واحد فقط (ورقة واحدة شاملة التخطيط وما قبل وما بعد الإجراء).',
    printNoteEn: 'Print single-sided (1 full evaluation page).',
    descriptionAr:
      'منقولة حرفياً بجميع المراحل الثلاث: (A) التخطيط والتحضير والفحوصات، (B1) قبل الإجراء، (B2) بعد الإجراء وتوثيق النتائج والفوترة.',
    descriptionEn:
      'Recreated verbatim with all three phases: (A) Planning & Preparation, (B1) Before Procedure, and (B2) After Procedure with radiologist sign-off.',
    originalFileName: 'compressed-Intravenous_e3be7f5e.pdf',
    filenameMismatchNote:
      'كان اسم الملف المرفق «Intravenous»، لكن محتواه الفعلي من الداخل هو قائمة تقييم إجراءات الأشعة التداخلية (Interventional Procedure Evaluation Checklist).',
    filenameMismatchNoteEn:
      'Originally uploaded as "Intravenous", but its true internal title is Interventional Procedure Evaluation Checklist.',
    templateId: 'proc_interventional_eval',
    keywords: ['interventional', 'evaluation', 'checklist', '601', 'تداخلية', 'تقييم', 'intravenous'],
  },
  {
    id: 'qc-crash-cart-pack',
    indexNo: '163 (م2)',
    indexNoEn: '163 (p.2)',
    indexPages: '602–610',
    titleEn: 'Crash Cart List, Daily Checklist & Daily Medicine Checklist',
    titleAr: 'قائمة عربة الطوارئ + الفحص اليومي للعربة + الفحص اليومي للأدوية',
    category: 'emergency_qc',
    sourceType: 'recreated_missing',
    printMode: 'booklet',
    pageCount: 3,
    sheetsNeeded: 2,
    hasLandscapePage: true,
    printNoteAr:
      'حزمة من 3 صفحات (تُطبع وش وضهر على ورقتين أو مفردة لتعليقها شهرياً، الصفحة الثانية Days 1–31 تطبع بالعرض Landscape تلقائياً).',
    printNoteEn:
      '3-page monthly pack: Standard Contents List, Landscape Daily Cart Checklist (Days 1–31), Daily Medication Checklist.',
    descriptionAr:
      'نموذج مفقود من الملفات المرفقة ومذكور في الفهرس (رقم 163، ص 602–610). تم إنشاؤه من جديد جاهزاً للطباعة الشهرية.',
    descriptionEn:
      'Missing from original uploads (#163, pp. 602–610). Recreated as a monthly 3-page pack with automatic landscape layout on the Days 1–31 sheet.',
    templateId: 'crash_cart',
    keywords: ['crash cart', 'emergency', 'daily checklist', 'medicine', '602', 'عربة طوارئ', 'أدوية طوارئ', 'فحص يومي'],
  },
];

/** Complete text audit of all 16 previously uploaded PDF files (now replaced by clean HTML forms) */
export const UPLOADED_FILES_AUDIT: UploadedFileAuditRow[] = [
  {
    fileName: 'compressed-CTCA_66636ae7.pdf',
    pages: 4,
    trueTitleEn: 'CTCA Patient Information Leaflet',
    trueTitleAr: 'نشرة معلومات المريض — أشعة مقطعية للشرايين التاجية',
    status: 'reordered',
    noteAr: 'تم استبداله بنموذج HTML نقي مرتب 1←2←3←4 وحذف ملف الـ PDF الثقيل لتوفير المساحة.',
    noteEn: 'Replaced with a clean HTML template ordered 1→2→3→4; heavy PDF deleted.',
    linkedFormId: 'info-ctca-leaflet',
  },
  {
    fileName: 'compressed-Hsg_3ff909d7.pdf',
    pages: 6,
    trueTitleEn: 'HSG / C.T. Scans Conscious Sedation Record',
    trueTitleAr: 'ملف التخدير الواعي — HSG / CT (شامل MRF-017)',
    status: 'reordered',
    noteAr: 'تم إعادة بنائه بالكامل (6 صفحات معتدلة + ص6 بالعرض Landscape) وحذف ملف الـ PDF الأصلي.',
    noteEn: 'Fully rebuilt upright (6 pages + Landscape flow sheet p.6); original PDF deleted.',
    linkedFormId: 'proc-hsg-ct-sedation',
  },
  {
    fileName: 'compressed-Pregnancy_e2f896ea.pdf',
    pages: 1,
    trueTitleEn: 'CT / X-Ray Pregnancy Consent Form',
    trueTitleAr: 'نموذج موافقة للحامل لإجراء أشعة عادية أو مقطعية',
    status: 'matched',
    noteAr: 'تم نقله حرفياً (عربي/إنجليزي وش واحد) واستبدال الـ PDF.',
    noteEn: 'Recreated verbatim (single-sided bilingual EN/AR); PDF replaced.',
    linkedFormId: 'consent-ct-xray-pregnancy',
  },
  {
    fileName: 'compressed-Cronoray_9c5699cf.pdf',
    pages: 1,
    trueTitleEn: 'Appointment & Preparation for CTCA',
    trueTitleAr: 'نموذج موعد تحضير الأشعة المقطعية لتصوير الأوعية التاجية',
    status: 'matched',
    noteAr: 'تم نقله حرفياً بجميع البنود الـ 10 (مع تصحيح التسمية من Cronoray إلى CTCA).',
    noteEn: 'Recreated verbatim with all 10 rows (fixed typo from Cronoray to CTCA).',
    linkedFormId: 'prep-ctca',
  },
  {
    fileName: 'compressed-Invasive_41d27df0.pdf',
    pages: 2,
    trueTitleEn: 'Invasive Procedure Notes + Checklist (Time-Out)',
    trueTitleAr: 'ملاحظات الإجراءات التداخلية + قائمة التحقق والـ Time-Out',
    status: 'matched',
    noteAr: 'تم نقله بالكامل (وش وضهر على ورقة واحدة) واستبدال الـ PDF.',
    noteEn: 'Recreated in full duplex A4 layout (Notes front + Time-Out back).',
    linkedFormId: 'proc-invasive-notes-duplex',
  },
  {
    fileName: 'compressed-Patient_8699172d.pdf',
    pages: 1,
    trueTitleEn: 'Patient Info Regarding Iodinated Contrast Injections',
    trueTitleAr: 'معلومات للمريض بخصوص حقن صبغة اليود',
    status: 'matched',
    noteAr: 'تم نقله حرفياً (عربي/إنجليزي وش واحد) واستبدال الـ PDF.',
    noteEn: 'Recreated verbatim (single-sided bilingual EN/AR); PDF replaced.',
    linkedFormId: 'info-iodinated-contrast',
  },
  {
    fileName: 'compressed-Patient__1__6211d94d.pdf',
    pages: 1,
    trueTitleEn: 'Patient Info Regarding Iodinated Contrast Injections',
    trueTitleAr: 'معلومات للمريض بخصوص حقن صبغة اليود (نسخة مكررة)',
    status: 'duplicate',
    noteAr: 'نسخة مكررة مطابقة للملف «Patient» — تم دمجها وحذف الـ PDF.',
    noteEn: 'Exact duplicate of "Patient" — merged and PDF removed.',
    linkedFormId: 'info-iodinated-contrast',
  },
  {
    fileName: 'compressed-Checklist_ac37479e.pdf',
    pages: 1,
    trueTitleEn: 'Checklist for Invasive Procedures (Outside O.R.)',
    trueTitleAr: 'قائمة التحقق للإجراءات التداخلية خارج غرفة العمليات',
    status: 'matched',
    noteAr: 'تم نقله بالكامل (وش واحد — النسخة المستقلة 01-06-2018).',
    noteEn: 'Recreated in full (single-sided standalone checklist, 01-06-2018).',
    linkedFormId: 'proc-checklist-outside-or',
  },
  {
    fileName: 'compressed-Intravenous_e3be7f5e.pdf',
    pages: 1,
    trueTitleEn: 'Interventional Procedure Evaluation Checklist',
    trueTitleAr: 'قائمة تقييم إجراءات الأشعة التداخلية',
    status: 'renamed',
    noteAr: 'اسم الملف كان خطأً «Intravenous» — تم نقله بتسميته الحقيقية ومحتواه الكامل (A / B1 / B2).',
    noteEn: 'Mislabeled as "Intravenous" — recreated with true title and full A/B1/B2 checklists.',
    linkedFormId: 'proc-interventional-evaluation',
  },
  {
    fileName: 'compressed-Cardiac_a362c49a.pdf',
    pages: 3,
    trueTitleEn: 'Cardiac CT Patient Safety Questionnaire & Worksheet',
    trueTitleAr: 'استبيان سلامة المريض وورقة عمل الأشعة المقطعية للقلب',
    status: 'reordered',
    noteAr: 'تم نقله بترتيبه الصحيح 1←2←3 (ورقتان وش وضهر) وحذف الـ PDF.',
    noteEn: 'Recreated in proper sequence 1→2→3 (2 duplex sheets); PDF removed.',
    linkedFormId: 'safety-cardiac-ct-questionnaire',
  },
  {
    fileName: 'compressed-Hsg__1__8a77ce8b.pdf',
    pages: 1,
    trueTitleEn: 'Histopathology Request Form',
    trueTitleAr: 'نموذج طلب فحص أنسجة (Histopathology)',
    status: 'renamed',
    noteAr: 'اسم الملف كان خطأً «Hsg (1)» — تم نقله بتسميته الحقيقية وش واحد.',
    noteEn: 'Mislabeled as "Hsg (1)" — recreated under its true single-sided title.',
    linkedFormId: 'req-histopathology',
  },
  {
    fileName: 'compressed-Abd_pel_prep_c26899d3.pdf',
    pages: 1,
    trueTitleEn: 'Appointment & Preparation for US Abdomen & Pelvis',
    trueTitleAr: 'موعد وتحضير سونار البطن والحوض',
    status: 'matched',
    noteAr: 'تم نقله حرفياً (وش واحد ثنائي اللغة) واستبدال الـ PDF.',
    noteEn: 'Recreated verbatim (single-sided bilingual EN/AR); PDF replaced.',
    linkedFormId: 'prep-us-abdomen-pelvis',
  },
  {
    fileName: 'compressed-GI_prep__1__042a14aa.pdf',
    pages: 1,
    trueTitleEn: 'MRI - Safety Screening Form (English Only)',
    trueTitleAr: 'استمارة فحص السلامة للرنين المغناطيسي (نسخة إنجليزية مكررة)',
    status: 'duplicate',
    noteAr: 'اسم الملف كان خطأً «GI_prep (1)» — دُمج مع استمارة سلامة الرنين وأُنشئ نموذج تحضير GI المفقود.',
    noteEn: 'Mislabeled as "GI_prep (1)" — merged into MRI Safety form; missing GI Prep recreated.',
    linkedFormId: 'safety-mri-screening',
  },
  {
    fileName: 'compressed-Ivp_e7c2c146.pdf',
    pages: 1,
    trueTitleEn: 'Appointment & Preparation for I.V.P.',
    trueTitleAr: 'موعد وتحضير الأشعة الملونة للمسالك البولية (I.V.P.)',
    status: 'matched',
    noteAr: 'تم نقله حرفياً (وش واحد ثنائي اللغة) واستبدال الـ PDF.',
    noteEn: 'Recreated verbatim (single-sided bilingual EN/AR); PDF replaced.',
    linkedFormId: 'prep-ivp',
  },
  {
    fileName: 'compressed-Mri_saftey_a589aa12.pdf',
    pages: 2,
    trueTitleEn: 'MRI Safety Screening Form (Arabic & English)',
    trueTitleAr: 'استمارة فحص السلامة للرنين المغناطيسي (عربي وش + إنجليزي ضهر)',
    status: 'matched',
    noteAr: 'تم نقله بالكامل (عربي وش / إنجليزي ضهر) واستبدال الـ PDF.',
    noteEn: 'Recreated in full duplex (Arabic front / English back); PDF replaced.',
    linkedFormId: 'safety-mri-screening',
  },
  {
    fileName: 'compressed-Mri_request_953c273e.pdf',
    pages: 2,
    trueTitleEn: 'MRI & BMD Request Form + Service Codes',
    trueTitleAr: 'نموذج طلب MRI & BMD مع قائمة الأكواد',
    status: 'reordered',
    noteAr: 'تم نقله بالكامل مع عكس الترتيب (نموذج الطلب وش + جميع أكواد 020300–020378 و 020201–020205 ضهر).',
    noteEn: 'Recreated and reordered in classic PDF layout (Request front + full codes 020300–020378 & 020201–020205 back).',
    linkedFormId: 'req-mri-bmd',
  },
];

/** Complete official Part XVI Index matching both index sheets */
export const PART_XVI_INDEX: PartXVIOfficialIndexRow[] = [
  // Sheet 1 (pp. 577–600)
  { no: '153', pages: '577–578', titleEn: 'X-rays, Procedure, CT and Ultrasound Request form', titleAr: 'نموذج طلب الأشعة العادية والمقطعية والملونة والسونار (شامل الكل)', printMode: 'duplex', sourceStatus: 'recreated_missing', formId: 'req-general-xray-ct-us', imageGroup: 1 },
  { no: '154', pages: '579–580', titleEn: 'MRI Request form', titleAr: 'نموذج طلب الرنين المغناطيسي (مع الأكواد)', printMode: 'duplex', sourceStatus: 'recreated_from_original', formId: 'req-mri-bmd', imageGroup: 1 },
  { no: '155', pages: '581–582', titleEn: 'MRI Safety Screening form', titleAr: 'استمارة فحص السلامة للرنين المغناطيسي (عربي/إنجليزي)', printMode: 'duplex', sourceStatus: 'recreated_from_original', formId: 'safety-mri-screening', imageGroup: 1 },
  { no: '156', pages: '583', titleEn: 'Appointment & Preparation for GI Studies', titleAr: 'موعد وتحضير فحوصات الجهاز الهضمي (GI)', printMode: 'single', sourceStatus: 'recreated_missing', formId: 'prep-gi-studies', imageGroup: 1 },
  { no: '157', pages: '584', titleEn: 'Appointment & Preparation for Ultrasound Abdomen and pelvis', titleAr: 'موعد وتحضير سونار البطن والحوض', printMode: 'single', sourceStatus: 'recreated_from_original', formId: 'prep-us-abdomen-pelvis', imageGroup: 1 },
  { no: '158', pages: '585', titleEn: 'Appointment & Preparation for Ultrasound Obstetrics', titleAr: 'موعد وتحضير سونار الحمل والنساء', printMode: 'single', sourceStatus: 'recreated_missing', formId: 'prep-us-obstetrics', imageGroup: 1 },
  { no: '159', pages: '586', titleEn: 'Appointment & Preparation for I.V.P.', titleAr: 'موعد وتحضير الأشعة الملونة للمسالك (IVP)', printMode: 'single', sourceStatus: 'recreated_from_original', formId: 'prep-ivp', imageGroup: 1 },
  { no: '160', pages: '587–588', titleEn: 'Radiology Consent Form', titleAr: 'نموذج الإقرار والموافقة لإجراءات الأشعة والصبغة', printMode: 'duplex', sourceStatus: 'recreated_missing', formId: 'consent-radiology-general', imageGroup: 1 },
  { no: '161', pages: '589', titleEn: 'CT/X-ray Pregnancy Consent Form', titleAr: 'نموذج موافقة للحامل للأشعة العادية أو المقطعية', printMode: 'single', sourceStatus: 'recreated_from_original', formId: 'consent-ct-xray-pregnancy', imageGroup: 1 },
  { no: '162', pages: '590–597', titleEn: 'Hysterosalpingography/CT scans Conscious Sedation Record', titleAr: 'ملف التخدير الواعي (HSG / CT)', printMode: 'booklet', sourceStatus: 'recreated_from_original', formId: 'proc-hsg-ct-sedation', imageGroup: 1 },
  { no: '163', pages: '598', titleEn: 'Patient Information Regarding Iodinated Contrast Injections', titleAr: 'معلومات للمريض بخصوص حقن صبغة اليود', printMode: 'single', sourceStatus: 'recreated_from_original', formId: 'info-iodinated-contrast', imageGroup: 1 },
  { no: '164', pages: '599', titleEn: 'Invasive Procedure Notes Form', titleAr: 'نموذج ملاحظات الإجراءات التداخلية', printMode: 'duplex', sourceStatus: 'recreated_from_original', formId: 'proc-invasive-notes-duplex', imageGroup: 1 },
  { no: '165', pages: '600', titleEn: 'Checklist for Invasive Procedure (Outside O.R.)', titleAr: 'قائمة التحقق للإجراءات التداخلية خارج العمليات', printMode: 'single', sourceStatus: 'recreated_from_original', formId: 'proc-checklist-outside-or', imageGroup: 1 },
  // Sheet 2 (pp. 601–615)
  { no: '162', pages: '601', titleEn: 'Interventional procedure evaluation checklist', titleAr: 'قائمة تقييم إجراءات الأشعة التداخلية', printMode: 'single', sourceStatus: 'recreated_from_original', formId: 'proc-interventional-evaluation', imageGroup: 2 },
  { no: '163', pages: '602–610', titleEn: 'Crash Cart List, Daily Checklist of Crash Cart & Medicine', titleAr: 'قائمة عربة الطوارئ والفحص اليومي للعربة والأدوية', printMode: 'booklet', sourceStatus: 'recreated_missing', formId: 'qc-crash-cart-pack', imageGroup: 2 },
  { no: '164', pages: '611', titleEn: 'Appointment & Preparation for CTCA (Coronary Angiography)', titleAr: 'موعد وتحضير الأشعة المقطعية للشرايين التاجية (CTCA)', printMode: 'single', sourceStatus: 'recreated_from_original', formId: 'prep-ctca', imageGroup: 2 },
  { no: '164', pages: '612–613', titleEn: 'CT scanning Patient Information', titleAr: 'نشرة معلومات المريض — الأشعة المقطعية (CT)', printMode: 'duplex', sourceStatus: 'recreated_missing', formId: 'info-ct-scanning', imageGroup: 2 },
  { no: '165', pages: '614–615', titleEn: 'Mammography Information Leaflet', titleAr: 'نشرة معلومات المريضة — الماموجرام', printMode: 'duplex', sourceStatus: 'recreated_missing', formId: 'info-mammography', imageGroup: 2 },
];
