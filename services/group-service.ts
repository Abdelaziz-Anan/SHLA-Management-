import { Group, GroupSession, GroupStatus } from '@/types';
import { store } from '@/lib/store';
import { getCurrentUser } from './auth-service';

export function getGroups(filters?: {
  search?: string;
  status?: GroupStatus;
  trainer?: string;
  course?: string;
}): Group[] {
  let groups = store.getGroups();
  const groupStudents = store.getGroupStudents();

  // Pre-calculate active student count per group in single O(GS) pass
  const studentCountMap = new Map<string, number>();
  for (let i = 0; i < groupStudents.length; i++) {
    const gs = groupStudents[i];
    if (gs.status === 'active') {
      studentCountMap.set(gs.group_id, (studentCountMap.get(gs.group_id) || 0) + 1);
    }
  }

  groups = groups.map(g => ({
    ...g,
    student_count: studentCountMap.get(g.id) || 0,
  }));

  if (!filters) return groups;

  if (filters.status) {
    groups = groups.filter(g => g.status === filters.status);
  }

  if (filters.trainer) {
    groups = groups.filter(g => g.trainer_name.toLowerCase().includes(filters.trainer!.toLowerCase()));
  }

  if (filters.course) {
    groups = groups.filter(g => g.course_name.toLowerCase().includes(filters.course!.toLowerCase()));
  }

  if (filters.search) {
    const term = filters.search.trim().toLowerCase();
    groups = groups.filter(
      g =>
        g.group_number.toLowerCase().includes(term) ||
        g.course_name.toLowerCase().includes(term) ||
        g.trainer_name.toLowerCase().includes(term) ||
        (g.notes && g.notes.toLowerCase().includes(term)) ||
        (g.days && g.days.some(d => d.toLowerCase().includes(term)))
    );
  }

  return groups;
}

export function getGroupById(id: string): Group | null {
  const group = store.getGroups().find(g => g.id === id);
  if (!group) return null;
  const count = store.getGroupStudents().filter(gs => gs.group_id === id && gs.status === 'active').length;
  return { ...group, student_count: count };
}

export function getGroupSessions(groupId: string): GroupSession[] {
  const sessions = store.getSessions();
  return sessions
    .filter(s => s.group_id === groupId)
    .sort((a, b) => a.session_number - b.session_number);
}

export function createGroup(groupData: Omit<Group, 'id' | 'created_at' | 'updated_at' | 'center_id'>): Group {
  const currentUser = getCurrentUser();
  const groups = store.getGroups();
  const center = store.getCenter();

  const newGroup: Group = {
    ...groupData,
    id: `grp-${Date.now()}`,
    center_id: center.id,
    created_by: currentUser?.id,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    student_count: 0,
  };

  store.saveGroups([newGroup, ...groups]);

  // Generate sessions automatically
  generateSessionsForGroup(newGroup);

  store.addAuditLog({
    user_id: currentUser?.id,
    user_name: currentUser?.full_name,
    action: `إنشاء مجموعة جديدة رقم #${newGroup.group_number} (${newGroup.course_name})`,
    entity_type: 'Group',
    entity_id: newGroup.id,
    new_data: newGroup,
  });

  return newGroup;
}

export function updateGroup(id: string, updates: Partial<Group>): Group {
  const currentUser = getCurrentUser();
  const groups = store.getGroups();
  const index = groups.findIndex(g => g.id === id);

  if (index === -1) throw new Error('المجموعة غير موجودة');

  const oldGroup = groups[index];
  const updatedGroup = {
    ...oldGroup,
    ...updates,
    updated_at: new Date().toISOString(),
  };

  groups[index] = updatedGroup;
  store.saveGroups(groups);

  // If course_price or material_price changed, update students whose price matched the old group price
  const coursePriceChanged = updates.course_price !== undefined && Number(updates.course_price) !== oldGroup.course_price;
  const materialPriceChanged = updates.material_price !== undefined && Number(updates.material_price) !== (oldGroup.material_price || 0);
  if (coursePriceChanged || materialPriceChanged) {
    const allEnrollments = store.getGroupStudents();
    let hasChanges = false;
    const updatedEnrollments = allEnrollments.map(gs => {
      if (gs.group_id === id) {
        let nextCourse = gs.course_price;
        let nextMaterial = gs.material_price || 0;
        let changed = false;

        if (coursePriceChanged && (gs.course_price === oldGroup.course_price || !gs.course_price)) {
          nextCourse = Number(updates.course_price);
          changed = true;
        }
        if (materialPriceChanged && ((gs.material_price || 0) === (oldGroup.material_price || 0) || !gs.material_price)) {
          nextMaterial = Number(updates.material_price);
          changed = true;
        }

        if (changed) {
          hasChanges = true;
          const totalDue = nextCourse + nextMaterial;
          const paid = gs.total_paid || 0;
          const rem = Math.max(0, totalDue - paid);
          return {
            ...gs,
            course_price: nextCourse,
            material_price: nextMaterial,
            total_paid: paid,
            remaining_balance: rem,
          };
        }
      }
      return gs;
    });
    if (hasChanges) {
      store.saveGroupStudents(updatedEnrollments);
    }
  }

  store.addAuditLog({
    user_id: currentUser?.id,
    user_name: currentUser?.full_name,
    action: `تعديل بيانات المجموعة رقم #${updatedGroup.group_number}`,
    entity_type: 'Group',
    entity_id: id,
    old_data: oldGroup,
    new_data: updatedGroup,
  });

  return updatedGroup;
}

export function updateSessionDate(sessionId: string, newDate: string, notes?: string): GroupSession {
  const currentUser = getCurrentUser();
  const sessions = store.getSessions();
  const index = sessions.findIndex(s => s.id === sessionId);

  if (index === -1) throw new Error('المحاضرة غير موجودة');

  const oldSession = sessions[index];
  const updatedSession = {
    ...oldSession,
    session_date: newDate,
    notes: notes !== undefined ? notes : oldSession.notes,
  };

  sessions[index] = updatedSession;
  store.saveSessions(sessions);

  store.addAuditLog({
    user_id: currentUser?.id,
    user_name: currentUser?.full_name,
    action: `تعديل تاريخ المحاضرة رقم ${updatedSession.session_number} إلى ${newDate}`,
    entity_type: 'Session',
    entity_id: sessionId,
    old_data: oldSession,
    new_data: updatedSession,
  });

  return updatedSession;
}

export function toggleSessionStatus(sessionId: string): GroupSession {
  const currentUser = getCurrentUser();
  const sessions = store.getSessions();
  const index = sessions.findIndex(s => s.id === sessionId);

  if (index === -1) throw new Error('المحاضرة غير موجودة');

  const session = sessions[index];
  session.status = session.status === 'completed' ? 'scheduled' : 'completed';
  sessions[index] = session;

  store.saveSessions(sessions);

  store.addAuditLog({
    user_id: currentUser?.id,
    user_name: currentUser?.full_name,
    action: `تغيير حالة حضور المحاضرة رقم ${session.session_number} إلى (${session.status === 'completed' ? 'تم الحضور' : 'لم تتم بعد'})`,
    entity_type: 'SessionAttendance',
    entity_id: sessionId,
  });

  return session;
}

export function addSessionToGroup(groupId: string, customDate?: string): GroupSession {
  const currentUser = getCurrentUser();
  const groupSessions = getGroupSessions(groupId);
  const nextNumber = groupSessions.length + 1;

  let nextDate = customDate;
  if (!nextDate) {
    if (groupSessions.length > 0) {
      const last = new Date(groupSessions[groupSessions.length - 1].session_date);
      last.setDate(last.getDate() + 3);
      nextDate = last.toISOString().split('T')[0];
    } else {
      nextDate = new Date().toISOString().split('T')[0];
    }
  }

  const newSession: GroupSession = {
    id: `ses-${groupId}-${Date.now()}`,
    group_id: groupId,
    session_number: nextNumber,
    session_date: nextDate,
    status: 'scheduled',
  };

  const allSessions = store.getSessions();
  store.saveSessions([...allSessions, newSession]);

  // Update group total_sessions
  const group = getGroupById(groupId);
  if (group) {
    updateGroup(groupId, { total_sessions: nextNumber });
  }

  store.addAuditLog({
    user_id: currentUser?.id,
    user_name: currentUser?.full_name,
    action: `إضافة محاضرة جديدة رقم ${nextNumber} للمجموعة`,
    entity_type: 'SessionAdd',
    entity_id: newSession.id,
  });

  return newSession;
}

export function deleteSessionFromGroup(sessionId: string): void {
  const currentUser = getCurrentUser();
  const sessions = store.getSessions();
  const session = sessions.find(s => s.id === sessionId);

  if (!session) throw new Error('المحاضرة غير موجودة');

  const filtered = sessions.filter(s => s.id !== sessionId);
  store.saveSessions(filtered);

  store.addAuditLog({
    user_id: currentUser?.id,
    user_name: currentUser?.full_name,
    action: `حذف المحاضرة رقم ${session.session_number} من المجموعة`,
    entity_type: 'SessionDelete',
    entity_id: sessionId,
  });
}

export function generateSessionsForGroup(group: Group): GroupSession[] {
  const sessions: GroupSession[] = [];
  const total = group.total_sessions || 8;
  const startDate = new Date(group.start_date);

  for (let i = 1; i <= total; i++) {
    const sessionDate = new Date(startDate);
    sessionDate.setDate(startDate.getDate() + Math.round((i - 1) * 3.5)); // Clean day spacing
    const dateStr = sessionDate.toISOString().split('T')[0];

    sessions.push({
      id: `ses-${group.id}-${i}`,
      group_id: group.id,
      session_number: i,
      session_date: dateStr,
      status: 'scheduled',
    });
  }

  const existingSessions = store.getSessions().filter(s => s.group_id !== group.id);
  store.saveSessions([...existingSessions, ...sessions]);

  return sessions;
}

export function deleteGroup(groupId: string): void {
  const currentUser = getCurrentUser();
  if (currentUser?.role !== 'manager') {
    throw new Error('عفواً، هذه الصلاحية خاصة بحساب المديرة فقط');
  }

  const groups = store.getGroups();
  const targetGroup = groups.find(g => g.id === groupId);
  if (!targetGroup) throw new Error('المجموعة غير موجودة');

  store.saveGroups(groups.filter(g => g.id !== groupId));

  // Clean sessions
  const sessions = store.getSessions();
  store.saveSessions(sessions.filter(s => s.group_id !== groupId));

  // Clean enrollments
  const groupStudents = store.getGroupStudents();
  const remainingEnrollments = groupStudents.filter(gs => gs.group_id !== groupId);
  const deletedEnrollmentIds = new Set(groupStudents.filter(gs => gs.group_id === groupId).map(gs => gs.id));
  store.saveGroupStudents(remainingEnrollments);

  // Clean orphaned students who have no remaining active enrollments in any group
  const activeStudentIds = new Set(remainingEnrollments.map(gs => gs.student_id));
  const students = store.getStudents();
  store.saveStudents(students.filter(s => activeStudentIds.has(s.id)));

  // Clean payments for deleted group enrollments
  const payments = store.getPayments();
  store.savePayments(payments.filter(p => !deletedEnrollmentIds.has(p.group_student_id)));

  store.addAuditLog({
    user_id: currentUser?.id,
    user_name: currentUser?.full_name,
    action: `حذف المجموعة رقم #${targetGroup.group_number} (${targetGroup.course_name}) بواسطة المديرة`,
    entity_type: 'GroupDelete',
    entity_id: groupId,
    old_data: targetGroup,
  });
}

export function resetAllGroups(): void {
  const currentUser = getCurrentUser();
  if (currentUser?.role !== 'manager') {
    throw new Error('عفواً، هذه الصلاحية خاصة بحساب المديرة فقط');
  }

  const count = store.getGroups().length;
  store.saveGroups([]);
  store.saveSessions([]);
  store.saveGroupStudents([]);
  store.saveStudents([]);
  store.savePayments([]);

  store.addAuditLog({
    user_id: currentUser?.id,
    user_name: currentUser?.full_name,
    action: `حذف كافة المجموعات والبدء من جديد (تم مسح ${count} مجموعة بواسطة المديرة)`,
    entity_type: 'GroupReset',
  });
}
