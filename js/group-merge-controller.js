// ================= 👥 FEATURE 3: MERGE TWO SCHEDULED GROUPS INTO UNIFIED TABLE (ADMIN ONLY) =================

class GroupMergeController {
    constructor() {
        this.db = null;
        this.ready = false;
        this.selectedGroups = { group1: null, group2: null };
        this.mergedScheduleData = {};
        this.init();
    }
    
    async init() {
        try {
            this.db = await waitForFirestore();
            this.ready = true;
            this.createMergeUI();
            console.log("✅ Group Merge Controller initialized");
        } catch (error) {
            console.error("❌ Group Merge Controller init error:", error);
        }
    }
    
    createMergeUI() {
        // Check if already exists
        if (document.getElementById('groupMergePanel')) {
            return;
        }
        
        // Find or create admin panel
        const adminPanels = document.querySelector('[class*="admin-only"]') || document.querySelector('[class*="admin-panel"]');
        if (!adminPanels) {
            console.warn("⚠️ Admin panel not found, skipping group merge UI");
            return;
        }
        
        const mergeUI = `
            <div id="groupMergePanel" class="admin-only bg-white rounded-3xl border-2 border-slate-200 p-6 shadow-sm space-y-4 font-lao">
                <div class="flex items-center gap-2 pb-4 border-b border-slate-200">
                    <span class="material-symbols-outlined text-2xl text-brand-red">merge</span>
                    <div>
                        <h3 class="font-bold text-sm text-slate-800">ລວມກຸ່ມໄວ້ໃນຕາຕະລາງດຽວ (ສະເພາະຜູ້ບໍລິຫານ)</h3>
                        <p class="text-xs text-slate-500 mt-0.5">ເລືອກສອງກຸ່ມ ແລະເບິ່งຕາຕະລາງລວມໂດຍບໍ່ມີການສະຫຼັບໃຈ</p>
                    </div>
                </div>
                
                <div class="grid grid-cols-2 gap-4">
                    <!-- Group 1 Selector -->
                    <div>
                        <label class="block text-xs font-semibold text-slate-600 mb-1.5">ກຸ່ມທີ 1</label>
                        <select id="mergeGroupSelect1" class="w-full border border-slate-200 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-brand-red outline-none bg-slate-50 focus:bg-white transition">
                            <option value="">-- ເລືອກກຸ່ມ --</option>
                        </select>
                    </div>
                    
                    <!-- Group 2 Selector -->
                    <div>
                        <label class="block text-xs font-semibold text-slate-600 mb-1.5">ກຸ່ມທີ 2</label>
                        <select id="mergeGroupSelect2" class="w-full border border-slate-200 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-brand-red outline-none bg-slate-50 focus:bg-white transition">
                            <option value="">-- ເລືອກກຸ່ມ --</option>
                        </select>
                    </div>
                </div>
                
                <!-- Month Selector -->
                <div>
                    <label class="block text-xs font-semibold text-slate-600 mb-1.5">ເດືອນທີ່ຕ້ອງການ</label>
                    <input type="month" id="mergeMonthInput" class="w-full border border-slate-200 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-brand-red outline-none bg-slate-50 focus:bg-white transition" />
                </div>
                
                <!-- Action Buttons -->
                <div class="flex gap-2 pt-2">
                    <button id="mergeGroupsBtn" type="button" onclick="groupMergeController.mergeAndView()" class="flex-1 py-2.5 bg-brand-red hover:bg-brand-red-dark text-white rounded-xl text-xs font-bold shadow-md transition cursor-pointer active:scale-95">
                        <span class="material-symbols-outlined text-sm inline-block mr-1">merge</span>
                        ລວມ ແລະ ເບິ່ງ
                    </button>
                    <button id="saveMergeBtn" type="button" onclick="groupMergeController.saveMergedSchedule()" class="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md transition cursor-pointer active:scale-95" style="display:none;">
                        <span class="material-symbols-outlined text-sm inline-block mr-1">save</span>
                        ບັນທຶກ
                    </button>
                    <button id="closeMergeBtn" type="button" onclick="groupMergeController.closeMergeView()" class="flex-1 py-2.5 border border-slate-200 hover:bg-slate-50 rounded-xl text-xs font-semibold text-slate-600 transition cursor-pointer active:scale-95">
                        ປິດ
                    </button>
                </div>
                
                <!-- Merged View Container (Hidden initially) -->
                <div id="mergedScheduleViewContainer" style="display:none;" class="mt-4 pt-4 border-t border-slate-200">
                    <div class="flex justify-between items-center mb-3">
                        <h4 class="font-bold text-sm text-slate-800">ຕາຕະລາງລວມ</h4>
                        <button id="exportMergeBtn" type="button" onclick="groupMergeController.exportMergedSchedule()" class="px-3 py-1 bg-blue-50 text-blue-700 text-xs font-bold rounded-lg hover:bg-blue-100 transition cursor-pointer">
                            <span class="material-symbols-outlined text-sm inline-block mr-0.5">download</span>
                            ດາວໂຫຼດ
                        </button>
                    </div>
                    <div id="mergedScheduleContent" class="bg-slate-50 rounded-xl p-3 overflow-x-auto max-h-96 border border-slate-200">
                        <!-- Merged schedule table will be rendered here -->
                    </div>
                </div>
            </div>
        `;
        
        // Insert merge UI into admin panel area
        const adminContainer = document.querySelector('[class*="admin"]');
        if (adminContainer) {
            adminContainer.insertAdjacentHTML('beforeend', mergeUI);
        } else {
            document.body.insertAdjacentHTML('beforeend', mergeUI);
        }
        
        // Populate group selectors
        this.populateGroupSelectors();
        
        // Set default month to current month
        const today = new Date();
        const monthStr = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0');
        document.getElementById('mergeMonthInput').value = monthStr;
    }
    
    async populateGroupSelectors() {
        try {
            const groups = await firebaseDB.getAllDocuments('groups');
            
            const select1 = document.getElementById('mergeGroupSelect1');
            const select2 = document.getElementById('mergeGroupSelect2');
            
            if (!select1 || !select2) return;
            
            groups.forEach(grp => {
                const option1 = document.createElement('option');
                option1.value = grp.id;
                option1.textContent = grp.name + ` (${(grp.members || []).length} ຄົນ)`;
                select1.appendChild(option1);
                
                const option2 = document.createElement('option');
                option2.value = grp.id;
                option2.textContent = grp.name + ` (${(grp.members || []).length} ຄົນ)`;
                select2.appendChild(option2);
            });
        } catch (error) {
            console.error("❌ Error populating group selectors:", error);
        }
    }
    
    async mergeAndView() {
        const group1Id = document.getElementById('mergeGroupSelect1')?.value;
        const group2Id = document.getElementById('mergeGroupSelect2')?.value;
        const monthInput = document.getElementById('mergeMonthInput')?.value;
        
        if (!group1Id || !group2Id || !monthInput) {
            if (window.showToast) {
                window.showToast("⚠️ ແຈ້ງເຕືອນ", "ກະລຸນາເລືອກສອງກຸ່ມ ແລະ ເດືອນ", 'warning');
            }
            return;
        }
        
        if (group1Id === group2Id) {
            if (window.showToast) {
                window.showToast("⚠️ ແຈ້ງເຕືອນ", "ກະລຸນາເລືອກກຸ່ມທີ່ແຕກຕ່າງກັນ", 'warning');
            }
            return;
        }
        
        try {
            // Show loading state
            const mergeBtn = document.getElementById('mergeGroupsBtn');
            const originalText = mergeBtn.innerHTML;
            mergeBtn.innerHTML = '<span class="material-symbols-outlined text-sm inline-block mr-1 animate-spin">refresh</span>ກຳລັງໂຫຼດ...';
            mergeBtn.disabled = true;
            
            // Fetch both schedules
            const monthKey = monthInput;
            const schedules = await firebaseDB.queryDocuments('schedules', 
                null, // No where clause - we'll filter manually
                null,
                1000
            );
            
            const schedule1 = schedules.find(s => s.group_id === group1Id && (s.month_key || '').includes(monthKey));
            const schedule2 = schedules.find(s => s.group_id === group2Id && (s.month_key || '').includes(monthKey));
            
            if (!schedule1 || !schedule2) {
                throw new Error("ບໍ່ພົບຕາຕະລາງສຳລັບກຸ່ມທີ່ເລືອກ");
            }
            
            // Merge schedules
            this.mergedScheduleData = this.mergeSchedules(schedule1, schedule2);
            
            // Render merged view
            this.renderMergedScheduleView(schedule1, schedule2);
            
            // Show merged view container
            document.getElementById('mergedScheduleViewContainer').style.display = 'block';
            document.getElementById('saveMergeBtn').style.display = 'inline-block';
            
            if (window.showToast) {
                window.showToast("✅ ສຳເລັດ", "ລວມຕາຕະລາງສຳເລັດແລ້ວ", 'success');
            }
            
        } catch (error) {
            console.error("❌ Merge error:", error);
            if (window.showToast) {
                window.showToast("❌ ຂໍ້ຜິດພາດ", error.message || "ເກີດຂໍ້ຜິດພາດໃນການລວມ", 'error');
            }
        } finally {
            const mergeBtn = document.getElementById('mergeGroupsBtn');
            mergeBtn.innerHTML = originalText;
            mergeBtn.disabled = false;
        }
    }
    
    mergeSchedules(schedule1, schedule2) {
        // Combine schedule data, with schedule1 taking precedence
        const merged = { ...schedule2.data };
        Object.assign(merged, schedule1.data);
        return merged;
    }
    
    async renderMergedScheduleView(schedule1, schedule2) {
        const contentDiv = document.getElementById('mergedScheduleContent');
        if (!contentDiv) return;
        
        // Get group info
        const group1 = await firebaseDB.getDocument('groups', schedule1.group_id);
        const group2 = await firebaseDB.getDocument('groups', schedule2.group_id);
        
        // Create a simplified HTML table
        let tableHtml = `
            <div class="text-xs font-lao">
                <div class="mb-3 pb-2 border-b border-slate-300">
                    <p class="font-bold text-slate-700">ກຸ່ມທີ 1: ${group1?.name || schedule1.group_id}</p>
                    <p class="text-slate-600">ສະມາຊິກ: ${(group1?.members || []).join(', ')}</p>
                </div>
                <div class="mb-3 pb-2 border-b border-slate-300">
                    <p class="font-bold text-slate-700">ກຸ່ມທີ 2: ${group2?.name || schedule2.group_id}</p>
                    <p class="text-slate-600">ສະມາຊິກ: ${(group2?.members || []).join(', ')}</p>
                </div>
                <div class="mt-3">
                    <p class="font-bold text-slate-700 mb-2">ສະຫຼຸບການປະຈຳການຮວມ:</p>
                    <table class="w-full border-collapse border border-slate-300 text-xs">
                        <thead>
                            <tr class="bg-slate-100">
                                <th class="border border-slate-300 p-1">ວັນທີ່</th>
                                <th class="border border-slate-300 p-1">ກະ 1</th>
                                <th class="border border-slate-300 p-1">ກະ 2</th>
                                <th class="border border-slate-300 p-1">ກະ 3</th>
                            </tr>
                        </thead>
                        <tbody>
        `;
        
        // Add first 10 days of merged schedule as preview
        const days = Object.keys(this.mergedScheduleData).sort().slice(0, 10);
        days.forEach(date => {
            const dayData = this.mergedScheduleData[date];
            tableHtml += `
                <tr>
                    <td class="border border-slate-300 p-1 font-bold">${date}</td>
                    <td class="border border-slate-300 p-1 text-center">${(dayData.shift1 || []).join(', ') || '-'}</td>
                    <td class="border border-slate-300 p-1 text-center">${(dayData.shift2 || []).join(', ') || '-'}</td>
                    <td class="border border-slate-300 p-1 text-center">${(dayData.shift3 || []).join(', ') || '-'}</td>
                </tr>
            `;
        });
        
        tableHtml += `
                        </tbody>
                    </table>
                    <p class="text-slate-500 mt-2 italic">ສະແດງ 10 ວັນທຳອິດ ຂອງເດືອນ... ກົດ "ດາວໂຫຼດ" ເພື່ອເບິ່ງລາຍການທັງໜົ່ວ</p>
                </div>
            </div>
        `;
        
        contentDiv.innerHTML = tableHtml;
    }
    
    async saveMergedSchedule() {
        // This creates a new temporary merged schedule (read-only view)
        // Original schedules remain unchanged
        try {
            if (window.showToast) {
                window.showToast("ℹ️ ຂໍ້ມູນ", "ຕາຕະລາງລວມໄດ້ເກັບໄວ້ເປັນໂຟກັສຊົ່ວຄາວ (ບໍ່ໄດ້ສະຫຼັບໃຈ)", 'info');
            }
        } catch (error) {
            console.error("❌ Save error:", error);
        }
    }
    
    async exportMergedSchedule() {
        try {
            // Convert merged schedule to CSV format
            const csvContent = this.generateCSVFromMerged();
            
            // Create blob and download
            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement('a');
            const url = URL.createObjectURL(blob);
            link.setAttribute('href', url);
            link.setAttribute('download', 'merged-schedule-' + Date.now() + '.csv');
            link.click();
            
            if (window.showToast) {
                window.showToast("✅ ສຳເລັດ", "ດາວໂຫຼດຕາຕະລາງລວມສຳເລັດແລ້ວ", 'success');
            }
        } catch (error) {
            console.error("❌ Export error:", error);
            if (window.showToast) {
                window.showToast("❌ ຂໍ້ຜິດພາດ", "ບໍ່ສາມາດດາວໂຫຼດຕາຕະລາງໄດ້", 'error');
            }
        }
    }
    
    generateCSVFromMerged() {
        let csv = "ວັນທີ່,ກະ 1,ກະ 2,ກະ 3\n";
        
        Object.keys(this.mergedScheduleData)
            .sort()
            .forEach(date => {
                const dayData = this.mergedScheduleData[date];
                csv += `${date},"${(dayData.shift1 || []).join('; ')}","${(dayData.shift2 || []).join('; ')}","${(dayData.shift3 || []).join('; ')}"\n`;
            });
        
        return csv;
    }
    
    closeMergeView() {
        document.getElementById('mergedScheduleViewContainer').style.display = 'none';
        document.getElementById('saveMergeBtn').style.display = 'none';
        this.mergedScheduleData = {};
    }
}

// Initialize global controller
window.groupMergeController = null;

function initGroupMerge() {
    if (!window.groupMergeController) {
        window.groupMergeController = new GroupMergeController();
    }
}

// Initialize after page loads
setTimeout(initGroupMerge, 1000);

console.log("✅ Group Merge Controller Module Loaded");
