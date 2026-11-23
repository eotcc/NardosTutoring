import { initializeApp } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-app.js";
import { getAnalytics } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-analytics.js";
import { 
    getAuth, 
    onAuthStateChanged 
} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js";
import {
    getFirestore,
    collection,
    getDocs,
    doc,
    updateDoc
} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js";

// YOUR FIREBASE CONFIGURATION (`nrdstut`)
const firebaseConfig = {
    apiKey: "AIzaSyB3E6n_VRbeW0MfEvksjvLFTwvDmx0Jk9I",
    authDomain: "nrdstut.firebaseapp.com",
    projectId: "nrdstut",
    storageBucket: "nrdstut.firebasestorage.app",
    messagingSenderId: "4814258678",
    appId: "1:4814258678:web:5f8ea96c5c930eb1c847d7",
    measurementId: "G-NWWNY3VHP6"
};

const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
const auth = getAuth(app);
const db = getFirestore(app);

let allStudents = [];
let activeSchedulesOriginalType = 'array';

document.addEventListener('DOMContentLoaded', () => {
    onAuthStateChanged(auth, async (user) => {
        if (user) {
            await fetchStudentSchedules();
        } else {
            window.location.href = 'index.html';
        }
    });

    setupEditModalEvents();
});

async function fetchStudentSchedules() {
    try {
        const querySnapshot = await getDocs(collection(db, "student_registrations"));
        allStudents = [];
        querySnapshot.forEach((docSnap) => {
            allStudents.push({ firestoreId: docSnap.id, ...docSnap.data() });
        });
        renderStudentList(allStudents);
        updateCountBadge(allStudents.length);
    } catch (error) {
        console.error("Error fetching schedules:", error);
        showToast("Failed to load student schedules.", "error");
    }
}

function renderStudentList(students) {
    const container = document.getElementById('attendance-list-container');
    if (!container) return;

    if (students.length === 0) {
        container.innerHTML = `
            <div class="text-center py-12 bg-white rounded-2xl border border-slate-200">
                <i data-lucide="users" class="w-10 h-10 text-slate-300 mx-auto mb-2"></i>
                <h3 class="text-slate-600 font-semibold text-sm">No Student Records Found</h3>
                <p class="text-slate-400 text-xs mt-1">Register students first to view their schedules here.</p>
            </div>
        `;
        if (typeof lucide !== 'undefined') lucide.createIcons();
        return;
    }

    container.innerHTML = students.map(student => `
        <div class="student-card">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between pb-3 mb-3 border-b border-slate-100 gap-2">
                <div class="flex items-center space-x-3">
                    <!-- ID Code Badge -->
                    <span class="bg-indigo-100 text-indigo-700 font-bold px-3 py-1.5 rounded-xl text-sm font-mono tracking-wider">
                        ${student.id || 'N/A'}
                    </span>
                    <div>
                        <h3 class="font-bold text-slate-900 text-base">${student.fullName || `${student.firstName} ${student.lastName}`}</h3>
                        <p class="text-xs text-slate-500">Grade: <span class="font-medium text-slate-700">${student.grade}</span></p>
                    </div>
                </div>
                <div class="flex items-center gap-2 w-fit">
                    <span class="text-xs text-slate-400 bg-slate-50 px-3 py-1 rounded-full border border-slate-200 w-fit">
                        Phone: ${student.phone}
                    </span>
                    <button type="button" onclick="openEditModal('${student.firestoreId}')" class="text-xs font-semibold text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-3 py-1 rounded-full border border-indigo-200 transition-colors flex items-center gap-1">
                        <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
                        <span>Edit</span>
                    </button>
                </div>
            </div>

            <!-- Days & Hours Slots -->
            <div>
                <h4 class="text-xs font-bold uppercase text-slate-400 tracking-wider mb-2">Enrolled Days & Hours</h4>
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    ${student.schedules ? Object.values(student.schedules).map(slot => `
                        <div class="schedule-pill">
                            <span class="schedule-day">${slot.name}</span>
                            <span class="schedule-hours">${formatTime(slot.startTime)} - ${formatTime(slot.endTime)}</span>
                        </div>
                    `).join('') : '<p class="text-xs text-slate-400 italic">No schedule slots assigned.</p>'}
                </div>
            </div>
        </div>
    `).join('');

    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function setupEditModalEvents() {
    const modal = document.getElementById('edit-modal');
    const closeBtn = document.getElementById('close-edit-modal');
    const cancelBtn = document.getElementById('cancel-edit-btn');
    const addSlotBtn = document.getElementById('add-schedule-slot-btn');
    const form = document.getElementById('edit-student-form');

    const closeModal = () => {
        if (modal) modal.classList.add('hidden');
    };

    closeBtn?.addEventListener('click', closeModal);
    cancelBtn?.addEventListener('click', closeModal);
    modal?.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
    });

    addSlotBtn?.addEventListener('click', () => {
        appendScheduleSlotRow({ name: '', startTime: '', endTime: '' });
    });

    form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        await saveStudentChanges();
    });
}

window.openEditModal = function(firestoreId) {
    const student = allStudents.find(s => s.firestoreId === firestoreId);
    if (!student) return;

    const modal = document.getElementById('edit-modal');
    const gradeSelect = document.getElementById('edit-grade');
    const slotsContainer = document.getElementById('edit-schedules-container');
    if (!modal || !gradeSelect || !slotsContainer) return;

    document.getElementById('edit-firestore-id').value = student.firestoreId;
    document.getElementById('edit-full-name').value = student.fullName || `${student.firstName || ''} ${student.lastName || ''}`.trim();
    document.getElementById('edit-phone').value = student.phone || '';

    const currentGrade = (student.grade || '').toString().trim();
    if (currentGrade && !Array.from(gradeSelect.options).some(opt => opt.value === currentGrade)) {
        const customOption = document.createElement('option');
        customOption.value = currentGrade;
        customOption.textContent = currentGrade;
        gradeSelect.appendChild(customOption);
    }
    gradeSelect.value = currentGrade;

    slotsContainer.innerHTML = '';
    if (student.schedules && typeof student.schedules === 'object') {
        activeSchedulesOriginalType = Array.isArray(student.schedules) ? 'array' : 'map';
        Object.values(student.schedules).forEach(slot => {
            appendScheduleSlotRow(slot);
        });
    } else {
        activeSchedulesOriginalType = 'array';
    }

    modal.classList.remove('hidden');
    if (typeof lucide !== 'undefined') lucide.createIcons();
};

function appendScheduleSlotRow(slot = {}) {
    const slotsContainer = document.getElementById('edit-schedules-container');
    if (!slotsContainer) return;

    const row = document.createElement('div');
    row.className = 'schedule-edit-row grid grid-cols-1 sm:grid-cols-7 gap-2 items-center bg-slate-50 p-2 rounded-xl border border-slate-200';
    row.innerHTML = `
        <input type="text" placeholder="Day (e.g. Mon)" value="${slot.name || ''}" class="slot-name sm:col-span-2 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-500">
        <input type="time" value="${slot.startTime || ''}" class="slot-start sm:col-span-2 px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-500">
        <input type="time" value="${slot.endTime || ''}" class="slot-end sm:col-span-2 px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-500">
        <button type="button" class="remove-slot-btn text-xs font-semibold text-rose-600 hover:text-rose-700 justify-self-center">Remove</button>
    `;

    row.querySelector('.remove-slot-btn')?.addEventListener('click', () => {
        row.remove();
    });

    slotsContainer.appendChild(row);
}

async function saveStudentChanges() {
    const firestoreId = document.getElementById('edit-firestore-id').value;
    const fullName = document.getElementById('edit-full-name').value.trim();
    const grade = document.getElementById('edit-grade').value.trim();
    const phone = document.getElementById('edit-phone').value.trim();
    const saveBtn = document.getElementById('save-edit-btn');

    const slotRows = Array.from(document.querySelectorAll('#edit-schedules-container .schedule-edit-row'));
    const updatedSlots = slotRows
        .map(row => ({
            name: row.querySelector('.slot-name').value.trim(),
            startTime: row.querySelector('.slot-start').value,
            endTime: row.querySelector('.slot-end').value
        }))
        .filter(slot => slot.name || slot.startTime || slot.endTime);

    const schedulesPayload = activeSchedulesOriginalType === 'map'
        ? updatedSlots.reduce((acc, slot, idx) => {
            acc[`slot_${idx}`] = slot;
            return acc;
        }, {})
        : updatedSlots;

    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.innerText = 'Saving...';
    }

    try {
        const docRef = doc(db, "student_registrations", firestoreId);
        await updateDoc(docRef, {
            fullName,
            grade,
            phone,
            schedules: schedulesPayload
        });

        allStudents = allStudents.map(student =>
            student.firestoreId === firestoreId
                ? { ...student, fullName, grade, phone, schedules: schedulesPayload }
                : student
        );

        filterAttendanceList();
        document.getElementById('edit-modal')?.classList.add('hidden');
        showToast("Student schedule updated.");
    } catch (error) {
        console.error("Error updating student schedule:", error);
        showToast("Failed to update student schedule.", "error");
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.innerText = 'Save Changes';
        }
    }
}

// Format 24hr time to 12hr AM/PM
function formatTime(timeStr) {
    if (!timeStr) return '';
    const [hours, minutes] = timeStr.split(':');
    let h = parseInt(hours, 10);
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${h}:${minutes} ${ampm}`;
}

window.filterAttendanceList = function() {
    const query = document.getElementById('search-input').value.toLowerCase();
    const filtered = allStudents.filter(s => 
        (s.fullName && s.fullName.toLowerCase().includes(query)) || 
        (s.id && s.id.toLowerCase().includes(query)) ||
        (s.grade && s.grade.toLowerCase().includes(query))
    );
    renderStudentList(filtered);
    updateCountBadge(filtered.length);
};

function updateCountBadge(count) {
    const badge = document.getElementById('total-count');
    if (badge) badge.innerText = `${count} Student${count === 1 ? '' : 's'}`;
}

function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    const toastMsg = document.getElementById('toast-message');
    const toastIcon = document.getElementById('toast-icon');

    if (!toast || !toastMsg || !toastIcon) return;
    toastMsg.innerText = message;
    toastIcon.setAttribute('data-lucide', type === 'error' ? 'alert-circle' : 'check-circle-2');
    if (typeof lucide !== 'undefined') lucide.createIcons();

    toast.classList.remove('translate-x-full');
    setTimeout(() => toast.classList.add('translate-x-full'), 3500);
}
