import { weekDatesLabel, type PayslipDay, type PayslipResult, type WeeklyExtras } from './engine.ts';

export type SalarySurface = 'light' | 'dark';
export type DayOrderState = 'zero' | 'low' | 'normal';

export const SALARY_COPY = {
  heading: 'ملخص الراتب',
  bonusAndTips: 'إجمالي البونص والإكراميات',
  afterBonus: 'الراتب بعد إضافة البونص',
  finalNet: 'صافي الإجمالي',
  duplicateExplanation:
    'يعرض «الراتب بعد إضافة البونص» و«صافي الإجمالي» القيمة نفسها لأنها صافي التقفيلة النهائي بعد إضافة البونص والإكراميات وبعد تطبيق كل الخصومات المسجلة، ومنها السلف إذا سُجلت كخصم. عدد الطلبات الظاهر للتوضيح فقط؛ والقيمة المعتمدة هي بونص الشركة أو العميل.',
  dayAmountExplanation:
    'قيمة اليوم = الأجر اليومي المستحق إن وُجد + عدد الطلبات النهارية × سعرها + عدد الطلبات الليلية × سعرها، قبل البونص والإكراميات والخصومات.',
  zeroOrders: 'لا توجد طلبات',
  lowOrders: 'أقل من نصف المتوسط',
  normalOrders: 'ضمن المعدل',
} as const;

export type BonusAndTipsInput = Pick<
  WeeklyExtras,
  'tips_piasters' | 'client_bonus_piasters' | 'company_bonus_piasters'
>;

export interface SalarySummaryValues {
  bonusAndTipsPiasters: number;
  afterBonusPiasters: number;
  finalNetPiasters: number;
}

function assertSafeNonNegativeInteger(value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError('Salary presentation requires a safe non-negative integer');
  }
}

function checkedSum(left: number, right: number): number {
  const result = left + right;
  if (!Number.isSafeInteger(result)) throw new RangeError('Salary presentation sum is too large');
  return result;
}

function checkedProduct(values: readonly number[]): number {
  let result = 1;
  for (const value of values) {
    result *= value;
    if (!Number.isSafeInteger(result)) throw new RangeError('Salary presentation product is too large');
  }
  return result;
}

export function bonusAndTipsPiasters(extras: BonusAndTipsInput): number {
  assertSafeNonNegativeInteger(extras.tips_piasters);
  assertSafeNonNegativeInteger(extras.client_bonus_piasters);
  assertSafeNonNegativeInteger(extras.company_bonus_piasters);
  return checkedSum(
    checkedSum(extras.tips_piasters, extras.client_bonus_piasters),
    extras.company_bonus_piasters
  );
}

export function salarySummaryValues(
  extras: BonusAndTipsInput,
  result: Pick<PayslipResult, 'net_piasters'>
): SalarySummaryValues {
  if (!Number.isSafeInteger(result.net_piasters)) {
    throw new RangeError('Salary presentation requires a safe net integer');
  }
  return {
    bonusAndTipsPiasters: bonusAndTipsPiasters(extras),
    afterBonusPiasters: result.net_piasters,
    finalNetPiasters: result.net_piasters,
  };
}

export function salaryDaysHeading(weekStart: string): string {
  return `تفصيل الأيام ${weekDatesLabel(weekStart)}`;
}

export interface ClassifiedDayOrders {
  date: string;
  orders: number;
  state: DayOrderState;
}

export function classifyDayOrders(
  days: readonly Pick<PayslipDay, 'date' | 'day_orders' | 'night_orders'>[]
): ClassifiedDayOrders[] {
  const totals = days.map((day) => {
    assertSafeNonNegativeInteger(day.day_orders);
    assertSafeNonNegativeInteger(day.night_orders);
    return {
      date: day.date,
      orders: checkedSum(day.day_orders, day.night_orders),
    };
  });
  const workedDays = totals.reduce((count, day) => count + (day.orders > 0 ? 1 : 0), 0);
  const totalOrders = totals.reduce((sum, day) => checkedSum(sum, day.orders), 0);

  return totals.map((day) => {
    if (day.orders === 0) return { ...day, state: 'zero' as const };
    const belowHalfAverage = checkedProduct([day.orders, workedDays, 2]) < totalOrders;
    return { ...day, state: belowHalfAverage ? ('low' as const) : ('normal' as const) };
  });
}
