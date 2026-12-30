"use client";

import { useState, useCallback, useTransition, useRef, useEffect } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { m, AnimatePresence } from "framer-motion";
import {
  ShoppingBag, Store, Monitor, RotateCcw, BarChart3,
  Search, Filter, ChevronLeft, ChevronRight, X, Plus,
  Eye, Printer, Check, CheckCircle2, Clock, Package, Truck,
  XCircle, Download, AlertTriangle, ShoppingCart, Loader2, Copy, ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  PieChart, Pie, Cell, LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, BarChart, Bar,
} from "recharts";
import Image from "next/image";
import Link from "next/link";
import { useLanguage, useT } from "@/context/LanguageContext";
import {
  getOrdersTabData, createOrderReturn, approveOrderReturn, rejectOrderReturn,
  updateOrderStatusAction, getOrderItems,
} from "@/app/actions/orders";
import { toast } from "sonner";
import { allowedStatusMoves } from "@/lib/order-status-rules";
import { orderRef, paymentMethodLabel } from "@/lib/order-labels";

const TABS_CONFIG_KEYS = ["all", "store", "pos", "returns", "reports"];

const COMMON_PAYMENT_METHODS = ["CASH_ON_DELIVERY", "BANK_TRANSFER", "CASH", "CARD"];

const STATUS_ERRORS = {
  status_not_allowed: "ordStatusNotAllowed",
  status_changed: "ordStatusChanged",
  insufficient_stock: "ordInsufficientStock",
};

function productName(product, lang) {
  if (!product) return "";
  return (lang === "ar" ? product.nameAr : product.nameEn) || product.name;
}

function customerName(order, t) {
  return order.guestName || (order.user ? `${order.user.firstName || ""} ${order.user.lastName || ""}`.trim() : "") || t.ordGuest;
}

function mapReturnActionError(res, t) {
  if (!res || res.success) return "";
  const code = res.errorCode;
  const byCode = {
    RETURN_NO_ITEMS: t.ordReturnErrNoItems,
    RETURN_REASON: t.ordReturnErrReason,
    RETURN_ORDER_ID: t.ordReturnErrOrderId,
    RETURN_REFUND_METHOD: t.ordReturnErrGeneric,
    RETURN_LINE_INVALID: t.ordReturnErrLineInvalid,
    RETURN_QTY_EXCEEDS: t.ordReturnErrQty,
    RETURN_INVALID_PRODUCT: t.ordReturnErrProduct,
    RETURN_ORDER_CANCELLED: t.ordReturnErrCancelled,
    RETURN_NOT_DELIVERED: t.ordReturnErrNotDelivered,
    VALIDATION: t.ordReturnErrGeneric,
  };
  if (code && byCode[code]) return byCode[code];
  const raw = String(res.error || "");
  if (/too_small/i.test(raw) && /array/i.test(raw)) return t.ordReturnErrNoItems;
  return raw || t.ordReturnErrGeneric;
}

const STATUS_CONFIG = {
  PENDING: { color: "bg-amber-500/10 text-accent-text border-amber-500/20", icon: Clock, label: "ordStatusPending" },
  CONFIRMED: { color: "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20", icon: Check, label: "ordStatusProcessing" },
  PROCESSING: { color: "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20", icon: Package, label: "ordStatusProcessing" },
  SHIPPED: { color: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-500/20", icon: Truck, label: "ordStatusShipped" },
  DELIVERED: { color: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20", icon: CheckCircle2, label: "ordStatusDelivered" },
  CANCELLED: { color: "bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20", icon: XCircle, label: "ordStatusCancelled" },
};

const RETURN_STATUS_CONFIG = {
  PENDING: "bg-amber-500/10 text-accent-text",
  APPROVED: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  REFUNDED: "bg-blue-500/10 text-blue-700 dark:text-blue-400",
  REJECTED: "bg-red-500/10 text-red-700 dark:text-red-400",
};

const PIE_COLORS = ["#f59e0b", "#3b82f6", "#6366f1", "#10b981", "#ef4444", "#8b5cf6"];

function fmt(n, lang) {
  if (n == null) return "—";
  return Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function fmtDate(d, lang) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString(lang === "ar" ? "ar-SD-u-nu-latn" : "en-GB", {
    year: "numeric", month: "short", day: "numeric",
  });
}

function StatusBadge({ status, t }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.PENDING;
  const Icon = cfg.icon;
  const label = t[cfg.label] || status;
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-full text-xs font-semibold border ${cfg.color}`}>
      <Icon className="h-2.5 w-2.5" />{label}
    </span>
  );
}

function SourceBadge({ order, t }) {
  const isPos = order.guestCity === "POS Station";
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${isPos ? "bg-purple-500/10 text-purple-700 dark:text-purple-400" : "bg-blue-500/10 text-blue-700 dark:text-blue-400"}`}>
      {isPos ? <Monitor className="h-2.5 w-2.5" /> : <Store className="h-2.5 w-2.5" />}
      {isPos ? t.ordSourcePos : t.ordSourceStore}
    </span>
  );
}

function KpiCard({ label, value, icon: Icon, color, sub, delay = 0 }) {
  return (
    <m.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.3 }}
      className="bg-card border border-border rounded-xl p-4 flex items-center gap-4">
      <div className={`p-2.5 rounded-xl ${color.split(" ")[0]} shrink-0`}>
        <Icon className={`h-4 w-4 ${color.split(" ")[1]}`} />
      </div>
      <div>
        <p className="text-[10px] text-muted-foreground uppercase tracking-wider">{label}</p>
        <p className="text-xl font-bold text-foreground tabular-nums">{value}</p>
        {sub && <p className="text-[10px] text-muted-foreground mt-0.5">{sub}</p>}
      </div>
    </m.div>
  );
}

function Dialog({ open, onClose, title, children, isRTL, wide }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className={`relative bg-card border border-border rounded-2xl w-full ${wide ? "max-w-2xl" : "max-w-lg"} max-h-[90vh] overflow-y-auto shadow-2xl ${isRTL ? "text-right" : "text-left"}`} dir={isRTL ? "rtl" : "ltr"}>
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h3 className="text-foreground font-semibold">{title}</h3>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="h-5 w-5" /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

function OrderDetailSheet({ order, open, onClose, onStatusChange, t, lang, isRTL, role }) {
  const [status, setStatus] = useState(order?.status || "PENDING");
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (order) setStatus(order.status); }, [order]);

  if (!open || !order) return null;

  const customer = customerName(order, t);
  const isPos = order.guestCity === "POS Station";
  const moves = allowedStatusMoves(role, status);
  const subtotal = (order.items || []).reduce((sum, it) => sum + Number(it.price) * it.quantity, 0);
  const shipping = Number(order.shippingCost || 0);
  const discount = Math.max(0, Math.round((subtotal + shipping - Number(order.totalAmount)) * 100) / 100);

  const handleStatusChange = async (newStatus) => {
    if (newStatus === "CANCELLED" && !window.confirm(t.ordCancelConfirm)) return;
    setSaving(true);
    const res = await updateOrderStatusAction(order.id, newStatus);
    if (res.success) {
      setStatus(newStatus);
      onStatusChange(order.id, newStatus);
    } else {
      toast.error(t[STATUS_ERRORS[res.error]] || res.error || t.ordReturnErrGeneric);
    }
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-0 md:p-4">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <m.div
        initial={{ x: isRTL ? -320 : 320, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: isRTL ? -320 : 320, opacity: 0 }}
        transition={{ type: "spring", damping: 25, stiffness: 250 }}
        className={`relative bg-card border border-border rounded-t-2xl md:rounded-2xl w-full md:max-w-xl max-h-[90vh] overflow-y-auto shadow-2xl ${isRTL ? "text-right" : "text-left"}`}
        dir={isRTL ? "rtl" : "ltr"}
      >
        <div className="flex items-center justify-between p-5 border-b border-border sticky top-0 bg-card z-10">
          <div>
            <p className="text-xs text-muted-foreground">{t.ordDetailTitle}</p>
            <p className="text-foreground font-bold font-mono" dir="ltr">#{orderRef(order.id)}</p>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="h-5 w-5" /></button>
        </div>

        <div className="p-5 space-y-5">
          <div className="flex items-center gap-3 flex-wrap">
            <StatusBadge status={status} t={t} />
            <SourceBadge order={order} t={t} />
            <span className="text-xs text-muted-foreground">{fmtDate(order.createdAt, lang)}</span>
          </div>

          <div className="bg-muted/40 rounded-xl p-4 space-y-2 text-sm">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">{t.ordDetailCustomer}</h4>
            <div className="flex justify-between"><span className="text-muted-foreground">{t.fullName}:</span><span className="font-medium text-foreground">{customer}</span></div>
            {order.guestPhone && <div className="flex justify-between"><span className="text-muted-foreground">{lang === "ar" ? "الهاتف" : "Phone"}:</span><span className="font-medium text-foreground" dir="ltr">{order.guestPhone}</span></div>}
            {order.guestEmail && <div className="flex justify-between"><span className="text-muted-foreground">{t.email}:</span><span className="font-medium text-foreground">{order.guestEmail}</span></div>}
            {!isPos && order.guestAddress && <div className="flex justify-between gap-4"><span className="text-muted-foreground">{lang === "ar" ? "العنوان" : "Address"}:</span><span className="font-medium text-foreground text-end">{order.guestCity}، {order.guestAddress}</span></div>}
            {order.customerNotes && <div className="flex justify-between gap-4"><span className="text-muted-foreground">{t.ordCustomerNotes}:</span><span className="font-medium text-foreground text-end whitespace-pre-line">{order.customerNotes}</span></div>}
            <div className="flex justify-between"><span className="text-muted-foreground">{t.ordColPayment}:</span><span className="font-medium text-accent-text">{paymentMethodLabel(order.paymentMethod, t)}</span></div>
          </div>

          {order.paymentProofUrl && (
            <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t.ordPaymentProof}</h4>
              <a
                href={order.paymentProofUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-text hover:text-amber-300"
              >
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                {t.ordOpenProof}
              </a>
              <div className="relative w-full max-h-72 overflow-hidden rounded-lg border border-border bg-black/20">
                <Image
                  src={order.paymentProofUrl}
                  alt=""
                  width={800}
                  height={600}
                  className="h-auto w-full max-h-72 object-contain"
                  unoptimized={
                    order.paymentProofUrl.startsWith("data:") ||
                    order.paymentProofUrl.startsWith("blob:")
                  }
                />
              </div>
            </div>
          )}

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">{t.ordDetailItems}</h4>
            <div className="space-y-2">
              {(order.items || []).map((item) => (
                <div key={item.id} className="flex items-center gap-3 bg-muted/40 rounded-xl p-3">
                  <div className="h-10 w-10 rounded-lg bg-muted flex items-center justify-center overflow-hidden shrink-0">
                    {item.product?.images?.[0] ? (
                      <Image
                        src={item.product.images[0]}
                        alt=""
                        width={40}
                        height={40}
                        className="h-full w-full object-cover"
                        unoptimized={
                          item.product.images[0].startsWith("data:") ||
                          item.product.images[0].startsWith("blob:")
                        }
                      />
                    ) : (
                      <Package className="h-4 w-4 text-muted-foreground" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">{productName(item.product, lang)}</p>
                    <p className="text-[10px] text-muted-foreground">SKU: {item.product?.sku}</p>
                  </div>
                  <div className="text-end shrink-0">
                    <p className="text-xs font-bold text-foreground tabular-nums">{fmt(item.price, lang)} {t.currency}</p>
                    <p className="text-[10px] text-muted-foreground">×{item.quantity}</p>
                  </div>
                </div>
              ))}
            </div>
            <dl className="mt-3 space-y-1.5 px-1 text-xs">
              <div className="flex justify-between"><dt className="text-muted-foreground">{t.subtotal}</dt><dd className="tabular-nums text-foreground">{fmt(subtotal, lang)} {t.currency}</dd></div>
              {shipping > 0 && <div className="flex justify-between"><dt className="text-muted-foreground">{t.ordShipping}</dt><dd className="tabular-nums text-foreground">{fmt(shipping, lang)} {t.currency}</dd></div>}
              {discount > 0 && <div className="flex justify-between"><dt className="text-muted-foreground">{t.ordDiscount}{order.couponCode ? ` (${t.ordCoupon}: ${order.couponCode})` : ""}</dt><dd className="tabular-nums text-foreground">−{fmt(discount, lang)} {t.currency}</dd></div>}
            </dl>
            <div className="mt-3 bg-amber-500/10 rounded-xl p-3 flex justify-between items-center border border-amber-500/20">
              <span className="text-xs font-bold text-accent-text">{t.grandTotal}</span>
              <span className="font-bold text-accent-text tabular-nums">{fmt(order.totalAmount, lang)} {t.currency}</span>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">{t.ordUpdateStatus}</h4>
            {moves.length ? (
              <div className="flex flex-wrap gap-2">
                {moves.map((s) => (
                  <button key={s} type="button" onClick={() => handleStatusChange(s)} disabled={saving}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all disabled:opacity-50 ${s === "CANCELLED" ? "bg-red-500/10 text-red-700 hover:bg-red-500/20 dark:text-red-300" : "bg-muted text-foreground hover:bg-muted/80"}`}>
                    {t[STATUS_CONFIG[s]?.label] || s}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">{status === "DELIVERED" ? t.ordDeliveredLocked : t.ordStatusNotAllowed}</p>
            )}
          </div>

          <div className="flex gap-2 pt-2">
            <Link href={`/orders/${order.id}/invoice`} target="_blank" className="flex-1">
              <Button variant="outline" size="sm" className="w-full border-border text-muted-foreground hover:bg-muted hover:text-foreground">
                <Printer className={`h-4 w-4 ${isRTL ? "ml-2" : "mr-2"}`} />{t.ordPrintInvoice}
              </Button>
            </Link>
          </div>
        </div>
      </m.div>
    </div>
  );
}

function OrdersTable({ orders, total, page, onPageChange, onRowClick, isRTL, t, lang, showSource = true, isLoading }) {
  const totalPages = Math.ceil(total / 20) || 1;
  const [copiedId, setCopiedId] = useState(null);

  const copyOrderId = async (e, id) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      /* ignore */
    }
  };

  if (isLoading) return <div className="py-16 text-center text-muted-foreground animate-pulse">{lang === "ar" ? "جاري التحميل..." : "Loading..."}</div>;

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden">
      {/* Phone: one card per order instead of a wide table. */}
      <ul className="divide-y divide-border md:hidden">
        {orders.length === 0 && (
          <li className="px-4 py-14 text-center text-muted-foreground">
            <ShoppingBag className="h-8 w-8 mx-auto mb-2 opacity-20" />
            <p>{t.ordNoOrders}</p>
          </li>
        )}
        {orders.map((order) => (
          <li key={order.id}>
            <button type="button" onClick={() => onRowClick(order)} className="w-full px-4 py-3 text-start hover:bg-muted/40">
              <div className="flex items-center justify-between gap-2">
                <span dir="ltr" className="font-mono text-xs text-accent-text">#{orderRef(order.id)}</span>
                <StatusBadge status={order.status} t={t} />
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-sm">
                <span className="truncate font-medium text-foreground">{customerName(order, t)}</span>
                <span className="whitespace-nowrap font-bold tabular-nums text-foreground">
                  {fmt(order.totalAmount, lang)} <span className="font-normal text-muted-foreground">{t.currency}</span>
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                <span className="tabular-nums">{fmtDate(order.createdAt, lang)}</span>
                {showSource && <SourceBadge order={order} t={t} />}
              </div>
            </button>
          </li>
        ))}
      </ul>
      <div tabIndex={0} className="hidden overflow-x-auto md:block">
        <table className={`w-full min-w-[700px] text-sm ${isRTL ? "text-right" : "text-left"}`}>
          <thead className="bg-muted/60 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">{t.ordColOrder}</th>
              <th className="px-4 py-3">{t.ordColDate}</th>
              {showSource && <th className="px-4 py-3">{t.ordColSource}</th>}
              <th className="px-4 py-3">{t.ordColCustomer}</th>
              <th className="px-4 py-3 text-center">{t.ordColItems}</th>
              <th className="px-4 py-3 tabular-nums">{t.ordColTotal}</th>
              <th className="px-4 py-3">{t.ordColStatus}</th>
              <th className="px-4 py-3">{t.ordColActions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {orders.length === 0 && (
              <tr><td colSpan={showSource ? 8 : 7} className="px-4 py-14 text-center text-muted-foreground">
                <ShoppingBag className="h-8 w-8 mx-auto mb-2 opacity-20" />
                <p>{t.ordNoOrders}</p>
              </td></tr>
            )}
            {orders.map((order) => {
              const customer = customerName(order, t);
              return (
                <tr key={order.id} onClick={() => onRowClick(order)} className="hover:bg-muted/40 cursor-pointer transition-colors group">
                  <td className="px-4 py-3">
                    <span dir="ltr" className="font-mono text-xs text-accent-text bg-amber-500/10 px-2 py-1 rounded border border-amber-500/20">
                      #{orderRef(order.id)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground whitespace-nowrap tabular-nums">{fmtDate(order.createdAt, lang)}</td>
                  {showSource && <td className="px-4 py-3"><SourceBadge order={order} t={t} /></td>}
                  <td className="px-4 py-3">
                    <p className="font-medium text-foreground text-xs">{customer}</p>
                    {order.guestPhone && <p className="text-xs text-muted-foreground" dir="ltr">{order.guestPhone}</p>}
                  </td>
                  <td className="px-4 py-3 text-center tabular-nums text-muted-foreground">{order.items?.length || 0}</td>
                  <td className="px-4 py-3 font-bold text-foreground tabular-nums">{fmt(order.totalAmount, lang)} <span className="text-muted-foreground font-normal">{t.currency}</span></td>
                  <td className="px-4 py-3"><StatusBadge status={order.status} t={t} /></td>
                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-foreground"
                        title={t.ordCopyOrderId}
                        onClick={(e) => copyOrderId(e, order.id)}
                      >
                        {copiedId === order.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-foreground" onClick={() => onRowClick(order)}>
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      <Link href={`/orders/${order.id}/invoice`} target="_blank" aria-label={t.accountDownloadInvoice}>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-accent-text">
                          <Printer className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {total > 20 && (
        <div className="px-4 py-3 border-t border-border flex items-center justify-between text-sm text-muted-foreground">
          <span className="tabular-nums">{t.ordPage} {page} {t.ordOf} {totalPages}</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page === 1} onClick={() => onPageChange(page - 1)} className="h-7 border-border bg-card text-foreground hover:bg-muted disabled:opacity-40">
              {isRTL ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </Button>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)} className="h-7 border-border bg-card text-foreground hover:bg-muted disabled:opacity-40">
              {isRTL ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function FilterBar({ t, lang, isRTL, onSearch, onFilter, values, showSource = true, showPayment = false }) {
  const [searchVal, setSearchVal] = useState(values.search || "");
  const timerRef = useRef(null);

  useEffect(() => {
    setSearchVal(values.search || "");
  }, [values.search]);

  const handleSearch = (e) => {
    const v = e.target.value;
    setSearchVal(v);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => onSearch(v), 300);
  };

  return (
    <div className="flex flex-wrap gap-3 items-center bg-card border border-border rounded-xl p-4">
      <div className="relative flex-1 min-w-48">
        <Search className={`absolute ${isRTL ? "right-3" : "left-3"} inset-y-0 my-auto h-4 w-4 text-muted-foreground`} />
        <Input value={searchVal} onChange={handleSearch} placeholder={t.ordSearchPlaceholder}
          className={`${isRTL ? "pr-9" : "pl-9"} bg-background border-border text-foreground h-9`} />
      </div>
      <Select value={values.status || "all"} onValueChange={(v) => onFilter("status", v)}>
        <SelectTrigger aria-label={t.adminStatus} className="w-36 bg-background border-border text-foreground h-9" dir={isRTL ? "rtl" : "ltr"}><SelectValue /></SelectTrigger>
        <SelectContent className="bg-popover border-border text-popover-foreground" dir={isRTL ? "rtl" : "ltr"}>
          <SelectItem value="all">{lang === "ar" ? "كل الحالات" : "All Statuses"}</SelectItem>
          {["PENDING","PROCESSING","SHIPPED","DELIVERED","CANCELLED"].map((s) => (
            <SelectItem key={s} value={s}>{t[STATUS_CONFIG[s]?.label] || s}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      {showSource && (
        <Select value={values.source || "all"} onValueChange={(v) => onFilter("source", v)}>
          <SelectTrigger aria-label={t.ordFilterSource} className="w-32 bg-background border-border text-foreground h-9" dir={isRTL ? "rtl" : "ltr"}><SelectValue /></SelectTrigger>
          <SelectContent className="bg-popover border-border text-popover-foreground" dir={isRTL ? "rtl" : "ltr"}>
            <SelectItem value="all">{lang === "ar" ? "الكل" : "All"}</SelectItem>
            <SelectItem value="store">{t.ordSourceStore}</SelectItem>
            <SelectItem value="pos">{t.ordSourcePos}</SelectItem>
          </SelectContent>
        </Select>
      )}
      {showPayment && (
        <Select value={values.paymentMethod || "all"} onValueChange={(v) => onFilter("paymentMethod", v)}>
          <SelectTrigger aria-label={t.ordFilterPayment} className="w-[10.5rem] bg-background border-border text-foreground h-9" dir={isRTL ? "rtl" : "ltr"}>
            <SelectValue placeholder={t.ordFilterPayment} />
          </SelectTrigger>
          <SelectContent className="bg-popover border-border text-popover-foreground max-h-64" dir={isRTL ? "rtl" : "ltr"}>
            <SelectItem value="all">{lang === "ar" ? "كل طرق الدفع" : "All payment methods"}</SelectItem>
            {COMMON_PAYMENT_METHODS.map((code) => (
              <SelectItem key={code} value={code}>
                {paymentMethodLabel(code, t)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <div className="flex gap-2 items-center">
        <Input type="date" aria-label={t.accFrom} value={values.dateFrom || ""} onChange={(e) => onFilter("dateFrom", e.target.value)} className="bg-background border-border text-foreground h-9 w-36" />
        <span className="text-muted-foreground text-xs">—</span>
        <Input type="date" aria-label={t.accTo} value={values.dateTo || ""} onChange={(e) => onFilter("dateTo", e.target.value)} className="bg-background border-border text-foreground h-9 w-36" />
      </div>
    </div>
  );
}

function AllOrdersTab({ data, t, lang, isRTL, role, onStatusChange, initialQuery = {} }) {
  const [tabData, setTabData] = useState(data);
  const [filters, setFilters] = useState({
    search: initialQuery.search || "",
    status: initialQuery.status || "all",
    source: initialQuery.source || "all",
    paymentMethod: initialQuery.paymentMethod || "all",
    dateFrom: initialQuery.dateFrom || "",
    dateTo: initialQuery.dateTo || "",
  });
  const [page, setPage] = useState(initialQuery.page || 1);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (f, p) => {
    setLoading(true);
    const res = await getOrdersTabData("all", { ...f, page: p });
    if (res.ok) setTabData(res);
    setLoading(false);
  }, []);

  const handleFilter = (key, val) => {
    const newF = { ...filters, [key]: val };
    setFilters(newF); setPage(1);
    load(newF, 1);
  };

  const handleSearch = (val) => handleFilter("search", val);
  const handlePage = (p) => { setPage(p); load(filters, p); };

  const handleStatusChange = (orderId, newStatus) => {
    setTabData((prev) => ({ ...prev, orders: prev.orders?.map((o) => o.id === orderId ? { ...o, status: newStatus } : o) }));
    if (onStatusChange) onStatusChange(orderId, newStatus);
  };

  const kpis = tabData?.kpis || {};
  const orders = tabData?.orders || [];
  const total = tabData?.total || 0;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: t.ordKpiTotal, value: kpis.total || 0, icon: ShoppingCart, color: "bg-blue-500/10 text-blue-700 dark:text-blue-400", delay: 0 },
          { label: t.ordKpiPending, value: kpis.pending || 0, icon: Clock, color: "bg-amber-500/10 text-accent-text", delay: 0.05 },
          { label: t.ordKpiDelivered, value: kpis.delivered || 0, icon: CheckCircle2, color: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400", delay: 0.1 },
          { label: t.ordKpiToday, value: kpis.todayCount || 0, icon: Package, color: "bg-purple-500/10 text-purple-700 dark:text-purple-400", delay: 0.15, sub: `${fmt(kpis.todayRevenue, lang)} ${t.currency}` },
        ].map((k) => <KpiCard key={k.label} {...k} />)}
      </div>
      <FilterBar t={t} lang={lang} isRTL={isRTL} onSearch={handleSearch} onFilter={handleFilter} values={filters} showSource showPayment />
      <OrdersTable orders={orders} total={total} page={page} onPageChange={handlePage} onRowClick={setSelectedOrder} isRTL={isRTL} t={t} lang={lang} isLoading={loading} />
      <AnimatePresence>
        {selectedOrder && <OrderDetailSheet order={selectedOrder} open={!!selectedOrder} onClose={() => setSelectedOrder(null)} onStatusChange={handleStatusChange} t={t} lang={lang} isRTL={isRTL} role={role} />}
      </AnimatePresence>
    </div>
  );
}

function StoreOrdersTab({ data, t, lang, isRTL, role, initialQuery = {} }) {
  const [tabData, setTabData] = useState(data);
  const [filters, setFilters] = useState({
    search: initialQuery.search || "",
    status: initialQuery.status || "all",
    paymentMethod: initialQuery.paymentMethod || "all",
    dateFrom: initialQuery.dateFrom || "",
    dateTo: initialQuery.dateTo || "",
  });
  const [page, setPage] = useState(initialQuery.page || 1);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (f, p) => {
    setLoading(true);
    const res = await getOrdersTabData("store", { ...f, page: p });
    if (res.ok) setTabData(res);
    setLoading(false);
  }, []);

  const handleFilter = (key, val) => {
    const newF = { ...filters, [key]: val };
    setFilters(newF); setPage(1); load(newF, 1);
  };
  const handlePage = (p) => { setPage(p); load(filters, p); };
  const handleStatusChange = (orderId, newStatus) => {
    setTabData((prev) => ({ ...prev, orders: prev.orders?.map((o) => o.id === orderId ? { ...o, status: newStatus } : o) }));
  };

  return (
    <div className="space-y-5">
      <FilterBar t={t} lang={lang} isRTL={isRTL} onSearch={(v) => handleFilter("search", v)} onFilter={handleFilter} values={filters} showSource={false} showPayment />
      <OrdersTable orders={tabData?.orders || []} total={tabData?.total || 0} page={page} onPageChange={handlePage} onRowClick={setSelectedOrder} isRTL={isRTL} t={t} lang={lang} showSource={false} isLoading={loading} />
      <AnimatePresence>
        {selectedOrder && <OrderDetailSheet order={selectedOrder} open={!!selectedOrder} onClose={() => setSelectedOrder(null)} onStatusChange={handleStatusChange} t={t} lang={lang} isRTL={isRTL} role={role} />}
      </AnimatePresence>
    </div>
  );
}

function PosOrdersTab({ data, t, lang, isRTL, role, initialQuery = {} }) {
  const [tabData, setTabData] = useState(data);
  const [filters, setFilters] = useState({
    search: initialQuery.search || "",
    status: initialQuery.status || "all",
    paymentMethod: initialQuery.paymentMethod || "all",
    dateFrom: initialQuery.dateFrom || "",
    dateTo: initialQuery.dateTo || "",
  });
  const [page, setPage] = useState(initialQuery.page || 1);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [loading, setLoading] = useState(false);
  const summary = tabData?.summary || {};

  const load = useCallback(async (f, p) => {
    setLoading(true);
    const res = await getOrdersTabData("pos", { ...f, page: p });
    if (res.ok) setTabData(res);
    setLoading(false);
  }, []);

  const handleFilter = (key, val) => {
    const newF = { ...filters, [key]: val };
    setFilters(newF); setPage(1); load(newF, 1);
  };
  const handlePage = (p) => { setPage(p); load(filters, p); };
  const handleStatusChange = (orderId, newStatus) => {
    setTabData((prev) => ({ ...prev, orders: prev.orders?.map((o) => o.id === orderId ? { ...o, status: newStatus } : o) }));
  };

  return (
    <div className="space-y-5">
      {summary.total > 0 && (
        <div className="bg-card border border-border rounded-xl p-4">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase mb-3">{t.ordPosSummary}</h3>
          <div className="flex flex-wrap gap-6">
            <div><p className="text-xs text-muted-foreground">{t.ordPosTotal}</p><p className="text-2xl font-bold text-foreground tabular-nums">{summary.total}</p></div>
            <div><p className="text-xs text-muted-foreground">{t.ordPosRevenue}</p><p className="text-2xl font-bold text-accent-text tabular-nums">{fmt(summary.revenue, lang)} {t.currency}</p></div>
            {Object.entries(summary.byMethod || {}).map(([method, val]) => (
              <div key={method}><p className="text-xs text-muted-foreground">{paymentMethodLabel(method, t)}</p><p className="text-lg font-bold text-blue-700 dark:text-blue-400 tabular-nums">{fmt(val, lang)}</p></div>
            ))}
          </div>
        </div>
      )}
      <FilterBar t={t} lang={lang} isRTL={isRTL} onSearch={(v) => handleFilter("search", v)} onFilter={handleFilter} values={filters} showSource={false} showPayment />
      <OrdersTable orders={tabData?.orders || []} total={tabData?.total || 0} page={page} onPageChange={handlePage} onRowClick={setSelectedOrder} isRTL={isRTL} t={t} lang={lang} showSource={false} isLoading={loading} />
      <AnimatePresence>
        {selectedOrder && <OrderDetailSheet order={selectedOrder} open={!!selectedOrder} onClose={() => setSelectedOrder(null)} onStatusChange={handleStatusChange} t={t} lang={lang} isRTL={isRTL} role={role} />}
      </AnimatePresence>
    </div>
  );
}

function ReturnsTab({ data, t, lang, isRTL, canApproveReturns, canCreateReturns }) {
  const [tabData, setTabData] = useState(data);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({ orderId: "", reason: "", refundMethod: "CASH", notes: "" });
  const [selectedItems, setSelectedItems] = useState([]);
  const [orderItems, setOrderItems] = useState([]);
  const [err, setErr] = useState("");
  const [loadErr, setLoadErr] = useState("");
  const [loadOk, setLoadOk] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadingItems, setLoadingItems] = useState(false);

  const load = useCallback(async () => {
    const res = await getOrdersTabData("returns", {});
    if (res.ok) setTabData(res);
  }, []);

  const fetchOrderItems = useCallback(
    async (orderId) => {
      const id = String(orderId || "").trim();
      if (!id) {
        setOrderItems([]);
        setSelectedItems([]);
        setLoadErr("");
        setLoadOk(false);
        return;
      }
      setLoadingItems(true);
      setLoadErr("");
      setLoadOk(false);
      setErr("");
      const items = await getOrderItems(id);
      setLoadingItems(false);
      if (!items.length) {
        setOrderItems([]);
        setSelectedItems([]);
        setLoadErr(t.ordReturnErrOrderNotFound);
        return;
      }
      setOrderItems(items);
      setSelectedItems(
        items.map((it, idx) => ({
          lineId: it.id,
          productId: it.productId,
          quantity: idx === 0 ? Math.min(1, it.quantity) : 0,
          price: Number(it.price),
        }))
      );
      setLoadOk(true);
    },
    [t]
  );

  const handleSave = async () => {
    setErr("");
    setSaving(true);
    const id = form.orderId.trim();
    if (!id) {
      setErr(t.ordReturnErrOrderId);
      setSaving(false);
      return;
    }
    if (!orderItems.length) {
      setErr(t.ordReturnErrLoadOrderFirst);
      setSaving(false);
      return;
    }
    const payloadItems = selectedItems
      .filter((it) => it.quantity > 0)
      .map(({ productId, quantity, price }) => ({ productId, quantity, price }));
    if (!payloadItems.length) {
      setErr(t.ordReturnErrNoItems);
      setSaving(false);
      return;
    }
    if (form.reason.trim().length < 2) {
      setErr(t.ordReturnErrReason);
      setSaving(false);
      return;
    }
    const res = await createOrderReturn({ ...form, orderId: id, items: payloadItems });
    if (res.success) {
      setDialogOpen(false);
      load();
    } else {
      setErr(mapReturnActionError(res, t));
    }
    setSaving(false);
  };

  const returnLineCount = selectedItems.filter((it) => it.quantity > 0).length;
  const canSubmitReturn =
    form.orderId.trim() &&
    orderItems.length > 0 &&
    returnLineCount > 0 &&
    form.reason.trim().length >= 2;

  const handleApprove = async (id) => {
    const res = await approveOrderReturn(id);
    if (res.success) load();
  };

  const handleReject = async (id) => {
    const reason = prompt(lang === "ar" ? "سبب الرفض:" : "Rejection reason:");
    if (reason === null) return;
    const res = await rejectOrderReturn(id, reason);
    if (res.success) load();
  };

  const returns = tabData?.returns || [];

  return (
    <div className="space-y-5">
      {canCreateReturns && <div className="flex justify-end">
        <Button
          onClick={() => {
            setForm({ orderId: "", reason: "", refundMethod: "CASH", notes: "" });
            setSelectedItems([]);
            setOrderItems([]);
            setErr("");
            setLoadErr("");
            setLoadOk(false);
            setDialogOpen(true);
          }}
          className="bg-amber-500 hover:bg-amber-600 text-black font-semibold"
        >
          <Plus className={`h-4 w-4 ${isRTL ? "ml-2" : "mr-2"}`} />{t.ordAddReturn}
        </Button>
      </div>}

      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <table className={`w-full min-w-[800px] text-sm ${isRTL ? "text-right" : "text-left"}`}>
          <thead className="bg-muted/60 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">{t.ordReturnNo}</th>
              <th className="px-4 py-3">{t.ordOrigOrder}</th>
              <th className="px-4 py-3">{t.ordColDate}</th>
              <th className="px-4 py-3">{t.ordReturnReason}</th>
              <th className="px-4 py-3">{t.ordRefundAmount}</th>
              <th className="px-4 py-3">{t.ordReturnStatus}</th>
              <th className="px-4 py-3">{t.ordColActions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {returns.length === 0 && (
              <tr><td colSpan="7" className="px-4 py-14 text-center text-muted-foreground">
                <RotateCcw className="h-8 w-8 mx-auto mb-2 opacity-20" />
                <p>{t.ordNoReturns}</p>
              </td></tr>
            )}
            {returns.map((r) => (
              <tr key={r.id} className="hover:bg-muted/40">
                <td className="px-4 py-3 font-mono text-xs text-accent-text">{r.returnNumber}</td>
                <td className="px-4 py-3 font-mono text-xs text-foreground">#{r.orderId.slice(-8).toUpperCase()}</td>
                <td className="px-4 py-3 text-muted-foreground tabular-nums">{fmtDate(r.createdAt, lang)}</td>
                <td className="px-4 py-3 text-foreground truncate max-w-40">{r.reason}</td>
                <td className="px-4 py-3 font-bold text-foreground tabular-nums">{fmt(r.refundAmount, lang)} {t.currency}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${RETURN_STATUS_CONFIG[r.status] || "bg-muted text-muted-foreground"}`}>
                    {t[`ordReturn${r.status.charAt(0) + r.status.slice(1).toLowerCase()}`] || r.status}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {r.status === "PENDING" && canApproveReturns && (
                    <div className="flex gap-1">
                      <Button size="sm" onClick={() => handleApprove(r.id)} className="h-7 text-xs bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20"><Check className="h-3 w-3 mr-1" />{t.empApprove}</Button>
                      <Button size="sm" onClick={() => handleReject(r.id)} className="h-7 text-xs bg-red-500/10 text-red-700 dark:text-red-400 border border-red-500/20 hover:bg-red-500/20"><X className="h-3 w-3 mr-1" />{t.empReject}</Button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} title={t.ordAddReturn} isRTL={isRTL} wide>
        {err && (
          <div className="mb-3 text-sm text-red-800 dark:text-red-200 bg-red-500/15 border border-red-500/25 rounded-lg px-3 py-2.5" role="alert">
            {err}
          </div>
        )}
        <div className="space-y-4">
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">{t.ordOrigOrder} ID</label>
            <div className={`flex flex-wrap gap-2 ${isRTL ? "flex-row-reverse" : ""}`}>
              <Input
                value={form.orderId}
                onChange={(e) => {
                  setForm((p) => ({ ...p, orderId: e.target.value }));
                  setLoadErr("");
                  setLoadOk(false);
                }}
                placeholder={lang === "ar" ? "معرّف الطلب…" : "Order ID…"}
                className="flex-1 min-w-[200px] bg-background border-border text-foreground"
                disabled={loadingItems}
              />
              <Button
                type="button"
                variant="outline"
                className="border-border text-foreground hover:bg-muted shrink-0"
                disabled={loadingItems || !form.orderId.trim()}
                onClick={() => fetchOrderItems(form.orderId)}
              >
                {loadingItems ? <Loader2 className={`h-4 w-4 animate-spin ${isRTL ? "ml-2" : "mr-2"}`} /> : null}
                {t.ordReturnLoadOrder}
              </Button>
            </div>
            <p className="text-[10px] text-muted-foreground mt-1.5 leading-relaxed">{t.ordReturnOrderIdHint}</p>
            {loadErr && (
              <p className="text-xs text-red-700 dark:text-red-400 mt-2 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2" role="status">
                {loadErr}
              </p>
            )}
            {loadOk && !loadErr && (
              <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-2 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2" role="status">
                {t.ordReturnLoadedOk}
              </p>
            )}
          </div>
          {orderItems.length > 0 && (
            <div>
              <label className="text-xs text-muted-foreground mb-2 block">{t.ordSelectItems}</label>
              <div className="space-y-2">
                {orderItems.map((item) => {
                  const sel = selectedItems.find((s) => s.lineId === item.id);
                  const q = sel?.quantity ?? 0;
                  return (
                    <div key={item.id} className="flex items-center gap-3 bg-muted/40 rounded-xl p-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-foreground">{item.product?.name}</p>
                        <p className="text-[10px] text-muted-foreground tabular-nums">
                          {fmt(item.price, lang)} × {lang === "ar" ? "الحد الأقصى" : "max"} {item.quantity}
                        </p>
                      </div>
                      <Input
                        type="number"
                        min={0}
                        max={item.quantity}
                        value={q}
                        onChange={(e) => {
                          const raw = Number(e.target.value);
                          const n = Number.isFinite(raw)
                            ? Math.max(0, Math.min(Math.floor(raw), item.quantity))
                            : 0;
                          setSelectedItems((prev) =>
                            prev.map((si) => (si.lineId === item.id ? { ...si, quantity: n } : si))
                          );
                        }}
                        className="w-20 bg-background border-border text-foreground h-8 text-center tabular-nums"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">{t.ordReturnReason}</label>
            <Input aria-label={t.ordReturnReason} value={form.reason} onChange={(e) => setForm((p) => ({ ...p, reason: e.target.value }))} className="bg-background border-border text-foreground" />
          </div>
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">{t.ordRefundMethod}</label>
            <Select value={form.refundMethod} onValueChange={(v) => setForm((p) => ({ ...p, refundMethod: v }))}>
              <SelectTrigger aria-label={t.ordRefundMethod} className="bg-background border-border text-foreground" dir={isRTL ? "rtl" : "ltr"}><SelectValue /></SelectTrigger>
              <SelectContent className="bg-popover border-border text-popover-foreground" dir={isRTL ? "rtl" : "ltr"}>
                <SelectItem value="CASH">{lang === "ar" ? "نقداً" : "Cash"}</SelectItem>
                <SelectItem value="BANK_TRANSFER">{lang === "ar" ? "تحويل بنكي" : "Bank Transfer"}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex justify-end gap-2 mt-6">
          <Button variant="ghost" onClick={() => setDialogOpen(false)} className="hover:bg-muted">
            {t.cancel}
          </Button>
          <Button
            onClick={handleSave}
            disabled={saving || !canSubmitReturn}
            className="bg-amber-500 hover:bg-amber-600 text-black font-semibold disabled:opacity-50 disabled:pointer-events-none"
          >
            {saving ? t.saving : t.ordConfirmReturn}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

function ReportsTab({ data, t, lang, isRTL }) {
  const statusPie = data?.statusPie || [];
  const storeRev = data?.storeRev || 0;
  const posRev = data?.posRev || 0;
  const topCustomers = data?.topCustomers || [];

  const revData = [
    { name: t.ordSourceStore, value: storeRev },
    { name: t.ordSourcePos, value: posRev },
  ].filter((d) => d.value > 0);

  const handlePrint = () => window.print();
  const handleCsv = () => {
    const headers = [t.ordColStatus, lang === "ar" ? "العدد" : "Count"];
    const rows = statusPie.map((s) => [s.name, s.value]);
    const csv = [headers, ...rows].map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "orders-report.csv"; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 orders-reports-print">
      <div className="flex items-center justify-between accounting-no-print">
        <h2 className="text-foreground font-semibold">{t.ordTabReports}</h2>
        <div className="flex gap-2">
          <Button onClick={handleCsv} variant="outline" size="sm" className="border-border text-muted-foreground hover:bg-muted hover:text-foreground"><Download className="h-4 w-4 mr-2" />{t.ordExportCsv}</Button>
          <Button onClick={handlePrint} variant="outline" size="sm" className="border-border text-muted-foreground hover:bg-muted hover:text-foreground"><Printer className="h-4 w-4 mr-2" />{lang === "ar" ? "طباعة" : "Print"}</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-card border border-border rounded-xl p-5">
          <h3 className="text-sm font-semibold text-foreground mb-4">{t.ordReportStatus}</h3>
          {statusPie.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={statusPie} cx="50%" cy="50%" innerRadius={50} outerRadius={80} dataKey="value" nameKey="name">
                  {statusPie.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--popover-foreground)" }} />
                <Legend iconType="circle" iconSize={8} />
              </PieChart>
            </ResponsiveContainer>
          ) : <div className="py-8 text-center text-muted-foreground text-sm">{t.empNoData}</div>}
        </div>

        <div className="bg-card border border-border rounded-xl p-5">
          <h3 className="text-sm font-semibold text-foreground mb-4">{t.ordReportRevSource}</h3>
          {revData.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={revData} barSize={40}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="name" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                <YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--popover-foreground)" }} formatter={(v) => [`${fmt(v, lang)} ${t.currency}`, ""]} />
                <Bar dataKey="value" fill="#f59e0b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : <div className="py-8 text-center text-muted-foreground text-sm">{t.empNoData}</div>}
        </div>
      </div>

      {topCustomers.length > 0 && (
        <div className="bg-card border border-border rounded-xl p-5">
          <h3 className="text-sm font-semibold text-foreground mb-4">{t.ordReportTopCust}</h3>
          <div tabIndex={0} className="overflow-x-auto">
            <table className={`w-full text-sm ${isRTL ? "text-right" : "text-left"}`}>
              <thead className="text-xs text-muted-foreground border-b border-border">
                <tr>
                  <th className="pb-3">{lang === "ar" ? "الهاتف" : "Phone"}</th>
                  <th className="pb-3 text-center">{lang === "ar" ? "عدد الطلبات" : "Orders"}</th>
                  <th className="pb-3 tabular-nums">{lang === "ar" ? "الإجمالي" : "Total"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {topCustomers.map((c, i) => (
                  <tr key={i} className="hover:bg-muted/40">
                    <td className="py-3 text-foreground dir-ltr">{c.guestPhone || "—"}</td>
                    <td className="py-3 text-center tabular-nums text-foreground">{c._count?.id || 0}</td>
                    <td className="py-3 tabular-nums font-bold text-accent-text">{fmt(c._sum?.totalAmount, lang)} {t.currency}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export default function OrdersModuleClient({ initialData, initialTab, initialListQuery = {}, permissions }) {
  const { lang, isRTL } = useLanguage();
  const t = useT();
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const skipRef = useRef(true);

  const role = permissions?.role || "";
  const canApproveReturns = role === "ADMIN" || role === "MANAGER";
  const canViewReports = role !== "CASHIER" && role !== "SUPPORT";
  const canCreateReturns = role !== "ACCOUNTANT";

  const activeTab = searchParams.get("tab") || initialTab || "all";
  const [tabData, setTabData] = useState({ [activeTab]: initialData });
  const tabDataRef = useRef(tabData);

  useEffect(() => {
    tabDataRef.current = tabData;
  }, [tabData]);

  const setTab = (tab) => {
    const p = new URLSearchParams(searchParams);
    p.set("tab", tab);
    router.push(`${pathname}?${p.toString()}`);
  };

  const loadTab = useCallback(async (tab) => {
    if (tabDataRef.current[tab]) return;
    startTransition(async () => {
      const res = await getOrdersTabData(tab, {});
      if (res.ok) setTabData((prev) => ({ ...prev, [tab]: res }));
    });
  }, []);

  useEffect(() => {
    if (skipRef.current) { skipRef.current = false; return; }
    loadTab(activeTab);
  }, [activeTab, loadTab]);

  const TABS_CONFIG = [
    { key: "all", label: t.ordTabAll, icon: ShoppingBag },
    { key: "store", label: t.ordTabStore, icon: Store },
    { key: "pos", label: t.ordTabPos, icon: Monitor },
    { key: "returns", label: t.ordTabReturns, icon: RotateCcw },
    { key: "reports", label: t.ordTabReports, icon: BarChart3 },
  ].filter((tab) => tab.key !== "reports" || canViewReports);

  const currentData = tabData[activeTab];
  const listQuery = initialListQuery;

  return (
    <div className={`space-y-6 ${isRTL ? "text-right" : "text-left"}`} dir={isRTL ? "rtl" : "ltr"}>
      <div tabIndex={0} className="overflow-x-auto">
        <div className="flex gap-1 bg-card/60 border border-border rounded-xl p-1 w-fit min-w-full sm:min-w-0">
          {TABS_CONFIG.map(({ key, label, icon: Icon }) => (
            <button key={key} onClick={() => setTab(key)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${activeTab === key ? "bg-amber-500 text-black" : "text-muted-foreground hover:text-foreground hover:bg-muted"}`}>
              <Icon className="h-3.5 w-3.5" />{label}
            </button>
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <m.div key={activeTab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          {isPending && <div className="py-16 text-center text-muted-foreground animate-pulse">{lang === "ar" ? "جاري التحميل..." : "Loading..."}</div>}
          {!isPending && (
            <>
              {activeTab === "all" && <AllOrdersTab data={currentData} t={t} lang={lang} isRTL={isRTL} role={role} initialQuery={listQuery} />}
              {activeTab === "store" && <StoreOrdersTab data={currentData} t={t} lang={lang} isRTL={isRTL} role={role} initialQuery={listQuery} />}
              {activeTab === "pos" && <PosOrdersTab data={currentData} t={t} lang={lang} isRTL={isRTL} role={role} initialQuery={listQuery} />}
              {activeTab === "returns" && <ReturnsTab data={currentData} t={t} lang={lang} isRTL={isRTL} canApproveReturns={canApproveReturns} canCreateReturns={canCreateReturns} />}
              {activeTab === "reports" && <ReportsTab data={currentData} t={t} lang={lang} isRTL={isRTL} />}
            </>
          )}
        </m.div>
      </AnimatePresence>
    </div>
  );
}
