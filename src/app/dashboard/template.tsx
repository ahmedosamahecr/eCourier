'use client';

import { motion } from 'framer-motion';
import { DURATION, EASE_OUT } from '@/lib/motion';

/** Re-mounts on every dashboard navigation to give pages a soft entrance. */
export default function DashboardTemplate({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: DURATION.base, ease: EASE_OUT }}
      className="h-full"
    >
      {children}
    </motion.div>
  );
}
