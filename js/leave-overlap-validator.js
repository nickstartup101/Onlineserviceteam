// ================= 🛡️ FEATURE 2: LEAVE OVERLAP VALIDATION EXCEPTION (STAFF VS SHIFT LEADER) =================

class LeaveOverlapValidator {
    constructor() {
        this.db = null;
        this.ready = false;
        this.init();
    }
    
    async init() {
        try {
            this.db = await waitForFirestore();
            this.ready = true;
            console.log("✅ Leave Overlap Validator initialized");
        } catch (error) {
            console.error("❌ Leave Overlap Validator init error:", error);
        }
    }
    
    /**
     * Check if a staff member is a Shift Leader
     * @param {string} nameLao - Staff member's name in Lao
     * @returns {Promise<boolean>}
     */
    async isShiftLeader(nameLao) {
        try {
            if (!nameLao) return false;
            
            // Find in local users array first (faster)
            if (window.users && window.users.length > 0) {
                const user = window.users.find(u => {
                    return u && u.nameLao && this.nameMatches(u.nameLao, nameLao) && u.isLeader;
                });
                if (user) return true;
            }
            
            // Query Firestore if not found locally
            const snapshot = await this.db.collection('employees')
                .where('is_leader', '==', true)
                .get();
            
            const isLeader = snapshot.docs.some(doc => {
                const data = doc.data();
                return this.nameMatches(data.name_lao, nameLao);
            });
            
            return isLeader;
        } catch (error) {
            console.error("❌ Error checking shift leader:", error);
            return false;
        }
    }
    
    /**
     * Check for leave overlaps on the same shift and date
     * @param {Object} newLeave - New leave request { name_lao, start_date, end_date, shift }
     * @returns {Promise<Object>} { allowed: boolean, conflictingLeaves: Array, message: string }
     */
    async validateLeaveOverlap(newLeave) {
        try {
            if (!this.ready) {
                await new Promise(resolve => {
                    const check = setInterval(() => {
                        if (this.ready) {
                            clearInterval(check);
                            resolve();
                        }
                    }, 100);
                });
            }
            
            const { name_lao, start_date, end_date, shift } = newLeave;
            
            if (!name_lao || !start_date || !end_date || !shift) {
                return { allowed: false, message: "⚠️ ຂໍ້ມູນລາພັກບໍ່ສົມບູນ" };
            }
            
            // Normalize shift key
            const shiftKey = this.normalizeShift(shift);
            
            // Get all confirmed leaves during the overlapping period
            const snapshot = await this.db.collection('leave_requests')
                .where('status', '==', 'CONFIRMED')
                .get();
            
            const conflictingLeaves = [];
            
            // Check each leave for conflicts
            for (const doc of snapshot.docs) {
                const leave = doc.data();
                
                // Check if date ranges overlap
                if (!this.datesOverlap(start_date, end_date, leave.start_date, leave.end_date)) {
                    continue;
                }
                
                // Check if it's the same person (can't overlap with themselves)
                if (this.nameMatches(leave.name_lao, name_lao)) {
                    continue;
                }
                
                // Check if shifts conflict
                // 'ທຸກກະ' means all shifts, specific shift means exact match
                const leaveShiftKey = this.normalizeShift(leave.shift);
                const shiftsConflict = !shiftKey || !leaveShiftKey || shiftKey === leaveShiftKey;
                
                if (!shiftsConflict) {
                    continue; // Different shifts, no conflict
                }
                
                // Now check the exception: Shift Leader + Staff are allowed
                const newLeaveIsLeader = await this.isShiftLeader(name_lao);
                const existingIsLeader = await this.isShiftLeader(leave.name_lao);
                
                // Both Staff = CONFLICT
                if (!newLeaveIsLeader && !existingIsLeader) {
                    conflictingLeaves.push({
                        ...leave,
                        docId: doc.id,
                        reason: "Staff ກັບ Staff - ບໍ່ອະນຸຍາດ"
                    });
                    continue;
                }
                
                // One or both are Shift Leader = ALLOWED (exception)
                // Log but don't block
                console.log(`ℹ️ Leave overlap allowed: ${name_lao} (${newLeaveIsLeader ? 'Leader' : 'Staff'}) + ${leave.name_lao} (${existingIsLeader ? 'Leader' : 'Staff'})`);
            }
            
            // If there are conflicts, return error
            if (conflictingLeaves.length > 0) {
                const conflictNames = conflictingLeaves.map(l => l.name_lao).join(', ');
                return {
                    allowed: false,
                    conflictingLeaves,
                    message: `❌ ມີຄວາມຂັດແຍ້ງກັບລາພັກໄປແລ້ວ: ${conflictNames}`
                };
            }
            
            // No conflicts
            return {
                allowed: true,
                conflictingLeaves: [],
                message: "✅ ມີສິດອະນຸມັດລາພັກໄດ້"
            };
            
        } catch (error) {
            console.error("❌ Leave overlap validation error:", error);
            return { 
                allowed: false, 
                message: "❌ ເກີດຂໍ້ຜິດພາດໃນການກວດສອບລາພັກ",
                error 
            };
        }
    }
    
    /**
     * Normalize shift name to standard keys: shift1, shift2, shift3, or null
     */
    normalizeShift(shiftStr) {
        if (!shiftStr) return null;
        
        const str = String(shiftStr).toLowerCase().trim();
        
        if (str.includes('ທຸກກະ') || str === 'all') return null; // All shifts
        if (str.includes('ກະ 1') || str.includes('ກະ1') || str === 'shift1' || str === 'shift 1' || str === '1') return 'shift1';
        if (str.includes('ກະ 2') || str.includes('ກະ2') || str === 'shift2' || str === 'shift 2' || str === '2') return 'shift2';
        if (str.includes('ກະ 3') || str.includes('ກະ3') || str === 'shift3' || str === 'shift 3' || str === '3') return 'shift3';
        
        return null;
    }
    
    /**
     * Check if two date ranges overlap
     */
    datesOverlap(start1, end1, start2, end2) {
        return start1 <= end2 && end1 >= start2;
    }
    
    /**
     * Compare two names (normalize and compare)
     */
    nameMatches(nameA, nameB) {
        if (!nameA || !nameB) return false;
        
        const normalize = (s) => {
            return String(s).trim().toLowerCase()
                .replace(/^(ທ້າວ|ນາງ|ທ\.|ນ\.)\s*/, '')
                .replace(/\s*ຫົວໜ້າກະ|\s*ຫົວໜ້າ/g, '')
                .replace(/\s+/g, '');
        };
        
        return normalize(nameA) === normalize(nameB);
    }
}

// Initialize global validator
window.leaveValidator = null;

function initLeaveValidator() {
    if (!window.leaveValidator) {
        window.leaveValidator = new LeaveOverlapValidator();
    }
    return window.leaveValidator;
}

// Initialize when page is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLeaveValidator);
} else {
    initLeaveValidator();
}

// Hook into existing leave request submission
const originalHandleLeaveSubmit = window.handleLeaveSubmit;
window.handleLeaveSubmit = async function() {
    if (!window.leaveValidator) {
        initLeaveValidator();
    }
    
    // Get form data
    const nameInput = document.getElementById('leaveNameInput');
    const startInput = document.getElementById('leaveStartDateInput');
    const endInput = document.getElementById('leaveEndDateInput');
    const shiftInput = document.getElementById('leaveShiftInput');
    const reasonInput = document.getElementById('leaveReasonInput');
    
    if (!nameInput || !startInput || !endInput || !shiftInput) {
        console.warn("⚠️ Leave form inputs not found");
        // Fall back to original handler
        if (originalHandleLeaveSubmit) return originalHandleLeaveSubmit();
        return;
    }
    
    const leaveData = {
        name_lao: nameInput.value,
        start_date: startInput.value,
        end_date: endInput.value,
        shift: shiftInput.value,
        reason: reasonInput?.value || 'ລາພັກ'
    };
    
    // Validate overlap
    const validation = await window.leaveValidator.validateLeaveOverlap(leaveData);
    
    if (!validation.allowed) {
        // Show error toast
        if (window.showToast) {
            window.showToast("⚠️ ຂໍ້ຜິດພາດ", validation.message, 'error');
        } else {
            alert(validation.message);
        }
        return; // Stop submission
    }
    
    // Show validation success
    if (window.showToast) {
        window.showToast("✅ ກວດສອບສຳເລັດ", validation.message, 'success');
    }
    
    // Proceed with original submission
    if (originalHandleLeaveSubmit) {
        return originalHandleLeaveSubmit();
    }
};

console.log("✅ Leave Overlap Validator Module Loaded");
