"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import Link from "@/components/IntentLink";
import { Button } from "@/components/ui/button";
import { useLanguage, useT } from "@/context/LanguageContext";
import { ArrowRight, Clock } from "lucide-react";
import { cn } from "@/lib/utils";

export default function PromoOffer({ offer }) {
  const { lang, isRTL } = useLanguage();
  const t = useT();
  const [timeLeft, setTimeLeft] = useState({});

  useEffect(() => {
    if (!offer?.expiresAt) return;
    const tick = () => {
      const distance = new Date(offer.expiresAt) - new Date();
      if (distance < 0) { setTimeLeft({}); return; }
      setTimeLeft({
        days: Math.floor(distance / 86400000),
        hours: Math.floor((distance % 86400000) / 3600000),
        minutes: Math.floor((distance % 3600000) / 60000),
        seconds: Math.floor((distance % 60000) / 1000),
      });
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [offer?.expiresAt]);

  if (!offer) return null;

  const offerTitle  = lang === "ar" ? offer.titleAr    : offer.titleEn;
  const offerSub    = lang === "ar" ? offer.subtitleAr  : offer.subtitleEn;
  const offerCta    = lang === "ar" ? offer.ctaTextAr   : offer.ctaTextEn;
  const showTimer   = offer.expiresAt && timeLeft.seconds !== undefined;

  return (
    <section className="relative overflow-clip bg-card text-foreground border-y border-foreground/5 py-10 sm:py-12 lg:py-16">
      {/* Decorative glow */}
      <div className="absolute inset-0 bg-gradient-to-tr from-amber-500/10 to-transparent pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div
          className={cn(
            "grid grid-cols-1 gap-10 items-center lg:grid-cols-2 lg:gap-16",
            isRTL && "lg:[&>*:first-child]:order-2 lg:[&>*:last-child]:order-1"
          )}
        >
          {/* ── Text side ─────────────────────────────────────────────── */}
          <div className={cn("reveal space-y-6 sm:space-y-8", isRTL ? "text-right" : "text-left")}>
            {/* Badge */}
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500 text-black text-[10px] font-black uppercase tracking-widest animate-pulse sm:px-4 sm:text-xs">
              <Clock className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              {t.limitedOffer}
            </span>

            {/* Title */}
            <h2 className="text-3xl font-black text-foreground leading-[1.08] tracking-tighter uppercase italic sm:text-4xl md:text-5xl lg:text-6xl">
              {offerTitle}
              <br />
              <span className="text-accent-text">{offerSub}</span>
            </h2>

            {/* Countdown */}
            {showTimer && (
              <div className={cn("flex gap-2 sm:gap-4 flex-wrap", isRTL && "justify-end")}>
                {[
                  { label: t.days,    value: timeLeft.days },
                  { label: t.hours,   value: timeLeft.hours },
                  { label: t.minutes, value: timeLeft.minutes },
                  { label: t.seconds, value: timeLeft.seconds },
                ].map(({ label, value }) => (
                  <div
                    key={label}
                    className="bg-foreground/5 backdrop-blur border border-foreground/10 p-3 rounded-xl text-center min-w-[64px] sm:p-5 sm:rounded-2xl sm:min-w-[88px] md:min-w-[100px]"
                  >
                    <div className="text-xl font-black text-accent-text tabular-nums leading-none mb-0.5 sm:text-3xl md:text-4xl">
                      {String(value).padStart(2, "0")}
                    </div>
                    <div className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground sm:text-[10px]">
                      {label}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* CTA */}
            <div className={cn("flex flex-wrap gap-3", isRTL && "justify-end")}>
              <Link href={offer.ctaLink}>
                <Button className="h-12 px-8 rounded-2xl bg-amber-500 hover:bg-amber-600 text-black font-black text-base shadow-lg transition-all hover:scale-105 active:scale-95 group uppercase italic sm:h-14 sm:px-12 sm:text-lg">
                  {offerCta}
                  <ArrowRight
                    className={cn(
                      "ml-2 h-4 w-4 transition-transform group-hover:translate-x-1 sm:h-5 sm:w-5",
                      isRTL && "rotate-180 ml-0 mr-2 group-hover:-translate-x-1 group-hover:translate-x-0"
                    )}
                  />
                </Button>
              </Link>
            </div>
          </div>

          {/* ── Image side ────────────────────────────────────────────── */}
          <div className="reveal-3d relative h-56 rounded-2xl overflow-clip border border-foreground/10 shadow-xl group sm:h-64 md:h-72 lg:h-[380px] xl:h-[420px]">
            {/* The photo drifts slower than the page while scrolling (Chrome/Edge). */}
            <div className="parallax absolute inset-0">
            <Image
              src={offer.image}
              alt={offerTitle}
              fill
              className="object-cover transition-transform duration-700 group-hover:scale-105"
              sizes="(max-width: 1024px) 100vw, 50vw"
            />
            </div>
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
          </div>
        </div>
      </div>
    </section>
  );
}
