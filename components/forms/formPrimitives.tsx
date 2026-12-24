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
    <div className="fixed-print-header border-b-[2px] border-black pb-2 mb-3">
      <div className="flex items-center justify-between gap-3">
        <div className="text-left leading-tight" dir="ltr">
          <div className="text-[13px] font-black tracking-tight text-black uppercase">
            AL-JEDAANI GROUP OF HOSPITALS
          </div>
          <div className="text-[10px] font-bold text-black">
            Al-Safa Hospital — Jeddah
          </div>
          <div className="text-[9.5px] text-neutral-800">P.O. Box 7500 Jeddah 21462, K.S.A.</div>
        </div>
        <div className="shrink-0 flex items-center justify-center">
          <HospitalLogo
            className={variant === 'old' ? 'h-16 w-16 object-contain' : 'h-14 w-14 object-contain'}
          />
        </div>
        <div className="text-right leading-tight" dir="rtl">
          <div className="text-[13.5px] font-black text-black">مجموعة مستشفيات الجدعاني</div>
          <div className="text-[10px] font-bold text-black">مستشفى الجدعاني — حي الصفا</div>
          <div className="text-[9.5px] text-neutral-800">ص.ب ٧٥٠٠ جدة ٢١٤٦٢</div>
        </div>
      </div>
      {(subtitleEn || subtitleAr) && (
        <div className="mt-1.5 pt-1 border-t border-black flex items-center justify-between gap-2 text-[10px] font-bold text-black uppercase tracking-wide bg-[#f2f2f2] px-2 py-0.5 print:bg-[#f2f2f2]">
          <span dir="ltr">{subtitleEn || ''}</span>
          <span dir="rtl" className="normal-case tracking-normal">
            {subtitleAr || ''}
          </span>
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
    className={`rf-print-sheet bg-white rounded-none shadow-[0_6px_28px_rgba(0,0,0,0.22)] border border-neutral-400 print:shadow-none print:border-0 overflow-hidden print:overflow-visible mx-auto flex flex-col print:block ${
      landscape
        ? 'w-[297mm] max-w-full min-h-[210mm] print:w-full print:max-w-none print:min-h-0'
        : 'w-[210mm] max-w-full min-h-[297mm] print:w-full print:max-w-none print:min-h-0'
    } ${pageBreakAfter ? 'rf-page-break' : ''} ${landscape ? 'rf-landscape-sheet' : ''}`}
  >
    <div className="no-print px-3.5 py-1.5 bg-neutral-900 text-white text-[10.5px] font-bold flex items-center justify-between border-b border-black shrink-0">
      <span className="truncate">{pageLabel}</span>
      <span className="font-mono text-[9.5px] px-2 py-0.5 bg-white/15 border border-white/25 text-white shrink-0">
        {landscape ? 'A4 Landscape · 297×210 mm' : 'A4 Portrait · 210×297 mm'}
      </span>
    </div>
    <div
      className={`rf-sheet-body flex-1 flex flex-col print:block ${
        compact ? 'p-[7mm_8mm]' : 'p-[10mm_11mm]'
      } text-black bg-white leading-snug text-[11px]`}
    >
      {children}
    </div>
  </div>
);

export const Checkbox: React.FC<{ label?: string; className?: string }> = ({
  label,
  className = '',
}) => (
  <span className={`inline-flex items-center gap-1.5 ${className}`}>
    <span className="inline-block w-3.5 h-3.5 border-[1.25px] border-black rounded-none shrink-0 bg-white" />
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
    <span className="font-bold whitespace-nowrap text-black">{label}</span>
    <span className="flex-1 border-b border-dotted border-black min-h-[14px] px-1 font-semibold text-black">
      {value || ''}
    </span>
  </div>
);

export const FooterMeta: React.FC<{ formCode: string; pageText: string }> = ({
  formCode,
  pageText,
}) => (
  <div
    className="rf-sheet-footer mt-auto pt-1.5 border-t border-black flex items-center justify-between text-[9px] font-bold text-black"
    dir="ltr"
  >
    <span>Al-Jedaani Group of Hospitals — Al-Safa · Radiology &amp; Imaging Dept.</span>
    <span className="font-mono">{formCode}</span>
    <span>{pageText}</span>
  </div>
);
