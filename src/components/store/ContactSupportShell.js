"use client";

import { useMemo, useState } from "react";
import Link from "@/components/IntentLink";
import { motion } from "framer-motion";
import { Phone, Mail, MessageCircle, MapPin, Clock, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLanguage, useT } from "@/context/LanguageContext";
import { splitPhones, telHref, whatsappDigits } from "@/lib/phones";
import { cn } from "@/lib/utils";
import ContactFormClient from "@/components/ContactFormClient";

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

export default function ContactSupportShell({ store, faqs = [], defaultSubject }) {
  const { lang, isRTL } = useLanguage();
  const t = useT();
  const [faqQ, setFaqQ] = useState("");

  const address = lang === "ar" ? store.addressAr || store.addressEn : store.addressEn || store.addressAr;
  const phones = splitPhones(store.contactPhone);
  const phone = phones[0] || "";
  const emailDisplay = store.contactEmail?.trim() || t.businessEmail;
  const mailtoHref = store.contactEmail?.trim() ? `mailto:${store.contactEmail.trim()}` : null;

  const waHref = useMemo(() => {
    const url = store.whatsappUrl?.trim();
    if (url) return url;
    const digits = whatsappDigits(phone);
    return digits ? `https://wa.me/${digits}` : null;
  }, [store.whatsappUrl, phone]);

  const whatsappDisplay = useMemo(() => {
    if (phone) return phone;
    const url = store.whatsappUrl?.trim();
    if (!url) return "—";
    try {
      const u = new URL(url);
      const path = u.pathname.replace(/^\//, "");
      if (path) return path.split("/")[0] || t.whatsappSales;
    } catch {
      /* ignore */
    }
    return t.whatsappSales;
  }, [phone, store.whatsappUrl, t.whatsappSales]);

  const callHref = phone ? telHref(phone) : null;

  const hours = store.businessHoursJson && typeof store.businessHoursJson === "object" ? store.businessHoursJson : {};

  const filteredFaq = useMemo(() => {
    const q = faqQ.trim().toLowerCase();
    if (!q) return faqs;
    return faqs.filter((f) => {
      const qq = lang === "ar" ? f.questionAr : f.questionEn;
      const aa = lang === "ar" ? f.answerAr : f.answerEn;
      return `${qq} ${aa}`.toLowerCase().includes(q);
    });
  }, [faqs, faqQ, lang]);

  return (
    <div className={cn(isRTL && "text-right")} dir={isRTL ? "rtl" : "ltr"}>
      <nav className="mb-8 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <Link href="/" className="hover:text-accent-text">
          {t.catalogBreadcrumbHome}
        </Link>
        <span className="opacity-40">/</span>
        <span className="font-medium text-foreground">{t.contactBreadcrumb}</span>
      </nav>

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="mx-auto mb-14 max-w-3xl text-center"
      >
        <h1 className="text-4xl font-black text-foreground sm:text-5xl">{t.contactSalesTitle}</h1>
        <p className="mt-4 text-lg text-muted-foreground">{t.contactSalesDesc}</p>
      </motion.div>

      <div className="reveal-flip mb-16 grid gap-6 md:grid-cols-3">
        {[
          {
            icon: Phone,
            label: t.contactCardCall,
            value: phones.length
              ? phones.map((p, i) => (
                  <span key={p}>
                    {i > 0 ? " / " : null}
                    <a href={telHref(p)} className="hover:text-accent-text hover:underline">
                      {p}
                    </a>
                  </span>
                ))
              : "—",
            href: callHref,
            cta: t.contactCardCall,
          },
          {
            icon: Mail,
            label: t.contactCardEmail,
            value: emailDisplay,
            href: mailtoHref,
            cta: t.contactCardEmail,
          },
          {
            icon: MessageCircle,
            label: t.contactCardWhatsapp,
            value: whatsappDisplay,
            href: waHref,
            cta: t.contactCardWhatsapp,
          },
        ].map((c, i) => (
          <motion.div
            key={c.label}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.08 }}
            className="rounded-3xl border border-border bg-card p-6 shadow-sm"
          >
            <div className="mb-4 inline-flex rounded-xl bg-amber-500/15 p-3 text-accent-text">
              <c.icon className="h-6 w-6" />
            </div>
            <h3 className="font-bold text-foreground">{c.label}</h3>
            <p className="mt-2 text-sm text-muted-foreground" dir="ltr">
              {c.value}
            </p>
            {c.href ? (
              <Button asChild className="mt-4 w-full bg-amber-500 text-black hover:bg-amber-400">
                <a
                  href={c.href}
                  target={c.href.startsWith("http") ? "_blank" : undefined}
                  rel={c.href.startsWith("http") ? "noopener noreferrer" : undefined}
                >
                  {c.cta}
                </a>
              </Button>
            ) : (
              <Button disabled variant="outline" className="mt-4 w-full border-border text-muted-foreground">
                {t.contactChannelUnavailable}
              </Button>
            )}
          </motion.div>
        ))}
      </div>

      <div className="reveal-3d mb-16 grid gap-10 lg:grid-cols-2">
        <ContactFormClient defaultSubject={defaultSubject} />
        <div className="space-y-6 rounded-3xl border border-border bg-card p-8">
          <div className="flex items-start gap-4">
            <MapPin className="mt-1 h-5 w-5 shrink-0 text-accent-text" />
            <div>
              <h3 className="font-bold text-foreground">{t.visitUs}</h3>
              <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{address || t.addressLine1}</p>
              {store.googleMapsLink ? (
                <a
                  href={store.googleMapsLink}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-accent-text hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Google Maps
                </a>
              ) : null}
            </div>
          </div>
          {DAYS.some((d) => hours[d]) ? (
          <div className="flex items-start gap-4">
            <Clock className="mt-1 h-5 w-5 shrink-0 text-accent-text" />
            <div>
              <h3 className="font-bold text-foreground">{t.aboutHoursTitle}</h3>
              <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                {DAYS.map((d) => {
                  const h = hours[d];
                  if (!h) return null;
                  return (
                    <li key={d} className="flex justify-between gap-4 border-b border-border/50 py-1">
                      <span>{t[`aboutDay_${d}`]}</span>
                      {h.open ? <span dir="ltr">{`${h.from}–${h.to}`}</span> : <span>{t.aboutClosed}</span>}
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
          ) : null}
          <div className="flex flex-wrap gap-3 border-t border-border pt-4">
            {store.facebookUrl ? (
              <a href={store.facebookUrl} target="_blank" rel="noreferrer" className="text-sm text-accent-text hover:underline">
                Facebook
              </a>
            ) : null}
            {store.instagramUrl ? (
              <a href={store.instagramUrl} target="_blank" rel="noreferrer" className="text-sm text-accent-text hover:underline">
                Instagram
              </a>
            ) : null}
            {store.tiktokUrl ? (
              <a href={store.tiktokUrl} target="_blank" rel="noreferrer" className="text-sm text-accent-text hover:underline">
                TikTok
              </a>
            ) : null}
          </div>
        </div>
      </div>

      {faqs.length > 0 && (
      <div className="rounded-3xl border border-border bg-card p-6 md:p-8">
        <h2 className="reveal text-xl font-bold text-foreground">{t.contactFaqTitle}</h2>
        <Input
          className="mt-4 border-border bg-background"
          placeholder={t.contactFaqSearch}
          value={faqQ}
          onChange={(e) => setFaqQ(e.target.value)}
        />
        <div className="mt-6 space-y-2">
          {filteredFaq.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.contactFaqNoMatch}</p>
          ) : (
            filteredFaq.map((f) => (
              <details key={f.id} className="group rounded-xl border border-border bg-muted/20 open:bg-muted/30">
                <summary className="cursor-pointer list-none px-4 py-3 font-semibold text-foreground marker:hidden [&::-webkit-details-marker]:hidden">
                  {lang === "ar" ? f.questionAr : f.questionEn}
                </summary>
                <div className="border-t border-border px-4 py-3 text-sm text-muted-foreground">
                  {lang === "ar" ? f.answerAr : f.answerEn}
                </div>
              </details>
            ))
          )}
        </div>
      </div>
      )}
    </div>
  );
}
