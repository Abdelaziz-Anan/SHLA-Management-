import { FinanceSummary, Settlement, Payment, FinancialPeriodFilter, MonthlyBreakdownItem } from '@/types';
import { store } from '@/lib/store';
import { getCurrentUser } from './auth-service';

export const ARABIC_MONTHS = [
  { num: '01', name: 'يناير', en: 'January' },
  { num: '02', name: 'فبراير', en: 'February' },
  { num: '03', name: 'مارس', en: 'March' },
  { num: '04', name: 'أبريل', en: 'April' },
  { num: '05', name: 'مايو', en: 'May' },
  { num: '06', name: 'يونيو', en: 'June' },
  { num: '07', name: 'يوليو', en: 'July' },
  { num: '08', name: 'أغسطس', en: 'August' },
  { num: '09', name: 'سبتمبر', en: 'September' },
  { num: '10', name: 'أكتوبر', en: 'October' },
  { num: '11', name: 'نوفمبر', en: 'November' },
  { num: '12', name: 'ديسمبر', en: 'December' },
];

export function extractYearMonth(dateStr?: string): { year: string; month: string; yearMonth: string } {
  if (!dateStr) return { year: '', month: '', yearMonth: '' };
  const clean = dateStr.split('T')[0].replace(/\//g, '-');
  const parts = clean.split('-');
  const year = parts[0] || '';
  const month = parts[1] ? parts[1].padStart(2, '0') : '';
  return { year, month, yearMonth: year && month ? `${year}-${month}` : year };
}

const MONTH_NAME_PATTERNS: Array<{ num: string; regex: RegExp }> = [
  { num: '01', regex: /(?:^|[^a-zA-Z\u0600-\u06FF])(?:jan|january|يناير)(?:$|[^a-zA-Z\u0600-\u06FF])/i },
  { num: '02', regex: /(?:^|[^a-zA-Z\u0600-\u06FF])(?:feb|february|فبراير)(?:$|[^a-zA-Z\u0600-\u06FF])/i },
  { num: '03', regex: /(?:^|[^a-zA-Z\u0600-\u06FF])(?:mar|march|مارس)(?:$|[^a-zA-Z\u0600-\u06FF])/i },
  { num: '04', regex: /(?:^|[^a-zA-Z\u0600-\u06FF])(?:apr|april|أبريل|ابريل)(?:$|[^a-zA-Z\u0600-\u06FF])/i },
  { num: '05', regex: /(?:^|[^a-zA-Z\u0600-\u06FF])(?:may|مايو)(?:$|[^a-zA-Z\u0600-\u06FF])/i },
  { num: '06', regex: /(?:^|[^a-zA-Z\u0600-\u06FF])(?:jun|june|يونيو|يونيه)(?:$|[^a-zA-Z\u0600-\u06FF])/i },
  { num: '07', regex: /(?:^|[^a-zA-Z\u0600-\u06FF])(?:jul|july|يوليو|يوليه)(?:$|[^a-zA-Z\u0600-\u06FF])/i },
  { num: '08', regex: /(?:^|[^a-zA-Z\u0600-\u06FF])(?:aug|august|أغسطس|اغسطس)(?:$|[^a-zA-Z\u0600-\u06FF])/i },
  { num: '09', regex: /(?:^|[^a-zA-Z\u0600-\u06FF])(?:sep|sept|september|سبتمبر)(?:$|[^a-zA-Z\u0600-\u06FF])/i },
  { num: '10', regex: /(?:^|[^a-zA-Z\u0600-\u06FF])(?:oct|october|أكتوبر|اكتوبر)(?:$|[^a-zA-Z\u0600-\u06FF])/i },
  { num: '11', regex: /(?:^|[^a-zA-Z\u0600-\u06FF])(?:nov|november|نوفمبر)(?:$|[^a-zA-Z\u0600-\u06FF])/i },
  { num: '12', regex: /(?:^|[^a-zA-Z\u0600-\u06FF])(?:dec|december|ديسمبر)(?:$|[^a-zA-Z\u0600-\u06FF])/i },
];

/**
 * Determines which month/year a group belongs to based on its NAME first
 * (e.g. "Level (1) Nov. 2026" -> 2026-11, "General English Oct" -> YYYY-10),
 * falling back to start_date if no month name is written in the group name.
 * Note: This is strictly for categorizing groups in Groups Management and NEVER affects
 * monthly income calculations, which always follow each payment's actual payment_date.
 */
export function getGroupMonthYear(group?: {
  group_number?: string;
  course_name?: string;
  start_date?: string;
}): { year: string; month: string; yearMonth: string } {
  if (!group) return { year: '', month: '', yearMonth: '' };
  const fallback = extractYearMonth(group.start_date);
  const text = `${group.course_name || ''} ${group.group_number || ''}`;

  let detectedMonth = '';
  for (const entry of MONTH_NAME_PATTERNS) {
    if (entry.regex.test(text)) {
      detectedMonth = entry.num;
      break;
    }
  }

  const yearMatch = text.match(/(20\d{2})/);
  const detectedYear = yearMatch ? yearMatch[1] : '';

  const year = detectedYear || fallback.year || new Date().getFullYear().toString();
  const month = detectedMonth || fallback.month;

  return {
    year,
    month,
    yearMonth: year && month ? `${year}-${month}` : year,
  };
}

export function getAvailableFinancialYears(): string[] {
  const years = new Set<string>();
  const currentYear = new Date().getFullYear().toString();
  years.add(currentYear);
  years.add((Number(currentYear) - 1).toString());
  years.add((Number(currentYear) + 1).toString());

  const payments = store.getPayments();
  payments.forEach(p => {
    const ym = extractYearMonth(p.payment_date);
    if (ym.year) years.add(ym.year);
  });

  const settlements = store.getSettlements();
  settlements.forEach(s => {
    const ym = extractYearMonth(s.settlement_date);
    if (ym.year) years.add(ym.year);
  });

  const groups = store.getGroups();
  groups.forEach(g => {
    const ym = getGroupMonthYear(g);
    if (ym.year) years.add(ym.year);
  });

  const customYears = store.getCustomYears();
  customYears.forEach(y => {
    if (y) years.add(y);
  });

  return Array.from(years).sort((a, b) => b.localeCompare(a));
}

export function getFinanceSummary(filter?: string | FinancialPeriodFilter): FinanceSummary {
  const validPayments = store.getPayments().filter(p => p.status === 'valid');
  const accounts = store.getAccounts();
  const allSettlements = store.getSettlements();
  const groupStudents = store.getGroupStudents().filter(gs => gs.status === 'active' || gs.status === 'completed');
  const groups = store.getGroups();

  let payments = validPayments;
  let settlements = allSettlements;

  // Resolve filter
  let periodPrefix = '';
  if (typeof filter === 'string' && filter.trim() !== '') {
    periodPrefix = filter.trim();
  } else if (filter && typeof filter === 'object') {
    if (filter.type === 'month' && filter.year && filter.month) {
      const m = filter.month.padStart(2, '0');
      periodPrefix = `${filter.year}-${m}`;
    } else if (filter.type === 'year' && filter.year) {
      periodPrefix = filter.year;
    }
  }

  if (periodPrefix) {
    payments = validPayments.filter(p => {
      const { yearMonth, year } = extractYearMonth(p.payment_date);
      return yearMonth.startsWith(periodPrefix) || year === periodPrefix;
    });

    settlements = allSettlements.filter(s => {
      const { yearMonth, year } = extractYearMonth(s.settlement_date);
      return yearMonth.startsWith(periodPrefix) || year === periodPrefix;
    });
  }

  const accountMap = new Map(accounts.map(a => [a.id, a]));

  let totalCollected = 0;
  let courseCollected = 0;
  let materialCollected = 0;
  let managerReceived = 0;
  let centerReceived = 0;

  for (let i = 0; i < payments.length; i++) {
    const p = payments[i];
    if (p.payment_type === 'material') {
      // Material payments are tracked separately and MUST NOT count toward income/revenue
      materialCollected += p.amount;
      continue;
    }

    const acc = p.receiving_account_id ? accountMap.get(p.receiving_account_id) : undefined;
    totalCollected += p.amount;
    courseCollected += p.amount;
    const isCenterAccount =
      acc?.owner_type === 'center' ||
      p.receiving_account_id === 'acc-center-cash' ||
      p.receiving_account_id === 'acc-center-instapay' ||
      p.receiving_account_id === 'acc-center-wallet' ||
      Boolean(p.receiving_account_id && (p.receiving_account_id.includes('center') || p.receiving_account_id.includes('academy'))) ||
      Boolean(p.custom_receiving_account && (
        p.custom_receiving_account.includes('خزينة') ||
        p.custom_receiving_account.includes('الأكاديمية') ||
        p.custom_receiving_account.includes('Center')
      ));

    const isManagerAccount =
      !isCenterAccount && (
        acc?.owner_type === 'manager' ||
        p.receiving_account_id === 'acc-mgr-wallet' ||
        p.receiving_account_id === 'acc-mgr-instapay' ||
        p.receiving_account_id === 'acc-mgr-cash' ||
        Boolean(p.receiving_account_id && (p.receiving_account_id.includes('mgr') || p.receiving_account_id.includes('manager'))) ||
        Boolean(p.custom_receiving_account && (
          p.custom_receiving_account.includes('01066383920') ||
          p.custom_receiving_account.includes('المديرة') ||
          p.custom_receiving_account.includes('المدير')
        ))
      );

    if (isManagerAccount) {
      managerReceived += p.amount;
    } else {
      centerReceived += p.amount;
    }
  }

  // Calculate total settled to manager in this period
  const totalSettled = settlements.reduce((sum, s) => sum + s.amount, 0);

  // If a specific period is selected, remainingWithCenter reflects net treasury collected minus settled in that period
  // When all-time, it reflects total current physical desk cash remaining
  const remainingWithCenter = Math.max(0, centerReceived - totalSettled);

  // Pre-aggregate course & material payments sum per group_student_id
  const coursePaidMap = new Map<string, number>();
  const materialPaidMap = new Map<string, number>();
  for (let i = 0; i < validPayments.length; i++) {
    const p = validPayments[i];
    if (p.payment_type === 'material') {
      materialPaidMap.set(p.group_student_id, (materialPaidMap.get(p.group_student_id) || 0) + p.amount);
    } else {
      coursePaidMap.set(p.group_student_id, (coursePaidMap.get(p.group_student_id) || 0) + p.amount);
    }
  }

  // Outstanding dues (course only — material price MUST NOT count toward income/debt)
  const groupMap = new Map(groups.map(g => [g.id, g]));
  const periodGroups = periodPrefix
    ? groups.filter(g => {
        const { yearMonth, year } = getGroupMonthYear(g);
        return yearMonth.startsWith(periodPrefix) || year === periodPrefix;
      })
    : groups;
  const periodGroupStudents = periodPrefix
    ? groupStudents.filter(gs => {
        const g = groupMap.get(gs.group_id);
        const ym = g ? getGroupMonthYear(g) : extractYearMonth(gs.booking_date);
        return ym.yearMonth.startsWith(periodPrefix) || ym.year === periodPrefix;
      })
    : groupStudents;

  let totalOutstanding = 0;
  let courseOutstanding = 0;
  let materialOutstanding = 0;
  let courseUnpaidCount = 0;
  let materialUnpaidCount = 0;
  for (let i = 0; i < periodGroupStudents.length; i++) {
    const gs = periodGroupStudents[i];
    const group = groupMap.get(gs.group_id);
    const matPrice = gs.material_price ?? group?.material_price ?? 0;
    const cPaid = coursePaidMap.get(gs.id) || 0;
    const mPaid = materialPaidMap.get(gs.id) || 0;
    const cRem = Math.max(0, gs.course_price - cPaid);
    const mRem = Math.max(0, matPrice - mPaid);
    if (cRem > 0) courseUnpaidCount += 1;
    if (mRem > 0) materialUnpaidCount += 1;
    courseOutstanding += cRem;
    materialOutstanding += mRem;
    totalOutstanding += cRem;
  }

  // Active enrolled students count in this period
  const activeEnrolledStudentIds = new Set(periodGroupStudents.filter(gs => gs.status === 'active').map(gs => gs.student_id));
  const activeStudentCount = activeEnrolledStudentIds.size;

  const coursePaymentCount = payments.filter(p => p.payment_type !== 'material').length;

  return {
    total_collected: totalCollected,
    course_collected: courseCollected,
    material_collected: materialCollected,
    received_by_manager: managerReceived,
    received_by_center: centerReceived,
    total_settled_to_manager: totalSettled,
    remaining_with_center: remainingWithCenter,
    total_outstanding_students: totalOutstanding,
    course_outstanding: courseOutstanding,
    material_outstanding: materialOutstanding,
    course_unpaid_count: courseUnpaidCount,
    material_unpaid_count: materialUnpaidCount,
    payment_count: coursePaymentCount,
    student_count: activeStudentCount,
    group_count: periodGroups.length,
  };
}

/**
 * Returns month-by-month financial breakdown for all 12 months of a specific year
 */
export function getYearlyMonthlyBreakdown(year: string): MonthlyBreakdownItem[] {
  const breakdown: MonthlyBreakdownItem[] = [];

  for (const m of ARABIC_MONTHS) {
    const monthKey = `${year}-${m.num}`;
    const summary = getFinanceSummary(monthKey);
    const hasData = summary.payment_count > 0 || summary.total_settled_to_manager > 0;

    breakdown.push({
      monthNum: m.num,
      monthKey,
      monthNameAr: m.name,
      totalCollected: summary.total_collected,
      receivedByManager: summary.received_by_manager,
      receivedByCenter: summary.received_by_center,
      totalSettled: summary.total_settled_to_manager,
      netTreasury: summary.remaining_with_center,
      paymentCount: summary.payment_count,
      hasData,
    });
  }

  return breakdown;
}

/**
 * Returns enriched payments list for a specific period (e.g. "2025-10" or "2026")
 */
export function getDetailedPaymentsForPeriod(periodPrefix?: string): any[] {
  const allPayments = store.getPayments().filter(p => p.status === 'valid');
  const groupStudents = store.getGroupStudents();
  const students = store.getStudents();
  const groups = store.getGroups();
  const accounts = store.getAccounts();

  const studentMap = new Map(students.map(s => [s.id, s]));
  const groupMap = new Map(groups.map(g => [g.id, g]));
  const gsMap = new Map(groupStudents.map(gs => [gs.id, gs]));
  const accountMap = new Map(accounts.map(a => [a.id, a]));

  let filtered = allPayments;
  if (periodPrefix && periodPrefix !== 'all') {
    filtered = allPayments.filter(p => {
      const { yearMonth, year } = extractYearMonth(p.payment_date);
      return yearMonth.startsWith(periodPrefix) || year === periodPrefix;
    });
  }

  return filtered
    .map(p => {
      const gs = gsMap.get(p.group_student_id);
      const student = gs ? studentMap.get(gs.student_id) : undefined;
      const group = gs ? groupMap.get(gs.group_id) : undefined;
      const account = p.receiving_account_id ? accountMap.get(p.receiving_account_id) : undefined;

      let receivingName = account?.account_name || 'خزينة الأكاديمية';
      if (p.custom_receiving_account && p.custom_receiving_account.trim() !== '') {
        receivingName = p.custom_receiving_account.trim();
      }

      return {
        ...p,
        groupStudent: gs,
        student,
        group,
        receiving_account: account,
        receiving_account_display: receivingName,
      };
    })
    .sort((a, b) => b.payment_date.localeCompare(a.payment_date));
}

export function getSettlementHistory(periodPrefix?: string): Settlement[] {
  let settlements = store.getSettlements();
  if (periodPrefix && periodPrefix !== 'all') {
    settlements = settlements.filter(s => {
      const { yearMonth, year } = extractYearMonth(s.settlement_date);
      return yearMonth.startsWith(periodPrefix) || year === periodPrefix;
    });
  }
  return settlements.sort((a, b) => b.settlement_date.localeCompare(a.settlement_date));
}

export function recordSettlement(data: {
  amount: number;
  settlement_date?: string;
  delivered_by?: string;
  delivered_by_name?: string;
  proof_url?: string;
  notes?: string;
}): Settlement {
  const currentUser = getCurrentUser();
  const center = store.getCenter();
  const settlements = store.getSettlements();

  if (data.amount <= 0) {
    throw new Error('مبلغ التسليم يجب أن يكون أكبر من صفر');
  }

  const newSettlement: Settlement = {
    id: `stl-${Date.now()}`,
    center_id: center.id,
    amount: Number(data.amount),
    settlement_date: data.settlement_date || new Date().toISOString().split('T')[0],
    delivered_by: data.delivered_by || currentUser?.id || 'usr-assistant-1',
    delivered_by_name: data.delivered_by_name || currentUser?.full_name || 'Admin',
    received_by: 'usr-manager-1',
    received_by_name: 'د. سمر حمدي (Manager)',
    proof_url: data.proof_url,
    notes: data.notes,
    created_at: new Date().toISOString(),
  };

  store.saveSettlements([newSettlement, ...settlements]);

  store.addAuditLog({
    user_id: currentUser?.id,
    user_name: currentUser?.full_name,
    action: `تسليم نقدية للمدير بقيمة ${newSettlement.amount} EGP`,
    entity_type: 'Settlement',
    entity_id: newSettlement.id,
    new_data: newSettlement,
  });

  return newSettlement;
}

export function deleteSettlement(settlementId: string): void {
  const currentUser = getCurrentUser();
  if (currentUser?.role !== 'manager') {
    throw new Error('عفواً، هذه الصلاحية خاصة بحساب المديرة فقط');
  }

  const settlements = store.getSettlements();
  const settlement = settlements.find(s => s.id === settlementId);
  if (!settlement) throw new Error('المعاملة غير موجودة');

  store.saveSettlements(settlements.filter(s => s.id !== settlementId));

  store.addAuditLog({
    user_id: currentUser?.id,
    user_name: currentUser?.full_name,
    action: `حذف معاملة تسليم مالي بقيمة ${settlement.amount} EGP بواسطة المديرة`,
    entity_type: 'SettlementDelete',
    entity_id: settlementId,
    old_data: settlement,
  });
}

export function deleteAllSettlements(): void {
  const currentUser = getCurrentUser();
  if (currentUser?.role !== 'manager') {
    throw new Error('عفواً، هذه الصلاحية خاصة بحساب المديرة فقط');
  }

  const count = store.getSettlements().length;
  store.saveSettlements([]);

  store.addAuditLog({
    user_id: currentUser?.id,
    user_name: currentUser?.full_name,
    action: `حذف كافة سجلات تسليم النقدية (${count} معاملة) في الإدارة المالية بواسطة المديرة`,
    entity_type: 'SettlementReset',
  });
}

export function deleteAllFinancialTransactions(): void {
  const currentUser = getCurrentUser();
  if (currentUser?.role !== 'manager') {
    throw new Error('عفواً، هذه الصلاحية خاصة بحساب المديرة فقط');
  }

  const settlementsCount = store.getSettlements().length;
  const paymentsCount = store.getPayments().length;
  store.saveSettlements([]);
  store.savePayments([]);

  store.addAuditLog({
    user_id: currentUser?.id,
    user_name: currentUser?.full_name,
    action: `حذف وتصفير كافة المعاملات المالية بالكامل (${settlementsCount} تسليمات، ${paymentsCount} مدفوعات) بواسطة المديرة`,
    entity_type: 'FinanceReset',
  });
}
