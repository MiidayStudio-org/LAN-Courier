import React, { useEffect, useState } from 'react';
import { motion, useMotionValue, useSpring, AnimatePresence } from 'framer-motion';
import { Search } from 'lucide-react';

interface LensCursorProps {
  onHintChange?: (hint: string | null) => void;
}

export const LensCursor: React.FC<LensCursorProps> = ({ onHintChange }) => {
  const [isFinePointer, setIsFinePointer] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [isModalOrInput, setIsModalOrInput] = useState(false);
  const [cursorLabel, setCursorLabel] = useState<string | null>(null);

  const mouseX = useMotionValue(-100);
  const mouseY = useMotionValue(-100);

  const springConfig = { stiffness: 360, damping: 28, mass: 0.45 };
  const x = useSpring(mouseX, springConfig);
  const y = useSpring(mouseY, springConfig);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(pointer: fine)');
    const updatePointer = () => setIsFinePointer(mediaQuery.matches);
    updatePointer();

    mediaQuery.addEventListener('change', updatePointer);
    return () => mediaQuery.removeEventListener('change', updatePointer);
  }, []);

  useEffect(() => {
    if (!isFinePointer) return;

    const handleMouseMove = (e: MouseEvent) => {
      mouseX.set(e.clientX);
      mouseY.set(e.clientY);
      setIsVisible(true);

      const target = e.target as HTMLElement | null;
      if (!target) {
        setCursorLabel(null);
        setIsModalOrInput(false);
        onHintChange?.(null);
        return;
      }

      const insideModalOrInput = Boolean(
        target.closest('[data-modal="true"], [role="dialog"], input, textarea, select')
      );
      setIsModalOrInput(insideModalOrInput);

      if (insideModalOrInput) {
        setCursorLabel(null);
        onHintChange?.(null);
        return;
      }

      const labeledEl = target.closest('[data-cursor-label]') as HTMLElement | null;
      const hintEl = target.closest('[data-cursor-hint]') as HTMLElement | null;

      setCursorLabel(labeledEl?.getAttribute('data-cursor-label') || null);
      onHintChange?.(hintEl?.getAttribute('data-cursor-hint') || null);
    };

    const handleMouseLeave = () => {
      setIsVisible(false);
      setCursorLabel(null);
      onHintChange?.(null);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, [isFinePointer, mouseX, mouseY, onHintChange]);

  if (!isFinePointer || !isVisible || isModalOrInput) {
    return null;
  }

  const isExpanded = Boolean(cursorLabel);
  const size = isExpanded ? 116 : 28;

  return (
    <motion.div
      aria-hidden="true"
      style={{
        x,
        y,
        translateX: '-50%',
        translateY: '-50%',
      }}
      animate={{
        width: size,
        height: size,
      }}
      transition={{
        type: 'spring',
        stiffness: 360,
        damping: 28,
        mass: 0.45,
      }}
      className={`fixed top-0 left-0 z-50 pointer-events-none rounded-full flex items-center justify-center select-none ${
        isExpanded
          ? 'border border-white/85 bg-white/5 backdrop-blur-[2px]'
          : 'bg-transparent'
      }`}
    >
      <AnimatePresence mode="wait">
        {isExpanded ? (
          <motion.span
            key={cursorLabel}
            initial={{ opacity: 0, scale: 0.88 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.88 }}
            transition={{ duration: 0.16 }}
            className="text-[9px] font-mono font-medium uppercase tracking-[0.14em] text-white leading-snug text-center px-4 drop-shadow"
          >
            {cursorLabel}
          </motion.span>
        ) : (
          <motion.div
            key="search-reticle"
            initial={{ opacity: 0, scale: 0.75 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.75 }}
            transition={{ duration: 0.14 }}
            className="flex items-center justify-center"
          >
            <Search
              size={20}
              strokeWidth={1.75}
              className="text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
