import {
    ExtendedScheduleConfig,
    ExtendedScheduleStaffEntry,
    ExtendedShiftGroup,
    ExtendedDayAssignment,
    ExtendedStaffUnavailability,
    ExtendedTrimMode,
    User,
} from '../types';
import { normalizeStaffName } from './staffUtils';

export const DEFAULT_EXTENDED_GROUPS: ExtendedShiftGroup[] = [
    {
        id: 'ext_morning',
        title: 'الصباح الممتد (9ص - 7م)',
        startTime: '09:00',
        endTime: '19:00',
        targetCount: 4,
        colorClass: 'sky',
        trimPreference: 'inherit',
        staffIds: [],
    },
    {
        id: 'ext_evening',
        title: 'المساء والليل (5م - 3ص)',
        startTime: '17:00',
        endTime: '03:00',
        targetCount: 6,
        colorClass: 'indigo',
        trimPreference: 'inherit',
        staffIds: [],
    },
    {
        id: 'ext_dawn',
        title: 'الفجر والضحى (2ص - 12ظ)',
        startTime: '02:00',
        endTime: '12:00',
        targetCount: 2,
        colorClass: 'amber',
        trimPreference: 'inherit',
        staffIds: [],
    },
];

export const createDefaultExtendedSchedule = (startDate = '', endDate = ''): ExtendedScheduleConfig => ({
    enabled: false,
    title: 'جدول الورديات الممتدة',
    notes: '',
    startDate,
    endDate,
    trimPreference: 'trim_end',
    rotateGroupsWeekly: false,
    autoRotateOffDay: true,
    autoRotateShortDay: true,
    groups: DEFAULT_EXTENDED_GROUPS.map(g => ({ ...g, staffIds: [], staffMeta: {} })),
    entries: [],
    unavailabilities: [],
});

export const findUnavailabilityForDate = (
    unavailabilities: ExtendedStaffUnavailability[] | undefined,
    staff: { userId?: string; name?: string },
    dateStr: string
): ExtendedStaffUnavailability | undefined => {
    if (!Array.isArray(unavailabilities) || unavailabilities.length === 0 || !dateStr) {
        return undefined;
    }
    const normStaffName = normalizeStaffName(staff.name || '');
    return unavailabilities.find(u => {
        if (!u.startDate || !u.endDate) return false;
        if (dateStr < u.startDate || dateStr > u.endDate) return false;
        if (staff.userId && u.userId && staff.userId === u.userId) return true;
        if (normStaffName && u.staffName && normalizeStaffName(u.staffName) === normStaffName) {
            return true;
        }
        return false;
    });
};

export const countUnavailabilityDays = (startDate: string, endDate: string): number => {
    if (!startDate || !endDate || startDate > endDate) return 0;
    const s = new Date(`${startDate}T12:00:00`).getTime();
    const e = new Date(`${endDate}T12:00:00`).getTime();
    if (isNaN(s) || isNaN(e) || e < s) return 0;
    return Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1;
};

export const formatShortLeaveDate = (dateStr: string): string => {
    if (!dateStr || dateStr.length < 10) return dateStr || '';
    return `${dateStr.slice(8, 10)}/${dateStr.slice(5, 7)}`;
};

export const getOverlappingUnavailabilities = (
    unavailabilities: ExtendedStaffUnavailability[] | undefined,
    staff: { userId?: string; name?: string },
    rangeStart?: string,
    rangeEnd?: string
): ExtendedStaffUnavailability[] => {
    if (!Array.isArray(unavailabilities) || unavailabilities.length === 0) return [];
    const normStaffName = normalizeStaffName(staff.name || '');
    return unavailabilities.filter(u => {
        if (!u.startDate || !u.endDate) return false;
        const matchesPerson =
            (staff.userId && u.userId && staff.userId === u.userId) ||
            Boolean(normStaffName && u.staffName && normalizeStaffName(u.staffName) === normStaffName);
        if (!matchesPerson) return false;
        if (rangeStart && u.endDate < rangeStart) return false;
        if (rangeEnd && u.startDate > rangeEnd) return false;
        return true;
    });
};

export const getMonthBoundsFromYYYYMM = (ym?: string): { start: string; end: string } => {
    if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return { start: '', end: '' };
    const [yStr, mStr] = ym.split('-');
    const y = parseInt(yStr, 10);
    const m = parseInt(mStr, 10);
    const lastDay = new Date(y, m, 0).getDate();
    return {
        start: `${yStr}-${mStr}-01`,
        end: `${yStr}-${mStr}-${String(lastDay).padStart(2, '0')}`,
    };
};

export const parseFlexibleISODate = (raw?: string): string | undefined => {
    if (!raw) return undefined;
    const trimmed = raw.trim();
    const isoMatch = trimmed.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (isoMatch) {
        return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
    }
    const dmyMatch = trimmed.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmyMatch) {
        return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
    }
    return undefined;
};

const BILINGUAL_LEAVE_LABELS: Array<{ patterns: string[]; display: string }> = [
    {
        patterns: ['إجازة سنوية', 'اجازة سنوية', 'annual leave', 'annual', 'vacation', 'إجازة اعتيادية', 'اجازة اعتيادية'],
        display: 'إجازة سنوية / Annual Leave',
    },
    {
        patterns: ['إجازة مرضية', 'اجازة مرضية', 'sick leave', 'sick', 'سكليف'],
        display: 'إجازة مرضية / Sick Leave',
    },
    {
        patterns: ['إجازة طارئة', 'اجازة طارئة', 'emergency leave', 'emergency'],
        display: 'إجازة طارئة / Emergency Leave',
    },
    {
        patterns: ['إجازة رسمية', 'اجازة رسمية', 'official leave'],
        display: 'إجازة رسمية / Official Leave',
    },
    {
        patterns: ['غير متاح', 'unavailable', 'not available'],
        display: 'غير متاح / Unavailable',
    },
    {
        patterns: ['دورة / مهمة', 'دورة', 'مهمة', 'مأمورية', 'training / mission', 'training', 'mission'],
        display: 'دورة / مهمة (Training / Mission)',
    },
    {
        patterns: ['إجازة', 'اجازة', 'leave'],
        display: 'إجازة / Leave',
    },
];

export const formatBilingualLeaveLabel = (label?: string): string => {
    const raw = (label || '').trim();
    if (!raw) return 'إجازة / Leave';
    const hasAr = /[\u0600-\u06FF]/.test(raw);
    const hasEn = /[A-Za-z]/.test(raw);
    // If already contains both Arabic & English, keep as-is
    if (hasAr && hasEn) return raw;
    const norm = raw.toLowerCase().replace(/\s+/g, ' ').trim();
    for (const entry of BILINGUAL_LEAVE_LABELS) {
        if (entry.patterns.includes(norm)) return entry.display;
    }
    return raw;
};

export const toMinutes = (hhmm: string): number => {
    if (!hhmm || !hhmm.includes(':')) return 0;
    const [h, m] = hhmm.split(':').map(n => parseInt(n, 10) || 0);
    return h * 60 + m;
};

export const minutesToHHMM = (mins: number): string => {
    const normalized = ((mins % 1440) + 1440) % 1440;
    const h = Math.floor(normalized / 60);
    const m = normalized % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

export const computeShiftDurationHours = (startTime: string, endTime: string): number => {
    const s = toMinutes(startTime);
    let e = toMinutes(endTime);
    if (e <= s) e += 1440;
    return Math.round(((e - s) / 60) * 10) / 10;
};

export const trimShiftToShortDay = (
    startTime: string,
    endTime: string,
    trimMode: ExtendedTrimMode
): { startTime: string; endTime: string; hours: number } => {
    const s = toMinutes(startTime);
    let e = toMinutes(endTime);
    if (e <= s) e += 1440;
    const duration = e - s;
    // Target 8 hours (480 mins), default trim 120 mins for a 10h shift
    const trimMins = duration > 480 ? Math.min(duration - 480, 180) : 0;

    if (trimMins === 0) {
        return {
            startTime: minutesToHHMM(s),
            endTime: minutesToHHMM(e),
            hours: Math.round((duration / 60) * 10) / 10,
        };
    }

    if (trimMode === 'trim_start') {
        const newStart = s + trimMins;
        return {
            startTime: minutesToHHMM(newStart),
            endTime: minutesToHHMM(e),
            hours: Math.round(((e - newStart) / 60) * 10) / 10,
        };
    }

    // default: trim_end
    const newEnd = e - trimMins;
    return {
        startTime: minutesToHHMM(s),
        endTime: minutesToHHMM(newEnd),
        hours: Math.round(((newEnd - s) / 60) * 10) / 10,
    };
};

// Map JS Date.getDay() -> Saudi 6-day workweek slot (Sat=0, Sun=1, Mon=2, Tue=3, Wed=4, Thu=5), Friday=-1
export const getSaudiWorkdaySlot = (dateStr: string): number => {
    const d = new Date(`${dateStr}T12:00:00`);
    const dow = d.getDay();
    if (dow === 5) return -1; // Friday is separate
    // 6 (Sat) -> 0, 0 (Sun) -> 1, 1 (Mon) -> 2, 2 (Tue) -> 3, 3 (Wed) -> 4, 4 (Thu) -> 5
    return (dow + 1) % 7;
};

export const enumerateDateRange = (startDate: string, endDate: string): string[] => {
    if (!startDate || !endDate || startDate > endDate) return [];
    const dates: string[] = [];
    const cur = new Date(`${startDate}T12:00:00`);
    const end = new Date(`${endDate}T12:00:00`);
    let guard = 0;
    while (cur <= end && guard < 95) {
        const y = cur.getFullYear();
        const m = String(cur.getMonth() + 1).padStart(2, '0');
        const day = String(cur.getDate()).padStart(2, '0');
        dates.push(`${y}-${m}-${day}`);
        cur.setDate(cur.getDate() + 1);
        guard++;
    }
    return dates;
};

// Returns contiguous week index anchored by each Saturday (0, 1, 2, ...)
const getWorkWeekIndex = (dateStr: string, firstDateStr: string): number => {
    const d = new Date(`${dateStr}T12:00:00`);
    const first = new Date(`${firstDateStr}T12:00:00`);
    // Anchor both to their own Saturday (or preceding Saturday)
    const firstDow = first.getDay();
    const firstSatOffset = (firstDow + 1) % 7;
    const firstSat = new Date(first);
    firstSat.setDate(firstSat.getDate() - firstSatOffset);

    const diffDays = Math.round((d.getTime() - firstSat.getTime()) / (1000 * 60 * 60 * 24));
    return Math.max(0, Math.floor(diffDays / 7));
};

interface BalancedSlotPair {
    offSlot: number;
    shortSlot: number;
}

/**
 * Computes balanced, conflict-free weekday (OFF, SHORT) slot pairs [0..5] (Sat–Thu) across all staff:
 * 1) Members of the same group are spread maximally apart for OFF days (never 2 Dawn staff OFF together).
 * 2) A teammate's 8h SHORT day NEVER collides with another teammate's OFF day in the same group
 *    whenever free days exist (e.g., for 2-person or 3-person groups, zero blackout/double-reduced hours!).
 * 3) Global OFF and SHORT counts are balanced evenly across all 6 workdays.
 */
const computeBalancedRotationSlots = (groups: ExtendedShiftGroup[]): Map<string, BalancedSlotPair> => {
    const slotMap = new Map<string, BalancedSlotPair>();
    const globalOffLoad = [0, 0, 0, 0, 0, 0];
    const globalShortLoad = [0, 0, 0, 0, 0, 0];

    // Process smallest groups first so critical small shifts (e.g. 2 Dawn, 3 Morning) claim clean non-colliding days first.
    const sortedGroups = [...groups].sort((a, b) => a.staffIds.length - b.staffIds.length);

    const circularDist = (a: number, b: number) => {
        const diff = Math.abs(a - b);
        return Math.min(diff, 6 - diff);
    };

    for (const grp of sortedGroups) {
        const count = grp.staffIds.length;
        if (count === 0) continue;

        const groupOffLoad = [0, 0, 0, 0, 0, 0];
        const groupShortLoad = [0, 0, 0, 0, 0, 0];
        const assignedOffs: Array<{ uid: string; offSlot: number }> = [];

        // Step A: Pick best starting offset that minimizes global OFF crowding on evenly spaced slots
        let bestOffset = 0;
        let bestOffsetScore = Infinity;
        for (let offset = 0; offset < 6; offset++) {
            let score = 0;
            for (let i = 0; i < count; i++) {
                const candidate = (offset + Math.floor((i * 6) / count)) % 6;
                score += globalOffLoad[candidate] * 1000 + globalShortLoad[candidate] * 25;
            }
            if (score < bestOffsetScore) {
                bestOffsetScore = score;
                bestOffset = offset;
            }
        }

        // Assign OFF slot per employee in group
        grp.staffIds.forEach((uid, i) => {
            const ideal = (bestOffset + Math.floor((i * 6) / count)) % 6;
            let chosen = ideal;
            let bestCost = Infinity;
            for (let slot = 0; slot < 6; slot++) {
                const cost =
                    groupOffLoad[slot] * 100000 +
                    globalOffLoad[slot] * 1000 +
                    globalShortLoad[slot] * 25 +
                    circularDist(slot, ideal) * 2;
                if (cost < bestCost) {
                    bestCost = cost;
                    chosen = slot;
                }
            }
            groupOffLoad[chosen]++;
            globalOffLoad[chosen]++;
            assignedOffs.push({ uid, offSlot: chosen });
        });

        // Step B: Assign SHORT (8h) slot per employee in group avoiding:
        //  - own OFF day (impossible)
        //  - any teammate's OFF day in the same group (critical!)
        //  - another teammate's SHORT day in the same group
        //  - globally crowded OFF / SHORT days
        // Prefer distance 2–3 from own OFF day for balanced personal rest.
        for (const item of assignedOffs) {
            let chosenShort = (item.offSlot + 1) % 6;
            let bestCost = Infinity;
            for (let slot = 0; slot < 6; slot++) {
                if (slot === item.offSlot) continue;
                const distFromOwnOff = circularDist(slot, item.offSlot);
                // Prefer mid-week rest balance (dist 2 or 3 slightly cheaper than adjacent 1)
                const distPenalty = distFromOwnOff === 1 ? 8 : distFromOwnOff === 2 ? 2 : 0;
                const cost =
                    groupOffLoad[slot] * 100000 +
                    groupShortLoad[slot] * 10000 +
                    globalOffLoad[slot] * 200 +
                    globalShortLoad[slot] * 100 +
                    distPenalty;
                if (cost < bestCost) {
                    bestCost = cost;
                    chosenShort = slot;
                }
            }
            groupShortLoad[chosenShort]++;
            globalShortLoad[chosenShort]++;
            slotMap.set(item.uid, { offSlot: item.offSlot, shortSlot: chosenShort });
        }
    }

    return slotMap;
};

export const generateExtendedRotationSchedule = (
    config: ExtendedScheduleConfig,
    users: User[],
    fallbackStartDate: string,
    fallbackEndDate: string
): ExtendedScheduleConfig => {
    const startDate = config.startDate || fallbackStartDate;
    const endDate = config.endDate || fallbackEndDate;
    const allDates = enumerateDateRange(startDate, endDate);

    // Flatten roster keeping order across groups (deduplicated)
    const seen = new Set<string>();
    const roster: {
        userId: string;
        name: string;
        departmentId?: string;
        initialGroupId: string;
        defaultLocation?: string;
        note?: string;
    }[] = [];

    config.groups.forEach(grp => {
        grp.staffIds.forEach(uid => {
            if (seen.has(uid)) return;
            seen.add(uid);
            const userObj = users.find(u => u.id === uid);
            const meta = grp.staffMeta?.[uid];
            const prevEntry = config.entries.find(e => e.userId === uid);
            roster.push({
                userId: uid,
                name: userObj?.name || prevEntry?.name || uid,
                departmentId: userObj?.departmentId || prevEntry?.departmentId || '',
                initialGroupId: grp.id,
                defaultLocation:
                    meta?.location && meta.location.trim()
                        ? meta.location
                        : grp.defaultLocation || '',
                note:
                    meta?.note && meta.note.trim()
                        ? meta.note
                        : grp.groupNote || '',
            });
        });
    });

    if (roster.length === 0 || allDates.length === 0) {
        return {
            ...config,
            startDate,
            endDate,
            entries: roster.map(r => ({
                ...r,
                days: {},
            })),
        };
    }

    const balancedSlots = computeBalancedRotationSlots(config.groups);

    // Build group-capacity buckets for optional weekly group rotation
    const groupBucketOrder: ExtendedShiftGroup[] = [];
    config.groups.forEach(g => {
        const cap = Math.max(0, g.staffIds.length || g.targetCount || 0);
        for (let k = 0; k < cap; k++) {
            groupBucketOrder.push(g);
        }
    });

    const firstDateStr = allDates[0];

    const entries: ExtendedScheduleStaffEntry[] = roster.map((person, rosterIdx) => {
        const days: Record<string, ExtendedDayAssignment> = {};
        const pair = balancedSlots.get(person.userId) ?? {
            offSlot: rosterIdx % 6,
            shortSlot: (rosterIdx + 1) % 6,
        };

        allDates.forEach(dateStr => {
            const slot = getSaudiWorkdaySlot(dateStr);
            if (slot === -1) {
                // Friday is handled exclusively by the separate Friday schedule tab
                return;
            }

            const weekIdx = getWorkWeekIndex(dateStr, firstDateStr);

            // Determine active group for this week
            let activeGroup =
                config.groups.find(g => g.id === person.initialGroupId) || config.groups[0];

            if (config.rotateGroupsWeekly && groupBucketOrder.length === roster.length) {
                // Shift smoothly across groups each week while preserving exact group sizes
                const stepSize = Math.max(1, Math.floor(roster.length / Math.max(1, config.groups.length)));
                const rotatedIdx = (rosterIdx + weekIdx * stepSize) % groupBucketOrder.length;
                activeGroup = groupBucketOrder[rotatedIdx] || activeGroup;
            }

            const offSlotForWeek = config.autoRotateOffDay
                ? (pair.offSlot + weekIdx) % 6
                : pair.offSlot;

            // Rotate the SHORT slot together with weekIdx so zero-collision relative spacing holds EVERY week!
            const rawShortForWeek = config.autoRotateShortDay
                ? (pair.shortSlot + weekIdx) % 6
                : pair.shortSlot;
            const shortSlotForWeek =
                rawShortForWeek === offSlotForWeek ? (offSlotForWeek + 1) % 6 : rawShortForWeek;

            const effectiveTrim: ExtendedTrimMode =
                activeGroup.trimPreference && activeGroup.trimPreference !== 'inherit'
                    ? activeGroup.trimPreference
                    : config.trimPreference;

            const dayLocation = (person.defaultLocation || activeGroup.defaultLocation || '').trim();
            const dayNote = (person.note || activeGroup.groupNote || '').trim();
            const matchedUnavail = findUnavailabilityForDate(
                config.unavailabilities,
                { userId: person.userId, name: person.name },
                dateStr
            );

            if (matchedUnavail) {
                days[dateStr] = {
                    shiftGroupId: activeGroup.id,
                    shiftTitle: activeGroup.title,
                    startTime: '',
                    endTime: '',
                    hours: 0,
                    status: 'leave',
                    leaveLabel: matchedUnavail.label || 'إجازة',
                    note: matchedUnavail.note || matchedUnavail.label || 'إجازة / غير متاح',
                };
            } else if (slot === offSlotForWeek) {
                days[dateStr] = {
                    shiftGroupId: activeGroup.id,
                    shiftTitle: activeGroup.title,
                    startTime: '',
                    endTime: '',
                    hours: 0,
                    status: 'off',
                    note: 'أوف أسبوعي دوّار',
                };
            } else if (slot === shortSlotForWeek) {
                const trimmed = trimShiftToShortDay(activeGroup.startTime, activeGroup.endTime, effectiveTrim);
                days[dateStr] = {
                    shiftGroupId: activeGroup.id,
                    shiftTitle: activeGroup.title,
                    startTime: trimmed.startTime,
                    endTime: trimmed.endTime,
                    hours: trimmed.hours,
                    status: 'work_8',
                    trimMode: effectiveTrim,
                    ...(dayLocation ? { location: dayLocation } : {}),
                    note: dayNote || `يوم مخفض (${trimmed.hours}س)`,
                };
            } else {
                const fullHours = computeShiftDurationHours(activeGroup.startTime, activeGroup.endTime);
                days[dateStr] = {
                    shiftGroupId: activeGroup.id,
                    shiftTitle: activeGroup.title,
                    startTime: activeGroup.startTime,
                    endTime: activeGroup.endTime,
                    hours: fullHours,
                    status: 'work_10',
                    ...(dayLocation ? { location: dayLocation } : {}),
                    ...(dayNote ? { note: dayNote } : {}),
                };
            }
        });

        return {
            userId: person.userId,
            name: person.name,
            departmentId: person.departmentId,
            initialGroupId: person.initialGroupId,
            defaultLocation: person.defaultLocation,
            note: person.note,
            days,
        };
    });

    return {
        ...config,
        enabled: true,
        startDate,
        endDate,
        entries,
    };
};

// Format 24h HH:MM cleanly for compact grid display (e.g. 9a-7p, 5p-3a)
export const formatCompactShift = (start: string, end: string): string => {
    const fmt = (t: string) => {
        if (!t || !t.includes(':')) return t;
        const [hStr, mStr] = t.split(':');
        const h = parseInt(hStr, 10);
        const m = parseInt(mStr, 10);
        const ampm = h >= 12 && h < 24 ? 'p' : 'a';
        const h12 = h % 12 === 0 ? 12 : h % 12;
        return m > 0 ? `${h12}:${mStr}${ampm}` : `${h12}${ampm}`;
    };
    return `${fmt(start)}-${fmt(end)}`;
};
