"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { m } from "framer-motion";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import {
  loadSuppliersOverviewAction,
  loadSuppliersTableAction,
  loadPurchasesTableAction,
  loadPurchaseFormOptionsAction,
  loadSupplierDetailAction,
  loadPurchaseDetailAction,
  loadReportsAction,
  createSupplierAction,
  updateSupplierAction,
  deleteSupplierAction,
  createPurchaseAction,
  markPurchaseReceivedAction,
  recordPurchasePaymentAction,
  deletePurchaseAction,
  cancelPurchaseAction,
} from "@/app/actions/suppliers";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { formatDate } from "@/lib/account-format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useLanguage, useT } from "@/context/LanguageContext";
import { cn } from "@/lib/utils";
import { Plus, Pencil, Trash2, Download, Truck, CreditCard, FileText, RefreshCw } from "lucide-react";

const TAB_KEYS = ["overview", "suppliers", "purchases", "reports"];

// Western digits in both languages, as in the rest of the admin.
const fmt = (v) => Number(v || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });

function purchaseRowUi(r) {
  const total = Number(r.totalAmount);
  const paid = Number(r.paidAmount);
  const cancelled = r.deliveryStatus === "CANCELLED";
  const waiting = r.deliveryStatus === "PENDING" || r.deliveryStatus === "PARTIAL";
  const fullyPaid = total > 0 && paid >= total - 0.005;
  // Delete only what was entered by mistake; anything received or paid is cancelled instead.
  const canDelete = waiting && paid <= 0.005;
  const canCancel = !cancelled && !canDelete;
  const canPay = !cancelled && total > 0 && !fullyPaid;
  const canReceive = waiting;
  const remaining = Math.max(0, Math.round((total - paid) * 100) / 100);
  return { fullyPaid, canDelete, canCancel, canPay, canReceive, remaining, total, paid, cancelled };
}

const PAY_LABEL = { PAID: "suppliersPayPaid", PARTIAL: "suppliersPayPartial", UNPAID: "suppliersPayUnpaid", OVERDUE: "suppliersPayOverdue", CANCELLED: "suppliersStatusCancelled" };
const DELIVERY_LABEL = { PENDING: "suppliersStatusWaiting", PARTIAL: "suppliersStatusWaiting", RECEIVED: "suppliersStatusReceived", CANCELLED: "suppliersStatusCancelled" };

function purchaseActionToastError(t, res) {
  const code = typeof res?.error === "string" ? res.error : "";
  if (
    code === "amount_over_remaining" &&
    res?.remaining != null &&
    Number.isFinite(Number(res.remaining))
  ) {
    return `${t.suppliersPurchasePayOver} (${t.suppliersPurchaseRemaining}: ${fmt(res.remaining)})`;
  }
  const map = {
    not_found: t.errGeneric,
    validation: t.errGeneric,
    already: t.suppliersPurchaseAlreadyReceived,
    blocked: t.suppliersPoDeleteBlocked,
    has_movements: t.suppliersPoDeleteHasMoves,
    has_payment: t.suppliersPoDeleteHasPayment,
    use_cancel: t.suppliersPoUseCancel,
    stock_conflict: t.suppliersPoCancelStockConflict,
    cancelled: t.suppliersPurchaseCancelledNoPay,
    fully_paid: t.suppliersPurchaseFullyPaid,
    amount_over_remaining: t.suppliersPurchasePayOver,
    invalid_total: t.errGeneric,
  };
  return map[code] || res?.error || t.errGeneric;
}

function useDebounced(value, ms) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function csvEscape(s) {
  const x = String(s ?? "");
  if (/[",\n]/.test(x)) return `"${x.replace(/"/g, '""')}"`;
  return x;
}

export default function SuppliersModuleClient({ role = "" }) {
  const { lang, isRTL } = useLanguage();
  const t = useT();
  const router = useRouter();
  const sp = useSearchParams();
  const tab = TAB_KEYS.includes(sp.get("tab")) ? sp.get("tab") : "overview";

  const setTab = (k) => {
    const p = new URLSearchParams(sp.toString());
    p.set("tab", k);
    router.replace(`?${p.toString()}`);
  };

  const [ov, setOv] = useState(null);
  const [loadingOv, setLoadingOv] = useState(true);

  const loadOv = useCallback(async () => {
    setLoadingOv(true);
    const r = await loadSuppliersOverviewAction();
    setLoadingOv(false);
    if (r.ok) setOv(r);
    else toast.error(t.suppliersLoadError);
  }, [t.suppliersLoadError]);

  useEffect(() => {
    if (tab === "overview") loadOv();
  }, [tab, loadOv]);

  return (
    <div className={cn("space-y-8", isRTL && "text-right")} dir={isRTL ? "rtl" : "ltr"}>
      <div>
        <h1 className="text-2xl font-black text-foreground">{t.adminSuppliersTitle}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t.adminSuppliersSubtitle}</p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {TAB_KEYS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={cn(
              "rounded-xl px-4 py-2 text-sm font-bold transition-colors",
              tab === k ? "bg-amber-500 text-black" : "bg-muted text-muted-foreground hover:text-foreground"
            )}
          >
            {t[`adminSuppliersTab_${k}`] || k}
          </button>
        ))}
      </div>

      {tab === "overview" && <OverviewTab data={ov} loading={loadingOv} onRefresh={loadOv} />}
      {tab === "suppliers" && <SuppliersTab t={t} isRTL={isRTL} role={role} />}
      {tab === "purchases" && <PurchasesTab t={t} isRTL={isRTL} role={role} />}
      {tab === "reports" && <ReportsTab t={t} isRTL={isRTL} />}

      
    </div>
  );
}

function OverviewTab({ data, loading, onRefresh }) {
  const { lang } = useLanguage();
  const t = useT();
  const kpis = data?.kpis;
  const top = data?.top || [];
  const recent = data?.recent || [];
  const trend = (data?.trend || []).map((r) => ({
    name: r.month ? new Date(r.month).toLocaleDateString(lang === "ar" ? "ar" : "en", { month: "short" }) : "",
    total: r.total,
  }));

  return (
    <div className="space-y-8">
      <div className="flex justify-end">
        <Button variant="outline" size="sm" className="border-border text-foreground" aria-label={lang === "ar" ? "تحديث" : "Refresh"} onClick={onRefresh}>
          <RefreshCw className="h-4 w-4" />
        </Button>
      </div>
      {loading || !kpis ? (
        <p className="text-muted-foreground">{t.loading}</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { label: t.suppliersKpiTotalSuppliers, value: kpis.totalSuppliers },
              { label: t.suppliersKpiActiveSuppliers, value: kpis.activeSuppliers },
              { label: t.suppliersKpiPurchasesMonth, value: kpis.purchasesThisMonthCount },
              { label: t.suppliersKpiSpentMonth, value: fmt(kpis.purchasesThisMonthTotal) },
              { label: t.suppliersKpiPendingDelivery, value: kpis.pendingDeliveries },
              { label: t.suppliersKpiOverduePay, value: kpis.overduePayments },
            ].map((c, i) => (
              <m.div
                key={c.label}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                className="rounded-2xl border border-border bg-card p-5"
              >
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{c.label}</p>
                <p className="mt-2 text-2xl font-black text-foreground">{c.value}</p>
              </m.div>
            ))}
          </div>

          <div className="grid gap-8 lg:grid-cols-2">
            <div className="rounded-2xl border border-border bg-card p-4">
              <h3 className="mb-4 text-sm font-bold text-foreground">{t.suppliersChartTopSuppliers}</h3>
              {(top || []).length === 0 ? (
                <p className="py-16 text-center text-sm text-muted-foreground">{t.accNoData}</p>
              ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={top}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="name" tick={{ fill: "var(--muted-foreground)", fontSize: 10 }} />
                    <YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 10 }} />
                    <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", color: "var(--popover-foreground)" }} />
                    <Bar dataKey="total" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              )}
            </div>
            <div className="rounded-2xl border border-border bg-card p-4">
              <h3 className="mb-4 text-sm font-bold text-foreground">{t.suppliersChartSpendTrend}</h3>
              {(trend || []).length === 0 ? (
                <p className="py-16 text-center text-sm text-muted-foreground">{t.accNoData}</p>
              ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="name" tick={{ fill: "var(--muted-foreground)", fontSize: 10 }} />
                    <YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 10 }} />
                    <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", color: "var(--popover-foreground)" }} />
                    <Line type="monotone" dataKey="total" stroke="#f59e0b" strokeWidth={2} dot />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4">
            <h3 className="mb-4 text-sm font-bold text-foreground">{t.suppliersRecentPurchases}</h3>
            <div tabIndex={0} className="overflow-x-auto">
              <table className="w-full text-left text-sm text-muted-foreground">
                <thead>
                  <tr className="border-b border-border text-xs uppercase text-muted-foreground">
                    <th className="p-2">{t.suppliersColPo}</th>
                    <th className="p-2">{t.suppliersColSupplier}</th>
                    <th className="p-2">{t.suppliersColDate}</th>
                    <th className="p-2">{t.suppliersColItems}</th>
                    <th className="p-2">{t.suppliersColTotal}</th>
                    <th className="p-2">{t.suppliersColDelivery}</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((r) => (
                    <tr key={r.id} className="border-b border-border">
                      <td className="p-2 font-mono text-xs">{r.purchaseNumber}</td>
                      <td className="p-2">{r.supplierName}</td>
                      <td className="p-2">{formatDate(r.createdAt, lang)}</td>
                      <td className="p-2">{r.itemCount}</td>
                      <td className="p-2">{fmt(r.totalAmount)}</td>
                      <td className="p-2">
                        <Badge variant="outline" className="border-border text-[10px]">
                          {r.deliveryStatus}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function SuppliersTab({ t, isRTL, role = "" }) {
  const isAdmin = String(role || "").toUpperCase() === "ADMIN";
  const { lang } = useLanguage();
  const [confirm, confirmDialog] = useConfirm();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [cat, setCat] = useState("");
  const dq = useDebounced(q, 300);
  const [rows, setRows] = useState([]);
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(null);
  const [sheetId, setSheetId] = useState(null);
  const [sheetData, setSheetData] = useState(null);
  const [form, setForm] = useState({});
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    import("@/app/actions/inventory").then(({ getCategories }) => {
      getCategories().then((cats) => setCategories(cats || []));
    });
  }, []);

  const load = useCallback(async () => {
    const r = await loadSuppliersTableAction({ search: dq, status, category: cat, take: 200 });
    if (r.ok) setRows(r.rows);
  }, [dq, status, cat]);

  useEffect(() => {
    load();
  }, [load]);

  const exportCsv = () => {
    const h = ["name", "company", "phone", "email", "category", "totalPurchases", "outstanding", "active"];
    const lines = [h.join(",")].concat(
      rows.map((s) =>
        [s.name, s.companyName, s.phone, s.email, s.category, s.totalPurchases, s.outstanding, s.isActive]
          .map(csvEscape)
          .join(",")
      )
    );
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "suppliers.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const openNew = () => {
    setEdit(null);
    setForm({
      name: "",
      companyName: "",
      phone: "",
      email: "",
      address: "",
      taxId: "",
      paymentTerms: "NET30",
      notes: "",
      category: "",
      isActive: true,
    });
    setOpen(true);
  };

  const openEdit = (s) => {
    setEdit(s);
    setForm({ ...s, paymentTerms: s.paymentTerms || "NET30" });
    setOpen(true);
  };

  const save = async () => {
    const r = edit ? await updateSupplierAction(edit.id, form) : await createSupplierAction(form);
    if (r.ok) {
      toast.success(t.toastSaved);
      setOpen(false);
      load();
    } else toast.error(t.suppliersSaveError);
  };

  const del = async (id) => {
    if (!(await confirm({ title: t.suppliersConfirmDelete, action: t.delete, danger: true }))) return;
    const r = await deleteSupplierAction(id);
    if (r.ok) {
      toast.success(t.toastDeleted);
      load();
    } else if (r.error === "has_purchases") toast.error(t.suppliersDeleteBlocked);
    else toast.error(t.errGeneric);
  };

  const openSheet = async (id) => {
    setSheetId(id);
    setSheetData(null);
    const r = await loadSupplierDetailAction(id);
    if (r.ok) setSheetData(r.data);
    else {
      toast.error(t.suppliersLoadError || t.errGeneric);
      setSheetId(null);
    }
  };

  return (
    <div className="space-y-4">
      {confirmDialog}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card/70 p-3 sm:p-4">
        <Input
          placeholder={t.suppliersSearch}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="max-w-xs border-border bg-background text-foreground"
        />
        <select aria-label={t.adminStatus}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
        >
          <option value="all">{t.filterAll}</option>
          <option value="active">{t.suppliersFilterActive}</option>
          <option value="inactive">{t.suppliersFilterInactive}</option>
        </select>
        <Input
          placeholder={t.suppliersCategoryFilter}
          value={cat}
          onChange={(e) => setCat(e.target.value)}
          className="max-w-xs border-border bg-background text-foreground"
        />
        <Button onClick={openNew} className="bg-amber-500 text-black">
          <Plus className="h-4 w-4" />
          {t.suppliersAdd}
        </Button>
        <Button variant="outline" className="border-border text-foreground" onClick={exportCsv}>
          <Download className="h-4 w-4" />
          CSV
        </Button>
      </div>

      <div tabIndex={0} className="overflow-x-auto rounded-2xl border border-border">
        <table className="w-full text-sm text-muted-foreground">
          <thead>
            <tr className="border-b border-border bg-muted/60 text-xs uppercase text-muted-foreground">
              <th className="p-3">{t.suppliersColName}</th>
              <th className="p-3">{t.suppliersColPhone}</th>
              <th className="p-3">{t.suppliersColEmail}</th>
              <th className="p-3">{t.suppliersColCategory}</th>
              <th className="p-3">{t.suppliersColPurchases}</th>
              <th className="p-3">{t.suppliersColOutstanding}</th>
              <th className="p-3">{t.suppliersColStatus}</th>
              <th className="p-3">{t.suppliersColActions}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id} className="border-b border-border">
                <td className="p-3 font-medium text-foreground">{s.name}</td>
                <td className="p-3" dir="ltr">
                  {s.phone}
                </td>
                <td className="p-3">{s.email}</td>
                <td className="p-3">{s.category}</td>
                <td className="p-3">{fmt(s.totalPurchases)}</td>
                <td className="p-3">{fmt(s.outstanding)}</td>
                <td className="p-3">
                  <Badge className={s.isActive ? "bg-emerald-600 text-white" : "bg-muted text-muted-foreground"}>
                    {s.isActive ? t.active : t.inactive}
                  </Badge>
                </td>
                <td className="p-3">
                  <div className={cn("flex gap-1", isRTL && "flex-row-reverse")}>
                    <Button size="icon" variant="ghost" className="h-8 w-8 text-foreground" onClick={() => openSheet(s.id)}>
                      <FileText className="h-4 w-4" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8 text-accent-text" onClick={() => openEdit(s)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8 text-red-700 dark:text-red-400" onClick={() => del(s.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] w-full max-w-2xl overflow-y-auto border-border bg-card p-0 text-foreground">
          <DialogHeader className="border-b border-border px-4 py-4 sm:px-6 sm:py-5">
            <DialogTitle>{edit ? t.suppliersEdit : t.suppliersAdd}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 px-4 py-4 sm:grid-cols-2 sm:px-6 sm:py-5">
            {["name", "companyName", "phone", "email", "taxId", "address", "notes"].map((f) => (
              <div key={f} className={cn("space-y-1.5", f === "address" || f === "notes" ? "sm:col-span-2" : "")}>
                <label className="text-sm font-medium text-foreground">{t[`suppliersField_${f}`] || f}</label>
                {f === "notes" || f === "address" ? (
                  <textarea
                    className="w-full rounded-lg border border-border bg-background p-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                    rows={f === "address" ? 2 : 3}
                    value={form[f] || ""}
                    onChange={(e) => setForm((p) => ({ ...p, [f]: e.target.value }))}
                  />
                ) : (
                  <Input
                    className="border-border bg-background text-foreground"
                    value={form[f] || ""}
                    onChange={(e) => setForm((p) => ({ ...p, [f]: e.target.value }))}
                  />
                )}
              </div>
            ))}
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">{t.suppliersField_category || (lang === "ar" ? "الفئة" : "Category")}</label>
              <select aria-label={t.suppliersField_category || (lang === "ar" ? "الفئة" : "Category")}
                className="w-full rounded-lg border border-border bg-background p-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                value={form.category || ""}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
              >
                <option value="">{lang === "ar" ? "— بدون فئة —" : "— None —"}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">{t.suppliersField_paymentTerms}</label>
              <select aria-label={t.suppliersField_paymentTerms}
                className="w-full rounded-lg border border-border bg-background p-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                value={form.paymentTerms || "NET30"}
                onChange={(e) => setForm((p) => ({ ...p, paymentTerms: e.target.value }))}
              >
                <option value="CASH">{lang === "ar" ? "نقداً" : "Cash"}</option>
                <option value="NET30">{lang === "ar" ? "صافي 30 يوم" : "Net 30 Days"}</option>
                <option value="NET60">{lang === "ar" ? "صافي 60 يوم" : "Net 60 Days"}</option>
                <option value="NET90">{lang === "ar" ? "صافي 90 يوم" : "Net 90 Days"}</option>
              </select>
            </div>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2.5 text-sm text-foreground hover:bg-muted/50 sm:col-span-2">
              <input
                type="checkbox"
                checked={!!form.isActive}
                onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                className="h-4 w-4 accent-amber-500"
              />
              {t.active}
            </label>
            <div className={cn("sm:col-span-2 flex flex-col gap-2 border-t border-border pt-3 sm:flex-row sm:justify-end", isRTL && "sm:flex-row-reverse")}>
              <Button variant="ghost" onClick={() => setOpen(false)} type="button" className="w-full sm:w-auto">
                {t.cancel}
              </Button>
              <Button className="w-full bg-amber-500 text-black hover:bg-amber-600 sm:w-auto" onClick={save}>
                {t.save}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Sheet open={!!sheetId} onOpenChange={(o) => !o && setSheetId(null)}>
        <SheetContent side={isRTL ? "left" : "right"} className="w-full overflow-y-auto border-border bg-card text-foreground sm:max-w-lg">
          <SheetHeader className="px-6 pt-6">
            <SheetTitle>{sheetData?.supplier?.name}</SheetTitle>
          </SheetHeader>
          {sheetData && (
            <div className="mt-4 space-y-3 px-6 pb-8 text-sm text-muted-foreground">
              <p>
                {t.suppliersOutstanding}: {fmt(sheetData.stats.outstanding)}
              </p>
              <p>
                {t.suppliersTotalSpent}: {fmt(sheetData.stats.totalPurchases)}
              </p>
              <h4 className="font-bold text-foreground">{t.suppliersPurchaseHistory}</h4>
              <ul className="max-h-60 space-y-2 overflow-y-auto text-xs">
                {sheetData.supplier.purchases.map((p) => (
                  <li key={p.id} className="rounded border border-border p-2">
                    {p.purchaseNumber} · {formatDate(p.createdAt, lang)} · {fmt(Number(p.totalAmount))}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function PurchasesTab({ t, isRTL, role = "" }) {
  const isAdmin = String(role || "").toUpperCase() === "ADMIN";
  const { lang } = useLanguage();
  const [confirm, confirmDialog] = useConfirm();
  const [q, setQ] = useState("");
  const dq = useDebounced(q, 300);
  const [rows, setRows] = useState([]);
  const [opts, setOpts] = useState(null);
  const [open, setOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(null);
  const [payForm, setPayForm] = useState({ amount: "", method: "", notes: "" });
  const [lines, setLines] = useState([{ productId: "", quantity: 1, unitCost: 0 }]);
  const [pForm, setPForm] = useState({
    supplierId: "",
    dueDate: "",
    invoiceRef: "",
    notes: "",
    paymentMethod: "",
    paidAmount: 0,
    receiveNow: true,
  });

  const load = useCallback(async () => {
    const r = await loadPurchasesTableAction({ search: dq, take: 100 });
    if (r.ok) setRows(r.rows);
  }, [dq]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = async () => {
    const r = await loadPurchaseFormOptionsAction();
    if (!r.ok) {
      toast.error(purchaseActionToastError(t, r));
      return;
    }
    if (!r.suppliers?.length) {
      toast.error(t.suppliersPurchaseNoSuppliers);
      return;
    }
    if (!r.products?.length) {
      toast.error(t.suppliersPurchaseNoProducts);
      return;
    }
    setOpts(r);
    setLines([
      {
        productId: r.products[0]?.id || "",
        quantity: 1,
        unitCost: Number(r.products[0]?.purchasePrice) || 0,
      },
    ]);
    setPForm((f) => ({ ...f, supplierId: r.suppliers[0]?.id || "", paidAmount: 0 }));
    setOpen(true);
  };

  const totalPreview = useMemo(() => {
    return lines.reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unitCost) || 0), 0);
  }, [lines]);

  const submitPurchase = async () => {
    if (!pForm.supplierId) {
      toast.error(t.suppliersPurchasePickSupplier);
      return;
    }
    const cleanLines = lines
      .filter((l) => l.productId)
      .map((l) => ({
        productId: l.productId,
        quantity: Math.max(1, Math.floor(Number(l.quantity)) || 0),
        unitCost: Math.max(0, Number(l.unitCost) || 0),
      }));
    if (!cleanLines.length) {
      toast.error(t.suppliersPurchasePickProduct);
      return;
    }
    const paidNum = Math.max(0, Number(pForm.paidAmount) || 0);
    const r = await createPurchaseAction({
      ...pForm,
      paidAmount: paidNum,
      items: cleanLines,
    });
    if (r.ok) {
      toast.success(t.toastSaved);
      setOpen(false);
      load();
    } else {
      toast.error(purchaseActionToastError(t, r));
    }
  };

  // Printable purchase order (HTML, so Arabic prints correctly; "Save as PDF" from the dialog).
  const pdf = async (id) => {
    const r = await loadPurchaseDetailAction(id);
    if (!r.ok || !r.data) {
      toast.error(purchaseActionToastError(t, r));
      return;
    }
    const p = r.data;
    const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    const name = (pr) => (lang === "ar" ? pr?.nameAr || pr?.name : pr?.name) || "";
    const rows = (p.items || [])
      .map(
        (it, i) =>
          `<tr><td>${i + 1}</td><td>${esc(name(it.product))}</td><td>${esc(it.product?.sku)}</td><td>${fmt(it.quantity)}</td><td>${fmt(it.unitCost)}</td><td>${fmt(it.lineTotal)}</td></tr>`
      )
      .join("");
    const html = `<!doctype html><html dir="${isRTL ? "rtl" : "ltr"}" lang="${lang}"><head><meta charset="utf-8"><title>${esc(p.purchaseNumber)}</title>
<style>body{font-family:system-ui,"Segoe UI",Tahoma,sans-serif;margin:32px;color:#111}h1{font-size:20px;margin:0 0 4px}p{margin:2px 0;color:#444}
table{width:100%;border-collapse:collapse;margin-top:16px;font-size:13px}th,td{border:1px solid #ccc;padding:6px 8px;text-align:start}th{background:#f3f4f6}
.tot{margin-top:12px;font-weight:600}</style></head><body>
<h1>${esc(t.suppliersPoTitle)} ${esc(p.purchaseNumber)}</h1>
<p>${esc(t.suppliersColSupplier)}: ${esc(p.supplier?.name)}</p>
<p>${esc(t.suppliersColDate)}: ${esc(formatDate(p.createdAt, lang))}</p>
${p.invoiceRef ? `<p>${esc(t.suppliersInvoiceRef)}: ${esc(p.invoiceRef)}</p>` : ""}
<table><thead><tr><th>#</th><th>${esc(t.suppliersColProduct)}</th><th>SKU</th><th>${esc(t.suppliersColQty)}</th><th>${esc(t.suppliersColUnitCost)}</th><th>${esc(t.suppliersColTotal)}</th></tr></thead><tbody>${rows}</tbody></table>
<p class="tot">${esc(t.suppliersColTotal)}: ${fmt(p.totalAmount)} ${esc(t.currency)} · ${esc(t.suppliersColPaid)}: ${fmt(p.paidAmount)} ${esc(t.currency)}</p>
<script>window.onload=()=>window.print()</script></body></html>`;
    const w = window.open("", "_blank");
    if (!w) {
      toast.error(t.errGeneric);
      return;
    }
    w.document.write(html);
    w.document.close();
  };

  const openPayDialog = (row) => {
    const u = purchaseRowUi(row);
    if (!u.canPay || u.remaining <= 0.005) return;
    setPayForm({
      amount: String(u.remaining),
      method: row.paymentMethod || "",
      notes: "",
    });
    setPayOpen(row.id);
  };

  const pay = async () => {
    const amt = Number(payForm.amount);
    if (!payOpen || !Number.isFinite(amt) || amt <= 0) {
      toast.error(t.errGeneric);
      return;
    }
    const r = await recordPurchasePaymentAction(payOpen, {
      amount: amt,
      method: payForm.method,
      notes: payForm.notes,
    });
    if (r.ok) {
      toast.success(t.toastSaved);
      setPayOpen(null);
      load();
    } else {
      toast.error(purchaseActionToastError(t, r));
    }
  };

  const activePayRow = useMemo(() => rows.find((x) => x.id === payOpen), [rows, payOpen]);

  return (
    <div className="space-y-4">
      {confirmDialog}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-border bg-card/70 p-3 sm:p-4">
        <Input
          placeholder={t.suppliersPurchaseSearch}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="max-w-xs border-border bg-background text-foreground"
        />
        <Button onClick={openCreate} className="bg-amber-500 text-black">
          <Plus className="h-4 w-4" />
          {t.suppliersAddPurchase}
        </Button>
      </div>

      {/* Phone: each purchase is a labelled card; wider screens keep the table. */}
      <div tabIndex={0} className="rounded-2xl border border-border sm:overflow-x-auto">
        <table className="block w-full text-sm text-muted-foreground sm:table">
          <thead className="hidden sm:table-header-group">
            <tr className="border-b border-border bg-muted/60 text-xs uppercase text-muted-foreground">
              <th className="p-2">{t.suppliersColPo}</th>
              <th className="p-2">{t.suppliersColDate}</th>
              <th className="p-2">{t.suppliersColSupplier}</th>
              <th className="p-2">{t.suppliersColItems}</th>
              <th className="p-2">{t.suppliersColTotal}</th>
              <th className="p-2">{t.suppliersColPaid}</th>
              <th className="p-2">{t.suppliersColPayStatus}</th>
              <th className="p-2">{t.suppliersColDelivery}</th>
              <th className="p-2">{t.suppliersColActions}</th>
            </tr>
          </thead>
          <tbody className="block divide-y divide-border sm:table-row-group sm:divide-y-0">
            {rows.length === 0 && (
              <tr>
                <td colSpan={9} className="block p-8 text-center text-muted-foreground sm:table-cell">{t.suppliersNoPurchases}</td>
              </tr>
            )}
            {rows.map((r) => {
              const u = purchaseRowUi(r);
              return (
              <tr key={r.id} className="block p-3 sm:table-row sm:border-b sm:border-border sm:p-0">
                <td data-label={t.suppliersColPo} className="flex items-center justify-between gap-3 py-1 before:text-xs before:font-medium before:text-muted-foreground before:content-[attr(data-label)] sm:table-cell sm:p-2 sm:before:content-none font-mono text-xs">{r.purchaseNumber}</td>
                <td data-label={t.suppliersColDate} className="flex items-center justify-between gap-3 py-1 before:text-xs before:font-medium before:text-muted-foreground before:content-[attr(data-label)] sm:table-cell sm:p-2 sm:before:content-none">{formatDate(r.createdAt, lang)}</td>
                <td data-label={t.suppliersColSupplier} className="flex items-center justify-between gap-3 py-1 before:text-xs before:font-medium before:text-muted-foreground before:content-[attr(data-label)] sm:table-cell sm:p-2 sm:before:content-none">{r.supplierName}</td>
                <td data-label={t.suppliersColItems} className="flex items-center justify-between gap-3 py-1 before:text-xs before:font-medium before:text-muted-foreground before:content-[attr(data-label)] sm:table-cell sm:p-2 sm:before:content-none">{r.itemCount}</td>
                <td data-label={t.suppliersColTotal} className="flex items-center justify-between gap-3 py-1 before:text-xs before:font-medium before:text-muted-foreground before:content-[attr(data-label)] sm:table-cell sm:p-2 sm:before:content-none">{fmt(r.totalAmount)}</td>
                <td data-label={t.suppliersColPaid} className="flex items-center justify-between gap-3 py-1 before:text-xs before:font-medium before:text-muted-foreground before:content-[attr(data-label)] sm:table-cell sm:p-2 sm:before:content-none">{fmt(r.paidAmount)}</td>
                <td data-label={t.suppliersColPayStatus} className="flex items-center justify-between gap-3 py-1 before:text-xs before:font-medium before:text-muted-foreground before:content-[attr(data-label)] sm:table-cell sm:p-2 sm:before:content-none">
                  <Badge
                    className={cn(
                      r.payment.key === "PAID" && "bg-emerald-600 text-white",
                      r.payment.key === "PARTIAL" && "bg-amber-600",
                      r.payment.key === "UNPAID" && "bg-muted text-muted-foreground",
                      r.payment.key === "OVERDUE" && "bg-red-600 text-white",
                      r.payment.key === "CANCELLED" && "bg-muted text-muted-foreground line-through"
                    )}
                  >
                    {t[PAY_LABEL[r.payment.key]] || r.payment.key}
                  </Badge>
                </td>
                <td data-label={t.suppliersColDelivery} className="flex items-center justify-between gap-3 py-1 before:text-xs before:font-medium before:text-muted-foreground before:content-[attr(data-label)] sm:table-cell sm:p-2 sm:before:content-none">{t[DELIVERY_LABEL[r.deliveryStatus]] || r.deliveryStatus}</td>
                <td data-label={t.suppliersColActions} className="flex items-center justify-between gap-3 py-1 before:text-xs before:font-medium before:text-muted-foreground before:content-[attr(data-label)] sm:table-cell sm:p-2 sm:before:content-none">
                  <div className={cn("flex flex-wrap gap-1", isRTL && "flex-row-reverse")}>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      title={t.suppliersTooltipPdf}
                      onClick={() => pdf(r.id)}
                    >
                      <FileText className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      disabled={!u.canPay}
                      title={u.canPay ? t.suppliersTooltipPay : t.suppliersPurchaseFullyPaid}
                      onClick={() => openPayDialog(r)}
                    >
                      <CreditCard className="h-4 w-4" />
                    </Button>
                    {u.canReceive ? (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-emerald-700 dark:text-emerald-400"
                        title={t.suppliersTooltipReceive}
                        onClick={async () => {
                          const x = await markPurchaseReceivedAction(r.id);
                          if (x.ok) {
                            toast.success(t.toastSaved);
                            load();
                          } else {
                            toast.error(purchaseActionToastError(t, x));
                          }
                        }}
                      >
                        <Truck className="h-4 w-4" />
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-red-700 dark:text-red-400 disabled:opacity-30"
                      disabled={!u.canDelete && !(isAdmin && u.canCancel)}
                      title={u.canDelete ? t.suppliersTooltipDelete : u.canCancel ? t.suppliersPoCancel : t.suppliersPoDeleteBlocked}
                      onClick={async () => {
                        if (u.canDelete) {
                          if (!(await confirm({ title: t.suppliersConfirmDeletePo, action: t.delete, danger: true }))) return;
                          const x = await deletePurchaseAction(r.id);
                          if (x.ok) {
                            toast.success(t.toastDeleted);
                            load();
                          } else toast.error(purchaseActionToastError(t, x));
                          return;
                        }
                        if (!isAdmin || !u.canCancel) return;
                        const ok = await confirm({
                          title: t.suppliersPoCancelTitle,
                          body: t.suppliersPoCancelBody,
                          action: t.suppliersPoCancel,
                          danger: true,
                        });
                        if (!ok) return;
                        const x = await cancelPurchaseAction(r.id);
                        if (x.ok) {
                          toast.success(t.toastSaved);
                          load();
                        } else toast.error(purchaseActionToastError(t, x));
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </td>
              </tr>
            );
            })}
          </tbody>
        </table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] w-full max-w-3xl overflow-y-auto border-border bg-card p-0 text-foreground">
          <DialogHeader className="border-b border-border px-4 py-4 sm:px-6 sm:py-5">
            <DialogTitle>{t.suppliersAddPurchase}</DialogTitle>
          </DialogHeader>
          {opts && (
            <div className="space-y-4 px-4 py-4 text-sm sm:px-6 sm:py-5">
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">{t.suppliersColSupplier} <span className="text-red-500">*</span></label>
                <select aria-label={t.suppliersColSupplier}
                  className="w-full rounded-lg border border-border bg-background p-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                  value={pForm.supplierId}
                  onChange={(e) => setPForm((p) => ({ ...p, supplierId: e.target.value }))}
                >
                  {opts.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium text-foreground">{t.suppliersAddLine}</p>
                {lines.map((l, i) => (
                <div key={i} className="grid gap-2 rounded-lg border border-border bg-muted/30 p-2 sm:grid-cols-4">
                  <select aria-label={t.inventorySelectProduct}
                    className="rounded-lg border border-border bg-background p-2 text-sm text-foreground sm:col-span-2 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                    value={l.productId}
                    onChange={(e) => {
                      const pr = opts.products.find((x) => x.id === e.target.value);
                      const next = [...lines];
                      next[i] = {
                        ...next[i],
                        productId: e.target.value,
                        unitCost: pr ? Number(pr.purchasePrice) : 0,
                      };
                      setLines(next);
                    }}
                  >
                    {opts.products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {(lang === "ar" && p.nameAr) || p.name}{p.sku ? ` (${p.sku})` : ""}
                      </option>
                    ))}
                  </select>
                  <Input
                    type="number"
                    min="1"
                    className="border-border bg-background"
                    value={l.quantity}
                    onChange={(e) => {
                      const next = [...lines];
                      next[i] = { ...next[i], quantity: e.target.value };
                      setLines(next);
                    }}
                  />
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    className="border-border bg-background"
                    value={l.unitCost}
                    onChange={(e) => {
                      const next = [...lines];
                      next[i] = { ...next[i], unitCost: e.target.value };
                      setLines(next);
                    }}
                  />
                </div>
                ))}
              </div>
              <Button
                type="button"
                variant="outline"
                className="border-border text-foreground"
                onClick={() => setLines((ls) => [...ls, { productId: opts.products[0]?.id || "", quantity: 1, unitCost: 0 }])}
              >
                + {t.suppliersAddLine}
              </Button>
              <p className="font-bold text-amber-700 dark:text-amber-400">
                {t.suppliersTotal}: {fmt(totalPreview)}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground">{t.suppliersColDue}</label>
                  <Input aria-label={t.suppliersColDue}
                    type="date"
                    className="border-border bg-background"
                    value={pForm.dueDate}
                    onChange={(e) => setPForm((p) => ({ ...p, dueDate: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground">{t.suppliersInvoiceRef}</label>
                  <Input aria-label={t.suppliersInvoiceRef}
                    placeholder={t.suppliersInvoiceRef}
                    className="border-border bg-background"
                    value={pForm.invoiceRef}
                    onChange={(e) => setPForm((p) => ({ ...p, invoiceRef: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-sm font-medium text-foreground">{t.suppliersPaidNow}</label>
                  <Input aria-label={t.suppliersPaidNow}
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder={t.suppliersPaidNow}
                    className="border-border bg-background"
                    value={pForm.paidAmount}
                    onChange={(e) => setPForm((p) => ({ ...p, paidAmount: e.target.value }))}
                  />
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2.5 text-sm text-foreground hover:bg-muted/50">
                <input
                  type="checkbox"
                  checked={pForm.receiveNow}
                  onChange={(e) => setPForm((p) => ({ ...p, receiveNow: e.target.checked }))}
                  className="h-4 w-4 accent-amber-500"
                />
                {t.suppliersReceiveNow}
              </label>
              <div className={cn("flex flex-col gap-2 border-t border-border pt-3 sm:flex-row sm:justify-end", isRTL && "sm:flex-row-reverse")}>
                <Button variant="ghost" onClick={() => setOpen(false)} type="button" className="w-full sm:w-auto">
                  {t.cancel}
                </Button>
                <Button className="w-full bg-amber-500 text-black sm:w-auto" onClick={submitPurchase}>
                  {t.save}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!payOpen} onOpenChange={(o) => !o && setPayOpen(null)}>
        <DialogContent className="w-full max-w-md border-border bg-card p-0 text-foreground">
          <DialogHeader className="border-b border-border px-4 py-4 sm:px-6 sm:py-5">
            <DialogTitle>{t.suppliersRecordPayment}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 px-4 py-4 sm:px-6 sm:py-5">
            {activePayRow ? (
              <div className="rounded-lg border border-border bg-muted/20 p-3 text-xs text-muted-foreground">
                <p className="font-mono text-foreground">{activePayRow.purchaseNumber}</p>
                <p className="mt-1">
                  {t.suppliersColTotal}: {fmt(Number(activePayRow.totalAmount))} · {t.suppliersColPaid}:{" "}
                  {fmt(Number(activePayRow.paidAmount))}
                </p>
                <p className="mt-1 font-semibold text-amber-700 dark:text-amber-400">
                  {t.suppliersPurchaseRemaining}: {fmt(purchaseRowUi(activePayRow).remaining)}
                </p>
              </div>
            ) : null}
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">{t.suppliersPayAmount} <span className="text-red-500">*</span></label>
              <Input aria-label={t.suppliersPayAmount}
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                className="border-border bg-background"
                value={payForm.amount}
                onChange={(e) => setPayForm((p) => ({ ...p, amount: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">{t.suppliersPayMethod}</label>
              <select aria-label={t.suppliersPayMethod}
                className="w-full rounded-lg border border-border bg-background p-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                value={payForm.method || "CASH"}
                onChange={(e) => setPayForm((p) => ({ ...p, method: e.target.value }))}
              >
                <option value="CASH">{lang === "ar" ? "نقداً" : "Cash"}</option>
                <option value="BANK_TRANSFER">{lang === "ar" ? "تحويل بنكي" : "Bank Transfer"}</option>
                <option value="CARD">{lang === "ar" ? "بطاقة" : "Card"}</option>
                <option value="CHECK">{lang === "ar" ? "شيك" : "Check"}</option>
              </select>
            </div>
            <div className={cn("flex flex-col gap-2 border-t border-border pt-3 sm:flex-row sm:justify-end", isRTL && "sm:flex-row-reverse")}>
              <Button variant="ghost" onClick={() => setPayOpen(null)} type="button" className="w-full sm:w-auto">
                {t.cancel}
              </Button>
              <Button className="w-full bg-amber-500 text-black sm:w-auto" onClick={pay}>
                {t.save}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ReportsTab({ t, isRTL }) {
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 5);
    return d.toISOString().slice(0, 10);
  });
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [data, setData] = useState(null);

  const load = async () => {
    const r = await loadReportsAction({ from, to });
    if (r.ok) setData(r);
    else toast.error(t.errGeneric);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pieData = (data?.bySupplier || []).slice(0, 8).map((x, i) => ({
    name: x.name,
    value: x.value,
    fill: ["#f59e0b", "#10b981", "#3b82f6", "#a855f7", "#ec4899", "#64748b", "#f97316", "#22c55e"][i % 8],
  }));

  const donut = (data?.byCategory || []).map((x, i) => ({
    name: x.name,
    value: x.value,
    fill: ["#f59e0b", "#10b981", "#3b82f6", "#a855f7"][i % 4],
  }));

  const exportReportsCsv = () => {
    if (!data) return;
    const lines = [
      "month,total",
      ...(data.monthly || []).map((m) => `${new Date(m.month).toISOString()},${m.total}`),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "purchase-report.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-2 rounded-2xl border border-border bg-card/70 p-3 sm:p-4">
        <div>
          <label className="text-xs text-muted-foreground">{t.suppliersReportFrom}</label>
          <Input aria-label={t.suppliersReportFrom} type="date" className="border-border bg-background text-foreground" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label className="text-xs text-muted-foreground">{t.suppliersReportTo}</label>
          <Input aria-label={t.suppliersReportTo} type="date" className="border-border bg-background text-foreground" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <Button className="bg-amber-500 text-black" onClick={load}>
          {t.suppliersApplyRange}
        </Button>
        <Button variant="outline" className="border-border text-foreground" onClick={exportReportsCsv}>
          <Download className="h-4 w-4" />
          CSV
        </Button>
      </div>

      {data && (
        <>
          <div className="grid gap-8 lg:grid-cols-2">
            <div className="h-72 rounded-2xl border border-border bg-card p-4">
              <h3 className="mb-2 text-sm font-bold text-foreground">{t.suppliersReportMonthly}</h3>
              <ResponsiveContainer width="100%" height="90%">
                <BarChart data={data.monthly.map((m) => ({ name: new Date(m.month).toLocaleDateString(undefined, { month: "short" }), total: m.total }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="name" tick={{ fill: "var(--muted-foreground)", fontSize: 10 }} />
                  <YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 10 }} />
                  <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", color: "var(--popover-foreground)" }} />
                  <Bar dataKey="total" fill="#f59e0b" />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="h-72 rounded-2xl border border-border bg-card p-4">
              <h3 className="mb-2 text-sm font-bold text-foreground">{t.suppliersReportBySupplier}</h3>
              <ResponsiveContainer width="100%" height="90%">
                <PieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label />
                  <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", color: "var(--popover-foreground)" }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="h-72 rounded-2xl border border-border bg-card p-4">
            <h3 className="mb-2 text-sm font-bold text-foreground">{t.suppliersReportByCategory}</h3>
            <ResponsiveContainer width="100%" height="90%">
              <PieChart>
                <Pie data={donut} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={50} outerRadius={90} paddingAngle={2} label />
                <Tooltip contentStyle={{ background: "#111", border: "1px solid #333" }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="rounded-2xl border border-border bg-card p-4">
            <h3 className="mb-2 text-sm font-bold text-foreground">{t.suppliersOutstandingList}</h3>
            <table className="w-full text-sm text-muted-foreground">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="p-2">{t.suppliersColPo}</th>
                  <th className="p-2">{t.suppliersColSupplier}</th>
                  <th className="p-2">{t.suppliersColDue}</th>
                  <th className="p-2">{t.suppliersColOutstanding}</th>
                </tr>
              </thead>
              <tbody>
                {(data.outstanding || []).map((o) => (
                  <tr key={o.id} className={cn("border-b border-border", o.overdue && "bg-red-500/10")}>
                    <td className="p-2 font-mono text-xs">{o.purchaseNumber}</td>
                    <td className="p-2">{o.supplierName}</td>
                    <td className="p-2">{o.dueDate ? new Date(o.dueDate).toLocaleDateString() : "—"}</td>
                    <td className="p-2">{fmt(o.outstanding)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
