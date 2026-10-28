import { getGroupStudentsWithDetails } from './student-service';
import { store } from '@/lib/store';
import { getFinanceSummary, extractYearMonth } from './finance-service';

export function getOutstandingDebtorsReport() {
  const allStudents = getGroupStudentsWithDetails();
  return allStudents
    .filter(gs => (gs.remaining_balance || 0) > 0)
    .sort((a, b) => (b.remaining_balance || 0) - (a.remaining_balance || 0));
}

export function getGroupRevenueReport(filterPeriod?: string) {
  const groups = store.getGroups();
  const allGroupStudents = getGroupStudentsWithDetails();
  const validPayments = store.getPayments().filter(p => p.status === 'valid');

  // Filter payments by period if provided (e.g. "2025-10" or "2026")
  let periodPayments = validPayments;
  if (filterPeriod && filterPeriod !== 'all') {
    periodPayments = validPayments.filter(p => {
      const { yearMonth, year } = extractYearMonth(p.payment_date);
      return yearMonth.startsWith(filterPeriod) || year === filterPeriod;
    });
  }

  // Map payments by group_student_id
  const periodPaidByGS = new Map<string, number>();
  for (let i = 0; i < periodPayments.length; i++) {
    const p = periodPayments[i];
    periodPaidByGS.set(p.group_student_id, (periodPaidByGS.get(p.group_student_id) || 0) + p.amount);
  }

  const studentsByGroup = new Map<string, typeof allGroupStudents>();
  for (let i = 0; i < allGroupStudents.length; i++) {
    const gs = allGroupStudents[i];
    const list = studentsByGroup.get(gs.group_id);
    if (list) {
      list.push(gs);
    } else {
      studentsByGroup.set(gs.group_id, [gs]);
    }
  }

  return groups.map(g => {
    const studentsInGroup = studentsByGroup.get(g.id) || [];
    let periodCollected = 0;
    let totalOutstanding = 0;

    for (let i = 0; i < studentsInGroup.length; i++) {
      const gs = studentsInGroup[i];
      periodCollected += (periodPaidByGS.get(gs.id) || 0);
      totalOutstanding += (gs.remaining_balance || 0);
    }

    const expectedTotal = studentsInGroup.length * g.course_price;

    return {
      group: g,
      student_count: studentsInGroup.length,
      expected_total: expectedTotal,
      total_collected: periodCollected,
      total_outstanding: totalOutstanding,
    };
  });
}

export function exportToCSV(filename: string, rows: object[]) {
  if (!rows || !rows.length) return;
  const separator = ',';
  const keys = Object.keys(rows[0]);
  const csvContent =
    keys.join(separator) +
    '\n' +
    rows
      .map(row => {
        return keys
          .map(k => {
            let cell = (row as any)[k] === null || (row as any)[k] === undefined ? '' : (row as any)[k];
            cell = cell instanceof Date ? cell.toLocaleString() : cell.toString();
            cell = cell.replace(/"/g, '""');
            if (cell.search(/("|,|\n)/g) >= 0) {
              cell = `"${cell}"`;
            }
            return cell;
          })
          .join(separator);
      })
      .join('\n');

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  if (link.download !== undefined) {
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `${filename}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}
