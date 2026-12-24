import React from 'react';
import { FormTemplateId } from '../../utils/radiologyFormsCatalog';
import { DEFAULT_QUICK_FILL, QuickFillFields } from './formPrimitives';
import {
  CardiacCtQuestionnaireForm,
  GeneralRequestForm,
  HistopathologyRequestForm,
  MriBmdRequestForm,
  MriSafetyScreeningForm,
  PregnancyConsentForm,
  RadiologyConsentForm,
} from './RequestAndSafetyForms';
import {
  ContrastInfoForm,
  CtcaPatientLeafletForm,
  CtcaPrepForm,
  CtInfoLeafletForm,
  GiPrepForm,
  IvpPrepForm,
  MammographyLeafletForm,
  ObUsPrepForm,
  UsAbdomenPelvisPrepForm,
} from './PrepAndInfoForms';
import {
  ChecklistOutsideOrForm,
  CrashCartPackForm,
  HsgSedationPacketForm,
  InterventionalEvaluationForm,
  InvasiveNotesDuplexForm,
} from './ProcedureAndQcForms';

export type { QuickFillFields };
export { DEFAULT_QUICK_FILL };

interface RecreatedHospitalFormsProps {
  templateId: FormTemplateId;
  quickFill?: QuickFillFields;
}

/**
 * Dispatcher for all 21 recreated crisp A4 printable Al-Jedaani Hospital radiology forms.
 * Zero dependency on uploaded PDF scans at runtime.
 */
const RecreatedHospitalForms: React.FC<RecreatedHospitalFormsProps> = ({
  templateId,
  quickFill = DEFAULT_QUICK_FILL,
}) => {
  switch (templateId) {
    // Request Forms & Codes
    case 'req_general':
      return <GeneralRequestForm qf={quickFill} />;
    case 'req_mri_bmd':
      return <MriBmdRequestForm qf={quickFill} />;
    case 'req_histopathology':
      return <HistopathologyRequestForm qf={quickFill} />;

    // Safety & Consents
    case 'safety_mri_screening':
      return <MriSafetyScreeningForm qf={quickFill} />;
    case 'consent_radiology':
      return <RadiologyConsentForm qf={quickFill} />;
    case 'consent_pregnancy':
      return <PregnancyConsentForm qf={quickFill} />;
    case 'safety_cardiac_ct':
      return <CardiacCtQuestionnaireForm qf={quickFill} />;

    // Appointment & Prep
    case 'prep_gi':
      return <GiPrepForm qf={quickFill} />;
    case 'prep_us_abd_pelvis':
      return <UsAbdomenPelvisPrepForm qf={quickFill} />;
    case 'prep_ob_us':
      return <ObUsPrepForm qf={quickFill} />;
    case 'prep_ivp':
      return <IvpPrepForm qf={quickFill} />;
    case 'prep_ctca':
      return <CtcaPrepForm qf={quickFill} />;

    // Patient Info Leaflets
    case 'info_contrast':
      return <ContrastInfoForm qf={quickFill} />;
    case 'info_ctca_leaflet':
      return <CtcaPatientLeafletForm />;
    case 'info_ct':
      return <CtInfoLeafletForm />;
    case 'info_mammo':
      return <MammographyLeafletForm />;

    // Procedures & Sedation
    case 'proc_hsg_sedation':
      return <HsgSedationPacketForm qf={quickFill} />;
    case 'proc_invasive_duplex':
      return <InvasiveNotesDuplexForm qf={quickFill} />;

    // Checklists & Emergency QC
    case 'proc_checklist_outside_or':
      return <ChecklistOutsideOrForm qf={quickFill} />;
    case 'proc_interventional_eval':
      return <InterventionalEvaluationForm qf={quickFill} />;
    case 'crash_cart':
      return <CrashCartPackForm />;

    default:
      return null;
  }
};

export default RecreatedHospitalForms;
