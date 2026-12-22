# Troubleshooting Guide: Holiday Duty Assignment & Weekend Shift Sync

## Common Issues & Solutions

### **Issue 1: "✅ Holiday Duty Manager initialized" not appearing in console**

**Symptoms:**
- Holiday duty assignment features not working
- Modal section doesn't show green duty assignment area
- Employee selector button doesn't appear

**Root Causes:**
1. Script not loaded: `js/holiday-duty-manager.js` missing or not referenced
2. Firebase not initialized: `waitForFirestore()` timed out
3. HTML modal not found: `holidayModal` div removed

**Solutions:**
1. **Check script reference:**
   ```html
   <!-- Verify in index.html near line 1216 -->
   <script src="js/holiday-duty-manager.js"></script>
   ```

2. **Check HTML modal structure:**
   - Open index.html
   - Search for `id="holidayDutySection"`
   - Verify it's inside the `holidayModal` div
   - Verify all input IDs exist: `dutyDateInput`, `dutyShiftSelect`, `dutyAssignmentsList`

3. **Check Firebase initialization:**
   - Open DevTools console
   - Type: `window.firebaseDB`
   - Expected: Object with methods like `setDocument`, `queryDocuments`
   - If undefined: Firebase-db-helpers.js not loaded before holiday-duty-manager.js

4. **Force reload:**
   - Hard refresh: `Ctrl+Shift+Delete` (Windows) or `Cmd+Shift+Delete` (Mac)
   - Clear browser cache
   - Close and reopen application

---

### **Issue 2: Holiday duty assignments not saving to Firestore**

**Symptoms:**
- Add employee to duty assignment works (shows in preview)
- Save holiday works (toast appears)
- But reopening app loses the duty assignments
- Or new schedule doesn't show assigned employees

**Root Causes:**
1. Firestore permissions: User doesn't have write access to `holiday_locks`
2. Firestore offline: Browser lost connection during save
3. Function error: `saveHolidayWithDuties()` throwing error silently

**Solutions:**
1. **Check Firestore permissions:**
   - Open Firebase Console
   - Go to Firestore Database → Rules
   - Verify rule allows authenticated writes:
     ```
     allow write: if request.auth != null;
     ```
   - Re-deploy rules if needed

2. **Check browser console for errors:**
   - Open DevTools console while saving holiday
   - Look for: `❌ Error saving holiday duties: ...`
   - Note the error details and check Firestore status

3. **Verify Firestore connection:**
   - Type in console: `firebase.auth().currentUser`
   - Expected: User object (not null)
   - If null: User not authenticated, login first

4. **Manual Firestore check:**
   - Open Firebase Console → Firestore Database
   - Look for `holiday_locks` collection
   - If collection doesn't exist: Manually create it or trigger auto-creation by saving once more
   - Look for documents with `duty_assignments` field

---

### **Issue 3: Holiday duties visible in modal but not in schedule grid**

**Symptoms:**
- Create holiday with duty assignments successfully
- Duty list shows in modal preview
- Save works
- But when viewing schedule, assigned employees don't appear in their shifts

**Root Causes:**
1. Injection not running: `renderScheduleTable()` skipping injection
2. Date mismatch: Holiday dates don't match current month being viewed
3. Shift mismatch: Duty assignments assigned to wrong shift key
4. Data cleared: Schedule data reset before injection completes

**Solutions:**
1. **Check if renderScheduleTable() is running injection:**
   - Open DevTools console
   - Create new schedule or switch schedule tab
   - Look for: `✅ Injected N holiday duty assignments into YYYY-MM`
   - If not present: Injection may be skipped due to `skipHolidayInjection` flag

2. **Verify date range matches:**
   - Holiday created for: 2027-01-13 to 2027-01-14
   - Viewing schedule for: 01/2027 (should match)
   - Check console for warning: `Only inject if date is in current month`

3. **Check Firestore data:**
   - Open Firebase Console
   - View `holiday_locks` collection
   - Find your holiday document
   - Verify `duty_assignments` has correct format:
     ```json
     "duty_assignments": {
       "2027-01-13_shift1": ["name1", "name2"]
     }
     ```
   - Verify keys are exactly `YYYY-MM-DD_shiftN` (lowercase shift)

4. **Force re-render:**
   - Close and reopen holiday modal
   - Create a new schedule for the month
   - Or manually call in console:
     ```javascript
     await renderScheduleTable({ skipHolidayInjection: false });
     ```

---

### **Issue 4: "Weekend Shift Sync Manager initialized" missing from console**

**Symptoms:**
- Weekend shift sync features not working
- Saturday/Sunday shifts remain empty
- No sync indication in UI

**Root Causes:**
1. Script not loaded: `js/weekend-shift-sync.js` missing
2. Firebase initialization timing: Module loaded before Firebase ready
3. Date calculation error: Week math incorrect for certain month boundaries

**Solutions:**
1. **Verify script loaded:**
   - Check index.html line 1217:
     ```html
     <script src="js/weekend-shift-sync.js"></script>
     ```
   - Verify file exists: `C:\Users\bcel\Onlineserviceteam\js\weekend-shift-sync.js`

2. **Check initialization timing:**
   - Console should show logs in order:
     1. `✅ Firestore Database Helpers Loaded`
     2. `✅ Holiday Duty Manager Module Loaded`
     3. `✅ Weekend Shift Sync Manager Module Loaded`
   - If order is wrong: Check script loading order in index.html

3. **Force initialization:**
   - In console type:
     ```javascript
     initWeekendShiftSyncManager();
     ```
   - Should print: `✅ Weekend Shift Sync Manager initialized`

---

### **Issue 5: Weekend shifts not syncing from next week**

**Symptoms:**
- Next week has assignments on Monday
- Current week's Saturday/Sunday remain empty
- No sync toast appears
- No sync log in console

**Root Causes:**
1. Next week's schedule doesn't exist in Firestore
2. Date calculation error: Finding wrong "next week"
3. Firestore query failing: Can't fetch next week's data
4. Schedule data missing: Next Monday has no shift data

**Solutions:**
1. **Verify next week's schedule exists:**
   - Check if you've created/generated next month's schedule
   - For current week ending Jan 10, next week = Jan 11-17
   - That's in 01/2027, so schedule must be created for 01/2027
   - Workaround: Create next month's schedule first, then view current month

2. **Check date calculations:**
   - In console, run:
     ```javascript
     weekendShiftSyncManager.getWeekRange('2027-01-04');
     weekendShiftSyncManager.getNextWeekRange('2027-01-04');
     weekendShiftSyncManager.getWeekendDates('2027-01-04');
     ```
   - Should return proper dates
   - Verify Monday is `2027-01-04` and next Monday is `2027-01-11`

3. **Check Firestore connectivity:**
   - Verify Firestore has `schedules` collection
   - Verify document ID format: `${groupId}_${monthKey}`
   - Example: `main_2027-01` for main group, 01/2027
   - Check if document has data: `data[dateStr].shift1`, etc.

4. **Check console for warnings:**
   - Look for: `⚠️ Weekend Sync: Next week's schedule not found`
   - If present: Create next month's schedule first
   - Look for: `❌ Weekend Shift Sync error: ...`
   - If present: Note the error and check Firestore permissions

5. **Manual sync test:**
   - In console:
     ```javascript
     const sheet = window.scheduleSheets[0]; // Get first schedule
     const result = await weekendShiftSyncManager.syncWeekendShifts(sheet, '2027-01', 'main');
     console.log('Synced:', result);
     ```
   - Should return count > 0 if successful

---

### **Issue 6: Duplicate employees appearing in synced weekend shifts**

**Symptoms:**
- Saturday shows: "ສາຍທອງ ສາຍທອງ" (duplicated)
- Weekend shifts have same names repeated
- Original shift and synced shift both showing

**Root Causes:**
1. Sync running multiple times on same sheet
2. Weekend data not cleared before sync
3. Duty injection + weekend sync both adding same staff

**Solutions:**
1. **Check if sync runs multiple times:**
   - In console, monitor logs while rendering:
     ```javascript
     await renderScheduleTable({ skipWeekendSync: true }); // Skip weekend sync
     await renderScheduleTable(); // Run with sync
     ```
   - Verify sync log count matches expected

2. **Clear weekend shifts before sync:**
   - Use `skipWeekendSync: true` on first render
   - Then `skipWeekendSync: false` on second
   - Or manually:
     ```javascript
     weekendShiftSyncManager.resetWeekendShifts(sheet, ['2027-01-04', '2027-01-05']);
     await renderScheduleTable();
     ```

3. **Check Set deduplication:**
   - Verify this line is correct in `injectDutiesToSchedule()`:
     ```javascript
     [...new Set([...existing, ...newStaff])]
     ```
   - Set should remove duplicates automatically

---

### **Issue 7: Duty assignment form doesn't respond to clicks**

**Symptoms:**
- Green "+" button doesn't open employee selector
- Date/shift inputs don't accept input
- No error in console

**Root Causes:**
1. HTML section not loaded yet: DOM accessed before rendered
2. Event handler not attached: onclick attribute broken
3. Modal hidden/disabled: Parent div has `display: none`

**Solutions:**
1. **Verify modal is visible:**
   - Open holiday modal
   - In DevTools, inspect the green duty section
   - Check computed style: should NOT have `display: none`
   - Check parent chain for hidden elements

2. **Test event handler:**
   - In console, type:
     ```javascript
     document.getElementById('holidayDutySection')
     ```
   - Should return the HTML element (not null)
   - If null: Modal not rendered yet, try after clicking "ກຳນົດວັນພັກພິເສດ"

3. **Check onclick binding:**
   - Right-click green "+" button → Inspect
   - Verify attribute: `onclick="holidayDutyManager.showEmployeeSelector()"`
   - Verify `window.holidayDutyManager` exists:
     ```javascript
     window.holidayDutyManager
     ```

4. **Force DOM update:**
   - Close and reopen holiday modal
   - Or force re-initialization:
     ```javascript
     initHolidayDutyManager();
     ```

---

### **Issue 8: Employee selector modal shows no employees**

**Symptoms:**
- Open employee selector modal
- Empty list appears
- "ກະລຸນາເລືອກພະນັກງານຢ່າງໜ້ອຍ 1 ຄົນ" error on add

**Root Causes:**
1. Users not loaded: `window.users` array empty
2. All users filtered out: Role filtering too strict
3. Modal created before users loaded: Race condition

**Solutions:**
1. **Check users loaded:**
   - In console:
     ```javascript
     window.users
     ```
   - Should show array with employee objects
   - If empty: Wait for users to load (may happen on app startup)
   - If undefined: Users module not loaded

2. **Check filtering logic:**
   - In holiday-duty-manager.js line 70:
     ```javascript
     (window.users || []).filter(u => u && u.role !== 'SUPER_ADMIN')
     ```
   - Verify at least one user has role other than 'SUPER_ADMIN'
   - Try logging:
     ```javascript
     (window.users || []).filter(u => u && u.role !== 'SUPER_ADMIN').length
     ```

3. **Force wait for users:**
   - Close modal
   - Wait 2 seconds for users to load
   - Reopen modal
   - Or manually trigger load in console:
     ```javascript
     // If using existing app function:
     await loadUsers();
     ```

---

### **Issue 9: Performance issues - schedule takes >5 seconds to render**

**Symptoms:**
- UI freezes when creating/rendering schedules
- Holiday injection/weekend sync taking too long
- Browser warns "unresponsive script"

**Root Causes:**
1. Too many holidays with duty assignments
2. Firestore queries slow/timing out
3. Weekend sync calculating too many dates
4. Browser performance issue

**Solutions:**
1. **Skip operations temporarily:**
   - Render without injection:
     ```javascript
     await renderScheduleTable({ skipHolidayInjection: true, skipWeekendSync: true });
     ```
   - If fast: Issue is in injection/sync, not rendering

2. **Optimize Firestore query:**
   - Verify `limit: 100` is set in `queryDocuments()`
   - Check Firestore dashboard for slow queries
   - Consider adding indexes if needed

3. **Check Firestore connection:**
   - Offline mode active? Check online status:
     ```javascript
     navigator.onLine
     ```

4. **Optimize injection logic:**
   - In holiday-duty-manager.js, limit iterations
   - Use early exit if month doesn't match:
     ```javascript
     if (!dateStr.startsWith(monthKey)) continue;
     ```

5. **Enable browser performance tools:**
   - DevTools → Performance tab
   - Record while rendering
   - Look for bottlenecks in script execution

---

### **Issue 10: Changes not persisting after page reload**

**Symptoms:**
- Create holiday with duties and save
- Refresh page
- Holiday duties gone
- No errors in console

**Root Causes:**
1. Firestore save succeeded but data not fetched on reload
2. Browser localStorage not persisting
3. Session invalidated after reload

**Solutions:**
1. **Check if data saved to Firestore:**
   - Open Firebase Console
   - View `holiday_locks` collection
   - Look for your holiday document
   - If not found: Save operation failed silently

2. **Check browser storage:**
   - In console:
     ```javascript
     localStorage.getItem('ot_schedule_sheets')
     ```
   - Should show schedule data as JSON
   - If null: LocalStorage cleared or not saving

3. **Re-login if needed:**
   - After page reload, check auth status:
     ```javascript
     firebase.auth().currentUser
     ```
   - If null: Need to login again

4. **Force reload from Firestore:**
   - In console:
     ```javascript
     await window.holidayDutyManager.loadHolidayDutyAssignments();
     ```
   - Then render schedule:
     ```javascript
     await renderScheduleTable();
     ```

---

## Debug Utilities

### **Console Commands for Troubleshooting**

```javascript
// Check Holiday Duty Manager status
console.log(window.holidayDutyManager);
console.log(window.holidayDutyManager.dutyAssignments);

// Check Weekend Shift Sync status
console.log(window.weekendShiftSyncManager);
console.log(window.weekendShiftSyncManager.syncLog);

// Check Firestore connection
console.log(window.firebaseDB);

// Check users loaded
console.log(window.users.length);

// Check active schedule
const sheet = getActiveSheet();
console.log(sheet.monthKey, sheet.data);

// Manually run injection
const sheet = getActiveSheet();
const count = await window.holidayDutyManager.injectDutiesToSchedule(sheet, sheet.monthKey);
console.log('Injected', count, 'assignments');

// Manually run sync
const count = await window.weekendShiftSyncManager.syncWeekendShifts(getActiveSheet(), getActiveSheet().monthKey, 'main');
console.log('Synced', count, 'days');

// Force re-render
await renderScheduleTable();
```

---

## Contacting Support

If issues persist after trying above solutions:

1. **Collect diagnostic info:**
   - Browser type and version
   - App version/URL
   - Steps to reproduce
   - Console output/errors
   - Firestore collection snapshots

2. **Provide logs:**
   - Right-click → "Inspect" → Console tab
   - Right-click → "Save all as text file"
   - Attach to support ticket

3. **Provide Firestore data:**
   - Firebase Console → Export collection
   - Or screenshot of `holiday_locks` documents
   - Redact sensitive names if needed

---

## Document Version
- **Version:** 1.0
- **Last Updated:** 2026-12-20
- **Status:** ✅ Complete

---
