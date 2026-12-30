"use client";

import { m, useReducedMotion } from "framer-motion";

const noMotion = { initial: {}, animate: {}, exit: {} };

export const fadeInUp = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -20 }
};

export const fadeInDown = {
  initial: { opacity: 0, y: -20 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: 20 }
};

export const fadeInLeft = {
  initial: { opacity: 0, x: -20 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: 20 }
};

export const fadeInRight = {
  initial: { opacity: 0, x: 20 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -20 }
};

export const scaleIn = {
  initial: { opacity: 0, scale: 0.9 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.9 }
};

export const staggerContainer = {
  animate: {
    transition: {
      staggerChildren: 0.1,
      delayChildren: 0.1
    }
  }
};

export const staggerItem = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 }
};

// Animated components
export function AnimatedSection({ children, className = "", delay = 0 }) {
  const prefersReduced = useReducedMotion();
  return (
    <m.div
      initial={prefersReduced ? {} : { opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-100px" }}
      transition={{ duration: prefersReduced ? 0 : 0.6, delay: prefersReduced ? 0 : delay, ease: [0.25, 0.1, 0.25, 1] }}
      className={className}
    >
      {children}
    </m.div>
  );
}

export function AnimatedCard({ children, className = "", index = 0 }) {
  const prefersReduced = useReducedMotion();
  return (
    <m.div
      initial={prefersReduced ? {} : { opacity: 0, y: 30, scale: 0.95 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, margin: "-50px" }}
      transition={{ 
        duration: prefersReduced ? 0 : 0.5, 
        delay: prefersReduced ? 0 : index * 0.1,
        ease: [0.25, 0.1, 0.25, 1]
      }}
      whileHover={prefersReduced ? {} : { y: -8, transition: { duration: 0.3 } }}
      className={className}
    >
      {children}
    </m.div>
  );
}

export function AnimatedText({ children, className = "", delay = 0 }) {
  return (
    <m.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.6, delay, ease: "easeOut" }}
      className={className}
    >
      {children}
    </m.div>
  );
}

export function FadeIn({ children, className = "", delay = 0, direction = "up" }) {
  const prefersReduced = useReducedMotion();
  const directions = {
    up: { y: 20, x: 0 },
    down: { y: -20, x: 0 },
    left: { x: -20, y: 0 },
    right: { x: 20, y: 0 }
  };
  
  const { x, y } = directions[direction];
  
  return (
    <m.div
      initial={prefersReduced ? {} : { opacity: 0, x, y }}
      whileInView={{ opacity: 1, x: 0, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: prefersReduced ? 0 : 0.6, delay: prefersReduced ? 0 : delay, ease: "easeOut" }}
      className={className}
    >
      {children}
    </m.div>
  );
}

export function StaggerContainer({ children, className = "" }) {
  return (
    <m.div
      initial="initial"
      whileInView="animate"
      viewport={{ once: true, margin: "-50px" }}
      variants={staggerContainer}
      className={className}
    >
      {children}
    </m.div>
  );
}

export function StaggerItem({ children, className = "" }) {
  return (
    <m.div variants={staggerItem} className={className}>
      {children}
    </m.div>
  );
}

// Page transition wrapper
export function PageTransition({ children }) {
  return (
    <m.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4 }}
    >
      {children}
    </m.div>
  );
}

// Floating animation for decorative elements
export function FloatingElement({ children, className = "", duration = 3 }) {
  return (
    <m.div
      animate={{
        y: [0, -15, 0],
      }}
      transition={{
        duration,
        repeat: Infinity,
        ease: "easeInOut"
      }}
      className={className}
    >
      {children}
    </m.div>
  );
}

// Pulse animation for badges/indicators
export function Pulse({ children, className = "" }) {
  return (
    <m.div
      animate={{
        scale: [1, 1.05, 1],
        opacity: [1, 0.8, 1]
      }}
      transition={{
        duration: 2,
        repeat: Infinity,
        ease: "easeInOut"
      }}
      className={className}
    >
      {children}
    </m.div>
  );
}

// Hover scale effect
export function HoverScale({ children, className = "", scale = 1.02 }) {
  return (
    <m.div
      whileHover={{ scale }}
      whileTap={{ scale: 0.98 }}
      transition={{ duration: 0.2 }}
      className={className}
    >
      {children}
    </m.div>
  );
}

// Slide in from side
export function SlideIn({ children, className = "", direction = "left", delay = 0 }) {
  const x = direction === "left" ? -50 : 50;
  
  return (
    <m.div
      initial={{ opacity: 0, x }}
      whileInView={{ opacity: 1, x: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.6, delay, ease: "easeOut" }}
      className={className}
    >
      {children}
    </m.div>
  );
}
