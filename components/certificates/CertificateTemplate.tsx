import React, { useEffect, useMemo, useState } from 'react';
import { cleanSignatureImage, getCachedCleanedSignature } from '../../utils/signatureCleaner';

export type CertificateType =
  | 'employee_of_month'
  | 'exceptional_staff'
  | 'cbahi_champion'
  | 'teamwork_excellence'
  | 'custom';

export type CertificateTheme =
  | 'royal_gold'
  | 'classic_parchment'
  | 'cbahi_emerald'
  | 'imperial_sapphire';

export type CertificateLanguageMode = 'bilingual' | 'ar' | 'en';
export type LogoStyle = 'new' | 'old';
export type LogoPlacement = 'split_header' | 'paired_top';

export interface SignatoryProfile {
  id: string;
  nameAr: string;
  nameEn: string;
  titleAr: string;
  titleEn: string;
  signatureUrl?: string;
  signatureScale?: number;
}

export const DEFAULT_SIGNATORIES: SignatoryProfile[] = [
  {
    id: 'sig_ibrahim_tammam',
    nameAr: 'د. إبراهيم تمام',
    nameEn: 'Dr. Ibrahim Tammam',
    titleAr: 'المدير الطبي',
    titleEn: 'Medical Director',
    signatureUrl: '/assets/aistudio/IMG-20261216-WA0002_f6f1be51.jpg',
  },
  {
    id: 'sig_nehal_nasr',
    nameAr: 'د. نهال نصر',
    nameEn: 'Dr. Nehal Nasr',
    titleAr: 'مديرة الجودة وسلامة المرضى',
    titleEn: 'Quality & PS Director',
    signatureUrl: '/assets/aistudio/IMG-20261216-WA0003_1cd14201.jpg',
  },
];

export interface CertificateConfig {
  id?: string;
  type: CertificateType;
  theme: CertificateTheme;
  languageMode: CertificateLanguageMode;
  logoStyle: LogoStyle;
  showCbahiLogo: boolean;
  logoPlacement: LogoPlacement;
  hospitalNameAr: string;
  hospitalNameEn: string;
  hospitalSubAr: string;
  hospitalSubEn: string;
  departmentNameAr: string;
  departmentNameEn: string;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  recipientName: string;
  recipientTitleAr: string;
  recipientTitleEn: string;
  employeeNumber?: string;
  monthLabelAr: string;
  monthLabelEn: string;
  citationAr: string;
  citationEn: string;
  achievementBadge?: string;
  showAchievementBadge: boolean;
  showWatermark: boolean;
  showOfficialSeal: boolean;
  showQrVerification: boolean;
  issueDate: string;
  serialNumber: string;
  supervisorName: string;
  supervisorTitleAr: string;
  supervisorTitleEn: string;
  supervisorSignatureUrl?: string;
  supervisorSignatureScale?: number;
  showSupervisorSignature: boolean;
  directorName: string;
  directorTitleAr: string;
  directorTitleEn: string;
  directorSignatureUrl?: string;
  directorSignatureScale?: number;
  showDirectorSignature: boolean;
  extraSignatories?: SignatoryProfile[];
  signatureScale?: number;
  useDigitalStamp: boolean;
}

export const CERTIFICATE_THEMES: Record<
  CertificateTheme,
  {
    nameAr: string;
    nameEn: string;
    paperBg: string;
    innerBg: string;
    primary: string;
    accent: string;
    accentSoft: string;
    ink: string;
    mutedInk: string;
    borderOuter: string;
    borderInner: string;
    sealBg: string;
    sealText: string;
    badgeBg: string;
    badgeText: string;
  }
> = {
  royal_gold: {
    nameAr: 'الذهبي الملكي والكحلي',
    nameEn: 'Royal Gold & Navy',
    paperBg: '#FBF9F4',
    innerBg: '#FFFDF9',
    primary: '#0F2547',
    accent: '#B68A35',
    accentSoft: '#F5EBD6',
    ink: '#172033',
    mutedInk: '#526075',
    borderOuter: '#0F2547',
    borderInner: '#B68A35',
    sealBg: '#B68A35',
    sealText: '#FFFDF7',
    badgeBg: '#F4ECDA',
    badgeText: '#7D5A18',
  },
  classic_parchment: {
    nameAr: 'الرق الكلاسيكي التراثي',
    nameEn: 'Heritage Parchment',
    paperBg: '#F8F3E8',
    innerBg: '#FCF9F2',
    primary: '#3B2314',
    accent: '#9A6B2F',
    accentSoft: '#EFE5D1',
    ink: '#1F1712',
    mutedInk: '#635347',
    borderOuter: '#4A2C18',
    borderInner: '#9A6B2F',
    sealBg: '#8B5E25',
    sealText: '#FFFBF0',
    badgeBg: '#EFE4CE',
    badgeText: '#5C3A14',
  },
  cbahi_emerald: {
    nameAr: 'زمرد الجودة (سباهي)',
    nameEn: 'CBAHI Emerald & Gold',
    paperBg: '#F7FBF9',
    innerBg: '#FFFFFF',
    primary: '#064E3B',
    accent: '#B48A3E',
    accentSoft: '#E7F5EE',
    ink: '#0F2922',
    mutedInk: '#47665D',
    borderOuter: '#064E3B',
    borderInner: '#B48A3E',
    sealBg: '#065F46',
    sealText: '#ECFDF5',
    badgeBg: '#E6F4EE',
    badgeText: '#065F46',
  },
  imperial_sapphire: {
    nameAr: 'الياقوتي التنفيذي والبلاتيني',
    nameEn: 'Imperial Sapphire',
    paperBg: '#F7F9FC',
    innerBg: '#FFFFFF',
    primary: '#1E3A8A',
    accent: '#475569',
    accentSoft: '#E8EFFB',
    ink: '#0F172A',
    mutedInk: '#475569',
    borderOuter: '#1E3A8A',
    borderInner: '#64748B',
    sealBg: '#1E3A8A',
    sealText: '#FFFFFF',
    badgeBg: '#E8EFFB',
    badgeText: '#1E3A8A',
  },
};

export const CERTIFICATE_PRESETS: Record<
  CertificateType,
  {
    labelAr: string;
    labelEn: string;
    titleAr: string;
    titleEn: string;
    subtitleAr: string;
    subtitleEn: string;
    citationAr: string;
    citationEn: string;
    recommendedTheme: CertificateTheme;
  }
> = {
  employee_of_month: {
    labelAr: 'أفضل موظف في القسم للشهر',
    labelEn: 'Employee of the Month',
    titleAr: 'شهادة تقدير وتميز — الموظف المثالي',
    titleEn: 'EMPLOYEE OF THE MONTH',
    subtitleAr: 'أفضل موظف في القسم',
    subtitleEn: 'Certificate of Appreciation & Excellence',
    citationAr:
      'تقديراً وعرفاناً بجهودكم الاستثنائية، وتفانيكم المخلص في خدمة المرضى، والتزامكم بأعلى معايير الجودة والانضباط المهني خلال هذا الشهر، مما أسهم بشكل بارز في ارتقاء أداء القسم.',
    citationEn:
      'In grateful recognition of your outstanding dedication, exemplary patient care, and unwavering commitment to clinical excellence and departmental standards throughout the month.',
    recommendedTheme: 'royal_gold',
  },
  exceptional_staff: {
    labelAr: 'شهادة الموظف الاستثنائي (Exceptional Staff)',
    labelEn: 'Exceptional Staff Award',
    titleAr: 'شهادة تميز — الموظف الاستثنائي',
    titleEn: 'EXCEPTIONAL STAFF AWARD',
    subtitleAr: 'تقدير الأداء الاستثنائي والمبادرة المهنية',
    subtitleEn: 'Certificate of Distinction & Outstanding Service',
    citationAr:
      'تُمنح هذه الشهادة تقديراً للعطاء الاستثنائي، والمهنية العالية، وسرعة الاستجابة والمبادرة في دعم سير العمل وتجاوز التوقعات بما يعكس أسمى قيم الرعاية الصحية.',
    citationEn:
      'Presented in honor of your extraordinary performance, proactive initiative, and relentless professionalism that consistently go above and beyond expectations.',
    recommendedTheme: 'imperial_sapphire',
  },
  cbahi_champion: {
    labelAr: 'بطل الجودة وسلامة المرضى (سباهي)',
    labelEn: 'CBAHI Quality & Patient Safety Champion',
    titleAr: 'شهادة التميز في الجودة وسلامة المرضى',
    titleEn: 'QUALITY & PATIENT SAFETY CHAMPION',
    subtitleAr: 'الالتزام بمعايير الاعتماد الوطني (CBAHI)',
    subtitleEn: 'CBAHI Accreditation & Clinical Safety Excellence',
    citationAr:
      'تقديراً للالتزام النموذجي بتطبيق معايير سلامة المرضى ومكافحة العدوى وجودة الرعاية الصحية المعتمدة من المركز السعودي لاعتماد المنشآت الصحية (سباهي).',
    citationEn:
      'Awarded for exemplary adherence to Patient Safety Goals, infection control protocols, and continuous quality improvement aligned with CBAHI accreditation standards.',
    recommendedTheme: 'cbahi_emerald',
  },
  teamwork_excellence: {
    labelAr: 'التميز في الانضباط وروح الفريق',
    labelEn: 'Teamwork & Commitment Excellence',
    titleAr: 'شهادة شكر — الانضباط وروح الفريق',
    titleEn: 'EXCELLENCE IN TEAMWORK & COMMITMENT',
    subtitleAr: 'نموذج التعاون والانضباط الوظيفي',
    subtitleEn: 'Recognition of Reliability & Collaborative Spirit',
    citationAr:
      'شكراً وتقديراً على روح التعاون البنّاء، والانضباط المثالي في مواعيد العمل، والمبادرة الدائمة لمساندة الزملاء وضمان استمرارية تقديم الخدمة بأعلى كفاءة.',
    citationEn:
      'In sincere appreciation of your exemplary punctuality, collaborative spirit, and continuous support to colleagues in delivering seamless departmental operations.',
    recommendedTheme: 'classic_parchment',
  },
  custom: {
    labelAr: 'شهادة تقدير مخصصة',
    labelEn: 'Custom Commendation',
    titleAr: 'شهادة شكر وتقدير',
    titleEn: 'CERTIFICATE OF APPRECIATION',
    subtitleAr: 'تقدير خاص للإنجاز والعطاء',
    subtitleEn: 'Special Commendation & Recognition',
    citationAr:
      'تتقدم إدارة القسم بجزيل الشكر وعظيم الامتنان نظير جهودكم المخلصة وإسهاماتكم القيمة في نجاح وتطوير العمل، متمنين لكم دوام التوفيق والسداد.',
    citationEn:
      'Presented with deep gratitude for your valuable contributions, dedicated efforts, and positive impact on our department’s continued success.',
    recommendedTheme: 'royal_gold',
  },
};

const CornerOrnament: React.FC<{
  color: string;
  accent: string;
  position: 'tl' | 'tr' | 'bl' | 'br';
}> = ({ color, accent, position }) => {
  const rotation =
    position === 'tl'
      ? 'rotate(0deg)'
      : position === 'tr'
      ? 'rotate(90deg)'
      : position === 'br'
      ? 'rotate(180deg)'
      : 'rotate(270deg)';

  const posStyle: React.CSSProperties = {
    position: 'absolute',
    width: '68px',
    height: '68px',
    top: position.startsWith('t') ? '14px' : undefined,
    bottom: position.startsWith('b') ? '14px' : undefined,
    left: position.endsWith('l') ? '14px' : undefined,
    right: position.endsWith('r') ? '14px' : undefined,
    transform: rotation,
    pointerEvents: 'none',
  };

  return (
    <svg viewBox="0 0 80 80" style={posStyle} aria-hidden="true">
      <path d="M 4 4 L 54 4 L 54 9 L 9 9 L 9 54 L 4 54 Z" fill={color} />
      <path d="M 14 14 L 44 14 L 44 16.5 L 16.5 16.5 L 16.5 44 L 14 44 Z" fill={accent} />
      <circle cx="22" cy="22" r="2.6" fill={accent} />
      <path d="M 28 22 L 36 22 M 22 28 L 22 36" stroke={accent} strokeWidth="1.2" opacity="0.7" />
    </svg>
  );
};

interface CertificateTemplateProps {
  config: CertificateConfig;
  className?: string;
}

export const CertificateTemplate: React.FC<CertificateTemplateProps> = ({ config, className = '' }) => {
  const palette = CERTIFICATE_THEMES[config.theme] || CERTIFICATE_THEMES.royal_gold;
  const hospitalLogoSrc = config.logoStyle === 'old' ? '/old-logo.png' : '/logo.png';
  const showAr = config.languageMode === 'ar' || config.languageMode === 'bilingual';
  const showEn = config.languageMode === 'en' || config.languageMode === 'bilingual';

  const recipientDisplay = config.recipientName?.trim() || (showAr ? 'اسم الموظف المكرم' : 'Honoree Name');
  const recipientHasArabic = /[\u0600-\u06FF]/.test(recipientDisplay);

  const rawSigUrls = useMemo(() => {
    const urls = new Set<string>();
    if (config.supervisorSignatureUrl) urls.add(config.supervisorSignatureUrl);
    if (config.directorSignatureUrl) urls.add(config.directorSignatureUrl);
    (config.extraSignatories || []).forEach((s) => {
      if (s.signatureUrl) urls.add(s.signatureUrl);
    });
    return Array.from(urls);
  }, [config.supervisorSignatureUrl, config.directorSignatureUrl, config.extraSignatories]);

  const [cleanedSigs, setCleanedSigs] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    if (rawSigUrls.length === 0) return;

    Promise.all(
      rawSigUrls.map(async (url) => {
        const cleaned = await cleanSignatureImage(url, palette.primary);
        return [url, cleaned] as const;
      })
    ).then((entries) => {
      if (!active) return;
      setCleanedSigs((prev) => {
        const next = { ...prev };
        for (const [orig, cleaned] of entries) {
          next[orig] = cleaned;
        }
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [rawSigUrls, palette.primary]);

  const resolveCleanSig = (url?: string) => {
    if (!url) return undefined;
    return cleanedSigs[url] || getCachedCleanedSignature(url, palette.primary) || url;
  };

  return (
    <div
      className={`cert-a4-sheet relative overflow-hidden select-none ${className}`}
      dir={config.languageMode === 'en' ? 'ltr' : 'rtl'}
      style={{
        width: '1122px',
        height: '794px',
        backgroundColor: palette.paperBg,
        color: palette.ink,
        fontFamily: "'Cairo', 'Amiri', sans-serif",
        letterSpacing: 'normal',
        padding: '22px',
        boxSizing: 'border-box',
        position: 'relative',
      }}
    >
      {/* Subtle Paper Grain / Radial Highlight */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background: `radial-gradient(circle at 50% 42%, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0) 72%)`,
          pointerEvents: 'none',
        }}
      />

      {/* Outer Heavy Ceremonial Border */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          border: `3px solid ${palette.borderOuter}`,
          padding: '7px',
          boxSizing: 'border-box',
          backgroundColor: palette.innerBg,
        }}
      >
        {/* Inner Gold / Accent Filigree Border */}
        <div
          style={{
            position: 'relative',
            width: '100%',
            height: '100%',
            border: `1.5px solid ${palette.borderInner}`,
            padding: '22px 44px 18px 44px',
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            overflow: 'hidden',
          }}
        >
          {/* Decorative Dotted Inner Hairline */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: '7px',
              border: `1px dashed ${palette.borderInner}`,
              opacity: 0.35,
              pointerEvents: 'none',
            }}
          />

          {/* Four Architectural Corner Ornaments */}
          <CornerOrnament color={palette.borderOuter} accent={palette.borderInner} position="tl" />
          <CornerOrnament color={palette.borderOuter} accent={palette.borderInner} position="tr" />
          <CornerOrnament color={palette.borderOuter} accent={palette.borderInner} position="bl" />
          <CornerOrnament color={palette.borderOuter} accent={palette.borderInner} position="br" />

          {/* Optional Faint Institutional Watermark */}
          {config.showWatermark && (
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
                opacity: 0.045,
                zIndex: 0,
              }}
            >
              <img
                src={hospitalLogoSrc}
                alt=""
                onError={(e) => {
                  (e.target as HTMLImageElement).src = '/logo.png';
                }}
                style={{ width: '380px', height: '380px', objectFit: 'contain', filter: 'grayscale(30%)' }}
              />
            </div>
          )}

          {/* ===================== 1. HEADER LOCKUP WITH HOSPITAL + CBAHI LOGOS ===================== */}
          <header
            style={{
              position: 'relative',
              zIndex: 2,
              display: 'flex',
              alignItems: 'center',
              justifyContent: config.logoPlacement === 'paired_top' ? 'center' : 'space-between',
              gap: '16px',
              paddingBottom: '10px',
              borderBottom: `1.5px solid ${palette.accent}`,
            }}
          >
            {config.logoPlacement === 'split_header' ? (
              <>
                {/* Hospital Logo Block */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: '225px' }}>
                  <div
                    style={{
                      width: '70px',
                      height: '70px',
                      borderRadius: '14px',
                      backgroundColor: '#FFFFFF',
                      border: `1px solid ${palette.accentSoft}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '5px',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
                    }}
                  >
                    <img
                      src={hospitalLogoSrc}
                      alt="Hospital Logo"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = '/logo.png';
                      }}
                      style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                    />
                  </div>
                  <div style={{ textAlign: config.languageMode === 'en' ? 'left' : 'right' }}>
                    {showAr && (
                      <div
                        dir="rtl"
                        lang="ar"
                        style={{
                          fontSize: '14px',
                          fontWeight: 800,
                          color: palette.primary,
                          lineHeight: 1.25,
                          letterSpacing: 'normal',
                          unicodeBidi: 'isolate',
                        }}
                      >
                        {config.hospitalNameAr}
                      </div>
                    )}
                    {showAr && (
                      <div
                        dir="rtl"
                        lang="ar"
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          color: palette.mutedInk,
                          letterSpacing: 'normal',
                          unicodeBidi: 'isolate',
                        }}
                      >
                        {config.hospitalSubAr}
                      </div>
                    )}
                    {showEn && (
                      <div
                        dir="ltr"
                        lang="en"
                        style={{
                          fontSize: '10.5px',
                          fontWeight: 700,
                          color: palette.accent,
                          letterSpacing: '0.07em',
                          textTransform: 'uppercase',
                          marginTop: showAr ? '2px' : '0px',
                          unicodeBidi: 'isolate',
                        }}
                      >
                        {config.hospitalNameEn}
                      </div>
                    )}
                    {showEn && !showAr && (
                      <div dir="ltr" lang="en" style={{ fontSize: '10px', fontWeight: 600, color: palette.mutedInk }}>
                        {config.hospitalSubEn}
                      </div>
                    )}
                  </div>
                </div>

                {/* Center Masthead: Department & Period */}
                <div style={{ flex: 1, textAlign: 'center', padding: '0 10px' }}>
                  <div
                    style={{
                      fontSize: '10.5px',
                      fontWeight: 800,
                      letterSpacing: 'normal',
                      color: palette.accent,
                      marginBottom: '2px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      flexWrap: 'wrap',
                    }}
                  >
                    {showEn && (
                      <span dir="ltr" lang="en" style={{ letterSpacing: '0.14em', textTransform: 'uppercase', unicodeBidi: 'isolate' }}>
                        {config.languageMode === 'en' ? 'INSTITUTIONAL RECOGNITION & EXCELLENCE' : 'INSTITUTIONAL EXCELLENCE'}
                      </span>
                    )}
                    {showAr && showEn && <span>•</span>}
                    {showAr && (
                      <span dir="rtl" lang="ar" style={{ letterSpacing: 'normal', unicodeBidi: 'isolate' }}>
                        {config.languageMode === 'ar' ? 'التميز المؤسسي وتقدير الكفاءات' : 'التميز المؤسسي'}
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: '14px',
                      fontWeight: 800,
                      color: palette.primary,
                      lineHeight: 1.3,
                      letterSpacing: 'normal',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '7px',
                      flexWrap: 'wrap',
                    }}
                  >
                    {showAr && config.departmentNameAr && (
                      <span dir="rtl" lang="ar" style={{ letterSpacing: 'normal', unicodeBidi: 'isolate' }}>
                        {config.departmentNameAr}
                      </span>
                    )}
                    {showAr && showEn && config.departmentNameAr && config.departmentNameEn && (
                      <span style={{ color: palette.accent }}>•</span>
                    )}
                    {showEn && config.departmentNameEn && (
                      <span dir="ltr" lang="en" style={{ letterSpacing: 'normal', unicodeBidi: 'isolate' }}>
                        {config.departmentNameEn}
                      </span>
                    )}
                  </div>
                  {((showAr && config.monthLabelAr) || (showEn && config.monthLabelEn)) && (
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                        marginTop: '5px',
                        padding: '2px 14px',
                        borderRadius: '4px',
                        backgroundColor: palette.accentSoft,
                        border: `1px solid ${palette.accent}`,
                        color: palette.primary,
                        fontSize: '11px',
                        fontWeight: 800,
                        letterSpacing: 'normal',
                      }}
                    >
                      {showAr && config.monthLabelAr && (
                        <span dir="rtl" lang="ar" style={{ letterSpacing: 'normal', unicodeBidi: 'isolate' }}>
                          {config.monthLabelAr}
                        </span>
                      )}
                      {showAr && showEn && config.monthLabelAr && config.monthLabelEn && (
                        <span style={{ opacity: 0.5 }}>|</span>
                      )}
                      {showEn && config.monthLabelEn && (
                        <span dir="ltr" lang="en" style={{ letterSpacing: 'normal', unicodeBidi: 'isolate' }}>
                          {config.monthLabelEn}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* CBAHI Accreditation Logo Block */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    gap: '10px',
                    minWidth: '225px',
                  }}
                >
                  {config.showCbahiLogo ? (
                    <>
                      <div style={{ textAlign: config.languageMode === 'en' ? 'right' : 'left' }}>
                        <div
                          dir="ltr"
                          lang="en"
                          style={{
                            fontSize: '10px',
                            fontWeight: 800,
                            color: palette.primary,
                            letterSpacing: '0.06em',
                            unicodeBidi: 'isolate',
                          }}
                        >
                          CBAHI ACCREDITED
                        </div>
                        <div
                          dir="rtl"
                          lang="ar"
                          style={{
                            fontSize: '10px',
                            fontWeight: 700,
                            color: palette.mutedInk,
                            letterSpacing: 'normal',
                            unicodeBidi: 'isolate',
                          }}
                        >
                          معتمد من سباهي
                        </div>
                        <div dir="ltr" lang="en" style={{ fontSize: '9px', fontWeight: 600, color: palette.accent }}>
                          Quality &amp; Patient Safety
                        </div>
                      </div>
                      <div
                        style={{
                          width: '70px',
                          height: '70px',
                          borderRadius: '14px',
                          backgroundColor: '#FFFFFF',
                          border: `1px solid ${palette.accentSoft}`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: '5px',
                          boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
                        }}
                      >
                        <img
                          src="/cbahi.png"
                          alt="CBAHI Accreditation Logo"
                          style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                        />
                      </div>
                    </>
                  ) : (
                    <div style={{ textAlign: config.languageMode === 'en' ? 'right' : 'left' }}>
                      <div dir="ltr" lang="en" style={{ fontSize: '11px', fontWeight: 800, color: palette.primary }}>
                        {config.hospitalSubEn}
                      </div>
                      <div dir="ltr" lang="en" style={{ fontSize: '10px', fontWeight: 600, color: palette.mutedInk }}>
                        {config.serialNumber}
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : (
              /* Paired Centered Header Lockup */
              <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '18px' }}>
                  <div
                    style={{
                      width: '64px',
                      height: '64px',
                      borderRadius: '12px',
                      backgroundColor: '#FFFFFF',
                      border: `1px solid ${palette.accentSoft}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '4px',
                    }}
                  >
                    <img
                      src={hospitalLogoSrc}
                      alt="Hospital Logo"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = '/logo.png';
                      }}
                      style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                    />
                  </div>
                  {config.showCbahiLogo && (
                    <>
                      <div style={{ width: '1.5px', height: '46px', backgroundColor: palette.accent, opacity: 0.6 }} />
                      <div
                        style={{
                          width: '64px',
                          height: '64px',
                          borderRadius: '12px',
                          backgroundColor: '#FFFFFF',
                          border: `1px solid ${palette.accentSoft}`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: '4px',
                        }}
                      >
                        <img
                          src="/cbahi.png"
                          alt="CBAHI Logo"
                          style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                        />
                      </div>
                    </>
                  )}
                </div>
                <div style={{ textAlign: 'center', letterSpacing: 'normal' }}>
                  <div
                    style={{
                      fontSize: '13.5px',
                      fontWeight: 800,
                      color: palette.primary,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      flexWrap: 'wrap',
                    }}
                  >
                    {showAr && (
                      <span dir="rtl" lang="ar" style={{ letterSpacing: 'normal', unicodeBidi: 'isolate' }}>
                        {config.hospitalNameAr} ({config.hospitalSubAr})
                      </span>
                    )}
                    {showAr && showEn && <span>—</span>}
                    {showEn && (
                      <span dir="ltr" lang="en" style={{ letterSpacing: 'normal', unicodeBidi: 'isolate' }}>
                        {config.hospitalNameEn} ({config.hospitalSubEn})
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: '12px',
                      fontWeight: 700,
                      color: palette.accent,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      flexWrap: 'wrap',
                    }}
                  >
                    {showAr && config.departmentNameAr && (
                      <span dir="rtl" lang="ar" style={{ letterSpacing: 'normal', unicodeBidi: 'isolate' }}>
                        {config.departmentNameAr}
                      </span>
                    )}
                    {showAr && showEn && config.departmentNameAr && config.departmentNameEn && <span>•</span>}
                    {showEn && config.departmentNameEn && (
                      <span dir="ltr" lang="en" style={{ letterSpacing: 'normal', unicodeBidi: 'isolate' }}>
                        {config.departmentNameEn}
                      </span>
                    )}
                    {((showAr && config.monthLabelAr) || (showEn && config.monthLabelEn)) && <span>•</span>}
                    {showAr && config.monthLabelAr && (
                      <span dir="rtl" lang="ar" style={{ letterSpacing: 'normal', unicodeBidi: 'isolate' }}>
                        {config.monthLabelAr}
                      </span>
                    )}
                    {showAr && showEn && config.monthLabelAr && config.monthLabelEn && <span>|</span>}
                    {showEn && config.monthLabelEn && (
                      <span dir="ltr" lang="en" style={{ letterSpacing: 'normal', unicodeBidi: 'isolate' }}>
                        {config.monthLabelEn}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </header>

          {/* ===================== 2. MAIN CEREMONIAL BODY ===================== */}
          <main
            style={{
              position: 'relative',
              zIndex: 2,
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              padding: '4px 14px',
            }}
          >
            {/* Title Block */}
            {showEn && (
              <h1
                dir="ltr"
                lang="en"
                style={{
                  margin: 0,
                  fontFamily: "'Playfair Display', 'Cormorant Garamond', Georgia, serif",
                  fontSize: config.languageMode === 'bilingual' ? '28px' : '36px',
                  fontWeight: 800,
                  letterSpacing: '0.11em',
                  color: palette.primary,
                  textTransform: 'uppercase',
                  lineHeight: 1.15,
                  unicodeBidi: 'isolate',
                }}
              >
                {config.titleEn}
              </h1>
            )}
            {showAr && (
              <h2
                dir="rtl"
                lang="ar"
                style={{
                  margin: showEn ? '4px 0 0 0' : '0',
                  fontFamily: "'Amiri', 'Cairo', serif",
                  fontSize: config.languageMode === 'bilingual' ? '25px' : '33px',
                  fontWeight: 700,
                  color: palette.accent,
                  lineHeight: 1.25,
                  letterSpacing: 'normal',
                  unicodeBidi: 'isolate',
                }}
              >
                {config.titleAr}
              </h2>
            )}

            {/* Subtitle Ribbon */}
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '10px',
                marginTop: '6px',
                padding: '3px 18px',
                borderTop: `1px solid ${palette.accent}`,
                borderBottom: `1px solid ${palette.accent}`,
                fontSize: '11.5px',
                fontWeight: 800,
                color: palette.mutedInk,
                letterSpacing: 'normal',
              }}
            >
              {showAr && (
                <span dir="rtl" lang="ar" style={{ letterSpacing: 'normal', unicodeBidi: 'isolate' }}>
                  {config.subtitleAr}
                </span>
              )}
              {showAr && showEn && <span style={{ color: palette.accent }}>◆</span>}
              {showEn && (
                <span dir="ltr" lang="en" style={{ textTransform: 'uppercase', letterSpacing: '0.06em', unicodeBidi: 'isolate' }}>
                  {config.subtitleEn}
                </span>
              )}
            </div>

            {/* Presentation Intro Line */}
            <div
              style={{
                marginTop: '11px',
                fontSize: '12px',
                fontWeight: 700,
                color: palette.mutedInk,
                letterSpacing: 'normal',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                flexWrap: 'wrap',
              }}
            >
              {showAr && (
                <span dir="rtl" lang="ar" style={{ letterSpacing: 'normal', unicodeBidi: 'isolate' }}>
                  {config.languageMode === 'ar'
                    ? 'تُمنح هذه الشهادة بكل فخر واعتزاز إلى الموظف / الموظفة:'
                    : 'تُمنح هذه الشهادة بكل فخر واعتزاز إلى'}
                </span>
              )}
              {showAr && showEn && <span>•</span>}
              {showEn && (
                <span dir="ltr" lang="en" style={{ letterSpacing: '0.06em', unicodeBidi: 'isolate' }}>
                  {config.languageMode === 'en' ? 'THIS CERTIFICATE IS PROUDLY PRESENTED TO' : 'PROUDLY PRESENTED TO'}
                </span>
              )}
            </div>

            {/* Recipient Name Showcase */}
            <div
              style={{
                marginTop: '5px',
                padding: '3px 36px 7px 36px',
                borderBottom: `2px solid ${palette.accent}`,
                minWidth: '460px',
                maxWidth: '92%',
              }}
            >
              <div
                dir={recipientHasArabic ? 'rtl' : 'ltr'}
                lang={recipientHasArabic ? 'ar' : 'en'}
                style={{
                  fontFamily: "'Amiri', 'Playfair Display', 'Cairo', serif",
                  fontSize: '34px',
                  fontWeight: 800,
                  color: palette.primary,
                  lineHeight: 1.2,
                  letterSpacing: recipientHasArabic ? 'normal' : '0.01em',
                  unicodeBidi: 'isolate',
                }}
              >
                {recipientDisplay}
              </div>
              {(config.recipientTitleAr || config.recipientTitleEn || config.employeeNumber) && (
                <div
                  style={{
                    marginTop: '3px',
                    fontSize: '12.5px',
                    fontWeight: 700,
                    color: palette.accent,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '10px',
                    flexWrap: 'wrap',
                    letterSpacing: 'normal',
                  }}
                >
                  {showAr && config.recipientTitleAr && (
                    <span dir="rtl" lang="ar" style={{ letterSpacing: 'normal', unicodeBidi: 'isolate' }}>
                      {config.recipientTitleAr}
                    </span>
                  )}
                  {showAr && showEn && config.recipientTitleAr && config.recipientTitleEn && <span>•</span>}
                  {showEn && config.recipientTitleEn && (
                    <span dir="ltr" lang="en" style={{ letterSpacing: 'normal', unicodeBidi: 'isolate' }}>
                      {config.recipientTitleEn}
                    </span>
                  )}
                  {config.employeeNumber && (
                    <span
                      style={{
                        fontSize: '11px',
                        padding: '1px 8px',
                        borderRadius: '4px',
                        backgroundColor: palette.accentSoft,
                        color: palette.primary,
                        fontFamily: 'monospace',
                      }}
                    >
                      ID: {config.employeeNumber}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Optional Achievement Metric Highlight */}
            {config.showAchievementBadge && config.achievementBadge?.trim() && (
              <div
                style={{
                  marginTop: '10px',
                  padding: '4px 16px',
                  borderRadius: '999px',
                  backgroundColor: palette.badgeBg,
                  border: `1px solid ${palette.accent}`,
                  color: palette.badgeText,
                  fontSize: '12px',
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <span>★</span>
                <span>{config.achievementBadge}</span>
                <span>★</span>
              </div>
            )}

            {/* Citation Paragraphs */}
            <div
              style={{
                marginTop: '10px',
                maxWidth: '830px',
                display: 'flex',
                flexDirection: 'column',
                gap: '5px',
              }}
            >
              {showAr && config.citationAr && (
                <p
                  dir="rtl"
                  lang="ar"
                  style={{
                    margin: 0,
                    fontSize: config.languageMode === 'bilingual' ? '13.5px' : '16px',
                    fontWeight: 600,
                    lineHeight: 1.6,
                    color: palette.ink,
                    letterSpacing: 'normal',
                    unicodeBidi: 'isolate',
                  }}
                >
                  {config.citationAr}
                </p>
              )}
              {showEn && config.citationEn && (
                <p
                  dir="ltr"
                  lang="en"
                  style={{
                    margin: 0,
                    fontFamily: "'Cormorant Garamond', 'Playfair Display', Georgia, serif",
                    fontSize: config.languageMode === 'bilingual' ? '14px' : '17px',
                    fontWeight: 600,
                    fontStyle: 'italic',
                    lineHeight: 1.4,
                    color: palette.mutedInk,
                    unicodeBidi: 'isolate',
                  }}
                >
                  {config.citationEn}
                </p>
              )}
            </div>
          </main>

          {/* ===================== 3. FOOTER: SIGNATURES, OFFICIAL SEAL & SERIAL ===================== */}
          {(() => {
            interface ResolvedSig {
              key: string;
              rank: number;
              nameAr?: string;
              nameEn?: string;
              titleAr?: string;
              titleEn?: string;
              signatureUrl?: string;
              scale?: number;
            }

            const globalSigScale = Math.max(0.5, Math.min(2.0, config.signatureScale ?? 1));

            const getExtraSigRank = (sig: SignatoryProfile, idx: number): number => {
              const combined = `${sig.id} ${sig.titleEn} ${sig.titleAr} ${sig.nameEn} ${sig.nameAr}`.toLowerCase();
              if (sig.id === 'sig_ibrahim_tammam' || combined.includes('medical director') || combined.includes('المدير الطبي')) {
                return 500 + idx;
              }
              if (sig.id === 'sig_nehal_nasr' || combined.includes('quality') || combined.includes('الجودة')) {
                return 400 + idx;
              }
              return 300 + idx;
            };

            const activeSigs: ResolvedSig[] = [];

            if (config.showSupervisorSignature) {
              const supName = config.supervisorName || '____________________';
              const supIsAr = /[\u0600-\u06FF]/.test(supName);
              activeSigs.push({
                key: 'supervisor',
                rank: 100,
                nameAr: supIsAr ? supName : undefined,
                nameEn: supIsAr ? undefined : supName,
                titleAr: showAr ? config.supervisorTitleAr : undefined,
                titleEn: showEn ? config.supervisorTitleEn : undefined,
                signatureUrl: resolveCleanSig(config.supervisorSignatureUrl),
                scale: config.supervisorSignatureScale ?? 1,
              });
            }

            if (config.showDirectorSignature) {
              const dirName = config.directorName || '____________________';
              const dirIsAr = /[\u0600-\u06FF]/.test(dirName);
              activeSigs.push({
                key: 'director',
                rank: 200,
                nameAr: dirIsAr ? dirName : undefined,
                nameEn: dirIsAr ? undefined : dirName,
                titleAr: showAr ? config.directorTitleAr : undefined,
                titleEn: showEn ? config.directorTitleEn : undefined,
                signatureUrl: resolveCleanSig(config.directorSignatureUrl),
                scale: config.directorSignatureScale ?? 1,
              });
            }

            (config.extraSignatories || []).forEach((sig, idx) => {
              activeSigs.push({
                key: sig.id,
                rank: getExtraSigRank(sig, idx),
                nameAr: showAr ? sig.nameAr || (!showEn ? sig.nameEn : undefined) : undefined,
                nameEn: showEn ? sig.nameEn || (!showAr ? sig.nameAr : undefined) : undefined,
                titleAr: showAr ? sig.titleAr : undefined,
                titleEn: showEn ? sig.titleEn : undefined,
                signatureUrl: resolveCleanSig(sig.signatureUrl),
                scale: sig.signatureScale ?? 1,
              });
            });

            // Always order Left-to-Right by hierarchy:
            // Supervisor (far left) -> Head of Dept -> Custom -> Quality Director -> Medical Director (far right)
            activeSigs.sort((a, b) => a.rank - b.rank);

            const compactMode = activeSigs.length >= 3;
            const baseSigH = compactMode ? 36 : 42;
            const baseSigW = compactMode ? 140 : 175;
            const baselineSlotHeight = Math.max(compactMode ? 36 : 40, Math.round(baseSigH * globalSigScale));

            const renderSigSlot = (sig: ResolvedSig) => {
              const fallbackName = sig.nameAr || sig.nameEn || '____________________';
              const hasDistinctEn = Boolean(sig.nameAr && sig.nameEn && sig.nameAr.trim() !== sig.nameEn.trim());
              const itemScale = Math.max(0.5, Math.min(2.0, sig.scale ?? 1));
              const combinedScale = Math.max(0.5, Math.min(2.3, globalSigScale * itemScale));
              const maxH = Math.round(baseSigH * combinedScale);
              const maxW = Math.round(baseSigW * Math.min(1.4, combinedScale));

              return (
                <div
                  key={sig.key}
                  style={{
                    textAlign: 'center',
                    minHeight: `${baselineSlotHeight + 42}px`,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    minWidth: 0,
                  }}
                >
                  <div
                    style={{
                      height: `${baselineSlotHeight}px`,
                      display: 'flex',
                      alignItems: 'flex-end',
                      justifyContent: 'center',
                      overflow: 'visible',
                    }}
                  >
                    {sig.signatureUrl ? (
                      <img
                        src={sig.signatureUrl}
                        alt={fallbackName}
                        style={{
                          width: 'auto',
                          height: 'auto',
                          maxHeight: `${maxH}px`,
                          maxWidth: `${maxW}px`,
                          pointerEvents: 'none',
                        }}
                      />
                    ) : config.useDigitalStamp && fallbackName !== '____________________' ? (
                      <span
                        dir={sig.nameAr ? 'rtl' : 'ltr'}
                        style={{
                          fontFamily: "'Cormorant Garamond', 'Amiri', serif",
                          fontSize: `${Math.round((compactMode ? 14 : 17) * Math.min(1.5, combinedScale))}px`,
                          fontStyle: 'italic',
                          fontWeight: 700,
                          color: palette.primary,
                          letterSpacing: 'normal',
                        }}
                      >
                        {`✓ ${fallbackName}`}
                      </span>
                    ) : null}
                  </div>
                  <div
                    style={{
                      width: '88%',
                      margin: '3px auto 4px auto',
                      borderBottom: `1.5px solid ${palette.borderOuter}`,
                    }}
                  />
                  {/* Signatory Names — Never truncated with ellipsis */}
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '1px',
                      letterSpacing: 'normal',
                    }}
                  >
                    {sig.nameAr && (
                      <div
                        dir="rtl"
                        lang="ar"
                        style={{
                          fontSize: compactMode ? '11.5px' : '13px',
                          fontWeight: 800,
                          color: palette.primary,
                          lineHeight: 1.25,
                          letterSpacing: 'normal',
                          unicodeBidi: 'isolate',
                          wordBreak: 'break-word',
                        }}
                      >
                        {sig.nameAr}
                      </div>
                    )}
                    {(hasDistinctEn || (!sig.nameAr && sig.nameEn)) && (
                      <div
                        dir="ltr"
                        lang="en"
                        style={{
                          fontSize: compactMode ? (sig.nameAr ? '10px' : '11.5px') : '12px',
                          fontWeight: sig.nameAr ? 700 : 800,
                          color: palette.primary,
                          lineHeight: 1.2,
                          letterSpacing: 'normal',
                          unicodeBidi: 'isolate',
                          wordBreak: 'break-word',
                        }}
                      >
                        {sig.nameEn}
                      </div>
                    )}
                    {!sig.nameAr && !sig.nameEn && (
                      <div style={{ fontSize: '11.5px', fontWeight: 800, color: palette.primary }}>
                        ____________________
                      </div>
                    )}
                  </div>

                  {/* Signatory Titles — Isolated RTL/LTR and wrapped cleanly */}
                  {(sig.titleAr || sig.titleEn) && (
                    <div
                      style={{
                        fontSize: compactMode ? '9.5px' : '10.5px',
                        fontWeight: 700,
                        color: palette.mutedInk,
                        lineHeight: 1.25,
                        marginTop: '2px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        letterSpacing: 'normal',
                      }}
                    >
                      {sig.titleAr && (
                        <span dir="rtl" lang="ar" style={{ letterSpacing: 'normal', unicodeBidi: 'isolate' }}>
                          {sig.titleAr}
                        </span>
                      )}
                      {sig.titleEn && (
                        <span dir="ltr" lang="en" style={{ letterSpacing: 'normal', unicodeBidi: 'isolate' }}>
                          {sig.titleEn}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            };

            const renderSealCenter = (sealSize = 90) => (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', gap: '3px' }}>
                {config.showOfficialSeal && (
                  <div style={{ position: 'relative', width: `${sealSize}px`, height: `${sealSize}px`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <svg viewBox="0 0 120 120" style={{ width: `${sealSize}px`, height: `${sealSize}px` }} aria-hidden="true">
                      <path d="M 42 82 L 32 116 L 46 108 L 54 118 L 58 84 Z" fill={palette.primary} opacity="0.92" />
                      <path d="M 78 82 L 88 116 L 74 108 L 66 118 L 62 84 Z" fill={palette.primary} opacity="0.92" />
                      <circle cx="60" cy="54" r="39" fill={palette.sealBg} stroke={palette.primary} strokeWidth="2.5" />
                      <circle cx="60" cy="54" r="33" fill="none" stroke={palette.sealText} strokeWidth="1" strokeDasharray="2 2" />
                      <circle cx="60" cy="54" r="27" fill={palette.primary} stroke={palette.sealText} strokeWidth="1" />
                      <text x="60" y="49" textAnchor="middle" fill={palette.sealText} fontSize="9.5" fontWeight="800" letterSpacing="1.2">
                        EXCELLENCE
                      </text>
                      <text x="60" y="61" textAnchor="middle" fill={palette.accentSoft} fontSize="11" fontWeight="800">
                        ★ 2026 ★
                      </text>
                      <text x="60" y="72" textAnchor="middle" fill={palette.sealText} fontSize="8" fontWeight="700">
                        التميز والجودة
                      </text>
                    </svg>
                  </div>
                )}
                <div
                  dir="ltr"
                  style={{
                    fontSize: '9px',
                    fontWeight: 700,
                    color: palette.mutedInk,
                    fontFamily: 'monospace',
                    letterSpacing: '0.04em',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {config.issueDate} • {config.serialNumber}
                </div>
              </div>
            );

            // Layout 1: 0, 1, or 2 signatures -> Always LTR [Left: Supervisor | Center Seal | Right: Higher Authority]
            if (activeSigs.length <= 2) {
              const leftSig = activeSigs.length === 1 && activeSigs[0].key !== 'supervisor' ? undefined : activeSigs[0];
              const rightSig = activeSigs.length === 1 && activeSigs[0].key !== 'supervisor' ? activeSigs[0] : activeSigs[1];

              return (
                <footer
                  dir="ltr"
                  style={{
                    position: 'relative',
                    zIndex: 2,
                    direction: 'ltr',
                    display: 'grid',
                    gridTemplateColumns: '1fr auto 1fr',
                    alignItems: 'end',
                    gap: '24px',
                    paddingTop: '8px',
                  }}
                >
                  <div>{leftSig ? renderSigSlot(leftSig) : <div />}</div>
                  {renderSealCenter(92)}
                  <div>{rightSig ? renderSigSlot(rightSig) : <div />}</div>
                </footer>
              );
            }

            // Layout 2: 4 signatures -> Always LTR [Supervisor | Head of Dept | Center Seal | Quality Director | Medical Director]
            if (activeSigs.length === 4) {
              return (
                <footer
                  dir="ltr"
                  style={{
                    position: 'relative',
                    zIndex: 2,
                    direction: 'ltr',
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr auto 1fr 1fr',
                    alignItems: 'end',
                    gap: '14px',
                    paddingTop: '8px',
                  }}
                >
                  {renderSigSlot(activeSigs[0])}
                  {renderSigSlot(activeSigs[1])}
                  {renderSealCenter(84)}
                  {renderSigSlot(activeSigs[2])}
                  {renderSigSlot(activeSigs[3])}
                </footer>
              );
            }

            // Layout 3: 3 or 5+ signatures -> Always LTR [Supervisor (far left) -> ... -> Highest Authority (far right)]
            return (
              <footer
                dir="ltr"
                style={{
                  position: 'relative',
                  zIndex: 2,
                  direction: 'ltr',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                  paddingTop: '4px',
                }}
              >
                <div
                  dir="ltr"
                  style={{
                    direction: 'ltr',
                    display: 'grid',
                    gridTemplateColumns: `repeat(${Math.min(activeSigs.length, 5)}, 1fr)`,
                    alignItems: 'end',
                    gap: '14px',
                  }}
                >
                  {activeSigs.map((sig) => renderSigSlot(sig))}
                </div>
                <div style={{ display: 'flex', justifyContent: 'center', marginTop: '2px' }}>
                  {renderSealCenter(68)}
                </div>
              </footer>
            );
          })()}

          {/* Optional Compact Verification Tag in Bottom Corner */}
          {config.showQrVerification && (
            <div
              style={{
                position: 'absolute',
                bottom: '16px',
                left: '26px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                opacity: 0.72,
                zIndex: 2,
              }}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
                <rect x="2" y="2" width="7" height="7" fill="none" stroke={palette.primary} strokeWidth="1.8" />
                <rect x="4" y="4" width="3" height="3" fill={palette.primary} />
                <rect x="15" y="2" width="7" height="7" fill="none" stroke={palette.primary} strokeWidth="1.8" />
                <rect x="17" y="4" width="3" height="3" fill={palette.primary} />
                <rect x="2" y="15" width="7" height="7" fill="none" stroke={palette.primary} strokeWidth="1.8" />
                <rect x="4" y="17" width="3" height="3" fill={palette.primary} />
                <rect x="11" y="11" width="3" height="3" fill={palette.accent} />
                <rect x="16" y="16" width="5" height="5" fill={palette.primary} />
              </svg>
              <div style={{ fontSize: '8.5px', fontWeight: 700, color: palette.mutedInk, textAlign: 'left', lineHeight: 1.1 }}>
                <div>VERIFIED RECORD</div>
                <div style={{ fontFamily: 'monospace' }}>{config.serialNumber}</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
