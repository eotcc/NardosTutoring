import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
    getFirestore,
    collection,
    doc,
    addDoc,
    deleteDoc,
    getDocs,
    query,
    where,
    onSnapshot,
    writeBatch
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyAgggGVm5GM14pjeLhGUTGLQf7NFmuzon8",
    authDomain: "agreement-545d5.firebaseapp.com",
    projectId: "agreement-545d5",
    storageBucket: "agreement-545d5.firebasestorage.app",
    messagingSenderId: "13682199073",
    appId: "1:13682199073:web:4a45f594a814f3a8f73160",
    measurementId: "G-N0NCRCPRY9"
};

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const db = getFirestore(app);

const STUDENTS_COLLECTION = "student_registrations";
const MESSAGES_COLLECTION = "student_communications";

let allStudents = [];
let activeStudent = null;
let activeStudentId = null;
let unsubscribeMessages = null;

function getStudentName(student) {
    return (
        student.fullName ||
        `${student.firstName || ""} ${student.lastName || ""}`.trim() ||
        "Student"
    );
}

function getLocalCalendarDate(dateObj = new Date()) {
    const year = dateObj.getFullYear();
    const month = String(dateObj.getMonth() + 1).padStart(2, "0");
    const day = String(dateObj.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function formatMessageDate(msg) {
    if (msg.date) return String(msg.date);

    const parsed = msg.createdAt ? new Date(msg.createdAt) : null;
    if (parsed && !Number.isNaN(parsed.getTime())) {
        return getLocalCalendarDate(parsed);
    }

    return getLocalCalendarDate(new Date());
}

function formatMessageTime(msg) {
    const parsed = msg.createdAt ? new Date(msg.createdAt) : null;
    if (!parsed || Number.isNaN(parsed.getTime())) return "";
    return parsed.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

async function loadStudentDirectory() {
    const listEl = document.getElementById("teacher-student-list");
    if (!listEl) return;

    try {
        const snapshot = await getDocs(collection(db, STUDENTS_COLLECTION));
        allStudents = snapshot.docs
            .map((docSnap) => {
                const data = docSnap.data();
                const code = String(data.id || docSnap.id).toUpperCase();
                return {
                    firestoreId: docSnap.id,
                    ...data,
                    id: code
                };
            })
            .sort((a, b) => getStudentName(a).localeCompare(getStudentName(b)));

        renderStudentList(allStudents);
    } catch (error) {
        console.error("Failed to load students:", error);
        listEl.innerHTML = `<p class="text-[11px] text-red-500 p-2">Could not load students.</p>`;
    }
}

function renderStudentList(students) {
    const listEl = document.getElementById("teacher-student-list");
    if (!listEl) return;

    listEl.innerHTML = "";

    if (!students.length) {
        listEl.innerHTML = `<p class="text-[11px] text-slate-400 p-2">No students found.</p>`;
        return;
    }

    students.forEach((student) => {
        const isSelected = student.id === activeStudentId;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `w-full text-left p-2.5 rounded-xl border transition ${
            isSelected
                ? "bg-indigo-50 border-indigo-300"
                : "bg-white border-slate-200 hover:border-indigo-300"
        }`;
        btn.innerHTML = `
            <div class="text-xs font-semibold text-slate-800">${escapeHtml(getStudentName(student))}</div>
            <div class="text-[10px] text-slate-400">ID: ${escapeHtml(student.id)} • Grade ${escapeHtml(student.grade || "N/A")}</div>
        `;
        btn.addEventListener("click", () => selectStudent(student));
        listEl.appendChild(btn);
    });
}

window.filterStudentList = function () {
    const search = (document.getElementById("teacher-search")?.value || "").trim().toUpperCase();
    if (!search) {
        renderStudentList(allStudents);
        return;
    }

    const filtered = allStudents.filter((student) =>
        String(student.id || "").toUpperCase().includes(search) ||
        getStudentName(student).toUpperCase().includes(search)
    );
    renderStudentList(filtered);
};

function selectStudent(student) {
    activeStudent = student;
    activeStudentId = String(student.id || "").toUpperCase();

    document.getElementById("no-student-selected")?.classList.add("hidden");
    document.getElementById("active-chat-container")?.classList.remove("hidden");

    const nameEl = document.getElementById("chat-student-name");
    const metaEl = document.getElementById("chat-student-meta");
    if (nameEl) nameEl.textContent = getStudentName(student);
    if (metaEl) metaEl.textContent = `ID: ${activeStudentId} • Grade ${student.grade || "N/A"}`;

    renderStudentList(allStudents);
    listenToMessages(activeStudentId);
}

function bindThreadDeleteHandler(thread) {
    if (thread.dataset.deleteBound) return;
    thread.dataset.deleteBound = "1";

    thread.addEventListener("click", async (event) => {
        const btn = event.target.closest("[data-delete-message-id]");
        if (!btn) return;

        const messageId = btn.getAttribute("data-delete-message-id");
        if (!messageId) return;

        btn.disabled = true;
        try {
            await window.deleteTeacherMessage(messageId);
            if (typeof window.showTeacherToast === "function") {
                window.showTeacherToast("Message deleted");
            }
        } catch (error) {
            console.error("Delete message failed:", error);
            btn.disabled = false;
            if (typeof window.showTeacherToast === "function") {
                window.showTeacherToast(error?.message || "Could not delete message", true);
            }
        }
    });
}

function listenToMessages(studentId) {
    if (unsubscribeMessages) {
        unsubscribeMessages();
        unsubscribeMessages = null;
    }

    const thread = document.getElementById("teacher-messages-thread");
    if (!thread) return;
    bindThreadDeleteHandler(thread);

    const normalizedId = String(studentId || "").trim().toUpperCase();
    const q = query(
        collection(db, MESSAGES_COLLECTION),
        where("id", "==", normalizedId)
    );

    unsubscribeMessages = onSnapshot(
        q,
        (snapshot) => {
            const docs = snapshot.docs.sort((a, b) => {
                const ta = new Date(a.data().createdAt || 0).getTime();
                const tb = new Date(b.data().createdAt || 0).getTime();
                return ta - tb;
            });

            thread.innerHTML = "";

            if (!docs.length) {
                thread.innerHTML = `<div class="h-full flex items-center justify-center text-xs text-slate-400">No messages yet.</div>`;
                return;
            }

            docs.forEach((docSnap) => {
                const msg = docSnap.data();
                const isTeacher = msg.sender === "teacher" || msg.sender === "admin";

                const row = document.createElement("div");
                row.setAttribute("data-message-item", "");
                row.className = `group flex items-end gap-2 ${isTeacher ? "justify-end" : "justify-start"}`;

                const deleteBtn = `
                    <button type="button" data-delete-message-id="${docSnap.id}" title="Delete message"
                        class="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-600 p-1 rounded-lg transition">
                        <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                    </button>
                `;

                const msgDate = formatMessageDate(msg);
                const msgTime = formatMessageTime(msg);
                const metaBits = isTeacher
                    ? ""
                    : [msg.subject, msg.topic, msgDate, msgTime].filter(Boolean).join(" • ");

                const bubble = `
                    <div class="max-w-[75%] px-3 py-2 rounded-2xl text-xs ${
                        isTeacher
                            ? "bg-indigo-600 text-white rounded-br-sm"
                            : "bg-white border border-slate-200 text-slate-700 rounded-bl-sm"
                    }">
                        ${metaBits ? `<div class="text-[9px] mb-1 text-slate-400">${escapeHtml(metaBits)}</div>` : ""}
                        <p class="whitespace-pre-wrap">${escapeHtml(msg.message || msg.text || "")}</p>
                    </div>
                `;

                row.innerHTML = isTeacher ? deleteBtn + bubble : bubble + deleteBtn;
                thread.appendChild(row);
            });

            thread.scrollTop = thread.scrollHeight;
            if (window.lucide) lucide.createIcons();
        },
        (err) => {
            console.error("Message listener error:", err);
        }
    );
}

window.sendTeacherReply = async function (event) {
    event.preventDefault();
    if (!activeStudentId) return;

    const input = document.getElementById("replyText");
    const text = input ? input.value.trim() : "";
    if (!text) return;

    const payload = {
        id: activeStudentId,
        studentName: activeStudent ? getStudentName(activeStudent) : "",
        grade: activeStudent?.grade || "N/A",
        date: typeof window.getTeacherCalendarDate === "function"
            ? window.getTeacherCalendarDate()
            : getLocalCalendarDate(),
        message: text,
        createdAt: new Date().toISOString(),
        sender: "teacher"
    };

    try {
        await addDoc(collection(db, MESSAGES_COLLECTION), payload);
        if (input) input.value = "";
        if (typeof window.showTeacherToast === "function") {
            window.showTeacherToast("Reply sent");
        }
    } catch (error) {
        console.error("Failed to send reply:", error);
        if (typeof window.showTeacherToast === "function") {
            window.showTeacherToast("Could not send reply", true);
        }
    }
};

window.deleteTeacherMessage = async function (messageId) {
    const id = String(messageId || "").trim();
    if (!id) throw new Error("Missing message ID");
    await deleteDoc(doc(db, MESSAGES_COLLECTION, id));
};

window.clearTeacherChat = async function () {
    const targetId = String(activeStudentId || "").trim();
    if (!targetId) throw new Error("No student selected");

    const candidates = Array.from(
        new Set([targetId, targetId.toUpperCase(), targetId.toLowerCase()])
    );
    const snapMap = new Map();

    for (const idVal of candidates) {
        const q = query(collection(db, MESSAGES_COLLECTION), where("id", "==", idVal));
        const snapshot = await getDocs(q);
        snapshot.forEach((docSnap) => snapMap.set(docSnap.id, docSnap.ref));
    }

    if (!snapMap.size) return;

    const refs = Array.from(snapMap.values());
    for (let i = 0; i < refs.length; i += 500) {
        const batch = writeBatch(db);
        refs.slice(i, i + 500).forEach((ref) => batch.delete(ref));
        await batch.commit();
    }
};

function escapeHtml(text) {
    const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" };
    return String(text).replace(/[&<>"']/g, (m) => map[m]);
}

document.addEventListener("DOMContentLoaded", () => {
    loadStudentDirectory();
});
