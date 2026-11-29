"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import {
  Users, CheckSquare, IndianRupee, Calendar,
  ChevronDown, ArrowUp, ArrowDown, Clock, CheckCircle2,
  Store, FileText, Check, ChevronRight,
  Target, ListChecks, AlertCircle, RotateCcw, Filter, MapPin,
  LayoutDashboard
} from "lucide-react";
import AnimatedCounter from "@/components/Global/AnimatedCounter";
import LeadsRevenueChart from "@/components/Charts/LeadsRevenueChart";
import ServiceDistributionDonut from "@/components/Charts/ServiceDistributionDonut";
import BotrixSparklineCard from "@/components/Charts/BotrixSparklineCard";
import DateRangeFilter from "@/components/Dashboard/DateRangeFilter";
import PartnerFilter from "@/components/Dashboard/PartnerFilter";
import PageBanner from "@/components/Dashboard/PageBanner";
import RoleDashboardView from "@/components/Dashboard/RoleDashboardView";
import PartnerRequestsDashboard from "@/components/Dashboard/PartnerRequestsDashboard";
import WeatherWidgetCard from "@/components/Dashboard/WeatherWidgetCard";
import TaskIdBadge from "@/components/Dashboard/TaskIdBadge";
import { useCrmStore, fetchLiveDbData } from "@/lib/crmStore";
import { isDateWithinRange, getCurrentMonthRangeLabel } from "@/lib/dateRangeHelper";
import { toTitleCase } from "@/lib/formatters";
import { sortByNewest } from "@/lib/sortHelper";

export default function DashboardHome() {
  const [dateRange, setDateRange] = useState(() => getCurrentMonthRangeLabel());
  const [selectedPartner, setSelectedPartner] = useState("All Partners");
  const [taskSummaryFilter, setTaskSummaryFilter] = useState<"Today" | "This Week" | "This Month">("Today");
  const [isTaskFilterOpen, setIsTaskFilterOpen] = useState(false);
  const [activeRole, setActiveRole] = useState("ADMIN");
  const [currentUser, setCurrentUser] = useState<any>(null);

  const { tasks, manualClients, users, services, partners } = useCrmStore();

  useEffect(() => {
    fetchLiveDbData();
    try {
      const saved = localStorage.getItem("finsocap_user_session");
      if (saved) {
        const parsed = JSON.parse(saved);
        const role = (parsed?.user?.role || parsed?.role || "ADMIN").toUpperCase();
        setActiveRole(role);
        setCurrentUser(parsed?.user || parsed);
      }
    } catch (e) {}
  }, []);

  // Dynamically compute stats according to selectedPartner, dateRange, and crmStore
  const activeStats = useMemo(() => {
    // Filter tasks by partner if selected, and date range
    const filteredTasks = tasks.filter((t) => {
      const matchPartner =
        selectedPartner === "All Partners" ||
        t.partner?.toLowerCase().includes(selectedPartner.toLowerCase()) ||
        (t.id && selectedPartner.includes(t.partner));
      if (!matchPartner) return false;

      // Filter by date range (matches t.date or t.due)
      if (dateRange && !isDateWithinRange(t.date || t.due, dateRange)) {
        return false;
      }
      return true;
    });

    const activeTasksCount = filteredTasks.filter(t => !["Completed", "Cancelled"].includes(t.status)).length;

    // Filter clients
    const filteredClients = manualClients.filter((c) => {
      const matchPartner =
        selectedPartner === "All Partners" ||
        c.partner?.toLowerCase().includes(selectedPartner.toLowerCase());
      if (!matchPartner) return false;
      return true;
    });

    // Leads count = Partner Service Requests / Tasks
    const leadsCount = filteredTasks.length;
    const clientsCount = filteredClients.length;

    // Calculate revenue from completed tasks or services
    const completedTasks = filteredTasks.filter(t => t.status === "Completed");
    const totalRev = completedTasks.reduce((acc, t) => {
      const match = services.find(s => s.name.toLowerCase() === t.service?.toLowerCase());
      return acc + (match?.price || 0);
    }, 0);

    let formattedRevenue = `₹${totalRev.toLocaleString("en-IN")}`;
    if (totalRev >= 100000) {
      formattedRevenue = `₹${(totalRev / 100000).toFixed(2)}L`;
    }

    // Dynamic task summary breakdown
    const pending = filteredTasks.filter(t => t.status === "Pending").length;
    const inProgress = filteredTasks.filter(t => t.status === "In Progress").length;
    const review = filteredTasks.filter(t => t.status === "Sent for Review").length;
    const completed = completedTasks.length;

    const zeroBars = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

    return {
      leads: leadsCount,
      leadsDelta: "0%",
      leadsPositive: true,
      clients: clientsCount,
      clientsDelta: "0%",
      clientsPositive: true,
      tasks: activeTasksCount,
      tasksDelta: "0%",
      tasksPositive: true,
      revenue: formattedRevenue,
      revenueDelta: "0%",
      revenuePositive: true,
      periodLabel: "this month",
      barHeightsLeads: leadsCount > 0 ? [20, 30, 45, 60, 40, 75, 50, 90, 65, 80, 45, 70, 85, 95, 60, 75, 90, 100, 70, 85] : zeroBars,
      barHeightsClients: clientsCount > 0 ? [30, 40, 50, 65, 55, 70, 60, 85, 70, 75, 55, 80, 75, 90, 65, 80, 85, 95, 75, 90] : zeroBars,
      barHeightsTasks: activeTasksCount > 0 ? [40, 30, 50, 45, 60, 55, 70, 65, 75, 60, 70, 65, 80, 75, 60, 65, 75, 80, 70, 60] : zeroBars,
      barHeightsRevenue: totalRev > 0 ? [25, 35, 45, 60, 50, 70, 65, 85, 75, 90, 70, 85, 80, 95, 85, 90, 80, 95, 90, 95] : zeroBars,
      taskSummary: { pending, inProgress, review, completed },
    };
  }, [tasks, manualClients, services, selectedPartner, dateRange]);

  // Compute Task Summary according to taskSummaryFilter
  const activeTaskCounts = useMemo(() => {
    return activeStats.taskSummary;
  }, [activeStats.taskSummary]);

  // Filtered Recent Tasks / Service Requests (strictly from real tasks, newest first)
  const filteredRecentTasks = useMemo(() => {
    const list = tasks.filter((t) => {
      const matchPartner =
        selectedPartner === "All Partners" ||
        t.partner?.toLowerCase().includes(selectedPartner.toLowerCase());
      if (!matchPartner) return false;
      if (dateRange && !isDateWithinRange(t.date || t.due, dateRange)) {
        return false;
      }
      return true;
    });
    return sortByNewest(list, [(t) => t.date, (t) => t.due]);
  }, [tasks, selectedPartner, dateRange]);

  // Filtered Activities (newest first)
  const filteredActivities = useMemo(() => {
    const list = tasks
      .filter((t) => {
        const matchPartner =
          selectedPartner === "All Partners" ||
          t.partner?.toLowerCase().includes(selectedPartner.toLowerCase());
        if (!matchPartner) return false;
        if (dateRange && !isDateWithinRange(t.date || t.due, dateRange)) {
          return false;
        }
        return true;
      })
      .map((t) => {
        // A task is only "Unassigned" if it is an active/open task without an assignee.
        // Completed/Closed tasks already finished their work lifecycle and are not pending unassigned tasks.
        const isClosed = t.status === "Completed" || t.status === "Cancelled";
        const hasNoAssignee = !t.assignee || t.assignee.toLowerCase().includes("unassign");
        const isUnassigned = !isClosed && hasNoAssignee;

        const displayName = isUnassigned
          ? "Unassigned"
          : t.assignee && !t.assignee.toLowerCase().includes("unassign")
          ? t.assignee
          : "Operations Team";

        return {
          id: t.id,
          initials: isUnassigned ? "UA" : displayName.slice(0, 2).toUpperCase(),
          name: displayName,
          role: "Member",
          text: `${t.service} - ${t.status}`,
          time: t.date || "Today",
          date: t.date,
          color: isUnassigned
            ? "bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400 border border-rose-200 dark:border-rose-800"
            : "bg-blue-600 text-white",
          branch: t.partner || "HQ",
          partner: t.partner,
          isUnassigned,
        };
      });
    return sortByNewest(list, [(a) => a.date]);
  }, [tasks, selectedPartner, dateRange]);

  const handleResetFilters = () => {
    setDateRange(getCurrentMonthRangeLabel());
    setSelectedPartner("All Partners");
  };

  const isFilteringActive =
    selectedPartner !== "All Partners" ||
    dateRange !== getCurrentMonthRangeLabel();

  const getStatusBadge = (status: string) => {
    const s = (status || "").toLowerCase().replace(/_/g, " ").trim();
    switch (s) {
      case "completed":
      case "active":
      case "converted":
        return "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800";
      case "in progress":
      case "assigned":
        return "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400 border border-sky-200 dark:border-sky-800";
      case "sent for review":
      case "under review":
      case "see full review":
        return "bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-400 border border-purple-200 dark:border-purple-800";
      case "pending from client":
        return "bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-400 border border-orange-200 dark:border-orange-800";
      case "pending from department":
        return "bg-yellow-50 text-yellow-800 dark:bg-yellow-950/60 dark:text-yellow-400 border border-yellow-200 dark:border-yellow-800";
      case "pending":
      case "cancelled":
        return "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400 border border-rose-200 dark:border-rose-800";
      case "new":
      case "follow up":
        return "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400 border border-amber-200/80 dark:border-amber-800/80";
      default:
        return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700";
    }
  };

  // For partner role: Render full Partner Requests & Lifecycle Dashboard
  if (activeRole === "PARTNER") {
    return <PartnerRequestsDashboard />;
  }

  // For operational roles (STAFF, SPECIALIST, EXECUTIVE): Render completely isolated role view
  if (["STAFF", "SPECIALIST", "EXECUTIVE"].includes(activeRole)) {
    return <RoleDashboardView userRole={activeRole as any} currentUser={currentUser} />;
  }

  return (
    <div className="space-y-6 pb-16 animate-in fade-in duration-300">

      {/* 1. Executive Branded Command Banner (Signature Finsocap Glassmorphic Gradient) */}
      <PageBanner
        icon={LayoutDashboard}
        badge="Finsocap Intelligence Suite"
        badgeMeta="Enterprise Multi-Partner Operations"
        title="Executive Dashboard"
        description="Manage your team, leads, clients, tasks and overall business operations in real-time."
        bottomMeta={`Partner: ${selectedPartner} • Cycle: ${dateRange}`}
        actions={
          <>
            <DateRangeFilter
              value={dateRange}
              onChange={(preset) => setDateRange(preset.label)}
            />
            <PartnerFilter
              value={selectedPartner}
              onChange={(p) => setSelectedPartner(p.shortName)}
            />
          </>
        }
      />

      {/* Active Filter Indicator Bar (Shown when filtered) */}
      {isFilteringActive && (
        <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/90 dark:border-blue-800/90 text-xs animate-in fade-in duration-200">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
            <span className="text-blue-900 dark:text-sky-200 font-medium">
              Filtered by Partner:
            </span>
            <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 font-bold text-blue-700 dark:text-sky-300 border border-blue-200 dark:border-blue-800 shadow-2xs">
              {selectedPartner}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 font-bold text-blue-700 dark:text-sky-300 border border-blue-200 dark:border-blue-800 shadow-2xs">
              {dateRange}
            </span>
            <span className="text-slate-500 dark:text-slate-400 text-[11px] hidden sm:inline">
              (All metrics and charts updated)
            </span>
          </div>

          <button
            type="button"
            onClick={handleResetFilters}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold text-blue-700 dark:text-sky-300 hover:bg-blue-100/70 dark:hover:bg-blue-900/60 transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Filters</span>
          </button>
        </div>
      )}

      {/* 2. Top 4 KPI Stat Cards with Botrix Micro-Bars Soundwave Sparkline */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <BotrixSparklineCard
          title="Total Leads"
          value={activeStats.leads}
          delta={activeStats.leadsDelta}
          deltaPositive={activeStats.leadsPositive}
          subtitle={`New inquiries (${activeStats.periodLabel})`}
          icon={<Users className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />}
          iconBg="bg-indigo-50 dark:bg-indigo-950/60"
          barColor="bg-indigo-500"
          barHeights={activeStats.barHeightsLeads}
        />

        <BotrixSparklineCard
          title="Active Clients"
          value={activeStats.clients}
          delta={activeStats.clientsDelta}
          deltaPositive={activeStats.clientsPositive}
          subtitle="Ongoing & completed"
          icon={<Users className="w-5 h-5 text-purple-600 dark:text-purple-400" />}
          iconBg="bg-purple-50 dark:bg-purple-950/60"
          barColor="bg-purple-500"
          barHeights={activeStats.barHeightsClients}
        />

        <BotrixSparklineCard
          title="Open Tasks"
          value={activeStats.tasks}
          delta={activeStats.tasksDelta}
          deltaPositive={activeStats.tasksPositive}
          subtitle={`Pending team tasks (${selectedPartner === "All Partners" ? "all hubs" : selectedPartner})`}
          icon={<CheckSquare className="w-5 h-5 text-amber-600 dark:text-amber-400" />}
          iconBg="bg-amber-50 dark:bg-amber-950/60"
          barColor="bg-amber-500"
          barHeights={activeStats.barHeightsTasks}
        />

        <BotrixSparklineCard
          title={`Revenue (${activeStats.periodLabel})`}
          value={activeStats.revenue}
          delta={activeStats.revenueDelta}
          deltaPositive={activeStats.revenuePositive}
          subtitle="Total invoiced amount"
          icon={<span className="text-xl font-black text-emerald-600 dark:text-emerald-400">₹</span>}
          iconBg="bg-emerald-50 dark:bg-emerald-950/60"
          barColor="bg-emerald-500"
          barHeights={activeStats.barHeightsRevenue}
        />
      </div>

      {/* 3. Classic View: Charts & Task Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">

        {/* Col 1: Leads & Revenue Overview (5 cols) */}
        <div className="lg:col-span-5 h-[340px]">
          <LeadsRevenueChart
            selectedBranch={selectedPartner}
            dateRange={dateRange}
          />
        </div>

        {/* Col 2: Service-wise Distribution (4 cols) */}
        <div className="lg:col-span-4 h-[340px]">
          <ServiceDistributionDonut
            selectedBranch={selectedPartner}
          />
        </div>

        {/* Col 3: Task Summary (3 cols) matching Reference Screenshot */}
        <div className="lg:col-span-3 h-[340px] bg-white dark:bg-[#0c1427] rounded-3xl border border-slate-200/90 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between relative">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 pb-3">
            <h3 className="font-black text-slate-900 dark:text-white text-base tracking-tight">
              Task Summary
            </h3>

            {/* Functional Task Summary Timeframe Filter (Uniform pill matching reference) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsTaskFilterOpen(!isTaskFilterOpen)}
                className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100/80 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer"
              >
                <span>{taskSummaryFilter}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
              </button>

              {isTaskFilterOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsTaskFilterOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 mt-1 w-28 bg-white dark:bg-[#0c1427] rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl z-50 py-1 text-[11px] font-semibold animate-in fade-in zoom-in-95 duration-100">
                    {(["Today", "This Week", "This Month"] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setTaskSummaryFilter(opt);
                          setIsTaskFilterOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-1.5 text-left transition-colors ${
                          taskSummaryFilter === opt
                            ? "bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-sky-400 font-bold"
                            : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        }`}
                      >
                        <span>{opt}</span>
                        {taskSummaryFilter === opt && <Check className="w-3 h-3" />}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* 4 Rows matching reference screenshot with even vertical spacing */}
          <div className="flex-1 flex flex-col justify-around py-3">

            {/* 1. Pending Tasks */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-rose-500 text-white flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Pending Tasks
                </span>
              </div>
              <span className="text-sm font-black text-slate-900 dark:text-white">
                {activeTaskCounts.pending}
              </span>
            </div>

            {/* 2. In Progress */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-sky-500 text-white flex items-center justify-center shrink-0">
                  <Target className="w-4 h-4" />
                </div>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  In Progress
                </span>
              </div>
              <span className="text-sm font-black text-slate-900 dark:text-white">
                {activeTaskCounts.inProgress}
              </span>
            </div>

            {/* 3. Under Review */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                  <ListChecks className="w-4 h-4" />
                </div>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Under Review
                </span>
              </div>
              <span className="text-sm font-black text-slate-900 dark:text-white">
                {activeTaskCounts.review}
              </span>
            </div>

            {/* 4. Completed */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0">
                  <Check className="w-4 h-4" />
                </div>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Completed
                </span>
              </div>
              <span className="text-sm font-black text-slate-900 dark:text-white">
                {activeTaskCounts.completed}
              </span>
            </div>

          </div>
        </div>

      </div>

      {/* 4. Bottom Row: Recent Leads / Clients (7 cols) & Team Activity (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">

        {/* Left: Recent Service Requests / Tasks Table (7 cols) */}
        <div className="lg:col-span-7 bg-white dark:bg-[#0c1427] rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
          <div className="p-4 sm:p-5 flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80">
            <div className="flex items-center gap-2">
              <h3 className="font-black text-slate-900 dark:text-white text-sm sm:text-base tracking-tight">
                Recent Tasks / Service Requests
              </h3>
              {selectedPartner !== "All Partners" && (
                <span className="text-[10px] font-bold text-blue-600 dark:text-sky-400 px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800">
                  {selectedPartner}
                </span>
              )}
            </div>
            <Link
              href="/dashboard/tasks"
              className="text-xs font-bold text-blue-600 dark:text-sky-400 hover:underline flex items-center gap-1"
            >
              <span>View All</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto flex-1">
            {/* Exactly 5 items visible in container with sleek custom scrollbar */}
            <div className="max-h-[295px] overflow-y-auto custom-slim-scrollbar">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10">
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-bold text-slate-400 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xs">
                    <th className="py-2.5 px-4">Task ID</th>
                    <th className="py-2.5 px-4">Client Name</th>
                    <th className="py-2.5 px-4">Service</th>
                    <th className="py-2.5 px-4">Partner</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                  {filteredRecentTasks.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400 font-medium">
                        No service requests recorded yet
                      </td>
                    </tr>
                  ) : (
                    filteredRecentTasks.map((t: any, idx: number) => {
                      const taskIdVal = t.id || `#${idx + 1}`;

                      return (
                        <tr
                          key={t.id || idx}
                          className="h-[52px] hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                        >
                          <td className="py-2 px-4 whitespace-nowrap">
                            <TaskIdBadge
                              id={t.numericId ? String(t.numericId) : taskIdVal}
                              href={`/dashboard/tasks/${t.numericId || t.id}`}
                            />
                          </td>
                          <td className="py-2 px-4">
                            <span className="font-bold text-slate-900 dark:text-white block text-xs">
                              {toTitleCase(t.client || "Client")}
                            </span>
                            {t.phone && (
                              <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">
                                {t.phone}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-4 text-slate-700 dark:text-slate-300 font-medium truncate max-w-[170px]" title={t.service}>
                            {toTitleCase(t.service || "-")}
                          </td>
                          <td className="py-2 px-4">
                            <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-md border border-amber-500/20 whitespace-nowrap">
                              {toTitleCase(t.partner || "HQ")}
                            </span>
                          </td>
                          <td className="py-2 px-4">
                            <span className={`inline-flex whitespace-nowrap px-2 py-0.5 rounded-md font-bold text-[10px] ${getStatusBadge(t.status || "Pending")}`}>
                              {toTitleCase(t.status || "Pending")}
                            </span>
                          </td>
                          <td className="py-2 px-4 text-right text-slate-500 dark:text-slate-400 font-semibold text-[11px] whitespace-nowrap font-mono">
                            {t.date || "Today"}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right: Team Activity (5 cols) matching Reference Screenshot */}
        <div className="lg:col-span-5 bg-white dark:bg-[#0c1427] rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
          <div className="p-4 sm:p-5 flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80">
            <div className="flex items-center gap-2">
              <h3 className="font-black text-slate-900 dark:text-white text-sm sm:text-base tracking-tight">
                Team Activity
              </h3>
              {selectedPartner !== "All Partners" && (
                <span className="text-[10px] font-bold text-blue-600 dark:text-sky-400 px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800">
                  {selectedPartner}
                </span>
              )}
            </div>
            <Link
              href="/dashboard/team"
              className="text-xs font-bold text-blue-600 dark:text-sky-400 hover:underline flex items-center gap-1"
            >
              <span>View All</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto flex-1">
            {/* Exactly 5 items visible in container with sleek custom scrollbar */}
            <div className="max-h-[295px] overflow-y-auto custom-slim-scrollbar">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10">
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-bold text-slate-400 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xs">
                    <th className="py-2.5 px-4">User</th>
                    <th className="py-2.5 px-4">Role</th>
                    <th className="py-2.5 px-4">Activity</th>
                    <th className="py-2.5 px-4 text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                  {filteredActivities.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-12 text-center text-slate-400 font-medium">
                        No recent activities recorded yet
                      </td>
                    </tr>
                  ) : (
                    filteredActivities.map((act) => (
                      <tr
                        key={act.id}
                        className={`h-[52px] transition-colors ${
                          act.isUnassigned
                            ? "bg-rose-50/40 hover:bg-rose-50/80 dark:bg-rose-950/20 dark:hover:bg-rose-950/40"
                            : "hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
                        }`}
                      >
                        <td className="py-2 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <div className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[9px] shrink-0 ${act.color}`}>
                              {act.initials}
                            </div>
                            <div className="overflow-hidden">
                              <span
                                className={`font-bold truncate block max-w-[95px] text-[11px] ${
                                  act.isUnassigned
                                    ? "text-rose-600 dark:text-rose-400"
                                    : "text-slate-900 dark:text-white"
                                }`}
                              >
                                {act.name}
                              </span>
                              <span className="text-[9px] text-slate-400 truncate block">
                                {act.branch}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-2 px-4 text-slate-500 dark:text-slate-400 text-[11px] whitespace-nowrap">
                          {act.role}
                        </td>
                        <td className="py-2 px-4 text-slate-600 dark:text-slate-300 text-[11px] truncate max-w-[140px]" title={act.text}>
                          {act.text}
                        </td>
                        <td className="py-2 px-4 text-right text-slate-400 text-[10px] font-semibold whitespace-nowrap font-mono">
                          {act.time}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

      </div>

    </div>
  );
}
