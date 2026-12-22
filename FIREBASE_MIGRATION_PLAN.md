# Firebase Firestore Migration Plan - Online Team Scheduling System

**Last Updated:** 2026-12-22  
**Status:** ANALYSIS COMPLETE - READY FOR IMPLEMENTATION

---

## 📋 EXECUTIVE SUMMARY

This document outlines the complete migration from **Supabase PostgreSQL** to **Firebase Firestore** for the **Online Team Scheduling System** (BCEL Online Service Team). The system manages scheduling for 17+ technical staff with 3-shift rotation, leave management, holiday locks, and knowledge library.

**Key Constraints:**
- ✅ Preserve 17-person technical staff scheduling pattern (Zigzag rotation)
- ✅ Maintain role-based access control (Admin vs. Staff)
- ✅ Keep all PWA/Service Worker functionality
- ✅ Implement 100-record monthly pagination for Firestore queries
- ✅ 5 new features: Zoom controls, Leave overlap validation, Group merge, Zigzag generation, Weekend assignment

---

## 🔄 EXISTING SUPABASE TABLES → FIRESTORE COLLECTIONS MAPPING

| Supabase Table | Firestore Collection | Documents/Records | Key Fields |
|---|---|---|---|
| `profiles` | `employees` | 25 total (1 admin + 24 staff) | `user_code`, `name_lao`, `full_name`, `role`, `is_leader`, `dept`, `phone`, `photo`, `pass` |
| `employee_groups` | `groups` | 2-3 groups | `id`, `name`, `members[]` (array of name strings) |
| `schedule_sheets` | `schedules` | ~12/year (monthly) | `id`, `month_key` (YYYY-MM), `group_id`, `data` (nested month structure) |
| `annual_bookings` | `leave_requests` | ~20-50 annually | `id`, `name_lao`, `start_date`, `end_date`, `shift`, `reason`, `status` (PENDING/CONFIRMED) |
| `shift_swaps` | `shift_swaps` | ~10-20 active | `id`, `requester`, `target`, `shift`, `date`, `status` |
| `special_holidays` | `holiday_locks` | ~15-20 annually | `id`, `name_lao`, `shift`, `start_date`, `end_date`, `locked` (bool) |
| `library_items` | `knowledge_library` | 50-100 | `id`, `title`, `content`, `category`, `created_at`, `updated_at` |
| **(new)** | `app_metadata` | 1 doc (`config`) | `app_version`, `last_sync`, `special_holiday_ranges[]` |
| **(new)** | `notifications` | Daily logs | `user_code`, `message`, `type`, `created_at` |

---

## 🛠️ FIRESTORE SCHEMA & SECURITY RULES

### Collections Structure

```
firestore/
├── employees/
│   ├── BCEL0765/
│   │   ├── user_code: "BCEL0765"
│   │   ├── name_lao: "ແສງດາວ"
│   │   ├── full_name: "SENGDAO..."
│   │   ├── role: "Staff"
│   │   ├── is_leader: true
│   │   ├── dept: "ຂະແໜງບໍລິການອອນລາຍ"
│   │   ├── phone: "020..."
│   │   └── photo: "data:image/..." (optional)
│   └── admin/
│       └── (same structure)
│
├── groups/
│   ├── GRP_MAIN_17/
│   │   ├── id: "GRP_MAIN_17"
│   │   ├── name: "ກຸ່ມທີມວິຊາການສົມບູນ (17 ຄົນ - Weekly Zigzag)"
│   │   └── members: ["ແສງດາວ", "ພອນສະຫວັນ", ...] (array)
│   └── GRP_CONTRACT_7/
│       └── (similar)
│
├── schedules/
│   ├── SCHED_GRP_MAIN_17_2026-12/
│   │   ├── id: "SCHED_GRP_MAIN_17_2026-12"
│   │   ├── month_key: "2026-12"
│   │   ├── group_id: "GRP_MAIN_17"
│   │   ├── created_at: timestamp
│   │   └── data: (nested document)
│   │       ├── "2026-12-01": { isWeekend, shift1[], shift2[], shift3[] }
│   │       ├── "2026-12-02": { ... }
│   │       └── ... (up to 31 days)
│   └── SCHED_GRP_CONTRACT_7_2026-12/
│       └── (similar)
│
├── leave_requests/
│   ├── LEAVE_20261215_BCEL0765_001/
│   │   ├── id: "LEAVE_20261215_BCEL0765_001"
│   │   ├── name_lao: "ແສງດາວ"
│   │   ├── start_date: "2026-12-15"
│   │   ├── end_date: "2026-12-20"
│   │   ├── shift: "shift1" or "ທຸກກະ"
│   │   ├── reason: "ລາພັກປະຈຳປີ"
│   │   ├── status: "PENDING" | "CONFIRMED" | "REJECTED"
│   │   ├── created_by: "BCEL0765"
│   │   └── created_at: timestamp
│   └── ...
│
├── shift_swaps/
│   ├── SWAP_20261215_001/
│   │   ├── requester: "BCEL0765"
│   │   ├── target: "BCEL0272"
│   │   ├── shift: "shift1"
│   │   ├── date: "2026-12-15"
│   │   ├── reason: "ເຫດຸລັກສະໃພ້ ຫຼື ສະຕະຈຳ"
│   │   ├── status: "PENDING" | "APPROVED" | "COMPLETED" | "DECLINED"
│   │   └── created_at: timestamp
│   └── ...
│
├── holiday_locks/
│   ├── HOLIDAY_20261220_BCEL0765/
│   │   ├── name_lao: "ແສງດາວ"
│   │   ├── shift: "shift1" | "shift2" | "shift3"
│   │   ├── start_date: "2026-12-20"
│   │   ├── end_date: "2026-12-20"
│   │   ├── locked: true
│   │   └── created_at: timestamp
│   └── ...
│
├── knowledge_library/
│   ├── LIB_20261215_001/
│   │   ├── id: "LIB_20261215_001"
│   │   ├── title: "ເປັນໄວທ໋ົບກະ 1"
│   │   ├── content: "<p>ເລີ່ມ 08:00...</p>"
│   │   ├── category: "ການຫາກໍ່ເກີດ"
│   │   ├── created_at: timestamp
│   │   └── updated_at: timestamp
│   └── ...
│
├── shift_swaps/
│   └── (same as above)
│
└── app_metadata/
    └── config/ (single document)
        ├── app_version: "2.0.0"
        ├── last_sync: timestamp
        └── special_holiday_ranges: [
              { start_date: "2026-12-20", end_date: "2026-12-22" },
              ...
            ]
```

### Firestore Security Rules

```firestore
// firestore.rules
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    
    // Public read for initial app load (no auth required initially)
    // TODO: Tighten for production! 
    
    match /{document=**} {
      allow read, write, delete: if true;
    }
    
    // Once authentication is added:
    /*
    match /employees/{userId} {
      allow read: if request.auth != null;
      allow write, delete: if request.auth.token.role == 'SUPER_ADMIN';
    }
    
    match /schedules/{scheduleId} {
      allow read: if request.auth != null;
      allow write, delete: if request.auth.token.role == 'SUPER_ADMIN';
    }
    
    match /leave_requests/{requestId} {
      allow read: if request.auth != null;
      allow write: if request.auth.uid == resource.data.created_by || request.auth.token.role == 'SUPER_ADMIN';
      allow delete: if request.auth.token.role == 'SUPER_ADMIN';
    }
    */
  }
}
```

---

## 📊 100-RECORD MONTHLY PAGINATION DESIGN

### Query Strategy
```js
// Every Firestore read for schedules/leave/logs must:
// 1. Filter by monthKey or date range
// 2. Limit to 100 records max
// 3. Use cursor-based pagination (startAfter)
// 4. Provide "Load More" UI controls

// Example: Fetch December 2026 leave requests
db.collection('leave_requests')
  .where('month_key', '==', '2026-12')  // Add computed field on write
  .limit(100)
  .get()
  .then(snapshot => {
    const leaves = snapshot.docs.map(doc => doc.data());
    const hasMore = snapshot.size === 100;
    // Show "Load More" button if hasMore
  });

// Pagination with cursor
db.collection('leave_requests')
  .where('month_key', '==', '2026-12')
  .startAfter(lastDocSnapshot)  // lastDocSnapshot = last of previous 100
  .limit(100)
  .get();
```

---

## 🔥 FIREBASE CONFIGURATION

### Config Constants
```js
const firebaseConfig = {
  apiKey: "AIzaSyAZ4Db_BUQu6eM1YPQyO1fEMkYkfp8_EVQ",
  authDomain: "onlineteam-98ffe.firebaseapp.com",
  projectId: "onlineteam-98ffe",
  storageBucket: "onlineteam-98ffe.firebasestorage.app",
  messagingSenderId: "253143679439",
  appId: "1:253143679439:web:d9a23e4297ed46984392ba",
  measurementId: "G-Y40GZKRPFL"
};
```

### CDN Import
```html
<!-- Add to index.html <head> -->
<script src="https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js"></script>
<script src="https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js"></script>
<script src="https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js"></script>
```

---

## 🎯 5 REQUIRED FEATURES IMPLEMENTATION PLAN

### Feature 1: Pinch-to-Zoom & Zoom Controls for Schedule View (All Users)
- **File:** `js/schedule.js` → `js/firebase/zoom-controller.js`
- **Touch Event:** `touchstart`, `touchmove` with pinch distance detection
- **Desktop:** Mouse wheel + Ctrl/Cmd, +/- buttons
- **UI:** "Reset Zoom 100%" button, zoom level display
- **Preserve:** Sticky headers, responsive layout on zoom
- **CSS:** Transform-based scaling to avoid layout thrashing

### Feature 2: Leave Overlap Validation Exception (All Users)
- **File:** `js/schedule.js` → validation logic
- **Rules:**
  - **Staff + Staff on same shift/date:** ❌ BLOCKED
  - **Shift Leader + Staff on same shift/date:** ✅ ALLOWED
- **Match:** `is_leader` field from `employees` collection
- **Validation Timing:** On leave request submit, check Firestore in real-time

### Feature 3: Merge Two Scheduled Groups (Admin Only)
- **File:** `js/schedule.js` → `js/firebase/group-merge.js`
- **UI:** Admin dropdown → Select Group 1 & Group 2 → "Merge & View" button
- **Output:** Unified schedule table (read-only view or export)
- **Preserve:** Original group documents untouched unless "Save & Replace"
- **Pagination:** 100-record limit per month

### Feature 4: Auto-Generate Zigzag Pattern & Holiday Duty Lock (Admin Only)
- **File:** `js/schedule.js` → `js/firebase/schedule-generator.js`
- **Button 1:** "Generate Zigzag Pattern" 
  - Input: Week 1 (baseline)
  - Output: Weeks 2-4 following 17-person zigzag rotation
  - Preserve: Existing Week 1 as template
- **Button 2:** "Holiday Duty Lock" (ລ໊ອກຄົນປະຈຳການວັນພັກ)
  - Modal: Select holiday dates (red-calendar) + assign shifts + lock employees
  - Persist: `holiday_locks` collection
  - Protection: Locked assignments NOT overwritten by auto-generation

### Feature 5: Weekend (Sat-Sun) Shift Assignment Based on Next Week's Shifts 1,2,3 (Admin)
- **File:** `js/schedule.js` → `js/firebase/weekend-mapping.js`
- **Logic:** 
  - When assigning **This Week's Sat-Sun**, read **Next Week's Shift 1, 2, 3**
  - Map those employees to current week's weekend shifts
  - Avoid conflicts with locked assignments
- **Automation:** Suggest on click, allow override

---

## 📱 PWA & SERVICE WORKER UPDATES

- **CSP/CORS:** Add Firebase domains to Content Security Policy if needed
- **Cache:** Update `sw.js` to cache Firebase response stubs
- **Offline:** Gracefully handle Firestore unavailability (fallback to local storage)
- **Push Notifications:** Firebase Cloud Messaging (FCM) integration optional

---

## ✅ IMPLEMENTATION CHECKLIST

- [ ] 1. Create `js/firebase/firebase-config.js` - Init Firebase, Firestore DB
- [ ] 2. Create `js/firebase/db-helpers.js` - CRUD operations + pagination
- [ ] 3. Create `firestore.rules` - Security rules (comment: "TODO: tighten for production")
- [ ] 4. Migrate `employees` collection from Supabase
- [ ] 5. Migrate `groups` collection from Supabase
- [ ] 6. Migrate `schedules` collection from Supabase (monthly partition)
- [ ] 7. Migrate `leave_requests` collection from Supabase
- [ ] 8. Migrate other collections: `shift_swaps`, `holiday_locks`, `knowledge_library`
- [ ] 9. Update `auth.js` to work with Firestore employees
- [ ] 10. Update `schedule.js` - Replace Supabase calls with Firestore
- [ ] 11. Implement Feature 1: Zoom Controls
- [ ] 12. Implement Feature 2: Leave Overlap Validation
- [ ] 13. Implement Feature 3: Group Merge
- [ ] 14. Implement Feature 4: Zigzag Generator + Holiday Lock
- [ ] 15. Implement Feature 5: Weekend Mapping
- [ ] 16. Test all 5 features with BCEL styling (#c01e2e)
- [ ] 17. Update service worker for Firebase domains
- [ ] 18. Manual: Deploy `firestore.rules` to Firebase Console
- [ ] 19. Manual: Enable Firestore in Firebase Console (if not already)
- [ ] 20. Manual: Create collections in Firebase Console OR use initialization script

---

## 🚀 DEPLOYMENT STEPS (MANUAL FIREBASE CONSOLE)

1. **Go to:** https://console.firebase.google.com/project/onlineteam-98ffe
2. **Enable Firestore Database:** 
   - Firestore Database → Create Database → Start in Development Mode
3. **Deploy Security Rules:**
   - Firestore Database → Rules → Paste `firestore.rules` content → Publish
4. **Create Collections (or use auto-init script):**
   - Collections will auto-create on first document write, OR
   - Use Firestore Console → "Start Collection" for each collection name
5. **Seed Data (optional):**
   - Use provided migration scripts or Firestore Console UI

---

## 📝 NOTES & CAVEATS

- **17-Person Pattern:** The Zigzag rotation uses 4 Shift Leaders + 13 Staff. Preserve this in auto-generation.
- **Lao Language:** All UI text, labels, and member names must remain in Lao characters (UTF-8).
- **Offline Mode:** Critical to maintain localStorage fallback for Firestore unavailability.
- **Role-Based Access:** Only Admin (`role == 'SUPER_ADMIN'`) can access Features 3, 4, 5.
- **100-Record Limit:** Every monthly query must have `.limit(100)` and cursor-based pagination.
- **CSP Update:** If using Firebase Hosting, verify Content-Security-Policy headers allow Firebase domains.

---

**NEXT STEP:** Proceed with implementation using this plan as the blueprint.
