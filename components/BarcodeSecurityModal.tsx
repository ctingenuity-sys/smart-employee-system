import React, { useEffect, useState } from 'react';
import {
  BarcodeSecurityConfig,
  DEFAULT_BARCODE_PASSCODE,
  fetchBarcodeSecurityConfig,
  getDefaultBarcodeSecurityConfig,
  saveBarcodeSecurityConfig,
} from '../utils/barcodeSecurity';
import { useAuth } from '../contexts/AuthContext';

interface BarcodeSecurityModalProps {
  isOpen: boolean;
  onClose: () => void;
  isAr: boolean;
  onSaved?: (msg: string) => void;
}

export const BarcodeSecurityModal: React.FC<BarcodeSecurityModalProps> = ({
  isOpen,
  onClose,
  isAr,
  onSaved,
}) => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [config, setConfig] = useState<BarcodeSecurityConfig>(() => getDefaultBarcodeSecurityConfig());
  const [enabled, setEnabled] = useState(true);
  const [newPasscode, setNewPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    let mounted = true;
    const load = async () => {
      setLoading(true);
      setErrorMsg('');
      setNewPasscode('');
      setConfirmPasscode('');
      const fetched = await fetchBarcodeSecurityConfig();
      if (mounted) {
        setConfig(fetched);
        setEnabled(fetched.enabled);
        setLoading(false);
      }
    };
    load();
    return () => {
      mounted = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmed = newPasscode.trim();
    if (trimmed) {
      if (trimmed.length < 4 || trimmed.length > 16) {
        setErrorMsg(
          isAr
            ? 'يجب أن يكون رمز الدخول بين 4 و 16 رقماً أو حرفاً'
            : 'Passcode must be between 4 and 16 characters'
        );
        return;
      }
      if (trimmed !== confirmPasscode.trim()) {
        setErrorMsg(
          isAr
            ? 'رمز الدخول وتأكيده غير متطابقين'
            : 'Passcode and confirmation do not match'
        );
        return;
      }
    }

    setSaving(true);
    try {
      const updated = await saveBarcodeSecurityConfig({
        enabled,
        newPasscode: trimmed || undefined,
        currentPasscodeHash: config.passcodeHash,
        updatedBy: user?.email || user?.uid || '',
      });
      setConfig(updated);
      if (onSaved) {
        onSaved(
          isAr
            ? 'تم حفظ إعدادات حماية الباركود بنجاح'
            : 'Barcode passcode settings saved'
        );
      }
      onClose();
    } catch (err) {
      console.error('Failed to save barcode security settings:', err);
      setErrorMsg(
        isAr
          ? 'تعذر حفظ الإعدادات. يرجى المحاولة مرة أخرى.'
          : 'Failed to save settings. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = async () => {
    setErrorMsg('');
    setSaving(true);
    try {
      const updated = await saveBarcodeSecurityConfig({
        enabled: true,
        newPasscode: DEFAULT_BARCODE_PASSCODE,
        updatedBy: user?.email || user?.uid || '',
      });
      setConfig(updated);
      setEnabled(true);
      setNewPasscode('');
      setConfirmPasscode('');
      if (onSaved) {
        onSaved(
          isAr
            ? `تم ضبط رمز الباركود إلى الرمز الافتراضي (${DEFAULT_BARCODE_PASSCODE})`
            : `Reset barcode passcode to ${DEFAULT_BARCODE_PASSCODE}`
        );
      }
      onClose();
    } catch (err) {
      console.error('Failed to reset barcode passcode:', err);
      setErrorMsg(
        isAr ? 'تعذر إعادة تعيين الرمز الافتراضي.' : 'Failed to reset passcode.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1000] bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in print:hidden"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        dir={isAr ? 'rtl' : 'ltr'}
      >
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center text-base">
              <i className="fas fa-shield-alt"></i>
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                {isAr ? 'حماية تقارير الباركود برمز دخول' : 'Barcode Access Passcode'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'ينطبق على باركود الأجهزة الطبية والغرف الإشعاعية'
                  : 'Applies to all Device & Room Survey QR scans'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white flex items-center justify-center transition-colors"
          >
            <i className="fas fa-times text-xs"></i>
          </button>
        </div>

        {loading ? (
          <div className="p-10 text-center text-xs font-bold text-slate-500">
            <i className="fas fa-spinner fa-spin text-lg text-indigo-500 mb-2 block"></i>
            {isAr ? 'جاري تحميل إعدادات الحماية...' : 'Loading security settings...'}
          </div>
        ) : (
          <form onSubmit={handleSave} className="p-5 space-y-4">
            {/* Enable / Disable Toggle */}
            <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 cursor-pointer">
              <div>
                <div className="text-xs font-black text-slate-900 dark:text-white">
                  {isAr ? 'تفعيل طلب الرمز عند فتح أي باركود' : 'Require passcode on QR scan'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {isAr
                    ? `الرمز الافتراضي للفتح: ${DEFAULT_BARCODE_PASSCODE}`
                    : `Default access code: ${DEFAULT_BARCODE_PASSCODE}`}
                </div>
              </div>
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="w-5 h-5 rounded text-indigo-600 shrink-0"
              />
            </label>

            {/* Change Passcode Fields */}
            <div className="space-y-3 pt-1">
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                  {isAr ? 'تعيين رمز دخول جديد (اختياري):' : 'Set New Passcode (Optional):'}
                </label>
                <div className="relative">
                  <input
                    type={showPasscode ? 'text' : 'password'}
                    inputMode="numeric"
                    value={newPasscode}
                    onChange={(e) => setNewPasscode(e.target.value)}
                    placeholder={isAr ? 'اتركه فارغاً للإبقاء على الرمز الحالي' : 'Leave blank to keep current'}
                    className="w-full px-3.5 py-2.5 pe-10 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode((v) => !v)}
                    className="absolute inset-y-0 end-0 px-3 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center justify-center"
                    tabIndex={-1}
                  >
                    <i className={`fas ${showPasscode ? 'fa-eye-slash' : 'fa-eye'} text-xs`}></i>
                  </button>
                </div>
              </div>

              {newPasscode.trim().length > 0 && (
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                    {isAr ? 'تأكيد الرمز الجديد:' : 'Confirm New Passcode:'}
                  </label>
                  <input
                    type={showPasscode ? 'text' : 'password'}
                    inputMode="numeric"
                    value={confirmPasscode}
                    onChange={(e) => setConfirmPasscode(e.target.value)}
                    placeholder={isAr ? 'أعد كتابة الرمز الجديد' : 'Re-enter new passcode'}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                  />
                </div>
              )}
            </div>

            {errorMsg && (
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
                <i className="fas fa-exclamation-circle"></i>
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={handleResetDefault}
                disabled={saving}
                className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[11px] font-black hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0"
              >
                {isAr ? `ضبط إلى (${DEFAULT_BARCODE_PASSCODE})` : `Reset (${DEFAULT_BARCODE_PASSCODE})`}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-xs hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs shadow-md shadow-indigo-600/20 flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {saving && <i className="fas fa-spinner fa-spin"></i>}
                  <span>{isAr ? 'حفظ الإعدادات' : 'Save'}</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default BarcodeSecurityModal;
