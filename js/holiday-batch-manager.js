// ================= HOLIDAY QUEUE AND DUTY ASSIGNMENTS =================

class HolidayBatchManager {
    constructor() {
        this.db = null;
        this.holidayQueue = [];
        this.saving = false;
        this.init();
    }

    async init() {
        try {
            this.db = await waitForFirestore();
        } catch (error) {
            console.error("Holiday Batch Manager init error:", error);
        }
    }

    escapeHtml(value) {
        return String(value).replace(/[&<>"']/g, char => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        })[char]);
    }

    addHolidayToQueue() {
        const title = document.getElementById('holidayTitleInput').value.trim();
        const startDate = document.getElementById('holidayStartDateInput').value;
        const endDate = document.getElementById('holidayEndDateInput').value;
        if (!title || !startDate || !endDate || endDate < startDate) {
            window.showToast("⚠️ ແຈ້ງເຕືອນ", "ກະລຸນາກອກຊື່ ແລະ ຊ່ວງວັນພັກໃຫ້ຖືກຕ້ອງ", 'warning');
            return;
        }

        this.holidayQueue.push({
            title, start_date: startDate, end_date: endDate,
            created_at: new Date().toISOString(), assignments: [], collapsed: false
        });
        document.getElementById('holidayTitleInput').value = '';
        document.getElementById('holidayStartDateInput').value = '';
        document.getElementById('holidayEndDateInput').value = '';
        this.renderStagedQueue();
    }

    addAssignment(index) {
        const holiday = this.holidayQueue[index];
        holiday.assignments.push({ date: holiday.start_date, shift: 'shift1', employee: '' });
        this.renderStagedQueue();
    }

    updateAssignment(holidayIndex, assignmentIndex, field, value) {
        this.holidayQueue[holidayIndex].assignments[assignmentIndex][field] = value;
    }

    removeAssignment(holidayIndex, assignmentIndex) {
        this.holidayQueue[holidayIndex].assignments.splice(assignmentIndex, 1);
        this.renderStagedQueue();
    }

    toggleHoliday(index) {
        this.holidayQueue[index].collapsed = !this.holidayQueue[index].collapsed;
        this.renderStagedQueue();
    }

    removeHolidayFromQueue(index) {
        this.holidayQueue.splice(index, 1);
        this.renderStagedQueue();
    }

    clearQueue() {
        this.holidayQueue = [];
        this.renderStagedQueue();
    }

    renderStagedQueue() {
        const container = document.getElementById('batchStagedQueueContainer');
        const badge = document.getElementById('batchQueueCountBadge');
        if (!container || !badge) return;
        badge.textContent = this.holidayQueue.length;
        const employees = (window.users || []).filter(user => user && user.role !== 'SUPER_ADMIN' && user.nameLao);
        const escape = value => this.escapeHtml(value);

        container.innerHTML = this.holidayQueue.map((holiday, index) => {
            const rows = holiday.assignments.map((assignment, rowIndex) => `
                <div class="grid grid-cols-1 sm:grid-cols-[1fr_auto_auto_auto] gap-2 items-center">
                    <select aria-label="ພະນັກງານ" class="border rounded-lg p-2 bg-white min-w-0" onchange="holidayBatchManager.updateAssignment(${index}, ${rowIndex}, 'employee', this.value)">
                        <option value="">ເລືອກພະນັກງານ</option>
                        ${employees.map(employee => `<option value="${escape(employee.nameLao)}" ${employee.nameLao === assignment.employee ? 'selected' : ''}>${escape(employee.nameLao)}</option>`).join('')}
                    </select>
                    <select aria-label="ກະ" class="border rounded-lg p-2 bg-white" onchange="holidayBatchManager.updateAssignment(${index}, ${rowIndex}, 'shift', this.value)">
                        ${['shift1', 'shift2', 'shift3'].map((shift, i) => `<option value="${shift}" ${shift === assignment.shift ? 'selected' : ''}>ກະ ${i + 1}</option>`).join('')}
                    </select>
                    <input aria-label="ວັນທີປະຈຳການ" type="date" min="${escape(holiday.start_date)}" max="${escape(holiday.end_date)}" value="${escape(assignment.date)}" class="border rounded-lg p-2 bg-white" onchange="holidayBatchManager.updateAssignment(${index}, ${rowIndex}, 'date', this.value)">
                    <button type="button" aria-label="ລຶບພະນັກງານ" onclick="holidayBatchManager.removeAssignment(${index}, ${rowIndex})" class="p-2 text-brand-red">✕</button>
                </div>`).join('');
            return `
                <div class="p-3 bg-white border border-slate-200 border-l-4 border-l-brand-red rounded-lg space-y-2">
                    <div class="flex items-start gap-2">
                        <div class="flex-1 min-w-0"><p class="font-bold text-slate-800 break-words">${escape(holiday.title)}</p><p class="text-slate-600">${escape(holiday.start_date)} ຫາ ${escape(holiday.end_date)} · ${holiday.assignments.length} ປະຈຳການ</p></div>
                        <button type="button" aria-expanded="${!holiday.collapsed}" onclick="holidayBatchManager.toggleHoliday(${index})" class="text-brand-red font-bold p-1">${holiday.collapsed ? 'ຂະຫຍາຍ' : 'ພັບ'}</button>
                        <button type="button" aria-label="ລຶບວັນພັກ" onclick="holidayBatchManager.removeHolidayFromQueue(${index})" class="p-1 text-brand-red">✕</button>
                    </div>
                    ${holiday.collapsed ? '' : `<div class="space-y-2">${rows}<button type="button" onclick="holidayBatchManager.addAssignment(${index})" class="px-3 py-2 border border-brand-red text-brand-red rounded-lg font-bold">+ ເພີ່ມພະນັກງານ</button></div>`}
                </div>`;
        }).join('') || '<p class="text-xs text-slate-400 italic p-2">ບໍ່ມີລາຍການໃນຄິວ</p>';
    }

    async saveBatchToFirestore() {
        if (this.saving) return;
        if (!this.holidayQueue.length) {
            window.showToast("⚠️ ແຈ້ງເຕືອນ", "ບໍ່ມີຂໍ້ມູນທີ່ຈະບັນທຶກ", 'warning');
            return;
        }
        if (this.holidayQueue.length > 500) {
            window.showToast("⚠️ ແຈ້ງເຕືອນ", "ບັນທຶກໄດ້ສູງສຸດ 500 ວັນພັກຕໍ່ຄັ້ງ", 'warning');
            return;
        }
        const invalid = this.holidayQueue.some(holiday => holiday.assignments.some(assignment =>
            !assignment.employee || !['shift1', 'shift2', 'shift3'].includes(assignment.shift) ||
            !assignment.date || assignment.date < holiday.start_date || assignment.date > holiday.end_date
        ));
        if (invalid) {
            window.showToast("⚠️ ແຈ້ງເຕືອນ", "ກະລຸນາເລືອກພະນັກງານ ແລະ ວັນທີປະຈຳການໃຫ້ຖືກຕ້ອງ", 'warning');
            return;
        }

        this.saving = true;
        const modal = document.getElementById('holidayModal');
        const controls = Array.from(modal.querySelectorAll('button, input, select'));
        const disabled = controls.map(control => control.disabled);
        controls.forEach(control => { control.disabled = true; });
        try {
            const db = this.db || await waitForFirestore();
            const batch = db.batch();
            const collection = db.collection('holiday_locks');
            this.holidayQueue.forEach(holiday => {
                const duties = {};
                holiday.assignments.forEach(assignment => {
                    const key = `${assignment.date}_${assignment.shift}`;
                    if (!duties[key]) duties[key] = [];
                    if (!duties[key].includes(assignment.employee)) duties[key].push(assignment.employee);
                });
                batch.set(collection.doc(), {
                    name: holiday.title, name_lao: holiday.title,
                    start_date: holiday.start_date, end_date: holiday.end_date,
                    locked: true, duty_assignments: duties,
                    created_at: holiday.created_at, batch_created: true
                });
            });
            await batch.commit();
            const count = this.holidayQueue.length;
            this.clearQueue();
            modal.classList.add('hidden');
            window.showToast("✅ ສຳເລັດ", `ບັນທຶກ ${count} ວັນພັກແລ້ວ`, 'success');
        } catch (error) {
            console.error("Error saving holiday batch:", error);
            window.showToast("❌ ຜິດພາດ", "ບໍ່ສາມາດບັນທຶກໄດ້: " + error.message, 'error');
            return;
        } finally {
            controls.forEach((control, index) => { control.disabled = disabled[index]; });
            this.saving = false;
        }

        if (typeof window.renderScheduleTable === 'function') {
            await window.renderScheduleTable({ skipSwapSync: true });
        }
    }
}

window.holidayBatchManager = null;
function initHolidayBatchManager() {
    if (!window.holidayBatchManager) window.holidayBatchManager = new HolidayBatchManager();
}
setTimeout(initHolidayBatchManager, 1500);
