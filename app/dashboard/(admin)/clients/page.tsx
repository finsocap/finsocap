"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { 
  Users, UserPlus, Search, Phone, Building2, CheckCircle2, 
  Clock, ShieldCheck, X, FileText, ArrowRight, Sparkles, Filter, RotateCcw,
  Edit3, Save
} from "lucide-react";
import { useCrmStore, ClientModel, TaskModel } from "@/lib/crmStore";
import { clientCrmService } from "@/lib/api/clientCrmService";
import { ClientMetrics } from "@/types/api";
import AnimatedCounter from "@/components/Global/AnimatedCounter";
import ClientsInfographic from "@/components/Charts/ClientsInfographic";
import PageBanner from "@/components/Dashboard/PageBanner";
import { useToast } from "@/components/Global/ToastNotification";
import ModalHeaderBanner from "@/components/Dashboard/ModalHeaderBanner";
import { formatName, formatIndianPhoneNumber, normalizePhoneForBackend, toTitleCase } from "@/lib/formatters";
import { PhoneInput } from "@/components/Global/PhoneInput";
import { NameInput } from "@/components/Global/NameInput";
import ClientVaultModal from "@/components/Dashboard/ClientVaultModal";
import TaskIdBadge from "@/components/Dashboard/TaskIdBadge";
import { sortByNewest } from "@/lib/sortHelper";
import Pagination from "@/components/Dashboard/Pagination";

const statuses = [
  "Pending",
  "In Progress",
  "Sent for Review",
  "Pending from Client",
  "Pending from Department",
  "Completed",
  "Cancelled",
];

export default function ClientsPage() {
  const router = useRouter();
  const toast = useToast();
  const { allClients, tasks, addClient, updateClient } = useCrmStore();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [kpiFilter, setKpiFilter] = useState<"ALL" | "ACTIVE_CASES" | "COMPLETED_SERVICES" | "PARTNER_REFERRED">("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;
  const [clientMetrics, setClientMetrics] = useState<ClientMetrics | null>(null);
  const [userRole, setUserRole] = useState<string>("ADMIN");
  const [currentUser, setCurrentUser] = useState<any>(null);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("finsocap_user_session");
      if (stored) {
        const parsed = JSON.parse(stored);
        const role = (parsed?.user?.role || parsed?.role || "ADMIN").toUpperCase();
        setUserRole(role);
        setCurrentUser(parsed?.user || parsed);
      }
    } catch (e) {}
  }, []);

  useEffect(() => {
    async function loadClientMetrics() {
      try {
        const res = await clientCrmService.getMetrics();
        if (res.success && res.data) {
          setClientMetrics(res.data);
        }
      } catch (e) {
        console.warn("Client metrics load fallback:", e);
      }
    }
    loadClientMetrics();
  }, []);

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedClientHistory, setSelectedClientHistory] = useState<string | null>(null);
  const [selectedVaultClient, setSelectedVaultClient] = useState<ClientModel | null>(null);

  // New Client Form state
  const [formName, setFormName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formBusiness, setFormBusiness] = useState("");
  const [formPartner, setFormPartner] = useState("Direct");

  // Edit Client State
  const [editingClient, setEditingClient] = useState<ClientModel | null>(null);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editBusiness, setEditBusiness] = useState("");
  const [editPartner, setEditPartner] = useState("");
  const [editStatus, setEditStatus] = useState("");

  const showToast = (msg: string) => {
    toast.success(msg, "Success!");
  };

  // Scoped tasks for operational roles (Staff, Specialist, Executive)
  const scopedTasks = useMemo(() => {
    const isOp = ["STAFF", "SPECIALIST", "EXECUTIVE"].includes(userRole);
    if (!isOp) return tasks;

    const userName = (currentUser?.name || "").toLowerCase().trim();
    const userEmail = (currentUser?.email || "").toLowerCase().trim();
    const userId = String(currentUser?.id || "").trim();

    return tasks.filter((t) => {
      const taskAssignee = (t.assignee || "").toLowerCase().trim();
      const taskAssigneeId = String(t.assigneeId || "").trim();
      return (
        (userId && taskAssigneeId && userId === taskAssigneeId) ||
        (userName && taskAssignee.includes(userName)) ||
        (userEmail && taskAssignee.includes(userEmail)) ||
        (userName && userName.includes(taskAssignee))
      );
    });
  }, [tasks, userRole, currentUser]);

  // Scoped clients for operational roles (Staff, Specialist, Executive)
  const scopedClients = useMemo(() => {
    const isOp = ["STAFF", "SPECIALIST", "EXECUTIVE"].includes(userRole);
    if (!isOp) return allClients;

    const userClientNames = new Set<string>();
    const userClientPhones = new Set<string>();
    const directTaskClients: ClientModel[] = [];

    scopedTasks.forEach((t) => {
      if (t.client) {
        userClientNames.add(t.client.toLowerCase().trim());
      }
      if (t.phone) {
        userClientPhones.add(t.phone.trim());
      }
    });

    // 1. Match from allClients list
    const matchedFromAll = allClients.filter((c) => {
      const cName = (c.name || "").toLowerCase().trim();
      const cPhone = (c.phone || "").trim();
      return userClientNames.has(cName) || (cPhone && userClientPhones.has(cPhone));
    });

    const seenIds = new Set(matchedFromAll.map(c => c.name.toLowerCase()));

    // 2. Synthesize clients directly from scoped tasks if not present in allClients
    scopedTasks.forEach((t) => {
      const key = (t.client || "").toLowerCase().trim();
      if (key && !seenIds.has(key)) {
        seenIds.add(key);
        directTaskClients.push({
          id: `task-client-${t.id}`,
          name: t.client,
          phone: t.phone || "",
          business: t.business || t.client,
          partner: t.partner || "Direct",
          tasks: 1,
          last: t.date || "Active",
          status: t.status === "Completed" ? "Completed" : "Active",
        });
      }
    });

    return [...matchedFromAll, ...directTaskClients];
  }, [allClients, scopedTasks, userRole]);

  // KPIs - Strictly calculated on scopedTasks / scopedClients for current staff user
  const totalClients = scopedClients.length;
  const activeCases = scopedTasks.filter((t) => !["Completed", "Cancelled"].includes(t.status)).length;
  const completedServices = scopedTasks.filter((t) => t.status === "Completed").length;
  const partnerReferred = scopedClients.filter((c) => c.partner && c.partner.toLowerCase() !== "direct").length;

  // Filtered Clients
  const filteredClients = useMemo(() => {
    // Collect client names having active tasks / completed tasks
    const activeClientsSet = new Set<string>();
    const completedClientsSet = new Set<string>();

    scopedTasks.forEach((t) => {
      const cName = (t.client || "").toLowerCase().trim();
      if (!cName) return;
      if (!["Completed", "Cancelled"].includes(t.status)) {
        activeClientsSet.add(cName);
      }
      if (t.status === "Completed") {
        completedClientsSet.add(cName);
      }
    });

    const list = scopedClients.filter((c) => {
      const cName = (c.name || "").toLowerCase().trim();

      // KPI Interactive Filter
      if (kpiFilter === "ACTIVE_CASES" && !activeClientsSet.has(cName)) return false;
      if (kpiFilter === "COMPLETED_SERVICES" && !completedClientsSet.has(cName)) return false;
      if (kpiFilter === "PARTNER_REFERRED" && (!c.partner || c.partner.toLowerCase() === "direct")) return false;

      // Status Filter
      if (statusFilter !== "ALL" && (c.status || "").toLowerCase() !== statusFilter.toLowerCase()) return false;

      // Search Query
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        return (
          (c.name || "").toLowerCase().includes(q) ||
          (c.phone || "").toLowerCase().includes(q) ||
          (c.business || "").toLowerCase().includes(q) ||
          (c.partner || "").toLowerCase().includes(q)
        );
      }
      return true;
    });

    return sortByNewest(list);
  }, [scopedClients, scopedTasks, search, statusFilter, kpiFilter]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, kpiFilter]);

  const totalPages = Math.ceil(filteredClients.length / itemsPerPage) || 1;
  const paginatedClients = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredClients.slice(start, start + itemsPerPage);
  }, [filteredClients, currentPage, itemsPerPage]);

  // Tasks for selected client history
  const clientHistoryTasks = useMemo(() => {
    if (!selectedClientHistory) return [];
    return tasks.filter((t) => t.client.toLowerCase() === selectedClientHistory.toLowerCase());
  }, [selectedClientHistory, tasks]);

  const handleAddClientSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formPhone.trim()) return;

    const normalizedName = formatName(formName);
    const normalizedPhone = formatIndianPhoneNumber(formPhone);

    addClient({
      name: normalizedName,
      phone: normalizedPhone,
      business: formatName(formBusiness) || "—",
      partner: formatName(formPartner) || "Direct",
    });

    setFormName("");
    setFormPhone("");
    setFormBusiness("");
    setFormPartner("Direct");
    setIsAddModalOpen(false);
    showToast(`Client "${normalizedName}" added successfully.`);
  };

  const openEditClient = (client: ClientModel) => {
    setEditingClient(client);
    setEditName(formatName(client.name));
    setEditPhone(formatIndianPhoneNumber(client.phone));
    setEditBusiness(client.business);
    setEditPartner(client.partner);
    setEditStatus(client.status);
  };

  const handleEditClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClient || !editName.trim()) return;

    const normalizedName = formatName(editName);
    const normalizedPhone = formatIndianPhoneNumber(editPhone);

    updateClient(editingClient.name, {
      name: normalizedName,
      phone: normalizedPhone,
      business: formatName(editBusiness),
      partner: formatName(editPartner),
      status: editStatus,
    });

    showToast(`Client "${normalizedName}" updated successfully.`);
    setEditingClient(null);
  };

  const formatStatusDisplay = (status: string) => {
    if (!status) return "Pending";
    const cleaned = status.replace(/_/g, " ").trim();
    return toTitleCase(cleaned);
  };

  const getStatusBadge = (status: string) => {
    const s = (status || "").toLowerCase().replace(/_/g, " ").trim();
    switch (s) {
      case "active":
      case "completed":
      case "converted":
        return "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800";
      case "in progress":
      case "assigned":
        return "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-sky-400 border border-blue-200 dark:border-blue-800";
      case "sent for review":
      case "under review":
      case "see full review":
        return "bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-400 border border-purple-200 dark:border-purple-800";
      case "pending from client":
        return "bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-400 border border-orange-200 dark:border-orange-800";
      case "pending from department":
        return "bg-yellow-50 text-yellow-800 dark:bg-yellow-950/60 dark:text-yellow-400 border border-yellow-200 dark:border-yellow-800";
      case "draft":
        return "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400 border border-amber-200 dark:border-amber-800";
      case "pending":
      case "cancelled":
        return "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400 border border-rose-200 dark:border-rose-800";
      default:
        return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700";
    }
  };

  return (
    <div className="space-y-6 pb-20">
      {/* 1. Executive Branded Command Banner (Signature Finsocap Glassmorphic Gradient) */}
      <PageBanner
        icon={Users}
        badge="Finsocap CRM Directory"
        badgeMeta="Enterprise Client Ecosystem & KYC"
        title="Clients Directory"
        description="Comprehensive customer profiles, compliance portfolios, business entities and engagement history."
        bottomMeta={`${allClients.length} Verified Client Accounts • 100% KYC Compliant`}
        actions={
          !["STAFF", "SPECIALIST", "EXECUTIVE"].includes(userRole) ? (
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="btn-primary-vibrant text-xs py-2.5 px-4 cursor-pointer flex items-center gap-2 shadow-md shadow-blue-500/25"
            >
              <UserPlus className="w-4 h-4" />
              <span>Add Client</span>
            </button>
          ) : undefined
        }
      />

      {/* Client Enterprise Constitution & Retention Infographic */}
      <ClientsInfographic 
        metrics={["STAFF", "SPECIALIST", "EXECUTIVE"].includes(userRole) ? null : clientMetrics} 
        clients={scopedClients} 
      />

      {/* 2. 4 Stat Cards (Clickable Interactive KPI Filters with Vibrant Active Colors) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Clients */}
        <button
          type="button"
          onClick={() => setKpiFilter("ALL")}
          className={`p-5 rounded-2xl flex items-center gap-4 text-left transition-all duration-200 cursor-pointer select-none active:scale-[0.98] ${
            kpiFilter === "ALL"
              ? "bg-blue-50/90 dark:bg-blue-950/50 border-2 border-blue-600 shadow-md shadow-blue-500/20"
              : "bg-white dark:bg-[#0c1427] border border-slate-200/90 dark:border-slate-800 hover:border-slate-300 shadow-xs"
          }`}
        >
          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-bold text-lg shrink-0 transition-colors shadow-xs ${
            kpiFilter === "ALL"
              ? "bg-blue-600 text-white shadow-md shadow-blue-600/30"
              : "bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-sky-400"
          }`}>
            ♟
          </div>
          <div>
            <p className={`text-[11px] font-bold uppercase tracking-wider ${
              kpiFilter === "ALL" ? "text-blue-700 dark:text-sky-300 font-black" : "text-slate-400"
            }`}>
              Total Clients
            </p>
            <p className={`text-2xl font-black mt-0.5 ${
              kpiFilter === "ALL" ? "text-blue-950 dark:text-white" : "text-slate-900 dark:text-white"
            }`}>
              <AnimatedCounter value={totalClients} />
            </p>
          </div>
        </button>

        {/* Card 2: Active Cases */}
        <button
          type="button"
          onClick={() => setKpiFilter(kpiFilter === "ACTIVE_CASES" ? "ALL" : "ACTIVE_CASES")}
          className={`p-5 rounded-2xl flex items-center gap-4 text-left transition-all duration-200 cursor-pointer select-none active:scale-[0.98] ${
            kpiFilter === "ACTIVE_CASES"
              ? "bg-sky-50/90 dark:bg-sky-950/50 border-2 border-sky-500 shadow-md shadow-sky-500/20"
              : "bg-white dark:bg-[#0c1427] border border-slate-200/90 dark:border-slate-800 hover:border-slate-300 shadow-xs"
          }`}
        >
          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-bold text-lg shrink-0 transition-colors shadow-xs ${
            kpiFilter === "ACTIVE_CASES"
              ? "bg-sky-500 text-white shadow-md shadow-sky-500/30"
              : "bg-sky-100 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400"
          }`}>
            ☑
          </div>
          <div>
            <p className={`text-[11px] font-bold uppercase tracking-wider ${
              kpiFilter === "ACTIVE_CASES" ? "text-sky-700 dark:text-sky-300 font-black" : "text-slate-400"
            }`}>
              Active Cases
            </p>
            <p className={`text-2xl font-black mt-0.5 ${
              kpiFilter === "ACTIVE_CASES" ? "text-sky-950 dark:text-white" : "text-slate-900 dark:text-white"
            }`}>
              <AnimatedCounter value={activeCases} />
            </p>
          </div>
        </button>

        {/* Card 3: Completed Services */}
        <button
          type="button"
          onClick={() => setKpiFilter(kpiFilter === "COMPLETED_SERVICES" ? "ALL" : "COMPLETED_SERVICES")}
          className={`p-5 rounded-2xl flex items-center gap-4 text-left transition-all duration-200 cursor-pointer select-none active:scale-[0.98] ${
            kpiFilter === "COMPLETED_SERVICES"
              ? "bg-emerald-50/90 dark:bg-emerald-950/50 border-2 border-emerald-500 shadow-md shadow-emerald-500/20"
              : "bg-white dark:bg-[#0c1427] border border-slate-200/90 dark:border-slate-800 hover:border-slate-300 shadow-xs"
          }`}
        >
          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-bold text-lg shrink-0 transition-colors shadow-xs ${
            kpiFilter === "COMPLETED_SERVICES"
              ? "bg-emerald-500 text-white shadow-md shadow-emerald-500/30"
              : "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400"
          }`}>
            ✓
          </div>
          <div>
            <p className={`text-[11px] font-bold uppercase tracking-wider ${
              kpiFilter === "COMPLETED_SERVICES" ? "text-emerald-700 dark:text-emerald-300 font-black" : "text-slate-400"
            }`}>
              Completed Services
            </p>
            <p className={`text-2xl font-black mt-0.5 ${
              kpiFilter === "COMPLETED_SERVICES" ? "text-emerald-950 dark:text-white" : "text-slate-900 dark:text-white"
            }`}>
              <AnimatedCounter value={completedServices} />
            </p>
          </div>
        </button>

        {/* Card 4: Partner Referred */}
        <button
          type="button"
          onClick={() => setKpiFilter(kpiFilter === "PARTNER_REFERRED" ? "ALL" : "PARTNER_REFERRED")}
          className={`p-5 rounded-2xl flex items-center gap-4 text-left transition-all duration-200 cursor-pointer select-none active:scale-[0.98] ${
            kpiFilter === "PARTNER_REFERRED"
              ? "bg-purple-50/90 dark:bg-purple-950/50 border-2 border-purple-500 shadow-md shadow-purple-500/20"
              : "bg-white dark:bg-[#0c1427] border border-slate-200/90 dark:border-slate-800 hover:border-slate-300 shadow-xs"
          }`}
        >
          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-bold text-lg shrink-0 transition-colors shadow-xs ${
            kpiFilter === "PARTNER_REFERRED"
              ? "bg-purple-600 text-white shadow-md shadow-purple-600/30"
              : "bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400"
          }`}>
            ♧
          </div>
          <div>
            <p className={`text-[11px] font-bold uppercase tracking-wider ${
              kpiFilter === "PARTNER_REFERRED" ? "text-purple-700 dark:text-purple-300 font-black" : "text-slate-400"
            }`}>
              Partner Referred
            </p>
            <p className={`text-2xl font-black mt-0.5 ${
              kpiFilter === "PARTNER_REFERRED" ? "text-purple-950 dark:text-white" : "text-slate-900 dark:text-white"
            }`}>
              <AnimatedCounter value={partnerReferred} />
            </p>
          </div>
        </button>
      </div>

      {/* 3. Filters Bar */}
      <div className="p-3.5 bg-white dark:bg-[#0c1427] rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search client, business, phone or partner…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>

        <div className="w-full sm:w-48">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none cursor-pointer"
          >
            <option value="ALL">All Status</option>
            {statuses.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        {(search || statusFilter !== "ALL") && (
          <button
            onClick={() => {
              setSearch("");
              setStatusFilter("ALL");
            }}
            className="btn-gold-vibrant text-xs py-2 px-3.5 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        )}
      </div>

      {/* 4. Clients Table */}
      <div className="card-luxury overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-bold text-slate-400 bg-slate-50/60 dark:bg-slate-900/60">
                <th className="py-3.5 px-5">Client</th>
                <th className="py-3.5 px-5">Phone</th>
                <th className="py-3.5 px-5">Business</th>
                <th className="py-3.5 px-5">Partner</th>
                <th className="py-3.5 px-5 text-center">Service Cases</th>
                <th className="py-3.5 px-5">Latest Status</th>
                <th className="py-3.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
              {filteredClients.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    No clients match this search.
                  </td>
                </tr>
              ) : (
                paginatedClients.map((client) => (
                  <tr key={client.name} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="py-3.5 px-5">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {toTitleCase(client.name)}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 font-mono text-slate-600 dark:text-slate-400">
                      {client.phone}
                    </td>
                    <td className="py-3.5 px-5 font-semibold text-slate-800 dark:text-slate-200">
                      {toTitleCase(client.business)}
                    </td>
                    <td className="py-3.5 px-5 text-slate-600 dark:text-slate-400">
                      {toTitleCase(client.partner)}
                    </td>
                    <td className="py-3.5 px-5 text-center">
                      <span className="inline-block px-2.5 py-0.5 rounded-full font-black text-xs bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-sky-300">
                        {client.tasks}
                      </span>
                    </td>
                    <td className="py-3.5 px-5">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-bold text-[10px] ${getStatusBadge(client.status)}`}>
                        <span className="w-1.5 h-1.5 rounded-full bg-current" />
                        {formatStatusDisplay(client.status)}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => setSelectedVaultClient(client)}
                          className="px-2.5 py-1 rounded-lg text-xs font-bold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 transition-all shadow-xs cursor-pointer inline-flex items-center gap-1 active:scale-95"
                          title="Open Encrypted Client Vault & Documents"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Vault & Docs</span>
                        </button>
                        {!["STAFF", "SPECIALIST", "EXECUTIVE"].includes(userRole) && (
                          <button
                            onClick={() => openEditClient(client)}
                            className="px-2.5 py-1 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/80 hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950/50 dark:hover:text-sky-400 transition-colors cursor-pointer inline-flex items-center gap-1"
                          >
                            <Edit3 className="w-3 h-3" />
                            Edit
                          </button>
                        )}
                        <button
                          onClick={() => setSelectedClientHistory(client.name)}
                          className="px-3 py-1 rounded-lg text-xs font-bold text-blue-600 dark:text-sky-400 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/80 transition-colors cursor-pointer"
                        >
                          View history
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Dynamic 5-Items Pagination */}
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={filteredClients.length}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
        />
      </div>

      {/* Modal: Add Client */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-[#0c1427] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-2xl shadow-2xl relative max-h-[85vh] flex flex-col space-y-4">
            <div className="shrink-0">
              <ModalHeaderBanner
                icon={UserPlus}
                badge="CRM ONBOARDING"
                title="Add New Client"
                description="Register direct or referral client profiles for business registrations and compliance."
                badgeTag="Client Dossier"
                onClose={() => setIsAddModalOpen(false)}
              />
            </div>

            <form onSubmit={handleAddClientSubmit} className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <NameInput
                  label="Client Name"
                  required
                  value={formName}
                  onChange={setFormName}
                  placeholder="e.g. Ramesh Kumar"
                />
                <PhoneInput
                  label="Mobile Number"
                  required
                  value={formPhone}
                  onChange={setFormPhone}
                  placeholder="+91 99530 65623"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Business Name
                  </label>
                  <input
                    type="text"
                    value={formBusiness}
                    onChange={(e) => setFormBusiness(e.target.value)}
                    onBlur={() => setFormBusiness(formatName(formBusiness))}
                    placeholder="e.g. Shri Foods"
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <NameInput
                  label="Partner Name"
                  value={formPartner}
                  onChange={setFormPartner}
                  placeholder="e.g. Rahul Jha or Direct"
                  isBusinessName={true}
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary-vibrant text-xs py-2.5 px-5 cursor-pointer"
                >
                  Save Client
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Client History */}
      {selectedClientHistory && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-[#0c1427] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-2xl shadow-2xl relative max-h-[85vh] flex flex-col space-y-4">
            <div className="shrink-0">
              <ModalHeaderBanner
                icon={Clock}
                badge="SERVICE AUDIT TRAIL"
                title={`Client History · ${selectedClientHistory}`}
                description="All statutory service applications, progress history, and milestone logs for this customer."
                badgeTag="Audit Trail"
                onClose={() => setSelectedClientHistory(null)}
              />
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto pr-1">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-bold text-slate-400 bg-slate-50/60 dark:bg-slate-900/60">
                    <th className="py-2.5 px-4">Task ID</th>
                    <th className="py-2.5 px-4">Service</th>
                    <th className="py-2.5 px-4">Business</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">Due Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                  {clientHistoryTasks.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        No service cases recorded for this client yet.
                      </td>
                    </tr>
                  ) : (
                    clientHistoryTasks.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <TaskIdBadge id={t.id} href={`/dashboard/tasks/${t.id}`} />
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                          {t.service}
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                          {t.business}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-bold text-[10px] ${getStatusBadge(t.status)}`}>
                            <span className="w-1.5 h-1.5 rounded-full bg-current" />
                            {formatStatusDisplay(t.status)}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-500 font-mono">
                          {t.due}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end pt-5 border-t border-slate-100 dark:border-slate-800 mt-5">
              <button
                onClick={() => setSelectedClientHistory(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Edit Client */}
      {editingClient && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-[#0c1427] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-2xl shadow-2xl relative max-h-[85vh] flex flex-col space-y-4">
            <div className="shrink-0">
              <ModalHeaderBanner
                icon={Edit3}
                badge="CLIENT PROFILE"
                title={`Edit Client · ${editingClient.name}`}
                description="Modify contact coordinates, registered firm or partner allocation."
                badgeTag="CRM Sync"
                onClose={() => setEditingClient(null)}
              />
            </div>

            <form onSubmit={handleEditClient} className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <NameInput
                  label="Client Name"
                  required
                  value={editName}
                  onChange={setEditName}
                />
                <PhoneInput
                  label="Mobile Number"
                  required
                  value={editPhone}
                  onChange={setEditPhone}
                  placeholder="+91 99530 65623"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Business Name
                  </label>
                  <input
                    type="text"
                    value={editBusiness}
                    onChange={(e) => setEditBusiness(e.target.value)}
                    onBlur={() => setEditBusiness(formatName(editBusiness))}
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <NameInput
                  label="Partner Name"
                  value={editPartner}
                  onChange={setEditPartner}
                  isBusinessName={true}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Status
                </label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none cursor-pointer"
                >
                  <option value="New">New</option>
                  <option value="Active">Active</option>
                  <option value="Pending">Pending</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>

              <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingClient(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary-vibrant text-xs py-2.5 px-5 cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Client 360° Digital Master Vault & Documents */}
      {selectedVaultClient && (
        <ClientVaultModal
          client={selectedVaultClient}
          onClose={() => setSelectedVaultClient(null)}
        />
      )}
    </div>
  );
}
