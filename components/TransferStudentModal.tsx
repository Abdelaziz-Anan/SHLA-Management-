'use client';

import React, { useState, useEffect } from 'react';
import { GroupStudent, Group, PaymentMethod } from '@/types';
import { getGroups } from '@/services/group-service';
import { transferStudentGroup, promoteStudentToNextLevel } from '@/services/student-service';
import { store } from '@/lib/store';
import { formatCurrency } from '@/lib/utils';
import {
  ArrowRightLeft,
  GraduationCap,
  X,
  CheckCircle2,
  AlertTriangle,
  Building,
  CreditCard,
  Sparkles,
  Info,
} from 'lucide-react';

interface TransferStudentModalProps {
  isOpen: boolean;
  onClose: () => void;
  enrollment: GroupStudent | null;
  onSuccess?: (newEnrollment: GroupStudent) => void;
}

export function TransferStudentModal({
  isOpen,
  onClose,
  enrollment,
  onSuccess,
}: TransferStudentModalProps) {
  const [transferMode, setTransferMode] = useState<'shift' | 'promotion'>('promotion');
  const [groups, setGroups] = useState<Group[]>([]);
  const [targetGroupId, setTargetGroupId] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [migratePayments, setMigratePayments] = useState<boolean>(true);

  // Promotion initial payment fields
  const [hasInitialPayment, setHasInitialPayment] = useState<boolean>(false);
  const [initialPaymentAmount, setInitialPaymentAmount] = useState<number>(0);
  const [initialPaymentDate, setInitialPaymentDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [initialPaymentMethod, setInitialPaymentMethod] = useState<PaymentMethod>('Vodafone Cash');
  const [receivingAccountId, setReceivingAccountId] = useState<string>('acc-center-wallet');
  const [customWallet, setCustomWallet] = useState<string>('');

  const [error, setError] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen || !enrollment) return;

    const allGroups = getGroups({ status: 'active' });
    setGroups(allGroups);

    const otherGroups = allGroups.filter(g => g.id !== enrollment.group_id);
    if (otherGroups.length > 0) {
      // If promotion, try to find a group with a higher level (e.g. Level 2)
      const nextLevelGroup = otherGroups.find(
        g => g.level.toLowerCase().includes('2') || !g.level.includes(enrollment.group?.level || 'xyz')
      );
      setTargetGroupId(nextLevelGroup ? nextLevelGroup.id : otherGroups[0].id);
    } else {
      setTargetGroupId('');
    }

    setReason(`اجتياز ${enrollment.group?.level || 'المستوى'} بنجاح والترقية للمستوى التالي`);
    setTransferMode('promotion');
    setMigratePayments(true);
    setHasInitialPayment(false);
    setInitialPaymentAmount(0);
    setError('');
  }, [isOpen, enrollment]);

  if (!isOpen || !enrollment) return null;

  const currentGroup = enrollment.group;
  const targetGroup = groups.find(g => g.id === targetGroupId);
  const otherGroups = groups.filter(g => g.id !== enrollment.group_id);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!targetGroupId) {
      setError('يرجى اختيار المجموعة الدراسية المستهدفة');
      return;
    }

    if (targetGroupId === enrollment.group_id) {
      setError('يرجى اختيار مجموعة مختلفة عن المجموعة الحالية للطالب');
      return;
    }

    if (!reason.trim()) {
      setError('يرجى توضيح سبب النقل أو الترقية');
      return;
    }

    setLoading(true);

    try {
      let resultEnrollment: GroupStudent;

      if (transferMode === 'shift') {
        // Standard Transfer (same level)
        resultEnrollment = transferStudentGroup(
          enrollment.id,
          targetGroupId,
          reason.trim(),
          migratePayments
        );
        alert(
          `تم نقل الطالب بنجاح إلى مجموعة #${targetGroup?.group_number} (${targetGroup?.course_name}) مع تحديث السجلات.`
        );
      } else {
        // Promotion to Next Level
        let initialPayData: any = undefined;
        if (hasInitialPayment && initialPaymentAmount > 0) {
          let finalAccId = receivingAccountId;
          let finalCustom = '';

          if (receivingAccountId === 'custom') {
            finalAccId = 'acc-mgr-wallet';
            finalCustom = customWallet.trim();
          } else if (receivingAccountId === 'acc-center-cash') {
            finalCustom = 'Center Desk';
          }

          initialPayData = {
            amount: Number(initialPaymentAmount),
            payment_date: initialPaymentDate || new Date().toISOString().split('T')[0],
            payment_method: initialPaymentMethod,
            receiving_account_id: finalAccId,
            custom_receiving_account: finalCustom,
            notes: `دفعة أولى لاشتراك ${targetGroup?.level || 'المستوى التالي'} (مجموعة #${targetGroup?.group_number})`,
          };
        }

        resultEnrollment = promoteStudentToNextLevel({
          groupStudentId: enrollment.id,
          newGroupId: targetGroupId,
          reason: reason.trim(),
          initialPayment: initialPayData,
        });

        alert(
          `🎉 مبروك! تم تسجيل نجاح الطالب وترقيته إلى مجموعة #${targetGroup?.group_number} (${targetGroup?.level}).\n\nتم الاحتفاظ ببيانات الطالب ومدفوعاته كاملة في المجموعة القديمة #${currentGroup?.group_number} كطالب ناجح لتوثيق الشهر القديم.`
        );
      }

      onClose();
      if (onSuccess) {
        onSuccess(resultEnrollment);
      }
    } catch (err: any) {
      setError(err.message || 'حدث خطأ أثناء إجراء عملية النقل');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-100 my-auto sm:my-8 animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className={`p-2 rounded-xl ${transferMode === 'promotion' ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}>
              {transferMode === 'promotion' ? <GraduationCap className="w-5 h-5" /> : <ArrowRightLeft className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="font-black text-base text-slate-900">
                {transferMode === 'promotion' ? 'ترقية ونجاح الطالب للمستوى التالي' : 'نقل الطالب وتغيير الموعد'}
              </h3>
              <p className="text-[11px] text-slate-400 font-bold">
                الطالب: <span className="text-slate-700">{enrollment.student?.full_name}</span> (مجموعة #{currentGroup?.group_number} - {currentGroup?.level})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Segmented Switcher */}
        <div className="mt-4 p-1 bg-slate-100 rounded-2xl flex gap-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              setTransferMode('promotion');
              setReason(`اجتياز ${currentGroup?.level || 'المستوى'} بنجاح والترقية للمستوى التالي`);
            }}
            className={`flex-1 py-2.5 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-all ${
              transferMode === 'promotion'
                ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/30 font-black'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <GraduationCap className="w-4 h-4" />
            <span>نجاح وترقية (ليفل جديد) 🎓</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setTransferMode('shift');
              setReason('تغيير الموعد المناسب للطالب بنفس المستوى');
            }}
            className={`flex-1 py-2.5 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-all ${
              transferMode === 'shift'
                ? 'bg-amber-500 text-white shadow-sm shadow-amber-500/30 font-black'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ArrowRightLeft className="w-4 h-4" />
            <span>نقل وتغيير موعد (نفس الليفل)</span>
          </button>
        </div>

        {/* Explanation Card */}
        {transferMode === 'promotion' ? (
          <div className="mt-3.5 p-3.5 bg-emerald-50/80 border border-emerald-200/80 rounded-2xl text-[11px] text-emerald-900 space-y-1.5">
            <div className="flex items-center gap-1.5 font-black text-emerald-700">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              <span>ميزة الترقية والاحتفاظ ببيانات الشهر القديم:</span>
            </div>
            <p className="leading-relaxed">
              سيظل اسم الطالب ومبلغ الدفعة <strong>({formatCurrency(enrollment.total_paid || 0)})</strong> مسجلاً ومحفوظاً بالكامل داخل المجموعة الحالية (<strong>مجموعة #{currentGroup?.group_number}</strong>) بحالة <span className="font-black text-emerald-700 underline">ناجح / أتم المستوى</span>. لن تفقد تقارير الشهر القديم أي فلس، وسيتم فتح قيد جديد ومستقل له في مجموعة المستوى التالي!
            </p>
          </div>
        ) : (
          <div className="mt-3.5 p-3.5 bg-amber-50/80 border border-amber-200/80 rounded-2xl text-[11px] text-amber-900 space-y-1">
            <div className="flex items-center gap-1.5 font-black text-amber-800">
              <Info className="w-4 h-4 text-amber-600" />
              <span>نقل اعتيادي في نفس المستوى:</span>
            </div>
            <p className="leading-relaxed">
              يتم نقل قيد الطالب إلى موعد آخر مناسب، مع ترحيل الرصيد المسدد سابقاً إلى المجموعة الجديدة.
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5 text-xs">
          {error && (
            <div className="p-3 bg-rose-50 text-rose-700 rounded-xl font-bold border border-rose-200">
              {error}
            </div>
          )}

          {/* Target Group Selector */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {transferMode === 'promotion'
                ? 'اختر مجموعة المستوى التالي (Level 2 أو غيرها) *'
                : 'اختر المجموعة البديلة المستهدفة *'}
            </label>
            {otherGroups.length === 0 ? (
              <div className="p-3 bg-rose-50 text-rose-700 rounded-xl font-bold border border-rose-200">
                لا توجد مجموعات دراسية أخرى نشطة متاحة للنقل إليها حالياً.
              </div>
            ) : (
              <select
                value={targetGroupId}
                onChange={e => setTargetGroupId(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 focus:ring-2 focus:ring-emerald-500"
              >
                {otherGroups.map(g => (
                  <option key={g.id} value={g.id}>
                    مجموعة #{g.group_number} - {g.course_name} ({g.level}) - {g.trainer_name} [{g.days?.join('، ') || 'مواعيد'}] - سعر: {formatCurrency(g.course_price)}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* New Group Price Info */}
          {targetGroup && (
            <div className="grid grid-cols-2 gap-2 p-2.5 bg-slate-50 border border-slate-100 rounded-xl text-[11px]">
              <div>
                <span className="text-slate-400 font-bold block">سعر كورس المجموعة الجديدة</span>
                <span className="font-black text-slate-900">{formatCurrency(targetGroup.course_price)}</span>
              </div>
              <div>
                <span className="text-slate-400 font-bold block">المستوى والمحاضر</span>
                <span className="font-black text-blue-700 truncate block">
                  {targetGroup.level} - {targetGroup.trainer_name}
                </span>
              </div>
            </div>
          )}

          {/* Mode 1: Payment Migration Checkbox */}
          {transferMode === 'shift' && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={migratePayments}
                  onChange={e => setMigratePayments(e.target.checked)}
                  className="w-4 h-4 text-amber-600 rounded focus:ring-amber-500"
                />
                <span>ترحيل الرصيد المسدد ({formatCurrency(enrollment.total_paid || 0)}) للمجموعة الجديدة</span>
              </label>
            </div>
          )}

          {/* Mode 2: Promotion Initial Payment Option */}
          {transferMode === 'promotion' && (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
              <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-800">
                <input
                  type="checkbox"
                  checked={hasInitialPayment}
                  onChange={e => {
                    setHasInitialPayment(e.target.checked);
                    if (e.target.checked && targetGroup && initialPaymentAmount === 0) {
                      setInitialPaymentAmount(targetGroup.course_price);
                    }
                  }}
                  className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500"
                />
                <span>تحصيل دفعة مالية للمستوى الجديد الآن (اختياري)</span>
              </label>

              {hasInitialPayment && (
                <div className="space-y-3 pt-2 border-t border-slate-200/80 animate-in fade-in duration-200">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">المبلغ المحصل (ج.م) *</label>
                      <input
                        type="number"
                        min="1"
                        value={initialPaymentAmount || ''}
                        onChange={e => setInitialPaymentAmount(Number(e.target.value))}
                        className="w-full p-2 bg-white border border-slate-200 rounded-xl font-bold text-emerald-600"
                        placeholder="أدخل المبلغ"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">تاريخ الحجز / الدفع</label>
                      <input
                        type="date"
                        value={initialPaymentDate}
                        onChange={e => setInitialPaymentDate(e.target.value)}
                        className="w-full p-2 bg-white border border-slate-200 rounded-xl font-semibold text-slate-800"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">طريقة السداد</label>
                    <select
                      value={initialPaymentMethod}
                      onChange={e => setInitialPaymentMethod(e.target.value as PaymentMethod)}
                      className="w-full p-2 bg-white border border-slate-200 rounded-xl font-bold text-slate-800"
                    >
                      <option value="Vodafone Cash">فودافون كاش (Vodafone Cash)</option>
                      <option value="Cash">كاش نقدي (Cash)</option>
                      <option value="InstaPay">إنستاباي (InstaPay)</option>
                      <option value="Bank Transfer">تحويل بنكي</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">حساب / محفظة الاستلام</label>
                    <select
                      value={receivingAccountId}
                      onChange={e => setReceivingAccountId(e.target.value)}
                      className="w-full p-2 bg-white border border-slate-200 rounded-xl font-bold text-slate-800"
                    >
                      <optgroup label="حسابات الأكاديمية (الخزينة)">
                        <option value="acc-center-cash">خزينة الأكاديمية (نقدي مكتب السنتر)</option>
                        <option value="acc-center-wallet">محفظة الأكاديمية (فودافون كاش الأكاديمية)</option>
                        <option value="acc-center-instapay">إنستاباي الأكاديمية (Academy InstaPay)</option>
                      </optgroup>
                      <optgroup label="حسابات المديرة المباشرة">
                        <option value="acc-mgr-wallet">محفظة المديرة (فودافون كاش - 01066383920)</option>
                        <option value="acc-mgr-instapay">إنستاباي المديرة (01066383920@instapay)</option>
                        <option value="acc-mgr-cash">استلام نقدي مباشر للمديرة</option>
                      </optgroup>
                      <optgroup label="أخرى">
                        <option value="custom">محفظة / حساب آخر (تحديد يدوي)</option>
                      </optgroup>
                    </select>

                    {receivingAccountId === 'custom' && (
                      <input
                        type="text"
                        placeholder="رقم المحفظة أو الحساب..."
                        value={customWallet}
                        onChange={e => setCustomWallet(e.target.value)}
                        className="w-full mt-2 p-2 bg-white border border-purple-300 rounded-xl font-bold text-purple-700 text-xs"
                      />
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Reason / Notes */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {transferMode === 'promotion' ? 'بيان النجاح والملاحظات *' : 'سبب النقل *'}
            </label>
            <input
              type="text"
              required
              value={reason}
              onChange={e => setReason(e.target.value)}
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-blue-500"
              placeholder="اكتب بيان الترقية أو النقل..."
            />
          </div>

          {/* Actions */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2.5 text-slate-600 hover:bg-slate-100 rounded-xl font-bold text-xs"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={loading || otherGroups.length === 0}
              className={`px-6 py-2.5 text-white font-bold text-xs rounded-xl shadow-md transition-all active:scale-98 disabled:opacity-50 ${
                transferMode === 'promotion'
                  ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/25'
                  : 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/25'
              }`}
            >
              {loading
                ? 'جاري الحفظ...'
                : transferMode === 'promotion'
                ? 'تأكيد النجاح والترقية للمستوى التالي 🎓'
                : 'تأكيد النقل للمجموعة'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
