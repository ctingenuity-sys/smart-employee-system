import React, { useState, useRef, useEffect } from 'react';
import { SignatoryProfile } from './CertificateTemplate';
import { cleanSignatureImage } from '../../utils/signatureCleaner';

interface SignatoryModalProps {
  isOpen: boolean;
  isAr: boolean;
  isDark: boolean;
  initialProfile: SignatoryProfile | null;
  isNew?: boolean;
  hideNamesAndTitles?: boolean;
  modalTitle?: string;
  onClose: () => void;
  onSave: (profile: SignatoryProfile) => void;
}

const processSignatureFile = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.onload = async () => {
      try {
        const cleaned = await cleanSignatureImage(String(reader.result));
        resolve(cleaned);
      } catch (err) {
        resolve(String(reader.result));
      }
    };
    reader.readAsDataURL(file);
  });
};

export const SignatoryModal: React.FC<SignatoryModalProps> = ({
  isOpen,
  isAr,
  isDark,
  initialProfile,
  isNew = false,
  hideNamesAndTitles = false,
  modalTitle,
  onClose,
  onSave,
}) => {
  const [form, setForm] = useState<SignatoryProfile>({
    id: '',
    nameAr: '',
    nameEn: '',
    titleAr: '',
    titleEn: '',
    signatureUrl: '',
  });
  const [sigMode, setSigMode] = useState<'preview' | 'draw'>('preview');
  const [inkColor, setInkColor] = useState<string>('#0F2547');
  const [hasDrawn, setHasDrawn] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    setForm(
      initialProfile || {
        id: `sig_${Date.now()}`,
        nameAr: '',
        nameEn: '',
        titleAr: '',
        titleEn: '',
        signatureUrl: '',
      }
    );
    setSigMode('preview');
    setHasDrawn(false);
  }, [isOpen, initialProfile]);

  useEffect(() => {
    if (sigMode !== 'draw') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  }, [sigMode]);

  const getPointerCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getPointerCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    isDrawingRef.current = true;
    setHasDrawn(true);
  };

  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const { x, y } = getPointerCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const endDraw = () => {
    isDrawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const applyDrawnSignature = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rawDataUrl = canvas.toDataURL('image/png');
    const cleaned = await cleanSignatureImage(rawDataUrl, inkColor);
    setForm((prev) => ({ ...prev, signatureUrl: cleaned }));
    setSigMode('preview');
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const processed = await processSignatureFile(file);
      setForm((prev) => ({ ...prev, signatureUrl: processed }));
      setSigMode('preview');
    } catch (err) {
      console.error('Signature upload failed:', err);
    }
    e.target.value = '';
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[10050] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" dir={isAr ? 'rtl' : 'ltr'}>
      <div
        className={`w-full max-w-lg rounded-3xl border shadow-2xl overflow-hidden ${
          isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
        }`}
      >
        <div className={`px-5 py-4 border-b flex items-center justify-between ${isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-100 bg-slate-50'}`}>
          <h3 className="text-base font-black flex items-center gap-2">
            <i className="fas fa-signature text-amber-500"></i>
            <span>
              {modalTitle ||
                (isNew
                  ? isAr
                    ? 'إضافة مسؤول وتوقيع جديد'
                    : 'Add New Signatory'
                  : isAr
                  ? 'تعديل المنصب والتوقيع'
                  : 'Edit Signatory & Position')}
            </span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className={`w-8 h-8 rounded-lg flex items-center justify-center ${isDark ? 'hover:bg-slate-800 text-slate-400' : 'hover:bg-slate-200 text-slate-500'}`}
          >
            <i className="fas fa-times"></i>
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {!hideNamesAndTitles && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-400 block mb-1">
                    {isAr ? 'الاسم (عربي)' : 'Name (Arabic)'}
                  </label>
                  <input
                    type="text"
                    value={form.nameAr}
                    onChange={(e) => setForm((prev) => ({ ...prev, nameAr: e.target.value }))}
                    placeholder="مثال: د. إبراهيم تمام"
                    className={`w-full rounded-xl px-3 py-2 text-xs font-bold border outline-none ${
                      isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'
                    }`}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-400 block mb-1">
                    {isAr ? 'الاسم (إنجليزي)' : 'Name (English)'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={form.nameEn}
                    onChange={(e) => setForm((prev) => ({ ...prev, nameEn: e.target.value }))}
                    placeholder="e.g. Dr. Ibrahim Tammam"
                    className={`w-full rounded-xl px-3 py-2 text-xs font-bold border outline-none ${
                      isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'
                    }`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-400 block mb-1">
                    {isAr ? 'المنصب / المسمى (عربي)' : 'Position Title (Arabic)'}
                  </label>
                  <input
                    type="text"
                    value={form.titleAr}
                    onChange={(e) => setForm((prev) => ({ ...prev, titleAr: e.target.value }))}
                    placeholder="مثال: المدير الطبي"
                    className={`w-full rounded-xl px-3 py-2 text-xs font-bold border outline-none ${
                      isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'
                    }`}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-400 block mb-1">
                    {isAr ? 'المنصب / المسمى (إنجليزي)' : 'Position Title (English)'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={form.titleEn}
                    onChange={(e) => setForm((prev) => ({ ...prev, titleEn: e.target.value }))}
                    placeholder="e.g. Medical Director"
                    className={`w-full rounded-xl px-3 py-2 text-xs font-bold border outline-none ${
                      isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'
                    }`}
                  />
                </div>
              </div>
            </>
          )}

          {/* Signature Image / Draw Section */}
          <div className={`p-3.5 rounded-2xl border space-y-3 ${isDark ? 'bg-slate-800/50 border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-black">{isAr ? 'صورة التوقيع المعتمد' : 'Signature Graphic'}</span>
              <div className="flex items-center gap-1.5">
                <label className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1">
                  <i className="fas fa-upload"></i>
                  <span>{isAr ? 'رفع صورة' : 'Upload'}</span>
                  <input type="file" accept="image/*" onChange={handleUploadFile} className="hidden" />
                </label>
                <button
                  type="button"
                  onClick={() => setSigMode((prev) => (prev === 'draw' ? 'preview' : 'draw'))}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1 ${
                    sigMode === 'draw'
                      ? 'bg-amber-500 text-white border-amber-500'
                      : isDark
                      ? 'bg-slate-900 border-slate-700 text-slate-200'
                      : 'bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  <i className="fas fa-pen"></i>
                  <span>{isAr ? 'رسم التوقيع' : 'Draw Pad'}</span>
                </button>
                {form.signatureUrl && (
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, signatureUrl: '' }))}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-[11px] font-bold"
                  >
                    {isAr ? 'إزالة' : 'Clear'}
                  </button>
                )}
              </div>
            </div>

            {sigMode === 'draw' ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">{isAr ? 'ارسم التوقيع داخل المربع الأبيض:' : 'Draw signature inside the box:'}</span>
                  <div className="flex items-center gap-1.5">
                    {['#0F2547', '#000000', '#1E3A8A'].map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setInkColor(c)}
                        className={`w-4 h-4 rounded-full border-2 ${inkColor === c ? 'border-amber-500 scale-110' : 'border-slate-300'}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
                <canvas
                  ref={canvasRef}
                  width={440}
                  height={150}
                  onPointerDown={startDraw}
                  onPointerMove={moveDraw}
                  onPointerUp={endDraw}
                  onPointerLeave={endDraw}
                  className="w-full h-36 bg-white rounded-xl border-2 border-dashed border-slate-300 touch-none cursor-crosshair"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={clearCanvas}
                    className="px-3 py-1 rounded-lg text-xs font-bold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                  >
                    {isAr ? 'مسح' : 'Clear'}
                  </button>
                  <button
                    type="button"
                    disabled={!hasDrawn}
                    onClick={applyDrawnSignature}
                    className="px-3 py-1 rounded-lg text-xs font-bold bg-emerald-600 text-white disabled:opacity-40"
                  >
                    {isAr ? 'اعتماد الرسم' : 'Apply Drawing'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="h-24 rounded-xl bg-white border border-slate-200 flex items-center justify-center p-2 overflow-hidden">
                {form.signatureUrl ? (
                  <img
                    src={form.signatureUrl}
                    alt="Signature preview"
                    className="max-h-20 max-w-full object-contain"
                    style={{ mixBlendMode: 'multiply' }}
                  />
                ) : (
                  <span className="text-xs text-slate-400">
                    {isAr ? 'لا توجد صورة توقيع — يمكنك رفع صورة أو رسم التوقيع' : 'No signature image — upload or draw above'}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className={`px-5 py-3.5 border-t flex items-center justify-end gap-2 ${isDark ? 'border-slate-800 bg-slate-950/50' : 'border-slate-100 bg-slate-50'}`}>
          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-2 rounded-xl text-xs font-bold border ${isDark ? 'border-slate-700 text-slate-300' : 'border-slate-200 text-slate-600'}`}
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={() => {
              if (!hideNamesAndTitles && !form.nameAr.trim() && !form.nameEn.trim()) return;
              onSave(form);
            }}
            className="px-5 py-2 rounded-xl text-xs font-black bg-amber-500 hover:bg-amber-600 text-white shadow-sm"
          >
            {isAr ? 'حفظ التغييرات' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
};
