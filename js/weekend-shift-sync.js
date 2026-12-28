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

    alignWeekendDay(sheet, date, monday, dayOfWeek) {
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

        const fill = (shift, candidates, limit) => {
            const locked = protectedSlots[shift];
            const existing = result[shift];
            let count = existing.filter(Boolean).length;
            candidates.forEach(name => {
                if (!name || count >= limit || used.some(value => same(value, name))) return;
                const config = fixed.find(item => item && same(item.nameLao, name));
                if (config && config.fixedShift !== shift) return;
                let index = 0;
                while (locked[index] || existing[index]) index++;
                existing[index] = name;
                used.push(name);
                count++;
            });
            result[shift] = Array.from(existing, name => name || '');
        };

        fill('shift3', monday.shift3 || [], Infinity);
        fill('shift2', monday.shift2 || [], Infinity);
        const pool = (monday.shift1 || []).filter(Boolean);
        const oldShift1 = (original.shift1 || []).filter(name => name && pool.some(candidate => same(name, candidate)));
        const offset = dayOfWeek === 0 && pool.length > 1 ? 1 : 0;
        const rotated = pool.slice(offset).concat(pool.slice(0, offset));
        const shift1Count = Math.max(1, (original.shift1 || []).filter(Boolean).length);
        fill('shift1', oldShift1.concat(rotated), shift1Count);

        const changed = shifts.some(shift => JSON.stringify(original[shift] || []) !== JSON.stringify(result[shift]));
        if (changed) {
            if (!sheet.data[date]) sheet.data[date] = original;
            shifts.forEach(shift => { original[shift] = result[shift]; });
        }
        return changed;
    }

    async syncWeekendShifts(sheet, monthKey, groupId, protectedDates = {}) {
        if (!sheet || !sheet.data || !this.ready) return 0;
        const { year, month } = this.parseDateStr(`${monthKey}-01`);
        const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
        const monthSchedules = new Map();
        let syncCount = 0;
        for (let day = 1; day <= daysInMonth; day++) {
            const date = `${monthKey}-${String(day).padStart(2, '0')}`;
            if (protectedDates[date]) continue;
            const dateObj = new Date(Date.UTC(year, month - 1, day));
            const dow = dateObj.getUTCDay();
            if (dow !== 0 && dow !== 6) continue;
            dateObj.setUTCDate(dateObj.getUTCDate() + (dow === 6 ? 2 : 1));
            const monday = this.formatDateISO(dateObj);
            const nextMonth = monday.slice(0, 7);
            let nextSheet = nextMonth === monthKey ? sheet : null;
            if (!nextSheet) {
                const candidates = (window.scheduleSheets || []).filter(candidate =>
                    candidate && (candidate.monthKey || candidate.month_key) === nextMonth &&
                    Boolean(candidate.isG7GroupSheet) === Boolean(sheet.isG7GroupSheet) &&
                    (!(candidate.groupId || candidate.group_id) || !(sheet.groupId || sheet.group_id) ||
                        (candidate.groupId || candidate.group_id) === (sheet.groupId || sheet.group_id))
                );
                const sameStatus = candidates.filter(candidate => candidate.status === sheet.status);
                if (sameStatus.length === 1) nextSheet = sameStatus[0];
                else if (candidates.length === 1) nextSheet = candidates[0];
                else if (candidates.length > 1) {
                    this.warnMissing(`ambiguous:${groupId}:${nextMonth}`, `Weekend Sync: multiple schedules for ${groupId}_${nextMonth}; keeping existing shifts`);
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
                continue;
            }
            if (this.missingWarnings) this.missingWarnings.delete(`month:${groupId}:${nextMonth}`);
            const mondayData = nextSheet.data[monday];
            if (!mondayData) {
                this.warnMissing(`day:${groupId}:${monday}`, `Weekend Sync: Next week's ${monday} data not found`);
                continue;
            }
            if (!['shift1', 'shift2', 'shift3'].every(shift => Array.isArray(mondayData[shift]))) {
                this.warnMissing(`incomplete:${groupId}:${monday}`, `Weekend Sync: incomplete shifts for ${monday}; keeping existing shifts`);
                continue;
            }
            if (this.missingWarnings) this.missingWarnings.delete(`day:${groupId}:${monday}`);
            if (this.missingWarnings) this.missingWarnings.delete(`incomplete:${groupId}:${monday}`);
            if (this.alignWeekendDay(sheet, date, mondayData, dow)) {
                syncCount++;
                this.syncLog.push({ weekendDate: date, syncedFromDate: monday, ...sheet.data[date], timestamp: new Date().toISOString() });
            }
        }
        return syncCount;
    }

    /**
     * Display sync status in UI
     */
    showSyncStatus() {
        if (this.syncLog.length === 0) return;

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
        this.syncLog = [];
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
