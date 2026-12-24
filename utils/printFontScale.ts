export const MIN_PRINT_SCALE = 85;
export const MAX_PRINT_SCALE = 140;
export const DEFAULT_PRINT_SCALE = 112;
export const PRINT_SCALE_STEP = 5;

export const PRINT_SCALE_PRESETS = [95, 100, 105, 110, 112, 115, 120, 125, 130];

const PX_TEXT_SIZES = [
  '7.5',
  '7.8',
  '8',
  '8.1',
  '8.2',
  '8.5',
  '8.6',
  '8.8',
  '9',
  '9.2',
  '9.3',
  '9.5',
  '9.6',
  '9.8',
  '9.9',
  '10',
  '10.2',
  '10.4',
  '10.5',
  '10.8',
  '11',
  '11.2',
  '11.5',
  '12',
  '12.5',
  '13',
  '13.5',
  '14',
  '14.5',
  '15',
  '15.5',
  '16',
  '18',
  '20',
  '22',
];

const TW_TEXT_SIZES: Array<[string, number]> = [
  ['text-xs', 12],
  ['text-sm', 14],
  ['text-base', 16],
  ['text-lg', 18],
  ['text-xl', 20],
  ['text-2xl', 24],
  ['text-3xl', 30],
];

const escapePxClass = (size: string) =>
  `.text-\\[${size.replace('.', '\\.')}px\\]`;

export const clampPrintScale = (val: number): number => {
  if (!Number.isFinite(val)) return DEFAULT_PRINT_SCALE;
  return Math.max(MIN_PRINT_SCALE, Math.min(MAX_PRINT_SCALE, Math.round(val)));
};

export const loadPrintScale = (storageKey: string, fallback = DEFAULT_PRINT_SCALE): number => {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return fallback;
    const parsed = Number(raw);
    return clampPrintScale(parsed);
  } catch {
    return fallback;
  }
};

export const savePrintScale = (storageKey: string, val: number): void => {
  try {
    localStorage.setItem(storageKey, String(clampPrintScale(val)));
  } catch {
    // ignore storage errors
  }
};

/**
 * Generates CSS that scales all Tailwind px & rem text classes cleanly inside `scopeSelector`
 * without altering container width or causing right-edge clipping in preview or print.
 */
export const buildScaledFontCss = (scopeSelector: string, scalePercent: number): string => {
  const s = clampPrintScale(scalePercent) / 100;
  const lines: string[] = [
    `${scopeSelector} { font-size: ${(12 * s).toFixed(2)}px !important; }`,
  ];

  for (const [cls, basePx] of TW_TEXT_SIZES) {
    lines.push(
      `${scopeSelector} .${cls} { font-size: ${(basePx * s).toFixed(2)}px !important; }`
    );
  }

  for (const sz of PX_TEXT_SIZES) {
    const scaled = (parseFloat(sz) * s).toFixed(2);
    lines.push(
      `${scopeSelector} ${escapePxClass(sz)} { font-size: ${scaled}px !important; }`
    );
  }

  // Keep hospital headers/letterheads completely fixed (unaffected by font scaling)
  lines.push(`${scopeSelector} .fixed-print-header { font-size: 10.5px !important; }`);
  for (const [cls, basePx] of TW_TEXT_SIZES) {
    lines.push(
      `${scopeSelector} .fixed-print-header .${cls} { font-size: ${basePx}px !important; }`
    );
  }
  for (const sz of PX_TEXT_SIZES) {
    lines.push(
      `${scopeSelector} .fixed-print-header ${escapePxClass(sz)} { font-size: ${sz}px !important; }`
    );
  }

  return lines.join('\n');
};
