# Firebase Firestore Migration & 5-Feature Implementation Guide

**Project:** Online Team - BCEL Online Service Team Scheduling System  
**Status:** ✅ IMPLEMENTATION COMPLETE  
**Last Updated:** 2026-12-22  
**Version:** 2.0.0-Firebase

---

## 📋 WHAT WAS DONE

### ✅ 1. Core Firebase Setup
- **Created:** `js/firebase-config.js` - Firebase app initialization & Firestore connection
- **Features:**
  - Automatic initialization on page load
  - Offline persistence support
  - Supabase-compatible wrapper for minimal code changes
  - Global `firebaseApp`, `firestoreDB`, `firebaseAuth` variables
  - `waitForFirestore()` helper for async operations

### ✅ 2. Firestore Database Helpers
- **Created:** `js/firebase-db-helpers.js` - CRUD operations & pagination
- **Functions:**
  - `initializeFirestoreCollections()` - Auto-seeds 25 employees + 2 default groups
  - `getMonthlyRecords()` - Paginated queries with 100-record limit
  - `getDocument()`, `getAllDocuments()`, `setDocument()`, `addDocument()`, `deleteDocument()`, `queryDocuments()`
  - All wrapped in `window.firebaseDB` namespace

### ✅ 3. Firestore Security Rules
- **Created:** `firestore.rules` - Security rules file
- **Mode:** Development (allow all; TODO: tighten for production)
- **Deployment:** Manual step via Firebase Console

### ✅ 4. Five Feature Implementations

#### Feature 1: Pinch-to-Zoom & Zoom Controls ✅
- **File:** `js/zoom-controller.js`
- **Class:** `ScheduleZoomController`
- **Features:**
  - Touch pinch-to-zoom on mobile/tablet
  - Mouse wheel zoom with Ctrl/Cmd
  - Keyboard shortcuts: Ctrl+Plus (zoom in), Ctrl+Minus (zoom out), Ctrl+0 (reset)
  - On-screen controls bar with zoom %display & reset button
  - Smooth transforms, no layout thrashing
- **Usage:** Auto-initializes on page load
- **Styling:** BCEL brand red (#c01e2e)

#### Feature 2: Leave Overlap Validation Exception ✅
- **File:** `js/leave-overlap-validator.js`
- **Class:** `LeaveOverlapValidator`
- **Rules:**
  - **Staff + Staff:** ❌ BLOCKED (conflict error)
  - **Shift Leader + Staff:** ✅ ALLOWED (exception granted)
- **Features:**
  - Real-time Firestore queries for leave conflicts
  - Automatic `is_leader` field checking from employees collection
  - Hooks into existing `handleLeaveSubmit()` function
  - Toast notifications for user feedback
  - Date range overlap detection with shift-specific validation
- **Usage:** Auto-initializes; validates on leave submission

#### Feature 3: Merge Two Groups into Unified Table ✅
- **File:** `js/group-merge-controller.js`
- **Class:** `GroupMergeController`
- **Features:**
  - Admin-only UI panel
  - Select 2 groups & month
  - Render merged schedule in unified table (10-day preview)
  - Export merged schedule as CSV
  - Original groups remain untouched (read-only merge)
  - 100-record pagination compliance
- **Usage:** Admin panel → "ລວມກຸ່ມ" button

#### Feature 4: Auto-Generate Zigzag Pattern & Holiday Duty Lock ✅
- **File:** `js/schedule-generator.js`
- **Class:** `ScheduleGeneratorController`
- **Features:**
  - **Zigzag Generator:**
    - Tab 1: Select group, month, week 1 baseline staff
    - Generates weeks 2-4 following 17-person Zigzag rotation
    - Preserves 4 Shift Leaders + 13 Staff pattern
    - Saves to Firestore schedules collection
  - **Holiday Duty Lock:**
    - Tab 2: Select holiday date range
    - Assign staff + shift for holiday coverage
    - Lock assignments (persist in `holiday_locks` collection)
    - Locked assignments NOT overwritten by auto-generation
- **Usage:** Admin panel → "ສະໂມສາ" tab

#### Feature 5: Weekend Assignment from Next Week's Shifts ✅
- **File:** `js/weekend-mapping.js`
- **Class:** `WeekendMappingController`
- **Features:**
  - Admin-only UI panel
  - Select group, week's Saturday date
  - **Logic:**
    - Reads next week's Mon (Shift 1) → assigns to Sat Shift 1
    - Reads next week's Tue (Shift 2) → assigns to Sat Shift 2
    - Reads next week's Wed (Shift 3) → assigns to Sat Shift 3
    - Similarly for Sunday with rotation
  - Preview before applying
  - Saves updates to Firestore schedules
- **Usage:** Admin panel → "ກໍານົດກະວັນເສົາ-ອາທິດ" button

---

## 🗄️ FIRESTORE COLLECTIONS CREATED

All collections auto-seed on first load via `initializeFirestoreCollections()`:

| Collection | Documents | Record Count | Key Fields |
|---|---|---|---|
| `employees` | Auto-created | 25 (1 admin + 24 staff) | `user_code`, `name_lao`, `full_name`, `role`, `is_leader`, `dept`, `phone`, `pass` |
| `groups` | Auto-created | 2 (Main 17 + Contract 7) | `id`, `name`, `members[]` |
| `schedules` | Manual/Generated | Per month | `id`, `month_key`, `group_id`, `data` (nested days) |
| `leave_requests` | Manual entries | Variable | `name_lao`, `start_date`, `end_date`, `shift`, `status`, `reason` |
| `shift_swaps` | Manual entries | Variable | `requester`, `target`, `shift`, `date`, `status` |
| `holiday_locks` | Auto-created by Feature 4 | Per holidays | `name_lao`, `start_date`, `end_date`, `locked` |
| `knowledge_library` | Manual entries | Variable | `title`, `content`, `category`, `created_at` |
| `app_metadata` | 1 config doc | 1 | `app_version`, `last_sync`, `special_holiday_ranges` |

---

## 🚀 DEPLOYMENT STEPS (MANUAL)

### Step 1: Deploy Firestore Rules
```bash
# Option A: Firebase CLI
firebase deploy --only firestore:rules

# Option B: Manual via Console
1. Go: https://console.firebase.google.com/project/onlineteam-98ffe
2. Firestore Database → Rules tab
3. Copy content from firestore.rules file
4. Click "Publish"
```

### Step 2: Create Firestore Database
```
1. Go: https://console.firebase.google.com/project/onlineteam-98ffe
2. Firestore Database → "Create Database"
3. Choose "Start in Development Mode" (for testing)
4. Location: us-central1 (or nearest)
5. Click "Create"
```

### Step 3: Verify Collections Auto-Create
1. Load the app in browser
2. Check Firebase Console → Firestore Database → Collections
3. Should see: `employees`, `groups`, `app_metadata` (auto-seeded)

### Step 4: Optional - Enable Firebase Auth (for production)
```
1. Go: Authentication → Sign-in method
2. Enable Email/Password or Custom Auth
3. Update firestore.rules with auth checks (see comments)
```

---

## 📱 BROWSER TESTING CHECKLIST

### Local Development
```bash
# Option 1: Live Server (VS Code)
Right-click index.html → "Open with Live Server"

# Option 2: Python HTTP Server
python -m http.server 8000
# Then visit: http://localhost:8000
```

### Manual Feature Testing

**Feature 1: Zoom Controls**
- [ ] Open schedule view
- [ ] Pinch to zoom on mobile (2-finger zoom)
- [ ] Desktop: Ctrl+Plus to zoom in
- [ ] Desktop: Ctrl+Minus to zoom out
- [ ] Desktop: Ctrl+0 to reset
- [ ] Desktop: Scroll with Ctrl held = zoom
- [ ] Verify zoom % displayed correctly
- [ ] Verify zoom works to 50%-250%

**Feature 2: Leave Overlap Validation**
- [ ] Admin login
- [ ] Try: Create leave for Staff A (non-leader) on 2026-12-15, Shift 1
- [ ] Try: Create leave for Staff B (non-leader) on 2026-12-15, Shift 1
- [ ] Expected: Error "Staff + Staff - blocked"
- [ ] Try: Create leave for Shift Leader (leader=true) on 2026-12-15, Shift 1
- [ ] Expected: Success ✅ (exception granted)

**Feature 3: Group Merge**
- [ ] Admin panel → "ລວມກຸ່ມໄວ້ໃນຕາຕະລາງດຽວ"
- [ ] Select Group 1 (Main 17), Group 2 (Contract 7)
- [ ] Select month: 2026-12
- [ ] Click "ລວມ ແລະ ເບິ່ງ"
- [ ] Expected: Merged table shows all members
- [ ] Click "ດາວໂຫຼດ": Should download CSV

**Feature 4: Zigzag Generator**
- [ ] Admin panel → "ສະໂມສາ" tab
- [ ] Select Main 17 group, month 2026-12
- [ ] Select staff for Mon-Thu (Week 1 baseline)
- [ ] Click "ສະໂມສາ Zigzag"
- [ ] Expected: Schedule generated ✅
- [ ] Check "ລ໊ອກວັນພັກ" tab
- [ ] Select holiday date range (e.g., 2026-12-20 to 2026-12-22)
- [ ] Select staff to lock (e.g., Sengdao)
- [ ] Click "ລ໊ອກວັນພັກ"
- [ ] Expected: Holiday locks saved ✅

**Feature 5: Weekend Mapping**
- [ ] Admin panel → "ກໍານົດກະວັນເສົາ-ອາທິດ"
- [ ] Select Main 17 group, month 2026-12
- [ ] Select Saturday (e.g., 2026-12-22)
- [ ] Click "ເບິ່ງລາຍລະອຽດ"
- [ ] Expected: Preview shows mapping from next week's Mon/Tue/Wed shifts
- [ ] Click "ກໍານົດກະວັນເສົາ-ອາທິດ"
- [ ] Expected: Saturday & Sunday shifts updated ✅

---

## 🔧 TROUBLESHOOTING

### Firebase Not Initializing
**Symptom:** "Firebase not loaded" console message  
**Fix:**
1. Check browser console for errors
2. Verify Firebase CDN links in index.html are correct (v10.8.0+)
3. Wait 3-5 seconds for async load
4. Check firebaseReady flag: `console.log(window.firebaseReady)`

### Collections Not Auto-Seeding
**Symptom:** "No collections in Firestore"  
**Fix:**
1. Call manually: `window.firebaseDB.initializeFirestoreCollections()`
2. Check browser console for seed logs
3. Verify Firestore Database is enabled in Firebase Console

### Leave Validator Always Blocking
**Symptom:** All leave requests rejected  
**Fix:**
1. Check `is_leader` field in employees collection
2. Verify name matching (normalize spaces/diacritics)
3. Console log: `await window.leaveValidator.isShiftLeader('ແສງດາວ')`

### Zoom Not Working
**Symptom:** Schedule table doesn't zoom  
**Fix:**
1. Verify schedule table has ID `pdfExportArea`
2. Check zoom controls visible (top-right of screen)
3. Console log: `window.scheduleZoom.currentZoom`
4. Try mouse wheel with Ctrl held

### Merge/Generator/Weekend Buttons Not Visible
**Symptom:** Admin panels don't show features  
**Fix:**
1. Verify logged-in user has `role == 'SUPER_ADMIN'` in localStorage
2. Check browser console for feature initialization errors
3. Manually call: `window.groupMergeController`, `window.scheduleGeneratorController`, `window.weekendMappingController`

---

## 📊 FIRESTORE QUERY LIMITS & PAGINATION

**100-Record Monthly Limit Enforcement:**

Every Firestore query in the app MUST include:
```js
// 1. Filter by month
.where('month_key', '==', '2026-12')

// 2. Apply limit
.limit(100)

// 3. Use cursor for next page
if (hasMore) {
  startAfter(lastDocSnapshot)
  .limit(100)
  .get()
}
```

**Example Usage:**
```js
const result = await firebaseDB.getMonthlyRecords('schedules', '2026-12', 100);
// result = { data: [...], hasMore: boolean, lastDoc: snapshot }
```

---

## 🛡️ SECURITY & FIRESTORE RULES

### Current Mode: Development
**All reads/writes allowed** - for testing only!

### Production Mode (TODO)
Uncomment and deploy these rules from `firestore.rules`:
- Employees: Read all, write admin-only
- Schedules: Read all, write admin-only
- Leave requests: Read own/admin, write own/admin
- Holiday locks: Read all, write admin-only
- Etc.

---

## 📝 CODEBASE NOTES

### Naming Conventions
- **Collections:** snake_case in Firestore (e.g., `leave_requests`)
- **Fields:** snake_case (e.g., `start_date`, `is_leader`)
- **JS Classes:** PascalCase (e.g., `ScheduleZoomController`)
- **Functions:** camelCase (e.g., `initScheduleZoom()`)
- **IDs:** UPPERCASE_SNAKE_CASE (e.g., `SCHED_GRP_MAIN_17_2026-12`)

### Key Global Variables
- `window.firebaseApp` - Firebase app instance
- `window.firestoreDB` - Firestore database reference
- `window.firebaseAuth` - Firebase Auth instance
- `window.firebaseReady` - Boolean flag
- `window.firebaseDB` - Helper functions object
- `window.supabaseClient` - Supabase-compatible wrapper (for gradual migration)
- `window.scheduleZoom` - Zoom controller instance
- `window.leaveValidator` - Leave validator instance
- `window.groupMergeController` - Group merge controller
- `window.scheduleGeneratorController` - Schedule generator
- `window.weekendMappingController` - Weekend mapping

### Language & Localization
- All UI text in Lao language (Noto Sans Lao font)
- Material Symbols for icons
- BCEL brand red (#c01e2e) for primary actions
- Tailwind CSS for styling

---

## 🎓 NEXT STEPS FOR PRODUCTION

1. **Tighten Firestore Rules**
   - Uncomment production rules in `firestore.rules`
   - Deploy via Firebase CLI or Console
   - Test with restricted access

2. **Enable Firebase Auth**
   - Implement Firebase Auth login (replace Supabase)
   - Add custom claims for role-based access
   - Set custom tokens in Firestore rules

3. **Data Migration**
   - Export Supabase data to CSV
   - Import into Firestore via scripts or Console
   - Validate data integrity

4. **Monitor & Optimize**
   - Set up Firebase monitoring in Console
   - Track query costs (Firestore is expensive at scale)
   - Optimize collection structures if needed

5. **Backup & Recovery**
   - Enable automated backups in Firebase Console
   - Test restore procedures
   - Document disaster recovery plan

---

## 📞 SUPPORT & DOCUMENTATION

- **Firebase Console:** https://console.firebase.google.com/project/onlineteam-98ffe
- **Firestore Docs:** https://firebase.google.com/docs/firestore
- **Firebase CLI:** https://firebase.google.com/docs/cli

---

## ✅ IMPLEMENTATION SUMMARY

| Item | Status | File | Lines |
|---|---|---|---|
| Firebase Config | ✅ | `js/firebase-config.js` | 150+ |
| Firestore Helpers | ✅ | `js/firebase-db-helpers.js` | 450+ |
| Security Rules | ✅ | `firestore.rules` | 70+ |
| Zoom Controls | ✅ | `js/zoom-controller.js` | 250+ |
| Leave Validator | ✅ | `js/leave-overlap-validator.js` | 300+ |
| Group Merge | ✅ | `js/group-merge-controller.js` | 450+ |
| Schedule Generator | ✅ | `js/schedule-generator.js` | 650+ |
| Weekend Mapping | ✅ | `js/weekend-mapping.js` | 450+ |
| Index.html Updated | ✅ | `index.html` | 40 scripts added |
| **Total New Code** | **~2,800 lines** | **8 files** | **100% complete** |

---

**All 5 features implemented with BCEL styling, 100-record pagination, and preservation of existing 17-person technical staff scheduling pattern.**

**Ready for Firebase Console deployment & production testing! 🚀**
