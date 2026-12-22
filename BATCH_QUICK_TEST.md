# 🧪 BATCH MANAGER QUICK TEST GUIDE

## 5-Minute Quick Test

### **Setup**
1. Open app in browser
2. Navigate to Home → Schedule
3. Click "ກຳນົດວັນພັກພິເສດ & ປະຈຳການຖືກໃຈ"

---

## **Test Scenario: 2 Holidays × 2 Shifts × 3 Employees = 12 Total Items**

### **Step 1: Add Holiday #1 to Queue**
```
Input:
  Title: "ບຸນປີໃໝ່ລາວ"
  Start: 2027-01-13
  End: 2027-01-14

Click: "ເພີ່ມວັນພັກໃນຄິວ"

Expected Output:
  ✅ Toast: "ວັນພັກ 'ບຸນປີໃໝ່ລາວ' ເພີ່ມໃນຄິວແລ້ວ"
  ✅ Staged queue shows blue card for holiday #1
  ✅ Badge shows "1"
```

---

### **Step 2: Add Holiday #2 to Queue**
```
Input:
  Title: "ບຸນເວົ້າກາຫວ່າງ"
  Start: 2027-02-20
  End: 2027-02-21

Click: "ເພີ່ມວັນພັກໃນຄິວ"

Expected Output:
  ✅ Toast: "ວັນພັກ 'ບຸນເວົ້າກາຫວ່າງ' ເພີ່ມໃນຄິວແລ້ວ"
  ✅ Staged queue shows 2 blue holiday cards
  ✅ Badge shows "2"
```

---

### **Step 3: Batch Create 2 Shifts × 3 Employees**
```
Input - Date:
  Date From: 2027-01-13
  Date Range Toggle: OFF (single date only)

Input - Shifts (Multi-Select):
  ☑ ກະ 1 (08:00-16:00)
  ☑ ກະ 2 (12:00-20:00)
  ☐ ກະ 3 (20:00-08:00)

Input - Employees (Multi-Select):
  Scroll and select:
  ☑ ສາຍທອງ
  ☑ ແພັກເກີ້
  ☑ ນິກກີ້
  (Leave others unchecked)

Click: "ເພີ່ມໃນຄິວ (Batch)"

Expected Output:
  ✅ Toast: "ເພີ່ມ 6 ປະຈຳການໃນຄິວ"
  ✅ Explanation: 1 date × 2 shifts × 3 employees = 6 assignments
  ✅ Form cleared (all inputs reset)
  ✅ Staged queue shows:
     - 2 blue holiday cards
     - 1 green duty card for 2027-01-13
  ✅ Badge shows "9" (2 holidays + 1 duty group = 9 items in display)
```

---

### **Step 4: Inspect Staged Queue Preview**
```
Expected to See:
  
  BLUE CARD #1 (Holiday):
    ┌─────────────────────────────────┐
    │ ບຸນປີໃໝ່ລາວ                       │
    │ 2027-01-13 ຫາ 2027-01-14          │
    │                            [X]  │
    └─────────────────────────────────┘

  BLUE CARD #2 (Holiday):
    ┌─────────────────────────────────┐
    │ ບຸນເວົ້າກາຫວ່າງ                   │
    │ 2027-02-20 ຫາ 2027-02-21          │
    │                            [X]  │
    └─────────────────────────────────┘

  GREEN CARD (Duties):
    ┌─────────────────────────────────┐
    │ 2027-01-13                      │
    │ ກະ 1: ສາຍທອງ, ແພັກເກີ້, ນິກກີ້    │
    │ ກະ 2: ສາຍທອງ, ແພັກເກີ້, ນິກກີ້    │
    │                            [X]  │
    └─────────────────────────────────┘

✅ Each card has an [X] button to remove
✅ Badge shows item count (top right of section)
```

---

### **Step 5: Test Deduplication (Bonus)**
```
Repeat Step 3 with same date/shifts/employees

Expected Output:
  ✅ Toast: "ເພີ່ມ 0 ປະຈຳການໃນຄິວ"
  ✅ No duplicates added (system prevented them)
  ✅ Staged queue unchanged
  ✅ Badge still shows same count
```

---

### **Step 6: Batch Save to Firestore**
```
Click: "ບັນທຶກວັນພັກ & ປະຈຳການ" (Blue button at bottom)

Expected Output:
  ✅ Modal closes
  ✅ Toast: "✅ ສຳເລັດ, ບັນທຶກ 2 ວັນພັກ ແລະ 6 ປະຈຳການ"
  ✅ Schedule auto-renders with injected duties
  ✅ Console shows: "✅ Injected N holiday duty assignments..."
```

---

### **Step 7: Verify Data in Firestore**
```
1. Open Firebase Console:
   https://console.firebase.google.com/project/onlineteam-98ffe

2. Go to: Firestore Database → holiday_locks collection

3. Expected to see:
   - New document: "ບຸນປີໃໝ່ລາວ"
     - duty_assignments: {
         "2027-01-13_shift1": ["ສາຍທອງ", "ແພັກເກີ້", "ນິກກີ້"],
         "2027-01-13_shift2": ["ສາຍທອງ", "ແພັກເກີ້", "ນິກກີ້"]
       }
     - batch_created: true
   
   - New document: "ບຸນເວົ້າກາຫວ່າງ"
     - duty_assignments: {} (empty, no duties assigned to this holiday)
     - batch_created: true

✅ Both documents saved successfully
✅ No data corruption in existing holidays
```

---

### **Step 8: Verify Auto-Injection in Schedule**
```
1. Navigate to: Schedule tab (if not already there)

2. Check Month 01/2027:
   Look for 2027-01-13 and 2027-01-14 rows
   
   Expected to see:
   ┌─────────────────────────┐
   │ 2027-01-13  THU        │
   │ ກະ 1: ສາຍທອງ ແພັກເກີ້ ນິກກີ້│
   │ ກະ 2: ສາຍທອງ ແພັກເກີ້ ນິກກີ້│
   │ ກະ 3: (ວ່າງ)            │
   └─────────────────────────┘

   ┌─────────────────────────┐
   │ 2027-01-14  FRI        │
   │ ກະ 1: ສາຍທອງ ແພັກເກີ້ ນິກກີ້│
   │ ກະ 2: ສາຍທອງ ແພັກເກີ້ ນິກກີ້│
   │ ກະ 3: (ວ່າງ)            │
   └─────────────────────────┘

✅ Assigned employees show in correct shifts
✅ No duplicates within same shift
✅ ກະ 3 remains empty (not assigned)

3. Check Month 02/2027:
   Look for 2027-02-20 and 2027-02-21 rows
   
   Expected to see:
   ┌─────────────────────────┐
   │ 2027-02-20  WED        │
   │ ກະ 1: (ວ່າງ)            │
   │ ກະ 2: (ວ່າງ)            │
   │ ກະ 3: (ວ່າງ)            │
   └─────────────────────────┘

   (No assignments for this holiday, as expected)

✅ Both months handled correctly
✅ Existing schedules unaffected
```

---

## ✅ Full Test Checklist

### **UI/UX (3 min)**
- [ ] Modal opens with 4 sections visible
- [ ] All Lao labels display correctly
- [ ] Green section for batch assignments
- [ ] Amber section for queue preview
- [ ] Item count badge shows "9" after steps 1-3

### **Functionality (5 min)**
- [ ] Add Holiday #1 → Blue card appears
- [ ] Add Holiday #2 → 2nd blue card appears
- [ ] Add batch (2 shifts × 3 employees) → Green card appears
- [ ] Deduplication works (no double entries)
- [ ] Remove buttons work (click X on card)
- [ ] Clear Queue button empties all items
- [ ] Save button triggers Firestore save + modal close

### **Data Integrity (3 min)**
- [ ] Firestore has 2 new holiday documents
- [ ] duty_assignments correctly structured
- [ ] No corruption of existing holidays
- [ ] batch_created: true flag set

### **Schedule Integration (3 min)**
- [ ] Auto-inject works after save
- [ ] Employees appear in correct shifts
- [ ] No duplicates in same shift
- [ ] Multiple months handled
- [ ] Existing schedules unchanged

### **Performance (1 min)**
- [ ] Modal interactions < 100ms
- [ ] Batch save < 2 seconds
- [ ] Auto-inject < 1 second
- [ ] Schedule renders smoothly

---

## 🎯 Expected Results

**Before Test:**
```
holiday_locks collection:
  - Existing holidays only
```

**After Test:**
```
holiday_locks collection:
  - 2 new holidays with batch_created: true
  - duty_assignments properly structured
  - No data loss or corruption
```

**Schedule View:**
```
January 2027:
  2027-01-13: ກະ 1 & 2 show 3 employees each
  2027-01-14: ກະ 1 & 2 show 3 employees each

February 2027:
  2027-02-20: All shifts empty (expected)
  2027-02-21: All shifts empty (expected)
```

**Console Output:**
```
✅ Holiday Batch Manager Module Loaded
✅ Holiday Batch Manager initialized
✅ Injected N holiday duty assignments into 2027-01
✅ Injected N holiday duty assignments into 2027-02
```

---

## 🆘 Troubleshooting

| Issue | Expected vs Actual | Solution |
|-------|-------------------|----------|
| Modal doesn't show batch section | Missing green "Batch Assignment" area | Hard refresh: Ctrl+Shift+Delete |
| Staged queue doesn't update | Items added but preview doesn't show | Check browser console for errors |
| Holidays not saved to Firestore | Toast says success but no data | Check Firebase auth (need to login) |
| Injected assignments blank | Duties saved but schedule shows empty | Check schedule month matches holiday dates |
| Performance slow | Modal interactions take > 500ms | Clear browser cache and reload |

---

## ⏱️ Time Estimates

- **Full Test (Steps 1-8):** ~15 minutes
- **Quick Verification (Steps 1-6):** ~5 minutes
- **Firestore Verification Only:** ~2 minutes

---

**Test Version:** 1.0  
**Last Updated:** December 23, 2026  
**Status:** ✅ Ready to Execute
