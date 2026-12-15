import {
    ExtendedScheduleConfig,
    ExtendedScheduleStaffEntry,
    ExtendedShiftGroup,
    ExtendedDayAssignment,
    ExtendedTrimMode,
    User,
} from '../types';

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
});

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

/**
 * Allocates balanced weekday OFF slots [0..5] across all staff in all groups so that:
 * 1) Members of the same group are spread as far apart as possible (never 2 Dawn staff off together).
 * 2) Total OFF count per day across all groups is evenly balanced (~2/day for 12 staff).
 */
const computeBalancedBaseSlots = (groups: ExtendedShiftGroup[]): Map<string, number> => {
    const slotMap = new Map<string, number>();
    const globalLoad = [0, 0, 0, 0, 0, 0];

    // Process smallest groups first so critical small shifts (e.g. 2 Dawn) claim maximally spaced days first,
    // or largest/smallest cleanly - smallest first ensures Dawn (2) never collides and fills gaps cleanly.
    const sortedGroups = [...groups].sort((a, b) => a.staffIds.length - b.staffIds.length);

    for (const grp of sortedGroups) {
        const count = grp.staffIds.length;
        if (count === 0) continue;

        const groupLoad = [0, 0, 0, 0, 0, 0];
        // Pick the best starting offset that minimizes globalLoad on evenly-spaced ideal slots
        let bestOffset = 0;
        let bestScore = Infinity;

        for (let offset = 0; offset < 6; offset++) {
            let score = 0;
            for (let i = 0; i < count; i++) {
                const candidate = (offset + Math.floor((i * 6) / count)) % 6;
                score += globalLoad[candidate] * 10;
            }
            if (score < bestScore) {
                bestScore = score;
                bestOffset = offset;
            }
        }

        grp.staffIds.forEach((uid, i) => {
            const ideal = (bestOffset + Math.floor((i * 6) / count)) % 6;
            // Verify lowest combined load (group collision penalty 1000 + global load)
            let chosen = ideal;
            let bestCombined = Infinity;
            for (let step = 0; step < 6; step++) {
                const slot = (ideal + step) % 6;
                const combined = groupLoad[slot] * 1000 + globalLoad[slot] * 10;
                if (combined < bestCombined) {
                    bestCombined = combined;
                    chosen = slot;
                }
            }
            groupLoad[chosen]++;
            globalLoad[chosen]++;
            slotMap.set(uid, chosen);
        });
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

    const baseOffSlots = computeBalancedBaseSlots(config.groups);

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
        const baseSlot = baseOffSlots.get(person.userId) ?? (rosterIdx % 6);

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
                // Shift smoothly across groups each week while preserving exact 4/6/2 counts
                const stepSize = Math.max(1, Math.floor(roster.length / Math.max(1, config.groups.length)));
                const rotatedIdx = (rosterIdx + weekIdx * stepSize) % groupBucketOrder.length;
                activeGroup = groupBucketOrder[rotatedIdx] || activeGroup;
            }

            const offSlotForWeek = config.autoRotateOffDay
                ? (baseSlot + weekIdx) % 6
                : baseSlot;

            // Place the 8h short day 3 workday slots away from OFF day so rest and short day stay balanced
            const shortSlotForWeek = config.autoRotateShortDay
                ? (offSlotForWeek + 3) % 6
                : (baseSlot + 3) % 6;

            const effectiveTrim: ExtendedTrimMode =
                activeGroup.trimPreference && activeGroup.trimPreference !== 'inherit'
                    ? activeGroup.trimPreference
                    : config.trimPreference;

            const dayLocation = (person.defaultLocation || activeGroup.defaultLocation || '').trim();
            const dayNote = (person.note || activeGroup.groupNote || '').trim();

            if (slot === offSlotForWeek) {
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
