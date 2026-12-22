// ================= 🗓️ FEATURE 5: WEEKEND SHIFT ASSIGNMENT BASED ON NEXT WEEK'S SHIFTS 1,2,3 (ADMIN ONLY) =================

class WeekendMappingController {
    constructor() {
        this.db = null;
        this.ready = false;
        this.init();
    }
    
    async init() {
        try {
            this.db = await waitForFirestore();
            this.ready = true;
            this.createWeekendUI();
            console.log("✅ Weekend Mapping Controller initialized");
        } catch (error) {
            console.error("❌ Weekend Mapping init error:", error);
        }
    }
    
    createWeekendUI() {
        if (document.getElementById('weekendMappingPanel')) {
            return;
        }
        
        const weekendUI = `
            <div id="weekendMappingPanel" class="admin-only bg-white rounded-3xl border-2 border-purple-200 shadow-sm p-6 space-y-4 font-lao">
                <div class="flex items-center gap-2 pb-4 border-b border-purple-200">
                    <span class="material-symbols-outlined text-2xl text-purple-600">calendar_today</span>
                    <div>
                        <h3 class="font-bold text-sm text-slate-800">ກໍານົດກະ​ວັນເສົາ-ອາທິດຕາມ​ກະ​ຂອງ​ອາທິດ​ໄປ (ສະເພາະຜູ້ບໍລິຫານ)</h3>
                        <p class="text-xs text-slate-500 mt-0.5">ອ່ານກະ 1, 2, 3 ຂອງອາທິດໄປ ແລະ ກໍານົດໃຫ້ກະວັນເສົາ-ອາທິດປະຈຸບັນ</p>
                    </div>
                </div>
                
                <!-- Inputs -->
                <div class="grid grid-cols-3 gap-3">
                    <div>
                        <label class="block text-xs font-semibold text-slate-600 mb-1.5">ເລືອກກຸ່ມ</label>
                        <select id="weekendGroupSelect" class="w-full border border-slate-200 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-purple-500 outline-none bg-slate-50 focus:bg-white transition">
                            <option value="">-- ເລືອກກຸ່ມ --</option>
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold text-slate-600 mb-1.5">ເດືອນ</label>
                        <input type="month" id="weekendMonthInput" class="w-full border border-slate-200 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-purple-500 outline-none bg-slate-50 focus:bg-white transition" />
                    </div>
                    <div>
                        <label class="block text-xs font-semibold text-slate-600 mb-1.5">ເລືອກວັນເສົາ</label>
                        <input type="date" id="weekendSelectDate" class="w-full border border-slate-200 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-purple-500 outline-none bg-slate-50 focus:bg-white transition" />
                    </div>
                </div>
                
                <!-- Mapping Preview -->
                <div id="weekendMappingPreview" class="p-3 bg-purple-50 rounded-xl border border-purple-200" style="display:none;">
                    <h4 class="font-bold text-xs mb-2 text-slate-700">ຕົວຢ່າງການກໍານົດ:</h4>
                    <div id="weekendMappingContent" class="text-xs text-slate-700 space-y-1"></div>
                </div>
                
                <!-- Action Buttons -->
                <div class="flex gap-2 pt-2">
                    <button id="previewWeekendBtn" type="button" onclick="weekendMappingController.previewWeekendMapping()" class="flex-1 py-2.5 border border-purple-200 text-purple-600 rounded-xl text-xs font-bold hover:bg-purple-50 transition cursor-pointer active:scale-95">
                        <span class="material-symbols-outlined text-sm inline-block mr-1">preview</span>
                        ເບິ່ງລາຍລະອຽດ
                    </button>
                    <button id="applyWeekendBtn" type="button" onclick="weekendMappingController.applyWeekendMapping()" class="flex-1 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold shadow-md transition cursor-pointer active:scale-95">
                        <span class="material-symbols-outlined text-sm inline-block mr-1">check</span>
                        ກໍານົດກະວັນເສົາ-ອາທິດ
                    </button>
                </div>
            </div>
        `;
        
        const adminContainer = document.querySelector('[class*="admin"]');
        if (adminContainer) {
            adminContainer.insertAdjacentHTML('beforeend', weekendUI);
        } else {
            document.body.insertAdjacentHTML('beforeend', weekendUI);
        }
        
        // Set default month
        const today = new Date();
        const monthStr = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0');
        document.getElementById('weekendMonthInput').value = monthStr;
        
        this.populateGroupSelectors();
    }
    
    async populateGroupSelectors() {
        try {
            const groups = await firebaseDB.getAllDocuments('groups');
            const select = document.getElementById('weekendGroupSelect');
            
            if (!select) return;
            
            groups.forEach(grp => {
                const option = document.createElement('option');
                option.value = grp.id;
                option.textContent = grp.name + ` (${(grp.members || []).length} ຄົນ)`;
                select.appendChild(option);
            });
        } catch (error) {
            console.error("❌ Error loading groups:", error);
        }
    }
    
    /**
     * Get the Saturday of the week containing the given date
     */
    getSaturdayOfWeek(date) {
        const d = new Date(date);
        const day = d.getDay();
        const diff = d.getDate() - day + (day === 0 ? -6 : 1) + 5; // Saturday = day 6
        return new Date(d.setDate(diff));
    }
    
    /**
     * Get the Sunday of the week containing the given date
     */
    getSundayOfWeek(date) {
        const d = new Date(date);
        const day = d.getDay();
        const diff = d.getDate() - day + (day === 0 ? 0 : 7);
        return new Date(d.setDate(diff));
    }
    
    /**
     * Format date as YYYY-MM-DD
     */
    formatDate(date) {
        const d = new Date(date);
        return d.getFullYear() + '-' + 
               String(d.getMonth() + 1).padStart(2, '0') + '-' + 
               String(d.getDate()).padStart(2, '0');
    }
    
    async previewWeekendMapping() {
        const selectedDate = document.getElementById('weekendSelectDate')?.value;
        const groupId = document.getElementById('weekendGroupSelect')?.value;
        
        if (!selectedDate || !groupId) {
            if (window.showToast) {
                window.showToast("⚠️ ແຈ້ງເຕືອນ", "ກະລຸນາເລືອກວັນເສົາ ແລະ ກຸ່ມ", 'warning');
            }
            return;
        }
        
        try {
            const mapping = await this.calculateWeekendMapping(selectedDate, groupId);
            this.renderMappingPreview(mapping, selectedDate);
        } catch (error) {
            console.error("❌ Preview error:", error);
            if (window.showToast) {
                window.showToast("❌ ຂໍ້ຜິດພາດ", error.message, 'error');
            }
        }
    }
    
    async calculateWeekendMapping(selectedDate, groupId) {
        const satDate = this.getSaturdayOfWeek(new Date(selectedDate));
        const sunDate = this.getSundayOfWeek(new Date(selectedDate));
        
        const satDateStr = this.formatDate(satDate);
        const sunDateStr = this.formatDate(sunDate);
        
        // Get next week's dates
        const nextWeekMonday = new Date(satDate);
        nextWeekMonday.setDate(nextWeekMonday.getDate() + 2); // Monday of next week
        
        const nextMonday = this.formatDate(nextWeekMonday);
        const nextTuesday = this.formatDate(new Date(nextWeekMonday.getTime() + 24*60*60*1000));
        const nextWednesday = this.formatDate(new Date(nextWeekMonday.getTime() + 2*24*60*60*1000));
        
        // Get this week's schedule
        const monthKey = satDateStr.slice(0, 7);
        const schedules = await firebaseDB.queryDocuments('schedules',
            { field: 'group_id', value: groupId },
            null,
            1000
        );
        
        const thisWeekSchedule = schedules.find(s => (s.month_key || '').includes(monthKey));
        const nextWeekSchedule = schedules.find(s => {
            const nextMonthKey = nextMonday.slice(0, 7);
            return (s.month_key || '').includes(nextMonthKey);
        });
        
        if (!thisWeekSchedule || !nextWeekSchedule) {
            throw new Error("ບໍ່ພົບຕາຕະລາງສຳລັບອາທິດນີ້ ຫຼື ອາທິດໄປ");
        }
        
        // Extract assignments from next week's Shift 1, 2, 3
        const nextWeekData = nextWeekSchedule.data || {};
        
        const nextMonStaff = (nextWeekData[nextMonday]?.shift1 || []).slice(0, 1);
        const nextTueStaff = (nextWeekData[nextTuesday]?.shift2 || []).slice(0, 1);
        const nextWedStaff = (nextWeekData[nextWednesday]?.shift3 || []).slice(0, 1);
        
        return {
            satDate: satDateStr,
            sunDate: sunDateStr,
            satShift1: nextMonStaff,
            satShift2: nextTueStaff,
            satShift3: nextWedStaff,
            sunShift1: nextTueStaff,
            sunShift2: nextWedStaff,
            sunShift3: nextMonStaff,
            nextMonday,
            nextTuesday,
            nextWednesday
        };
    }
    
    renderMappingPreview(mapping, selectedDate) {
        const container = document.getElementById('weekendMappingContent');
        const preview = document.getElementById('weekendMappingPreview');
        
        const html = `
            <div class="space-y-2">
                <p class="font-bold text-purple-700">📅 ${selectedDate}</p>
                <div class="bg-white p-2 rounded border border-purple-300">
                    <p class="text-xs font-semibold">ວັນເສົາ ${mapping.satDate}:</p>
                    <ul class="text-xs text-slate-700 ml-2">
                        <li>ກະ 1 (ມາຈາກ Mon Shift 1): ${mapping.satShift1.join(', ') || 'ບໍ່ມີ'}</li>
                        <li>ກະ 2 (ມາຈາກ Tue Shift 2): ${mapping.satShift2.join(', ') || 'ບໍ່ມີ'}</li>
                        <li>ກະ 3 (ມາຈາກ Wed Shift 3): ${mapping.satShift3.join(', ') || 'ບໍ່ມີ'}</li>
                    </ul>
                </div>
                <div class="bg-white p-2 rounded border border-purple-300">
                    <p class="text-xs font-semibold">ວັນອາທິດ ${mapping.sunDate}:</p>
                    <ul class="text-xs text-slate-700 ml-2">
                        <li>ກະ 1 (ມາຈາກ Tue Shift 2): ${mapping.sunShift1.join(', ') || 'ບໍ່ມີ'}</li>
                        <li>ກະ 2 (ມາຈາກ Wed Shift 3): ${mapping.sunShift2.join(', ') || 'ບໍ່ມີ'}</li>
                        <li>ກະ 3 (ມາຈາກ Mon Shift 1): ${mapping.sunShift3.join(', ') || 'ບໍ່ມີ'}</li>
                    </ul>
                </div>
                <p class="text-[10px] text-slate-500 italic">ອີງໃສ່ກະ 1, 2, 3 ຂອງ Mon-Wed ອາທິດໄປ</p>
            </div>
        `;
        
        container.innerHTML = html;
        preview.style.display = 'block';
        
        // Store for apply
        this.currentMapping = mapping;
    }
    
    async applyWeekendMapping() {
        const selectedDate = document.getElementById('weekendSelectDate')?.value;
        const groupId = document.getElementById('weekendGroupSelect')?.value;
        
        if (!selectedDate || !groupId || !this.currentMapping) {
            if (window.showToast) {
                window.showToast("⚠️ ແຈ້ງເຕືອນ", "ກະລຸນາກົດ 'ເບິ່ງລາຍລະອຽດ' ກ່ອນ", 'warning');
            }
            return;
        }
        
        try {
            const btn = document.getElementById('applyWeekendBtn');
            const originalHtml = btn.innerHTML;
            btn.innerHTML = '<span class="material-symbols-outlined text-sm inline-block mr-1 animate-spin">refresh</span>ກຳລັງກໍານົດ...';
            btn.disabled = true;
            
            const mapping = this.currentMapping;
            
            // Get this week's schedule and update it
            const monthKey = mapping.satDate.slice(0, 7);
            const schedules = await firebaseDB.queryDocuments('schedules',
                { field: 'group_id', value: groupId },
                null,
                1000
            );
            
            const thisWeekSchedule = schedules.find(s => (s.month_key || '').includes(monthKey));
            if (!thisWeekSchedule) throw new Error("ບໍ່ພົບຕາຕະລາງ");
            
            // Update schedule with new weekend assignments
            const updatedData = { ...thisWeekSchedule.data };
            updatedData[mapping.satDate] = {
                ...updatedData[mapping.satDate],
                shift1: mapping.satShift1,
                shift2: mapping.satShift2,
                shift3: mapping.satShift3
            };
            updatedData[mapping.sunDate] = {
                ...updatedData[mapping.sunDate],
                shift1: mapping.sunShift1,
                shift2: mapping.sunShift2,
                shift3: mapping.sunShift3
            };
            
            // Save to Firestore
            await firebaseDB.setDocument('schedules', thisWeekSchedule.id, {
                ...thisWeekSchedule,
                data: updatedData,
                updated_at: new Date()
            });
            
            if (window.showToast) {
                window.showToast("✅ ສຳເລັດ", "ກໍານົດກະວັນເສົາ-ອາທິດສຳເລັດແລ້ວ", 'success');
            }
            
        } catch (error) {
            console.error("❌ Apply error:", error);
            if (window.showToast) {
                window.showToast("❌ ຂໍ້ຜິດພາດ", error.message, 'error');
            }
        } finally {
            const btn = document.getElementById('applyWeekendBtn');
            btn.innerHTML = originalHtml;
            btn.disabled = false;
        }
    }
}

// Initialize global controller
window.weekendMappingController = null;

function initWeekendMapping() {
    if (!window.weekendMappingController) {
        window.weekendMappingController = new WeekendMappingController();
    }
}

setTimeout(initWeekendMapping, 2000);

console.log("✅ Weekend Mapping Controller Module Loaded");
