"use client";

import { useCallback, useEffect, useState } from "react";
import { formatDate } from "@/lib/account-format";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLanguage } from "@/context/LanguageContext";

const TYPES = [
  ["all", "الكل", "All"],
  ["NEW_ORDER", "طلب جديد", "New order"],
  ["LOW_STOCK", "مخزون منخفض", "Low stock"],
  ["NEW_REVIEW", "تقييم جديد", "New review"],
  ["NEW_MESSAGE", "رسالة جديدة", "New message"],
  ["ORDER_STATUS", "حالة طلب", "Order status"],
  ["NEW_USER", "عميل جديد", "New customer"],
];

export default function NotificationsPageClient() {
  const { lang, isRTL } = useLanguage();
  const isAr = lang === "ar";
  const [rows, setRows] = useState([]);
  const [type, setType] = useState("all");
  const [read, setRead] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const load = useCallback(async () => {
    const qp = new URLSearchParams({
      limit: "100",
      type,
      read,
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    });
    const res = await fetch(`/api/notifications?${qp.toString()}`, { cache: "no-store" });
    const json = await res.json();
    if (json?.ok) setRows(json.rows || []);
  }, [type, read, from, to]);

  useEffect(() => {
    load();
  }, [load]);

  const markAll = async () => {
    await fetch("/api/notifications/read-all", { method: "POST" });
    await load();
  };

  const cleanup = async () => {
    await fetch("/api/notifications", { method: "DELETE" });
    await load();
  };

  return (
    <div className={`space-y-6 ${isRTL ? "text-right" : "text-left"}`} dir={isRTL ? "rtl" : "ltr"}>
      <div className="rounded-2xl border border-border bg-card/70 p-4 sm:p-6">
        <h1 className="text-2xl font-bold text-foreground sm:text-3xl">{lang === "ar" ? "الإشعارات" : "Notifications"}</h1>
        <p className="mt-1 text-sm text-muted-foreground sm:text-base">{lang === "ar" ? "متابعة إشعارات النظام والطلبات." : "Track system and order notifications."}</p>
      </div>

      <div className="rounded-2xl border border-border bg-card/80 p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex min-w-0 flex-1 flex-wrap items-end gap-3">
            <Select value={type} onValueChange={setType}>
              <SelectTrigger aria-label={isAr ? "نوع الإشعار" : "Notification type"} className="h-10 w-full min-w-[10rem] bg-background border-border text-foreground sm:w-[11rem]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-popover border-border text-popover-foreground">
                {TYPES.map(([value, ar, en]) => (
                  <SelectItem key={value} value={value}>{isAr ? ar : en}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={read} onValueChange={setRead}>
              <SelectTrigger aria-label={isAr ? "حالة القراءة" : "Read status"} className="h-10 w-full min-w-[9rem] bg-background border-border text-foreground sm:w-[10rem]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-popover border-border text-popover-foreground">
                <SelectItem value="all">{isAr ? "الكل" : "All"}</SelectItem>
                <SelectItem value="unread">{isAr ? "غير مقروء" : "Unread"}</SelectItem>
                <SelectItem value="read">{isAr ? "مقروء" : "Read"}</SelectItem>
              </SelectContent>
            </Select>
            <input
              type="date"
              aria-label={isAr ? "من تاريخ" : "From date"}
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="h-10 w-full min-w-[10rem] rounded-md border border-border bg-background px-3 py-2 text-foreground sm:w-auto"
            />
            <input
              type="date"
              aria-label={isAr ? "إلى تاريخ" : "To date"}
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="h-10 w-full min-w-[10rem] rounded-md border border-border bg-background px-3 py-2 text-foreground sm:w-auto"
            />
          </div>
          <div className="flex w-full shrink-0 flex-col gap-2 sm:flex-row sm:flex-wrap lg:w-auto lg:justify-end">
            <Button
              onClick={markAll}
              className="h-10 w-full whitespace-nowrap bg-amber-500 text-black hover:bg-amber-600 sm:w-auto"
              type="button"
            >
              {lang === "ar" ? "تحديد الكل كمقروء" : "Mark all read"}
            </Button>
            <Button
              variant="outline"
              onClick={cleanup}
              className="h-10 w-full whitespace-nowrap border-border text-foreground hover:bg-muted sm:w-auto"
              type="button"
            >
              {lang === "ar" ? "حذف الأقدم من 30 يوماً" : "Delete >30d"}
            </Button>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {rows.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground sm:p-8">
            {lang === "ar" ? "لا توجد إشعارات" : "No notifications"}
          </div>
        ) : rows.map((n) => (
          <div key={n.id} className={`rounded-xl border p-4 sm:p-5 ${n.read ? "border-border bg-card" : "border-amber-500/40 bg-amber-500/10"}`}>
            <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
              <p className="font-semibold text-sm text-foreground sm:text-base">{lang === "ar" ? n.titleAr : n.titleEn}</p>
              <span className="shrink-0 text-[11px] text-muted-foreground sm:text-xs">{formatDate(n.createdAt, lang, true)}</span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{lang === "ar" ? n.bodyAr : n.bodyEn}</p>
            {n.link ? <p className="mt-1 break-all text-xs text-accent-text">{n.link}</p> : null}
          </div>
        ))}
      </div>
    </div>
  );
}
