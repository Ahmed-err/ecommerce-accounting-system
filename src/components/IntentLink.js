"use client";

import Link from "next/link";
import { useState } from "react";

// next/link that prefetches on intent instead of on sight.
//
// A plain <Link> prefetches its page as soon as it scrolls into view. The store header, footer
// and product cards hold dozens of links, so every page view rendered about ten other pages on
// the server in the background, and those renders used most of Vercel's Active CPU allowance.
// This link waits until the visitor points at it, touches it or tabs to it, then prefetches as
// before, so a real click is still instant. Markup, props and ref are passed through unchanged.
//
// Pattern from the Next.js prefetching guide ("Hover-triggered prefetch").
export default function IntentLink({ prefetch, onMouseEnter, onTouchStart, onFocus, ...props }) {
  const [intent, setIntent] = useState(false);

  // An explicit prefetch prop from the caller (for example prefetch={false}) always wins.
  const effectivePrefetch = prefetch !== undefined ? prefetch : intent ? null : false;

  const wrap = (handler) => (event) => {
    if (!intent) setIntent(true);
    handler?.(event);
  };

  return (
    <Link
      {...props}
      prefetch={effectivePrefetch}
      onMouseEnter={wrap(onMouseEnter)}
      onTouchStart={wrap(onTouchStart)}
      onFocus={wrap(onFocus)}
    />
  );
}
