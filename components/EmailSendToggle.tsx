import React, { useEffect, useState } from 'react';
import { checkEmailStatus } from '../utils/emailService';

interface EmailSendToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  labelAr?: string;
  labelEn?: string;
  isAr?: boolean;
  compact?: boolean;
  disabled?: boolean;
  className?: string;
}

const EmailSendToggle: React.FC<EmailSendToggleProps> = ({
  checked,
  onChange,
  labelAr = 'إرسال بالإيميل أيضاً',
  labelEn = 'Also send by email',
  isAr = true,
  compact = false,
  disabled = false,
  className = '',
}) => {
  const [configured, setConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    checkEmailStatus().then(st => {
      if (active) setConfigured(st.configured);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <label
      className={`inline-flex items-center gap-2 rounded-xl border transition-all select-none ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
      } ${
        checked
          ? 'bg-sky-50 border-sky-300 text-sky-900'
          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
      } ${compact ? 'px-2.5 py-1.5 text-[11px] font-bold' : 'px-3 py-2 text-xs font-bold'} ${className}`}
      title={
        configured === false
          ? isAr
            ? 'يتطلب إضافة SMTP_USER و SMTP_PASS في أسرار الخادم ليتم الإرسال الفعلي'
            : 'Requires SMTP_USER & SMTP_PASS in server secrets to deliver emails'
          : isAr
          ? 'اختياري: أرسل نسخة عبر البريد الإلكتروني عند تنفيذ هذا الإجراء'
          : 'Optional: send a copy via email when submitting'
      }
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={e => onChange(e.target.checked)}
        className="w-3.5 h-3.5 rounded text-sky-600 focus:ring-sky-500 cursor-pointer"
      />
      <i className={`fas fa-envelope text-[11px] ${checked ? 'text-sky-600' : 'text-slate-400'}`}></i>
      <span className="whitespace-nowrap">{isAr ? labelAr : labelEn}</span>
      {configured === false && (
        <span
          className="w-2 h-2 rounded-full bg-amber-400 shrink-0"
          title={isAr ? 'بانتظار إعداد Gmail' : 'SMTP pending setup'}
        ></span>
      )}
    </label>
  );
};

export default EmailSendToggle;
