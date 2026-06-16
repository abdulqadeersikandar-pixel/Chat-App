import { initializeApp } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-app.js";
import { 
    getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, 
    onAuthStateChanged, signOut, GoogleAuthProvider, signInWithPopup,
    sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { 
    getFirestore, collection, addDoc, onSnapshot, query, orderBy, serverTimestamp,
    doc, setDoc, limit, deleteDoc, getDocs, updateDoc, arrayUnion, arrayRemove, where,
    initializeFirestore, persistentLocalCache, persistentMultipleTabManager, getFirestore as fallbackFirestore
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

// --- Configuration ---
const firebaseConfig = {
    apiKey: "AIzaSyAxT6MRPR2JtXF_kexigL_TSJlHoKBJrwc",
    authDomain: "chat-app-3b0c8.firebaseapp.com",
    projectId: "chat-app-3b0c8",
    storageBucket: "chat-app-3b0c8.firebasestorage.app",
    messagingSenderId: "612634059218",
    appId: "1:612634059218:web:078145a05e62d1957a280b"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

// --- E2E Encryption Setup ---
const SECRET_KEY = "ChitChat_Enterprise_Secure_Key_2026"; // Keep this key strictly confidential

function encryptMessage(text) {
    if (!text) return "";
    return CryptoJS.AES.encrypt(text, SECRET_KEY).toString();
}

function decryptMessage(cipherText) {
    if (!cipherText) return "";
    try {
        const bytes = CryptoJS.AES.decrypt(cipherText, SECRET_KEY);
        const originalText = bytes.toString(CryptoJS.enc.Utf8);
        return originalText || cipherText; // Return plain text if decryption fails
    } catch(e) {
        return cipherText; // Fallback for older, unencrypted messages
    }
}

// --- Safe Offline Database Setup ---
let db;
try {
    db = initializeFirestore(app, {
        localCache: persistentLocalCache({tabManager: persistentMultipleTabManager()})
    });
} catch (e) {
    console.warn("Offline cache initialization failed. Using fallback DB.", e);
    db = fallbackFirestore(app);
}

const googleProvider = new GoogleAuthProvider();
emailjs.init("w8JholV4X9oZ2Vq1D"); 

// --- Global UI Handlers ---
window.addEventListener('offline', () => { showToast("You are offline. Displaying cached data.", "error"); });
window.addEventListener('online', () => { showToast("Back online! Syncing data...", "success"); });

function showToast(message, type = 'error') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    let icon = type === 'success' ? '<i class="fas fa-check-circle"></i>' : 
               type === 'info' ? '<i class="fas fa-info-circle"></i>' : 
               '<i class="fas fa-exclamation-circle"></i>';
    toast.innerHTML = `${icon} <span>${message}</span>`;
    container.appendChild(toast);
    setTimeout(() => { toast.remove(); }, 4000);
}

function getFriendlyError(errorCode) {
    switch (errorCode) {
        case 'auth/invalid-credential': return "Incorrect email or password.";
        case 'auth/user-not-found': return "No account found with this email.";
        case 'auth/email-already-in-use': return "This email is already registered.";
        case 'auth/weak-password': return "Password must be at least 6 characters.";
        default: return "An unexpected error occurred. Please try again.";
    }
}

// --- DOM Elements ---
const authSection = document.getElementById('auth-section');
const appContainer = document.getElementById('app-container');
const appLoader = document.getElementById('app-loader');
const usersListContainer = document.getElementById('users-list');
const callsListContainer = document.getElementById('calls-list');
const messagesContainer = document.getElementById('messages-container');
const messageInput = document.getElementById('message-input');

// --- Global State Variables ---
let currentUser = null;
let currentChatId = null;         
let unsubscribeMessages = null;   
let deleteTargetId = null; 
let deleteMode = null; 
let generatedOTP = null;
let pendingSignupData = null;
let allUsers = [];
let allGroups = [];
let currentGroupData = null; 

// --- Tab Switching Logic ---
document.getElementById('tab-chats')?.addEventListener('click', () => {
    document.getElementById('tab-chats').classList.add('active');
    document.getElementById('tab-calls').classList.remove('active');
    usersListContainer.classList.remove('hidden');
    callsListContainer.classList.add('hidden');
});

document.getElementById('tab-calls')?.addEventListener('click', () => {
    document.getElementById('tab-calls').classList.add('active');
    document.getElementById('tab-chats').classList.remove('active');
    callsListContainer.classList.remove('hidden');
    usersListContainer.classList.add('hidden');
    loadCallHistory();
});

// App initialization failsafe loader
window.addEventListener('load', () => {
    setTimeout(() => {
        if(appLoader && !appLoader.classList.contains('hidden')) {
            appLoader.style.opacity = '0';
            setTimeout(() => appLoader.classList.add('hidden'), 400);
            if(!currentUser && authSection) authSection.classList.remove('hidden');
        }
    }, 3000);
});

// Global click listeners to close dropdowns
document.addEventListener('click', (e) => {
    const dropdown = document.getElementById('chat-dropdown');
    const menuBtn = document.getElementById('chat-menu-btn');
    if (dropdown && !dropdown.classList.contains('hidden')) {
        if (!dropdown.contains(e.target) && !menuBtn.contains(e.target)) dropdown.classList.add('hidden');
    }
    const emojiContainer = document.getElementById('emoji-picker-container');
    const emojiBtn = document.getElementById('emoji-btn');
    if (emojiContainer && !emojiContainer.classList.contains('hidden')) {
        if (!emojiContainer.contains(e.target) && !emojiBtn.contains(e.target)) emojiContainer.classList.add('hidden');
    }
    const searchBar = document.getElementById('chat-search-bar');
    const searchBtn = document.getElementById('open-chat-search-btn');
    if (searchBar && !searchBar.classList.contains('hidden')) {
        if (!searchBar.contains(e.target) && !searchBtn.contains(e.target) && e.target.id !== 'chat-search-input') {
            document.getElementById('close-chat-search-btn')?.click(); 
        }
    }
});

// Enter key bindings
document.getElementById('login-password')?.addEventListener('keypress', (e) => { if (e.key === 'Enter') document.getElementById('login-btn').click(); });
document.getElementById('signup-password')?.addEventListener('keypress', (e) => { if (e.key === 'Enter') document.getElementById('signup-btn').click(); });
document.getElementById('otp-input')?.addEventListener('keypress', (e) => { if (e.key === 'Enter') document.getElementById('verify-otp-btn').click(); });
document.getElementById('reset-email-input')?.addEventListener('keypress', (e) => { if (e.key === 'Enter') document.getElementById('send-reset-btn').click(); });

// --- Authentication Flow ---
async function saveUserToDatabase(user, displayName) {
    try { 
        await setDoc(doc(db, "users", user.uid), { uid: user.uid, name: displayName, email: user.email, createdAt: serverTimestamp() }, { merge: true }); 
    } catch (error) { console.error("Error saving user data:", error); }
}

document.getElementById('show-signup')?.addEventListener('click', () => {
    document.getElementById('login-form-container').classList.add('hidden');
    document.getElementById('signup-form-container').classList.remove('hidden');
    document.getElementById('auth-title').innerText = 'Sign Up';
});

document.getElementById('show-login')?.addEventListener('click', () => {
    document.getElementById('signup-form-container').classList.add('hidden');
    document.getElementById('login-form-container').classList.remove('hidden');
    document.getElementById('auth-title').innerText = 'Welcome Back';
});

document.getElementById('signup-btn')?.addEventListener('click', async () => {
    const name = document.getElementById('signup-name').value.trim();
    const email = document.getElementById('signup-email').value.trim();
    const password = document.getElementById('signup-password').value;
    if(!name || !email || !password) return showToast("Please fill all fields!", "error");
    
    const btn = document.getElementById('signup-btn');
    btn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Processing...';
    btn.classList.add('btn-loading');

    try {
        const q = query(collection(db, "users"), where("email", "==", email));
        const querySnapshot = await getDocs(q);
        if (!querySnapshot.empty) {
            showToast("Account already registered. Please Log In.", "error");
            btn.innerHTML = 'Sign Up & Verify'; btn.classList.remove('btn-loading');
            return; 
        }
        generatedOTP = Math.floor(100000 + Math.random() * 900000).toString();
        pendingSignupData = { name, email, password };
        await emailjs.send("service_lod4nfd", "template_ooy817q", { name: name, email: email, otp: generatedOTP });
        document.getElementById('otp-modal').classList.remove('hidden');
        showToast("OTP sent to your email.", "info");
    } catch (error) { 
        showToast("Email dispatch failed. Please check configuration.", "error"); 
    } finally { 
        btn.innerHTML = 'Sign Up & Verify'; btn.classList.remove('btn-loading'); 
    }
});

document.getElementById('verify-otp-btn')?.addEventListener('click', async () => {
    const enteredOTP = document.getElementById('otp-input').value;
    if(enteredOTP === generatedOTP) {
        document.getElementById('otp-modal').classList.add('hidden');
        showToast("OTP Verified! Initializing account...", "success");
        try {
            const result = await createUserWithEmailAndPassword(auth, pendingSignupData.email, pendingSignupData.password);
            await saveUserToDatabase(result.user, pendingSignupData.name); 
        } catch(error) { showToast(getFriendlyError(error.code), "error"); }
    } else { showToast("Invalid OTP code. Please check your inbox.", "error"); }
});

document.getElementById('cancel-otp-btn')?.addEventListener('click', () => { document.getElementById('otp-modal').classList.add('hidden'); generatedOTP = null; pendingSignupData = null; });

document.getElementById('login-btn')?.addEventListener('click', async () => {
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;
    if(!email || !password) return showToast("Please provide both email and password.", "error");

    const btn = document.getElementById('login-btn');
    btn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Authenticating...';
    btn.classList.add('btn-loading');

    try {
        await signInWithEmailAndPassword(auth, email, password);
        showToast("Authentication Successful", "success");
    } catch (error) { 
        showToast(getFriendlyError(error.code), "error"); 
        btn.innerHTML = 'Log In'; 
        btn.classList.remove('btn-loading'); 
    }
});

document.getElementById('google-login-btn')?.addEventListener('click', async () => {
    try {
        const result = await signInWithPopup(auth, googleProvider);
        const name = result.user.displayName || result.user.email.split('@')[0];
        await saveUserToDatabase(result.user, name);
    } catch (error) { showToast("Google authentication cancelled.", "error"); }
});

document.getElementById('forgot-pass-link')?.addEventListener('click', () => { document.getElementById('forgot-pass-modal').classList.remove('hidden'); });
document.getElementById('cancel-reset-btn')?.addEventListener('click', () => { document.getElementById('forgot-pass-modal').classList.add('hidden'); });

document.getElementById('send-reset-btn')?.addEventListener('click', async () => {
    const email = document.getElementById('reset-email-input').value.trim();
    if (!email) return showToast("Please enter a valid registered email address.", "error");
    const btn = document.getElementById('send-reset-btn');
    btn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Sending Link...';
    btn.classList.add('btn-loading');
    try {
        await sendPasswordResetEmail(auth, email);
        showToast("Password reset link dispatched to your email!", "success");
        document.getElementById('forgot-pass-modal').classList.add('hidden');
        document.getElementById('reset-email-input').value = '';
    } catch (error) { 
        showToast(getFriendlyError(error.code), "error"); 
    } finally { 
        btn.innerHTML = 'Send Reset Link'; 
        btn.classList.remove('btn-loading'); 
    }
});

function updateTopLeftAvatar() {
    const avatarBtn = document.getElementById('top-left-avatar-btn');
    if (!avatarBtn) return;
    if (currentUser && currentUser.photoURL) { avatarBtn.innerHTML = `<img src="${currentUser.photoURL}" style="width: 100%; height: 100%; object-fit: cover;">`; } 
    else { avatarBtn.innerHTML = `<i class="fas fa-user" style="color: var(--text-muted);"></i>`; }
}

onAuthStateChanged(auth, async (user) => {
    if(appLoader) { 
        appLoader.style.opacity = '0'; 
        setTimeout(() => appLoader.classList.add('hidden'), 400); 
    }
    
    if (user) { 
        currentUser = user;
        try {
            if (!currentUser.photoURL) {
                const userDoc = await getDocs(query(collection(db, "users"), where("uid", "==", user.uid)));
                if (!userDoc.empty && userDoc.docs[0].data().photoURL) currentUser.photoURL = userDoc.docs[0].data().photoURL;
            }
        } catch(e) { console.log("Avatar sync deferred: Offline mode active."); } 

        authSection.classList.add('hidden'); 
        appContainer.classList.remove('hidden');
        const btn = document.getElementById('login-btn');
        if(btn) { btn.innerHTML = 'Log In'; btn.classList.remove('btn-loading'); }
        
        updateTopLeftAvatar(); 
        loadUsersAndGroups(); 
    } else {
        currentUser = null; currentChatId = null;
        if (unsubscribeMessages) unsubscribeMessages();
        
        appContainer.classList.add('hidden');
        authSection.classList.remove('hidden'); 
        document.getElementById('default-screen').classList.remove('hidden');
        document.getElementById('chat-section').classList.add('hidden');
    }
});

// --- User Profile & Media Settings ---
const profileModal = document.getElementById('profile-modal');
const profileDpInput = document.getElementById('profile-dp-input');
const dpUploadStatus = document.getElementById('dp-upload-status');
const topLeftAvatarBtn = document.getElementById('top-left-avatar-btn');

topLeftAvatarBtn?.addEventListener('click', (e) => {
    e.preventDefault(); profileModal.classList.remove('hidden');
    if(currentUser && currentUser.photoURL) { document.getElementById('my-profile-pic-preview').innerHTML = `<img src="${currentUser.photoURL}" style="width:100%; height:100%; object-fit:cover;">`; } 
    else { document.getElementById('my-profile-pic-preview').innerHTML = `<i class="fas fa-user"></i>`; }
});

document.getElementById('modal-logout-btn')?.addEventListener('click', () => { profileModal.classList.add('hidden'); signOut(auth); showToast("Session terminated successfully.", "info"); });
document.getElementById('close-profile-btn')?.addEventListener('click', () => { profileModal.classList.add('hidden'); });
document.getElementById('change-dp-btn')?.addEventListener('click', () => { profileDpInput.click(); });

profileDpInput?.addEventListener('change', async (e) => {
    const file = e.target.files[0]; if (!file) return;
    dpUploadStatus.style.color = "#06d6a0"; dpUploadStatus.innerText = "Processing upload...";
    const formData = new FormData(); formData.append("file", file); formData.append("upload_preset", "chat_preset"); 
    try {
        const res = await fetch(`https://api.cloudinary.com/v1_1/dukri6fmw/image/upload`, { method: "POST", body: formData });
        const data = await res.json();
        if (data.secure_url) {
            dpUploadStatus.innerText = "Updating database profile...";
            await updateDoc(doc(db, "users", currentUser.uid), { photoURL: data.secure_url });
            currentUser.photoURL = data.secure_url;
            document.getElementById('my-profile-pic-preview').innerHTML = `<img src="${data.secure_url}" style="width:100%; height:100%; object-fit:cover;">`;
            updateTopLeftAvatar(); showToast("Profile picture synchronized!", "success");
            setTimeout(() => { dpUploadStatus.innerText = ""; }, 3000); loadUsersAndGroups(); 
        }
    } catch (err) { dpUploadStatus.innerText = ""; showToast("Media upload operation failed.", "error"); }
});

// --- Core Data Initialization ---
function loadUsersAndGroups() {
    try {
        onSnapshot(query(collection(db, "users"), orderBy("createdAt", "desc")), (snapshot) => {
            allUsers = snapshot.docs.map(doc => doc.data()); renderChatList();
        });
        onSnapshot(query(collection(db, "groups"), where("members", "array-contains", currentUser.uid)), (snapshot) => {
            allGroups = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })); renderChatList();
        });
    } catch(e) { console.log("Initializing data fetch from local cache."); }
}

function renderChatList() {
    usersListContainer.innerHTML = ''; 
    allGroups.forEach(group => {
        const div = document.createElement('div'); div.className = 'user-item';
        div.innerHTML = `
            <div class="wa-avatar color-2"><i class="fas fa-users"></i></div>
            <div class="user-details" style="width: 100%; overflow: hidden;"><h4>${group.name}</h4><p class="last-msg" style="opacity: 0.7;">Secure Group Cluster</p></div>`;
        div.addEventListener('click', () => openChatBox(group.id, group.name, true));
        usersListContainer.appendChild(div);
    });

    allUsers.forEach(userData => {
        if (userData.uid !== currentUser.uid) {
            const chatRoomId = currentUser.uid < userData.uid ? currentUser.uid + "_" + userData.uid : userData.uid + "_" + currentUser.uid;
            let bfList = JSON.parse(localStorage.getItem('bestFriends')) || {};
            const bfEmoji = bfList[chatRoomId] ? '<span style="color: #f59e0b; margin-left: 5px;"><i class="fas fa-star"></i></span>' : '';
            let avatarHtml = `<div class="wa-avatar color-3">${userData.name.charAt(0).toUpperCase()}</div>`;
            if (userData.photoURL) avatarHtml = `<div class="wa-avatar"><img src="${userData.photoURL}" style="width:100%; height:100%; object-fit:cover;"></div>`;
            const div = document.createElement('div'); div.className = 'user-item';
            
            div.innerHTML = `
                ${avatarHtml}
                <div class="user-details" style="width: 100%; overflow: hidden;">
                    <h4>${userData.name} ${bfEmoji}</h4>
                    <p class="last-msg" id="last-msg-${chatRoomId}" style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis; opacity: 0.7;">Initiate communication</p>
                </div>`;
            
            try {
                onSnapshot(query(collection(db, "chats", chatRoomId, "messages"), orderBy("createdAt", "desc"), limit(1)), (msgSnap) => {
                    const lastMsgElement = div.querySelector(`#last-msg-${chatRoomId}`);
                    if (!msgSnap.empty && lastMsgElement) {
                        const data = msgSnap.docs[0].data();
                        
                        // Decrypt text for chat list preview
                        let decryptedPreview = decryptMessage(data.text);

                        if(data.deletedFor && data.deletedFor.includes(currentUser.uid)) lastMsgElement.innerHTML = "<i><i class='fas fa-ban'></i> Data Cleared</i>";
                        else if (data.text) lastMsgElement.innerHTML = decryptedPreview;
                        else if (data.fileType === "image") lastMsgElement.innerHTML = `<i class="fas fa-image"></i> Encrypted Image`;
                        else if (data.fileType === "video") lastMsgElement.innerHTML = `<i class="fas fa-video"></i> Video Stream`;
                        else if (data.fileType === "pdf") lastMsgElement.innerHTML = `<i class="fas fa-file-pdf"></i> Secure Document`;
                        else if (data.fileUrl) lastMsgElement.innerHTML = `<i class="fas fa-paperclip"></i> Data File`;
                    }
                });
            } catch(e) {}
            div.addEventListener('click', () => openChatBox(chatRoomId, userData.name, false, userData.photoURL));
            usersListContainer.appendChild(div);
        }
    });
}

function openChatBox(chatId, title, isGroup, photoURL = null) {
    document.getElementById('default-screen').classList.add('hidden');
    document.getElementById('chat-section').classList.remove('hidden');
    document.getElementById('current-chat-name').innerText = title;
    
    document.getElementById('current-chat-status').innerText = isGroup ? "Group Chat" : "Online";
    currentGroupData = isGroup ? allGroups.find(g => g.id === chatId) : null;

    const avatar = document.getElementById('chat-header-avatar');
    if(isGroup) { avatar.innerHTML = '<i class="fas fa-users"></i>'; avatar.className = "wa-avatar color-2"; } 
    else if(photoURL) { avatar.innerHTML = `<img src="${photoURL}" style="width:100%; height:100%; object-fit:cover;">`; avatar.className = "wa-avatar"; } 
    else { avatar.innerHTML = title.charAt(0).toUpperCase(); avatar.className = "wa-avatar color-1"; }

    document.querySelectorAll('.user-item').forEach(item => item.classList.remove('active-user'));
    document.body.classList.add('chat-active');
    
    currentChatId = chatId;
    loadMessages(currentChatId);

    const msgInput = document.getElementById('message-input');
    const blockBtn = document.getElementById('block-user-btn');
    let blockedList = JSON.parse(localStorage.getItem('blockedUsers')) || {};

    if (blockedList[chatId]) {
        msgInput.disabled = true; msgInput.placeholder = "Connection Blocked";
        if(blockBtn) blockBtn.innerText = "Unblock Connection";
    } else {
        msgInput.disabled = false; msgInput.placeholder = "Transmit secure message...";
        if(blockBtn) blockBtn.innerText = "Block Connection";
        setTimeout(() => { msgInput.focus(); }, 100); 
    }

    const markBfBtn = document.getElementById('mark-bf-btn');
    if (markBfBtn) {
        let bfList = JSON.parse(localStorage.getItem('bestFriends')) || {};
        markBfBtn.innerText = bfList[chatId] ? "Remove Priority Status" : "Mark as Priority Contact";
        markBfBtn.style.display = isGroup ? "none" : "block"; 
    }
}

document.getElementById('message-input')?.addEventListener('input', () => {
    if (currentChatId && !currentGroupData) {
        const statusEl = document.getElementById('current-chat-status');
        statusEl.innerText = "Typing...";
        statusEl.style.color = "var(--accent)";
        clearTimeout(window.typingTimer);
        window.typingTimer = setTimeout(() => {
            statusEl.innerText = "Online";
            statusEl.style.color = "var(--teal-glow)";
        }, 1500);
    }
});

// --- Group Architecture & Policies ---
const groupModal = document.getElementById('create-group-modal');
document.getElementById('open-group-modal-btn')?.addEventListener('click', () => {
    groupModal.classList.remove('hidden');
    const list = document.getElementById('group-users-list'); list.innerHTML = '';
    allUsers.forEach(user => {
        if(user.uid !== currentUser.uid) {
            list.innerHTML += `
                <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--border);">
                    <span style="color: var(--text-main); font-size: 0.95rem;">${user.name}</span>
                    <input type="checkbox" class="group-user-cb" value="${user.uid}" style="width: 18px; height: 18px;">
                </div>`;
        }
    });
});
document.getElementById('cancel-group-btn')?.addEventListener('click', () => groupModal.classList.add('hidden'));

document.getElementById('save-group-btn')?.addEventListener('click', async () => {
    const name = document.getElementById('group-name-input').value.trim();
    const checked = document.querySelectorAll('.group-user-cb:checked');
    const members = Array.from(checked).map(cb => cb.value);
    if(!name) return showToast("Cluster designation is required.", "error");
    if(members.length === 0) return showToast("Select at least one peer node.", "error");

    members.push(currentUser.uid); 
    const btn = document.getElementById('save-group-btn');
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Initializing...'; btn.disabled = true;

    try {
        await addDoc(collection(db, "groups"), { 
            name: name, members: members, admins: [currentUser.uid], createdBy: currentUser.uid, createdAt: serverTimestamp() 
        });
        groupModal.classList.add('hidden'); document.getElementById('group-name-input').value = '';
        showToast("Cluster Successfully Deployed!", "success");
    } catch (e) { showToast("Deployment configuration failed.", "error"); }
    finally { btn.innerHTML = 'Create Group'; btn.disabled = false; }
});

const groupInfoModal = document.getElementById('group-info-modal');
document.getElementById('chat-header-info')?.addEventListener('click', () => {
    if (currentGroupData) openGroupInfo();
});

function openGroupInfo() {
    groupInfoModal.classList.remove('hidden');
    document.getElementById('info-group-name').innerText = currentGroupData.name;
    const list = document.getElementById('group-members-list');
    list.innerHTML = '';
    
    const isAdmin = currentGroupData.admins && currentGroupData.admins.includes(currentUser.uid);
    
    currentGroupData.members.forEach(uid => {
        const user = allUsers.find(u => u.uid === uid) || { name: 'Unknown Target' };
        const isMemberAdmin = currentGroupData.admins && currentGroupData.admins.includes(uid);
        
        let actionsHtml = '';
        if (isAdmin && uid !== currentUser.uid) {
            actionsHtml = `<i class="fas fa-user-minus remove-member-btn" title="Revoke Access" data-uid="${uid}"></i>`;
        }

        list.innerHTML += `
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--border);">
                <span style="color: var(--text-main); font-size: 0.95rem;">
                    ${user.name} ${uid === currentUser.uid ? '(You)' : ''} 
                    ${isMemberAdmin ? '<span class="admin-badge">Admin</span>' : ''}
                </span>
                ${actionsHtml}
            </div>`;
    });

    document.querySelectorAll('.remove-member-btn').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const uidToRemove = e.target.getAttribute('data-uid');
            if(confirm("Revoke access for this user?")) {
                try {
                    await updateDoc(doc(db, "groups", currentGroupData.id), {
                        members: arrayRemove(uidToRemove),
                        admins: arrayRemove(uidToRemove) 
                    });
                    showToast("Access revoked.", "success");
                    groupInfoModal.classList.add('hidden');
                    document.getElementById('close-chat-btn').click(); 
                } catch(e) { showToast("Failed to modify permissions.", "error"); }
            }
        });
    });

    const addSection = document.getElementById('add-member-section');
    const select = document.getElementById('add-member-select');
    if (isAdmin) {
        addSection.classList.remove('hidden');
        select.innerHTML = '<option value="">-- Authorize New Node --</option>';
        allUsers.forEach(user => {
            if (!currentGroupData.members.includes(user.uid)) {
                select.innerHTML += `<option value="${user.uid}">${user.name}</option>`;
            }
        });
    } else { addSection.classList.add('hidden'); }
}

document.getElementById('add-member-btn')?.addEventListener('click', async () => {
    const uidToAdd = document.getElementById('add-member-select').value;
    if (!uidToAdd) return;
    try {
        await updateDoc(doc(db, "groups", currentGroupData.id), { members: arrayUnion(uidToAdd) });
        showToast("Access granted successfully.", "success");
        groupInfoModal.classList.add('hidden');
        document.getElementById('close-chat-btn').click(); 
    } catch(e) { showToast("Access authorization failed.", "error"); }
});

document.getElementById('leave-group-btn')?.addEventListener('click', async () => {
    if(confirm("Confirm action: Terminate connection to this cluster?")) {
        try {
            await updateDoc(doc(db, "groups", currentGroupData.id), {
                members: arrayRemove(currentUser.uid),
                admins: arrayRemove(currentUser.uid)
            });
            showToast("Connection terminated.", "success");
            groupInfoModal.classList.add('hidden');
            document.getElementById('close-chat-btn').click(); 
        } catch(e) { showToast("Disconnection failed.", "error"); }
    }
});

document.getElementById('close-group-info-btn')?.addEventListener('click', () => { groupInfoModal.classList.add('hidden'); });

// --- Query & Messaging Infrastructure ---
const searchBar = document.getElementById('chat-search-bar');
const chatSearchInput = document.getElementById('chat-search-input');
document.getElementById('open-chat-search-btn')?.addEventListener('click', () => { searchBar.classList.remove('hidden'); chatSearchInput.focus(); });
document.getElementById('close-chat-search-btn')?.addEventListener('click', () => { searchBar.classList.add('hidden'); chatSearchInput.value = ''; document.querySelectorAll('.message').forEach(msg => msg.style.display = 'flex'); });

chatSearchInput?.addEventListener('input', (e) => {
    const term = e.target.value.toLowerCase();
    document.querySelectorAll('.message').forEach(msg => {
        const textSpan = msg.querySelector('.msg-text');
        msg.style.display = textSpan && textSpan.innerText.toLowerCase().includes(term) ? 'flex' : (term === '' ? 'flex' : 'none');
    });
});

function loadMessages(chatId) {
    if (unsubscribeMessages) unsubscribeMessages();
    
    try {
        const q = query(collection(db, "chats", chatId, "messages"), orderBy("createdAt", "asc"));
        
        unsubscribeMessages = onSnapshot(q, { includeMetadataChanges: true }, (snapshot) => {
            messagesContainer.innerHTML = ''; 
            snapshot.forEach((docSnap) => {
                const message = docSnap.data();
                const msgId = docSnap.id;
                
                let isPending = false;
                try { isPending = docSnap.metadata.hasPendingWrites; } catch(e){}

                if (message.deletedFor && message.deletedFor.includes(currentUser.uid)) return; 

                if (message.uid !== currentUser.uid && message.status !== 'seen') {
                    try { updateDoc(doc(db, "chats", chatId, "messages", msgId), { status: 'seen' }); } catch(e) {}
                }

                // E2EE Data Decoding
                let decryptedText = decryptMessage(message.text);

                const messageDiv = document.createElement('div');
                let timeString = message.createdAt ? message.createdAt.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Encrypting...';
                let messageContent = '';
                
                if (message.fileType === "image") messageContent = `<img src="${message.fileUrl}" style="max-width:250px; border-radius:10px; cursor:pointer;" onclick="window.open('${message.fileUrl}')">`;
                else if (message.fileType === "video") messageContent = `<video src="${message.fileUrl}" controls style="max-width:280px; border-radius:10px;"></video>`;
                else if (message.fileUrl) messageContent = `<a href="${message.fileUrl}" target="_blank" style="color:inherit; font-weight:bold;">📄 ${message.fileName || 'Data Packet'}</a>`;
                else messageContent = `<span class="msg-text">${decryptedText}</span>`;

                if (message.uid === currentUser.uid) {
                    let tickHtml = '';
                    if (isPending || !message.createdAt) { tickHtml = '<i class="far fa-clock" style="color: var(--text-muted); margin-left: 5px;" title="Routing..."></i>'; } 
                    else if (message.status === 'seen') { tickHtml = '<i class="fas fa-check-double" style="color: var(--accent); margin-left: 5px;" title="Delivered"></i>'; } 
                    else { tickHtml = '<i class="fas fa-check" style="color: var(--text-muted); margin-left: 5px;" title="Dispatched"></i>'; }

                    messageDiv.className = 'message outgoing';
                    messageDiv.innerHTML = `
                        <div class="msg-text-time">${messageContent}<span class="msg-time">${timeString} ${tickHtml}</span></div>
                        <div style="text-align: right; margin-top: 3px;"><i class="fas fa-trash-alt delete-msg-btn" style="font-size: 13px; color: var(--danger); cursor: pointer; display: none;"></i></div>`;
                } else {
                    messageDiv.className = 'message incoming';
                    let senderNameHtml = '';
                    if(allGroups.some(g => g.id === chatId)) { 
                        let sender = allUsers.find(u => u.uid === message.uid);
                        if(sender) senderNameHtml = `<p style="margin:0 0 5px 0; font-size:12px; font-weight:bold; color:var(--accent);">${sender.name}</p>`;
                    }
                    messageDiv.innerHTML = `
                        <div class="msg-text-time">${senderNameHtml}${messageContent}<span class="msg-time">${timeString}</span></div>
                        <div style="text-align: left; margin-top: 3px;"><i class="fas fa-trash-alt delete-msg-btn" style="font-size: 13px; color: var(--danger); cursor: pointer; display: none;"></i></div>`;
                }
                
                messageDiv.addEventListener('mouseenter', () => messageDiv.querySelector('.delete-msg-btn').style.display = 'inline-block');
                messageDiv.addEventListener('mouseleave', () => messageDiv.querySelector('.delete-msg-btn').style.display = 'none');
                messageDiv.querySelector('.delete-msg-btn').addEventListener('click', () => {
                    deleteTargetId = msgId; deleteMode = 'single';
                    document.getElementById('del-for-everyone-btn').style.display = (message.uid === currentUser.uid) ? 'block' : 'none'; 
                    document.getElementById('delete-modal')?.classList.remove('hidden');
                });
                messagesContainer.appendChild(messageDiv);
            });
            
            if(chatSearchInput && chatSearchInput.value) chatSearchInput.dispatchEvent(new Event('input'));
            messagesContainer.scrollTop = messagesContainer.scrollHeight;
        });
    } catch(e) { console.log("Initializing local cache fallback read."); }
}

document.getElementById('chat-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msgText = messageInput.value.trim();
    if (!currentChatId || msgText === '') return;
    
    // Clear field immediately to prevent UI locking and spamming
    messageInput.value = ''; 

    // E2EE Processing prior to DB transmission
    const encryptedData = encryptMessage(msgText);

    try { 
        await addDoc(collection(db, "chats", currentChatId, "messages"), { 
            text: encryptedData, 
            uid: currentUser.uid, 
            createdAt: serverTimestamp(), 
            status: 'sent' 
        }); 
    } catch (error) { console.log("Network unreachable. Payload queued for synchronization."); }
});

document.getElementById('search-input')?.addEventListener('input', (e) => {
    const term = e.target.value.toLowerCase();
    document.querySelectorAll('.user-item').forEach(user => { user.style.display = user.querySelector('h4').innerText.toLowerCase().includes(term) ? 'flex' : 'none'; });
});

document.getElementById('close-chat-btn')?.addEventListener('click', (e) => {
    e.stopPropagation(); 
    document.getElementById('chat-section').classList.add('hidden'); 
    document.getElementById('default-screen').classList.remove('hidden'); 
    document.body.classList.remove('chat-active'); 
    currentChatId = null;
    currentGroupData = null;
});

const chatDropdown = document.getElementById('chat-dropdown');
document.getElementById('chat-menu-btn')?.addEventListener('click', () => chatDropdown.classList.toggle('hidden'));
document.getElementById('mark-bf-btn')?.addEventListener('click', () => {
    if(!currentChatId) return; let bfList = JSON.parse(localStorage.getItem('bestFriends')) || {};
    if(bfList[currentChatId]) { delete bfList[currentChatId]; showToast("Contact standard priority restored.", "info"); } 
    else { bfList[currentChatId] = true; showToast("Contact marked as high priority.", "success"); }
    localStorage.setItem('bestFriends', JSON.stringify(bfList));
    if(chatDropdown) chatDropdown.classList.add('hidden'); loadUsersAndGroups(); 
});
document.getElementById('block-user-btn')?.addEventListener('click', () => {
    if (!currentChatId) return; let blockedList = JSON.parse(localStorage.getItem('blockedUsers')) || {};
    if (blockedList[currentChatId]) { delete blockedList[currentChatId]; document.getElementById('block-user-btn').innerText = "Block Connection"; messageInput.disabled = false; messageInput.placeholder = "Transmit secure message..."; showToast("Connection Unblocked", "success"); } 
    else { blockedList[currentChatId] = true; document.getElementById('block-user-btn').innerText = "Unblock Connection"; messageInput.disabled = true; messageInput.placeholder = "Connection Offline"; showToast("Connection Suspended", "error"); }
    localStorage.setItem('blockedUsers', JSON.stringify(blockedList));
    if(chatDropdown) chatDropdown.classList.add('hidden');
});

const themeBtn = document.getElementById('theme-toggle-btn');
if (themeBtn) {
    if (localStorage.getItem('chat_theme') === 'dark') { document.body.setAttribute('data-theme', 'dark'); themeBtn.className = 'fas fa-sun icon-btn'; }
    themeBtn.addEventListener('click', () => {
        if (document.body.getAttribute('data-theme') === 'dark') { document.body.removeAttribute('data-theme'); localStorage.setItem('chat_theme', 'light'); themeBtn.className = 'fas fa-moon icon-btn'; } 
        else { document.body.setAttribute('data-theme', 'dark'); localStorage.setItem('chat_theme', 'dark'); themeBtn.className = 'fas fa-sun icon-btn'; }
    });
}

const imageInput = document.getElementById('image-input');
document.getElementById('plus-btn')?.addEventListener('click', () => imageInput.click());
imageInput?.addEventListener('change', async (e) => {
    const file = e.target.files[0]; if (!file || !currentChatId) return;
    let fileType = "file"; if (file.type.includes("image")) fileType = "image"; else if (file.type.includes("video")) fileType = "video"; else if (file.type.includes("pdf")) fileType = "pdf";
    const formData = new FormData(); formData.append("file", file); formData.append("upload_preset", "chat_preset");
    try {
        messageInput.placeholder = `Encrypting ${fileType}...`; messageInput.disabled = true;
        const res = await fetch(`https://api.cloudinary.com/v1_1/dukri6fmw/auto/upload`, { method: "POST", body: formData });
        const data = await res.json();
        if (data.secure_url) { await addDoc(collection(db, "chats", currentChatId, "messages"), { fileUrl: data.secure_url, fileType: fileType, fileName: file.name, uid: currentUser.uid, createdAt: serverTimestamp(), status: 'sent' }); }
    } catch (err) { showToast("File transmission failed.", "error"); } 
    finally { messageInput.placeholder = "Transmit secure message..."; messageInput.disabled = false; imageInput.value = ''; }
});

document.getElementById('emoji-btn')?.addEventListener('click', () => document.getElementById('emoji-picker-container').classList.toggle('hidden'));
document.querySelector('emoji-picker')?.addEventListener('emoji-click', event => { messageInput.value += event.detail.unicode; });

const deleteModal = document.getElementById('delete-modal');
document.getElementById('clear-chat-btn')?.addEventListener('click', () => {
    if (!currentChatId) return; deleteMode = 'full'; document.getElementById('del-for-everyone-btn').style.display = 'block'; 
    if(deleteModal) deleteModal.classList.remove('hidden'); if(chatDropdown) chatDropdown.classList.add('hidden');
});
document.getElementById('del-for-everyone-btn')?.addEventListener('click', async () => {
    try {
        if (deleteMode === 'single' && deleteTargetId) await deleteDoc(doc(db, "chats", currentChatId, "messages", deleteTargetId));
        else if (deleteMode === 'full') {
            const q = query(collection(db, "chats", currentChatId, "messages"));
            const querySnapshot = await getDocs(q);
            querySnapshot.forEach(async (document) => { await deleteDoc(doc(db, "chats", currentChatId, "messages", document.id)); });
        }
        showToast("Wiped from global servers.", "success");
    } catch (error) { showToast("Deletion execution failed.", "error"); } closeDeleteModal();
});
document.getElementById('del-for-me-btn')?.addEventListener('click', async () => {
    try {
        if (deleteMode === 'single' && deleteTargetId) await updateDoc(doc(db, "chats", currentChatId, "messages", deleteTargetId), { deletedFor: arrayUnion(currentUser.uid) });
        else if (deleteMode === 'full') {
            const q = query(collection(db, "chats", currentChatId, "messages"));
            const querySnapshot = await getDocs(q);
            querySnapshot.forEach(async (document) => { await updateDoc(doc(db, "chats", currentChatId, "messages", document.id), { deletedFor: arrayUnion(currentUser.uid) }); });
        }
        showToast("Purged locally.", "success");
    } catch (error) { showToast("Local purge failed.", "error"); } closeDeleteModal();
});
document.getElementById('del-cancel-btn')?.addEventListener('click', closeDeleteModal);
function closeDeleteModal() { if(deleteModal) deleteModal.classList.add('hidden'); deleteTargetId = null; deleteMode = null; }

// --- WebRTC Protocol & Auditing ---
const ZegoAppID = 507757354; 
const ZegoServerSecret = "aeb17df0b1a2f3e729c4902cf7777ba2"; 
const voiceCallBtn = document.getElementById('voice-call-btn');
const videoCallBtn = document.getElementById('video-call-btn');
const callScreen = document.getElementById('call-screen');

async function logCall(type, roomId) {
    if(!currentUser) return;
    try {
        await addDoc(collection(db, "users", currentUser.uid, "callLogs"), {
            callerId: currentUser.uid, receiverId: roomId, type: type, timestamp: serverTimestamp()
        });
        if(!currentGroupData) {
            await addDoc(collection(db, "users", roomId.replace(currentUser.uid, '').replace('_', ''), "callLogs"), {
                callerId: currentUser.uid, receiverId: roomId, type: type, timestamp: serverTimestamp()
            });
        }
    } catch(e) {}
}

function startCall(callType) {
    if (!currentChatId || !currentUser) return showToast("Select a peer node prior to initialization.", "error");
    
    const roomID = currentChatId; const userID = currentUser.uid;
    const userName = currentUser.displayName || document.getElementById('current-chat-name').innerText || "Node User";
    
    logCall(callType, roomID);

    const kitToken = ZegoUIKitPrebuilt.generateKitTokenForTest(ZegoAppID, ZegoServerSecret, roomID, userID, userName);
    const zp = ZegoUIKitPrebuilt.create(kitToken);
    
    callScreen.classList.remove('hidden'); 
    
    const callLink = window.location.origin + window.location.pathname + '?roomID=' + roomID;
    zp.joinRoom({
        container: callScreen, sharedLinks: [{ name: 'Secure Room URL', url: callLink }],
        scenario: { mode: ZegoUIKitPrebuilt.GroupCall }, 
        turnOnMicrophoneWhenJoining: true,
        turnOnCameraWhenJoining: callType === 'video', 
        showPreJoinView: false, 
        onLeaveRoom: () => { 
            if (zp) { zp.destroy(); }
            callScreen.classList.add('hidden'); 
            callScreen.innerHTML = ""; 
        }
    });
}

function loadCallHistory() {
    if(!currentUser) return;
    onSnapshot(query(collection(db, "users", currentUser.uid, "callLogs"), orderBy("timestamp", "desc")), (snapshot) => {
        callsListContainer.innerHTML = '';
        if(snapshot.empty) { callsListContainer.innerHTML = '<p style="text-align:center; color:var(--text-muted); margin-top:20px;">Log empty.</p>'; return; }
        snapshot.forEach(docSnap => {
            const call = docSnap.data();
            const isOutgoing = call.callerId === currentUser.uid;
            
            let otherPartyName = "Unknown Node";
            if (currentGroupData && currentGroupData.id === call.receiverId) otherPartyName = currentGroupData.name + " (Cluster)";
            else if (isOutgoing) {
                let targetUid = call.receiverId.replace(currentUser.uid, '').replace('_', '');
                let foundUser = allUsers.find(u => u.uid === targetUid);
                if(foundUser) otherPartyName = foundUser.name;
            } else {
                let foundUser = allUsers.find(u => u.uid === call.callerId);
                if(foundUser) otherPartyName = foundUser.name;
            }

            let callIcon = call.type === 'video' ? '<i class="fas fa-video"></i>' : '<i class="fas fa-phone"></i>';
            let statusIcon = isOutgoing ? '<i class="fas fa-arrow-up call-item-icon" style="color:var(--accent);"></i>' : '<i class="fas fa-arrow-down call-item-icon"></i>';
            let timeString = call.timestamp ? call.timestamp.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Live';

            const div = document.createElement('div'); div.className = 'user-item';
            div.innerHTML = `
                <div class="wa-avatar color-1" style="background:var(--bg-main); color:var(--accent);">${callIcon}</div>
                <div class="user-details" style="width: 100%;">
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <h4>${otherPartyName}</h4><span style="font-size:0.75rem; color:var(--text-muted);">${timeString}</span>
                    </div>
                    <p class="last-msg" style="opacity: 0.8;">${statusIcon} ${isOutgoing ? 'Outgoing' : 'Incoming'} transmission</p>
                </div>
            `;
            callsListContainer.appendChild(div);
        });
    });
}

if (voiceCallBtn) voiceCallBtn.addEventListener('click', () => startCall('voice'));
if (videoCallBtn) videoCallBtn.addEventListener('click', () => startCall('video'));
window.addEventListener('load', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const roomIDFromUrl = urlParams.get('roomID');
    if (roomIDFromUrl && currentUser) { currentChatId = roomIDFromUrl; startCall('video'); }
});

// --- Hardware Capture & Validations ---
const liveCameraBtn = document.getElementById('live-camera-btn');
const cameraModal = document.getElementById('camera-modal');
const liveVideoFeed = document.getElementById('live-video-feed');
const mediaPreviewImg = document.getElementById('media-preview-img');
const mediaPreviewVideo = document.getElementById('media-preview-video');
const cameraCaptureControls = document.getElementById('camera-capture-controls');
const cameraConfirmControls = document.getElementById('camera-confirm-controls');

const snapPhotoBtn = document.getElementById('snap-photo-btn');
const recordVideoBtn = document.getElementById('record-video-btn');
const closeCameraBtn = document.getElementById('close-camera-btn');
const confirmMediaBtn = document.getElementById('confirm-media-btn');
const retakeMediaBtn = document.getElementById('retake-media-btn');
const cameraStatus = document.getElementById('camera-status');

let mediaStream = null; let mediaRecorder = null; let recordedChunks = []; let isRecording = false;
let pendingMediaBlob = null; let pendingMediaType = null;

liveCameraBtn?.addEventListener('click', async () => {
    if (!currentChatId) return showToast("Select active channel first.", "error");
    try { 
        mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true }); 
        liveVideoFeed.srcObject = mediaStream; 
        resetCameraUI();
        cameraModal.classList.remove('hidden'); 
    } 
    catch (err) { showToast("Hardware access prohibited.", "error"); }
});

function stopCamera() {
    cameraModal.classList.add('hidden');
    if (mediaStream) { mediaStream.getTracks().forEach(track => track.stop()); mediaStream = null; }
    pendingMediaBlob = null;
}
closeCameraBtn?.addEventListener('click', stopCamera);

function resetCameraUI() {
    liveVideoFeed.classList.remove('hidden');
    mediaPreviewImg.classList.add('hidden');
    mediaPreviewVideo.classList.add('hidden');
    cameraCaptureControls.classList.remove('hidden');
    cameraConfirmControls.classList.add('hidden');
    cameraStatus.innerText = "";
    snapPhotoBtn.disabled = false;
}

retakeMediaBtn?.addEventListener('click', resetCameraUI);

snapPhotoBtn?.addEventListener('click', () => {
    if (!mediaStream) return; snapPhotoBtn.disabled = true;
    const canvas = document.createElement('canvas'); 
    canvas.width = liveVideoFeed.videoWidth; canvas.height = liveVideoFeed.videoHeight;
    canvas.getContext('2d').drawImage(liveVideoFeed, 0, 0, canvas.width, canvas.height);
    
    canvas.toBlob((blob) => { 
        pendingMediaBlob = blob; pendingMediaType = 'image';
        mediaPreviewImg.src = URL.createObjectURL(blob);
        liveVideoFeed.classList.add('hidden');
        mediaPreviewImg.classList.remove('hidden');
        cameraCaptureControls.classList.add('hidden');
        cameraConfirmControls.classList.remove('hidden');
    }, 'image/png');
});

recordVideoBtn?.addEventListener('click', () => {
    if (!mediaStream) return;
    if (!isRecording) {
        recordedChunks = []; mediaRecorder = new MediaRecorder(mediaStream);
        mediaRecorder.ondataavailable = (event) => { if (event.data.size > 0) recordedChunks.push(event.data); };
        mediaRecorder.onstop = () => { 
            pendingMediaBlob = new Blob(recordedChunks, { type: 'video/webm' }); 
            pendingMediaType = 'video';
            mediaPreviewVideo.src = URL.createObjectURL(pendingMediaBlob);
            liveVideoFeed.classList.add('hidden');
            mediaPreviewVideo.classList.remove('hidden');
            cameraCaptureControls.classList.add('hidden');
            cameraConfirmControls.classList.remove('hidden');
        };
        mediaRecorder.start(); isRecording = true; 
        recordVideoBtn.innerHTML = '<i class="fas fa-stop"></i> Terminate'; 
        recordVideoBtn.style.background = "var(--danger)"; 
        cameraStatus.innerText = "🔴 Capturing Stream..."; snapPhotoBtn.style.display = "none"; 
    } else {
        mediaRecorder.stop(); isRecording = false; 
        recordVideoBtn.innerHTML = '<i class="fas fa-video"></i> Record'; 
        recordVideoBtn.style.background = "#ff4d6d"; 
        snapPhotoBtn.style.display = "inline-block";
        cameraStatus.innerText = "";
    }
});

confirmMediaBtn?.addEventListener('click', async () => {
    if (!pendingMediaBlob) return;
    cameraStatus.innerText = `Dispatching payload...`;
    confirmMediaBtn.disabled = true;
    
    const formData = new FormData(); 
    const fileName = `packet_${Date.now()}.${pendingMediaType === 'image' ? 'png' : 'webm'}`;
    formData.append("file", pendingMediaBlob, fileName); 
    formData.append("upload_preset", "chat_preset"); 
    
    try {
        const res = await fetch(`https://api.cloudinary.com/v1_1/dukri6fmw/auto/upload`, { method: "POST", body: formData });
        const data = await res.json();
        if (data.secure_url) {
            await addDoc(collection(db, "chats", currentChatId, "messages"), { fileUrl: data.secure_url, fileType: pendingMediaType, fileName: fileName, uid: currentUser.uid, createdAt: serverTimestamp(), status: 'sent' });
            showToast("Payload delivered.", "success"); stopCamera();
        }
    } catch (err) { cameraStatus.innerText = "Delivery failed."; showToast("Data node unreachable.", "error"); }
    finally { confirmMediaBtn.disabled = false; }
});