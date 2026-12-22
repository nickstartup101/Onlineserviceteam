// ================= 🔥 FIRESTORE DATABASE HELPERS & CRUD OPERATIONS =================

// Wait for Firebase to be ready
async function ensureFirestore() {
    return await waitForFirestore();
}

// ==================== COLLECTION INITIALIZATION (AUTO-SEED) ====================

// Initialize Firestore collections with default data if empty
async function initializeFirestoreCollections() {
    const db = await ensureFirestore();
    
    console.log("🔄 Checking Firestore collections...");
    
    // 1. Initialize Employees Collection
    await initEmployeesCollection(db);
    
    // 2. Initialize Groups Collection
    await initGroupsCollection(db);
    
    // 3. Initialize App Metadata
    await initAppMetadata(db);
    
    console.log("✅ All Firestore collections initialized");
}

async function initEmployeesCollection(db) {
    try {
        const snapshot = await db.collection('employees').limit(1).get();
        
        if (snapshot.size > 0) {
            console.log("✅ Employees collection already has data");
            return;
        }
        
        // Define default employees (from app.js)
        const defaultEmployees = [
            { user_code: 'admin', name_lao: 'Admin', full_name: 'Super Admin', role: 'SUPER_ADMIN', is_leader: true, dept: 'ຂະແໜງບໍລິການອອນລາຍ', phone: '020 5599 8877', pass: 'admin123' },
            { user_code: 'BCEL0765', name_lao: 'ແສງດາວ', full_name: 'SENGDAO DOUANGSOMBATH', role: 'Staff', is_leader: true, dept: 'ຂະແໜງບໍລິການອອນລາຍ', phone: '020 5501 2345', pass: 'bcel2026' },
            { user_code: 'BCEL0272', name_lao: 'ພອນສະຫວັນ', full_name: 'PHONESAVANH HEUANGVILAY', role: 'Staff', is_leader: true, dept: 'ຂະແໜງບໍລິການອອນລາຍ', phone: '020 5502 3456', pass: 'bcel2026' },
            { user_code: 'BCEL1055', name_lao: 'ບຸນປະເສີດ', full_name: 'BOUNPRASEUTH SILIMANOTHAM', role: 'Staff', is_leader: true, dept: 'ຂະແໜງບໍລິການອອນລາຍ', phone: '020 5503 4567', pass: 'bcel2026' },
            { user_code: 'BCEL0872', name_lao: 'ພັນນິກອນ', full_name: 'PHANNIKONE SAYAPHET', role: 'Staff', is_leader: true, dept: 'ຂະແໜງບໍລິການອອນລາຍ', phone: '020 5504 5678', pass: 'bcel2026' },
            { user_code: 'BCEL0277', name_lao: 'ສົນທະຍາ', full_name: 'SONTHAYA MONLATHOM', role: 'Staff', is_leader: false, dept: 'ຂະແໜງບໍລິການອອນລາຍ', phone: '020 5505 6789', pass: 'bcel2026' },
            { user_code: 'BCEL0707', name_lao: 'ນິກກີ້', full_name: 'NICKEE KHAMKHOSY', role: 'Staff', is_leader: false, dept: 'ຂະແໜງບໍລິການອອນລາຍ', phone: '020 5506 7890', pass: 'bcel2026' },
            { user_code: 'BCEL1431', name_lao: 'ໜູຮັກ', full_name: 'NOUHACK SOULAIYAKHAM', role: 'Staff', is_leader: false, dept: 'ຂະແໜງບໍລິການອອນລາຍ', phone: '020 5507 8901', pass: 'bcel2026' },
            { user_code: 'BCEL1532', name_lao: 'ແພັກເກີ້', full_name: 'PAKKER VILAISANG', role: 'Staff', is_leader: false, dept: 'ຂະແໜງບໍລິການອອນລາຍ', phone: '020 5508 9012', pass: 'bcel2026' },
            { user_code: 'BCEL2007', name_lao: 'ເອກສະຫວ່າງ', full_name: 'AEKSAVANG PHOUVONGKHAMCHAN', role: 'Staff', is_leader: false, dept: 'ຂະແໜງບໍລິການອອນລາຍ', phone: '020 5509 0123', pass: 'bcel2026' },
            { user_code: 'BCEL2120', name_lao: 'ໂທນິກ', full_name: 'TONICK BOUDDASIEN', role: 'Staff', is_leader: false, dept: 'ຂະແໜງບໍລິການອອນລາຍ', phone: '020 5599 1122', pass: 'bcel2026' },
            { user_code: 'BCEL2101', name_lao: 'ບຸນຮັກ', full_name: 'BOUNHAK BOUTTHAVONG', role: 'Staff', is_leader: false, dept: 'ຂະແໜງບໍລິການອອນລາຍ', phone: '020 5510 1122', pass: 'bcel2026' },
            { user_code: 'BCEL1102', name_lao: 'ປະສົງສິນ', full_name: 'PASONGSIN SOULIVONG', role: 'Staff', is_leader: false, dept: 'ຂະແໜງບໍລິການອອນລາຍ', phone: '020 5511 2233', pass: 'bcel2026' },
            { user_code: 'BCEL2104', name_lao: 'ສາຍທອງ', full_name: 'SAIYTHONG VONGDALA', role: 'Staff', is_leader: false, dept: 'ຂະແໜງບໍລິການອອນລາຍ', phone: '020 5512 3344', pass: 'bcel2026' },
            { user_code: 'BCEL2105', name_lao: 'ສົມຊາຍ', full_name: 'SOXAY SOULIYAVONG', role: 'Staff', is_leader: false, dept: 'ຂະແໜງບໍລິການອອນລາຍ', phone: '020 5513 4455', pass: 'bcel2026' },
            { user_code: 'BCEL2323', name_lao: 'ສີຊົມພູ', full_name: 'SISOMPHOU INTHAVONG', role: 'Staff', is_leader: false, dept: 'ຂະແໜງບໍລິການອອນລາຍ', phone: '020 5514 5566', pass: 'bcel2026' },
            { user_code: 'BCEL2426', name_lao: 'ສຸລິຍະສັກ', full_name: 'SOULIYASACK KHAMPHAIVONG', role: 'Staff', is_leader: false, dept: 'ຂະແໜງບໍລິການອອນລາຍ', phone: '020 5515 6677', pass: 'bcel2026' },
            { user_code: 'BCEL1107', name_lao: 'ໄກສະຫວາດ', full_name: 'KAISAVATH PHOMMAVONG', role: 'Staff', is_leader: false, dept: 'ຂະແໜງບໍລິການອອນລາຍ', phone: '020 5516 7788', pass: 'bcel2026' },
            { user_code: 'BCEL2319', name_lao: 'ໄຊຍະສິດ', full_name: 'XAYYASITH VONGDONEXAI (Gz)', role: 'Staff', is_leader: false, dept: 'ຂະແໜງບໍລິການອອນລາຍ (ສັນຍາ)', phone: '020 5517 8899', pass: 'bcel2026' },
            { user_code: 'BCEL2321', name_lao: 'ລິດຕະສອນ', full_name: 'LITTASONE HUEANGKHAMSAEN', role: 'Staff', is_leader: false, dept: 'ຂະແໜງບໍລິການອອນລາຍ (ສັນຍາ)', phone: '020 5518 9900', pass: 'bcel2026' },
            { user_code: 'BCEL2425', name_lao: 'ທອງສະຫວັນ', full_name: 'THONGSAVANH VANNAXAY', role: 'Staff', is_leader: false, dept: 'ຂະແໜງບໍລິການອອນລາຍ (ສັນຍາ)', phone: '020 5519 0011', pass: 'bcel2026' },
            { user_code: 'BCEL2516', name_lao: 'ໄຊຍະພອນ', full_name: 'XAIYAPHONE SYLAVONG', role: 'Staff', is_leader: false, dept: 'ຂະແໜງບໍລິການອອນລາຍ (ສັນຍາ)', phone: '020 5520 1122', pass: 'bcel2026' },
            { user_code: 'BCEL2517', name_lao: 'ແກ້ວວິໄລ', full_name: 'KEOVILAY XAYYALATH', role: 'Staff', is_leader: false, dept: 'ຂະແໜງບໍລິການອອນລາຍ (ສັນຍາ)', phone: '020 5521 2233', pass: 'bcel2026' },
            { user_code: 'BCEL2579', name_lao: 'ຈິດສະດາ', full_name: 'CHITSADA CHANTHAVONG', role: 'Staff', is_leader: false, dept: 'ຂະແໜງບໍລິການອອນລາຍ (ສັນຍາ)', phone: '020 5522 3344', pass: 'bcel2026' },
            { user_code: 'BCEL2580', name_lao: 'ນະລົງສັກ', full_name: 'NALONGSAK YASENG', role: 'Staff', is_leader: false, dept: 'ຂະແໜງບໍລິການອອນລາຍ (ສັນຍາ)', phone: '020 5523 4455', pass: 'bcel2026' }
        ];
        
        // Seed employees
        const batch = db.batch();
        defaultEmployees.forEach(emp => {
            const docRef = db.collection('employees').doc(emp.user_code);
            batch.set(docRef, emp);
        });
        
        await batch.commit();
        console.log("✅ Seeded " + defaultEmployees.length + " employees");
        
    } catch (error) {
        console.error("❌ Error initializing employees:", error);
    }
}

async function initGroupsCollection(db) {
    try {
        const snapshot = await db.collection('groups').limit(1).get();
        
        if (snapshot.size > 0) {
            console.log("✅ Groups collection already has data");
            return;
        }
        
        const defaultGroups = [
            {
                id: 'GRP_MAIN_17',
                name: 'ກຸ່ມທີມວິຊາການສົມບູນ (17 ຄົນ - Weekly Zigzag)',
                members: [
                    'ແສງດາວ', 'ພອນສະຫວັນ', 'ບຸນປະເສີດ', 'ພັນນິກອນ',
                    'ສົນທະຍາ', 'ນິກກີ້', 'ໜູຮັກ', 'ແພັກເກີ້',
                    'ເອກສະຫວ່າງ', 'ໂທນິກ', 'ບຸນຮັກ', 'ປະສົງສິນ',
                    'ສາຍທອງ', 'ສົມຊາຍ', 'ສີຊົມພູ', 'ສຸລິຍະສັກ', 'ໄກສະຫວາດ'
                ]
            },
            {
                id: 'GRP_CONTRACT_7',
                name: 'ກຸ່ມທີມວິຊາການສັນຍາ (7 ຄົນ - Rolling 5/2)',
                members: [
                    'ໄຊຍະສິດ', 'ລິດຕະສອນ', 'ທອງສະຫວັນ', 'ໄຊຍະພອນ',
                    'ແກ້ວວິໄລ', 'ຈິດສະດາ', 'ນະລົງສັກ'
                ]
            }
        ];
        
        const batch = db.batch();
        defaultGroups.forEach(grp => {
            const docRef = db.collection('groups').doc(grp.id);
            batch.set(docRef, grp);
        });
        
        await batch.commit();
        console.log("✅ Seeded " + defaultGroups.length + " groups");
        
    } catch (error) {
        console.error("❌ Error initializing groups:", error);
    }
}

async function initAppMetadata(db) {
    try {
        const docRef = db.collection('app_metadata').doc('config');
        const docSnap = await docRef.get();
        
        if (docSnap.exists) {
            console.log("✅ App metadata already exists");
            return;
        }
        
        const metadata = {
            app_version: "2.0.0-firebase",
            last_sync: new Date(),
            special_holiday_ranges: [
                // Example holidays - adjust as needed
                { start_date: "2026-01-01", end_date: "2026-01-01", name: "ປີໃໝ່" },
                { start_date: "2026-04-13", end_date: "2026-04-15", name: "ເທດສະການປີໃໝ່ລາວ" },
                { start_date: "2026-07-20", end_date: "2026-07-20", name: "ວັນປະກາດອາສាດ" }
            ]
        };
        
        await docRef.set(metadata);
        console.log("✅ Created app metadata");
        
    } catch (error) {
        console.error("❌ Error initializing app metadata:", error);
    }
}

// ==================== FIRESTORE PAGINATION HELPERS ====================

// Generic monthly query with 100-record limit
async function getMonthlyRecords(collectionName, monthKey, pageSize = 100, startAfter = null) {
    const db = await ensureFirestore();
    
    try {
        let query = db.collection(collectionName)
            .where('month_key', '==', monthKey)
            .limit(pageSize);
        
        if (startAfter) {
            query = query.startAfter(startAfter);
        }
        
        const snapshot = await query.get();
        const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        
        return {
            data: docs,
            hasMore: docs.length === pageSize,
            lastDoc: docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null
        };
    } catch (error) {
        console.error("❌ Error querying " + collectionName + ":", error);
        return { data: [], hasMore: false, lastDoc: null };
    }
}

// Get single collection document
async function getDocument(collectionName, docId) {
    const db = await ensureFirestore();
    
    try {
        const docSnap = await db.collection(collectionName).doc(docId).get();
        return docSnap.exists ? { id: docSnap.id, ...docSnap.data() } : null;
    } catch (error) {
        console.error("❌ Error getting document:", error);
        return null;
    }
}

// Get all documents in a collection
async function getAllDocuments(collectionName, limit = 1000) {
    const db = await ensureFirestore();
    
    try {
        const snapshot = await db.collection(collectionName).limit(limit).get();
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (error) {
        console.error("❌ Error getting all documents:", error);
        return [];
    }
}

// Set/update a document
async function setDocument(collectionName, docId, data, merge = true) {
    const db = await ensureFirestore();
    
    try {
        await db.collection(collectionName).doc(docId).set(data, { merge });
        return true;
    } catch (error) {
        console.error("❌ Error setting document:", error);
        return false;
    }
}

// Add a new document with auto-generated ID
async function addDocument(collectionName, data) {
    const db = await ensureFirestore();
    
    try {
        const docRef = await db.collection(collectionName).add(data);
        return { id: docRef.id, ...data };
    } catch (error) {
        console.error("❌ Error adding document:", error);
        return null;
    }
}

// Delete a document
async function deleteDocument(collectionName, docId) {
    const db = await ensureFirestore();
    
    try {
        await db.collection(collectionName).doc(docId).delete();
        return true;
    } catch (error) {
        console.error("❌ Error deleting document:", error);
        return false;
    }
}

// Query with where clause
async function queryDocuments(collectionName, whereClause, orderBy = null, limit = 100) {
    const db = await ensureFirestore();
    
    try {
        let query = db.collection(collectionName);
        
        // Apply where clause (single condition for simplicity)
        if (whereClause && whereClause.field && whereClause.value !== undefined) {
            query = query.where(whereClause.field, whereClause.operator || '==', whereClause.value);
        }
        
        // Apply ordering
        if (orderBy) {
            query = query.orderBy(orderBy.field, orderBy.direction || 'asc');
        }
        
        // Apply limit
        query = query.limit(limit);
        
        const snapshot = await query.get();
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (error) {
        console.error("❌ Error querying documents:", error);
        return [];
    }
}

// Export functions globally
window.firebaseDB = {
    getMonthlyRecords,
    getDocument,
    getAllDocuments,
    setDocument,
    addDocument,
    deleteDocument,
    queryDocuments,
    initializeFirestoreCollections
};

console.log("✅ Firestore Database Helpers Loaded");
