import React, { useState, useEffect, useMemo } from 'react';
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
  RoomStickerRenderEntry,
  buildFullRoomStickerPrintHtml,
  computeRoomSurveyStatus,
  generateRoomQrDataUrl,
} from './roomStickerHtmlGenerator';

interface BulkRoomStickersModalProps {
  filteredRooms: RoomReportItem[];
  allRooms: RoomReportItem[];
  isOpen: boolean;
  onClose: () => void;
  isAr: boolean;
  departmentName?: string | null;
}

export const BulkRoomStickersModal: React.FC<BulkRoomStickersModalProps> = ({
  filteredRooms,
  allRooms,
  isOpen,
  onClose,
  isAr,
  departmentName,
}) => {
  const [sourceScope, setSourceScope] = useState<'filtered' | 'all'>('filtered');
  const [searchText, setSearchText] = useState('');
  const [selectedCopies, setSelectedCopies] = useState<Record<string, number>>({});

  const [a4Preset, setA4Preset] = useState<StickerA4PresetId>(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('bulk_room_sticker_a4_preset') : null;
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
  const [customWidthMm, setCustomWidthMm] = useState<number>(185);
  const [customHeightMm, setCustomHeightMm] = useState<number>(86);
  const [showCutGuides, setShowCutGuides] = useState<boolean>(true);
  const [stickerTheme, setStickerTheme] = useState<StickerTheme>('zebra_bw');
  const [qrScale, setQrScale] = useState<RoomQrScalePreset>('large');
  const [isPrinting, setIsPrinting] = useState<boolean>(false);

  // Initialize selection from filtered or all rooms when modal opens
  useEffect(() => {
    if (!isOpen) return;
    const baseList = filteredRooms.length > 0 ? filteredRooms : allRooms;
    setSourceScope(filteredRooms.length > 0 && filteredRooms.length < allRooms.length ? 'filtered' : 'all');
    const initial: Record<string, number> = {};
    baseList.forEach((r) => {
      if (r.id) initial[r.id] = 1;
    });
    setSelectedCopies(initial);
    setSearchText('');
  }, [isOpen, filteredRooms, allRooms]);

  const poolRooms = useMemo(
    () => (sourceScope === 'filtered' ? filteredRooms : allRooms),
    [sourceScope, filteredRooms, allRooms]
  );

  const visiblePoolRooms = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return poolRooms;
    return poolRooms.filter(
      (r) =>
        (r.number || '').toLowerCase().includes(q) ||
        (r.device || '').toLowerCase().includes(q) ||
        (r.notes || '').toLowerCase().includes(q)
    );
  }, [poolRooms, searchText]);

  const a4Geometry = useMemo(
    () => computeA4GridGeometry(a4Preset, customWidthMm, customHeightMm, showCutGuides),
    [a4Preset, customWidthMm, customHeightMm, showCutGuides]
  );

  const expandedStickerQueue = useMemo(() => {
    const queue: RoomReportItem[] = [];
    poolRooms.forEach((r) => {
      const copies = selectedCopies[r.id] || 0;
      for (let i = 0; i < copies; i++) {
        queue.push(r);
      }
    });
    return queue;
  }, [poolRooms, selectedCopies]);

  const selectedRoomCount = useMemo(
    () => poolRooms.filter((r) => (selectedCopies[r.id] || 0) > 0).length,
    [poolRooms, selectedCopies]
  );

  const totalStickers = expandedStickerQueue.length;
  const totalPages = Math.max(1, Math.ceil(totalStickers / a4Geometry.perPage));
  const firstPagePreviewItems = expandedStickerQueue.slice(0, a4Geometry.perPage);

  const selectPreset = (presetId: StickerA4PresetId) => {
    setA4Preset(presetId);
    try {
      localStorage.setItem('bulk_room_sticker_a4_preset', presetId);
    } catch {}
    if (presetId !== 'custom') {
      const found = A4_STICKER_PRESETS.find((p) => p.id === presetId);
      if (found) {
        setCustomWidthMm(found.widthMm);
        setCustomHeightMm(found.heightMm);
      }
    }
  };

  const handleToggleRoom = (id: string) => {
    setSelectedCopies((prev) => {
      const cur = prev[id] || 0;
      return { ...prev, [id]: cur > 0 ? 0 : 1 };
    });
  };

  const handleSetCopies = (id: string, nextVal: number) => {
    const clamped = Math.max(0, Math.min(20, nextVal));
    setSelectedCopies((prev) => ({ ...prev, [id]: clamped }));
  };

  const handleSelectAllVisible = () => {
    setSelectedCopies((prev) => {
      const next = { ...prev };
      visiblePoolRooms.forEach((r) => {
        if (r.id) next[r.id] = Math.max(1, next[r.id] || 1);
      });
      return next;
    });
  };

  const handleClearVisible = () => {
    setSelectedCopies((prev) => {
      const next = { ...prev };
      visiblePoolRooms.forEach((r) => {
        if (r.id) next[r.id] = 0;
      });
      return next;
    });
  };

  const handleSwitchScope = (scope: 'filtered' | 'all') => {
    setSourceScope(scope);
    const list = scope === 'filtered' ? filteredRooms : allRooms;
    const next: Record<string, number> = {};
    list.forEach((r) => {
      if (r.id) next[r.id] = selectedCopies[r.id] !== undefined ? selectedCopies[r.id] : 1;
    });
    setSelectedCopies(next);
  };

  const handleBulkPrint = async () => {
    if (expandedStickerQueue.length === 0) return;
    setIsPrinting(true);
    try {
      const uniqueRoomsMap = new Map<string, RoomReportItem>();
      expandedStickerQueue.forEach((r) => {
        if (!uniqueRoomsMap.has(r.id)) uniqueRoomsMap.set(r.id, r);
      });

      const qrCache = new Map<string, string>();
      const uniqueRooms = Array.from(uniqueRoomsMap.values());
      const qrUrls = await Promise.all(uniqueRooms.map((r) => generateRoomQrDataUrl(r)));
      uniqueRooms.forEach((r, idx) => {
        qrCache.set(r.id, qrUrls[idx]);
      });

      const entries: RoomStickerRenderEntry[] = expandedStickerQueue.map((r) => ({
        room: r,
        qrDataUrl: qrCache.get(r.id) || '',
      }));

      const html = buildFullRoomStickerPrintHtml({
        mode: 'a4',
        title: isAr
          ? `استيكرات المسح الإشعاعي للغرف - A4 (${a4Geometry.perPage} في الورقة)`
          : `Room Radiation Survey Stickers - A4 (${a4Geometry.perPage} per sheet)`,
        entries,
        stickerTheme,
        qrScale,
        isAr,
        departmentName,
        a4Geometry,
        showCutGuides,
      });

      triggerHiddenIframePrint(html);
    } catch (e) {
      console.error('Bulk room sticker generation error:', e);
    } finally {
      setIsPrinting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in print:hidden"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 w-full max-w-5xl rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[94vh]"
        onClick={(e) => e.stopPropagation()}
        dir={isAr ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-700 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-xl shadow-inner">
              <i className="fas fa-radiation"></i>
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black leading-tight">
                {isAr
                  ? 'طباعة استيكرات الغرف والمسح الإشعاعي مجمعة (A4)'
                  : 'Bulk Print Room Survey Stickers on A4 Sheets'}
              </h3>
              <p className="text-xs text-indigo-100 font-medium mt-0.5">
                {isAr
                  ? 'اختر الغرف المطلوبة وحدد عدد الاستيكرات في كل ورقة A4 مع خطوط قص متقطعة'
                  : 'Select rooms, choose stickers per A4 sheet (e.g. 3 per page), and print with dashed cut guides'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition-colors"
          >
            <i className="fas fa-times"></i>
          </button>
        </div>

        {/* Main Body: 2-Column Layout */}
        <div className="p-4 sm:p-6 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Column: Room Selection */}
          <div className="lg:col-span-6 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => handleSwitchScope('filtered')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${
                    sourceScope === 'filtered'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {isAr ? `الفلتر الحالي (${filteredRooms.length})` : `Current Filter (${filteredRooms.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchScope('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${
                    sourceScope === 'all'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {isAr ? `كل الغرف (${allRooms.length})` : `All Rooms (${allRooms.length})`}
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSelectAllVisible}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-black hover:bg-emerald-100"
                >
                  {isAr ? 'تحديد الكل' : 'Select All'}
                </button>
                <button
                  type="button"
                  onClick={handleClearVisible}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[11px] font-black hover:bg-slate-200"
                >
                  {isAr ? 'إلغاء الكل' : 'Clear'}
                </button>
              </div>
            </div>

            {/* Search Input */}
            <div className="relative">
              <i className="fas fa-search absolute top-3 start-3 text-slate-400 text-xs"></i>
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder={isAr ? 'بحث برقم الغرفة أو اسم الجهاز...' : 'Search room # or device...'}
                className="w-full ps-8 pe-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs font-bold text-slate-800 dark:text-white outline-none focus:border-indigo-500"
              />
            </div>

            {/* Room Checklist */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-slate-50/70 dark:bg-slate-950/40 max-h-[340px] lg:max-h-[420px] overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800/70">
              {visiblePoolRooms.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400 font-bold">
                  {isAr ? 'لا توجد غرف مطابقة للبحث' : 'No matching rooms'}
                </div>
              ) : (
                visiblePoolRooms.map((rm) => {
                  const copies = selectedCopies[rm.id] || 0;
                  const checked = copies > 0;
                  const st = computeRoomSurveyStatus(rm.surveyDate, isAr);
                  return (
                    <div
                      key={rm.id}
                      className={`p-2.5 sm:p-3 flex items-center justify-between gap-2 transition-colors ${
                        checked
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/25'
                          : 'hover:bg-white dark:hover:bg-slate-900/60'
                      }`}
                    >
                      <label className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleRoom(rm.id)}
                          className="w-4 h-4 rounded text-indigo-600 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-black text-slate-800 dark:text-slate-100 truncate">
                            {isAr ? `غرفة ${rm.number}` : `Room ${rm.number}`} — {rm.device}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                            <span className="font-mono">{rm.surveyDate || (isAr ? 'بدون تاريخ' : 'No date')}</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`font-bold ${
                                st.isExpired
                                  ? 'text-rose-600'
                                  : st.isWarning
                                  ? 'text-amber-600'
                                  : st.isValid
                                  ? 'text-emerald-600'
                                  : 'text-slate-400'
                              }`}
                            >
                              {st.text}
                            </span>
                          </div>
                        </div>
                      </label>

                      {/* Copies Stepper */}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleSetCopies(rm.id, copies - 1)}
                          className="w-6 h-6 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-black hover:bg-slate-100"
                          title={isAr ? 'إنقاص نسخة' : 'Decrease'}
                        >
                          -
                        </button>
                        <span className="w-6 text-center text-xs font-mono font-black text-slate-800 dark:text-white tabular-nums">
                          {copies}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleSetCopies(rm.id, copies + 1)}
                          className="w-6 h-6 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-black hover:bg-slate-100"
                          title={isAr ? 'زيادة نسخة' : 'Increase'}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: A4 Layout Presets, Theme, QR Scale & Preview */}
          <div className="lg:col-span-6 space-y-4">
            {/* A4 Layout Selector */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <i className="fas fa-th-large text-indigo-600"></i>
                  {isAr ? 'تخطيط ورقة A4 (كم استيكر في الورقة؟):' : 'A4 Page Layout (Stickers per sheet):'}
                </span>
                <span className="text-[11px] font-black text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-2.5 py-0.5 rounded-lg border border-indigo-200 dark:border-indigo-800 tabular-nums">
                  {a4Geometry.cols}×{a4Geometry.rows} = {a4Geometry.perPage}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {A4_STICKER_PRESETS.map((preset) => {
                  const active = a4Preset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => selectPreset(preset.id)}
                      className={`p-2.5 rounded-xl border text-start transition-all relative ${
                        active
                          ? 'bg-gradient-to-br from-indigo-600 to-violet-600 text-white border-indigo-500 shadow-md'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                      }`}
                    >
                      {preset.id === '3_per_page' && (
                        <span
                          className={`text-[8px] font-black px-1.5 py-0.2 rounded-full mb-1 inline-block ${
                            active ? 'bg-amber-300 text-slate-900' : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {isAr ? 'سهل القص' : 'Easy Cut'}
                        </span>
                      )}
                      <div className="text-xs font-black leading-tight">
                        {isAr ? preset.labelAr : preset.labelEn}
                      </div>
                      <div
                        className={`text-[9.5px] mt-0.5 font-mono ${
                          active ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {isAr ? preset.subAr : preset.subEn}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Custom Dimensions + QR Scale */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => selectPreset('custom')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black border transition-all ${
                    a4Preset === 'custom'
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <i className="fas fa-ruler-combined mr-1 ml-1"></i>
                  {isAr ? 'مقاس يدوي مخصص (مم)' : 'Custom Size (mm)'}
                </button>

                {a4Preset === 'custom' && (
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] font-bold text-slate-500">{isAr ? 'عرض:' : 'W:'}</span>
                      <input
                        type="number"
                        min={25}
                        max={195}
                        value={customWidthMm}
                        onChange={(e) => setCustomWidthMm(Math.max(25, Math.min(195, Number(e.target.value) || 25)))}
                        className="w-16 p-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-mono font-black text-center"
                      />
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] font-bold text-slate-500">{isAr ? 'طول:' : 'H:'}</span>
                      <input
                        type="number"
                        min={20}
                        max={280}
                        value={customHeightMm}
                        onChange={(e) => setCustomHeightMm(Math.max(20, Math.min(280, Number(e.target.value) || 20)))}
                        className="w-16 p-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-mono font-black text-center"
                      />
                    </div>
                  </div>
                )}

                <div className="inline-flex rounded-xl p-0.5 bg-slate-200 dark:bg-slate-700 gap-1">
                  {(['normal', 'large', 'xlarge'] as RoomQrScalePreset[]).map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => setQrScale(sc)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-black transition-all ${
                        qrScale === sc
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {sc === 'normal' ? 'QR 26' : sc === 'large' ? 'QR 34' : 'QR 42'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Theme + Cut Guides */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 flex flex-col gap-1.5">
                <span className="text-[10px] font-black text-slate-500 uppercase">
                  {isAr ? 'لون الطباعة:' : 'Color Profile:'}
                </span>
                <div className="inline-flex rounded-xl p-1 bg-slate-200 dark:bg-slate-700">
                  <button
                    type="button"
                    onClick={() => setStickerTheme('zebra_bw')}
                    className={`flex-1 px-2 py-1 rounded-lg text-[11px] font-black transition-all ${
                      stickerTheme === 'zebra_bw'
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {isAr ? 'أبيض وأسود حاد' : 'Pure B&W'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStickerTheme('color')}
                    className={`flex-1 px-2 py-1 rounded-lg text-[11px] font-black transition-all ${
                      stickerTheme === 'color' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {isAr ? 'ملون' : 'Color'}
                  </button>
                </div>
              </div>

              <label className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showCutGuides}
                  onChange={(e) => setShowCutGuides(e.target.checked)}
                  className="w-4 h-4 rounded text-indigo-600"
                />
                <div>
                  <span className="text-xs font-black text-slate-800 dark:text-slate-100 block">
                    {isAr ? 'خطوط قص متقطعة' : 'Dashed Cut Guides'}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    {isAr ? 'تسهّل قص كل استيكر بالمقص بدقة' : 'Clean dashed borders for neat trimming'}
                  </span>
                </div>
              </label>
            </div>

            {/* Live Miniature A4 Sheet Diagram */}
            <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center gap-4">
              <div
                className="bg-white border border-slate-300 shadow-md rounded-md p-2 shrink-0 grid content-start"
                style={{
                  width: '126px',
                  height: '178px',
                  gridTemplateColumns: `repeat(${a4Geometry.cols}, 1fr)`,
                  gap: '4px',
                }}
              >
                {Array.from({ length: a4Geometry.perPage }).map((_, idx) => {
                  const rm = firstPagePreviewItems[idx];
                  const slotHeightPx = Math.max(14, Math.floor((156 - (a4Geometry.rows - 1) * 4) / a4Geometry.rows));
                  return (
                    <div
                      key={idx}
                      style={{ height: `${slotHeightPx}px` }}
                      className={`rounded-[3px] flex flex-col items-center justify-center px-1 text-center overflow-hidden ${
                        showCutGuides ? 'border border-dashed border-slate-400' : 'border border-slate-200'
                      } ${
                        rm
                          ? stickerTheme === 'zebra_bw'
                            ? 'bg-slate-50 border-black'
                            : 'bg-indigo-50 border-indigo-400'
                          : 'bg-slate-50/40 opacity-40'
                      }`}
                    >
                      {rm ? (
                        <>
                          <span className="text-[7.5px] font-black text-slate-900 truncate w-full leading-tight">
                            {rm.number}
                          </span>
                          <span className="text-[6px] text-slate-500 truncate w-full">
                            {rm.device}
                          </span>
                        </>
                      ) : (
                        <span className="text-[6px] text-slate-300">—</span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex-1 space-y-2 text-xs">
                <div className="font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <i className="fas fa-file-alt text-indigo-600"></i>
                  {isAr ? 'ملخص طباعة استيكرات الغرف (A4):' : 'Room Stickers Print Summary (A4):'}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] text-slate-500 block">{isAr ? 'الغرف المحددة' : 'Selected Rooms'}</span>
                    <span className="text-sm font-black text-slate-900 dark:text-white tabular-nums">{selectedRoomCount}</span>
                  </div>
                  <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] text-slate-500 block">{isAr ? 'إجمالي الاستيكرات' : 'Total Stickers'}</span>
                    <span className="text-sm font-black text-indigo-600 tabular-nums">{totalStickers}</span>
                  </div>
                  <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] text-slate-500 block">{isAr ? 'في كل ورقة A4' : 'Per A4 Sheet'}</span>
                    <span className="text-sm font-black text-emerald-600 tabular-nums">{a4Geometry.perPage}</span>
                  </div>
                  <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] text-slate-500 block">{isAr ? 'عدد ورقات A4' : 'A4 Pages'}</span>
                    <span className="text-sm font-black text-violet-600 tabular-nums">{totalStickers === 0 ? 0 : totalPages}</span>
                  </div>
                </div>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                  {isAr
                    ? `مقاس كل استيكر: ${(a4Geometry.widthMm / 10).toFixed(1)} × ${(a4Geometry.heightMm / 10).toFixed(1)} سم • مضبوط تلقائياً داخل حدود A4 دون ترحيل بين الصفحات.`
                    : `Each sticker: ${(a4Geometry.widthMm / 10).toFixed(1)} × ${(a4Geometry.heightMm / 10).toFixed(1)} cm • auto-paginated inside A4.`}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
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
            onClick={handleBulkPrint}
            disabled={totalStickers === 0 || isPrinting}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 disabled:opacity-50 text-white font-black text-xs shadow-lg shadow-indigo-500/25 flex items-center gap-2 transition-all active:scale-95"
          >
            {isPrinting ? (
              <>
                <i className="fas fa-spinner fa-spin"></i>
                <span>{isAr ? 'جاري تجهيز الباركود للطباعة...' : 'Generating Stickers...'}</span>
              </>
            ) : (
              <>
                <i className="fas fa-print"></i>
                <span>
                  {isAr
                    ? `طباعة ${totalStickers} استيكر (${totalStickers === 0 ? 0 : totalPages} صفحة A4)`
                    : `Print ${totalStickers} Sticker${totalStickers !== 1 ? 's' : ''} (${totalStickers === 0 ? 0 : totalPages} A4 sheet${totalPages !== 1 ? 's' : ''})`}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default BulkRoomStickersModal;
