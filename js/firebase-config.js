// ================= 🔥 FIREBASE CONFIGURATION & INITIALIZATION =================
// This file replaces Supabase and initializes Firebase Firestore for the Online Team scheduling system.

// Firebase Config
const firebaseConfig = {
  apiKey: "AIzaSyAZ4Db_BUQu6eM1YPQyO1fEMkYkfp8_EVQ",
  authDomain: "onlineteam-98ffe.firebaseapp.com",
  projectId: "onlineteam-98ffe",
  storageBucket: "onlineteam-98ffe.firebasestorage.app",
  messagingSenderId: "253143679439",
  appId: "1:253143679439:web:d9a23e4297ed46984392ba",
  measurementId: "G-Y40GZKRPFL"
};

// Initialize Firebase (global access)
let firebaseApp = null;
let firestoreDB = null;
let firebaseAuth = null;

async function initializeFirebase() {
    try {
        // Check if Firebase is loaded
        if (typeof firebase === 'undefined' || !firebase.initializeApp) {
            console.warn('⚠️ Firebase SDK not loaded. Waiting 1s and retrying...');
            setTimeout(initializeFirebase, 1000);
            return;
        }

        // Initialize Firebase app
        firebaseApp = firebase.initializeApp(firebaseConfig);
        console.log("✅ Firebase App Initialized");

        // Get Firestore database instance
        firestoreDB = firebase.firestore();
        console.log("✅ Firestore Database Connected");

        // Get Auth instance
        firebaseAuth = firebase.auth();
        console.log("✅ Firebase Auth Initialized");

        // Expose globally for backward compatibility
        window.firebaseApp = firebaseApp;
        window.firestoreDB = firestoreDB;
        window.firebaseAuth = firebaseAuth;

        // Set Firestore settings for offline support
        firestoreDB.enablePersistence().catch(err => {
            if (err.code === 'failed-precondition') {
                console.warn('⚠️ Multiple tabs open, offline persistence disabled');
            } else if (err.code === 'unimplemented') {
                console.warn('⚠️ Browser does not support offline persistence');
            }
        });

        console.log("🔥 FIREBASE FULLY INITIALIZED - Ready for Firestore operations");
        window.firebaseReady = true;

        // Trigger any initialization callbacks
        if (window.onFirebaseReady && typeof window.onFirebaseReady === 'function') {
            window.onFirebaseReady();
        }

    } catch (error) {
        console.error('❌ Firebase initialization error:', error);
        setTimeout(initializeFirebase, 2000);
    }
}

// Wait for Firebase SDK to load, then initialize
document.addEventListener('DOMContentLoaded', function() {
    // Check if Firebase is available
    var checkFirebase = setInterval(function() {
        if (typeof firebase !== 'undefined' && firebase.initializeApp) {
            clearInterval(checkFirebase);
            initializeFirebase();
        }
    }, 100);
    
    // Fallback: try after 3 seconds anyway
    setTimeout(() => {
        clearInterval(checkFirebase);
        if (!window.firebaseReady) {
            initializeFirebase();
        }
    }, 3000);
});

// Helper: Wait for Firestore to be ready
function waitForFirestore(maxAttempts = 20) {
    return new Promise((resolve, reject) => {
        let attempts = 0;
        const checkReady = setInterval(() => {
            attempts++;
            if (window.firebaseReady && firestoreDB) {
                clearInterval(checkReady);
                resolve(firestoreDB);
            } else if (attempts >= maxAttempts) {
                clearInterval(checkReady);
                reject(new Error('Firebase Firestore initialization timeout'));
            }
        }, 150);
    });
}

window.waitForFirestore = waitForFirestore;

// Alias for compatibility with existing Supabase code
window.supabaseClient = {
    initialized: false,
    from: function(collection) {
        // This provides a Supabase-like interface for minimal code changes
        const self = this;
        return {
            collection: collection,
            select: async function(fields) {
                await waitForFirestore();
                return this;
            },
            eq: function(field, value) {
                this.whereClause = { field, value };
                return this;
            },
            ilike: function(field, value) {
                this.whereClause = { field, value, ilike: true };
                return this;
            },
            order: function(field, options) {
                this.orderField = field;
                this.orderDir = options?.ascending ? 'asc' : 'desc';
                return this;
            },
            limit: function(n) {
                this.limitNum = n;
                return this;
            },
            insert: async function(data) {
                await waitForFirestore();
                const docRef = await firestoreDB.collection(collection).add(Array.isArray(data) ? data[0] : data);
                return { data: [{ id: docRef.id }], error: null };
            },
            upsert: async function(data, options) {
                await waitForFirestore();
                const docId = data.id || data.user_code || Date.now().toString();
                await firestoreDB.collection(collection).doc(docId).set(data, { merge: true });
                return { data: [data], error: null };
            },
            update: function(data) {
                this.updateData = data;
                return {
                    eq: async (field, value) => {
                        await waitForFirestore();
                        const query = firestoreDB.collection(collection);
                        // Simple exact match query
                        const snapshot = await query.where(field, '==', value).get();
                        const promises = snapshot.docs.map(doc => doc.ref.update(this.updateData));
                        await Promise.all(promises);
                        return { error: null };
                    }
                };
            },
            delete: function() {
                return {
                    eq: async (field, value) => {
                        await waitForFirestore();
                        const snapshot = await firestoreDB.collection(collection).where(field, '==', value).get();
                        const promises = snapshot.docs.map(doc => doc.ref.delete());
                        await Promise.all(promises);
                        return { error: null };
                    }
                };
            },
            get: async function() {
                await waitForFirestore();
                let query = firestoreDB.collection(collection);

                // Apply where clause if present
                if (this.whereClause) {
                    const { field, value, ilike } = this.whereClause;
                    if (ilike) {
                        // ilike is case-insensitive substring match - requires separate logic
                        // For now, do case-insensitive exact match
                        const snapshot = await query.get();
                        const docs = snapshot.docs.filter(doc => {
                            const fieldVal = String(doc.data()[field] || '').toLowerCase();
                            return fieldVal.includes(String(value).toLowerCase());
                        });
                        return { 
                            data: docs.map(d => ({ id: d.id, ...d.data() })),
                            error: null 
                        };
                    } else {
                        query = query.where(field, '==', value);
                    }
                }

                // Apply order if present
                if (this.orderField) {
                    query = query.orderBy(this.orderField, this.orderDir === 'asc' ? 'asc' : 'desc');
                }

                // Apply limit
                if (this.limitNum) {
                    query = query.limit(this.limitNum);
                }

                const snapshot = await query.get();
                return {
                    data: snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })),
                    error: null
                };
            }
        };
    }
};

console.log("✅ Firebase Config Module Loaded - Firestore will initialize on page load");
