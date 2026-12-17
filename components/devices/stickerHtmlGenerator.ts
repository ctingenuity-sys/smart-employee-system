import QRCode from 'qrcode';
import { DeviceItem, getDaysRemaining } from './deviceTypes';

export type StickerTheme = 'zebra_bw' | 'color';

export type StickerA4PresetId =
  | '3_per_page'
  | '2_per_page'
  | '4_per_page'
  | '6_per_page'
  | '8_per_page'
  | '12_per_page'
  | 'custom';

export interface StickerA4Preset {
  id: Exclude<StickerA4PresetId, 'custom'>;
  perPage: number;
  cols: number;
  rows: number;
  widthMm: number;
  heightMm: number;
  gapMm: number;
  labelAr: string;
  labelEn: string;
  subAr: string;
  subEn: string;
}

export const A4_STICKER_PRESETS: StickerA4Preset[] = [
  {
    id: '3_per_page',
    perPage: 3,
    cols: 1,
    rows: 3,
    widthMm: 185,
    heightMm: 86,
    gapMm: 3,
    labelAr: '3 استيكرات / A4',
    labelEn: '3 per A4',
    subAr: '1×3 عريض (18.5×8.6 سم)',
    subEn: '1×3 Wide (185×86mm)',
  },
  {
    id: '2_per_page',
    perPage: 2,
    cols: 1,
    rows: 2,
    widthMm: 185,
    heightMm: 132,
    gapMm: 4,
    labelAr: '2 استيكر / A4',
    labelEn: '2 per A4',
    subAr: '1×2 كبير جداً (18.5×13.2 سم)',
    subEn: '1×2 XL (185×132mm)',
  },
  {
    id: '4_per_page',
    perPage: 4,
    cols: 2,
    rows: 2,
    widthMm: 92,
    heightMm: 132,
    gapMm: 4,
    labelAr: '4 استيكرات / A4',
    labelEn: '4 per A4',
    subAr: '2×2 كبير (9.2×13.2 سم)',
    subEn: '2×2 Large (92×132mm)',
  },
  {
    id: '6_per_page',
    perPage: 6,
    cols: 2,
    rows: 3,
    widthMm: 92,
    heightMm: 86,
    gapMm: 3,
    labelAr: '6 استيكرات / A4',
    labelEn: '6 per A4',
    subAr: '2×3 قياسي (9.2×8.6 سم)',
    subEn: '2×3 Standard (92×86mm)',
  },
  {
    id: '8_per_page',
    perPage: 8,
    cols: 2,
    rows: 4,
    widthMm: 92,
    heightMm: 64,
    gapMm: 3,
    labelAr: '8 استيكرات / A4',
    labelEn: '8 per A4',
    subAr: '2×4 متوسط (9.2×6.4 سم)',
    subEn: '2×4 Medium (92×64mm)',
  },
  {
    id: '12_per_page',
    perPage: 12,
    cols: 3,
    rows: 4,
    widthMm: 60,
    heightMm: 64,
    gapMm: 3,
    labelAr: '12 استيكر / A4',
    labelEn: '12 per A4',
    subAr: '3×4 صغير (6×6.4 سم)',
    subEn: '3×4 Compact (60×64mm)',
  },
];

export interface A4GridGeometry {
  presetId: StickerA4PresetId;
  widthMm: number;
  heightMm: number;
  cols: number;
  rows: number;
  perPage: number;
  gapMm: number;
}

export function computeA4GridGeometry(
  presetId: StickerA4PresetId,
  customWidthMm: number,
  customHeightMm: number,
  showCutGuides: boolean
): A4GridGeometry {
  if (presetId !== 'custom') {
    const found = A4_STICKER_PRESETS.find((p) => p.id === presetId);
    if (found) {
      return {
        presetId: found.id,
        widthMm: found.widthMm,
        heightMm: found.heightMm,
        cols: found.cols,
        rows: found.rows,
        perPage: found.perPage,
        gapMm: found.gapMm,
      };
    }
  }

  const safeW = Math.max(25, Math.min(195, Number(customWidthMm) || 70));
  const safeH = Math.max(20, Math.min(280, Number(customHeightMm) || 50));
  const cutPad = showCutGuides ? 3 : 0; // 1.5mm on each side
  const gapMm = 3;
  const cols = Math.max(1, Math.floor((194 + gapMm) / (safeW + cutPad + gapMm)));
  const rows = Math.max(1, Math.floor((281 + gapMm) / (safeH + cutPad + gapMm)));

  return {
    presetId: 'custom',
    widthMm: safeW,
    heightMm: safeH,
    cols,
    rows,
    perPage: Math.max(1, cols * rows),
    gapMm,
  };
}

export function computeDeviceAge(installDate: string | undefined, isAr: boolean): string {
  if (!installDate) return isAr ? 'غير مسجل' : 'Not recorded';
  const inst = new Date(installDate);
  if (isNaN(inst.getTime())) return isAr ? 'غير مسجل' : 'Not recorded';
  const today = new Date();
  const diffMonths = (today.getFullYear() - inst.getFullYear()) * 12 + (today.getMonth() - inst.getMonth());
  if (diffMonths <= 0) return isAr ? 'حديث التركيب' : 'Newly Installed';
  const years = Math.floor(diffMonths / 12);
  const months = diffMonths % 12;

  if (years > 0) {
    if (months > 0) {
      return isAr ? `${years} سنة و ${months} شهر` : `${years}y ${months}m`;
    }
    return isAr ? `${years} سنوات` : `${years} years`;
  }
  return isAr ? `${months} أشهر` : `${months} months`;
}

export function resolveReportQrPayload(
  rawUrl: string | undefined | null,
  type: 'PPM' | 'QA',
  dev: DeviceItem,
  room: string
): string {
  const origin = typeof window !== 'undefined' && window.location.origin ? window.location.origin : '';
  const publicReportUrl =
    origin && dev.id
      ? `${origin}/#/public/report/${encodeURIComponent(dev.id)}/${type.toLowerCase()}`
      : '';

  if (publicReportUrl) {
    return publicReportUrl;
  }

  if (rawUrl && typeof rawUrl === 'string') {
    const trimmed = rawUrl.trim();
    if ((trimmed.startsWith('http://') || trimmed.startsWith('https://')) && trimmed.length < 1200) {
      return trimmed;
    }
  }

  const dueDate = type === 'PPM' ? dev.maintDate || 'N/A' : dev.qualDate || 'N/A';
  return `[${type} INSPECTION]\nName: ${dev.name}\nSN: ${dev.serial || 'N/A'}\nRoom: ${room || 'N/A'}\nDue: ${dueDate}`;
}

export async function generateDeviceQrPair(
  device: DeviceItem,
  roomOverride?: string
): Promise<{ ppmQrUrl: string; qcQrUrl: string }> {
  const room = roomOverride !== undefined ? roomOverride : device.roomNumber || device.room || '';
  const ppmContent = resolveReportQrPayload(device.maintUrl, 'PPM', device, room);
  const qcContent = resolveReportQrPayload(device.qualUrl, 'QA', device, room);

  let ppmQrUrl = '';
  try {
    ppmQrUrl = await QRCode.toDataURL(ppmContent, {
      width: 280,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#ffffff' },
    });
  } catch {
    ppmQrUrl = await QRCode.toDataURL(`PPM:${device.name || 'ASSET'}\nSN:${device.serial || 'N/A'}`, {
      width: 280,
      margin: 2,
      errorCorrectionLevel: 'L',
      color: { dark: '#000000', light: '#ffffff' },
    });
  }

  let qcQrUrl = '';
  try {
    qcQrUrl = await QRCode.toDataURL(qcContent, {
      width: 280,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#ffffff' },
    });
  } catch {
    qcQrUrl = await QRCode.toDataURL(`QA:${device.name || 'ASSET'}\nSN:${device.serial || 'N/A'}`, {
      width: 280,
      margin: 2,
      errorCorrectionLevel: 'L',
      color: { dark: '#000000', light: '#ffffff' },
    });
  }

  return { ppmQrUrl, qcQrUrl };
}

function escapeHtml(value: string | undefined | null): string {
  if (!value) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface StickerRenderEntry {
  device: DeviceItem;
  ppmQrUrl: string;
  qcQrUrl: string;
  roomOverride?: string;
  installDateOverride?: string;
}

export function generateStickerCardHtml(
  entry: StickerRenderEntry,
  stickerTheme: StickerTheme,
  isAr: boolean
): string {
  const { device, ppmQrUrl, qcQrUrl, roomOverride, installDateOverride } = entry;
  const roomNumber = roomOverride !== undefined ? roomOverride : device.roomNumber || device.room || '';
  const installDate = installDateOverride !== undefined ? installDateOverride : device.installDate || '';
  const deviceAge = computeDeviceAge(installDate, isAr);

  const ppmRemaining = getDaysRemaining(device.maintDate);
  const qcRemaining = getDaysRemaining(device.qualDate);
  const isPpmOverdue = ppmRemaining !== null && ppmRemaining <= 0;
  const isQcOverdue = qcRemaining !== null && qcRemaining <= 0;
  const isZebra = stickerTheme === 'zebra_bw';

  const safeName = escapeHtml(device.name);
  const safeSerial = escapeHtml(device.serial || 'N/A');
  const safeCat = escapeHtml(device.category || 'ASSET');
  const safeRoom = escapeHtml(roomNumber ? roomNumber : isAr ? 'غير محدد' : 'N/A');
  const safeInstall = escapeHtml(installDate || '—');
  const safeMaintDate = escapeHtml(device.maintDate || (isAr ? 'غير مسجل' : 'Not set'));
  const safeQualDate = escapeHtml(
    device.enableQA ? device.qualDate || (isAr ? 'غير مسجل' : 'Not set') : isAr ? 'غير مفعل' : 'Disabled'
  );

  return `
    <div class="sticker-card ${isZebra ? 'sticker-zebra-bw' : 'sticker-color-mode'}" dir="${isAr ? 'rtl' : 'ltr'}">
      <div class="sticker-header">
        <div class="header-logo-title">
          <img src="/old-logo.png" onerror="this.src='/logo.png'" alt="Hospital Logo" class="hosp-logo ${isZebra ? 'mono-logo' : ''}" />
          <div class="hosp-titles">
            <div class="hosp-main">${isAr ? 'مستشفى الجدعاني - حي الصفا - بطاقة تعريف الجهاز' : 'AL JEDAANI HOSPITAL - AL SAFA - DEVICE TAG'}</div>
            <div class="hosp-sub">${isAr ? 'قسم الأشعة والتصوير الطبي' : 'Radiology & Medical Imaging'}</div>
          </div>
        </div>
        <div class="${isZebra ? 'badge-tag-mono' : 'badge-tag'}">${safeCat}</div>
      </div>

      <div class="device-info-section">
        <div class="device-row-primary">
          <div class="device-name-text" title="${safeName}">${safeName}</div>
          <div class="device-sn-badge">SN: ${safeSerial}</div>
        </div>

        <div class="meta-row">
          <div class="meta-item room-box">
            <span class="meta-lbl">${isAr ? 'رقم الغرفة' : 'Room #'}</span>
            <span class="meta-val room-val">${safeRoom}</span>
          </div>
          <div class="meta-item">
            <span class="meta-lbl">${isAr ? 'تاريخ التركيب' : 'Install Date'}</span>
            <span class="meta-val">${safeInstall}</span>
          </div>
          <div class="meta-item">
            <span class="meta-lbl">${isAr ? 'عمر الجهاز' : 'Device Age'}</span>
            <span class="meta-val age-val">${escapeHtml(deviceAge)}</span>
          </div>
        </div>
      </div>

      <div class="inspection-grid">
        <div class="inspect-box ppm-box">
          <div class="inspect-header ppm-header">
            <span class="inspect-title">${isAr ? 'الصيانة PPM' : 'PPM Maint.'}</span>
            <span class="inspect-badge ${isPpmOverdue ? 'badge-overdue' : 'badge-ok'}">
              ${device.maintDate ? (isPpmOverdue ? (isAr ? 'منتهي' : 'Due') : (isAr ? 'سارٍ' : 'Valid')) : isAr ? '—' : 'N/A'}
            </span>
          </div>
          <div class="date-highlight-box ${isPpmOverdue && !isZebra ? 'date-box-danger' : ''}">
            <span class="detail-label">${isAr ? 'انتهاء الصلاحية' : 'EXPIRY DATE'}</span>
            <span class="detail-date ${isPpmOverdue && !isZebra ? 'text-danger' : ''}">${safeMaintDate}</span>
          </div>
          <div class="inspect-body">
            <div class="inspect-details">
              <span class="scan-tip">${isAr ? 'امسح الباركود لعرض تقرير PPM' : 'Scan QR for PPM Report'}</span>
            </div>
            <div class="qr-wrapper">
              <img src="${ppmQrUrl}" alt="PPM QR" class="qr-img" />
            </div>
          </div>
        </div>

        <div class="inspect-box qc-box">
          <div class="inspect-header qc-header">
            <span class="inspect-title">${isAr ? 'ضمان الجودة QA' : 'Quality QA'}</span>
            <span class="inspect-badge ${isQcOverdue ? 'badge-overdue' : 'badge-ok'}">
              ${device.enableQA ? (device.qualDate ? (isQcOverdue ? (isAr ? 'منتهي' : 'Due') : (isAr ? 'سارٍ' : 'Valid')) : isAr ? '—' : 'N/A') : isAr ? 'معفى' : 'Exempt'}
            </span>
          </div>
          <div class="date-highlight-box ${isQcOverdue && !isZebra ? 'date-box-danger' : ''}">
            <span class="detail-label">${isAr ? 'انتهاء الصلاحية' : 'EXPIRY DATE'}</span>
            <span class="detail-date ${isQcOverdue && !isZebra ? 'text-danger' : ''}">${safeQualDate}</span>
          </div>
          <div class="inspect-body">
            <div class="inspect-details">
              <span class="scan-tip">${isAr ? 'امسح الباركود لعرض تقرير QA' : 'Scan QR for QA Report'}</span>
            </div>
            <div class="qr-wrapper">
              <img src="${qcQrUrl}" alt="QA QR" class="qr-img" />
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

export interface BuildPrintHtmlParams {
  mode: 'thermal' | 'a4';
  title: string;
  entries: StickerRenderEntry[];
  stickerTheme: StickerTheme;
  isAr: boolean;
  a4Geometry: A4GridGeometry;
  showCutGuides: boolean;
}

export function buildFullStickerPrintHtml(params: BuildPrintHtmlParams): string {
  const { mode, title, entries, stickerTheme, isAr, a4Geometry, showCutGuides } = params;

  const safeW = a4Geometry.widthMm;
  const safeH = a4Geometry.heightMm;
  const a4Cols = a4Geometry.cols;
  const a4Scale = Math.min(safeW / 67, safeH / 47);
  const innerW = (safeW / a4Scale).toFixed(3);
  const innerH = (safeH / a4Scale).toFixed(3);
  const tallRatio = mode === 'a4' ? Math.max(1, Number(innerH) / 47) : 1;
  const dateScale = Math.min(1.55, tallRatio);
  const qrSizeZebra = (12.5 * Math.min(1.45, tallRatio)).toFixed(2);
  const qrSizeColor = (12.5 * Math.min(1.45, tallRatio)).toFixed(2);
  const dateFontZebra = (10.8 * dateScale).toFixed(2);
  const dateFontColor = (10.5 * dateScale).toFixed(2);
  const metaValFontZebra = (8.0 * Math.min(1.25, tallRatio)).toFixed(2);
  const metaValFontColor = (7.4 * Math.min(1.25, tallRatio)).toFixed(2);

  let contentHtml = '';
  if (mode === 'thermal') {
    const firstCard = entries[0] ? generateStickerCardHtml(entries[0], stickerTheme, isAr) : '';
    contentHtml = `<div class="print-single-wrapper">${firstCard}</div>`;
  } else {
    const perPage = Math.max(1, a4Geometry.perPage);
    const pages: StickerRenderEntry[][] = [];
    for (let i = 0; i < entries.length; i += perPage) {
      pages.push(entries.slice(i, i + perPage));
    }

    contentHtml = pages
      .map((pageEntries) => {
        const slotsHtml = pageEntries
          .map((entry) => {
            const cardHtml = generateStickerCardHtml(entry, stickerTheme, isAr);
            return `
              <div class="a4-cut-cell ${showCutGuides ? 'with-cut-guide' : ''}">
                <div class="a4-sticker-slot">
                  ${cardHtml}
                </div>
              </div>
            `;
          })
          .join('');
        return `<div class="a4-page-sheet">${slotsHtml}</div>`;
      })
      .join('');
  }

  const cutPadMm = showCutGuides ? 1.5 : 0;
  const cellW = (safeW + cutPadMm * 2).toFixed(2);
  const cellH = (safeH + cutPadMm * 2).toFixed(2);

  return `
    <!DOCTYPE html>
    <html lang="${isAr ? 'ar' : 'en'}" dir="${isAr ? 'rtl' : 'ltr'}">
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(title)}</title>
        <style>
          @charset "utf-8";
          *, *::before, *::after {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
          }

          @page {
            ${mode === 'thermal' ? 'size: 70mm 50mm;' : 'size: A4 portrait;'}
            margin: 0;
          }

          html, body {
            width: 100%;
            margin: 0;
            padding: 0;
            background: #ffffff;
            color: #000000;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Cairo", "Tajawal", "Arial", sans-serif;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            text-rendering: geometricPrecision;
          }

          ${mode === 'thermal' ? `
          .print-single-wrapper {
            width: 70mm;
            height: 50mm;
            max-width: 70mm;
            max-height: 50mm;
            overflow: hidden;
            margin: 0;
            padding: 1.5mm;
            page-break-inside: avoid;
            page-break-after: avoid;
          }
          ` : `
          .a4-page-sheet {
            width: 210mm;
            height: 296mm;
            padding: 8mm;
            display: grid;
            grid-template-columns: repeat(${a4Cols}, ${cellW}mm);
            gap: ${a4Geometry.gapMm}mm;
            justify-content: center;
            align-content: start;
            page-break-inside: avoid;
            break-after: page;
            page-break-after: always;
            overflow: hidden;
          }
          .a4-page-sheet:last-child {
            break-after: auto;
            page-break-after: auto;
          }
          .a4-cut-cell {
            width: ${cellW}mm;
            height: ${cellH}mm;
            padding: ${cutPadMm}mm;
            display: flex;
            align-items: center;
            justify-content: center;
            position: relative;
            page-break-inside: avoid;
          }
          .a4-cut-cell.with-cut-guide {
            border: 0.7pt dashed #64748b;
            border-radius: 1.5mm;
          }
          .a4-sticker-slot {
            width: ${safeW}mm;
            height: ${safeH}mm;
            overflow: hidden;
            position: relative;
            page-break-inside: avoid;
          }
          .a4-sticker-slot .sticker-card {
            position: absolute;
            top: 0;
            left: 0;
            width: ${innerW}mm;
            height: ${innerH}mm;
            max-width: none;
            max-height: none;
            transform: scale(${a4Scale});
            transform-origin: top left;
          }
          `}

          /* Exact 70mm x 50mm Sticker Container */
          .sticker-card {
            width: 67mm;
            height: 47mm;
            max-width: 67mm;
            max-height: 47mm;
            overflow: hidden;
            border-radius: 3mm;
            padding: 1.1mm 1.6mm;
            background: #ffffff;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            font-size: 7pt;
            line-height: 1.12;
          }

          /* --- ZEBRA / THERMAL B&W HIGH-CONTRAST MONOCHROME RULES --- */
          .sticker-zebra-bw {
            border: 1.8px solid #000000 !important;
            background: #ffffff !important;
            color: #000000 !important;
            -webkit-font-smoothing: antialiased;
            text-rendering: geometricPrecision;
          }

          .sticker-zebra-bw * {
            color: #000000;
            border-color: #000000;
            box-shadow: none !important;
            text-shadow: none !important;
          }

          .sticker-zebra-bw .sticker-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            border-bottom: 1.2px solid #000000 !important;
            padding-bottom: 0.5mm;
            margin-bottom: 0.4mm;
          }

          .sticker-zebra-bw .mono-logo {
            filter: grayscale(100%) contrast(300%) brightness(85%) !important;
          }

          .sticker-zebra-bw .hosp-main {
            font-size: 5.5pt !important;
            font-weight: 900 !important;
            color: #000000 !important;
            text-transform: uppercase;
            letter-spacing: -0.1px;
          }

          .sticker-zebra-bw .hosp-sub {
            font-size: 5.2pt !important;
            font-weight: 800 !important;
            color: #000000 !important;
          }

          .sticker-zebra-bw .badge-tag-mono {
            font-size: 6pt !important;
            font-weight: 900 !important;
            background: #000000 !important;
            color: #ffffff !important;
            border: 1px solid #000000 !important;
            padding: 0.4mm 1.6mm !important;
            border-radius: 0.8mm !important;
            text-transform: uppercase;
          }

          .sticker-zebra-bw .device-name-text {
            font-size: 8.8pt !important;
            font-weight: 900 !important;
            color: #000000 !important;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            flex: 1;
          }

          .sticker-zebra-bw .device-sn-badge {
            font-family: "SF Mono", "Courier New", Courier, monospace, Arial !important;
            font-size: 6.8pt !important;
            font-weight: 900 !important;
            background: #ffffff !important;
            color: #000000 !important;
            border: 1.4px solid #000000 !important;
            padding: 0.3mm 1.4mm !important;
            border-radius: 0.8mm !important;
            white-space: nowrap;
          }

          .sticker-zebra-bw .meta-row {
            display: grid;
            grid-template-columns: 1.3fr 1fr 1fr;
            gap: 1mm;
            background: #ffffff !important;
            border: 1.2px solid #000000 !important;
            border-radius: 1mm;
            padding: 0.8mm 1.2mm !important;
          }

          .sticker-zebra-bw .meta-lbl {
            font-size: 5.2pt !important;
            font-weight: 800 !important;
            color: #000000 !important;
            text-transform: uppercase;
          }

          .sticker-zebra-bw .meta-val {
            font-size: ${metaValFontZebra}pt !important;
            font-weight: 900 !important;
            color: #000000 !important;
            font-family: "SF Mono", "Courier New", Courier, monospace, Arial !important;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          .sticker-zebra-bw .room-box {
            border-inline-end: 1.2px solid #000000 !important;
            padding-inline-end: 1mm;
          }

          .sticker-zebra-bw .room-val,
          .sticker-zebra-bw .age-val {
            color: #000000 !important;
            font-weight: 900 !important;
          }

          .sticker-zebra-bw .inspect-box {
            border-radius: 1.4mm;
            padding: 0.7mm 0.9mm;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            gap: 0.5mm;
            border: 1.4px solid #000000 !important;
            background: #ffffff !important;
          }

          .sticker-zebra-bw .inspect-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            border-bottom: 1.2px solid #000000 !important;
            padding-bottom: 0.4mm;
          }

          .sticker-zebra-bw .inspect-title {
            font-size: 6.4pt !important;
            font-weight: 900 !important;
            color: #000000 !important;
            text-transform: uppercase;
          }

          .sticker-zebra-bw .badge-ok {
            background: #ffffff !important;
            color: #000000 !important;
            border: 1.2px solid #000000 !important;
            font-size: 5.4pt !important;
            font-weight: 900 !important;
            padding: 0.2mm 1mm !important;
            border-radius: 0.6mm !important;
          }

          .sticker-zebra-bw .badge-overdue {
            background: #000000 !important;
            color: #ffffff !important;
            border: 1.2px solid #000000 !important;
            font-size: 5.4pt !important;
            font-weight: 900 !important;
            padding: 0.2mm 1mm !important;
            border-radius: 0.6mm !important;
          }

          .sticker-zebra-bw .date-highlight-box {
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            border: 1.2px solid #000000 !important;
            border-radius: 0.9mm;
            padding: 0.35mm 0.5mm;
            background: #ffffff !important;
            width: 100%;
          }

          .sticker-zebra-bw .detail-label {
            font-size: 4.8pt !important;
            font-weight: 900 !important;
            color: #000000 !important;
            line-height: 1;
            margin-bottom: 0.2mm;
          }

          .sticker-zebra-bw .detail-date {
            font-size: ${dateFontZebra}pt !important;
            font-weight: 900 !important;
            color: #000000 !important;
            font-family: "SF Mono", "Courier New", Courier, monospace, Arial !important;
            white-space: nowrap;
            line-height: 1.05;
            letter-spacing: -0.2px;
          }

          .sticker-zebra-bw .scan-tip {
            font-size: 5pt !important;
            font-weight: 800 !important;
            color: #000000 !important;
            line-height: 1.15;
          }

          .sticker-zebra-bw .qr-wrapper {
            width: ${qrSizeZebra}mm !important;
            height: ${qrSizeZebra}mm !important;
            min-width: ${qrSizeZebra}mm !important;
            min-height: ${qrSizeZebra}mm !important;
            background: #ffffff !important;
            padding: 0.2mm !important;
            border-radius: 0.8mm;
            border: 1.2px solid #000000 !important;
            display: flex;
            align-items: center;
            justify-content: center;
          }

          .sticker-zebra-bw .qr-img {
            width: 100%;
            height: 100%;
            object-fit: contain;
            display: block;
            image-rendering: -moz-crisp-edges !important;
            image-rendering: -webkit-optimize-contrast !important;
            image-rendering: pixelated !important;
            image-rendering: crisp-edges !important;
          }

          /* --- STANDARD COLOR PROFILE RULES (FOR COLOR PRINTERS) --- */
          .sticker-color-mode {
            border: 1.2px solid #0369a1;
          }

          .sticker-color-mode .sticker-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            border-bottom: 0.6px solid #cbd5e1;
            padding-bottom: 0.5mm;
            margin-bottom: 0.4mm;
          }

          .sticker-color-mode .hosp-main {
            font-size: 5pt;
            font-weight: 900;
            color: #0369a1;
            text-transform: uppercase;
            letter-spacing: -0.1px;
          }

          .sticker-color-mode .hosp-sub {
            font-size: 4.5pt;
            font-weight: 700;
            color: #64748b;
          }

          .sticker-color-mode .badge-tag {
            font-size: 4.8pt;
            font-weight: 900;
            background: #f0f9ff;
            color: #0369a1;
            border: 0.5px solid #bae6fd;
            padding: 0.3mm 1.2mm;
            border-radius: 1mm;
            text-transform: uppercase;
          }

          .sticker-color-mode .device-name-text {
            font-size: 7.6pt;
            font-weight: 900;
            color: #0f172a;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            flex: 1;
          }

          .sticker-color-mode .device-sn-badge {
            font-family: "SF Mono", "Courier New", Courier, monospace;
            font-size: 5.4pt;
            font-weight: 800;
            background: #f1f5f9;
            color: #334155;
            border: 0.5px solid #cbd5e1;
            padding: 0.3mm 1.2mm;
            border-radius: 0.8mm;
            white-space: nowrap;
          }

          .sticker-color-mode .meta-row {
            display: grid;
            grid-template-columns: 1.3fr 1fr 1fr;
            gap: 1mm;
            background: #f8fafc;
            border: 0.5px solid #e2e8f0;
            border-radius: 1.2mm;
            padding: 0.6mm 1mm;
          }

          .sticker-color-mode .meta-lbl {
            font-size: 4.2pt;
            font-weight: 700;
            color: #64748b;
            text-transform: uppercase;
          }

          .sticker-color-mode .meta-val {
            font-size: ${metaValFontColor}pt;
            font-weight: 900;
            color: #1e293b;
            font-family: "SF Mono", "Courier New", Courier, monospace, Arial;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          .sticker-color-mode .room-box {
            border-inline-end: 0.5px solid #cbd5e1;
            padding-inline-end: 1mm;
          }

          .sticker-color-mode .room-val {
            color: #0284c7;
            font-weight: 900;
          }

          .sticker-color-mode .age-val {
            color: #0f766e;
          }

          .sticker-color-mode .inspect-box {
            border-radius: 1.5mm;
            padding: 0.7mm 0.9mm;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            gap: 0.5mm;
            border: 0.6px solid #cbd5e1;
            background: #ffffff;
          }

          .sticker-color-mode .ppm-box {
            border-color: #7dd3fc;
            background: #f0f9ff;
          }

          .sticker-color-mode .qc-box {
            border-color: #d8b4fe;
            background: #faf5ff;
          }

          .sticker-color-mode .inspect-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            border-bottom: 0.4px solid rgba(0,0,0,0.08);
            padding-bottom: 0.35mm;
          }

          .sticker-color-mode .inspect-title {
            font-size: 5pt;
            font-weight: 900;
            text-transform: uppercase;
          }

          .sticker-color-mode .ppm-header .inspect-title {
            color: #0369a1;
          }

          .sticker-color-mode .qc-header .inspect-title {
            color: #7e22ce;
          }

          .sticker-color-mode .badge-ok {
            background: #dcfce7;
            color: #15803d;
            font-size: 4.4pt;
            font-weight: 800;
            padding: 0.2mm 0.8mm;
            border-radius: 0.6mm;
          }

          .sticker-color-mode .badge-overdue {
            background: #fee2e2;
            color: #b91c1c;
            font-size: 4.4pt;
            font-weight: 800;
            padding: 0.2mm 0.8mm;
            border-radius: 0.6mm;
          }

          .sticker-color-mode .date-highlight-box {
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            background: #ffffff;
            border: 0.7px solid #bae6fd;
            border-radius: 1mm;
            padding: 0.45mm 0.6mm;
            width: 100%;
          }

          .sticker-color-mode .qc-box .date-highlight-box {
            border-color: #e9d5ff;
          }

          .sticker-color-mode .date-box-danger {
            background: #fef2f2 !important;
            border-color: #fca5a5 !important;
          }

          .sticker-color-mode .detail-label {
            font-size: 4.2pt;
            font-weight: 800;
            color: #64748b;
            line-height: 1;
            margin-bottom: 0.2mm;
          }

          .sticker-color-mode .detail-date {
            font-size: ${dateFontColor}pt;
            font-weight: 900;
            color: #0f172a;
            font-family: "SF Mono", "Courier New", Courier, monospace, Arial;
            white-space: nowrap;
            line-height: 1.05;
            letter-spacing: -0.2px;
          }

          .sticker-color-mode .text-danger {
            color: #b91c1c !important;
          }

          .sticker-color-mode .scan-tip {
            font-size: 4.2pt;
            font-weight: 700;
            color: #0369a1;
            line-height: 1.15;
          }

          .sticker-color-mode .qc-box .scan-tip {
            color: #7e22ce;
          }

          .sticker-color-mode .qr-wrapper {
            width: ${qrSizeColor}mm;
            height: ${qrSizeColor}mm;
            min-width: ${qrSizeColor}mm;
            min-height: ${qrSizeColor}mm;
            background: #ffffff;
            padding: 0.35mm;
            border-radius: 0.8mm;
            border: 0.4px solid #cbd5e1;
            display: flex;
            align-items: center;
            justify-content: center;
          }

          .header-logo-title {
            display: flex;
            align-items: center;
            gap: 1.5mm;
          }

          .hosp-logo {
            height: 4.0mm;
            width: auto;
            max-width: 6.5mm;
            object-fit: contain;
          }

          .hosp-titles {
            display: flex;
            flex-direction: column;
          }

          .device-info-section {
            margin-bottom: 0.5mm;
          }

          .device-row-primary {
            display: flex;
            align-items: baseline;
            justify-content: space-between;
            gap: 1.5mm;
            margin-bottom: 0.5mm;
          }

          .meta-item {
            display: flex;
            flex-direction: column;
            min-width: 0;
          }

          .inspection-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 1.2mm;
            flex: 1;
            min-height: 19mm;
          }

          .inspect-body {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 1mm;
            flex: 1;
          }

          .inspect-details {
            display: flex;
            flex-direction: column;
            gap: 0.3mm;
            flex: 1;
            min-width: 0;
          }

          .qr-img {
            width: 100%;
            height: 100%;
            object-fit: contain;
            display: block;
          }
        </style>
      </head>
      <body>
        ${contentHtml}
      </body>
    </html>
  `;
}

export function triggerHiddenIframePrint(html: string): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.zIndex = '-999';

  document.body.appendChild(iframe);

  const iframeDoc = iframe.contentWindow?.document;
  if (!iframeDoc) {
    document.body.removeChild(iframe);
    return;
  }

  iframeDoc.open();
  iframeDoc.write(html);
  iframeDoc.close();

  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();

    setTimeout(() => {
      if (document.body.contains(iframe)) {
        document.body.removeChild(iframe);
      }
    }, 1500);
  }, 450);
}
