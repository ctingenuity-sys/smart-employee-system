import {
    ExtendedScheduleConfig,
    ExtendedShiftGroup,
    FridayScheduleRow,
    ScheduleColumn,
} from '../types';
import {
    enumerateDateRange,
    findUnavailabilityForDate,
    formatBilingualLeaveLabel,
    getSaudiWorkdaySlot,
    toMinutes,
} from './extendedScheduleGenerator';
import {
    aggregateModalitiesAcrossReports,
    CategoryFilterKey,
    DailyCoverageReport,
    FridayEntryShift,
    getFridayShiftsForDate,
    STAFF_CATEGORIES,
    StaffCategoryKey,
} from './coverageAnalytics';
import { normalizeStaffName } from './staffUtils';
import { triggerHiddenIframePrint } from '../components/devices/stickerHtmlGenerator';

const DAY_NAMES_AR_SHORT = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
const DAY_NAMES_AR_FULL = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const DAY_NAMES_EN_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_NAMES_EN_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function escapeHtml(value: string | number | undefined | null): string {
    if (value === undefined || value === null) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatDateCompact(dateStr: string): string {
    if (!dateStr || dateStr.length < 10) return dateStr || '';
    return `${dateStr.slice(8, 10)}/${dateStr.slice(5, 7)}`;
}

function formatShiftTimeHuman(start: string, end: string, isAr: boolean): string {
    const fmtOne = (t: string) => {
        if (!t || !t.includes(':')) return t;
        const [hStr, mStr] = t.split(':');
        const h = parseInt(hStr, 10);
        const m = parseInt(mStr, 10);
        if (isNaN(h)) return t;
        const h12 = h % 12 === 0 ? 12 : h % 12;
        const timePart = m > 0 ? `${h12}:${String(m).padStart(2, '0')}` : `${h12}`;
        if (isAr) {
            if (h === 12 && m === 0) return '12ظ';
            return `${timePart}${h >= 12 && h < 24 ? 'م' : 'ص'}`;
        }
        return `${timePart}${h >= 12 && h < 24 ? 'p' : 'a'}`;
    };
    return `${fmtOne(start)}-${fmtOne(end)}`;
}

function formatMonthDisplay(monthStr: string, isAr: boolean): string {
    if (!monthStr || !/^\d{4}-\d{2}$/.test(monthStr)) return monthStr || '';
    const d = new Date(`${monthStr}-01T12:00:00`);
    if (isNaN(d.getTime())) return monthStr;
    try {
        return d.toLocaleDateString(isAr ? 'ar-SA' : 'en-US', {
            month: 'long',
            year: 'numeric',
            calendar: 'gregory',
        });
    } catch {
        return monthStr;
    }
}

function buildHospitalPrintHeaderHtml(params: {
    title: string;
    subtitle: string;
    dateRangeText: string;
    badgeText?: string;
    accentColor?: string;
    isAr: boolean;
    compact?: boolean;
}): string {
    const {
        title,
        subtitle,
        dateRangeText,
        badgeText,
        accentColor = '#1e3a8a',
        isAr,
        compact = false,
    } = params;
    const origin = typeof window !== 'undefined' && window.location.origin ? window.location.origin : '';
    const logoSrc = `${origin}/logo.png`;
    const cbahiSrc = `${origin}/cbahi.png`;
    const printedAt = new Date().toLocaleDateString(isAr ? 'ar-EG' : 'en-GB', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    });

    return `
      <div class="hosp-header ${compact ? 'compact' : ''}" dir="${isAr ? 'rtl' : 'ltr'}">
        <div class="accent-bar" style="background:${accentColor};"></div>
        <div class="header-row">
          <div class="brand-side">
            <img src="${logoSrc}" alt="Logo" class="h-logo" onerror="this.style.display='none'" />
            <img src="${cbahiSrc}" alt="CBAHI" class="h-cbahi" onerror="this.style.display='none'" />
            <div class="brand-text">
              <div class="brand-ar">${isAr ? 'مستشفى الجدعاني — حي الصفا' : 'AL JEDAANI HOSPITAL — AL SAFA'}</div>
              <div class="brand-en">${isAr ? 'قسم الأشعة والتصوير الطبي · RADIOLOGY DEPT' : 'Radiology & Medical Imaging Department'}</div>
            </div>
          </div>

          <div class="title-center">
            <div class="doc-title" style="color:${accentColor};">${escapeHtml(title)}</div>
            <div class="doc-sub">${escapeHtml(subtitle)}</div>
            <div class="doc-range">${escapeHtml(dateRangeText)}</div>
          </div>

          <div class="meta-side">
            ${badgeText ? `<div class="meta-badge" style="background:${accentColor};">${escapeHtml(badgeText)}</div>` : ''}
            <div class="meta-date">${isAr ? 'تاريخ الطباعة:' : 'Printed:'} ${escapeHtml(printedAt)}</div>
          </div>
        </div>
      </div>
    `;
}

function buildHospitalFooterHtml(isAr: boolean, pageLabel?: string): string {
    return `
      <div class="hosp-footer" dir="${isAr ? 'rtl' : 'ltr'}">
        <div class="sig-box">
          <div class="sig-line"></div>
          <div class="sig-label">${isAr ? 'توقيع مشرف القسم' : 'Supervisor Signature'}</div>
        </div>
        <div class="footer-center">
          ${pageLabel ? `<span class="page-chip">${escapeHtml(pageLabel)}</span>` : ''}
          <span class="footer-note">${isAr ? 'جدول معتمد — يرجى الالتزام بمواعيد الحضور والتسليم' : 'Approved Schedule — Please adhere to shift handover times'}</span>
        </div>
        <div class="sig-box">
          <div class="sig-line"></div>
          <div class="sig-label">${isAr ? 'توقيع رئيس القسم' : 'Head of Department'}</div>
        </div>
      </div>
    `;
}

function getExtendedGroupPalette(colorClass?: string): {
    bg10: string;
    text10: string;
    border10: string;
    bg8: string;
    text8: string;
    border8: string;
    stripeBg: string;
    stripeText: string;
    dot: string;
} {
    switch (colorClass) {
        case 'indigo':
            return {
                bg10: '#eef2ff',
                text10: '#1e1b4b',
                border10: '#a5b4fc',
                bg8: '#e0e7ff',
                text8: '#312e81',
                border8: '#6366f1',
                stripeBg: '#e0e7ff',
                stripeText: '#312e81',
                dot: '#4f46e5',
            };
        case 'amber':
            return {
                bg10: '#fffbeb',
                text10: '#78350f',
                border10: '#fcd34d',
                bg8: '#fef3c7',
                text8: '#78350f',
                border8: '#d97706',
                stripeBg: '#fef3c7',
                stripeText: '#92400e',
                dot: '#d97706',
            };
        case 'emerald':
            return {
                bg10: '#ecfdf5',
                text10: '#064e3b',
                border10: '#6ee7b7',
                bg8: '#d1fae5',
                text8: '#064e3b',
                border8: '#059669',
                stripeBg: '#d1fae5',
                stripeText: '#065f46',
                dot: '#059669',
            };
        case 'sky':
        default:
            return {
                bg10: '#f0f9ff',
                text10: '#0c4a6e',
                border10: '#7dd3fc',
                bg8: '#cffafe',
                text8: '#164e63',
                border8: '#0891b2',
                stripeBg: '#e0f2fe',
                stripeText: '#0369a1',
                dot: '#0284c7',
            };
    }
}

export interface ExtendedPrintGeneralRow {
    id: string;
    userId?: string;
    name: string;
    location: string;
    note?: string;
    shifts: Array<{ startTime: string; endTime: string; hours: number }>;
    dailyHours: number;
}

export interface ExtendedPrintOptions {
    layout: 'full_month' | 'biweekly_split';
    showLocationInCell: boolean;
    showDailyTotals: boolean;
    showSignatures: boolean;
    groupByShift: boolean;
    isAr: boolean;
    publishMonth: string;
    effectiveStart: string;
    effectiveEnd: string;
    searchTerm?: string;
    fridayData?: FridayScheduleRow[];
    fridayColumns?: ScheduleColumn[];
    ramadanFridayData?: FridayScheduleRow[];
    ramadanFridayColumns?: ScheduleColumn[];
    ramadanStartDate?: string;
    ramadanEndDate?: string;
    includeFridayRoster?: boolean;
    generalRows?: ExtendedPrintGeneralRow[];
    includeGeneralStaff?: boolean;
}

function calcShiftHours(startTime: string, endTime: string): number {
    const s = toMinutes(startTime);
    const e = toMinutes(endTime);
    if (e === s) return 0;
    const diff = e > s ? e - s : 1440 - s + e;
    return Math.round((diff / 60) * 10) / 10;
}

function findMatchingFridayShifts(
    entry: { userId?: string; name: string },
    shifts: FridayEntryShift[]
): FridayEntryShift[] {
    if (!shifts || shifts.length === 0) return [];
    const normEntry = normalizeStaffName(entry.name);
    return shifts.filter(sh => {
        if (entry.userId && sh.userId && entry.userId === sh.userId) return true;
        return Boolean(normEntry && normalizeStaffName(sh.name) === normEntry);
    });
}

export function buildExtendedSchedulePrintHtml(
    config: ExtendedScheduleConfig,
    options: ExtendedPrintOptions
): string {
    const {
        layout,
        showLocationInCell,
        showDailyTotals,
        showSignatures,
        groupByShift,
        isAr,
        publishMonth,
        effectiveStart,
        effectiveEnd,
        searchTerm = '',
        fridayData = [],
        fridayColumns = [],
        ramadanFridayData = [],
        ramadanFridayColumns = [],
        ramadanStartDate = '',
        ramadanEndDate = '',
        includeFridayRoster = true,
        generalRows = [],
        includeGeneralStaff = false,
    } = options;
    const activeGeneralRows = includeGeneralStaff ? generalRows : [];

    const allDates = enumerateDateRange(effectiveStart, effectiveEnd);
    const hasFridaySource =
        includeFridayRoster && (fridayData.length > 0 || ramadanFridayData.length > 0);
    const fridayDatesInRange = allDates.filter(d => getSaudiWorkdaySlot(d) === -1);
    const fridayShiftsByDate = new Map<string, FridayEntryShift[]>();
    if (hasFridaySource) {
        fridayDatesInRange.forEach(dStr => {
            const list = getFridayShiftsForDate({
                dateStr: dStr,
                fridayData,
                fridayColumns,
                ramadanFridayData,
                ramadanFridayColumns,
                ramadanStartDate,
                ramadanEndDate,
                fridayDatesInRange,
            });
            if (list.length > 0) {
                fridayShiftsByDate.set(dStr, list);
            }
        });
    }
    const term = searchTerm.trim().toLowerCase();
    const entries = term
        ? config.entries.filter(
              e =>
                  e.name.toLowerCase().includes(term) ||
                  (e.defaultLocation || '').toLowerCase().includes(term) ||
                  (e.note || '').toLowerCase().includes(term)
          )
        : config.entries;

    // Split dates into pages (1 full sheet OR 2 readable bi-weekly sheets)
    const datePages: string[][] = [];
    if (layout === 'biweekly_split' && allDates.length > 16) {
        const splitIdx = Math.ceil(allDates.length / 2);
        datePages.push(allDates.slice(0, splitIdx));
        datePages.push(allDates.slice(splitIdx));
    } else {
        datePages.push(allDates);
    }

    const dayNames = isAr ? DAY_NAMES_AR_SHORT : DAY_NAMES_EN_SHORT;
    const monthDisplay = formatMonthDisplay(publishMonth, isAr);
    const scheduleTitle =
        config.title?.trim() || (isAr ? 'جدول الورديات الممتدة' : 'Extended Shifts Schedule');

    const getGroupById = (gid: string): ExtendedShiftGroup | undefined =>
        config.groups.find(g => g.id === gid);

    // Build legend items for groups
    const groupLegendHtml = config.groups
        .map(g => {
            const p = getExtendedGroupPalette(g.colorClass);
            const tLabel = formatShiftTimeHuman(g.startTime, g.endTime, isAr);
            return `
              <span class="leg-item">
                <span class="leg-swatch" style="background:${p.bg10};border:1.2px solid ${p.border10};"></span>
                <span><strong>${escapeHtml(g.title)}</strong> <span class="mono-ltr">(${escapeHtml(tLabel)})</span></span>
              </span>
            `;
        })
        .join('');

    const printUnavailabilities = Array.isArray(config.unavailabilities) ? config.unavailabilities : [];
    const hasLong12 = entries.some(e =>
        allDates.some(d => {
            const a = e.days[d];
            return a && a.status !== 'off' && a.status !== 'leave' && (a.hours || 0) >= 12;
        })
    );
    const hasLeaves =
        printUnavailabilities.length > 0 ||
        entries.some(e => allDates.some(d => e.days[d]?.status === 'leave'));

    const pagesHtml = datePages
        .map((pageDates, pageIdx) => {
            const isFull = layout === 'full_month' || pageDates.length > 18;
            const daysCount = Math.max(1, pageDates.length);
            const nameColPct = isFull ? 10.8 : 13.5;
            const unitColPct = isFull ? 7.2 : 9.0;
            const totalColPct = isFull ? 4.8 : 6.2;
            const dayColPct = ((100 - nameColPct - unitColPct - totalColPct) / daysCount).toFixed(3);

            // Compute monthly/page daily coverage (Extended + optional General, excluding leaves)
            const dailyStats: Record<string, { working: number; genWorking: number; off: number; leave: number; friWorking: number; friTotal: number }> = {};
            pageDates.forEach(dStr => {
                if (getSaudiWorkdaySlot(dStr) === -1) {
                    const friAll = fridayShiftsByDate.get(dStr) || [];
                    const friMatchedUsers = new Set<string>();
                    entries.forEach(e => {
                        if (findUnavailabilityForDate(printUnavailabilities, { userId: e.userId, name: e.name }, dStr)) return;
                        if (findMatchingFridayShifts(e, friAll).length > 0) {
                            friMatchedUsers.add(e.userId || normalizeStaffName(e.name));
                        }
                    });
                    activeGeneralRows.forEach(gr => {
                        if (findUnavailabilityForDate(printUnavailabilities, { userId: gr.userId, name: gr.name }, dStr)) return;
                        if (findMatchingFridayShifts({ userId: gr.userId, name: gr.name }, friAll).length > 0) {
                            friMatchedUsers.add(gr.userId || normalizeStaffName(gr.name));
                        }
                    });
                    const friAllUnique = new Set(friAll.map(s => s.userId || normalizeStaffName(s.name)));
                    dailyStats[dStr] = {
                        working: 0,
                        genWorking: 0,
                        off: 0,
                        leave: 0,
                        friWorking: friMatchedUsers.size,
                        friTotal: friAllUnique.size,
                    };
                    return;
                }
                let working = 0;
                let off = 0;
                let leave = 0;
                entries.forEach(e => {
                    const a = e.days[dStr];
                    if (a) {
                        if (a.status === 'leave') leave++;
                        else if (a.status === 'off') off++;
                        else working++;
                        return;
                    }
                    if (findUnavailabilityForDate(printUnavailabilities, { userId: e.userId, name: e.name }, dStr)) {
                        leave++;
                    }
                });
                let genWorking = 0;
                activeGeneralRows.forEach(gr => {
                    if (findUnavailabilityForDate(printUnavailabilities, { userId: gr.userId, name: gr.name }, dStr)) {
                        leave++;
                    } else {
                        genWorking++;
                    }
                });
                dailyStats[dStr] = { working, genWorking, off, leave, friWorking: 0, friTotal: 0 };
            });

            // Group rows optionally by initialGroupId
            const sections: { group?: ExtendedShiftGroup; rows: typeof entries }[] = [];
            if (groupByShift) {
                config.groups.forEach(g => {
                    const rows = entries.filter(e => e.initialGroupId === g.id);
                    if (rows.length > 0) sections.push({ group: g, rows });
                });
                const ungrouped = entries.filter(e => !config.groups.some(g => g.id === e.initialGroupId));
                if (ungrouped.length > 0) sections.push({ rows: ungrouped });
            } else {
                sections.push({ rows: entries });
            }

            const totalCols = 3 + pageDates.length;

            const bodyRowsHtml = sections
                .map(sec => {
                    let stripeHtml = '';
                    if (sec.group) {
                        const p = getExtendedGroupPalette(sec.group.colorClass);
                        const tLabel = formatShiftTimeHuman(sec.group.startTime, sec.group.endTime, isAr);
                        stripeHtml = `
                          <tr class="group-divider-row">
                            <td colspan="${totalCols}" style="background:${p.stripeBg};color:${p.stripeText};border-color:${p.border10};">
                              <span class="grp-dot" style="background:${p.dot};"></span>
                              <strong>${escapeHtml(sec.group.title)}</strong>
                              <span class="grp-time mono-ltr">(${escapeHtml(tLabel)})</span>
                              ${sec.group.defaultLocation ? `<span class="grp-loc">· ${escapeHtml(sec.group.defaultLocation)}</span>` : ''}
                              <span class="grp-count">— ${sec.rows.length} ${isAr ? 'موظف' : 'staff'}</span>
                            </td>
                          </tr>
                        `;
                    }

                    const rowsHtml = sec.rows
                        .map((entry, idx) => {
                            let totalHours = 0;
                            let offCount = 0;
                            let leaveCount = 0;
                            let workDays = 0;
                            let shortCount = 0;
                            let friCount = 0;

                            // Compute totals across ALL dates of the schedule (accurate monthly total!)
                            allDates.forEach(d => {
                                const rLeave = findUnavailabilityForDate(printUnavailabilities, { userId: entry.userId, name: entry.name }, d);
                                if (getSaudiWorkdaySlot(d) === -1) {
                                    if (rLeave) return;
                                    if (hasFridaySource) {
                                        const friMatched = findMatchingFridayShifts(
                                            entry,
                                            fridayShiftsByDate.get(d) || []
                                        );
                                        if (friMatched.length > 0) {
                                            friCount++;
                                            friMatched.forEach(sh => {
                                                totalHours += calcShiftHours(sh.startTime, sh.endTime);
                                            });
                                        }
                                    }
                                    return;
                                }
                                const day = entry.days[d];
                                if (!day) {
                                    if (rLeave) leaveCount++;
                                    return;
                                }
                                if (day.status === 'leave') {
                                    leaveCount++;
                                    return;
                                }
                                if (day.status === 'off') offCount++;
                                else {
                                    workDays++;
                                    totalHours += day.hours || 0;
                                    if (day.status === 'work_8') shortCount++;
                                }
                            });
                            totalHours = Math.round(totalHours * 10) / 10;

                            const initGrp = getGroupById(entry.initialGroupId);
                            const initPalette = getExtendedGroupPalette(initGrp?.colorClass);
                            const displayLocation =
                                entry.defaultLocation || initGrp?.defaultLocation || '—';

                            const dayCellsHtml = pageDates
                                .map(dStr => {
                                    const dow = new Date(`${dStr}T12:00:00`).getDay();
                                    const isFri = dow === 5;
                                    const isWeekStart = dow === 6;
                                    const weekSepClass = isWeekStart ? ' week-sep' : '';

                                    const matchedLeave = findUnavailabilityForDate(
                                        printUnavailabilities,
                                        { userId: entry.userId, name: entry.name },
                                        dStr
                                    );
                                    if (isFri) {
                                        if (matchedLeave) {
                                            return `<td class="leave-cell${weekSepClass}"><span class="leave-pill">${escapeHtml(formatBilingualLeaveLabel(matchedLeave.label))}</span></td>`;
                                        }
                                        if (hasFridaySource) {
                                            const friMatched = findMatchingFridayShifts(
                                                entry,
                                                fridayShiftsByDate.get(dStr) || []
                                            );
                                            if (friMatched.length > 0) {
                                                const timeLines = friMatched
                                                    .map(sh => {
                                                        const t = formatShiftTimeHuman(sh.startTime, sh.endTime, isAr);
                                                        return `<div class="shift-time fri-time mono-ltr">${escapeHtml(t)}</div>`;
                                                    })
                                                    .join('');
                                                const lbl = friMatched[0].shiftLabel;
                                                return `
                                                  <td class="fri-work-cell${weekSepClass}">
                                                    ${timeLines}
                                                    <div class="fri-badge">${isAr ? 'ج' : 'F'}${!isFull && lbl ? `·${escapeHtml(lbl.slice(0, 7))}` : ''}</div>
                                                  </td>
                                                `;
                                            }
                                        }
                                        return `<td class="fri-cell${weekSepClass}">${isAr ? 'ج' : 'F'}</td>`;
                                    }

                                    const assign = entry.days[dStr];
                                    if (assign?.status === 'leave' || (!assign && matchedLeave)) {
                                        const lvLabel = formatBilingualLeaveLabel(assign?.leaveLabel || matchedLeave?.label);
                                        return `<td class="leave-cell${weekSepClass}"><span class="leave-pill">${escapeHtml(lvLabel)}</span></td>`;
                                    }
                                    if (!assign) {
                                        return `<td class="empty-cell${weekSepClass}">—</td>`;
                                    }

                                    if (assign.status === 'off') {
                                        return `<td class="off-cell${weekSepClass}"><span class="off-pill">OFF</span></td>`;
                                    }

                                    const grp = getGroupById(assign.shiftGroupId) || initGrp;
                                    const pal = getExtendedGroupPalette(grp?.colorClass);
                                    const isShort = assign.status === 'work_8';
                                    const isLong12 = (assign.hours || 0) >= 12;
                                    const compactTime = formatShiftTimeHuman(
                                        assign.startTime,
                                        assign.endTime,
                                        isAr
                                    );
                                    const cellLoc = assign.location || (displayLocation !== '—' ? displayLocation : '');

                                    return `
                                      <td class="shift-cell${isShort ? ' short-day' : isLong12 ? ' long12-day' : ''}${weekSepClass}" style="background:${isLong12 ? '#ede9fe' : isShort ? pal.bg8 : pal.bg10};color:${isLong12 ? '#4c1d95' : isShort ? pal.text8 : pal.text10};border-color:${isLong12 ? '#8b5cf6' : isShort ? pal.border8 : '#cbd5e1'};">
                                        <div class="shift-time mono-ltr">${escapeHtml(compactTime)}</div>
                                        <div class="shift-meta-row">
                                          ${isShort ? `<span class="short-badge">${assign.hours}${isAr ? 'س' : 'h'}</span>` : isLong12 ? `<span class="long12-badge">${assign.hours}${isAr ? 'س' : 'h'}</span>` : ''}
                                          ${showLocationInCell && cellLoc ? `<span class="cell-loc">${escapeHtml(cellLoc)}</span>` : ''}
                                        </div>
                                      </td>
                                    `;
                                })
                                .join('');

                            return `
                              <tr class="emp-row ${idx % 2 === 1 ? 'alt-row' : ''}">
                                <td class="emp-name-cell">
                                  <div class="emp-name-inner">
                                    <span class="emp-bar" style="background:${initPalette.dot};"></span>
                                    <span class="emp-name-text">${escapeHtml(entry.name)}</span>
                                  </div>
                                </td>
                                <td class="emp-unit-cell">${displayLocation !== '—' ? `<span class="emp-unit-pill">${escapeHtml(displayLocation)}</span>` : '—'}</td>
                                <td class="emp-total-cell">
                                  <div class="tot-hrs">${totalHours}${isAr ? 'س' : 'h'}</div>
                                  <div class="tot-sub">${workDays}${isAr ? 'ع' : 'd'}/${offCount}${isAr ? 'أ' : 'o'}${leaveCount > 0 ? `/${leaveCount}${isAr ? 'إج' : 'L'}` : ''}${friCount > 0 ? `/${friCount}${isAr ? 'ج' : 'F'}` : ''}${shortCount > 0 && !isFull && friCount === 0 && leaveCount === 0 ? ` (${shortCount}×8)` : ''}</div>
                                </td>
                                ${dayCellsHtml}
                              </tr>
                            `;
                        })
                        .join('');

                    return stripeHtml + rowsHtml;
                })
                .join('');

            const generalRowsHtml =
                activeGeneralRows.length > 0
                    ? `
                      <tr class="group-divider-row">
                        <td colspan="${totalCols}" style="background:#ccfbf1;color:#115e59;border-color:#5eead4;">
                          <span class="grp-dot" style="background:#0d9488;"></span>
                          <strong>${isAr ? 'موظفو الجدول العام (لإظهار تغطية اليوم كاملة)' : 'General Duty Staff (Combined Daily View)'}</strong>
                          <span class="grp-count">— ${activeGeneralRows.length} ${isAr ? 'موظف' : 'staff'}</span>
                        </td>
                      </tr>
                    ` +
                      activeGeneralRows
                          .map((gr, idx) => {
                              let totalHours = 0;
                              let workDays = 0;
                              let leaveCount = 0;
                              let friCount = 0;
                              allDates.forEach(d => {
                                  const grLeave = findUnavailabilityForDate(printUnavailabilities, { userId: gr.userId, name: gr.name }, d);
                                  if (getSaudiWorkdaySlot(d) === -1) {
                                      if (grLeave) return;
                                      if (hasFridaySource) {
                                          const fm = findMatchingFridayShifts({ userId: gr.userId, name: gr.name }, fridayShiftsByDate.get(d) || []);
                                          if (fm.length > 0) {
                                              friCount++;
                                              fm.forEach(sh => { totalHours += calcShiftHours(sh.startTime, sh.endTime); });
                                          }
                                      }
                                      return;
                                  }
                                  if (grLeave) {
                                      leaveCount++;
                                      return;
                                  }
                                  workDays++;
                                  totalHours += gr.dailyHours || 0;
                              });
                              totalHours = Math.round(totalHours * 10) / 10;

                              const gCells = pageDates
                                  .map(dStr => {
                                      const dow = new Date(`${dStr}T12:00:00`).getDay();
                                      const isFri = dow === 5;
                                      const weekSepClass = dow === 6 ? ' week-sep' : '';
                                      const grLeave = findUnavailabilityForDate(printUnavailabilities, { userId: gr.userId, name: gr.name }, dStr);
                                      if (grLeave) {
                                          return `<td class="leave-cell${weekSepClass}"><span class="leave-pill">${escapeHtml(formatBilingualLeaveLabel(grLeave.label))}</span></td>`;
                                      }
                                      if (isFri) {
                                          if (hasFridaySource) {
                                              const fm = findMatchingFridayShifts({ userId: gr.userId, name: gr.name }, fridayShiftsByDate.get(dStr) || []);
                                              if (fm.length > 0) {
                                                  const tLines = fm
                                                      .map(sh => `<div class="shift-time fri-time mono-ltr">${escapeHtml(formatShiftTimeHuman(sh.startTime, sh.endTime, isAr))}</div>`)
                                                      .join('');
                                                  return `<td class="fri-work-cell${weekSepClass}">${tLines}<div class="fri-badge">${isAr ? 'ج' : 'F'}</div></td>`;
                                              }
                                          }
                                          return `<td class="fri-cell${weekSepClass}">${isAr ? 'ج' : 'F'}</td>`;
                                      }
                                      const timeHtml = gr.shifts
                                          .map(sh => `<div class="shift-time mono-ltr">${escapeHtml(formatShiftTimeHuman(sh.startTime, sh.endTime, isAr))}</div>`)
                                          .join('');
                                      return `
                                        <td class="shift-cell gen-cell${weekSepClass}">
                                          ${timeHtml}
                                          ${showLocationInCell && gr.location ? `<div class="shift-meta-row"><span class="cell-loc gen-loc">${escapeHtml(gr.location)}</span></div>` : ''}
                                        </td>
                                      `;
                                  })
                                  .join('');

                              return `
                                <tr class="emp-row gen-row ${idx % 2 === 1 ? 'alt-row' : ''}">
                                  <td class="emp-name-cell">
                                    <div class="emp-name-inner">
                                      <span class="emp-bar" style="background:#0d9488;"></span>
                                      <span class="emp-name-text">${escapeHtml(gr.name)}</span>
                                      <span class="gen-tag">${isAr ? 'عام' : 'GEN'}</span>
                                    </div>
                                  </td>
                                  <td class="emp-unit-cell gen-unit">${gr.location ? `<span class="emp-unit-pill gen-unit-pill">${escapeHtml(gr.location)}</span>` : '—'}</td>
                                  <td class="emp-total-cell gen-total-cell">
                                    <div class="tot-hrs" style="color:#0f766e;">${totalHours}${isAr ? 'س' : 'h'}</div>
                                    <div class="tot-sub">${workDays}${isAr ? 'ع' : 'd'}${leaveCount > 0 ? `/${leaveCount}${isAr ? 'إج' : 'L'}` : ''}${friCount > 0 ? `/${friCount}${isAr ? 'ج' : 'F'}` : ''}</div>
                                  </td>
                                  ${gCells}
                                </tr>
                              `;
                          })
                          .join('')
                    : '';

            const combinedBodyRowsHtml = bodyRowsHtml + generalRowsHtml;

            const headerDaysHtml = pageDates
                .map(dStr => {
                    const dt = new Date(`${dStr}T12:00:00`);
                    const dow = dt.getDay();
                    const isFri = dow === 5;
                    const isWeekStart = dow === 6;
                    return `
                      <th class="${isFri ? 'fri-th' : ''} ${isWeekStart ? 'week-sep' : ''}" style="width:${dayColPct}%;">
                        <div class="th-dow">${escapeHtml(dayNames[dow])}</div>
                        <div class="th-num mono-ltr">${escapeHtml(dStr.slice(8, 10))}</div>
                        ${!isFull ? `<div class="th-mon mono-ltr">/${escapeHtml(dStr.slice(5, 7))}</div>` : ''}
                      </th>
                    `;
                })
                .join('');

            const footerRowHtml = showDailyTotals
                ? `
                  <tfoot>
                    <tr class="coverage-foot">
                      <td colspan="2" class="foot-label">${isAr ? (activeGeneralRows.length > 0 ? 'إجمالي التغطية اليومية (ممتد + عام / أوف)' : 'إجمالي التغطية اليومية (حضور / أوف)') : (activeGeneralRows.length > 0 ? 'Daily Coverage (Ext + Gen / OFF)' : 'Daily Coverage (On / OFF)')}</td>
                      <td class="foot-meta">${entries.length + activeGeneralRows.length} ${isAr ? 'موظف' : 'staff'}</td>
                      ${pageDates
                          .map(dStr => {
                              const isFri = getSaudiWorkdaySlot(dStr) === -1;
                              const isWeekStart = new Date(`${dStr}T12:00:00`).getDay() === 6;
                              if (isFri) {
                                  const stFri = dailyStats[dStr];
                                  if (hasFridaySource && stFri && (stFri.friWorking > 0 || stFri.friTotal > 0)) {
                                      return `
                                        <td class="fri-foot-active ${isWeekStart ? 'week-sep' : ''}">
                                          <div class="f-fri">${stFri.friWorking}</div>
                                          ${stFri.friTotal > stFri.friWorking ? `<div class="f-fri-sub">/${stFri.friTotal}</div>` : `<div class="f-fri-sub">${isAr ? 'ج' : 'F'}</div>`}
                                        </td>
                                      `;
                                  }
                                  return `<td class="fri-foot ${isWeekStart ? 'week-sep' : ''}">—</td>`;
                              }
                              const st = dailyStats[dStr] || { working: 0, genWorking: 0, off: 0, leave: 0, friWorking: 0, friTotal: 0 };
                              const totalOn = st.working + st.genWorking;
                              return `
                                <td class="foot-cell ${isWeekStart ? 'week-sep' : ''}">
                                  <div class="f-on">${totalOn}</div>
                                  ${st.genWorking > 0 ? `<div class="f-split">${st.working}+${st.genWorking}</div>` : ''}
                                  <div class="f-off">-${st.off}</div>
                                  ${st.leave > 0 ? `<div class="f-leave">-${st.leave}${isAr ? 'إج' : 'L'}</div>` : ''}
                                </td>
                              `;
                          })
                          .join('')}
                    </tr>
                  </tfoot>
                `
                : '';

            const rangeLabel =
                datePages.length > 1
                    ? `${isAr ? `الجزء ${pageIdx + 1} من ${datePages.length}:` : `Part ${pageIdx + 1}/${datePages.length}:`} ${formatDateCompact(pageDates[0])} → ${formatDateCompact(pageDates[pageDates.length - 1])} (${monthDisplay})`
                    : `${isAr ? 'الفترة:' : 'Period:'} ${effectiveStart} → ${effectiveEnd} · ${allDates.length} ${isAr ? 'يوم' : 'days'}`;

            return `
              <div class="print-page ${isFull ? 'mode-full' : 'mode-split'}">
                ${buildHospitalPrintHeaderHtml({
                    title: scheduleTitle,
                    subtitle: hasFridaySource
                        ? isAr
                            ? `جدول الورديات الممتدة (4 أيام × 10 ساعات + يوم × 8 ساعات + أوف دوّار) — شامل نوباتجيات الجمعة`
                            : `Extended Shifts Roster (4×10h + 1×8h + Rotating OFF) — Including Friday Shifts`
                        : isAr
                        ? `جدول الورديات الممتدة (4 أيام × 10 ساعات + يوم × 8 ساعات + يوم أوف دوّار) — الجمعة بجدول منفصل`
                        : `Extended Shifts Roster (4×10h + 1×8h + 1 Rotating OFF) — Friday Roster Separate`,
                    dateRangeText: rangeLabel,
                    badgeText: monthDisplay || (isAr ? 'الجدول الشهري' : 'Monthly'),
                    accentColor: '#1e3a8a',
                    isAr,
                    compact: true,
                })}

                <div class="legend-strip">
                  ${groupLegendHtml}
                  <span class="leg-item">
                    <span class="leg-swatch" style="background:#cffafe;border:1.5px solid #0891b2;"></span>
                    <span>${isAr ? 'يوم مخفّض (8 ساعات)' : 'Reduced Day (8h)'}</span>
                  </span>
                  ${
                      hasLong12
                          ? `
                  <span class="leg-item">
                    <span class="leg-swatch" style="background:#ede9fe;border:1.5px solid #7c3aed;"></span>
                    <span>${isAr ? 'وردية طويلة (12 ساعة)' : 'Long Shift (12h)'}</span>
                  </span>`
                          : ''
                  }
                  <span class="leg-item">
                    <span class="leg-swatch" style="background:#ffe4e6;border:1.2px solid #f43f5e;"></span>
                    <span>${isAr ? 'OFF أوف أسبوعي دوّار' : 'OFF Rotating Day Off'}</span>
                  </span>
                  ${
                      hasLeaves
                          ? `
                  <span class="leg-item">
                    <span class="leg-swatch" style="background:#ffedd5;border:1.4px solid #ea580c;"></span>
                    <span>إجازة / غير متاح (Leave / Unavailable)</span>
                  </span>`
                          : ''
                  }
                  ${
                      activeGeneralRows.length > 0
                          ? `
                  <span class="leg-item">
                    <span class="leg-swatch" style="background:#ccfbf1;border:1.4px solid #0d9488;"></span>
                    <span>${isAr ? 'عام (الجدول العام)' : 'General Duty'}</span>
                  </span>`
                          : ''
                  }
                  ${
                      hasFridaySource
                          ? `
                    <span class="leg-item">
                      <span class="leg-swatch" style="background:#fef3c7;border:1.4px solid #d97706;"></span>
                      <span><strong>${isAr ? 'دوام الجمعة (من جدول الجمع)' : 'Friday Duty (From Friday Roster)'}</strong></span>
                    </span>
                    <span class="leg-item">
                      <span class="leg-swatch" style="background:#e2e8f0;border:1px solid #94a3b8;"></span>
                      <span>${isAr ? 'ج = بدون نوباتجية جمعة' : 'F = Off on Friday'}</span>
                    </span>
                  `
                          : `
                    <span class="leg-item">
                      <span class="leg-swatch" style="background:#e2e8f0;border:1px solid #94a3b8;"></span>
                      <span>${isAr ? 'ج = الجمعة (جدول منفصل)' : 'F = Friday (Separate)'}</span>
                    </span>
                  `
                  }
                </div>

                <div class="table-wrap">
                  <table class="roster-table">
                    <thead>
                      <tr>
                        <th class="name-th" style="width:${nameColPct}%;">${isAr ? 'اسم الموظف' : 'Employee Name'}</th>
                        <th class="unit-th" style="width:${unitColPct}%;">${isAr ? 'القسم / الوحدة' : 'Unit'}</th>
                        <th class="tot-th" style="width:${totalColPct}%;">${isAr ? 'الإجمالي' : 'Totals'}</th>
                        ${headerDaysHtml}
                      </tr>
                    </thead>
                    <tbody>
                      ${combinedBodyRowsHtml}
                    </tbody>
                    ${footerRowHtml}
                  </table>
                </div>

                ${
                    config.notes && config.notes.trim()
                        ? `
                          <div class="notes-box">
                            <strong>${isAr ? 'ملاحظات وتعليمات:' : 'Notes:'}</strong>
                            <span>${escapeHtml(config.notes)}</span>
                          </div>
                        `
                        : ''
                }

                ${showSignatures ? buildHospitalFooterHtml(isAr, datePages.length > 1 ? `${isAr ? 'صفحة' : 'Page'} ${pageIdx + 1}/${datePages.length}` : undefined) : ''}
              </div>
            `;
        })
        .join('');

    return `
      <!DOCTYPE html>
      <html lang="${isAr ? 'ar' : 'en'}" dir="${isAr ? 'rtl' : 'ltr'}">
        <head>
          <meta charset="utf-8" />
          <title>${escapeHtml(scheduleTitle)} — ${escapeHtml(monthDisplay)}</title>
          <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet">
          <style>
            @charset "utf-8";
            *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
            @page {
              size: A4 landscape;
              margin: 5mm;
            }
            html, body {
              background: #ffffff;
              color: #0f172a;
              font-family: 'Cairo', 'Segoe UI', Tahoma, Arial, sans-serif;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              width: 100%;
            }
            .mono-ltr {
              direction: ltr;
              unicode-bidi: isolate;
              font-variant-numeric: tabular-nums;
            }
            .print-page {
              width: 100%;
              min-height: 196mm;
              display: flex;
              flex-direction: column;
              justify-content: flex-start;
              gap: 3px;
              page-break-after: always;
              break-after: page;
            }
            .print-page:last-child {
              page-break-after: auto;
              break-after: auto;
            }
            /* Header */
            .hosp-header .accent-bar { height: 3px; border-radius: 2px; margin-bottom: 4px; }
            .hosp-header .header-row {
              display: flex;
              align-items: center;
              justify-content: space-between;
              gap: 8px;
              border-bottom: 1.5px solid #1e293b;
              padding-bottom: 4px;
            }
            .brand-side { display: flex; align-items: center; gap: 6px; min-width: 190px; }
            .h-logo { width: 34px; height: 34px; object-fit: contain; }
            .h-cbahi { width: 28px; height: 28px; object-fit: contain; }
            .brand-ar { font-size: 9.5pt; font-weight: 900; color: #0f172a; line-height: 1.15; }
            .brand-en { font-size: 6.5pt; font-weight: 700; color: #475569; line-height: 1.15; }
            .title-center { text-align: center; flex: 1; }
            .doc-title { font-size: 13pt; font-weight: 900; line-height: 1.15; }
            .doc-sub { font-size: 7pt; font-weight: 700; color: #475569; margin-top: 1px; }
            .doc-range {
              display: inline-block;
              margin-top: 2px;
              font-size: 6.8pt;
              font-weight: 800;
              background: #f1f5f9;
              border: 0.7px solid #cbd5e1;
              border-radius: 99px;
              padding: 0.5px 8px;
              color: #0f172a;
            }
            .meta-side { text-align: end; min-width: 115px; }
            .meta-badge {
              display: inline-block;
              color: #ffffff;
              font-size: 7.5pt;
              font-weight: 900;
              padding: 2px 8px;
              border-radius: 4px;
            }
            .meta-date { font-size: 6pt; color: #64748b; margin-top: 2px; font-weight: 700; }

            /* Legend */
            .legend-strip {
              display: flex;
              flex-wrap: wrap;
              align-items: center;
              justify-content: center;
              gap: 4px 12px;
              background: #f8fafc;
              border: 0.9px solid #cbd5e1;
              border-radius: 5px;
              padding: 3.5px 8px;
              font-size: 6.6pt;
              color: #1e293b;
            }
            .leg-item { display: inline-flex; align-items: center; gap: 3.5px; white-space: nowrap; }
            .leg-swatch { display: inline-block; width: 10px; height: 10px; border-radius: 2.5px; }

            /* Table */
            .table-wrap { width: 100%; overflow: hidden; border-radius: 5px; border: 1.1px solid #475569; }
            .roster-table {
              width: 100%;
              border-collapse: collapse;
              table-layout: fixed;
            }
            .roster-table th, .roster-table td {
              border: 0.65px solid #94a3b8;
              text-align: center;
              vertical-align: middle;
              padding: 2px 1px;
              overflow: hidden;
            }
            .roster-table thead th {
              background: #0f172a;
              color: #ffffff;
              font-weight: 900;
              padding: 4px 1px;
              line-height: 1.12;
              border-color: #334155;
            }
            .roster-table thead th.fri-th {
              background: #334155;
              color: #fde68a;
            }
            .week-sep {
              border-inline-start: 2px solid #1e293b !important;
            }
            .th-dow { font-size: 5.8pt; font-weight: 800; opacity: 0.94; }
            .th-num { font-size: 7.4pt; font-weight: 900; margin-top: 1px; }
            .th-mon { font-size: 5.2pt; opacity: 0.8; }
            .mode-split .th-dow { font-size: 7.2pt; }
            .mode-split .th-num { font-size: 9pt; }

            .group-divider-row td {
              text-align: start !important;
              padding: 3px 7px !important;
              font-size: 7pt;
              border-width: 1.2px 0.65px;
            }
            .grp-dot {
              display: inline-block;
              width: 7px;
              height: 7px;
              border-radius: 99px;
              margin-inline-end: 5px;
              vertical-align: middle;
            }
            .grp-time { font-size: 6.2pt; opacity: 0.88; margin-inline-start: 4px; font-weight: 700; }
            .grp-loc { font-size: 6.3pt; font-weight: 900; margin-inline-start: 5px; }
            .grp-count { font-size: 6pt; opacity: 0.8; margin-inline-start: 6px; }

            .emp-row td { height: 26px; }
            .mode-split .emp-row td { height: 32px; }
            .alt-row .emp-name-cell, .alt-row .emp-unit-cell {
              background: #f8fafc;
            }
            .emp-name-cell {
              text-align: start !important;
              padding: 2.5px 5px !important;
              font-weight: 900;
              font-size: 6.8pt;
              color: #0f172a;
              white-space: nowrap;
            }
            .mode-split .emp-name-cell { font-size: 8pt; }
            .emp-name-inner {
              display: flex;
              align-items: center;
              gap: 4px;
              min-width: 0;
            }
            .emp-bar {
              display: inline-block;
              width: 2.6px;
              height: 15px;
              border-radius: 2px;
              flex-shrink: 0;
            }
            .emp-name-text {
              overflow: hidden;
              text-overflow: ellipsis;
              white-space: nowrap;
              min-width: 0;
              flex: 1;
            }
            .emp-unit-cell {
              padding: 2px 2.5px !important;
              line-height: 1.15;
            }
            .emp-unit-pill {
              display: inline-block;
              max-width: 100%;
              padding: 1.5px 4.5px;
              border-radius: 3.5px;
              background: #eff6ff;
              border: 0.7px solid #bfdbfe;
              color: #1e3a8a;
              font-size: 5.4pt;
              font-weight: 900;
              line-height: 1.15;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }
            .mode-split .emp-unit-pill { font-size: 6.5pt; padding: 2px 6px; }
            .gen-unit-pill {
              background: #ccfbf1 !important;
              border-color: #5eead4 !important;
              color: #115e59 !important;
            }
            .emp-total-cell {
              background: #f1f5f9 !important;
              line-height: 1.15;
              padding: 2px 1.5px !important;
            }
            .gen-total-cell { background: #f0fdfa !important; }
            .tot-hrs { font-size: 6.6pt; font-weight: 900; color: #1e3a8a; }
            .tot-sub { font-size: 5.1pt; font-weight: 700; color: #475569; margin-top: 0.5px; }
            .mode-split .tot-hrs { font-size: 7.6pt; }
            .mode-split .tot-sub { font-size: 5.9pt; }

            .fri-cell {
              background: #e2e8f0;
              color: #64748b;
              font-size: 5.8pt;
              font-weight: 900;
            }
            .fri-work-cell {
              background: #fef3c7 !important;
              color: #78350f !important;
              border-color: #d97706 !important;
              box-shadow: inset 0 0 0 1px rgba(217, 119, 6, 0.65);
              padding: 1.5px 0.6px !important;
              line-height: 1.08;
            }
            .fri-time {
              font-size: 4.9pt;
              color: #78350f;
              font-weight: 900;
              line-height: 1.05;
            }
            .mode-split .fri-time { font-size: 6.6pt; }
            .fri-badge {
              display: inline-block;
              font-size: 4.4pt;
              font-weight: 900;
              line-height: 1.1;
              margin-top: 1px;
              padding: 0.5px 2.5px;
              border-radius: 2px;
              background: #d97706;
              color: #ffffff;
            }
            .mode-split .fri-badge { font-size: 5.2pt; }
            .empty-cell { color: #cbd5e1; font-size: 6pt; }
            .off-cell {
              background: #fff1f2 !important;
              padding: 1.5px 0.8px !important;
            }
            .off-pill {
              display: inline-block;
              padding: 1.5px 3.5px;
              border-radius: 3px;
              background: #ffe4e6;
              border: 0.7px solid #fda4af;
              color: #9f1239;
              font-weight: 900;
              font-size: 5.2pt;
              letter-spacing: 0.1px;
              line-height: 1.1;
            }
            .mode-split .off-pill { font-size: 6.6pt; padding: 2px 6px; }
            .leave-cell {
              background: #ffedd5 !important;
              padding: 1.5px 0.6px !important;
            }
            .leave-pill {
              display: inline-block;
              max-width: 96%;
              padding: 1px 2px;
              border-radius: 3px;
              background: rgba(255, 255, 255, 0.92);
              border: 0.8px solid #fb923c;
              color: #9a3412;
              font-weight: 900;
              font-size: 4.1pt;
              line-height: 1.08;
              white-space: normal;
              word-break: break-word;
            }
            .mode-split .leave-pill { font-size: 5.4pt; padding: 1.8px 3.5px; }
            .f-leave { font-size: 4.4pt; color: #c2410c; font-weight: 900; line-height: 1.05; margin-top: 0.5px; }

            .shift-cell {
              padding: 1.5px 0.6px !important;
              line-height: 1.08;
            }
            .shift-cell.short-day {
              box-shadow: inset 0 0 0 1.15px rgba(8, 145, 178, 0.78);
            }
            .shift-cell.long12-day {
              box-shadow: inset 0 0 0 1.15px rgba(109, 40, 217, 0.7);
            }
            .shift-time {
              font-size: 5.3pt;
              font-weight: 900;
              letter-spacing: -0.2px;
              white-space: nowrap;
            }
            .mode-split .shift-time { font-size: 7.2pt; letter-spacing: -0.05px; }
            .shift-meta-row {
              display: flex;
              flex-wrap: wrap;
              align-items: center;
              justify-content: center;
              gap: 1.5px;
              margin-top: 1px;
            }
            .long12-badge {
              display: inline-block;
              font-size: 4.1pt;
              font-weight: 900;
              background: #6d28d9;
              color: #ffffff;
              padding: 0.4px 2.2px;
              border-radius: 2px;
              line-height: 1.15;
            }
            .short-badge {
              display: inline-block;
              font-size: 4.2pt;
              font-weight: 900;
              line-height: 1.15;
              padding: 0.4px 2.2px;
              border-radius: 2px;
              background: #0e7490;
              color: #ffffff;
            }
            .mode-split .short-badge, .mode-split .long12-badge { font-size: 5.2pt; padding: 0.5px 3px; }
            .cell-loc {
              display: inline-block;
              max-width: 96%;
              font-size: 4.6pt;
              font-weight: 900;
              line-height: 1.1;
              padding: 0.4px 2.2px;
              border-radius: 2px;
              background: rgba(255, 255, 255, 0.88);
              border: 0.5px solid rgba(15, 23, 42, 0.16);
              color: #0f172a;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }
            .mode-split .cell-loc { font-size: 5.4pt; padding: 0.5px 3px; }
            .gen-cell {
              background: #f0fdfa !important;
              color: #134e4a !important;
              border-color: #99f6e4 !important;
            }
            .gen-unit { color: #0f766e !important; }
            .gen-loc {
              color: #0f766e !important;
              border-color: rgba(13, 148, 136, 0.35) !important;
            }
            .gen-tag {
              display: inline-block;
              font-size: 4.4pt;
              font-weight: 900;
              background: #0d9488;
              color: #ffffff;
              padding: 0.5px 3px;
              border-radius: 2.5px;
              flex-shrink: 0;
              line-height: 1.15;
            }
            .f-split { font-size: 4.3pt; font-weight: 800; color: #0f766e; line-height: 1.05; margin-top: 0.5px; }

            /* Footer Row */
            .coverage-foot td {
              background: #f1f5f9;
              border-top: 1.8px solid #1e293b !important;
              font-weight: 900;
              padding: 3px 1px;
              line-height: 1.1;
            }
            .foot-label { text-align: start !important; padding-inline-start: 6px !important; font-size: 6.4pt; color: #0f172a; }
            .foot-meta { font-size: 5.8pt; color: #334155; }
            .fri-foot { background: #cbd5e1 !important; color: #475569; font-size: 5.8pt; }
            .fri-foot-active { background: #fef3c7 !important; color: #92400e !important; border-top: 1.8px solid #d97706 !important; }
            .f-fri { font-size: 6.4pt; color: #b45309; font-weight: 900; }
            .f-fri-sub { font-size: 4.7pt; color: #92400e; font-weight: 800; }
            .f-on { font-size: 6.5pt; color: #047857; font-weight: 900; }
            .f-off { font-size: 4.9pt; color: #be123c; font-weight: 800; }
            .mode-split .f-on, .mode-split .f-fri { font-size: 7.6pt; }
            .mode-split .f-off, .mode-split .f-fri-sub { font-size: 5.9pt; }

            .notes-box {
              background: #fffbeb;
              border: 0.9px solid #f59e0b;
              border-radius: 5px;
              padding: 4px 10px;
              font-size: 6.6pt;
              color: #78350f;
              line-height: 1.35;
              margin-top: 3px;
            }

            .hosp-footer {
              margin-top: auto;
              padding-top: 8px;
              border-top: 0.9px solid #cbd5e1;
              display: flex;
              align-items: flex-end;
              justify-content: space-between;
              gap: 18px;
            }
            .sig-box { width: 160px; text-align: center; }
            .sig-line { height: 20px; border-bottom: 1.1px solid #1e293b; margin-bottom: 2.5px; }
            .sig-label { font-size: 6.8pt; font-weight: 900; color: #0f172a; }
            .footer-center { text-align: center; flex: 1; display: flex; flex-direction: column; align-items: center; gap: 2.5px; }
            .page-chip { font-size: 6.2pt; font-weight: 900; background: #e2e8f0; color: #0f172a; padding: 1.5px 8px; border-radius: 99px; }
            .footer-note { font-size: 6pt; font-weight: 700; color: #64748b; }
          </style>
        </head>
        <body>
          ${pagesHtml}
        </body>
      </html>
    `;
}

export function printExtendedRotationSchedule(
    config: ExtendedScheduleConfig,
    options: ExtendedPrintOptions
): void {
    const html = buildExtendedSchedulePrintHtml(config, options);
    triggerHiddenIframePrint(html);
}

/* ============================================================================
 * COVERAGE & DEFICIT ANALYTICS PRINT GENERATOR (Day / Week / Full Month)
 * ============================================================================ */

export interface CoveragePrintOptions {
    scope: 'day' | 'week' | 'month';
    isAr: boolean;
    publishMonth: string;
    startDate: string;
    endDate: string;
    categoryFilter: CategoryFilterKey;
    sourceFilter: 'all' | 'general_only' | 'extended_only' | 'ramadan_only';
    selectedDay?: DailyCoverageReport | null;
    selectedWeek?: { label: string; days: DailyCoverageReport[] } | null;
    allReports: DailyCoverageReport[];
    monthTableFilter: 'all' | 'shortage' | 'ramadan' | 'exception' | 'holiday' | 'friday';
    includeMonthHeatmap: boolean;
    periodLabel?: string;
    categorySnapshots?: {
        key: StaffCategoryKey;
        name: string;
        color: string;
        readinessPct: number;
        shortageHours: number;
        avgActive: number;
        minHr: number;
        peakHr: number;
    }[];
}

function buildDayHourlySvgChart(report: DailyCoverageReport, accentColor: string, isAr: boolean): string {
    const width = 940;
    const height = 185;
    const padL = 34;
    const padR = 16;
    const padT = 18;
    const padB = 26;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const maxVal = Math.max(
        4,
        ...report.hourly.map(p => Math.max(p.totalCount, p.target))
    );
    const barW = plotW / 24 - 5;

    const yOf = (v: number) => padT + plotH - (v / maxVal) * plotH;

    const gridLines = [0, 0.25, 0.5, 0.75, 1]
        .map(f => {
            const val = Math.round(maxVal * f);
            const y = yOf(val);
            return `
              <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="3,3" stroke-width="1"/>
              <text x="${padL - 6}" y="${y + 3}" text-anchor="end" font-size="9" fill="#64748b" font-weight="700">${val}</text>
            `;
        })
        .join('');

    const bars = report.hourly
        .map((pt, i) => {
            const x = padL + i * (plotW / 24) + 2.5;
            const y = yOf(pt.totalCount);
            const h = Math.max(1, padT + plotH - y);
            const fill =
                pt.deficit > 0
                    ? '#e11d48'
                    : pt.status === 'tight'
                    ? '#f59e0b'
                    : pt.status === 'peak'
                    ? '#4f46e5'
                    : accentColor;
            return `
              <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${fill}" opacity="0.9"/>
              <text x="${(x + barW / 2).toFixed(1)}" y="${Math.max(11, y - 3).toFixed(1)}" text-anchor="middle" font-size="8.5" font-weight="800" fill="${pt.deficit > 0 ? '#be123c' : '#0f172a'}">${pt.totalCount}</text>
              <text x="${(x + barW / 2).toFixed(1)}" y="${height - 8}" text-anchor="middle" font-size="8.5" font-weight="700" fill="#475569">${String(pt.hour).padStart(2, '0')}</text>
            `;
        })
        .join('');

    // Target stepped line
    const targetPts = report.hourly
        .map((pt, i) => {
            const x1 = padL + i * (plotW / 24);
            const x2 = x1 + plotW / 24;
            const y = yOf(pt.target);
            return `${i === 0 ? `M ${x1.toFixed(1)} ${y.toFixed(1)}` : `L ${x1.toFixed(1)} ${y.toFixed(1)}`} L ${x2.toFixed(1)} ${y.toFixed(1)}`;
        })
        .join(' ');

    return `
      <svg viewBox="0 0 ${width} ${height}" width="100%" style="max-height:175px;display:block;" dir="ltr">
        ${gridLines}
        ${bars}
        <path d="${targetPts}" fill="none" stroke="#9f1239" stroke-width="2" stroke-dasharray="6,3"/>
        <text x="${width - padR}" y="11" text-anchor="end" font-size="8.5" font-weight="800" fill="#9f1239">${isAr ? '— — الحد الأدنى المطلوب' : '- - Min Required Target'}</text>
      </svg>
    `;
}

function buildTrendSvgChart(
    days: DailyCoverageReport[],
    accentColor: string,
    isAr: boolean
): string {
    if (days.length === 0) return '';
    const width = 940;
    const height = 165;
    const padL = 34;
    const padR = 16;
    const padT = 18;
    const padB = 26;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const maxVal = Math.max(4, ...days.map(d => Math.max(d.maxStaffCount, 1)));
    const xOf = (i: number) =>
        days.length === 1 ? padL + plotW / 2 : padL + (i / (days.length - 1)) * plotW;
    const yOf = (v: number) => padT + plotH - (v / maxVal) * plotH;

    const gridLines = [0, 0.25, 0.5, 0.75, 1]
        .map(f => {
            const val = Math.round(maxVal * f);
            const y = yOf(val);
            return `
              <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="3,3" stroke-width="1"/>
              <text x="${padL - 6}" y="${y + 3}" text-anchor="end" font-size="9" fill="#64748b" font-weight="700">${val}</text>
            `;
        })
        .join('');

    const peakLine = days.map((d, i) => `${xOf(i).toFixed(1)},${yOf(d.maxStaffCount).toFixed(1)}`).join(' ');
    const avgLine = days.map((d, i) => `${xOf(i).toFixed(1)},${yOf(d.avgStaffCount).toFixed(1)}`).join(' ');
    const minLine = days.map((d, i) => `${xOf(i).toFixed(1)},${yOf(d.minStaffCount).toFixed(1)}`).join(' ');
    const peakArea = `${padL},${padT + plotH} ${peakLine} ${xOf(days.length - 1).toFixed(1)},${padT + plotH}`;

    const minDots = days
        .map((d, i) => {
            const cx = xOf(i).toFixed(1);
            const cy = yOf(d.minStaffCount).toFixed(1);
            const hasGap = d.shortageHoursCount > 0;
            return `<circle cx="${cx}" cy="${cy}" r="${hasGap ? 4 : 2.3}" fill="${hasGap ? '#dc2626' : '#10b981'}" stroke="#ffffff" stroke-width="1.2"/>`;
        })
        .join('');

    const labels = days
        .map((d, i) => {
            const x = xOf(i).toFixed(1);
            const showEvery = days.length > 20 ? 1 : 1;
            if (i % showEvery !== 0) return '';
            return `<text x="${x}" y="${height - 8}" text-anchor="middle" font-size="7.5" font-weight="700" fill="${d.shortageHoursCount > 0 ? '#be123c' : '#475569'}">${d.date.slice(8)}</text>`;
        })
        .join('');

    return `
      <svg viewBox="0 0 ${width} ${height}" width="100%" style="max-height:155px;display:block;" dir="ltr">
        ${gridLines}
        <polygon points="${peakArea}" fill="${accentColor}" opacity="0.12"/>
        <polyline points="${peakLine}" fill="none" stroke="${accentColor}" stroke-width="1.8"/>
        <polyline points="${avgLine}" fill="none" stroke="#0284c7" stroke-width="1.8" stroke-dasharray="4,2"/>
        <polyline points="${minLine}" fill="none" stroke="#e11d48" stroke-width="2.1"/>
        ${minDots}
        ${labels}
        <g font-size="8.5" font-weight="800">
          <text x="${padL + 10}" y="11" fill="${accentColor}">${isAr ? '— الذروة' : '— Peak'}</text>
          <text x="${padL + 85}" y="11" fill="#0284c7">${isAr ? '- - المتوسط' : '- - Avg/hr'}</text>
          <text x="${padL + 170}" y="11" fill="#e11d48">${isAr ? '— الأدنى (الأحمر = عجز)' : '— Min (Red = Gap)'}</text>
        </g>
      </svg>
    `;
}

function buildHeatmapTableHtml(days: DailyCoverageReport[], isAr: boolean): string {
    const dayNames = isAr ? DAY_NAMES_AR_SHORT : DAY_NAMES_EN_SHORT;
    const hoursTh = Array.from({ length: 24 }, (_, h) => `<th>${String(h).padStart(2, '0')}</th>`).join('');
    const rows = days
        .map(rep => {
            const cells = rep.hourly
                .map(pt => {
                    const cls =
                        pt.deficit > 0
                            ? 'hm-gap'
                            : pt.status === 'tight'
                            ? 'hm-tight'
                            : pt.status === 'peak'
                            ? 'hm-peak'
                            : 'hm-ok';
                    return `<td class="${cls}">${pt.totalCount}</td>`;
                })
                .join('');
            return `
              <tr>
                <td class="hm-date">${escapeHtml(rep.date.slice(5))} · ${escapeHtml(dayNames[rep.dayOfWeek])}</td>
                ${cells}
                <td class="${rep.shortageHoursCount > 0 ? 'hm-tot-gap' : 'hm-tot-ok'}">${rep.shortageHoursCount > 0 ? `${rep.shortageHoursCount}h` : '✓'}</td>
              </tr>
            `;
        })
        .join('');

    return `
      <table class="hm-table">
        <thead>
          <tr>
            <th class="hm-date-th">${isAr ? 'التاريخ' : 'Date'}</th>
            ${hoursTh}
            <th>${isAr ? 'عجز' : 'Gap'}</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
    `;
}

export function buildCoveragePrintHtml(options: CoveragePrintOptions): string {
    const {
        scope,
        isAr,
        publishMonth,
        startDate,
        endDate,
        categoryFilter,
        sourceFilter,
        selectedDay,
        selectedWeek,
        allReports,
        monthTableFilter,
        includeMonthHeatmap,
        periodLabel,
        categorySnapshots = [],
    } = options;

    const catMeta = STAFF_CATEGORIES.find(c => c.key === categoryFilter) || null;
    const accentColor = catMeta?.color || '#334155';
    const catLabel = catMeta ? (isAr ? catMeta.ar : catMeta.en) : isAr ? 'جميع الفئات والتخصصات' : 'All Categories';
    const srcLabel =
        sourceFilter === 'general_only'
            ? isAr
                ? 'الجدول العام فقط'
                : 'General Duty Only'
            : sourceFilter === 'extended_only'
            ? isAr
                ? 'الورديات الممتدة فقط'
                : 'Extended Shifts Only'
            : sourceFilter === 'ramadan_only'
            ? isAr
                ? 'جدول رمضان فقط'
                : 'Ramadan Schedule Only'
            : isAr
            ? 'كل الجداول معاً'
            : 'All Schedules Combined';

    const dayModeLabel = (rep: DailyCoverageReport): string => {
        if (rep.dayMode === 'friday') return isAr ? 'الجمعة' : 'Friday';
        if (rep.dayMode === 'ramadan') return isAr ? 'رمضان' : 'Ramadan';
        if (rep.dayMode === 'ramadan_friday') return isAr ? 'جمعة رمضان' : 'Ramadan Fri';
        if (rep.dayMode === 'holiday') return rep.occasionLabel || (isAr ? 'عطلة' : 'Holiday');
        if (rep.dayMode === 'exception') return rep.occasionLabel || (isAr ? 'استثناء' : 'Exception');
        return isAr ? 'دوام عادي' : 'Regular';
    };

    const fullDayNames = isAr ? DAY_NAMES_AR_FULL : DAY_NAMES_EN_FULL;
    const shortDayNames = isAr ? DAY_NAMES_AR_SHORT : DAY_NAMES_EN_SHORT;
    const monthDisplay = formatMonthDisplay(publishMonth, isAr);

    let pagesHtml = '';

    // ─── SCOPE: DAY ──────────────────────────────────────────────────────────
    if (scope === 'day' && selectedDay) {
        const rep = selectedDay;
        const readinessPct = Math.round((rep.coveredHoursCount / 24) * 100);
        const shortageChips =
            rep.shortageWindows.length === 0
                ? `<div class="ok-banner">${isAr ? 'ممتاز — لا يوجد أي عجز في هذا اليوم مقارنة بالحد الأدنى المطلوب في جميع الـ 24 ساعة.' : 'Excellent — No staffing shortages across all 24 hours.'}</div>`
                : `
                  <div class="alert-grid">
                    ${rep.shortageWindows
                        .map(
                            w => `
                              <div class="alert-card">
                                <div class="alert-time mono-ltr">${escapeHtml(w.label)}</div>
                                <div class="alert-meta">${isAr ? `الموجود: ${w.minCount} / المطلوب: ${w.target} — عجز ${w.maxDeficit}` : `On Duty: ${w.minCount} / Target: ${w.target} — Deficit -${w.maxDeficit}`}</div>
                              </div>
                            `
                        )
                        .join('')}
                  </div>
                `;

        const hourlyRows = rep.hourly
            .map(pt => {
                const statusText =
                    pt.deficit > 0
                        ? isAr
                            ? `عجز (-${pt.deficit})`
                            : `Gap (-${pt.deficit})`
                        : pt.status === 'tight'
                        ? isAr
                            ? 'حد أدنى'
                            : 'Tight'
                        : pt.status === 'peak'
                        ? isAr
                            ? 'ذروة'
                            : 'Peak'
                        : isAr
                        ? 'مغطى'
                        : 'Covered';
                const statusCls =
                    pt.deficit > 0 ? 'st-gap' : pt.status === 'tight' ? 'st-tight' : pt.status === 'peak' ? 'st-peak' : 'st-ok';
                const staffList =
                    pt.staff.length > 0
                        ? pt.staff
                              .map(s => `${s.name}${s.location ? ` (${s.location})` : ''}`)
                              .join('، ')
                        : isAr
                        ? '— لا يوجد مناوب —'
                        : '— None —';
                return `
                  <tr class="${pt.deficit > 0 ? 'row-gap' : ''}">
                    <td class="mono-ltr bold">${String(pt.hour).padStart(2, '0')}:00–${String((pt.hour + 1) % 24).padStart(2, '0')}:00</td>
                    <td class="bold">${pt.totalCount}</td>
                    <td>${pt.target}</td>
                    <td><span class="st-chip ${statusCls}">${escapeHtml(statusText)}</span></td>
                    <td class="names-cell">${escapeHtml(staffList)}</td>
                  </tr>
                `;
            })
            .join('');

        pagesHtml = `
          <div class="print-page">
            ${buildHospitalPrintHeaderHtml({
                title: isAr ? 'تقرير تحليل التغطية والعجز — يومي (24 ساعة)' : 'Daily Coverage & Deficit Report (24h)',
                subtitle: `${catLabel} · ${srcLabel}`,
                dateRangeText: `${rep.date} — ${fullDayNames[rep.dayOfWeek]} (${dayModeLabel(rep)})`,
                badgeText: isAr ? 'تقرير يومي' : 'Daily',
                accentColor,
                isAr,
                compact: true,
            })}

            <div class="kpi-strip">
              <div class="kpi-card">
                <div class="kpi-lbl">${isAr ? 'نسبة تغطية اليوم' : 'Day Coverage'}</div>
                <div class="kpi-val" style="color:${readinessPct >= 90 ? '#047857' : readinessPct >= 70 ? '#b45309' : '#be123c'};">${readinessPct}%</div>
                <div class="kpi-sub">${rep.coveredHoursCount} / 24 ${isAr ? 'ساعة' : 'hrs'}</div>
              </div>
              <div class="kpi-card">
                <div class="kpi-lbl">${isAr ? 'ساعات العجز' : 'Shortage Hours'}</div>
                <div class="kpi-val" style="color:${rep.shortageHoursCount > 0 ? '#be123c' : '#047857'};">${rep.shortageHoursCount}h</div>
                <div class="kpi-sub">${rep.shortageWindows.length} ${isAr ? 'فترات نقص' : 'windows'}</div>
              </div>
              <div class="kpi-card">
                <div class="kpi-lbl">${isAr ? 'أدنى – أعلى / ساعة' : 'Min – Peak / hr'}</div>
                <div class="kpi-val">${rep.minStaffCount} – ${rep.maxStaffCount}</div>
                <div class="kpi-sub">${isAr ? `المتوسط: ${rep.avgStaffCount}/س` : `Avg: ${rep.avgStaffCount}/h`}</div>
              </div>
              <div class="kpi-card">
                <div class="kpi-lbl">${isAr ? 'إجمالي المداومين / الأوف' : 'Active / OFF'}</div>
                <div class="kpi-val">${rep.uniqueActiveCount}</div>
                <div class="kpi-sub">${rep.offStaff.length} ${isAr ? 'موظف في أوف' : 'on OFF'}</div>
              </div>
            </div>

            <div class="panel-box">
              <div class="panel-title">${isAr ? 'منحنى التغطية بالساعة مقارنة بالحد الأدنى المطلوب' : 'Hourly Coverage vs Minimum Target'}</div>
              ${buildDayHourlySvgChart(rep, accentColor, isAr)}
            </div>

            <div class="panel-box">
              <div class="panel-title">${isAr ? 'فترات العجز والنقص خلال اليوم' : 'Shortage Windows'}</div>
              ${shortageChips}
            </div>

            ${
                rep.modalityBreakdown && rep.modalityBreakdown.length > 0
                    ? `
                      <div class="panel-box">
                        <div class="panel-title">${isAr ? 'توزيع الموظفين حسب الأجهزة والوحدات (إجمالي · صباح · مساء · ليل)' : 'Staffing by Modality (Total · Morning · Evening · Night)'}</div>
                        <table class="data-table compact-24">
                          <thead>
                            <tr>
                              <th style="width:18%;">${isAr ? 'الجهاز / الوحدة' : 'Modality'}</th>
                              <th style="width:7%;">${isAr ? 'الإجمالي' : 'Total'}</th>
                              <th style="width:7%;">${isAr ? 'صباح' : 'AM'}</th>
                              <th style="width:7%;">${isAr ? 'مساء' : 'PM'}</th>
                              <th style="width:7%;">${isAr ? 'ليل' : 'Night'}</th>
                              <th>${isAr ? 'أسماء الموظفين' : 'Staff Names'}</th>
                            </tr>
                          </thead>
                          <tbody>
                            ${rep.modalityBreakdown
                                .map(
                                    m => `
                                      <tr>
                                        <td class="bold" style="text-align:start;"><span class="grp-dot" style="background:${m.color};"></span>${escapeHtml(isAr ? m.labelAr : m.labelEn)}</td>
                                        <td class="bold">${m.totalUnique}</td>
                                        <td>${m.morningCount}</td>
                                        <td>${m.eveningCount}</td>
                                        <td>${m.nightCount}</td>
                                        <td class="names-cell">${escapeHtml(m.staffNames.join('، '))}</td>
                                      </tr>
                                    `
                                )
                                .join('')}
                          </tbody>
                        </table>
                      </div>
                    `
                    : ''
            }

            <div class="panel-box">
              <div class="panel-title">${isAr ? 'تفصيل الـ 24 ساعة وأسماء المناوبين' : '24-Hour Staffing Breakdown'}</div>
              <table class="data-table compact-24">
                <thead>
                  <tr>
                    <th style="width:12%;">${isAr ? 'الساعة' : 'Hour'}</th>
                    <th style="width:6%;">${isAr ? 'العدد' : 'On'}</th>
                    <th style="width:6%;">${isAr ? 'المطلوب' : 'Min'}</th>
                    <th style="width:12%;">${isAr ? 'الحالة' : 'Status'}</th>
                    <th>${isAr ? 'الموظفون المتواجدون ومواقعهم' : 'Assigned Staff & Units'}</th>
                  </tr>
                </thead>
                <tbody>${hourlyRows}</tbody>
              </table>
            </div>

            ${
                rep.offStaff.length > 0
                    ? `<div class="notes-box"><strong>${isAr ? 'الموظفون في إجازة أسبوعية (OFF):' : 'Staff on Weekly OFF:'}</strong> ${escapeHtml(rep.offStaff.map(o => o.name).join('، '))}</div>`
                    : ''
            }

            ${buildHospitalFooterHtml(isAr)}
          </div>
        `;
    }

    // ─── SCOPE: WEEK ─────────────────────────────────────────────────────────
    else if (scope === 'week' && selectedWeek) {
        const days = selectedWeek.days;
        const totalHrs = days.length * 24;
        const coveredHrs = days.reduce((s, r) => s + r.coveredHoursCount, 0);
        const shortageHrs = totalHrs - coveredHrs;
        const readinessPct = totalHrs > 0 ? Math.round((coveredHrs / totalHrs) * 100) : 100;
        const avgActive =
            days.length > 0 ? Math.round((days.reduce((s, r) => s + r.uniqueActiveCount, 0) / days.length) * 10) / 10 : 0;
        const peakHr = days.reduce((mx, r) => Math.max(mx, r.maxStaffCount), 0);

        const weekRows = days
            .map(rep => {
                const winText =
                    rep.shortageWindows.length === 0
                        ? `<span class="txt-ok">${isAr ? 'مغطى بالكامل' : 'Fully covered'}</span>`
                        : rep.shortageWindows
                              .map(w => `<span class="txt-gap mono-ltr">${escapeHtml(w.label)} (-${w.maxDeficit})</span>`)
                              .join(' · ');
                return `
                  <tr class="${rep.shortageHoursCount > 0 ? 'row-gap' : ''}">
                    <td class="bold mono-ltr">${escapeHtml(rep.date)}</td>
                    <td class="bold">${escapeHtml(shortDayNames[rep.dayOfWeek])}</td>
                    <td>${escapeHtml(dayModeLabel(rep))}</td>
                    <td class="bold">${rep.uniqueActiveCount}${rep.offStaff.length ? ` / ${rep.offStaff.length} OFF` : ''}</td>
                    <td class="mono-ltr bold">${rep.minStaffCount} – ${rep.maxStaffCount} (${rep.avgStaffCount})</td>
                    <td class="bold ${rep.shortageHoursCount > 0 ? 'txt-gap' : 'txt-ok'}">${rep.shortageHoursCount}h</td>
                    <td class="names-cell">${winText}</td>
                  </tr>
                `;
            })
            .join('');

        pagesHtml = `
          <div class="print-page">
            ${buildHospitalPrintHeaderHtml({
                title: isAr ? 'تقرير تحليل التغطية والعجز — أسبوعي (7×24)' : 'Weekly Coverage & Deficit Report (7×24)',
                subtitle: `${catLabel} · ${srcLabel}`,
                dateRangeText: selectedWeek.label,
                badgeText: isAr ? 'تقرير أسبوعي' : 'Weekly',
                accentColor,
                isAr,
                compact: true,
            })}

            <div class="kpi-strip">
              <div class="kpi-card">
                <div class="kpi-lbl">${isAr ? 'نسبة تغطية الأسبوع' : 'Week Coverage'}</div>
                <div class="kpi-val" style="color:${readinessPct >= 90 ? '#047857' : readinessPct >= 70 ? '#b45309' : '#be123c'};">${readinessPct}%</div>
                <div class="kpi-sub">${coveredHrs} / ${totalHrs} ${isAr ? 'ساعة' : 'hrs'}</div>
              </div>
              <div class="kpi-card">
                <div class="kpi-lbl">${isAr ? 'ساعات العجز' : 'Shortage Hours'}</div>
                <div class="kpi-val" style="color:${shortageHrs > 0 ? '#be123c' : '#047857'};">${shortageHrs}h</div>
                <div class="kpi-sub">${days.filter(d => d.shortageHoursCount > 0).length} ${isAr ? 'أيام بها عجز' : 'gap days'}</div>
              </div>
              <div class="kpi-card">
                <div class="kpi-lbl">${isAr ? 'أعلى ذروة / ساعة' : 'Peak / hr'}</div>
                <div class="kpi-val" style="color:${accentColor};">${peakHr}</div>
                <div class="kpi-sub">${isAr ? 'أكبر تداخل' : 'max concurrent'}</div>
              </div>
              <div class="kpi-card">
                <div class="kpi-lbl">${isAr ? 'متوسط المداومين / يوم' : 'Avg Active / Day'}</div>
                <div class="kpi-val">${avgActive}</div>
                <div class="kpi-sub">${days.length} ${isAr ? 'أيام' : 'days'}</div>
              </div>
            </div>

            <div class="panel-box">
              <div class="panel-title">${isAr ? 'مؤشر التغطية اليومية خلال الأسبوع' : 'Daily Coverage Trend'}</div>
              ${buildTrendSvgChart(days, accentColor, isAr)}
            </div>

            <div class="panel-box">
              <div class="panel-title">${isAr ? 'خريطة التغطية الحرارية الأسبوعية (يوم × 24 ساعة)' : '7×24 Coverage Heatmap'}</div>
              <div class="hm-legend">
                <span><i class="leg-swatch hm-gap"></i> ${isAr ? 'عجز / نقص' : 'Shortage'}</span>
                <span><i class="leg-swatch hm-tight"></i> ${isAr ? 'حد أدنى' : 'Tight'}</span>
                <span><i class="leg-swatch hm-ok"></i> ${isAr ? 'مغطى' : 'Covered'}</span>
                <span><i class="leg-swatch hm-peak"></i> ${isAr ? 'ذروة تداخل' : 'Peak'}</span>
              </div>
              ${buildHeatmapTableHtml(days, isAr)}
            </div>

            <div class="panel-box">
              <div class="panel-title">${isAr ? 'تفاصيل أوقات العجز لكل يوم في الأسبوع' : 'Daily Gap Details'}</div>
              <table class="data-table">
                <thead>
                  <tr>
                    <th style="width:11%;">${isAr ? 'التاريخ' : 'Date'}</th>
                    <th style="width:8%;">${isAr ? 'اليوم' : 'Day'}</th>
                    <th style="width:10%;">${isAr ? 'النوع' : 'Mode'}</th>
                    <th style="width:12%;">${isAr ? 'نشط / أوف' : 'On / OFF'}</th>
                    <th style="width:14%;">${isAr ? 'أدنى–أعلى (متوسط)' : 'Min–Max (Avg)'}</th>
                    <th style="width:7%;">${isAr ? 'عجز' : 'Gap'}</th>
                    <th>${isAr ? 'أوقات النقص بالتحديد' : 'Exact Shortage Windows'}</th>
                  </tr>
                </thead>
                <tbody>${weekRows}</tbody>
              </table>
            </div>

            ${(() => {
                const wkMods = aggregateModalitiesAcrossReports(days);
                if (wkMods.length === 0) return '';
                return `
                  <div class="panel-box">
                    <div class="panel-title">${isAr ? 'توزيع الموظفين حسب الأجهزة خلال الأسبوع' : 'Weekly Staffing by Modality'}</div>
                    <table class="data-table compact-24">
                      <thead>
                        <tr>
                          <th>${isAr ? 'الجهاز / الوحدة' : 'Modality'}</th>
                          <th>${isAr ? 'متوسط / يوم' : 'Avg/Day'}</th>
                          <th>${isAr ? 'أعلى يوم' : 'Peak'}</th>
                          <th>${isAr ? 'صباح' : 'AM'}</th>
                          <th>${isAr ? 'مساء' : 'PM'}</th>
                          <th>${isAr ? 'ليل' : 'Night'}</th>
                          <th>${isAr ? 'أيام مغطاة' : 'Covered'}</th>
                          <th>${isAr ? 'أيام صفرية' : 'Zero Days'}</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${wkMods
                            .map(
                                m => `
                                  <tr>
                                    <td class="bold" style="text-align:start;"><span class="grp-dot" style="background:${m.color};"></span>${escapeHtml(isAr ? m.labelAr : m.labelEn)}</td>
                                    <td class="bold">${m.avgPerDay}</td>
                                    <td>${m.maxPerDay}</td>
                                    <td>${m.avgMorning}</td>
                                    <td>${m.avgEvening}</td>
                                    <td>${m.avgNight}</td>
                                    <td class="txt-ok">${m.coveredDays}/${days.length}</td>
                                    <td class="${m.zeroDays > 0 ? 'txt-gap' : 'txt-ok'}">${m.zeroDays}</td>
                                  </tr>
                                `
                            )
                            .join('')}
                      </tbody>
                    </table>
                  </div>
                `;
            })()}

            ${buildHospitalFooterHtml(isAr)}
          </div>
        `;
    }

    // ─── SCOPE: FULL MONTH (FROM FIRST DAY TO LAST DAY) ──────────────────────
    else {
        const totalHrs = allReports.length * 24;
        const coveredHrs = allReports.reduce((s, r) => s + r.coveredHoursCount, 0);
        const shortageHrs = totalHrs - coveredHrs;
        const readinessPct = totalHrs > 0 ? Math.round((coveredHrs / totalHrs) * 100) : 100;
        const shortageDaysCount = allReports.filter(r => r.shortageHoursCount > 0).length;
        const avgActive =
            allReports.length > 0
                ? Math.round((allReports.reduce((s, r) => s + r.uniqueActiveCount, 0) / allReports.length) * 10) / 10
                : 0;
        const peakHr = allReports.reduce((mx, r) => Math.max(mx, r.maxStaffCount), 0);

        const rowsToShow =
            monthTableFilter === 'shortage'
                ? allReports.filter(r => r.shortageHoursCount > 0)
                : monthTableFilter === 'ramadan'
                ? allReports.filter(r => r.dayMode === 'ramadan' || r.dayMode === 'ramadan_friday')
                : monthTableFilter === 'exception'
                ? allReports.filter(r => r.dayMode === 'exception')
                : monthTableFilter === 'holiday'
                ? allReports.filter(r => r.dayMode === 'holiday')
                : monthTableFilter === 'friday'
                ? allReports.filter(r => r.dayMode === 'friday' || r.dayMode === 'ramadan_friday')
                : allReports;

        const filterSubtitleMap: Record<typeof monthTableFilter, string> = {
            all: isAr ? 'جميع أيام الجدول من البداية للنهاية' : 'All Scheduled Days',
            shortage: isAr ? 'أيام العجز فقط' : 'Shortage Days Only',
            ramadan: isAr ? 'أيام رمضان فقط' : 'Ramadan Days Only',
            exception: isAr ? 'الأيام الاستثنائية فقط' : 'Exception Days Only',
            holiday: isAr ? 'أيام الأعياد والعطلات فقط' : 'Holiday Days Only',
            friday: isAr ? 'أيام الجمعة فقط' : 'Friday Days Only',
        };

        const catTableHtml =
            categorySnapshots.length > 0
                ? `
                  <div class="panel-box">
                    <div class="panel-title">${isAr ? 'ملخص جاهزية التغطية لكل فئة وظيفية' : 'Readiness Summary by Staff Category'}</div>
                    <table class="data-table">
                      <thead>
                        <tr>
                          <th>${isAr ? 'الفئة الوظيفية' : 'Staff Category'}</th>
                          <th>${isAr ? 'نسبة التغطية' : 'Readiness %'}</th>
                          <th>${isAr ? 'ساعات العجز' : 'Shortage Hrs'}</th>
                          <th>${isAr ? 'متوسط المداومين / يوم' : 'Avg Active / Day'}</th>
                          <th>${isAr ? 'أدنى – أعلى / ساعة' : 'Min – Peak / hr'}</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${categorySnapshots
                            .map(
                                s => `
                                  <tr>
                                    <td class="bold" style="text-align:start;"><span class="grp-dot" style="background:${s.color};"></span>${escapeHtml(s.name)}</td>
                                    <td class="bold ${s.shortageHours > 0 ? 'txt-gap' : 'txt-ok'}">${s.readinessPct}%</td>
                                    <td class="bold ${s.shortageHours > 0 ? 'txt-gap' : 'txt-ok'}">${s.shortageHours}h</td>
                                    <td>${s.avgActive}</td>
                                    <td class="mono-ltr">${s.minHr} – ${s.peakHr}</td>
                                  </tr>
                                `
                            )
                            .join('')}
                      </tbody>
                    </table>
                  </div>
                `
                : '';

        const monthRowsHtml =
            rowsToShow.length === 0
                ? `<tr><td colspan="7" class="txt-ok bold" style="padding:10px;">${isAr ? 'ممتاز — لا توجد أي أيام بها عجز في كامل الشهر!' : 'Excellent — Zero shortage days across the entire month!'}</td></tr>`
                : rowsToShow
                      .map(rep => {
                          const winText =
                              rep.shortageWindows.length === 0
                                  ? `<span class="txt-ok">${isAr ? 'مغطى بالكامل' : 'Fully covered'}</span>`
                                  : rep.shortageWindows
                                        .map(w => `<span class="txt-gap mono-ltr">${escapeHtml(w.label)} (-${w.maxDeficit})</span>`)
                                        .join(' · ');
                          return `
                            <tr class="${rep.shortageHoursCount > 0 ? 'row-gap' : ''}">
                              <td class="bold mono-ltr">${escapeHtml(rep.date)}</td>
                              <td class="bold">${escapeHtml(shortDayNames[rep.dayOfWeek])}</td>
                              <td>${escapeHtml(dayModeLabel(rep))}</td>
                              <td class="bold">${rep.uniqueActiveCount}${rep.offStaff.length ? ` / ${rep.offStaff.length}` : ''}</td>
                              <td class="mono-ltr bold">${rep.minStaffCount} – ${rep.maxStaffCount}</td>
                              <td class="bold ${rep.shortageHoursCount > 0 ? 'txt-gap' : 'txt-ok'}">${rep.shortageHoursCount > 0 ? `${rep.shortageHoursCount}h` : '0'}</td>
                              <td class="names-cell">${winText}</td>
                            </tr>
                          `;
                      })
                      .join('');

        // Page 1: Executive Overview + Trend + Category Snapshot + Full Month Heatmap (optional)
        const page1 = `
          <div class="print-page">
            ${buildHospitalPrintHeaderHtml({
                title: periodLabel
                    ? (isAr ? `تقرير تحليل التغطية والعجز — ${periodLabel}` : `Coverage & Deficit Report — ${periodLabel}`)
                    : (isAr ? 'تقرير تحليل التغطية والعجز — الشهر كامل' : 'Full Month Coverage & Deficit Report'),
                subtitle: `${catLabel} · ${srcLabel}`,
                dateRangeText: `${startDate} → ${endDate} (${allReports.length} ${isAr ? 'يوم' : 'days'})`,
                badgeText: periodLabel || monthDisplay || (isAr ? 'الشهر كامل' : 'Full Month'),
                accentColor,
                isAr,
                compact: true,
            })}

            <div class="kpi-strip">
              <div class="kpi-card">
                <div class="kpi-lbl">${isAr ? 'نسبة تغطية الشهر' : 'Monthly Coverage'}</div>
                <div class="kpi-val" style="color:${readinessPct >= 90 ? '#047857' : readinessPct >= 70 ? '#b45309' : '#be123c'};">${readinessPct}%</div>
                <div class="kpi-sub">${coveredHrs} / ${totalHrs} ${isAr ? 'ساعة' : 'hrs'}</div>
              </div>
              <div class="kpi-card">
                <div class="kpi-lbl">${isAr ? 'ساعات وأيام العجز' : 'Shortage Hours & Days'}</div>
                <div class="kpi-val" style="color:${shortageHrs > 0 ? '#be123c' : '#047857'};">${shortageHrs}h</div>
                <div class="kpi-sub">${shortageDaysCount} ${isAr ? `يوم من ${allReports.length}` : `of ${allReports.length} days`}</div>
              </div>
              <div class="kpi-card">
                <div class="kpi-lbl">${isAr ? 'أعلى ذروة / ساعة' : 'Peak / hr'}</div>
                <div class="kpi-val" style="color:${accentColor};">${peakHr}</div>
                <div class="kpi-sub">${isAr ? 'أعلى تداخل في الشهر' : 'monthly peak'}</div>
              </div>
              <div class="kpi-card">
                <div class="kpi-lbl">${isAr ? 'متوسط المداومين / يوم' : 'Avg Active / Day'}</div>
                <div class="kpi-val">${avgActive}</div>
                <div class="kpi-sub">${allReports.length} ${isAr ? 'يوم مجدول' : 'scheduled days'}</div>
              </div>
            </div>

            <div class="panel-box">
              <div class="panel-title">${isAr ? 'مؤشر التغطية اليومية على مدار الشهر (الذروة / المتوسط / الأدنى)' : 'Monthly Coverage Trend (Peak / Avg / Min)'}</div>
              ${buildTrendSvgChart(allReports, accentColor, isAr)}
            </div>

            ${catTableHtml}

            ${(() => {
                const moMods = aggregateModalitiesAcrossReports(allReports);
                if (moMods.length === 0) return '';
                return `
                  <div class="panel-box">
                    <div class="panel-title">${isAr ? 'ملخص توزيع القوى العاملة حسب الأجهزة والوحدات (أشعة عادية، مقطعية، رنين، ...)' : 'Monthly Workforce Summary by Modality'}</div>
                    <table class="data-table compact-24">
                      <thead>
                        <tr>
                          <th>${isAr ? 'الجهاز / الوحدة' : 'Modality'}</th>
                          <th>${isAr ? 'إجمالي (شخص-يوم)' : 'Staff-Days'}</th>
                          <th>${isAr ? 'متوسط / يوم' : 'Avg/Day'}</th>
                          <th>${isAr ? 'أعلى يوم' : 'Peak'}</th>
                          <th>${isAr ? 'صباح' : 'AM'}</th>
                          <th>${isAr ? 'مساء' : 'PM'}</th>
                          <th>${isAr ? 'ليل' : 'Night'}</th>
                          <th>${isAr ? 'أيام مغطاة' : 'Covered'}</th>
                          <th>${isAr ? 'أيام صفرية' : 'Zero'}</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${moMods
                            .map(
                                m => `
                                  <tr>
                                    <td class="bold" style="text-align:start;"><span class="grp-dot" style="background:${m.color};"></span>${escapeHtml(isAr ? m.labelAr : m.labelEn)}</td>
                                    <td>${m.totalStaffDays}</td>
                                    <td class="bold">${m.avgPerDay}</td>
                                    <td>${m.maxPerDay}</td>
                                    <td>${m.avgMorning}</td>
                                    <td>${m.avgEvening}</td>
                                    <td>${m.avgNight}</td>
                                    <td class="txt-ok">${m.coveredDays}/${allReports.length}</td>
                                    <td class="${m.zeroDays > 0 ? 'txt-gap' : 'txt-ok'}">${m.zeroDays}</td>
                                  </tr>
                                `
                            )
                            .join('')}
                      </tbody>
                    </table>
                  </div>
                `;
            })()}

            ${
                includeMonthHeatmap
                    ? `
                      <div class="panel-box">
                        <div class="panel-title">${isAr ? 'خريطة الشهر الحرارية الشاملة (من أول يوم لآخر يوم × 24 ساعة)' : 'Full Month 24h Heatmap'}</div>
                        <div class="hm-legend">
                          <span><i class="leg-swatch hm-gap"></i> ${isAr ? 'عجز / نقص' : 'Shortage'}</span>
                          <span><i class="leg-swatch hm-tight"></i> ${isAr ? 'حد أدنى' : 'Tight'}</span>
                          <span><i class="leg-swatch hm-ok"></i> ${isAr ? 'مغطى' : 'Covered'}</span>
                          <span><i class="leg-swatch hm-peak"></i> ${isAr ? 'ذروة تداخل' : 'Peak'}</span>
                        </div>
                        ${buildHeatmapTableHtml(allReports, isAr)}
                      </div>
                    `
                    : ''
            }

            ${buildHospitalFooterHtml(isAr, isAr ? 'صفحة 1 من 2 — الملخص والخريطة الحرارية' : 'Page 1/2 — Summary & Heatmap')}
          </div>
        `;

        // Page 2: Complete Day-by-Day Table from First Day to Last Day
        const page2 = `
          <div class="print-page">
            ${buildHospitalPrintHeaderHtml({
                title: periodLabel
                    ? (isAr ? `تفصيل التغطية وأوقات العجز اليومية — ${periodLabel}` : `Day-by-Day Coverage & Gap Report — ${periodLabel}`)
                    : (isAr ? 'تفصيل التغطية وأوقات العجز اليومية — الشهر كامل' : 'Day-by-Day Coverage & Gap Report — Full Month'),
                subtitle: `${catLabel} · ${filterSubtitleMap[monthTableFilter]}`,
                dateRangeText: `${startDate} → ${endDate}`,
                badgeText: `${rowsToShow.length} ${isAr ? 'يوم' : 'days'}`,
                accentColor,
                isAr,
                compact: true,
            })}

            <div class="panel-box">
              <table class="data-table month-detail-table">
                <thead>
                  <tr>
                    <th style="width:11%;">${isAr ? 'التاريخ' : 'Date'}</th>
                    <th style="width:7%;">${isAr ? 'اليوم' : 'Day'}</th>
                    <th style="width:9%;">${isAr ? 'النوع' : 'Mode'}</th>
                    <th style="width:10%;">${isAr ? 'نشط / أوف' : 'On / OFF'}</th>
                    <th style="width:10%;">${isAr ? 'أدنى–أعلى' : 'Min–Max'}</th>
                    <th style="width:7%;">${isAr ? 'ساعات عجز' : 'Gap Hrs'}</th>
                    <th>${isAr ? 'أوقات العجز بالتحديد (إن وجدت)' : 'Exact Shortage Windows'}</th>
                  </tr>
                </thead>
                <tbody>${monthRowsHtml}</tbody>
              </table>
            </div>

            ${buildHospitalFooterHtml(isAr, isAr ? 'صفحة 2 من 2 — الجدول اليومي التفصيلي' : 'Page 2/2 — Daily Breakdown')}
          </div>
        `;

        pagesHtml = page1 + page2;
    }

    return `
      <!DOCTYPE html>
      <html lang="${isAr ? 'ar' : 'en'}" dir="${isAr ? 'rtl' : 'ltr'}">
        <head>
          <meta charset="utf-8" />
          <title>${isAr ? 'تقرير التغطية والعجز' : 'Coverage & Deficit Report'}</title>
          <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet">
          <style>
            @charset "utf-8";
            *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
            @page {
              size: A4 landscape;
              margin: 5mm;
            }
            html, body {
              background: #ffffff;
              color: #0f172a;
              font-family: 'Cairo', 'Segoe UI', Tahoma, Arial, sans-serif;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              width: 100%;
            }
            .mono-ltr { direction: ltr; unicode-bidi: isolate; font-variant-numeric: tabular-nums; }
            .bold { font-weight: 900; }
            .print-page {
              width: 100%;
              min-height: 196mm;
              display: flex;
              flex-direction: column;
              gap: 5px;
              page-break-after: always;
              break-after: page;
            }
            .print-page:last-child { page-break-after: auto; break-after: auto; }

            /* Header */
            .hosp-header .accent-bar { height: 3px; border-radius: 2px; margin-bottom: 4px; }
            .hosp-header .header-row {
              display: flex;
              align-items: center;
              justify-content: space-between;
              gap: 8px;
              border-bottom: 1.5px solid #1e293b;
              padding-bottom: 4px;
            }
            .brand-side { display: flex; align-items: center; gap: 6px; min-width: 190px; }
            .h-logo { width: 32px; height: 32px; object-fit: contain; }
            .h-cbahi { width: 26px; height: 26px; object-fit: contain; }
            .brand-ar { font-size: 9pt; font-weight: 900; color: #0f172a; line-height: 1.15; }
            .brand-en { font-size: 6pt; font-weight: 700; color: #475569; }
            .title-center { text-align: center; flex: 1; }
            .doc-title { font-size: 12pt; font-weight: 900; line-height: 1.15; }
            .doc-sub { font-size: 7pt; font-weight: 700; color: #475569; }
            .doc-range {
              display: inline-block;
              margin-top: 2px;
              font-size: 6.8pt;
              font-weight: 800;
              background: #f1f5f9;
              border: 0.7px solid #cbd5e1;
              border-radius: 99px;
              padding: 0.5px 8px;
            }
            .meta-side { text-align: end; min-width: 110px; }
            .meta-badge { display: inline-block; color: #fff; font-size: 7.2pt; font-weight: 900; padding: 2px 8px; border-radius: 4px; }
            .meta-date { font-size: 5.8pt; color: #64748b; margin-top: 2px; font-weight: 700; }

            /* KPI Strip */
            .kpi-strip {
              display: grid;
              grid-template-columns: repeat(4, 1fr);
              gap: 6px;
            }
            .kpi-card {
              border: 0.9px solid #cbd5e1;
              border-radius: 5px;
              background: #f8fafc;
              padding: 4px 8px;
              text-align: center;
            }
            .kpi-lbl { font-size: 6.2pt; font-weight: 800; color: #64748b; }
            .kpi-val { font-size: 13pt; font-weight: 900; line-height: 1.15; }
            .kpi-sub { font-size: 5.8pt; font-weight: 700; color: #475569; }

            /* Panel */
            .panel-box {
              border: 0.8px solid #cbd5e1;
              border-radius: 5px;
              padding: 4px 6px;
              background: #ffffff;
            }
            .panel-title {
              font-size: 7.4pt;
              font-weight: 900;
              color: #0f172a;
              border-bottom: 0.7px solid #e2e8f0;
              padding-bottom: 2px;
              margin-bottom: 3px;
            }

            /* Alert cards */
            .ok-banner {
              background: #ecfdf5;
              border: 0.8px solid #6ee7b7;
              color: #065f46;
              padding: 4px 8px;
              border-radius: 4px;
              font-size: 6.8pt;
              font-weight: 800;
              text-align: center;
            }
            .alert-grid {
              display: flex;
              flex-wrap: wrap;
              gap: 5px;
            }
            .alert-card {
              background: #fff1f2;
              border: 0.9px solid #fda4af;
              border-radius: 4px;
              padding: 3px 8px;
              color: #881337;
            }
            .alert-time { font-size: 7.2pt; font-weight: 900; }
            .alert-meta { font-size: 6pt; font-weight: 700; }

            /* Tables */
            .data-table {
              width: 100%;
              border-collapse: collapse;
              font-size: 6.3pt;
            }
            .data-table th, .data-table td {
              border: 0.6px solid #cbd5e1;
              padding: 2px 4px;
              text-align: center;
              vertical-align: middle;
            }
            .data-table thead th {
              background: #0f172a;
              color: #ffffff;
              font-weight: 900;
              font-size: 6.2pt;
            }
            .compact-24 th, .compact-24 td { padding: 1.4px 3px; font-size: 5.5pt; }
            .month-detail-table th, .month-detail-table td { padding: 1.8px 4px; font-size: 5.9pt; }
            .row-gap td { background: #fff1f2 !important; }
            .names-cell { text-align: start !important; font-size: 5.4pt; line-height: 1.2; }
            .month-detail-table .names-cell { font-size: 5.7pt; }
            .st-chip {
              display: inline-block;
              padding: 0.5px 5px;
              border-radius: 99px;
              font-size: 5.2pt;
              font-weight: 900;
            }
            .st-gap { background: #fecdd3; color: #9f1239; }
            .st-tight { background: #fef3c7; color: #92400e; }
            .st-ok { background: #d1fae5; color: #065f46; }
            .st-peak { background: #e0e7ff; color: #312e81; }
            .txt-gap { color: #be123c; font-weight: 800; }
            .txt-ok { color: #047857; font-weight: 800; }
            .grp-dot { display: inline-block; width: 6px; height: 6px; border-radius: 2px; margin-inline-end: 4px; vertical-align: middle; }

            /* Heatmap */
            .hm-legend {
              display: flex;
              gap: 12px;
              justify-content: center;
              font-size: 5.8pt;
              font-weight: 800;
              margin-bottom: 3px;
            }
            .leg-swatch { display: inline-block; width: 8px; height: 8px; border-radius: 2px; vertical-align: middle; margin-inline-end: 2px; border: 0.6px solid #94a3b8; }
            .hm-table {
              width: 100%;
              border-collapse: collapse;
              table-layout: fixed;
              font-size: 5.3pt;
            }
            .hm-table th, .hm-table td {
              border: 0.5px solid #cbd5e1;
              text-align: center;
              padding: 1.2px 0;
              line-height: 1.05;
            }
            .hm-table thead th { background: #1e293b; color: #fff; font-weight: 800; }
            .hm-date-th, .hm-date { width: 10.5%; text-align: start !important; padding-inline-start: 4px !important; font-weight: 800; white-space: nowrap; }
            .hm-gap { background: #fecdd3 !important; color: #9f1239 !important; font-weight: 900; }
            .hm-tight { background: #fef3c7 !important; color: #92400e !important; font-weight: 800; }
            .hm-ok { background: #d1fae5 !important; color: #065f46 !important; font-weight: 700; }
            .hm-peak { background: #e0e7ff !important; color: #312e81 !important; font-weight: 900; }
            .hm-tot-gap { background: #ffe4e6 !important; color: #9f1239 !important; font-weight: 900; }
            .hm-tot-ok { color: #047857; font-weight: 900; }

            .notes-box {
              background: #fffbeb;
              border: 0.8px solid #f59e0b;
              border-radius: 4px;
              padding: 3px 8px;
              font-size: 6.2pt;
              color: #78350f;
            }

            .hosp-footer {
              margin-top: auto;
              padding-top: 5px;
              border-top: 0.8px solid #cbd5e1;
              display: flex;
              align-items: flex-end;
              justify-content: space-between;
              gap: 16px;
            }
            .sig-box { width: 150px; text-align: center; }
            .sig-line { height: 16px; border-bottom: 1px solid #1e293b; margin-bottom: 2px; }
            .sig-label { font-size: 6.4pt; font-weight: 900; color: #0f172a; }
            .footer-center { text-align: center; flex: 1; display: flex; flex-direction: column; align-items: center; gap: 2px; }
            .page-chip { font-size: 5.8pt; font-weight: 900; background: #e2e8f0; padding: 1px 7px; border-radius: 99px; }
            .footer-note { font-size: 5.6pt; font-weight: 700; color: #64748b; }
          </style>
        </head>
        <body>
          ${pagesHtml}
        </body>
      </html>
    `;
}

export function printCoverageReport(options: CoveragePrintOptions): void {
    const html = buildCoveragePrintHtml(options);
    triggerHiddenIframePrint(html);
}
