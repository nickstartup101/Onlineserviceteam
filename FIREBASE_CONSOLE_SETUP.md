# Firebase Console Setup & Deployment Guide

**Project:** Online Team - BCEL  
**Firebase Project ID:** `onlineteam-98ffe`  
**Firebase Console URL:** https://console.firebase.google.com/project/onlineteam-98ffe

---

## ⚡ 5-MINUTE QUICK START

### 1. Enable Firestore Database
```
1. Go to: https://console.firebase.google.com/project/onlineteam-98ffe
2. Left sidebar → "Firestore Database"
3. Click "Create Database"
4. Select "Start in Development Mode"
5. Location: us-central1
6. Click "Create"
7. Wait 1-2 minutes for creation
```

✅ **Status:** Firestore now active!

---

### 2. Deploy Security Rules
```
# Option A: Firebase CLI (Recommended)
firebase deploy --only firestore:rules

# Option B: Manual via Console
1. Firestore Database → "Rules" tab
2. Copy content from firestore.rules file (in project root)
3. Click "Publish"
4. Wait for deployment
```

✅ **Status:** Security rules deployed!

---

### 3. Test Firebase Connection
```
1. Open app in browser: http://localhost:8000 (or your URL)
2. Open DevTools: F12 → Console
3. Paste: console.log(window.firebaseReady)
4. Expected: true
5. Paste: await window.firebaseDB.getAllDocuments('employees')
6. Expected: Array of 25 employee objects
```

✅ **Status:** Firebase working!

---

## 🗂️ FIRESTORE COLLECTIONS GUIDE

### Auto-Created Collections (On First App Load)

| Collection | Purpose | Auto-Seed? | Record Count |
|---|---|---|---|
| `employees` | Staff directory | YES | 25 (1 admin + 24 staff) |
| `groups` | Staff groupings | YES | 2 (Main 17 + Contract 7) |
| `app_metadata` | App config & metadata | YES | 1 |

### Manual Collections (Created by Users)

| Collection | Purpose | Usage | Record Limit |
|---|---|---|---|
| `schedules` | Monthly schedules | Created via Schedule Generator | 100/month |
| `leave_requests` | Time-off requests | Created via Leave form | 100/month |
| `shift_swaps` | Shift exchanges | Created via Swap form | 100/month |
| `holiday_locks` | Holiday duty assignments | Feature 4: Holiday Lock | 100/month |
| `knowledge_library` | Library articles | Knowledge Library admin | Unlimited |

---

## 🔒 FIRESTORE SECURITY RULES

### Current Mode: Development (Allow All)
**File:** `firestore.rules`

```firestore
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Development mode: Allow all operations
    allow read, write, delete: if true;
  }
}
```

**⚠️ SECURITY WARNING:** Only for testing! **DO NOT use in production.**

---

### Production Mode (Recommended)

#### Step 1: Uncomment Production Rules
In `firestore.rules`, replace development rules with:

```firestore
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    
    // Allow if user is authenticated
    function isAuth() {
      return request.auth != null;
    }
    
    // Allow if user is admin
    function isAdmin() {
      return request.auth.token.role == 'SUPER_ADMIN';
    }
    
    // --- COLLECTIONS ---
    
    match /employees/{document=**} {
      allow read: if isAuth();
      allow write, delete: if isAdmin();
    }
    
    match /groups/{document=**} {
      allow read: if isAuth();
      allow write, delete: if isAdmin();
    }
    
    match /schedules/{document=**} {
      allow read: if isAuth();
      allow write, delete: if isAdmin();
    }
    
    match /leave_requests/{document=**} {
      allow read: if isAuth();
      allow create: if isAuth();
      allow update, delete: if isAuth() && (resource.data.employee_id == request.auth.uid || isAdmin());
    }
    
    match /shift_swaps/{document=**} {
      allow read: if isAuth();
      allow create: if isAuth();
      allow update, delete: if isAuth() && (resource.data.requester_id == request.auth.uid || isAdmin());
    }
    
    match /holiday_locks/{document=**} {
      allow read: if isAuth();
      allow write, delete: if isAdmin();
    }
    
    match /knowledge_library/{document=**} {
      allow read: if true;
      allow write, delete: if isAdmin();
    }
    
    match /app_metadata/{document=**} {
      allow read: if isAuth();
      allow write, delete: if isAdmin();
    }
  }
}
```

#### Step 2: Enable Firebase Auth
```
1. Left sidebar → "Authentication"
2. Click "Get Started"
3. Select "Email/Password"
4. Toggle "Enable"
5. Click "Save"
```

#### Step 3: Add Custom Claims
(Requires backend/Cloud Functions setup)

```js
// Example: Set admin role in Cloud Functions
admin.auth().setCustomUserClaims(uid, { role: 'SUPER_ADMIN' })
```

#### Step 4: Deploy Rules
```
firebase deploy --only firestore:rules
```

✅ **Status:** Production-ready security!

---

## 📊 DATABASE SETTINGS

### Firestore Database Optimization

**Location:** Firestore Database → Settings

Recommended settings:
- **Multi-region:** Europe (cost optimization)
- **Backups:** Enable automated daily backups
- **Deletion Policy:** 7-day retention for deleted documents

---

## 💳 BILLING & QUOTA

### Free Tier Limits
- **Stored Data:** 1 GB
- **Writes:** 20,000/day
- **Reads:** 50,000/day
- **Deletes:** 20,000/day

### Pricing Estimation
- **1,000 reads/day:** ~$0.06/month
- **100 writes/day:** ~$0.012/month
- **10 GB stored:** ~$1.5/month

**Total:** ~$2-5/month for small team

### Monitor Usage
```
1. Go to: Google Cloud Console
2. Billing → Budgets & Alerts
3. Create alert for $5/month
4. Set up email notifications
```

---

## 🔧 COMMON ADMINISTRATION TASKS

### Task 1: Seed Initial Data

```js
// Browser console - paste after Firebase ready
await window.firebaseDB.initializeFirestoreCollections();
console.log("✅ Initial data seeded!");
```

**What it creates:**
- 25 employees (admin + 24 staff)
- 2 groups (Main 17 + Contract 7)
- 1 app metadata document

---

### Task 2: Clear All Data (Reset Database)

```js
// Browser console - WARNING: DELETES EVERYTHING
async function clearFirestore() {
  const collections = ['employees', 'groups', 'schedules', 'leave_requests', 'shift_swaps', 'holiday_locks', 'knowledge_library', 'app_metadata'];
  for (let col of collections) {
    const docs = await window.firestoreDB.collection(col).get();
    for (let doc of docs.docs) {
      await doc.ref.delete();
    }
  }
  console.log("✅ All data cleared!");
}
clearFirestore();
```

⚠️ **CAUTION:** This cannot be undone! Back up data first.

---

### Task 3: Export Data to CSV

```js
// Export employees to CSV
async function exportEmployeesCSV() {
  const employees = await window.firebaseDB.getAllDocuments('employees');
  const csv = [
    ['user_code', 'name_lao', 'full_name', 'role', 'is_leader', 'dept', 'phone'].join(','),
    ...employees.map(e => [
      e.user_code, e.name_lao, e.full_name, e.role, 
      e.is_leader ? 'Yes' : 'No', e.dept, e.phone
    ].join(','))
  ].join('\n');
  
  const a = document.createElement('a');
  a.href = 'data:text/csv,' + encodeURIComponent(csv);
  a.download = 'employees.csv';
  a.click();
}
exportEmployeesCSV();
```

---

### Task 4: Import Data from CSV

```js
// Requires CSV file parsing (not included)
// Use Google Sheets → Firestore import tool (better)
// Or Firebase Extensions → CSV import
```

**Recommended:** Use Firebase Console's native import features

---

### Task 5: Monitor Real-Time Usage

```
1. Firebase Console → "Usage" tab
2. View charts for:
   - Reads (green line)
   - Writes (blue line)
   - Deletes (red line)
   - Stored data (yellow)
3. Set up alerts in Google Cloud Billing
```

---

## 🛡️ BACKUP & DISASTER RECOVERY

### Enable Automated Backups
```
1. Firebase Console → Firestore Database
2. Click "Backups" tab
3. Click "Create Schedule"
4. Frequency: Daily
5. Retention: 7 days
6. Click "Create"
```

### Manual Backup
```
1. Firebase Console → Firestore Database
2. Click "Backups" tab
3. Click "Create Backup"
4. Select collections to backup
5. Click "Create Backup"
6. Wait 5-10 minutes
```

### Restore from Backup
```
1. Firebase Console → Firestore Database
2. Click "Backups" tab
3. Find backup, click "Restore"
4. Select target database
5. Click "Restore"
6. ⚠️ This overwrites existing data!
```

---

## 🚨 TROUBLESHOOTING

### Issue: "Firestore Database not found"
**Solution:**
1. Click "Create Database" button
2. Select "Development Mode"
3. Choose region us-central1
4. Wait for creation

---

### Issue: "Permission denied" on reads/writes
**Solution:**
1. Check Security Rules (should be `allow read, write, delete: if true;` in dev)
2. Click "Publish" to deploy rules
3. Wait 1-2 minutes
4. Refresh browser

---

### Issue: "Quota exceeded"
**Solution:**
1. Check billing settings (may need to enable paid tier)
2. Reduce query frequency
3. Use pagination (100-record limit enforced)
4. Set up billing alerts

---

### Issue: "Collections not showing in Console"
**Solution:**
1. Load app in browser
2. Open DevTools console
3. Run: `await window.firebaseDB.initializeFirestoreCollections()`
4. Refresh Firebase Console
5. Collections should appear

---

## 📱 MOBILE TESTING

### iOS (Apple)
1. Open Safari on iPad/iPhone
2. Go to: `http://<your-domain>/` (not localhost)
3. Tap Share → Add to Home Screen
4. Test all 5 features
5. Test offline mode

### Android
1. Open Chrome on Android phone
2. Go to: `http://<your-domain>/`
3. Tap menu → "Install app" or "Add to Home Screen"
4. Test all 5 features
5. Test offline mode

---

## 📞 SUPPORT RESOURCES

- **Firebase Console:** https://console.firebase.google.com/project/onlineteam-98ffe
- **Firebase Docs:** https://firebase.google.com/docs/firestore
- **Firestore Rules Guide:** https://firebase.google.com/docs/firestore/security/start
- **Firebase CLI Reference:** https://firebase.google.com/docs/cli
- **Pricing Calculator:** https://cloud.google.com/products/calculator

---

## ✅ DEPLOYMENT CHECKLIST

Before going live:

- [ ] Firestore Database created & enabled
- [ ] Security Rules deployed (production mode)
- [ ] Firebase Auth enabled (optional for user management)
- [ ] Backups configured (daily, 7-day retention)
- [ ] Billing alerts set up ($5/month threshold)
- [ ] Data imported/seeded
- [ ] All 5 features tested on mobile/desktop
- [ ] PWA install tested
- [ ] Offline persistence tested
- [ ] Support team trained on console
- [ ] Documentation updated

---

**You're ready to launch! 🚀**

For questions or issues, refer to the [FIREBASE_VALIDATION_CHECKLIST.md](./FIREBASE_VALIDATION_CHECKLIST.md) or [IMPLEMENTATION_GUIDE.md](./IMPLEMENTATION_GUIDE.md).
