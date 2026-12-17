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

// Import PDF.js for strictly view-only canvas rendering
import * as pdfjsLib from 'pdfjs-dist';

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

  const deviceId = paramDeviceId || searchParams.get('deviceId') || searchParams.get('reportId') || '';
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

  // View-Only Canvas Rendering State (PDF.js + Protected Image Canvas)
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [pdfLoading, setPdfLoading] = useState<boolean>(false);
  const [documentRenderError, setDocumentRenderError] = useState<string>('');
  const [scale, setScale] = useState<number>(1.2);
  const [isImage, setIsImage] = useState<boolean>(false);
  const [loadedImageElement, setLoadedImageElement] = useState<HTMLImageElement | null>(null);
  const [protectionToast, setProtectionToast] = useState<string>('');
  const [privacyShieldActive, setPrivacyShieldActive] = useState<boolean>(false);
  const [captureBlackoutUntil, setCaptureBlackoutUntil] = useState<number>(0);
  const [sessionStamp] = useState<string>(() => {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
  });

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([]);
  const imageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pinInputRef = useRef<HTMLInputElement>(null);

  const showBlockedNotice = useCallback((msg: string) => {
    setProtectionToast(msg);
  }, []);

  useEffect(() => {
    if (!protectionToast) return;
    const t = window.setTimeout(() => setProtectionToast(''), 2800);
    return () => window.clearTimeout(t);
  }, [protectionToast]);

  // Clear temporary blackout timer after screenshot hotkey detection
  useEffect(() => {
    if (!captureBlackoutUntil) return;
    const remaining = captureBlackoutUntil - Date.now();
    if (remaining <= 0) {
      setCaptureBlackoutUntil(0);
      return;
    }
    const timer = window.setTimeout(() => setCaptureBlackoutUntil(0), remaining);
    return () => window.clearTimeout(timer);
  }, [captureBlackoutUntil]);

  // Enforce strict View-Only & Anti-Screenshot defenses: block Print/Save/DevTools, hide on blur/background/app-switcher, blackout on PrintScreen/Snipping hotkeys
  useEffect(() => {
    document.body.classList.add('view-only-no-print');

    const triggerCaptureBlackout = (msg: string) => {
      setCaptureBlackoutUntil(Date.now() + 3000);
      showBlockedNotice(msg);
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText('').catch(() => {});
        }
      } catch {}
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = (e.key || '').toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (key === 'p' || key === 's' || key === 'u')) {
        e.preventDefault();
        e.stopPropagation();
        showBlockedNotice('الطباعة والحفظ غير مسموح بهما — التقرير للمشاهدة فقط');
      } else if (
        key === 'printscreen' ||
        ((e.metaKey || e.ctrlKey) && e.shiftKey && ['s', '3', '4', '5'].includes(key))
      ) {
        e.preventDefault();
        e.stopPropagation();
        triggerCaptureBlackout('تم رصد محاولة التقاط شاشة — تم إخفاء التقرير مؤقتاً');
      } else if (
        key === 'f12' ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && ['i', 'j', 'c'].includes(key))
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const key = (e.key || '').toLowerCase();
      if (key === 'printscreen') {
        triggerCaptureBlackout('التقاط الشاشة غير مصرح به — تم إخفاء المحتوى مؤقتاً');
      }
    };

    const handleVisibilityOrBlur = () => {
      if (document.visibilityState !== 'visible' || !document.hasFocus()) {
        setPrivacyShieldActive(true);
      }
    };

    const handleFocus = () => {
      if (document.visibilityState === 'visible') {
        setPrivacyShieldActive(false);
      }
    };

    const handleBeforePrint = (e: Event) => {
      e.preventDefault?.();
      showBlockedNotice('الطباعة غير مصرح بها — هذا التقرير للمشاهدة فقط');
    };

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keyup', handleKeyUp, true);
    window.addEventListener('blur', handleVisibilityOrBlur);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrBlur);
    window.addEventListener('beforeprint', handleBeforePrint);

    return () => {
      document.body.classList.remove('view-only-no-print');
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keyup', handleKeyUp, true);
      window.removeEventListener('blur', handleVisibilityOrBlur);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrBlur);
      window.removeEventListener('beforeprint', handleBeforePrint);
    };
  }, [showBlockedNotice]);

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

        if (!isSurveyRequested) {
          const deviceDocRef = doc(db, 'inventory_devices', deviceId);
          const deviceSnap = await getDoc(deviceDocRef);
          if (deviceSnap.exists()) {
            foundData = { id: deviceSnap.id, ...deviceSnap.data() } as PublicDeviceInfo;
          }
        }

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

  // 2. Load PDF or Image strictly for Canvas Rendering (NO raw <iframe> / <img> / downloadable blob links)
  useEffect(() => {
    if (!isUnlocked) return;
    let isMounted = true;
    let tempObjectUrl: string | null = null;

    setDocumentRenderError('');

    if (!rawReportUrl) {
      setPdfDoc(null);
      setNumPages(0);
      setIsImage(false);
      setLoadedImageElement(null);
      return;
    }

    const checkIsImage =
      rawReportUrl.startsWith('data:image/') ||
      /\.(jpg|jpeg|png|webp|gif|bmp)($|\?)/i.test(rawReportUrl);

    if (checkIsImage) {
      setIsImage(true);
      setPdfDoc(null);
      setNumPages(0);
      setPdfLoading(true);
      setLoadedImageElement(null);

      const loadProtectedImage = async () => {
        try {
          const loadImg = (srcUrl: string, useCors: boolean) =>
            new Promise<HTMLImageElement>((resolve, reject) => {
              const img = new Image();
              if (useCors) img.crossOrigin = 'anonymous';
              img.onload = () => resolve(img);
              img.onerror = () => reject(new Error('Image load failed'));
              img.src = srcUrl;
            });

          let imgEl: HTMLImageElement;
          if (rawReportUrl.startsWith('data:')) {
            imgEl = await loadImg(rawReportUrl, false);
          } else {
            try {
              imgEl = await loadImg(rawReportUrl, true);
            } catch {
              const proxyResp = await fetch(
                `/api/public/report-stream?url=${encodeURIComponent(rawReportUrl)}`
              );
              if (!proxyResp.ok) throw new Error('Proxy image fetch failed');
              const blob = await proxyResp.blob();
              tempObjectUrl = URL.createObjectURL(blob);
              imgEl = await loadImg(tempObjectUrl, false);
            }
          }

          if (!isMounted) return;
          setLoadedImageElement(imgEl);
        } catch (err) {
          console.warn('View-only image load error:', err);
          if (isMounted) {
            setDocumentRenderError('تعذر عرض صورة التقرير في وضع المشاهدة المحمية.');
          }
        } finally {
          if (tempObjectUrl) {
            URL.revokeObjectURL(tempObjectUrl);
            tempObjectUrl = null;
          }
          if (isMounted) setPdfLoading(false);
        }
      };

      loadProtectedImage();
      return () => {
        isMounted = false;
        if (tempObjectUrl) URL.revokeObjectURL(tempObjectUrl);
      };
    }

    setIsImage(false);
    setLoadedImageElement(null);
    setPdfLoading(true);

    const loadPdfDocument = async () => {
      try {
        let loadedPdf: pdfjsLib.PDFDocumentProxy;

        if (rawReportUrl.startsWith('data:')) {
          const parts = rawReportUrl.split(',');
          const base64Data = parts[1] || '';
          const byteCharacters = atob(base64Data);
          const byteNumbers = new Uint8Array(byteCharacters.length);
          for (let i = 0; i < byteCharacters.length; i++) {
            byteNumbers[i] = byteCharacters.charCodeAt(i);
          }
          loadedPdf = await pdfjsLib.getDocument({ data: byteNumbers }).promise;
        } else {
          try {
            loadedPdf = await pdfjsLib.getDocument({
              url: rawReportUrl,
              withCredentials: false,
            }).promise;
          } catch {
            // CORS-safe fallback via server read-only stream so PDF renders purely on Canvas without exposing native browser PDF download/print controls
            const proxyResp = await fetch(
              `/api/public/report-stream?url=${encodeURIComponent(rawReportUrl)}`
            );
            if (!proxyResp.ok) {
              throw new Error(`Proxy returned ${proxyResp.status}`);
            }
            const buffer = await proxyResp.arrayBuffer();
            const bytes = new Uint8Array(buffer);
            loadedPdf = await pdfjsLib.getDocument({ data: bytes }).promise;
          }
        }

        if (!isMounted) return;
        setPdfDoc(loadedPdf);
        setNumPages(loadedPdf.numPages);
      } catch (err: any) {
        console.warn('Protected PDF canvas render error:', err);
        if (isMounted) {
          setPdfDoc(null);
          setNumPages(0);
          setDocumentRenderError('تعذر تحميل ملف التقرير للعرض المحمي. يرجى التأكد من اتصال الشبكة والمحاولة مجدداً.');
        }
      } finally {
        if (isMounted) setPdfLoading(false);
      }
    };

    loadPdfDocument();

    return () => {
      isMounted = false;
    };
  }, [rawReportUrl, isUnlocked]);

  // 3a. Render all pages of PDF to HTML5 canvases with High-DPI support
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

  // 3b. Render protected Image onto HTML5 Canvas (prevents mobile long-press "Save Image")
  const renderProtectedImageCanvas = useCallback(() => {
    if (!loadedImageElement || !imageCanvasRef.current) return;
    const canvas = imageCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pixelRatio = window.devicePixelRatio || 1.5;
    const maxContainerWidth = containerRef.current
      ? Math.max(260, containerRef.current.clientWidth - 32)
      : 820;
    const targetDisplayWidth = Math.min(
      Math.floor(maxContainerWidth * (scale / 1.2)),
      loadedImageElement.naturalWidth * (scale / 1.2)
    );
    const aspectRatio = loadedImageElement.naturalHeight / Math.max(1, loadedImageElement.naturalWidth);
    const displayWidth = Math.max(240, Math.floor(targetDisplayWidth));
    const displayHeight = Math.max(180, Math.floor(displayWidth * aspectRatio));

    canvas.width = Math.floor(displayWidth * pixelRatio);
    canvas.height = Math.floor(displayHeight * pixelRatio);
    canvas.style.width = `${displayWidth}px`;
    canvas.style.height = `${displayHeight}px`;

    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.clearRect(0, 0, displayWidth, displayHeight);
    ctx.drawImage(loadedImageElement, 0, 0, displayWidth, displayHeight);
  }, [loadedImageElement, scale]);

  useEffect(() => {
    renderAllPages();
    renderProtectedImageCanvas();
  }, [renderAllPages, renderProtectedImageCanvas]);

  useEffect(() => {
    const handleResize = () => {
      renderAllPages();
      renderProtectedImageCanvas();
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [renderAllPages, renderProtectedImageCanvas]);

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
    setLoadedImageElement(null);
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

  const handleSwitchReport = (type: 'ppm' | 'qa') => {
    if (!deviceId) return;
    navigate(`/public/report/${deviceId}/${type}`);
  };

  const handleZoomIn = () => setScale((prev) => Math.min(prev + 0.25, 2.5));
  const handleZoomOut = () => setScale((prev) => Math.max(prev - 0.25, 0.7));
  const handleResetZoom = () => setScale(1.2);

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
        className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6 view-only-protected"
        dir="rtl"
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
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
            <span>حماية تقارير الأجهزة الطبية والمسح الإشعاعي — للمشاهدة فقط</span>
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
        <p className="text-xs text-slate-400 mt-2">يتم تحضير العرض المحمي (للمشاهدة فقط)</p>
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
    <div
      className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans view-only-protected select-none"
      dir="rtl"
      onContextMenu={(e) => {
        e.preventDefault();
        showBlockedNotice('النسخ والحفظ غير متاحين — للمشاهدة فقط');
      }}
      onCopy={(e) => {
        e.preventDefault();
        showBlockedNotice('نسخ المحتوى غير مسموح — للمشاهدة فقط');
      }}
      onDragStart={(e) => e.preventDefault()}
    >
      {/* Compact Sticky Top Toolbar */}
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
                <span className="text-xs sm:text-sm font-black text-white truncate max-w-[160px] sm:max-w-[300px]">
                  {isRoomSurvey ? `غرفة ${device.roomNumber}` : device.name || 'Medical Device'}
                </span>
                <span className="text-[11px] font-mono text-slate-400 hidden sm:inline">
                  {isRoomSurvey
                    ? `· ${device.model || device.device || 'أجهزة الأشعة'}`
                    : `· غرفة ${device.roomNumber || device.room || 'غير محدد'}`}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate max-w-[200px] sm:max-w-md">
                {reportTitleAr}
              </p>
            </div>
          </div>

          {/* View-Only Controls (Zoom + Security Lock, NO Print/Download/Save) */}
          <div className="flex items-center gap-1.5 shrink-0">
            {((numPages > 0 && !isImage) || (isImage && loadedImageElement)) && (
              <div className="flex items-center bg-slate-800 rounded-xl border border-slate-700 px-1 py-0.5 text-xs">
                <button
                  type="button"
                  onClick={handleZoomOut}
                  className="w-9 h-9 flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-700 rounded-lg transition cursor-pointer"
                  title="تصغير"
                  aria-label="تصغير"
                >
                  <i className="fas fa-minus text-[10px]"></i>
                </button>
                <button
                  type="button"
                  onClick={handleResetZoom}
                  className="px-2 h-9 flex items-center justify-center font-mono text-[11px] tabular-nums text-slate-300 hover:text-white cursor-pointer"
                  title="إعادة ضبط الحجم"
                >
                  {Math.round(scale * 100)}%
                </button>
                <button
                  type="button"
                  onClick={handleZoomIn}
                  className="w-9 h-9 flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-700 rounded-lg transition cursor-pointer"
                  title="تكبير"
                  aria-label="تكبير"
                >
                  <i className="fas fa-plus text-[10px]"></i>
                </button>
              </div>
            )}

            <div className="hidden sm:flex items-center gap-1.5 px-3 h-10 rounded-xl bg-emerald-950/60 border border-emerald-700/50 text-emerald-300 text-xs font-bold whitespace-nowrap">
              <i className="fas fa-eye"></i>
              <span>للمشاهدة فقط</span>
            </div>

            {securityConfig.enabled && (
              <button
                type="button"
                onClick={handleLockSession}
                className="px-3 h-10 rounded-xl bg-slate-800 hover:bg-amber-950/60 border border-slate-700 hover:border-amber-600/50 text-amber-400 flex items-center justify-center gap-1.5 text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer"
                title="قفل التقرير"
              >
                <i className="fas fa-lock"></i>
                <span className="hidden sm:inline">قفل</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Blocked Action Toast */}
      {protectionToast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[100] px-4 py-2.5 rounded-2xl bg-amber-950/95 border border-amber-500/60 text-amber-200 text-xs font-bold shadow-2xl flex items-center gap-2 whitespace-nowrap pointer-events-none">
          <i className="fas fa-shield-alt text-amber-400"></i>
          <span>{protectionToast}</span>
        </div>
      )}

      {/* Main Content */}
      <main
        ref={containerRef}
        className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-6 flex flex-col items-center bg-slate-950 space-y-4 print:hidden"
      >
        {/* Report Metadata & View-Only Notice Bar (No Download / No Print / No External Raw File Links) */}
        <section className="w-full max-w-5xl bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <span>
                الغرفة:{' '}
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
                  type="button"
                  onClick={() => handleSwitchReport('ppm')}
                  className={`px-3 min-h-[36px] rounded-lg text-xs font-black transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    isPpm ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  تقرير PPM
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchReport('qa')}
                  className={`px-3 min-h-[36px] rounded-lg text-xs font-black transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    !isPpm ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  تقرير QA
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5 text-emerald-300 font-bold">
              <i className="fas fa-shield-alt"></i>
              <span>عرض آمن — للمشاهدة فقط (التحميل والحفظ والطباعة معطّلة)</span>
            </span>
            {numPages > 0 && !isImage && (
              <span className="font-mono text-slate-400 tabular-nums shrink-0">
                {numPages} {numPages === 1 ? 'صفحة' : 'صفحات'}
              </span>
            )}
          </div>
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
                  type="button"
                  onClick={() => handleSwitchReport(isPpm ? 'qa' : 'ppm')}
                  className="min-h-[44px] px-5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
                >
                  عرض {isPpm ? 'تقرير الـ QA' : 'تقرير الـ PPM'} بدلاً من ذلك
                </button>
              </div>
            )}
          </div>
        )}

        {/* Case 2: Loading Document */}
        {pdfLoading && (
          <div className="my-auto flex flex-col items-center justify-center p-8 space-y-3">
            <div className="w-12 h-12 rounded-xl bg-sky-500/10 flex items-center justify-center text-sky-400 text-xl animate-spin">
              <i className="fas fa-spinner"></i>
            </div>
            <p className="text-sm font-bold text-slate-200">جاري تجهيز صفحات المستند للعرض الآمن...</p>
          </div>
        )}

        {/* Case 3: Protected Render Error */}
        {!pdfLoading && documentRenderError && rawReportUrl && (
          <div className="max-w-md w-full bg-slate-900 border border-rose-900/60 rounded-3xl p-6 text-center space-y-3 shadow-xl">
            <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center mx-auto text-xl">
              <i className="fas fa-file-shield"></i>
            </div>
            <h3 className="text-sm font-bold text-white">{documentRenderError}</h3>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-5 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold transition cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        )}

        {/* Case 4: Document is an Image Rendered on Protected Canvas (No <img> tag to prevent Long-Press Save) */}
        {isImage && !pdfLoading && loadedImageElement && (
          <div className="max-w-4xl w-full flex flex-col items-center my-auto p-2">
            <div
              className="relative bg-slate-900 rounded-2xl shadow-2xl border border-slate-800 overflow-hidden flex items-center justify-center max-w-full"
              onContextMenu={(e) => e.preventDefault()}
            >
              <canvas
                ref={imageCanvasRef}
                className="block max-w-full h-auto pointer-events-none"
              />
              {/* Protective overlay blocks mobile long-press & embeds dense forensic watermark grid */}
              <div
                aria-hidden="true"
                className="absolute inset-0 z-10 pointer-events-auto overflow-hidden grid grid-cols-2 grid-rows-3 place-items-center gap-6 p-4"
                onContextMenu={(e) => {
                  e.preventDefault();
                  showBlockedNotice('حفظ الصورة غير مسموح — للمشاهدة فقط');
                }}
              >
                {Array.from({ length: 6 }).map((_, wmIdx) => (
                  <div
                    key={`img-wm-${wmIdx}`}
                    className="-rotate-24 select-none pointer-events-none text-center text-slate-300/20 font-black leading-tight"
                  >
                    <div className="text-xs sm:text-sm whitespace-nowrap">للمشاهدة فقط · VIEW ONLY</div>
                    <div className="text-[10px] font-mono whitespace-nowrap">
                      {isRoomSurvey ? `RM-${device.roomNumber || ''}` : device.serial || device.name || ''} · {sessionStamp}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Case 5: PDF Document Pages Rendered Strictly via Protected HTML5 Canvas */}
        {!isImage && !pdfLoading && numPages > 0 && (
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
                      {device.name} · {isRoomSurvey ? 'مسح إشعاعي' : isPpm ? 'PPM' : 'QA'} · للمشاهدة فقط
                    </span>
                  </div>

                  <div
                    className="relative bg-white rounded-xl shadow-2xl shadow-black/80 overflow-hidden border border-slate-700/50 flex items-center justify-center max-w-full"
                    onContextMenu={(e) => {
                      e.preventDefault();
                      showBlockedNotice('حفظ الصفحة غير مسموح — للمشاهدة فقط');
                    }}
                  >
                    <canvas
                      ref={(el) => (canvasRefs.current[idx] = el)}
                      className="block max-w-full h-auto pointer-events-none"
                    />
                    {/* Protective surface overlay prevents long-press Save Image & stamps forensic tiled watermark */}
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 z-10 pointer-events-auto overflow-hidden grid grid-cols-2 grid-rows-3 place-items-center gap-6 p-4"
                      onContextMenu={(e) => {
                        e.preventDefault();
                        showBlockedNotice('حفظ أو طباعة التقرير غير مسموح — للمشاهدة فقط');
                      }}
                    >
                      {Array.from({ length: 6 }).map((_, wmIdx) => (
                        <div
                          key={`pdf-wm-${pageNumber}-${wmIdx}`}
                          className="-rotate-24 select-none pointer-events-none text-center text-slate-900/[0.08] font-black leading-tight"
                        >
                          <div className="text-xs sm:text-sm whitespace-nowrap">للمشاهدة فقط · VIEW ONLY</div>
                          <div className="text-[10px] font-mono whitespace-nowrap">
                            {isRoomSurvey ? `RM-${device.roomNumber || ''}` : device.serial || device.name || ''} · {sessionStamp}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Privacy Curtain on App Switch / Blur / Screenshot Hotkey */}
      {(privacyShieldActive || captureBlackoutUntil > Date.now()) && (
        <div
          className="fixed inset-0 z-[120] bg-slate-950/98 backdrop-blur-xl flex flex-col items-center justify-center p-6 text-center space-y-4"
          onClick={() => setPrivacyShieldActive(false)}
        >
          <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-400 flex items-center justify-center text-2xl">
            <i className="fas fa-user-shield"></i>
          </div>
          <h2 className="text-lg font-black text-white">تم إخفاء التقرير لحماية الخصوصية</h2>
          <p className="text-xs text-slate-400 max-w-xs leading-relaxed">
            تم حجب المحتوى تلقائياً عند مغادرة النافذة أو محاولة التقاط الشاشة.
          </p>
          {captureBlackoutUntil <= Date.now() && (
            <button
              type="button"
              onClick={() => setPrivacyShieldActive(false)}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-black transition cursor-pointer"
            >
              استئناف المشاهدة
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default PublicReportViewer;
