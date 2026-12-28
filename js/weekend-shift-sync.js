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
        const utcDate = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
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

    /**
     * Main sync function: Inject next week's shifts 1, 2, 3 into current week's SAT/SUN
     * Called when rendering schedule for a month
     */
    async syncWeekendShifts(sheet, monthKey, groupId, protectedDates = {}) {
        try {
            if (!sheet || !sheet.data || !this.ready) return 0;

            let syncCount = 0;
            const daysInMonth = new Date(this.parseDateStr(`${monthKey}-01`).year, this.parseDateStr(`${monthKey}-01`).month, 0).getDate();

            // Iterate through all weeks in the current month
            for (let day = 1; day <= daysInMonth; day++) {
                const dayStr = String(day).padStart(2, '0');
                const dateStr = `${monthKey}-${dayStr}`;
                if (protectedDates[dateStr]) continue;
                const dateObj = new Date(Date.UTC(this.parseDateStr(dateStr).year, this.parseDateStr(dateStr).month - 1, day));
                const dayOfWeek = dateObj.getUTCDay();

                // Check if this is Saturday (6) or Sunday (0)
                if (dayOfWeek === 6 || dayOfWeek === 0) {
                    // Get this week's start date
                    const weekStart = new Date(dateObj);
                    const dow = weekStart.getUTCDay();
                    const weekStartDiff = weekStart.getUTCDate() - dow + (dow === 0 ? -6 : 1);
                    weekStart.setUTCDate(weekStartDiff);

                    const weekStartStr = this.formatDateISO(weekStart);
                    const nextWeekRange = this.getNextWeekRange(weekStartStr);

                    // Fetch next week's schedule from Firestore
                    const nextWeekMonthKey = `${this.parseDateStr(nextWeekRange.weekStart).year}-${String(this.parseDateStr(nextWeekRange.weekStart).month).padStart(2, '0')}`;
                    const nextWeekSchedule = await firebaseDB.getDocument('schedules', `${groupId}_${nextWeekMonthKey}`);

                    if (nextWeekSchedule && nextWeekSchedule.data) {
                        // Extract shift1, shift2, shift3 from next Monday
                        const nextMonday = nextWeekRange.weekStart;
                        const nextMondayData = nextWeekSchedule.data[nextMonday];

                        if (nextMondayData) {
                            // Clear weekend shifts and populate from next week
                            if (!sheet.data[dateStr]) {
                                sheet.data[dateStr] = { shift1: [], shift2: [], shift3: [] };
                            }

                            // Map shifts: SAT and SUN both pull from shift1, shift2, shift3
                            sheet.data[dateStr].shift1 = [...(nextMondayData.shift1 || [])];
                            sheet.data[dateStr].shift2 = [...(nextMondayData.shift2 || [])];
                            sheet.data[dateStr].shift3 = [...(nextMondayData.shift3 || [])];

                            syncCount++;

                            this.syncLog.push({
                                weekendDate: dateStr,
                                syncedFromDate: nextMonday,
                                shift1: sheet.data[dateStr].shift1,
                                shift2: sheet.data[dateStr].shift2,
                                shift3: sheet.data[dateStr].shift3,
                                timestamp: new Date().toISOString()
                            });
                        } else {
                            // Log if next week's Monday doesn't exist yet
                            console.warn(`⚠️ Weekend Sync: Next week's ${nextMonday} data not found, using fallback`);
                        }
                    } else {
                        // Log if next week's schedule doesn't exist
                        console.warn(`⚠️ Weekend Sync: Next week's schedule (${groupId}_${nextWeekMonthKey}) not found`);
                    }
                }
            }

            if (syncCount > 0) {
                console.log(`✅ Weekend Shift Sync: Synced ${syncCount} weekend days from next week's shifts`);
            }

            return syncCount;
        } catch (error) {
            console.error("❌ Weekend Shift Sync error:", error);
            return 0;
        }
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
