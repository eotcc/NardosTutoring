import {
    collection,
    doc,
    deleteDoc,
    getDocs,
    query,
    where,
    onSnapshot,
    writeBatch
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import { db } from "./firebase-config.js";

let activeStudentId = null;
let unsubscribeMessages = null;
const MESSAGES_COLLECTION = "messages";

window.deleteTeacherMessage = async function (messageId) {
    if (!messageId) throw new Error("Missing message ID");
    await deleteDoc(doc(db, MESSAGES_COLLECTION, messageId));
};

window.clearTeacherChat = async function () {
    if (!activeStudentId) throw new Error("No student selected");

    const q = query(
        collection(db, MESSAGES_COLLECTION),
        where("studentId", "==", activeStudentId)
    );

    const snapshot = await getDocs(q);
    if (snapshot.empty) return;

    const batch = writeBatch(db);
    snapshot.docs.forEach((docSnap) => batch.delete(docSnap.ref));
    await batch.commit();
};

function listenToMessages(studentId) {
    activeStudentId = studentId;
    if (unsubscribeMessages) unsubscribeMessages();

    const thread = document.getElementById("teacher-messages-thread");
    const q = query(
        collection(db, MESSAGES_COLLECTION),
        where("studentId", "==", studentId)
    );

    unsubscribeMessages = onSnapshot(q, (snapshot) => {
        const docs = snapshot.docs.sort((a, b) => {
            const ta = a.data().timestamp?.toMillis?.() ?? 0;
            const tb = b.data().timestamp?.toMillis?.() ?? 0;
            return ta - tb;
        });

        thread.innerHTML = "";
        if (!docs.length) {
            thread.innerHTML = `<div class="h-full flex items-center justify-center text-xs text-slate-400">No messages yet.</div>`;
            return;
        }

        docs.forEach((docSnap) => {
            const msg = docSnap.data();
            const isTeacher = msg.sender === "teacher";

            const row = document.createElement("div");
            row.setAttribute("data-message-item", "");
            row.className = `group flex items-end gap-2 ${isTeacher ? "justify-end" : "justify-start"}`;

            const deleteBtn = `
                <button type="button" data-delete-message-id="${docSnap.id}" title="Delete message"
                    class="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-600 p-1 rounded-lg transition">
                    <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                </button>
            `;

            const bubble = `
                <div class="max-w-[75%] px-3 py-2 rounded-2xl text-xs ${
                    isTeacher
                        ? "bg-indigo-600 text-white rounded-br-sm"
                        : "bg-white border border-slate-200 text-slate-700 rounded-bl-sm"
                }">
                    <p>${escapeHtml(msg.text || "")}</p>
                    <span class="block text-[9px] mt-1 ${isTeacher ? "text-indigo-200" : "text-slate-400"}">${msg.date || ""}</span>
                </div>
            `;

            row.innerHTML = isTeacher ? deleteBtn + bubble : bubble + deleteBtn;
            thread.appendChild(row);
        });

        thread.scrollTop = thread.scrollHeight;
        if (window.lucide) lucide.createIcons();
    }, (err) => {
        console.error("Message listener error:", err);
    });
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

window.listenToMessages = listenToMessages;
