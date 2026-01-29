// Firebase imports
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.8.0/firebase-app.js";
import { 
  getFirestore, 
  collection, 
  addDoc, 
  getDocs, 
  query, 
  where 
} from "https://www.gstatic.com/firebasejs/12.8.0/firebase-firestore.js";

import { 
  getAuth, 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword 
} from "https://www.gstatic.com/firebasejs/12.8.0/firebase-auth.js";

import { 
  getStorage, 
  ref, 
  uploadString 
} from "https://www.gstatic.com/firebasejs/12.8.0/firebase-storage.js";

// Firebase config (replace with your real config)
const firebaseConfig = {
  apiKey: "AIzaSyDsQScudIG6oSoSro-tmclJH7VF8aRpd9U",
  authDomain: "smart-attendance-wellbeing.firebaseapp.com",
  projectId: "smart-attendance-wellbeing",
  storageBucket: "smart-attendance-wellbeing.appspot.com",
  messagingSenderId: "338725642492",
  appId: "1:338725642492:web:beb6247accfeeae9003779",
  measurementId: "G-3L8QJ06L7W"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);
const storage = getStorage(app);

// 1. Toggle between Login and Register
function toggleAuth() {
    document.getElementById('register-box').classList.toggle('hidden');
    document.getElementById('login-box').classList.toggle('hidden');
}

// 2. Handle Registration (Firebase Auth + Firestore)
document.getElementById('register-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    console.log("Attempting Registration..."); 

    const name = document.getElementById('reg-name').value;
    const roll = document.getElementById('reg-roll').value;
    const email = document.getElementById('reg-email').value;
    const className = document.getElementById('reg-class').value;
    const password = document.getElementById('reg-pass').value;

    try {
        const userCred = await createUserWithEmailAndPassword(auth, email, password);

        await addDoc(collection(db, "students"), {
            uid: userCred.user.uid,
            name,
            roll,
            email,
            class: className,
            createdAt: new Date()
        });

        alert("Registration successful!");
        toggleAuth();

    } catch (err) {
        alert(err.message);
    }
});

// 3. Handle Login (Firebase Auth)
document.getElementById('login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    console.log("Attempting Login..."); 

    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-pass').value;

    try {
        await signInWithEmailAndPassword(auth, email, password);
        localStorage.setItem('studentEmail', email);
        window.location.href = 'dashboard.html';
    } catch (err) {
        alert("Invalid credentials.");
    }
});

// 4. Camera Integration
const video = document.getElementById('video');
if (video) {
    navigator.mediaDevices.getUserMedia({ video: true })
        .then(stream => video.srcObject = stream)
        .catch(err => console.error("Webcam error:", err));
}

document.getElementById('capture-btn')?.addEventListener('click', () => {
    const canvas = document.getElementById('canvas');
    const context = canvas.getContext('2d');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    const base64Image = canvas.toDataURL('image/jpeg');
    uploadFace(base64Image);
});

// 5. Upload Face & Store Image (Firebase Storage + Firestore)
async function uploadFace(imageData) {
    const statusMsg = document.getElementById('status-msg');
    if (statusMsg) statusMsg.innerText = "Processing image & Saving to Database..."; 

    const email = localStorage.getItem('studentEmail');
    try {
        const imageRef = ref(storage, `faces/${email}_${Date.now()}`);
        await uploadString(imageRef, imageData, 'data_url');

        await addDoc(collection(db, "stress_history"), {
            email,
            emotion: "Happy", // Temporary placeholder; replace with actual emotion detection if needed
            stress_level: "Waiting for Quiz...",
            score: 0,
            createdAt: new Date()
        });

        if (statusMsg) statusMsg.innerText = "Face Captured! Detected: Happy. Now please complete the quiz below."; // Placeholder emotion
        loadDashboard(); 
    } catch (error) {
        console.error("Upload error:", error);
        if (statusMsg) statusMsg.innerText = "Server connection failed.";
    }
}

// ✅ FIXED: Pure Firebase submitQuiz() - NO FLASK, NO FETCH, NO API_BASE_URL
async function submitQuiz() {
  const email = localStorage.getItem("studentEmail");

  if (!email) {
    alert("Session expired. Please login again.");
    return;
  }

  const q1 = parseInt(document.getElementById("q1").value);
  const q2 = parseInt(document.getElementById("q2").value);
  const q3 = parseInt(document.getElementById("q3").value);

  const score = q1 + q2 + q3;

  let stressLevel = "Low";
  if (score >= 12) stressLevel = "High";
  else if (score >= 7) stressLevel = "Medium";

  const statusMsg = document.getElementById("status-msg");
  if (statusMsg) statusMsg.innerText = "Stress analysis completed.";

  // Save result in Firestore
  await addDoc(collection(db, "stress_history"), {
    email,
    emotion: "Happy", // placeholder (AI later)
    stress_level: stressLevel,
    score,
    createdAt: new Date()
  });

  alert(`Final Stress Level: ${stressLevel}`);
  loadDashboard();
}

// 7. Load Dashboard Data (Firestore)
async function loadDashboard() {
    const email = localStorage.getItem('studentEmail');
    if (!email) return;

    try {
        const q = query(
            collection(db, "stress_history"),
            where("email", "==", email)
        );

        const snapshot = await getDocs(q);
        const tableBody = document.getElementById('dashboard-data');
        if (tableBody) {
            tableBody.innerHTML = "";
            snapshot.forEach(doc => {
                const d = doc.data();
                const feedbackContent = (d.stress_level === "Waiting for Quiz...") 
                    ? "Quiz Pending" 
                    : `Score: ${d.score}`;

                tableBody.innerHTML += `
                    <tr>
                        <td>${d.name || 'N/A'}</td>
                        <td>${d.roll || 'N/A'}</td>
                        <td>${d.emotion}</td>
                        <td>${d.stress_level}</td>
                        <td>${feedbackContent}</td>
                    </tr>
                `;
            });
        }
    } catch (error) {
        console.error("Dashboard load error:", error);
    }
}

// 8. Session & Logout
function checkSession() {
    if (!localStorage.getItem('studentEmail')) {
        window.location.href = 'index.html';
    } else {
        loadDashboard();
    }
}

function logout() {
    localStorage.removeItem('studentEmail'); 
    window.location.href = 'index.html';    
}
