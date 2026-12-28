let currentTeacherCalendarDate = "";
let pendingDeleteAction = null;
let toastTimeout = null;

function getTeacherCalendarParts(dateObj = new Date()) {
    const year = dateObj.getFullYear();
    const month = String(dateObj.getMonth() + 1).padStart(2, "0");
    const day = String(dateObj.getDate()).padStart(2, "0");
    const iso = `${year}-${month}-${day}`;
    const display = dateObj.toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric"
    });
    return { iso, display };
}

function setTeacherCalendarDate() {
    const { iso, display } = getTeacherCalendarParts(new Date());
    currentTeacherCalendarDate = iso;

    const sidebarDate = document.getElementById("teacher-current-date");
    if (sidebarDate) {
        sidebarDate.textContent = display;
    }

    const chatDate = document.getElementById("active-chat-date");
    if (chatDate) {
        chatDate.textContent = iso;
    }
}

window.getTeacherCalendarDate = function () {
    if (!currentTeacherCalendarDate) {
        setTeacherCalendarDate();
    }
    return currentTeacherCalendarDate;
};

function scheduleTeacherDailyDate() {
    setTeacherCalendarDate();

    const now = new Date();
    const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0, 0, 0, 0
    );
    const msUntilMidnight = Math.max(0, nextMidnight - now);

    setTimeout(() => {
        setTeacherCalendarDate();
        setInterval(setTeacherCalendarDate, 24 * 60 * 60 * 1000);
    }, msUntilMidnight);
}

window.showTeacherToast = function (message, isError = false) {
    const toast = document.getElementById("toast");
    const msg = document.getElementById("toast-message");
    const icon = document.getElementById("toast-icon");
    if (!toast || !msg || !icon) return;

    msg.textContent = message;
    icon.setAttribute("data-lucide", isError ? "alert-circle" : "check-circle-2");
    icon.className = `w-5 h-5 ${isError ? "text-red-400" : "text-emerald-400"}`;
    if (window.lucide) lucide.createIcons();

    toast.classList.remove("translate-x-full");
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
        toast.classList.add("translate-x-full");
    }, 3000);
};

function openDeleteModal(title, description, onConfirm) {
    const modal = document.getElementById("delete-modal");
    document.getElementById("delete-modal-title").textContent = title;
    document.getElementById("delete-modal-desc").textContent = description;
    pendingDeleteAction = onConfirm;
    modal.classList.remove("hidden");
    if (window.lucide) lucide.createIcons();
}

window.closeDeleteModal = function () {
    const modal = document.getElementById("delete-modal");
    modal.classList.add("hidden");
    pendingDeleteAction = null;
};

window.confirmDeleteMessage = function (messageId, messageEl = null) {
    if (!messageId) {
        window.showTeacherToast("Missing message ID", true);
        return;
    }

    openDeleteModal(
        "Delete message?",
        "This will permanently delete this message from Firebase.",
        async () => {
            closeDeleteModal();
            try {
                if (typeof window.deleteTeacherMessage !== "function") {
                    throw new Error("deleteTeacherMessage is not defined in teacher_msgr.js");
                }
                await window.deleteTeacherMessage(messageId);
                if (messageEl) messageEl.remove();
                window.showTeacherToast("Message deleted from Firebase");
            } catch (err) {
                console.error("Failed to delete message:", err);
                window.showTeacherToast("Could not delete message", true);
            }
        }
    );
};

window.confirmClearChat = function () {
    const studentName = document.getElementById("chat-student-name")?.textContent || "this student";
    openDeleteModal(
        "Clear all messages?",
        `This will delete all messages with ${studentName} from Firebase.`,
        async () => {
            closeDeleteModal();
            try {
                if (typeof window.clearTeacherChat !== "function") {
                    throw new Error("clearTeacherChat is not defined in teacher_msgr.js");
                }
                await window.clearTeacherChat();
                const thread = document.getElementById("teacher-messages-thread");
                if (thread) {
                    thread.innerHTML = `<div class="h-full flex items-center justify-center text-xs text-slate-400">No messages yet.</div>`;
                }
                window.showTeacherToast("Chat cleared from Firebase");
            } catch (err) {
                console.error("Failed to clear chat:", err);
                window.showTeacherToast("Could not clear chat", true);
            }
        }
    );
};

document.addEventListener("DOMContentLoaded", () => {
    scheduleTeacherDailyDate();

    const confirmBtn = document.getElementById("confirm-delete-btn");
    if (confirmBtn) {
        confirmBtn.addEventListener("click", () => {
            if (typeof pendingDeleteAction === "function") {
                pendingDeleteAction();
            }
        });
    }

    const modal = document.getElementById("delete-modal");
    if (modal) {
        modal.addEventListener("click", (e) => {
            if (e.target === modal) closeDeleteModal();
        });
    }

    const thread = document.getElementById("teacher-messages-thread");
    if (thread) {
        thread.addEventListener("click", (e) => {
            const deleteBtn = e.target.closest("[data-delete-message-id]");
            if (!deleteBtn) return;
            const messageId = deleteBtn.getAttribute("data-delete-message-id");
            const messageEl = deleteBtn.closest("[data-message-item]") || deleteBtn.closest(".group");
            window.confirmDeleteMessage(messageId, messageEl);
        });
    }

    if (window.lucide) {
        lucide.createIcons();
    }
});
