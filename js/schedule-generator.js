// ================= 🔄 FEATURE 4: AUTO-GENERATE ZIGZAG PATTERN & HOLIDAY DUTY LOCK (ADMIN ONLY) =================

class ScheduleGeneratorController {
    constructor() {
        this.db = null;
        this.ready = false;
        this.selectedHolidays = [];
        this.lockedAssignments = {}; // { 'YYYY-MM-DD_shift1': ['name1', 'name2'] }
        this.init();
    }
    
    async init() {
        try {
            this.db = await waitForFirestore();
            this.ready = true;
            this.createGeneratorUI();
            console.log("✅ Schedule Generator Controller initialized");
        } catch (error) {
            console.error("❌ Schedule Generator init error:", error);
        }
    }
    
    createGeneratorUI() {
        if (document.getElementById('scheduleGeneratorPanel')) {
            return;
        }
        
        const generatorUI = `
            <div id="scheduleGeneratorPanel" class="admin-only bg-white rounded-3xl border-2 border-blue-200 shadow-sm p-6 space-y-4 font-lao">
                <div class="flex items-center gap-2 pb-4 border-b border-blue-200">
                    <span class="material-symbols-outlined text-2xl text-blue-600">auto_awesome</span>
                    <div>
                        <h3 class="font-bold text-sm text-slate-800">ສະໂມສາປະຈຳການອັດຕະໂນມັດ (ສະເພາະຜູ້ບໍລິຫານ)</h3>
                        <p class="text-xs text-slate-500 mt-0.5">ສະໂມສາ Zigzag, ກຳນົດວັນພັກ, ແລະ ລ໊ອກການປະຈຳການ</p>
                    </div>
                </div>
                
                <!-- Tab Buttons -->
                <div class="flex gap-2 border-b border-slate-200">
                    <button id="genZigzagTabBtn" type="button" onclick="scheduleGeneratorController.switchTab('zigzag')" class="px-4 py-2 font-semibold text-sm border-b-2 border-brand-red text-brand-red cursor-pointer active-tab">
                        <span class="material-symbols-outlined text-sm inline-block mr-1">zig_zag</span>
                        ສະໂມສາ Zigzag
                    </button>
                    <button id="genHolidayTabBtn" type="button" onclick="scheduleGeneratorController.switchTab('holiday')" class="px-4 py-2 font-semibold text-sm text-slate-600 border-b-2 border-transparent hover:text-slate-800 cursor-pointer">
                        <span class="material-symbols-outlined text-sm inline-block mr-1">lock</span>
                        ລ໊ອກວັນພັກ
                    </button>
                </div>
                
                <!-- ZIGZAG GENERATOR TAB -->
                <div id="genZigzagTab" class="space-y-4">
                    <div class="grid grid-cols-2 gap-4">
                        <div>
                            <label class="block text-xs font-semibold text-slate-600 mb-1.5">ເລືອກກຸ່ມ</label>
                            <select id="genGroupSelect" class="w-full border border-slate-200 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none bg-slate-50 focus:bg-white transition">
                                <option value="">-- ເລືອກກຸ່ມ --</option>
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-600 mb-1.5">ເດືອນເລີ່ມຕົ້ນ</label>
                            <input type="month" id="genStartMonthInput" class="w-full border border-slate-200 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none bg-slate-50 focus:bg-white transition" />
                        </div>
                    </div>
                    
                    <div>
                        <label class="block text-xs font-semibold text-slate-600 mb-1.5">ເລືອກ Shift 1 ສຳລັບ Week 1 (ເປັນໄລຍະ baseline)</label>
                        <div id="week1ShiftSelectors" class="space-y-2 p-3 bg-blue-50 rounded-xl border border-blue-200"></div>
                    </div>
                    
                    <div class="flex gap-2 pt-2">
                        <button id="genZigzagBtn" type="button" onclick="scheduleGeneratorController.generateZigzag()" class="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md transition cursor-pointer active:scale-95">
                            <span class="material-symbols-outlined text-sm inline-block mr-1">play_arrow</span>
                            ສະໂມສາ Zigzag
                        </button>
                        <button id="previewZigzagBtn" type="button" onclick="scheduleGeneratorController.previewZigzag()" class="flex-1 py-2.5 border border-blue-200 text-blue-600 rounded-xl text-xs font-bold hover:bg-blue-50 transition cursor-pointer active:scale-95">
                            <span class="material-symbols-outlined text-sm inline-block mr-1">preview</span>
                            ເບິ່ງລາຍລະອຽດ
                        </button>
                    </div>
                </div>
                
                <!-- HOLIDAY LOCK TAB -->
                <div id="genHolidayTab" class="space-y-4" style="display:none;">
                    <div class="grid grid-cols-2 gap-4">
                        <div>
                            <label class="block text-xs font-semibold text-slate-600 mb-1.5">ເລືອກວັນເລີ່ມຕົ້ນວັນພັກ</label>
                            <input type="date" id="generatorHolidayStartDateInput" class="w-full border border-slate-200 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-green-500 outline-none bg-slate-50 focus:bg-white transition" />
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-600 mb-1.5">ເລືອກວັນສິ້ນສຸດວັນພັກ</label>
                            <input type="date" id="generatorHolidayEndDateInput" class="w-full border border-slate-200 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-green-500 outline-none bg-slate-50 focus:bg-white transition" />
                        </div>
                    </div>
                    
                    <div>
                        <label class="block text-xs font-semibold text-slate-600 mb-1.5">ກຳນົດພະນັກງານ ແລະ ກະຕໍ່າ ສຳລັບວັນພັກ</label>
                        <div id="holidayStaffSelectors" class="space-y-2 p-3 bg-green-50 rounded-xl border border-green-200 max-h-48 overflow-y-auto"></div>
                    </div>
                    
                    <div class="flex gap-2 pt-2">
                        <button id="lockHolidayBtn" type="button" onclick="scheduleGeneratorController.lockHolidayAssignments()" class="flex-1 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-xl text-xs font-bold shadow-md transition cursor-pointer active:scale-95">
                            <span class="material-symbols-outlined text-sm inline-block mr-1">lock</span>
                            ລ໊ອກວັນພັກ
                        </button>
                        <button id="viewLockedHolidaysBtn" type="button" onclick="scheduleGeneratorController.viewLockedHolidays()" class="flex-1 py-2.5 border border-green-200 text-green-600 rounded-xl text-xs font-bold hover:bg-green-50 transition cursor-pointer active:scale-95">
                            <span class="material-symbols-outlined text-sm inline-block mr-1">view_list</span>
                            ເບິ່ງລາຍການລ໊ອກ
                        </button>
                    </div>
                    
                    <!-- Holiday Injection into Monthly Schedule -->
                    <div class="pt-3 mt-3 border-t border-green-200 space-y-3">
                        <div class="flex items-center gap-2 pb-2">
                            <span class="material-symbols-outlined text-base text-green-600">event_note</span>
                            <label class="flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
                                <input type="checkbox" id="holidayInjectToggle" class="rounded h-4 w-4 text-green-600 focus:ring-green-600">
                                <span>ແຊກເຂົ້າວັນພັກລົງໃນຕາຕະລາງເດືອນ (Inject into Monthly Schedule)</span>
                            </label>
                        </div>
                        
                        <div id="holidayInjectContainer" style="display:none;" class="space-y-2">
                            <div>
                                <label class="block text-xs font-semibold text-slate-600 mb-1.5">ເລືອກເດືອນ ແລະ ກຸ່ມ</label>
                                <div class="grid grid-cols-2 gap-2">
                                    <select id="injectMonthSelect" class="border border-slate-200 rounded-lg p-2 text-xs bg-slate-50 focus:ring-2 focus:ring-green-500 outline-none focus:bg-white">
                                        <option value="">-- ເລືອກເດືອນ --</option>
                                    </select>
                                    <select id="injectGroupSelect" class="border border-slate-200 rounded-lg p-2 text-xs bg-slate-50 focus:ring-2 focus:ring-green-500 outline-none focus:bg-white">
                                        <option value="">-- ເລືອກກຸ່ມ --</option>
                                    </select>
                                </div>
                            </div>
                            <button id="injectHolidayBtn" type="button" onclick="scheduleGeneratorController.injectHolidaysToSchedule()" class="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md transition cursor-pointer active:scale-95">
                                <span class="material-symbols-outlined text-sm inline-block mr-1">publish</span>
                                ແຊກວັນພັກລົງໃນຕາຕະລາງ
                            </button>
                        </div>
                    </div>
                    
                    <!-- Locked Holidays List -->
                    <div id="lockedHolidaysList" class="mt-3 p-3 bg-green-50 rounded-xl border border-green-200 max-h-32 overflow-y-auto" style="display:none;">
                        <h4 class="font-bold text-xs mb-2">ລາຍການວັນພັກທີ່ລ໊ອກໄວ້:</h4>
                        <div id="lockedHolidaysContent" class="text-xs text-slate-700 space-y-1"></div>
                    </div>
                </div>
            </div>
        `;
        
        const adminContainer = document.querySelector('[class*="admin"]');
        if (adminContainer) {
            adminContainer.insertAdjacentHTML('beforeend', generatorUI);
        } else {
            document.body.insertAdjacentHTML('beforeend', generatorUI);
        }
        
        // Set default month to current
        const today = new Date();
        const monthStr = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0');
        document.getElementById('genStartMonthInput').value = monthStr;
        
        this.populateGroupSelectors();
        this.loadHolidayDates();
    }
    
    switchTab(tab) {
        document.getElementById('genZigzagTab').style.display = tab === 'zigzag' ? 'block' : 'none';
        document.getElementById('genHolidayTab').style.display = tab === 'holiday' ? 'block' : 'none';
        
        document.getElementById('genZigzagTabBtn').classList.toggle('active-tab', tab === 'zigzag');
        document.getElementById('genHolidayTabBtn').classList.toggle('active-tab', tab === 'holiday');
    }
    
    async populateGroupSelectors() {
        try {
            const groups = await firebaseDB.getAllDocuments('groups');
            const select = document.getElementById('genGroupSelect');
            
            if (!select) return;
            
            groups.forEach(grp => {
                const option = document.createElement('option');
                option.value = grp.id;
                option.textContent = grp.name + ` (${(grp.members || []).length} ຄົນ)`;
                select.appendChild(option);
            });
            
            // Load week1 selectors when group is selected
            select.addEventListener('change', () => this.loadWeek1Selectors());
        } catch (error) {
            console.error("❌ Error loading groups:", error);
        }
    }
    
    async loadWeek1Selectors() {
        const groupId = document.getElementById('genGroupSelect')?.value;
        if (!groupId) return;
        
        try {
            const group = await firebaseDB.getDocument('groups', groupId);
            if (!group || !group.members) return;
            
            const container = document.getElementById('week1ShiftSelectors');
            container.innerHTML = '';
            
            // Create selector for Monday to Thursday (Week 1 Shift 1)
            const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday'];
            days.forEach((day, idx) => {
                const div = document.createElement('div');
                div.innerHTML = `
                    <label class="block text-xs font-semibold text-slate-600 mb-1">${day}</label>
                    <select class="week1-shift-select w-full border border-blue-300 rounded-lg p-2 text-xs bg-white">
                        <option value="">-- ເລືອກພະນັກງານ --</option>
                        ${group.members.map(m => `<option value="${m}">${m}</option>`).join('')}
                    </select>
                `;
                container.appendChild(div);
            });
        } catch (error) {
            console.error("❌ Error loading week 1 selectors:", error);
        }
    }
    
    async loadHolidayDates() {
        try {
            const metadata = await firebaseDB.getDocument('app_metadata', 'config');
            if (!metadata || !metadata.special_holiday_ranges) return;
            
            const container = document.getElementById('holidayStaffSelectors');
            if (!container) return;
            
            // Create staff selector for each holiday date
            const groups = await firebaseDB.getAllDocuments('groups');
            const allStaff = new Set();
            groups.forEach(g => {
                (g.members || []).forEach(m => allStaff.add(m));
            });
            
            const html = Array.from(allStaff).map(staff => `
                <label class="flex items-center gap-2 p-2 hover:bg-white rounded cursor-pointer text-xs">
                    <input type="checkbox" class="holiday-staff-checkbox rounded text-green-600 focus:ring-green-600 h-4 w-4" value="${staff}">
                    <span>${staff}</span>
                </label>
            `).join('');
            
            container.innerHTML = html;
            
            // Setup holiday injection UI
            this.setupHolidayInjectionUI(groups);
        } catch (error) {
            console.error("❌ Error loading holiday dates:", error);
        }
    }
    
    setupHolidayInjectionUI(groups) {
        const toggle = document.getElementById('holidayInjectToggle');
        const container = document.getElementById('holidayInjectContainer');
        const monthSelect = document.getElementById('injectMonthSelect');
        const groupSelect = document.getElementById('injectGroupSelect');
        
        if (!toggle || !container) return;
        
        // Populate month select (current month + next 11 months)
        const today = new Date();
        for (let i = 0; i < 12; i++) {
            const d = new Date(today.getFullYear(), today.getMonth() + i, 1);
            const monthStr = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
            const monthLabel = d.toLocaleDateString('lo-LA', { year: 'numeric', month: 'long' });
            const option = document.createElement('option');
            option.value = monthStr;
            option.textContent = monthLabel;
            monthSelect.appendChild(option);
        }
        
        // Populate group select
        groups.forEach(grp => {
            const option = document.createElement('option');
            option.value = grp.id;
            option.textContent = grp.name + ` (${(grp.members || []).length} ຄົນ)`;
            groupSelect.appendChild(option);
        });
        
        // Toggle injection UI visibility
        toggle.addEventListener('change', function() {
            container.style.display = this.checked ? 'block' : 'none';
        });
    }
    
    async injectHolidaysToSchedule() {
        const monthKey = document.getElementById('injectMonthSelect')?.value;
        const groupId = document.getElementById('injectGroupSelect')?.value;
        
        if (!monthKey || !groupId) {
            if (window.showToast) {
                window.showToast("⚠️ ແຈ້ງເຕືອນ", "ກະລຸນາເລືອກເດືອນ ແລະ ກຸ່ມ", 'warning');
            }
            return;
        }
        
        try {
            const btn = document.getElementById('injectHolidayBtn');
            btn.innerHTML = '<span class="material-symbols-outlined text-sm inline-block mr-1 animate-spin">refresh</span>ກຳລັງແຊກ...';
            btn.disabled = true;
            
            // Get locked holidays
            const holidays = await firebaseDB.queryDocuments('holiday_locks', 
                { field: 'locked', value: true }
            );
            
            if (holidays.length === 0) {
                throw new Error("ບໍ່ມີວັນພັກທີ່ລ໊ອກໂຕະ");
            }
            
            // Get schedule sheet
            const sheet = await firebaseDB.getDocument('schedules', groupId + '_' + monthKey);
            if (!sheet) {
                throw new Error("ບໍ່ພົບຕາຕະລາງປະຈຳການ");
            }
            
            // Inject holiday markers into schedule
            let injectedCount = 0;
            holidays.forEach(holiday => {
                const startDate = new Date(holiday.start_date);
                const endDate = new Date(holiday.end_date);
                
                for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
                    const dateStr = d.toISOString().split('T')[0];
                    if (dateStr.startsWith(monthKey)) {
                        if (!sheet.data) sheet.data = {};
                        if (!sheet.data[dateStr]) sheet.data[dateStr] = { shift1: [], shift2: [], shift3: [] };
                        
                        // Mark as holiday (add holiday metadata)
                        sheet.data[dateStr]._is_holiday = true;
                        sheet.data[dateStr]._holiday_name = holiday.name_lao || 'ວັນພັກ';
                        
                        // Apply locked assignments if any
                        (holiday.locked_staff || []).forEach(staff => {
                            const shift = holiday.assigned_shift || 'OFF';
                            if (shift !== 'OFF') {
                                sheet.data[dateStr][shift] = sheet.data[dateStr][shift] || [];
                                if (!sheet.data[dateStr][shift].includes(staff)) {
                                    sheet.data[dateStr][shift].push(staff);
                                }
                            }
                        });
                        
                        injectedCount++;
                    }
                }
            });
            
            // Save updated schedule
            await firebaseDB.setDocument('schedules', sheet.id, sheet);
            
            if (window.showToast) {
                window.showToast("✅ ສຳເລັດ", "ແຊກວັນພັກ " + injectedCount + " ມື້ ລົງໃນຕາຕະລາງ", 'success');
            }
            
            // Refresh schedule view if visible
            if (typeof window.loadScheduleTab === 'function') {
                window.loadScheduleTab(monthKey);
            }
            
            btn.innerHTML = '<span class="material-symbols-outlined text-sm inline-block mr-1">publish</span>ແຊກວັນພັກລົງໃນຕາຕະລາງ';
            btn.disabled = false;
        } catch (error) {
            console.error("❌ Holiday injection error:", error);
            if (window.showToast) {
                window.showToast("❌ ຜິດພາດ", error.message || "ບໍ່ສາມາດແຊກວັນພັກໄດ້", 'error');
            }
            const btn = document.getElementById('injectHolidayBtn');
            if (btn) {
                btn.innerHTML = '<span class="material-symbols-outlined text-sm inline-block mr-1">publish</span>ແຊກວັນພັກລົງໃນຕາຕະລາງ';
                btn.disabled = false;
            }
        }
    }
    
    async generateZigzag() {
        const groupId = document.getElementById('genGroupSelect')?.value;
        const startMonth = document.getElementById('genStartMonthInput')?.value;
        
        if (!groupId || !startMonth) {
            if (window.showToast) {
                window.showToast("⚠️ ແຈ້ງເຕືອນ", "ກະລຸນາເລືອກກຸ່ມ ແລະ ເດືອນ", 'warning');
            }
            return;
        }
        
        try {
            const btn = document.getElementById('genZigzagBtn');
            const originalHtml = btn.innerHTML;
            btn.innerHTML = '<span class="material-symbols-outlined text-sm inline-block mr-1 animate-spin">refresh</span>ກຳລັງສະໂມສາ...';
            btn.disabled = true;
            
            // Get group members
            const group = await firebaseDB.getDocument('groups', groupId);
            if (!group) throw new Error("ບໍ່ພົບກຸ່ມ");
            
            // Get Week 1 selections
            const week1Selects = document.querySelectorAll('.week1-shift-select');
            const week1Assignments = Array.from(week1Selects).map(s => s.value).filter(Boolean);
            
            if (week1Assignments.length === 0) {
                throw new Error("ກະລຸນາກໍານົດພະນັກງານສຳລັບ Week 1 Shift 1");
            }
            
            // Generate zigzag for the month
            const monthKey = startMonth;
            const [year, month] = monthKey.split('-');
            const generatedSchedule = this.generateZigzagPattern(group.members, week1Assignments, parseInt(year), parseInt(month));
            
            // Save to Firestore
            const scheduleId = `SCHED_${groupId}_${monthKey}`;
            const success = await firebaseDB.setDocument('schedules', scheduleId, {
                id: scheduleId,
                month_key: monthKey,
                group_id: groupId,
                data: generatedSchedule,
                created_at: new Date(),
                generated: true
            });
            
            if (success) {
                if (window.showToast) {
                    window.showToast("✅ ສຳເລັດ", "ສະໂມສາ Zigzag ສຳເລັດແລ້ວ", 'success');
                }
            }
            
        } catch (error) {
            console.error("❌ Generation error:", error);
            if (window.showToast) {
                window.showToast("❌ ຂໍ້ຜິດພາດ", error.message, 'error');
            }
        } finally {
            const btn = document.getElementById('genZigzagBtn');
            btn.innerHTML = originalHtml;
            btn.disabled = false;
        }
    }
    
    generateZigzagPattern(groupMembers, week1Assignments, year, month) {
        // Simple zigzag: rotate through members
        const daysInMonth = new Date(year, month, 0).getDate();
        const schedule = {};
        
        // 17-person technical team zigzag
        // Assuming 3 people per shift, 17 people total
        // Week 1: manual assignment
        // Week 2-4: rotate through all members
        
        const daysPerWeek = 7;
        let memberIndex = 0;
        
        for (let day = 1; day <= daysInMonth; day++) {
            const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const date = new Date(year, month - 1, day);
            const dayOfWeek = date.getUTCDay();
            const isWeekend = (dayOfWeek === 0 || dayOfWeek === 6);
            
            // Week 1 (days 1-7): use manual assignments
            if (day <= 7) {
                schedule[dateStr] = {
                    isWeekend: isWeekend,
                    shift1: week1Assignments.length > 0 ? [week1Assignments[0]] : [],
                    shift2: week1Assignments.length > 1 ? [week1Assignments[1]] : [],
                    shift3: week1Assignments.length > 2 ? [week1Assignments[2]] : []
                };
            } else {
                // Weeks 2-4: rotate through all members
                const shift1 = groupMembers[memberIndex % groupMembers.length];
                const shift2 = groupMembers[(memberIndex + 1) % groupMembers.length];
                const shift3 = groupMembers[(memberIndex + 2) % groupMembers.length];
                
                schedule[dateStr] = {
                    isWeekend: isWeekend,
                    shift1: [shift1],
                    shift2: [shift2],
                    shift3: [shift3]
                };
                
                memberIndex++;
            }
        }
        
        return schedule;
    }
    
    previewZigzag() {
        if (window.showToast) {
            window.showToast("ℹ️ ຂໍ້ມູນ", "ກະລຸນາກົດ 'ສະໂມສາ Zigzag' ເພື່ອເບິ່ງລາຍລະອຽດ", 'info');
        }
    }
    
    async lockHolidayAssignments() {
        const startDate = document.getElementById('generatorHolidayStartDateInput')?.value;
        const endDate = document.getElementById('generatorHolidayEndDateInput')?.value;
        
        if (!startDate || !endDate) {
            if (window.showToast) {
                window.showToast("⚠️ ແຈ້ງເຕືອນ", "ກະລຸນາກໍານົດວັນເລີ່ມຕົ້ນ ແລະ ສິ້ນສຸດ", 'warning');
            }
            return;
        }
        
        try {
            const selectedStaff = Array.from(document.querySelectorAll('.holiday-staff-checkbox:checked')).map(c => c.value);
            
            if (selectedStaff.length === 0) {
                throw new Error("ກະລຸນາເລືອກພະນັກງານ");
            }
            
            // Save holiday locks
            const batch = this.db.batch();
            const dateStart = new Date(startDate);
            const dateEnd = new Date(endDate);
            
            for (let d = new Date(dateStart); d <= dateEnd; d.setDate(d.getDate() + 1)) {
                const dateKey = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
                
                selectedStaff.forEach(staff => {
                    const lockId = `HOLIDAY_${dateKey}_${staff.replace(/\s+/g, '_')}`;
                    const docRef = this.db.collection('holiday_locks').doc(lockId);
                    batch.set(docRef, {
                        name_lao: staff,
                        start_date: startDate,
                        end_date: endDate,
                        locked: true,
                        created_at: new Date()
                    });
                });
            }
            
            await batch.commit();
            
            if (window.showToast) {
                window.showToast("✅ ສຳເລັດ", "ລ໊ອກວັນພັກສຳເລັດແລ້ວ", 'success');
            }
            
            this.viewLockedHolidays();
            
        } catch (error) {
            console.error("❌ Holiday lock error:", error);
            if (window.showToast) {
                window.showToast("❌ ຂໍ້ຜິດພາດ", error.message, 'error');
            }
        }
    }
    
    async viewLockedHolidays() {
        try {
            const holidays = await firebaseDB.queryDocuments('holiday_locks', 
                { field: 'locked', value: true }
            );
            
            const container = document.getElementById('lockedHolidaysContent');
            const listDiv = document.getElementById('lockedHolidaysList');
            
            if (holidays.length === 0) {
                container.innerHTML = '<p class="text-slate-500">ຍັງບໍ່ມີວັນພັກທີ່ລ໊ອກ</p>';
            } else {
                container.innerHTML = holidays.map(h => 
                    `<p>📌 ${h.name_lao} (${h.start_date} ຫາ ${h.end_date})</p>`
                ).join('');
            }
            
            listDiv.style.display = 'block';
            
        } catch (error) {
            console.error("❌ Error viewing holidays:", error);
        }
    }
}

// Initialize global controller
window.scheduleGeneratorController = null;

function initScheduleGenerator() {
    if (!window.scheduleGeneratorController) {
        window.scheduleGeneratorController = new ScheduleGeneratorController();
    }
}

setTimeout(initScheduleGenerator, 1500);

console.log("✅ Schedule Generator Controller Module Loaded");
