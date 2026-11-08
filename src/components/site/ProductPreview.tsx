'use client';

import { motion } from 'framer-motion';
import { BadgeCheck, KanbanSquare } from 'lucide-react';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { StatusDot } from '@/components/ui/Badge';
import { DURATION, EASE_OUT } from '@/lib/motion';
import { STATUS_META } from '@/lib/constants';
import type { LiveData } from '@/lib/site/render';

/** The hero's live visual: a compact copy of the demo company's real pipeline. */
export function ProductPreview({ live }: { live: LiveData }) {
  return (
    <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE_OUT, delay: 0.2 }} className="relative">
      <div className="absolute -inset-6 rounded-lg bg-brand/10 blur-2xl" aria-hidden />
      <div className="relative rounded-lg border bg-card shadow-lg p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3 mb-4 px-1">
          <div className="flex items-center gap-2">
            <span className="size-8 rounded-sm bg-navy text-white flex items-center justify-center">
              <KanbanSquare size={16} aria-hidden />
            </span>
            <p className="text-small font-bold">لوحة المتقدمين</p>
          </div>
          <span className="text-caption font-normal text-muted-foreground truncate">{live.companyName}</span>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {live.preview.map((column, ci) => (
            <div key={column.status} className="rounded-md bg-muted p-2 min-w-0">
              <div className="flex items-center justify-between gap-1 mb-2 px-1">
                <span className="inline-flex items-center gap-1 text-caption truncate">
                  <StatusDot status={column.status} className="size-1.5" /> {STATUS_META[column.status].label}
                </span>
                <span className="text-caption font-normal text-muted-foreground tabular-nums">{column.total}</span>
              </div>
              <div className="space-y-2">
                {column.names.length === 0 && (
                  <div className="rounded-sm border border-dashed border-border-strong py-4 text-center text-caption font-normal text-muted-foreground">فارغ</div>
                )}
                {column.names.map((name, i) => (
                  <motion.div
                    key={`${name}-${i}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.5 + ci * 0.12 + i * 0.08, duration: DURATION.slow, ease: EASE_OUT }}
                    className="rounded-sm bg-card border p-2 shadow-xs"
                  >
                    <p className="text-caption truncate">{name}</p>
                    <div className="mt-2 flex gap-1">
                      <span className="h-1.5 w-10 rounded-full bg-slate-200" />
                      <span className="h-1.5 w-6 rounded-full bg-slate-200" />
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <motion.div
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 1.2, duration: DURATION.slow, ease: EASE_OUT }}
          className="absolute -bottom-6 -start-4 sm:-start-8 rounded-md border bg-card shadow-md px-4 py-3 flex items-center gap-3"
        >
          <span className="size-8 rounded-sm bg-success-soft text-success-strong flex items-center justify-center">
            <BadgeCheck size={16} aria-hidden />
          </span>
          <div>
            <p className="text-caption font-normal text-muted-foreground">مناديب مفعّلون على المنصة</p>
            <p className="text-small font-bold">
              <AnimatedNumber value={live.stats.activated} delay={1.3} /> مندوب
            </p>
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}

export function LiveStat({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <dt className="sr-only">{label}</dt>
      <dd className="text-h1 tracking-tight">
        <AnimatedNumber value={value} />
      </dd>
      <dd className="text-caption font-normal text-muted-foreground mt-1">{label}</dd>
    </div>
  );
}
