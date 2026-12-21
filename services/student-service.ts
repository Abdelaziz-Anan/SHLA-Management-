import { Student, GroupStudent, BookingMethod, StudentTransfer, Payment, PaymentMethod, PaymentType } from '@/types';
import { store } from '@/lib/store';
import { getPaymentStatus } from '@/lib/utils';
import { getCurrentUser } from './auth-service';

export function checkPhoneDuplicate(phone: string): Student | null {
  const cleanPhone = phone.trim();
  if (!cleanPhone) return null;
  const students = store.getStudents();
  return students.find(s => s.phone.trim() === cleanPhone) || null;
}

export function getGroupStudentsWithDetails(
  groupId?: string,
  search?: string,
  statusFilter?: 'all' | 'active' | 'completed' | 'transferred'
): GroupStudent[] {
  let groupStudents = store.getGroupStudents();
  const students = store.getStudents();
  const groups = store.getGroups();
  const payments = store.getPayments().filter(p => p.status === 'valid');
  const accounts = store.getAccounts();

  if (groupId) {
    if (statusFilter && statusFilter !== 'all') {
      groupStudents = groupStudents.filter(gs => gs.group_id === groupId && gs.status === statusFilter);
    } else {
      // Return all active and completed students (and transferred if present)
      groupStudents = groupStudents.filter(gs => gs.group_id === groupId && gs.status !== 'cancelled');
    }
  } else {
    if (statusFilter && statusFilter !== 'all') {
      groupStudents = groupStudents.filter(gs => gs.status === statusFilter);
    } else {
      // By default show all non-cancelled students
      groupStudents = groupStudents.filter(gs => gs.status !== 'cancelled');
    }
  }

  // Pre-index collections into O(1) Map lookups
  const studentMap = new Map(students.map(s => [s.id, s]));
  const groupMap = new Map(groups.map(g => [g.id, g]));
  const accountMap = new Map(accounts.map(a => [a.id, a]));

  // Pre-group valid payments by group_student_id in a single O(P) pass
  const paymentsByGS = new Map<string, Payment[]>();
  for (let i = 0; i < payments.length; i++) {
    const p = payments[i];
    const pWithAcc = {
      ...p,
      receiving_account: p.receiving_account_id ? accountMap.get(p.receiving_account_id) : undefined,
    };
    const list = paymentsByGS.get(p.group_student_id);
    if (list) {
      list.push(pWithAcc);
    } else {
      paymentsByGS.set(p.group_student_id, [pWithAcc]);
    }
  }

  // Populate details & dynamic calculations in O(GS) single pass
  const detailed = groupStudents.map(gs => {
    const student = studentMap.get(gs.student_id);
    const group = groupMap.get(gs.group_id);
    const studentPayments = paymentsByGS.get(gs.id) || [];

    let total_paid = 0;
    let course_paid = 0;
    let material_paid = 0;
    for (let i = 0; i < studentPayments.length; i++) {
      const p = studentPayments[i];
      total_paid += p.amount;
      if (p.payment_type === 'material') {
        material_paid += p.amount;
      } else {
        course_paid += p.amount;
      }
    }

    const material_price = gs.material_price ?? group?.material_price ?? 0;
    const course_remaining = Math.max(0, gs.course_price - course_paid);
    const material_remaining = Math.max(0, material_price - material_paid);
    const remaining_balance = course_remaining;
    const payment_status = getPaymentStatus(gs.course_price, course_paid);

    // Resolve receiving account display
    const firstPay = studentPayments[0];
    let receiving_account_number = '-';
    if (gs.custom_receiving_account && gs.custom_receiving_account.trim() !== '') {
      receiving_account_number = gs.custom_receiving_account.trim();
    } else if (firstPay?.custom_receiving_account && firstPay.custom_receiving_account.trim() !== '') {
      receiving_account_number = firstPay.custom_receiving_account.trim();
    } else if (firstPay?.receiving_account) {
      receiving_account_number = `${firstPay.receiving_account.account_number || firstPay.receiving_account.account_name}`;
    }

    return {
      ...gs,
      material_price,
      student,
      group,
      payments: studentPayments,
      total_paid,
      remaining_balance,
      course_paid,
      course_remaining,
      material_paid,
      material_remaining,
      receiving_account_number,
      payment_status,
    };
  });

  if (search) {
    const term = search.trim().toLowerCase();
    return detailed.filter(
      gs =>
        (gs.student && gs.student.full_name.toLowerCase().includes(term)) ||
        (gs.student && gs.student.phone.includes(term)) ||
        (gs.group && gs.group.group_number.includes(term)) ||
        (gs.group && gs.group.course_name.toLowerCase().includes(term))
    );
  }

  return detailed;
}

export function getGroupStudentById(id: string): GroupStudent | null {
  const allGS = store.getGroupStudents();
  const gs = allGS.find(g => g.id === id);
  if (!gs) return null;

  const student = store.getStudents().find(s => s.id === gs.student_id);
  const group = store.getGroups().find(g => g.id === gs.group_id);
  const accounts = store.getAccounts();
  const accountMap = new Map(accounts.map(a => [a.id, a]));
  const studentPayments = store.getPayments()
    .filter(p => p.group_student_id === gs.id)
    .map(p => ({
      ...p,
      receiving_account: p.receiving_account_id ? accountMap.get(p.receiving_account_id) : undefined,
    }));

  const validStudentPayments = studentPayments.filter(p => p.status === 'valid');
  const course_paid = validStudentPayments
    .filter(p => p.payment_type !== 'material')
    .reduce((sum, p) => sum + p.amount, 0);
  const material_paid = validStudentPayments
    .filter(p => p.payment_type === 'material')
    .reduce((sum, p) => sum + p.amount, 0);
  const total_paid = course_paid + material_paid;
  const material_price = gs.material_price ?? group?.material_price ?? 0;
  const course_remaining = Math.max(0, gs.course_price - course_paid);
  const material_remaining = Math.max(0, material_price - material_paid);
  const remaining_balance = course_remaining;
  const payment_status = getPaymentStatus(gs.course_price, course_paid);

  const firstPay = studentPayments[0];
  let receiving_account_number = '-';
  if (gs.custom_receiving_account && gs.custom_receiving_account.trim() !== '') {
    receiving_account_number = gs.custom_receiving_account.trim();
  } else if (firstPay?.custom_receiving_account && firstPay.custom_receiving_account.trim() !== '') {
    receiving_account_number = firstPay.custom_receiving_account.trim();
  } else if (firstPay?.receiving_account) {
    receiving_account_number = `${firstPay.receiving_account.account_number || firstPay.receiving_account.account_name}`;
  }

  return {
    ...gs,
    material_price,
    student,
    group,
    payments: studentPayments,
    total_paid,
    remaining_balance,
    course_paid,
    course_remaining,
    material_paid,
    material_remaining,
    receiving_account_number,
    payment_status,
  };
}

export function addStudentToGroup(data: {
  full_name: string;
  phone: string;
  group_id: string;
  booking_date?: string;
  booking_method: BookingMethod;
  initial_payment?: {
    amount: number;
    payment_method: any;
    payment_type?: PaymentType;
    receiving_account_id: string;
    receipt_url?: string;
    notes?: string;
  };
  notes?: string;
}): GroupStudent {
  const currentUser = getCurrentUser();
  const center = store.getCenter();
  const groups = store.getGroups();
  const targetGroup = groups.find(g => g.id === data.group_id);

  if (!targetGroup) throw new Error('المجموعة غير موجودة');

  // 1. Find or create student
  let students = store.getStudents();
  let student = students.find(s => s.phone.trim() === data.phone.trim());

  if (!student) {
    student = {
      id: `std-${Date.now()}`,
      center_id: center.id,
      full_name: data.full_name.trim(),
      phone: data.phone.trim(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    students = [student, ...students];
    store.saveStudents(students);
  }

  // 2. Check existing active enrollment in same group
  const groupStudents = store.getGroupStudents();
  const existingEnrollment = groupStudents.find(
    gs => gs.group_id === data.group_id && gs.student_id === student!.id && gs.status === 'active'
  );

  if (existingEnrollment) {
    throw new Error('الطالب مسجل بالفعل كطالب نشط في هذه المجموعة');
  }

  // 3. Create GroupStudent record
  const newGroupStudent: GroupStudent = {
    id: `gs-${Date.now()}`,
    group_id: data.group_id,
    student_id: student.id,
    booking_date: data.booking_date || new Date().toISOString().split('T')[0],
    booking_method: data.booking_method,
    course_price: targetGroup.course_price,
    material_price: targetGroup.material_price || 0,
    status: 'active',
    notes: data.notes,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  store.saveGroupStudents([newGroupStudent, ...groupStudents]);

  // 4. Record initial payment if provided
  if (data.initial_payment && data.initial_payment.amount > 0) {
    const payments = store.getPayments();
    const newPayment: Payment = {
      id: `pay-${Date.now()}`,
      group_student_id: newGroupStudent.id,
      amount: data.initial_payment.amount,
      payment_date: data.booking_date || new Date().toISOString().split('T')[0],
      payment_method: data.initial_payment.payment_method,
      payment_type: data.initial_payment.payment_type || 'course',
      receiving_account_id: data.initial_payment.receiving_account_id,
      receipt_url: data.initial_payment.receipt_url,
      created_by: currentUser?.id,
      status: 'valid',
      notes: data.initial_payment.notes,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    store.savePayments([newPayment, ...payments]);
  }

  store.addAuditLog({
    user_id: currentUser?.id,
    user_name: currentUser?.full_name,
    action: `إضافة الطالب "${student.full_name}" إلى المجموعة رقم #${targetGroup.group_number}`,
    entity_type: 'Student',
    entity_id: student.id,
    new_data: newGroupStudent,
  });

  return newGroupStudent;
}

export function updateStudentEnrollmentDetails(
  groupStudentId: string,
  updates: {
    full_name?: string;
    phone?: string;
    booking_date?: string;
    booking_method?: BookingMethod;
    receiving_account_id?: string;
    custom_receiving_account?: string;
    paid_amount?: number;
    material_paid_amount?: number;
    course_price?: number;
    material_price?: number;
  }
): void {
  const currentUser = getCurrentUser();
  const groupStudents = store.getGroupStudents();
  const index = groupStudents.findIndex(gs => gs.id === groupStudentId);

  if (index === -1) throw new Error('تسجيل الطالب غير موجود');

  const gs = groupStudents[index];

  // 1. Update Student record
  if (updates.full_name || updates.phone) {
    const students = store.getStudents();
    const stdIndex = students.findIndex(s => s.id === gs.student_id);
    if (stdIndex !== -1) {
      const student = students[stdIndex];
      if (updates.full_name) student.full_name = updates.full_name.trim();
      if (updates.phone) student.phone = updates.phone.trim();
      student.updated_at = new Date().toISOString();
      students[stdIndex] = student;
      store.saveStudents(students);
    }
  }

  // 2. Update GroupStudent record
  if (updates.booking_date) gs.booking_date = updates.booking_date;
  if (updates.booking_method) gs.booking_method = updates.booking_method;
  if (updates.custom_receiving_account !== undefined) {
    gs.custom_receiving_account = updates.custom_receiving_account.trim();
  }
  if (updates.course_price !== undefined && updates.course_price >= 0) {
    gs.course_price = updates.course_price;
  }
  if (updates.material_price !== undefined && updates.material_price >= 0) {
    gs.material_price = updates.material_price;
  }
  gs.updated_at = new Date().toISOString();

  groupStudents[index] = gs;
  store.saveGroupStudents(groupStudents);

  // 3. Update Payments & Paid Amount (separated by course vs material)
  const payments = store.getPayments();
  const coursePayments = payments.filter(p => p.group_student_id === groupStudentId && p.status === 'valid' && p.payment_type !== 'material');
  const materialPayments = payments.filter(p => p.group_student_id === groupStudentId && p.status === 'valid' && p.payment_type === 'material');

  if (updates.paid_amount !== undefined && updates.paid_amount >= 0) {
    if (coursePayments.length > 0) {
      const primary = coursePayments[0];
      primary.amount = updates.paid_amount;
      primary.payment_type = 'course';
      if (updates.booking_date) primary.payment_date = updates.booking_date;
      if (updates.receiving_account_id) primary.receiving_account_id = updates.receiving_account_id;
      if (updates.custom_receiving_account !== undefined) primary.custom_receiving_account = updates.custom_receiving_account.trim();
      primary.updated_at = new Date().toISOString();
    } else if (updates.paid_amount > 0) {
      const newPay: Payment = {
        id: `pay-${Date.now()}`,
        group_student_id: groupStudentId,
        amount: updates.paid_amount,
        payment_date: updates.booking_date || new Date().toISOString().split('T')[0],
        payment_method: updates.booking_method === 'V.cash' ? 'Vodafone Cash' : 'Cash',
        payment_type: 'course',
        receiving_account_id: updates.receiving_account_id || 'acc-center-cash',
        custom_receiving_account: updates.custom_receiving_account?.trim(),
        created_by: currentUser?.id,
        status: 'valid',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      payments.unshift(newPay);
    }
  } else {
    coursePayments.forEach(p => {
      if (updates.receiving_account_id) p.receiving_account_id = updates.receiving_account_id;
      if (updates.custom_receiving_account !== undefined) p.custom_receiving_account = updates.custom_receiving_account.trim();
      p.updated_at = new Date().toISOString();
    });
  }

  if (updates.material_paid_amount !== undefined && updates.material_paid_amount >= 0) {
    if (materialPayments.length > 0) {
      const primaryMat = materialPayments[0];
      primaryMat.amount = updates.material_paid_amount;
      primaryMat.payment_type = 'material';
      if (updates.receiving_account_id) primaryMat.receiving_account_id = updates.receiving_account_id;
      if (updates.custom_receiving_account !== undefined) primaryMat.custom_receiving_account = updates.custom_receiving_account.trim();
      primaryMat.updated_at = new Date().toISOString();
    } else if (updates.material_paid_amount > 0) {
      const newMatPay: Payment = {
        id: `pay-${Date.now()}-mat`,
        group_student_id: groupStudentId,
        amount: updates.material_paid_amount,
        payment_date: updates.booking_date || new Date().toISOString().split('T')[0],
        payment_method: updates.booking_method === 'V.cash' ? 'Vodafone Cash' : 'Cash',
        payment_type: 'material',
        receiving_account_id: updates.receiving_account_id || 'acc-center-cash',
        custom_receiving_account: updates.custom_receiving_account?.trim(),
        created_by: currentUser?.id,
        status: 'valid',
        notes: 'ماتريال',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      payments.unshift(newMatPay);
    }
  }

  store.savePayments(payments);

  store.addAuditLog({
    user_id: currentUser?.id,
    user_name: currentUser?.full_name,
    action: `تعديل بيانات سطر الطالب والمبالغ والتحويلات المكتملة`,
    entity_type: 'StudentEnrollmentEdit',
    entity_id: groupStudentId,
  });
}

/**
 * Standard Group Transfer (Same level / shift schedule):
 * - Old enrollment marked as 'transferred'
 * - Payments migrate to the new group so student balance is preserved
 */
export function transferStudentGroup(
  groupStudentId: string,
  newGroupId: string,
  reason: string,
  migratePayments: boolean = true
): GroupStudent {
  const currentUser = getCurrentUser();
  const groupStudents = store.getGroupStudents();
  const index = groupStudents.findIndex(gs => gs.id === groupStudentId);

  if (index === -1) throw new Error('تسجيل الطالب غير موجود');

  const oldEnrollment = groupStudents[index];
  const oldGroupId = oldEnrollment.group_id;

  if (!newGroupId || oldGroupId === newGroupId) {
    throw new Error('يرجى اختيار مجموعة مختلفة عن مجموعة الطالب الحالية');
  }

  const groups = store.getGroups();
  const newGroup = groups.find(g => g.id === newGroupId);
  if (!newGroup) throw new Error('المجموعة المحول إليها غير موجودة');

  const oldGroup = groups.find(g => g.id === oldGroupId);

  // Check if student already has an active enrollment in newGroupId
  const alreadyInNewGroup = groupStudents.find(
    gs => gs.student_id === oldEnrollment.student_id && gs.group_id === newGroupId && gs.status === 'active'
  );
  if (alreadyInNewGroup) {
    throw new Error(`الطالب مسجل بالفعل كطالب نشط في مجموعة #${newGroup.group_number}`);
  }

  const newEnrollmentId = `gs-${Date.now()}`;

  // Migrate existing payments if requested
  const allPayments = store.getPayments();
  let totalMigratedPaid = 0;
  let hasPaymentsToMigrate = false;

  if (migratePayments) {
    const updatedPayments = allPayments.map(p => {
      if (p.group_student_id === groupStudentId) {
        hasPaymentsToMigrate = true;
        if (p.status === 'valid') {
          totalMigratedPaid += p.amount;
        }
        return {
          ...p,
          group_student_id: newEnrollmentId,
          notes: (p.notes ? p.notes + ' ' : '') + `[منقول من مجموعة #${oldGroup?.group_number || oldGroupId}]`,
        };
      }
      return p;
    });

    if (hasPaymentsToMigrate) {
      store.savePayments(updatedPayments);
    }
  }

  // Calculate new remaining balance
  const remaining = Math.max(0, newGroup.course_price - totalMigratedPaid);

  // Mark old enrollment transferred
  oldEnrollment.status = 'transferred';
  oldEnrollment.notes = (oldEnrollment.notes ? oldEnrollment.notes + ' | ' : '') + `تم النقل إلى مجموعة #${newGroup.group_number}`;
  oldEnrollment.updated_at = new Date().toISOString();

  // Create new active enrollment — preserve old booking_date when migrating payments so past month dates never jump forward
  const newEnrollment: GroupStudent = {
    ...oldEnrollment,
    id: newEnrollmentId,
    group_id: newGroupId,
    booking_date: migratePayments ? oldEnrollment.booking_date : '',
    course_price: newGroup.course_price,
    total_paid: totalMigratedPaid,
    remaining_balance: remaining,
    status: 'active',
    notes: `تم النقل من مجموعة #${oldGroup?.group_number || oldGroupId}: ${reason}`,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  groupStudents[index] = oldEnrollment;
  store.saveGroupStudents([newEnrollment, ...groupStudents]);

  // Log in student_transfers table
  const students = store.getStudents();
  const student = students.find(s => s.id === oldEnrollment.student_id);

  store.addAuditLog({
    user_id: currentUser?.id,
    user_name: currentUser?.full_name,
    action: `نقل الطالب (${student?.full_name || 'طالب'}) إلى المجموعة رقم #${newGroup.group_number} (السبب: ${reason})`,
    entity_type: 'StudentTransfer',
    entity_id: oldEnrollment.student_id,
  });

  return newEnrollment;
}

/**
 * Level Promotion / Graduation to Next Level:
 * - Old enrollment status becomes 'completed' (Passed / Graduated)
 * - CRITICAL: Old enrollment and ALL its payments STAY IN THE OLD GROUP and PAST MONTH!
 *   This preserves historical financial figures for the past month.
 * - Creates a new active enrollment in the target group (Level 2) with Level 2 course price.
 * - Optionally accepts an initial payment for the new level.
 */
export function promoteStudentToNextLevel(data: {
  groupStudentId: string;
  newGroupId: string;
  reason?: string;
  initialPayment?: {
    amount: number;
    payment_date?: string;
    payment_method: PaymentMethod;
    receiving_account_id: string;
    custom_receiving_account?: string;
    notes?: string;
  };
}): GroupStudent {
  const currentUser = getCurrentUser();
  const groupStudents = store.getGroupStudents();
  const index = groupStudents.findIndex(gs => gs.id === data.groupStudentId);
  if (index === -1) throw new Error('تسجيل الطالب غير موجود');

  const oldEnrollment = groupStudents[index];
  const oldGroupId = oldEnrollment.group_id;
  const groups = store.getGroups();
  const oldGroup = groups.find(g => g.id === oldGroupId);
  const newGroup = groups.find(g => g.id === data.newGroupId);

  if (!newGroup) throw new Error('المجموعة المحول إليها غير موجودة');
  if (oldGroupId === data.newGroupId) {
    throw new Error('يرجى اختيار مجموعة مختلفة عن المجموعة الحالية');
  }

  // Check if student already has active enrollment in newGroupId
  const alreadyInNewGroup = groupStudents.find(
    gs => gs.student_id === oldEnrollment.student_id && gs.group_id === data.newGroupId && gs.status === 'active'
  );
  if (alreadyInNewGroup) {
    throw new Error(`الطالب مسجل بالفعل كطالب نشط في مجموعة #${newGroup.group_number}`);
  }

  // 1. Mark old enrollment as 'completed' (Graduated / Level Passed)
  // CRITICAL: Payments are NOT moved. They belong to Level 1 in the past month.
  const graduationReason = data.reason || `اجتياز ${oldGroup?.level || 'المستوى'} بنجاح والترقية إلى #${newGroup.group_number} (${newGroup.level})`;
  oldEnrollment.status = 'completed';
  oldEnrollment.notes = (oldEnrollment.notes ? oldEnrollment.notes + ' | ' : '') + `[أتم المستوى بنجاح - تم الانتقال إلى #${newGroup.group_number}]`;
  oldEnrollment.updated_at = new Date().toISOString();
  groupStudents[index] = oldEnrollment;

  // 2. Create new active enrollment in target group (Level 2)
  // Booking date stays empty until the student pays for the new group (or uses the payment date if paying now).
  // Old enrollment booking_date is NEVER modified.
  const newEnrollmentId = `gs-${Date.now()}`;
  const initialAmount = data.initialPayment && data.initialPayment.amount > 0 ? Number(data.initialPayment.amount) : 0;
  const newPaymentDate = data.initialPayment?.payment_date || new Date().toISOString().split('T')[0];
  const newEnrollment: GroupStudent = {
    id: newEnrollmentId,
    group_id: data.newGroupId,
    student_id: oldEnrollment.student_id,
    booking_date: initialAmount > 0 ? newPaymentDate : '',
    booking_method: oldEnrollment.booking_method,
    course_price: newGroup.course_price,
    material_price: newGroup.material_price || 0,
    total_paid: initialAmount,
    remaining_balance: Math.max(0, newGroup.course_price - initialAmount),
    status: 'active',
    notes: `ترقية بعد النجاح في ${oldGroup?.level || 'المستوى السابق'} (مجموعة #${oldGroup?.group_number}): ${graduationReason}`,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  // 3. Record initial payment for the new level if provided
  if (initialAmount > 0 && data.initialPayment) {
    const payments = store.getPayments();
    const newPayment: Payment = {
      id: `pay-${Date.now()}`,
      group_student_id: newEnrollmentId,
      amount: initialAmount,
      payment_date: newPaymentDate,
      payment_method: data.initialPayment.payment_method,
      payment_type: 'course',
      receiving_account_id: data.initialPayment.receiving_account_id,
      custom_receiving_account: data.initialPayment.custom_receiving_account,
      created_by: currentUser?.id,
      status: 'valid',
      notes: data.initialPayment.notes || `دفعة أولى لاشتراك ${newGroup.level} (مجموعة #${newGroup.group_number})`,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    store.savePayments([newPayment, ...payments]);
  }

  store.saveGroupStudents([newEnrollment, ...groupStudents]);

  // 4. Log audit event
  const students = store.getStudents();
  const student = students.find(s => s.id === oldEnrollment.student_id);

  store.addAuditLog({
    user_id: currentUser?.id,
    user_name: currentUser?.full_name,
    action: `نجاح واجتياز الطالب "${student?.full_name || 'طالب'}" وترقيته من #${oldGroup?.group_number} (${oldGroup?.level || ''}) إلى #${newGroup.group_number} (${newGroup.level})`,
    entity_type: 'StudentPromotion',
    entity_id: oldEnrollment.student_id,
    new_data: {
      from_group: oldGroup?.group_number,
      to_group: newGroup.group_number,
      reason: graduationReason,
    },
  });

  return newEnrollment;
}

export function deleteStudentEnrollment(groupStudentId: string): void {
  const currentUser = getCurrentUser();
  if (currentUser && currentUser.role !== 'manager') {
    throw new Error('عذراً، صلاحية حذف الطالب مقتصرة على مديرة الأكاديمية فقط');
  }

  const groupStudents = store.getGroupStudents();
  const target = groupStudents.find(gs => gs.id === groupStudentId);
  if (!target) throw new Error('تسجيل الطالب غير موجود');

  const students = store.getStudents();
  const student = students.find(s => s.id === target.student_id);

  // 1. Remove enrollment
  store.saveGroupStudents(groupStudents.filter(gs => gs.id !== groupStudentId));

  // 2. Remove associated payments
  const payments = store.getPayments();
  store.savePayments(payments.filter(p => p.group_student_id !== groupStudentId));

  // 3. Remove student record if no remaining enrollments
  const remainingEnrollments = groupStudents.filter(gs => gs.student_id === target.student_id && gs.id !== groupStudentId);
  if (remainingEnrollments.length === 0) {
    store.saveStudents(students.filter(s => s.id !== target.student_id));
  }

  store.addAuditLog({
    user_id: currentUser?.id,
    user_name: currentUser?.full_name,
    action: `حذف الطالب (${student?.full_name || 'طالب'}) نهائياً مع كافة دفعاته المالية`,
    entity_type: 'StudentDelete',
    entity_id: target.student_id,
    old_data: { target, student },
  });
}
