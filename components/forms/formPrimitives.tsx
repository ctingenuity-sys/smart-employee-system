import React, { createContext, useContext } from 'react';

export type FormLogoVariant = 'new' | 'old';

export const FormLogoContext = createContext<FormLogoVariant>('new');

export const HospitalLogo: React.FC<{ className?: string }> = ({ className = 'h-12 w-12 object-contain' }) => {
  const variant = useContext(FormLogoContext);
  const src = variant === 'old' ? '/old-logo.png' : '/logo.png';
  return (
    <img
      src={src}
      alt="Al-Jedaani Hospital Logo"
      className={className}
      onError={e => {
        const img = e.currentTarget;
        if (!img.dataset.fallback) {
          img.dataset.fallback = '1';
          img.src = '/logo.png';
        }
      }}
    />
  );
};

export interface QuickFillFields {
  patientName: string;
  mrn: string;
  ageSex: string;
  date: string;
  time: string;
}

export const DEFAULT_QUICK_FILL: QuickFillFields = {
  patientName: '',
  mrn: '',
  ageSex: '',
  date: '',
  time: '',
};

export const HospitalHeader: React.FC<{ subtitleEn?: string; subtitleAr?: string }> = ({
  subtitleEn,
  subtitleAr,
}) => {
  const variant = useContext(FormLogoContext);
  return (
    <div className="border-b-2 border-slate-900 pb-2 mb-2.5">
      <div className="flex items-center justify-between gap-3">
        <div className="text-left leading-tight" dir="ltr">
          <div className="text-[12px] font-black tracking-tight text-slate-900">
            AL-JEDAANI GROUP OF HOSPITALS
          </div>
          <div className="text-[9.5px] font-semibold text-slate-700">
            Kingdom of Saudi Arabia — Al-Safa District
          </div>
          <div className="text-[9px] text-slate-600">P.O. Box 7500 Jeddah 21462</div>
        </div>
        <div className="shrink-0 flex items-center justify-center">
          <HospitalLogo
            className={variant === 'old' ? 'h-14 w-14 object-contain' : 'h-12 w-12 object-contain'}
          />
        </div>
        <div className="text-right leading-tight" dir="rtl">
          <div className="text-[12.5px] font-black text-slate-900">مجموعة مستشفيات الجدعاني</div>
          <div className="text-[9.5px] font-semibold text-slate-700">المملكة العربية السعودية — حي الصفا</div>
          <div className="text-[9px] text-slate-600">ص.ب ٧٥٠٠ جدة ٢١٤٦٢</div>
        </div>
      </div>
      {(subtitleEn || subtitleAr) && (
        <div className="mt-1.5 pt-1 border-t border-slate-300 flex items-center justify-between gap-2 text-[9.5px] font-bold text-slate-800">
          <span dir="ltr">{subtitleEn || ''}</span>
          <span dir="rtl">{subtitleAr || ''}</span>
        </div>
      )}
    </div>
  );
};

export const SheetWrapper: React.FC<{
  children: React.ReactNode;
  pageLabel: string;
  pageBreakAfter?: boolean;
  landscape?: boolean;
  compact?: boolean;
}> = ({ children, pageLabel, pageBreakAfter = false, landscape = false, compact = false }) => (
  <div
    className={`rf-print-sheet bg-white rounded-xl shadow-md border border-slate-200 overflow-hidden print:overflow-visible mx-auto ${
      landscape ? 'max-w-[1060px]' : 'max-w-[794px]'
    } ${pageBreakAfter ? 'rf-page-break' : ''} ${landscape ? 'rf-landscape-sheet' : ''}`}
  >
    <div className="no-print px-3.5 py-1.5 bg-slate-900 text-white text-[10.5px] font-bold flex items-center justify-between">
      <span className="truncate">{pageLabel}</span>
      <span className="font-mono text-[9.5px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 shrink-0">
        {landscape ? 'A4 Landscape' : 'A4 Portrait'}
      </span>
    </div>
    <div className={`${compact ? 'p-4' : 'p-5'} text-slate-900 bg-white leading-snug text-[10.5px]`}>
      {children}
    </div>
  </div>
);

export const Checkbox: React.FC<{ label?: string; className?: string }> = ({
  label,
  className = '',
}) => (
  <span className={`inline-flex items-center gap-1.5 ${className}`}>
    <span className="inline-block w-3 h-3 border border-slate-800 rounded-[2px] shrink-0 bg-white" />
    {label && <span>{label}</span>}
  </span>
);

export const LineField: React.FC<{
  label: string;
  value?: string;
  dir?: 'ltr' | 'rtl';
  className?: string;
}> = ({ label, value, dir = 'ltr', className = '' }) => (
  <div className={`flex items-baseline gap-1.5 ${className}`} dir={dir}>
    <span className="font-bold whitespace-nowrap text-slate-800">{label}</span>
    <span className="flex-1 border-b border-dotted border-slate-600 min-h-[13px] px-1 font-semibold text-slate-900">
      {value || ''}
    </span>
  </div>
);

export const FooterMeta: React.FC<{ formCode: string; pageText: string }> = ({
  formCode,
  pageText,
}) => (
  <div
    className="mt-3 pt-1 border-t border-slate-300 flex items-center justify-between text-[8.5px] font-semibold text-slate-500"
    dir="ltr"
  >
    <span>Al-Jedaani Group of Hospitals — Al-Safa · Radiology &amp; Imaging Dept.</span>
    <span className="font-mono">{formCode}</span>
    <span>{pageText}</span>
  </div>
);
