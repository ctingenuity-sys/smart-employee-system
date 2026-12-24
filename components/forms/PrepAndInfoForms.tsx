import React from 'react';
import {
  Checkbox,
  FooterMeta,
  HospitalHeader,
  LineField,
  QuickFillFields,
  SheetWrapper,
} from './formPrimitives';

/* =========================================================================
 * Helper: Reusable bilingual Name / Date / Time header rows for Prep Sheets
 * ========================================================================= */
const BilingualPrepHeaderRows: React.FC<{ qf: QuickFillFields; includeMrn?: boolean }> = ({
  qf,
  includeMrn = false,
}) => (
  <tr className="bg-slate-50">
    <td className="w-1/2 border border-slate-800 p-2.5 space-y-1.5" dir="ltr">
      <LineField label="Name:" value={qf.patientName} />
      {includeMrn && <LineField label="MRN:" value={qf.mrn} />}
      <div className="grid grid-cols-2 gap-2">
        <LineField label="Date:" value={qf.date} />
        <LineField label="Time:" value={qf.time} />
      </div>
    </td>
    <td className="w-1/2 border border-slate-800 p-2.5 space-y-1.5" dir="rtl">
      <LineField label="الاسم:" value={qf.patientName} dir="rtl" />
      {includeMrn && <LineField label="رقم الملف:" value={qf.mrn} dir="rtl" />}
      <div className="grid grid-cols-2 gap-2">
        <LineField label="التاريخ:" value={qf.date} dir="rtl" />
        <LineField label="الوقت:" value={qf.time} dir="rtl" />
      </div>
    </td>
  </tr>
);

/* =========================================================================
 * 1) #156 (p. 583) — Appointment & Preparation for GI Studies (Single)
 * ========================================================================= */
export const GiPrepForm: React.FC<{ qf: QuickFillFields }> = ({ qf }) => (
  <SheetWrapper pageLabel="وش واحد (Single-Sided) — Page 1 of 1 · GI Studies Preparation">
    <HospitalHeader subtitleEn="RADIOLOGY DEPARTMENT" subtitleAr="قسم الأشعة والتصوير الطبي" />
    <div className="text-center mb-3" dir="ltr">
      <div className="text-[12px] font-black text-slate-900" dir="rtl">
        نموذج موعد وتحضير فحوصات الجهاز الهضمي الملونة (GI Studies)
      </div>
      <div className="text-[13px] font-black underline mt-0.5">
        Appointment &amp; Preparation for GI Studies
      </div>
    </div>

    <table className="w-full border-collapse border-2 border-slate-800 text-[10.8px]">
      <tbody>
        <BilingualPrepHeaderRows qf={qf} includeMrn />
        {[
          {
            enTitle: 'Barium Swallow / Barium Meal / Follow-Through',
            enBody: [
              'Nothing to eat, drink, smoke, or chew gum after 10:00 PM (or midnight) on the night before your examination.',
              'Do NOT take oral medications unless approved by your physician (small sip of water only if essential).',
            ],
            arTitle: 'أشعة الباريوم للمريء / المعدة / الأمعاء الدقيقة',
            arBody: [
              'الامتناع التام عن الطعام والشراب والتدخين والعلكة بعد الساعة ١٠ مساءً (أو منتصف الليل) في الليلة السابقة للفحص.',
              'عدم تناول الأدوية عن طريق الفم إلا بعد استشارة الطبيب المعالج (مع رشفة ماء صغيرة عند الضرورة القصوى فقط).',
            ],
          },
          {
            enTitle: 'Barium Enema (Lower GI)',
            enBody: [
              'Day before exam: Clear liquid diet ONLY (water, juice without pulp, tea, clear broth — NO milk or solid food).',
              'Take prescribed laxative / castor oil at the instructed time (usually 6:00–9:00 PM) and drink plenty of water.',
              'Nothing to eat or drink after midnight until the examination is completed.',
            ],
            arTitle: 'حقنة الباريوم الشرجية للقولون (Barium Enema)',
            arBody: [
              'في اليوم السابق للفحص: حمية سوائل صافية فقط (ماء، عصير مصفى، شاي، شوربة صافية — يُمنع الحليب والأطعمة الصلبة).',
              'تناول المليّن / زيت الخروع الموصوف في الوقت المحدد (عادةً ٦–٩ مساءً) مع الإكثار من شرب الماء.',
              'الامتناع التام عن الطعام والشراب بعد منتصف الليل حتى انتهاء الفحص.',
            ],
          },
          {
            enTitle: 'Important Instructions for ALL GI Studies',
            enBody: [
              'Please inform the radiographer immediately if you are pregnant or suspect pregnancy.',
              'Bring all previous X-ray films, CT scans, and medical reports on the day of your appointment.',
              'After barium exam, drink plenty of fluids for 48 hours to prevent constipation.',
              'Note: Follow only the tick (✓) marked study instructions.',
            ],
            arTitle: 'إرشادات هامة لجميع فحوصات الجهاز الهضمي',
            arBody: [
              'يرجى إبلاغ فني الأشعة فوراً في حال وجود حمل أو احتمالية وجود حمل.',
              'إحضار جميع الأشعة والتقارير الطبية السابقة يوم الموعد.',
              'بعد الفحص، يُنصح بالإكثار من شرب السوائل لمدة ٤٨ ساعة لتجنب الإمساك.',
              'ملاحظة: يتم اتباع تعليمات الفحص المحدد بعلامة (✓) فقط.',
            ],
          },
        ].map((row, idx) => (
          <tr key={idx}>
            <td className="border border-slate-800 p-3 align-top" dir="ltr">
              <div className="font-black text-slate-900 mb-1.5 flex items-center gap-1.5">
                {idx < 2 && <Checkbox />}
                <span className="underline">{row.enTitle}</span>
              </div>
              <ul className="list-disc pl-4 space-y-1 text-[10.2px] text-slate-800">
                {row.enBody.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </td>
            <td className="border border-slate-800 p-3 align-top" dir="rtl">
              <div className="font-black text-slate-900 mb-1.5 flex items-center gap-1.5">
                {idx < 2 && <Checkbox />}
                <span className="underline">{row.arTitle}</span>
              </div>
              <ul className="list-disc pr-4 space-y-1 text-[10.5px] text-slate-800">
                {row.arBody.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </td>
          </tr>
        ))}
      </tbody>
    </table>

    <div className="mt-4 text-[10px] flex justify-between text-slate-700 font-bold" dir="ltr">
      <span>Note: If you cannot attend, please inform Radiology Reception 24 hours in advance.</span>
      <span dir="rtl">في حال تعذر الحضور يرجى إبلاغ استقبال الأشعة قبل الموعد بـ ٢٤ ساعة.</span>
    </div>
    <FooterMeta formCode="Part XVI · Form #156 (583)" pageText="Page 1 of 1 (Single-Sided)" />
  </SheetWrapper>
);

/* =========================================================================
 * 2) #157 (p. 584) — Appointment & Preparation for US Abdomen & Pelvis
 * ========================================================================= */
export const UsAbdomenPelvisPrepForm: React.FC<{ qf: QuickFillFields }> = ({ qf }) => (
  <SheetWrapper pageLabel="وش واحد (Single-Sided) — Page 1 of 1 · Ultrasound Abdomen & Pelvis Preparation">
    <HospitalHeader subtitleEn="RADIOLOGY DEPARTMENT" subtitleAr="قسم الأشعة والتصوير الطبي" />
    <div className="text-center mb-4" dir="ltr">
      <div className="text-[12.5px] font-black text-slate-900" dir="rtl">
        نموذج موعد وتحضير أشعة الموجات الصوتية للبطن والحوض
      </div>
      <div className="text-[13.5px] font-black underline mt-0.5">
        Appointment &amp; Preparation for Ultrasound Abdomen &amp; Pelvis
      </div>
    </div>

    <table className="w-full border-collapse border-2 border-slate-800 text-[11.5px]">
      <tbody>
        <BilingualPrepHeaderRows qf={qf} />
        <tr>
          <td className="border border-slate-800 p-6 align-top" dir="ltr">
            <div className="font-black underline text-slate-900 mb-3 text-[12px]">
              Upper abdomen:
            </div>
            <p className="leading-relaxed text-slate-800">
              Nothing to eat or drink after <strong>10:00 PM</strong> in the night until the
              ultrasound is done in the morning.
            </p>
          </td>
          <td className="border border-slate-800 p-6 align-top" dir="rtl">
            <div className="font-black underline text-slate-900 mb-3 text-[12.5px]">
              أعلى البطن:
            </div>
            <p className="leading-relaxed text-slate-800">
              الإمتناع عن الطعام والشراب بعد <strong>الساعة العاشرة ليلاً</strong> حتى الانتهاء من
              إجراء الموجات الصوتية في الصباح.
            </p>
          </td>
        </tr>
        <tr>
          <td className="border border-slate-800 p-6 align-top" dir="ltr">
            <div className="font-black underline text-slate-900 mb-3 text-[12px]">Pelvis:</div>
            <p className="leading-relaxed text-slate-800">
              For the pelvis ultrasound, if bladder is not full, wait and drink water/fluids to make
              bladder full, if it is required.
            </p>
          </td>
          <td className="border border-slate-800 p-6 align-top" dir="rtl">
            <div className="font-black underline text-slate-900 mb-3 text-[12.5px]">الحوض:</div>
            <p className="leading-relaxed text-slate-800">
              بالنسبة للموجات الصوتية الخاصة بالحوض، إذا كانت المثانة غير ممتلئة، على المريض
              الإنتظار وشرب الماء حتى تصبح المثانة ممتلئة، إن كان ذلك مطلوباً.
            </p>
          </td>
        </tr>
      </tbody>
    </table>

    <div className="mt-6 p-3 rounded border border-slate-300 bg-slate-50 flex justify-between text-[10px] font-bold text-slate-700" dir="ltr">
      <span>Please bring all previous reports and ultrasound images.</span>
      <span dir="rtl">يرجى إحضار جميع التقارير وصور الأشعة السابقة.</span>
    </div>
    <FooterMeta formCode="Part XVI · Form #157 (584)" pageText="Page 1 of 1 (Single-Sided)" />
  </SheetWrapper>
);

/* =========================================================================
 * 3) #158 (p. 585) — Appointment & Preparation for Ultrasound Obstetrics
 * ========================================================================= */
export const ObUsPrepForm: React.FC<{ qf: QuickFillFields }> = ({ qf }) => (
  <SheetWrapper pageLabel="وش واحد (Single-Sided) — Page 1 of 1 · Ultrasound Obstetrics Preparation">
    <HospitalHeader subtitleEn="RADIOLOGY DEPARTMENT" subtitleAr="قسم الأشعة والتصوير الطبي" />
    <div className="text-center mb-3" dir="ltr">
      <div className="text-[12px] font-black text-slate-900" dir="rtl">
        نموذج موعد وتحضير أشعة الموجات الصوتية للحمل والنساء (Obstetrics)
      </div>
      <div className="text-[13px] font-black underline mt-0.5">
        Appointment &amp; Preparation for Ultrasound Obstetrics
      </div>
    </div>

    <table className="w-full border-collapse border-2 border-slate-800 text-[10.8px]">
      <tbody>
        <BilingualPrepHeaderRows qf={qf} includeMrn />
        {[
          {
            enTitle: 'First Trimester (Early Pregnancy — Up to 14 Weeks)',
            enText:
              'A FULL BLADDER is required. Please drink 4–5 glasses (approx. 1 liter) of water starting 1 hour before your appointment time, and DO NOT empty your bladder until the scan is finished.',
            arTitle: 'الثلث الأول من الحمل (حتى الأسبوع ١٤)',
            arText:
              'يلزم أن تكون المثانة ممتلئة. يرجى شرب ٤ إلى ٥ أكواب ماء (حوالي لتر واحد) قبل موعد الفحص بساعة، وعدم دخول دورة المياه حتى الانتهاء من إجراء الموجات الصوتية.',
            tick: true,
          },
          {
            enTitle: 'Second & Third Trimester (After 14 Weeks) / Anomaly Scan',
            enText:
              'Full bladder is usually NOT required (unless specifically requested by your doctor to assess cervical length or placental position). You may eat and drink normally before the exam.',
            arTitle: 'الثلث الثاني والثالث (بعد الأسبوع ١٤) / أشعة تفصيلية للجنين',
            arText:
              'لا يشترط عادةً امتلاء المثانة (إلا إذا طلب الطبيب تقييم طول عنق الرحم أو موقع المشيمة). يمكنك الأكل والشرب بشكل طبيعي قبل الفحص.',
            tick: true,
          },
          {
            enTitle: 'General Instructions',
            enText:
              'Please wear comfortable, loose two-piece clothing. Bring your pregnancy follow-up file and ALL previous ultrasound reports and images. For your safety and privacy, accompanying visitors inside the scan room may be limited per hospital policy.',
            arTitle: 'إرشادات عامة',
            arText:
              'يرجى ارتداء ملابس مريحة وفضفاضة. إحضار ملف متابعة الحمل وجميع تقارير وصور السونار السابقة. حفاظاً على خصوصية المريضة وسلامتها، يُراعى تنظيم دخول المرافقين وفق سياسة المستشفى.',
            tick: false,
          },
        ].map((r, i) => (
          <tr key={i}>
            <td className="border border-slate-800 p-4 align-top" dir="ltr">
              <div className="font-black text-slate-900 mb-2 flex items-center gap-1.5">
                {r.tick && <Checkbox />}
                <span className="underline">{r.enTitle}</span>
              </div>
              <p className="text-[10.8px] leading-relaxed text-slate-800">{r.enText}</p>
            </td>
            <td className="border border-slate-800 p-4 align-top" dir="rtl">
              <div className="font-black text-slate-900 mb-2 flex items-center gap-1.5">
                {r.tick && <Checkbox />}
                <span className="underline">{r.arTitle}</span>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-800">{r.arText}</p>
            </td>
          </tr>
        ))}
      </tbody>
    </table>

    <div className="mt-4 p-3 rounded border border-slate-300 bg-slate-50 flex justify-between text-[10px] font-bold text-slate-700" dir="ltr">
      <span>Ultrasound is completely safe and uses NO radiation.</span>
      <span dir="rtl">فحص الموجات الصوتية آمن تماماً ولا يستخدم أي إشعاع.</span>
    </div>
    <FooterMeta formCode="Part XVI · Form #158 (585)" pageText="Page 1 of 1 (Single-Sided)" />
  </SheetWrapper>
);

/* =========================================================================
 * 4) #159 (p. 586) — Appointment & Preparation for I.V.P.
 * ========================================================================= */
export const IvpPrepForm: React.FC<{ qf: QuickFillFields }> = ({ qf }) => (
  <SheetWrapper pageLabel="وش واحد (Single-Sided) — Page 1 of 1 · I.V.P. Preparation">
    <HospitalHeader subtitleEn="RADIOLOGY DEPARTMENT" subtitleAr="قسم الأشعة والتصوير الطبي" />
    <div className="text-center mb-4" dir="ltr">
      <div className="text-[12.5px] font-black text-slate-900" dir="rtl">
        نموذج موعد وتحضير الأشعة الملونة للمسالك البولية (I.V.P.)
      </div>
      <div className="text-[13.5px] font-black underline mt-0.5">
        Appointment &amp; Preparation for I.V.P.:
      </div>
    </div>

    <table className="w-full border-collapse border-2 border-slate-800 text-[11.2px]">
      <tbody>
        <BilingualPrepHeaderRows qf={qf} />
        {[
          {
            en: 'Fluids diet previous night of examination e.g. tea, coffee, fruit juice, soup or any fluid except milk.',
            ar: 'اتباع حمية السوائل التي يتم تناولها في الليلة السابقة لعمل الفحوصات مثل الشاي، القهوة، الفواكه، العصيرات، الشوربة أو أي سوائل باستثناء الحليب.',
          },
          {
            en: 'Drink all castor oil from given bottle at 9:00 PM on previous night of X-ray.',
            ar: 'شرب زيت الخروع الذي تم إعطاؤه للمريض كاملاً في تمام الساعة التاسعة في الليلة السابقة للأشعة.',
          },
          {
            en: 'Nothing to eat or drink after twelve midnight until X-ray is finished in the morning at appointment time.',
            ar: 'الإمتناع عن الطعام والشراب بعد الساعة الثانية عشرة من منتصف الليل حتى الانتهاء من الأشعة في الصباح في الوقت المحدد لها.',
          },
          {
            en: 'Consent to be signed.',
            ar: 'التوقيع على ورقة الموافقة على إجراء الأشعة.',
          },
          {
            en: 'Bring all the previous X-rays.',
            ar: 'إحضار جميع الأشعات التي قام بإجرائها من قبل.',
          },
        ].map((row, idx) => (
          <tr key={idx}>
            <td className="border border-slate-800 p-4 align-top font-semibold text-slate-900 leading-relaxed" dir="ltr">
              {row.en}
            </td>
            <td className="border border-slate-800 p-4 align-top font-semibold text-slate-900 leading-relaxed" dir="rtl">
              {row.ar}
            </td>
          </tr>
        ))}
      </tbody>
    </table>

    <div className="mt-5 p-3 rounded border border-slate-300 bg-slate-50 flex justify-between text-[10px] font-bold text-slate-700" dir="ltr">
      <span>Please inform Radiology if you have contrast allergy, asthma, diabetes, or renal impairment.</span>
      <span dir="rtl">يرجى إبلاغ القسم في حال وجود حساسية من الصبغة أو ربو أو سكري أو قصور كلوي.</span>
    </div>
    <FooterMeta formCode="Part XVI · Form #159 (586)" pageText="Page 1 of 1 (Single-Sided)" />
  </SheetWrapper>
);

/* =========================================================================
 * 5) #164 (p. 611) — Appointment & Preparation for CTCA (Single)
 * ========================================================================= */
export const CtcaPrepForm: React.FC<{ qf: QuickFillFields }> = ({ qf }) => (
  <SheetWrapper
    pageLabel="وش واحد (Single-Sided) — Page 1 of 1 · CTCA Appointment & Preparation"
    compact
  >
    <HospitalHeader subtitleEn="RADIOLOGY DEPARTMENT" subtitleAr="قســـــم الأشعـــــة" />
    <div className="text-center mb-2.5" dir="ltr">
      <div className="text-[12px] font-black text-slate-900" dir="rtl">
        نموذج موعد تحضير الأشعة المقطعية لتصوير الأوعية التاجية للقلب
      </div>
      <div className="text-[12.5px] font-black underline mt-0.5">
        Appointment &amp; Preparation for CTCA (CT CORONARY ANGIOGRAPHY):
      </div>
    </div>

    <table className="w-full border-collapse border-2 border-slate-800 text-[9.8px]">
      <tbody>
        <BilingualPrepHeaderRows qf={qf} />
        {[
          {
            en: 'All patients for C.T.C.A will be done only after cardiac consultation and three days of Beta Blockers.',
            ar: 'جميع المرضى الخاضعين لإجراء أشعة مقطعية لتصوير الأوعية التاجية للقلب لن يتم إلا بعد استشارة طبيب القلب وثلاثة أيام من استخدام العقار المضاد للبيتا.',
          },
          {
            en: 'For a 24 hour period before C.T.C.A you must not take food or drinks that contain caffeine such as tea, coffee, chocolate or fizzy drinks.',
            ar: 'قبل إجراء الأشعة بأربعة وعشرين ساعة يجب عدم تناول مأكولات أو مشروبات تحتوي على الكافيين مثل القهوة والشاي والشوكولاتة أو المشروبات الغازية.',
          },
          {
            en: 'DO NOT take antihistamines, decongestants or pain relief containing caffeine.',
            ar: 'لا تتعاطى الأدوية المضادة للهيستامين والمضادة للاحتقان أو المسكنات التي تحتوي على الكافيين.',
          },
          {
            en: 'You will be well hydrated by drinking plenty of fluids on the day of scan.',
            ar: 'يجب تناول كميات كبيرة من السوائل في يوم إجراء الأشعة.',
          },
          {
            en: 'Inform the CT technician / nurse / radiologist if you are pregnant, asthmatic, allergic to X-ray dye, diabetic, or taking metformin / verapamil.',
            ar: 'يجب إخبار فني الأشعة بوجود حمل أو أزمة ربوية أو تحسس للصبغة الخاصة بالأشعة أو السكري أو تعاطي عقار الميتفورمين أو الفيراباميل.',
          },
          {
            en: 'Patient safety questionnaire will be filled prior to C.T.C.A examination.',
            ar: 'يجب تعبئة نموذج استبيان سلامة المرضى قبل إجراء الأشعة.',
          },
          {
            en: 'Consent form to be signed prior to the I.V. Contrast C.T.C.A.',
            ar: 'توقيع إقرار الموافقة قبل إجراء الأشعة بالصبغة عن طريق الوريد.',
          },
          {
            en: 'Uncooperative patients will require sedation.',
            ar: 'المريض غير المتعاون لإجراء الأشعة يحتاج للتخدير.',
          },
          {
            en: 'Bring all the previous reports and images.',
            ar: 'يجب إحضار جميع التقارير السابقة وصور الأشعات.',
          },
          {
            en: 'Note: Follow only tick (✓) marked instructions.',
            ar: 'ملاحظة: وضع إشارة (✓) على الإرشادات المطلوبة للمريض.',
          },
        ].map((row, idx) => (
          <tr key={idx} className={idx === 9 ? 'bg-slate-50 font-black' : ''}>
            <td className="border border-slate-800 px-3 py-2 align-top leading-snug" dir="ltr">
              <div className="flex items-start gap-2">
                {idx < 9 && <Checkbox className="mt-0.5" />}
                <span>{row.en}</span>
              </div>
            </td>
            <td className="border border-slate-800 px-3 py-2 align-top leading-snug" dir="rtl">
              <div className="flex items-start gap-2">
                {idx < 9 && <Checkbox className="mt-0.5" />}
                <span>{row.ar}</span>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>

    <FooterMeta formCode="Part XVI · Form #164 (611)" pageText="Page 1 of 1 (Single-Sided)" />
  </SheetWrapper>
);

/* =========================================================================
 * 6) #163 (p. 598) — Patient Info Regarding Iodinated Contrast Injections
 * ========================================================================= */
export const ContrastInfoForm: React.FC<{ qf: QuickFillFields }> = ({ qf }) => (
  <SheetWrapper pageLabel="وش واحد (Single-Sided) — Page 1 of 1 · Iodinated Contrast Patient Information">
    <HospitalHeader
      subtitleEn="RADIOLOGY & IMAGING DEPARTMENT"
      subtitleAr="قسم الأشعة والتصوير الطبي"
    />

    <div className="grid grid-cols-2 border-2 border-slate-800 mt-2">
      {/* English Left Column */}
      <div className="border-r-2 border-slate-800 p-4 space-y-3 text-[10.8px] leading-relaxed" dir="ltr">
        <h2 className="text-[12px] font-black uppercase text-center border-b border-slate-400 pb-1.5">
          Patient Information Regarding Iodinated Contrast Injections
        </h2>
        <p>
          Your Physician has ordered an examination that requires an injection of a contrast agent
          that contains iodine into your vein or joint space. This contrast agent will demonstrate
          any normal / abnormal features of organs / anatomy within the body that would otherwise
          not be visible without the contrast agent. The contrast will then be eliminated from your
          body by the kidneys. During this elimination process the kidneys, ureters, bladder and
          urethra become visible on the CT images and the radiographs. This test is not a treatment
          and is for diagnostic purposes only. Modern contrast agents have been shown to be safe,
          but there is still a risk of allergic reaction from the injection just like any other
          injection of medicine.
        </p>
        <p className="font-bold border-l-4 border-slate-900 pl-2.5 bg-slate-50 py-1.5">
          IF YOU HAVE ANY ALLERGIES TO IODINE OR HAVE HAD ANY ALLERGIC REACTIONS TO CONTRAST IN THE
          PAST, PLEASE INFORM THE TECHNOLOGIST PRIOR TO THE EXAM.
        </p>
        <p>
          Once the contrast is injected you might experience a warm feeling, a metallic taste in
          your mouth or nausea. This is normal. Occasionally vomiting can occur and rarely, kidney
          failure. Allergic reactions can include hives, rash, or difficulty breathing. The
          technologist will constantly observe you for any reactions, but please let the
          technologist know if you start to experience any of the above.
        </p>
        <div className="pt-6 space-y-3.5 text-[10.5px]">
          <LineField label="Patient / Guardian:" value={qf.patientName} />
          <LineField label="Date:" value={qf.date} />
          <LineField label="Signature:" />
        </div>
      </div>

      {/* Arabic Right Column */}
      <div className="p-4 space-y-3 text-[11.2px] leading-relaxed" dir="rtl">
        <h2 className="text-[12.5px] font-black text-center border-b border-slate-400 pb-1.5">
          معلومات للمريض بخصوص حقن صبغة اليود في الوريد أو في المفصل لإجراء أشعة
        </h2>
        <p>
          يقرر طبيبك المعالج هذه الأشعة لحقن الصبغة المحتوية على اليود في الوريد أو داخل المفصل.
        </p>
        <p>
          وهذه الصبغة توضح أي ملامح تشريحية طبيعية أو غير طبيعية داخل أعضاء الجسم التي لا تكون مرئية
          من دون الصبغة. وبعد ذلك يتخلص الجسم من الصبغة عن طريق الكلى. خلال هذه الأشعة فإن الكلى
          والحالب والمثانة ومجرى البول تصبح مرئية على الصور المقطعية والأشعة. وهذا الاختبار ليس
          للعلاج ولكن لغرض التشخيص فقط، وقد تبين أن الصبغة آمنة أكثر؛ ولكن لا يزال هناك خطر
          الحساسية من الحقن تماماً مثل أي حقن أخرى من الأدوية.
        </p>
        <p className="font-bold border-r-4 border-slate-900 pr-2.5 bg-slate-50 py-1.5">
          إذا كانت لديك أي حساسية لمادة اليود أو أي حساسية أخرى للصبغة في الماضي؛ يرجى إعلام فني
          الأشعة قبل الفحص.
        </p>
        <p>
          بمجرد حقن الصبغة قد تواجه شعوراً دافئاً، طعماً معدنياً في الفم أو الغثيان. وهذا أمر
          طبيعي. أحياناً يمكن أن يحدث قيء — ونادراً فشل كلوي. والحساسية قد تشمل الطفح الجلدي أو
          صعوبة في التنفس، فإن الفني سوف يلاحظك باستمرار لأي ردود فعل؛ ولكن يرجى السماح للفني
          بمعرفة ما إذا كنت تعاني أي عرض من الأعراض المذكورة أعلاه.
        </p>
        <div className="pt-6 space-y-3.5 text-[10.8px]">
          <LineField label="المريض / ولي الأمر:" value={qf.patientName} dir="rtl" />
          <LineField label="التاريخ:" value={qf.date} dir="rtl" />
          <LineField label="التوقيع:" dir="rtl" />
        </div>
      </div>
    </div>

    <FooterMeta formCode="Part XVI · Form #163 (598)" pageText="Page 1 of 1 (Single-Sided)" />
  </SheetWrapper>
);

/* =========================================================================
 * 7) #164 مكمّل — CTCA Patient Information Leaflet (4 Pages, 1→2→3→4)
 * ========================================================================= */
export const CtcaPatientLeafletForm: React.FC = () => (
  <div className="space-y-4">
    {/* Page 1 of 4 */}
    <SheetWrapper
      pageLabel="الورقة 1 (وش) — Page 1 of 4 · CTCA Patient Information Leaflet"
      pageBreakAfter
    >
      <div dir="ltr" className="space-y-3 text-[11px] leading-relaxed">
        <HospitalHeader subtitleEn="RADIOLOGY DEPARTMENT" subtitleAr="قسم الأشعة والتصوير الطبي" />
        <h2 className="text-[13.5px] font-black text-center underline pb-1">
          Computed Tomography Coronary Angiogram (CTCA) Patient Information Leaflet
        </h2>

        <div>
          <h3 className="font-black text-slate-900 mb-1">What is a CT scan?</h3>
          <ol className="list-decimal pl-5 space-y-1">
            <li>
              The CT scanner is a large open-ended machine, with Computerised Tomography (CT) being
              a special type of X-ray that uses a computer to create very detailed images of the
              body.
            </li>
          </ol>
        </div>

        <div>
          <h3 className="font-black text-slate-900 mb-1">What is CT Coronary Angiogram (CTCA)?</h3>
          <ol className="list-decimal pl-5 space-y-1.5">
            <li>Angiography is a test to produce images of blood vessels in the body.</li>
            <li>
              A CT coronary angiogram shows the coronary arteries (blood vessels supplying the
              heart) and is specifically for identifying blockages or calcium deposits in these
              vessels.
            </li>
            <li>
              An iodine-based dye is used to highlight the blood vessels. This is injected through a
              cannula (a small plastic tube) placed into a vein of the arm. The images are made
              while the dye flows through the blood vessels, so that we can see them.
            </li>
            <li>
              This dye is removed from your blood stream by your kidneys. Your doctor may ask for
              you to have a blood test before your scan to check your kidneys.
            </li>
            <li>
              After scanning, the images will be studied carefully by the radiologist (X-ray
              doctor) and the cardiologist (heart doctor).
            </li>
          </ol>
        </div>

        <div>
          <h3 className="font-black text-slate-900 mb-1">Why am I having this test?</h3>
          <ol className="list-decimal pl-5 space-y-1">
            <li>
              Your cardiologist has decided you need this test to help them find a cause for your
              symptoms. In order to help treat you, it is important to gain clear and accurate
              images of your heart vessels.
            </li>
          </ol>
        </div>

        <div>
          <h3 className="font-black text-slate-900 mb-1">What preparation is required?</h3>
          <ol className="list-decimal pl-5 space-y-1.5">
            <li>
              All patients for cardiac CT come only through the cardiology department with prior
              cardiac consultation and after taking three days of Beta Blocker.
            </li>
            <li>
              Please contact the radiology department before your scan if you are:
              <ol className="list-[lower-alpha] pl-5 mt-1 space-y-0.5">
                <li>Pregnant.</li>
                <li>Asthmatic.</li>
                <li>Allergic to iodine or X-ray dye.</li>
                <li>Diabetic and taking metformin.</li>
              </ol>
            </li>
            <li>
              You will need to have someone to drive you to and from the hospital for this test.
              This could be a friend or relative.
            </li>
          </ol>
        </div>

        <FooterMeta formCode="Part XVI · Form #164 Supp. (CTCA Leaflet)" pageText="Page 1 of 4" />
      </div>
    </SheetWrapper>

    {/* Page 2 of 4 */}
    <SheetWrapper
      pageLabel="الورقة 1 (ضهر) — Page 2 of 4 · Preparation & During the Scan"
      pageBreakAfter
    >
      <div dir="ltr" className="space-y-3 text-[11px] leading-relaxed">
        <HospitalHeader subtitleEn="CTCA PATIENT LEAFLET" subtitleAr="نشرة معلومات المريض — CTCA" />
        <ol start={4} className="list-decimal pl-5 space-y-2">
          <li>
            For their safety, your relative or friend will not be able to accompany you into the
            examination room.
          </li>
          <li>
            For a 24 hour period before your scan, you must not take food or drinks that contain
            caffeine, such as tea, coffee, fizzy drinks and chocolate.
          </li>
          <li>
            Avoid stimulant medicines such as antihistamines, decongestants or pain relief
            containing caffeine.
          </li>
          <li>
            Please <strong>do</strong> take any other medicines that you need unless otherwise
            instructed.
          </li>
          <li>
            You will be asked to drink plenty of fluids on the day of your scan to ensure you are
            well hydrated.
          </li>
          <li>
            It is important that you are as relaxed as possible before your scan, as this helps to
            keep your heart rate low and results in clearer images. Caffeine and certain medicines
            can raise the heart rate, meaning we will be unable to scan you.
          </li>
          <li>
            You will be given a gown to wear during the scan. Metal objects, such as necklaces and
            bra fastenings, affect the images and must be removed prior to the examination while you
            are changing.
          </li>
          <li>
            The X-ray technician / radiology nurse will ask you some questions about your health and
            take your heart rate and blood pressure using a monitor. If your heart rate is too fast
            to scan your heart clearly, you may be given some medication before and during your scan
            that slows your heart rate and results in much more accurate images.
          </li>
          <li>
            A cannula will be placed into a vein in your arm and through this you will receive the
            injections of dye during your scan.
          </li>
        </ol>

        <div className="pt-2">
          <h3 className="font-black text-slate-900 mb-1.5">What will happen during the scan?</h3>
          <ol className="list-decimal pl-5 space-y-1.5">
            <li>You will be taken into the CT scanning room where your identity will be checked.</li>
            <li>
              The radiographer will explain the procedure to you and answer any questions you might
              have.
            </li>
            <li>
              We aim to make you as comfortable as possible with privacy and dignity during your
              visit to the department.
            </li>
            <li>If you agree to have the scan, you will be asked to lie down on the couch.</li>
          </ol>
        </div>

        <FooterMeta formCode="Part XVI · Form #164 Supp. (CTCA Leaflet)" pageText="Page 2 of 4" />
      </div>
    </SheetWrapper>

    {/* Page 3 of 4 */}
    <SheetWrapper
      pageLabel="الورقة 2 (وش) — Page 3 of 4 · During, Duration & After Scan"
      pageBreakAfter
    >
      <div dir="ltr" className="space-y-3.5 text-[11px] leading-relaxed">
        <HospitalHeader subtitleEn="CTCA PATIENT LEAFLET" subtitleAr="نشرة معلومات المريض — CTCA" />
        <ol start={5} className="list-decimal pl-5 space-y-2">
          <li>
            You will be attached to the heart rate monitor and the pump which injects the dye
            through the cannula.
          </li>
          <li>The couch will be moved slowly to position your chest within the CT scan machine.</li>
          <li>
            The radiographers will retire to the control room but they will be able to hear you talk
            over the intercom and see you throughout the scan.
          </li>
          <li>During the scan, the couch will move in and out of the machine a few times.</li>
          <li>
            You will need to hold your breath at certain times during the scan. This is very
            important in order to ensure clear and accurate images. The radiographers will explain
            the breathing instructions to you.
          </li>
          <li>
            The radiographers will tell you over the speaker before you receive the injection. When
            the dye is injected it is common to experience a &ldquo;hot flush&rdquo; sensation,
            particularly across the neck and chest. This feeling goes away quite quickly and is
            normal. Many people experience the hot sensation around the rest of the body. Some
            people also get a metallic taste in their mouth.
          </li>
        </ol>

        <div>
          <h3 className="font-black text-slate-900 mb-1">Will the scan be uncomfortable?</h3>
          <ol className="list-decimal pl-5">
            <li>
              You will need to lie on your back for the scan. You will be asked to bring your hands
              up above your head for the scan as this results in clearer images. Most people find
              that the process of scanning is not uncomfortable.
            </li>
          </ol>
        </div>

        <div>
          <h3 className="font-black text-slate-900 mb-1">How long will the procedure take?</h3>
          <ol className="list-decimal pl-5 space-y-1.5">
            <li>Please expect to be in the department for at least 1–2 hours.</li>
            <li>
              The scanning process will take up to thirty minutes. Sometimes there may be a delay in
              the department due to emergency cases which may result in you being seen later than
              your appointment time. We try to keep patients informed of any delays where we can.
            </li>
          </ol>
        </div>

        <div>
          <h3 className="font-black text-slate-900 mb-1">What happens after the scan?</h3>
          <ol className="list-decimal pl-5 space-y-1.5">
            <li>
              The cannula will be removed. You will be asked to wait in the department for at least
              30 minutes if you had medication whilst in our care. During this time a nurse will
              check your heart rate and blood pressure.
            </li>
            <li>
              Following the scan, you can eat and drink normally. You will not be able to drive
              yourself home.
            </li>
            <li>
              The radiologists and the cardiologists will report the scan pictures and you will be
              able to discuss the results with your cardiologist during your next clinic
              appointment.
            </li>
          </ol>
        </div>

        <FooterMeta formCode="Part XVI · Form #164 Supp. (CTCA Leaflet)" pageText="Page 3 of 4" />
      </div>
    </SheetWrapper>

    {/* Page 4 of 4 */}
    <SheetWrapper pageLabel="الورقة 2 (ضهر) — Page 4 of 4 · Benefits vs. Risks">
      <div dir="ltr" className="space-y-4 text-[11.2px] leading-relaxed">
        <HospitalHeader subtitleEn="CTCA PATIENT LEAFLET" subtitleAr="نشرة معلومات المريض — CTCA" />
        <h3 className="text-[13px] font-black text-slate-900 border-b border-slate-300 pb-1">
          What are the benefits vs. the risks?
        </h3>

        <div className="border border-slate-300 rounded p-4 bg-slate-50/50">
          <div className="font-black text-slate-900 mb-2">Benefits</div>
          <ol className="list-decimal pl-5 space-y-1.5">
            <li>This scan can identify narrowing or obstruction of the blood vessels supplying the heart.</li>
            <li>The scan is relatively quick and simple.</li>
            <li>This procedure is less invasive than a cardiac angiogram and provides detailed images.</li>
          </ol>
        </div>

        <div className="border border-slate-300 rounded p-4">
          <div className="font-black text-slate-900 mb-2">Risks</div>
          <ol className="list-decimal pl-5 space-y-2.5">
            <li>Most patients will experience no adverse effects during or after the scan.</li>
            <li>
              Patients with impaired renal function need special care for this procedure as the
              injection of the dye can put additional strain on the kidneys.
            </li>
            <li>
              On rare occasions, it is possible for the dye to leak out of the vein into the
              surrounding tissues. If a large amount leaks out it may cause discomfort and damage to
              the tissues. If this does occur, the radiographer will treat the area if necessary and
              advise you on any aftercare.
            </li>
            <li>
              There is an extremely small chance that you might have an allergic reaction to the
              injection. A reaction may involve feelings of intense hot flushing, nausea, developing
              a rash or becoming breathless or wheezy. Severe reactions to the dye are extremely
              rare.
            </li>
            <li>
              The amount of radiation used during a CT scan is more than an ordinary X-ray of the
              chest or body, but provides a great deal more information than an ordinary X-ray as it
              acquires very detailed images. As with all radiographic examinations, the amount of
              exposure to radiation is kept to an absolute minimum.
            </li>
            <li>
              Your doctor will have considered possible risks and decided that the benefits to you
              outweigh any risk from the examination.
            </li>
          </ol>
        </div>

        <FooterMeta formCode="Part XVI · Form #164 Supp. (CTCA Leaflet)" pageText="Page 4 of 4" />
      </div>
    </SheetWrapper>
  </div>
);

/* =========================================================================
 * 8) #164 (pp. 612–613) — CT Scanning Patient Information (EN Front / AR Back)
 * ========================================================================= */
export const CtInfoLeafletForm: React.FC = () => (
  <div className="space-y-4">
    <SheetWrapper
      pageLabel="الوجه الأمامي (Front) — Page 1 of 2 · CT Scanning Patient Information (English)"
      pageBreakAfter
    >
      <div dir="ltr" className="space-y-3 text-[10.8px] leading-relaxed">
        <HospitalHeader
          subtitleEn="PATIENT INFORMATION LEAFLET"
          subtitleAr="نشرة تثقيف المريض — الأشعة المقطعية"
        />
        <h2 className="text-[14px] font-black uppercase text-center border-y-2 border-slate-900 py-1 bg-slate-50">
          CT Scanning — Patient Information
        </h2>

        <div>
          <h3 className="font-black text-slate-900 mb-1">What is a CT Scan?</h3>
          <p>
            Computed Tomography (CT) is a painless imaging test that uses X-rays and a computer to
            produce detailed cross-sectional pictures of organs, bones, blood vessels, and soft
            tissues inside your body. The scanner is a wide ring (doughnut-shaped) — you are NOT
            completely enclosed.
          </p>
        </div>

        <div>
          <h3 className="font-black text-slate-900 mb-1">Before Your Scan (Preparation)</h3>
          <ul className="list-disc pl-5 space-y-1">
            <li>If your scan requires IV contrast dye, please fast (no solid food) for 4 hours before your appointment; clear water is encouraged.</li>
            <li>Continue taking your essential medications unless advised otherwise by your doctor (patients on Metformin must inform the staff).</li>
            <li>Please inform the radiographer immediately if you are pregnant or suspect pregnancy, have asthma, kidney problems, or any allergy to iodine/contrast dye.</li>
            <li>Remove metal objects (jewelry, belts, hairpins, removable dentures) around the area being scanned.</li>
          </ul>
        </div>

        <div>
          <h3 className="font-black text-slate-900 mb-1">During the Examination</h3>
          <ul className="list-disc pl-5 space-y-1">
            <li>You will lie comfortably on a motorized couch that moves gently through the CT ring.</li>
            <li>The exam usually takes 10–20 minutes. Our radiographer will see and hear you via intercom at all times.</li>
            <li>You may be asked to hold your breath for a few seconds to keep the images sharp and clear.</li>
            <li>If contrast dye is injected, a temporary warm flush or metallic taste in your mouth is completely normal and fades quickly.</li>
          </ul>
        </div>

        <div>
          <h3 className="font-black text-slate-900 mb-1">After the Scan &amp; Results</h3>
          <ul className="list-disc pl-5 space-y-1">
            <li>You can eat, drink, and resume normal activities right away.</li>
            <li>If you received IV contrast, drink plenty of water over the next 24 hours to help flush the dye through your kidneys.</li>
            <li>A specialist radiologist will report your scan and send the report directly to your referring doctor.</li>
          </ul>
        </div>

        <FooterMeta formCode="Part XVI · Form #164 (612–613)" pageText="Page 1 of 2 (Front — EN)" />
      </div>
    </SheetWrapper>

    <SheetWrapper pageLabel="الوجه الخلفي (Back) — Page 2 of 2 · معلومات المريض عن الأشعة المقطعية (عربي)">
      <div dir="rtl" className="space-y-3.5 text-[11.2px] leading-relaxed">
        <HospitalHeader
          subtitleEn="CT SCANNING PATIENT INFO"
          subtitleAr="نشرة معلومات المريض — الأشعة المقطعية"
        />
        <h2 className="text-[14px] font-black text-center border-y-2 border-slate-900 py-1 bg-slate-50">
          معلومات للمريض عن فحص الأشعة المقطعية (CT Scan)
        </h2>

        <div>
          <h3 className="font-black text-slate-900 mb-1">ما هو فحص الأشعة المقطعية؟</h3>
          <p>
            الأشعة المقطعية هي فحص تصوير طبي غير مؤلم يستخدم الأشعة السينية وجهاز حاسوب لإنتاج صور
            تفصيلية دقيقة ومقطعية للأعضاء الداخلية والعظام والأوعية الدموية والأنسجة الرخوة. يتميز
            الجهاز بفتحة واسعة ومفتوحة من الجانبين وليس مغلقاً بالكامل.
          </p>
        </div>

        <div>
          <h3 className="font-black text-slate-900 mb-1">التحضير قبل الفحص</h3>
          <ul className="list-disc pr-5 space-y-1">
            <li>إذا كان الفحص يتطلب صبغة وريدية، يُنصح بالصيام عن الطعام الصلب لمدة ٤ ساعات قبل الموعد مع السماح بشرب الماء.</li>
            <li>استمر في تناول أدويتك الأساسية ما لم يطلب الطبيب غير ذلك (يُرجى إبلاغ القسم في حال استخدام دواء السكري ميتفورمين).</li>
            <li>أبلغ فني الأشعة فوراً إذا كنتِ حاملاً أو يحتمل وجود حمل، أو لديك ربو أو مشاكل في الكلى أو حساسية من الصبغة أو اليود.</li>
            <li>إزالة الأجسام المعدنية (المجوهرات، الأحزمة، الدبابيس) من المنطقة المراد تصويرها.</li>
          </ul>
        </div>

        <div>
          <h3 className="font-black text-slate-900 mb-1">ماذا يحدث أثناء الفحص؟</h3>
          <ul className="list-disc pr-5 space-y-1">
            <li>ستستلقي بشكل مريح على طاولة الفحص التي تتحرك بهدوء عبر حلقة الجهاز.</li>
            <li>يستغرق الفحص عادةً من ١٠ إلى ٢٠ دقيقة، ويبقى الفني على تواصل صوتي وبصري معك طوال الوقت.</li>
            <li>قد يُطلب منك كتم النفس لبضع ثوانٍ للحصول على صور واضحة ودقيقة.</li>
            <li>عند حقن الصبغة الوريدية، قد تشعر بدفء مؤقت في الجسم أو طعم معدني في الفم؛ وهو أمر طبيعي ويزول سريعاً.</li>
          </ul>
        </div>

        <div>
          <h3 className="font-black text-slate-900 mb-1">بعد الفحص والنتائج</h3>
          <ul className="list-disc pr-5 space-y-1">
            <li>يمكنك الأكل والشرب وممارسة نشاطك الطبيعي فوراً بعد انتهاء الفحص.</li>
            <li>في حال أخذ الصبغة الوريدية، يُنصح بالإكثار من شرب الماء لمدة ٢٤ ساعة للمساعدة في التخلص منها عن طريق الكلى.</li>
            <li>سيقوم استشاري الأشعة بإعداد التقرير الطبي وإرساله مباشرةً إلى طبيبك المعالج.</li>
          </ul>
        </div>

        <FooterMeta formCode="Part XVI · Form #164 (612–613)" pageText="Page 2 of 2 (Back — AR)" />
      </div>
    </SheetWrapper>
  </div>
);

/* =========================================================================
 * 9) #165 (pp. 614–615) — Mammography Information Leaflet (EN Front / AR Back)
 * ========================================================================= */
export const MammographyLeafletForm: React.FC = () => (
  <div className="space-y-4">
    <SheetWrapper
      pageLabel="الوجه الأمامي (Front) — Page 1 of 2 · Mammography Information Leaflet (English)"
      pageBreakAfter
    >
      <div dir="ltr" className="space-y-3 text-[10.8px] leading-relaxed">
        <HospitalHeader
          subtitleEn="WOMEN'S IMAGING — MAMMOGRAPHY"
          subtitleAr="تصوير الثدي — الماموجرام"
        />
        <h2 className="text-[14px] font-black uppercase text-center border-y-2 border-slate-900 py-1 bg-slate-50">
          Mammography Patient Information Leaflet
        </h2>

        <div>
          <h3 className="font-black text-slate-900 mb-1">What is Mammography?</h3>
          <p>
            A mammogram is a low-dose X-ray examination of the breast used to detect early changes or
            abnormalities — often before they can be felt. Regular screening mammograms are one of
            the most effective tools for early breast health care.
          </p>
        </div>

        <div>
          <h3 className="font-black text-slate-900 mb-1">How to Prepare for Your Appointment</h3>
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Do NOT</strong> apply deodorant, talcum powder, perfume, or lotion to your underarms or breasts on the day of your exam (they can appear as white spots on the X-ray).</li>
            <li>Wear comfortable two-piece clothing so you only need to remove your top.</li>
            <li>If possible, schedule your exam 1 week after your menstrual period when breasts are least tender.</li>
            <li>Always bring your <strong>previous mammogram films/CDs and ultrasound reports</strong> for comparison.</li>
            <li>Inform the female technologist before the scan if you are pregnant, breastfeeding, or have breast implants.</li>
          </ul>
        </div>

        <div>
          <h3 className="font-black text-slate-900 mb-1">What Happens During the Exam?</h3>
          <ul className="list-disc pl-5 space-y-1">
            <li>A trained female radiographer will position each breast on a flat plate and apply gentle, brief compression for a few seconds to obtain sharp images using the lowest possible radiation dose.</li>
            <li>You may feel slight pressure or mild discomfort for a few seconds, which stops as soon as the plate releases.</li>
            <li>The entire visit typically takes 15–20 minutes. Occasionally an additional breast ultrasound is requested by the radiologist for complete evaluation.</li>
          </ul>
        </div>

        <div>
          <h3 className="font-black text-slate-900 mb-1">After Your Mammogram</h3>
          <p>
            You may return immediately to all normal activities. Your report will be reviewed by a
            consultant radiologist and forwarded to your referring physician.
          </p>
        </div>

        <FooterMeta formCode="Part XVI · Form #165 (614–615)" pageText="Page 1 of 2 (Front — EN)" />
      </div>
    </SheetWrapper>

    <SheetWrapper pageLabel="الوجه الخلفي (Back) — Page 2 of 2 · نشرة معلومات فحص الماموجرام (عربي)">
      <div dir="rtl" className="space-y-3.5 text-[11.2px] leading-relaxed">
        <HospitalHeader
          subtitleEn="MAMMOGRAPHY INFORMATION"
          subtitleAr="نشرة معلومات المريضة — الماموجرام"
        />
        <h2 className="text-[14px] font-black text-center border-y-2 border-slate-900 py-1 bg-slate-50">
          نشرة معلومات المريضة عن فحص الماموجرام (أشعة الثدي)
        </h2>

        <div>
          <h3 className="font-black text-slate-900 mb-1">ما هو فحص الماموجرام؟</h3>
          <p>
            الماموجرام هو فحص أشعة سينية بجرعة منخفضة جداً لتصوير الثدي، ويساعد في الكشف المبكر عن
            أي تغيرات قبل أن تصبح محسوسة يدوياً. ويُعد الفحص الدوري من أهم وسائل الاطمئنان والعناية
            بصحة المرأة.
          </p>
        </div>

        <div>
          <h3 className="font-black text-slate-900 mb-1">كيف تستعدين للفحص؟</h3>
          <ul className="list-disc pr-5 space-y-1">
            <li><strong>يُمنع</strong> وضع مزيل العرق أو البودرة أو العطور أو الكريمات على منطقة الإبطين أو الثدي يوم الفحص لأنها قد تظهر كنقاط على الصورة وتؤثر على دقتها.</li>
            <li>يُفضل ارتداء ملابس من قطعتين لسهولة خلع الجزء العلوي فقط عند التصوير.</li>
            <li>إن أمكن، اختاري موعد الفحص بعد انتهاء الدورة الشهرية بأسبوع حيث يكون الثدي أقل حساسية للألم.</li>
            <li>أحضري معكِ دائماً <strong>صور وأقراص الماموجرام وتقارير السونار السابقة</strong> للمقارنة الطبية.</li>
            <li>أبلغي أخصائية الأشعة قبل التصوير في حال وجود حمل أو رضاعة أو حشوات تجميلية للثدي.</li>
          </ul>
        </div>

        <div>
          <h3 className="font-black text-slate-900 mb-1">ماذا يحدث أثناء الفحص؟</h3>
          <ul className="list-disc pr-5 space-y-1">
            <li>ستقوم أخصائية أشعة مدربة بوضع كل ثدي على سطح مستوٍ مع ضغط خفيف ومؤقت لبضع ثوانٍ للحصول على أوضح صورة ممكنة بأقل جرعة إشعاعية.</li>
            <li>قد تشعرين بضغط خفيف يزول مباشرة بمجرد انتهاء التقاط الصورة.</li>
            <li>يستغرق الفحص عادةً ١٥–٢٠ دقيقة، وقد يطلب طبيب الأشعة أحياناً استكمال الفحص بالموجات الصوتية (السونار) لمزيد من الدقة.</li>
          </ul>
        </div>

        <div>
          <h3 className="font-black text-slate-900 mb-1">بعد الفحص</h3>
          <p>
            يمكنكِ العودة مباشرةً لممارسة جميع أنشطتكِ اليومية المعتادة، وسيتم إرسال التقرير الطبي من
            استشاري الأشعة إلى طبيبكِ المعالج.
          </p>
        </div>

        <FooterMeta formCode="Part XVI · Form #165 (614–615)" pageText="Page 2 of 2 (Back — AR)" />
      </div>
    </SheetWrapper>
  </div>
);
