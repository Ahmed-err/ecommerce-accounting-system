"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Search, Edit, Trash2, X, Shield, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import EmployeeForm, { employeeError } from "./EmployeeForm";
import { deleteEmployee, reactivateEmployee } from "@/app/actions/employees";
import { useLanguage, useT } from "@/context/LanguageContext";
import { normalizeAppLang } from "@/lib/i18n-lang";
import { formatDate as formatAccountDate } from "@/lib/account-format";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { toast } from "sonner";

const ROLE_COLORS = {
  ADMIN: "bg-purple-500/15 text-purple-700 dark:text-purple-400",
  MANAGER: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  CASHIER: "bg-amber-500/15 text-amber-800 dark:text-amber-400",
  ACCOUNTANT: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  SUPPORT: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
};

function formatDate(date, lang, mounted) {
  if (!date) return "—";
  if (!mounted) return new Date(date).toISOString().split("T")[0];
  return formatAccountDate(date, lang);
}

const money = (v) => Number(v).toLocaleString("en-US");

export default function EmployeeTable({ initialEmployees, total, departments, searchParams }) {
  const { lang: langRaw, isRTL } = useLanguage();
  const lang = normalizeAppLang(langRaw);
  const t = useT();
  const roleLabels = {
    ADMIN: t.roleAdmin,
    MANAGER: t.roleManager,
    CASHIER: t.roleCashier,
    ACCOUNTANT: t.roleAccountant,
    SUPPORT: t.roleSupport,
  };
  const router = useRouter();
  const searchParamsHook = useSearchParams();
  const pathname = usePathname();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [searchValue, setSearchValue] = useState(searchParamsHook.get("search") || "");
  const [mounted, setMounted] = useState(false);
  const searchTimeout = useRef(null);
  const [confirm, confirmDialog] = useConfirm();
  const showInactive = searchParamsHook.get("status") === "inactive";

  useEffect(() => {
    const frame = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const currentPage = Number(searchParamsHook.get("page")) || 1;
  const totalPages = Math.ceil(total / 10) || 1;

  const handleSearch = (e) => {
    const val = e.target.value;
    setSearchValue(val);
    clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(() => {
      const params = new URLSearchParams(searchParamsHook);
      if (val) params.set("search", val);
      else params.delete("search");
      params.set("page", "1");
      router.replace(`${pathname}?${params.toString()}`);
    }, 300);
  };

  const clearSearch = () => {
    setSearchValue("");
    const params = new URLSearchParams(searchParamsHook);
    params.delete("search");
    params.set("page", "1");
    router.replace(`${pathname}?${params.toString()}`);
  };

  const handleFilter = (key, val, defaultVal) => {
    const params = new URLSearchParams(searchParamsHook);
    if (val && val !== defaultVal) params.set(key, val);
    else params.delete(key);
    params.set("page", "1");
    router.replace(`${pathname}?${params.toString()}`);
  };

  const handlePageChange = (newPage) => {
    if (newPage < 1 || newPage > totalPages) return;
    const params = new URLSearchParams(searchParamsHook);
    params.set("page", newPage.toString());
    router.replace(`${pathname}?${params.toString()}`);
    router.refresh();
  };

  const handleDelete = async (id) => {
    if (!(await confirm({ title: t.employeesDeleteConfirm, action: t.empDeactivate, danger: true }))) return;
    const res = await deleteEmployee(id);
    if (res?.success) {
      toast.success(t.empSoftDeleted);
      router.refresh();
      return;
    }
    toast.error(res?.errorCode === "SELF" ? t.employeesErrSelfDelete : employeeError(res, t));
  };

  const handleReactivate = async (id) => {
    const res = await reactivateEmployee(id);
    if (res?.success) {
      toast.success(t.empReactivated);
      router.refresh();
    } else toast.error(t.errGeneric);
  };

  const rowActions = (emp) => (
    <>
      <Button variant="ghost" size="icon" onClick={() => openEdit(emp)} className="text-muted-foreground hover:text-foreground" aria-label={t.edit}>
        <Edit className="h-4 w-4" />
      </Button>
      {showInactive ? (
        <Button variant="ghost" size="sm" onClick={() => handleReactivate(emp.id)} className="text-emerald-700 dark:text-emerald-400">
          <RotateCcw className="h-4 w-4 me-1" /> {t.empReactivate}
        </Button>
      ) : (
        <Button variant="ghost" size="icon" onClick={() => handleDelete(emp.id)} className="text-muted-foreground hover:text-red-600 dark:hover:text-red-400" aria-label={t.empDeactivate}>
          <Trash2 className="h-4 w-4" />
        </Button>
      )}
    </>
  );

  const openEdit = (emp) => { setEditingEmployee(emp); setIsFormOpen(true); };
  const openNew = () => { setEditingEmployee(null); setIsFormOpen(true); };

  return (
    <div className={`flex min-h-[500px] w-full flex-col rounded-xl border border-border bg-card text-card-foreground shadow-sm ${isRTL ? "text-right" : "text-left"}`} dir={isRTL ? "rtl" : "ltr"}>
      {/* Filter Bar */}
      {mounted && (
        <div className="flex flex-col items-stretch justify-between gap-3 border-b border-border p-4 sm:gap-4 xl:flex-row xl:items-center">
          <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2 xl:flex xl:w-auto xl:flex-wrap">
            {/* Search */}
            <div className="relative group h-10 w-full sm:col-span-2 xl:w-64">
              <Search className={`pointer-events-none absolute ${isRTL ? "right-3" : "left-3"} inset-y-0 my-auto h-4 w-4 text-muted-foreground transition-colors group-focus-within:text-accent-text`} />
              <Input
                placeholder={t.employeesSearchPlaceholder}
                className={`h-full border-border bg-background text-foreground transition-all focus:border-amber-500/50 ${isRTL ? "pr-10 pl-10 text-right" : "pl-10 pr-10 text-left"}`}
                value={searchValue}
                onChange={handleSearch}
              />
              {searchValue && (
                <button onClick={clearSearch} className={`absolute ${isRTL ? "left-3" : "right-3"} inset-y-0 my-auto flex items-center justify-center text-muted-foreground transition-colors hover:text-foreground`}>
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Role Filter */}
            <Select
              value={searchParamsHook.get("role") || "all"}
              onValueChange={(val) => handleFilter("role", val, "all")}
            >
              <SelectTrigger className={`w-full border-border bg-background sm:w-[140px] ${isRTL ? "text-right" : "text-left"} text-foreground`} dir={isRTL ? "rtl" : "ltr"}>
                <SelectValue placeholder={t.employeesColRole} />
              </SelectTrigger>
              <SelectContent className={`border-border bg-popover text-popover-foreground ${isRTL ? "text-right" : "text-left"}`} dir={isRTL ? "rtl" : "ltr"}>
                <SelectItem value="all">{t.employeesRoleAll}</SelectItem>
                <SelectItem value="admin">{t.roleAdmin}</SelectItem>
                <SelectItem value="manager">{t.roleManager}</SelectItem>
                <SelectItem value="cashier">{t.roleCashier}</SelectItem>
              </SelectContent>
            </Select>

            {/* Department Filter */}
            <Select
              value={searchParamsHook.get("department") || "all"}
              onValueChange={(val) => handleFilter("department", val, "all")}
            >
              <SelectTrigger className={`w-full border-border bg-background sm:w-[160px] ${isRTL ? "text-right" : "text-left"} text-foreground`} dir={isRTL ? "rtl" : "ltr"}>
                <SelectValue placeholder={t.employeesColDept}>
                  {searchParamsHook.get("department") && searchParamsHook.get("department") !== "all"
                    ? searchParamsHook.get("department")
                    : undefined}
                </SelectValue>
              </SelectTrigger>
              <SelectContent className={`border-border bg-popover text-popover-foreground ${isRTL ? "text-right" : "text-left"}`} dir={isRTL ? "rtl" : "ltr"}>
                <SelectItem value="all">{t.employeesDeptAll}</SelectItem>
                {departments.map((d) => (
                  <SelectItem key={d} value={d}>{d}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Active / deactivated */}
            <Select
              value={showInactive ? "inactive" : "active"}
              onValueChange={(val) => handleFilter("status", val, "active")}
            >
              <SelectTrigger className={`w-full border-border bg-background sm:w-[140px] ${isRTL ? "text-right" : "text-left"} text-foreground`} dir={isRTL ? "rtl" : "ltr"}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className={`border-border bg-popover text-popover-foreground ${isRTL ? "text-right" : "text-left"}`} dir={isRTL ? "rtl" : "ltr"}>
                <SelectItem value="active">{t.empStatusActive}</SelectItem>
                <SelectItem value="inactive">{t.empStatusInactive}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Button onClick={openNew} className="w-full shrink-0 bg-amber-500 font-semibold text-black hover:bg-amber-600 sm:w-auto">
            <Plus className={`${isRTL ? "ml-2" : "mr-2"} h-4 w-4`} /> {t.employeesAddEmployee}
          </Button>
        </div>
      )}

      {/* Phone: one card per employee */}
      <ul className="divide-y divide-border sm:hidden">
        {initialEmployees.length === 0 && <li className="px-4 py-10 text-center text-muted-foreground">{t.employeesNoEmployees}</li>}
        {initialEmployees.map((emp) => (
          <li key={emp.id} className="flex items-start justify-between gap-3 px-4 py-3">
            <div className="min-w-0 space-y-1">
              <div className="font-medium text-foreground">{emp.firstName} {emp.lastName}</div>
              <div className="truncate text-xs text-muted-foreground" dir="ltr">{emp.email}</div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${ROLE_COLORS[emp.role] || "bg-muted"}`}>{roleLabels[emp.role] || emp.role}</span>
                {emp.department && <span>{emp.department}</span>}
                {emp.salary ? <span className="tabular-nums">{money(emp.salary)} {t.currency}</span> : null}
              </div>
            </div>
            <div className="flex shrink-0 items-center">{rowActions(emp)}</div>
          </li>
        ))}
      </ul>

      {/* Table */}
      <div tabIndex={0} className="hidden flex-1 overflow-x-auto sm:block">
        <table className={`w-full min-w-[900px] text-sm text-foreground ${isRTL ? "text-right" : "text-left"}`}>
          <thead className="bg-muted/60 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-6 py-4 font-medium">{t.employeesColEmployee}</th>
              <th className="px-6 py-4 font-medium">{t.employeesColRole}</th>
              <th className="px-6 py-4 font-medium">{t.employeesColDept}</th>
              <th className="px-6 py-4 font-medium">{t.employeesColSalary}</th>
              <th className="px-6 py-4 font-medium">{t.employeesColHireDate}</th>
              <th className={`px-6 py-4 font-medium ${isRTL ? "text-left" : "text-right"}`}>{t.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {initialEmployees.length === 0 && (
              <tr>
                <td colSpan="6" className="px-6 py-10 text-center text-muted-foreground">
                  {t.employeesNoEmployees}
                </td>
              </tr>
            )}
            {initialEmployees.map((emp) => (
              <tr key={emp.id} className="transition-colors hover:bg-muted/40">
                <td className="px-6 py-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-muted text-xs font-bold uppercase text-amber-700 dark:text-amber-500">
                      {emp.firstName?.[0]}{emp.lastName?.[0]}
                    </div>
                    <div>
                      <div className="font-medium text-foreground">{emp.firstName} {emp.lastName}</div>
                      <div className="text-xs text-muted-foreground">{emp.email}</div>
                    </div>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ${ROLE_COLORS[emp.role] || "bg-muted text-muted-foreground"}`}>
                    <Shield className="h-3 w-3" />
                    {roleLabels[emp.role] || emp.role}
                  </span>
                </td>
                <td className="px-6 py-4 text-muted-foreground">{emp.department || "—"}</td>
                <td className="px-6 py-4">
                  {emp.salary ? (
                    <span className="font-mono font-semibold text-emerald-700 regular-nums dark:text-emerald-400">{money(emp.salary)} {t.currency}</span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
                <td className="whitespace-nowrap px-6 py-4 text-muted-foreground">{formatDate(emp.hireDate, lang, mounted)}</td>
                <td className={`whitespace-nowrap px-6 py-4 ${isRTL ? "text-left" : "text-right"}`}>{rowActions(emp)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex flex-col items-center justify-between gap-4 border-t border-border p-4 text-sm text-muted-foreground sm:flex-row">
        <div>
          {t.tableShowing}{" "}
          <span className="font-medium text-foreground regular-nums">{initialEmployees.length > 0 ? (currentPage - 1) * 10 + 1 : 0}</span> {t.tableTo}{" "}
          <span className="font-medium text-foreground regular-nums">{Math.min(currentPage * 10, total)}</span> {t.tableOf}{" "}
          <span className="font-medium text-foreground regular-nums">{total}</span> {t.tableResults}
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline" size="sm"
            className="border-border bg-background text-foreground hover:bg-muted disabled:opacity-50"
            onClick={() => handlePageChange(currentPage - 1)}
            disabled={currentPage === 1}
          >
            {isRTL ? (
              <><ChevronRight className="h-4 w-4 ml-1" /> {t.tablePrevious}</>
            ) : (
              <><ChevronLeft className="h-4 w-4 mr-1" /> {t.tablePrevious}</>
            )}
          </Button>
          <div className="regular-nums rounded-md border border-border bg-muted/50 px-4 py-1.5 font-medium text-foreground">
            {t.tablePage} {currentPage} {t.tablePageOf} {totalPages}
          </div>
          <Button
            variant="outline" size="sm"
            className="border-border bg-background text-foreground hover:bg-muted disabled:opacity-50"
            onClick={() => handlePageChange(currentPage + 1)}
            disabled={currentPage >= totalPages}
          >
            {isRTL ? (
              <>{t.tableNext} <ChevronLeft className="h-4 w-4 mr-1" /></>
            ) : (
              <>{t.tableNext} <ChevronRight className="h-4 w-4 ml-1" /></>
            )}
          </Button>
        </div>
      </div>

      <EmployeeForm
        key={editingEmployee?.id || "new-employee"}
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingEmployee(null);
        }}
        employee={editingEmployee}
      />
      {confirmDialog}
    </div>
  );
}
