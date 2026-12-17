import React, { useState, useEffect, useMemo } from 'react';
import { DeviceItem, getDaysRemaining } from './deviceTypes';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../../firebaseData';
import {
  A4_STICKER_PRESETS,
  StickerA4PresetId,
  StickerTheme,
  buildFullStickerPrintHtml,
  computeA4GridGeometry,
  computeDeviceAge,
  generateDeviceQrPair,
  triggerHiddenIframePrint,
} from './stickerHtmlGenerator';

interface DeviceStickerModalProps {
  device: DeviceItem;
  isOpen: boolean;
  onClose: () => void;
  isAr: boolean;
  onDeviceUpdated?: (updated: DeviceItem) => void;
}

export const DeviceStickerModal: React.FC<DeviceStickerModalProps> = ({
  device,
  isOpen,
  onClose,
  isAr,
  onDeviceUpdated,
}) => {
  // Editable fields in preview
  const [roomNumber, setRoomNumber] = useState<string>(device.roomNumber || device.room || '');
  const [installDate, setInstallDate] = useState<string>(device.installDate || '');
  const [isSavingRoom, setIsSavingRoom] = useState(false);

  // Print mode: 'thermal' (70x50mm exact single label) or 'a4' (sheet with layout presets or custom size labels)
  const [printMode, setPrintMode] = useState<'thermal' | 'a4'>('thermal');
  const [a4Preset, setA4Preset] = useState<StickerA4PresetId>(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('device_sticker_a4_preset') : null;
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

  // Custom A4 sticker dimensions in mm
  const [a4WidthMm, setA4WidthMm] = useState<number>(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('device_sticker_a4_w') : null;
    const n = saved ? parseFloat(saved) : 185;
    return Number.isFinite(n) && n >= 25 && n <= 195 ? n : 185;
  });
  const [a4HeightMm, setA4HeightMm] = useState<number>(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('device_sticker_a4_h') : null;
    const n = saved ? parseFloat(saved) : 86;
    return Number.isFinite(n) && n >= 20 && n <= 280 ? n : 86;
  });
  const [showCutGuides, setShowCutGuides] = useState<boolean>(true);

  // Visual theme: 'zebra_bw' (pure 100% monochrome black for Zebra / thermal printers) or 'color' (standard colored)
  const [stickerTheme, setStickerTheme] = useState<StickerTheme>('zebra_bw');
  const [copiesCount, setCopiesCount] = useState<number>(3);
  const [showZebraGuide, setShowZebraGuide] = useState<boolean>(true);

  // Generated QR codes (Data URLs)
  const [ppmQrUrl, setPpmQrUrl] = useState<string>('');
  const [qcQrUrl, setQcQrUrl] = useState<string>('');
  const [isGeneratingQr, setIsGeneratingQr] = useState<boolean>(true);

  // Sync state when device changes
  useEffect(() => {
    if (device) {
      setRoomNumber(device.roomNumber || device.room || '');
      setInstallDate(device.installDate || '');
    }
  }, [device]);

  const deviceAge = useMemo(() => computeDeviceAge(installDate, isAr), [installDate, isAr]);

  const a4Geometry = useMemo(
    () => computeA4GridGeometry(a4Preset, a4WidthMm, a4HeightMm, showCutGuides),
    [a4Preset, a4WidthMm, a4HeightMm, showCutGuides]
  );

  // Generate QR codes for PPM and QC
  useEffect(() => {
    let isMounted = true;
    const generateQrs = async () => {
      setIsGeneratingQr(true);
      try {
        const { ppmQrUrl: p, qcQrUrl: q } = await generateDeviceQrPair(device, roomNumber);
        if (isMounted) {
          setPpmQrUrl(p);
          setQcQrUrl(q);
          setIsGeneratingQr(false);
        }
      } catch (err) {
        console.error('Error generating sticker QR codes:', err);
        if (isMounted) setIsGeneratingQr(false);
      }
    };

    generateQrs();
    return () => {
      isMounted = false;
    };
  }, [device, roomNumber]);

  const selectA4Preset = (presetId: StickerA4PresetId) => {
    setA4Preset(presetId);
    try {
      localStorage.setItem('device_sticker_a4_preset', presetId);
    } catch {}
    if (presetId !== 'custom') {
      const found = A4_STICKER_PRESETS.find((p) => p.id === presetId);
      if (found) {
        setA4WidthMm(found.widthMm);
        setA4HeightMm(found.heightMm);
        setCopiesCount(found.perPage);
        try {
          localStorage.setItem('device_sticker_a4_w', String(found.widthMm));
          localStorage.setItem('device_sticker_a4_h', String(found.heightMm));
        } catch {}
      }
    }
  };

  // Save room number directly to device in Firestore if updated
  const handleSaveRoomNumber = async () => {
    if (!device.id) return;
    setIsSavingRoom(true);
    try {
      await updateDoc(doc(db, 'inventory_devices', device.id), {
        roomNumber: roomNumber.trim(),
        installDate: installDate,
      });
      if (onDeviceUpdated) {
        onDeviceUpdated({
          ...device,
          roomNumber: roomNumber.trim(),
          installDate: installDate,
        });
      }
    } catch (e) {
      console.error('Error saving room number:', e);
    } finally {
      setIsSavingRoom(false);
    }
  };

  const ppmRemaining = getDaysRemaining(device.maintDate);
  const qcRemaining = getDaysRemaining(device.qualDate);

  // Safe Print Execution via Hidden Iframe (Bypasses all popup blockers)
  const handlePrint = () => {
    handleSaveRoomNumber();

    const count = printMode === 'thermal' ? 1 : Math.max(1, Math.min(60, copiesCount));
    const entries = Array.from({ length: count }, () => ({
      device,
      ppmQrUrl,
      qcQrUrl,
      roomOverride: roomNumber,
      installDateOverride: installDate,
    }));

    const html = buildFullStickerPrintHtml({
      mode: printMode,
      title: `${device.name} - Asset Label (${printMode === 'a4' ? `${a4Geometry.widthMm}x${a4Geometry.heightMm}mm` : '70x50mm'})`,
      entries,
      stickerTheme,
      isAr,
      a4Geometry,
      showCutGuides,
    });

    triggerHiddenIframePrint(html);
  };

  if (!isOpen) return null;

  const isPpmOverdue = ppmRemaining !== null && ppmRemaining <= 0;
  const isQcOverdue = qcRemaining !== null && qcRemaining <= 0;
  const a4PagesNeeded = Math.max(1, Math.ceil(copiesCount / a4Geometry.perPage));

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in print:hidden">
      <div
        className="bg-white dark:bg-slate-900 w-full max-w-2xl rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[95vh] transition-all"
        onClick={(e) => e.stopPropagation()}
        dir={isAr ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-blue-600 via-cyan-600 to-sky-700 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-lg shadow-inner">
              <i className="fas fa-tag"></i>
            </div>
            <div>
              <h3 className="text-base font-black leading-tight">
                {isAr ? 'طباعة ملصق الجهاز الطبي (حراري / A4)' : 'Print Medical Equipment Label (Thermal / A4)'}
              </h3>
              <p className="text-xs text-sky-100 font-medium mt-0.5">
                {isAr
                  ? 'ملصق معتمد لتعريف الأجهزة بالأشعة متضمن الباركود لتقارير PPM و QA'
                  : 'Certified radiology equipment tag with PPM & QA report barcodes'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition-colors text-sm"
          >
            <i className="fas fa-times"></i>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5">
          {/* Controls Bar: Quick Edit of Room # & Install Date */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-slate-700 dark:text-slate-300 flex items-center gap-2">
                <i className="fas fa-sliders-h text-blue-600"></i>
                {isAr ? 'تخصيص بيانات الملصق قبل الطباعة:' : 'Customize label data before printing:'}
              </span>
              <span className="text-[11px] font-bold text-slate-500 bg-white dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
                {printMode === 'a4'
                  ? isAr
                    ? `A4: ${a4Geometry.widthMm}×${a4Geometry.heightMm} مم`
                    : `A4: ${a4Geometry.widthMm}×${a4Geometry.heightMm}mm`
                  : isAr
                  ? 'المقاس: 70 × 50 مم'
                  : 'Dimensions: 70mm × 50mm'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Room Number Input */}
              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                  <i className="fas fa-door-open text-blue-500 mr-1 ml-1"></i>
                  {isAr ? 'رقم / اسم الغرفة (Room #)' : 'Room Number'}
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={roomNumber}
                    onChange={(e) => setRoomNumber(e.target.value)}
                    placeholder={isAr ? 'مثال: غرفة 104 أو أشعة مقطعية' : 'e.g. Room 104'}
                    className="w-full text-xs font-bold p-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-blue-500"
                  />
                  {roomNumber !== (device.roomNumber || device.room || '') && (
                    <button
                      onClick={handleSaveRoomNumber}
                      disabled={isSavingRoom}
                      className="absolute left-2 rtl:left-2 rtl:right-auto ltr:right-2 ltr:left-auto top-2 px-2 py-1 bg-emerald-600 text-white text-[10px] font-black rounded-lg hover:bg-emerald-700 shadow-sm transition-all"
                    >
                      {isSavingRoom ? <i className="fas fa-spinner fa-spin"></i> : isAr ? 'حفظ للجهاز' : 'Save'}
                    </button>
                  )}
                </div>
              </div>

              {/* Install Date Input */}
              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                  <i className="fas fa-calendar-alt text-cyan-500 mr-1 ml-1"></i>
                  {isAr ? 'تاريخ تركيب الجهاز' : 'Installation Date'}
                </label>
                <input
                  type="date"
                  value={installDate}
                  onChange={(e) => setInstallDate(e.target.value)}
                  className="w-full text-xs font-bold p-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            {/* Quick summary badges */}
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200 dark:border-slate-700/60 text-[11px]">
              <span className="font-bold text-slate-500 dark:text-slate-400">
                {isAr ? 'عمر الجهاز المحسوب:' : 'Calculated age:'}{' '}
                <strong className="text-teal-600 dark:text-teal-400">{deviceAge}</strong>
              </span>
              <span className="text-slate-300">•</span>
              <span className="font-bold text-slate-500 dark:text-slate-400">
                {isAr ? 'انتهاء PPM:' : 'PPM Expiry:'}{' '}
                <strong className={isPpmOverdue ? 'text-rose-600' : 'text-blue-600'}>
                  {device.maintDate || (isAr ? 'غير مسجل' : 'N/A')}
                </strong>
              </span>
              <span className="text-slate-300">•</span>
              <span className="font-bold text-slate-500 dark:text-slate-400">
                {isAr ? 'انتهاء QA:' : 'QA Expiry:'}{' '}
                <strong className={isQcOverdue ? 'text-rose-600' : 'text-purple-600'}>
                  {device.enableQA ? device.qualDate || (isAr ? 'غير مسجل' : 'N/A') : isAr ? 'معفى' : 'N/A'}
                </strong>
              </span>
            </div>
          </div>

          {/* Real-Scale Visual Preview of the 7cm x 5cm Sticker */}
          <div className="flex flex-col items-center">
            <div className="text-center mb-2">
              <span className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center justify-center gap-2">
                <i
                  className={`fas ${
                    stickerTheme === 'zebra_bw' ? 'fa-barcode text-slate-900 dark:text-white' : 'fa-eye text-blue-600'
                  }`}
                ></i>
                {isAr
                  ? stickerTheme === 'zebra_bw'
                    ? 'معاينة ملصق زيبرا الحراري (أبيض وأسود 100% عالي التباين)'
                    : 'معاينة الملصق المطبوع'
                  : stickerTheme === 'zebra_bw'
                  ? 'Zebra Thermal Preview (100% Monochrome Black & White)'
                  : 'Print Preview'}
              </span>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                {stickerTheme === 'zebra_bw'
                  ? isAr
                    ? 'خطوط سوداء مصمتة بدون تدرجات رمادية لضمان وضوح فائق ومنع البهتان على طابعات Zebra'
                    : 'Pure solid black fonts without gray dithering for razor-sharp legibility on thermal printheads'
                  : isAr
                  ? 'تصميم ملون مناسب للطابعات العادية أو ورق ملصقات A4'
                  : 'Full color design suitable for laser/inkjet and A4 sticker sheets'}
              </p>
            </div>

            {/* Sticker Preview Box */}
            <div className="relative p-2 bg-slate-200 dark:bg-slate-800 rounded-2xl shadow-inner border border-slate-300 dark:border-slate-700">
              <div
                className={`bg-white text-slate-900 rounded-[10px] shadow-xl overflow-hidden p-3 flex flex-col justify-between transition-all ${
                  stickerTheme === 'zebra_bw' ? 'border-2 border-black' : 'border-2 border-sky-600'
                }`}
                style={{
                  width: '380px',
                  height: '270px',
                  boxSizing: 'border-box',
                }}
              >
                {/* Header */}
                <div
                  className={`flex items-center justify-between pb-1.5 mb-1 ${
                    stickerTheme === 'zebra_bw' ? 'border-b-2 border-black' : 'border-b border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <img
                      src="/old-logo.png"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = '/logo.png';
                      }}
                      alt="Logo"
                      className={`h-6 w-auto object-contain ${
                        stickerTheme === 'zebra_bw' ? 'grayscale contrast-200' : ''
                      }`}
                    />
                    <div>
                      <div
                        className={`text-[9px] font-black leading-tight uppercase ${
                          stickerTheme === 'zebra_bw' ? 'text-black' : 'text-sky-800'
                        }`}
                      >
                        {isAr
                          ? 'مستشفى الجدعاني - حي الصفا - بطاقة تعريف الجهاز'
                          : 'AL JEDAANI HOSPITAL - AL SAFA - DEVICE TAG'}
                      </div>
                      <div
                        className={`text-[8px] font-bold ${
                          stickerTheme === 'zebra_bw' ? 'text-black' : 'text-slate-500'
                        }`}
                      >
                        {isAr ? 'قسم الأشعة والتصوير الطبي' : 'Radiology & Medical Imaging'}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-[8px] font-black px-1.5 py-0.5 rounded ${
                      stickerTheme === 'zebra_bw'
                        ? 'bg-black text-white'
                        : 'bg-sky-50 text-sky-800 border border-sky-200'
                    }`}
                  >
                    {device.category || 'ASSET'}
                  </span>
                </div>

                {/* Device Name, SN, Room, Age */}
                <div className="space-y-1 mb-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <h4 className="text-xs font-black text-black truncate flex-1">{device.name}</h4>
                    <span
                      className={`font-mono text-[9px] font-black px-1.5 py-0.5 rounded whitespace-nowrap ${
                        stickerTheme === 'zebra_bw'
                          ? 'bg-white text-black border-2 border-black'
                          : 'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      SN: {device.serial || 'N/A'}
                    </span>
                  </div>

                  <div
                    className={`grid grid-cols-3 gap-1 rounded-lg p-1.5 text-[10px] ${
                      stickerTheme === 'zebra_bw'
                        ? 'bg-white border-2 border-black'
                        : 'bg-slate-50 border border-slate-200'
                    }`}
                  >
                    <div
                      className={`px-1 ${
                        stickerTheme === 'zebra_bw'
                          ? 'border-l-2 rtl:border-l-0 rtl:border-r-2 border-black'
                          : 'border-l rtl:border-l-0 rtl:border-r border-slate-200'
                      }`}
                    >
                      <span
                        className={`text-[7.5px] font-black block uppercase ${
                          stickerTheme === 'zebra_bw' ? 'text-black' : 'text-slate-400'
                        }`}
                      >
                        {isAr ? 'الغرفة' : 'Room'}
                      </span>
                      <span
                        className={`font-black truncate block text-[11px] ${
                          stickerTheme === 'zebra_bw' ? 'text-black' : 'text-sky-700'
                        }`}
                      >
                        {roomNumber || (isAr ? 'غير محدد' : 'N/A')}
                      </span>
                    </div>

                    <div
                      className={`px-1 ${
                        stickerTheme === 'zebra_bw'
                          ? 'border-l-2 rtl:border-l-0 rtl:border-r-2 border-black'
                          : 'border-l rtl:border-l-0 rtl:border-r border-slate-200'
                      }`}
                    >
                      <span
                        className={`text-[7.5px] font-black block uppercase ${
                          stickerTheme === 'zebra_bw' ? 'text-black' : 'text-slate-400'
                        }`}
                      >
                        {isAr ? 'تاريخ التركيب' : 'Install'}
                      </span>
                      <span className="font-mono font-black text-black truncate block text-[11px]">
                        {installDate || '—'}
                      </span>
                    </div>

                    <div className="px-1">
                      <span
                        className={`text-[7.5px] font-black block uppercase ${
                          stickerTheme === 'zebra_bw' ? 'text-black' : 'text-slate-400'
                        }`}
                      >
                        {isAr ? 'عمر الجهاز' : 'Age'}
                      </span>
                      <span
                        className={`font-black truncate block text-[11px] ${
                          stickerTheme === 'zebra_bw' ? 'text-black' : 'text-teal-700'
                        }`}
                      >
                        {deviceAge}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom Inspection Columns (PPM & QA with Barcodes) */}
                <div className="grid grid-cols-2 gap-2 flex-1 pt-0.5">
                  {/* PPM Column */}
                  <div
                    className={`rounded-lg p-1.5 flex flex-col justify-between gap-1 ${
                      stickerTheme === 'zebra_bw'
                        ? 'border-2 border-black bg-white'
                        : 'border border-sky-200 bg-sky-50/70'
                    }`}
                  >
                    <div
                      className={`flex items-center justify-between pb-0.5 ${
                        stickerTheme === 'zebra_bw' ? 'border-b-2 border-black' : 'border-b border-sky-200/80'
                      }`}
                    >
                      <span
                        className={`text-[8.5px] font-black ${
                          stickerTheme === 'zebra_bw' ? 'text-black' : 'text-sky-900'
                        }`}
                      >
                        {isAr ? 'الصيانة PPM' : 'PPM Maint.'}
                      </span>
                      <span
                        className={`text-[7px] font-black px-1 rounded ${
                          stickerTheme === 'zebra_bw'
                            ? isPpmOverdue
                              ? 'bg-black text-white'
                              : 'border border-black bg-white text-black'
                            : isPpmOverdue
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {device.maintDate ? (isPpmOverdue ? (isAr ? 'منتهي' : 'Due') : isAr ? 'سارٍ' : 'Valid') : '—'}
                      </span>
                    </div>

                    <div
                      className={`rounded px-1.5 py-0.5 text-center ${
                        stickerTheme === 'zebra_bw'
                          ? 'border-2 border-black bg-white'
                          : isPpmOverdue
                          ? 'bg-rose-50 border border-rose-300'
                          : 'bg-white border border-sky-200'
                      }`}
                    >
                      <span
                        className={`text-[6.5px] font-black block leading-none mb-0.5 ${
                          stickerTheme === 'zebra_bw' ? 'text-black' : 'text-slate-500'
                        }`}
                      >
                        {isAr ? 'انتهاء الصلاحية' : 'EXPIRY DATE'}
                      </span>
                      <span
                        className={`font-mono text-[14px] font-black leading-none tracking-tight block ${
                          stickerTheme === 'zebra_bw'
                            ? 'text-black'
                            : isPpmOverdue
                            ? 'text-rose-600'
                            : 'text-slate-900'
                        }`}
                      >
                        {device.maintDate || (isAr ? 'غير مسجل' : 'N/A')}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-[7px] font-black leading-tight flex-1 ${
                          stickerTheme === 'zebra_bw' ? 'text-black' : 'text-sky-700'
                        }`}
                      >
                        <i className="fas fa-qrcode ml-0.5 mr-0.5"></i>
                        {isAr ? 'امسح لتقرير PPM' : 'Scan PPM'}
                      </span>

                      <div
                        className={`w-11 h-11 bg-white rounded p-0.5 flex items-center justify-center shadow-xs shrink-0 ${
                          stickerTheme === 'zebra_bw' ? 'border-2 border-black' : 'border border-slate-300'
                        }`}
                      >
                        {isGeneratingQr ? (
                          <i className="fas fa-spinner fa-spin text-slate-800 text-xs"></i>
                        ) : (
                          <img src={ppmQrUrl} alt="PPM QR" className="w-full h-full object-contain" />
                        )}
                      </div>
                    </div>
                  </div>

                  {/* QA Column */}
                  <div
                    className={`rounded-lg p-1.5 flex flex-col justify-between gap-1 ${
                      stickerTheme === 'zebra_bw'
                        ? 'border-2 border-black bg-white'
                        : 'border border-purple-200 bg-purple-50/70'
                    }`}
                  >
                    <div
                      className={`flex items-center justify-between pb-0.5 ${
                        stickerTheme === 'zebra_bw' ? 'border-b-2 border-black' : 'border-b border-purple-200/80'
                      }`}
                    >
                      <span
                        className={`text-[8.5px] font-black ${
                          stickerTheme === 'zebra_bw' ? 'text-black' : 'text-purple-900'
                        }`}
                      >
                        {isAr ? 'الجودة QA' : 'Quality QA'}
                      </span>
                      <span
                        className={`text-[7px] font-black px-1 rounded ${
                          stickerTheme === 'zebra_bw'
                            ? isQcOverdue
                              ? 'bg-black text-white'
                              : 'border border-black bg-white text-black'
                            : isQcOverdue
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-purple-100 text-purple-700'
                        }`}
                      >
                        {device.enableQA
                          ? device.qualDate
                            ? isQcOverdue
                              ? isAr
                                ? 'منتهي'
                                : 'Due'
                              : isAr
                              ? 'سارٍ'
                              : 'Valid'
                            : '—'
                          : isAr
                          ? 'معفى'
                          : 'Exempt'}
                      </span>
                    </div>

                    <div
                      className={`rounded px-1.5 py-0.5 text-center ${
                        stickerTheme === 'zebra_bw'
                          ? 'border-2 border-black bg-white'
                          : isQcOverdue
                          ? 'bg-rose-50 border border-rose-300'
                          : 'bg-white border border-purple-200'
                      }`}
                    >
                      <span
                        className={`text-[6.5px] font-black block leading-none mb-0.5 ${
                          stickerTheme === 'zebra_bw' ? 'text-black' : 'text-slate-500'
                        }`}
                      >
                        {isAr ? 'انتهاء الصلاحية' : 'EXPIRY DATE'}
                      </span>
                      <span
                        className={`font-mono text-[14px] font-black leading-none tracking-tight block ${
                          stickerTheme === 'zebra_bw'
                            ? 'text-black'
                            : isQcOverdue
                            ? 'text-rose-600'
                            : 'text-slate-900'
                        }`}
                      >
                        {device.enableQA ? device.qualDate || (isAr ? 'غير مسجل' : 'N/A') : isAr ? 'غير مفعل' : 'Disabled'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-[7px] font-black leading-tight flex-1 ${
                          stickerTheme === 'zebra_bw' ? 'text-black' : 'text-purple-700'
                        }`}
                      >
                        <i className="fas fa-qrcode ml-0.5 mr-0.5"></i>
                        {isAr ? 'امسح لتقرير QA' : 'Scan QA'}
                      </span>

                      <div
                        className={`w-11 h-11 bg-white rounded p-0.5 flex items-center justify-center shadow-xs shrink-0 ${
                          stickerTheme === 'zebra_bw' ? 'border-2 border-black' : 'border border-slate-300'
                        }`}
                      >
                        {isGeneratingQr ? (
                          <i className="fas fa-spinner fa-spin text-slate-800 text-xs"></i>
                        ) : (
                          <img src={qcQrUrl} alt="QA QR" className="w-full h-full object-contain" />
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Style & Printer Configuration Controls */}
          <div className="space-y-2.5">
            {/* 1. Theme Style Selector (Zebra Monochrome vs Color) */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20">
              <div className="flex items-center gap-2">
                <i className="fas fa-palette text-amber-600 dark:text-amber-400 text-sm"></i>
                <span className="text-xs font-black text-slate-800 dark:text-slate-200">
                  {isAr ? 'نمط وضوح الطباعة:' : 'Print Style & Theme:'}
                </span>
              </div>
              <div className="inline-flex rounded-xl p-1 bg-slate-200 dark:bg-slate-700 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setStickerTheme('zebra_bw')}
                  className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
                    stickerTheme === 'zebra_bw'
                      ? 'bg-slate-900 text-white shadow-sm ring-1 ring-white/20'
                      : 'text-slate-700 dark:text-slate-300 hover:text-slate-900'
                  }`}
                >
                  <i className="fas fa-print text-amber-400"></i>
                  <span>{isAr ? 'أبيض وأسود Zebra (أسود نقي 100%)' : 'Zebra Monochrome (Pure B&W)'}</span>
                  <span className="text-[9px] bg-amber-500 text-black px-1 rounded font-black ml-1">
                    {isAr ? 'موصى به' : 'Best'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setStickerTheme('color')}
                  className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
                    stickerTheme === 'color'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-700 dark:text-slate-300 hover:text-slate-900'
                  }`}
                >
                  <i className="fas fa-palette text-sky-200"></i>
                  <span>{isAr ? 'نمط ملون (طابعات عادية)' : 'Full Color'}</span>
                </button>
              </div>
            </div>

            {/* 2. Paper / Media Mode Selector */}
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    {isAr ? 'حجم الورق والمقاس:' : 'Paper Size:'}
                  </span>
                  <div className="inline-flex rounded-xl p-1 bg-slate-200 dark:bg-slate-700">
                    <button
                      type="button"
                      onClick={() => setPrintMode('thermal')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${
                        printMode === 'thermal'
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                      }`}
                    >
                      <i className="fas fa-receipt mr-1 ml-1"></i>
                      {isAr ? 'رول حراري (7×5 سم فردي)' : 'Thermal Roll (70×50mm)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrintMode('a4')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${
                        printMode === 'a4'
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                      }`}
                    >
                      <i className="fas fa-copy mr-1 ml-1"></i>
                      {isAr ? 'ورقة A4 (ملصقات متعددة)' : 'A4 Sticker Sheet'}
                    </button>
                  </div>
                </div>

                {printMode === 'a4' && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-500">
                      {isAr ? 'إجمالي النسخ:' : 'Total copies:'}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={copiesCount}
                      onChange={(e) => setCopiesCount(Math.max(1, Math.min(60, parseInt(e.target.value, 10) || 1)))}
                      className="w-16 p-1.5 text-center rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-black text-slate-900 dark:text-white outline-none focus:border-blue-500"
                    />
                  </div>
                )}
              </div>

              {printMode === 'a4' && (
                <div className="pt-2.5 border-t border-slate-200 dark:border-slate-700/70 space-y-3">
                  {/* Quick A4 Stickers-per-page Presets */}
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                        <i className="fas fa-th-large text-blue-600"></i>
                        {isAr ? 'عدد الاستيكرات في ورقة A4 (للقص المظبوط):' : 'Stickers per A4 Page (Cut-ready layouts):'}
                      </span>
                      <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-lg border border-emerald-200 dark:border-emerald-800">
                        {isAr
                          ? `${a4Geometry.perPage} في الورقة (${a4PagesNeeded} صفحة)`
                          : `${a4Geometry.perPage}/page (${a4PagesNeeded} page${a4PagesNeeded > 1 ? 's' : ''})`}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {A4_STICKER_PRESETS.map((preset) => {
                        const active = a4Preset === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => selectA4Preset(preset.id)}
                            className={`p-2 rounded-xl border text-start transition-all ${
                              active
                                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-blue-400'
                            }`}
                          >
                            <div className="text-[11px] font-black leading-tight">
                              {isAr ? preset.labelAr : preset.labelEn}
                            </div>
                            <div
                              className={`text-[9px] mt-0.5 font-mono ${
                                active ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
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
                            ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-blue-400'
                        }`}
                      >
                        <div className="text-[11px] font-black leading-tight">
                          {isAr ? 'مقاس يدوي مخصص' : 'Custom Size'}
                        </div>
                        <div
                          className={`text-[9px] mt-0.5 font-mono ${
                            a4Preset === 'custom' ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {a4WidthMm}×{a4HeightMm} mm
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Custom Dimensions + Cut Guides toggle */}
                  <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
                    {a4Preset === 'custom' && (
                      <div className="flex items-end gap-2">
                        <div>
                          <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                            {isAr ? 'العرض (مم):' : 'Width (mm):'}
                          </label>
                          <input
                            type="number"
                            min={25}
                            max={195}
                            value={a4WidthMm}
                            onChange={(e) => {
                              const v = Math.max(25, Math.min(195, Number(e.target.value) || 25));
                              setA4WidthMm(v);
                              try {
                                localStorage.setItem('device_sticker_a4_w', String(v));
                              } catch {}
                            }}
                            className="w-20 p-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-mono font-black text-slate-900 dark:text-white outline-none focus:border-blue-500"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                            {isAr ? 'الطول (مم):' : 'Height (mm):'}
                          </label>
                          <input
                            type="number"
                            min={20}
                            max={280}
                            value={a4HeightMm}
                            onChange={(e) => {
                              const v = Math.max(20, Math.min(280, Number(e.target.value) || 20));
                              setA4HeightMm(v);
                              try {
                                localStorage.setItem('device_sticker_a4_h', String(v));
                              } catch {}
                            }}
                            className="w-20 p-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-mono font-black text-slate-900 dark:text-white outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>
                    )}

                    <label className="inline-flex items-center gap-2 cursor-pointer select-none px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={showCutGuides}
                        onChange={(e) => setShowCutGuides(e.target.checked)}
                        className="w-4 h-4 rounded text-blue-600"
                      />
                      <i className="fas fa-cut text-slate-500"></i>
                      <span>{isAr ? 'إظهار خطوط القص المتقطعة حول كل استيكر' : 'Show dashed cut guides around stickers'}</span>
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* 3. Zebra Printer Optimization & Troubleshooting Guide */}
            <div className="rounded-2xl border border-amber-300 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/20 p-3 text-xs">
              <button
                type="button"
                onClick={() => setShowZebraGuide(!showZebraGuide)}
                className="w-full flex items-center justify-between font-black text-amber-950 dark:text-amber-200 text-right cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <i className="fas fa-lightbulb text-amber-600 text-sm"></i>
                  <span>
                    {isAr
                      ? 'حل مشكلة بهتان أو عدم وضوح الكتابة على طابعة Zebra (نصائح هامة)'
                      : 'Zebra Print Quality Tips: How to fix blurry/faint text'}
                  </span>
                </div>
                <i className={`fas fa-chevron-${showZebraGuide ? 'up' : 'down'} text-amber-600 text-xs`}></i>
              </button>

              {showZebraGuide && (
                <div className="mt-2.5 space-y-2 text-[11px] leading-relaxed text-amber-900 dark:text-amber-300/90 border-t border-amber-200 dark:border-amber-800/50 pt-2">
                  <p className="font-semibold text-slate-700 dark:text-slate-300">
                    {isAr
                      ? 'طابعات زيبرا الحرارية لا تحتوي على حبر رمادي أو تدريج، لذلك عند طباعة نصوص رمادية أو ملونة تقوم الطابعة بتنقيط الخطوط (Dithering) فيظهر الكلام باهتاً ومشوشاً. تم حل هذه المشكلة بالكامل كالتالي:'
                      : 'Thermal printers do not have gray ink; when printing colored or gray text, they use halftone dithering dots, causing text to look faint or fuzzy. Here is how to achieve razor-sharp prints:'}
                  </p>
                  <ul className="list-disc list-inside space-y-1.5 font-medium pr-1">
                    <li>
                      <strong>{isAr ? '1. نمط الأبيض والأسود المفعّل الآن:' : '1. Monochrome Mode (Enabled):'}</strong>{' '}
                      {isAr
                        ? 'يحول جميع النصوص والإطارات والباركودات إلى أسود مصمت 100% (#000000) بخطوط سميكة عريضة (Bold 900) لمنع التنقيط نهائياً.'
                        : 'Converts all texts, borders, and barcodes to pure 100% black with heavy font weights to eliminate fuzzy dithering dots.'}
                    </li>
                    <li>
                      <strong>{isAr ? '2. درجة السواد (Darkness / Density):' : '2. Head Darkness (18 - 22):'}</strong>{' '}
                      {isAr
                        ? 'من لوحة التحكم في الويندوز (Devices & Printers > Zebra Properties > Printing Preferences > Options)، ارفع قيمة الـ Darkness إلى 18 أو 22 لزيادة حرارة الرأس الحراري.'
                        : 'In Windows Zebra Printing Preferences > Options, increase Darkness/Density from default 10 to 18-22.'}
                    </li>
                    <li>
                      <strong>{isAr ? '3. سرعة الطباعة (Print Speed):' : '3. Print Speed (2.0 - 3.0 IPS):'}</strong>{' '}
                      {isAr
                        ? 'قلل سرعة الطباعة في إعدادات الطابعة إلى 2.0 أو 3.0 بوصة/ثانية؛ السرعة البطيئة تمنح الرأس الحراري وقتاً كافياً لحفر الخطوط بحدة عالية.'
                        : 'Reduce print speed to 2.0 or 3.0 inches/sec to give the thermal head enough dwell time.'}
                    </li>
                    <li>
                      <strong>{isAr ? '4. نوع الورق (Media Type):' : '4. Media Type:'}</strong>{' '}
                      {isAr
                        ? 'اختر Thermal Direct إذا كان الورق حرارياً بدون ريبون، أو Thermal Transfer إذا كنت تستخدم ريبون أسود.'
                        : 'Select Thermal Direct if using thermal paper without ribbon, or Thermal Transfer with ribbon.'}
                    </li>
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 sm:p-5 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors"
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 via-cyan-600 to-sky-700 hover:from-blue-700 hover:to-sky-800 text-white font-black text-xs hover:shadow-lg shadow-blue-500/25 flex items-center gap-2 transition-all transform active:scale-95"
          >
            <i className="fas fa-print"></i>
            <span>
              {printMode === 'a4'
                ? isAr
                  ? `طباعة A4 (${copiesCount} نسخة / ${a4Geometry.perPage} في الورقة)`
                  : `Print A4 (${copiesCount} copies / ${a4Geometry.perPage} per sheet)`
                : isAr
                ? 'طباعة الملصق الآن (7 سم × 5 سم)'
                : 'Print Sticker Now (7cm × 5cm)'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
