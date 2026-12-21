'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  getFinanceSummary,
  getAvailableFinancialYears,
  getYearlyMonthlyBreakdown,
  ARABIC_MONTHS,
} from '@/services/finance-service';
import { getOutstandingDebtorsReport, getGroupRevenueReport } from '@/services/report-service';
import { exportToCSV } from '@/lib/export-utils';
import { store } from '@/lib/store';
import { formatCurrency, formatDate } from '@/lib/utils';
import { StatCard } from '@/components/StatCard';
import {
  FileSpreadsheet,
  Download,
  Printer,
  TrendingUp,
  Users2,
  AlertCircle,
  Building2,
  Calendar,
  Wallet,
  Building,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  BarChart3,
  Plus,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

export default function ReportsPage() {
  const [activeTab, setActiveTab] = useState<'monthly' | 'groups' | 'debtors'>('monthly');

  // Period Controls
  const [periodMode, setPeriodMode] = useState<'month' | 'year' | 'all'>('month');
  const [availableYears, setAvailableYears] = useState<string[]>([]);
  const [selectedYear, setSelectedYear] = useState<string>(new Date().getFullYear().toString());
  const [selectedMonth, setSelectedMonth] = useState<string>(
    (new Date().getMonth() + 1).toString().padStart(2, '0')
  );

  const [financeSummary, setFinanceSummary] = useState(getFinanceSummary());
  const [groupReports, setGroupReports] = useState<any[]>([]);
  const [debtors, setDebtors] = useState<any[]>([]);
  const [yearlyBreakdown, setYearlyBreakdown] = useState<any[]>([]);
  const [centerInfo, setCenterInfo] = useState(store.getCenter());

  // Period Prefix e.g. "2026-10" or "2026" or ""
  const periodPrefix = useMemo(() => {
    if (periodMode === 'all') return '';
    if (periodMode === 'year') return selectedYear;
    return `${selectedYear}-${selectedMonth.padStart(2, '0')}`;
  }, [periodMode, selectedYear, selectedMonth]);

  const currentMonthObj = useMemo(() => {
    return ARABIC_MONTHS.find(m => m.num === selectedMonth.padStart(2, '0')) || ARABIC_MONTHS[0];
  }, [selectedMonth]);

  const periodLabel = useMemo(() => {
    if (periodMode === 'month') return `شهر ${currentMonthObj.name} (${selectedMonth}) - ${selectedYear}`;
    if (periodMode === 'year') return `العام المالي ${selectedYear}`;
    return 'كافة الفترات (كامل المدة)';
  }, [periodMode, currentMonthObj, selectedMonth, selectedYear]);

  const loadReportsData = () => {
    const years = getAvailableFinancialYears();
    setAvailableYears(years);
    if (years.length > 0 && !years.includes(selectedYear)) {
      setSelectedYear(years[0]);
    }

    setFinanceSummary(getFinanceSummary(periodPrefix));
    setGroupReports(getGroupRevenueReport(periodPrefix));
    setDebtors(getOutstandingDebtorsReport());
    setYearlyBreakdown(getYearlyMonthlyBreakdown(selectedYear));
    setCenterInfo(store.getCenter());
  };

  useEffect(() => {
    loadReportsData();
    const handleSync = () => loadReportsData();
    window.addEventListener('center_sys_sync', handleSync);
    return () => window.removeEventListener('center_sys_sync', handleSync);
  }, [periodPrefix, selectedYear]);

  // Chart data based on group revenues in this period
  const chartData = useMemo(() => {
    return groupReports.map(gr => ({
      name: `#${gr.group.group_number}`,
      fullName: `مجموعة #${gr.group.group_number}`,
      collected: gr.total_collected,
      outstanding: gr.total_outstanding,
    }));
  }, [groupReports]);

  // Yearly monthly comparison chart
  const yearlyChartData = useMemo(() => {
    return yearlyBreakdown.map(m => ({
      name: m.monthNameAr,
      collected: m.totalCollected,
      manager: m.receivedByManager,
      center: m.receivedByCenter,
      settled: m.totalSettled,
    }));
  }, [yearlyBreakdown]);

  const handleExportCSV = () => {
    if (activeTab === 'debtors') {
      const rows = debtors.map((d, idx) => ({
        '#': idx + 1,
        'اسم الطالب': d.student?.full_name,
        'الهاتف': d.student?.phone,
        'المجموعة': `مجموعة #${d.group?.group_number}`,
        'سعر الكورس (ج.م)': d.course_price,
        'المدفوع (ج.م)': d.total_paid,
        'المتبقي (ج.م)': d.remaining_balance,
        'وسيلة الحجز': d.booking_method,
      }));
      exportToCSV(`SHLA_كشف_الديون_${periodLabel}`, rows);
    } else if (activeTab === 'groups') {
      const rows = groupReports.map((g, idx) => ({
        '#': idx + 1,
        'رقم المجموعة': g.group.group_number,
        'اسم الكورس': g.group.course_name,
        'المستوى': g.group.level,
        'المحاضر': g.group.trainer_name,
        'عدد الطلاب': g.student_count,
        'إيراد الكورس الكلي': g.expected_total,
        'المحصل في هذه الفترة': g.total_collected,
        'المتبقي المطلوب': g.total_outstanding,
      }));
      exportToCSV(`SHLA_إيرادات_المجموعات_${periodLabel}`, rows);
    } else {
      const rows = [
        {
          'الفترة المحددة': periodLabel,
          'إجمالي المقبوضات (ج.م)': financeSummary.total_collected,
          'مستلم المديرة المباشر (ج.م)': financeSummary.received_by_manager,
          'مقبوضات الأكاديمية (ج.م)': financeSummary.received_by_center,
          'المسلم للمديرة (ج.م)': financeSummary.total_settled_to_manager,
          'صافي نقدية الخزينة (ج.م)': financeSummary.remaining_with_center,
          'عدد الدفعات': financeSummary.payment_count,
        },
      ];
      exportToCSV(`SHLA_تقرير_مالي_${periodLabel}`, rows);
    }
  };

  const handlePrint = () => {
    window.print();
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
      {/* Printable Header */}
      <div className="hidden print-only p-6 border-b border-slate-300 text-center">
        <h1 className="text-2xl font-black">{centerInfo.name}</h1>
        <p className="text-sm text-slate-600 font-bold mt-1">
          {periodLabel} - تاريخ التقرير: {new Date().toLocaleDateString('ar-EG')}
        </p>
      </div>

      {/* Screen Title & Buttons */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
            <div className="p-2 bg-purple-50 text-purple-600 rounded-xl border border-purple-100">
              <FileSpreadsheet className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <span>التقارير المالية والتحليلات</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            تقارير مالية شهرية وسنوية، كشف مقارنة الشهور، وأداء المجموعات
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            onClick={handleExportCSV}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-600/20 transition-all active:scale-98"
          >
            <Download className="w-4 h-4" />
            <span>تصدير Excel / CSV</span>
          </button>
          <button
            onClick={handlePrint}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-md transition-all active:scale-98"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة PDF</span>
          </button>
        </div>
      </div>

      {/* PERIOD SELECTOR CARD */}
      <div className="no-print bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-purple-600" />
            <h2 className="font-black text-sm sm:text-base text-slate-900">
              فترة التقرير
            </h2>
            <span className="text-xs font-bold text-purple-700 bg-purple-50 px-2.5 py-1 rounded-xl">
              {periodLabel}
            </span>
          </div>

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
              الكل (All-Time)
            </button>
          </div>
        </div>

        {periodMode !== 'all' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-500">السنة:</span>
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

            {periodMode === 'month' && (
              <div>
                <span className="text-xs font-bold text-slate-500 block mb-2">اختر الشهر لعرض تقريره:</span>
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

      {/* Navigation Tabs */}
      <div className="no-print flex border-b border-slate-200 overflow-x-auto pb-0.5">
        <button
          onClick={() => setActiveTab('monthly')}
          className={`px-4 sm:px-6 py-3 text-xs sm:text-sm font-bold transition-all border-b-2 whitespace-nowrap ${
            activeTab === 'monthly'
              ? 'border-purple-600 text-purple-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          كشف الشهور والتحليلات ({selectedYear})
        </button>

        <button
          onClick={() => setActiveTab('groups')}
          className={`px-4 sm:px-6 py-3 text-xs sm:text-sm font-bold transition-all border-b-2 whitespace-nowrap ${
            activeTab === 'groups'
              ? 'border-purple-600 text-purple-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          إيرادات المجموعات ({groupReports.length})
        </button>

        <button
          onClick={() => setActiveTab('debtors')}
          className={`px-4 sm:px-6 py-3 text-xs sm:text-sm font-bold transition-all border-b-2 whitespace-nowrap ${
            activeTab === 'debtors'
              ? 'border-purple-600 text-purple-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          الديون والمستحقات ({debtors.length})
        </button>
      </div>

      {/* TAB 1: MONTHLY MATRIX & ANALYTICS */}
      {activeTab === 'monthly' && (
        <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-200">
          {/* Stat Cards for Period */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
            <StatCard
              title="إجمالي المقبوضات"
              value={formatCurrency(financeSummary.total_collected)}
              subtitle={periodLabel}
              icon={Wallet}
              variant="blue"
            />

            <StatCard
              title="مستلم المديرة المباشر"
              value={formatCurrency(financeSummary.received_by_manager)}
              subtitle="محفظة وحسابات المديرة"
              icon={TrendingUp}
              variant="purple"
            />

            <StatCard
              title="مقبوضات الأكاديمية"
              value={formatCurrency(financeSummary.received_by_center)}
              subtitle="خزينة الأكاديمية"
              icon={Building}
              variant="emerald"
            />

            <StatCard
              title="المسلم للمديرة"
              value={formatCurrency(financeSummary.total_settled_to_manager)}
              subtitle="حركات التسليم المسجلة"
              icon={AlertCircle}
              variant="amber"
            />
          </div>

          {/* ANNUAL MONTH-BY-MONTH MATRIX TABLE */}
          <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="p-4 sm:p-6 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="font-black text-sm sm:text-base text-slate-900 flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-purple-600" />
                  <span>جدول كشف مقارنة الشهور لعام {selectedYear}</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  عرض تفصيلي لكل شهر على حدة (المقبوضات، مبالغ المديرة، الخزينة، والتسليمات)
                </p>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
              <table className="w-full text-right text-xs">
                <thead className="sticky top-0 bg-slate-50/95 backdrop-blur-md text-slate-500 font-bold border-b border-slate-200/80 z-10 shadow-2xs">
                  <tr>
                    <th className="p-4">الشهر</th>
                    <th className="p-4">إجمالي المقبوضات</th>
                    <th className="p-4">محفظة المديرة</th>
                    <th className="p-4">خزينة الأكاديمية</th>
                    <th className="p-4">المسلم للمديرة</th>
                    <th className="p-4">صافي نقدية الشهر</th>
                    <th className="p-4 text-center">عدد الدفعات</th>
                    <th className="p-4 text-left no-print">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {yearlyBreakdown.map(item => {
                    const isCurrentActive = periodMode === 'month' && selectedMonth === item.monthNum;

                    return (
                      <tr
                        key={item.monthNum}
                        className={`transition-colors hover:bg-slate-50/90 ${
                          isCurrentActive ? 'bg-purple-50/70 border-r-4 border-r-purple-600 font-bold' : ''
                        }`}
                      >
                        <td className="p-4">
                          <span className="font-extrabold text-slate-900 text-sm block">
                            شهر {item.monthNum} ({item.monthNameAr})
                          </span>
                          <span className="text-[10px] text-slate-400 font-semibold">{item.monthKey}</span>
                        </td>

                        <td className="p-4 font-black text-emerald-600 text-sm">
                          {formatCurrency(item.totalCollected)}
                        </td>

                        <td className="p-4 font-bold text-purple-700">
                          {formatCurrency(item.receivedByManager)}
                        </td>

                        <td className="p-4 font-bold text-blue-700">
                          {formatCurrency(item.receivedByCenter)}
                        </td>

                        <td className="p-4 font-bold text-amber-700">
                          {formatCurrency(item.totalSettled)}
                        </td>

                        <td className="p-4 font-black text-slate-800">
                          {formatCurrency(item.netTreasury)}
                        </td>

                        <td className="p-4 text-center">
                          <span className="px-2.5 py-1 rounded-xl bg-slate-100 text-slate-700 font-bold text-[11px]">
                            {item.paymentCount} دفعة
                          </span>
                        </td>

                        <td className="p-4 text-left no-print">
                          <button
                            onClick={() => {
                              setSelectedMonth(item.monthNum);
                              setPeriodMode('month');
                            }}
                            className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all ${
                              isCurrentActive
                                ? 'bg-purple-600 text-white'
                                : 'bg-slate-100 hover:bg-purple-50 text-purple-700 border border-slate-200'
                            }`}
                          >
                            {isCurrentActive ? 'الشهر المعروض ✔️' : 'عرض تفاصيل الشهر'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Chart Section */}
          <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-7 border border-slate-200/80 shadow-xs">
            <h2 className="font-extrabold text-sm sm:text-base text-slate-900 mb-1 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-purple-600" />
              <span>مخطط الإيرادات الشهرية لعام {selectedYear} (EGP)</span>
            </h2>
            <p className="text-xs text-slate-400 mb-6">
              مقارنة مبالغ التحصيل عبر شهور السنة (الأخضر: إجمالي المحصل، البنفسجي: مبالغ المديرة، الأزرق: الأكاديمية)
            </p>

            <div className="h-64 sm:h-80 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={yearlyChartData} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderRadius: '12px',
                      color: '#fff',
                      fontSize: '12px',
                      border: 'none',
                    }}
                    formatter={(val: any) => [formatCurrency(Number(val)), '']}
                  />
                  <Bar dataKey="collected" name="المحصل الإجمالي" fill="#10b981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="manager" name="محفظة المديرة" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="center" name="خزينة الأكاديمية" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: GROUPS REVENUE */}
      {activeTab === 'groups' && (
        <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden animate-in fade-in duration-200">
          <div className="p-4 sm:p-6 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="font-black text-sm sm:text-base text-slate-900">
                إيرادات المجموعات خلال: {periodLabel}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                المبالغ المحصلة والمتبقية لكل مجموعة خلال الفترة المحددة
              </p>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
            <table className="w-full text-right text-xs">
              <thead className="sticky top-0 bg-slate-50/95 backdrop-blur-md text-slate-500 font-bold border-b border-slate-200/80 z-10 shadow-2xs">
                <tr>
                  <th className="p-4">المجموعة</th>
                  <th className="p-4">الكورس والمحاضر</th>
                  <th className="p-4">المستوى</th>
                  <th className="p-4">عدد الطلاب</th>
                  <th className="p-4">سعر الكورس</th>
                  <th className="p-4">المحصل في هذه الفترة</th>
                  <th className="p-4">المتبقي المطلوب</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {groupReports.map(g => (
                  <tr key={g.group.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-4 font-black text-blue-700">مجموعة #{g.group.group_number}</td>
                    <td className="p-4 font-bold text-slate-900">{g.group.course_name} - {g.group.trainer_name}</td>
                    <td className="p-4 font-bold text-slate-600">{g.group.level}</td>
                    <td className="p-4 font-bold text-slate-600">{g.student_count} طلاب</td>
                    <td className="p-4 font-bold text-slate-700">{formatCurrency(g.group.course_price)}</td>
                    <td className="p-4 font-black text-emerald-600">{formatCurrency(g.total_collected)}</td>
                    <td className="p-4 font-black text-rose-600">{formatCurrency(g.total_outstanding)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: DEBTORS */}
      {activeTab === 'debtors' && (
        <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden animate-in fade-in duration-200">
          <div className="p-4 sm:p-6 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="font-black text-sm sm:text-base text-slate-900">
                كشف الديون والمستحقات المتبقية على الطلاب ({debtors.length})
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                الطلاب الذين لديهم مبالغ متبقية لم تسدد بالكامل
              </p>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
            <table className="w-full text-right text-xs">
              <thead className="sticky top-0 bg-slate-50/95 backdrop-blur-md text-slate-500 font-bold border-b border-slate-200/80 z-10 shadow-2xs">
                <tr>
                  <th className="p-4">#</th>
                  <th className="p-4">اسم الطالب</th>
                  <th className="p-4">الهاتف</th>
                  <th className="p-4">المجموعة</th>
                  <th className="p-4">سعر الكورس</th>
                  <th className="p-4">المسدد</th>
                  <th className="p-4">المتبقي المطلوب</th>
                  <th className="p-4">طريقة الحجز</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {debtors.map((d, idx) => (
                  <tr key={d.id} className="hover:bg-slate-50/90 transition-colors even:bg-slate-50/40 border-r-4 border-r-rose-500">
                    <td className="p-4 font-bold text-slate-400">{idx + 1}</td>
                    <td className="p-4 font-black text-slate-900">{d.student?.full_name}</td>
                    <td className="p-4 font-semibold text-slate-600" dir="ltr">{d.student?.phone}</td>
                    <td className="p-4 font-bold text-blue-700">مجموعة #{d.group?.group_number}</td>
                    <td className="p-4 font-bold text-slate-700">{formatCurrency(d.course_price)}</td>
                    <td className="p-4 font-bold text-emerald-600">{formatCurrency(d.total_paid || 0)}</td>
                    <td className="p-4 font-black text-rose-600 text-sm">{formatCurrency(d.remaining_balance || 0)}</td>
                    <td className="p-4 font-medium text-slate-600">{d.booking_method}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
