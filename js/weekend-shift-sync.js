// ================= 📅 WEEKEND SHIFT SYNC FROM NEXT WEEK (SHIFTS 1, 2, 3) =================
// Automatically syncs SAT/SUN shifts with next week's shift assignments

class WeekendShiftSyncManager {
    constructor() {
        this.db = null;
        this.ready = false;
        this.syncLog = [];
        this.init();
    }

    async init() {
        try {
            this.db = await waitForFirestore();
            this.ready = true;
            console.log("✅ Weekend Shift Sync Manager initialized");
            if (typeof window.renderScheduleTable === 'function') {
                await window.renderScheduleTable();
            }
        } catch (error) {
            console.error("❌ Weekend Shift Sync Manager init error:", error);
        }
    }

    /**
     * Calculate week range from a date
     * Returns: { weekStart: 'YYYY-MM-DD', weekEnd: 'YYYY-MM-DD' }
     */
    getWeekRange(dateStr) {
        const date = new Date(dateStr);
        // Adjust for UTC to avoid timezone issues
        const utcDate = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
        const dayOfWeek = utcDate.getUTCDay();
        const diff = utcDate.getUTCDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1); // Monday-based week
        
        const weekStart = new Date(Date.UTC(utcDate.getUTCFullYear(), utcDate.getUTCMonth(), diff));
        const weekEnd = new Date(Date.UTC(utcDate.getUTCFullYear(), utcDate.getUTCMonth(), diff + 6));

        return {
            weekStart: this.formatDateISO(weekStart),
            weekEnd: this.formatDateISO(weekEnd)
        };
    }

    /**
     * Get next week's date range (7 days after current week starts)
     */
    getNextWeekRange(currentWeekStart) {
        const date = new Date(currentWeekStart);
        date.setUTCDate(date.getUTCDate() + 7);
        return this.getWeekRange(this.formatDateISO(date));
    }

    /**
     * Get Saturday and Sunday dates for a given week start date
     */
    getWeekendDates(weekStartStr) {
        const weekStart = new Date(weekStartStr);
        // SAT = day 5 of week (0=Mon, 6=Sun), SUN = day 6
        const saturday = new Date(Date.UTC(weekStart.getUTCFullYear(), weekStart.getUTCMonth(), weekStart.getUTCDate() + 5));
        const sunday = new Date(Date.UTC(weekStart.getUTCFullYear(), weekStart.getUTCMonth(), weekStart.getUTCDate() + 6));

        return {
            saturday: this.formatDateISO(saturday),
            sunday: this.formatDateISO(sunday)
        };
    }

    formatDateISO(dateObj) {
        const year = dateObj.getUTCFullYear();
        const month = String(dateObj.getUTCMonth() + 1).padStart(2, '0');
        const day = String(dateObj.getUTCDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    /**
     * Parse YYYY-MM-DD to date components
     */
    parseDateStr(dateStr) {
        const [year, month, day] = dateStr.split('-').map(Number);
        return { year, month, day };
    }

    warnMissing(key, message) {
        if (!this.missingWarnings) this.missingWarnings = new Set();
        if (!this.missingWarnings.has(key)) {
            this.missingWarnings.add(key);
            console.warn(message);
        }
    }

    matchName(a, b) {
        return typeof isSchedNameMatch === 'function' ? isSchedNameMatch(a, b) : a === b;
    }

    isLeader(name, sheet) {
        if (!name) return false;
        const same = (a, b) => this.matchName(a, b);
        const user = (window.users || []).find(item => item && item.nameLao && same(item.nameLao, name));
        const configured = sheet.data && sheet.data._zigzagConfig && sheet.data._zigzagConfig.leaderNames || [];
        return Boolean(user && (user.isLeader || user.is_leader || user.position === 'shift_leader')) ||
            configured.some(leader => same(leader, name)) ||
            ['ແສງດາວ', 'ພອນສະຫວັນ', 'ບຸນປະເສີດ', 'ພັນນິກອນ'].some(leader => same(leader, name));
    }

    recordWeekendDay(tracker, date, day) {
        const seen = [];
        ['shift1', 'shift2', 'shift3'].forEach(shift => {
            (Array.isArray(day && day[shift]) ? day[shift] : []).forEach(name => {
                if (!name || seen.some(existing => this.matchName(existing, name))) return;
                seen.push(name);
                let entry = tracker.counts.find(item => this.matchName(item.name, name));
                if (!entry) {
                    entry = { name, total: 0, shifts: {} };
                    tracker.counts.push(entry);
                }
                entry.total++;
                entry.shifts[shift] = (entry.shifts[shift] || 0) + 1;
            });
        });
        tracker.previousDate = date;
        tracker.previousNames = seen;
    }

    alignWeekendDay(sheet, date, monday, dayOfWeek, tracker = { counts: [], previousNames: [] }, nightCooldown = {}) {
        const original = sheet.data[date] || { shift1: [], shift2: [], shift3: [] };
        const shifts = ['shift1', 'shift2', 'shift3'];
        const fixed = window.fixedShiftsConfig || [];
        const locks = original._manual_locks || {};
        const audit = (window.scheduleAuditLogs || []).filter(log =>
            log && String(log.sheetId) === String(sheet.id) && log.date === date
        );
        const result = {};
        const protectedSlots = {};
        const used = [];
        const same = (a, b) => this.matchName(a, b);
        const isFixed = name => name && fixed.some(item => item && same(item.nameLao, name));
        const isLeader = name => this.isLeader(name, sheet);

        shifts.forEach(shift => {
            const old = Array.isArray(original[shift]) ? original[shift] : [];
            const locked = locks[shift] || {};
            const legacyEdited = audit.some(log => log.shift === shift);
            result[shift] = [];
            protectedSlots[shift] = Object.assign({}, locked);
            old.forEach((name, index) => {
                if (locked[index] || legacyEdited || isFixed(name)) {
                    protectedSlots[shift][index] = true;
                    result[shift][index] = name || '';
                    if (name) used.push(name);
                }
            });
            Object.keys(locked).forEach(index => {
                if (locked[index] && result[shift][index] === undefined) result[shift][index] = '';
            });
        });

        const previousDate = new Date(`${date}T00:00:00Z`);
        previousDate.setUTCDate(previousDate.getUTCDate() - 1);
        const previousNames = tracker.previousDate === this.formatDateISO(previousDate) ? tracker.previousNames : [];
        const mondayLeaders = shifts.flatMap(shift => monday[shift] || []).filter(isLeader);
        const configuredLeaders = sheet.data._zigzagConfig && sheet.data._zigzagConfig.leaderNames || [];
        const leaderPool = mondayLeaders.concat(configuredLeaders.filter(isLeader));

        const fill = (shift, candidates, leader, limit) => {
            const locked = protectedSlots[shift];
            const existing = result[shift];
            let count = existing.filter(name => name && isLeader(name) === leader).length;
            const unique = [];
            candidates.forEach(name => {
                if (name && isLeader(name) === leader && !unique.some(value => same(value, name))) unique.push(name);
            });
            unique.sort((a, b) => {
                if (shift === 'shift3' && !leader) {
                    const risk = name => ['weekdays', 'previousNight', 'lockedMonday'].reduce((total, key) =>
                        total + Number((nightCooldown[key] || []).some(value => same(value, name))), 0);
                    const cooldownDiff = risk(a) - risk(b);
                    if (cooldownDiff) return cooldownDiff;
                }
                const aCount = tracker.counts.find(item => same(item.name, a));
                const bCount = tracker.counts.find(item => same(item.name, b));
                const totalDiff = (aCount ? aCount.total : 0) - (bCount ? bCount.total : 0);
                if (totalDiff) return totalDiff;
                const priorDiff = Number(previousNames.some(name => same(name, a))) -
                    Number(previousNames.some(name => same(name, b)));
                if (priorDiff) return priorDiff;
                return (aCount && aCount.shifts[shift] || 0) - (bCount && bCount.shifts[shift] || 0);
            });
            unique.forEach(name => {
                if (count >= limit || used.some(value => same(value, name))) return;
                const config = fixed.find(item => item && same(item.nameLao, name));
                if (config && config.fixedShift !== shift) return;
                if (typeof window.getStaffLeaveInfo === 'function' && window.getStaffLeaveInfo(name, shift, date)) return;
                let index = 0;
                while (locked[index] || existing[index]) index++;
                existing[index] = name;
                used.push(name);
                count++;
            });
        };

        ['shift3', 'shift2', 'shift1'].forEach(shift => {
            fill(shift, (monday[shift] || []).concat(leaderPool), true, 1);
        });
        ['shift3', 'shift2', 'shift1'].forEach(shift => {
            const targetStaff = shift === 'shift1' || (shift === 'shift3' && dayOfWeek === 6) ? 1 : 2;
            fill(shift, monday[shift] || [], false, targetStaff);
            result[shift] = Array.from(result[shift], name => name || '');
            const leaders = result[shift].filter(name => name && isLeader(name)).length;
            const staff = result[shift].filter(name => name && !isLeader(name)).length;
            const key = `quota:${sheet.id || ''}:${date}:${shift}`;
            if (leaders !== 1 || staff !== targetStaff) {
                this.warnMissing(key, `Weekend Sync: ${date} ${shift} requires 1 leader and ${targetStaff} staff; locks or available staff prevent the quota`);
            } else if (this.missingWarnings) {
                this.missingWarnings.delete(key);
            }
        });

        const changed = shifts.some(shift => JSON.stringify(original[shift] || []) !== JSON.stringify(result[shift]));
        if (changed) {
            if (!sheet.data[date]) sheet.data[date] = original;
            shifts.forEach(shift => { original[shift] = result[shift]; });
        }
        this.recordWeekendDay(tracker, date, original);
        return changed;
    }

    async syncWeekendShifts(sheet, monthKey, groupId, protectedDates = {}, protectedDays = {}) {
        if (!sheet || !sheet.data || !this.ready) return 0;
        if (!this.pendingSyncs) this.pendingSyncs = new WeakMap();
        const monthStart = new Date(`${monthKey}-01T00:00:00Z`);
        const previousMonth = new Date(monthStart);
        const followingMonth = new Date(monthStart);
        previousMonth.setUTCMonth(previousMonth.getUTCMonth() - 1);
        followingMonth.setUTCMonth(followingMonth.getUTCMonth() + 1);
        const adjacentMonths = [this.formatDateISO(previousMonth).slice(0, 7), this.formatDateISO(followingMonth).slice(0, 7)];
        const relatedSheets = (window.scheduleSheets || []).filter(candidate =>
            candidate && adjacentMonths.includes(candidate.monthKey || candidate.month_key)
        );
        const signature = JSON.stringify([monthKey, groupId, sheet.id, sheet.status, sheet.groupId, sheet.group_id,
            sheet.isG7GroupSheet, sheet.data, protectedDates, protectedDays,
            relatedSheets, window.fixedShiftsConfig, window.users, window.annualBookings, window.scheduleAuditLogs]);
        const pending = this.pendingSyncs.get(sheet);
        if (pending) {
            await pending.promise;
            if (pending.signature === signature) return 0;
            return this.syncWeekendShifts(sheet, monthKey, groupId, protectedDates, protectedDays);
        }
        const promise = Promise.resolve().then(() =>
            this.runWeekendSync(sheet, monthKey, groupId, protectedDates, protectedDays));
        const entry = { signature, promise };
        this.pendingSyncs.set(sheet, entry);
        try {
            return await promise;
        } finally {
            if (this.pendingSyncs.get(sheet) === entry) this.pendingSyncs.delete(sheet);
        }
    }

    async runWeekendSync(sheet, monthKey, groupId, protectedDates = {}, protectedDays = {}) {
        if (!sheet || !sheet.data || !this.ready) return 0;
        const isSevenPerson = sheet.isG7GroupSheet ||
            (sheet.data._zigzagConfig && sheet.data._zigzagConfig.type === '7') ||
            Object.keys(sheet.data).some(key => /^\d{4}-\d{2}-\d{2}$/.test(key) && sheet.data[key] && sheet.data[key].isG7Team);
        if (isSevenPerson) {
            this.warnMissing(`group:${sheet.id || groupId}:${monthKey}`, `Weekend Sync: ${monthKey} uses the 7-person rotation; keeping its existing shifts`);
            return 0;
        }
        const { year, month } = this.parseDateStr(`${monthKey}-01`);
        const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
        const monthSchedules = new Map();
        const adjacentProjections = new Map();
        const tracker = { counts: [], previousNames: [] };
        const matchingSheets = targetMonth => (window.scheduleSheets || []).filter(candidate =>
            candidate && (candidate.monthKey || candidate.month_key) === targetMonth &&
            Boolean(candidate.isG7GroupSheet) === Boolean(sheet.isG7GroupSheet) &&
            (!(candidate.groupId || candidate.group_id) || !(sheet.groupId || sheet.group_id) ||
                (candidate.groupId || candidate.group_id) === (sheet.groupId || sheet.group_id))
        );
        const previousMonthData = async targetMonth => {
            if (adjacentProjections.has(targetMonth)) return adjacentProjections.get(targetMonth);
            const candidates = matchingSheets(targetMonth);
            const sameStatus = candidates.filter(candidate => candidate.status === sheet.status);
            let previous = sameStatus.length === 1 ? sameStatus[0] : candidates.length === 1 ? candidates[0] : null;
            if (!previous && candidates.length > 1) {
                this.warnMissing(`ambiguous:${groupId}:${targetMonth}`, `Weekend Sync: multiple schedules for ${groupId}_${targetMonth}; cooldown data unavailable`);
            } else if (!previous) {
                if (!monthSchedules.has(targetMonth)) {
                    monthSchedules.set(targetMonth, await firebaseDB.getDocument('schedules', `${groupId}_${targetMonth}`));
                }
                previous = monthSchedules.get(targetMonth);
                if (!previous || !previous.data) {
                    this.warnMissing(`previous:${groupId}:${targetMonth}`,
                        `Weekend Sync: ${groupId}_${targetMonth} not found; night cooldown uses available history only`);
                }
            }
            const projection = await this.projectAdjacentHolidays(previous, targetMonth);
            adjacentProjections.set(targetMonth, projection);
            return projection;
        };
        const syncEntries = [];
        for (let day = 1; day <= daysInMonth; day++) {
            const date = `${monthKey}-${String(day).padStart(2, '0')}`;
            const dateObj = new Date(Date.UTC(year, month - 1, day));
            const dow = dateObj.getUTCDay();
            if (dow !== 0 && dow !== 6) continue;
            if (protectedDates[date]) {
                this.recordWeekendDay(tracker, date, protectedDays[date] || sheet.data[date]);
                continue;
            }
            if (dow === 0 && !tracker.previousDate) {
                const previous = new Date(dateObj);
                previous.setUTCDate(previous.getUTCDate() - 1);
                const previousDate = this.formatDateISO(previous);
                const previousProjection = await previousMonthData(previousDate.slice(0, 7));
                if (previousProjection.data[previousDate]) {
                    const previousTracker = { counts: [], previousNames: [] };
                    this.recordWeekendDay(previousTracker, previousDate, previousProjection.data[previousDate]);
                    tracker.previousDate = previousDate;
                    tracker.previousNames = previousTracker.previousNames;
                }
            }
            dateObj.setUTCDate(dateObj.getUTCDate() + (dow === 6 ? 2 : 1));
            const monday = this.formatDateISO(dateObj);
            const nextMonth = monday.slice(0, 7);
            let nextSheet = nextMonth === monthKey ? sheet : null;
            if (!nextSheet) {
                const candidates = matchingSheets(nextMonth);
                const sameStatus = candidates.filter(candidate => candidate.status === sheet.status);
                if (sameStatus.length === 1) nextSheet = sameStatus[0];
                else if (candidates.length === 1) nextSheet = candidates[0];
                else if (candidates.length > 1) {
                    this.warnMissing(`ambiguous:${groupId}:${nextMonth}`, `Weekend Sync: multiple schedules for ${groupId}_${nextMonth}; keeping existing shifts`);
                    this.recordWeekendDay(tracker, date, sheet.data[date]);
                    continue;
                }
            }
            if (!nextSheet) {
                if (!monthSchedules.has(nextMonth)) {
                    monthSchedules.set(nextMonth, await firebaseDB.getDocument('schedules', `${groupId}_${nextMonth}`));
                }
                nextSheet = monthSchedules.get(nextMonth);
            }
            if (nextSheet === sheet && !sheet.data[monday]) {
                if (!monthSchedules.has(nextMonth)) {
                    monthSchedules.set(nextMonth, await firebaseDB.getDocument('schedules', `${groupId}_${nextMonth}`));
                }
                const fallback = monthSchedules.get(nextMonth);
                if (fallback && fallback.data && fallback.data[monday]) nextSheet = fallback;
            }
            if (!nextSheet || !nextSheet.data) {
                this.warnMissing(`month:${groupId}:${nextMonth}`, `Weekend Sync: Next week's schedule (${groupId}_${nextMonth}) not found`);
                this.recordWeekendDay(tracker, date, sheet.data[date]);
                continue;
            }
            const mondayData = nextSheet.data[monday];
            if (!mondayData) {
                this.warnMissing(`day:${groupId}:${monday}`, `Weekend Sync: Next week's ${monday} data not found`);
                this.recordWeekendDay(tracker, date, sheet.data[date]);
                continue;
            }
            if (!['shift1', 'shift2', 'shift3'].every(shift => Array.isArray(mondayData[shift]))) {
                this.warnMissing(`incomplete:${groupId}:${monday}`, `Weekend Sync: incomplete shifts for ${monday}; keeping existing shifts`);
                this.recordWeekendDay(tracker, date, sheet.data[date]);
                continue;
            }
            if (this.missingWarnings) this.missingWarnings.delete(`day:${groupId}:${monday}`);
            if (this.missingWarnings) this.missingWarnings.delete(`incomplete:${groupId}:${monday}`);
            const weekStart = new Date(`${date}T00:00:00Z`);
            weekStart.setUTCDate(weekStart.getUTCDate() - (dow === 6 ? 5 : 6));
            const weekdays = [];
            for (let offset = 0; offset < 5; offset++) {
                const weekday = new Date(weekStart);
                weekday.setUTCDate(weekday.getUTCDate() + offset);
                const weekdayDate = this.formatDateISO(weekday);
                const source = weekdayDate.slice(0, 7) === monthKey
                    ? { data: protectedDays } : await previousMonthData(weekdayDate.slice(0, 7));
                const entry = source.data[weekdayDate] || sheet.data[weekdayDate];
                if (entry && Array.isArray(entry.shift3)) weekdays.push(...entry.shift3);
            }
            let previousNight = [];
            if (dow === 0) {
                const saturday = new Date(`${date}T00:00:00Z`);
                saturday.setUTCDate(saturday.getUTCDate() - 1);
                const saturdayDate = this.formatDateISO(saturday);
                const source = saturdayDate.slice(0, 7) === monthKey
                    ? { data: protectedDates[saturdayDate] ? protectedDays : sheet.data }
                    : await previousMonthData(saturdayDate.slice(0, 7));
                const entry = source.data[saturdayDate] || sheet.data[saturdayDate];
                if (entry && Array.isArray(entry.shift3)) previousNight = entry.shift3;
            }
            let mondayProjection = { data: protectedDays, dates: protectedDates };
            if (nextMonth !== monthKey) {
                if (!adjacentProjections.has(nextMonth)) {
                    adjacentProjections.set(nextMonth, await this.projectAdjacentHolidays(nextSheet, nextMonth));
                }
                mondayProjection = adjacentProjections.get(nextMonth);
            }
            const projectedMonday = mondayProjection.data[monday] || mondayData;
            const mondayAudit = (window.scheduleAuditLogs || []).some(log =>
                log && String(log.sheetId) === String(nextSheet.id) && log.date === monday && log.shift === 'shift3'
            );
            const mondayLocks = mondayData._manual_locks && mondayData._manual_locks.shift3 || {};
            const lockedMonday = (projectedMonday.shift3 || []).filter((name, index) =>
                mondayProjection.dates[monday] || mondayLocks[index] || mondayAudit ||
                (window.fixedShiftsConfig || []).some(config =>
                    config && config.fixedShift === 'shift3' && this.matchName(config.nameLao, name))
            );
            if (this.alignWeekendDay(sheet, date, mondayData, dow, tracker, { weekdays, previousNight, lockedMonday })) {
                syncEntries.push({ ...sheet.data[date], sheet, weekendDate: date, syncedFromDate: monday, timestamp: new Date().toISOString() });
            }
        }
        this.syncLog.push(...syncEntries);
        return syncEntries.length;
    }

    async projectAdjacentHolidays(sheet, monthKey) {
        const data = {};
        Object.keys(sheet && sheet.data || {}).forEach(date => {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !sheet.data[date]) return;
            const day = sheet.data[date];
            data[date] = { ...day };
            ['shift1', 'shift2', 'shift3'].forEach(shift => {
                data[date][shift] = Array.isArray(day[shift]) ? day[shift].slice() : [];
            });
        });
        let dates = {};
        if (window.holidayDutyManager && window.holidayDutyManager.ready) {
            dates = await window.holidayDutyManager.injectDutiesToSchedule({ data }, monthKey);
        }
        return { data, dates };
    }

    /**
     * Display sync status in UI
     */
    showSyncStatus(sheet, monthKey, groupId) {
        const remaining = sheet ? this.syncLog.filter(log => log.sheet !== sheet) : [];
        this.syncLog = sheet ? this.syncLog.filter(log => log.sheet === sheet) : this.syncLog;
        if (this.syncLog.length === 0) {
            this.syncLog = remaining;
            return;
        }
        if (sheet) {
            if (!this.notifiedSyncs) this.notifiedSyncs = new Map();
            const key = `${groupId}:${monthKey}:${sheet.id || ''}:${sheet.status || ''}`;
            const signature = JSON.stringify(Object.keys(sheet.data).filter(date => {
                if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
                const day = new Date(`${date}T00:00:00Z`).getUTCDay();
                return day === 0 || day === 6;
            }).sort().map(date => {
                const day = sheet.data[date] || {};
                return [date, day.shift1, day.shift2, day.shift3];
            }));
            if (this.notifiedSyncs.get(key) === signature) {
                this.syncLog = remaining;
                return;
            }
            this.notifiedSyncs.set(key, signature);
        }

        const summary = `✅ Weekend Sync: ${this.syncLog.length} weekend days synced from next week's shifts\n\n${
            this.syncLog.slice(0, 5).map(log => 
                `${log.weekendDate}: Shift1=${log.shift1.length}👤, Shift2=${log.shift2.length}👤, Shift3=${log.shift3.length}👤`
            ).join('\n')
        }${this.syncLog.length > 5 ? `\n... and ${this.syncLog.length - 5} more` : ''}`;

        console.log(summary);

        // Optionally show toast if available
        if (window.showToast) {
            window.showToast(
                "🔄 ການປະสານງาน ວັນສິ້ນອາທິດ",
                `ໄດ້ປະສານງາน ${this.syncLog.length} ວັນສຳຄັນໄວ້ກັບກະຂອງອາທິດໜ້າ`,
                'info'
            );
        }

        // Clear log after displaying
        this.syncLog = remaining;
    }

    /**
     * Reset weekend shifts (remove sync for specific dates)
     */
    resetWeekendShifts(sheet, dateStrs) {
        dateStrs.forEach(dateStr => {
            if (sheet.data[dateStr]) {
                sheet.data[dateStr] = {
                    shift1: [],
                    shift2: [],
                    shift3: []
                };
            }
        });
    }
}

// Initialize global instance
window.weekendShiftSyncManager = null;

function initWeekendShiftSyncManager() {
    if (!window.weekendShiftSyncManager) {
        window.weekendShiftSyncManager = new WeekendShiftSyncManager();
    }
}

setTimeout(initWeekendShiftSyncManager, 1500);

console.log("✅ Weekend Shift Sync Manager Module Loaded");
