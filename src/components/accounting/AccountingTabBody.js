"use client";

import { useState, useEffect } from "react";
import { m } from "framer-motion";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { printElementById } from "@/lib/print";
import { createTransaction, deleteTransaction, bulkDeleteTransactions, createLedgerInvoice, markLedgerInvoicePaid } from "@/app/actions/accounting";
import { toast } from "sonner";
import { UploadButton } from "@/lib/uploader";
import TransactionForm from "./TransactionForm";
import { formatDate } from "@/lib/account-format";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Wallet,
  ArrowUpRight,
  ArrowDownRight,
  ExternalLink,
} from "lucide-react";

const CHART_COLORS = ["#f59e0b", "#10b981", "#3b82f6", "#a855f7", "#ef4444", "#06b6d4", "#eab308"];

const EXPENSE_PRESETS = ["Rent", "Utilities", "Salaries", "Shipping", "Maintenance", "Marketing", "Supplies", "Taxes", "Other"];

function mapAccountingDeleteError(code, t) {
  switch (code) {
    case "locked_system_transaction":
      return t.accErrLockedSystemTx;
    case "manager_cannot_delete_income":
      return t.accErrManagerDeleteIncome;
    case "nothing_deletable":
      return t.accErrNothingDeletable;
    default:
      return code || t.genericError;
  }
}

// Western digits in both languages, as in the rest of the admin. The sign and digits are kept
// left-to-right so "−28,500" doesn't flip in Arabic.
function Money({ value, t, signed, negative }) {
  const n = Number(value) || 0;
  const str = Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
  const minus = negative ? n !== 0 : n < 0;
  const prefix = signed ? (n >= 0 ? "+" : "−") : minus ? "−" : "";
  return (
    <span className="tabular-nums inline-block whitespace-nowrap">
      <bdi dir="ltr">
        {prefix}
        {str}
      </bdi>{" "}
      {t.currency}
    </span>
  );
}

const fmtDate = (d, lang, withTime = false) => formatDate(d, lang, withTime);
const catLabel = (c, t) => t[`accCat_${c}`] || c;

function Delta({ type, pct, t, isRTL }) {
  const v = Number(pct) || 0;
  let positiveIsGood = true;
  if (type === "expenses") positiveIsGood = false;
  const flat = Math.abs(v) < 0.05;
  const good = positiveIsGood ? v >= 0 : v <= 0;
  const Icon = v >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold border",
        flat
          ? "border-border text-muted-foreground bg-muted/40"
          : good
            ? "border-emerald-500/40 text-emerald-700 dark:text-emerald-400 bg-emerald-500/10"
            : "border-red-500/40 text-red-700 dark:text-red-400 bg-red-500/10"
      )}
    >
      {!flat && <Icon className="h-3 w-3" />}
      <bdi dir="ltr">{Math.abs(v).toFixed(1)}%</bdi> {t.accVsPrev}
    </span>
  );
}

export function AccountingTabBody({ tab, data, t, lang, isRTL, permissions, onRefresh }) {
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [editTx, setEditTx] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [selected, setSelected] = useState(() => new Set());

  const [expForm, setExpForm] = useState({
    date: new Date().toISOString().split("T")[0],
    category: "Rent",
    amount: "",
    description: "",
    notes: "",
    paymentMethod: "CASH",
    receiptUrl: "",
  });

  const [invForm, setInvForm] = useState({
    direction: "PAYABLE",
    partyName: "",
    amount: "",
    dueDate: "",
    notes: "",
  });

  useEffect(() => {
    setSelected(new Set());
  }, [tab, data?.range?.start]);

  if (!data?.ok) {
    return (
      <div className="rounded-2xl border border-border bg-card/80 p-12 text-center text-muted-foreground">
        <p>{t.accLoadError}</p>
        <Button variant="outline" className="mt-4 border-border" onClick={onRefresh}>
          {t.accRetry}
        </Button>
      </div>
    );
  }

  if (tab === "dashboard") {
    const { kpis, stacked, pie, recent, owed } = data;
    const barData = (stacked || []).map((r) => ({
      name: r.month,
      store: r.store,
      pos: r.pos,
      other: r.other,
    }));
    const pieData = (pie || []).map((x) => ({ ...x, name: catLabel(x.name, t) }));

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[
            {
              key: "rev",
              label: t.accKpiRevenue,
              value: kpis.totalRevenue,
              delta: kpis.delta.revenuePct,
              dType: "revenue",
              icon: TrendingUp,
              color: "emerald",
            },
            {
              key: "exp",
              label: t.accKpiExpenses,
              value: kpis.totalExpenses,
              delta: kpis.delta.expensesPct,
              dType: "expenses",
              icon: TrendingDown,
              color: "red",
            },
            {
              key: "net",
              label: t.accKpiNet,
              value: kpis.netProfit,
              delta: kpis.delta.netPct,
              dType: "net",
              icon: DollarSign,
              color: kpis.netProfit >= 0 ? "amber" : "red",
            },
            {
              key: "cash",
              label: t.accKpiCash,
              value: kpis.cashBalance,
              delta: kpis.delta.cashPct,
              dType: "revenue",
              icon: Wallet,
              color: "sky",
            },
          ].map((card, i) => (
            <m.div
              key={card.key}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.06 }}
              className="relative overflow-hidden rounded-2xl border border-border bg-card p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">{card.label}</p>
                  <p
                    className={cn(
                      "mt-2 text-xl font-bold tabular-nums",
                      card.key === "net" && card.value < 0 && "text-red-700 dark:text-red-400",
                      card.key === "net" && card.value >= 0 && "text-emerald-700 dark:text-emerald-400",
                      card.key !== "net" && "text-foreground"
                    )}
                  >
                    <Money value={card.value} lang={lang} t={t} />
                  </p>
                </div>
                <div className={cn("rounded-xl p-2.5", card.color === "emerald" && "bg-emerald-500/10", card.color === "red" && "bg-red-500/10", card.color === "amber" && "bg-amber-500/10", card.color === "sky" && "bg-sky-500/10")}>
                  <card.icon className={cn("h-5 w-5", card.color === "emerald" && "text-emerald-700 dark:text-emerald-400", card.color === "red" && "text-red-700 dark:text-red-400", card.color === "amber" && "text-accent-text", card.color === "sky" && "text-sky-700 dark:text-sky-400")} />
                </div>
              </div>
              <div className={`mt-3 ${isRTL ? "text-right" : "text-left"}`}>
                <Delta type={card.dType} pct={card.delta} t={t} isRTL={isRTL} />
              </div>
            </m.div>
          ))}
        </div>

        {owed && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { k: "sup", label: t.accOwedSuppliers, v: owed.toSuppliers },
              { k: "cus", label: t.accOwedCustomers, v: owed.fromCustomers },
              { k: "bill", label: t.accOwedBills, v: owed.bills },
            ].map((x) => (
              <div key={x.k} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm">
                <span className="text-muted-foreground">{x.label}</span>
                <span className="font-semibold"><Money value={x.v} t={t} /></span>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-border bg-card p-4">
            <h3 className="mb-4 text-sm font-semibold text-foreground">{t.accChartStoreVsPos}</h3>
            {barData.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">{t.accNoData}</p>
            ) : (
              <div className="h-64 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={barData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="name" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                    <YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--popover-foreground)" }}
                      labelStyle={{ color: "var(--muted-foreground)" }}
                    />
                    <Legend />
                    <Bar dataKey="store" stackId="a" fill="#10b981" name={t.accSourceStore} />
                    <Bar dataKey="pos" stackId="a" fill="#f59e0b" name={t.accSourcePos} />
                    <Bar dataKey="other" stackId="a" fill="#6b7280" name={t.accSourceOther} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
          <div className="rounded-2xl border border-border bg-card p-4">
            <h3 className="mb-4 text-sm font-semibold text-foreground">{t.accChartExpenseCats}</h3>
            {pieData.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">{t.accNoData}</p>
            ) : (
              <div className="h-64 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                      {pieData.map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", color: "var(--popover-foreground)" }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          <div className={`accounting-no-print mb-3 flex flex-wrap items-center justify-between gap-2 ${isRTL ? "flex-row-reverse" : ""}`}>
            <h3 className="text-sm font-semibold text-foreground">{t.accRecentActivity}</h3>
            <Button size="sm" variant="outline" className="border-border text-foreground" onClick={() => setExpenseOpen(true)}>
              {t.accAddExpense}
            </Button>
          </div>
          <ul className="divide-y divide-border">
            {(recent || []).length === 0 && <li className="py-6 text-center text-muted-foreground">{t.accNoData}</li>}
            {(recent || []).map((r) => (
              <li key={r.id + r.kind} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div className={cn("min-w-0", isRTL ? "text-right" : "text-left")}>
                  <p className="truncate font-medium text-foreground">{r.label}</p>
                  <p className="text-xs text-muted-foreground">{r.sub}</p>
                </div>
                <span className={cn("tabular-nums font-semibold", r.amount >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>
                  <Money value={r.amount} lang={lang} t={t} signed />
                </span>
              </li>
            ))}
          </ul>
        </div>

        <ExpenseDialog
          open={expenseOpen}
          onOpenChange={setExpenseOpen}
          t={t}
          lang={lang}
          isRTL={isRTL}
          form={expForm}
          setForm={setExpForm}
          onSaved={() => {
            setExpenseOpen(false);
            onRefresh();
          }}
        />
      </div>
    );
  }

  if (tab === "revenues") {
    const { revenues, expenses } = data;
    return (
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <DataTable
          title={t.accKpiRevenue}
          lang={lang}
          rows={revenues?.rows}
          total={revenues?.total}
          cols={[
            { key: "date", label: t.accountingColDate, render: (r) => fmtDate(r.date, lang) },
            { key: "source", label: t.accColSource, render: (r) => (r.source === "pos" ? t.accSourcePos : r.source === "store" ? t.accSourceStore : t.accSourceOther) },
            {
              key: "status",
              label: t.accColStatus,
              render: (r) => (
                <Badge className="border border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">{r.status === "posted" ? t.accStatusPaid : r.status}</Badge>
              ),
            },
            { key: "amount", label: t.accountingColAmount, render: (r) => <Money value={r.amount} lang={lang} t={t} />, num: true },
          ]}
          t={t}
          isRTL={isRTL}
          extra={
            <Button size="sm" className="bg-amber-500 text-black" onClick={() => setExpenseOpen(true)}>
              {t.accAddExpense}
            </Button>
          }
        />
        <DataTable
          title={t.accKpiExpenses}
          lang={lang}
          rows={expenses?.rows}
          total={expenses?.total}
          cols={[
            { key: "date", label: t.accountingColDate, render: (r) => fmtDate(r.date, lang) },
            { key: "category", label: t.accountingColCategory, render: (r) => catLabel(r.category, t) },
            { key: "description", label: t.accountingColDesc, render: (r) => <span className="max-w-[180px] truncate">{r.description}</span> },
            { key: "paidBy", label: t.accColPaidBy, render: (r) => r.paidBy },
            { key: "amount", label: t.accountingColAmount, render: (r) => <Money value={r.amount} lang={lang} t={t} />, num: true },
          ]}
          t={t}
          isRTL={isRTL}
          actions={(r) =>
            r.editable ? (
              <Button variant="ghost" size="sm" className="text-accent-text" onClick={() => { setEditTx({ ...r, type: "OUTGOING" }); setFormOpen(true); }}>
                {t.accEditExpense}
              </Button>
            ) : null
          }
        />
        <TransactionForm
          isOpen={formOpen}
          onClose={() => { setFormOpen(false); setEditTx(null); onRefresh(); }}
          transaction={editTx}
        />
        <ExpenseDialog
          open={expenseOpen}
          onOpenChange={setExpenseOpen}
          t={t}
          lang={lang}
          isRTL={isRTL}
          form={expForm}
          setForm={setExpForm}
          onSaved={() => {
            setExpenseOpen(false);
            onRefresh();
          }}
        />
      </div>
    );
  }

  if (tab === "pl") {
    const { statement, trend } = data;
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-border bg-card p-6 space-y-3 max-w-lg">
          <PlLine label={t.accPlSales} value={statement.sales ?? statement.grossRevenue} lang={lang} t={t} tone="in" />
          {Number(statement.refunds) > 0 && (
            <PlLine label={t.accPlRefunds} value={statement.refunds} lang={lang} t={t} tone="out" />
          )}
          <PlLine label={t.accPlGrossRevenue} value={statement.grossRevenue} lang={lang} t={t} tone="plain" />
          <PlLine label={t.accPlCogs} value={statement.cogs} lang={lang} t={t} tone="out" />
          <PlLine label={t.accPlGrossProfit} value={statement.grossProfit} lang={lang} t={t} tone="net" />
          <PlLine label={t.accPlOpEx} value={statement.operatingExpenses} lang={lang} t={t} tone="out" />
          <div className="border-t border-border pt-3 mt-2">
            <PlLine label={t.accPlNet} value={statement.netProfit} lang={lang} t={t} tone="emphasis" />
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <h3 className="mb-2 text-sm font-semibold">{t.accPlTrend}</h3>
          {(trend || []).every((p) => !p.netProfit && !p.grossRevenue) ? (
            <p className="py-10 text-center text-sm text-muted-foreground">{t.accNoData}</p>
          ) : (
          <div className="h-72 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ffffff18" />
                <XAxis dataKey="label" tick={{ fill: "#9ca3af", fontSize: 11 }} />
                <YAxis tick={{ fill: "#9ca3af", fontSize: 11 }} />
                <Tooltip contentStyle={{ background: "#111827", border: "1px solid #ffffff22" }} />
                <Line type="monotone" dataKey="netProfit" stroke="#f59e0b" strokeWidth={2} dot={false} name={t.accKpiNet} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          )}
        </div>
        <div className="accounting-no-print flex gap-2">
          <Button type="button" variant="outline" className="border-border" onClick={() => printElementById("accounting-tab-print")}>
            {t.accExportPdf}
          </Button>
        </div>
      </div>
    );
  }

  if (tab === "cashflow") {
    const { rows, monthly, openingBalance, closingBalance } = data;
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">{t.accCashOpening}</p>
            <p className="text-lg font-bold text-foreground tabular-nums">
              <Money value={openingBalance} lang={lang} t={t} />
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">{t.accCashClosing}</p>
            <p className="text-lg font-bold text-foreground tabular-nums">
              <Money value={closingBalance} lang={lang} t={t} />
            </p>
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <h3 className="mb-2 text-sm font-semibold">{t.accCashMonthlyChart}</h3>
          <div className="h-64 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ffffff18" />
                <XAxis dataKey="month" tick={{ fill: "#9ca3af", fontSize: 10 }} />
                <YAxis tick={{ fill: "#9ca3af", fontSize: 10 }} />
                <Tooltip contentStyle={{ background: "#111827", border: "1px solid #ffffff22" }} />
                <Legend />
                <Bar dataKey="in" fill="#10b981" name={t.accCashIn} />
                <Bar dataKey="out" fill="#ef4444" name={t.accCashOut} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div tabIndex={0} className="overflow-x-auto rounded-2xl border border-border">
          <table className={`w-full min-w-[640px] text-sm ${isRTL ? "text-right" : "text-left"}`}>
            <thead className="bg-muted/60 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">{t.accountingColDate}</th>
                <th className="px-4 py-3">{t.accCashIn}</th>
                <th className="px-4 py-3">{t.accCashOut}</th>
                <th className="px-4 py-3">{t.accCashRunning}</th>
                <th className="px-4 py-3">{t.accountingColDesc}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-foreground">
              {(rows || []).length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                    {t.accNoData}
                  </td>
                </tr>
              )}
              {(rows || []).map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-2 whitespace-nowrap tabular-nums">{fmtDate(r.date, lang, true)}</td>
                  <td className="px-4 py-2 text-emerald-700 dark:text-emerald-400 tabular-nums">{r.in > 0 ? <Money value={r.in} lang={lang} t={t} /> : "—"}</td>
                  <td className="px-4 py-2 text-red-700 dark:text-red-400 tabular-nums">{r.out > 0 ? <Money value={r.out} lang={lang} t={t} /> : "—"}</td>
                  <td className="px-4 py-2 font-medium tabular-nums">
                    <Money value={r.balance} lang={lang} t={t} />
                  </td>
                  <td className="px-4 py-2 max-w-[200px] truncate text-muted-foreground">{r.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (tab === "invoices") {
    const { ledger, sales, overdueCount } = data;

    const statusBadge = (s) => {
      const map = {
        PAID: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
        PENDING: "bg-amber-500/15 text-accent-text border-amber-500/30",
        OVERDUE: "bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30",
        CANCELLED: "bg-gray-500/15 text-muted-foreground border-gray-500/30",
      };
      const label =
        s === "PAID" ? t.accStatusPaid : s === "PENDING" ? t.accStatusPending : s === "OVERDUE" ? t.accStatusOverdue : s === "CANCELLED" ? t.accStatusCancelled : s;
      return <Badge className={cn("border", map[s] || map.PENDING)}>{label}</Badge>;
    };

    return (
      <div className="space-y-8">
        <div className="accounting-no-print flex flex-wrap gap-2">
          <Button className="bg-amber-500 text-black" onClick={() => setInvoiceOpen(true)}>
            {t.accAddInvoice}
          </Button>
        </div>

        <InvoiceDialog
          open={invoiceOpen}
          onOpenChange={setInvoiceOpen}
          form={invForm}
          setForm={setInvForm}
          t={t}
          isRTL={isRTL}
          onSaved={() => {
            setInvoiceOpen(false);
            onRefresh();
          }}
        />

        <section>
          <h3 className="mb-3 text-sm font-semibold text-foreground">{t.accInvoicesLedger}</h3>
          <div tabIndex={0} className="overflow-x-auto rounded-2xl border border-border">
            <table className={`w-full min-w-[720px] text-sm ${isRTL ? "text-right" : "text-left"}`}>
              <thead className="bg-muted/60 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">{t.accColInvoiceNo}</th>
                  <th className="px-4 py-3">{t.accColParty}</th>
                  <th className="px-4 py-3">{t.accFilterDirection}</th>
                  <th className="px-4 py-3">{t.accountingColAmount}</th>
                  <th className="px-4 py-3">{t.accColDue}</th>
                  <th className="px-4 py-3">{t.accColStatus}</th>
                  <th className="px-4 py-3 accounting-no-print">{t.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(ledger || []).length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                      {t.accNoData}
                    </td>
                  </tr>
                )}
                {(ledger || []).map((inv) => (
                  <tr key={inv.id} className={inv.displayStatus === "OVERDUE" ? "bg-red-500/5" : ""}>
                    <td className="px-4 py-2 font-mono text-xs">{inv.invoiceNumber}</td>
                    <td className="px-4 py-2">
                      <div className="font-medium">{inv.partyName}</div>
                      {inv.partyPhone && (
                        <a href={`tel:${inv.partyPhone}`} dir="ltr" className="block text-xs text-muted-foreground tabular-nums">
                          {inv.partyPhone}
                        </a>
                      )}
                      {inv.notes && <div className="text-xs text-muted-foreground whitespace-pre-line">{inv.notes}</div>}
                    </td>
                    <td className="px-4 py-2">{inv.direction === "PAYABLE" ? t.accInvoicePayable : t.accInvoiceReceivable}</td>
                    <td className="px-4 py-2 tabular-nums">
                      <Money value={inv.amount} lang={lang} t={t} />
                    </td>
                    <td className="px-4 py-2 text-muted-foreground">{inv.dueDate ? fmtDate(inv.dueDate, lang) : "—"}</td>
                    <td className="px-4 py-2">{statusBadge(inv.displayStatus)}</td>
                    <td className="px-4 py-2 accounting-no-print">
                      {inv.status === "PENDING" && (
                        <Button size="sm" variant="outline" className="border-emerald-500/40 text-emerald-700 dark:text-emerald-400" onClick={async () => {
                          const res = await markLedgerInvoicePaid({ id: inv.id });
                          if (res.success) toast.success(t.accStatusPaid);
                          else toast.error(res.error);
                          onRefresh();
                        }}>
                          {t.accMarkPaid}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <h3 className="mb-3 text-sm font-semibold text-foreground">{t.accInvoicesSales}</h3>
          <div tabIndex={0} className="overflow-x-auto rounded-2xl border border-border">
            <table className={`w-full min-w-[640px] text-sm ${isRTL ? "text-right" : "text-left"}`}>
              <thead className="bg-muted/60 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">{t.accColInvoiceNo}</th>
                  <th className="px-4 py-3">{t.accColParty}</th>
                  <th className="px-4 py-3">{t.accountingColAmount}</th>
                  <th className="px-4 py-3">{t.accColStatus}</th>
                  <th className="px-4 py-3 accounting-no-print">{t.suppliersColActions || (lang === "ar" ? "إجراءات" : "Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(sales || []).length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                      {t.accNoData}
                    </td>
                  </tr>
                )}
                {(sales || []).map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-4 py-2 font-mono text-xs">{inv.invoiceNumber}</td>
                    <td className="px-4 py-2">{inv.partyName}</td>
                    <td className="px-4 py-2 tabular-nums">
                      <Money value={inv.amount} lang={lang} t={t} />
                    </td>
                    <td className="px-4 py-2">{statusBadge(inv.displayStatus)}</td>
                    <td className="px-4 py-2 accounting-no-print">
                      {inv.orderId && (
                        <a
                          href={`/orders/${inv.orderId}/invoice`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs text-muted-foreground hover:border-amber-500/50 hover:text-foreground"
                        >
                          <ExternalLink className="h-3 w-3" />
                          {lang === "ar" ? "عرض" : "View"}
                        </a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (tab === "expenses") {
    const { expenses, pie } = data;
    const toggle = (id) => {
      setSelected((prev) => {
        const n = new Set(prev);
        if (n.has(id)) n.delete(id);
        else n.add(id);
        return n;
      });
    };

    return (
      <div className="space-y-6">
        <div className="accounting-no-print flex flex-wrap items-center gap-2">
          <Button className="bg-amber-500 text-black" onClick={() => setExpenseOpen(true)}>
            {t.accAddExpense}
          </Button>
          {permissions.canBulkDelete && (
            <Button
              variant="destructive"
              disabled={selected.size === 0}
              onClick={async () => {
                if (!window.confirm(t.accountingDeleteConfirm)) return;
                const res = await bulkDeleteTransactions([...selected]);
                if (res.success) {
                  if (res.skipped > 0) toast.message(t.accBulkDeletedPartial);
                  else toast.success(t.toastDeleted || t.save);
                  setSelected(new Set());
                  onRefresh();
                } else toast.error(mapAccountingDeleteError(res.error, t));
              }}
            >
              {t.accBulkDelete}
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div tabIndex={0} className="lg:col-span-2 overflow-x-auto rounded-2xl border border-border">
            <table className={`w-full min-w-[800px] text-sm ${isRTL ? "text-right" : "text-left"}`}>
              <thead className="bg-muted/60 text-xs uppercase text-muted-foreground">
                <tr>
                  {permissions.canBulkDelete && (
                    <th className="px-3 py-3 w-10">
                      <input
                        type="checkbox"
                        aria-label={t.accSelectAll}
                        className="rounded border-border"
                        onChange={(e) => {
                          if (e.target.checked) setSelected(new Set((expenses?.rows || []).filter((x) => x.editable).map((x) => x.id)));
                          else setSelected(new Set());
                        }}
                      />
                    </th>
                  )}
                  <th className="px-4 py-3">{t.accountingColDate}</th>
                  <th className="px-4 py-3">{t.accountingColCategory}</th>
                  <th className="px-4 py-3">{t.accountingColDesc}</th>
                  <th className="px-4 py-3">{t.accountingColAmount}</th>
                  <th className="px-4 py-3">{t.accFilterPayment}</th>
                  <th className="px-4 py-3 accounting-no-print">{t.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(expenses?.rows || []).map((r) => (
                  <tr key={r.id}>
                    {permissions.canBulkDelete && (
                      <td className="px-3 py-2">
                        {r.editable ? (
                          <input type="checkbox" aria-label={r.description || r.category} checked={selected.has(r.id)} onChange={() => toggle(r.id)} className="rounded border-border" />
                        ) : null}
                      </td>
                    )}
                    <td className="px-4 py-2 whitespace-nowrap">{new Date(r.date).toLocaleDateString()}</td>
                    <td className="px-4 py-2">{catLabel(r.category, t)}</td>
                    <td className="px-4 py-2 max-w-[200px] truncate">{r.description}</td>
                    <td className="px-4 py-2 tabular-nums text-red-700 dark:text-red-300">
                      <Money value={r.amount} lang={lang} t={t} />
                    </td>
                    <td className="px-4 py-2">{r.paidBy}</td>
                    <td className="px-4 py-2 accounting-no-print space-x-1">
                      {r.editable && (
                        <>
                          <Button variant="ghost" size="sm" className="text-accent-text" onClick={() => { setEditTx({ ...r, type: "OUTGOING" }); setFormOpen(true); }}>
                            {t.accEditExpense}
                          </Button>
                          {permissions.canDelete && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-red-700 dark:text-red-400"
                              onClick={async () => {
                                if (!window.confirm(t.accountingDeleteConfirm)) return;
                                const res = await deleteTransaction(r.id);
                                if (res.success) {
                                  toast.success(t.toastDeleted || t.save);
                                  onRefresh();
                                } else toast.error(mapAccountingDeleteError(res.error, t));
                              }}
                            >
                              {t.accDelete}
                            </Button>
                          )}
                        </>
                      )}
                      {r.receiptUrl && (
                        <a href={r.receiptUrl} target="_blank" rel="noreferrer" className="text-sky-700 dark:text-sky-400 text-xs underline">
                          {t.accReceipt}
                        </a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="rounded-2xl border border-border bg-card p-4">
            <h3 className="text-sm font-semibold mb-2">{t.accChartExpenseCats}</h3>
            <div className="h-56 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={(pie || []).map((x) => ({ ...x, name: catLabel(x.name, t) }))} dataKey="value" nameKey="name" innerRadius={50} outerRadius={70} paddingAngle={2}>
                    {(pie || []).map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ background: "#111827", border: "1px solid #ffffff22" }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <p className="text-[10px] text-muted-foreground mt-2">{t.accExpenseCategoriesHint}</p>
          </div>
        </div>

        <ExpenseDialog
          open={expenseOpen}
          onOpenChange={setExpenseOpen}
          t={t}
          lang={lang}
          isRTL={isRTL}
          form={expForm}
          setForm={setExpForm}
          onSaved={() => {
            setExpenseOpen(false);
            onRefresh();
          }}
        />
        <TransactionForm isOpen={formOpen} onClose={() => { setFormOpen(false); setEditTx(null); onRefresh(); }} transaction={editTx} />
      </div>
    );
  }

  if (tab === "reports") {
    const { report } = data;
    const { pl, cats, revSplit, top } = report || {};

    const exportCsv = (name, headers, rows) => {
      const esc = (c) => `"${String(c).replace(/"/g, '""')}"`;
      const line = (arr) => arr.map(esc).join(",");
      const body = [line(headers), ...rows.map((r) => line(r))].join("\n");
      const blob = new Blob([body], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${name}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    };

    return (
      <div id="accounting-report-print" className="space-y-8">
        <div className="accounting-no-print flex flex-wrap gap-2">
          <Button
            variant="outline"
            className="border-border"
            onClick={() =>
              exportCsv("monthly-summary", ["Metric", "Value"], [
                ["Gross revenue", pl?.grossRevenue],
                ["COGS", pl?.cogs],
                ["Gross profit", pl?.grossProfit],
                ["Operating expenses", pl?.operatingExpenses],
                ["Net profit", pl?.netProfit],
              ])
            }
          >
            {t.accExportCsv}
          </Button>
          <Button variant="outline" className="border-border" onClick={() => printElementById("accounting-report-print")}>
            {t.accPrint}
          </Button>
        </div>

        <section className="rounded-2xl border border-border bg-card p-6">
          <h3 className="text-lg font-semibold text-foreground mb-4">{t.accReportMonthly}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <ReportRow label={t.accPlGrossRevenue} value={pl?.grossRevenue} lang={lang} t={t} />
            <ReportRow label={t.accPlCogs} value={pl?.cogs} lang={lang} t={t} />
            <ReportRow label={t.accPlGrossProfit} value={pl?.grossProfit} lang={lang} t={t} />
            <ReportRow label={t.accPlOpEx} value={pl?.operatingExpenses} lang={lang} t={t} />
            <ReportRow label={t.accPlNet} value={pl?.netProfit} lang={lang} t={t} strong />
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-6">
          <h3 className="text-lg font-semibold text-foreground mb-4">{t.accReportExpenseByCat}</h3>
          <ul className="space-y-2 text-sm">
            {(cats || []).map((c) => (
              <li key={c.name} className="flex justify-between border-b border-border py-2">
                <span>{lang === "ar" ? t[c.name] || c.name : c.name}</span>
                <Money value={c.value} lang={lang} t={t} />
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-border bg-card p-6">
          <h3 className="text-lg font-semibold text-foreground mb-4">{t.accReportRevBySource}</h3>
          <div className="h-56 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revSplit || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ffffff18" />
                <XAxis dataKey="month" tick={{ fill: "#9ca3af", fontSize: 10 }} />
                <YAxis tick={{ fill: "#9ca3af", fontSize: 10 }} />
                <Tooltip contentStyle={{ background: "#111827", border: "1px solid #ffffff22" }} />
                <Legend />
                <Bar dataKey="store" fill="#10b981" name={t.accSourceStore} />
                <Bar dataKey="pos" fill="#f59e0b" name={t.accSourcePos} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-6">
          <h3 className="text-lg font-semibold text-foreground mb-4">{t.accReportTopProducts}</h3>
          <table className={`w-full text-sm ${isRTL ? "text-right" : "text-left"}`}>
            <thead className="text-xs uppercase text-muted-foreground">
              <tr>
                <th className="py-2">{t.inventoryColProduct}</th>
                <th className="py-2">{t.adminTotal}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {(top || []).map((p) => (
                <tr key={p.productId}>
                  <td className="py-2">{lang === "ar" ? p.nameAr || p.name : p.nameEn || p.name}</td>
                  <td className="py-2 tabular-nums">
                    <Money value={p.revenue} lang={lang} t={t} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    );
  }

  return null;
}

function PlLine({ label, value, lang, t, tone }) {
  const n = Number(value) || 0;
  const pos = "text-emerald-700 dark:text-emerald-400";
  const neg = "text-red-700 dark:text-red-400";
  const color =
    tone === "in"
      ? pos
      : tone === "out"
        ? neg
        : tone === "net"
          ? n >= 0 ? pos : neg
          : tone === "emphasis"
            ? cn("font-bold", n >= 0 ? pos : neg)
            : "text-foreground";
  const display = <Money value={n} t={t} negative={tone === "out"} />;
  return (
    <div className="flex justify-between gap-4 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={cn("tabular-nums font-medium", color)}>{display}</span>
    </div>
  );
}

function ReportRow({ label, value, lang, t, strong }) {
  return (
    <div className="flex justify-between border-b border-border py-2">
      <span className="text-muted-foreground">{label}</span>
      <span className={cn("tabular-nums font-semibold", strong && (value >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400"))}>
        <Money value={value} lang={lang} t={t} />
      </span>
    </div>
  );
}

function DataTable({ title, rows, total, cols, t, lang, isRTL, actions, extra }) {
  return (
    <div className="rounded-2xl border border-border bg-card flex flex-col">
      <div className={`flex flex-wrap items-center justify-between gap-2 border-b border-border p-4 ${isRTL ? "flex-row-reverse" : ""}`}>
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {extra}
      </div>
      <div tabIndex={0} className="overflow-x-auto">
        <table className={`w-full min-w-[480px] text-sm ${isRTL ? "text-right" : "text-left"}`}>
          <thead className="bg-muted/60 text-xs uppercase text-muted-foreground">
            <tr>
              {cols.map((c) => (
                <th key={c.key} className={cn("px-4 py-3", c.num && (isRTL ? "text-left" : "text-right"))}>
                  {c.label}
                </th>
              ))}
              {actions && <th className="px-4 py-3 accounting-no-print">{t.actions}</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-foreground">
            {(rows || []).length === 0 && (
              <tr>
                <td colSpan={cols.length + (actions ? 1 : 0)} className="px-4 py-8 text-center text-muted-foreground">
                  {t.accNoData}
                </td>
              </tr>
            )}
            {(rows || []).map((r) => (
              <tr key={r.id}>
                {cols.map((c) => (
                  <td key={c.key} className={cn("px-4 py-2", c.num && (isRTL ? "text-left" : "text-right"))}>
                    {c.render(r)}
                  </td>
                ))}
                {actions && <td className="px-4 py-2 accounting-no-print">{actions(r)}</td>}
              </tr>
            ))}
          </tbody>
          {(rows || []).length > 0 && (
            <tfoot>
              <tr className="border-t border-border bg-muted/40 font-semibold text-foreground">
                <td colSpan={Math.max(1, cols.length - 1)} className="px-4 py-3">
                  {t.accTotals}
                </td>
                <td className={cn("px-4 py-3 tabular-nums", isRTL ? "text-left" : "text-right")}>
                  <Money value={total} lang={lang} t={t} />
                </td>
                {actions && <td className="accounting-no-print" />}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}

function ExpenseDialog({ open, onOpenChange, t, lang, isRTL, form, setForm, onSaved }) {
  const [loading, setLoading] = useState(false);
  const submit = async () => {
    setLoading(true);
    try {
      const res = await createTransaction({
        type: "OUTGOING",
        amount: form.amount,
        description: form.description || form.notes || "Expense",
        category: form.category,
        reference: null,
        date: form.date,
        paymentMethod: form.paymentMethod,
        receiptUrl: form.receiptUrl || null,
      });
      if (res.success) {
        toast.success(t.save);
        onSaved();
        setForm((f) => ({ ...f, amount: "", description: "", notes: "", receiptUrl: "" }));
      } else toast.error(res.error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-card border-border text-foreground max-w-md px-5 pt-6 pb-0 sm:px-6">
        <DialogHeader className="pr-8">
          <DialogTitle>{t.accAddExpense}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-3 sm:py-4">
          <Input type="date" aria-label={t.accountingDate} value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} className="bg-background border-border" />
          <Select value={form.category} onValueChange={(v) => setForm((f) => ({ ...f, category: v }))}>
            <SelectTrigger aria-label={t.accountingCategory} className="bg-background border-border">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-background border-border text-foreground">
              {EXPENSE_PRESETS.map((c) => (
                <SelectItem key={c} value={c}>
                  {catLabel(c, t)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input placeholder={t.accountingColAmount} type="number" step="0.01" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} className="bg-background border-border tabular-nums" dir="ltr" />
          <Input placeholder={t.accountingColDesc} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} className="bg-background border-border" />
          <Input placeholder={t.accNotes} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} className="bg-background border-border" />
          <Select value={form.paymentMethod} onValueChange={(v) => setForm((f) => ({ ...f, paymentMethod: v }))}>
            <SelectTrigger aria-label={t.accFilterPayment} className="bg-background border-border">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-background border-border text-foreground">
              <SelectItem value="CASH">CASH</SelectItem>
              <SelectItem value="BANK_TRANSFER">BANK_TRANSFER</SelectItem>
              <SelectItem value="CARD">CARD</SelectItem>
            </SelectContent>
          </Select>
          <div className="rounded-xl border border-dashed border-border px-4 py-4">
            <UploadButton
              endpoint="expenseReceipt"
              content={{
                button: ({ ready }) => (ready ? t.accReceipt : t.saving),
                allowedContent: "Image max 4MB",
              }}
              className="rounded-md bg-amber-500 px-4 py-2 font-bold text-black hover:bg-amber-600 disabled:opacity-60"
              onClientUploadComplete={(res) => {
                if (res?.[0]?.url) setForm((f) => ({ ...f, receiptUrl: res[0].url }));
              }}
              onUploadError={(err) => toast.error(err.message)}
            />
          </div>
        </div>
        <DialogFooter
          className={cn(
            "-mx-5 -mb-5 mt-2 rounded-b-xl border-border bg-muted/40 sm:-mx-6 sm:-mb-6",
            isRTL && "flex-row-reverse"
          )}
        >
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t.accClose}
          </Button>
          <Button className="bg-amber-500 text-black" disabled={loading} onClick={submit}>
            {t.accSave}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function InvoiceDialog({ open, onOpenChange, form, setForm, t, isRTL, onSaved }) {
  const [loading, setLoading] = useState(false);
  const submit = async () => {
    setLoading(true);
    try {
      const res = await createLedgerInvoice({
        direction: form.direction,
        partyName: form.partyName,
        partyPhone: form.partyPhone || null,
        amount: parseFloat(form.amount),
        dueDate: form.dueDate || null,
        notes: form.notes || null,
      });
      if (res.success) {
        toast.success(t.save);
        onSaved();
        setForm({ direction: "PAYABLE", partyName: "", partyPhone: "", amount: "", dueDate: "", notes: "" });
      } else toast.error(res.error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-card border-border text-foreground max-w-md px-5 pt-6 pb-0 sm:px-6">
        <DialogHeader className="pr-8">
          <DialogTitle>{t.accAddInvoice}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-3 sm:py-4">
          <Select value={form.direction} onValueChange={(v) => setForm((f) => ({ ...f, direction: v }))}>
            <SelectTrigger aria-label={t.accFilterDirection} className="bg-background border-border">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-background border-border text-foreground">
              <SelectItem value="PAYABLE">{t.accInvoicePayable}</SelectItem>
              <SelectItem value="RECEIVABLE">{t.accInvoiceReceivable}</SelectItem>
            </SelectContent>
          </Select>
          <Input placeholder={t.accColParty} value={form.partyName} onChange={(e) => setForm((f) => ({ ...f, partyName: e.target.value }))} className="bg-background border-border" />
          <Input placeholder={t.authPhone} type="tel" dir="ltr" value={form.partyPhone || ""} onChange={(e) => setForm((f) => ({ ...f, partyPhone: e.target.value }))} className="bg-background border-border" />
          <Input placeholder={t.accountingColAmount} type="number" step="0.01" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} className="bg-background border-border tabular-nums" dir="ltr" />
          <Input type="date" aria-label={t.suppliersColDue} value={form.dueDate} onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))} className="bg-background border-border" />
          <textarea placeholder={t.accNotes} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} className="w-full min-h-[80px] rounded-md bg-background border border-border px-3 py-2.5 text-sm" />
        </div>
        <DialogFooter
          className={cn(
            "-mx-5 -mb-5 mt-2 rounded-b-xl border-border bg-muted/40 sm:-mx-6 sm:-mb-6",
            isRTL && "flex-row-reverse"
          )}
        >
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t.accClose}
          </Button>
          <Button className="bg-amber-500 text-black" disabled={loading} onClick={submit}>
            {t.accSave}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
