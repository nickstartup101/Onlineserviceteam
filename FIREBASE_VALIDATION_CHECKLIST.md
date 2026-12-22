# Firebase Firestore Migration Validation Checklist

**Objective:** Verify that all Firebase initialization, Firestore collections, and 5 features are working correctly.

---

## 🚀 QUICK START - BROWSER CONSOLE TESTS

### 1. Firebase Initialization Check
Open browser DevTools (F12) → Console tab, then paste:

```js
// Test 1: Check Firebase loaded
console.log("Firebase loaded?", typeof firebase !== 'undefined');
console.log("Firebase app ready?", window.firebaseApp !== null);
console.log("Firestore ready?", window.firebaseReady === true);
console.log("Firestore DB:", window.firestoreDB);
```

**Expected Output:**
```
Firebase loaded? true
Firebase app ready? true
Firestore ready? true
Firestore DB: Firestore {...}
```

---

### 2. Firestore Collections Auto-Initialization
```js
// Test 2: Trigger manual initialization
await window.firebaseDB.initializeFirestoreCollections();
console.log("Collections initialized!");

// List all collections (wait 2 seconds)
setTimeout(async () => {
  const collections = await window.firestoreDB.listCollections();
  console.log("Collections:", collections.map(c => c.id));
}, 2000);
```

**Expected Output:**
```
Collections: ['employees', 'groups', 'app_metadata', 'schedules', 'leave_requests', ...]
```

---

### 3. Test Firebase Database Helpers
```js
// Test 3: Get all employees
const employees = await window.firebaseDB.getAllDocuments('employees');
console.log("Total employees:", employees.length);
console.log("First employee:", employees[0]);

// Test 4: Get monthly records
const schedules = await window.firebaseDB.getMonthlyRecords('schedules', '2026-12', 100);
console.log("December schedules:", schedules.data.length);
console.log("Has more?", schedules.hasMore);
```

**Expected Output:**
```
Total employees: 25 (or your custom number)
First employee: {user_code: 'ADMIN', name_lao: '...', role: 'SUPER_ADMIN', ...}
December schedules: 0 (empty until you create them)
Has more? false
```

---

### 4. Test Feature 1: Zoom Controller
```js
// Test 5: Zoom controller
console.log("Zoom controller loaded?", window.scheduleZoom !== undefined);
console.log("Current zoom level:", window.scheduleZoom.currentZoom);

// Try zooming
window.scheduleZoom.zoomIn();
console.log("After zoom in:", window.scheduleZoom.currentZoom);

window.scheduleZoom.resetZoom();
console.log("After reset:", window.scheduleZoom.currentZoom);
```

**Expected Output:**
```
Zoom controller loaded? true
Current zoom level: 1
After zoom in: 1.1
After reset: 1
```

---

### 5. Test Feature 2: Leave Overlap Validator
```js
// Test 6: Leave validator
console.log("Leave validator loaded?", window.leaveValidator !== undefined);

// Test staff detection
const isLeader = await window.leaveValidator.isShiftLeader('ແສງດາວ');
console.log("Is 'ແສງດາວ' a leader?", isLeader);

// Test conflict detection
const conflict = await window.leaveValidator.checkLeaveConflict(
  '2026-12-15',
  '2026-12-15',
  'Shift 1',
  'ພະນັກງານ'  // non-leader
);
console.log("Conflict (non-leader)?", conflict);
```

**Expected Output:**
```
Leave validator loaded? true
Is 'ແສງດາວ' a leader? true
Conflict (non-leader)? false (depends on existing leaves)
```

---

### 6. Test Feature 3: Group Merge Controller
```js
// Test 7: Group merge controller
console.log("Group merge controller loaded?", window.groupMergeController !== undefined);

// Get available groups
const groups = await window.firebaseDB.getAllDocuments('groups');
console.log("Available groups:", groups.map(g => g.name));
```

**Expected Output:**
```
Group merge controller loaded? true
Available groups: ['ກຸ່ມວິຊາການຫຼັກ 17 ຄົນ', 'ກຸ່ມພະນັກງານສົນທິສັນຍາ 7 ຄົນ']
```

---

### 7. Test Feature 4: Schedule Generator
```js
// Test 8: Schedule generator
console.log("Schedule generator loaded?", window.scheduleGeneratorController !== undefined);

// Verify method exists
console.log("Has generateZigzag?", typeof window.scheduleGeneratorController.generateZigzag === 'function');
console.log("Has lockHolidayDuty?", typeof window.scheduleGeneratorController.lockHolidayDuty === 'function');
```

**Expected Output:**
```
Schedule generator loaded? true
Has generateZigzag? true
Has lockHolidayDuty? true
```

---

### 8. Test Feature 5: Weekend Mapping
```js
// Test 9: Weekend mapping controller
console.log("Weekend mapping loaded?", window.weekendMappingController !== undefined);

// Verify method exists
console.log("Has calculateWeekendMapping?", typeof window.weekendMappingController.calculateWeekendMapping === 'function');
console.log("Has applyWeekendMapping?", typeof window.weekendMappingController.applyWeekendMapping === 'function');
```

**Expected Output:**
```
Weekend mapping loaded? true
Has calculateWeekendMapping? true
Has applyWeekendMapping? true
```

---

## 📋 MANUAL UI TESTING

### Feature 1: Zoom Controls
**Location:** Any page with a schedule table

**Steps:**
1. Open the schedule viewing page
2. Look for zoom controls in the top-right corner (percentage + buttons)
3. Test interactions:
   - [ ] Click `+` button → schedule zooms in
   - [ ] Click `-` button → schedule zooms out
   - [ ] Click `%` button → zoom resets to 100%
   - [ ] On desktop: `Ctrl+Scroll` → zoom changes
   - [ ] On desktop: `Ctrl+Plus` → zoom in
   - [ ] On desktop: `Ctrl+Minus` → zoom out
   - [ ] On mobile: 2-finger pinch → zoom

**Expected Behavior:**
- Zoom range: 50%-250%
- Zoom % displayed correctly
- Table scrollable when zoomed
- Sticky headers remain at top

---

### Feature 2: Leave Request Validation
**Location:** Leave request submission form

**Steps:**
1. Admin panel → Leave Management
2. Try to create conflicting leaves:
   - [ ] Create leave: Staff A, 2026-12-15, Shift 1
   - [ ] Try to create: Staff B (different person), same date/shift
   - [ ] Expected: Error message "Staff + Staff leaves blocked"
   - [ ] Try to create: Shift Leader, same date/shift
   - [ ] Expected: Success ✅ (exception allowed)

**Expected Behavior:**
- Staff + Staff = ❌ Blocked
- Leader + Staff = ✅ Allowed
- Error toast shown with reason
- Form not submitted

---

### Feature 3: Group Merge
**Location:** Admin panel → Merge Groups

**Steps:**
1. Click "ລວມກຸ່ມໄວ້ໃນຕາຕະລາງດຽວ" button
2. [ ] Select Group 1: "ກຸ່ມວິຊາການຫຼັກ 17 ຄົນ"
3. [ ] Select Group 2: "ກຸ່ມພະນັກງານສົນທິສັນຍາ 7 ຄົນ"
4. [ ] Select Month: 2026-12
5. [ ] Click "ລວມ ແລະ ເບິ່ງ"
6. Expected: Unified schedule table shows all 24 members
7. [ ] Verify original groups NOT modified
8. [ ] Click "ດາວໂຫຼດ" → download CSV

**Expected Behavior:**
- Merged schedule displays correctly
- Shows all members from both groups
- Original group documents untouched
- CSV export works
- Preview shows "10-day sample + Load More"

---

### Feature 4: Zigzag Pattern & Holiday Lock
**Location:** Admin panel → Schedule Generator

**Steps:**

**Part A: Zigzag Generator**
1. Click "ສະໂມສາ" tab
2. [ ] Select Group: "ກຸ່ມວິຊາການຫຼັກ 17 ຄົນ"
3. [ ] Select Month: 2026-12
4. [ ] Select Week 1 baseline (Mon-Thu):
   - [ ] Pick 4 different staff members
   - [ ] (These become Shift Leaders for rotation)
5. [ ] Click "ສະໂມສາ Zigzag"
6. Expected: Schedule generated for Weeks 2-4

**Verification:**
- [ ] Check Firestore: `schedules` collection has new document
- [ ] Week 2: Different staff assigned (rotated from Week 1)
- [ ] Week 3: Different again (rotated from Week 2)
- [ ] Week 4: Rotated again
- [ ] All 17 members get equal shifts (fair rotation)

**Part B: Holiday Duty Lock**
1. Click "ລ໊ອກວັນພັກ" tab
2. [ ] Select holiday date range: 2026-12-20 to 2026-12-22
3. [ ] Select staff to lock: "ແສງດາວ" for Shift 1
4. [ ] Click "ລ໊ອກວັນພັກ"
5. Expected: Holiday lock saved to Firestore

**Verification:**
- [ ] Check Firestore: `holiday_locks` collection has new document
- [ ] Try to regenerate schedule → locked assignment NOT overwritten
- [ ] Locked staff assigned to same shift on locked dates

**Expected Behavior:**
- Zigzag follows 17-person rotation
- Locked assignments persist
- No overwrites during re-generation
- Toast confirmations show

---

### Feature 5: Weekend Assignment from Next Week
**Location:** Admin panel → Assign Weekend Shifts

**Steps:**
1. Click "ກໍານົດກະວັນເສົາ-ອາທິດ" button
2. [ ] Select Group: "ກຸ່ມວິຊາການຫຼັກ 17 ຄົນ"
3. [ ] Select Saturday: 2026-12-22
4. [ ] Click "ເບິ່ງລາຍລະອຽດ"
5. Expected: Preview shows mapping:
   - Sat Shift 1 ← Next Mon Shift 1
   - Sat Shift 2 ← Next Mon Shift 2
   - Sat Shift 3 ← Next Mon Shift 3
   - Sun Shift 1 ← Next Tue Shift 1
   - Sun Shift 2 ← Next Tue Shift 2
   - Sun Shift 3 ← Next Tue Shift 3
6. [ ] Click "ກໍານົດກະວັນເສົາ-ອາທິດ"
7. Expected: Schedule updated

**Verification:**
- [ ] Check Firestore: `schedules` document updated
- [ ] Saturday & Sunday have correct staff assignments
- [ ] Mapping matches next week's Mon/Tue/Wed shifts
- [ ] Holiday locks respected (not overwritten)

**Expected Behavior:**
- Preview shows before applying
- Mapping calculated correctly
- Firestore updated via batch operation
- Toast confirmation shown

---

## 🔍 FIRESTORE CONSOLE VERIFICATION

### Step 1: Check Collections Exist
1. Go to: https://console.firebase.google.com/project/onlineteam-98ffe
2. Click "Firestore Database"
3. Verify collections:
   - [ ] `employees` (25 docs)
   - [ ] `groups` (2 docs)
   - [ ] `app_metadata` (1 doc)
   - [ ] Others as added by features

### Step 2: Verify Employee Document
1. Click `employees` collection
2. Click any employee document (e.g., "ADMIN")
3. Verify fields:
   - [ ] `user_code` (string)
   - [ ] `name_lao` (Lao text)
   - [ ] `full_name` (English)
   - [ ] `role` (string)
   - [ ] `is_leader` (boolean)
   - [ ] `dept` (string)
   - [ ] `phone` (string)

### Step 3: Verify Schedule Document
1. Click `schedules` collection (after generating)
2. Click any schedule document
3. Verify fields:
   - [ ] `month_key` (e.g., "2026-12")
   - [ ] `group_id` (string)
   - [ ] `data` (nested object with days)

### Step 4: Check Security Rules
1. Go to Firestore Database → Rules tab
2. Verify content (should allow all in dev mode):
   ```
   allow read, write, delete: if true;
   ```
3. Comment or deploy production rules when ready

---

## ✅ SIGN-OFF CHECKLIST

### Core Firebase
- [ ] Firebase SDK loads successfully
- [ ] Firestore database connects
- [ ] Collections auto-initialize
- [ ] CRUD helpers work
- [ ] Monthly pagination works (100-record limit)

### Feature 1: Zoom
- [ ] Zoom controls visible
- [ ] Pinch-zoom works (mobile)
- [ ] Keyboard shortcuts work (desktop)
- [ ] Mouse wheel zoom works (desktop)
- [ ] Zoom % displays correctly

### Feature 2: Leave Validation
- [ ] Staff + Staff leaves blocked
- [ ] Leader + Staff allowed
- [ ] Real-time conflict detection
- [ ] Toast error messages clear
- [ ] Firestore queries work

### Feature 3: Group Merge
- [ ] Admin UI opens
- [ ] Group selection works
- [ ] Merge preview displays correctly
- [ ] CSV export downloads
- [ ] Original groups untouched

### Feature 4: Zigzag Generator
- [ ] Zigzag tab UI works
- [ ] Week 1 baseline selection works
- [ ] Zigzag generation creates correct rotation
- [ ] Holiday lock tab works
- [ ] Holiday locks persist and prevent overwrites

### Feature 5: Weekend Mapping
- [ ] Admin UI opens
- [ ] Saturday selection works
- [ ] Mapping preview shows next-week shifts
- [ ] Apply button updates Firestore
- [ ] Schedule correctly updated

### Production Readiness
- [ ] No console errors
- [ ] All features responsive on mobile/tablet/desktop
- [ ] BCEL branding colors (#c01e2e) applied
- [ ] Lao language preserved
- [ ] PWA still works
- [ ] Service Worker unaffected

---

## 🐛 TROUBLESHOOTING GUIDE

| Issue | Cause | Solution |
|---|---|---|
| "Firebase SDK not loaded" | CDN slow/blocked | Check index.html has Firebase CDN links; refresh page; check Internet |
| "Firestore not ready" | Async timing issue | Wait 3-5 seconds; check console for errors; check Firebase Console is accessible |
| Collections don't exist | Auto-init didn't run | Manually call `window.firebaseDB.initializeFirestoreCollections()` in console |
| Leave validator always blocks | Name mismatch | Check employee names in Firestore match exactly (case-sensitive, Lao chars) |
| Zoom not working | Table ID mismatch | Ensure schedule table has ID `pdfExportArea`; check zoom controls visible |
| Group merge empty | No schedules created | Create a schedule first via Schedule Generator |
| Zigzag pattern wrong | Week 1 baseline issue | Verify 4 unique staff selected; check 17-member group loaded |
| Weekend mapping empty | Next week has no shifts | Generate schedule for next month first |

---

## 📞 SUPPORT

If issues persist:
1. Check browser console for specific errors (F12 → Console)
2. Check Firebase Console for quota/permission issues
3. Verify security rules allow operations (should in dev mode)
4. Clear browser cache and reload (Ctrl+Shift+R)
5. Try in private/incognito window
6. Contact Firebase support if credentials invalid

---

**Expected Result:** All 5 features working, Firestore collections created, app fully functional on Firefox/Chrome/Safari. ✅

