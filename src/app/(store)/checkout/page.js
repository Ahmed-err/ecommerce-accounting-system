import CheckoutClient from "@/components/store/CheckoutClient";
import { cookies } from "next/headers";
import { translations } from "@/lib/translations";
import { getBrandingForLang, getStoreBranding } from "@/lib/branding";
import { normalizeAppLang } from "@/lib/i18n-lang";
import { getOrCreateStoreSettings } from "@/lib/settings";
import { buildShippingOptions } from "@/lib/shipping";

export async function generateMetadata() {
  const cookieStore = await cookies();
  const lang = normalizeAppLang(cookieStore.get("lang")?.value);
  const t = translations[lang] || translations.ar;
  const branding = await getStoreBranding();
  const b = getBrandingForLang(branding, lang);
  return {
    title: `${t.checkout} | ${b.brandName}`,
    robots: { index: false },
  };
}

export default async function CheckoutPage() {
  const cookieStore = await cookies();
  const lang = normalizeAppLang(cookieStore.get("lang")?.value);
  const store = await getOrCreateStoreSettings();

  return (
    <div
      className={`bg-background ${lang === "ar" ? "text-right" : "text-left"}`}
    >
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <h1 className="mb-6 text-2xl font-bold tracking-tight text-foreground sm:mb-8 sm:text-3xl md:text-4xl">
          {(translations[lang] || translations.ar).checkout}
        </h1>
        <CheckoutClient
          shippingOptions={buildShippingOptions(store.shippingZones)}
          proofWhatsappDigits={store.bankTransferProofWhatsapp}
          bankTransferDetails={{
            bankNameEn: store.bankTransferBankNameEn,
            bankNameAr: store.bankTransferBankNameAr,
            accountNumber: store.bankTransferAccountNumber,
            accountNameEn: store.bankTransferAccountNameEn,
            accountNameAr: store.bankTransferAccountNameAr,
          }}
        />
      </div>
    </div>
  );
}
