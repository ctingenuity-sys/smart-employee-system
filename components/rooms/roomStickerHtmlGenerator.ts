import QRCode from 'qrcode';
import { RoomReportItem } from '../../pages/supervisor/RoomReports';
import {
  A4GridGeometry,
  StickerTheme,
} from '../devices/stickerHtmlGenerator';

export type RoomQrScalePreset = 'normal' | 'large' | 'xlarge';

export interface RoomStickerRenderEntry {
  room: RoomReportItem;
  qrDataUrl: string;
  roomNumberOverride?: string;
  deviceOverride?: string;
  surveyDateOverride?: string;
  notesOverride?: string;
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

export function getRoomPublicUrl(roomId: string | undefined | null): string {
  const origin = typeof window !== 'undefined' && window.location.origin ? window.location.origin : '';
  if (!origin || !roomId) return '';
  return `${origin}/#/public/report/${encodeURIComponent(roomId)}/survey`;
}

export async function generateRoomQrDataUrl(
  room: RoomReportItem,
  overrides?: { number?: string; device?: string; surveyDate?: string }
): Promise<string> {
  const roomNumber = overrides?.number !== undefined ? overrides.number : room.number || '';
  const device = overrides?.device !== undefined ? overrides.device : room.device || '';
  const surveyDate = overrides?.surveyDate !== undefined ? overrides.surveyDate : room.surveyDate || '';
  const publicUrl = getRoomPublicUrl(room.id);
  const payload =
    publicUrl ||
    (room.surveyUrl ? room.surveyUrl : `ROOM:${roomNumber}\nDEV:${device}\nEXP:${surveyDate}`);

  try {
    return await QRCode.toDataURL(payload, {
      width: 480,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: { dark: '#000000', light: '#ffffff' },
    });
  } catch {
    return await QRCode.toDataURL(`ROOM:${roomNumber || 'RM'}\nSURVEY`, {
      width: 360,
      margin: 2,
      color: { dark: '#000000', light: '#ffffff' },
    });
  }
}

export function computeRoomSurveyStatus(surveyDate: string | undefined, isAr: boolean) {
  if (!surveyDate) {
    return {
      status: 'NO_DATE' as const,
      text: isAr ? 'غير مسجل' : 'Not set',
      isExpired: false,
      isWarning: false,
      isValid: false,
    };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiry = new Date(surveyDate);
  expiry.setHours(0, 0, 0, 0);

  const diffTime = expiry.getTime() - today.getTime();
  const daysDiff = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (daysDiff < 0) {
    return {
      status: 'EXPIRED' as const,
      text: isAr ? 'منتهي الصلاحية' : 'Expired',
      isExpired: true,
      isWarning: false,
      isValid: false,
    };
  }
  if (daysDiff <= 30) {
    return {
      status: 'WARNING' as const,
      text: isAr ? 'ينتهي قريباً' : 'Expires Soon',
      isExpired: false,
      isWarning: true,
      isValid: false,
    };
  }
  return {
    status: 'VALID' as const,
    text: isAr ? 'ساري وصالح' : 'Valid',
    isExpired: false,
    isWarning: false,
    isValid: true,
  };
}

const RADIATION_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="100%" height="100%" fill="currentColor">
    <circle cx="12" cy="12" r="2.8"/>
    <path d="M12 2a10 10 0 0 0-4.63 1.13l2.45 4.25a5 5 0 0 1 4.36 0l2.45-4.25A10 10 0 0 0 12 2zm-8.87 6.13a10 10 0 0 0 0 7.74l4.25-2.45a5 5 0 0 1 0-2.84L3.13 8.13zm17.74 0l-4.25 2.45a5 5 0 0 1 0 2.84l4.25 2.45a10 10 0 0 0 0-7.74zM8.37 16.62l-2.45 4.25A10 10 0 0 0 12 22a10 10 0 0 0 6.08-1.13l-2.45-4.25a5 5 0 0 1-7.26 0z"/>
  </svg>
`;

export function generateRoomStickerCardHtml(
  entry: RoomStickerRenderEntry,
  stickerTheme: StickerTheme,
  qrScale: RoomQrScalePreset,
  isAr: boolean,
  departmentName?: string | null
): string {
  const { room, qrDataUrl } = entry;
  const roomNumber = entry.roomNumberOverride !== undefined ? entry.roomNumberOverride : room.number || '';
  const device = entry.deviceOverride !== undefined ? entry.deviceOverride : room.device || '';
  const surveyDate = entry.surveyDateOverride !== undefined ? entry.surveyDateOverride : room.surveyDate || '';
  const notes = entry.notesOverride !== undefined ? entry.notesOverride : room.notes || '';
  const isZebra = stickerTheme === 'zebra_bw';
  const hasReportPdf = Boolean(room.surveyUrl);
  const surveyStatus = computeRoomSurveyStatus(surveyDate, isAr);

  return `
    <div class="room-sticker-card ${isZebra ? 'theme-zebra-bw' : 'theme-color'} qr-scale-${qrScale}" dir="${isAr ? 'rtl' : 'ltr'}">
      <div class="card-header">
        <div class="header-left">
          <div class="rad-icon-wrapper ${isZebra ? 'rad-mono' : 'rad-color'}">
            ${RADIATION_ICON_SVG}
          </div>
          <div class="header-text">
            <div class="hosp-name">${isAr ? 'مسح غرفة الإشعاع' : 'Radiation Room Survey'}</div>
            <div class="doc-title">${isAr ? 'شهادة ومسح إشعاعي معتمد' : 'CERTIFIED RADIATION SURVEY & SAFETY'}</div>
          </div>
        </div>
        <div class="header-badge ${isZebra ? 'badge-mono' : 'badge-rad'}">
          ☢️ ${isAr ? 'منطقة إشعاعية' : 'RADIATION AREA'}
        </div>
      </div>

      <div class="room-hero-box">
        <div class="room-num-block">
          <span class="room-tag">${isAr ? 'رقم الغرفة' : 'ROOM NUMBER'}</span>
          <span class="room-val">${escapeHtml(roomNumber || '—')}</span>
        </div>

        <div class="room-device-block">
          <div class="device-label">${isAr ? 'الجهاز / المعدة الطبية' : 'MEDICAL EQUIPMENT / MODALITY'}</div>
          <div class="device-name" title="${escapeHtml(device)}">${escapeHtml(device || (isAr ? 'غير محدد' : 'N/A'))}</div>
          ${departmentName ? `<div class="dept-name">${escapeHtml(departmentName)}</div>` : ''}
        </div>
      </div>

      <div class="survey-status-strip ${surveyStatus.isExpired ? 'strip-expired' : surveyStatus.isWarning ? 'strip-warning' : 'strip-valid'}">
        <div class="strip-item">
          <span class="strip-label">${isAr ? 'تاريخ انتهاء صلاحية المسح:' : 'SURVEY EXPIRY DATE:'}</span>
          <span class="strip-val font-mono">${escapeHtml(surveyDate || (isAr ? 'غير مسجل' : 'Not recorded'))}</span>
        </div>
        <div class="strip-badge-wrap">
          <span class="strip-badge ${isZebra ? (surveyStatus.isExpired ? 'badge-mono-black' : 'badge-mono-white') : ''}">
            ${escapeHtml(surveyStatus.text)}
          </span>
        </div>
      </div>

      <div class="card-bottom-grid">
        <div class="instructions-block">
          <div class="room-qr-identity-panel">
            <div class="identity-banner">
              <span class="identity-en">RADIATION SURVEY ROOM</span>
              <span class="identity-ar">${isAr ? 'تقرير المسح الإشعاعي للغرفة' : 'CERTIFIED ROOM REPORT'}</span>
            </div>
            <div class="identity-room-row">
              <span class="identity-room-name">${isAr ? `غرفة: ${escapeHtml(roomNumber || '—')}` : `ROOM: ${escapeHtml(roomNumber || '—')}`}</span>
              <span class="identity-room-dev">${escapeHtml(device || (isAr ? 'أجهزة الأشعة' : 'Radiology Unit'))}</span>
            </div>
            <div class="scan-cta">
              <div class="scan-cta-title">
                ${isAr ? 'امسح الباركود لفتح تقرير المسح الإشعاعي (PDF)' : 'SCAN QR TO OPEN RADIATION SURVEY REPORT (PDF)'}
              </div>
              <div class="scan-cta-desc">
                ${hasReportPdf
                  ? isAr
                    ? 'يفتح شهادة وتقرير المسح الإشعاعي مباشرة · محمي برمز الدخول'
                    : 'Opens room survey PDF directly · Passcode protected'
                  : isAr
                  ? 'التحقق المباشر من صلاحية الغرفة · محمي برمز الدخول'
                  : 'Room safety verification · Passcode protected'}
              </div>
            </div>
          </div>

          <div class="barcode-linear-block">
            <div class="barcode-lines">
              <span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span>
            </div>
            <div class="barcode-text">RAD-RM-${escapeHtml(roomNumber || '00')}</div>
          </div>

          ${notes ? `<div class="room-notes-text">${escapeHtml(notes)}</div>` : ''}
        </div>

        <div class="qr-container">
          <div class="qr-border-box">
            <img src="${qrDataUrl}" alt="Survey QR" class="qr-img-tag" />
          </div>
          <div class="qr-bottom-label">
            ${isAr ? 'شهادة إلكترونية' : 'VERIFIED CERT'}
          </div>
        </div>
      </div>

      <div class="card-footer-stamp">
        <span>${isAr ? 'معتمد ومطابق للوائح الأمان الإشعاعي' : 'Approved according to radiation safety protocols'}</span>
        <span class="cert-code">RAD-${escapeHtml((room.id || 'ROOM').slice(0, 8).toUpperCase())}</span>
      </div>
    </div>
  `;
}

export interface BuildRoomStickerPrintParams {
  mode: 'thermal' | 'a4';
  title: string;
  entries: RoomStickerRenderEntry[];
  stickerTheme: StickerTheme;
  qrScale: RoomQrScalePreset;
  isAr: boolean;
  departmentName?: string | null;
  a4Geometry: A4GridGeometry;
  showCutGuides: boolean;
  thermalWidthMm?: number;
  thermalHeightMm?: number;
}

export function buildFullRoomStickerPrintHtml(params: BuildRoomStickerPrintParams): string {
  const {
    mode,
    title,
    entries,
    stickerTheme,
    qrScale,
    isAr,
    departmentName,
    a4Geometry,
    showCutGuides,
    thermalWidthMm = 100,
    thermalHeightMm = 80,
  } = params;

  const w = mode === 'thermal' ? thermalWidthMm : a4Geometry.widthMm;
  const h = mode === 'thermal' ? thermalHeightMm : a4Geometry.heightMm;

  const a4Scale = Math.min(w / 97, h / 77);
  const innerW = (w / a4Scale).toFixed(3);
  const innerH = (h / a4Scale).toFixed(3);

  const cutPadMm = mode === 'a4' && showCutGuides ? 1.5 : 0;
  const cellW = (w + cutPadMm * 2).toFixed(2);
  const cellH = (h + cutPadMm * 2).toFixed(2);

  let contentHtml = '';
  if (mode === 'thermal') {
    const firstCard = entries[0]
      ? generateRoomStickerCardHtml(entries[0], stickerTheme, qrScale, isAr, departmentName)
      : '';
    contentHtml = `<div class="print-single-wrapper">${firstCard}</div>`;
  } else {
    const perPage = Math.max(1, a4Geometry.perPage);
    const pages: RoomStickerRenderEntry[][] = [];
    for (let i = 0; i < entries.length; i += perPage) {
      pages.push(entries.slice(i, i + perPage));
    }

    contentHtml = pages
      .map((pageEntries) => {
        const slotsHtml = pageEntries
          .map((entry) => {
            const cardHtml = generateRoomStickerCardHtml(entry, stickerTheme, qrScale, isAr, departmentName);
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
            ${mode === 'thermal' ? `size: ${w}mm ${h}mm;` : 'size: A4 portrait;'}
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
            width: ${w}mm;
            height: ${h}mm;
            max-width: ${w}mm;
            max-height: ${h}mm;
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
            grid-template-columns: repeat(${a4Geometry.cols}, ${cellW}mm);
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
            width: ${w}mm;
            height: ${h}mm;
            overflow: hidden;
            position: relative;
            page-break-inside: avoid;
          }
          .a4-sticker-slot .room-sticker-card {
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

          /* Sticker Container */
          .room-sticker-card {
            width: ${w - 3}mm;
            height: ${h - 3}mm;
            max-width: ${w - 3}mm;
            max-height: ${h - 3}mm;
            overflow: hidden;
            border-radius: 2.5mm;
            padding: 2.2mm 2.8mm;
            background: #ffffff;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            font-size: 8pt;
            line-height: 1.2;
          }

          /* --- ZEBRA / THERMAL B&W HIGH CONTRAST --- */
          .theme-zebra-bw {
            border: 2px solid #000000 !important;
            background: #ffffff !important;
            color: #000000 !important;
            -webkit-font-smoothing: antialiased;
          }

          .theme-zebra-bw * {
            color: #000000 !important;
            border-color: #000000 !important;
            box-shadow: none !important;
            text-shadow: none !important;
          }

          .theme-zebra-bw .card-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            border-bottom: 1.6px solid #000000 !important;
            padding-bottom: 1.2mm;
            margin-bottom: 1mm;
          }

          .theme-zebra-bw .header-left {
            display: flex;
            align-items: center;
            gap: 1.8mm;
          }

          .theme-zebra-bw .rad-icon-wrapper {
            width: 6.5mm;
            height: 6.5mm;
            color: #000000 !important;
          }

          .theme-zebra-bw .hosp-name {
            font-size: 6.5pt !important;
            font-weight: 900 !important;
            text-transform: uppercase;
            letter-spacing: -0.2px;
          }

          .theme-zebra-bw .doc-title {
            font-size: 5.6pt !important;
            font-weight: 800 !important;
          }

          .theme-zebra-bw .badge-mono {
            font-size: 6.5pt !important;
            font-weight: 900 !important;
            background: #000000 !important;
            color: #ffffff !important;
            border: 1.2px solid #000000 !important;
            padding: 0.6mm 2mm !important;
            border-radius: 1mm !important;
            text-transform: uppercase;
          }

          .theme-zebra-bw .badge-mono * {
            color: #ffffff !important;
          }

          /* Hero Room Number & Device */
          .theme-zebra-bw .room-hero-box {
            display: flex;
            align-items: center;
            gap: 2mm;
            background: #ffffff !important;
            border: 1.6px solid #000000 !important;
            border-radius: 1.5mm;
            padding: 1.2mm 2mm;
            margin-bottom: 1.2mm;
          }

          .theme-zebra-bw .room-num-block {
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            padding-inline-end: 2mm;
            border-inline-end: 1.6px solid #000000 !important;
            min-width: 24mm;
          }

          .theme-zebra-bw .room-tag {
            font-size: 5.5pt !important;
            font-weight: 800 !important;
            text-transform: uppercase;
          }

          .theme-zebra-bw .room-val {
            font-size: 14pt !important;
            font-weight: 900 !important;
            font-family: "SF Mono", "Courier New", Courier, monospace, Arial !important;
            line-height: 1;
          }

          .theme-zebra-bw .room-device-block {
            flex: 1;
            min-width: 0;
          }

          .theme-zebra-bw .device-label {
            font-size: 5.4pt !important;
            font-weight: 800 !important;
            text-transform: uppercase;
          }

          .theme-zebra-bw .device-name {
            font-size: 9.5pt !important;
            font-weight: 900 !important;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          .theme-zebra-bw .dept-name {
            font-size: 6pt !important;
            font-weight: 700 !important;
          }

          /* Survey Expiry Strip */
          .theme-zebra-bw .survey-status-strip {
            display: flex;
            align-items: center;
            justify-content: space-between;
            border: 1.4px solid #000000 !important;
            background: #ffffff !important;
            border-radius: 1.2mm;
            padding: 1mm 2mm;
            margin-bottom: 1.4mm;
          }

          .theme-zebra-bw .strip-label {
            font-size: 6pt !important;
            font-weight: 800 !important;
          }

          .theme-zebra-bw .strip-val {
            font-size: 8.5pt !important;
            font-weight: 900 !important;
            font-family: "SF Mono", "Courier New", monospace !important;
            margin-inline-start: 1.5mm;
          }

          .theme-zebra-bw .badge-mono-black {
            background: #000000 !important;
            color: #ffffff !important;
            font-size: 6.2pt !important;
            font-weight: 900 !important;
            padding: 0.4mm 1.8mm !important;
            border-radius: 0.8mm !important;
            border: 1.2px solid #000000 !important;
          }

          .theme-zebra-bw .badge-mono-white {
            background: #ffffff !important;
            color: #000000 !important;
            font-size: 6.2pt !important;
            font-weight: 900 !important;
            padding: 0.4mm 1.8mm !important;
            border-radius: 0.8mm !important;
            border: 1.2px solid #000000 !important;
          }

          .theme-zebra-bw .card-bottom-grid {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 2.5mm;
            flex: 1;
            min-height: 0;
          }

          .theme-zebra-bw .instructions-block {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            height: 100%;
            gap: 1mm;
          }

          .theme-zebra-bw .room-qr-identity-panel {
            border: 1.4px solid #000000 !important;
            border-radius: 1.2mm;
            overflow: hidden;
            background: #ffffff !important;
            display: flex;
            flex-direction: column;
            flex: 1;
            justify-content: space-between;
          }

          .theme-zebra-bw .identity-banner {
            background: #000000 !important;
            color: #ffffff !important;
            padding: 0.7mm 1.5mm;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 1.5mm;
            flex-wrap: wrap;
          }

          .theme-zebra-bw .identity-banner * {
            color: #ffffff !important;
          }

          .theme-zebra-bw .identity-en {
            font-size: 6pt !important;
            font-weight: 900 !important;
            letter-spacing: 0.3px;
          }

          .theme-zebra-bw .identity-ar {
            font-size: 5.8pt !important;
            font-weight: 900 !important;
          }

          .theme-zebra-bw .identity-room-row {
            padding: 0.8mm 1.5mm;
            border-bottom: 1px dashed #000000 !important;
            display: flex;
            flex-direction: column;
            gap: 0.3mm;
          }

          .theme-zebra-bw .identity-room-name {
            font-size: 8pt !important;
            font-weight: 900 !important;
            line-height: 1.1;
          }

          .theme-zebra-bw .identity-room-dev {
            font-size: 6pt !important;
            font-weight: 800 !important;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          .theme-zebra-bw .scan-cta {
            padding: 0.7mm 1.5mm;
          }

          .theme-zebra-bw .scan-cta-title {
            font-size: 6.2pt !important;
            font-weight: 900 !important;
            line-height: 1.15;
          }

          .theme-zebra-bw .scan-cta-desc {
            font-size: 5.2pt !important;
            font-weight: 800 !important;
            margin-top: 0.4mm;
            line-height: 1.15;
          }

          .theme-zebra-bw .barcode-linear-block {
            margin-top: 0.4mm;
            padding-top: 0.5mm;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 2mm;
          }

          .theme-zebra-bw .barcode-lines {
            display: flex;
            gap: 0.5mm;
            height: 3.5mm;
            align-items: stretch;
          }

          .theme-zebra-bw .barcode-lines span {
            width: 0.6mm;
            background: #000000 !important;
          }

          .theme-zebra-bw .barcode-text {
            font-family: "Courier New", Courier, monospace !important;
            font-size: 5.8pt !important;
            font-weight: 900 !important;
            letter-spacing: 0.5px;
          }

          .theme-zebra-bw .room-notes-text {
            font-size: 5.2pt !important;
            font-weight: 700 !important;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          .theme-zebra-bw .qr-container {
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            width: 32mm;
            min-width: 32mm;
          }

          .theme-zebra-bw.qr-scale-normal .qr-container { width: 26mm; min-width: 26mm; }
          .theme-zebra-bw.qr-scale-normal .qr-border-box { width: 24mm; height: 24mm; border: 1.6px solid #000000 !important; }

          .theme-zebra-bw.qr-scale-large .qr-container { width: 34mm; min-width: 34mm; }
          .theme-zebra-bw.qr-scale-large .qr-border-box { width: 32mm; height: 32mm; border: 2.2px solid #000000 !important; }

          .theme-zebra-bw.qr-scale-xlarge .qr-container { width: 42mm; min-width: 42mm; }
          .theme-zebra-bw.qr-scale-xlarge .qr-border-box { width: 40mm; height: 40mm; border: 2.6px solid #000000 !important; }

          .theme-zebra-bw .qr-border-box {
            width: 32mm;
            height: 32mm;
            border: 2px solid #000000 !important;
            padding: 0.6mm;
            border-radius: 1mm;
            background: #ffffff !important;
            display: flex;
            align-items: center;
            justify-content: center;
          }

          .theme-zebra-bw .qr-img-tag {
            width: 100%;
            height: 100%;
            object-fit: contain;
            image-rendering: -webkit-optimize-contrast !important;
            image-rendering: crisp-edges !important;
          }

          .theme-zebra-bw .qr-bottom-label {
            font-size: 4.8pt !important;
            font-weight: 900 !important;
            margin-top: 0.4mm;
            text-align: center;
          }

          .theme-zebra-bw .card-footer-stamp {
            border-top: 1.2px solid #000000 !important;
            padding-top: 0.6mm;
            margin-top: 0.8mm;
            display: flex;
            align-items: center;
            justify-content: space-between;
            font-size: 4.8pt !important;
            font-weight: 800 !important;
          }

          /* --- FULL COLOR MODE --- */
          .theme-color {
            border: 2px solid #e2e8f0;
            background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%);
          }

          .theme-color .card-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            border-bottom: 2px solid #e2e8f0;
            padding-bottom: 1.2mm;
            margin-bottom: 1.2mm;
          }

          .theme-color .header-left {
            display: flex;
            align-items: center;
            gap: 1.8mm;
          }

          .theme-color .rad-icon-wrapper {
            width: 6.5mm;
            height: 6.5mm;
            color: #f59e0b;
          }

          .theme-color .hosp-name {
            font-size: 6.5pt;
            font-weight: 800;
            color: #1e293b;
          }

          .theme-color .doc-title {
            font-size: 5.6pt;
            font-weight: 700;
            color: #64748b;
          }

          .theme-color .badge-rad {
            font-size: 6.5pt;
            font-weight: 800;
            background: #fef3c7;
            color: #92400e;
            border: 1px solid #fde68a;
            padding: 0.6mm 2mm;
            border-radius: 1mm;
          }

          .theme-color .room-hero-box {
            display: flex;
            align-items: center;
            gap: 2mm;
            background: #ffffff;
            border: 1.5px solid #cbd5e1;
            border-radius: 1.5mm;
            padding: 1.2mm 2mm;
            margin-bottom: 1.2mm;
          }

          .theme-color .room-num-block {
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            padding-inline-end: 2mm;
            border-inline-end: 1.5px solid #e2e8f0;
            min-width: 24mm;
          }

          .theme-color .room-tag {
            font-size: 5.5pt;
            font-weight: 700;
            color: #64748b;
          }

          .theme-color .room-val {
            font-size: 14pt;
            font-weight: 900;
            color: #4f46e5;
            font-family: monospace;
          }

          .theme-color .room-device-block {
            flex: 1;
            min-width: 0;
          }

          .theme-color .device-label {
            font-size: 5.4pt;
            font-weight: 700;
            color: #64748b;
          }

          .theme-color .device-name {
            font-size: 9.5pt;
            font-weight: 800;
            color: #0f172a;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          .theme-color .dept-name {
            font-size: 6pt;
            font-weight: 700;
            color: #64748b;
          }

          .theme-color .survey-status-strip {
            display: flex;
            align-items: center;
            justify-content: space-between;
            border-radius: 1.2mm;
            padding: 1mm 2mm;
            margin-bottom: 1.4mm;
          }

          .theme-color .strip-valid {
            background: #ecfdf5;
            border: 1.2px solid #a7f3d0;
            color: #065f46;
          }

          .theme-color .strip-warning {
            background: #fffbeb;
            border: 1.2px solid #fde68a;
            color: #92400e;
          }

          .theme-color .strip-expired {
            background: #fef2f2;
            border: 1.2px solid #fecaca;
            color: #991b1b;
          }

          .theme-color .strip-label {
            font-size: 6pt;
            font-weight: 700;
          }

          .theme-color .strip-val {
            font-size: 8.5pt;
            font-weight: 800;
            font-family: monospace;
            margin-inline-start: 1.5mm;
          }

          .theme-color .strip-badge {
            font-size: 6pt;
            font-weight: 800;
          }

          .theme-color .card-bottom-grid {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 2.5mm;
            flex: 1;
            min-height: 0;
          }

          .theme-color .instructions-block {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            height: 100%;
            gap: 1mm;
          }

          .theme-color .room-qr-identity-panel {
            border: 1.2px solid #cbd5e1;
            border-radius: 1.2mm;
            overflow: hidden;
            background: #f8fafc;
            display: flex;
            flex-direction: column;
            flex: 1;
            justify-content: space-between;
          }

          .theme-color .identity-banner {
            background: #fef3c7;
            border-bottom: 1px solid #fde68a;
            color: #92400e;
            padding: 0.7mm 1.5mm;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 1.5mm;
            flex-wrap: wrap;
          }

          .theme-color .identity-en {
            font-size: 6pt;
            font-weight: 900;
            letter-spacing: 0.3px;
            color: #92400e;
          }

          .theme-color .identity-ar {
            font-size: 5.8pt;
            font-weight: 800;
            color: #78350f;
          }

          .theme-color .identity-room-row {
            padding: 0.8mm 1.5mm;
            border-bottom: 1px dashed #cbd5e1;
            display: flex;
            flex-direction: column;
            gap: 0.3mm;
            background: #ffffff;
          }

          .theme-color .identity-room-name {
            font-size: 8pt;
            font-weight: 900;
            color: #4f46e5;
            line-height: 1.1;
          }

          .theme-color .identity-room-dev {
            font-size: 6pt;
            font-weight: 700;
            color: #1e293b;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          .theme-color .scan-cta {
            padding: 0.7mm 1.5mm;
          }

          .theme-color .scan-cta-title {
            font-size: 6.2pt;
            font-weight: 800;
            color: #1e293b;
            line-height: 1.15;
          }

          .theme-color .scan-cta-desc {
            font-size: 5.2pt;
            font-weight: 600;
            color: #64748b;
            margin-top: 0.4mm;
            line-height: 1.15;
          }

          .theme-color .barcode-linear-block {
            margin-top: 0.4mm;
            padding-top: 0.5mm;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 2mm;
          }

          .theme-color .barcode-lines {
            display: flex;
            gap: 0.5mm;
            height: 3.5mm;
            align-items: stretch;
          }

          .theme-color .barcode-lines span {
            width: 0.6mm;
            background: #334155;
          }

          .theme-color .barcode-text {
            font-family: monospace;
            font-size: 5.8pt;
            font-weight: 700;
            color: #475569;
          }

          .theme-color .room-notes-text {
            font-size: 5.2pt;
            font-weight: 600;
            color: #64748b;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          .theme-color .qr-container {
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            width: 28mm;
            min-width: 28mm;
          }

          .theme-color.qr-scale-normal .qr-container { width: 25mm; min-width: 25mm; }
          .theme-color.qr-scale-normal .qr-border-box { width: 23mm; height: 23mm; }

          .theme-color.qr-scale-large .qr-container { width: 32mm; min-width: 32mm; }
          .theme-color.qr-scale-large .qr-border-box { width: 30mm; height: 30mm; }

          .theme-color.qr-scale-xlarge .qr-container { width: 40mm; min-width: 40mm; }
          .theme-color.qr-scale-xlarge .qr-border-box { width: 38mm; height: 38mm; }

          .theme-color .qr-border-box {
            width: 25mm;
            height: 25mm;
            border: 1.5px solid #cbd5e1;
            padding: 0.6mm;
            border-radius: 1mm;
            background: #ffffff;
            display: flex;
            align-items: center;
            justify-content: center;
          }

          .theme-color .qr-img-tag {
            width: 100%;
            height: 100%;
            object-fit: contain;
          }

          .theme-color .qr-bottom-label {
            font-size: 4.8pt;
            font-weight: 700;
            color: #64748b;
            margin-top: 0.4mm;
          }

          .theme-color .card-footer-stamp {
            border-top: 1.2px solid #e2e8f0;
            padding-top: 0.6mm;
            margin-top: 0.8mm;
            display: flex;
            align-items: center;
            justify-content: space-between;
            font-size: 4.8pt;
            font-weight: 600;
            color: #64748b;
          }
        </style>
      </head>
      <body>
        ${contentHtml}
      </body>
    </html>
  `;
}
