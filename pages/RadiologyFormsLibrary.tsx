import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLanguage } from '../contexts/LanguageContext';
import RecreatedHospitalForms, {
  DEFAULT_QUICK_FILL,
  QuickFillFields,
} from '../components/forms/RecreatedHospitalForms';
import { FormLogoContext } from '../components/forms/formPrimitives';
import { PrintFontScaleControl } from '../components/common/PrintFontScaleControl';
import {
  buildScaledFontCss,
  DEFAULT_PRINT_SCALE,
  loadPrintScale,
  savePrintScale,
} from '../utils/printFontScale';
import {
  FORM_CATEGORIES,
  FormCategoryKey,
  FormSourceType,
  getCategoryMeta,
  PART_XVI_INDEX,
  PRINT_MODE_META,
  PrintModeKey,
  RADIOLOGY_FORMS_CATALOG,
  RadiologyFormEntry,
  UPLOADED_FILES_AUDIT,
} from '../utils/radiologyFormsCatalog';

const FORMS_PRINT_SCALE_KEY = 'ajh_forms_print_font_scale';

type PageTab = 'library' | 'index' | 'audit';

const RadiologyFormsLibrary: React.FC = () => {
  const { dir, language } = useLanguage();
  const isAr = language === 'ar';

  const [activeTab, setActiveTab] = useState<PageTab>('library');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | FormCategoryKey>('all');
  const [printModeFilter, setPrintModeFilter] = useState<'all' | PrintModeKey>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | FormSourceType>('all');

  // Preview modal state
  const [activeForm, setActiveForm] = useState<RadiologyFormEntry | null>(null);
  const [showQuickFill, setShowQuickFill] = useState(false);
  const [quickFill, setQuickFill] = useState<QuickFillFields>(DEFAULT_QUICK_FILL);
  const [useOldLogo, setUseOldLogo] = useState<boolean>(() => {
    try {
      return localStorage.getItem('rf_use_old_logo') === 'true';
    } catch {
      return false;
    }
  });
  const [printScale, setPrintScale] = useState<number>(() =>
    loadPrintScale(FORMS_PRINT_SCALE_KEY, DEFAULT_PRINT_SCALE)
  );

  const handlePrintScaleChange = (next: number) => {
    setPrintScale(next);
    savePrintScale(FORMS_PRINT_SCALE_KEY, next);
  };

  const scaledFormsCss = useMemo(
    () => buildScaledFontCss('#radiology-printable-form .rf-sheet-body', printScale),
    [printScale]
  );

  const toggleLogoVariant = (old: boolean) => {
    setUseOldLogo(old);
    try {
      localStorage.setItem('rf_use_old_logo', old ? 'true' : 'false');
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    if (activeForm) {
      document.body.classList.add('print-radiology-form-only');
    } else {
      document.body.classList.remove('print-radiology-form-only');
    }
    return () => {
      document.body.classList.remove('print-radiology-form-only');
    };
  }, [activeForm]);

  const openFormPreview = (entry: RadiologyFormEntry) => {
    setActiveForm(entry);
    setShowQuickFill(false);
  };

  const openFormById = (id: string) => {
    const found = RADIOLOGY_FORMS_CATALOG.find(f => f.id === id);
    if (found) openFormPreview(found);
  };

  const stats = useMemo(() => {
    const total = RADIOLOGY_FORMS_CATALOG.length;
    const fromOriginal = RADIOLOGY_FORMS_CATALOG.filter(
      f => f.sourceType === 'recreated_from_original'
    ).length;
    const recreatedMissing = RADIOLOGY_FORMS_CATALOG.filter(
      f => f.sourceType === 'recreated_missing'
    ).length;
    const duplex = RADIOLOGY_FORMS_CATALOG.filter(
      f => f.printMode === 'duplex' || f.printMode === 'booklet'
    ).length;
    const single = RADIOLOGY_FORMS_CATALOG.filter(f => f.printMode === 'single').length;
    return { total, fromOriginal, recreatedMissing, duplex, single };
  }, []);

  const filteredForms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return RADIOLOGY_FORMS_CATALOG.filter(item => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (printModeFilter !== 'all' && item.printMode !== printModeFilter) return false;
      if (sourceFilter !== 'all' && item.sourceType !== sourceFilter) return false;
      if (!q) return true;
      return (
        item.titleEn.toLowerCase().includes(q) ||
        item.titleAr.toLowerCase().includes(q) ||
        item.indexNo.toLowerCase().includes(q) ||
        (item.indexPages || '').toLowerCase().includes(q) ||
        (item.originalFileName || '').toLowerCase().includes(q) ||
        item.keywords.some(k => k.toLowerCase().includes(q))
      );
    });
  }, [search, categoryFilter, printModeFilter, sourceFilter]);

  const handlePrintActive = () => {
    window.print();
  };

  const auditStatusMeta = (status: 'matched' | 'renamed' | 'reordered' | 'duplicate') => {
    switch (status) {
      case 'matched':
        return {
          label: isAr ? 'منقول ومطابق' : 'Recreated (Matched)',
          cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        };
      case 'reordered':
        return {
          label: isAr ? 'منقول + تصحيح ترتيب' : 'Recreated & Reordered',
          cls: 'bg-indigo-50 text-indigo-800 border-indigo-200',
        };
      case 'renamed':
        return {
          label: isAr ? 'منقول + تصحيح اسم' : 'Recreated & Renamed',
          cls: 'bg-amber-50 text-amber-800 border-amber-200',
        };
      case 'duplicate':
        return {
          label: isAr ? 'مكرر / تم دمجه' : 'Merged Duplicate',
          cls: 'bg-rose-50 text-rose-800 border-rose-200',
        };
    }
  };

  const supportsQuickFill = Boolean(activeForm?.supportsQuickFill);

  return (
    <div className="max-w-[1440px] mx-auto space-y-5 pb-20 px-2 sm:px-0" dir={dir}>
      {/* Global Print Isolation CSS — portaled outside #root so ALL pages paginate cleanly (portrait & landscape) */}
      <style>{`
        #radiology-printable-form .rf-sheet-body > div:only-child:not(.grid) {
          flex: 1 1 auto;
          display: flex;
          flex-direction: column;
        }
        #radiology-printable-form .rf-sheet-footer {
          margin-top: auto;
          padding-top: 8px;
        }
        @media print {
          html {
            font-size: 16px !important;
            height: auto !important;
            min-height: 0 !important;
            overflow: visible !important;
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          body.print-radiology-form-only {
            width: 100% !important;
            height: auto !important;
            min-height: 0 !important;
            overflow: visible !important;
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
            font-size: 12.5px !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body.print-radiology-form-only #root,
          body.print-radiology-form-only > *:not(.rf-modal-backdrop) {
            display: none !important;
          }
          body.print-radiology-form-only .rf-modal-backdrop {
            display: block !important;
            position: static !important;
            inset: auto !important;
            width: 100% !important;
            height: auto !important;
            overflow: visible !important;
            background: #ffffff !important;
            backdrop-filter: none !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          body.print-radiology-form-only .rf-modal-backdrop .no-print,
          body.print-radiology-form-only .rf-modal-chrome {
            display: none !important;
          }
          body.print-radiology-form-only .rf-modal-scroll {
            display: block !important;
            overflow: visible !important;
            height: auto !important;
            width: 100% !important;
            padding: 0 !important;
            margin: 0 !important;
            background: #ffffff !important;
          }
          #radiology-printable-form,
          #radiology-printable-form > div {
            display: block !important;
            position: static !important;
            width: 100% !important;
            height: auto !important;
            overflow: visible !important;
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          #radiology-printable-form .rf-print-sheet {
            display: block !important;
            max-width: none !important;
            width: 100% !important;
            min-height: 0 !important;
            height: auto !important;
            overflow: visible !important;
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          #radiology-printable-form .rf-print-sheet * {
            border-radius: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #radiology-printable-form .rf-print-sheet > .rf-sheet-body {
            display: block !important;
            min-height: 0 !important;
            padding: 3.5mm 4.5mm !important;
            line-height: 1.38 !important;
          }
          #radiology-printable-form .rf-sheet-body > div:only-child:not(.grid) {
            display: block !important;
          }
          #radiology-printable-form .rf-sheet-footer {
            margin-top: 10px !important;
          }
          #radiology-printable-form .rf-print-sheet + .rf-print-sheet {
            margin-top: 0 !important;
          }
          #radiology-printable-form .rf-page-break {
            page-break-after: always !important;
            break-after: page !important;
          }
          #radiology-printable-form .rf-landscape-sheet {
            page: landscape;
            page-break-before: always !important;
            break-before: page !important;
          }
          @page {
            size: A4 portrait;
            margin: 3.5mm 4mm;
          }
          @page landscape {
            size: A4 landscape;
            margin: 3.5mm 4mm;
          }
        }
        ${scaledFormsCss}
      `}</style>

      {/* Hero Header */}
      <div className="bg-gradient-to-l from-slate-900 via-teal-950 to-slate-900 rounded-3xl p-5 sm:p-6 text-white shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <i className="fas fa-print text-2xl text-teal-300"></i>
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                  {isAr
                    ? 'مكتبة نماذج قسم الأشعة (Part XVI)'
                    : 'Radiology Department Forms Library'}
                </h1>
                <span className="px-2.5 py-0.5 rounded-md bg-emerald-400/20 border border-emerald-300/40 text-emerald-200 text-[10px] font-black">
                  {isAr
                    ? 'نماذج جديدة نقية للطباعة — بدون ملفات PDF'
                    : 'Pure Crisp A4 Templates — Zero PDF Bloat'}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1 max-w-3xl leading-relaxed">
                {isAr
                  ? 'تمت إعادة إنشاء جميع النماذج الـ 21 بتصميم مستشفى الجدعاني الرسمي (الشعار والترويسة والتقسيمة الكاملة والأكواد) للطباعة الفورية الواضحة — وش وضهر أو وش واحد أو بالعرض تلقائياً — بدون تخزين أي ملفات PDF ثقيلة.'
                  : 'All 21 Part XVI radiology forms rebuilt from scratch in crisp white A4 Al-Jedaani Hospital layout with logo, complete checklists, duplex/single/landscape print handling, and zero stored PDF files.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex items-center rounded-xl bg-white/10 border border-white/20 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => toggleLogoVariant(false)}
                className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                  !useOldLogo ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-200 hover:text-white'
                }`}
              >
                <img src="/logo.png" alt="" className="w-4 h-4 object-contain" />
                <span>{isAr ? 'الشعار الجديد' : 'New Logo'}</span>
              </button>
              <button
                type="button"
                onClick={() => toggleLogoVariant(true)}
                className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                  useOldLogo ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-200 hover:text-white'
                }`}
              >
                <img src="/old-logo.png" alt="" className="w-4 h-4 object-contain" />
                <span>{isAr ? 'الشعار القديم' : 'Old Logo'}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('index')}
              className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
            >
              <i className="fas fa-list-check text-amber-300"></i>
              <span>{isAr ? 'الفهرس الرسمي' : 'Official Index'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('audit')}
              className="px-3.5 py-2.5 rounded-xl bg-teal-400 hover:bg-teal-500 text-slate-950 text-xs font-black cursor-pointer inline-flex items-center gap-1.5 shadow-md"
            >
              <i className="fas fa-magnifying-glass-chart"></i>
              <span>{isAr ? 'سجل تدقيق الأصول (16)' : 'Source Audit Log (16)'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          {
            icon: 'fa-folder-open',
            label: isAr ? 'إجمالي النماذج الجاهزة' : 'Total Forms',
            value: stats.total,
            tone: 'bg-slate-100 text-slate-800',
          },
          {
            icon: 'fa-file-circle-check',
            label: isAr ? 'منقولة ومُعادة الإنشاء' : 'Recreated from Scans',
            value: stats.fromOriginal,
            tone: 'bg-sky-100 text-sky-700',
          },
          {
            icon: 'fa-wand-magic-sparkles',
            label: isAr ? 'مفقودة من الفهرس (أُنشئت)' : 'Created Missing',
            value: stats.recreatedMissing,
            tone: 'bg-amber-100 text-amber-800',
          },
          {
            icon: 'fa-copy',
            label: isAr ? 'وش وضهر / كتيب' : 'Duplex / Packet',
            value: stats.duplex,
            tone: 'bg-indigo-100 text-indigo-700',
          },
          {
            icon: 'fa-file',
            label: isAr ? 'وش واحد فقط' : 'Single-Sided',
            value: stats.single,
            tone: 'bg-emerald-100 text-emerald-700',
          },
        ].map((k, i) => (
          <div
            key={i}
            className="bg-white rounded-2xl border border-slate-200 p-3.5 flex items-center gap-3 shadow-xs"
          >
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${k.tone}`}>
              <i className={`fas ${k.icon}`}></i>
            </div>
            <div className="min-w-0">
              <div className="text-xl font-black font-mono tabular-nums text-slate-900 leading-tight">
                {k.value}
              </div>
              <div className="text-[11px] font-bold text-slate-500 truncate">{k.label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Top View Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-1.5 flex flex-wrap gap-1.5">
        {[
          {
            key: 'library' as PageTab,
            icon: 'fa-grip',
            label: isAr ? `مكتبة النماذج (${stats.total})` : `Forms Library (${stats.total})`,
          },
          {
            key: 'index' as PageTab,
            icon: 'fa-table-list',
            label: isAr
              ? 'جدول الفهرس الرسمي (Part XVI — 153 إلى 165)'
              : 'Official Part XVI Index',
          },
          {
            key: 'audit' as PageTab,
            icon: 'fa-file-circle-check',
            label: isAr
              ? 'سجل تدقيق الملفات المرفوعة سابقاً (16)'
              : 'Source Files Audit Log (16)',
          },
        ].map(tab => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`flex-1 min-w-[180px] px-4 py-2.5 rounded-xl text-xs font-black cursor-pointer inline-flex items-center justify-center gap-2 transition-all ${
              activeTab === tab.key
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <i className={`fas ${tab.icon}`}></i>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* ==================== TAB 1: FORMS LIBRARY ==================== */}
      {activeTab === 'library' && (
        <div className="space-y-4">
          {/* Search & Filters */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3">
            <div className="flex flex-col md:flex-row gap-2.5">
              <div className="relative flex-1">
                <i className="fas fa-search absolute top-1/2 -translate-y-1/2 start-3 text-slate-400 text-xs"></i>
                <input
                  type="text"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder={
                    isAr
                      ? 'بحث بالاسم العربي أو الإنجليزي، رقم الفهرس (153–165)، أو الكلمات المفتاحية (MRI / CTCA / HSG / حمل)...'
                      : 'Search by title, index #, or keyword...'
                  }
                  className="w-full ps-9 pe-3 py-2 rounded-xl border border-slate-300 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <select
                value={printModeFilter}
                onChange={e => setPrintModeFilter(e.target.value as 'all' | PrintModeKey)}
                className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white md:w-44"
              >
                <option value="all">{isAr ? 'كل طرق الطباعة' : 'All Print Modes'}</option>
                <option value="duplex">{isAr ? 'وش وضهر (صفحتان)' : 'Duplex'}</option>
                <option value="single">{isAr ? 'وش واحد فقط' : 'Single-Sided'}</option>
                <option value="booklet">{isAr ? 'كتيب / متعدد الأوراق' : 'Multi-Sheet Packet'}</option>
              </select>
              <select
                value={sourceFilter}
                onChange={e => setSourceFilter(e.target.value as 'all' | FormSourceType)}
                className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white md:w-52"
              >
                <option value="all">{isAr ? 'كل النماذج (منقولة + مفقودة)' : 'All Sources'}</option>
                <option value="recreated_from_original">
                  {isAr ? `منقولة من الأصول (${stats.fromOriginal})` : `From Originals (${stats.fromOriginal})`}
                </option>
                <option value="recreated_missing">
                  {isAr ? `مفقودة تم إنشاؤها (${stats.recreatedMissing})` : `Created Missing (${stats.recreatedMissing})`}
                </option>
              </select>
            </div>

            {/* Category filter strip */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-black border cursor-pointer transition-all ${
                  categoryFilter === 'all'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {isAr ? `الكل (${stats.total})` : `All (${stats.total})`}
              </button>
              {FORM_CATEGORIES.map(cat => {
                const count = RADIOLOGY_FORMS_CATALOG.filter(f => f.category === cat.key).length;
                const active = categoryFilter === cat.key;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setCategoryFilter(cat.key)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer inline-flex items-center gap-1.5 transition-all ${
                      active
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <i className={`fas ${cat.icon} text-[10px]`}></i>
                    <span>{isAr ? cat.ar : cat.en}</span>
                    <span className={`font-mono text-[10px] ${active ? 'text-teal-100' : 'text-slate-400'}`}>
                      ({count})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cards Grid */}
          {filteredForms.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-xs font-bold text-slate-500">
              {isAr ? 'لا توجد نماذج مطابقة لخيارات البحث الحالية.' : 'No forms match your current filters.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {filteredForms.map(entry => {
                const cat = getCategoryMeta(entry.category);
                const pm = PRINT_MODE_META[entry.printMode];
                return (
                  <div
                    key={entry.id}
                    className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs hover:shadow-md hover:border-teal-300 transition-all flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      {/* Meta row */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[10px] font-black">
                            #{isAr ? entry.indexNo : (entry.indexNoEn || entry.indexNo)}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-bold inline-flex items-center gap-1 ${cat.badgeCls}`}
                          >
                            <i className={`fas ${cat.icon} text-[9px]`}></i>
                            <span>{isAr ? cat.ar : cat.en}</span>
                          </span>
                          {entry.sourceType === 'recreated_missing' ? (
                            <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-300 text-[10px] font-black inline-flex items-center gap-1">
                              <i className="fas fa-wand-magic-sparkles text-[9px]"></i>
                              <span>{isAr ? 'مفقود — تم إنشاؤه' : 'Created Missing'}</span>
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-800 border border-sky-200 text-[10px] font-bold inline-flex items-center gap-1">
                              <i className="fas fa-sparkles text-[9px]"></i>
                              <span>{isAr ? 'منقول ومُعاد إنشاؤه' : 'Recreated'}</span>
                            </span>
                          )}
                          {entry.hasLandscapePage && (
                            <span className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-800 border border-purple-200 text-[10px] font-bold inline-flex items-center gap-1">
                              <i className="fas fa-arrows-left-right text-[9px]"></i>
                              <span>{isAr ? 'يشمل صفحة بالعرض' : 'Includes Landscape'}</span>
                            </span>
                          )}
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-md border text-[10px] font-black inline-flex items-center gap-1 shrink-0 ${pm.cls}`}
                        >
                          <i className={`fas ${pm.icon} text-[9px]`}></i>
                          <span>{isAr ? pm.shortAr : pm.shortEn}</span>
                          <span className="font-mono opacity-80">
                            · {entry.pageCount}{isAr ? 'ص' : 'p'}
                          </span>
                        </span>
                      </div>

                      {/* Real Internal Titles */}
                      <div>
                        <h3 className="text-sm font-black text-slate-900 leading-snug">
                          {isAr ? entry.titleAr : entry.titleEn}
                        </h3>
                        <div
                          className="text-[11.5px] font-bold text-teal-800 mt-0.5 leading-snug"
                          dir={isAr ? 'ltr' : 'rtl'}
                        >
                          {isAr ? entry.titleEn : entry.titleAr}
                        </div>
                      </div>

                      {/* Description + Duplex Guidance */}
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        {isAr ? entry.descriptionAr : entry.descriptionEn}
                      </p>
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-[10.8px] font-semibold text-slate-700 flex items-start gap-2">
                        <i
                          className={`fas ${
                            entry.printMode === 'single'
                              ? 'fa-file text-emerald-600'
                              : 'fa-copy text-indigo-600'
                          } mt-0.5 shrink-0`}
                        ></i>
                        <div>
                          <span className="font-black text-slate-900">
                            {isAr
                              ? `طريقة الطباعة (${entry.sheetsNeeded} ${
                                  entry.sheetsNeeded === 1 ? 'ورقة' : 'ورقات'
                                }): `
                              : `Print (${entry.sheetsNeeded} ${
                                  entry.sheetsNeeded === 1 ? 'sheet' : 'sheets'
                                }): `}
                          </span>
                          {isAr ? entry.printNoteAr : entry.printNoteEn}
                        </div>
                      </div>

                      {/* Audit Notes */}
                      {(entry.filenameMismatchNote || entry.pageOrderNote || entry.duplicateNote) && (
                        <div className="space-y-1">
                          {entry.filenameMismatchNote && (
                            <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-900 flex items-start gap-1.5">
                              <i className="fas fa-tag mt-0.5 shrink-0 text-amber-600"></i>
                              <span>
                                {isAr
                                  ? entry.filenameMismatchNote
                                  : (entry.filenameMismatchNoteEn || entry.filenameMismatchNote)}
                              </span>
                            </div>
                          )}
                          {entry.pageOrderNote && (
                            <div className="px-2.5 py-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-[10px] font-bold text-indigo-900 flex items-start gap-1.5">
                              <i className="fas fa-rotate mt-0.5 shrink-0 text-indigo-600"></i>
                              <span>
                                {isAr
                                  ? entry.pageOrderNote
                                  : (entry.pageOrderNoteEn || entry.pageOrderNote)}
                              </span>
                            </div>
                          )}
                          {entry.duplicateNote && (
                            <div className="px-2.5 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-600 flex items-start gap-1.5">
                              <i className="fas fa-clone mt-0.5 shrink-0"></i>
                              <span>
                                {isAr
                                  ? entry.duplicateNote
                                  : (entry.duplicateNoteEn || entry.duplicateNote)}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => openFormPreview(entry)}
                        className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-black cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
                      >
                        <i className="fas fa-print text-[11px]"></i>
                        <span>{isAr ? 'معاينة وطباعة A4' : 'Preview & Print A4'}</span>
                      </button>

                      <div className="flex items-center gap-2">
                        {entry.supportsQuickFill && (
                          <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                            {isAr ? 'يدعم التعبئة السريعة' : 'Quick-Fill Ready'}
                          </span>
                        )}
                        {entry.indexPages && entry.indexPages !== '—' && (
                          <span className="text-[10px] font-mono font-bold text-slate-400">
                            {isAr
                              ? `ص: ${entry.indexPages}`
                              : `p. ${entry.indexPagesEn || entry.indexPages}`}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: OFFICIAL PART XVI INDEX ==================== */}
      {activeTab === 'index' && (
        <div className="space-y-4">
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-xs text-emerald-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="font-black">
                {isAr
                  ? 'مطابقة كاملة مع الفهرس الرسمي (Part XVI — ص 577 إلى 615) بدون أي ملفات PDF مخزّنة'
                  : 'Complete Part XVI Index Match (pp. 577–615) — Zero Stored PDFs'}
              </div>
              <p className="text-[11px] font-semibold text-emerald-900">
                {isAr
                  ? 'جميع البنود الـ 18 في الفهرس الرسمي (مع النماذج المكمّلة ليصبح المجموع 21 نموذجاً) تم إعادة بنائها بتصميم أبيض نقي للطباعة المباشرة بترويسة وشعار مستشفى الجدعاني.'
                  : 'All 18 official index entries (plus supplemental forms totaling 21) are rebuilt as crisp white printable A4 Al-Jedaani Hospital forms.'}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white">
                    <th className="px-3 py-3 text-start font-black w-16">#</th>
                    <th className="px-3 py-3 text-start font-black w-24">
                      {isAr ? 'الصفحات' : 'Pages'}
                    </th>
                    <th className="px-3 py-3 text-start font-black">
                      {isAr ? 'التسمية الرسمية (عربي / إنجليزي)' : 'Official Title'}
                    </th>
                    <th className="px-3 py-3 text-start font-black w-32">
                      {isAr ? 'الطباعة' : 'Print Mode'}
                    </th>
                    <th className="px-3 py-3 text-start font-black w-44">
                      {isAr ? 'الحالة' : 'Status'}
                    </th>
                    <th className="px-3 py-3 text-center font-black w-28">
                      {isAr ? 'إجراء' : 'Action'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {PART_XVI_INDEX.map((row, idx) => {
                    const pm = PRINT_MODE_META[row.printMode];
                    const showDivider =
                      idx > 0 && PART_XVI_INDEX[idx - 1].imageGroup !== row.imageGroup;
                    return (
                      <React.Fragment key={`${row.no}_${row.pages}`}>
                        {showDivider && (
                          <tr className="bg-slate-100">
                            <td colSpan={6} className="px-3 py-1.5 text-[10.5px] font-black text-slate-600">
                              {isAr
                                ? '— الصفحة الثانية من الفهرس الرسمي (ص 601 إلى 615) —'
                                : '— Second Index Sheet (pp. 601–615) —'}
                            </td>
                          </tr>
                        )}
                        <tr className="hover:bg-slate-50">
                          <td className="px-3 py-2.5 font-mono font-black text-slate-900">
                            {row.no}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-slate-600">{row.pages}</td>
                          <td className="px-3 py-2.5">
                            <div className="font-bold text-slate-900">
                              {isAr ? row.titleAr : row.titleEn}
                            </div>
                            <div
                              className="text-[11px] text-teal-800 font-semibold"
                              dir={isAr ? 'ltr' : 'rtl'}
                            >
                              {isAr ? row.titleEn : row.titleAr}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-black inline-flex items-center gap-1 ${pm.cls}`}
                            >
                              <i className={`fas ${pm.icon} text-[9px]`}></i>
                              <span>{isAr ? pm.shortAr : pm.shortEn}</span>
                            </span>
                          </td>
                          <td className="px-3 py-2.5">
                            {row.sourceStatus === 'recreated_from_original' ? (
                              <span className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-800 border border-sky-200 text-[10px] font-black inline-flex items-center gap-1">
                                <i className="fas fa-check-circle text-[9px]"></i>
                                <span>{isAr ? 'منقول ومُعاد إنشاؤه' : 'Recreated'}</span>
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-300 text-[10px] font-black inline-flex items-center gap-1">
                                <i className="fas fa-wand-magic-sparkles text-[9px]"></i>
                                <span>{isAr ? 'مفقود — تم إنشاؤه' : 'Created Missing'}</span>
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <button
                              type="button"
                              onClick={() => openFormById(row.formId)}
                              className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-bold cursor-pointer"
                            >
                              {isAr ? 'فتح وطباعة' : 'Open'}
                            </button>
                          </td>
                        </tr>
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: SOURCE AUDIT LOG (TEXT ONLY) ==================== */}
      {activeTab === 'audit' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-100 bg-slate-50">
            <h2 className="text-sm font-black text-slate-900">
              {isAr
                ? 'سجل تدقيق الملفات الـ 16 المرفوعة سابقاً (تم حذفها بعد نقل محتواها بالكامل)'
                : 'Audit Log of 16 Previously Uploaded PDFs (Removed After Full Recreation)'}
            </h2>
            <p className="text-[11px] font-semibold text-slate-600 mt-0.5">
              {isAr
                ? 'تم فحص كل ملف صفحة بصفحة ونقل محتواه بالكامل إلى نماذج HTML/A4 نقية ومرتبة وجاهزة للطباعة مع حذف ملفات الـ PDF الثقيلة لتوفير المساحة.'
                : 'Every uploaded file was audited page by page, rebuilt as crisp printable A4 HTML templates, and purged to eliminate PDF storage bloat.'}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="px-3 py-3 text-start font-black">
                    {isAr ? 'اسم الملف السابق' : 'Previous Filename'}
                  </th>
                  <th className="px-3 py-3 text-center font-black w-16">
                    {isAr ? 'الصفحات' : 'Pages'}
                  </th>
                  <th className="px-3 py-3 text-start font-black">
                    {isAr ? 'التسمية الصحيحة من الداخل' : 'Verified Inside Title'}
                  </th>
                  <th className="px-3 py-3 text-start font-black w-44">
                    {isAr ? 'الحالة' : 'Status'}
                  </th>
                  <th className="px-3 py-3 text-start font-black">
                    {isAr ? 'ملاحظة النقل والتصحيح' : 'Migration Note'}
                  </th>
                  <th className="px-3 py-3 text-center font-black w-28">
                    {isAr ? 'فتح النموذج' : 'Open'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {UPLOADED_FILES_AUDIT.map(row => {
                  const st = auditStatusMeta(row.status);
                  return (
                    <tr key={row.fileName} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5 font-mono text-[10.5px] text-slate-500 line-through" dir="ltr">
                        {row.fileName}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-800">
                        {row.pages}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-bold text-slate-900">
                          {isAr ? row.trueTitleAr : row.trueTitleEn}
                        </div>
                        <div
                          className="text-[10.5px] font-semibold text-teal-800"
                          dir={isAr ? 'ltr' : 'rtl'}
                        >
                          {isAr ? row.trueTitleEn : row.trueTitleAr}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-black inline-block ${st.cls}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-slate-700 leading-relaxed">
                        {isAr ? row.noteAr : row.noteEn}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => openFormById(row.linkedFormId)}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[10.5px] font-bold cursor-pointer"
                        >
                          {isAr ? 'فتح' : 'Open'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== PREVIEW & PRINT MODAL (PORTALED TO BODY FOR FULL MULTI-PAGE PRINTING) ==================== */}
      {activeForm &&
        createPortal(
          <div
            className="rf-modal-backdrop fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex flex-col overflow-hidden"
            onClick={() => setActiveForm(null)}
            dir={dir}
          >
            {/* Sticky Toolbar */}
            <div
              className="rf-modal-chrome no-print bg-slate-900 text-white px-4 py-3 border-b border-slate-700 flex flex-wrap items-center justify-between gap-3 shrink-0"
              onClick={e => e.stopPropagation()}
            >
            <div className="min-w-0 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center shrink-0">
                <i
                  className={`fas ${
                    activeForm.sourceType === 'recreated_from_original'
                      ? 'fa-file-lines text-teal-300'
                      : 'fa-wand-magic-sparkles text-amber-300'
                  }`}
                ></i>
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/15">
                    #{isAr ? activeForm.indexNo : (activeForm.indexNoEn || activeForm.indexNo)}
                  </span>
                  <h3 className="text-sm font-black truncate">
                    {isAr ? activeForm.titleAr : activeForm.titleEn}
                  </h3>
                  <span className="text-[10px] font-black px-2 py-0.5 rounded bg-indigo-500/30 border border-indigo-400/40 text-indigo-100">
                    {isAr
                      ? PRINT_MODE_META[activeForm.printMode].shortAr
                      : PRINT_MODE_META[activeForm.printMode].shortEn}{' '}
                    · {activeForm.sheetsNeeded}{' '}
                    {activeForm.sheetsNeeded === 1
                      ? isAr
                        ? 'ورقة'
                        : 'sheet'
                      : isAr
                      ? 'ورقات'
                      : 'sheets'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-300 truncate" dir={isAr ? 'ltr' : 'rtl'}>
                  {isAr ? activeForm.titleEn : activeForm.titleAr}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-xl bg-white/10 border border-white/20 p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => toggleLogoVariant(false)}
                  className={`px-2 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer transition-all ${
                    !useOldLogo ? 'bg-white text-slate-900' : 'text-slate-200 hover:text-white'
                  }`}
                  title={isAr ? 'استخدام الشعار الجديد' : 'Use New Logo'}
                >
                  <img src="/logo.png" alt="" className="w-4 h-4 object-contain" />
                  <span className="hidden sm:inline">{isAr ? 'جديد' : 'New'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleLogoVariant(true)}
                  className={`px-2 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer transition-all ${
                    useOldLogo ? 'bg-white text-slate-900' : 'text-slate-200 hover:text-white'
                  }`}
                  title={isAr ? 'استخدام الشعار القديم (الختم الدائري)' : 'Use Old Circular Logo'}
                >
                  <img src="/old-logo.png" alt="" className="w-4 h-4 object-contain" />
                  <span className="hidden sm:inline">{isAr ? 'قديم' : 'Old'}</span>
                </button>
              </div>

              <PrintFontScaleControl
                value={printScale}
                onChange={handlePrintScaleChange}
                isAr={isAr}
                tone="dark"
              />

              {supportsQuickFill && (
                <button
                  type="button"
                  onClick={() => setShowQuickFill(prev => !prev)}
                  className={`px-3 py-2 rounded-xl text-[11px] font-bold cursor-pointer inline-flex items-center gap-1.5 ${
                    showQuickFill
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-white/10 hover:bg-white/20 text-white'
                  }`}
                >
                  <i className="fas fa-pen-to-square"></i>
                  <span>{isAr ? 'تعبئة سريعة اختيارية' : 'Quick Fill'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handlePrintActive}
                className="px-4 py-2 rounded-xl bg-teal-400 hover:bg-teal-500 text-slate-950 text-xs font-black cursor-pointer inline-flex items-center gap-1.5 shadow-md"
              >
                <i className="fas fa-print"></i>
                <span>{isAr ? 'طباعة A4' : 'Print A4'}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveForm(null)}
                className="w-9 h-9 rounded-xl bg-white/10 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer transition-colors"
                title={isAr ? 'إغلاق' : 'Close'}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
          </div>

          {/* Print Tip Bar */}
          <div
            className="rf-modal-chrome no-print bg-slate-800 text-slate-100 px-4 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2 shrink-0"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 font-bold">
              <i className="fas fa-lightbulb text-amber-300"></i>
              <span>
                {activeForm.printMode === 'single'
                  ? isAr
                    ? 'إعداد الطباعة: وش واحد (Single-Sided) — ورقة A4 واحدة.'
                    : 'Print setting: Single-Sided (1 A4 sheet).'
                  : isAr
                  ? 'إعداد الطباعة: وش وضهر (Print on both sides → Flip on long edge) لتطبع كل ورقة بوجهها وظهرها الصحيحين.'
                  : 'Print setting: Double-sided (Flip on long edge).'}
              </span>
            </div>
            <span className="text-slate-300 font-semibold">
              {isAr ? activeForm.printNoteAr : activeForm.printNoteEn}
            </span>
          </div>

          {/* Optional Quick-Fill Bar */}
          {supportsQuickFill && showQuickFill && (
            <div
              className="rf-modal-chrome no-print bg-amber-50 border-b border-amber-200 px-4 py-2.5 shrink-0"
              onClick={e => e.stopPropagation()}
            >
              <div className="max-w-5xl mx-auto grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
                <input
                  type="text"
                  value={quickFill.patientName}
                  onChange={e => setQuickFill(p => ({ ...p, patientName: e.target.value }))}
                  placeholder={isAr ? 'اسم المريض (اختياري)' : 'Patient Name'}
                  className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white font-bold"
                />
                <input
                  type="text"
                  value={quickFill.mrn}
                  onChange={e => setQuickFill(p => ({ ...p, mrn: e.target.value }))}
                  placeholder={isAr ? 'رقم الملف (MRN)' : 'MRN'}
                  className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white font-mono font-bold"
                />
                <input
                  type="text"
                  value={quickFill.ageSex}
                  onChange={e => setQuickFill(p => ({ ...p, ageSex: e.target.value }))}
                  placeholder={isAr ? 'العمر / الجنس' : 'Age / Sex'}
                  className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white font-bold"
                />
                <input
                  type="date"
                  value={quickFill.date}
                  onChange={e => setQuickFill(p => ({ ...p, date: e.target.value }))}
                  className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white font-mono font-bold"
                />
                <input
                  type="time"
                  value={quickFill.time}
                  onChange={e => setQuickFill(p => ({ ...p, time: e.target.value }))}
                  className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white font-mono font-bold"
                />
                <button
                  type="button"
                  onClick={() => setQuickFill(DEFAULT_QUICK_FILL)}
                  className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-100 font-bold text-amber-900 cursor-pointer"
                >
                  {isAr ? 'مسح' : 'Clear'}
                </button>
              </div>
            </div>
          )}

          {/* Scrollable Printable Form Area */}
          <div
            className="rf-modal-scroll flex-1 overflow-auto p-4 sm:p-8 bg-neutral-300"
            onClick={e => e.stopPropagation()}
          >
            <div id="radiology-printable-form">
              <FormLogoContext.Provider value={useOldLogo ? 'old' : 'new'}>
                <RecreatedHospitalForms templateId={activeForm.templateId} quickFill={quickFill} />
              </FormLogoContext.Provider>
            </div>
          </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default RadiologyFormsLibrary;
