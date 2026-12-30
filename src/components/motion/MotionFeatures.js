"use client";

import { LazyMotion } from "framer-motion";

const features = () => import("./motion-features").then((mod) => mod.default);

/** Loads framer-motion's animation code after the page, not with it. Use `m.*`, never `motion.*`. */
export default function MotionFeatures({ children }) {
  return (
    <LazyMotion features={features} strict>
      {children}
    </LazyMotion>
  );
}
