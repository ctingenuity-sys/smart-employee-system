import React from 'react';
import {
  Checkbox,
  FooterMeta,
  HospitalHeader,
  HospitalLogo,
  LineField,
  QuickFillFields,
  SheetWrapper,
} from './formPrimitives';

/* =========================================================================
 * 1) #162 (pp. 590–597) — HSG / C.T. Scans Conscious Sedation Record (6p)
 *    Page 6 is Landscape (Conscious Sedation Flow Sheet)
 * ========================================================================= */
export const HsgSedationPacketForm: React.FC<{ qf: QuickFillFields }> = ({ qf }) => {
  const sedationCols = Array.from({ length: 12 }, (_, i) => i);
  return (
    <div className="space-y-4">
      {/* Page 1: Cover Sheet */}
      <SheetWrapper
        pageLabel="صفحة 1 من 6 (الورقة 1 — وش) — Cover Sheet · HSG / C.T. Scans Conscious Sedation Record"
        pageBreakAfter
      >
        <div dir="ltr" className="flex flex-col justify-between min-h-[890px] print:min-h-[258mm]">
          <div>
            <HospitalHeader
              subtitleEn="AL-SAFA DIST. — RADIOLOGY DEPARTMENT"
              subtitleAr="حي الصفا — قسم الأشعة"
            />
            <div className="border-2 border-slate-900 mt-8">
              <div className="border-b-2 border-slate-900 bg-slate-100 text-center font-black py-1.5 text-[12px]">
                Patient&rsquo;s Information
              </div>
              <div className="h-[220px] p-4 flex flex-col justify-between text-[11px]">
                <LineField label="Patient Name:" value={qf.patientName} />
                <div className="grid grid-cols-2 gap-4">
                  <LineField label="MRN / File No.:" value={qf.mrn} />
                  <LineField label="Age / Sex:" value={qf.ageSex} />
                </div>
                <div className="text-center text-slate-300 font-bold text-[13px] tracking-widest uppercase">
                  — Patient Sticker Area —
                </div>
              </div>
              <table className="w-full border-collapse border-t-2 border-slate-900 text-[11.5px]">
                <tbody>
                  {[
                    ['Nationality', ''],
                    ['Date of Admission', qf.date],
                    ['Date of Discharge', ''],
                    ['Doctor\u2019s Name', 'Dr. '],
                    ['Diagnosis', ''],
                    ['Room / Bed No.', ''],
                    ['Nurse In-charge', ''],
                  ].map(([label, val]) => (
                    <tr key={label}>
                      <td className="border-t border-r border-slate-800 px-3 py-3 font-black w-[36%] bg-slate-50/70">
                        {label}
                      </td>
                      <td className="border-t border-slate-800 px-3 py-3 font-semibold">{val}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-16 text-center space-y-6">
              <div className="text-[22px] font-black tracking-wide leading-snug text-slate-900">
                HYSTEROSALPINGOGRAPHY /
                <br />
                C.T. SCANS
              </div>
              <div className="text-[20px] font-black tracking-wide leading-snug text-slate-900 border-y-2 border-slate-900 py-4 inline-block px-8">
                CONSCIOUS SEDATION
                <br />
                RECORD
              </div>
            </div>
          </div>
          <FooterMeta formCode="Part XVI · Form #162 (590–597)" pageText="Page 1 of 6 — Cover Sheet" />
        </div>
      </SheetWrapper>

      {/* Page 2: Admission Sheet / إذن دخول */}
      <SheetWrapper
        pageLabel="صفحة 2 من 6 (الورقة 1 — ضهر) — Admission Sheet / إذن دخول"
        pageBreakAfter
      >
        <div dir="ltr" className="space-y-4">
          <HospitalHeader subtitleEn="ADMISSION SHEET" subtitleAr="إذن دخــــــــول" />

          <div className="grid grid-cols-12 gap-3 items-start">
            <div className="col-span-7 space-y-3 pt-2">
              <h2 className="text-[18px] font-black text-center" dir="rtl">
                إذن دخول
              </h2>
              <h3 className="text-[16px] font-black text-center -mt-2">Admission Sheet</h3>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[10.5px] pt-2">
                <span className="font-bold">Referred from:</span>
                <Checkbox label="Out Pt." />
                <Checkbox label="ER" />
                <Checkbox label="Outside Dr." />
              </div>
              <LineField label="Dr's Name:" className="text-[10.5px]" />
            </div>
            <div className="col-span-5 border-2 border-slate-800 h-[125px] flex items-center justify-center font-bold text-slate-400 text-[12px]">
              Sticker
            </div>
          </div>

          <div className="flex items-center gap-4 text-[10.5px] pt-1">
            <span className="font-bold">Previous Admission:</span>
            <Checkbox label="YES" />
            <LineField label="Date:" className="w-40" />
            <LineField label="No.:" className="flex-1" />
          </div>

          <div className="space-y-1.5 pt-2">
            <div className="font-black text-[11px]">Chief Complaint :</div>
            <div className="border-b border-slate-700 h-6" />
            <div className="border-b border-slate-700 h-6" />
          </div>

          <div className="space-y-1.5 pt-2">
            <div className="font-black text-[11px]">History of Present Illness :</div>
            <div className="border-b border-slate-700 h-6" />
            <div className="border-b border-slate-700 h-6" />
            <div className="border-b border-slate-700 h-6" />
            <div className="border-b border-slate-700 h-6" />
            <div className="border-b border-slate-700 h-6" />
          </div>

          <div className="pt-3 space-y-2.5 border border-slate-800 rounded p-3">
            <div className="font-black text-[11px]">Past History of any Medical Illness :</div>
            <div className="grid grid-cols-4 gap-3 text-[10px] font-bold">
              <Checkbox label="HYPERTENSION" />
              <Checkbox label="DM" />
              <Checkbox label="EPILEPSY" />
              <Checkbox label="SICKLECELL" />
              <Checkbox label="ANTICOAGULANT" />
              <Checkbox label="T.B." />
              <Checkbox label="DRUG ALLERGY" />
              <Checkbox label="OTHERS" />
            </div>
            <div className="border-b border-slate-600 h-6" />
            <div className="border-b border-slate-600 h-6" />
          </div>

          <div className="space-y-1.5 pt-2">
            <div className="font-black text-[11px]">Surgical Illness :</div>
            <div className="border-b border-slate-700 h-6" />
            <div className="border-b border-slate-700 h-6" />
            <div className="border-b border-slate-700 h-6" />
          </div>

          <FooterMeta formCode="Part XVI · Form #162 (590–597)" pageText="Page 2 of 6 — Admission Sheet" />
        </div>
      </SheetWrapper>

      {/* Page 3: Physical Exam & Doctors' Order */}
      <SheetWrapper
        pageLabel="صفحة 3 من 6 (الورقة 2 — وش) — Physical Exam & Doctors' Order"
        pageBreakAfter
        compact
      >
        <div dir="ltr" className="grid grid-cols-2 gap-3 text-[9.3px]">
          {/* Left Side: History & Physical Exam */}
          <div className="space-y-2 border-r-2 border-slate-800 pr-3">
            <div>
              <div className="font-black">Menstrual History:</div>
              <div className="border-b border-slate-500 h-4" />
              <div className="border-b border-slate-500 h-4" />
            </div>
            <div>
              <div className="font-black">Family History (Family Tree):</div>
              <div className="border-b border-slate-500 h-4" />
              <div className="border-b border-slate-500 h-4" />
            </div>
            <div>
              <div className="font-black">Medications Allergy:</div>
              <div className="border-b border-slate-500 h-4" />
              <div className="border-b border-slate-500 h-4" />
            </div>
            <div>
              <div className="font-black">Psycho-Behavioral &amp; Social History:</div>
              <div className="border-b border-slate-500 h-4" />
              <div className="border-b border-slate-500 h-4" />
            </div>

            <div className="border border-slate-800 rounded p-2 space-y-1.5">
              <div className="font-black underline">Physical Examination: General</div>
              <div className="grid grid-cols-2 gap-1.5 text-[8.8px]">
                <LineField label="Pulse:" />
                <LineField label="Temp (°C):" />
                <LineField label="B.P.:" />
                <LineField label="Wt (kg):" />
              </div>
              <div className="flex flex-wrap gap-x-2 gap-y-1 text-[8.5px]">
                <span className="font-bold">G.C.:</span>
                <Checkbox label="Awake" />
                <Checkbox label="Alert" />
                <Checkbox label="Oriented" />
                <Checkbox label="Drowsy" />
                <Checkbox label="Disoriented" />
                <Checkbox label="Other" />
              </div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[8.5px]">
                <Checkbox label="Pallor" />
                <Checkbox label="Cyanosis" />
                <Checkbox label="Jaundice" />
                <Checkbox label="Clubbing" />
                <Checkbox label="JVC / Neck veins" />
                <Checkbox label="Periph. edema" />
                <Checkbox label="Edema feet" />
                <Checkbox label="Decubitus" />
                <Checkbox label="Obesity" />
                <Checkbox label="Ambulation" />
              </div>
              <div className="flex items-center gap-3 text-[8.5px] pt-0.5 border-t border-slate-300">
                <span className="font-bold">Built &amp; Nourishment:</span>
                <Checkbox label="Poor" />
                <Checkbox label="Moderate" />
                <Checkbox label="Well" />
              </div>
            </div>

            <div>
              <div className="font-black">Local:</div>
              <div className="border-b border-slate-500 h-4" />
              <div className="border-b border-slate-500 h-4" />
            </div>
            <div>
              <div className="font-black">Other Systems:</div>
              <div className="border-b border-slate-500 h-4" />
              <div className="border-b border-slate-500 h-4" />
            </div>
            <div>
              <div className="font-black">Provisional Diagnosis:</div>
              <div className="border-b border-slate-500 h-5" />
            </div>
            <div className="pt-4">
              <LineField label="Doctor's Signature:" />
            </div>
          </div>

          {/* Right Side: Doctors' Order */}
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2 border-b-2 border-slate-900 pb-1.5">
              <div>
                <HospitalLogo className="h-10 w-10 object-contain mb-0.5" />
                <div className="text-[8px] font-black">AL-JEDAANI GROUP OF HOSPITALS</div>
              </div>
              <div className="border border-dashed border-slate-600 rounded w-32 h-12 flex items-center justify-center text-[8.5px] font-bold text-slate-400">
                Sticker
              </div>
            </div>
            <div className="text-center font-black text-[12px] underline">
              DOCTORS&rsquo; ORDER
            </div>
            <LineField label="DIAGNOSIS:" />
            <table className="w-full border-collapse border border-slate-800 text-[8px]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-800 px-1 py-1 w-[19%]">DATE &amp; TIME</th>
                  <th className="border border-slate-800 px-1 py-1 w-[38%]">DOCTOR&rsquo;S ORDER</th>
                  <th className="border border-slate-800 px-1 py-1 w-[25%]">INVESTIGATIONS</th>
                  <th className="border border-slate-800 px-1 py-1 w-[18%]">TYPE OF FEEDING</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: 18 }).map((_, i) => (
                  <tr key={i}>
                    <td className="border border-slate-700 h-7"></td>
                    <td className="border border-slate-700"></td>
                    <td className="border border-slate-700"></td>
                    <td className="border border-slate-700"></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <FooterMeta
          formCode="Part XVI · Form #162 (590–597)"
          pageText="Page 3 of 6 — Exam & Doctors' Order"
        />
      </SheetWrapper>

      {/* Page 4: Arabic Consent to Operation & Anaesthesia */}
      <SheetWrapper
        pageLabel="صفحة 4 من 6 (الورقة 2 — ضهر) — الموافقة على إجراء عملية جراحية والتخدير (عربي)"
        pageBreakAfter
      >
        <div dir="rtl" className="space-y-3 text-[11px] leading-relaxed">
          <HospitalHeader
            subtitleEn="ARABIC OPERATION & ANAESTHESIA CONSENT"
            subtitleAr="الموافقة على إجراء عملية جراحية والتخدير"
          />
          <h2 className="text-[14.5px] font-black text-center underline bg-slate-50 py-1.5 border border-slate-800">
            الموافقة على إجراء عملية جراحية والتخدير
          </h2>

          <div className="grid grid-cols-12 gap-3 items-start">
            <div className="col-span-7 space-y-2.5 pt-2">
              <LineField label="الطبيب المسئول عن الحالة:" dir="rtl" />
              <LineField label="التخصص:" dir="rtl" />
              <LineField label="التاريخ:" value={qf.date} dir="rtl" />
              <LineField label="الوقت:" value={qf.time} dir="rtl" />
            </div>
            <div className="col-span-5 border-2 border-slate-800 h-[105px] flex items-center justify-center font-bold text-slate-400">
              Sticker
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border border-slate-400 rounded p-4 bg-slate-50/30">
            <p>
              <strong>١-</strong> إنني أسمح بأن تُجرى لي / لـ{' '}
              <span className="inline-block border-b border-dotted border-slate-700 min-w-[200px] px-2 font-bold">
                {qf.patientName}
              </span>{' '}
              (اسم المريض) عملية:
              <span className="inline-block border-b border-dotted border-slate-700 w-full h-5" />
              <span className="text-[9.5px] text-slate-600">
                (اذكر شيئاً عن طبيعة العملية ونطاقها)
              </span>
            </p>
            <p>
              وذلك بإشراف الدكتور: <span className="inline-block border-b border-dotted border-slate-700 min-w-[220px]" />
              ، وإذا ظهرت أثناء العملية حالات غير متوقعة تستدعي حسب تقديره إجراء عمليات أخرى أو
              إضافية أو مختلفة عما كان مقرراً أصلاً، فإنني أطلب من الدكتور أن يقوم بإجراء كل ما يراه
              مناسباً على طبيعة هذه العملية.
            </p>
            <p>
              <strong>٢-</strong> لقد أوضح لي الدكتور:{' '}
              <span className="inline-block border-b border-dotted border-slate-700 min-w-[260px]" />{' '}
              <span className="text-[9.5px] text-slate-600">(اسم الجراح وطبيب التخدير)</span> طبيعة
              العملية ووسيلة العلاج البديلة وإمكانية حدوث مضاعفات، وأقر بموافقتي التامة على كل
              التفاصيل الموضحة أعلاه.
            </p>
            <p>
              <strong>٣-</strong> إنني أوافق على تخديري بأي مخدر حسب تقدير وتوصية الطبيب، باستثناء:{' '}
              <span className="inline-block border-b border-dotted border-slate-700 min-w-[200px]" />
            </p>
            <p>
              <strong>٤-</strong> ولتطوير التعليم الطبي أسمح بدخول الأطباء المتدربين إلى غرفة
              العمليات.
            </p>
            <p>
              <strong>٥-</strong> إنني أوافق على أن تقوم السلطات المسؤولة في هذا المستشفى بالتخلص من
              الأنسجة أو الأجزاء التي تُستأصل من جسمي ما عدا:{' '}
              <span className="inline-block border-b border-dotted border-slate-700 min-w-[180px]" />
            </p>
            <p className="text-[10px] font-bold pt-1">
              هذا وأشهد أنني قرأت وتفهمت جيداً موافقتي على إجراء هذه العملية، وإن الإيضاحات الواردة
              أعلاه قد عُرضت عليّ، وأن جميع الفراغات قد تم تعبئتها وشطب غير المنطبق منها قبل
              التوقيع.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-3 text-[10.5px]">
            <div className="space-y-2.5 border border-slate-700 rounded p-3">
              <LineField label="توقيع المريض:" dir="rtl" />
              <LineField label="توقيع المفوّض (إذا كان قاصراً/غير مؤهل):" dir="rtl" />
              <LineField label="نوع القرابة:" dir="rtl" />
            </div>
            <div className="space-y-2.5 border border-slate-700 rounded p-3">
              <LineField label="اسم الشاهد:" dir="rtl" />
              <LineField label="توقيع الشاهد:" dir="rtl" />
              <LineField label="التاريخ / الوقت:" value={qf.date} dir="rtl" />
            </div>
          </div>

          <FooterMeta formCode="Part XVI · Form #162 (590–597)" pageText="Page 4 of 6 — Arabic Consent" />
        </div>
      </SheetWrapper>

      {/* Page 5: English Consent + Pre-Anesthetic Evaluation Sheet (MRF-017) */}
      <SheetWrapper
        pageLabel="صفحة 5 من 6 (الورقة 3 — وش) — Consent (EN) & Pre-Anesthetic Evaluation (MRF-017)"
        pageBreakAfter
        compact
      >
        <div dir="ltr" className="grid grid-cols-2 gap-3 text-[8.6px] leading-snug">
          {/* Left: EN Consent */}
          <div className="space-y-2 border-r-2 border-slate-800 pr-2.5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-1">
              <div className="font-black text-[9.5px]">AL-JEDAANI GROUP OF HOSPITALS</div>
              <HospitalLogo className="h-8 w-8 object-contain" />
            </div>
            <h2 className="text-[11px] font-black text-center underline">
              Consent to Operation &amp; Anaesthesia
            </h2>
            <p>
              <strong>1.</strong> I authorize the performance upon me ({qf.patientName || '____________'})
              of the following procedure / Operation:{' '}
              <span className="inline-block border-b border-dotted border-slate-700 w-full h-3.5" />
              to be performed under the direction of Dr. (Surgeon Name):{' '}
              <span className="inline-block border-b border-dotted border-slate-700 min-w-[110px]" />.
              If any unforeseen condition arises in the course of operation, calling in his judgment
              for procedure in addition to or different from those contemplated, I further request
              and authorize him to do whatever he deems advisable.
            </p>
            <p>
              <strong>2.</strong> The nature and purpose of operation, possible alternative method
              of treatment, the risk involved and the possibility of complications have been fully
              explained to me by Dr. (Surgeon/Anaesthetist):{' '}
              <span className="inline-block border-b border-dotted border-slate-700 min-w-[100px]" />.
            </p>
            <p>
              <strong>3.</strong> I consent to the administration of such anaesthetics as may be
              considered necessary or advisable by Dr. (Anaesthetist) with the exception of:{' '}
              <span className="inline-block border-b border-dotted border-slate-700 min-w-[110px]" />.
            </p>
            <p>
              <strong>4.</strong> For the purpose of advancing medical education, I consent to the
              admittance of observers to the operating room.
            </p>
            <p>
              <strong>5.</strong> I consent to the disposal by authorities of the hospital of any
              tissue or parts which may be removed from my body, excluding:{' '}
              <span className="inline-block border-b border-dotted border-slate-700 min-w-[90px]" />.
            </p>
            <p className="font-semibold text-[8.2px]">
              I certify that I have read and fully understand the above written consent to
              operations, that the explanations referred to were made, and that all blanks or
              inapplicable paragraphs were filled or stricken off before I signed.
            </p>
            <div className="border-2 border-slate-800 h-16 flex items-center justify-center font-bold text-slate-400">
              Sticker
            </div>
            <div className="space-y-1.5 pt-1">
              <LineField label="Signature of patient:" />
              <LineField label="Guardian (if minor / incompetent):" />
              <LineField label="Relation to patient:" />
              <LineField label="Witness Name / Sign:" />
              <div className="grid grid-cols-2 gap-2">
                <LineField label="Date:" value={qf.date} />
                <LineField label="Time:" value={qf.time} />
              </div>
            </div>
          </div>

          {/* Right: MRF-017 Pre-Anesthetic Evaluation Sheet */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-1">
              <span className="font-black text-[10px] underline">
                Pre-Anesthetic Evaluation Sheet
              </span>
              <span className="font-mono font-black text-[9px] px-1.5 py-0.5 bg-slate-100 border border-slate-700">
                MRF-017
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <LineField label="Surgeon Dr.:" />
              <LineField label="Fasting hrs:" />
            </div>
            <div className="flex items-center gap-3 text-[8.2px]">
              <span className="font-bold">Consultation:</span>
              <Checkbox label="Regular" />
              <Checkbox label="Urgent" />
              <Checkbox label="Emergency" />
            </div>
            <LineField label="Diagnosis:" />
            <LineField label="Proposed Operation:" />

            <table className="w-full border-collapse border border-slate-800 text-[7.8px]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-800 px-1 py-0.5 text-left">Check List</th>
                  <th className="border border-slate-800 w-7 text-center">Y</th>
                  <th className="border border-slate-800 w-7 text-center">N</th>
                  <th className="border border-slate-800 px-1 py-0.5 text-left">General Exam</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ['Diabetes', 'Pulse / B.P.:'],
                  ['Hypertension', 'Temp / R.R.:'],
                  ['I.H.D', 'Pallor / Cyanosis:'],
                  ['Sensitivities / Allergy', 'Jaundice / Clubbing:'],
                  ['Anti-hypertensive', 'Neck veins / Edema:'],
                  ['B-blockers', 'Conc. level:'],
                  ['Anti coagulants', 'Obesity / Decubitus:'],
                  ['Digoxin / Diuretics', 'Teeth / Denture:'],
                  ['Corticosteroids', 'Difficult intubation:'],
                  ['M.A.O. inhibitors', 'Ambulation:'],
                  ['Pace maker', 'CVS:'],
                  ['Smoking / day:', 'R.S.:'],
                  ['Alcohol / day:', 'Other systems:'],
                ].map(([left, right], i) => (
                  <tr key={i}>
                    <td className="border border-slate-700 px-1 py-0.5">{left}</td>
                    <td className="border border-slate-700 text-center">
                      <span className="inline-block w-2 h-2 border border-slate-700" />
                    </td>
                    <td className="border border-slate-700 text-center">
                      <span className="inline-block w-2 h-2 border border-slate-700" />
                    </td>
                    <td className="border border-slate-700 px-1 py-0.5 text-slate-700">{right}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="border border-slate-700 rounded p-1.5 space-y-1 text-[8px]">
              <div className="font-black">Investigations:</div>
              <div className="grid grid-cols-3 gap-1">
                <span>Hb: _______</span>
                <span>Bl. Sugar: _____</span>
                <span>Electrolytes: ___</span>
                <span>X-Ray Chest: ___</span>
                <span>E.C.G.: _____</span>
                <span>Urine: _____</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[8px]">
              <LineField label="ASA Elective:" />
              <LineField label="ASA Emergency:" />
            </div>
            <div className="flex gap-2 text-[7.8px] font-mono">
              <span className="font-bold">Class:</span>
              {['1', '2', '3', '4', '5'].map(n => (
                <Checkbox key={n} label={n} />
              ))}
            </div>
            <LineField label="Anesthesia Plan:" />
            <LineField label="Pre-op Meds / Dose / Time:" />
            <div className="grid grid-cols-2 gap-2 pt-1.5">
              <LineField label="Anaesthetist Dr.:" />
              <LineField label="Signature:" />
              <LineField label="Date:" value={qf.date} />
              <LineField label="Time:" value={qf.time} />
            </div>
          </div>
        </div>
        <FooterMeta
          formCode="Part XVI · Form #162 / MRF-017"
          pageText="Page 5 of 6 — EN Consent & Pre-Anesthetic"
        />
      </SheetWrapper>

      {/* Page 6: Conscious Sedation Flow Sheet (LANDSCAPE) */}
      <SheetWrapper
        pageLabel="صفحة 6 من 6 (الورقة 3 — ضهر · Landscape) — Conscious Sedation Flow Sheet"
        landscape
        compact
      >
        <div dir="ltr" className="space-y-2 text-[9px]">
          <HospitalHeader
            subtitleEn="CONSCIOUS SEDATION FLOW SHEET"
            subtitleAr="جدول متابعة التخدير الواعي"
          />

          <div className="grid grid-cols-12 gap-2.5 items-start">
            <div className="col-span-9 space-y-1.5">
              <div className="grid grid-cols-3 gap-2">
                <LineField label="Date:" value={qf.date} />
                <LineField label="Time in:" value={qf.time} />
                <LineField label="Location:" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <LineField label="Diagnosis:" />
                <LineField label="Procedure:" />
              </div>
              <LineField label="PHYSICIAN: Dr." />
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border border-slate-700 rounded p-1.5 bg-slate-50">
                <span className="font-black">PRE-PROCEDURE LOC:</span>
                <Checkbox label="Awake" />
                <Checkbox label="Alert" />
                <Checkbox label="Oriented" />
                <Checkbox label="Drowsy" />
                <Checkbox label="Disoriented" />
                <Checkbox label="Other" />
              </div>
              <div className="grid grid-cols-5 gap-2">
                <LineField label="Pulse (/min):" />
                <LineField label="B.P. (mmHg):" />
                <LineField label="R.R. (/min):" />
                <LineField label="SpO2 (%):" />
                <LineField label="Wt (kg):" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <LineField label="ASA:" />
                <LineField label="O2 nasal/mask (L/min):" />
                <LineField label="IV line / Fluid:" />
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <LineField label="Medication:" className="flex-1 min-w-[160px]" />
                <LineField label="Dose:" className="w-28" />
                <Checkbox label="IV" />
                <Checkbox label="I.M." />
                <Checkbox label="Oral" />
                <LineField label="Time:" className="w-24" />
              </div>
            </div>
            <div className="col-span-3 border-2 border-slate-800 h-[132px] flex items-center justify-center font-bold text-slate-400">
              Sticker
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            {/* Intra-Procedure */}
            <table className="w-full border-collapse border border-slate-800 text-[8px]">
              <thead>
                <tr className="bg-slate-800 text-white">
                  <th colSpan={13} className="py-1 px-2 text-center">
                    INTRA-PROCEDURE MONITORING (Every 5 Minutes)
                  </th>
                </tr>
              </thead>
              <tbody>
                {[
                  'Time:',
                  'Pulse / min',
                  'B.P. mmHg',
                  'R.R. / min',
                  'SpO2 %',
                  'Oxygen L/min',
                  'Medicine',
                ].map(label => (
                  <tr key={label}>
                    <td className="border border-slate-700 px-1.5 py-1.5 font-bold bg-slate-50 w-[86px]">
                      {label}
                    </td>
                    {sedationCols.map(c => (
                      <td key={c} className="border border-slate-700 w-7"></td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Post-Procedure */}
            <table className="w-full border-collapse border border-slate-800 text-[8px]">
              <thead>
                <tr className="bg-slate-800 text-white">
                  <th colSpan={13} className="py-1 px-2 text-center">
                    POST-PROCEDURE MONITORING (Every 5 Minutes)
                  </th>
                </tr>
              </thead>
              <tbody>
                {[
                  'Time:',
                  'Pulse / min',
                  'B.P. mmHg',
                  'R.R. / min',
                  'SpO2 %',
                  'Oxygen L/min',
                  'Aldrete Score',
                ].map(label => (
                  <tr key={label}>
                    <td className="border border-slate-700 px-1.5 py-1.5 font-bold bg-slate-50 w-[86px]">
                      {label}
                    </td>
                    {sedationCols.map(c => (
                      <td key={c} className="border border-slate-700 w-7"></td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-12 gap-3 pt-1 border border-slate-700 rounded p-2 bg-slate-50/50">
            <div className="col-span-7 space-y-1">
              <div className="font-black underline">ON TRANSFER FOR OBSERVATION:</div>
              <div className="grid grid-cols-4 gap-2">
                <LineField label="Pulse:" />
                <LineField label="B.P.:" />
                <LineField label="R.R.:" />
                <LineField label="SpO2 / Aldrete:" />
              </div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="font-bold">LOC:</span>
                <Checkbox label="Awake" />
                <Checkbox label="Alert" />
                <Checkbox label="Oriented" />
                <Checkbox label="Drowsy" />
                <Checkbox label="Disoriented" />
                <Checkbox label="Other" />
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <LineField label="Time out:" className="w-28" />
                <span className="font-bold">Transported on:</span>
                <Checkbox label="Gurney" />
                <Checkbox label="Wheelchair" />
              </div>
            </div>
            <div className="col-span-5 space-y-0.5 text-[8.5px]">
              <div className="font-black underline">FINAL DISCHARGE AFTER:</div>
              <div><Checkbox label="Notification of Anaesthesiologist" /></div>
              <div><Checkbox label="Patient able to tolerate fluids" /></div>
              <div><Checkbox label="Patient able to ambulate" /></div>
              <div><Checkbox label="Patient given follow-up instruction" /></div>
              <div><Checkbox label="Patient discharged to care of an adult" /></div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-10 pt-4 px-4">
            <LineField label="Anaesthesiologist Signature:" />
            <LineField label="Nurse Signature:" />
          </div>
          <FooterMeta
            formCode="Part XVI · Form #162 (590–597)"
            pageText="Page 6 of 6 — Conscious Sedation Flow Sheet (Landscape)"
          />
        </div>
      </SheetWrapper>
    </div>
  );
};

/* =========================================================================
 * Shared Pre-Procedure Verification & Time-Out Table
 * ========================================================================= */
const TimeOutChecklistTable: React.FC = () => (
  <table className="w-full border-collapse border-2 border-slate-800 text-[10px]">
    <thead>
      <tr className="bg-slate-100">
        <th className="border border-slate-800 px-2 py-1.5 w-8 text-center">#</th>
        <th className="border border-slate-800 px-2 py-1.5 text-center font-black text-[11px]">
          ITEMS
        </th>
        <th className="border border-slate-800 px-2 py-1.5 w-10 text-center">Y</th>
        <th className="border border-slate-800 px-2 py-1.5 w-10 text-center">N</th>
        <th className="border border-slate-800 px-2 py-1.5 w-12 text-center">N/A</th>
      </tr>
    </thead>
    <tbody>
      <tr className="bg-slate-50">
        <td colSpan={5} className="border border-slate-800 px-2 py-1 text-center font-black">
          Pre - Procedure Verification
        </td>
      </tr>
      {[
        ['1', 'Patient identification verified using two identifiers'],
        ['2', 'Accurate and complete informed consent verified'],
        [
          '3',
          'Procedure verified using at least two independent source documents (provider order, diagnostic images, radiology/pathology reports, patient understanding of the procedure, informed consent)',
        ],
      ].map(([no, text]) => (
        <tr key={no}>
          <td className="border border-slate-800 px-2 py-2.5 text-center font-bold">{no}</td>
          <td className="border border-slate-800 px-2.5 py-2.5">{text}</td>
          <td className="border border-slate-800"></td>
          <td className="border border-slate-800"></td>
          <td className="border border-slate-800"></td>
        </tr>
      ))}
      <tr>
        <td className="border border-slate-800 px-2 py-2.5 text-center font-bold align-top">4</td>
        <td className="border border-slate-800 px-2.5 py-2.5 space-y-1.5">
          <div>
            Site marked, as appropriate, by person performing the procedure with initials, and
            multiple sites marked and identified in the informed consent.
          </div>
          <ul className="list-disc pl-5 space-y-1 text-[9.5px]">
            <li>Site was not marked due to:</li>
            <li className="list-none -ml-2">
              <Checkbox label="Site marking not required per policy." />
            </li>
            <li className="list-none -ml-2">
              <Checkbox label="Provider is in continuous attendance with the patient." />
            </li>
            <li className="list-none -ml-2">
              <Checkbox label="Refused by patient." />
            </li>
          </ul>
        </td>
        <td className="border border-slate-800"></td>
        <td className="border border-slate-800"></td>
        <td className="border border-slate-800"></td>
      </tr>
      <tr className="bg-slate-50">
        <td colSpan={5} className="border border-slate-800 px-2 py-1 text-center font-black">
          Just Prior To Procedure (Time-Out)
        </td>
      </tr>
      <tr>
        <td className="border border-slate-800 px-2 py-2.5 text-center font-bold">1</td>
        <td className="border border-slate-800 px-2.5 py-2.5">
          Person performing the procedure initiated the time-out verbally (confirm the patient&rsquo;s
          name, MRN and procedure).
        </td>
        <td className="border border-slate-800"></td>
        <td className="border border-slate-800"></td>
        <td className="border border-slate-800"></td>
      </tr>
      <tr>
        <td className="border border-slate-800 px-2 py-2.5 text-center font-bold align-top">2</td>
        <td className="border border-slate-800 px-2.5 py-2.5">
          <div className="mb-1">2nd health care provider verbally:</div>
          <ul className="list-disc pl-5 space-y-0.5 text-[9.5px]">
            <li>Verified patient and procedure including side / site.</li>
            <li>Verified visualization and location of the site mark, if applicable.</li>
          </ul>
        </td>
        <td className="border border-slate-800"></td>
        <td className="border border-slate-800"></td>
        <td className="border border-slate-800"></td>
      </tr>
      <tr>
        <td className="border border-slate-800 px-2 py-2.5 text-center font-bold align-top">3</td>
        <td className="border border-slate-800 px-2.5 py-2.5">
          <div className="mb-1">Person performing the procedure verbally:</div>
          <ul className="list-disc pl-5 text-[9.5px]">
            <li>Verified procedure including side / site.</li>
          </ul>
        </td>
        <td className="border border-slate-800"></td>
        <td className="border border-slate-800"></td>
        <td className="border border-slate-800"></td>
      </tr>
    </tbody>
  </table>
);

/* =========================================================================
 * 2) #164 + #165 (pp. 599–600) — Invasive Procedure Notes + Checklist (Duplex)
 * ========================================================================= */
export const InvasiveNotesDuplexForm: React.FC<{ qf: QuickFillFields }> = ({ qf }) => (
  <div className="space-y-4">
    {/* Front */}
    <SheetWrapper
      pageLabel="الوجه الأمامي (Front) — Page 1 of 2 · Invasive Procedure Notes"
      pageBreakAfter
    >
      <div dir="ltr" className="space-y-3 text-[10.5px]">
        <HospitalHeader
          subtitleEn="RADIOLOGY & IMAGING DEPARTMENT"
          subtitleAr="قسم الأشعة والتصوير الطبي"
        />

        <div className="border border-slate-800 rounded p-2.5 grid grid-cols-2 gap-x-5 gap-y-2 bg-slate-50/40">
          <LineField label="MRN:" value={qf.mrn} />
          <LineField label="Date & Time:" value={`${qf.date}${qf.time ? ' ' + qf.time : ''}`} />
          <LineField label="Patient Name:" value={qf.patientName} />
          <LineField label="Age & Sex:" value={qf.ageSex} />
          <LineField label="Department / Room Number:" />
          <LineField label="Procedure Type:" />
        </div>

        <div className="text-center">
          <span className="inline-block bg-slate-900 text-white font-black uppercase px-6 py-1.5 rounded text-[12.5px] tracking-wide">
            INVASIVE PROCEDURE NOTES
          </span>
        </div>

        <ul className="space-y-2.5 list-disc pl-4">
          <li><LineField label="Diagnosis:" /></li>
          <li><LineField label="Procedure's Name:" /></li>
          <li><LineField label="Indication:" /></li>
          <li className="flex items-center gap-8">
            <span className="font-bold">Informed Consent Obtained</span>
            <Checkbox label="Yes" />
            <Checkbox label="No" />
          </li>
          <li className="grid grid-cols-2 gap-4">
            <LineField label="Performed by:" />
            <LineField label="Assistant:" />
          </li>
          <li className="flex items-center gap-8">
            <span className="font-bold">Anesthesia Given:</span>
            <Checkbox label="Yes" />
            <Checkbox label="No" />
          </li>
          <li className="grid grid-cols-2 gap-4">
            <LineField label="If yes: Anesthesia type:" />
            <LineField label="Anesthesia Dose:" />
          </li>
          <li className="font-semibold text-slate-700">
            Use the back sheet to document the patient vital signs before, during (Q 15 min), and
            after the procedure.
          </li>
          <li className="grid grid-cols-2 gap-4">
            <LineField label="Time Start:" />
            <LineField label="Time Finished:" />
          </li>
          <li><LineField label="Procedure Location:" /></li>
          <li>
            <div className="font-bold mb-1">Procedure Notes:</div>
            <div className="border-b border-dotted border-slate-600 h-5" />
            <div className="border-b border-dotted border-slate-600 h-5" />
            <div className="border-b border-dotted border-slate-600 h-5" />
          </li>
          <li>
            <div className="font-bold mb-1">Complication (if any) and measures taken:</div>
            <div className="border-b border-dotted border-slate-600 h-5" />
          </li>
          <li><LineField label="Procedure Outcome:" /></li>
          <li><LineField label="Specimen Removed:" /></li>
          <li>
            <div className="font-bold mb-1">Post Procedure orders:</div>
            <div className="border-b border-dotted border-slate-600 h-5" />
            <div className="border-b border-dotted border-slate-600 h-5" />
          </li>
        </ul>

        <div className="pt-4 grid grid-cols-4 gap-3 text-[10px]">
          <LineField label="Physician Stamp:" />
          <LineField label="Signature:" />
          <LineField label="Date:" value={qf.date} />
          <LineField label="Time:" value={qf.time} />
        </div>

        <FooterMeta
          formCode="Part XVI · Form #164 (599–600)"
          pageText="Page 1 of 2 (Front — Notes)"
        />
      </div>
    </SheetWrapper>

    {/* Back */}
    <SheetWrapper pageLabel="الوجه الخلفي (Back) — Page 2 of 2 · Pre-Procedure Verification & Time-Out">
      <div dir="ltr" className="space-y-4">
        <HospitalHeader
          subtitleEn="PRE-PROCEDURE VERIFICATION & TIME-OUT"
          subtitleAr="قائمة التحقق قبل الإجراء وخطوات Time-Out"
        />
        <div className="border border-slate-800 rounded p-2.5 grid grid-cols-2 gap-x-5 gap-y-2 bg-slate-50/40 text-[10.2px]">
          <LineField label="MRN:" value={qf.mrn} />
          <LineField label="Date & Time:" value={`${qf.date}${qf.time ? ' ' + qf.time : ''}`} />
          <LineField label="Patient Name:" value={qf.patientName} />
          <LineField label="Age & Sex:" value={qf.ageSex} />
          <LineField label="Department / Room Number:" />
          <LineField label="Procedure Type:" />
        </div>

        <TimeOutChecklistTable />

        <div className="grid grid-cols-2 gap-8 pt-6 text-[10.5px]">
          <LineField label="Physician's Signature:" />
          <LineField label="Nurse's / Technician Signature:" />
        </div>

        <FooterMeta
          formCode="Part XVI · Form #165 (599–600)"
          pageText="Page 2 of 2 (Back — Time-Out)"
        />
      </div>
    </SheetWrapper>
  </div>
);

/* =========================================================================
 * 3) #165 (p. 600) — Standalone Checklist for Invasive Procedures (Outside O.R.)
 * ========================================================================= */
export const ChecklistOutsideOrForm: React.FC<{ qf: QuickFillFields }> = ({ qf }) => (
  <SheetWrapper pageLabel="وش واحد (Single-Sided) — Page 1 of 1 · Checklist for Invasive Procedures (Outside O.R.)">
    <div dir="ltr" className="space-y-4">
      <HospitalHeader
        subtitleEn="Date: 01-06-2018"
        subtitleAr="قائمة التحقق للإجراءات التداخلية خارج العمليات"
      />
      <h2 className="text-[14px] font-black text-center">
        Checklist for Invasive Procedures (Outside O.R.)
      </h2>

      <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-[10.5px]">
        <LineField label="Patient Name:" value={qf.patientName} />
        <LineField label="Date:" value={qf.date} />
        <LineField label="MRN:" value={qf.mrn} />
        <LineField label="Time:" value={qf.time} />
        <LineField label="Department / Room Number:" />
        <LineField label="Procedure Type:" />
      </div>

      <TimeOutChecklistTable />

      <div className="grid grid-cols-2 gap-8 pt-8 text-[10.5px]">
        <LineField label="Physician's Signature:" />
        <LineField label="Nurse's Signature:" />
      </div>

      <FooterMeta
        formCode="Part XVI · Form #165 (600) · Date: 01-06-2018"
        pageText="Page 1 of 1 (Single-Sided)"
      />
    </div>
  </SheetWrapper>
);

/* =========================================================================
 * 4) #162 (م2, p. 601) — Interventional Procedure Evaluation Checklist
 * ========================================================================= */
export const InterventionalEvaluationForm: React.FC<{ qf: QuickFillFields }> = ({ qf }) => (
  <SheetWrapper
    pageLabel="وش واحد (Single-Sided) — Page 1 of 1 · Interventional Procedure Evaluation Checklist"
    compact
  >
    <div dir="ltr" className="space-y-2.5 text-[9.5px]">
      <HospitalHeader
        subtitleEn="RADIOLOGY AND IMAGING DEPARTMENT"
        subtitleAr="قسم الأشعة والتصوير الطبي"
      />
      <h2 className="text-[12.5px] font-black uppercase text-center border-y-2 border-slate-900 py-1 bg-slate-50">
        Interventional Procedure Evaluation Checklist
      </h2>

      <div className="grid grid-cols-12 gap-2.5 items-stretch">
        <div className="col-span-7 space-y-2">
          <LineField label="Date:" value={qf.date} />
          <LineField label="Procedure:" />
          <div className="grid grid-cols-2 gap-2 pt-1 text-[9.2px]">
            <div className="space-y-1">
              <div className="font-bold italic">First procedure in this patient:</div>
              <div className="flex gap-4">
                <Checkbox label="Elective" />
                <Checkbox label="Acute" />
              </div>
            </div>
            <div className="space-y-1">
              <div className="font-bold italic">Subsequent procedure:</div>
              <div className="flex gap-4">
                <Checkbox label="Elective" />
                <Checkbox label="Acute" />
              </div>
            </div>
          </div>
        </div>
        <div className="col-span-5 border-2 border-slate-800 rounded p-2 text-[9px] flex flex-col justify-between min-h-[82px]">
          <div className="font-black">Patient data</div>
          <div className="text-slate-700 font-semibold">
            {qf.patientName && <div>Name: {qf.patientName}</div>}
            {qf.mrn && <div>MRN: {qf.mrn}</div>}
          </div>
          <div className="text-[8px] text-slate-400 text-center">Sticker / Details</div>
        </div>
      </div>

      {/* Section A + Sidebox */}
      <div className="grid grid-cols-12 gap-2 items-start">
        <div className="col-span-9">
          <table className="w-full border-collapse border border-slate-800 text-[9px]">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-800 px-2 py-1 text-left font-black">
                  A. Planning and Preparation
                </th>
                <th className="border border-slate-800 w-9 text-center">Yes</th>
                <th className="border border-slate-800 w-9 text-center">No*</th>
                <th className="border border-slate-800 w-9 text-center">N.a.</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['Requisition form present', false],
                ['Prior history known', false],
                ['Indication for procedure clear', false],
                ['Relevant imaging studies present', true],
                ['Patient under general anesthesia: preparations executed', true],
                ['Hospital admission arranged', true],
                ['Contra-indications identified *if present: comment', true],
                ['Contrast allergy checked *if present: comment', true],
                ['Preparations for renal failure executed', true],
                ['Lab results: creatinine _____________ dd:', true],
                ['Coagulation: Thrombocytes ___ aPTT ___ PT ___ INR ___ dd:', true],
                ['Medication for procedure ordered / in stock', true],
                ['Equipment present (stents / catheters / etc.)', false],
              ].map(([text, hasNa]) => (
                <tr key={text as string}>
                  <td className="border border-slate-700 px-2 py-0.5">▪ {text as string}</td>
                  <td className="border border-slate-700 text-center">
                    <span className="inline-block w-2.5 h-2.5 border border-slate-800" />
                  </td>
                  <td className="border border-slate-700 text-center">
                    <span className="inline-block w-2.5 h-2.5 border border-slate-800" />
                  </td>
                  <td className="border border-slate-700 text-center">
                    {hasNa && <span className="inline-block w-2.5 h-2.5 border border-slate-800" />}
                  </td>
                </tr>
              ))}
              <tr className="bg-slate-50">
                <td className="border border-slate-800 px-2 py-1.5 font-bold">
                  *Comment:
                </td>
                <td colSpan={3} className="border border-slate-800 px-1.5 py-1 text-center">
                  <div className="flex justify-center gap-2.5 text-[8.5px] font-black">
                    <Checkbox label="Continue" />
                    <Checkbox label="Postpone*" />
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="col-span-3 space-y-2 text-[8.5px]">
          <div className="border border-slate-800 p-2 space-y-4">
            <div className="font-bold">Name radiologist:</div>
            <div className="border-b border-dotted border-slate-500 h-4" />
            <div className="font-bold">Date: ....../....../......</div>
          </div>
          <div className="border border-slate-800 p-2 space-y-2">
            <div className="font-black">*Reason:</div>
            <div className="border-b border-dotted border-slate-500 h-4" />
            <div className="border-b border-dotted border-slate-500 h-4" />
            <div className="border-b border-dotted border-slate-500 h-4" />
            <div className="font-bold italic">Discussed with:</div>
            <LineField label="Name:" />
            <LineField label="Pager:" />
          </div>
        </div>
      </div>

      {/* Sections B1 + B2 */}
      <div className="grid grid-cols-12 gap-2 items-start">
        <div className="col-span-9 space-y-1.5">
          <table className="w-full border-collapse border border-slate-800 text-[9px]">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-800 px-2 py-1 text-left font-black">
                  B1. Before procedure
                </th>
                <th className="border border-slate-800 w-9 text-center">Yes</th>
                <th className="border border-slate-800 w-9 text-center">No*</th>
                <th className="border border-slate-800 w-9 text-center">N.a.</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['Right patient / right procedure', false],
                ['Right side / right site', false],
                ['Procedure explained to patient (parents)', false],
                ['Possible complications discussed with patient (parents)', false],
                ['Antibiotics administered', true],
                ['IV access present', true],
              ].map(([text, hasNa]) => (
                <tr key={text as string}>
                  <td className="border border-slate-700 px-2 py-0.5">▪ {text as string}</td>
                  <td className="border border-slate-700 text-center">
                    <span className="inline-block w-2.5 h-2.5 border border-slate-800" />
                  </td>
                  <td className="border border-slate-700 text-center">
                    <span className="inline-block w-2.5 h-2.5 border border-slate-800" />
                  </td>
                  <td className="border border-slate-700 text-center">
                    {hasNa && <span className="inline-block w-2.5 h-2.5 border border-slate-800" />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <table className="w-full border-collapse border border-slate-800 text-[9px]">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-800 px-2 py-1 text-left font-black">
                  B2. After procedure
                </th>
                <th className="border border-slate-800 w-9 text-center">Yes</th>
                <th className="border border-slate-800 w-9 text-center">No*</th>
                <th className="border border-slate-800 w-9 text-center">N.a.</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['Post-procedural care form written', true],
                ['Images sent to electronic picture archiving system', true],
                ['Biopsy sample labeled and sent off', true],
                ['Follow-up appointment made', true],
                ['Procedure and result explained to patient (parents)', true],
                ['Outcome / results discussed with referring physician', true],
                ['Report dictated in electronic communication system', false],
                ['Billing code processed', true],
              ].map(([text, hasNa]) => (
                <tr key={text as string}>
                  <td className="border border-slate-700 px-2 py-0.5">▪ {text as string}</td>
                  <td className="border border-slate-700 text-center">
                    <span className="inline-block w-2.5 h-2.5 border border-slate-800" />
                  </td>
                  <td className="border border-slate-700 text-center">
                    <span className="inline-block w-2.5 h-2.5 border border-slate-800" />
                  </td>
                  <td className="border border-slate-700 text-center">
                    {hasNa && <span className="inline-block w-2.5 h-2.5 border border-slate-800" />}
                  </td>
                </tr>
              ))}
              <tr className="bg-slate-50">
                <td colSpan={4} className="border border-slate-800 px-2 py-2 font-bold">
                  *Comment:
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="col-span-3 space-y-2 text-[8.5px]">
          <div className="border border-slate-800 p-2 space-y-4">
            <div className="font-bold">Name radiologist:</div>
            <div className="border-b border-dotted border-slate-500 h-6" />
            <div className="font-bold">Date: ....../....../......</div>
          </div>
        </div>
      </div>

      <FooterMeta
        formCode="Part XVI · Form #162 (601)"
        pageText="Page 1 of 1 (Single-Sided)"
      />
    </div>
  </SheetWrapper>
);

/* =========================================================================
 * 5) #163 (م2, pp. 602–610) — Crash Cart List, Daily Checklist & Medicines
 *    Page 2 is Landscape (1–31 Days)
 * ========================================================================= */
export const CrashCartPackForm: React.FC = () => {
  const days = Array.from({ length: 31 }, (_, i) => i + 1);
  return (
    <div className="space-y-4">
      {/* Page 1: Standard Contents List */}
      <SheetWrapper
        pageLabel="صفحة 1 من 3 — قائمة محتويات عربة الطوارئ القياسية (Crash Cart Standard List)"
        pageBreakAfter
        compact
      >
        <div dir="ltr">
          <HospitalHeader
            subtitleEn="EMERGENCY PREPAREDNESS — RADIOLOGY DEPT."
            subtitleAr="عربة الطوارئ — قسم الأشعة"
          />
          <h2 className="text-[13px] font-black uppercase text-center border-y-2 border-slate-900 py-1 bg-rose-50 text-rose-950 mb-2.5">
            Crash Cart Standard Contents List
          </h2>
          <div className="grid grid-cols-3 gap-3 mb-2.5 text-[9.5px]">
            <LineField label="Location / Room:" />
            <LineField label="Cart ID:" />
            <LineField label="Month / Year:" />
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-[9.2px]">
            {[
              {
                title: 'Top Surface / Defibrillator',
                items: [
                  ['Defibrillator / AED + Pads / Electrodes', '1'],
                  ['ECG Gel / Spare Paper Roll', '1'],
                  ['Clipboard (ACLS & Checklists)', '1'],
                  ['Sharp Container', '1'],
                  ['Gloves (S / M / L) Boxes', '3'],
                ],
              },
              {
                title: 'Drawer 1 — Emergency Medications',
                items: [
                  ['Epinephrine 1 mg/mL (1:1000) amp', '10'],
                  ['Atropine 1 mg/mL amp', '5'],
                  ['Amiodarone 150 mg/3 mL amp', '4'],
                  ['Lidocaine 2% vial', '2'],
                  ['Adenosine 6 mg/2 mL vial', '4'],
                  ['Hydrocortisone 100 mg vial', '4'],
                  ['Chlorpheniramine / Diphenhydramine', '4'],
                  ['Dextrose 50% 50 mL', '2'],
                  ['Sodium Bicarbonate 8.4% 50 mL', '2'],
                  ['Calcium Chloride / Gluconate', '2'],
                  ['Naloxone 0.4 mg / Flumazenil 0.5 mg', '2 ea'],
                ],
              },
              {
                title: 'Drawer 2 — Airway & Breathing',
                items: [
                  ['Ambu Bag (Adult / Pediatric) + Masks', '1 ea'],
                  ['Laryngoscope Handle + Blades (2,3,4)', '1 set'],
                  ['Spare Batteries & Bulbs', '2'],
                  ['ET Tubes (6.5, 7.0, 7.5, 8.0) + Stylet', '2 ea'],
                  ['Oral / Nasal Airways (S/M/L)', '1 set'],
                  ['O2 Mask (NRB / Simple) & Nasal Cannula', '2 ea'],
                  ['Yankauer Suction Tip + Tubing', '2'],
                ],
              },
              {
                title: 'Drawer 3 — IV Access & Fluids',
                items: [
                  ['IV Cannulas (16G, 18G, 20G, 22G, 24G)', '4 ea'],
                  ['IV Giving Sets & Extension Tubes', '4'],
                  ['Syringes (2, 5, 10, 20, 50 mL) + Needles', '5 ea'],
                  ['Alcohol Swabs, Tourniquets, Tegaderm', '1 pack'],
                  ['Normal Saline 0.9% (500 / 1000 mL)', '3'],
                  ['Ringer Lactate (500 / 1000 mL)', '2'],
                  ['D5W (500 mL)', '1'],
                ],
              },
            ].map(section => (
              <div key={section.title} className="border border-slate-800 rounded overflow-hidden">
                <div className="bg-slate-800 text-white font-black px-2 py-1 text-[9.5px]">
                  {section.title}
                </div>
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-[8.5px]">
                      <th className="border-b border-slate-400 px-2 py-0.5 text-left">Item</th>
                      <th className="border-b border-l border-slate-400 px-1 py-0.5 w-10 text-center">
                        Qty
                      </th>
                      <th className="border-b border-l border-slate-400 px-1 py-0.5 w-9 text-center">
                        OK
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {section.items.map(([name, qty]) => (
                      <tr key={name} className="border-b border-slate-200">
                        <td className="px-2 py-0.5">{name}</td>
                        <td className="border-l border-slate-300 text-center font-mono">{qty}</td>
                        <td className="border-l border-slate-300 text-center">
                          <span className="inline-block w-2.5 h-2.5 border border-slate-700" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3 text-[9.5px]">
            <LineField label="Checked By (RN / Tech):" />
            <LineField label="Plastic Lock / Seal #:" />
            <LineField label="Supervisor Sign:" />
          </div>
          <FooterMeta
            formCode="Part XVI · Form #163 (602–610)"
            pageText="Page 1 of 3 — Standard List"
          />
        </div>
      </SheetWrapper>

      {/* Page 2: Daily Crash Cart Checklist (LANDSCAPE 1–31) */}
      <SheetWrapper
        pageLabel="صفحة 2 من 3 (Landscape) — الفحص اليومي لعربة الطوارئ (Days 1–31)"
        pageBreakAfter
        landscape
        compact
      >
        <div dir="ltr">
          <HospitalHeader
            subtitleEn="DAILY CHECKLIST OF CRASH CART"
            subtitleAr="جدول الفحص اليومي لعربة الطوارئ"
          />
          <div className="grid grid-cols-4 gap-3 mb-2 text-[9px]">
            <LineField label="Month / Year:" />
            <LineField label="Unit / Location:" />
            <LineField label="Cart #:" />
            <LineField label="Defib Serial #:" />
          </div>
          <table className="w-full border-collapse border border-slate-800 text-[7.5px]">
            <thead>
              <tr className="bg-slate-800 text-white">
                <th className="border border-slate-600 px-1.5 py-1 text-left min-w-[140px]">
                  Daily Check Item (✓ / ✗)
                </th>
                {days.map(d => (
                  <th
                    key={d}
                    className="border border-slate-600 w-[22px] py-1 text-center font-mono"
                  >
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                'Plastic Lock / Seal Intact',
                'Seal Number Match',
                'Clean & Accessible Area',
                'Defibrillator Plugged In / Battery',
                'Defib Self-Test Passed',
                'ECG Leads / Pads / Gel OK',
                'O2 Cylinder Pressure (>1000 psi)',
                'O2 Flowmeter / Regulator OK',
                'Suction Machine Working',
                'Ambu Bag Adult / Ped OK',
                'Laryngoscope Light Tested',
                'All Drawers Complete',
                'Nearest Expiry Date Checked',
                'Checked By (Initials)',
                'Supervisor Verification',
              ].map(row => (
                <tr key={row}>
                  <td className="border border-slate-700 px-1.5 py-1.5 font-bold bg-slate-50">
                    {row}
                  </td>
                  {days.map(d => (
                    <td key={d} className="border border-slate-700 text-center"></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <FooterMeta
            formCode="Part XVI · Form #163 (602–610)"
            pageText="Page 2 of 3 — Daily Crash Cart Checklist (Landscape)"
          />
        </div>
      </SheetWrapper>

      {/* Page 3: Daily Emergency Medicine Checklist */}
      <SheetWrapper
        pageLabel="صفحة 3 من 3 — الفحص اليومي لأدوية الطوارئ وتواريخ الانتهاء (Daily Medicine Checklist)"
        compact
      >
        <div dir="ltr">
          <HospitalHeader
            subtitleEn="DAILY EMERGENCY MEDICINE & EXPIRY CHECKLIST"
            subtitleAr="قائمة الفحص اليومي لأدوية الطوارئ وتواريخ الانتهاء"
          />
          <div className="grid grid-cols-3 gap-3 mb-2.5 text-[9.5px]">
            <LineField label="Month / Year:" />
            <LineField label="Cart # / Unit:" />
            <LineField label="Pharmacist / Nurse:" />
          </div>
          <table className="w-full border-collapse border border-slate-800 text-[9px]">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="border border-slate-700 px-2 py-1.5 text-left">
                  Medication Name &amp; Strength
                </th>
                <th className="border border-slate-700 px-1.5 py-1.5 w-14 text-center">
                  Par Qty
                </th>
                <th className="border border-slate-700 px-1.5 py-1.5 w-16 text-center">
                  On Hand
                </th>
                <th className="border border-slate-700 px-1.5 py-1.5 w-24 text-center">
                  Nearest Expiry
                </th>
                <th className="border border-slate-700 px-1.5 py-1.5 w-20 text-center">
                  Status / OK
                </th>
                <th className="border border-slate-700 px-2 py-1.5 text-left w-[24%]">
                  Remarks / Action
                </th>
              </tr>
            </thead>
            <tbody>
              {[
                ['Epinephrine (Adrenaline) 1 mg/mL (1:1000)', '10'],
                ['Atropine Sulfate 1 mg/mL', '5'],
                ['Amiodarone 150 mg/3 mL', '4'],
                ['Adenosine 6 mg/2 mL', '4'],
                ['Lidocaine 2% (100 mg/5 mL)', '2'],
                ['Hydrocortisone 100 mg vial', '4'],
                ['Diphenhydramine / Chlorpheniramine amp', '4'],
                ['Salbutamol Nebulizer Solution', '4'],
                ['Dextrose 50% (50 mL vial)', '2'],
                ['Sodium Bicarbonate 8.4% (50 mL)', '2'],
                ['Calcium Gluconate 10% (10 mL)', '2'],
                ['Magnesium Sulfate 50%', '2'],
                ['Metoprolol 5 mg / 5 mL amp (CTCA)', '4'],
                ['GTN Sublingual Spray / Tabs (CTCA)', '2'],
                ['Naloxone 0.4 mg/mL', '2'],
                ['Flumazenil 0.5 mg/5 mL', '2'],
                ['Diazepam / Midazolam (per narcotic log)', '2'],
                ['Normal Saline 0.9% Flush (10 mL)', '10'],
              ].map(([med, qty]) => (
                <tr key={med}>
                  <td className="border border-slate-700 px-2 py-1.5 font-semibold">{med}</td>
                  <td className="border border-slate-700 text-center font-mono">{qty}</td>
                  <td className="border border-slate-700"></td>
                  <td className="border border-slate-700 text-center font-mono text-slate-400">
                    __ / __
                  </td>
                  <td className="border border-slate-700 text-center">
                    <Checkbox />
                  </td>
                  <td className="border border-slate-700"></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3 p-2 rounded border border-amber-300 bg-amber-50 text-[9px] font-bold text-amber-950">
            Alert Rule: Any medication expiring within 90 days must be flagged and exchanged with
            Pharmacy before month-end.
          </div>
          <div className="mt-4 grid grid-cols-3 gap-4 text-[9.5px]">
            <LineField label="Checked By (Name / Sign):" />
            <LineField label="Pharmacy Review:" />
            <LineField label="Head of Dept. / Date:" />
          </div>
          <FooterMeta
            formCode="Part XVI · Form #163 (602–610)"
            pageText="Page 3 of 3 — Daily Medicine Checklist"
          />
        </div>
      </SheetWrapper>
    </div>
  );
};
