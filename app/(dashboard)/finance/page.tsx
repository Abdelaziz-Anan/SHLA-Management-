'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  getFinanceSummary,
  getSettlementHistory,
  recordSettlement,
  deleteSettlement,
  deleteAllFinancialTransactions,
  getAvailableFinancialYears,
  getDetailedPaymentsForPeriod,
  ARABIC_MONTHS,
} from '@/services/finance-service';
import { getCurrentUser } from '@/services/auth-service';
import { store } from '@/lib/store';
import { updatePaymentReceipt } from '@/services/payment-service';
import { FinanceSummary, Settlement, Payment } from '@/types';
import { formatCurrency, formatDate } from '@/lib/utils';
import { exportToCSV } from '@/lib/export-utils';
import { StatCard } from '@/components/StatCard';
import { StatusBadge } from '@/components/StatusBadge';
import { ReceiptModal } from '@/components/ReceiptModal';
import {
  Wallet,
  Building,
  TrendingUp,
  ArrowDownRight,
  Plus,
  AlertCircle,
  X,
  Download,
  CheckCircle2,
  Receipt,
  UserCheck,
  Trash2,
  AlertTriangle,
  Calendar,
  Filter,
  Eye,
  FileImage,
  Upload,
  ArrowRight,
  ChevronLeft,
  Clock,
  Sparkles,
  CreditCard,
} from 'lucide-react';

export default function FinancePage() {
  const [currentUser, setCurrentUser] = useState<any>(null);
  const isManager = currentUser?.role === 'manager';

  // Period State: 'all' | 'year' | 'month'
  const [periodMode, setPeriodMode] = useState<'month' | 'year' | 'all'>('month');
  const [availableYears, setAvailableYears] = useState<string[]>([]);
  const [selectedYear, setSelectedYear] = useState<string>(new Date().getFullYear().toString());
  const [selectedMonth, setSelectedMonth] = useState<string>(
    (new Date().getMonth() + 1).toString().padStart(2, '0')
  );

  // Active view tab: 'payments' | 'settlements'
  const [financeTab, setFinanceTab] = useState<'payments' | 'settlements'>('payments');

  // Overall & Period Summaries
  const [overallSummary, setOverallSummary] = useState<FinanceSummary>(getFinanceSummary());
  const [periodSummary, setPeriodSummary] = useState<FinanceSummary>(getFinanceSummary());
  const [periodPayments, setPeriodPayments] = useState<any[]>([]);
  const [periodSettlements, setPeriodSettlements] = useState<Settlement[]>([]);

  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [activePaymentForReceipt, setActivePaymentForReceipt] = useState<Payment | null>(null);

  // Settlement Form State
  const [settleAmount, setSettleAmount] = useState<number>(0);
  const [settleDate, setSettleDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [settleNotes, setSettleNotes] = useState<string>('تسليم نقدية الأكاديمية للمديرة');
  const [error, setError] = useState<string>('');

  // Resolved period prefix e.g. "2026-10" or "2026" or ""
  const periodPrefix = useMemo(() => {
    if (periodMode === 'all') return '';
    if (periodMode === 'year') return selectedYear;
    return `${selectedYear}-${selectedMonth.padStart(2, '0')}`;
  }, [periodMode, selectedYear, selectedMonth]);

  // Current Arabic Month Name
  const currentMonthObj = useMemo(() => {
    return ARABIC_MONTHS.find(m => m.num === selectedMonth.padStart(2, '0')) || ARABIC_MONTHS[0];
  }, [selectedMonth]);

  const loadData = () => {
    setCurrentUser(getCurrentUser());
    const years = getAvailableFinancialYears();
    setAvailableYears(years);

    // If current selected year not in list, keep it or pick the first
    if (years.length > 0 && !years.includes(selectedYear)) {
      setSelectedYear(years[0]);
    }

    const overall = getFinanceSummary();
    setOverallSummary(overall);

    const period = getFinanceSummary(periodPrefix);
    setPeriodSummary(period);

    const detailedPayments = getDetailedPaymentsForPeriod(periodPrefix);
    setPeriodPayments(detailedPayments);

    const detailedSettlements = getSettlementHistory(periodPrefix);
    setPeriodSettlements(detailedSettlements);
  };

  useEffect(() => {
    loadData();
    const handleSync = () => loadData();
    window.addEventListener('center_sys_sync', handleSync);
    return () => window.removeEventListener('center_sys_sync', handleSync);
  }, [periodPrefix]);

  const handleDeleteSettlement = (id: string) => {
    if (!confirm('هل أنتِ متأكدة من رغبتك في حذف حركة التسليم هذه؟')) return;
    try {
      deleteSettlement(id);
      loadData();
      alert('تم حذف حركة التسليم بنجاح');
    } catch (err: any) {
      alert(err.message || 'فشل حذف حركة التسليم');
    }
  };

  const handleResetFinanceTransactions = () => {
    try {
      deleteAllFinancialTransactions();
      setIsResetModalOpen(false);
      loadData();
      alert('تم حذف المعاملات المالية بنجاح والبدء من جديد');
    } catch (err: any) {
      alert(err.message || 'حدث خطأ أثناء حذف المعاملات');
    }
  };

  const handleCreateSettlement = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!settleAmount || settleAmount <= 0) {
      setError('يرجى إدخال مبلغ تسليم صحيح أكبر من صفر');
      return;
    }

    try {
      recordSettlement({
        amount: Number(settleAmount),
        settlement_date: settleDate,
        notes: settleNotes,
      });

      setIsModalOpen(false);
      setSettleAmount(0);
      loadData();
      alert('تم تسجيل عملية تسليم النقدية للمدير بنجاح!');
    } catch (err: any) {
      setError(err.message || 'فشل تسليم النقدية');
    }
  };

  const handleExportPeriodCSV = () => {
    if (financeTab === 'payments') {
      const rows = periodPayments.map((p, idx) => ({
        '#': idx + 1,
        'معرف العملية': `#${p.id.slice(-6)}`,
        'اسم الطالب': p.student?.full_name || 'طالب',
        'رقم الهاتف': p.student?.phone || '-',
        'المجموعة': `مجموعة #${p.group?.group_number || '-'} (${p.group?.course_name || '-'})`,
        'المبلغ (ج.م)': p.amount,
        'تاريخ التحصيل': formatDate(p.payment_date),
        'وسيلة السداد': p.payment_method,
        'جهة الاستلام': p.receiving_account_display || 'خزينة الأكاديمية',
        'حالة الدفعة': p.status === 'valid' ? 'معتمدة' : 'ملغاة/مصححة',
        'ملاحظات': p.notes || '-',
      }));
      const label = periodMode === 'month' ? `شهر_${selectedMonth}_${selectedYear}` : periodMode === 'year' ? `سنة_${selectedYear}` : 'كامل_المدة';
      exportToCSV(`SHLA_مقبوضات_${label}`, rows);
    } else {
      const rows = periodSettlements.map((s, idx) => ({
        '#': idx + 1,
        'معرف التسليم': `#${s.id.slice(-6)}`,
        'المبلغ المسلم (ج.م)': s.amount,
        'تاريخ التسليم': formatDate(s.settlement_date),
        'سجل بواسطة': s.delivered_by_name || s.delivered_by || 'الأكاديمية',
        'الجهة المستلمة': s.received_by_name || 'محفظة المديرة',
        'ملاحظات': s.notes || '-',
      }));
      const label = periodMode === 'month' ? `شهر_${selectedMonth}_${selectedYear}` : periodMode === 'year' ? `سنة_${selectedYear}` : 'كامل_المدة';
      exportToCSV(`SHLA_تسليمات_${label}`, rows);
    }
  };

  const handleAddYear = () => {
    const input = prompt('أدخل السنة الجديدة (4 أرقام، مثال: 2028):');
    if (!input) return;
    try {
      const clean = input.trim().replace(/[^0-9]/g, '');
      if (!/^\d{4}$/.test(clean)) {
        alert('يرجى إدخال سنة صحيحة مكونة من 4 أرقام (مثال: 2028)');
        return;
      }
      store.addCustomYear(clean);
      setAvailableYears(getAvailableFinancialYears());
      setSelectedYear(clean);
    } catch (e: any) {
      alert(e.message || 'تعذر إضافة السنة');
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-200">
      {/* Title & Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl border border-emerald-100">
              <Wallet className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <span>إدارة الماليات وتصفية الخزينة</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            متابعة حركة الماليات شهرياً وسنوياً، عزل كل شهر على حدة، وتصفية الخزينة
          </p>
        </div>

        {/* Buttons */}
        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          {isManager && (
            <button
              onClick={() => setIsResetModalOpen(true)}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs rounded-xl border border-rose-200 transition-all active:scale-98"
              title="خاص بالمديرة: حذف المعاملات والبدء من جديد"
            >
              <Trash2 className="w-4 h-4 text-rose-600" />
              <span>حذف المعاملات</span>
            </button>
          )}

          <button
            onClick={handleExportPeriodCSV}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-600/20 transition-all active:scale-98"
            title="تصدير بيانات هذه الفترة إلى Excel / CSV"
          >
            <Download className="w-4 h-4" />
            <span>تصدير CSV</span>
          </button>

          <button
            onClick={() => {
              setSettleNotes(`تسليم نقدية ${periodMode === 'month' ? `شهر ${currentMonthObj.name} (${selectedMonth})` : 'الأكاديمية'}`);
              setIsModalOpen(true);
            }}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-lg shadow-blue-600/25 transition-all active:scale-98"
          >
            <Plus className="w-4 h-4" />
            <span>تسليم نقدية للمديرة</span>
          </button>
        </div>
      </div>

      {/* PERIOD SELECTOR CARD (شهري وسنوي والكل) */}
      <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-purple-600" />
            <h2 className="font-black text-sm sm:text-base text-slate-900">
              تحديد الفترة المالية
            </h2>
            <span className="text-xs font-bold text-purple-700 bg-purple-50 px-2.5 py-1 rounded-xl">
              {periodMode === 'month'
                ? `شهر ${currentMonthObj.name} (${selectedMonth}) - عام ${selectedYear}`
                : periodMode === 'year'
                ? `التقرير السنوي لعام ${selectedYear}`
                : 'كافة المعاملات (All-Time)'}
            </span>
          </div>

          {/* Period Mode Selector */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-2xl text-xs font-bold">
            <button
              onClick={() => setPeriodMode('month')}
              className={`py-1.5 px-3.5 rounded-xl transition-all ${
                periodMode === 'month'
                  ? 'bg-purple-600 text-white font-black shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              شهري (Monthly)
            </button>

            <button
              onClick={() => setPeriodMode('year')}
              className={`py-1.5 px-3.5 rounded-xl transition-all ${
                periodMode === 'year'
                  ? 'bg-purple-600 text-white font-black shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              سنوي (Yearly)
            </button>

            <button
              onClick={() => setPeriodMode('all')}
              className={`py-1.5 px-3.5 rounded-xl transition-all ${
                periodMode === 'all'
                  ? 'bg-slate-900 text-white font-black shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              الكل (All)
            </button>
          </div>
        </div>

        {/* Year & Month Pickers */}
        {periodMode !== 'all' && (
          <div className="space-y-3">
            {/* Year Selector */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-500">اختر السنة:</span>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {availableYears.map(yr => (
                  <button
                    key={yr}
                    onClick={() => setSelectedYear(yr)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex-shrink-0 ${
                      selectedYear === yr
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {yr}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleAddYear}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200 flex items-center gap-1 flex-shrink-0 transition-all"
                  title="إضافة سنة جديدة"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة سنة</span>
                </button>
              </div>
            </div>

            {/* Month Quick Selector Grid (12 Months of the Year) */}
            {periodMode === 'month' && (
              <div>
                <span className="text-xs font-bold text-slate-500 block mb-2">اختر الشهر:</span>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-12 gap-1.5">
                  {ARABIC_MONTHS.map(m => {
                    const isSelected = selectedMonth.padStart(2, '0') === m.num;
                    return (
                      <button
                        key={m.num}
                        onClick={() => setSelectedMonth(m.num)}
                        className={`p-2 rounded-xl text-xs font-bold flex flex-col items-center justify-center transition-all ${
                          isSelected
                            ? 'bg-purple-600 text-white shadow-md shadow-purple-600/25 font-black scale-102'
                            : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/80'
                        }`}
                      >
                        <span className="text-[10px] opacity-75">{m.num}</span>
                        <span className="truncate">{m.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* FINANCIAL STAT CARDS FOR SELECTED PERIOD */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs font-bold text-slate-500 px-1">
          <span className="flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-emerald-600" />
            <span>
              مؤشرات الفترة: {periodMode === 'month' ? `شهر ${currentMonthObj.name} (${selectedMonth})` : periodMode === 'year' ? `عام ${selectedYear}` : 'كافة الفترات'}
            </span>
          </span>
          <span className="text-slate-400 font-semibold">
            عدد الدفعات: {periodSummary.payment_count} دفعة
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          <StatCard
            title={periodMode === 'month' ? `مقبوضات شهر ${currentMonthObj.name}` : `إجمالي المقبوضات`}
            value={formatCurrency(periodSummary.total_collected)}
            subtitle={`الدفعات المسددة في هذه الفترة (${periodSummary.payment_count})`}
            icon={Wallet}
            variant="blue"
          />

          <StatCard
            title="مستلم المديرة المباشر"
            value={formatCurrency(periodSummary.received_by_manager)}
            subtitle="محفظة وحسابات المديرة المباشرة"
            icon={TrendingUp}
            variant="purple"
          />

          <StatCard
            title="مقبوضات الأكاديمية"
            value={formatCurrency(periodSummary.received_by_center)}
            subtitle="ما تم تحصيله في خزينة الأكاديمية"
            icon={Building}
            variant="emerald"
          />

          <StatCard
            title="المسلم للمديرة"
            value={formatCurrency(periodSummary.total_settled_to_manager)}
            subtitle={`حركات التسليم المسجلة (${periodSettlements.length})`}
            icon={AlertCircle}
            variant="amber"
          />
        </div>

        {/* Global Treasury Status Strip */}
        <div className="p-3.5 sm:p-4 bg-gradient-to-r from-emerald-50 via-teal-50 to-blue-50 rounded-2xl border border-emerald-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <Building className="w-5 h-5 text-emerald-700 flex-shrink-0" />
            <div>
              <span className="font-black text-emerald-900 block">
                رصيد الخزينة الإجمالي الفعلي المتاح حالياً بالأكاديمية:
              </span>
              <span className="text-[11px] text-emerald-700">
                إجمالي ما دخل خزينة الأكاديمية مطروحاً منه كافة التسليمات السابقة للمديرة
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-lg sm:text-xl font-black text-emerald-700">
              {formatCurrency(overallSummary.remaining_with_center)}
            </span>
            <button
              onClick={() => {
                setSettleAmount(overallSummary.remaining_with_center);
                setIsModalOpen(true);
              }}
              className="py-1.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-all active:scale-98"
            >
              تسليم هذا المبلغ الآن
            </button>
          </div>
        </div>
      </div>

      {/* DETAIL TABLES SECTION (TABS: PAYMENTS vs SETTLEMENTS) */}
      <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        {/* Sub-Tabs */}
        <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setFinanceTab('payments')}
              className={`py-2 px-4 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                financeTab === 'payments'
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <CreditCard className="w-4 h-4" />
              <span>
                كشف مقبوضات هذا الشهر ({periodPayments.length})
              </span>
            </button>

            <button
              onClick={() => setFinanceTab('settlements')}
              className={`py-2 px-4 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                financeTab === 'settlements'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <ArrowDownRight className="w-4 h-4" />
              <span>
                سجل تسليمات النقدية ({periodSettlements.length})
              </span>
            </button>
          </div>

          <span className="text-xs text-slate-400 font-bold">
            {periodMode === 'month' ? `بيانات شهر ${currentMonthObj.name} (${selectedMonth})` : `عام ${selectedYear}`}
          </span>
        </div>

        {/* TAB 1: PAYMENTS IN THIS MONTH */}
        {financeTab === 'payments' && (
          <div>
            {periodPayments.length === 0 ? (
              <div className="p-8 sm:p-12 text-center text-slate-400 text-xs font-semibold">
                لا توجد مدفوعات مسجلة في {periodMode === 'month' ? `شهر ${currentMonthObj.name} (${selectedMonth})` : 'هذه الفترة'} حتى الآن
              </div>
            ) : (
              <>
                {/* Mobile Cards View */}
                <div className="block sm:hidden divide-y divide-slate-100">
                  {periodPayments.map(p => (
                    <div key={p.id} className="p-4 space-y-2 hover:bg-slate-50/70 transition-colors">
                      <div className="flex items-start justify-between">
                        <div>
                          <span className="text-[10px] font-bold text-slate-400">#{p.id.slice(-6)}</span>
                          <h4 className="font-black text-sm text-slate-900">{p.student?.full_name || 'طالب'}</h4>
                          <span className="text-[11px] font-bold text-blue-700">
                            مجموعة #{p.group?.group_number || '-'} ({p.group?.course_name || '-'})
                          </span>
                        </div>
                        <span className="text-base font-black text-emerald-600">
                          +{formatCurrency(p.amount)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-500 bg-slate-50 p-2 rounded-xl border border-slate-100">
                        <span>الجهة: <strong className="text-purple-700">{p.receiving_account_display}</strong></span>
                        <span>{p.payment_method}</span>
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1">
                        <span>{formatDate(p.payment_date)}</span>
                        {p.receipt_url && (
                          <button
                            onClick={() => {
                              setActivePaymentForReceipt(p);
                              setReceiptModalOpen(true);
                            }}
                            className="text-emerald-700 font-bold inline-flex items-center gap-1"
                          >
                            <Eye className="w-3 h-3" />
                            <span>معاينة الإيصال</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table View */}
                <div className="hidden sm:block overflow-x-auto max-h-[550px] overflow-y-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="sticky top-0 bg-slate-50/95 backdrop-blur-md text-slate-500 font-bold border-b border-slate-200/80 z-10 shadow-2xs">
                      <tr>
                        <th className="p-4">#</th>
                        <th className="p-4">اسم الطالب</th>
                        <th className="p-4">المجموعة والكورس</th>
                        <th className="p-4">تاريخ الدفعة</th>
                        <th className="p-4">المبلغ</th>
                        <th className="p-4">طريقة الدفع</th>
                        <th className="p-4">حساب / جهة الاستلام</th>
                        <th className="p-4 text-center">الإيصال</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {periodPayments.map((p, idx) => (
                        <tr key={p.id} className="hover:bg-slate-50/90 transition-colors even:bg-slate-50/40 border-r-4 border-r-emerald-500">
                          <td className="p-4 font-bold text-slate-400">{idx + 1}</td>
                          <td className="p-4">
                            <span className="font-extrabold text-slate-900 block">{p.student?.full_name || 'طالب'}</span>
                            <span className="text-[10px] text-slate-400 font-semibold" dir="ltr">{p.student?.phone}</span>
                          </td>
                          <td className="p-4 font-bold text-blue-700">
                            مجموعة #{p.group?.group_number || '-'} ({p.group?.course_name || '-'})
                          </td>
                          <td className="p-4 font-medium text-slate-600">{formatDate(p.payment_date)}</td>
                          <td className="p-4 font-black text-emerald-600 text-sm">+{formatCurrency(p.amount)}</td>
                          <td className="p-4 font-bold text-slate-800">{p.payment_method}</td>
                          <td className="p-4 font-extrabold text-purple-700">{p.receiving_account_display}</td>
                          <td className="p-4 text-center">
                            {p.receipt_url ? (
                              <button
                                onClick={() => {
                                  setActivePaymentForReceipt(p);
                                  setReceiptModalOpen(true);
                                }}
                                className="px-2.5 py-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-[11px] border border-emerald-200 inline-flex items-center gap-1 transition-all"
                              >
                                <Eye className="w-3.5 h-3.5 text-emerald-600" />
                                <span>معاينة</span>
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-300">-</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 2: SETTLEMENTS IN THIS MONTH */}
        {financeTab === 'settlements' && (
          <div>
            {periodSettlements.length === 0 ? (
              <div className="p-8 sm:p-12 text-center text-slate-400 text-xs font-semibold">
                لا توجد عمليات تسليم نقدية للمديرة مسجلة في {periodMode === 'month' ? `شهر ${currentMonthObj.name} (${selectedMonth})` : 'هذه الفترة'}
              </div>
            ) : (
              <>
                {/* Mobile Cards View */}
                <div className="block sm:hidden divide-y divide-slate-100">
                  {periodSettlements.map(s => (
                    <div key={s.id} className="p-4 space-y-2.5 hover:bg-slate-50/70 transition-colors">
                      <div className="flex items-start justify-between">
                        <div>
                          <span className="text-[10px] font-bold text-slate-400">#{s.id.slice(-6)}</span>
                          <p className="text-xs font-black text-slate-900 mt-0.5">
                            سجل بواسطة: <span className="text-blue-700">{s.delivered_by_name || s.delivered_by || 'الأكاديمية'}</span>
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-base font-black text-emerald-600">
                            {formatCurrency(s.amount)}
                          </span>
                          {isManager && (
                            <button
                              onClick={() => handleDeleteSettlement(s.id)}
                              className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"
                              title="حذف حركة التسليم"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                        {s.notes || 'تسليم نقدية معتمد'}
                      </p>

                      <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1">
                        <span>الجهة: محفظة المديرة المباشرة</span>
                        <span>{formatDate(s.settlement_date)}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table View */}
                <div className="hidden sm:block overflow-x-auto max-h-[550px] overflow-y-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="sticky top-0 bg-slate-50/95 backdrop-blur-md text-slate-500 font-bold border-b border-slate-200/80 z-10 shadow-2xs">
                      <tr>
                        <th className="p-4">#</th>
                        <th className="p-4">تاريخ التسليم</th>
                        <th className="p-4">المبلغ المسلم</th>
                        <th className="p-4">سجل بواسطة</th>
                        <th className="p-4">الجهة المستلمة</th>
                        <th className="p-4">ملاحظات وبيان التسليم</th>
                        {isManager && <th className="p-4 text-center">إجراءات</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {periodSettlements.map((s, idx) => (
                        <tr key={s.id} className="hover:bg-slate-50/90 transition-colors even:bg-slate-50/40 border-r-4 border-r-emerald-500">
                          <td className="p-4 font-bold text-slate-400">{idx + 1}</td>
                          <td className="p-4 font-medium text-slate-600">{formatDate(s.settlement_date)}</td>
                          <td className="p-4 font-black text-emerald-600 text-sm">{formatCurrency(s.amount)}</td>
                          <td className="p-4 font-extrabold text-blue-700">{s.delivered_by_name || s.delivered_by || 'الأكاديمية'}</td>
                          <td className="p-4 font-bold text-purple-700">محفظة / حساب المديرة المباشر</td>
                          <td className="p-4 font-medium text-slate-600">{s.notes || '-'}</td>
                          {isManager && (
                            <td className="p-4 text-center">
                              <button
                                onClick={() => handleDeleteSettlement(s.id)}
                                className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"
                                title="حذف حركة التسليم (المديرة فقط)"
                              >
                                <Trash2 className="w-4 h-4 mx-auto" />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* SETTLEMENT MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-slate-100 my-8 animate-slide-up duration-300">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
              <h3 className="font-black text-base text-slate-900 flex items-center gap-2">
                <Plus className="w-5 h-5 text-emerald-600" />
                <span>تسليم نقدية الخزينة للمديرة</span>
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSettlement} className="mt-4 space-y-4 text-xs">
              {error && (
                <div className="p-3 bg-rose-50 text-rose-700 rounded-xl font-bold border border-rose-200">
                  {error}
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">المبلغ المراد تسليمه للمديرة (EGP) *</label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  placeholder="أدخل المبلغ"
                  value={settleAmount ? settleAmount : ''}
                  onChange={e => {
                    const val = e.target.value.replace(/[^0-9]/g, '');
                    setSettleAmount(val === '' ? 0 : Number(val));
                  }}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-lg font-black text-emerald-600 focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                />
                <p className="text-[11px] text-slate-400 mt-1 font-semibold">
                  المتاح حالياً بالخزينة: {formatCurrency(overallSummary.remaining_with_center)}
                </p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">تاريخ التسليم *</label>
                <input
                  type="date"
                  required
                  value={settleDate}
                  onChange={e => setSettleDate(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">بيان وملاحظات التسليم</label>
                <textarea
                  rows={2}
                  value={settleNotes}
                  onChange={e => setSettleNotes(e.target.value)}
                  placeholder="اكتب تفاصيل التسليم أو الشهر..."
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 text-slate-600 hover:bg-slate-100 rounded-xl font-bold text-xs"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-md shadow-emerald-600/25 active:scale-98"
                >
                  تأكيد تسليم النقدية
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RECEIPT PREVIEW MODAL */}
      {receiptModalOpen && activePaymentForReceipt && (
        <ReceiptModal
          isOpen={receiptModalOpen}
          onClose={() => {
            setReceiptModalOpen(false);
            setActivePaymentForReceipt(null);
          }}
          receiptUrl={activePaymentForReceipt.receipt_url}
          onSaveReceipt={(url) => {
            updatePaymentReceipt(activePaymentForReceipt.id, url);
            loadData();
          }}
        />
      )}

      {/* RESET ALL TRANSACTIONS MODAL (MANAGER ONLY) */}
      {isResetModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-rose-100 animate-slide-up duration-300">
            <div className="w-12 h-12 bg-rose-100 text-rose-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-center font-black text-lg text-slate-900">
              حذف المعاملات المالية والبدء من جديد
            </h3>
            <p className="text-center text-xs text-slate-500 mt-2 leading-relaxed">
              تحذير: هذا الإجراء مخصص لـ <strong>مديرة الأكاديمية</strong> فقط. سيؤدي هذا الإجراء إلى حذف جميع سجلات التحصيل والتسليم المالي والبدء من جديد. لن يمكن التراجع بعد التنفيذ.
            </p>
            <div className="mt-6 flex items-center gap-3">
              <button
                onClick={() => setIsResetModalOpen(false)}
                className="flex-1 py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all"
              >
                إلغاء التراجع
              </button>
              <button
                onClick={handleResetFinanceTransactions}
                className="flex-1 py-2.5 px-4 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-lg shadow-rose-600/25 transition-all"
              >
                تأكيد الحذف والبدء من جديد
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
