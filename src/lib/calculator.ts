import type { CalculatorSettings, EarningsBreakdown } from '@/types';

/**
 * Calculates weekly earnings for a courier based on shift frequency and vendor settings.
 *
 * Formula:
 *   totalShifts = shiftsPerDay * daysPerWeek
 *   baseSalary  = totalShifts * base_shift_rate
 *   orderBonus  = totalShifts * avg_orders_per_shift * per_order_bonus
 *   peakBonus   = daysPerWeek * peak_hour_bonus
 *   totalWeekly = baseSalary + orderBonus + peakBonus
 */
export function calculateWeeklyEarnings(
  shiftsPerDay: number,
  daysPerWeek: number,
  settings: CalculatorSettings
): EarningsBreakdown {
  const totalShifts = shiftsPerDay * daysPerWeek;
  const baseSalary = totalShifts * settings.base_shift_rate;
  const orderBonus = totalShifts * settings.avg_orders_per_shift * settings.per_order_bonus;
  const peakBonus = daysPerWeek * settings.peak_hour_bonus;

  return {
    baseSalary,
    orderBonus,
    peakBonus,
    totalWeekly: baseSalary + orderBonus + peakBonus,
  };
}

/**
 * Generates an applicant tracking code in the format #AMZ-XXXX.
 * Pass the codes already in use; the generator retries until it finds a free one.
 */
export function generateAppCode(taken: ReadonlySet<string> = new Set()): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    const code = `#AMZ-${Math.floor(1000 + Math.random() * 9000)}`;
    if (!taken.has(code)) return code;
  }
  // 4-digit space nearly exhausted: widen to 6 digits rather than collide.
  return `#AMZ-${Math.floor(100000 + Math.random() * 900000)}`;
}
