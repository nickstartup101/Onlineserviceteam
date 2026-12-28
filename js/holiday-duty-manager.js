// ================= 🗓️ ADVANCED HOLIDAY DUTY ASSIGNMENT MANAGER =================
// Manages advance holiday duty assignments and auto-injection into new schedules

class HolidayDutyManager {
    constructor() {
        this.db = null;
        this.dutyAssignments = {}; // { 'YYYY-MM-DD_shift1': ['name1', 'name2'] }
        this.ready = false;
        this.init();
    }

    async init() {
        try {
            this.db = await waitForFirestore();
            this.ready = true;
            this.setupHolidayModalEnhancements();
            await this.loadHolidayDutyAssignments();
            if (typeof window.renderScheduleTable === 'function') {
                await window.renderScheduleTable();
            }
            console.log("✅ Holiday Duty Manager initialized");
        } catch (error) {
            console.error("❌ Holiday Duty Manager init error:", error);
        }
    }

    setupHolidayModalEnhancements() {
        // Modal UI section is now hardcoded in index.html, so we just need to initialize any event listeners
        // The modal section with id="holidayDutySection" should already exist in the DOM
        const listContainer = document.getElementById('dutyAssignmentsList');
        if (listContainer) {
            this.renderDutyAssignmentsList();
        }
    }

    showEmployeeSelector() {
        const dateVal = document.getElementById('dutyDateInput')?.value;
        const shiftVal = document.getElementById('dutyShiftSelect')?.value;

        if (!dateVal || !shiftVal) {
            if (window.showToast) {
                window.showToast("⚠️ ແຈ້ງເຕືອນ", "ກະລຸນາເລືອກວັນ ແລະ ກະ", 'warning');
            }
            return;
        }

        // Create employee selector modal
        const modal = document.createElement('div');
        modal.className = 'fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 font-lao';
        modal.id = 'employeeSelectorModal';

        const staffList = (window.users || []).filter(u => u && u.role !== 'SUPER_ADMIN');
        const staffHtml = staffList.map(u => `
            <label class="flex items-center gap-2 p-2 hover:bg-slate-50 rounded cursor-pointer text-xs">
                <input type="checkbox" class="duty-staff-checkbox rounded h-4 w-4 text-green-600 focus:ring-green-600" value="${u.nameLao}">
                <span class="font-semibold text-slate-700">${u.nameLao}</span>
            </label>
        `).join('');

        modal.innerHTML = `
            <div class="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden max-h-[85vh] flex flex-col">
                <div class="p-4 bg-slate-800 text-white flex justify-between items-center">
                    <div>
                        <h3 class="font-bold text-sm">ເລືອກພະນັກງານ</h3>
                        <p class="text-xs text-slate-300 mt-0.5">ສຳລັບ ${shiftVal} - ${dateVal}</p>
                    </div>
                    <button type="button" onclick="document.getElementById('employeeSelectorModal').remove()" class="text-white/80 hover:text-white cursor-pointer">
                        <span class="material-symbols-outlined text-xl">close</span>
                    </button>
                </div>
                <div class="p-4 space-y-2 overflow-y-auto flex-1">
                    ${staffHtml}
                </div>
                <div class="p-3 bg-slate-50 border-t flex gap-2 justify-end">
                    <button type="button" onclick="document.getElementById('employeeSelectorModal').remove()" class="px-4 py-2 text-slate-700 hover:bg-slate-100 rounded-lg text-xs font-bold cursor-pointer">ຍົກເລີກ</button>
                    <button type="button" onclick="holidayDutyManager.addDutyAssignment()" class="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-xs font-bold cursor-pointer">
                        <span class="material-symbols-outlined text-sm inline-block mr-1">check</span>ເພີ່ມ
                    </button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
    }

    addDutyAssignment() {
        const dateVal = document.getElementById('dutyDateInput')?.value;
        const shiftVal = document.getElementById('dutyShiftSelect')?.value;
        const checkboxes = document.querySelectorAll('#employeeSelectorModal .duty-staff-checkbox:checked');

        if (checkboxes.length === 0) {
            if (window.showToast) {
                window.showToast("⚠️ ແຈ້ງເຕືອນ", "ກະລຸນາເລືອກພະນັກງານຢ່າງໜ້ອຍ 1 ຄົນ", 'warning');
            }
            return;
        }

        const key = `${dateVal}_${shiftVal}`;
        const selectedStaff = Array.from(checkboxes).map(cb => cb.value);

        // Store in memory
        if (!this.dutyAssignments[key]) {
            this.dutyAssignments[key] = [];
        }
        this.dutyAssignments[key] = [...new Set([...this.dutyAssignments[key], ...selectedStaff])];

        // Update UI
        this.renderDutyAssignmentsList();

        // Close selector modal
        document.getElementById('employeeSelectorModal').remove();

        if (window.showToast) {
            window.showToast("✅ ສຳເລັດ", `ເພີ່ມ ${selectedStaff.length} ຄົນ ສຳລັບ ${dateVal} ${shiftVal}`, 'success');
        }
    }

    renderDutyAssignmentsList() {
        const container = document.getElementById('dutyAssignmentsList');
        if (!container) return;

        const html = Object.entries(this.dutyAssignments).map(([key, staff]) => {
            const [date, shift] = key.split('_');
            const shiftLabel = shift === 'shift1' ? 'ກະ 1' : shift === 'shift2' ? 'ກະ 2' : 'ກະ 3';
            const staffHtml = staff.map(s => `<span class="inline-block px-1.5 py-0.5 bg-green-100 text-green-800 text-[10px] rounded">${s}</span>`).join(' ');

            return `
                <div class="flex justify-between items-center p-2 bg-green-50 border border-green-100 rounded-lg">
                    <div>
                        <p class="font-bold text-xs text-slate-800">${date} ${shiftLabel}</p>
                        <div class="mt-0.5 flex flex-wrap gap-1">${staffHtml}</div>
                    </div>
                    <button type="button" onclick="holidayDutyManager.removeDutyAssignment('${key}')" class="p-1 hover:bg-red-100 text-red-600 rounded cursor-pointer transition">
                        <span class="material-symbols-outlined text-sm">close</span>
                    </button>
                </div>
            `;
        }).join('');

        container.innerHTML = html || '<p class="text-xs text-slate-400 italic p-2">ຍັງບໍ່ມີການກໍານົດ</p>';
    }

    removeDutyAssignment(key) {
        delete this.dutyAssignments[key];
        this.renderDutyAssignmentsList();
    }

    async saveHolidayWithDuties(holidayRange) {
        try {
            if (!this.db) return false;

            const holidayId = `holiday_${holidayRange.start_date}_${Date.now()}`;
            
            // Save holiday with duty assignments to Firestore
            await firebaseDB.setDocument('holiday_locks', holidayId, {
                name: holidayRange.title,
                name_lao: holidayRange.title,
                start_date: holidayRange.start_date,
                end_date: holidayRange.end_date,
                locked: true,
                duty_assignments: this.dutyAssignments, // { 'YYYY-MM-DD_shift': ['name1', 'name2'] }
                created_at: new Date().toISOString()
            });

            // Clear duty assignments after saving
            this.dutyAssignments = {};
            this.renderDutyAssignmentsList();

            return true;
        } catch (error) {
            console.error("❌ Error saving holiday duties:", error);
            return false;
        }
    }

    async loadHolidayDutyAssignments() {
        try {
            if (!this.db) return;
            const holidays = await firebaseDB.queryDocuments('holiday_locks', { field: 'locked', value: true });
            holidays.forEach(h => {
                if (h.duty_assignments) {
                    this.dutyAssignments = { ...this.dutyAssignments, ...h.duty_assignments };
                }
            });
        } catch (error) {
            console.error("❌ Error loading holiday duties:", error);
        }
    }

    async loadLockedHolidays() {
        const db = this.db || await waitForFirestore();
        const holidays = [];
        let lastDoc = null;
        do {
            let query = db.collection('holiday_locks').where('locked', '==', true).limit(100);
            if (lastDoc) query = query.startAfter(lastDoc);
            const snapshot = await query.get();
            holidays.push(...snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
            lastDoc = snapshot.docs.length === 100 ? snapshot.docs[snapshot.docs.length - 1] : null;
        } while (lastDoc);
        return holidays;
    }

    async injectDutiesToSchedule(sheet, monthKey) {
        const holidays = await this.loadLockedHolidays();
        const namesByDate = {};
        const [year, month] = monthKey.split('-').map(Number);
        const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
        const shifts = ['shift1', 'shift2', 'shift3'];

        holidays.forEach(holiday => {
            const start = holiday.start_date || holiday.start;
            const end = holiday.end_date || holiday.end || start;
            if (!start || !end || start > `${monthKey}-${String(days).padStart(2, '0')}` || end < `${monthKey}-01`) return;
            for (let day = 1; day <= days; day++) {
                const date = `${monthKey}-${String(day).padStart(2, '0')}`;
                if (date < start || date > end) continue;
                if (!namesByDate[date]) namesByDate[date] = [];
                const name = holiday.name_lao || holiday.name || holiday.title || 'ວັນພັກ';
                if (!namesByDate[date].includes(name)) namesByDate[date].push(name);

                const assignments = holiday.duty_assignments || {};
                shifts.forEach(shift => {
                    let staff = assignments[`${date}_${shift}`];
                    if (!Array.isArray(staff)) staff = [];
                    if (holiday.assigned_shift === shift && Array.isArray(holiday.locked_staff)) {
                        staff = staff.concat(holiday.locked_staff);
                    }
                    if (!staff.length) return;
                    if (!sheet.data[date]) sheet.data[date] = { shift1: [], shift2: [], shift3: [] };
                    const existing = Array.isArray(sheet.data[date][shift]) ? sheet.data[date][shift] : [];
                    staff.forEach(name => {
                        if (typeof name === 'string' && name && !existing.includes(name)) existing.push(name);
                    });
                    sheet.data[date][shift] = existing;
                });
            }
        });
        return namesByDate;
    }
}

// Initialize global instance
window.holidayDutyManager = null;

function initHolidayDutyManager() {
    if (!window.holidayDutyManager) {
        window.holidayDutyManager = new HolidayDutyManager();
    }
}

setTimeout(initHolidayDutyManager, 1500);

console.log("✅ Holiday Duty Manager Module Loaded");
