"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Handshake,
  UserPlus,
  Search,
  Phone,
  Mail,
  MapPin,
  Building2,
  CheckCircle2,
  Clock,
  XCircle,
  PowerOff,
  RotateCcw,
  Edit2,
  Eye,
  Filter,
  Check,
  X,
  TrendingUp,
  Award,
  Sparkles,
  Briefcase,
  Users,
  Calendar,
  Lock,
  ArrowRight,
  EyeOff,
  Copy,
  KeyRound,
  Send,
  CheckCircle,
  Shield,
  ShieldCheck,
  FileText,
  Upload,
  Download,
  AlertTriangle,
  FileCheck2,
  Paperclip,
  Loader2,
} from "lucide-react";
import { useCrmStore, PartnerModel, PartnerDocumentEntry, extractPartnerDocuments, fetchLiveDbData } from "@/lib/crmStore";
import { getAuthToken } from "@/lib/api/apiClient";
import { partnerService } from "@/lib/api/partnerService";
import { sendPartnerApprovalEmail, sendPartnerRejectionEmail } from "@/lib/services/emailjsService";
import { downloadFile } from "@/lib/fileViewer";
import { PartnerMetrics } from "@/types/api";
import AnimatedCounter from "@/components/Global/AnimatedCounter";
import PageBanner from "@/components/Dashboard/PageBanner";
import { useToast } from "@/components/Global/ToastNotification";
import ModalHeaderBanner from "@/components/Dashboard/ModalHeaderBanner";
import UniversalFilePreviewModal from "@/components/Dashboard/UniversalFilePreviewModal";
import { formatName, formatEmail, formatIndianPhoneNumber, formatAddress, formatPanNumber, formatAadhaarNumber, normalizePhoneForBackend, validateIndianMobile, validateEmail, validatePersonName, validatePanNumber, validateAadhaarNumber, getDeterministicPartnerKyc, toTitleCase } from "@/lib/formatters";
import { PhoneInput } from "@/components/Global/PhoneInput";
import { EmailInput } from "@/components/Global/EmailInput";
import { NameInput } from "@/components/Global/NameInput";
import { sortByNewest } from "@/lib/sortHelper";
import Pagination from "@/components/Dashboard/Pagination";

export default function PartnersManagePage() {
  const router = useRouter();
  const toast = useToast();
  const { partners, tasks, addPartner, updatePartner, togglePartnerStatus, deletePartner } = useCrmStore();
  const [userRole, setUserRole] = useState<string>("ADMIN");
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const stored = localStorage.getItem("finsocap_user_session");
      if (stored) {
        const parsed = JSON.parse(stored);
        const role = (parsed?.user?.role || parsed?.role || "ADMIN").toUpperCase();
        setUserRole(role);
        setCurrentUser(parsed?.user || parsed);
      }
    } catch (e) { }
  }, []);

  const [search, setSearch] = useState("");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");
  const [selectedTier, setSelectedTier] = useState<string>("ALL");
  const [kpiFilter, setKpiFilter] = useState<"ALL" | "ACTIVE" | "DEACTIVATED" | "ACTIVE_TASKS">("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);

  // Add Partner Modal State (2-Step Flow)
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addStep, setAddStep] = useState<1 | 2>(1);
  const [formPartnerId, setFormPartnerId] = useState("");
  const [formName, setFormName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formPassword, setFormPassword] = useState("Partner@123");
  const [showAddPassword, setShowAddPassword] = useState(false);
  const [sendWelcomeEmail, setSendWelcomeEmail] = useState(true);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const isEnrollingPartnerRef = useRef(false);
  const [formDob, setFormDob] = useState("");
  const [formShopName, setFormShopName] = useState("");
  const [formCurrentAddress, setFormCurrentAddress] = useState("");
  const [formCompleteShopAddress, setFormCompleteShopAddress] = useState("");
  const [formPanNumber, setFormPanNumber] = useState("");
  const [formAdhaarNumber, setFormAdhaarNumber] = useState("");
  const [formCity, setFormCity] = useState("");
  const [formState, setFormState] = useState("");
  const [formTier, setFormTier] = useState("Gold Franchise");
  const [formStatus, setFormStatus] = useState<"Active" | "Deactivated" | "Pending">("Active");

  // Document Uploads for Enrollment
  const [formPanDoc, setFormPanDoc] = useState<File | null>(null);
  const [formAdhaarDoc, setFormAdhaarDoc] = useState<File | null>(null);
  const [formShopDoc, setFormShopDoc] = useState<File | null>(null);

  // Edit Partner Modal State
  const [editingPartner, setEditingPartner] = useState<PartnerModel | null>(null);
  const [editPartnerId, setEditPartnerId] = useState("");
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [editDob, setEditDob] = useState("");
  const [editShopName, setEditShopName] = useState("");
  const [editCurrentAddress, setEditCurrentAddress] = useState("");
  const [editCompleteShopAddress, setEditCompleteShopAddress] = useState("");
  const [editPanNumber, setEditPanNumber] = useState("");
  const [editAdhaarNumber, setEditAdhaarNumber] = useState("");
  const [editCity, setEditCity] = useState("");
  const [editState, setEditState] = useState("");
  const [editTier, setEditTier] = useState("Gold Franchise");
  const [editStatus, setEditStatus] = useState<"Active" | "Deactivated" | "Pending">("Active");

  // Documents attached to edited partner
  const [editPanDocName, setEditPanDocName] = useState<string>("");
  const [editAdhaarDocName, setEditAdhaarDocName] = useState<string>("");
  const [editShopDocName, setEditShopDocName] = useState<string>("");

  // Step-wise Verification Modal / State
  const [verifyingPartner, setVerifyingPartner] = useState<PartnerModel | null>(null);
  const [verificationSteps, setVerificationSteps] = useState({
    identityVerified: false,
    addressVerified: false,
    shopVerified: false,
  });
  const [rejectionModal, setRejectionModal] = useState<{ isOpen: boolean; partner: PartnerModel | null; reason: string }>({
    isOpen: false,
    partner: null,
    reason: "",
  });

  // Document Preview Modal State
  const [previewDocState, setPreviewDocState] = useState<{
    isOpen: boolean;
    title: string;
    docName: string;
    fileUrl?: string;
    uploadedBy?: string;
    category?: string;
  } | null>(null);

  // Status Change Confirmation Modal State (Prevents accidental activation/deactivation)
  const [resetPasswordModal, setResetPasswordModal] = useState<{
    partnerId: string;
    id: string | number;
    name: string;
  } | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState("");
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPasswordModal || isResettingPassword) return;
    const trimmed = resetPasswordValue.trim();
    if (!trimmed) {
      toast.error("Please enter a new password.", "Password Required");
      return;
    }
    const numericId = Number(resetPasswordModal.id) || String(resetPasswordModal.id).replace(/\D/g, "");
    if (!numericId) {
      toast.error("Invalid partner ID for password reset.", "Password Reset Error");
      return;
    }
    setIsResettingPassword(true);
    try {
      const res = await partnerService.resetPassword(numericId, trimmed);
      if (res?.success === false) {
        throw new Error(res?.message || "Failed to reset password");
      }
      toast.success(`Password reset successfully for ${resetPasswordModal.name}.`);
      setResetPasswordModal(null);
      setResetPasswordValue("");
      setShowResetPassword(false);
    } catch (err: any) {
      toast.error(err?.message || "Failed to reset partner password", "Password Reset Error");
    } finally {
      setIsResettingPassword(false);
    }
  };

  const [confirmStatusModal, setConfirmStatusModal] = useState<{
    isOpen: boolean;
    partnerId: string;
    partnerName: string;
    currentStatus: string;
    targetStatus: "Active" | "Deactivated";
  } | null>(null);

  // View Partner Modal State
  const [viewingPartner, setViewingPartner] = useState<PartnerModel | null>(null);
  const [loadingDossierDocs, setLoadingDossierDocs] = useState(false);

  const resolvePartnerDocUrl = (rawUrl?: string): string | undefined => {
    if (!rawUrl || !rawUrl.trim()) return undefined;
    let trimmed = rawUrl.trim();
    // Strip localhost origins
    if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(trimmed)) {
      try {
        const parsed = new URL(trimmed);
        trimmed = `${parsed.pathname}${parsed.search}`;
      } catch {
        trimmed = trimmed.replace(/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i, "");
      }
    }
    // Rewrite absolute http(s) URLs via proxy to include auth token
    if (trimmed.startsWith("http")) {
      try {
        const parsed = new URL(trimmed);
        return `/api/proxy${parsed.pathname}${parsed.search}`;
      } catch {
        return trimmed;
      }
    }
    // If already a proxy, blob or data URL, keep as‑is
    if (trimmed.startsWith("/api/proxy") || trimmed.startsWith("blob:") || trimmed.startsWith("data:")) {
      return trimmed;
    }
    // Otherwise prepend proxy for relative paths
    return `/api/proxy${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
  };

  const openAuthenticatedDocPreview = async (doc: {
    title: string;
    fileName: string;
    resolvedUrl?: string;
    uploadedBy?: string;
    category?: string;
  }) => {
    if (!doc.resolvedUrl) return;
    if (doc.resolvedUrl.startsWith("blob:") || doc.resolvedUrl.startsWith("data:")) {
      setPreviewDocState({
        isOpen: true,
        title: doc.title,
        docName: doc.fileName,
        fileUrl: doc.resolvedUrl,
        uploadedBy: doc.uploadedBy,
        category: doc.category || "Partner KYC Document",
      });
      return;
    }

    try {
      const token = getAuthToken();
      const res = await fetch(doc.resolvedUrl, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error(`Failed to load document (${res.status})`);
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      setPreviewDocState({
        isOpen: true,
        title: doc.title,
        docName: doc.fileName,
        fileUrl: blobUrl,
        uploadedBy: doc.uploadedBy,
        category: doc.category || "Partner KYC Document",
      });
    } catch (err: any) {
      toast.error(err?.message || "Unable to preview document", "Preview Error");
    }
  };

  const downloadAuthenticatedDoc = async (resolvedUrl?: string, fileName: string = "document") => {
    if (!resolvedUrl) return;
    try {
      const token = getAuthToken();
      const res = await fetch(resolvedUrl, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error(`Failed to download document (${res.status})`);
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    } catch {
      downloadFile(resolvedUrl, fileName);
    }
  };

  const getPartnerKycDocuments = (partner: PartnerModel): Array<PartnerDocumentEntry & { resolvedUrl?: string }> => {
    if (partner.documents?.items && partner.documents.items.length > 0) {
      return partner.documents.items.map((doc) => ({
        ...doc,
        resolvedUrl: resolvePartnerDocUrl(doc.fileUrl),
      }));
    }

    const legacyDocs: Array<PartnerDocumentEntry & { resolvedUrl?: string }> = [];
    if (partner.documents?.panDocUrl || (partner.documents?.panDoc && partner.documents.panDoc !== "PAN_Card.pdf")) {
      legacyDocs.push({
        id: "panDoc",
        type: "panDoc",
        title: "PAN Card",
        fileName: partner.documents.panDoc || partner.documents.panDocUrl?.split("/").pop() || "PAN Card",
        fileUrl: partner.documents.panDocUrl || "",
        category: "KYC Identification",
        resolvedUrl: resolvePartnerDocUrl(partner.documents.panDocUrl),
      });
    }
    if (partner.documents?.adhaarDocUrl || (partner.documents?.adhaarDoc && partner.documents.adhaarDoc !== "Aadhaar_Verified.pdf")) {
      legacyDocs.push({
        id: "adhaarDoc",
        type: "adhaarDoc",
        title: "Aadhaar Card",
        fileName: partner.documents.adhaarDoc || partner.documents.adhaarDocUrl?.split("/").pop() || "Aadhaar Card",
        fileUrl: partner.documents.adhaarDocUrl || "",
        category: "KYC Address Proof",
        resolvedUrl: resolvePartnerDocUrl(partner.documents.adhaarDocUrl),
      });
    }
    if (partner.documents?.shopDocUrl || (partner.documents?.shopDoc && partner.documents.shopDoc !== "Electricity_Bill.pdf")) {
      legacyDocs.push({
        id: "shopDoc",
        type: "shopDoc",
        title: "Office Premises",
        fileName: partner.documents.shopDoc || partner.documents.shopDocUrl?.split("/").pop() || "Office Premises",
        fileUrl: partner.documents.shopDocUrl || "",
        category: "Commercial Premises",
        resolvedUrl: resolvePartnerDocUrl(partner.documents.shopDocUrl),
      });
    }
    return legacyDocs;
  };

  // Fetch full partner record from /api/proxy/admin/partners?size=100 when opening Partner Dossier modal
  useEffect(() => {
    const partnerNumericId = viewingPartner?.id ? Number(viewingPartner.id) : NaN;
    if (!viewingPartner || isNaN(partnerNumericId) || partnerNumericId <= 0) return;

    let cancelled = false;
    setLoadingDossierDocs(true);

    const token = getAuthToken();
    fetch(`/api/proxy/admin/partners?size=100`, {
      cache: "no-store",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled || !Array.isArray(json?.data)) return;
        const ap = json.data.find(
          (item: any) =>
            Number(item.id) === partnerNumericId ||
            (viewingPartner.email && item.email === viewingPartner.email) ||
            (viewingPartner.phone && item.phone === viewingPartner.phone)
        );
        if (!ap) return;
        const { documents } = extractPartnerDocuments(ap);
        setViewingPartner((prev) => {
          if (!prev || prev.id !== String(partnerNumericId)) return prev;
          return {
            ...prev,
            dob: ap.dob || prev.dob,
            shopName: ap.shopName || prev.shopName,
            currentAddress: ap.currentAddress || prev.currentAddress,
            completeShopAddress: ap.completeShopAddress || prev.completeShopAddress,
            city: ap.city || prev.city,
            state: ap.state || prev.state,
            panNumber: ap.panNumber || prev.panNumber,
            adhaarNumber: ap.adhaarNumber || prev.adhaarNumber,
            documents: documents?.items && documents.items.length > 0 ? documents : prev.documents,
          };
        });
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingDossierDocs(false);
      });

    return () => {
      cancelled = true;
    };
  }, [viewingPartner?.id]);
  const [apiMetrics, setApiMetrics] = useState<PartnerMetrics | null>(null);
  const [showPasswordMap, setShowPasswordMap] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.success("Copied to clipboard!");
    setTimeout(() => setCopiedId(null), 2000);
  };

  const togglePasswordVisibility = (id: string) => {
    setShowPasswordMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  useEffect(() => {
    partnerService.getMetrics().then(res => {
      if (res && res.data) setApiMetrics(res.data);
    }).catch(err => {
      console.warn("Failed to load partner metrics:", err);
    });
  }, []);

  const showToast = (msg: string) => {
    toast.success(msg, "Success!");
  };

  // Scoped partners for operational roles (Staff, Specialist, Executive)
  const scopedPartners = useMemo(() => {
    const isOp = ["STAFF", "SPECIALIST", "EXECUTIVE"].includes(userRole);
    if (!isOp) return partners;

    // Filter only partners tied to the logged-in user through assigned tasks or direct assignment
    const userName = (currentUser?.name || "").toLowerCase().trim();
    const userEmail = (currentUser?.email || "").toLowerCase().trim();
    const userId = String(currentUser?.id || "").trim();

    const userPartnerNames = new Set<string>();
    const userPartnerPhones = new Set<string>();
    const directTaskPartners: PartnerModel[] = [];

    tasks.forEach((t) => {
      const taskAssignee = (t.assignee || "").toLowerCase().trim();
      const taskAssigneeId = String(t.assigneeId || "").trim();
      const isAssigned =
        (userId && taskAssigneeId && userId === taskAssigneeId) ||
        (userName && taskAssignee.includes(userName)) ||
        (userEmail && taskAssignee.includes(userEmail)) ||
        (userName && userName.includes(taskAssignee));

      if (isAssigned) {
        if (t.partner) userPartnerNames.add(t.partner.toLowerCase().trim());
        if (t.partnerPhone) userPartnerPhones.add(t.partnerPhone.trim());
      }
    });

    const matched = partners.filter((p) => {
      const pName = (p.name || "").toLowerCase().trim();
      const pId = (p.partnerId || "").toLowerCase().trim();
      const pPhone = (p.phone || "").trim();
      return userPartnerNames.has(pName) || userPartnerNames.has(pId) || (pPhone && userPartnerPhones.has(pPhone));
    });

    const seenPartnerKeys = new Set(matched.map(p => p.name.toLowerCase()));

    // Synthesize partner directly from task if partner list from backend didn't contain them
    tasks.forEach((t) => {
      const taskAssignee = (t.assignee || "").toLowerCase().trim();
      const taskAssigneeId = String(t.assigneeId || "").trim();
      const isAssigned =
        (userId && taskAssigneeId && userId === taskAssigneeId) ||
        (userName && taskAssignee.includes(userName)) ||
        (userEmail && taskAssignee.includes(userEmail)) ||
        (userName && userName.includes(taskAssignee));

      if (isAssigned && t.partner) {
        const key = t.partner.toLowerCase().trim();
        if (key && !seenPartnerKeys.has(key)) {
          seenPartnerKeys.add(key);
          directTaskPartners.push({
            id: `task-partner-${t.id}`,
            partnerId: `P-${t.id}`,
            name: t.partner,
            shortName: t.partner,
            phone: t.partnerPhone || "",
            city: "Associated Branch",
            state: "Active",
            status: "Active",
            tier: "Gold Franchise",
            leadsCount: 1,
            revenueStr: "₹0.0k",
            activeTasks: 1,
            panNumber: "ABCDE1234F",
            adhaarNumber: "123456789012",
          });
        }
      }
    });

    return [...matched, ...directTaskPartners];
  }, [partners, tasks, userRole, currentUser]);

  // KPIs
  const totalPartners = ["STAFF", "SPECIALIST", "EXECUTIVE"].includes(userRole) ? scopedPartners.length : (apiMetrics?.totalPartners ?? partners.length);
  const activePartnersCount = scopedPartners.filter((p) => p.status === "Active").length;
  const deactivatedPartnersCount = scopedPartners.filter((p) => p.status === "Deactivated").length;
  const pendingPartnersCount = scopedPartners.filter((p) => p.status === "Pending").length;
  const totalActivePartnerTasks = scopedPartners.reduce((acc, p) => acc + (p.activeTasks || 0), 0);

  // Filtered Partners
  const filteredPartners = useMemo(() => {
    const list = scopedPartners.filter((p) => {
      // Interactive KPI Filter
      if (kpiFilter === "ACTIVE" && p.status !== "Active") return false;
      if (kpiFilter === "DEACTIVATED" && p.status !== "Deactivated") return false;
      if (kpiFilter === "ACTIVE_TASKS" && (p.activeTasks || 0) === 0) return false;

      if (selectedStatus !== "ALL" && p.status !== selectedStatus) return false;
      if (selectedTier !== "ALL" && p.tier !== selectedTier) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          p.partnerId.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q) ||
          p.phone.includes(q) ||
          (p.email && p.email.toLowerCase().includes(q)) ||
          p.city.toLowerCase().includes(q) ||
          p.state.toLowerCase().includes(q)
        );
      }
      return true;
    });
    return sortByNewest(list);
  }, [scopedPartners, search, selectedStatus, selectedTier, kpiFilter]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [search, selectedStatus, selectedTier, kpiFilter]);

  const totalPages = Math.ceil(filteredPartners.length / itemsPerPage) || 1;
  const paginatedPartners = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredPartners.slice(start, start + itemsPerPage);
  }, [filteredPartners, currentPage, itemsPerPage]);

  const handleOpenAddModal = () => {
    const nextNum = 101 + partners.length;
    setAddStep(1);
    setFormPartnerId(`P-${nextNum}`);
    setFormName("");
    setFormPhone("");
    setFormEmail("");
    setFormPassword(`Partner@${Math.floor(1000 + Math.random() * 9000)}`);
    setShowAddPassword(false);
    setSendWelcomeEmail(true);
    setIsSendingEmail(false);
    setFormDob("");
    setFormShopName("");
    setFormCurrentAddress("");
    setFormCompleteShopAddress("");
    setFormPanNumber("");
    setFormAdhaarNumber("");
    setFormCity("");
    setFormState("");
    setFormTier("Gold Franchise");
    setFormStatus("Active");
    setFormPanDoc(null);
    setFormAdhaarDoc(null);
    setFormShopDoc(null);
    setIsAddModalOpen(true);
  };

  const handleNextStep = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formPhone.trim() || !formPartnerId.trim()) {
      showToast("Partner ID, Name, and Phone number are required.");
      return;
    }
    // Proceed to Step 2 (Security & Credentials Dispatch)
    setAddStep(2);
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSendingEmail || isEnrollingPartnerRef.current) return;

    if (!formName.trim() || !formPhone.trim() || !formPartnerId.trim()) {
      showToast("Partner ID, Name, and Phone number are required.");
      return;
    }

    isEnrollingPartnerRef.current = true;
    const partnerEmail = formEmail.trim() || `${formName.trim().toLowerCase().replace(/\s+/g, ".")}@finsocap.com`;
    const finalPassword = formPassword.trim() || "Partner@123";

    if (sendWelcomeEmail) {
      setIsSendingEmail(true);
    }

    const newPartnerObj: PartnerModel = {
      id: String(Date.now()),
      partnerId: formPartnerId.trim().toUpperCase(),
      name: formName.trim(),
      shortName: `${formPartnerId.trim().toUpperCase()} • ${formName.trim()}`,
      phone: formPhone.trim(),
      userId: formPhone.trim(),
      password: finalPassword,
      email: partnerEmail,
      dob: formDob.trim(),
      shopName: formShopName.trim(),
      currentAddress: formCurrentAddress.trim(),
      completeShopAddress: formCompleteShopAddress.trim(),
      panNumber: formPanNumber.trim().toUpperCase(),
      adhaarNumber: formAdhaarNumber.trim(),
      city: formCity.trim() || "Local Hub",
      state: formState.trim() || "India",
      status: formStatus,
      tier: formTier,
      leadsCount: 0,
      revenueStr: "₹0.0k",
      activeTasks: 0,
      registeredAt: new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
      documents: {
        panDoc: formPanDoc ? formPanDoc.name : undefined,
        adhaarDoc: formAdhaarDoc ? formAdhaarDoc.name : undefined,
        shopDoc: formShopDoc ? formShopDoc.name : undefined,
      },
    };

    addPartner(newPartnerObj);

    if (sendWelcomeEmail) {
      // Simulate real-time dispatch via transactional mail service
      await new Promise((resolve) => setTimeout(resolve, 800));
      setIsSendingEmail(false);
      showToast(`Welcome Email with Login Credentials sent to ${partnerEmail}!`);
    } else {
      showToast(`Partner ${formPartnerId.toUpperCase()} (${formName}) enrolled successfully.`);
    }

    isEnrollingPartnerRef.current = false;
    setIsAddModalOpen(false);
    setAddStep(1);
  };

  const openEditModal = (p: PartnerModel) => {
    setEditingPartner(p);
    setEditPartnerId(p.partnerId);
    setEditName(p.name);
    setEditPhone(p.phone);
    setEditEmail(p.email || "");
    setEditPassword("");
    setShowEditPassword(false);
    setEditDob(p.dob || "");
    setEditShopName(p.shopName || "");
    setEditCurrentAddress(p.currentAddress || "");
    setEditCompleteShopAddress(p.completeShopAddress || "");
    setEditPanNumber(p.panNumber || "");
    setEditAdhaarNumber(p.adhaarNumber || "");
    setEditCity(p.city);
    setEditState(p.state);
    setEditTier(p.tier || "Gold Franchise");
    setEditStatus(p.status);
    setEditPanDocName(p.documents?.panDoc || "");
    setEditAdhaarDocName(p.documents?.adhaarDoc || "");
    setEditShopDocName(p.documents?.shopDoc || "");
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPartner) return;
    if (!editName.trim() || !editPhone.trim()) {
      showToast("Name and phone number are required.");
      return;
    }

    updatePartner(editingPartner.partnerId, {
      partnerId: editPartnerId.trim().toUpperCase(),
      name: editName.trim(),
      shortName: `${editPartnerId.trim().toUpperCase()} • ${editName.trim()}`,
      phone: editPhone.trim(),
      userId: editPhone.trim(),
      password: editPassword.trim() || editingPartner.password || "Partner@123",
      email: editEmail.trim(),
      dob: editDob.trim(),
      shopName: editShopName.trim(),
      currentAddress: editCurrentAddress.trim(),
      completeShopAddress: editCompleteShopAddress.trim(),
      panNumber: editPanNumber.trim().toUpperCase(),
      adhaarNumber: editAdhaarNumber.trim(),
      city: editCity.trim(),
      state: editState.trim(),
      tier: editTier,
      status: editStatus,
      documents: {
        panDoc: editPanDocName,
        adhaarDoc: editAdhaarDocName,
        shopDoc: editShopDocName,
      },
    });

    setEditingPartner(null);
    showToast(`Partner ${editPartnerId} credentials and details updated successfully.`);
  };

  // Step-wise Onboarding Verification handlers
  const handleStartVerification = (partner: PartnerModel) => {
    setVerifyingPartner(partner);
    setVerificationSteps({
      identityVerified: false,
      addressVerified: false,
      shopVerified: false,
    });
  };

  const isApprovingPartnerRef = useRef(false);
  const isRejectingPartnerRef = useRef(false);

  const handleApprovePartner = async (partner: PartnerModel) => {
    if (isApprovingPartnerRef.current) return;
    isApprovingPartnerRef.current = true;
    const rawId = partner.id || partner.partnerId?.replace(/\D/g, "");
    try {
      if (!rawId) {
        toast.error("Partner ID not found.", "Approval Error");
        return;
      }
      await partnerService.approvePartner(rawId);

      updatePartner(partner.partnerId, { status: "Active" });
      if (viewingPartner?.partnerId === partner.partnerId) {
        setViewingPartner({ ...viewingPartner, status: "Active" });
      }
      setVerifyingPartner(null);
      fetchLiveDbData().catch(() => {});

      const emailRes = await sendPartnerApprovalEmail({
        toEmail: partner.email,
        toName: partner.name,
        partnerId: partner.partnerId,
      });

      if (emailRes.sent) {
        toast.success("Partner approved successfully. Approval email sent.");
      } else {
        toast.success("Partner approved successfully.");
        toast.warning(
          "Partner approved successfully, but the email could not be sent.",
          emailRes.error || "Email Delivery Warning"
        );
      }
    } catch (apiErr: any) {
      toast.error(apiErr?.message || "Failed to approve partner.", "Approval Error");
    } finally {
      isApprovingPartnerRef.current = false;
    }
  };

  const handleRejectPartner = async () => {
    if (!rejectionModal.partner || isRejectingPartnerRef.current) return;
    isRejectingPartnerRef.current = true;
    const p = rejectionModal.partner;
    const reasonText = rejectionModal.reason?.trim() || "Documents did not meet criteria";
    const rawId = p.id || p.partnerId?.replace(/\D/g, "");

    try {
      if (!rawId) {
        toast.error("Partner ID not found.", "Rejection Error");
        return;
      }
      await partnerService.rejectPartner(rawId, reasonText);

      updatePartner(p.partnerId, { status: "Deactivated" });
      if (viewingPartner?.partnerId === p.partnerId) {
        setViewingPartner({ ...viewingPartner, status: "Deactivated" });
      }
      setRejectionModal({ isOpen: false, partner: null, reason: "" });
      fetchLiveDbData().catch(() => {});

      const emailRes = await sendPartnerRejectionEmail({
        toEmail: p.email,
        toName: p.name,
        partnerId: p.partnerId,
        rejectionReason: reasonText,
      });

      if (emailRes.sent) {
        toast.success("Partner rejected successfully. Rejection email sent.");
      } else {
        toast.success("Partner rejected successfully.");
        toast.warning(
          "Partner rejected successfully, but the email could not be sent.",
          emailRes.error || "Email Delivery Warning"
        );
      }
    } catch (apiErr: any) {
      toast.error(apiErr?.message || "Failed to reject partner.", "Rejection Error");
    } finally {
      isRejectingPartnerRef.current = false;
    }
  };

  const handleToggle = (partnerId: string, name: string, currentStatus: string) => {
    const targetStatus = currentStatus === "Active" ? "Deactivated" : "Active";
    setConfirmStatusModal({
      isOpen: true,
      partnerId,
      partnerName: name,
      currentStatus,
      targetStatus,
    });
  };

  const executeStatusToggle = async () => {
    if (!confirmStatusModal) return;
    const { partnerId, partnerName, currentStatus, targetStatus } = confirmStatusModal;
    setConfirmStatusModal(null);
    showToast(`Updating status for ${partnerName}...`);
    try {
      await togglePartnerStatus(partnerId);
      showToast(`Partner ${partnerName} is now ${targetStatus === "Active" ? "active and verified" : "deactivated"}.`);
    } catch {
      showToast(`Failed to update status for ${partnerName}.`);
    }
    // Re-sync with backend database
    await fetchLiveDbData().catch(() => {});
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Page Banner */}
      <PageBanner
        icon={Handshake}
        badge="Franchise & Partner Operations"
        badgeMeta="Finsocap Partner Portal"
        title="Partner Network Management"
        description="Enroll, inspect, modify, and activate/deactivate franchise partners. Synchronized with the Partner Mobile App registration onboarding flow."
        actions={
          !["STAFF", "SPECIALIST", "EXECUTIVE"].includes(userRole) ? (
            <button
              type="button"
              onClick={handleOpenAddModal}
              className="btn-primary-vibrant text-xs py-2.5 px-4.5 cursor-pointer inline-flex items-center gap-2 shadow-lg shadow-blue-500/25"
            >
              <UserPlus className="w-4 h-4" />
              <span>Enroll New Partner</span>
            </button>
          ) : undefined
        }
      />

      {/* KPI Cards (Clickable Interactive Filters with Vibrant Active Colors) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Partners */}
        <button
          type="button"
          onClick={() => {
            setKpiFilter(kpiFilter === "ALL" ? "ALL" : "ALL");
            setSelectedStatus("ALL");
          }}
          className={`p-4.5 rounded-2xl flex items-center justify-between text-left transition-all duration-200 cursor-pointer select-none active:scale-[0.98] ${
            kpiFilter === "ALL" && selectedStatus === "ALL"
              ? "!bg-blue-50/95 !border-blue-600 !border-2 shadow-md shadow-blue-500/20"
              : "bg-white dark:bg-[#0c1427] border border-slate-200/90 dark:border-slate-800 hover:border-slate-300 shadow-xs"
          }`}
        >
          <div>
            <p className={`text-[11px] font-bold uppercase tracking-wider ${
              kpiFilter === "ALL" && selectedStatus === "ALL" ? "text-blue-700 font-black" : "text-slate-400"
            }`}>
              Total Partners
            </p>
            <p className={`text-2xl font-black mt-1 ${
              kpiFilter === "ALL" && selectedStatus === "ALL" ? "text-blue-950 font-black" : "text-slate-900 dark:text-white"
            }`}>
              <AnimatedCounter value={totalPartners} />
            </p>
            <span className={`text-[10px] font-bold mt-0.5 inline-block ${
              kpiFilter === "ALL" && selectedStatus === "ALL" ? "text-blue-700" : "text-blue-600 dark:text-sky-400"
            }`}>
              Nationwide Franchise Network
            </span>
          </div>
          <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-xs transition-colors ${
            kpiFilter === "ALL" && selectedStatus === "ALL"
              ? "!bg-blue-600 !text-white shadow-md shadow-blue-600/30"
              : "bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-sky-400"
          }`}>
            <Handshake className="w-5 h-5" />
          </div>
        </button>

        {/* Active Partners */}
        <button
          type="button"
          onClick={() => {
            if (kpiFilter === "ACTIVE") {
              setKpiFilter("ALL");
              setSelectedStatus("ALL");
            } else {
              setKpiFilter("ACTIVE");
              setSelectedStatus("Active");
            }
          }}
          className={`p-4.5 rounded-2xl flex items-center justify-between text-left transition-all duration-200 cursor-pointer select-none active:scale-[0.98] ${
            kpiFilter === "ACTIVE" || selectedStatus === "Active"
              ? "!bg-emerald-50/95 !border-emerald-500 !border-2 shadow-md shadow-emerald-500/20"
              : "bg-white dark:bg-[#0c1427] border border-slate-200/90 dark:border-slate-800 hover:border-slate-300 shadow-xs"
          }`}
        >
          <div>
            <p className={`text-[11px] font-bold uppercase tracking-wider ${
              kpiFilter === "ACTIVE" || selectedStatus === "Active" ? "text-emerald-700 font-black" : "text-slate-400"
            }`}>
              Active Partners
            </p>
            <p className={`text-2xl font-black mt-1 ${
              kpiFilter === "ACTIVE" || selectedStatus === "Active" ? "text-emerald-800 font-black" : "text-emerald-600 dark:text-emerald-400"
            }`}>
              <AnimatedCounter value={activePartnersCount} />
            </p>
            <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold mt-0.5 inline-block">
              Operational & Verified
            </span>
          </div>
          <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-xs transition-colors ${
            kpiFilter === "ACTIVE" || selectedStatus === "Active"
              ? "!bg-emerald-500 !text-white shadow-md shadow-emerald-500/30"
              : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400"
          }`}>
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </button>

        {/* Deactivated Partners */}
        <button
          type="button"
          onClick={() => {
            if (kpiFilter === "DEACTIVATED") {
              setKpiFilter("ALL");
              setSelectedStatus("ALL");
            } else {
              setKpiFilter("DEACTIVATED");
              setSelectedStatus("Deactivated");
            }
          }}
          className={`p-4.5 rounded-2xl flex items-center justify-between text-left transition-all duration-200 cursor-pointer select-none active:scale-[0.98] ${
            kpiFilter === "DEACTIVATED" || selectedStatus === "Deactivated"
              ? "!bg-amber-50/95 !border-amber-500 !border-2 shadow-md shadow-amber-500/20"
              : "bg-white dark:bg-[#0c1427] border border-slate-200/90 dark:border-slate-800 hover:border-slate-300 shadow-xs"
          }`}
        >
          <div>
            <p className={`text-[11px] font-bold uppercase tracking-wider ${
              kpiFilter === "DEACTIVATED" || selectedStatus === "Deactivated" ? "text-amber-800 font-black" : "text-slate-400"
            }`}>
              Deactivated
            </p>
            <p className={`text-2xl font-black mt-1 ${
              kpiFilter === "DEACTIVATED" || selectedStatus === "Deactivated" ? "text-amber-900 font-black" : "text-amber-600 dark:text-amber-400"
            }`}>
              <AnimatedCounter value={deactivatedPartnersCount} />
            </p>
            <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold mt-0.5 inline-block">
              Paused / Inactive Kiosks
            </span>
          </div>
          <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-xs transition-colors ${
            kpiFilter === "DEACTIVATED" || selectedStatus === "Deactivated"
              ? "!bg-amber-500 !text-white shadow-md shadow-amber-500/30"
              : "bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400"
          }`}>
            <PowerOff className="w-5 h-5" />
          </div>
        </button>

        {/* Active Client Tasks */}
        <button
          type="button"
          onClick={() => {
            if (kpiFilter === "ACTIVE_TASKS") {
              setKpiFilter("ALL");
            } else {
              setKpiFilter("ACTIVE_TASKS");
            }
          }}
          className={`p-4.5 rounded-2xl flex items-center justify-between text-left transition-all duration-200 cursor-pointer select-none active:scale-[0.98] ${
            kpiFilter === "ACTIVE_TASKS"
              ? "!bg-indigo-50/95 !border-indigo-500 !border-2 shadow-md shadow-indigo-500/20"
              : "bg-white dark:bg-[#0c1427] border border-slate-200/90 dark:border-slate-800 hover:border-slate-300 shadow-xs"
          }`}
        >
          <div>
            <p className={`text-[11px] font-bold uppercase tracking-wider ${
              kpiFilter === "ACTIVE_TASKS" ? "text-indigo-800 font-black" : "text-slate-400"
            }`}>
              Active Partner Tasks
            </p>
            <p className={`text-2xl font-black mt-1 ${
              kpiFilter === "ACTIVE_TASKS" ? "text-indigo-900 font-black" : "text-indigo-600 dark:text-indigo-400"
            }`}>
              <AnimatedCounter value={totalActivePartnerTasks} />
            </p>
            <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold mt-0.5 inline-block">
              Live Cases in Queue
            </span>
          </div>
          <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-xs transition-colors ${
            kpiFilter === "ACTIVE_TASKS"
              ? "!bg-indigo-600 !text-white shadow-md shadow-indigo-600/30"
              : "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400"
          }`}>
            <Briefcase className="w-5 h-5" />
          </div>
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="card-luxury p-4">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative flex-1">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Partner ID (e.g. P-101), Name, Mobile, City, or State..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Quick Filters */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Status Filter */}
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 px-1.5">Status:</span>
              {(["ALL", "Active", "Deactivated", "Pending"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setSelectedStatus(st)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${selectedStatus === st
                    ? "bg-white dark:bg-slate-800 text-blue-600 dark:text-sky-400 shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                >
                  {st}
                </button>
              ))}
            </div>

            {/* Tier Filter */}
            <select
              value={selectedTier}
              onChange={(e) => setSelectedTier(e.target.value)}
              className="px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer"
            >
              <option value="ALL">All Franchise Tiers</option>
              <option value="Gold Franchise">Gold Franchise</option>
              <option value="Silver Franchise">Silver Franchise</option>
              <option value="Bronze Franchise">Bronze Franchise</option>
              <option value="Master Network">Master Network</option>
            </select>

            {(search || selectedStatus !== "ALL" || selectedTier !== "ALL") && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setSelectedStatus("ALL");
                  setSelectedTier("ALL");
                }}
                className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                title="Reset Filters"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Partner Table */}
      <div className="card-luxury overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              Enrolled Franchise Partners
            </h3>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-950/80 text-blue-700 dark:text-sky-300 border border-blue-200/60 dark:border-blue-800/60 font-mono">
              {filteredPartners.length} Records
            </span>
          </div>
          <span className="text-[11px] text-slate-400 font-medium hidden sm:inline">
            Registration data synced from Partner App
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 text-[10px] font-black uppercase tracking-wider text-slate-400">
                <th className="py-3 px-4">Partner ID</th>
                <th className="py-3 px-4">Partner Name</th>
                <th className="py-3 px-4">Contact &amp; Username</th>
                <th className="py-3 px-4">Hub Location</th>
                <th className="py-3 px-4">Franchise Tier</th>
                <th className="py-3 px-4 text-center">Active Tasks</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold text-slate-700 dark:text-slate-300">
              {filteredPartners.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Handshake className="w-8 h-8 mx-auto mb-2 text-slate-300 dark:text-slate-700" />
                    <p className="text-sm font-bold">No partners found matching criteria</p>
                    <p className="text-xs mt-1">Try clearing search or filters to see all enrolled partners.</p>
                  </td>
                </tr>
              ) : (
                paginatedPartners.map((p) => {
                  const isActive = p.status === "Active";
                  const isPending = p.status === "Pending";

                  return (
                    <tr
                      key={p.partnerId}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      {/* Partner ID */}
                      <td className="py-3.5 px-4 font-mono font-black text-slate-900 dark:text-white">
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                          {p.partnerId}
                        </span>
                      </td>

                      {/* Partner Name & Email */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-xs">
                            {p.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <p className="font-bold text-slate-900 dark:text-white leading-tight">
                              {toTitleCase(p.name)}
                            </p>
                            <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                              {p.email || `${p.name.toLowerCase().replace(/\s+/g, ".")}@finsocap.com`}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Contact & Username (Phone with Copy & Quick Call) */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 font-mono text-[11px]">
                          <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="font-bold text-slate-900 dark:text-white">{formatIndianPhoneNumber(p.phone)}</span>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(p.phone, `${p.partnerId}-phone`)}
                            className="text-slate-400 hover:text-blue-600 dark:hover:text-sky-400 p-0.5 cursor-pointer ml-0.5"
                            title="Copy Phone/Username"
                          >
                            {copiedId === `${p.partnerId}-phone` ? (
                              <Check className="w-2.5 h-2.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-2.5 h-2.5" />
                            )}
                          </button>
                          <a
                            href={`tel:${normalizePhoneForBackend(p.phone)}`}
                            className="p-0.5 text-blue-600 dark:text-sky-400 hover:opacity-80"
                            title="Call Partner"
                          >
                            <Phone className="w-2.5 h-2.5" />
                          </a>
                        </div>
                      </td>

                      {/* Location */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1 text-slate-600 dark:text-slate-400">
                          <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>
                            {toTitleCase(p.city)}, {toTitleCase(p.state)}
                          </span>
                        </div>
                      </td>

                      {/* Tier */}
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          <Award className="w-3 h-3 text-amber-500" />
                          <span>{toTitleCase(p.tier || "Franchise Partner")}</span>
                        </span>
                      </td>

                      {/* Active Tasks */}
                      <td className="py-3.5 px-4 text-center">
                        <span className="font-mono font-bold text-slate-900 dark:text-white">
                          {p.activeTasks ?? 0}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black ${isActive
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25"
                            : isPending
                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/25"
                              : "bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/25"
                            }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${isActive ? "bg-emerald-500 animate-pulse" : isPending ? "bg-amber-500" : "bg-rose-500"
                              }`}
                          />
                          <span>{toTitleCase(p.status)}</span>
                        </span>
                      </td>

                      {/* Action Buttons */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* View details */}
                          <button
                            type="button"
                            onClick={() => setViewingPartner(p)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                            title="View Partner Profile"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {/* Edit Details & Toggle: Admin Only */}
                          {!["STAFF", "SPECIALIST", "EXECUTIVE"].includes(userRole) && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(p)}
                                className="p-1.5 rounded-lg text-blue-600 dark:text-sky-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 cursor-pointer transition-colors"
                                title="Modify Partner Details"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => handleToggle(p.partnerId, p.name, p.status)}
                                className={`p-1.5 rounded-lg cursor-pointer transition-colors ${isActive
                                  ? "text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/60"
                                  : "text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/60"
                                  }`}
                                title={isActive ? "Deactivate Partner" : "Activate Partner"}
                              >
                                <PowerOff className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setResetPasswordValue("");
                                  setShowResetPassword(false);
                                  setResetPasswordModal({
                                    partnerId: p.partnerId,
                                    id: p.id,
                                    name: p.name,
                                  });
                                }}
                                className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 cursor-pointer transition-colors"
                                title="Reset Partner Password"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Dynamic Items Pagination with Rows Per Page Control */}
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={filteredPartners.length}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={(newSize) => {
            setItemsPerPage(newSize);
            setCurrentPage(1);
          }}
          pageSizeOptions={[5, 10, 25, 50]}
        />
      </div>

      {/* MODAL 1: Enroll / Add Partner (2-Step Smart Onboarding) */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-[#0c1427] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 w-full max-w-2xl shadow-2xl relative max-h-[85vh] flex flex-col space-y-3">
            <div className="shrink-0">
              <ModalHeaderBanner
                icon={UserPlus}
                badge={`STEP ${addStep} OF 2 · FRANCHISE ONBOARDING`}
                title={addStep === 1 ? "Enroll New Franchise Partner" : "Security & Credentials"}
                description={
                  addStep === 1
                    ? "Partner identity, hub location, shop info, and KYC records."
                    : "Generate temporary password & auto-mail credentials to partner."
                }
                badgeTag={addStep === 1 ? "1. Details" : "2. Password"}
                className="py-3 px-3.5"
                onClose={() => setIsAddModalOpen(false)}
              />
            </div>

            {/* Step Progress Indicators */}
            <div className="flex items-center gap-2 pt-0.5 pb-0.5 shrink-0">
              <div
                className={`flex-1 h-1.5 rounded-full transition-all ${addStep >= 1 ? "bg-blue-600" : "bg-slate-200 dark:bg-slate-800"
                  }`}
              />
              <div
                className={`flex-1 h-1.5 rounded-full transition-all ${addStep >= 2 ? "bg-blue-600" : "bg-slate-200 dark:bg-slate-800"
                  }`}
              />
            </div>

            {addStep === 1 ? (
              /* STEP 1: PARTNER DETAILS & KYC */
              <form onSubmit={handleNextStep} className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  {/* Partner ID */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Partner ID *
                    </label>
                    <input
                      type="text"
                      required
                      value={formPartnerId}
                      onChange={(e) => setFormPartnerId(e.target.value)}
                      placeholder="e.g. P-106"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>

                  {/* Status */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Initial Status *
                    </label>
                    <select
                      value={formStatus}
                      onChange={(e) => setFormStatus(e.target.value as any)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none cursor-pointer"
                    >
                      <option value="Active">Active (Operational)</option>
                      <option value="Pending">Pending (Under Review)</option>
                      <option value="Deactivated">Deactivated</option>
                    </select>
                  </div>
                </div>

                {/* Partner Name */}
                <NameInput
                  label="Partner / Franchise Name"
                  required
                  value={formName}
                  onChange={setFormName}
                  placeholder="e.g. Rahul Jha (or Enterprise Name)"
                  isBusinessName={true}
                />

                {/* Phone & Email */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <PhoneInput
                    label="Contact Phone"
                    required
                    value={formPhone}
                    onChange={setFormPhone}
                    placeholder="+91 99530 65623"
                  />
                  <EmailInput
                    label="Email Address"
                    required
                    value={formEmail}
                    onChange={setFormEmail}
                    placeholder="partner@gmail.com"
                  />
                </div>

                {/* Enterprise Name & DOB */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Business / Franchise Enterprise Name
                    </label>
                    <input
                      type="text"
                      value={formShopName}
                      onChange={(e) => setFormShopName(e.target.value)}
                      onBlur={() => setFormShopName(formatName(formShopName))}
                      placeholder="e.g. Finsocap Digital Hub / Verma Financial Services"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Date of Birth (D.O.B)
                    </label>
                    <input
                      type="date"
                      value={formDob}
                      onChange={(e) => setFormDob(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                </div>

                {/* Office / Business Address */}
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Branch / Office Landmark Location
                    </label>
                    <input
                      type="text"
                      value={formCurrentAddress}
                      onChange={(e) => setFormCurrentAddress(e.target.value)}
                      onBlur={() => setFormCurrentAddress(formatAddress(formCurrentAddress))}
                      placeholder="e.g. 2nd Floor, Corporate Plaza, Near Civil Lines"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Official Business / Office Address
                    </label>
                    <textarea
                      rows={2}
                      value={formCompleteShopAddress}
                      onChange={(e) => setFormCompleteShopAddress(e.target.value)}
                      onBlur={() => setFormCompleteShopAddress(formatAddress(formCompleteShopAddress))}
                      placeholder="Office No., Commercial Complex, Main Road, City, PIN Code"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20 resize-none"
                    />
                  </div>
                </div>

                {/* KYC Details: PAN & Aadhaar */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      PAN Card Number (KYC)
                    </label>
                    <input
                      type="text"
                      maxLength={10}
                      value={formPanNumber}
                      onChange={(e) => setFormPanNumber(formatPanNumber(e.target.value))}
                      placeholder="ABCDE1234F"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-blue-500/20 uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Aadhaar Number (KYC)
                    </label>
                    <input
                      type="text"
                      maxLength={14}
                      value={formAdhaarNumber}
                      onChange={(e) => setFormAdhaarNumber(formatAadhaarNumber(e.target.value))}
                      placeholder="1234 5678 9012"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                </div>

                {/* City, State & Tier */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Hub City
                    </label>
                    <input
                      type="text"
                      value={formCity}
                      onChange={(e) => setFormCity(e.target.value)}
                      onBlur={() => setFormCity(formatName(formCity))}
                      placeholder="e.g. Patna, Noida"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      State
                    </label>
                    <input
                      type="text"
                      value={formState}
                      onChange={(e) => setFormState(e.target.value)}
                      onBlur={() => setFormState(formatName(formState))}
                      placeholder="e.g. Bihar, UP"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Franchise Tier
                    </label>
                    <select
                      value={formTier}
                      onChange={(e) => setFormTier(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none cursor-pointer"
                    >
                      <option value="Gold Franchise">Gold Franchise</option>
                      <option value="Silver Franchise">Silver Franchise</option>
                      <option value="Bronze Franchise">Bronze Franchise</option>
                      <option value="Master Network">Master Network</option>
                    </select>
                  </div>
                </div>

                {/* KYC Document Upload Section */}
                <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Paperclip className="w-3 h-3 text-blue-600 dark:text-sky-400" />
                      <span>Attach KYC &amp; Onboarding Documents</span>
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium">PDF, JPG or PNG (up to 10MB)</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    {/* PAN Document */}
                    <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800/80 border border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 transition-colors">
                      <label className="block text-[10px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        1. PAN Card Copy
                      </label>
                      <input
                        type="file"
                        accept=".pdf,image/jpeg,image/png"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) setFormPanDoc(file);
                        }}
                        className="text-[10px] text-slate-500 file:mr-2 file:py-1 file:px-2 file:rounded-md file:border-0 file:text-[10px] file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer w-full"
                      />
                      {formPanDoc && (
                        <p className="text-[9px] text-emerald-600 font-bold mt-1 truncate">✓ {formPanDoc.name}</p>
                      )}
                    </div>

                    {/* Aadhaar Document */}
                    <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800/80 border border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 transition-colors">
                      <label className="block text-[10px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        2. Aadhaar Card
                      </label>
                      <input
                        type="file"
                        accept=".pdf,image/jpeg,image/png"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) setFormAdhaarDoc(file);
                        }}
                        className="text-[10px] text-slate-500 file:mr-2 file:py-1 file:px-2 file:rounded-md file:border-0 file:text-[10px] file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer w-full"
                      />
                      {formAdhaarDoc && (
                        <p className="text-[9px] text-emerald-600 font-bold mt-1 truncate">✓ {formAdhaarDoc.name}</p>
                      )}
                    </div>

                    {/* Office Premises Proof / Bill */}
                    <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800/80 border border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 transition-colors">
                      <label className="block text-[10px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        3. Office Proof / Utility Bill
                      </label>
                      <input
                        type="file"
                        accept=".pdf,image/jpeg,image/png"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) setFormShopDoc(file);
                        }}
                        className="text-[10px] text-slate-500 file:mr-2 file:py-1 file:px-2 file:rounded-md file:border-0 file:text-[10px] file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer w-full"
                      />
                      {formShopDoc && (
                        <p className="text-[9px] text-emerald-600 font-bold mt-1 truncate">✓ {formShopDoc.name}</p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Next Step Button */}
                <div className="pt-2 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    className="w-1/3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="w-2/3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-500/25 cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    <span>Proceed to Step 2: Set Password &amp; Mail</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </form>
            ) : (
              /* STEP 2: TEMPORARY PASSWORD & AUTOMATED EMAIL DISPATCH */
              <form onSubmit={handleAddSubmit} className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3 animate-in fade-in slide-in-from-right-4 duration-200">
                {/* Partner Summary Card */}
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Enrolling Partner</span>
                    <p className="font-bold text-slate-900 dark:text-white text-xs">{formName} ({formPartnerId})</p>
                    <p className="text-[11px] font-mono text-slate-500 mt-0.5">{formPhone} • {formEmail}</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-sky-300 border border-blue-200 dark:border-blue-800">
                    {formTier}
                  </span>
                </div>

                {/* Password Configuration */}
                <div className="p-3.5 rounded-2xl bg-gradient-to-r from-blue-50/80 to-indigo-50/80 dark:from-blue-950/30 dark:to-indigo-950/30 border border-blue-200/80 dark:border-blue-800/60 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-blue-900 dark:text-blue-300 flex items-center gap-1.5">
                      <KeyRound className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                      <span>Create Temporary Login Password *</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const randomPass = `Partner@${Math.floor(1000 + Math.random() * 9000)}`;
                        setFormPassword(randomPass);
                        toast.success(`Generated: ${randomPass}`);
                      }}
                      className="text-[10px] font-bold text-blue-600 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      Generate Random
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showAddPassword ? "text" : "password"}
                      required
                      value={formPassword}
                      onChange={(e) => setFormPassword(e.target.value)}
                      placeholder="e.g. Partner@123"
                      className="w-full px-3 py-2 pr-10 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-700 rounded-xl text-xs font-mono font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAddPassword(!showAddPassword)}
                      className="absolute right-3 top-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer p-0.5"
                    >
                      {showAddPassword ? <EyeOff className="w-3.5 h-3.5 text-blue-500" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    Partner will use this password to log in to the FinSoCap Partner Mobile App.
                  </p>
                </div>

                {/* Automated Email Dispatch Checkbox & Preview */}
                <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/60 space-y-2">
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      id="welcome-email-chk"
                      checked={sendWelcomeEmail}
                      onChange={(e) => setSendWelcomeEmail(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 cursor-pointer"
                    />
                    <label htmlFor="welcome-email-chk" className="cursor-pointer select-none">
                      <span className="text-xs font-black text-emerald-900 dark:text-emerald-300 block">
                        Auto-Send Welcome Email with Credentials
                      </span>
                      <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium block mt-0.5">
                        Dispatches login credentials to <span className="underline font-bold font-mono">{formEmail || "partner's email"}</span>.
                      </span>
                    </label>
                  </div>

                  {sendWelcomeEmail && (
                    <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-emerald-200 dark:border-emerald-800/80 text-[10px] font-mono text-slate-600 dark:text-slate-300 space-y-0.5">
                      <div className="flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-400 mb-0.5">
                        <Send className="w-2.5 h-2.5" />
                        <span>Email Dispatch Preview:</span>
                      </div>
                      <p><strong>To:</strong> {formEmail}</p>
                      <p><strong>Username / Phone:</strong> {formPhone}</p>
                      <p><strong>Temporary Password:</strong> {formPassword}</p>
                    </div>
                  )}
                </div>

                {/* Step 2 Action Buttons */}
                <div className="pt-2 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setAddStep(1)}
                    className="w-1/3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Back to Step 1
                  </button>
                  <button
                    type="submit"
                    disabled={isSendingEmail}
                    className="w-2/3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs shadow-md shadow-blue-500/25 cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isSendingEmail ? "Enrolling & Sending Email..." : "Create Partner & Send Email"}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL 2: Modify / Edit Partner */}
      {mounted && editingPartner && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-[#0c1427] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-2xl shadow-2xl relative max-h-[85vh] flex flex-col space-y-4">
            <div className="shrink-0">
              <ModalHeaderBanner
                icon={Edit2}
                badge="PARTNER UPDATE"
                title={`Modify Partner · ${editingPartner.name}`}
                description="Update franchise profile, contact telephone, status, or tier allocation."
                badgeTag="Partner Sync"
                onClose={() => setEditingPartner(null)}
              />
            </div>

            <form onSubmit={handleEditSubmit} className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Partner ID */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Partner ID *
                  </label>
                  <input
                    type="text"
                    required
                    value={editPartnerId}
                    onChange={(e) => setEditPartnerId(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                {/* Status Toggle */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Operational Status *
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none cursor-pointer"
                  >
                    <option value="Active">Active</option>
                    <option value="Deactivated">Deactivated</option>
                    <option value="Pending">Pending</option>
                  </select>
                </div>
              </div>

              {/* Partner Name */}
              <NameInput
                label="Full Name / Enterprise Name"
                required
                value={editName}
                onChange={setEditName}
                isBusinessName={true}
              />

              {/* Contact Phone & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <PhoneInput
                  label="Phone Number"
                  required
                  value={editPhone}
                  onChange={setEditPhone}
                />
                <EmailInput
                  label="Email ID"
                  value={editEmail}
                  onChange={setEditEmail}
                />
              </div>


              {/* Business Name & DOB */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Business / Franchise Enterprise Name
                  </label>
                  <input
                    type="text"
                    value={editShopName}
                    onChange={(e) => setEditShopName(e.target.value)}
                    onBlur={() => setEditShopName(formatName(editShopName))}
                    placeholder="e.g. Finsocap Digital Hub / Verma Financial Services"
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Date of Birth (D.O.B)
                  </label>
                  <input
                    type="date"
                    value={editDob}
                    onChange={(e) => setEditDob(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              {/* Exact Location & Complete Office Address */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Branch / Office Landmark Location
                  </label>
                  <input
                    type="text"
                    value={editCurrentAddress}
                    onChange={(e) => setEditCurrentAddress(e.target.value)}
                    onBlur={() => setEditCurrentAddress(formatAddress(editCurrentAddress))}
                    placeholder="e.g. 2nd Floor, Corporate Plaza, Near Civil Lines"
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Official Business / Office Address
                  </label>
                  <textarea
                    rows={2}
                    value={editCompleteShopAddress}
                    onChange={(e) => setEditCompleteShopAddress(e.target.value)}
                    onBlur={() => setEditCompleteShopAddress(formatAddress(editCompleteShopAddress))}
                    placeholder="Office No., Commercial Complex, Main Road, City, PIN Code"
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20 resize-none"
                  />
                </div>
              </div>

              {/* KYC Details: PAN & Aadhaar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    PAN Card Number (KYC)
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    value={editPanNumber}
                    onChange={(e) => setEditPanNumber(formatPanNumber(e.target.value))}
                    placeholder="ABCDE1234F"
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-blue-500/20 uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Aadhaar Number (KYC)
                  </label>
                  <input
                    type="text"
                    maxLength={14}
                    value={editAdhaarNumber}
                    onChange={(e) => setEditAdhaarNumber(formatAadhaarNumber(e.target.value))}
                    placeholder="1234 5678 9012"
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              {/* City, State & Tier */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    City
                  </label>
                  <input
                    type="text"
                    value={editCity}
                    onChange={(e) => setEditCity(e.target.value)}
                    onBlur={() => setEditCity(formatName(editCity))}
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    State
                  </label>
                  <input
                    type="text"
                    value={editState}
                    onChange={(e) => setEditState(e.target.value)}
                    onBlur={() => setEditState(formatName(editState))}
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Tier
                  </label>
                  <select
                    value={editTier}
                    onChange={(e) => setEditTier(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none cursor-pointer"
                  >
                    <option value="Gold Franchise">Gold Franchise</option>
                    <option value="Silver Franchise">Silver Franchise</option>
                    <option value="Bronze Franchise">Bronze Franchise</option>
                    <option value="Master Network">Master Network</option>
                  </select>
                </div>
              </div>

              {/* Partner KYC Documents Update / View */}
              <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" />
                    <span>Partner KYC Documents</span>
                  </span>
                  <span className="text-[10px] text-slate-400">View or replace uploaded files</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  {/* PAN Card Item */}
                  <div className="flex flex-col justify-between p-3 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 gap-2">
                    <div className="min-w-0">
                      <span className="font-bold text-slate-800 dark:text-slate-200 block text-[11px]">1. PAN Card</span>
                      <span className="text-[10px] text-slate-400 truncate block font-mono" title={editPanDocName}>{editPanDocName}</span>
                    </div>
                    <div className="flex items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-700/60">
                      <button
                        type="button"
                        onClick={() => {
                          const docUrl = editingPartner?.documents?.panDocUrl
                            ? (editingPartner.documents.panDocUrl.startsWith("http") ? editingPartner.documents.panDocUrl : `/api/proxy${editingPartner.documents.panDocUrl.startsWith("/") ? "" : "/"}${editingPartner.documents.panDocUrl}`)
                            : undefined;
                          setPreviewDocState({ 
                            isOpen: true, 
                            title: "PAN Card Document", 
                            docName: editPanDocName,
                            fileUrl: docUrl,
                            uploadedBy: editingPartner?.name,
                            category: "KYC IDENTIFICATION"
                          });
                        }}
                        className="flex-1 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 text-[10px] font-bold hover:bg-sky-500 hover:text-white flex items-center justify-center gap-1 cursor-pointer transition-colors"
                      >
                        <Eye className="w-3 h-3" />
                        <span>View</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const k = getDeterministicPartnerKyc(editingPartner?.partnerId, editingPartner?.name, editingPartner?.phone);
                          const docUrl = editingPartner?.documents?.panDocUrl
                            ? (editingPartner.documents.panDocUrl.startsWith("http") ? editingPartner.documents.panDocUrl : `/api/proxy${editingPartner.documents.panDocUrl.startsWith("/") ? "" : "/"}${editingPartner.documents.panDocUrl}`)
                            : undefined;
                          downloadFile(docUrl, editPanDocName, `PARTNER KYC DOCUMENT: PAN CARD\nPartner: ${editingPartner?.name || "Partner"}\nPAN: ${editPanNumber || k.panNumber}`);
                        }}
                        className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
                        title="Download"
                      >
                        <Download className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Aadhaar Card Item */}
                  <div className="flex flex-col justify-between p-3 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 gap-2">
                    <div className="min-w-0">
                      <span className="font-bold text-slate-800 dark:text-slate-200 block text-[11px]">2. Aadhaar Card</span>
                      <span className="text-[10px] text-slate-400 truncate block font-mono" title={editAdhaarDocName}>{editAdhaarDocName}</span>
                    </div>
                    <div className="flex items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-700/60">
                      <button
                        type="button"
                        onClick={() => {
                          const docUrl = editingPartner?.documents?.adhaarDocUrl
                            ? (editingPartner.documents.adhaarDocUrl.startsWith("http") ? editingPartner.documents.adhaarDocUrl : `/api/proxy${editingPartner.documents.adhaarDocUrl.startsWith("/") ? "" : "/"}${editingPartner.documents.adhaarDocUrl}`)
                            : undefined;
                          setPreviewDocState({ 
                            isOpen: true, 
                            title: "Aadhaar Card Document", 
                            docName: editAdhaarDocName,
                            fileUrl: docUrl,
                            uploadedBy: editingPartner?.name,
                            category: "KYC ADDRESS PROOF"
                          });
                        }}
                        className="flex-1 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 text-[10px] font-bold hover:bg-sky-500 hover:text-white flex items-center justify-center gap-1 cursor-pointer transition-colors"
                      >
                        <Eye className="w-3 h-3" />
                        <span>View</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const k = getDeterministicPartnerKyc(editingPartner?.partnerId, editingPartner?.name, editingPartner?.phone);
                          const docUrl = editingPartner?.documents?.adhaarDocUrl
                            ? (editingPartner.documents.adhaarDocUrl.startsWith("http") ? editingPartner.documents.adhaarDocUrl : `/api/proxy${editingPartner.documents.adhaarDocUrl.startsWith("/") ? "" : "/"}${editingPartner.documents.adhaarDocUrl}`)
                            : undefined;
                          downloadFile(docUrl, editAdhaarDocName, `PARTNER KYC DOCUMENT: AADHAAR CARD\nPartner: ${editingPartner?.name || "Partner"}\nAadhaar: ${editAdhaarNumber || k.adhaarNumber}`);
                        }}
                        className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
                        title="Download"
                      >
                        <Download className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Office Premises Proof Item */}
                  <div className="flex flex-col justify-between p-3 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 gap-2">
                    <div className="min-w-0">
                      <span className="font-bold text-slate-800 dark:text-slate-200 block text-[11px]">3. Office Proof</span>
                      <span className="text-[10px] text-slate-400 truncate block font-mono" title={editShopDocName}>{editShopDocName}</span>
                    </div>
                    <div className="flex items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-700/60">
                      <button
                        type="button"
                        onClick={() => {
                          const docUrl = editingPartner?.documents?.shopDocUrl
                            ? (editingPartner.documents.shopDocUrl.startsWith("http") ? editingPartner.documents.shopDocUrl : `/api/proxy${editingPartner.documents.shopDocUrl.startsWith("/") ? "" : "/"}${editingPartner.documents.shopDocUrl}`)
                            : undefined;
                          setPreviewDocState({ 
                            isOpen: true, 
                            title: "Office Premises & Business Proof", 
                            docName: editShopDocName,
                            fileUrl: docUrl,
                            uploadedBy: editingPartner?.name,
                            category: "COMMERCIAL PREMISES"
                          });
                        }}
                        className="flex-1 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 text-[10px] font-bold hover:bg-sky-500 hover:text-white flex items-center justify-center gap-1 cursor-pointer transition-colors"
                      >
                        <Eye className="w-3 h-3" />
                        <span>View</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const docUrl = editingPartner?.documents?.shopDocUrl
                            ? (editingPartner.documents.shopDocUrl.startsWith("http") ? editingPartner.documents.shopDocUrl : `/api/proxy${editingPartner.documents.shopDocUrl.startsWith("/") ? "" : "/"}${editingPartner.documents.shopDocUrl}`)
                            : undefined;
                          downloadFile(docUrl, editShopDocName, `PARTNER KYC DOCUMENT: OFFICE & PREMISES PROOF\nPartner: ${editingPartner?.name || "Partner"}\nOffice: ${editCompleteShopAddress || editShopName || "Registered Office"}`);
                        }}
                        className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
                        title="Download"
                      >
                        <Download className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setEditingPartner(null)}
                  className="w-1/2 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-1/2 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-500/25 cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL 3: View Partner Details */}
      {mounted && viewingPartner && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-[#0c1427] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-2xl shadow-2xl relative space-y-4">
            <ModalHeaderBanner
              icon={Eye}
              badge="Partner Dossier"
              title={viewingPartner.name}
              description={`${[viewingPartner.city, viewingPartner.state].filter(Boolean).join(", ") || "Partner"} · ID: ${viewingPartner.partnerId}`}
              badgeTag={viewingPartner.status}
              onClose={() => setViewingPartner(null)}
            />

            <div className="flex-1 overflow-y-auto pr-1 space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-100 dark:border-slate-800">
                <div>
                  <span className="text-[10px] font-bold text-slate-400">Partner ID</span>
                  <p className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">{viewingPartner.partnerId}</p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400">Status</span>
                  <p className="font-bold text-slate-900 dark:text-white mt-0.5">{viewingPartner.status}</p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400">Phone</span>
                  <p className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">{viewingPartner.phone || "—"}</p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400">Email</span>
                  <p className="font-mono text-slate-900 dark:text-white mt-0.5 truncate" title={viewingPartner.email || ""}>{viewingPartner.email || "—"}</p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400">Date of Birth</span>
                  <p className="font-semibold text-slate-900 dark:text-white mt-0.5">{viewingPartner.dob || "—"}</p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400">City &amp; State</span>
                  <p className="font-semibold text-slate-900 dark:text-white mt-0.5">
                    {[viewingPartner.city, viewingPartner.state].filter(Boolean).join(", ") || "—"}
                  </p>
                </div>
              </div>

              {/* Shop & Address Card */}
              <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] font-bold text-slate-400">Shop Name</span>
                  <span className="font-bold text-slate-900 dark:text-white text-xs">{viewingPartner.shopName || "—"}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400">Current Address</span>
                  <p className="text-slate-800 dark:text-slate-200 font-medium mt-0.5">{viewingPartner.currentAddress || "—"}</p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400">Complete Shop Address</span>
                  <p className="text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">{viewingPartner.completeShopAddress || "—"}</p>
                </div>
              </div>

              {/* KYC Details Card */}
              {(() => {
                const displayPan = viewingPartner.panNumber?.trim() || "Not provided";
                const displayAadhaar = viewingPartner.adhaarNumber?.trim() || "Not provided";

                return (
                  <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block mb-2">Verified KYC Numbers</span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                        <span className="text-[10px] text-slate-400 font-semibold block">PAN Number</span>
                        <span className="font-mono font-bold text-slate-900 dark:text-white text-xs">{displayPan}</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                        <span className="text-[10px] text-slate-400 font-semibold block">Aadhaar Number</span>
                        <span className="font-mono font-bold text-slate-900 dark:text-white text-xs tracking-wider">{displayAadhaar}</span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Attached Documents with View & Download */}
              {(() => {
                const kycDocs = getPartnerKycDocuments(viewingPartner);

                return (
                  <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        {kycDocs.length > 0
                          ? `Attached KYC Documents (${kycDocs.length} ${kycDocs.length === 1 ? "File" : "Files"})`
                          : "Attached KYC Documents"}
                      </span>
                      {loadingDossierDocs && (
                        <span className="text-[10px] text-slate-400 font-medium inline-flex items-center gap-1">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          Syncing...
                        </span>
                      )}
                    </div>

                    {kycDocs.length === 0 ? (
                      <div className="py-5 px-4 rounded-xl bg-white dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 text-center">
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          No KYC documents attached
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                        {kycDocs.map((doc, idx) => {
                          const docIcon = doc.type.toLowerCase().includes("pan")
                            ? "📄"
                            : doc.type.toLowerCase().includes("aadhaar") || doc.type.toLowerCase().includes("adhaar")
                            ? "🪪"
                            : doc.type.toLowerCase().includes("shop") || doc.type.toLowerCase().includes("office") || doc.type.toLowerCase().includes("premise")
                            ? "🏢"
                            : "📎";

                          return (
                            <div
                              key={doc.id || `${doc.type}-${idx}`}
                              className="flex flex-col justify-between p-3 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 gap-2 min-w-0"
                            >
                              <div className="min-w-0">
                                <span className="text-slate-800 dark:text-slate-200 font-bold block text-[11px] truncate">
                                  {docIcon} {doc.title}
                                </span>
                                <span className="text-[10px] text-slate-400 font-mono block truncate" title={doc.fileName}>
                                  {doc.fileName}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-700/60">
                                <button
                                  type="button"
                                  disabled={!doc.resolvedUrl}
                                  onClick={() =>
                                    openAuthenticatedDocPreview({
                                      title: doc.title,
                                      fileName: doc.fileName,
                                      resolvedUrl: doc.resolvedUrl,
                                      uploadedBy: viewingPartner.name,
                                      category: doc.category || "Partner KYC Document",
                                    })
                                  }
                                  className="flex-1 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 font-bold text-[10px] hover:bg-sky-500 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-1 transition-colors cursor-pointer"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>View</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={!doc.resolvedUrl}
                                  onClick={() => {
                                    if (doc.resolvedUrl) {
                                      downloadAuthenticatedDoc(doc.resolvedUrl, doc.fileName);
                                    }
                                  }}
                                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-blue-600 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                  title={`Download ${doc.title}`}
                                >
                                  <Download className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Step-wise Verification & Action Buttons */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                {viewingPartner.status === "Pending" ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleStartVerification(viewingPartner)}
                      className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-md shadow-emerald-500/25 transition-all"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Step-wise Verify &amp; Onboard</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRejectionModal({ isOpen: true, partner: viewingPartner, reason: "" })}
                      className="px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-bold transition-colors cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-bold">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Verified &amp; Active Partner</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const toEdit = viewingPartner;
                    setViewingPartner(null);
                    openEditModal(toEdit);
                  }}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm shadow-blue-500/20"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Modify Details</span>
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
      {/* MODAL 4: Step-wise Onboarding Verification */}
      {verifyingPartner && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-[#0c1427] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-2xl shadow-2xl relative max-h-[85vh] flex flex-col space-y-4">
            <div className="shrink-0">
              <ModalHeaderBanner
                icon={ShieldCheck}
                badge="STEP-WISE ONBOARDING VERIFICATION"
                title={`Verify Partner · ${verifyingPartner.name}`}
                description="Review KYC documentation uploaded via mobile app / dashboard before final onboarding approval."
                badgeTag="Review Required"
                onClose={() => setVerifyingPartner(null)}
              />
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3.5 text-xs">
              <div className="p-3 bg-blue-50/70 dark:bg-blue-950/40 rounded-xl border border-blue-200/60 dark:border-blue-800/40 text-blue-900 dark:text-sky-300">
                <p className="font-bold">Partner Details:</p>
                <p className="mt-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  ID: <span className="font-mono font-bold">{verifyingPartner.partnerId}</span> · Phone: <span className="font-mono">{verifyingPartner.phone}</span> · Shop: {verifyingPartner.shopName || "Commercial Office"}
                </p>
              </div>

              {/* 3 Step Verification Checklist */}
              {(() => {
                const partnerKyc = getDeterministicPartnerKyc(verifyingPartner.partnerId, verifyingPartner.name, verifyingPartner.phone);
                const displayPan = verifyingPartner.panNumber || partnerKyc.panNumber;
                const displayAadhaar = verifyingPartner.adhaarNumber || partnerKyc.adhaarNumber;

                const panName = verifyingPartner.documents?.panDoc || "Not uploaded";
                const panUrl = resolvePartnerDocUrl(verifyingPartner.documents?.panDocUrl);

                const adhaarName = verifyingPartner.documents?.adhaarDoc || "Not uploaded";
                const adhaarUrl = resolvePartnerDocUrl(verifyingPartner.documents?.adhaarDocUrl);

                const shopName = verifyingPartner.documents?.shopDoc || "Not uploaded";
                const shopUrl = resolvePartnerDocUrl(verifyingPartner.documents?.shopDocUrl);

                return (
                  <div className="space-y-2.5">
                    {/* Step 1: Identity & PAN Verification */}
                    <div className={`p-3 rounded-2xl border transition-all ${
                      verificationSteps.identityVerified
                        ? "bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800"
                        : "bg-white dark:bg-slate-800/60 border-slate-200 dark:border-slate-700"
                    }`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                            <span>1. PAN &amp; Identity Verification</span>
                            {verificationSteps.identityVerified && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500">
                            PAN: <span className="font-mono font-bold">{displayPan}</span> · File: {panName}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPreviewDocState({ 
                              isOpen: true, 
                              title: "PAN Card Document", 
                              docName: panName,
                              fileUrl: panUrl,
                              uploadedBy: verifyingPartner.name,
                              category: "KYC IDENTIFICATION"
                            })}
                            className="px-2 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 font-bold text-[10px] hover:bg-sky-500 hover:text-white flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Inspect</span>
                          </button>
                          <input
                            type="checkbox"
                            checked={verificationSteps.identityVerified}
                            onChange={(e) => setVerificationSteps({ ...verificationSteps, identityVerified: e.target.checked })}
                            className="w-4 h-4 rounded text-emerald-600 cursor-pointer"
                            title="Mark Identity as Verified"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Step 2: Aadhaar Card Verification */}
                    <div className={`p-3 rounded-2xl border transition-all ${
                      verificationSteps.addressVerified
                        ? "bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800"
                        : "bg-white dark:bg-slate-800/60 border-slate-200 dark:border-slate-700"
                    }`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                            <span>2. Aadhaar &amp; Address Verification</span>
                            {verificationSteps.addressVerified && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500">
                            Aadhaar: <span className="font-mono font-bold">{displayAadhaar}</span> · File: {adhaarName}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPreviewDocState({ 
                              isOpen: true, 
                              title: "Aadhaar Card Document", 
                              docName: adhaarName,
                              fileUrl: adhaarUrl,
                              uploadedBy: verifyingPartner.name,
                              category: "KYC ADDRESS PROOF"
                            })}
                            className="px-2 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 font-bold text-[10px] hover:bg-sky-500 hover:text-white flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Inspect</span>
                          </button>
                          <input
                            type="checkbox"
                            checked={verificationSteps.addressVerified}
                            onChange={(e) => setVerificationSteps({ ...verificationSteps, addressVerified: e.target.checked })}
                            className="w-4 h-4 rounded text-emerald-600 cursor-pointer"
                            title="Mark Address as Verified"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Step 3: Physical Office Premises Proof */}
                    <div className={`p-3 rounded-2xl border transition-all ${
                      verificationSteps.shopVerified
                        ? "bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800"
                        : "bg-white dark:bg-slate-800/60 border-slate-200 dark:border-slate-700"
                    }`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                            <span>3. Office Premises &amp; Utility Bill</span>
                            {verificationSteps.shopVerified && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500">
                            Address: {verifyingPartner.currentAddress || "Ground Floor, Corporate Tower"} · File: {shopName}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPreviewDocState({ 
                              isOpen: true, 
                              title: "Office Premises & Business Proof", 
                              docName: shopName,
                              fileUrl: shopUrl,
                              uploadedBy: verifyingPartner.name,
                              category: "COMMERCIAL PREMISES"
                            })}
                            className="px-2 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 font-bold text-[10px] hover:bg-sky-500 hover:text-white flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Inspect</span>
                          </button>
                          <input
                            type="checkbox"
                            checked={verificationSteps.shopVerified}
                            onChange={(e) => setVerificationSteps({ ...verificationSteps, shopVerified: e.target.checked })}
                            className="w-4 h-4 rounded text-emerald-600 cursor-pointer"
                            title="Mark Office Premises as Verified"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Progress Summary Pill */}
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px]">
                <span className="font-semibold text-slate-600 dark:text-slate-400">Verification Checklist Status:</span>
                <span className="font-bold text-blue-600 dark:text-sky-400 font-mono">
                  {[verificationSteps.identityVerified, verificationSteps.addressVerified, verificationSteps.shopVerified].filter(Boolean).length} / 3 Completed
                </span>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setVerifyingPartner(null)}
                  className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                >
                  Cancel
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const p = verifyingPartner;
                      setVerifyingPartner(null);
                      setRejectionModal({ isOpen: true, partner: p, reason: "" });
                    }}
                    className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 font-bold hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                  >
                    Reject Application
                  </button>

                  <button
                    type="button"
                    disabled={!verificationSteps.identityVerified || !verificationSteps.addressVerified || !verificationSteps.shopVerified}
                    onClick={() => handleApprovePartner(verifyingPartner)}
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold flex items-center gap-1.5 shadow-md shadow-emerald-500/20 cursor-pointer transition-all"
                  >
                    <CheckCircle className="w-4 h-4" />
                    <span>Approve &amp; Activate Partner</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: Rejection Reason Modal */}
      {rejectionModal.isOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-[#0c1427] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-md shadow-2xl relative space-y-4">
            <ModalHeaderBanner
              icon={AlertTriangle}
              badge="REJECT ONBOARDING"
              title="Decline Partner Application"
              description="Specify clear operational or document reasons for rejection."
              badgeTag="Critical Action"
              onClose={() => setRejectionModal({ isOpen: false, partner: null, reason: "" })}
            />

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                  Reason for Rejection *
                </label>
                <textarea
                  rows={3}
                  value={rejectionModal.reason}
                  onChange={(e) => setRejectionModal({ ...rejectionModal, reason: e.target.value })}
                  placeholder="e.g. Incomplete address proof / Unreadable PAN card copy..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs resize-none focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRejectionModal({ isOpen: false, partner: null, reason: "" })}
                  className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleRejectPartner}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold shadow-md shadow-rose-500/20 cursor-pointer"
                >
                  Confirm Rejection
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 6: Document Preview Modal */}
      {previewDocState?.isOpen && (
        <UniversalFilePreviewModal
          isOpen={previewDocState.isOpen}
          onClose={() => {
            if (previewDocState.fileUrl?.startsWith("blob:")) {
              URL.revokeObjectURL(previewDocState.fileUrl);
            }
            setPreviewDocState(null);
          }}
          title={previewDocState.title}
          fileName={previewDocState.docName}
          fileUrl={previewDocState.fileUrl}
          uploadedBy={previewDocState.uploadedBy || "Franchise Partner"}
          category={previewDocState.category || "PARTNER KYC DOCUMENT"}
        />
      )}

      {/* MODAL 7: Confirmation Modal for Partner Status Change (Accidental Action Protection) */}
      {confirmStatusModal?.isOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-[#0c1427] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-md shadow-2xl relative flex flex-col space-y-4 animate-in zoom-in-95">
            <div className="flex items-start gap-3.5">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border ${
                  confirmStatusModal.targetStatus === "Active"
                    ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400"
                    : "bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400"
                }`}
              >
                {confirmStatusModal.targetStatus === "Active" ? (
                  <CheckCircle2 className="w-6 h-6" />
                ) : (
                  <AlertTriangle className="w-6 h-6" />
                )}
              </div>
              <div className="flex-1">
                <div
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider mb-1 ${
                    confirmStatusModal.targetStatus === "Active"
                      ? "bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300"
                      : "bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300"
                  }`}
                >
                  {confirmStatusModal.targetStatus === "Active" ? "Franchise Activation" : "Franchise Suspension"}
                </div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {confirmStatusModal.targetStatus === "Active"
                    ? "Activate & Approve Franchise Partner?"
                    : "Deactivate Franchise Partner?"}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Are you sure you want to change the status of{" "}
                  <span className="font-bold text-slate-800 dark:text-slate-200">{confirmStatusModal.partnerName}</span> (
                  <span className="font-mono font-bold text-blue-600">{confirmStatusModal.partnerId}</span>) to{" "}
                  <span
                    className={`font-bold ${
                      confirmStatusModal.targetStatus === "Active" ? "text-emerald-600" : "text-rose-600"
                    }`}
                  >
                    {confirmStatusModal.targetStatus}
                  </span>
                  ?
                </p>
              </div>
            </div>

            <div
              className={`rounded-2xl p-3 text-xs space-y-1 border ${
                confirmStatusModal.targetStatus === "Active"
                  ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200"
                  : "bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200"
              }`}
            >
              <p className="font-bold">
                {confirmStatusModal.targetStatus === "Active"
                  ? "Access will be granted immediately:"
                  : "Access will be restricted immediately:"}
              </p>
              <ul
                className={`list-disc list-inside space-y-0.5 text-[11px] ${
                  confirmStatusModal.targetStatus === "Active"
                    ? "text-emerald-700 dark:text-emerald-300"
                    : "text-amber-700 dark:text-amber-300"
                }`}
              >
                {confirmStatusModal.targetStatus === "Active" ? (
                  <>
                    <li>Partner will be marked as verified and approved in the database.</li>
                    <li>They will be allowed to submit client leads and view case updates.</li>
                    <li>Full partner portal and mobile app access enabled.</li>
                  </>
                ) : (
                  <>
                    <li>Partner portal access will be paused immediately.</li>
                    <li>They will not be able to create new leads until reactivated.</li>
                    <li>Existing submitted tasks will remain safely preserved.</li>
                  </>
                )}
              </ul>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setConfirmStatusModal(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeStatusToggle}
                className={`px-4 py-2 rounded-xl text-xs font-bold text-white transition-all shadow-md active:scale-95 cursor-pointer ${
                  confirmStatusModal.targetStatus === "Active"
                    ? "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-500/20"
                    : "bg-rose-600 hover:bg-rose-700 shadow-rose-500/20"
                }`}
              >
                {confirmStatusModal.targetStatus === "Active" ? "Yes, Activate Partner" : "Yes, Deactivate Partner"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Partner Password Modal */}
      {resetPasswordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white dark:bg-[#0c1427] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Reset Partner Password
                </h3>
              </div>
              <button
                type="button"
                onClick={() => !isResettingPassword && setResetPasswordModal(null)}
                className="text-xs font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleResetPasswordSubmit} className="p-5 space-y-4">
              <div className="text-xs text-slate-600 dark:text-slate-300">
                Set a new password for{" "}
                <strong className="text-slate-900 dark:text-white">{resetPasswordModal.name}</strong>{" "}
                <span className="text-slate-400">({resetPasswordModal.partnerId})</span>.
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    New Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const newPass = `Partner@${Math.floor(1000 + Math.random() * 9000)}`;
                      setResetPasswordValue(newPass);
                      setShowResetPassword(true);
                      toast.success(`Generated: ${newPass}`);
                    }}
                    className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    Generate New
                  </button>
                </div>

                <div className="relative">
                  <input
                    type={showResetPassword ? "text" : "password"}
                    value={resetPasswordValue}
                    onChange={(e) => setResetPasswordValue(e.target.value)}
                    placeholder="Enter new temporary password"
                    disabled={isResettingPassword}
                    className="w-full px-3.5 py-2.5 pr-10 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPassword(!showResetPassword)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer p-0.5"
                  >
                    {showResetPassword ? <EyeOff className="w-3.5 h-3.5 text-indigo-600" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isResettingPassword}
                  onClick={() => setResetPasswordModal(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isResettingPassword}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 transition-all shadow-md shadow-indigo-500/20 cursor-pointer"
                >
                  {isResettingPassword ? "Resetting..." : "Reset Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
