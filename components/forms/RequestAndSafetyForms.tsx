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
 * #153 (pp. 577–578) — X-Rays, Procedure, CT & Ultrasound Request Form
 * Comprehensive back sheet covering ALL Plain X-Ray, CT, US/Doppler & Fluoro
 * ========================================================================= */
export const GeneralRequestForm: React.FC<{ qf: QuickFillFields }> = ({ qf }) => (
  <div className="space-y-4">
    {/* FRONT */}
    <SheetWrapper
      pageLabel="الوجه الأمامي (Front) — Page 1 of 2 · X-Rays, Procedure, CT & Ultrasound Request Form"
      pageBreakAfter
      compact
    >
      <div dir="ltr">
        <HospitalHeader
          subtitleEn="DIAGNOSTIC IMAGING DEPARTMENT"
          subtitleAr="قسم الأشعة والتصوير الطبي"
        />
        <h2 className="text-[13.5px] font-black text-center uppercase tracking-wide border-y-2 border-slate-900 py-1 bg-slate-50 mb-2.5">
          X-Rays, Procedure, CT &amp; Ultrasound Request Form
        </h2>

        {/* Patient Header + Sticker */}
        <div className="grid grid-cols-12 gap-2.5 mb-2">
          <div className="col-span-8 border border-slate-800 rounded p-2 space-y-1.5 text-[10px]">
            <LineField label="Patient Name:" value={qf.patientName} />
            <div className="grid grid-cols-2 gap-2">
              <LineField label="MRN / File No.:" value={qf.mrn} />
              <LineField label="Age / Sex:" value={qf.ageSex} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <LineField label="Date:" value={qf.date} />
              <LineField label="Time:" value={qf.time} />
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[9.5px]">
              <Checkbox label="OPD" />
              <Checkbox label="ER" />
              <Checkbox label="Inpatient" />
              <LineField label="Ward / Bed:" className="flex-1 min-w-[90px]" />
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[9.5px]">
              <span className="font-bold">Priority:</span>
              <Checkbox label="Routine" />
              <Checkbox label="Urgent" />
              <Checkbox label="STAT" />
              <Checkbox label="Portable" />
            </div>
          </div>
          <div className="col-span-4 border-2 border-dashed border-slate-500 rounded flex items-center justify-center text-slate-400 font-bold text-[10.5px] min-h-[112px]">
            Patient Sticker
          </div>
        </div>

        {/* Modality Check */}
        <div className="border border-slate-800 rounded p-2 mb-2">
          <div className="font-black text-[9.5px] uppercase mb-1 border-b border-slate-200 pb-0.5">
            Modality Requested (Tick ✓ on Back Page for Specific Exam &amp; Side)
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-[9.8px] font-bold">
            <Checkbox label="Plain X-Ray" />
            <Checkbox label="CT (Plain)" />
            <Checkbox label="CT (With IV Contrast)" />
            <Checkbox label="Ultrasound / Doppler" />
            <Checkbox label="Fluoroscopy / Special Procedure" />
            <Checkbox label="Mammography" />
          </div>
        </div>

        {/* Exam & Clinical Details */}
        <div className="border border-slate-800 rounded p-2 mb-2 space-y-1.5 text-[10px]">
          <div>
            <div className="font-black text-[9.8px]">Examination(s) / Anatomical Side (R / L / Bilateral):</div>
            <div className="border-b border-dotted border-slate-600 h-4" />
            <div className="border-b border-dotted border-slate-600 h-4" />
          </div>
          <div>
            <div className="font-black text-[9.8px]">Brief Clinical History, Relevant Signs &amp; Provisional Diagnosis:</div>
            <div className="border-b border-dotted border-slate-600 h-4" />
            <div className="border-b border-dotted border-slate-600 h-4" />
            <div className="border-b border-dotted border-slate-600 h-4" />
          </div>
          <div className="grid grid-cols-3 gap-2 pt-0.5 text-[9.5px]">
            <LineField label="Last Exam Date:" />
            <LineField label="Creatinine:" />
            <LineField label="eGFR:" />
          </div>
        </div>

        {/* Safety Screening Table */}
        <table className="w-full border-collapse border border-slate-800 text-[9.5px] mb-2">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-800 px-2 py-1 text-left">Pre-Examination Safety Check</th>
              <th className="border border-slate-800 px-1 py-1 w-10 text-center">Yes</th>
              <th className="border border-slate-800 px-1 py-1 w-10 text-center">No</th>
              <th className="border border-slate-800 px-2 py-1 text-left w-[38%]">Details / Action</th>
            </tr>
          </thead>
          <tbody>
            {[
              'Female (16–50 yrs): Pregnant or LMP overdue?',
              'Known allergy to iodinated contrast / drugs?',
              'Asthma / COPD / severe allergy history?',
              'Diabetes — currently taking Metformin?',
              'Renal impairment / single kidney / dialysis?',
              'Recent barium exam within last 7 days?',
              'Patient needs sedation / oxygen / cardiac monitor?',
            ].map((q, i) => (
              <tr key={i}>
                <td className="border border-slate-700 px-2 py-0.5 font-medium">{q}</td>
                <td className="border border-slate-700 text-center"><span className="inline-block w-2.5 h-2.5 border border-slate-800" /></td>
                <td className="border border-slate-700 text-center"><span className="inline-block w-2.5 h-2.5 border border-slate-800" /></td>
                <td className="border border-slate-700 px-2 py-0.5"></td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Transport & Referring Doctor */}
        <div className="border border-slate-800 rounded p-2 space-y-2 text-[9.5px]">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <span className="font-bold">Mode of Transport:</span>
            <Checkbox label="Walking" />
            <Checkbox label="Wheelchair" />
            <Checkbox label="Trolley / Stretcher" />
            <Checkbox label="Portable Bedside" />
            <Checkbox label="Escort Required" />
          </div>
          <div className="grid grid-cols-12 gap-2.5 items-end pt-1">
            <div className="col-span-5 space-y-1.5">
              <LineField label="Referring Doctor:" />
              <LineField label="Department / Clinic:" />
            </div>
            <div className="col-span-4 space-y-1.5">
              <LineField label="Doctor Signature:" />
              <LineField label="Pager / Ext.:" />
            </div>
            <div className="col-span-3 border border-dashed border-slate-500 rounded h-11 flex items-center justify-center text-[8.5px] font-bold text-slate-400">
              Doctor Stamp
            </div>
          </div>
        </div>

        {/* Radiology Use Box */}
        <div className="mt-2 border border-slate-600 rounded p-1.5 bg-slate-50 grid grid-cols-4 gap-2 text-[9px]">
          <LineField label="Received By:" />
          <LineField label="Time:" />
          <LineField label="Performed By:" />
          <LineField label="Accession #:" />
        </div>

        <FooterMeta formCode="Part XVI · Form #153 (577–578)" pageText="Page 1 of 2 (Front)" />
      </div>
    </SheetWrapper>

    {/* BACK — Comprehensive Complete Exam Checklist */}
    <SheetWrapper
      pageLabel="الوجه الخلفي (Back) — Page 2 of 2 · Complete Examination Checklist (X-Ray, CT, US, Procedures)"
      compact
    >
      <div dir="ltr">
        <HospitalHeader
          subtitleEn="COMPLETE EXAMINATION CHECKLIST"
          subtitleAr="القائمة الشاملة لجميع فحوصات الأشعة"
        />
        <div className="grid grid-cols-2 gap-2.5 text-[8.1px] leading-[1.35]">
          {/* 1. PLAIN X-RAY */}
          <div className="border border-slate-800 rounded p-2 space-y-0.5">
            <div className="font-black bg-slate-900 text-white -mx-2 -mt-2 px-2 py-0.5 mb-1 uppercase text-[8.6px]">
              1. Plain X-Ray (Circle Side: R / L / Bilat)
            </div>
            <div className="font-black text-slate-700 underline">Head, Neck &amp; Chest</div>
            <div className="grid grid-cols-2 gap-x-1 gap-y-0.5">
              {[
                'Skull (AP / Lat)',
                'PNS (Waters / Lat)',
                'Nasal Bone (Lat)',
                'Mandible / TMJ',
                'Orbit (Foreign Body)',
                'Mastoid / Sella',
                'Neck Soft Tissue',
                'Adenoid (Lat)',
                'Chest PA / AP',
                'Chest Lateral',
                'Chest Decubitus',
                'Apical Lordotic',
                'Ribs (R / L)',
                'Sternum (Obl / Lat)',
              ].map(i => <Checkbox key={i} label={i} />)}
            </div>
            <div className="font-black text-slate-700 underline pt-0.5">Spine, Abdomen &amp; Pelvis</div>
            <div className="grid grid-cols-2 gap-x-1 gap-y-0.5">
              {[
                'Cervical (AP / Lat)',
                'Cervical Oblique',
                'Thoracic / Dorsal',
                'Lumbar (AP / Lat)',
                'L-S Flexion / Ext',
                'Sacrum / Coccyx',
                'SI Joints (AP / Obl)',
                'Whole Spine (Scol.)',
                'Abdomen Erect',
                'Abdomen Supine',
                'KUB',
                'Pelvis (AP / Frog)',
                'Hip (R / L / Bilat)',
                'Bone Age (Hand)',
              ].map(i => <Checkbox key={i} label={i} />)}
            </div>
            <div className="font-black text-slate-700 underline pt-0.5">Upper &amp; Lower Extremities</div>
            <div className="grid grid-cols-2 gap-x-1 gap-y-0.5">
              {[
                'Clavicle (R / L)',
                'Scapula (R / L)',
                'Shoulder (AP / Axial)',
                'Humerus (AP / Lat)',
                'Elbow (AP / Lat)',
                'Forearm (AP / Lat)',
                'Wrist (AP / Lat / Scaph.)',
                'Hand / Fingers',
                'Femur (AP / Lat)',
                'Knee (AP / Lat / Sky)',
                'Tibia / Fibula (Leg)',
                'Ankle (AP / Lat / Mort.)',
                'Foot (AP / Obl / Lat)',
                'Calcaneus (Axial / Lat)',
                'Scanogram / Leg Len.',
                'Skeletal Survey',
              ].map(i => <Checkbox key={i} label={i} />)}
            </div>
          </div>

          {/* 2. CT SCAN */}
          <div className="border border-slate-800 rounded p-2 space-y-0.5">
            <div className="font-black bg-slate-900 text-white -mx-2 -mt-2 px-2 py-0.5 mb-1 uppercase text-[8.6px]">
              2. CT Scan (Circle: Plain −C / Contrast +C)
            </div>
            <div className="font-black text-slate-700 underline">Neuro, Head &amp; Neck</div>
            <div className="grid grid-cols-2 gap-x-1 gap-y-0.5">
              {[
                'CT Brain (−C / +C)',
                'CT Brain Stroke Prot.',
                'CT Brain Perfusion',
                'CT Pituitary / Sella',
                'CT Orbit (−C / +C)',
                'CT PNS / Sinuses',
                'CT Temporal / IAC',
                'CT Facial Bones (3D)',
                'CT Mandible / Dental',
                'CT Neck Soft Tissue',
                'CT Nasopharynx',
                'CT Larynx / Parotid',
              ].map(i => <Checkbox key={i} label={i} />)}
            </div>
            <div className="font-black text-slate-700 underline pt-0.5">Chest, Cardiac &amp; Vascular (CTA)</div>
            <div className="grid grid-cols-2 gap-x-1 gap-y-0.5">
              {[
                'CT Chest (−C / +C)',
                'HRCT Chest',
                'CTPA (Pulm. Angio)',
                'CT Calcium Score',
                'CT Coronary (CTCA)',
                'CTA Carotid / Brain',
                'CTA Chest / Aorta',
                'CTA Abd. Aorta / Renal',
                'CTA Mesenteric',
                'CTA Upper Limb',
                'CTA Lower Limb',
                'CT Venogram (CTV)',
              ].map(i => <Checkbox key={i} label={i} />)}
            </div>
            <div className="font-black text-slate-700 underline pt-0.5">Abdomen, Pelvis, Spine &amp; MSK</div>
            <div className="grid grid-cols-2 gap-x-1 gap-y-0.5">
              {[
                'CT Abd & Pelvis (−C/+C)',
                'CT KUB (Stone)',
                'CT Urography (CTU)',
                'CT Triphasic Liver',
                'CT Pancreas Protocol',
                'CT Enterography',
                'CT Virtual Colonoscopy',
                'CT Spine (C / T / L)',
                'CT Pelvis / Hip (3D)',
                'CT Shoulder / Elbow',
                'CT Wrist / Scaphoid',
                'CT Knee / Ankle / Foot',
                'CT Guided Biopsy',
                'CT Guided Drainage',
                'CT Low-Dose Lung',
                'CT Other: __________',
              ].map(i => <Checkbox key={i} label={i} />)}
            </div>
          </div>

          {/* 3. ULTRASOUND & DOPPLER */}
          <div className="border border-slate-800 rounded p-2 space-y-0.5">
            <div className="font-black bg-slate-900 text-white -mx-2 -mt-2 px-2 py-0.5 mb-1 uppercase text-[8.6px]">
              3. Ultrasound &amp; Color Doppler
            </div>
            <div className="grid grid-cols-2 gap-x-1 gap-y-0.5">
              {[
                'US Upper Abdomen',
                'US Abdomen & Pelvis',
                'US Liver / Gallbladder',
                'US KUB / Kidneys',
                'US Prostate / PVR',
                'US Pelvis (TA / TVS)',
                'US Folliculometry',
                'US OB 1st Trimester',
                'US OB 2nd/3rd Trim.',
                'US Anomaly Scan',
                'US Biophysical Prof.',
                'US Thyroid / Neck',
                'US Parotid / Salivary',
                'US Breast (R/L/Bilat)',
                'US Axilla / Lymph Node',
                'US Scrotum / Testes',
                'US Soft Tissue / Lump',
                'US Groin / Hernia',
                'US Neonatal Cranial',
                'US Infant Hip (DDH)',
                'US MSK (Shoulder/Knee)',
                'US Pyloric Stenosis',
                'Doppler Carotid / Vert.',
                'Doppler LL Venous (DVT)',
                'Doppler LL Arterial',
                'Doppler UL Venous/Art.',
                'Doppler Renal / Portal',
                'Doppler Testicular / OB',
                'US Guided Biopsy / FNAC',
                'US Guided Aspiration',
              ].map(i => <Checkbox key={i} label={i} />)}
            </div>
          </div>

          {/* 4. FLUOROSCOPY / SPECIAL PROCEDURES */}
          <div className="border border-slate-800 rounded p-2 space-y-0.5">
            <div className="font-black bg-slate-900 text-white -mx-2 -mt-2 px-2 py-0.5 mb-1 uppercase text-[8.6px]">
              4. Special Procedures / Fluoroscopy &amp; Mammo
            </div>
            <div className="grid grid-cols-2 gap-x-1 gap-y-0.5">
              {[
                'Barium Swallow',
                'Barium Meal',
                'Barium Follow-Through',
                'Barium Enema',
                'Gastrografin Study',
                'Loopogram / Pouchogram',
                'IVP (Urogram)',
                'MCUG / VCUG',
                'RGU (Urethrogram)',
                'Cystogram',
                'Nephrostogram',
                'HSG (Hysterosalp.)',
                'Sinogram / Fistulogram',
                'Sialogram',
                'Dacryocystogram',
                'T-Tube Cholangiogram',
                'Mammography (Screen.)',
                'Mammography (Diag.)',
                'Portable / O.R. C-Arm',
                'Other: ______________',
              ].map(i => <Checkbox key={i} label={i} />)}
            </div>
            <div className="mt-2 pt-1.5 border-t border-slate-300 space-y-1 text-[8.6px]">
              <LineField label="Contrast Type / Vol (ml):" />
              <LineField label="Lot / Exp. Date:" />
              <LineField label="Dose (DLP / DAP / mGy):" />
            </div>
          </div>
        </div>

        <div className="mt-2 border border-slate-800 rounded p-2 space-y-1.5 text-[9.5px]">
          <div className="font-black">Radiologist / Technologist Comments &amp; Protocol Notes:</div>
          <div className="border-b border-dotted border-slate-600 h-4" />
          <div className="border-b border-dotted border-slate-600 h-4" />
        </div>

        <FooterMeta formCode="Part XVI · Form #153 (577–578)" pageText="Page 2 of 2 (Back)" />
      </div>
    </SheetWrapper>
  </div>
);

/* =========================================================================
 * #154 (pp. 579–580) — MRI & BMD Request Form (Front) + Full Verbatim Codes (Back)
 * ========================================================================= */
const MRI_CODES: [string, string][] = [
  ['020300', 'MRI Brain without contrast'],
  ['020301', 'MRI Brain with contrast'],
  ['020302', 'MRI Brain + MRA'],
  ['020303', 'MRI Brain + MRV'],
  ['020304', 'MRI Brain + MRA + MRV'],
  ['020305', 'MRI Brain & Orbit'],
  ['020306', 'MRI Orbits'],
  ['020307', 'MRI Sella / Pit with contrast'],
  ['020308', 'MRI Paranasal sinuses'],
  ['020309', 'MRI IAC/IAM with Brain'],
  ['020310', 'MRI TMJ - Bilateral'],
  ['020311', 'MRI Neck soft tissues − C'],
  ['020312', 'MRI Neck soft tissues + C'],
  ['020313', 'MRI PNS / Pharynx'],
  ['020314', 'MRI Cervical Spine'],
  ['020315', 'MRI Brachial Plexus'],
  ['020316', 'MRI Cervico-thoracic Spine'],
  ['020317', 'MRI Dorsal Spine'],
  ['020318', 'MRI Lumbar Spine + Whole S. Screening'],
  ['020319', 'MRI D-L spine + Whole Spine Screening'],
  ['020320', 'MRI Sagittal spine one segment'],
  ['020321', 'MRI Sagittal whole spine'],
  ['020322', 'MRI Sagittal whole spine (with protocol)'],
  ['020323', 'MRI Carotid MRA'],
  ['020324', 'MRI Clavicle one side'],
  ['020325', 'MRI Clavicle bilateral'],
  ['020326', 'MRI Chest'],
  ['020327', 'MRI Chest MRA'],
  ['020328', 'MRI Upper limb MRA unilateral'],
  ['020329', 'MRI Upper limb MRA bilateral'],
  ['020330', 'MRI Breast'],
  ['020331', 'MRI Abdomen'],
  ['020332', 'MRI Abdomen & Pelvis'],
  ['020333', 'MRI Abdomen MRA/MRV + C'],
  ['020334', 'MRI Abdomen MRCP'],
  ['020335', 'MRI Liver'],
  ['020336', 'MRI Pelvis'],
  ['020337', 'MRI Abdomen & Pelvis + Chest'],
  ['020338', 'MRI Pelvis Angiography'],
  ['020339', 'MRI Shoulder unilateral'],
  ['020340', 'MRI Shoulder bilateral'],
  ['020341', 'MRI Humerus unilateral'],
  ['020342', 'MRI Humerus bilateral'],
  ['020343', 'MRI Elbow unilateral'],
  ['020344', 'MRI Elbow bilateral'],
  ['020345', 'MRI Forearm unilateral'],
  ['020346', 'MRI Forearm bilateral'],
  ['020347', 'MRI Wrist unilateral'],
  ['020348', 'MRI Wrist bilateral'],
  ['020349', 'MRI Hand unilateral'],
  ['020350', 'MRI Hand bilateral'],
  ['020351', 'MRI Hip unilateral'],
  ['020352', 'MRI Hip bilateral'],
  ['020353', 'MRI Femur unilateral'],
  ['020354', 'MRI Femur bilateral'],
  ['020355', 'MRI Knee unilateral'],
  ['020356', 'MRI Knee bilateral'],
  ['020357', 'MRI Leg unilateral'],
  ['020358', 'MRI Both legs'],
  ['020359', 'MRI Ankle unilateral'],
  ['020360', 'MRI Ankle bilateral'],
  ['020361', 'MRI Foot unilateral'],
  ['020362', 'MRI Feet'],
  ['020363', 'MRI Single lower limb MRA'],
  ['020364', 'MRI Both lower limbs MRA'],
  ['020365', 'MRI Urography (MRU)'],
  ['020366', 'MRI Pelvimetry'],
  ['020367', 'MRI Renal Angio'],
  ['020368', 'MRI Prostate'],
  ['020369', 'MRI Scrotum'],
  ['020370', 'MRI Gadolinium Contrast charge'],
  ['020371', 'MRI Angiography (MRA) charge (add-on)'],
  ['020372', 'MRI Stroke Protocol with plain CT'],
  ['020373', 'MRI Protocol'],
  ['020374', 'MRI Others'],
  ['020375', 'MRI CSF flow study'],
  ['020376', 'MRI Fistulography + C'],
  ['020377', 'MRI Whole body with DWIBS'],
  ['020378', 'MRI IAC/IAM'],
];

const BMD_CODES: [string, string][] = [
  ['020201', 'AP Spine'],
  ['020202', 'Single Femur'],
  ['020203', 'Dual Femur'],
  ['020204', 'Single Forearm'],
  ['020205', 'Total Body'],
];

export const MriBmdRequestForm: React.FC<{ qf: QuickFillFields }> = ({ qf }) => (
  <div className="space-y-4">
    {/* FRONT — Exact classic MRI & BMD Request Form layout matching the PDF */}
    <SheetWrapper pageLabel="الوجه الأمامي (Front) — Page 1 of 2 · MRI & BMD Request Form" pageBreakAfter>
      <div dir="ltr" className="text-slate-950 font-sans">
        <HospitalHeader
          subtitleEn="Diagnostic Imaging Department"
          subtitleAr="قسم الأشعة والتصوير الطبي"
        />

        {/* Classic bold underlined title matching the PDF */}
        <div className="text-center mt-2 mb-3">
          <div className="text-[11px] font-bold tracking-wide uppercase text-slate-800">
            Diagnostic Imaging Department
          </div>
          <h2 className="text-[15.5px] font-black uppercase underline underline-offset-4 tracking-wide mt-0.5">
            MRI &amp; BMD Request Form
          </h2>
        </div>

        {/* Classic ruled patient info lines (no rounded cards) */}
        <div className="space-y-2.5 text-[10.5px] mb-3">
          <div className="grid grid-cols-12 gap-3">
            <LineField label="Name:" value={qf.patientName} className="col-span-6" />
            <LineField label="Age / Sex:" value={qf.ageSex} className="col-span-3" />
            <LineField label="Dated:" value={qf.date} className="col-span-3" />
          </div>
          <div className="grid grid-cols-12 gap-3">
            <LineField label="Hosp. No.:" value={qf.mrn} className="col-span-4" />
            <LineField label="OPD / INPatient:" className="col-span-5" />
            <LineField label="Bed No.:" className="col-span-3" />
          </div>

          <div className="pt-1.5 space-y-2">
            <div className="flex items-baseline gap-1.5">
              <span className="font-bold whitespace-nowrap">Clinical Details:</span>
              <span className="flex-1 border-b border-dotted border-slate-700 min-h-[14px]" />
            </div>
            <div className="border-b border-dotted border-slate-700 h-5" />
            <div className="border-b border-dotted border-slate-700 h-5" />
            <div className="border-b border-dotted border-slate-700 h-5" />
          </div>
        </div>

        {/* Does the patient have table — classic sharp grid */}
        <table className="w-full border-collapse border-2 border-slate-900 text-[10.2px] mb-3">
          <thead>
            <tr>
              <th className="border border-slate-900 px-2.5 py-1.5 text-left font-black w-[46%]">
                Does the patient have
              </th>
              <th className="border border-slate-900 px-2 py-1.5 w-12 text-center font-black">
                Yes
              </th>
              <th className="border border-slate-900 px-2 py-1.5 w-12 text-center font-black">
                No
              </th>
              <th className="border border-slate-900 px-2.5 py-1.5 text-left font-black">
                If yes, give details
              </th>
            </tr>
          </thead>
          <tbody>
            {[
              'L.M.P. (if applicable)',
              'Known Allergic History',
              'Any previous reactions or contraindications to contrast media',
              'Diabetes / Hypertension',
              'Has the patient had a recent barium examination',
              'Will the patient require sedation',
              'Details of previous examination or other investigations',
            ].map(item => (
              <tr key={item}>
                <td className="border border-slate-800 px-2.5 py-1.5 font-medium leading-snug">
                  {item}
                </td>
                <td className="border border-slate-800 text-center">
                  <Checkbox />
                </td>
                <td className="border border-slate-800 text-center">
                  <Checkbox />
                </td>
                <td className="border border-slate-800 px-2 py-1.5" />
              </tr>
            ))}
          </tbody>
        </table>

        {/* For BMD only + Mode of transportation */}
        <div className="border border-slate-900 px-3 py-2 mb-2.5 text-[10px]">
          <div className="grid grid-cols-12 gap-3 items-baseline">
            <span className="col-span-2 font-black underline whitespace-nowrap">For BMD only:</span>
            <LineField label="Height:" className="col-span-3" />
            <LineField label="Weight:" className="col-span-3" />
            <LineField label="Ethnic origin:" className="col-span-4" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-8 gap-y-1 text-[10.5px] mb-3 px-0.5">
          <span className="font-bold">Mode of transportation:</span>
          <Checkbox label="Walking" />
          <Checkbox label="Wheel Chair" />
          <Checkbox label="Trolley" />
        </div>

        {/* Contraindications of MRI — exact A–K layout matching the PDF */}
        <div className="border-t-2 border-b-2 border-slate-900 py-2.5 px-1 mb-4">
          <div className="font-black underline text-[11px] mb-1">Contraindications of MRI:</div>
          <div className="font-bold text-[10px] mb-1.5">
            Please exclude the following before requesting the MRI exam.
          </div>
          <ol className="list-[upper-alpha] pl-6 space-y-1 text-[9.9px] leading-snug">
            <li>Cardiac pacemaker and cardiac valve prosthesis.</li>
            <li>Patient with cochlear (ear) implant.</li>
            <li>Clips used on brain aneurysms.</li>
            <li>Artificial limbs or metallic joint prosthesis.</li>
            <li>Metal fragments (periorbital) &amp; Metallic F.B in body.</li>
            <li>IUCD.</li>
            <li>Penile Prosthesis.</li>
            <li>
              Pregnant women usually are advised not to have an MRI exam, unless medically
              necessary.
            </li>
            <li>If it is difficult for patient to lie still during imaging without any movement.</li>
            <li>Obese patient may not fit into the opening of MRI machine.</li>
            <li>Claustrophobia (fear of enclosed spaces).</li>
          </ol>
        </div>

        {/* Doctor signature block — classic right-aligned line */}
        <div className="grid grid-cols-12 gap-4 items-end pt-4 pb-3">
          <div className="col-span-6">
            <LineField label="Requesting Dept. / Clinic:" className="text-[10px]" />
          </div>
          <div className="col-span-6 text-center">
            <div className="border-b border-dotted border-slate-800 h-5 mb-1" />
            <div className="text-[10px] font-black">Name &amp; Signature of Doctor</div>
          </div>
        </div>

        {/* Patient Information Footer */}
        <div className="border-t border-slate-900 pt-2 text-[9.6px] leading-relaxed">
          <div className="font-black underline mb-0.5">Patient Information:</div>
          <p className="text-slate-800">
            Metal &amp; electronic items are not allowed in MRI examination room. These include
            jewelry, watches, credit cards, hearing aids, pins, hairpins, metal zippers, pens,
            pocketknives &amp; eyeglasses.
          </p>
        </div>

        <FooterMeta
          formCode="Part XVI · Form #154 (579–580)"
          pageText="Page 1 of 2 (Front — Request Form)"
        />
      </div>
    </SheetWrapper>

    {/* BACK — Exact 2-column classic MRI & BMD Service Codes Sheet matching the PDF */}
    <SheetWrapper
      pageLabel="الوجه الخلفي (Back) — Page 2 of 2 · MRI & BMD Service Codes (020300–020378)"
      compact
    >
      <div dir="ltr" className="text-slate-950">
        <HospitalHeader
          subtitleEn="MRI & BMD Service Codes"
          subtitleAr="قائمة أكواد الرنين المغناطيسي وهشاشة العظام"
        />

        {/* Classic white sheet with sharp underlined MRI: heading & 2 sequential columns */}
        <div className="text-[11px] font-black underline mb-1.5 px-0.5">MRI:</div>
        <div className="grid grid-cols-2 gap-4 text-[8.5px] leading-[1.35]">
          <div className="border border-slate-800">
            <table className="w-full border-collapse">
              <tbody>
                {MRI_CODES.slice(0, 41).map(([code, desc]) => (
                  <tr key={code} className="border-b border-slate-300 last:border-b-0">
                    <td className="py-[2.5px] px-1.5 w-5 text-center border-r border-slate-300">
                      <span className="inline-block w-2.5 h-2.5 border border-slate-900 bg-white align-middle" />
                    </td>
                    <td className="py-[2.5px] px-1.5 font-mono font-bold w-14 border-r border-slate-300">
                      {code}
                    </td>
                    <td className="py-[2.5px] px-1.5">{desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col justify-between gap-2.5">
            <div className="border border-slate-800">
              <table className="w-full border-collapse">
                <tbody>
                  {MRI_CODES.slice(41).map(([code, desc]) => (
                    <tr key={code} className="border-b border-slate-300 last:border-b-0">
                      <td className="py-[2.5px] px-1.5 w-5 text-center border-r border-slate-300">
                        <span className="inline-block w-2.5 h-2.5 border border-slate-900 bg-white align-middle" />
                      </td>
                      <td className="py-[2.5px] px-1.5 font-mono font-bold w-14 border-r border-slate-300">
                        {code}
                      </td>
                      <td className="py-[2.5px] px-1.5">{desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <div className="text-[11px] font-black underline mb-1 px-0.5">BMD:</div>
              <div className="border border-slate-800">
                <table className="w-full border-collapse">
                  <tbody>
                    {BMD_CODES.map(([code, desc]) => (
                      <tr key={code} className="border-b border-slate-300 last:border-b-0">
                        <td className="py-[3px] px-1.5 w-5 text-center border-r border-slate-300">
                          <span className="inline-block w-2.5 h-2.5 border border-slate-900 bg-white align-middle" />
                        </td>
                        <td className="py-[3px] px-1.5 font-mono font-bold w-14 border-r border-slate-300">
                          {code}
                        </td>
                        <td className="py-[3px] px-1.5">{desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        <FooterMeta
          formCode="Part XVI · Form #154 (579–580)"
          pageText="Page 2 of 2 (Back — Service Codes)"
        />
      </div>
    </SheetWrapper>
  </div>
);

/* =========================================================================
 * Histopathology Request Form (Single-Sided)
 * ========================================================================= */
export const HistopathologyRequestForm: React.FC<{ qf: QuickFillFields }> = ({ qf }) => (
  <SheetWrapper pageLabel="وش واحد (Single-Sided) — Page 1 of 1 · Histopathology Request Form">
    <div dir="ltr" className="space-y-4">
      <HospitalHeader />
      <h2 className="text-[15px] font-black text-center underline uppercase tracking-wide">
        HISTOPATHOLOGY REQUEST FORM
      </h2>

      <div className="flex justify-end">
        <div className="w-72 h-32 border-2 border-slate-800 flex flex-col items-center justify-center text-slate-400 text-sm font-bold p-2">
          <span>Sticker</span>
          {(qf.patientName || qf.mrn) && (
            <span className="text-[10px] text-slate-700 font-semibold mt-1 text-center">
              {qf.patientName} {qf.mrn ? `— MRN: ${qf.mrn}` : ''}
            </span>
          )}
        </div>
      </div>

      <div className="space-y-5 text-[11px] pt-2">
        <div>
          <div className="font-black text-slate-900 mb-2">BRIEF CLINICAL HISTORY:</div>
          <div className="border-b border-slate-800 h-7" />
          <div className="border-b border-slate-800 h-7" />
          <div className="border-b border-slate-800 h-7" />
        </div>

        <div className="flex items-baseline gap-2">
          <span className="font-black whitespace-nowrap">CLINICAL DIAGNOSIS:</span>
          <span className="flex-1 border-b border-slate-800 h-5" />
        </div>

        <div>
          <div className="font-black text-slate-900 mb-2">RADIOLOGICAL / OTHER INVESTIGATIONS FINDINGS:</div>
          <div className="border-b border-slate-800 h-7" />
          <div className="border-b border-slate-800 h-7" />
        </div>

        <div>
          <div className="font-black text-slate-900 mb-2">OPERATIVE FINDINGS:</div>
          <div className="border-b border-slate-800 h-7" />
          <div className="border-b border-slate-800 h-7" />
          <div className="border-b border-slate-800 h-7" />
        </div>
      </div>

      <div className="pt-8 space-y-4 text-[11px] font-black">
        <LineField label="SURGEON'S NAME:" />
        <LineField label="DEPT:" className="w-72" />
        <div className="grid grid-cols-2 gap-8 pt-6">
          <LineField label="SIGNATURE & STAMP:" />
          <LineField label="DATE:" value={qf.date} />
        </div>
      </div>

      <FooterMeta formCode="Radiology Supplementary Form" pageText="Page 1 of 1 (Single-Sided)" />
    </div>
  </SheetWrapper>
);

/* =========================================================================
 * #155 (pp. 581–582) — MRI Safety Screening Form (Arabic Front / English Back)
 * ========================================================================= */
const MRI_SAFETY_AR: { no: string; q: string }[] = [
  { no: '١', q: 'هل لديك جهاز تنظيم ضربات قلب قلبي؟' },
  { no: '٢', q: 'هل أجريت أي عملية جراحية أخرى على قلبك؟' },
  { no: '٣', q: 'هل سبق لك أن وجدت أي مادة معدنية في عينيك؟ إذا كانت الإجابة بنعم، هل تلقيت أي نصيحة طبية؟ وهل تمت إزالة كل شيء تماماً؟' },
  { no: '٤', q: 'هل لديك مشبك لتمدد الأوعية الدموية في دماغك؟' },
  { no: '٥', q: 'هل لديك تحويلة لاستسقاء المخ مبرمجة؟' },
  { no: '٦', q: 'هل لديك غرسة قوقعة؟' },
  { no: '٧', q: 'هل لديك أي مقاطع أو دبابيس أو شرائح أو غرسات أخرى؟' },
  { no: '٨', q: 'هل أجريت أي عمليات على دماغك؟' },
  { no: '٩', q: 'هل أجريت أي عمليات على عمودك الفقري؟' },
  { no: '١٠', q: 'هل أجريت أي عمليات في الأسابيع الستة الماضية؟' },
  { no: '١١', q: 'هل عانيت من أي إصابات ناجمة عن شظايا معدنية؟' },
  { no: '١٢', q: 'هل ترتدي لاصق دوائي على سبيل المثال: النيكوتين، الذبحة الصدرية أو منع الحمل؟' },
  { no: '١٣', q: 'هل تعاني من نوبات منتظمة / متقطعة؟' },
];

const MRI_SAFETY_EN: { no: string; q: string }[] = [
  { no: '1', q: 'Do you have a cardiac (heart) pacemaker?' },
  { no: '2', q: 'Have you ever had any other surgery on your heart?' },
  { no: '3', q: 'Have you ever had any metal fragments in your eyes? If Yes, did you receive any medical advice? Was everything completely removed?' },
  { no: '4', q: 'Do you have an aneurysm clip in your brain?' },
  { no: '5', q: 'Do you have a programmable hydrocephalus shunt?' },
  { no: '6', q: 'Do you have a cochlear implant?' },
  { no: '7', q: 'Have you any other clips, pins, plates or implants?' },
  { no: '8', q: 'Have you had any operations on your brain?' },
  { no: '9', q: 'Have you had any operations on your spine?' },
  { no: '10', q: 'Have you had any operations in the last 6 weeks?' },
  { no: '11', q: 'Have you had any shrapnel type injuries involving metal?' },
  { no: '12', q: 'Do you wear a medicine patch e.g. nicotine, angina, contraception?' },
  { no: '13', q: 'Do you suffer from regular fits/blackouts?' },
];

export const MriSafetyScreeningForm: React.FC<{ qf: QuickFillFields }> = ({ qf }) => (
  <div className="space-y-4">
    {/* FRONT — Arabic */}
    <SheetWrapper pageLabel="الوجه الأمامي (Front) — Page 1 of 2 · استمارة فحص السلامة للرنين المغناطيسي (عربي)" pageBreakAfter>
      <div dir="rtl" className="space-y-2.5 text-[10.5px]">
        <HospitalHeader />
        <div className="text-center">
          <h2 className="text-[14px] font-black text-slate-900">التصوير بالرنين المغناطيسي — استمارة فحص السلامة</h2>
        </div>
        <div className="text-[10px] leading-relaxed bg-slate-50 border border-slate-300 rounded p-2.5 space-y-1">
          <p>موجات مغناطيسية وموجات راديوية كبيرة لإنتاج صور عالية الجودة لجسم الإنسان. يتم استخدام التصوير بالرنين المغناطيسي (MRI) منذ أكثر من ٢٠ عاماً وقد ثبت أنه آمن جداً.</p>
          <p className="font-bold">هناك بعض المخاطر المحدودة التي نحتاج إلى التحقق منها قبل أن نأخذك إلى غرفة الفحص. لن تتمكن من إجراء الفحص إذا كان لديك:</p>
          <div className="font-black text-rose-900">
            ✦ جهاز تنظيم ضربات القلب (القلب) &nbsp;·&nbsp; ✦ مشبك تمدد الأوعية الدموية في الدماغ &nbsp;·&nbsp; ✦ زرع القوقعة &nbsp;·&nbsp; ✦ محفز عصبي
          </div>
          <p className="text-[9.5px] text-slate-700">يرجى إزالة أي أجزاء معدنية أو إلكترونية أو محافظ أو عملات معدنية قبل الدخول لغرفة الفحص.</p>
        </div>

        <div className="border border-slate-800 rounded p-2.5 space-y-1.5">
          <div className="font-black text-[10.5px]">المعلومات المرضية:</div>
          <div className="grid grid-cols-2 gap-3">
            <LineField label="رقم الملف الطبي:" value={qf.mrn} dir="rtl" />
            <LineField label="التاريخ:" value={qf.date} dir="rtl" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <LineField label="الاسم:" value={qf.patientName} dir="rtl" className="col-span-2" />
            <LineField label="الوزن (كجم):" dir="rtl" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <LineField label="العمر / الجنس:" value={qf.ageSex} dir="rtl" />
            <LineField label="العنوان:" dir="rtl" />
          </div>
        </div>

        <table className="w-full border-collapse border border-slate-800 text-[10px]">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-800 px-2 py-1 w-10 text-center">رقم</th>
              <th className="border border-slate-800 px-2 py-1 text-right">استمارة فحص السلامة</th>
              <th className="border border-slate-800 px-2 py-1 w-16 text-center">نعم</th>
              <th className="border border-slate-800 px-2 py-1 w-16 text-center">لا</th>
            </tr>
          </thead>
          <tbody>
            {MRI_SAFETY_AR.map(item => (
              <tr key={item.no}>
                <td className="border border-slate-700 text-center font-bold py-1">{item.no}</td>
                <td className="border border-slate-700 px-2 py-1 font-medium">{item.q}</td>
                <td className="border border-slate-700 text-center"><Checkbox /></td>
                <td className="border border-slate-700 text-center"><Checkbox /></td>
              </tr>
            ))}
          </tbody>
        </table>

        <table className="w-full border-collapse border border-slate-800 text-[10px]">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-800 px-2 py-1 w-10 text-center">رقم</th>
              <th className="border border-slate-800 px-2 py-1 text-right">المرضى الإناث فقط</th>
              <th className="border border-slate-800 px-2 py-1 w-16 text-center">نعم</th>
              <th className="border border-slate-800 px-2 py-1 w-24 text-center">لا / لا أعرف</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-slate-700 text-center font-bold py-1">١٤</td>
              <td className="border border-slate-700 px-2 py-1 font-medium">هل أنتِ حامل؟ أو قد تكوني حاملاً؟</td>
              <td className="border border-slate-700 text-center"><Checkbox /></td>
              <td className="border border-slate-700 text-center"><Checkbox label="لا / لا أعرف" /></td>
            </tr>
            <tr>
              <td className="border border-slate-700 text-center font-bold py-1">١٥</td>
              <td className="border border-slate-700 px-2 py-1 font-medium">هل ترضعين؟</td>
              <td className="border border-slate-700 text-center"><Checkbox /></td>
              <td className="border border-slate-700 text-center"><Checkbox label="لا" /></td>
            </tr>
          </tbody>
        </table>

        <div className="space-y-2.5 pt-2 text-[10px]">
          <div className="grid grid-cols-2 gap-6">
            <LineField label="توقيع المريض:" dir="rtl" />
            <LineField label="التاريخ:" value={qf.date} dir="rtl" />
          </div>
          <div className="font-bold text-center text-slate-800 py-0.5">
            تم شرح هذا الإجراء بشكل كامل للمريض، وقد أكد شفهياً موافقته على الفحص.
          </div>
          <div className="grid grid-cols-2 gap-6">
            <LineField label="توقيع فني الأشعة:" dir="rtl" />
            <LineField label="التاريخ:" value={qf.date} dir="rtl" />
          </div>
        </div>

        <FooterMeta formCode="Part XVI · Form #155 (581–582)" pageText="Page 1 of 2 (Front — AR)" />
      </div>
    </SheetWrapper>

    {/* BACK — English */}
    <SheetWrapper pageLabel="الوجه الخلفي (Back) — Page 2 of 2 · MRI Safety Screening Form (English)">
      <div dir="ltr" className="space-y-2.5 text-[10px]">
        <HospitalHeader />
        <div className="text-center">
          <h2 className="text-[14px] font-black text-slate-900">MRI — SAFETY SCREENING FORM</h2>
        </div>
        <div className="text-[9.5px] leading-relaxed bg-slate-50 border border-slate-300 rounded p-2.5 space-y-1">
          <p>Magnetic Resonance Imaging (MRI) uses a large magnet and radio waves to produce high quality pictures of the human body. MRI has been in use for over 20 years and has been shown to be very safe.</p>
          <p className="font-bold">If you have any of the following you will not be able to have an MRI scan:</p>
          <div className="font-black text-rose-900">
            ✦ Cardiac pacemaker &nbsp;·&nbsp; ✦ Brain aneurysm clips &nbsp;·&nbsp; ✦ Cochlear implant &nbsp;·&nbsp; ✦ Neuro-stimulator
          </div>
          <p className="text-[9px] text-slate-700">Please remove all body piercings, electronic devices, wallets, coins or magnetic items before entering the scan room.</p>
        </div>

        <div className="border border-slate-800 rounded p-2.5 space-y-1.5">
          <div className="font-black text-[10px] uppercase">Clinical Information</div>
          <div className="grid grid-cols-2 gap-3">
            <LineField label="MRN:" value={qf.mrn} />
            <LineField label="Date:" value={qf.date} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <LineField label="Name:" value={qf.patientName} className="col-span-2" />
            <LineField label="Body Weight (kg):" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <LineField label="Age & Sex:" value={qf.ageSex} />
            <LineField label="Address:" />
          </div>
        </div>

        <table className="w-full border-collapse border border-slate-800 text-[9.6px]">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-800 px-2 py-1 w-10 text-center">NO</th>
              <th className="border border-slate-800 px-2 py-1 text-left">SAFETY CHECK</th>
              <th className="border border-slate-800 px-2 py-1 w-14 text-center">YES</th>
              <th className="border border-slate-800 px-2 py-1 w-14 text-center">NO</th>
            </tr>
          </thead>
          <tbody>
            {MRI_SAFETY_EN.map(item => (
              <tr key={item.no}>
                <td className="border border-slate-700 text-center font-bold py-1">{item.no}</td>
                <td className="border border-slate-700 px-2 py-1 font-medium">{item.q}</td>
                <td className="border border-slate-700 text-center"><Checkbox /></td>
                <td className="border border-slate-700 text-center"><Checkbox /></td>
              </tr>
            ))}
          </tbody>
        </table>

        <table className="w-full border-collapse border border-slate-800 text-[9.6px]">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-800 px-2 py-1 w-10 text-center">NO</th>
              <th className="border border-slate-800 px-2 py-1 text-left">FEMALE PATIENTS ONLY</th>
              <th className="border border-slate-800 px-2 py-1 w-14 text-center">YES</th>
              <th className="border border-slate-800 px-2 py-1 w-28 text-center">NO / Don&apos;t Know</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-slate-700 text-center font-bold py-1">14</td>
              <td className="border border-slate-700 px-2 py-1 font-medium">Are you pregnant? or may be pregnant?</td>
              <td className="border border-slate-700 text-center"><Checkbox /></td>
              <td className="border border-slate-700 text-center"><Checkbox label="No / Don't Know" /></td>
            </tr>
            <tr>
              <td className="border border-slate-700 text-center font-bold py-1">15</td>
              <td className="border border-slate-700 px-2 py-1 font-medium">Are you breast feeding?</td>
              <td className="border border-slate-700 text-center"><Checkbox /></td>
              <td className="border border-slate-700 text-center"><Checkbox label="No" /></td>
            </tr>
          </tbody>
        </table>

        <div className="space-y-2.5 pt-2 text-[9.8px]">
          <div className="grid grid-cols-2 gap-6">
            <LineField label="Patient's Signature:" />
            <LineField label="Date:" value={qf.date} />
          </div>
          <div className="font-bold text-center text-slate-800">
            The procedure has been explained fully to the patient, and they verbally confirmed they agree to the examination.
          </div>
          <div className="grid grid-cols-2 gap-6">
            <LineField label="Radiographer Signature:" />
            <LineField label="Date:" value={qf.date} />
          </div>
        </div>

        <FooterMeta formCode="Part XVI · Form #155 (581–582)" pageText="Page 2 of 2 (Back — EN)" />
      </div>
    </SheetWrapper>
  </div>
);

/* =========================================================================
 * #160 (pp. 587–588) — Radiology General Consent Form (EN Front / AR Back)
 * ========================================================================= */
export const RadiologyConsentForm: React.FC<{ qf: QuickFillFields }> = ({ qf }) => (
  <div className="space-y-4">
    <SheetWrapper pageLabel="الوجه الأمامي (Front) — Page 1 of 2 · Radiology Consent Form (English)" pageBreakAfter>
      <div dir="ltr">
        <HospitalHeader subtitleEn="RADIOLOGY & IMAGING DEPARTMENT" subtitleAr="إقرار موافقة على إجراء أشعة" />
        <h2 className="text-[14px] font-black text-center uppercase border-y-2 border-slate-900 py-1 bg-slate-50 mb-3">
          Radiology Informed Consent Form
        </h2>
        <div className="grid grid-cols-12 gap-3 mb-3">
          <div className="col-span-8 border border-slate-800 rounded p-2.5 space-y-2 text-[10.5px]">
            <LineField label="Patient Name:" value={qf.patientName} />
            <div className="grid grid-cols-2 gap-2">
              <LineField label="MRN:" value={qf.mrn} />
              <LineField label="Age / Sex:" value={qf.ageSex} />
            </div>
            <LineField label="Proposed Examination / Procedure:" />
            <LineField label="Date / Time:" value={`${qf.date}${qf.time ? ' ' + qf.time : ''}`} />
          </div>
          <div className="col-span-4 border-2 border-dashed border-slate-500 rounded flex items-center justify-center text-slate-400 font-bold text-[10.5px]">
            Patient Sticker
          </div>
        </div>
        <div className="space-y-2.5 text-[10.4px] leading-relaxed border border-slate-300 rounded p-3.5 bg-slate-50/40">
          <p><strong>1. Authorization:</strong> I hereby authorize the Radiology &amp; Imaging Department medical team at Al-Jedaani Hospital (Al-Safa) to perform the above-named diagnostic or interventional radiological procedure, including the administration of intravenous, oral, rectal, or intra-articular contrast media and/or local anesthesia or sedation if medically indicated.</p>
          <p><strong>2. Risks &amp; Benefits:</strong> The nature, purpose, expected benefits, reasonable alternatives, and possible risks have been explained clearly to me. Potential risks may include allergic reaction to contrast dye, warm flush, metallic taste, nausea/vomiting, extravasation at the injection site, temporary kidney strain, radiation exposure kept as low as reasonably achievable (ALARA), and—for invasive procedures—bleeding, infection, or local injury.</p>
          <p><strong>3. Pre-Procedure Screening Confirmation:</strong></p>
          <div className="grid grid-cols-2 gap-2 pl-3 text-[10px]">
            <Checkbox label="Allergy to contrast / iodine / drugs" />
            <Checkbox label="Asthma / Respiratory disease" />
            <Checkbox label="Kidney disease / Diabetes (Metformin)" />
            <Checkbox label="Pregnancy / Breastfeeding (females)" />
            <Checkbox label="Blood thinners / Anticoagulants" />
            <Checkbox label="None of the above reported" />
          </div>
          <p><strong>4. Patient Statement:</strong> I confirm that all my questions have been answered to my satisfaction and I agree to follow post-procedure instructions.</p>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 text-[10px]">
          <div className="border border-slate-800 rounded p-3 space-y-2.5">
            <div className="font-black underline">Patient / Legal Guardian</div>
            <LineField label="Name:" value={qf.patientName} />
            <LineField label="Relationship:" />
            <LineField label="Signature:" />
            <LineField label="Date / Time:" value={qf.date} />
          </div>
          <div className="border border-slate-800 rounded p-3 space-y-2.5">
            <div className="font-black underline">Physician / Witness</div>
            <LineField label="Doctor Name:" />
            <LineField label="Signature & Stamp:" />
            <LineField label="Witness Name:" />
            <LineField label="Witness Signature:" />
          </div>
        </div>
        <FooterMeta formCode="Part XVI · Form #160 (587–588)" pageText="Page 1 of 2 (Front — EN)" />
      </div>
    </SheetWrapper>

    <SheetWrapper pageLabel="الوجه الخلفي (Back) — Page 2 of 2 · نموذج الإقرار والموافقة (عربي)">
      <div dir="rtl">
        <HospitalHeader subtitleEn="RADIOLOGY INFORMED CONSENT" subtitleAr="إقرار وموافقة المريض لإجراءات الأشعة" />
        <h2 className="text-[14px] font-black text-center border-y-2 border-slate-900 py-1 bg-slate-50 mb-3">
          نموذج الإقرار والموافقة لإجراء فحوصات الأشعة والصبغة
        </h2>
        <div className="grid grid-cols-12 gap-3 mb-3">
          <div className="col-span-8 border border-slate-800 rounded p-2.5 space-y-2 text-[10.5px]">
            <LineField label="اسم المريض:" value={qf.patientName} dir="rtl" />
            <div className="grid grid-cols-2 gap-2">
              <LineField label="رقم الملف الطبي:" value={qf.mrn} dir="rtl" />
              <LineField label="العمر / الجنس:" value={qf.ageSex} dir="rtl" />
            </div>
            <LineField label="اسم الفحص أو الإجراء المطلوب:" dir="rtl" />
            <LineField label="التاريخ / الوقت:" value={`${qf.date}${qf.time ? ' ' + qf.time : ''}`} dir="rtl" />
          </div>
          <div className="col-span-4 border-2 border-dashed border-slate-500 rounded flex items-center justify-center text-slate-400 font-bold text-[10.5px]">
            ملصق المريض
          </div>
        </div>
        <div className="space-y-3 text-[11px] leading-relaxed border border-slate-300 rounded p-3.5 bg-slate-50/40">
          <p><strong>١. التفويض:</strong> أفوّض أنا الموقع أدناه الفريق الطبي بقسم الأشعة والتصوير الطبي في مستشفى الجدعاني (حي الصفا) بإجراء الفحص أو الإجراء الشعاعي الموضح أعلاه، بما يشمل إعطاء مادة الصبغة والتخدير الموضعي أو التهدئة عند الحاجة الطبية.</p>
          <p><strong>٢. شرح المخاطر والفوائد:</strong> لقد تم شرح طبيعة الفحص وفوائده والبدائل المتاحة والمخاطر المحتملة بوضوح، بما يشمل احتمالية حدوث حساسية خفيفة أو شديدة من الصبغة، شعور بالدفء أو طعم معدني مؤقت، غثيان أو قيء، تسرب الصبغة تحت الجلد، إجهاد مؤقت للكلى، والتعرض لجرعة إشعاعية محسوبة وفق معايير السلامة (ALARA).</p>
          <p><strong>٣. إقرار التحقق قبل الفحص:</strong></p>
          <div className="grid grid-cols-2 gap-2 pr-3 text-[10.5px]">
            <Checkbox label="حساسية من الصبغة / اليود / الأدوية" />
            <Checkbox label="ربو / أمراض تنفسية" />
            <Checkbox label="أمراض كلى / سكري (عقار ميتفورمين)" />
            <Checkbox label="حمل أو رضاعة طبيعية (للإناث)" />
            <Checkbox label="أدوية مسيلة للدم" />
            <Checkbox label="لا يوجد أي مما سبق" />
          </div>
          <p><strong>٤. إقرار المريض:</strong> أقر بأن جميع استفساراتي قد تمت الإجابة عليها بشكل وافٍ، وأوافق على الالتزام بتعليمات ما بعد الفحص وإبلاغ الطاقم الطبي فوراً عند ظهور أي أعراض غير طبيعية.</p>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 text-[10.5px]">
          <div className="border border-slate-800 rounded p-3 space-y-2.5">
            <div className="font-black underline">بيانات المريض / ولي الأمر</div>
            <LineField label="الاسم:" value={qf.patientName} dir="rtl" />
            <LineField label="صلة القرابة:" dir="rtl" />
            <LineField label="التوقيع:" dir="rtl" />
            <LineField label="التاريخ / الوقت:" value={qf.date} dir="rtl" />
          </div>
          <div className="border border-slate-800 rounded p-3 space-y-2.5">
            <div className="font-black underline">الطبيب الشارح / الشاهد</div>
            <LineField label="اسم الطبيب:" dir="rtl" />
            <LineField label="التوقيع والختم:" dir="rtl" />
            <LineField label="اسم الشاهد:" dir="rtl" />
            <LineField label="توقيع الشاهد:" dir="rtl" />
          </div>
        </div>
        <FooterMeta formCode="Part XVI · Form #160 (587–588)" pageText="Page 2 of 2 (Back — AR)" />
      </div>
    </SheetWrapper>
  </div>
);

/* =========================================================================
 * #161 (p. 589) — CT / X-Ray Pregnancy Consent Form (Single Bilingual)
 * ========================================================================= */
export const PregnancyConsentForm: React.FC<{ qf: QuickFillFields }> = ({ qf }) => (
  <SheetWrapper pageLabel="وش واحد (Single-Sided) — Page 1 of 1 · CT / X-Ray Pregnancy Consent Form (Bilingual)">
    <HospitalHeader />
    <div className="grid grid-cols-2 gap-5 text-[10.4px] leading-relaxed">
      {/* English Left */}
      <div dir="ltr" className="border-r border-slate-300 pr-4 space-y-3">
        <h2 className="text-[12px] font-black uppercase text-center border-b-2 border-slate-900 pb-1">
          CT / X-RAY PREGNANCY CONSENT FORM
        </h2>
        <p className="text-[9.8px]">
          This form must be completed for/by all women between 16 to 50 years of age. The radiation used in X-ray and
          computed tomography (CT) may be harmful to an unborn child. To help prevent the accidental irradiation of an
          unrecognized pregnancy and in accordance with national standards, we require the following information from
          female patients of child-bearing age. If any of the information below indicates even a remote possibility of
          pregnancy, your referring physician will be asked to order a urine or serum pregnancy test prior to any imaging:
        </p>
        <div className="space-y-2.5 text-[10px]">
          <div className="flex flex-wrap items-center gap-2 font-semibold">
            <span>1. Are you pregnant?</span>
            <Checkbox label="Yes" />
            <Checkbox label="No" />
            <Checkbox label="Unsure" />
          </div>
          <LineField label="2. First day of your last menstrual cycle:" />
          <div>
            <div className="font-semibold mb-1">3. Birth control measures:</div>
            <div className="grid grid-cols-2 gap-1.5 pl-3">
              <Checkbox label="Birth control pill" />
              <Checkbox label="IUD" />
              <Checkbox label="Hysterectomy" />
              <Checkbox label="Tubal ligation" />
            </div>
          </div>
          <div className="space-y-1">
            <p className="font-semibold">
              4. If &ldquo;No&rdquo; or &ldquo;None of the above&rdquo; were answered in question 3, have you had any
              sexual activity since your last menstrual period that may put you at risk of pregnancy?
            </p>
            <div className="flex gap-4 pl-3 font-semibold">
              <Checkbox label="Yes" />
              <Checkbox label="No" />
            </div>
          </div>
        </div>
        <p className="text-[9.8px] pt-1">
          I, (Patient&apos;s name / Guardian&apos;s name){' '}
          <span className="inline-block border-b border-dotted border-slate-700 min-w-[140px] px-1 font-bold">
            {qf.patientName}
          </span>
          , have been fully informed of the risks involved in radiating a first trimester pregnancy and assume the
          responsibility for any consequences from the procedures I am about to have. I also understand that I will not
          hold the employees of the hospital, radiologist and technician responsible for any potential harm to myself or
          unborn child.
        </p>
        <div className="space-y-3 pt-4">
          <LineField label="Patient / Guardian Signature:" />
          <LineField label="Date:" value={qf.date} />
        </div>
      </div>

      {/* Arabic Right */}
      <div dir="rtl" className="space-y-3">
        <h2 className="text-[12.5px] font-black text-center border-b-2 border-slate-900 pb-1">
          نموذج موافقة للحامل لإجراء أشعة عادية أو مقطعية
        </h2>
        <p className="text-[10.2px]">
          يجب إكمال هذا النموذج لجميع النساء ما بين ١٦ إلى ٥٠ سنة من العمر. قد يكون الإشعاع المستخدم في الأشعة السينية
          والتصوير المقطعي (CT) ضاراً على الجنين. للوقاية من حوادث تعرض إشعاعي لحمل غير معروف لدى السيدات ووفقاً للمعايير
          الوطنية؛ نحتاج إلى المعلومات التالية من المرضى النساء في سن الإنجاب. إذا كان أي من المعلومات الواردة أدناه تشير
          إلى احتمال ضئيل للحمل؛ سوف يطلب الطبيب المعالج تحليل الحمل في عينة البول أو الدم قبل أي تصوير إشعاعي:
        </p>
        <div className="space-y-2.5 text-[10.4px]">
          <div className="flex flex-wrap items-center gap-2 font-semibold">
            <span>١- هل أنتِ حامل؟</span>
            <Checkbox label="نعم" />
            <Checkbox label="لا" />
            <Checkbox label="غير متأكدة" />
          </div>
          <LineField label="٢- أول يوم لآخر دورة شهرية:" dir="rtl" />
          <div>
            <div className="font-semibold mb-1">٣- تدابير تحديد النسل:</div>
            <div className="grid grid-cols-2 gap-1.5 pr-3">
              <Checkbox label="حبوب منع الحمل" />
              <Checkbox label="اللولب" />
              <Checkbox label="استئصال رحم" />
              <Checkbox label="ربط أنابيب" />
            </div>
          </div>
          <div className="space-y-1">
            <p className="font-semibold">
              ٤- إذا كان &laquo;لا&raquo; أو &laquo;لا شيء مما سبق&raquo; في إجابات السؤال ٣، هل كان لديكِ أي نشاط جنسي
              منذ فترة آخر دورة شهرية والذي قد يكون سبباً لوجود حمل؟
            </p>
            <div className="flex gap-4 pr-3 font-semibold">
              <Checkbox label="نعم" />
              <Checkbox label="لا" />
            </div>
          </div>
        </div>
        <p className="text-[10.2px] pt-1">
          أنا المريضة / ولي الأمر:{' '}
          <span className="inline-block border-b border-dotted border-slate-700 min-w-[140px] px-1 font-bold">
            {qf.patientName}
          </span>{' '}
          وقد علمت المخاطر التي تنطوي عليها أضرار الأشعة في الثلث الأول من الحمل وأتحمل المسؤولية عن أي نتائج من الإجراءات
          التي ستتم لي، وأفهم أيضاً أنني لن ألقي المسؤولية على العاملين في المستشفى (طبيب الأشعة والفني) عن أي ضرر يصيبني
          أو يصيب الطفل الذي لم يولد بعد.
        </p>
        <div className="space-y-3 pt-4">
          <LineField label="توقيع المريض / ولي الأمر:" dir="rtl" />
          <LineField label="التاريخ:" value={qf.date} dir="rtl" />
        </div>
      </div>
    </div>
    <FooterMeta formCode="Part XVI · Form #161 (589)" pageText="Page 1 of 1 (Single-Sided Bilingual)" />
  </SheetWrapper>
);

/* =========================================================================
 * #164 مكمّل — Cardiac CT Patient Safety Questionnaire & Worksheet (3 Pages)
 * ========================================================================= */
export const CardiacCtQuestionnaireForm: React.FC<{ qf: QuickFillFields }> = ({ qf }) => (
  <div className="space-y-4">
    {/* Page 1 of 3 */}
    <SheetWrapper pageLabel="الورقة 1 (وش) — Page 1 of 3 · Cardiac CT Patient Safety Questionnaire" pageBreakAfter compact>
      <div dir="ltr" className="text-[9.8px]">
        <HospitalHeader />
        <h2 className="text-[13px] font-black text-center underline mb-2">
          Cardiac CT Patient Safety Questionnaire
        </h2>
        <div className="font-bold mb-1">Patient details</div>
        <table className="w-full border-collapse border border-slate-800 mb-3 text-[9.6px]">
          <tbody>
            <tr>
              <td className="border border-slate-700 px-2 py-1 font-bold w-[22%] bg-slate-50">Patient name</td>
              <td className="border border-slate-700 px-2 py-1 w-[28%]">{qf.patientName}</td>
              <td className="border border-slate-700 px-2 py-1 font-bold w-[24%] bg-slate-50">Date</td>
              <td className="border border-slate-700 px-2 py-1 w-[26%]">{qf.date}</td>
            </tr>
            <tr>
              <td className="border border-slate-700 px-2 py-1 font-bold bg-slate-50">Radiologist</td>
              <td className="border border-slate-700 px-2 py-1"></td>
              <td className="border border-slate-700 px-2 py-1 font-bold bg-slate-50">Hospital file number</td>
              <td className="border border-slate-700 px-2 py-1">{qf.mrn}</td>
            </tr>
            <tr>
              <td className="border border-slate-700 px-2 py-1 font-bold bg-slate-50">Radiographer</td>
              <td className="border border-slate-700 px-2 py-1"></td>
              <td className="border border-slate-700 px-2 py-1 font-bold bg-slate-50">Date of birth</td>
              <td className="border border-slate-700 px-2 py-1"></td>
            </tr>
            <tr>
              <td className="border border-slate-700 px-2 py-1 font-bold bg-slate-50">Nurse</td>
              <td className="border border-slate-700 px-2 py-1"></td>
              <td className="border border-slate-700 px-2 py-1 font-bold bg-slate-50">Last menstrual period</td>
              <td className="border border-slate-700 px-2 py-1"></td>
            </tr>
            <tr>
              <td className="border border-slate-700 px-2 py-1 font-bold bg-slate-50">Height (cm)</td>
              <td className="border border-slate-700 px-2 py-1"></td>
              <td className="border border-slate-700 px-2 py-1 font-bold bg-slate-50">Weight (kg)</td>
              <td className="border border-slate-700 px-2 py-1"></td>
            </tr>
          </tbody>
        </table>

        <div className="font-black mb-1">Pre-procedure checklist (To be completed by radiographer or nurse)</div>
        <div className="flex justify-between font-bold text-[9.5px] mb-1">
          <span>Does the patient have:</span>
          <span className="pr-14">If yes, give details</span>
        </div>
        <table className="w-full border-collapse border border-slate-800 text-[9.6px]">
          <tbody>
            {[
              'Do you get chest pain?',
              'Do you get a constricting discomfort in the front of the chest, neck, shoulders, jaw or arm?',
              'Is the discomfort caused by physical exercise?',
              'Known to have — High blood pressure',
              'Known to have — Diabetes',
              'Known to have — High cholesterol',
              'Do you currently smoke or have stopped smoking in the last 3 years?',
              'Do you have history of heart attack?',
              'Do you have history of heart attack in immediate family (men < 55 yrs, women < 65 yrs)?',
              'Have you had previous bypass operation, angioplasty or stents inserted?',
              'Known allergic history / Any previous reaction to contrast media?',
            ].map(q => (
              <tr key={q}>
                <td className="border border-slate-700 px-2 py-2 w-[48%]">{q}</td>
                <td className="border border-slate-700 text-center w-10"><Checkbox label="No" /></td>
                <td className="border border-slate-700 text-center w-10"><Checkbox label="Yes" /></td>
                <td className="border border-slate-700 px-2 py-2"></td>
              </tr>
            ))}
          </tbody>
        </table>
        <FooterMeta formCode="Cardiac CT Safety Questionnaire" pageText="Page 1 of 3" />
      </div>
    </SheetWrapper>

    {/* Page 2 of 3 */}
    <SheetWrapper pageLabel="الورقة 1 (ضهر) — Page 2 of 3 · Contraindications & Consent" pageBreakAfter compact>
      <div dir="ltr" className="text-[9.5px]">
        <HospitalHeader />
        <table className="w-full border-collapse border border-slate-800 text-[9.2px]">
          <tbody>
            {[
              ['Do you have asthma / poorly controlled asthma or currently wheezy?', 'Do not give beta blockers'],
              ['If yes, do you use an inhaler / nebulizer?', ''],
              ['Have you taken Viagra (sildenafil) within the last 24 hours?', 'Do not give glyceryl trinitrate (GTN)'],
              ['Do you have a history of heart disease (heart failure, heart block, valve disease) or family history?', 'Do not give GTN if severe aortic stenosis. Do not give beta-blockers if HF or 2nd/3rd degree block.'],
              ['Are you taking verapamil?', 'Do not give beta-blockers'],
              ['Are you taking metformin?', ''],
              ['Do you have kidney problem, kidney failure or dialysis? Please specify', 'Check recent urea & electrolytes'],
              ['Do you have gout, liver disease, myeloma or peripheral vascular disease?', ''],
              ['Have you had previous operations, heart surgery, angioplasty or stents inserted?', ''],
              ['Do you have a pacemaker or implantable defibrillator?', ''],
              ['Do you consent to the use of your CT images for research, audit or teaching?', ''],
              ['For female patients (LMP): Could you be pregnant?', ''],
              ['Are you breast feeding?', ''],
              ['Do you have or have you had high blood pressure?', ''],
              ['Details of previous examination or other investigations', ''],
            ].map(([q, warn]) => (
              <tr key={q}>
                <td className="border border-slate-700 px-2 py-1.5 w-[47%]">{q}</td>
                <td className="border border-slate-700 text-center w-10"><Checkbox label="No" /></td>
                <td className="border border-slate-700 text-center w-10"><Checkbox label="Yes" /></td>
                <td className="border border-slate-700 px-2 py-1.5 text-[8.8px] font-bold text-rose-900">{warn}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-6 flex items-end justify-between text-[10px]">
          <div className="font-semibold text-slate-700">
            Department of Radiology &amp; Imaging,<br />Al Jedaani Hospital, Al Safa, Jeddah.
          </div>
          <div className="w-64 text-center border-t border-slate-900 pt-1 font-bold">
            Please sign here
          </div>
        </div>
        <FooterMeta formCode="Cardiac CT Safety Questionnaire" pageText="Page 2 of 3" />
      </div>
    </SheetWrapper>

    {/* Page 3 of 3 */}
    <SheetWrapper pageLabel="الورقة 2 (وش) — Page 3 of 3 · Cardiac CT Worksheet (Doctor / Radiographer)">
      <div dir="ltr" className="text-[10.2px] space-y-4">
        <HospitalHeader />
        <h2 className="text-[13.5px] font-black underline">
          Cardiac CT worksheet — to be completed by doctor / radiographer
        </h2>
        <table className="w-full border-collapse border border-slate-800 text-[10px]">
          <tbody>
            {[
              ['Moderate or severe asthma', 'Yes / No', 'Height (cm)'],
              ['COAD / COPD', 'Yes / No', 'Weight (kg)'],
              ['One steroid tablet use this year', 'Yes / No', 'Rest heart rate (bpm)'],
              ['Use of home nebuliser', 'Yes / No', 'Rest blood pressure (mmHg)'],
              ['', '', 'Sats % on room air'],
            ].map(([left, yn, right], i) => (
              <tr key={i}>
                <td className="border border-slate-700 px-2.5 py-2 font-semibold w-[26%]">{left}</td>
                <td className="border border-slate-700 px-2 py-2 text-center w-[12%]">{yn}</td>
                <td className="border border-slate-700 px-2 py-2 w-[14%]" />
                <td className="border border-slate-700 px-2.5 py-2 font-semibold w-[24%]">{right}</td>
                <td className="border border-slate-700 px-2 py-2 w-[24%]" />
              </tr>
            ))}
          </tbody>
        </table>

        <table className="w-full border-collapse border border-slate-800 text-[10px]">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-800 px-2.5 py-2 text-left w-[34%]">Drug prescribed and given</th>
              <th className="border border-slate-800 px-2.5 py-2 text-left w-[33%]">Doctor&apos;s signature &amp; time</th>
              <th className="border border-slate-800 px-2.5 py-2 text-left w-[33%]">Radiographer / Nurse (time &amp; sign)</th>
            </tr>
          </thead>
          <tbody>
            {[
              'GTN sublingual 2 puffs',
              'Metoprolol IV 5 mg boluses',
              'Additional drugs given',
            ].map(drug => (
              <tr key={drug}>
                <td className="border border-slate-700 px-2.5 py-4 font-bold">{drug}</td>
                <td className="border border-slate-700 px-2.5 py-4" />
                <td className="border border-slate-700 px-2.5 py-4" />
              </tr>
            ))}
          </tbody>
        </table>

        <div className="space-y-3 pt-2 font-bold text-[10.5px]">
          <div className="flex items-center gap-6">
            <span>Any adverse reactions:</span>
            <Checkbox label="Yes" />
            <Checkbox label="No" />
          </div>
          <LineField label="Heart rate during scan (range):" />
          <div className="flex flex-wrap items-center gap-4">
            <span>Scan performed:</span>
            <Checkbox label="Retrospective" />
            <Checkbox label="Prospective" />
            <Checkbox label="Prosp. to Retro" />
            <Checkbox label="Calcium Score only" />
          </div>
          <div className="flex flex-wrap items-center gap-12">
            <span className="inline-flex items-center gap-4">Any ectopics: <Checkbox label="Yes" /> <Checkbox label="No" /></span>
            <span className="inline-flex items-center gap-4">Breathing artefacts: <Checkbox label="Yes" /> <Checkbox label="No" /></span>
          </div>
        </div>

        <FooterMeta formCode="Cardiac CT Worksheet" pageText="Page 3 of 3" />
      </div>
    </SheetWrapper>
  </div>
);
