import { notFound } from "next/navigation";
import StyleguideClient from "./StyleguideClient";

// APP_ENV marks production on hosts that do not set VERCEL_ENV (Hostinger).
const isProduction = () => process.env.VERCEL_ENV === "production" || process.env.APP_ENV === "production";

export function generateMetadata() {
  if (isProduction()) notFound();
  return { title: "Style guide", robots: { index: false, follow: false } };
}

// Review page for the design system; never served on production.
export default function StyleguidePage() {
  if (isProduction()) notFound();
  return <StyleguideClient />;
}
