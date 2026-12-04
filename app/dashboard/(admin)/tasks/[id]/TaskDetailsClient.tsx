"use client";

import { useEffect, useState, useRef, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, Phone, Calendar, Clock, Paperclip, AtSign,
  Send, Upload, Download, CheckCircle2, AlertTriangle,
  User, Building2, Briefcase, FileCheck, Loader2, Sparkles,
  ChevronDown, X, ShieldCheck, ShieldAlert, Award, Eye, EyeOff, FileText, QrCode, Check, Edit3, Copy, ArrowRight
} from "lucide-react";
import { TaskItem, TaskStatus, TaskComment, TaskAttachment, CommentAttachment, TaskCertificate } from "@/types";
import { taskService } from "@/lib/services/taskService";
import { useTheme } from "@/components/Providers/ThemeProvider";
import { useToast } from "@/components/Global/ToastNotification";
import { useCrmStore, fetchLiveDbData } from "@/lib/crmStore";
import { teamService } from "@/lib/api/teamService";
import ModalHeaderBanner from "@/components/Dashboard/ModalHeaderBanner";
import { formatName, formatIndianPhoneNumber, normalizePhoneForBackend, toTitleCase } from "@/lib/formatters";
import { PhoneInput } from "@/components/Global/PhoneInput";
import { NameInput } from "@/components/Global/NameInput";
import SearchableSelect from "@/components/Global/SearchableSelect";
import { taskCollaborationService, TaskDocumentItem, TaskChatMessage } from "@/lib/api/taskCollaborationService";
import { reportsService } from "@/lib/api/reportsService";
import { downloadFile } from "@/lib/fileViewer";
import UniversalFilePreviewModal from "@/components/Dashboard/UniversalFilePreviewModal";

export default function TaskDetailsClient({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const { config } = useTheme();
  const { completeTask: completeTaskInStore, services, partners } = useCrmStore();

  const [task, setTask] = useState<TaskItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<{ id?: string; name?: string; role?: string; email?: string } | null>(null);
  const [specialistsList, setSpecialistsList] = useState<Array<{ id: number; fullName: string; designation: string }>>([]);

  useEffect(() => {
    async function loadSpecialists() {
      try {
        const res = await teamService.getSpecialists();
        if (res?.success && Array.isArray(res?.data)) {
          setSpecialistsList(res.data.map((s) => ({ id: s.id, fullName: s.fullName, designation: s.designation })));
        }
      } catch (e) { }
    }
    loadSpecialists();
  }, []);

  useEffect(() => {
    try {
      const sess = localStorage.getItem("finsocap_user_session");
      if (sess) {
        const p = JSON.parse(sess);
        if (p?.user) {
          setCurrentUser(p.user);
        }
      }
    } catch (e) { }
  }, []);
  const [newCommentText, setNewCommentText] = useState("");
  const [isPostingComment, setIsPostingComment] = useState(false);
  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);
  const [userRole, setUserRole] = useState("ADMIN");
  const [isEditingInlineNote, setIsEditingInlineNote] = useState(false);
  const [inlineNoteDraft, setInlineNoteDraft] = useState("");
  const [isSavingInlineNote, setIsSavingInlineNote] = useState(false);

  const getTaskInlineNote = (data: any): string => {
    if (!data) return "";
    const historyNote = Array.isArray(data.history)
      ? [...data.history]
          .reverse()
          .find((item: any) => typeof item?.note === "string" && item.note.trim().length > 0)?.note
      : "";
    const raw =
      data.rejectionReason ||
      data.queryMessage ||
      historyNote ||
      data.remarks ||
      data.notes ||
      data.adminNote ||
      data.specialistNote ||
      data.adminRemarks ||
      "";
    return typeof raw === "string" ? raw.trim() : "";
  };

  const canEditInlineNote = ["ADMIN", "SUPER_ADMIN", "STAFF", "SPECIALIST", "EXECUTIVE"].includes(
    userRole.toUpperCase()
  );

  const handleSaveInlineNote = async () => {
    if (!task || isSavingInlineNote) return;
    const trimmedNote = inlineNoteDraft.trim();
    if (!trimmedNote) {
      toast.error("Please enter a note or reason before saving.");
      return;
    }

    setIsSavingInlineNote(true);
    try {
      const numericTaskId = Number(String(task.id).replace(/\D/g, "")) || task.id;
      const statusMap: Record<string, string> = {
        "Pending": "PENDING",
        "In Progress": "IN_PROGRESS",
        "Pending from Client": "PENDING_FROM_CLIENT",
        "Pending from Department": "PENDING_FROM_DEPARTMENT",
        "Sent for Review": "SENT_FOR_REVIEW",
        "Completed": "COMPLETED",
        "Cancelled": "CANCELLED",
        "Rejected": "REJECTED",
      };
      const backendStatus = statusMap[task.status] || String(task.status).toUpperCase().replace(/\s+/g, "_");
      const isRejected = backendStatus === "REJECTED";
      const isStaffRole = ["STAFF", "SPECIALIST", "EXECUTIVE"].includes(userRole.toUpperCase());
      const effectiveRole: "ADMIN" | "STAFF" = isStaffRole ? "STAFF" : "ADMIN";

      await taskCollaborationService.updateTaskStatus(
        numericTaskId,
        {
          status: backendStatus,
          note: trimmedNote,
          reason: trimmedNote,
          decisionNotes: trimmedNote,
          adminRemarks: trimmedNote,
          queryMessage: trimmedNote,
          ...(isRejected ? { rejectionReason: trimmedNote } : {}),
          expectedVersion: typeof task.version === "number" ? task.version : 0,
        },
        effectiveRole
      );

      setTask((prev: any) => {
        if (!prev) return prev;
        const existingHistory = Array.isArray(prev.history) ? prev.history : [];
        return {
          ...prev,
          adminRemarks: trimmedNote,
          queryMessage: trimmedNote,
          ...(isRejected ? { rejectionReason: trimmedNote } : {}),
          history: [
            ...existingHistory,
            {
              status: prev.status,
              note: trimmedNote,
              updatedAt: new Date().toISOString(),
              updatedBy: currentUser?.name || effectiveRole,
            },
          ],
        };
      });

      setIsEditingInlineNote(false);
      showToast(isRejected ? "Rejection reason updated" : "Status note updated");
    } catch (err: any) {
      console.error("Failed to update inline note:", err);
      toast.error(err?.message || "Failed to update note");
    } finally {
      setIsSavingInlineNote(false);
    }
  };

  useEffect(() => {
    try {
      const sess = localStorage.getItem("finsocap_user_session");
      if (sess) {
        const p = JSON.parse(sess);
        const r = (p?.user?.role || p?.role || "ADMIN").toUpperCase();
        setUserRole(r);
      }
    } catch (e) { }
  }, []);

  // Mark Task as Completed Modal State (Screenshot 1 & Screenshot 2 Exact Match)
  const [isCompleteModalOpen, setIsCompleteModalOpen] = useState(false);
  const [licenceType, setLicenceType] = useState<"Permanent Licence" | "Renewal Licence">("Permanent Licence");
  const [completeCategory, setCompleteCategory] = useState("");
  const [completeServiceName, setCompleteServiceName] = useState("");
  const [completeLicenceNumber, setCompleteLicenceNumber] = useState("");
  const [completeIssueDate, setCompleteIssueDate] = useState("");
  const [completeExpiryDate, setCompleteExpiryDate] = useState("");
  const [completeUserId, setCompleteUserId] = useState("");
  const [completePassword, setCompletePassword] = useState("");
  const [showCompletePassword, setShowCompletePassword] = useState(false);
  const [completePartnerId, setCompletePartnerId] = useState("");
  const [completePartnerName, setCompletePartnerName] = useState("");
  const [completePartnerNumber, setCompletePartnerNumber] = useState("");
  const [completeClientName, setCompleteClientName] = useState("");
  const [completeClientNumber, setCompleteClientNumber] = useState("");
  const [completeAttachments, setCompleteAttachments] = useState<string[]>([]);
  const [completeAttachmentFile, setCompleteAttachmentFile] = useState<File | null>(null);
  const completeFileInputRef = useRef<HTMLInputElement>(null);

  const openCompleteTaskModal = () => {
    if (!task) return;

    // MANDATORY RULE: Task CANNOT be completed unless assigned to a staff specialist
    const isAssigned = !!(task.assignedTo?.name && task.assignedTo.name.trim() !== "" && task.assignedTo.name !== "Unassigned");
    if (!isAssigned) {
      setUnassignedWarningModal(true);
      return;
    }

    const today = new Date().toISOString().split("T")[0];
    const expiry = new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString().split("T")[0];

    const anyTask = task as any;
    const initialCategory = task.taskCategory || anyTask?.category || (services[0]?.category || "Taxation");
    const initialServiceName = task.serviceName || anyTask?.service || (services.find((s) => s.category === initialCategory)?.name || services[0]?.name || "");

    setCompleteCategory(initialCategory);
    setCompleteServiceName(initialServiceName);
    setCompletePartnerId(task.partnerId || "");
    setCompletePartnerName(task.partnerName || anyTask?.partner || "");
    setCompletePartnerNumber(task.partnerContact || anyTask?.partnerPhone || "");
    setCompleteClientName(task.clientName || anyTask?.client || "");
    setCompleteClientNumber(task.clientContact || anyTask?.phone || anyTask?.contactNumber || "");

    // Dynamic defaults rather than static hardcoded values
    setCompleteLicenceNumber("");
    setCompleteIssueDate(today);
    setCompleteExpiryDate(expiry);
    setCompleteUserId("");
    setCompletePassword("");
    setCompleteAttachments([]);
    setCompleteAttachmentFile(null);
    setIsCompleteModalOpen(true);
  };

  const statusOptions: { status: TaskStatus; dotColor: string }[] = useMemo(() => {
    return [
      { status: "Pending", dotColor: "bg-amber-500" },
      { status: "In Progress", dotColor: "bg-sky-500" },
      { status: "Sent for Review", dotColor: "bg-purple-500" },
      { status: "Pending from Client", dotColor: "bg-orange-500" },
      { status: "Pending from Department", dotColor: "bg-indigo-500" },
      { status: "Completed", dotColor: "bg-emerald-500" },
      { status: "Cancelled", dotColor: "bg-slate-500" },
    ];
  }, []);

  // All statuses unlocked
  const allowedNextStatuses = useMemo<TaskStatus[]>(() => {
    return [
      "Pending",
      "In Progress",
      "Sent for Review",
      "Pending from Client",
      "Pending from Department",
      "Completed",
      "Cancelled",
    ];
  }, []);

  // Comment Attachment & Mention State
  const commentFileInputRef = useRef<HTMLInputElement>(null);
  const commentTextareaRef = useRef<HTMLTextAreaElement>(null);
  const [commentAttachment, setCommentAttachment] = useState<{ fileName: string; fileSize: string; fileUrl: string; file?: File } | null>(null);
  const [isMentionMenuOpen, setIsMentionMenuOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");

  // Mention candidates strictly limited to the 3 roles involved in this task:
  // 1. Assigned Specialist (the staff member assigned to this task)
  // 2. Franchise Partner (who placed the task)
  // 3. Admin (the admin managing/assigning the task)
  // Nobody else outside this task circle can be tagged. A user cannot tag themselves.
  const taggableCandidates = useMemo(() => {
    if (!task) return [];
    const isStaff = ["STAFF", "SPECIALIST", "EXECUTIVE"].includes(userRole.toUpperCase());
    const candidates: Array<{ id: string; name: string; role: string; type: "STAFF" | "PARTNER" | "ADMIN" }> = [];

    // Current user's identity details
    const currentName = (currentUser?.name || "").trim().toLowerCase();
    const currentEmail = (currentUser?.email || "").trim().toLowerCase();

    // 1. Assigned Specialist for THIS task
    if (task.assignedTo?.name) {
      const assignedName = task.assignedTo.name.trim();
      const isSelf = assignedName.toLowerCase() === currentName;
      if (!isSelf) {
        candidates.push({
          id: `assigned-${task.assignedTo.id || assignedName}`,
          name: assignedName,
          role: task.assignedTo.role || "Assigned Specialist",
          type: "STAFF",
        });
      }
    }

    // 2. Franchise Partner for THIS task
    if (task.partnerName) {
      const partnerName = task.partnerName.trim();
      const isSelf = partnerName.toLowerCase() === currentName;
      if (!isSelf) {
        candidates.push({
          id: task.partnerId || `partner-${partnerName}`,
          name: partnerName,
          role: "Franchise Partner",
          type: "PARTNER",
        });
      }
    }

    // 3. Admin Desk (the administration in charge of task assignment)
    // Only available to tag if current user is not already the admin desk
    if (isStaff) {
      candidates.push({
        id: "admin-desk",
        name: "Admin Desk",
        role: "HQ Administration",
        type: "ADMIN",
      });
    }

    return candidates;
  }, [task, userRole, currentUser]);

  // Insert mention into comment text
  const handleSelectMention = (candidate: { name: string; role: string }) => {
    const mentionTag = `@${candidate.name} `;
    setNewCommentText((prev) => {
      // If user typed "@query", replace the trailing "@..." with mentionTag
      const atIdx = prev.lastIndexOf("@");
      if (atIdx !== -1) {
        return prev.slice(0, atIdx) + mentionTag;
      }
      return prev ? `${prev.trim()} ${mentionTag}` : mentionTag;
    });
    setIsMentionMenuOpen(false);
    setMentionQuery("");
    if (commentTextareaRef.current) {
      commentTextareaRef.current.focus();
    }
  };

  // Normal Upload Modal State (Admin / Staff Deliverables Upload)
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadFileName, setUploadFileName] = useState("");
  const [uploadDocCategory, setUploadDocCategory] = useState("Official Output / Certificate");
  const staffFileInputRef = useRef<HTMLInputElement>(null);
  const [selectedStaffFile, setSelectedStaffFile] = useState<File | null>(null);
  const [isUploadingDeliverable, setIsUploadingDeliverable] = useState(false);
  const isUploadingDeliverableRef = useRef(false);
  const [isCompletingTask, setIsCompletingTask] = useState(false);
  const isCompletingTaskRef = useRef(false);

  // Preview Document Modal State
  const [activePreviewDoc, setActivePreviewDoc] = useState<{
    isOpen: boolean;
    title: string;
    fileName: string;
    fileUrl?: string;
    uploadedBy?: string;
    uploadDate?: string;
    category?: string;
  } | null>(null);

  // Submit Certificate Modal State (Requirement: Certificate table & popup)
  const [certModalOpen, setCertModalOpen] = useState(false);
  const [certNumber, setCertNumber] = useState("");
  const [certName, setCertName] = useState("");
  const [certIssueDate, setCertIssueDate] = useState("2026-09-30");
  const [certValidTill, setCertValidTill] = useState("2027-09-29");
  const [certFileName, setCertFileName] = useState("");
  const [previewCertModal, setPreviewCertModal] = useState<TaskCertificate | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  const handleCopyId = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard && task?.id) {
      navigator.clipboard.writeText(task.id);
      setCopiedId(true);
      showToast(`Task ID "${task.id}" copied to clipboard!`);
      setTimeout(() => setCopiedId(false), 2000);
    }
  };

  // Edit Task Modal State
  const [isEditTaskModalOpen, setIsEditTaskModalOpen] = useState(false);
  const [editClientName, setEditClientName] = useState("");
  const [editClientContact, setEditClientContact] = useState("");
  const [editBusinessName, setEditBusinessName] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editService, setEditService] = useState("");
  const [editDueDate, setEditDueDate] = useState("");
  const [editStatus, setEditStatus] = useState<TaskStatus>("Pending");
  const [editAssignedTo, setEditAssignedTo] = useState("");
  const [editPartnerId, setEditPartnerId] = useState("");
  const [editPartnerName, setEditPartnerName] = useState("");
  const [editPartnerContact, setEditPartnerContact] = useState("");

  // Status Change Confirmation Modal State
  const [confirmStatusModal, setConfirmStatusModal] = useState<{
    targetStatus: TaskStatus;
    note: string;
  } | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [unassignedWarningModal, setUnassignedWarningModal] = useState(false);

  const openEditTaskModal = () => {
    if (!task) return;
    setEditClientName(task.clientName);
    setEditClientContact(task.clientContact);
    setEditBusinessName(task.nameOfBusiness);
    setEditCategory(task.taskCategory);
    setEditService(task.serviceName);
    let dueVal = "";
    if (task.dueDate) {
      const parsed = new Date(task.dueDate);
      if (!isNaN(parsed.getTime())) {
        dueVal = parsed.toISOString().split("T")[0];
      } else {
        dueVal = task.dueDate;
      }
    }
    setEditDueDate(dueVal);
    setEditStatus(task.status);
    setEditAssignedTo(task.assignedTo?.name || "");
    // Find matching partner by task.partnerId or fallback to task.partnerName
    const matchedPartner = partners.find(
      (p) =>
        (task.partnerId && (p.partnerId === task.partnerId || String(p.id) === String(task.partnerId))) ||
        (task.partnerName && p.name.toLowerCase().trim() === task.partnerName.toLowerCase().trim())
    );

    const resolvedPartnerId = matchedPartner?.partnerId || task.partnerId || (partners.length > 0 ? partners[0].partnerId : "");
    const resolvedPartnerName = matchedPartner?.name || task.partnerName || "";
    const resolvedPartnerContact = matchedPartner?.phone || task.partnerContact || "";

    setEditPartnerId(resolvedPartnerId);
    setEditPartnerName(resolvedPartnerName);
    setEditPartnerContact(resolvedPartnerContact);
    setIsEditTaskModalOpen(true);
  };

  const handleSaveEditTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task) return;

    const todayStr = new Date().toISOString().slice(0, 10);
    if (editDueDate && editDueDate < todayStr) {
      toast.error("Due date cannot be a past date. Please select today or a future date.");
      return;
    }

    // If Unassigned is selected, pass null/undefined for assignedTo
    const isUnassigned = !editAssignedTo || editAssignedTo.trim() === "" || editAssignedTo === "Unassigned";

    if (isUnassigned && editStatus !== task.status) {
      setUnassignedWarningModal(true);
      return;
    }

    // MANDATORY RULE: If status is being marked as Completed from edit modal, open the Final Clearance Certificate modal
    if (editStatus === "Completed" && task.status !== "Completed") {
      setIsEditTaskModalOpen(false);
      openCompleteTaskModal();
      return;
    }

    try {
      const updated = await taskService.updateTask(task.id, {
        clientName: editClientName.trim(),
        clientContact: editClientContact.trim(),
        nameOfBusiness: editBusinessName.trim(),
        taskCategory: editCategory,
        serviceName: editService.trim(),
        dueDate: editDueDate,
        status: editStatus,
        partnerId: editPartnerId,
        partnerName: editPartnerName.trim(),
        partnerContact: editPartnerContact.trim(),
        assignedTo: isUnassigned
          ? undefined
          : {
            id: task.assignedTo?.id || "EMP001",
            name: editAssignedTo,
            role: task.assignedTo?.role || "Operations Specialist",
            avatar: task.assignedTo?.avatar,
          },
      });
      if (updated) {
        setTask({ ...updated });
        showToast("Task details updated successfully!");
        setIsEditTaskModalOpen(false);
      }
    } catch (err: any) {
      console.error("Save task edit error:", err);
      toast.error(err?.message || "Failed to update task", "Error");
    }
  };

  const showToast = (msg: string) => {
    toast.success(msg, "Success!");
  };

  useEffect(() => {
    async function loadTask() {
      setLoading(true);
      // Clean up any stale dummy attachments from localStorage cache so live API is authoritative
      const data = await taskService.getById(id);
      setTask(data);
      if (data) {
        setCertName(`${data.serviceName} Certificate`);
        setCertNumber(data.license || "");
        setCertFileName(`${data.serviceName.replace(/\s+/g, "_")}_Official_Certificate.pdf`);
        setCompletePartnerId(data.partnerId || "");
        setCompletePartnerName(data.partnerName || "");
        setCompletePartnerNumber(data.partnerContact || "");
        setCompleteClientName(data.clientName || "");
        setCompleteClientNumber(data.clientContact || "");
        setCompleteCategory(data.taskCategory || "");
        setCompleteServiceName(data.serviceName || "");
        setCompleteLicenceNumber(data.license || "");
      }
      setLoading(false);
    }
    loadTask();
  }, [id]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin text-sky-500 mb-2" />
        <p className="text-sm font-medium">Loading task workspace...</p>
      </div>
    );
  }

  if (!task) {
    return (
      <div className="p-8 text-center text-slate-500">
        <h2 className="text-lg font-bold text-slate-800 dark:text-slate-200">Task Not Found</h2>
        <p className="text-sm mt-1">The requested task ID could not be located.</p>
        <Link href="/dashboard/tasks" className="mt-4 inline-block text-xs font-semibold text-sky-600 hover:underline">
          &larr; Back to Tasks
        </Link>
      </div>
    );
  }

  // Handle status update trigger (prompts confirmation modal to prevent accidental changes)
  const handleStatusChange = (newStatus: TaskStatus) => {
    setStatusDropdownOpen(false);

    if (!task || newStatus === task.status) return;

    // RULE: Admin must assign task to a staff member before changing status
    const isAssigned = !!(task.assignedTo?.name && task.assignedTo.name.trim() !== "" && task.assignedTo.name !== "Unassigned");
    if (!isAssigned) {
      setUnassignedWarningModal(true);
      return;
    }

    // Stepwise Workflow: Completed opens the dedicated final certification modal
    if (newStatus === "Completed") {
      openCompleteTaskModal();
      return;
    }

    // Open confirmation popup before executing status transition
    setConfirmStatusModal({
      targetStatus: newStatus,
      note: "",
    });
  };

  // Confirmed status execution with live backend sync & fresh re-fetch
  const executeConfirmedStatusChange = async () => {
    if (!task || !confirmStatusModal) return;

    const newStatus = confirmStatusModal.targetStatus;
    const userNote = confirmStatusModal.note.trim();
    setIsUpdatingStatus(true);

    try {
      let numericTaskId = task.numericId;
      if (!numericTaskId && task.id) {
        if (/^\d+$/.test(task.id)) {
          numericTaskId = Number(task.id);
        } else if (task.id.startsWith("T-") && /^\d+$/.test(task.id.slice(2))) {
          numericTaskId = Number(task.id.slice(2));
        }
      }

      if (numericTaskId && numericTaskId > 0) {
        const statusMap: Record<string, string> = {
          "Pending": "PENDING",
          "In Progress": "IN_PROGRESS",
          "Pending from Client": "PENDING_FROM_CLIENT",
          "Pending from Department": "PENDING_FROM_DEPARTMENT",
          "Sent for Review": "SENT_FOR_REVIEW",
          "Completed": "COMPLETED",
          "Cancelled": "CANCELLED",
        };
        const backendStatus = statusMap[newStatus];
        if (backendStatus) {
          const isStaffRole = ["STAFF", "SPECIALIST", "EXECUTIVE"].includes(userRole.toUpperCase());
          const effectiveRole: "ADMIN" | "STAFF" = isStaffRole ? "STAFF" : "ADMIN";
          const noteText =
            userNote ||
            `Status updated to ${newStatus} by ${currentUser?.name || (isStaffRole ? "Specialist" : "Operations Team")}`;

          await taskCollaborationService.transitionTaskStatusStepwise(
            numericTaskId,
            {
              currentStatus: String(task.status),
              targetStatus: backendStatus,
              note: noteText,
              reason: noteText,
              decisionNotes: noteText,
              initialVersion: typeof task.version === "number" ? task.version : 0,
            },
            effectiveRole
          );
        }
      }

      // Persist to local taskService & reload full fresh task with live audit trail & version
      await taskService.updateStatus(task.id, newStatus, currentUser?.name || "Admin");
      const freshTask = await taskService.getById(task.id);
      if (freshTask) {
        setTask(freshTask);
      }
      fetchLiveDbData().catch(() => {});
      showToast(`Status updated to "${newStatus}"`);
      setConfirmStatusModal(null);
    } catch (apiErr: any) {
      console.error("Status transition error:", apiErr);
      toast.error(apiErr?.message || "Status change rejected by server transition rules", "Status Error");
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  // Submit Task Completion Modal (Screenshot 1 Exact Match)
  const handleMarkTaskCompletedSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isCompletingTask || isCompletingTaskRef.current) return;

    // 1. Mandatory Validation: All fields and attachments are compulsory
    if (!completeLicenceNumber.trim()) {
      showToast("Licence Number is mandatory to complete the task.");
      return;
    }
    if (!completeIssueDate) {
      showToast("Issue Date is mandatory.");
      return;
    }
    if (licenceType !== "Permanent Licence" && !completeExpiryDate) {
      showToast("Expiry Date is mandatory.");
      return;
    }
    if (!completeUserId.trim()) {
      showToast("Portal User ID is mandatory.");
      return;
    }
    if (!completePassword.trim()) {
      showToast("Portal Password is mandatory.");
      return;
    }
    if (completeAttachments.length === 0 && !completeAttachmentFile) {
      showToast("Official Certificate Attachment is mandatory. Please upload the file.");
      return;
    }

    isCompletingTaskRef.current = true;
    setIsCompletingTask(true);

    try {
      const numericTaskId = task.numericId || (Number(task.id.replace(/\D/g, "")) || 0);
      const isStaffRole = ["STAFF", "SPECIALIST", "EXECUTIVE"].includes(userRole.toUpperCase());
      const effectiveRole: "ADMIN" | "STAFF" = isStaffRole ? "STAFF" : "ADMIN";

      if (numericTaskId > 0) {
        // 1. Upload deliverable certificate FIRST before calling COMPLETED status PATCH
        // (Server marks closed tasks read-only and may require a deliverable before COMPLETED)
        if (completeAttachmentFile) {
          try {
            await taskCollaborationService.uploadWorkDocument(
              numericTaskId,
              completeAttachmentFile,
              {
                title: `${completeServiceName} Official Certificate - ${completeLicenceNumber.trim()}`,
                documentType: "CERTIFICATE",
              },
              effectiveRole
            );
          } catch (uploadErr: any) {
            toast.error(uploadErr?.message || "Failed to upload deliverable document", "Upload Error");
            return;
          }
        }

        // 2. Transition backend task status to COMPLETED (surfaces any backend rejection immediately)
        try {
          const completionNote = `Task completed with issued licence / certificate #${completeLicenceNumber.trim()} by ${currentUser?.name || (isStaffRole ? "Specialist" : "Admin")}`;
          const completionReason =
            licenceType !== "Permanent Licence" && completeExpiryDate
              ? `Licence No: ${completeLicenceNumber.trim()} issued. Valid till ${completeExpiryDate}`
              : `Licence No: ${completeLicenceNumber.trim()} issued (Permanent Licence).`;
          await taskCollaborationService.transitionTaskStatusStepwise(
            numericTaskId,
            {
              currentStatus: String(task.status),
              targetStatus: "COMPLETED",
              note: completionNote,
              reason: completionReason,
              decisionNotes: completionReason,
              initialVersion: typeof task.version === "number" ? task.version : 0,
            },
            effectiveRole
          );
        } catch (statusErr: any) {
          toast.error(statusErr?.message || "Status change rejected by server transition rules", "Completion Failed");
          return;
        }
      }

      const fileName = completeAttachments[0] || `${completeServiceName.replace(/\s+/g, "_")}_Official_Licence.pdf`;

      // 3. Persist local taskService & crmStore after confirmed backend 200 OK
      const updatedTask = await taskService.completeTaskWithLicence(task.id, {
        licenceType,
        category: completeCategory,
        service: completeServiceName,
        licenceNumber: completeLicenceNumber.trim(),
        issueDate: completeIssueDate,
        expiryDate: completeExpiryDate,
        userId: completeUserId.trim(),
        password: completePassword.trim(),
        fileName,
        completedBy: currentUser?.name ? `${currentUser.name} (${currentUser.role || "Staff"})` : "Staff Executive",
      });

      const submittedPassword = completePassword.trim();
      const submittedLicenceNumber = completeLicenceNumber.trim();

      if (typeof window !== "undefined") {
        try {
          const rawMap = sessionStorage.getItem("finsocap_licence_passwords") || "{}";
          const map = JSON.parse(rawMap);
          map[submittedLicenceNumber] = submittedPassword;
          if (task.id) map[task.id] = submittedPassword;
          sessionStorage.setItem("finsocap_licence_passwords", JSON.stringify(map));
        } catch (e) {
          console.warn("Save password to session storage failed:", e);
        }
      }

      completeTaskInStore(task.id, {
        type: licenceType,
        category: completeCategory,
        service: completeServiceName,
        number: submittedLicenceNumber,
        issue: completeIssueDate,
        expiry: completeExpiryDate,
        user: completeUserId.trim(),
        password: submittedPassword,
        filesCount: completeAttachments.length > 0 ? completeAttachments.length : 1,
        partner: completePartnerName,
        partnerPhone: completePartnerNumber,
        client: completeClientName,
        phone: completeClientNumber,
      });

      // 4. Sync to Live Reports API: POST /api/admin/reports/licences
      try {
        const rawCat = (completeCategory || task.taskCategory || "").toUpperCase();
        const validBackendCategory =
          rawCat.includes("FOOD") || rawCat.includes("FSSAI")
            ? "FOOD_BEVERAGE"
            : rawCat.includes("LEGAL") || rawCat.includes("IP") || rawCat.includes("TRADEMARK")
              ? "LEGAL_IP"
              : rawCat.includes("TAX") || rawCat.includes("GST") || rawCat.includes("INCOME")
                ? "TAXATION"
                : rawCat.includes("COMPANY") || rawCat.includes("REG") || rawCat.includes("INCORPORATION")
                  ? "COMPANY_REG"
                  : "LICENSES";

        await reportsService.registerLicence({
          taskId: task.id,
          partnerName: completePartnerName || task.partnerName,
          clientName: completeClientName || task.clientName,
          serviceCategory: validBackendCategory,
          governmentPortalUrl: "https://finsocap.cloud",
          portalUserId: completeUserId.trim(),
          portalPassword: completePassword.trim(),
          licenceNumber: completeLicenceNumber.trim(),
          issueDate: completeIssueDate,
          expiryDate: completeExpiryDate,
        });
      } catch (licSyncErr) {
        console.warn("Live reports licence registration sync warning:", licSyncErr);
      }

      // 5. Mandatory live re-fetch & global crmStore sync after confirmed 200 OK
      const freshTask = await taskService.getById(task.id);
      if (freshTask) {
        setTask(freshTask);
      } else if (updatedTask) {
        setTask({ ...updatedTask });
      } else {
        setTask((prev) => prev ? { ...prev, status: "Completed", license: completeLicenceNumber.trim() } : null);
      }
      fetchLiveDbData().catch(() => {});

      setIsCompleteModalOpen(false);
      showToast(`Task ${task.id} marked as Completed & licence saved to Licence Report!`);
    } catch (completeErr: any) {
      console.error("Task completion error:", completeErr);
      toast.error(completeErr?.message || "Failed to complete task", "Completion Failed");
    } finally {
      isCompletingTaskRef.current = false;
      setIsCompletingTask(false);
    }
};

  // Handle comment file selection
  const handleCommentFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const sizeStr = file.size > 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
        : `${(file.size / 1024).toFixed(0)} KB`;
      setCommentAttachment({
        fileName: file.name,
        fileSize: sizeStr,
        fileUrl: "#",
        file,
      });
      showToast(`Attached ${file.name} to comment.`);
    }
  };

  // Handle new comment submit (Integrated with Backend API /messages)
  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentText.trim() && !commentAttachment) return;
    setIsPostingComment(true);

    const attachmentsList: CommentAttachment[] | undefined = commentAttachment ? [
      {
        id: `ca-${Date.now()}`,
        fileName: commentAttachment.fileName,
        fileSize: commentAttachment.fileSize,
        fileUrl: commentAttachment.fileUrl,
      }
    ] : undefined;

    const senderName = currentUser?.name || "Ankit Sharma";
    const senderRole = currentUser?.role || "Admin";

    // 1. Live Backend Sync: POST /api/admin/service-requests/{taskId}/messages or /api/staff/tasks/{taskId}/messages
    try {
      let numericTaskId = task.numericId;
      if (!numericTaskId && task.id) {
        if (/^\d+$/.test(task.id)) {
          numericTaskId = Number(task.id);
        } else if (task.id.startsWith("T-") && /^\d+$/.test(task.id.slice(2))) {
          numericTaskId = Number(task.id.slice(2));
        } else {
          try {
            const checkRes = await fetch(`/api/proxy/service-requests?search=${encodeURIComponent(task.id)}`);
            if (checkRes.ok) {
              const checkJson = await checkRes.json();
              const items = checkJson?.data?.items || checkJson?.data || [];
              const match = items.find((i: any) => i.requestCode === task.id || i.taskId === task.id || String(i.id) === task.id);
              if (match?.id) numericTaskId = match.id;
            }
          } catch (e) {}
        }
      }

      if (numericTaskId && numericTaskId > 0) {
        const role = currentUser?.role === "STAFF" ? "STAFF" : "ADMIN";
        await taskCollaborationService.sendChatMessage(
          numericTaskId,
          newCommentText.trim() || (commentAttachment ? `Uploaded document: ${commentAttachment.fileName}` : ""),
          commentAttachment?.file,
          role
        );
      }

      // Refresh live task comments from backend so attachment downloadPath is immediately available
      const freshTask = await taskService.getById(task.id);
      if (freshTask) {
        setTask(freshTask);
        setNewCommentText("");
        setCommentAttachment(null);
        if (commentFileInputRef.current) commentFileInputRef.current.value = "";
        showToast("Comment posted!");
        setIsPostingComment(false);
        return;
      }
    } catch (apiErr: any) {
      console.error("Comment post failed:", apiErr);
      toast.error(apiErr?.message || "Failed to post comment", "Comment Error");
      setIsPostingComment(false);
      return;
    }

    const newCommentObj: TaskComment = {
      id: `c-${Date.now()}`,
      userName: senderName,
      userRole: senderRole,
      text: newCommentText.trim() || (commentAttachment ? `Uploaded document: ${commentAttachment.fileName}` : ""),
      attachments: attachmentsList,
      timestamp: new Date().toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    // Update state immediately so UI updates without relying on any external resolution
    setTask((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        comments: [newCommentObj, ...(prev.comments || [])],
      };
    });
    setNewCommentText("");
    setCommentAttachment(null);
    if (commentFileInputRef.current) commentFileInputRef.current.value = "";
    showToast("Comment posted!");

    // Also persist in taskService storage
    await taskService.addComment(
      task.id,
      newCommentObj.text,
      attachmentsList,
      senderName,
      senderRole
    );

    setIsPostingComment(false);
  };

  // Handle Admin & Staff Deliverables Upload (Integrated with Backend API /documents)
  const handleUploadFile = async () => {
    const finalFileName = selectedStaffFile?.name || uploadFileName.trim();
    if (!finalFileName || isUploadingDeliverable || isUploadingDeliverableRef.current) return;

    isUploadingDeliverableRef.current = true;
    setIsUploadingDeliverable(true);

    const initials = currentUser?.name
      ? currentUser.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
      : "AD";

    const fileSizeStr = selectedStaffFile
      ? selectedStaffFile.size > 1024 * 1024
        ? `${(selectedStaffFile.size / (1024 * 1024)).toFixed(1)} MB`
        : `${(selectedStaffFile.size / 1024).toFixed(0)} KB`
      : "1.4 MB";

    let downloadUrl = "#";

    // 1. Live Backend Sync: POST /api/admin/service-requests/{taskId}/documents
    try {
      let numericTaskId = task.numericId;
      if (!numericTaskId && task.id) {
        if (/^\d+$/.test(task.id)) {
          numericTaskId = Number(task.id);
        } else if (task.id.startsWith("T-") && /^\d+$/.test(task.id.slice(2))) {
          numericTaskId = Number(task.id.slice(2));
        } else {
          try {
            const checkRes = await fetch(`/api/proxy/service-requests?search=${encodeURIComponent(task.id)}`);
            if (checkRes.ok) {
              const checkJson = await checkRes.json();
              const items = checkJson?.data?.items || checkJson?.data || [];
              const match = items.find((i: any) => i.requestCode === task.id || i.taskId === task.id || String(i.id) === task.id);
              if (match?.id) numericTaskId = match.id;
            }
          } catch (e) {}
        }
      }

      if (selectedStaffFile && numericTaskId && numericTaskId > 0) {
        const role = currentUser?.role === "STAFF" ? "STAFF" : "ADMIN";
        const docType: "CERTIFICATE" | "ACKNOWLEDGEMENT" | "NOTICE" | "OTHER" =
          uploadDocCategory.includes("Certificate")
            ? "CERTIFICATE"
            : uploadDocCategory.includes("Acknowledgment")
              ? "ACKNOWLEDGEMENT"
              : uploadDocCategory.includes("Receipt")
                ? "ACKNOWLEDGEMENT"
                : "OTHER";

        const apiRes = await taskCollaborationService.uploadWorkDocument(
          numericTaskId,
          selectedStaffFile,
          {
            title: finalFileName,
            documentType: docType === "CERTIFICATE" ? "ACKNOWLEDGEMENT" : docType,
          },
          role
        );
        if (apiRes?.success) {
          const uploadedId = apiRes.data?.id;
          if (uploadedId) {
            downloadUrl = `/api/proxy/admin/service-requests/${numericTaskId}/documents/${uploadedId}?inline=true`;
          } else if (apiRes.data?.downloadPath) {
            downloadUrl = `/api/proxy${apiRes.data.downloadPath}?inline=true`;
          }
        }
      }
    } catch (uploadErr) {
      console.warn("Live document upload warning:", uploadErr);
    }

    const newAttachmentObj: TaskAttachment = {
      id: `att-${Date.now()}`,
      fileName: finalFileName,
      fileSize: fileSizeStr,
      uploadDate: new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
      uploadedBy: initials,
      fileUrl: downloadUrl,
      source: "STAFF_ADMIN",
      category: uploadDocCategory,
    };

    // Close modal immediately, reset state, and update task attachments directly
    setUploadModalOpen(false);
    setSelectedStaffFile(null);
    setUploadFileName("");
    if (staffFileInputRef.current) staffFileInputRef.current.value = "";
    isUploadingDeliverableRef.current = false;
    setIsUploadingDeliverable(false);

    setTask((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        attachments: [newAttachmentObj, ...(prev.attachments || [])],
      };
    });
    showToast(`Work output document "${finalFileName}" uploaded successfully!`);

    // Also persist in taskService storage
    await taskService.addAttachment(task.id, {
      fileName: finalFileName,
      fileSize: fileSizeStr,
      uploadDate: newAttachmentObj.uploadDate,
      uploadedBy: initials,
      fileUrl: downloadUrl,
      source: "STAFF_ADMIN",
      category: uploadDocCategory,
    });
  };

  // Handle Certificate Submission
  const handleSubmitCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!certNumber.trim() || !certName.trim()) return;

    const newCert = await taskService.addCertificate(task.id, {
      certificateNumber: certNumber.trim(),
      certificateName: certName.trim(),
      issuedDate: certIssueDate,
      validTill: certValidTill,
      fileName: certFileName.trim() || `${certNumber.trim()}_Verified.pdf`,
      fileUrl: "#",
      submittedBy: "Ankit Sharma (Admin)",
      submittedAt: new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
      status: "Active",
    });

    if (newCert) {
      setTask({
        ...task,
        status: "Completed",
        certificates: [newCert, ...(task.certificates || [])],
      });
      setCertModalOpen(false);
      showToast(`Certificate ${newCert.certificateNumber} issued & published to Partner Dashboard!`);
    }
  };

  return (
    <div className="space-y-7 pb-24">
      {/* 1. Header Banner matching Screenshot 2 (Official Finsocap Theme) */}
      <div className="relative rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-white via-blue-50/40 to-indigo-50/30 dark:from-[#0b1226] dark:via-[#0e1c44]/80 dark:to-[#080d1a] border border-blue-200/70 dark:border-blue-900/40 shadow-sm shadow-blue-500/5">
        {/* Ambient Brand Glow Mesh */}
        <div className="absolute inset-0 overflow-hidden rounded-3xl pointer-events-none z-0">
          <div className="absolute -top-24 -left-20 w-72 h-72 bg-blue-500/10 dark:bg-blue-600/15 rounded-full blur-3xl" />
          <div className="absolute -bottom-24 -right-20 w-72 h-72 bg-indigo-500/10 dark:bg-indigo-600/15 rounded-full blur-3xl" />
        </div>

        <div className="relative z-20 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-5">
          {/* Brand Identity & Title */}
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="relative shrink-0">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#0e1c44] via-blue-600 to-sky-400 text-white flex items-center justify-center font-bold shadow-lg shadow-blue-500/25 ring-4 ring-blue-500/10">
                <Briefcase className="w-6 h-6 text-white" />
              </div>
              <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 bg-emerald-500 border-2 border-white dark:border-[#0b1226] rounded-full ring-2 ring-emerald-500/20 animate-pulse" />
            </div>

            <div>
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-100/80 dark:bg-blue-950/80 text-blue-700 dark:text-sky-300 border border-blue-200/60 dark:border-blue-800/60 shadow-2xs">
                  <Sparkles className="w-3 h-3 text-blue-600 dark:text-sky-400" />
                  <span>FINSOCAP INTELLIGENCE SUITE</span>
                </span>
                <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 hidden sm:inline">
                  • <Link href="/dashboard/tasks" className="hover:text-blue-600 dark:hover:text-sky-400 transition-colors">Tasks</Link> &rsaquo; <span className="font-mono font-bold text-blue-600 dark:text-sky-400">{task.numericId || task.id}</span>
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight leading-tight flex items-center gap-2.5 flex-wrap">
                Task Details
                <span className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/80 text-blue-700 dark:text-sky-300 border border-blue-200/80 dark:border-blue-800/80 font-mono">
                  <span>{(() => {
                    const str = task.id.trim();
                    let prefix = "";
                    let rest = str;
                    if (str.startsWith("T-")) {
                      prefix = "T-";
                      rest = str.slice(2);
                    } else if (str.startsWith("#")) {
                      prefix = "#";
                      rest = str.slice(1);
                    }
                    return rest.length > 4 ? `${prefix}${rest.slice(0, 4)}...` : str;
                  })()}</span>
                  <button
                    type="button"
                    onClick={handleCopyId}
                    title={`Click to copy: ${task.id}`}
                    className="p-0.5 rounded text-blue-500 hover:text-blue-700 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    {copiedId ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5 max-w-xl">
                View and manage complete task information, documents, comments and status updates.
              </p>
            </div>
          </div>

          {/* Right Action / Controls */}
          <div className="relative z-30 flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="hidden sm:inline-flex items-center gap-2 h-9 px-3.5 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/90 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 shadow-xs">
              <Calendar className="w-3.5 h-3.5 text-amber-500" />
              <span>Created On: {task.taskDate}</span>
            </div>

            <Link
              href="/dashboard/tasks"
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/90 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-xs transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Tasks</span>
            </Link>

            {task.status !== "Completed" && (
              <button
                type="button"
                onClick={openCompleteTaskModal}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-500/20 cursor-pointer transition-all active:scale-95"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Mark Completed</span>
              </button>
            )}

            {/* Edit Task Button - Restricted strictly to ADMIN */}
            {!["STAFF", "SPECIALIST", "EXECUTIVE"].includes(userRole) && (
              <button
                type="button"
                onClick={openEditTaskModal}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-700 hover:to-indigo-800 text-white font-bold text-xs shadow-md shadow-blue-500/25 cursor-pointer transition-all active:scale-95"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit Task</span>
              </button>
            )}
          </div>
        </div>

        {/* Bottom Sub-bar */}
        <div className="relative z-10 mt-5 pt-3.5 border-t border-blue-100/80 dark:border-blue-900/40 flex flex-wrap items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Real-Time Sync Active
            </span>
            <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">•</span>
            <span className="hidden sm:inline">Partner: <strong className="text-slate-700 dark:text-slate-300">{toTitleCase(task.partnerName)}</strong> &bull; Client: <strong className="text-slate-700 dark:text-slate-300">{toTitleCase(task.clientName)}</strong> &bull; Service: <strong className="text-slate-700 dark:text-slate-300">{toTitleCase(task.serviceName)}</strong></span>
          </div>
          <span className="px-2.5 py-0.5 rounded-md bg-blue-50/80 dark:bg-blue-950/80 text-blue-700 dark:text-sky-300 font-bold text-[10px] border border-blue-200/60 dark:border-blue-800/60 shadow-2xs">
            Finsocap v2.4 Enterprise
          </span>
        </div>
      </div>

      {/* 2. Top Summary Card (Partner ID, Partner, Client, Business, Service, Live Status Dropdown) */}
      <div className={`card-luxury p-6 relative ${statusDropdownOpen ? "z-40" : "z-20"}`}>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-6 text-xs">
          {/* Partner ID & Name */}
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Partner ID & Name
            </p>
            <div className="flex items-center gap-1.5 mt-1">
              {task.partnerId ? (
                <span className="px-2 py-0.5 rounded-md font-mono font-bold text-[10px] bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/25">
                  {task.partnerId}
                </span>
              ) : null}
              <p className="text-sm font-black text-slate-900 dark:text-white truncate">
                {task.partnerName || "—"}
              </p>
            </div>
            <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold block mt-0.5">Franchise Partner</span>
          </div>

          {/* Partner Contact */}
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Partner Contact
            </p>
            <div className="flex items-center gap-2 mt-1">
              <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{task.partnerContact}</span>
              <a
                href={`tel:${task.partnerContact}`}
                title="Call Partner"
                className="w-7 h-7 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500 hover:text-white border border-amber-500/20 shadow-xs flex items-center justify-center transition-all hover:scale-105 cursor-pointer"
              >
                <Phone className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Client Name */}
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Client Name
            </p>
            <p className="text-sm font-black text-slate-900 dark:text-white mt-1">
              {task.clientName}
            </p>
            <span className="text-[10px] text-slate-400 font-medium block mt-0.5">Applicant</span>
          </div>

          {/* Client Contact */}
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Client Contact
            </p>
            <div className="flex items-center gap-2 mt-1">
              <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{task.clientContact}</span>
              <a
                href={`tel:${task.clientContact}`}
                title="Call Client"
                className="w-7 h-7 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 hover:bg-sky-500 hover:text-white border border-sky-500/20 shadow-xs flex items-center justify-center transition-all hover:scale-105 cursor-pointer"
              >
                <Phone className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Name of Business */}
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Name of Business
            </p>
            <p className="text-sm font-black text-slate-900 dark:text-white mt-1">
              {task.nameOfBusiness}
            </p>
          </div>

          {/* Live Status Selector */}
          <div className="relative">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Status
            </p>
            <button
              type="button"
              onClick={() => setStatusDropdownOpen(!statusDropdownOpen)}
              className="mt-1 w-full px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-between font-bold text-xs text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shadow-xs transition-all"
            >
              <div className="flex items-center gap-2 truncate">
                <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                <span className="truncate">{task.status}</span>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>

            {/* Inline Note / Rejection Reason Pill & Editor */}
            {(() => {
              const inlineNote = getTaskInlineNote(task);
              const isRejected = String(task.status).toUpperCase() === "REJECTED";
              return (
                <div className="mt-2 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {inlineNote && (
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border max-w-full truncate ${
                          isRejected
                            ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60"
                            : "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/70 dark:text-slate-300 dark:border-slate-700"
                        }`}
                        title={inlineNote}
                      >
                        {isRejected ? `Reason: ${inlineNote}` : `Note: ${inlineNote}`}
                      </span>
                    )}
                    {canEditInlineNote && !isEditingInlineNote && (
                      <button
                        type="button"
                        onClick={() => {
                          setInlineNoteDraft(inlineNote);
                          setIsEditingInlineNote(true);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold text-blue-600 dark:text-sky-400 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors cursor-pointer"
                      >
                        Edit Note
                      </button>
                    )}
                  </div>

                  {isEditingInlineNote && (
                    <div className="flex items-center gap-1.5 pt-1">
                      <input
                        type="text"
                        value={inlineNoteDraft}
                        onChange={(e) => setInlineNoteDraft(e.target.value)}
                        placeholder={isRejected ? "Enter rejection reason..." : "Enter status note..."}
                        className="flex-1 min-w-0 px-2.5 py-1 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                        disabled={isSavingInlineNote}
                      />
                      <button
                        type="button"
                        onClick={handleSaveInlineNote}
                        disabled={isSavingInlineNote}
                        className="px-2.5 py-1 text-xs font-bold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        {isSavingInlineNote ? "Saving..." : "Save"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditingInlineNote(false)}
                        disabled={isSavingInlineNote}
                        className="px-2 py-1 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer shrink-0"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Dropdown Menu */}
            {statusDropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setStatusDropdownOpen(false)}
                  aria-hidden="true"
                />
                <div className="absolute left-1/2 -translate-x-1/2 sm:translate-x-0 sm:left-auto sm:right-0 top-full mt-2 w-64 max-w-[calc(100vw-2rem)] bg-white dark:bg-[#0c1427] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl z-50 py-1.5 divide-y divide-slate-100 dark:divide-slate-800 animate-in fade-in zoom-in-95 duration-150">
                  <div className="px-3.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-400 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between">
                    <span>Stepwise Transitions</span>
                    <span className="font-semibold text-blue-500">Current: {task.status}</span>
                  </div>
                  {statusOptions.map((opt) => {
                    const isCurrent = task.status === opt.status;
                    const isAllowed = isCurrent || allowedNextStatuses.includes(opt.status);

                    return (
                      <button
                        key={opt.status}
                        type="button"
                        disabled={!isAllowed}
                        onClick={() => {
                          if (isAllowed) handleStatusChange(opt.status);
                        }}
                        className={`w-full text-left px-3.5 py-2.5 text-xs font-bold flex items-center justify-between transition-colors ${isCurrent
                          ? "bg-blue-50/70 dark:bg-blue-950/40 text-blue-600 dark:text-sky-400 cursor-default"
                          : isAllowed
                            ? "text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80 cursor-pointer"
                            : "text-slate-300 dark:text-slate-600 cursor-not-allowed opacity-50 bg-slate-50/30 dark:bg-slate-900/30"
                          }`}
                        title={
                          isCurrent
                            ? "Current status"
                            : isAllowed
                              ? `Transition to ${opt.status}`
                              : `Stepwise rule: Cannot jump from ${task.status} to ${opt.status}`
                        }
                      >
                        <div className="flex items-center gap-2.5">
                          <span className={`w-2 h-2 rounded-full ${isAllowed ? opt.dotColor : "bg-slate-300 dark:bg-slate-700"}`} />
                          <span>{opt.status}</span>
                        </div>
                        {isCurrent ? (
                          <Check className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" />
                        ) : !isAllowed ? (
                          <span className="text-[9px] font-semibold text-slate-400">Locked</span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Second Row: Category, Service, Assigned Specialist */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mt-6 pt-5 border-t border-slate-100 dark:border-slate-800/80 text-xs">
          <div>
            <span className="text-slate-400 font-medium">Task Category: </span>
            <span className="font-bold text-slate-800 dark:text-slate-200">{task.taskCategory}</span>
          </div>
          <div>
            <span className="text-slate-400 font-medium">Service Name: </span>
            <span className="font-black text-blue-600 dark:text-sky-400">{toTitleCase(task.serviceName)}</span>
          </div>
          <div>
            <span className="text-slate-400 font-medium">Assigned Specialist: </span>
            {task.assignedTo?.name ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-bold text-[10px] bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/60">
                <User className="w-3 h-3 text-indigo-500" />
                <span>{task.assignedTo.name} ({task.assignedTo.role || "Specialist"})</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold text-[10px] bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                Unassigned
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 3. Attachments Row: Partner Attachments (50%) & Staff Work Deliverables (50%) with EXACT EQUAL HEIGHT */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 relative z-10 items-stretch">
        {/* SECTION 1: Partner Attachments (Uploaded by Franchise Partner) - 50% width, exact equal height */}
        <div className="card-luxury p-6 flex flex-col h-[280px]">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 pb-3 shrink-0">
            <div>
              <h3 className="font-black text-slate-900 dark:text-white text-base tracking-tight flex items-center gap-2">
                <Paperclip className="w-4 h-4 text-sky-500" />
                <span>Partner Attachments</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-sky-300 border border-blue-200/60 dark:border-blue-800/60">
                  {((task.attachments || []).filter((a) => !a.source || a.source === "PARTNER")).length} Files
                </span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Documents uploaded by Franchise Partner ({task.partnerName}) during service request creation.
              </p>
            </div>
          </div>

          {/* Partner Attachments Table - flex-1 scrollable */}
          <div className="flex-1 overflow-x-auto overflow-y-auto no-scrollbar pt-2">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 px-2">#</th>
                  <th className="py-2.5 px-2">File Name</th>
                  <th className="py-2.5 px-2">Upload Date</th>
                  <th className="py-2.5 px-2">Uploaded By</th>
                  <th className="py-2.5 px-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                {((task.attachments || []).filter((a) => !a.source || a.source === "PARTNER")).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      No partner documents uploaded yet.
                    </td>
                  </tr>
                ) : (
                  (task.attachments || [])
                    .filter((a) => !a.source || a.source === "PARTNER")
                    .map((att, idx) => (
                      <tr key={att.id ? `${att.id}-${idx}` : `partner-att-${idx}`} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-2.5 px-2 font-bold text-slate-400">{idx + 1}</td>
                        <td className="py-2.5 px-2 font-bold text-blue-600 dark:text-sky-400 hover:underline cursor-pointer">
                          <button
                            type="button"
                            onClick={() =>
                              setActivePreviewDoc({
                                isOpen: true,
                                title: "Partner Attachment",
                                fileName: att.fileName,
                                fileUrl: att.fileUrl,
                                uploadedBy: att.uploadedBy,
                                uploadDate: att.uploadDate,
                                category: "PARTNER ATTACHMENT",
                              })
                            }
                            className="text-left font-bold"
                          >
                            {att.fileName}
                          </button>
                        </td>
                        <td className="py-2.5 px-2 text-slate-500 whitespace-nowrap">
                          {att.uploadDate}
                        </td>
                        <td className="py-2.5 px-2">
                          <span className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-[10px] inline-flex items-center justify-center">
                            {att.uploadedBy}
                          </span>
                        </td>
                        {/* ONLY View & Download Allowed - NO DELETE BUTTON */}
                        <td className="py-2.5 px-2 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setActivePreviewDoc({
                                  isOpen: true,
                                  title: att.fileName || "Partner Attachment",
                                  fileName: att.fileName,
                                  fileUrl: att.fileUrl,
                                  uploadedBy: att.uploadedBy,
                                  uploadDate: att.uploadDate,
                                  category: "PARTNER ATTACHMENT",
                                })
                              }
                              title="View Document"
                              className="w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 hover:bg-sky-500 hover:text-white transition-all flex items-center justify-center cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadFile(att.fileUrl, att.fileName)}
                              title="Download Document"
                              className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-blue-600 hover:text-white transition-all flex items-center justify-center cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* SECTION 2: Staff & Admin Work Deliverables / Attachments - 50% width, exact equal height */}
        {(() => {
          const staffWorkDeliverables = (task.attachments || []).filter((a) => {
            if (a.source !== "STAFF_ADMIN") return false;
            const docType = String((a as any).documentType || a.category || "").trim().toUpperCase();
            const src = String(a.source || "").trim().toUpperCase();
            const role = String(a.uploadedBy || "").trim().toUpperCase();
            return docType !== "CHAT" && src !== "CHAT" && role !== "PARTNER";
          });
          return (
        <div className="card-luxury p-6 flex flex-col h-[280px] border-l-4 border-l-indigo-500">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-3 shrink-0">
            <div className="min-w-0 pr-2">
              <h3 className="font-black text-slate-900 dark:text-white text-base tracking-tight flex items-center gap-2 flex-wrap">
                <FileCheck className="w-4 h-4 text-indigo-500 shrink-0" />
                <span>Staff &amp; Admin Work Deliverables</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60 shrink-0">
                  {staffWorkDeliverables.length} Files
                </span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Output certificates, filing receipts, and completed paperwork uploaded by internal staff &amp; admin.
              </p>
            </div>

            {/* Upload Deliverable Button for Staff / Admin */}
            <button
              type="button"
              onClick={() => {
                setUploadFileName("");
                setSelectedStaffFile(null);
                setUploadModalOpen(true);
              }}
              className="btn-primary-vibrant text-xs py-2 px-3.5 inline-flex items-center justify-center gap-1.5 shadow-md shadow-blue-500/20 cursor-pointer shrink-0 whitespace-nowrap self-start sm:self-center"
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span>Upload Document</span>
            </button>
          </div>

          {/* Staff / Admin Uploads Table - flex-1 scrollable */}
          <div className="flex-1 overflow-x-auto overflow-y-auto no-scrollbar pt-2">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 px-2">#</th>
                  <th className="py-2.5 px-2">File Name</th>
                  <th className="py-2.5 px-2">Document Type</th>
                  <th className="py-2.5 px-2">Uploaded</th>
                  <th className="py-2.5 px-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                {staffWorkDeliverables.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-slate-400">
                      <FileCheck className="w-5 h-5 mx-auto mb-1 text-slate-300 dark:text-slate-700" />
                      <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">No work deliverables uploaded yet.</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">Staff &amp; admin can upload final certificates or filed acknowledgments once work is completed.</p>
                    </td>
                  </tr>
                ) : (
                  staffWorkDeliverables
                    .map((att, idx) => (
                      <tr key={att.id ? `${att.id}-${idx}` : `staff-att-${idx}`} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-2.5 px-2 font-bold text-slate-400">{idx + 1}</td>
                        <td className="py-2.5 px-2 font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer">
                          <button
                            type="button"
                            onClick={() =>
                              setActivePreviewDoc({
                                isOpen: true,
                                title: att.fileName || "Staff Deliverable",
                                fileName: att.fileName,
                                fileUrl: att.fileUrl,
                                uploadedBy: att.uploadedBy,
                                uploadDate: att.uploadDate,
                                category: att.category || "STAFF DELIVERABLE",
                              })
                            }
                            className="text-left font-bold"
                          >
                            {att.fileName}
                          </button>
                        </td>
                        <td className="py-2.5 px-2">
                          <span className="px-2 py-0.5 rounded-md font-bold text-[10px] bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/60">
                            {att.category || "Deliverable"}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-slate-500 whitespace-nowrap text-[11px]">
                          {att.uploadDate} by <strong className="text-slate-700 dark:text-slate-300">{att.uploadedBy}</strong>
                        </td>
                        <td className="py-2.5 px-2 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setActivePreviewDoc({
                                  isOpen: true,
                                  title: att.fileName || "Staff Deliverable",
                                  fileName: att.fileName,
                                  fileUrl: att.fileUrl,
                                  uploadedBy: att.uploadedBy,
                                  uploadDate: att.uploadDate,
                                  category: att.category || "STAFF DELIVERABLE",
                                })
                              }
                              title="View Deliverable"
                              className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500 hover:text-white transition-all flex items-center justify-center cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadFile(att.fileUrl, att.fileName)}
                              title="Download Deliverable"
                              className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-600 hover:text-white transition-all flex items-center justify-center cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </div>
          );
        })()}
      </div>

      {/* 4. Comments (50%) & Status History (50%) Side by Side with EXACT EQUAL HEIGHT */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 relative z-10 items-stretch">
        {/* Comments Section - 50% width, exact equal height */}
        <div className="card-luxury p-6 flex flex-col h-[560px]">
          <h3 className="font-black text-slate-900 dark:text-white text-base tracking-tight flex items-center gap-2 border-b border-slate-100 dark:border-slate-800/80 pb-3 shrink-0">
            <span>Comments</span>
          </h3>

          {/* Comment Input Box with Tagging/Mentions */}
          <form onSubmit={handleAddComment} className="space-y-3 pt-4 shrink-0 relative">
            <div className="relative">
              <textarea
                ref={commentTextareaRef}
                rows={3}
                placeholder={
                  ["STAFF", "SPECIALIST", "EXECUTIVE"].includes(userRole.toUpperCase())
                    ? "Add a comment... Type @ to tag Partner or Admin"
                    : "Add a comment... Type @ to tag Staff Specialist or Partner"
                }
                value={newCommentText}
                onChange={(e) => {
                  const val = e.target.value;
                  setNewCommentText(val);

                  // Detect typing @
                  const cursor = e.target.selectionStart || val.length;
                  const textBeforeCursor = val.slice(0, cursor);
                  const lastAt = textBeforeCursor.lastIndexOf("@");
                  if (lastAt !== -1 && !/\s/.test(textBeforeCursor.slice(lastAt + 1))) {
                    setMentionQuery(textBeforeCursor.slice(lastAt + 1).toLowerCase());
                    setIsMentionMenuOpen(true);
                  } else {
                    setIsMentionMenuOpen(false);
                  }
                }}
                className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-all shadow-xs"
              />

              {/* Tagging / Mention Dropdown Menu */}
              {isMentionMenuOpen && (
                <div className="absolute left-0 bottom-full mb-2 w-72 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95">
                  <div className="px-3.5 py-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Tag Member (Auto-Restricted)
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsMentionMenuOpen(false)}
                      className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
                    {taggableCandidates
                      .filter((c) => !mentionQuery || c.name.toLowerCase().includes(mentionQuery) || c.role.toLowerCase().includes(mentionQuery))
                      .map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => handleSelectMention(c)}
                          className="w-full px-3.5 py-2.5 text-left flex items-center justify-between hover:bg-blue-50/80 dark:hover:bg-blue-950/40 transition-colors cursor-pointer group"
                        >
                          <div>
                            <p className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-sky-400">
                              @{c.name}
                            </p>
                            <p className="text-[10px] text-slate-400">{c.role}</p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${
                              c.type === "ADMIN"
                                ? "bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300"
                                : c.type === "PARTNER"
                                ? "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                                : "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-sky-300"
                            }`}
                          >
                            {c.type}
                          </span>
                        </button>
                      ))}

                    {taggableCandidates.filter(
                      (c) => !mentionQuery || c.name.toLowerCase().includes(mentionQuery) || c.role.toLowerCase().includes(mentionQuery)
                    ).length === 0 && (
                      <div className="py-4 text-center text-xs text-slate-400 font-semibold">
                        No taggable members found
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Selected Comment Attachment Chip */}
            {commentAttachment && (
              <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/60 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Paperclip className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400 shrink-0" />
                  <span className="font-bold text-slate-800 dark:text-slate-200 truncate">{commentAttachment.fileName}</span>
                  {commentAttachment.fileSize && (
                    <span className="text-[10px] text-slate-400 shrink-0">({commentAttachment.fileSize})</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCommentAttachment(null);
                    if (commentFileInputRef.current) commentFileInputRef.current.value = "";
                  }}
                  title="Remove attachment"
                  className="p-0.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 text-slate-400">
                {/* Tag Button (@) */}
                <button
                  type="button"
                  title="Tag member in message"
                  onClick={() => setIsMentionMenuOpen(!isMentionMenuOpen)}
                  className={`p-2 rounded-xl transition-colors cursor-pointer flex items-center gap-1 text-xs font-bold ${
                    isMentionMenuOpen
                      ? "bg-blue-600 text-white shadow-xs"
                      : "text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <AtSign className="w-4 h-4" />
                  <span className="hidden sm:inline">Tag Member</span>
                </button>

                {/* Attach File Button */}
                <input
                  ref={commentFileInputRef}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx"
                  onChange={handleCommentFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  title="Attach File"
                  onClick={() => commentFileInputRef.current?.click()}
                  className="p-2 rounded-xl text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer flex items-center gap-1 text-xs font-bold"
                >
                  <Paperclip className="w-4 h-4" />
                  <span className="hidden sm:inline">Attach File</span>
                </button>
              </div>

              <button
                type="submit"
                disabled={isPostingComment || (!newCommentText.trim() && !commentAttachment)}
                className="btn-primary-vibrant text-xs py-2 px-5 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Post Comment</span>
              </button>
            </div>
          </form>

          {/* Comments Feed Timeline - flex-1 scrollable */}
          <div className="space-y-3 pt-3 flex-1 overflow-y-auto pr-1 no-scrollbar">
            {(task.comments || []).length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center font-medium">No comments yet. Start the conversation!</p>
            ) : (
              task.comments?.map((comment, idx) => (
                <div key={comment.id ? `${comment.id}-${idx}` : `comment-${idx}`} className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-sky-500 to-blue-600 text-white font-black text-xs flex items-center justify-center shadow-xs">
                        {comment.userName.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <span className="font-bold text-xs text-slate-900 dark:text-white">
                          {comment.userName}
                        </span>
                        <span className="ml-2 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {comment.userRole}
                        </span>
                      </div>
                    </div>
                    <span className="text-[10px] text-slate-400 font-bold">
                      {comment.timestamp}
                    </span>
                  </div>

                  <p className="text-xs text-slate-700 dark:text-slate-300 pl-10 font-medium">
                    {comment.text}
                  </p>

                  {/* Attached files inside comment */}
                  {comment.attachments && comment.attachments.length > 0 && (
                    <div className="pl-10 pt-1 space-y-1.5">
                      {comment.attachments.map((att) => (
                        <div
                          key={att.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold max-w-full"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FileCheck className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                            <span className="text-slate-800 dark:text-slate-200 truncate" title={att.fileName}>
                              {att.fileName}
                            </span>
                            {att.fileSize && (
                              <span className="text-[10px] text-slate-400 shrink-0">({att.fileSize})</span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setActivePreviewDoc({
                                  isOpen: true,
                                  title: "Comment Attachment",
                                  fileName: att.fileName,
                                  fileUrl: att.fileUrl,
                                  uploadedBy: comment.userName,
                                  uploadDate: comment.timestamp,
                                  category: "Comment Attachment",
                                })
                              }
                              className="px-2 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 hover:bg-sky-500 hover:text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              <span>View</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadFile(att.fileUrl, att.fileName)}
                              className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-blue-600 hover:text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                              <span>Download</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Status History Audit Trail - 50% width, exact equal height */}
        <div className="card-luxury p-6 flex flex-col h-[560px]">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 pb-3 shrink-0">
            <h3 className="font-black text-slate-900 dark:text-white text-base tracking-tight flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-500" />
              <span>Status History</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/60">
                {(task.statusHistory || []).length} Updates
              </span>
            </h3>
          </div>

          <div className="flex-1 overflow-y-auto pr-2 no-scrollbar relative pl-6 pt-4 space-y-4 before:absolute before:left-2 before:top-4 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800 text-xs">
            {(task.statusHistory || []).map((sh) => (
              <div key={sh.id} className="relative">
                <div className="absolute -left-[23px] top-1 w-2.5 h-2.5 rounded-full bg-blue-500 ring-4 ring-white dark:ring-[#0c1427]" />
                <div className="flex items-center justify-between">
                  <span className="font-black text-blue-600 dark:text-sky-400">
                    {sh.status}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {sh.timestamp}
                  </span>
                </div>
                <p className="text-slate-700 dark:text-slate-300 font-semibold mt-0.5">
                  {sh.title}
                </p>
                {sh.updatedBy && (
                  <p className="text-[10px] text-slate-400 mt-0.5 font-medium">
                    by {sh.updatedBy}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>



      {/* POPUP MODAL: Submit Certificate / Licence (Additional Point 1) */}
      {certModalOpen && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0c1427] rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-lg w-full p-6 space-y-4 animate-in fade-in zoom-in-95">
            <ModalHeaderBanner
              icon={Award}
              badge="STATUTORY FILING"
              title="Submit Verified Certificate"
              description={`Submit certificate / licence to mark task completed and issue download link for ${task.partnerName}.`}
              badgeTag="Official Issue"
              onClose={() => setCertModalOpen(false)}
            />

            <form onSubmit={handleSubmitCertificate} className="space-y-3.5 text-xs">
              <div className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-xl border border-amber-200 dark:border-amber-800/40 text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                Submitting this certificate will mark the task as <strong>Completed</strong> and immediately publish the download link on the <strong>Partner Dashboard</strong> for {task.partnerName}.
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Certificate / Licence Number *
                </label>
                <input
                  type="text"
                  required
                  value={certNumber}
                  onChange={(e) => setCertNumber(e.target.value)}
                  placeholder="e.g. FSSAI-2026-98124 or TM-2026-0158"
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Certificate Name / Title *
                </label>
                <input
                  type="text"
                  required
                  value={certName}
                  onChange={(e) => setCertName(e.target.value)}
                  placeholder="e.g. FSSAI Registration Certificate (Food Safety)"
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Issue Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={certIssueDate}
                    onChange={(e) => setCertIssueDate(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Valid Till / Expiry Date
                  </label>
                  <input
                    type="date"
                    value={certValidTill}
                    onChange={(e) => setCertValidTill(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Certificate Document (PDF / Image)
                </label>
                <input
                  type="text"
                  value={certFileName}
                  onChange={(e) => setCertFileName(e.target.value)}
                  placeholder="e.g. FSSAI_Certificate_Signed.pdf"
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCertModalOpen(false)}
                  className="px-4 py-2 text-slate-500 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-gold-vibrant text-xs py-2 px-5 cursor-pointer shadow-md shadow-amber-500/25"
                >
                  Confirm &amp; Issue Certificate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* POPUP MODAL: Staff & Admin Work Deliverable Upload */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0c1427] rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-lg w-full p-6 space-y-4 animate-in fade-in zoom-in-95">
            <ModalHeaderBanner
              icon={Upload}
              badge="INTERNAL DELIVERABLE"
              title="Upload Work Deliverable"
              description={`Upload output certificates, approval orders, or filed papers for Task ${task.id}.`}
              badgeTag="Staff & Admin"
              onClose={() => {
                setUploadModalOpen(false);
                setSelectedStaffFile(null);
                setUploadFileName("");
              }}
            />

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleUploadFile();
              }}
              className="space-y-4 text-xs"
            >
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Deliverable Category *
                </label>
                <select
                  value={uploadDocCategory}
                  onChange={(e) => setUploadDocCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="Official Output / Certificate">Official Output / Certificate</option>
                  <option value="Department Acknowledgment / Challan">Department Acknowledgment / Challan</option>
                  <option value="Verified Filing Receipt">Verified Filing Receipt</option>
                  <option value="Compliance Report">Compliance Report</option>
                  <option value="Final Approved Dossier">Final Approved Dossier</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Attach Deliverable File (PDF / Image / ZIP) *
                </label>
                <input
                  type="file"
                  ref={staffFileInputRef}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setSelectedStaffFile(f);
                      setUploadFileName(f.name);
                    }
                  }}
                />

                <div
                  onClick={() => staffFileInputRef.current?.click()}
                  className="border-2 border-dashed border-indigo-300 dark:border-indigo-800/80 rounded-2xl p-5 text-center bg-indigo-50/30 dark:bg-indigo-950/20 hover:bg-indigo-50/60 transition-all cursor-pointer space-y-1.5"
                >
                  <div className="w-10 h-10 rounded-full bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-400 mx-auto flex items-center justify-center">
                    <Upload className="w-5 h-5" />
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-200">
                    <span className="font-bold text-indigo-600 dark:text-indigo-400 underline">Click to choose file</span> or drag &amp; drop
                  </p>
                  <p className="text-[10px] text-slate-400">PDF, JPG, PNG, DOCX, ZIP (Max 15 MB)</p>
                  {selectedStaffFile && (
                    <div className="mt-2 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 text-xs font-bold">
                      <FileCheck className="w-4 h-4" />
                      <span>{selectedStaffFile.name} ({(selectedStaffFile.size / 1024).toFixed(0)} KB)</span>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Document Title / Display Name
                </label>
                <input
                  type="text"
                  value={uploadFileName}
                  onChange={(e) => setUploadFileName(e.target.value)}
                  placeholder="e.g. FSSAI_Registration_Certificate_Final.pdf"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setUploadModalOpen(false);
                    setSelectedStaffFile(null);
                    setUploadFileName("");
                  }}
                  className="px-4 py-2 text-slate-500 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploadingDeliverable || (!selectedStaffFile && !uploadFileName.trim())}
                  className="btn-primary-vibrant text-xs py-2 px-5 cursor-pointer shadow-md shadow-blue-500/25 disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isUploadingDeliverable ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Uploading...</span>
                    </>
                  ) : (
                    <span>Upload &amp; Save</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* POPUP MODAL: Certificate Preview */}
      {previewCertModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-[#0c1427] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <ModalHeaderBanner
              icon={ShieldCheck}
              badge="GOVERNMENT REGISTRY"
              title="Verified Government Licence"
              description="Official compliance credential issued and verified by registrar."
              badgeTag="Certified"
              onClose={() => setPreviewCertModal(null)}
            />

            {/* Certificate Visual Card */}
            <div className="p-5 bg-gradient-to-b from-amber-50/50 to-white dark:from-slate-900 dark:to-slate-800/80 rounded-2xl border border-amber-300 dark:border-amber-700/60 text-center space-y-3 relative overflow-hidden">
              <div className="w-12 h-12 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 mx-auto flex items-center justify-center border border-amber-400/30">
                <Award className="w-6 h-6" />
              </div>

              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-amber-700 dark:text-amber-400">
                  Government of India Compliance Registry
                </p>
                <h4 className="text-base font-black text-slate-900 dark:text-white mt-1">
                  {previewCertModal.certificateName}
                </h4>
                <p className="font-mono text-xs font-bold text-blue-600 dark:text-sky-400 mt-0.5">
                  Registration No: {previewCertModal.certificateNumber}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-left p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px]">
                <div>
                  <span className="text-slate-400 font-bold block text-[10px]">Client / Entity</span>
                  <span className="font-bold text-slate-900 dark:text-white">{toTitleCase(task.clientName)}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold block text-[10px]">Business Name</span>
                  <span className="font-bold text-slate-900 dark:text-white">{toTitleCase(task.nameOfBusiness)}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold block text-[10px]">Issue Date</span>
                  <span className="font-bold text-slate-900 dark:text-white">{previewCertModal.issuedDate}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold block text-[10px]">Valid Till</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">{previewCertModal.validTill || "Lifetime"}</span>
                </div>
              </div>

              <div className="flex items-center justify-center gap-2 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 pt-1">
                <CheckCircle2 className="w-4 h-4" />
                <span>Digitally Verified &amp; Signed by Registrar</span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPreviewCertModal(null)}
                className="btn-glass-modern text-xs py-2 px-4 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadFile(
                    previewCertModal.fileUrl,
                    `${previewCertModal.certificateNumber}.pdf`,
                    `FINSOCAP OFFICIAL CERTIFICATE\nCertificate No: ${previewCertModal.certificateNumber}\nType: ${previewCertModal.certificateName}\nIssued Date: ${previewCertModal.issuedDate}\nValid Till: ${previewCertModal.validTill || "Lifetime"}\nSubmitted By: ${previewCertModal.submittedBy}`
                  );
                  setPreviewCertModal(null);
                }}
                className="btn-gold-vibrant text-xs py-2 px-4 cursor-pointer inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POPUP MODAL: Mark Task as Completed (Screenshot 1 Exact Match) */}
      {isCompleteModalOpen && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0c1427] rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden p-5 sm:p-6 gap-4 animate-in fade-in zoom-in-95">
            <div className="shrink-0">
              <ModalHeaderBanner
                icon={CheckCircle2}
                badge="FINAL CLEARANCE"
                title="Mark Task as Completed"
                description="Verify statutory approval details and publish certificate link to the partner."
                badgeTag="Certification"
                onClose={() => setIsCompleteModalOpen(false)}
              />
            </div>

            <form onSubmit={handleMarkTaskCompletedSubmit} autoComplete="off" className="flex-1 overflow-y-auto pr-1 space-y-4 text-xs">
              {/* Fake inputs to trap browser autofill of username/email & password */}
              <input type="text" name="fakeusernameremembered" className="hidden" tabIndex={-1} aria-hidden="true" autoComplete="off" />
              <input type="password" name="fakepasswordremembered" className="hidden" tabIndex={-1} aria-hidden="true" autoComplete="new-password" />

              {/* Section 1: Basic Details */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 text-blue-700 dark:text-sky-300 font-bold text-xs">
                  <User className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                  <span>Basic Details</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Task ID
                    </label>
                    <input
                      type="text"
                      disabled
                      value={task.numericId ? String(task.numericId) : task.id}
                      className="w-full px-3 py-2 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold text-slate-500 dark:text-slate-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Partner ID
                    </label>
                    <select
                      value={completePartnerId}
                      onChange={(e) => {
                        const pid = e.target.value;
                        setCompletePartnerId(pid);
                        const found = partners.find((p) => p.partnerId === pid);
                        if (found) {
                          setCompletePartnerName(found.name);
                          setCompletePartnerNumber(found.phone);
                        }
                      }}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold text-slate-900 dark:text-white"
                    >
                      {completePartnerId && !partners.some((p) => p.partnerId === completePartnerId) && (
                        <option value={completePartnerId}>{completePartnerId}</option>
                      )}
                      {partners.map((p) => (
                        <option key={p.partnerId} value={p.partnerId}>
                          {p.partnerId}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Partner Name
                    </label>
                    <input
                      type="text"
                      value={completePartnerName}
                      onChange={(e) => setCompletePartnerName(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Partner Number
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={completePartnerNumber}
                        onChange={(e) => setCompletePartnerNumber(e.target.value)}
                        className="w-full pl-3 pr-8 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-semibold text-slate-900 dark:text-white"
                      />
                      <a
                        href={`tel:${completePartnerNumber}`}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-blue-600 dark:text-sky-400 hover:text-blue-700"
                        title="Call Partner"
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Client Name
                    </label>
                    <input
                      type="text"
                      value={completeClientName}
                      onChange={(e) => setCompleteClientName(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Client Number
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={completeClientNumber}
                        onChange={(e) => setCompleteClientNumber(e.target.value)}
                        className="w-full pl-3 pr-8 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-semibold text-slate-900 dark:text-white"
                      />
                      <a
                        href={`tel:${completeClientNumber}`}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-blue-600 dark:text-sky-400 hover:text-blue-700"
                        title="Call Client"
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 2: Licence Type */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-bold text-xs">
                  <FileText className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                  <span>Licence Type</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Permanent Licence Card */}
                  <div
                    onClick={() => setLicenceType("Permanent Licence")}
                    className={`p-3 rounded-2xl border cursor-pointer transition-all flex items-start gap-3 ${licenceType === "Permanent Licence"
                      ? "bg-blue-50/70 dark:bg-blue-950/40 border-blue-500 ring-2 ring-blue-500/20"
                      : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                      }`}
                  >
                    <input
                      type="radio"
                      name="licenceType"
                      checked={licenceType === "Permanent Licence"}
                      onChange={() => setLicenceType("Permanent Licence")}
                      className="mt-0.5 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white text-xs">
                        Permanent Licence
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Initial/First time licence
                      </p>
                    </div>
                  </div>

                  {/* Renewal Licence Card */}
                  <div
                    onClick={() => setLicenceType("Renewal Licence")}
                    className={`p-3 rounded-2xl border cursor-pointer transition-all flex items-start gap-3 ${licenceType === "Renewal Licence"
                      ? "bg-blue-50/70 dark:bg-blue-950/40 border-blue-500 ring-2 ring-blue-500/20"
                      : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                      }`}
                  >
                    <input
                      type="radio"
                      name="licenceType"
                      checked={licenceType === "Renewal Licence"}
                      onChange={() => setLicenceType("Renewal Licence")}
                      className="mt-0.5 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white text-xs">
                        Renewal Licence
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Existing licence renewal
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 3: Licence Details */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-bold text-xs">
                  <FileText className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                  <span>Licence Details</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Task Category
                    </label>
                    <select
                      value={completeCategory}
                      onChange={(e) => {
                        const cat = e.target.value;
                        setCompleteCategory(cat);
                        const match = services.find((s) => s.category?.toLowerCase() === cat.toLowerCase());
                        if (match) setCompleteServiceName(match.name);
                      }}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold cursor-pointer"
                    >
                      {completeCategory && !services.some((s) => s.category?.toLowerCase() === completeCategory.toLowerCase()) && (
                        <option value={completeCategory}>{completeCategory}</option>
                      )}
                      {Array.from(new Set(services.map((s) => s.category).filter(Boolean))).map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Service Name * (Catalog Only)
                    </label>
                    <select
                      value={completeServiceName}
                      onChange={(e) => {
                        const name = e.target.value;
                        setCompleteServiceName(name);
                        const match = services.find((s) => s.name?.toLowerCase() === name.toLowerCase());
                        if (match && match.category) setCompleteCategory(match.category);
                      }}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-900 dark:text-white cursor-pointer"
                    >
                      {completeServiceName && !services.some((s) => s.name?.toLowerCase() === completeServiceName.toLowerCase()) && (
                        <option value={completeServiceName}>{completeServiceName}</option>
                      )}
                      {services.map((s) => (
                        <option key={s.id} value={s.name}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Licence Number *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 2156"
                      value={completeLicenceNumber}
                      onChange={(e) => setCompleteLicenceNumber(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Issue Date
                    </label>
                    <input
                      type="date"
                      value={completeIssueDate}
                      onChange={(e) => setCompleteIssueDate(e.target.value)}
                      className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold"
                    />
                  </div>

                  {licenceType !== "Permanent Licence" && (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        Expiry Date
                      </label>
                      <input
                        type="date"
                        value={completeExpiryDate}
                        onChange={(e) => setCompleteExpiryDate(e.target.value)}
                        className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      User ID
                    </label>
                    <input
                      type="text"
                      name="compliance_portal_user_id"
                      id="compliance_portal_user_id"
                      autoComplete="off"
                      placeholder="e.g. UPFSSAI123"
                      value={completeUserId}
                      onChange={(e) => setCompleteUserId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-mono text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        type={showCompletePassword ? "text" : "password"}
                        name="compliance_portal_pass_key"
                        id="compliance_portal_pass_key"
                        autoComplete="new-password"
                        placeholder="Password"
                        value={completePassword}
                        onChange={(e) => setCompletePassword(e.target.value)}
                        className="w-full pl-3 pr-8 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-mono text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCompletePassword(!showCompletePassword)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showCompletePassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 4: Attachments */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-bold text-xs">
                  <Paperclip className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                  <span>Attachments</span>
                </div>

                <input
                  type="file"
                  ref={completeFileInputRef}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setCompleteAttachmentFile(f);
                      setCompleteAttachments([f.name]);
                      showToast(`Selected attachment: ${f.name}`);
                    }
                  }}
                />

                <div
                  onClick={() => completeFileInputRef.current?.click()}
                  className="border-2 border-dashed border-blue-200 dark:border-blue-900/60 rounded-2xl p-5 text-center bg-blue-50/30 dark:bg-blue-950/20 hover:bg-blue-50/60 transition-all cursor-pointer space-y-1"
                >
                  <div className="w-9 h-9 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-sky-400 mx-auto flex items-center justify-center">
                    <Paperclip className="w-4 h-4" />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-bold text-blue-600 dark:text-sky-400 underline">Choose files</span> or drag &amp; drop
                  </p>
                  <p className="text-[10px] text-slate-400">PDF, JPG, PNG (Max 10 MB)</p>
                  {completeAttachments.length > 0 && (
                    <div className="mt-2 inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 text-xs font-bold">
                      <FileCheck className="w-3.5 h-3.5" />
                      <span>{completeAttachments[0]}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Footer Actions */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={isCompletingTask}
                  onClick={() => setIsCompleteModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold cursor-pointer transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCompletingTask}
                  className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-md shadow-blue-500/25 cursor-pointer transition-all active:scale-95 disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  {isCompletingTask ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Completing...</span>
                    </>
                  ) : (
                    <span>Complete</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Edit / Modify Task Modal */}
      {isEditTaskModalOpen && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in">
          <div className="bg-white dark:bg-[#0c1427] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-7 w-full max-w-2xl max-h-[90vh] shadow-2xl relative flex flex-col space-y-4 my-auto animate-in fade-in zoom-in-95">
            <div className="shrink-0">
              <ModalHeaderBanner
                icon={Edit3}
                badge="CASE MODIFICATION"
                title={`Edit Task Details (${task.id})`}
                description="Modify client details, category, status, assignment and operational schedules."
                badgeTag="Task Sync"
                onClose={() => setIsEditTaskModalOpen(false)}
              />
            </div>

            <form onSubmit={handleSaveEditTask} className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <NameInput
                  label="Client Name"
                  required
                  value={editClientName}
                  onChange={setEditClientName}
                />

                <PhoneInput
                  label="Client Contact Mobile"
                  required
                  value={editClientContact}
                  onChange={setEditClientContact}
                  placeholder="+91 99530 65623"
                />
              </div>

              <div className="grid grid-cols-1 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    Name of Business
                  </label>
                  <input
                    type="text"
                    value={editBusinessName}
                    onChange={(e) => setEditBusinessName(e.target.value)}
                    onBlur={() => setEditBusinessName(formatName(editBusinessName))}
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <SearchableSelect
                    label="Task Category"
                    value={editCategory}
                    onChange={(val) => setEditCategory(val)}
                    placeholder="Select category..."
                    searchPlaceholder="Search category..."
                    options={[
                      { value: "Food & Beverage", label: "Food & Beverage" },
                      { value: "Compliance", label: "Compliance" },
                      { value: "Taxation", label: "Taxation" },
                      { value: "Registration", label: "Registration" },
                      { value: "Licence", label: "Licence" },
                    ]}
                  />
                </div>

                <div>
                  <SearchableSelect
                    label="Service Name (Catalog Only)"
                    required
                    value={editService}
                    onChange={(val) => {
                      setEditService(val);
                      const match = services.find((s) => s.name === val);
                      if (match) setEditCategory(match.category);
                    }}
                    options={services.map((s) => ({
                      value: s.name,
                      label: s.name,
                      subtitle: s.category,
                    }))}
                    placeholder="Select service..."
                    searchPlaceholder="Search service..."
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <SearchableSelect
                    label="Task Status (Stepwise Allowed)"
                    value={editStatus}
                    onChange={(val) => setEditStatus(val as TaskStatus)}
                    placeholder="Select status..."
                    searchPlaceholder="Search status..."
                    options={[
                      { value: task.status, label: `${task.status} (Current)` },
                      ...allowedNextStatuses
                        .filter((s) => s !== task.status)
                        .map((s) => ({
                          value: s,
                          label: s,
                        })),
                    ]}
                  />
                </div>

                <div>
                  <SearchableSelect
                    label="Assigned Staff Member"
                    value={editAssignedTo}
                    onChange={(val) => setEditAssignedTo(val)}
                    placeholder="Select staff member..."
                    searchPlaceholder="Search staff member..."
                    options={[
                      { value: "", label: "Unassigned" },
                      ...(specialistsList.length > 0
                        ? specialistsList.map((spec) => ({
                            value: spec.fullName,
                            label: spec.fullName,
                            subtitle: spec.designation,
                          }))
                        : task?.assignedTo?.name
                        ? [
                            {
                              value: task.assignedTo.name,
                              label: task.assignedTo.name,
                              subtitle: task.assignedTo.role || "Specialist",
                            },
                          ]
                        : []),
                    ]}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <SearchableSelect
                    label="Partner ID"
                    value={editPartnerId}
                    onChange={(pid) => {
                      setEditPartnerId(pid);
                      const found = partners.find((p) => p.partnerId === pid);
                      if (found) {
                        setEditPartnerName(found.name);
                        setEditPartnerContact(found.phone);
                      }
                    }}
                    placeholder="Select partner..."
                    searchPlaceholder="Search partner ID or name..."
                    options={[
                      ...(editPartnerId && !partners.some((p) => p.partnerId === editPartnerId)
                        ? [{ value: editPartnerId, label: `${editPartnerId} • ${editPartnerName || "Partner"}` }]
                        : []),
                      ...partners.map((p) => ({
                        value: p.partnerId,
                        label: `${p.partnerId} • ${p.name}`,
                      })),
                    ]}
                  />
                </div>

                <NameInput
                  label="Partner Name"
                  value={editPartnerName}
                  onChange={setEditPartnerName}
                  isBusinessName={true}
                />

                <PhoneInput
                  label="Partner Contact Number"
                  value={editPartnerContact}
                  onChange={setEditPartnerContact}
                  placeholder="+91 99530 65623"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsEditTaskModalOpen(false);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 cursor-pointer transition-all active:scale-95 inline-flex items-center justify-center"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary-vibrant text-xs py-2 px-5 shadow-sm cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Save Task Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Universal Document Preview Modal */}
      {activePreviewDoc && (
        <UniversalFilePreviewModal
          isOpen={activePreviewDoc.isOpen}
          onClose={() => setActivePreviewDoc(null)}
          title={activePreviewDoc.title}
          fileName={activePreviewDoc.fileName}
          fileUrl={activePreviewDoc.fileUrl}
          uploadedBy={activePreviewDoc.uploadedBy}
          uploadDate={activePreviewDoc.uploadDate}
          category={activePreviewDoc.category}
        />
      )}

      {/* Confirmation Modal to Prevent Accidental Status Changes */}
      {confirmStatusModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-[#0c1427] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 w-full max-w-md shadow-2xl relative animate-in zoom-in-95 duration-150 space-y-4">
            <ModalHeaderBanner
              icon={AlertTriangle}
              badge="CONFIRM WORKFLOW STEP"
              title="Change Task Status?"
              description="Confirm this status transition to prevent accidental updates."
              badgeTag="Workflow Protection"
              onClose={() => !isUpdatingStatus && setConfirmStatusModal(null)}
            />

            <div className="p-3.5 bg-blue-50/80 dark:bg-blue-950/40 rounded-2xl border border-blue-200/60 dark:border-blue-900/40 text-xs space-y-2">
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400 font-semibold">
                <span>Current Status:</span>
                <span className="font-bold text-slate-900 dark:text-white px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  {task.status}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400 font-semibold">
                <span>New Status:</span>
                <span className="font-bold text-blue-600 dark:text-sky-400 px-2 py-0.5 rounded-md bg-blue-100/70 dark:bg-blue-900/50 border border-blue-300 dark:border-blue-700">
                  {confirmStatusModal.targetStatus}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                Transition Note / Remark (Optional)
              </label>
              <textarea
                value={confirmStatusModal.note}
                onChange={(e) =>
                  setConfirmStatusModal({
                    ...confirmStatusModal,
                    note: e.target.value,
                  })
                }
                rows={2}
                placeholder="Reason or notes for this status change..."
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={isUpdatingStatus}
                onClick={() => setConfirmStatusModal(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isUpdatingStatus}
                onClick={executeConfirmedStatusChange}
                className="btn-primary-vibrant text-xs py-2 px-5 cursor-pointer inline-flex items-center gap-1.5 shadow-md shadow-blue-500/25 disabled:opacity-50"
              >
                {isUpdatingStatus ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Updating...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Confirm Change</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PROFESSIONAL POPUP: TASK ASSIGNMENT REQUIRED BEFORE STATUS UPDATE          */}
      {/* ========================================================================= */}
      {unassignedWarningModal && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-[#0c1427] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-7 w-full max-w-md shadow-2xl relative animate-in zoom-in-95 duration-200 text-center space-y-4">
            
            {/* Top Close Button */}
            <button
              type="button"
              onClick={() => setUnassignedWarningModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Shield Warning Icon Badge */}
            <div className="w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto shadow-sm">
              <ShieldAlert className="w-7 h-7" />
            </div>

            {/* Title & Subtitle */}
            <div className="space-y-1.5">
              <h3 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                Staff Assignment Required
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-sm mx-auto">
                This task is currently <span className="font-bold text-amber-600 dark:text-amber-400">Unassigned</span>. Workflow policy requires assigning an internal specialist staff member before transitioning or completing its execution status.
              </p>
            </div>

            {/* Info Box with Guidelines */}
            <div className="p-3.5 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200/80 dark:border-slate-800 text-left text-xs space-y-2 text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                <span>Next Step to Proceed:</span>
              </div>
              <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400 pl-3.5">
                Go back and assign a qualified team specialist first. Bina specialist assign kiye task complete ya progress nahi kiya ja sakta.
              </p>
            </div>

            {/* Action Buttons: Only Go Back & Assign First */}
            <div className="flex items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setUnassignedWarningModal(false);
                  openEditTaskModal();
                }}
                className="btn-primary-vibrant text-xs py-2.5 px-6 rounded-xl font-bold cursor-pointer inline-flex items-center gap-2 shadow-lg shadow-blue-500/25 active:scale-95"
              >
                <span>Go Back &amp; Assign First</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}
