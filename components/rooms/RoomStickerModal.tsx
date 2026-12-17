import React, { useState, useEffect, useMemo } from 'react';
import { doc, updateDoc, Timestamp } from 'firebase/firestore';
import { db } from '../../firebaseData';
import { RoomReportItem } from '../../pages/supervisor/RoomReports';
import {
  A4_STICKER_PRESETS,
  StickerA4PresetId,
  StickerTheme,
  computeA4GridGeometry,
  triggerHiddenIframePrint,
} from '../devices/stickerHtmlGenerator';
import {
  RoomQrScalePreset,
  buildFullRoomStickerPrintHtml,
  computeRoomSurveyStatus,
  generateRoomQrDataUrl,
  getRoomPublicUrl,
} from './roomStickerHtmlGenerator';

interface RoomStickerModalProps {
  room: RoomReportItem | null;
  isOpen: boolean;
  onClose: () => void;
  isAr: boolean;
  departmentName?: string | null;
  onRoomUpdated?: (updated: RoomReportItem) => void;
}

export type StickerSizePreset =
  | '100x150'
  | '100x140'
  | '100x100'
  | '100x80'
  | '100x70'
  | '70x50'
  | '50x30'
  | 'custom';

export type QrScalePreset = RoomQrScalePreset;

export const RoomStickerModal: React.FC<RoomStickerModalProps> = ({
  room,
  isOpen,
  onClose,
  isAr,
  departmentName,
  onRoomUpdated,
}) => {
  // Editable fields in preview
  const [roomNumber, setRoomNumber] = useState<string>(room?.number || '');
  const [device, setDevice] = useState<string>(room?.device || '');
  const [surveyDate, setSurveyDate] = useState<string>(room?.surveyDate || '');
  const [notes, setNotes] = useState<string>(room?.notes || '');
  const [isSaving, setIsSaving] = useState(false);

  // Size preset: default is large 100x80mm door sign for thermal
  const [sizePreset, setSizePreset] = useState<StickerSizePreset>('100x80');

  // Print mode: 'thermal' (exact single label) or 'a4' (multi-label paginated A4 sheet)
  const [printMode, setPrintMode] = useState<'thermal' | 'a4'>('thermal');

  // A4 Preset
  const [a4Preset, setA4Preset] = useState<StickerA4PresetId>(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('room_sticker_a4_preset') : null;
    if (
      saved === '3_per_page' ||
      saved === '2_per_page' ||
      saved === '4_per_page' ||
      saved === '6_per_page' ||
      saved === '8_per_page' ||
      saved === '12_per_page' ||
      saved === 'custom'
    ) {
      return saved;
    }
    return '3_per_page';
  });

  const [customWidthMm, setCustomWidthMm] = useState<number>(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('room_sticker_custom_w') : null;
    const n = saved ? parseFloat(saved) : 185;
    return Number.isFinite(n) && n >= 25 && n <= 195 ? n : 185;
  });
  const [customHeightMm, setCustomHeightMm] = useState<number>(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('room_sticker_custom_h') : null;
    const n = saved ? parseFloat(saved) : 86;
    return Number.isFinite(n) && n >= 20 && n <= 280 ? n : 86;
  });

  const [showCutGuides, setShowCutGuides] = useState<boolean>(true);
  const [qrScale, setQrScale] = useState<QrScalePreset>('large');
  const [stickerTheme, setStickerTheme] = useState<StickerTheme>('zebra_bw');
  const [copiesCount, setCopiesCount] = useState<number>(3);
  const [showZebraGuide, setShowZebraGuide] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // QR Code URL data
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [isGeneratingQr, setIsGeneratingQr] = useState<boolean>(true);

  // Dimensions lookup for thermal / custom preview
  const dimensions = useMemo(() => {
    switch (sizePreset) {
      case 'custom': {
        const w = Math.max(25, Math.min(195, Number(customWidthMm) || 100));
        const h = Math.max(20, Math.min(280, Number(customHeightMm) || 80));
        return {
          width: w,
          height: h,
          labelAr: `مقاس مخصص (${w}×${h} مم)`,
          labelEn: `Custom (${w}×${h}mm)`,
        };
      }
      case '100x150':
        return {
          width: 100,
          height: 150,
          labelAr: 'لافتة عملاقة 4×6 إنش (10×15 سم)',
          labelEn: 'Jumbo Wall Sign (100x150mm)',
        };
      case '100x140':
        return {
          width: 100,
          height: 140,
          labelAr: 'لافتة جدارية كبيرة (10×14 سم)',
          labelEn: 'Extended Wall Sign (100x140mm)',
        };
      case '100x100':
        return {
          width: 100,
          height: 100,
          labelAr: 'لافتة مربعة للباب (10×10 سم)',
          labelEn: 'Large Square Sign (100x100mm)',
        };
      case '100x70':
        return {
          width: 100,
          height: 70,
          labelAr: 'لافتة عريضة (10×7 سم)',
          labelEn: 'Wide Door Sign (100x70mm)',
        };
      case '70x50':
        return {
          width: 70,
          height: 50,
          labelAr: 'ملصق مدمج (7×5 سم)',
          labelEn: 'Compact Label (70x50mm)',
        };
      case '50x30':
        return {
          width: 50,
          height: 30,
          labelAr: 'ملصق زيبرا قياسي (5×3 سم)',
          labelEn: 'Standard Zebra Label (50x30mm)',
        };
      case '100x80':
      default:
        return {
          width: 100,
          height: 80,
          labelAr: 'لافتة باب الغرفة (10×8 سم - معتمد)',
          labelEn: 'Room Door Sign (100x80mm)',
        };
    }
  }, [sizePreset, customWidthMm, customHeightMm]);

  const a4Geometry = useMemo(
    () => computeA4GridGeometry(a4Preset, customWidthMm, customHeightMm, showCutGuides),
    [a4Preset, customWidthMm, customHeightMm, showCutGuides]
  );

  // Sync state when room changes
  useEffect(() => {
    if (room) {
      setRoomNumber(room.number || '');
      setDevice(room.device || '');
      setSurveyDate(room.surveyDate || '');
      setNotes(room.notes || '');
    }
  }, [room]);

  const surveyStatus = useMemo(() => {
    const base = computeRoomSurveyStatus(surveyDate, isAr);
    if (base.isExpired) {
      return {
        ...base,
        badgeClass: 'bg-rose-100 text-rose-800 border-rose-400',
      };
    }
    if (base.isWarning) {
      return {
        ...base,
        badgeClass: 'bg-amber-100 text-amber-900 border-amber-400',
      };
    }
    if (base.isValid) {
      return {
        ...base,
        badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-400',
      };
    }
    return {
      ...base,
      badgeClass: 'bg-slate-200 text-slate-800 border-slate-400',
    };
  }, [surveyDate, isAr]);

  const publicUrl = useMemo(() => getRoomPublicUrl(room?.id), [room?.id]);

  // Generate QR Code
  useEffect(() => {
    if (!room || !isOpen) return;
    let isMounted = true;
    const run = async () => {
      setIsGeneratingQr(true);
      const dataUrl = await generateRoomQrDataUrl(room, {
        number: roomNumber,
        device,
        surveyDate,
      });
      if (isMounted) {
        setQrDataUrl(dataUrl);
        setIsGeneratingQr(false);
      }
    };
    run();
    return () => {
      isMounted = false;
    };
  }, [room, isOpen, roomNumber, device, surveyDate]);

  if (!room || !isOpen) return null;

  const selectA4Preset = (presetId: StickerA4PresetId) => {
    setA4Preset(presetId);
    try {
      localStorage.setItem('room_sticker_a4_preset', presetId);
    } catch {}
    if (presetId !== 'custom') {
      const found = A4_STICKER_PRESETS.find((p) => p.id === presetId);
      if (found) {
        setCustomWidthMm(found.widthMm);
        setCustomHeightMm(found.heightMm);
        setCopiesCount(found.perPage);
        try {
          localStorage.setItem('room_sticker_custom_w', String(found.widthMm));
          localStorage.setItem('room_sticker_custom_h', String(found.heightMm));
        } catch {}
      }
    }
  };

  // Save changes to Firestore
  const handleSaveRoom = async () => {
    if (!room.id) return;
    setIsSaving(true);
    try {
      const payload = {
        number: roomNumber.trim(),
        device: device.trim(),
        surveyDate: surveyDate,
        notes: notes.trim(),
        updatedAt: Timestamp.now(),
      };
      await updateDoc(doc(db, 'room_reports', room.id), payload);
      if (onRoomUpdated) {
        onRoomUpdated({
          ...room,
          ...payload,
        });
      }
    } catch (e) {
      console.error('Error updating room in sticker modal:', e);
    } finally {
      setIsSaving(false);
    }
  };

  // Copy public link
  const handleCopyLink = () => {
    if (publicUrl && navigator.clipboard) {
      navigator.clipboard.writeText(publicUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  // Perform Print
  const handlePrint = () => {
    const count = printMode === 'thermal' ? 1 : Math.max(1, Math.min(48, copiesCount));
    const entries = Array.from({ length: count }, () => ({
      room,
      qrDataUrl,
      roomNumberOverride: roomNumber,
      deviceOverride: device,
      surveyDateOverride: surveyDate,
      notesOverride: notes,
    }));

    const activeW = printMode === 'a4' ? a4Geometry.widthMm : dimensions.width;
    const activeH = printMode === 'a4' ? a4Geometry.heightMm : dimensions.height;

    const html = buildFullRoomStickerPrintHtml({
      mode: printMode,
      title: `Room ${roomNumber} - Radiation Survey Label (${activeW}x${activeH}mm)`,
      entries,
      stickerTheme,
      qrScale,
      isAr,
      departmentName,
      a4Geometry,
      showCutGuides,
      thermalWidthMm: dimensions.width,
      thermalHeightMm: dimensions.height,
    });

    triggerHiddenIframePrint(html);
  };

  const isZebra = stickerTheme === 'zebra_bw';
  const a4PagesNeeded = Math.max(1, Math.ceil(copiesCount / a4Geometry.perPage));
  const activeDimLabel =
    printMode === 'a4'
      ? isAr
        ? `A4: ${a4Geometry.widthMm}×${a4Geometry.heightMm} مم`
        : `A4: ${a4Geometry.widthMm}×${a4Geometry.heightMm}mm`
      : isAr
      ? dimensions.labelAr
      : dimensions.labelEn;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-fade-in print:hidden">
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        dir={isAr ? 'rtl' : 'ltr'}
      >
        {/* Header Modal */}
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/40">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-500 flex items-center justify-center text-xl shadow-xs">
              <i className="fas fa-radiation"></i>
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                  {isAr ? 'طباعة ملصق وباركود المسح الإشعاعي للغرفة' : 'Room Radiation Survey Barcode Label'}
                </h2>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800">
                  {activeDimLabel}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isAr
                  ? 'ملصق مخصص للأبواب واللوحات الجدارية يفتح تقرير المسح (PDF) فوراً عند سحب الباركود بالهاتف'
                  : 'Door sign that opens the radiation survey PDF instantly when scanned by any phone'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white flex items-center justify-center transition-colors"
          >
            <i className="fas fa-times text-sm"></i>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1">
          {/* Controls Bar: Paper Mode, Theme, Sizing & QR */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 bg-slate-50 dark:bg-slate-800/50 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800">
            {/* 1. Paper Output Mode */}
            <div>
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1.5 flex items-center gap-1.5">
                <i className="fas fa-copy text-emerald-500"></i>
                {isAr ? 'نوع الورق والطباعة:' : 'Paper Output:'}
              </label>
              <div className="flex items-center gap-2">
                <select
                  value={printMode}
                  onChange={(e) => setPrintMode(e.target.value as 'thermal' | 'a4')}
                  className="flex-1 text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-800 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                >
                  <option value="thermal">{isAr ? 'طابعة حرارية (استيكر منفرد)' : 'Thermal Single Sticker'}</option>
                  <option value="a4">{isAr ? 'ورق A4 عادي (ملصقات متعددة)' : 'A4 Sticker Sheet'}</option>
                </select>

                {printMode === 'a4' && (
                  <div className="flex items-center gap-1 bg-white dark:bg-slate-900 px-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
                    <span className="text-[10px] text-slate-400 font-bold">{isAr ? 'نسخ:' : 'Qty:'}</span>
                    <input
                      type="number"
                      min={1}
                      max={48}
                      value={copiesCount}
                      onChange={(e) => setCopiesCount(Math.max(1, Math.min(48, parseInt(e.target.value, 10) || 1)))}
                      className="w-10 text-xs font-bold bg-transparent text-center text-slate-800 dark:text-white outline-none"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* 2. Thermal Size Preset (shown when thermal) or Info when A4 */}
            <div>
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1.5 flex items-center gap-1.5">
                <i className="fas fa-expand text-indigo-500"></i>
                {printMode === 'thermal'
                  ? isAr
                    ? 'حجم الرول الحراري:'
                    : 'Thermal Label Size:'
                  : isAr
                  ? 'مقاس الملصق المختار (A4):'
                  : 'Selected A4 Sticker Size:'}
              </label>
              {printMode === 'thermal' ? (
                <select
                  value={sizePreset}
                  onChange={(e) => {
                    const val = e.target.value as StickerSizePreset;
                    setSizePreset(val);
                    if (val !== 'custom') {
                      const [pw, ph] = val.split('x').map(Number);
                      if (pw && ph) {
                        setCustomWidthMm(pw);
                        setCustomHeightMm(ph);
                      }
                    }
                  }}
                  className="w-full text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-800 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                >
                  <option value="100x150">{isAr ? 'لافتة عملاقة 4×6 إنش (10×15 سم)' : 'Jumbo Wall Sign (100x150mm)'}</option>
                  <option value="100x140">{isAr ? 'لوحة جدارية موسعة (10×14 سم)' : 'Extended Wall Sign (100x140mm)'}</option>
                  <option value="100x100">{isAr ? 'لافتة مربعة للباب (10×10 سم)' : 'Square Door Sign (100x100mm)'}</option>
                  <option value="100x80">{isAr ? 'لافتة باب الغرفة (10×8 سم - موصى به)' : 'Door Sign (100x80mm - Recommended)'}</option>
                  <option value="100x70">{isAr ? 'لافتة عريضة (10×7 سم)' : 'Wide Door Sign (100x70mm)'}</option>
                  <option value="70x50">{isAr ? 'ملصق مدمج (7×5 سم)' : 'Compact Label (70x50mm)'}</option>
                  <option value="50x30">{isAr ? 'ملصق زيبرا قياسي (5×3 سم)' : 'Standard Zebra Label (50x30mm)'}</option>
                  <option value="custom">{isAr ? 'مقاس مخصص (تحديد العرض والطول)' : 'Custom Size (W × H)'}</option>
                </select>
              ) : (
                <div className="w-full text-xs font-mono font-black bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-indigo-600 dark:text-indigo-400 flex items-center justify-between">
                  <span>{`${(a4Geometry.widthMm / 10).toFixed(1)} × ${(a4Geometry.heightMm / 10).toFixed(1)} ${isAr ? 'سم' : 'cm'}`}</span>
                  <span className="text-[10px] font-sans font-bold text-emerald-600 dark:text-emerald-400">
                    {isAr
                      ? `${a4Geometry.perPage} في الورقة (${a4PagesNeeded} صفحة)`
                      : `${a4Geometry.perPage}/page (${a4PagesNeeded} p.)`}
                  </span>
                </div>
              )}
            </div>

            {/* 3. Visual Theme (Zebra B&W vs Color) */}
            <div>
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1.5 flex items-center gap-1.5">
                <i className="fas fa-palette text-amber-500"></i>
                {isAr ? 'نمط الطباعة والألوان:' : 'Print Style & Contrast:'}
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setStickerTheme('zebra_bw')}
                  className={`py-1.5 px-2.5 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 border ${
                    stickerTheme === 'zebra_bw'
                      ? 'bg-black text-white border-black shadow-xs'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <i className="fas fa-print"></i>
                  <span>{isAr ? 'أبيض وأسود حاد' : 'Pure B&W'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStickerTheme('color')}
                  className={`py-1.5 px-2.5 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 border ${
                    stickerTheme === 'color'
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <i className="fas fa-tint"></i>
                  <span>{isAr ? 'ألوان كاملة' : 'Full Color'}</span>
                </button>
              </div>
            </div>

            {/* A4 Layout Presets Grid (when A4 selected) */}
            {printMode === 'a4' && (
              <div className="col-span-1 md:col-span-3 pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <i className="fas fa-th-large text-indigo-600"></i>
                    {isAr ? 'تخطيط ورقة A4 (عدد الاستيكرات في الورقة للقص المظبوط):' : 'A4 Sheet Layout (Stickers per page):'}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {A4_STICKER_PRESETS.map((preset) => {
                    const active = a4Preset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => selectA4Preset(preset.id)}
                        className={`p-2 rounded-xl border text-start transition-all ${
                          active
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                        }`}
                      >
                        <div className="text-[11px] font-black leading-tight">
                          {isAr ? preset.labelAr : preset.labelEn}
                        </div>
                        <div className={`text-[9px] mt-0.5 font-mono ${active ? 'text-indigo-100' : 'text-slate-500'}`}>
                          {isAr ? preset.subAr : preset.subEn}
                        </div>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => selectA4Preset('custom')}
                    className={`p-2 rounded-xl border text-start transition-all ${
                      a4Preset === 'custom'
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                    }`}
                  >
                    <div className="text-[11px] font-black leading-tight">
                      {isAr ? 'مقاس يدوي مخصص' : 'Custom Size'}
                    </div>
                    <div className={`text-[9px] mt-0.5 font-mono ${a4Preset === 'custom' ? 'text-indigo-100' : 'text-slate-500'}`}>
                      {customWidthMm}×{customHeightMm} mm
                    </div>
                  </button>
                </div>

                {/* Custom inputs & Cut Guides checkbox */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  {a4Preset === 'custom' && (
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700">
                        <span className="text-[10px] font-bold text-slate-500">{isAr ? 'العرض (مم):' : 'W:'}</span>
                        <input
                          type="number"
                          min={25}
                          max={195}
                          value={customWidthMm}
                          onChange={(e) => {
                            const v = Math.max(25, Math.min(195, Number(e.target.value) || 25));
                            setCustomWidthMm(v);
                            try { localStorage.setItem('room_sticker_custom_w', String(v)); } catch {}
                          }}
                          className="w-14 text-xs font-mono font-black bg-transparent text-center text-slate-800 dark:text-white outline-none"
                        />
                      </div>
                      <span className="text-xs font-black text-slate-400">×</span>
                      <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700">
                        <span className="text-[10px] font-bold text-slate-500">{isAr ? 'الطول (مم):' : 'H:'}</span>
                        <input
                          type="number"
                          min={20}
                          max={280}
                          value={customHeightMm}
                          onChange={(e) => {
                            const v = Math.max(20, Math.min(280, Number(e.target.value) || 20));
                            setCustomHeightMm(v);
                            try { localStorage.setItem('room_sticker_custom_h', String(v)); } catch {}
                          }}
                          className="w-14 text-xs font-mono font-black bg-transparent text-center text-slate-800 dark:text-white outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <label className="inline-flex items-center gap-2 cursor-pointer select-none px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={showCutGuides}
                      onChange={(e) => setShowCutGuides(e.target.checked)}
                      className="w-4 h-4 rounded text-indigo-600"
                    />
                    <i className="fas fa-cut text-slate-500"></i>
                    <span>{isAr ? 'إظهار خطوط القص المتقطعة حول كل استيكر' : 'Show dashed cut guides around stickers'}</span>
                  </label>
                </div>
              </div>
            )}

            {/* Custom Width x Height Controls when thermal + custom size selected */}
            {printMode === 'thermal' && sizePreset === 'custom' && (
              <div className="col-span-1 md:col-span-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                  <i className="fas fa-ruler-combined text-indigo-500"></i>
                  <span>{isAr ? 'تحديد مقاس الملصق الحراري (العرض × الطول):' : 'Custom Sticker Dimensions (W × H):'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700">
                    <span className="text-[10px] font-bold text-slate-500">{isAr ? 'العرض (مم):' : 'W (mm):'}</span>
                    <input
                      type="number"
                      min={25}
                      max={195}
                      value={customWidthMm}
                      onChange={(e) => {
                        const v = Math.max(25, Math.min(195, Number(e.target.value) || 25));
                        setCustomWidthMm(v);
                        try { localStorage.setItem('room_sticker_custom_w', String(v)); } catch {}
                      }}
                      className="w-14 text-xs font-mono font-black bg-transparent text-center text-slate-800 dark:text-white outline-none"
                    />
                  </div>
                  <span className="text-xs font-black text-slate-400">×</span>
                  <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700">
                    <span className="text-[10px] font-bold text-slate-500">{isAr ? 'الطول (مم):' : 'H (mm):'}</span>
                    <input
                      type="number"
                      min={20}
                      max={280}
                      value={customHeightMm}
                      onChange={(e) => {
                        const v = Math.max(20, Math.min(280, Number(e.target.value) || 20));
                        setCustomHeightMm(v);
                        try { localStorage.setItem('room_sticker_custom_h', String(v)); } catch {}
                      }}
                      className="w-14 text-xs font-mono font-black bg-transparent text-center text-slate-800 dark:text-white outline-none"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 4. QR Code Size Scale Selector */}
            <div className="col-span-1 md:col-span-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                <i className="fas fa-qrcode text-amber-500"></i>
                <span>{isAr ? 'حجم الباركود (QR Code Size):' : 'QR Code Size Scale:'}</span>
              </div>
              <div className="inline-flex rounded-xl p-1 bg-slate-200/80 dark:bg-slate-800 gap-1.5">
                <button
                  type="button"
                  onClick={() => setQrScale('normal')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    qrScale === 'normal'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  {isAr ? 'عادي (26 مم)' : 'Normal (26mm)'}
                </button>
                <button
                  type="button"
                  onClick={() => setQrScale('large')}
                  className={`px-3 py-1 rounded-lg text-xs font-black transition-all flex items-center gap-1 ${
                    qrScale === 'large'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  <span>{isAr ? 'كبير (34 مم) ★ موصى به' : 'Large (34mm) ★ Recommended'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQrScale('xlarge')}
                  className={`px-3 py-1 rounded-lg text-xs font-black transition-all ${
                    qrScale === 'xlarge'
                      ? 'bg-black text-white dark:bg-amber-500 dark:text-black shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  {isAr ? 'عملاق (42 مم)' : 'Jumbo (42mm)'}
                </button>
              </div>
            </div>
          </div>

          {/* Real-Scale Visual Preview of the Room Sticker */}
          <div className="flex flex-col items-center">
            <div className="text-center mb-2 flex items-center gap-2">
              <span className="text-xs font-black text-slate-800 dark:text-slate-200">
                {isAr ? 'معاينة ملصق الغرفة:' : 'Room Sign Preview:'}
              </span>
              <span className="text-[10px] font-mono bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md text-slate-600 dark:text-slate-300 font-bold">
                {printMode === 'a4'
                  ? `${a4Geometry.widthMm}mm × ${a4Geometry.heightMm}mm`
                  : `${dimensions.width}mm × ${dimensions.height}mm`}
              </span>
            </div>

            {/* Render Preview Card */}
            <div
              className={`w-full max-w-[500px] rounded-3xl p-5 sm:p-6 transition-all duration-200 shadow-xl ${
                isZebra
                  ? 'bg-white text-black border-4 border-black'
                  : 'bg-white dark:bg-slate-900 border-2 border-indigo-100 dark:border-indigo-900/60 shadow-indigo-500/5'
              }`}
            >
              {/* Card Header */}
              <div
                className={`flex items-center justify-between pb-3 mb-3 border-b-2 ${
                  isZebra ? 'border-black' : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-9 h-9 flex items-center justify-center ${isZebra ? 'text-black' : 'text-amber-500'}`}>
                    <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor">
                      <circle cx="12" cy="12" r="2.8" />
                      <path d="M12 2a10 10 0 0 0-4.63 1.13l2.45 4.25a5 5 0 0 1 4.36 0l2.45-4.25A10 10 0 0 0 12 2zm-8.87 6.13a10 10 0 0 0 0 7.74l4.25-2.45a5 5 0 0 1 0-2.84L3.13 8.13zm17.74 0l-4.25 2.45a5 5 0 0 1 0 2.84l4.25 2.45a10 10 0 0 0 0-7.74zM8.37 16.62l-2.45 4.25A10 10 0 0 0 12 22a10 10 0 0 0 6.08-1.13l-2.45-4.25a5 5 0 0 1-7.26 0z" />
                    </svg>
                  </div>
                  <div>
                    <h3 className={`text-xs font-black uppercase ${isZebra ? 'text-black' : 'text-slate-900 dark:text-white'}`}>
                      {isAr ? 'مسح غرفة الإشعاع' : 'Radiation Room Survey'}
                    </h3>
                    <p className={`text-[11px] font-bold ${isZebra ? 'text-black' : 'text-slate-500 dark:text-slate-400'}`}>
                      {isAr ? 'شهادة ومسح إشعاعي معتمد للغرفة' : 'CERTIFIED RADIATION SURVEY & SAFETY'}
                    </p>
                  </div>
                </div>

                <span
                  className={`text-[10px] font-black px-2.5 py-1 rounded-lg border ${
                    isZebra
                      ? 'bg-black text-white border-black'
                      : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                  }`}
                >
                  ☢️ {isAr ? 'منطقة إشعاعية' : 'RADIATION AREA'}
                </span>
              </div>

              {/* Room Hero Box */}
              <div
                className={`flex items-center gap-4 p-3.5 rounded-2xl mb-3 border-2 ${
                  isZebra
                    ? 'border-black bg-white'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50'
                }`}
              >
                <div
                  className={`text-center px-4 py-1 border-inline-end-2 min-w-[100px] ${
                    isZebra ? 'border-black' : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <span className={`text-[10px] font-black block uppercase ${isZebra ? 'text-black' : 'text-slate-400'}`}>
                    {isAr ? 'رقم الغرفة' : 'ROOM #'}
                  </span>
                  <span className={`text-2xl font-black font-mono ${isZebra ? 'text-black' : 'text-indigo-600 dark:text-indigo-400'}`}>
                    {roomNumber || '—'}
                  </span>
                </div>

                <div className="flex-1 min-w-0">
                  <div className={`text-[10px] font-black uppercase ${isZebra ? 'text-black' : 'text-slate-400'}`}>
                    {isAr ? 'اسم الجهاز والمعدة الطبية' : 'MEDICAL EQUIPMENT'}
                  </div>
                  <div className={`text-sm font-black truncate ${isZebra ? 'text-black' : 'text-slate-900 dark:text-white'}`}>
                    {device}
                  </div>
                  {departmentName && (
                    <div className={`text-[11px] font-bold ${isZebra ? 'text-black' : 'text-slate-500'}`}>
                      {departmentName}
                    </div>
                  )}
                </div>
              </div>

              {/* Expiry Status Strip */}
              <div
                className={`flex items-center justify-between p-3 rounded-xl mb-3 border-2 ${
                  isZebra
                    ? 'border-black bg-white'
                    : surveyStatus.isExpired
                    ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-300'
                    : surveyStatus.isWarning
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-black">{isAr ? 'انتهاء صلاحية المسح:' : 'Survey Expiry:'}</span>
                  <span className="font-mono text-xs font-black">{surveyDate || (isAr ? 'غير محدد' : 'Not set')}</span>
                </div>
                <span
                  className={`text-[10px] font-black px-2.5 py-0.5 rounded-full border ${
                    isZebra
                      ? surveyStatus.isExpired
                        ? 'bg-black text-white border-black'
                        : 'bg-white text-black border-black'
                      : surveyStatus.badgeClass
                  }`}
                >
                  {surveyStatus.text}
                </span>
              </div>

              {/* Bottom Large QR Code and Room Survey Identity Panel */}
              <div className="flex items-stretch justify-between gap-3.5 pt-1">
                <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                  {/* Filled Room & Radiation Survey Identification Box */}
                  <div
                    className={`rounded-2xl border-2 overflow-hidden flex-1 flex flex-col justify-between ${
                      isZebra
                        ? 'border-black bg-white'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50'
                    }`}
                  >
                    <div
                      className={`px-3 py-1.5 flex items-center justify-between gap-2 flex-wrap ${
                        isZebra
                          ? 'bg-black text-white'
                          : 'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-300 border-b border-amber-200 dark:border-amber-800/60'
                      }`}
                    >
                      <span className="text-[10px] font-black tracking-wide">RADIATION SURVEY ROOM</span>
                      <span className="text-[10px] font-black">
                        {isAr ? 'تقرير المسح الإشعاعي للغرفة' : 'CERTIFIED ROOM REPORT'}
                      </span>
                    </div>

                    <div
                      className={`px-3 py-2 border-b border-dashed ${
                        isZebra ? 'border-black bg-white' : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60'
                      }`}
                    >
                      <div className={`text-sm font-black leading-tight ${isZebra ? 'text-black' : 'text-indigo-700 dark:text-indigo-400'}`}>
                        {isAr ? `غرفة: ${roomNumber || '—'}` : `ROOM: ${roomNumber || '—'}`}
                      </div>
                      <div className={`text-[11px] font-bold truncate mt-0.5 ${isZebra ? 'text-black' : 'text-slate-700 dark:text-slate-300'}`}>
                        {device || (isAr ? 'أجهزة الأشعة' : 'Radiology Unit')}
                      </div>
                    </div>

                    <div className="px-3 py-1.5">
                      <div className={`text-[11px] font-black ${isZebra ? 'text-black' : 'text-slate-900 dark:text-white'}`}>
                        {isAr ? 'امسح الباركود لفتح تقرير المسح الإشعاعي (PDF)' : 'SCAN QR TO OPEN RADIATION SURVEY REPORT'}
                      </div>
                      <div className={`text-[10px] font-bold mt-0.5 ${isZebra ? 'text-black' : 'text-slate-500 dark:text-slate-400'}`}>
                        {isAr
                          ? 'يفتح ملف الشهادة مباشرة · محمي برمز الدخول'
                          : 'Opens survey PDF · Protected by access passcode'}
                      </div>
                    </div>
                  </div>

                  {/* Linear Barcode representation */}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="flex gap-[2px] h-5 items-stretch">
                      {Array.from({ length: 24 }).map((_, i) => (
                        <div
                          key={i}
                          className={`${i % 3 === 0 ? 'w-[3px]' : 'w-[1.5px]'} ${
                            isZebra ? 'bg-black' : 'bg-slate-700 dark:bg-slate-300'
                          }`}
                        />
                      ))}
                    </div>
                    <div className={`text-[10px] font-mono font-bold ${isZebra ? 'text-black' : 'text-slate-600 dark:text-slate-400'}`}>
                      RAD-RM-{roomNumber}
                    </div>
                  </div>
                </div>

                {/* Big High-Contrast QR Code */}
                <div className="flex flex-col items-center">
                  <div
                    className={`${
                      qrScale === 'xlarge'
                        ? 'w-36 h-36'
                        : qrScale === 'large'
                        ? 'w-32 h-32'
                        : 'w-24 h-24'
                    } p-1.5 rounded-2xl bg-white border-2 flex items-center justify-center transition-all ${
                      isZebra ? 'border-black' : 'border-slate-300 dark:border-slate-700 shadow-md'
                    }`}
                  >
                    {isGeneratingQr ? (
                      <div className="w-6 h-6 border-2 border-black border-t-transparent animate-spin rounded-full" />
                    ) : (
                      <img src={qrDataUrl} alt="Room Survey QR" className="w-full h-full object-contain" />
                    )}
                  </div>
                  <span className={`text-[9px] font-black mt-1 ${isZebra ? 'text-black' : 'text-slate-400'}`}>
                    {isAr ? 'شهادة إلكترونية' : 'VERIFIED CERT'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Editable Data & Direct Link Section */}
          <div className="bg-slate-50 dark:bg-slate-800/40 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <i className="fas fa-edit text-indigo-500"></i>
                {isAr ? 'تعديل سريع لبيانات اللافتة وحفظها مباشرة:' : 'Quick Edit & Update:'}
              </span>
              <button
                type="button"
                onClick={handleSaveRoom}
                disabled={isSaving}
                className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 disabled:opacity-50"
              >
                <i className={`fas ${isSaving ? 'fa-spinner fa-spin' : 'fa-save'}`}></i>
                <span>{isAr ? 'حفظ التعديل' : 'Save'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">{isAr ? 'رقم الغرفة:' : 'Room Number:'}</label>
                <input
                  type="text"
                  value={roomNumber}
                  onChange={(e) => setRoomNumber(e.target.value)}
                  className="w-full text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-white outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">{isAr ? 'الجهاز / المعدة:' : 'Equipment:'}</label>
                <input
                  type="text"
                  value={device}
                  onChange={(e) => setDevice(e.target.value)}
                  className="w-full text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-white outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">{isAr ? 'تاريخ انتهاء المسح:' : 'Survey Expiry:'}</label>
                <input
                  type="date"
                  value={surveyDate}
                  onChange={(e) => setSurveyDate(e.target.value)}
                  className="w-full text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-white outline-none"
                />
              </div>
            </div>

            {/* Direct Public Link Actions */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                <i className="fas fa-lock text-amber-500"></i>
                <span>{isAr ? 'الرابط المباشر للتقرير (محمي برمز الدخول):' : 'Direct scan URL (Passcode protected):'}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 font-bold hover:bg-slate-100 transition flex items-center gap-1 text-xs"
                >
                  <i className={`fas ${copiedLink ? 'fa-check text-emerald-500' : 'fa-copy'}`}></i>
                  <span>{copiedLink ? (isAr ? 'تم النسخ!' : 'Copied!') : isAr ? 'نسخ الرابط' : 'Copy'}</span>
                </button>
                {publicUrl && (
                  <a
                    href={publicUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 font-bold hover:bg-indigo-100 transition flex items-center gap-1 text-xs"
                  >
                    <i className="fas fa-external-link-alt"></i>
                    <span>{isAr ? 'تجربة فتح الرابط' : 'Test Open'}</span>
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Zebra Printer Setup Guide Collapsible */}
          <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/50 rounded-2xl p-3.5">
            <button
              type="button"
              onClick={() => setShowZebraGuide(!showZebraGuide)}
              className="w-full flex items-center justify-between text-amber-900 dark:text-amber-200 text-xs font-bold"
            >
              <div className="flex items-center gap-2">
                <i className="fas fa-info-circle text-amber-600"></i>
                <span>
                  {isAr ? 'إرشادات وضبط طابعات Zebra الحرارية للحصول على أعلى وضوح' : 'Zebra Thermal Printer Best Clarity Guide'}
                </span>
              </div>
              <i className={`fas fa-chevron-${showZebraGuide ? 'up' : 'down'}`}></i>
            </button>

            {showZebraGuide && (
              <div className="mt-3 pt-3 border-t border-amber-200/60 dark:border-amber-900/60 text-xs text-amber-800 dark:text-amber-300 space-y-2">
                <p>
                  <strong>1. درجة الحرق والغمقان (Darkness):</strong> اضبطها بين <strong>20 و 24</strong> من إعدادات الطابعة للطباعة بلون أسود فاحم دون أي ضبابية.
                </p>
                <p>
                  <strong>2. سرعة الطباعة (Print Speed):</strong> اخفض السرعة إلى <strong>2.0 أو 3.0 بوصة/ثانية (IPS)</strong> لإتاحة الوقت للرأس الحراري لطباعة الباركود بدقة عالية.
                </p>
                <p>
                  <strong>3. نوع الورق (Media Type):</strong> اختر <strong>Direct Thermal</strong> إذا كان الورق حرارياً، أو <strong>Thermal Transfer</strong> في حال استخدام شريط ريبون.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer Actions */}
        <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-800/60 gap-3">
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs hover:bg-slate-100 transition"
          >
            {isAr ? 'إغلاق' : 'Close'}
          </button>

          <button
            onClick={handlePrint}
            className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs shadow-lg shadow-indigo-600/30 hover:shadow-indigo-600/50 transition active:scale-95 flex items-center gap-2"
          >
            <i className="fas fa-print"></i>
            <span>
              {printMode === 'a4'
                ? isAr
                  ? `طباعة A4 (${copiesCount} نسخة / ${a4Geometry.perPage} في الورقة)`
                  : `Print A4 (${copiesCount} copies / ${a4Geometry.perPage} per sheet)`
                : isAr
                ? `طباعة لافتة الغرفة الآن (${dimensions.width}×${dimensions.height} مم)`
                : 'Print Label Now'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default RoomStickerModal;
