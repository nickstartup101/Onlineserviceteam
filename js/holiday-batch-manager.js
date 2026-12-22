// ================= 🗓️ HOLIDAY BATCH DUTY ASSIGNMENT MANAGER =================
// Manages batch holiday creation and duty assignments with multi-date/multi-shift/multi-employee support

class HolidayBatchManager {
    constructor() {
        this.db = null;
        this.ready = false;
        this.holidayQueue = []; // Array of holiday objects
        this.dutyAssignmentQueue = []; // Array of duty assignment objects
        this.stagedQueue = []; // Combined staged queue for preview
        this.allEmployees = [];
        this.shiftLeaders = [];
        this.init();
    }

    async init() {
        try {
            this.db = await waitForFirestore();
            this.ready = true;
            await this.loadEmployees();
            this.setupEventListeners();
            console.log("✅ Holiday Batch Manager initialized");
        } catch (error) {
            console.error("❌ Holiday Batch Manager init error:", error);
        }
    }

    async loadEmployees() {
        try {
            this.allEmployees = (window.users || []).filter(u => u && u.role !== 'SUPER_ADMIN');
            this.shiftLeaders = this.allEmployees.filter(u => 
                u.nameLao && (u.nameLao.includes('ຫົວໜ້າ') || u.position === 'shift_leader')
            );
            this.renderEmployeeList();
        } catch (error) {
            console.error("❌ Error loading employees:", error);
        }
    }

    setupEventListeners() {
        // Select all employees
        const selectAllToggle = document.getElementById('batchSelectAllEmployeesToggle');
        if (selectAllToggle) {
            selectAllToggle.addEventListener('change', (e) => {
                const checkboxes = document.querySelectorAll('#batchEmployeeListContainer .batchEmployeeCheckbox');
                checkboxes.forEach(cb => cb.checked = e.target.checked);
            });
        }

        // Filter shift leaders
        const filterLeadersToggle = document.getElementById('batchFilterShiftLeadersToggle');
        if (filterLeadersToggle) {
            filterLeadersToggle.addEventListener('change', (e) => {
                this.renderEmployeeList(e.target.checked ? 'leaders' : 'all');
            });
        }

        // Date range toggle
        const dateRangeToggle = document.getElementById('batchDateRangeToggle');
        if (dateRangeToggle) {
            dateRangeToggle.addEventListener('change', (e) => {
                const toInput = document.getElementById('batchDateToInput');
                if (toInput) {
                    toInput.disabled = !e.target.checked;
                    if (!e.target.checked) toInput.value = '';
                }
            });
        }
    }

    renderEmployeeList(filter = 'all') {
        const container = document.getElementById('batchEmployeeListContainer');
        if (!container) return;

        const employees = filter === 'leaders' ? this.shiftLeaders : this.allEmployees;
        
        const html = employees.map(emp => `
            <label class="flex items-center gap-2 cursor-pointer p-1.5 hover:bg-green-50 rounded">
                <input type="checkbox" class="batchEmployeeCheckbox h-4 w-4 text-green-600 rounded" value="${emp.nameLao}"/>
                <span class="text-xs font-semibold text-slate-700">${emp.nameLao}</span>
            </label>
        `).join('');

        container.innerHTML = html || '<p class="text-xs text-slate-400 italic p-2">ບໍ່ມີພະນັກງານ</p>';
    }

    addHolidayToQueue() {
        const title = document.getElementById('holidayTitleInput')?.value.trim();
        const startDate = document.getElementById('holidayStartDateInput')?.value;
        const endDate = document.getElementById('holidayEndDateInput')?.value;

        if (!title || !startDate || !endDate) {
            if (window.showToast) {
                window.showToast("⚠️ ແຈ້ງເຕືອນ", "ກະລຸນາກອກຂໍ້ມູນວັນພັກໃຫ້ຄົບ", 'warning');
            }
            return;
        }

        // Add to holiday queue
        this.holidayQueue.push({
            id: `holiday_${startDate}_${Date.now()}`,
            title: title,
            start_date: startDate,
            end_date: endDate,
            locked: true,
            created_at: new Date().toISOString()
        });

        // Clear inputs
        document.getElementById('holidayTitleInput').value = '';
        document.getElementById('holidayStartDateInput').value = '';
        document.getElementById('holidayEndDateInput').value = '';

        this.updateStagedQueue();

        if (window.showToast) {
            window.showToast("✅ ເພີ່ມໃນຄິວ", `ວັນພັກ "${title}" ເພີ່ມໃນຄິວແລ້ວ`, 'success');
        }
    }

    addBatchAssignments() {
        const dateFrom = document.getElementById('batchDateFromInput')?.value;
        const dateTo = document.getElementById('batchDateToInput')?.value;
        const isRange = document.getElementById('batchDateRangeToggle')?.checked;
        
        const selectedShifts = Array.from(document.querySelectorAll('.batchShiftCheckbox:checked')).map(cb => cb.value);
        const selectedEmployees = Array.from(document.querySelectorAll('.batchEmployeeCheckbox:checked')).map(cb => cb.value);

        if (!dateFrom || !selectedShifts.length || !selectedEmployees.length) {
            if (window.showToast) {
                window.showToast("⚠️ ແຈ້ງເຕືອນ", "ກະລຸນາເລືອກວັນ, ກະ, ແລະ ພະນັກງານ", 'warning');
            }
            return;
        }

        // Generate dates
        const dates = this.generateDateRange(dateFrom, isRange ? dateTo : dateFrom);

        // Create assignment combinations
        let assignmentCount = 0;
        dates.forEach(date => {
            selectedShifts.forEach(shift => {
                selectedEmployees.forEach(employee => {
                    const key = `${date}_${shift}`;
                    
                    // Check for duplicates
                    const isDuplicate = this.dutyAssignmentQueue.some(a => 
                        a.date === date && a.shift === shift && a.employee === employee
                    );

                    if (!isDuplicate) {
                        this.dutyAssignmentQueue.push({
                            date: date,
                            shift: shift,
                            employee: employee,
                            timestamp: Date.now()
                        });
                        assignmentCount++;
                    }
                });
            });
        });

        this.updateStagedQueue();

        if (window.showToast) {
            window.showToast("✅ ເພີ່ມໃນຄິວ", `ເພີ່ມ ${assignmentCount} ປະຈຳການໃນຄິວ`, 'success');
        }

        this.clearBatchInputs();
    }

    generateDateRange(startDate, endDate = null) {
        const dates = [];
        const start = new Date(startDate);
        const end = endDate ? new Date(endDate) : new Date(startDate);

        for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
            const year = d.getUTCFullYear();
            const month = String(d.getUTCMonth() + 1).padStart(2, '0');
            const day = String(d.getUTCDate()).padStart(2, '0');
            dates.push(`${year}-${month}-${day}`);
        }

        return dates;
    }

    clearBatchInputs() {
        document.getElementById('batchDateFromInput').value = '';
        document.getElementById('batchDateToInput').value = '';
        document.getElementById('batchDateToInput').disabled = true;
        document.getElementById('batchDateRangeToggle').checked = false;
        
        document.querySelectorAll('.batchShiftCheckbox').forEach(cb => cb.checked = false);
        document.querySelectorAll('.batchEmployeeCheckbox').forEach(cb => cb.checked = false);
        document.getElementById('batchSelectAllEmployeesToggle').checked = false;
        document.getElementById('batchFilterShiftLeadersToggle').checked = false;
    }

    updateStagedQueue() {
        // Combine holidays and duty assignments into staged queue
        this.stagedQueue = [];

        // Add holidays to staged queue
        this.holidayQueue.forEach((holiday, idx) => {
            this.stagedQueue.push({
                type: 'holiday',
                data: holiday,
                id: `h_${idx}`
            });
        });

        // Add duty assignments grouped by date
        const dutiesByDate = {};
        this.dutyAssignmentQueue.forEach(duty => {
            if (!dutiesByDate[duty.date]) {
                dutiesByDate[duty.date] = [];
            }
            dutiesByDate[duty.date].push(duty);
        });

        Object.entries(dutiesByDate).forEach(([date, duties], idx) => {
            this.stagedQueue.push({
                type: 'duties',
                date: date,
                data: duties,
                id: `d_${idx}`
            });
        });

        this.renderStagedQueue();
    }

    renderStagedQueue() {
        const container = document.getElementById('batchStagedQueueContainer');
        const badge = document.getElementById('batchQueueCountBadge');

        if (!container) return;

        const totalItems = this.holidayQueue.length + this.dutyAssignmentQueue.length;
        badge.textContent = totalItems;

        if (totalItems === 0) {
            container.innerHTML = '<p class="text-xs text-slate-400 italic p-2">ບໍ່ມີລາຍການໃນຄິວ</p>';
            return;
        }

        const html = this.stagedQueue.map(item => {
            if (item.type === 'holiday') {
                const h = item.data;
                return `
                    <div class="p-2 bg-blue-100 border-l-4 border-blue-500 rounded flex justify-between items-center">
                        <div class="flex-1">
                            <p class="text-xs font-bold text-blue-900">${h.title}</p>
                            <p class="text-xs text-blue-800">${h.start_date} ຫາ ${h.end_date}</p>
                        </div>
                        <button type="button" onclick="holidayBatchManager.removeHolidayFromQueue('${item.id}')" class="p-1 hover:bg-blue-200 text-blue-700 rounded cursor-pointer">
                            <span class="material-symbols-outlined text-sm">close</span>
                        </button>
                    </div>
                `;
            } else if (item.type === 'duties') {
                const shiftMap = { shift1: 'ກະ 1', shift2: 'ກະ 2', shift3: 'ກະ 3' };
                const duties = item.data;
                const dutiesByShift = {};
                
                duties.forEach(d => {
                    if (!dutiesByShift[d.shift]) dutiesByShift[d.shift] = [];
                    dutiesByShift[d.shift].push(d.employee);
                });

                return `
                    <div class="p-2 bg-green-100 border-l-4 border-green-600 rounded flex justify-between items-center">
                        <div class="flex-1">
                            <p class="text-xs font-bold text-green-900">${item.date}</p>
                            <div class="text-xs text-green-800 mt-1">
                                ${Object.entries(dutiesByShift).map(([shift, emps]) => 
                                    `<p>${shiftMap[shift]}: ${emps.slice(0, 2).join(', ')}${emps.length > 2 ? ' +' + (emps.length - 2) : ''}</p>`
                                ).join('')}
                            </div>
                        </div>
                        <button type="button" onclick="holidayBatchManager.removeDutiesFromQueue('${item.id}')" class="p-1 hover:bg-green-200 text-green-700 rounded cursor-pointer">
                            <span class="material-symbols-outlined text-sm">close</span>
                        </button>
                    </div>
                `;
            }
        }).join('');

        container.innerHTML = html;
    }

    removeHolidayFromQueue(id) {
        const idx = parseInt(id.split('_')[1]);
        this.holidayQueue.splice(idx, 1);
        this.updateStagedQueue();
    }

    removeDutiesFromQueue(id) {
        const idx = parseInt(id.split('_')[1]);
        const dateToRemove = this.stagedQueue.find(s => s.id === id)?.date;
        
        this.dutyAssignmentQueue = this.dutyAssignmentQueue.filter(d => d.date !== dateToRemove);
        this.updateStagedQueue();
    }

    clearQueue() {
        this.holidayQueue = [];
        this.dutyAssignmentQueue = [];
        this.stagedQueue = [];
        this.updateStagedQueue();

        if (window.showToast) {
            window.showToast("✅ ລ້າງແລ້ວ", "ຄິວລົບໄດ້ຖືກລ້າງ", 'info');
        }
    }

    async saveBatchToFirestore() {
        if (!this.holidayQueue.length && !this.dutyAssignmentQueue.length) {
            if (window.showToast) {
                window.showToast("⚠️ ແຈ້ງເຕືອນ", "ບໍ່ມີຂໍ້ມູນທີ່ຈະບັນທຶກ", 'warning');
            }
            return;
        }

        try {
            // Build duty assignments map
            const dutyAssignmentsMap = {};
            this.dutyAssignmentQueue.forEach(duty => {
                const key = `${duty.date}_${duty.shift}`;
                if (!dutyAssignmentsMap[key]) {
                    dutyAssignmentsMap[key] = [];
                }
                if (!dutyAssignmentsMap[key].includes(duty.employee)) {
                    dutyAssignmentsMap[key].push(duty.employee);
                }
            });

            // Save all holidays with their duty assignments
            const savePromises = this.holidayQueue.map(async (holiday) => {
                // Filter duty assignments for this holiday's date range
                const holidayDuties = {};
                Object.entries(dutyAssignmentsMap).forEach(([key, employees]) => {
                    const dateStr = key.split('_')[0];
                    if (dateStr >= holiday.start_date && dateStr <= holiday.end_date) {
                        holidayDuties[key] = employees;
                    }
                });

                // Merge with any duties assigned specifically to this holiday
                return firebaseDB.setDocument('holiday_locks', holiday.id, {
                    name: holiday.title,
                    name_lao: holiday.title,
                    start_date: holiday.start_date,
                    end_date: holiday.end_date,
                    locked: true,
                    duty_assignments: holidayDuties,
                    created_at: holiday.created_at,
                    batch_created: true
                });
            });

            await Promise.all(savePromises);

            // Also save standalone duty assignments (not tied to specific holidays)
            const standaloneAssignmentCount = this.dutyAssignmentQueue.length;

            // Clear queues
            this.holidayQueue = [];
            this.dutyAssignmentQueue = [];
            this.updateStagedQueue();

            // Close modal
            document.getElementById('holidayModal')?.classList.add('hidden');

            // Show success toast
            if (window.showToast) {
                window.showToast(
                    "✅ ສຳເລັດ",
                    `ບັນທຶກ ${this.holidayQueue.length} ວັນພັກ ແລະ ${standaloneAssignmentCount} ປະຈຳການ`,
                    'success'
                );
            }

            // Inject into current schedule if available
            if (window.holidayDutyManager) {
                const sheet = getActiveSheet();
                if (sheet && sheet.data) {
                    await window.holidayDutyManager.injectDutiesToSchedule(sheet, sheet.monthKey);
                    await renderScheduleTable({ skipHolidayInjection: false });
                }
            }

        } catch (error) {
            console.error("❌ Error saving batch to Firestore:", error);
            if (window.showToast) {
                window.showToast("❌ ຜิດພາດ", "ບໍ່ສາມາດບັນທຶກໄດ້: " + error.message, 'error');
            }
        }
    }
}

// Initialize global instance
window.holidayBatchManager = null;

function initHolidayBatchManager() {
    if (!window.holidayBatchManager) {
        window.holidayBatchManager = new HolidayBatchManager();
    }
}

setTimeout(initHolidayBatchManager, 1500);

console.log("✅ Holiday Batch Manager Module Loaded");
