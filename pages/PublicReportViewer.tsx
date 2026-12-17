import React, { useEffect, useState, useRef, useCallback } from 'react';
// @ts-ignore
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
// @ts-ignore
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebaseData';
import Loading from '../components/Loading';
import { getDeviceComplianceStatus, getDaysRemaining } from '../components/devices/deviceTypes';
import {
  BarcodeSecurityConfig,
  clearBarcodeSessionUnlock,
  fetchBarcodeSecurityConfig,
  getDefaultBarcodeSecurityConfig,
  isBarcodeSessionUnlocked,
  markBarcodeSessionUnlocked,
  verifyBarcodePasscode,
} from '../utils/barcodeSecurity';

// Import PDF.js for bulletproof mobile canvas rendering
import * as pdfjsLib from 'pdfjs-dist';

// Setup local PDF.js worker (fast, no external CDN dependency)
if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.js';
}

interface PublicDeviceInfo {
  id: string;
  name?: string;
  serial?: string;
  model?: string;
  category?: string;
  roomId?: string;
  room?: string;
  roomNumber?: string;
  maintDate?: string;
  maintUrl?: string;
  qualDate?: string;
  qualUrl?: string;
  installDate?: string;
  supplier?: string;
  agent?: string;
  status?: string;
  [key: string]: any;
}

export const PublicReportViewer: React.FC = () => {
  const { deviceId: paramDeviceId, reportType: paramReportType } = useParams<{
    deviceId?: string;
    reportType?: string;
  }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const deviceId = paramDeviceId || searchParams.get('deviceId') || '';
  const reportType = (
    paramReportType ||
    searchParams.get('report') ||
    searchParams.get('type') ||
    'ppm'
  ).toLowerCase();

  // Passcode Security Gate State
  const [securityConfig, setSecurityConfig] = useState<BarcodeSecurityConfig>(() =>
    getDefaultBarcodeSecurityConfig()
  );
  const [securityChecking, setSecurityChecking] = useState(true);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [passcodeError, setPasscodeError] = useState('');
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutUntil, setLockoutUntil] = useState<number>(0);
  const [cooldownSeconds, setCooldownSeconds] = useState<number>(0);

  // Report Data State
  const [loading, setLoading] = useState(false);
  const [device, setDevice] = useState<PublicDeviceInfo | null>(null);
  const [rawReportUrl, setRawReportUrl] = useState<string>('');
  const [activeReportType, setActiveReportType] = useState<string>(reportType);
  const [error, setError] = useState<string>('');
  const [isCopied, setIsCopied] = useState(false);

  // PDF.js State
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [pdfLoading, setPdfLoading] = useState<boolean>(false);
  const [pdfFallbackIframe, setPdfFallbackIframe] = useState<boolean>(false);
  const [scale, setScale] = useState<number>(1.2);
  const [isImage, setIsImage] = useState<boolean>(false);
  const [blobUrl, setBlobUrl] = useState<string>('');

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([]);
  const pinInputRef = useRef<HTMLInputElement>(null);

  // 0. Check Barcode Security Configuration BEFORE fetching any record
  useEffect(() => {
    let mounted = true;
    const initSecurity = async () => {
      setSecurityChecking(true);
      const cfg = await fetchBarcodeSecurityConfig();
      if (!mounted) return;
      setSecurityConfig(cfg);
      if (!cfg.enabled || isBarcodeSessionUnlocked(cfg.passcodeHash)) {
        setIsUnlocked(true);
      } else {
        setIsUnlocked(false);
      }
      setSecurityChecking(false);
    };
    initSecurity();
    return () => {
      mounted = false;
    };
  }, []);

  // Cooldown timer for failed PIN attempts
  useEffect(() => {
    if (!lockoutUntil || Date.now() >= lockoutUntil) {
      setCooldownSeconds(0);
      return;
    }
    const updateTimer = () => {
      const rem = Math.max(0, Math.ceil((lockoutUntil - Date.now()) / 1000));
      setCooldownSeconds(rem);
    };
    updateTimer();
    const interval = window.setInterval(updateTimer, 500);
    return () => window.clearInterval(interval);
  }, [lockoutUntil]);

  // 1. Fetch device or room survey data from Firestore (ONLY AFTER UNLOCKED)
  useEffect(() => {
    if (!isUnlocked || securityChecking) return;
    let isMounted = true;

    const fetchDeviceData = async () => {
      if (!deviceId) {
        if (isMounted) {
          setError('معرف السجل غير محدد في الرابط');
          setLoading(false);
        }
        return;
      }

      try {
        setLoading(true);
        setError('');

        const isSurveyRequested = reportType === 'survey' || reportType === 'room';
        let foundData: PublicDeviceInfo | null = null;
        let resolvedTargetUrl = '';
        let resolvedType = reportType;

        // 1. If not explicitly requested as survey, check inventory_devices first
        if (!isSurveyRequested) {
          const deviceDocRef = doc(db, 'inventory_devices', deviceId);
          const deviceSnap = await getDoc(deviceDocRef);
          if (deviceSnap.exists()) {
            foundData = { id: deviceSnap.id, ...deviceSnap.data() } as PublicDeviceInfo;
          }
        }

        // 2. If not found in devices or is explicitly a room survey, check room_reports
        if (!foundData) {
          const roomDocRef = doc(db, 'room_reports', deviceId);
          const roomSnap = await getDoc(roomDocRef);
          if (roomSnap.exists()) {
            const rData = roomSnap.data();
            foundData = {
              id: roomSnap.id,
              name: `غرفة ${rData.number || ''}`,
              roomNumber: rData.number || '',
              room: rData.number || '',
              model: rData.device || '',
              category: 'شهادة المسح الإشعاعي للغرفة',
              maintDate: rData.surveyDate || '',
              qualDate: rData.surveyDate || '',
              surveyDate: rData.surveyDate || '',
              maintUrl: rData.surveyUrl || '',
              qualUrl: rData.surveyUrl || '',
              notes: rData.notes || '',
              isRoomSurvey: true,
            };
            resolvedTargetUrl = rData.surveyUrl || '';
            resolvedType = 'survey';
          }
        }

        // 3. Fallback: If still not found, try devices even if survey was requested
        if (!foundData && isSurveyRequested) {
          const deviceDocRef = doc(db, 'inventory_devices', deviceId);
          const deviceSnap = await getDoc(deviceDocRef);
          if (deviceSnap.exists()) {
            foundData = { id: deviceSnap.id, ...deviceSnap.data() } as PublicDeviceInfo;
          }
        }

        if (!foundData) {
          if (isMounted) {
            setError('السجل غير موجود أو تم حذفه من قاعدة البيانات');
            setLoading(false);
          }
          return;
        }

        if (!isMounted) return;
        setDevice(foundData);

        // Determine target report URL
        if (foundData.isRoomSurvey) {
          resolvedType = 'survey';
          resolvedTargetUrl = foundData.maintUrl || '';
        } else if (reportType === 'qa' || reportType === 'qc' || reportType === 'quality') {
          resolvedTargetUrl = foundData.qualUrl || '';
          resolvedType = 'qa';
        } else if (reportType === 'device') {
          if (foundData.maintUrl) {
            resolvedTargetUrl = foundData.maintUrl;
            resolvedType = 'ppm';
          } else if (foundData.qualUrl) {
            resolvedTargetUrl = foundData.qualUrl;
            resolvedType = 'qa';
          }
        } else {
          // Default: PPM (or fallback to QA if only QA exists)
          if (foundData.maintUrl) {
            resolvedTargetUrl = foundData.maintUrl;
            resolvedType = 'ppm';
          } else if (foundData.qualUrl) {
            resolvedTargetUrl = foundData.qualUrl;
            resolvedType = 'qa';
          }
        }

        setActiveReportType(resolvedType);
        setRawReportUrl(resolvedTargetUrl);
      } catch (err: any) {
        console.error('Error fetching public report:', err);
        if (isMounted) {
          setError('تعذر تحميل بيانات السجل. يرجى التحقق من اتصال الإنترنت.');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchDeviceData();

    return () => {
      isMounted = false;
    };
  }, [deviceId, reportType, isUnlocked, securityChecking]);

  // 2. Process and Load PDF document using PDF.js or Image handler (with smart iframe fallback)
  useEffect(() => {
    if (!isUnlocked) return;
    let isMounted = true;
    let localBlobUrl: string | null = null;

    if (!rawReportUrl) {
      setPdfDoc(null);
      setNumPages(0);
      setIsImage(false);
      setBlobUrl('');
      setPdfFallbackIframe(false);
      return;
    }

    const checkIsImage =
      rawReportUrl.startsWith('data:image/') ||
      /\.(jpg|jpeg|png|webp|gif|bmp)($|\?)/i.test(rawReportUrl);

    if (checkIsImage) {
      setIsImage(true);
      setPdfDoc(null);
      setNumPages(0);
      setPdfFallbackIframe(false);
      setBlobUrl(rawReportUrl);
      return;
    }

    setIsImage(false);
    setPdfLoading(true);
    setPdfFallbackIframe(false);

    const loadPdfDocument = async () => {
      try {
        let loadingTask: any;

        // If Base64 data URL
        if (rawReportUrl.startsWith('data:')) {
          const parts = rawReportUrl.split(',');
          const mimeMatch = parts[0].match(/:(.*?);/);
          const mimeType = mimeMatch ? mimeMatch[1] : 'application/pdf';
          const base64Data = parts[1];

          const byteCharacters = atob(base64Data);
          const byteNumbers = new Uint8Array(byteCharacters.length);
          for (let i = 0; i < byteCharacters.length; i++) {
            byteNumbers[i] = byteCharacters.charCodeAt(i);
          }

          // Create blob URL so mobile browsers can open & download instantaneously
          const blob = new Blob([byteNumbers], { type: mimeType });
          localBlobUrl = URL.createObjectURL(blob);
          if (isMounted) setBlobUrl(localBlobUrl);

          loadingTask = pdfjsLib.getDocument({ data: byteNumbers });
        } else {
          // Remote HTTP/HTTPS URL
          localBlobUrl = rawReportUrl;
          if (isMounted) setBlobUrl(rawReportUrl);
          loadingTask = pdfjsLib.getDocument({
            url: rawReportUrl,
            withCredentials: false,
          });
        }

        const loadedPdf = await loadingTask.promise;
        if (!isMounted) return;

        setPdfDoc(loadedPdf);
        setNumPages(loadedPdf.numPages);
      } catch (err: any) {
        console.warn('PDF.js direct render fallback to embedded frame:', err);
        if (isMounted) {
          // Seamless fallback: embed native PDF iframe instead of a dead error screen
          setPdfDoc(null);
          setNumPages(0);
          setPdfFallbackIframe(true);
        }
      } finally {
        if (isMounted) setPdfLoading(false);
      }
    };

    loadPdfDocument();

    return () => {
      isMounted = false;
      if (localBlobUrl && localBlobUrl.startsWith('blob:')) {
        URL.revokeObjectURL(localBlobUrl);
      }
    };
  }, [rawReportUrl, isUnlocked]);

  // 3. Render all pages of PDF to HTML5 canvases with High-DPI support
  const renderAllPages = useCallback(async () => {
    if (!pdfDoc || numPages === 0) return;

    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      const canvas = canvasRefs.current[pageNum - 1];
      if (!canvas) continue;

      try {
        const page = await pdfDoc.getPage(pageNum);
        const pixelRatio = window.devicePixelRatio || 1.5;

        let effectiveScale = scale;
        if (containerRef.current) {
          const containerWidth = containerRef.current.clientWidth - 32;
          const defaultViewport = page.getViewport({ scale: 1 });
          if (containerWidth > 0 && defaultViewport.width > 0) {
            effectiveScale = (containerWidth / defaultViewport.width) * (scale / 1.2);
            effectiveScale = Math.max(0.6, Math.min(effectiveScale, 3.0));
          }
        }

        const viewport = page.getViewport({ scale: effectiveScale });
        const context = canvas.getContext('2d');
        if (!context) continue;

        canvas.width = Math.floor(viewport.width * pixelRatio);
        canvas.height = Math.floor(viewport.height * pixelRatio);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

        await page.render({
          canvasContext: context,
          viewport,
        }).promise;
      } catch (pageErr) {
        console.warn(`Error rendering PDF page ${pageNum}:`, pageErr);
      }
    }
  }, [pdfDoc, numPages, scale]);

  useEffect(() => {
    renderAllPages();
  }, [renderAllPages]);

  useEffect(() => {
    const handleResize = () => {
      renderAllPages();
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [renderAllPages]);

  // Passcode Unlock Submit
  const handleUnlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (cooldownSeconds > 0) return;

    if (verifyBarcodePasscode(passcodeInput, securityConfig)) {
      markBarcodeSessionUnlocked(securityConfig.passcodeHash);
      setPasscodeError('');
      setFailedAttempts(0);
      setPasscodeInput('');
      setIsUnlocked(true);
    } else {
      const nextFails = failedAttempts + 1;
      setFailedAttempts(nextFails);
      if (nextFails >= 5) {
        setLockoutUntil(Date.now() + 15000);
        setPasscodeError('تم إدخال رمز غير صحيح عدة مرات. يرجى الانتظار 15 ثانية.');
      } else {
        setPasscodeError('رمز الدخول غير صحيح، يرجى التحقق والمحاولة مرة أخرى.');
      }
      setPasscodeInput('');
      pinInputRef.current?.focus();
    }
  };

  const handleLockSession = () => {
    clearBarcodeSessionUnlock();
    setDevice(null);
    setRawReportUrl('');
    setPdfDoc(null);
    setNumPages(0);
    setIsUnlocked(false);
  };

  // Active Document Metadata
  const isRoomSurvey = Boolean(device?.isRoomSurvey || activeReportType === 'survey');
  const isPpm =
    !isRoomSurvey &&
    activeReportType !== 'qa' &&
    activeReportType !== 'qc' &&
    activeReportType !== 'quality';
  const reportTitleAr = isRoomSurvey
    ? 'تقرير وشهادة المسح الإشعاعي للغرفة'
    : isPpm
    ? 'تقرير الصيانة الوقائية السنوي (PPM)'
    : 'تقرير ضمان الجودة (QA)';
  const dueDate = isRoomSurvey
    ? device?.surveyDate || device?.maintDate
    : isPpm
    ? device?.maintDate
    : device?.qualDate;
  const daysLeft = dueDate ? getDaysRemaining(dueDate) : null;
  const complianceInfo = device ? getDeviceComplianceStatus(device as any) : null;
  const directTargetUrl = blobUrl || rawReportUrl;

  // Actions
  const handleDownload = () => {
    if (!directTargetUrl) return;
    const a = document.createElement('a');
    a.href = directTargetUrl;
    const cleanDevName = (device?.name || 'Device').replace(/[^a-zA-Z0-9_\u0600-\u06FF-]/g, '_');
    a.download = isRoomSurvey
      ? `Radiation_Survey_Room_${device?.roomNumber || 'Room'}.pdf`
      : `${isPpm ? 'PPM_Report' : 'QA_Report'}_${cleanDevName}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleOpenDirect = () => {
    if (!directTargetUrl) return;
    const win = window.open(directTargetUrl, '_blank', 'noopener,noreferrer');
    if (!win) {
      window.location.href = directTargetUrl;
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2500);
    }
  };

  const handleSwitchReport = (type: 'ppm' | 'qa') => {
    if (!deviceId) return;
    navigate(`/public/report/${deviceId}/${type}`);
  };

  const handleZoomIn = () => setScale((prev) => Math.min(prev + 0.25, 2.5));
  const handleZoomOut = () => setScale((prev) => Math.max(prev - 0.25, 0.7));
  const handleResetZoom = () => setScale(1.2);

  // Determine neutral scan category label for the Lock Screen (without exposing record details)
  const scanLabelAr =
    reportType === 'survey' || reportType === 'room'
      ? 'تقرير المسح الإشعاعي للغرفة (Radiation Survey Room)'
      : reportType === 'qa' || reportType === 'qc' || reportType === 'quality'
      ? 'تقرير ضمان الجودة (QA Report)'
      : reportType === 'device'
      ? 'بطاقة الجهاز وتقارير الصيانة والجودة'
      : 'تقرير الصيانة الوقائية (PPM Report)';

  // --- Screen 0: Checking Security Config ---
  if (securityChecking) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-center text-white" dir="rtl">
        <div className="w-16 h-16 rounded-2xl bg-sky-500/15 border border-sky-500/25 flex items-center justify-center mb-4 text-sky-400">
          <Loading />
        </div>
        <h2 className="text-lg font-bold">جاري التحقق من بوابة التقرير...</h2>
      </div>
    );
  }

  // --- Screen 1: Barcode Passcode Gate (Required before fetching/opening report) ---
  if (!isUnlocked) {
    return (
      <div
        className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6"
        dir="rtl"
      >
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
          {/* Lock Icon & Heading */}
          <div className="text-center space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto text-2xl">
              <i className="fas fa-lock"></i>
            </div>
            <div className="space-y-1">
              <h1 className="text-xl font-black text-white">
                تقرير محمي برمز دخول
              </h1>
              <p className="text-xs text-slate-400 leading-relaxed">
                أدخل رمز التحقق المعتمد لفتح{' '}
                <span className="text-slate-200 font-bold">{scanLabelAr}</span>
              </p>
            </div>
          </div>

          <form onSubmit={handleUnlockSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="barcode-passcode-input"
                className="text-xs font-bold text-slate-300 block mb-2"
              >
                رمز الدخول (Passcode):
              </label>
              <div className="relative">
                <input
                  id="barcode-passcode-input"
                  ref={pinInputRef}
                  type={showPasscode ? 'text' : 'password'}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={passcodeInput}
                  onChange={(e) => {
                    setPasscodeInput(e.target.value);
                    if (passcodeError) setPasscodeError('');
                  }}
                  placeholder="•••••"
                  disabled={cooldownSeconds > 0}
                  className="w-full min-h-[54px] px-4 pe-12 rounded-2xl bg-slate-950 border border-slate-700 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 text-center text-2xl font-mono font-black tracking-[0.3em] text-white outline-none transition-all disabled:opacity-50"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((v) => !v)}
                  className="absolute inset-y-0 end-0 min-w-[48px] flex items-center justify-center text-slate-400 hover:text-white transition-colors"
                  aria-label={showPasscode ? 'إخفاء الرمز' : 'إظهار الرمز'}
                >
                  <i className={`fas ${showPasscode ? 'fa-eye-slash' : 'fa-eye'} text-sm`}></i>
                </button>
              </div>
            </div>

            {passcodeError && (
              <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-800/80 text-rose-300 text-xs font-bold flex items-center gap-2">
                <i className="fas fa-exclamation-triangle shrink-0"></i>
                <span>
                  {cooldownSeconds > 0
                    ? `محاولات خاطئة متكررة — انتظر ${cooldownSeconds} ثانية`
                    : passcodeError}
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={!passcodeInput.trim() || cooldownSeconds > 0}
              className="w-full min-h-[50px] py-3 px-4 rounded-2xl bg-sky-600 hover:bg-sky-500 active:scale-[0.98] disabled:opacity-40 text-white text-sm font-black flex items-center justify-center gap-2 shadow-lg shadow-sky-900/40 transition-all cursor-pointer"
            >
              <i className="fas fa-unlock-alt"></i>
              <span>فتح وعرض التقرير</span>
            </button>
          </form>

          <div className="pt-3 border-t border-slate-800 text-center text-[11px] text-slate-500">
            <span>حماية تقارير الأجهزة الطبية والمسح الإشعاعي للغرف</span>
          </div>
        </div>
      </div>
    );
  }

  // --- Screen 2: Loading Report Record ---
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-center text-white" dir="rtl">
        <div className="w-16 h-16 rounded-2xl bg-sky-500/20 flex items-center justify-center mb-4 text-sky-400">
          <Loading />
        </div>
        <h2 className="text-xl font-bold tracking-tight">جاري تجهيز وفتح التقرير...</h2>
        <p className="text-xs text-slate-400 mt-2">يتم تحضير ملف الـ PDF للعرض السريع</p>
      </div>
    );
  }

  // --- Screen 3: Error Screen (Invalid Device / Missing DB record) ---
  if (error || !device) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 text-white" dir="rtl">
        <div className="max-w-md w-full bg-slate-800 rounded-3xl p-6 sm:p-8 text-center border border-slate-700 shadow-2xl space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/10 text-amber-400 flex items-center justify-center mx-auto text-2xl border border-amber-500/20">
            <i className="fas fa-exclamation-triangle"></i>
          </div>
          <h2 className="text-lg font-bold text-slate-100">{error || 'السجل غير موجود'}</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            تأكد من مسح الرمز الصحيح المطبوع على الملصق المعتمد.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="w-full min-h-[44px] py-3 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-sm font-bold transition-all"
          >
            إعادة المحاولة
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans" dir="rtl">
      {/* Compact Sticky Top Toolbar (<= 15% mobile height) */}
      <header className="sticky top-0 z-50 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 shadow-lg px-3 py-2.5 sm:px-6 print:hidden">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
          {/* Document Brand & Title */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center text-white text-base shrink-0 ${
                isRoomSurvey
                  ? 'bg-amber-600'
                  : isPpm
                  ? 'bg-sky-600'
                  : 'bg-indigo-600'
              }`}
            >
              <i className={`fas ${isRoomSurvey ? 'fa-radiation' : isPpm ? 'fa-tools' : 'fa-certificate'}`}></i>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs sm:text-sm font-black text-white truncate max-w-[170px] sm:max-w-[300px]">
                  {isRoomSurvey ? `غرفة ${device.roomNumber}` : device.name || 'Medical Device'}
                </span>
                <span className="text-[11px] font-mono text-slate-400 hidden sm:inline">
                  {isRoomSurvey
                    ? `· ${device.model || device.device || 'أجهزة الأشعة'}`
                    : `· غرفة ${device.roomNumber || device.room || 'غير محدد'}`}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate max-w-[210px] sm:max-w-md">
                {reportTitleAr}
              </p>
            </div>
          </div>

          {/* Viewer Actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            {numPages > 0 && !isImage && (
              <div className="hidden md:flex items-center bg-slate-800 rounded-xl border border-slate-700 px-1 py-0.5 text-xs">
                <button
                  onClick={handleZoomOut}
                  className="w-8 h-8 flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-700 rounded-lg transition"
                  title="تصغير"
                >
                  <i className="fas fa-minus text-[10px]"></i>
                </button>
                <button
                  onClick={handleResetZoom}
                  className="px-2 h-8 flex items-center justify-center font-mono text-[11px] tabular-nums text-slate-300 hover:text-white"
                  title="إعادة ضبط الحجم"
                >
                  {Math.round(scale * 100)}%
                </button>
                <button
                  onClick={handleZoomIn}
                  className="w-8 h-8 flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-700 rounded-lg transition"
                  title="تكبير"
                >
                  <i className="fas fa-plus text-[10px]"></i>
                </button>
              </div>
            )}

            <button
              onClick={handlePrint}
              className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center text-xs transition"
              title="طباعة التقرير"
            >
              <i className="fas fa-print"></i>
            </button>

            <button
              onClick={handleShare}
              className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center text-xs transition"
              title="نسخ رابط التقرير"
            >
              <i className={`fas ${isCopied ? 'fa-check text-emerald-400' : 'fa-share-alt'}`}></i>
            </button>

            {securityConfig.enabled && (
              <button
                onClick={handleLockSession}
                className="px-3 h-10 rounded-xl bg-slate-800 hover:bg-amber-950/60 border border-slate-700 hover:border-amber-600/50 text-amber-400 flex items-center justify-center gap-1.5 text-xs font-bold transition whitespace-nowrap shrink-0"
                title="قفل التقرير"
              >
                <i className="fas fa-lock"></i>
                <span className="hidden sm:inline">قفل</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        ref={containerRef}
        className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-6 flex flex-col items-center bg-slate-950 space-y-4"
      >
        {/* Easy-Access Report Info & One-Tap Action Bar (Mobile & Desktop) */}
        <section className="w-full max-w-5xl bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-4 space-y-3 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <span>
                {isRoomSurvey ? 'الغرفة:' : 'الغرفة:'}{' '}
                <strong className="text-white font-mono">{device.roomNumber || device.room || 'غير محدد'}</strong>
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              {isRoomSurvey ? (
                <span>
                  الجهاز / المعدة:{' '}
                  <strong className="text-white">{device.model || device.device || 'أجهزة الأشعة'}</strong>
                </span>
              ) : (
                <span>
                  الرقم التسلسلي:{' '}
                  <strong className="text-white font-mono">{device.serial || 'N/A'}</strong>
                </span>
              )}
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="tabular-nums">
                {isRoomSurvey ? 'صلاحية المسح:' : `صلاحية ${isPpm ? 'PPM' : 'QA'}:`}{' '}
                <strong
                  className={`font-mono ${
                    daysLeft === null
                      ? 'text-slate-300'
                      : daysLeft <= 0
                      ? 'text-rose-400'
                      : daysLeft <= 30
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                  }`}
                >
                  {dueDate || 'غير محدد'}
                  {daysLeft !== null &&
                    ` (${daysLeft <= 0 ? `منتهي منذ ${Math.abs(daysLeft)} يوم` : `متبقي ${daysLeft} يوم`})`}
                </strong>
              </span>
            </div>

            {!isRoomSurvey && (
              <div className="flex items-center gap-1 p-1 bg-slate-950 rounded-xl border border-slate-800">
                <button
                  onClick={() => handleSwitchReport('ppm')}
                  className={`px-3 min-h-[36px] rounded-lg text-xs font-black transition-all whitespace-nowrap shrink-0 ${
                    isPpm ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  تقرير PPM
                </button>
                <button
                  onClick={() => handleSwitchReport('qa')}
                  className={`px-3 min-h-[36px] rounded-lg text-xs font-black transition-all whitespace-nowrap shrink-0 ${
                    !isPpm ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  تقرير QA
                </button>
              </div>
            )}
          </div>

          {/* 1-Tap Large Open / Download Buttons (Fastest way on phones!) */}
          {rawReportUrl && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleOpenDirect}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-md shadow-emerald-950/50 transition-all cursor-pointer whitespace-nowrap"
              >
                <i className="fas fa-file-pdf text-base"></i>
                <span>فتح التقرير كاملاً الآن (PDF)</span>
                <i className="fas fa-external-link-alt text-[11px] opacity-80"></i>
              </button>

              <button
                type="button"
                onClick={handleDownload}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 active:scale-[0.98] text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-md shadow-sky-950/50 transition-all cursor-pointer whitespace-nowrap"
              >
                <i className="fas fa-download text-sm"></i>
                <span>تحميل نسخة على الجهاز</span>
              </button>
            </div>
          )}
        </section>

        {/* Case 1: Empty / No document attached yet */}
        {!rawReportUrl && (
          <div className="max-w-lg w-full my-auto bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 text-center space-y-4 shadow-xl">
            <div
              className={`w-16 h-16 rounded-2xl border flex items-center justify-center mx-auto text-2xl ${
                isRoomSurvey
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                  : 'bg-slate-800 border-slate-700 text-slate-400'
              }`}
            >
              <i className={`fas ${isRoomSurvey ? 'fa-radiation' : 'fa-file-pdf'}`}></i>
            </div>
            <div className="space-y-1">
              <h3 className="text-base sm:text-lg font-bold text-white">
                {isRoomSurvey
                  ? 'شهادة المسح الإشعاعي للغرفة قيد التحديث'
                  : `لا يوجد تقرير PDF مرفق حالياً لـ (${isPpm ? 'PPM' : 'QA'})`}
              </h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
                {isRoomSurvey
                  ? 'الغرفة مسجلة ومعتمدة بالنظام، ولم يتم رفع ملف التقرير لهذه الغرفة بعد.'
                  : 'الجهاز مسجل ومعتمد بالنظام، ولكن لم يتم إرفاق ملف الفحص الأخير بعد.'}
              </p>
            </div>

            <div className="bg-slate-950/80 rounded-2xl p-4 border border-slate-800 text-right space-y-2 text-xs">
              <div className="flex justify-between border-b border-slate-800/80 pb-2">
                <span className="text-slate-400">{isRoomSurvey ? 'رقم الغرفة:' : 'اسم الجهاز:'}</span>
                <span className="font-bold text-white">{isRoomSurvey ? `غرفة ${device.roomNumber}` : device.name}</span>
              </div>
              <div className="flex justify-between border-b border-slate-800/80 pb-2">
                <span className="text-slate-400">{isRoomSurvey ? 'الجهاز / المعدة:' : 'رقم الغرفة:'}</span>
                <span className="font-mono text-sky-400">
                  {isRoomSurvey ? device.model || 'أجهزة الأشعة والتصوير' : device.roomNumber || device.room || 'N/A'}
                </span>
              </div>
              {!isRoomSurvey && (
                <div className="flex justify-between border-b border-slate-800/80 pb-2">
                  <span className="text-slate-400">الرقم التسلسلي (SN):</span>
                  <span className="font-mono text-white">{device.serial || 'N/A'}</span>
                </div>
              )}
              <div className="flex justify-between border-b border-slate-800/80 pb-2">
                <span className="text-slate-400">تاريخ انتهاء الصلاحية:</span>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    daysLeft === null
                      ? 'text-slate-400'
                      : daysLeft <= 0
                      ? 'text-rose-400'
                      : daysLeft <= 30
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                  }`}
                >
                  {dueDate || 'غير محدد'}
                  {daysLeft !== null &&
                    ` (${daysLeft <= 0 ? `منتهي منذ ${Math.abs(daysLeft)} يوم` : `باقي ${daysLeft} يوم`})`}
                </span>
              </div>
              {device.notes && (
                <div className="flex justify-between border-b border-slate-800/80 pb-2">
                  <span className="text-slate-400">ملاحظات:</span>
                  <span className="text-slate-300 max-w-xs truncate">{device.notes}</span>
                </div>
              )}
              {complianceInfo && !isRoomSurvey && (
                <div className="pt-1 flex items-center justify-between">
                  <span className="text-slate-400">حالة التفتيش والامتثال:</span>
                  <span className="font-bold text-slate-200">{complianceInfo.titleAr}</span>
                </div>
              )}
            </div>

            {!isRoomSurvey && (
              <div className="pt-2 flex justify-center">
                <button
                  onClick={() => handleSwitchReport(isPpm ? 'qa' : 'ppm')}
                  className="min-h-[44px] px-5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-bold transition"
                >
                  عرض {isPpm ? 'تقرير الـ QA' : 'تقرير الـ PPM'} بدلاً من ذلك
                </button>
              </div>
            )}
          </div>
        )}

        {/* Case 2: Loading PDF pages */}
        {pdfLoading && (
          <div className="my-auto flex flex-col items-center justify-center p-8 space-y-3">
            <div className="w-12 h-12 rounded-xl bg-sky-500/10 flex items-center justify-center text-sky-400 text-xl animate-spin">
              <i className="fas fa-spinner"></i>
            </div>
            <p className="text-sm font-bold text-slate-200">جاري تجهيز صفحات المستند...</p>
            <span className="text-xs text-slate-500">يمكنك أيضاً الضغط على الزر الأخضر أعلاه للفتح الفوري</span>
          </div>
        )}

        {/* Case 3: Remote PDF Fallback (Embedded Iframe when browser CORS blocks PDF.js XHR) */}
        {pdfFallbackIframe && rawReportUrl && !isImage && (
          <div className="w-full max-w-5xl flex-1 flex flex-col space-y-3">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl h-[75vh] min-h-[480px]">
              <iframe
                src={rawReportUrl}
                title={reportTitleAr}
                className="w-full h-full bg-white"
              />
            </div>
          </div>
        )}

        {/* Case 4: Document is an Image (JPG/PNG) */}
        {isImage && rawReportUrl && (
          <div className="max-w-4xl w-full flex flex-col items-center my-auto p-2">
            <img
              src={directTargetUrl}
              alt={reportTitleAr}
              className="max-w-full max-h-[82vh] object-contain rounded-2xl shadow-2xl border border-slate-800 bg-black"
            />
          </div>
        )}

        {/* Case 5: PDF Document Pages Rendered via HTML5 Canvas */}
        {!isImage && !pdfFallbackIframe && numPages > 0 && (
          <div className="w-full flex flex-col items-center space-y-5 max-w-5xl">
            {Array.from({ length: numPages }).map((_, idx) => {
              const pageNumber = idx + 1;
              return (
                <div
                  key={`pdf-page-${pageNumber}`}
                  className="flex flex-col items-center w-full"
                >
                  <div className="w-full flex items-center justify-between max-w-[850px] px-2 mb-1.5 text-[11px] text-slate-400 font-mono tabular-nums">
                    <span>صفحة {pageNumber} من {numPages}</span>
                    <span className="text-[10px] text-slate-500 hidden sm:inline">
                      {device.name} · {isRoomSurvey ? 'مسح إشعاعي' : isPpm ? 'PPM' : 'QA'}
                    </span>
                  </div>

                  <div className="relative bg-white rounded-xl shadow-2xl shadow-black/80 overflow-hidden border border-slate-700/50 flex items-center justify-center max-w-full">
                    <canvas
                      ref={(el) => (canvasRefs.current[idx] = el)}
                      className="block max-w-full h-auto"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};

export default PublicReportViewer;
