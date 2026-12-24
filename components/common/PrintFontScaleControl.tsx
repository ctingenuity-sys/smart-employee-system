import React from 'react';
import {
  clampPrintScale,
  MAX_PRINT_SCALE,
  MIN_PRINT_SCALE,
  PRINT_SCALE_PRESETS,
  PRINT_SCALE_STEP,
} from '../../utils/printFontScale';

interface PrintFontScaleControlProps {
  value: number;
  onChange: (next: number) => void;
  isAr?: boolean;
  tone?: 'dark' | 'light';
}

export const PrintFontScaleControl: React.FC<PrintFontScaleControlProps> = ({
  value,
  onChange,
  isAr = true,
  tone = 'dark',
}) => {
  const isDark = tone === 'dark';

  const containerCls = isDark
    ? 'bg-white/10 border-white/20 text-white'
    : 'bg-slate-100 border-slate-300 text-slate-800';

  const btnCls = isDark
    ? 'hover:bg-white/20 text-white disabled:opacity-35'
    : 'hover:bg-slate-200 text-slate-800 disabled:opacity-35';

  const selectCls = isDark
    ? 'bg-slate-900/80 text-white border-white/20'
    : 'bg-white text-slate-900 border-slate-300';

  return (
    <div
      className={`inline-flex items-center gap-1 rounded-xl border px-1.5 py-1 text-[11px] font-bold shrink-0 ${containerCls}`}
      title={isAr ? 'اختر حجم خط الطباعة والمعاينة' : 'Choose preview & print font size'}
    >
      <span className="px-1 hidden sm:inline opacity-85 whitespace-nowrap">
        <i className="fas fa-text-height me-1 text-[10px]"></i>
        {isAr ? 'الخط:' : 'Font:'}
      </span>

      <button
        type="button"
        onClick={() => onChange(clampPrintScale(value - PRINT_SCALE_STEP))}
        disabled={value <= MIN_PRINT_SCALE}
        className={`w-6 h-6 rounded-lg inline-flex items-center justify-center font-black cursor-pointer transition-colors ${btnCls}`}
        title={isAr ? 'تصغير الخط' : 'Smaller font'}
      >
        A-
      </button>

      <select
        value={PRINT_SCALE_PRESETS.includes(value) ? value : value}
        onChange={(e) => onChange(clampPrintScale(Number(e.target.value)))}
        className={`px-1.5 py-0.5 rounded-lg border text-[11px] font-mono font-black outline-none cursor-pointer ${selectCls}`}
      >
        {!PRINT_SCALE_PRESETS.includes(value) && (
          <option value={value}>{value}%</option>
        )}
        {PRINT_SCALE_PRESETS.map((pct) => (
          <option key={pct} value={pct}>
            {pct}%
          </option>
        ))}
      </select>

      <button
        type="button"
        onClick={() => onChange(clampPrintScale(value + PRINT_SCALE_STEP))}
        disabled={value >= MAX_PRINT_SCALE}
        className={`w-6 h-6 rounded-lg inline-flex items-center justify-center font-black cursor-pointer transition-colors ${btnCls}`}
        title={isAr ? 'تكبير الخط' : 'Larger font'}
      >
        A+
      </button>
    </div>
  );
};
