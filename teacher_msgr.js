import { getDocs } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const STUDENTS_COLLECTION = "students";
let allStudents = [];

async function loadStudentDirectory() {
    const listEl = document.getElementById("teacher-student-list");
    if (!listEl) return;

    const snap = await getDocs(collection(db, STUDENTS_COLLECTION));
    allStudents = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderStudentList(allStudents);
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
        const label = student.name || student.fullName || student.id;
        const code = student.studentId || student.code || student.id;

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "w-full text-left p-2.5 bg-white border border-slate-200 hover:border-indigo-300 rounded-xl transition";
        btn.innerHTML = `
            <div class="text-xs font-semibold text-slate-800">${escapeHtml(label)}</div>
            <div class="text-[10px] text-slate-400">ID: ${escapeHtml(code)}</div>
        `;
        btn.addEventListener("click", () => selectStudent(student));
        listEl.appendChild(btn);
    });
}

function selectStudent(student) {
    activeStudentId = student.id;

    document.getElementById("no-student-selected")?.classList.add("hidden");
    document.getElementById("active-chat-container")?.classList.remove("hidden");

    const nameEl = document.getElementById("chat-student-name");
    const metaEl = document.getElementById("chat-student-meta");
    if (nameEl) nameEl.textContent = student.name || student.fullName || student.id;
    if (metaEl) metaEl.textContent = `Student ID: ${student.studentId || student.code || student.id}`;

    listenToMessages(student.id);
}

window.filterStudentList = function () {
    const q = (document.getElementById("teacher-search")?.value || "").trim().toLowerCase();
    const filtered = allStudents.filter((s) =>
        String(s.studentId || s.code || s.id || "").toLowerCase().includes(q) ||
        String(s.name || s.fullName || "").toLowerCase().includes(q)
    );
    renderStudentList(filtered);
};

loadStudentDirectory();
