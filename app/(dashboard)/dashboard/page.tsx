'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { getFinanceSummary, getAvailableFinancialYears, extractYearMonth, ARABIC_MONTHS } from '@/services/finance-service';
import { getGroups } from '@/services/group-service';
import { getGroupStudentsWithDetails } from '@/services/student-service';
import { store } from '@/lib/store';
import { formatCurrency, formatDate } from '@/lib/utils';
import { StatCard } from '@/components/StatCard';
import { useLanguage } from '@/lib/language-context';
import {
  Users2,
  GraduationCap,
  Wallet,
  Building,
  AlertCircle,
  Plus,
  CreditCard,
  FileSpreadsheet,
  ArrowUpRight,
  TrendingUp,
  Sparkles,
  Calendar,
} from 'lucide-react';

export default function DashboardPage() {
  const { t } = useLanguage();
  const now = new Date();
  const defaultYear = now.getFullYear().toString();
  const defaultMonth = String(now.getMonth() + 1).padStart(2, '0');

  const [periodMode, setPeriodMode] = useState<'month' | 'all'>('month');
  const [availableYears, setAvailableYears] = useState<string[]>([defaultYear]);
  const [selectedYear, setSelectedYear] = useState<string>(defaultYear);
  const [selectedMonth, setSelectedMonth] = useState<string>(defaultMonth);

  const periodPrefix = periodMode === 'month' ? `${selectedYear}-${selectedMonth}` : '';
  const selectedMonthObj = ARABIC_MONTHS.find(m => m.num === selectedMonth) || ARABIC_MONTHS[0];

  const [summary, setSummary] = useState(getFinanceSummary(`${defaultYear}-${defaultMonth}`));
  const [groups, setGroups] = useState(getGroups());
  const [payments, setPayments] = useState<any[]>([]);
  const [coverUrl, setCoverUrl] = useState<string>('/cover.jpeg');
  const [centerName, setCenterName] = useState<string>('SHLA Management');

  useEffect(() => {
    const loadDashboardData = () => {
      const years = getAvailableFinancialYears();
      setAvailableYears(years);
      setSummary(getFinanceSummary(periodPrefix));
      setGroups(getGroups());
      const center = store.getCenter();
      setCoverUrl(center.cover_url || '/cover.jpeg');
      setCenterName(center.name || 'SHLA Management');
      setPayments(store.getPayments());
    };

    loadDashboardData();
    window.addEventListener('center_sys_sync', loadDashboardData);
    return () => window.removeEventListener('center_sys_sync', loadDashboardData);
  }, [periodPrefix]);

  const handleAddYear = () => {
    const input = prompt('أدخل السنة الجديدة (4 أرقام، مثال: 2028):');
    if (!input) return;
    const clean = input.trim().replace(/[^0-9]/g, '');
    if (!/^\d{4}$/.test(clean)) {
      alert('يرجى إدخال سنة صحيحة مكونة من 4 أرقام (مثال: 2028)');
      return;
    }
    store.addCustomYear(clean);
    setAvailableYears(getAvailableFinancialYears());
    setSelectedYear(clean);
    setPeriodMode('month');
  };

  // Memoize recent enriched payments filtered to selected period
  const recentPayments = useMemo(() => {
    let validPayments = payments.filter(p => p.status === 'valid' && p.payment_type !== 'material');
    if (periodPrefix) {
      validPayments = validPayments.filter(p => extractYearMonth(p.payment_date).yearMonth.startsWith(periodPrefix));
    }
    validPayments = validPayments.slice(0, 6);
    const groupStudents = getGroupStudentsWithDetails();

    return validPayments.map(p => {
      const gs = groupStudents.find(g => g.id === p.group_student_id);
      return { ...p, groupStudent: gs };
    });
  }, [payments, periodPrefix]);

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-300">
      {/* Responsive Academy Hero Banner */}
      <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl border border-slate-800/80 bg-slate-950 group">
        {/* DESKTOP HERO (sm: and up) - Full wide cinematic view */}
        <div className="hidden sm:flex sm:min-h-[260px] lg:h-72 relative flex-col justify-end">
          <img
            src={coverUrl}
            alt="SHLA Academy Cover Banner"
            className="absolute inset-0 w-full h-full object-cover object-center transform group-hover:scale-103 transition-transform duration-700 ease-out opacity-90"
          />
          {/* Subtle cinematic gradient overlay allowing banner visuals to pop */}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/35 to-slate-950/10" />

          {/* Controls & Info Container */}
          <div className="relative z-10 p-6 lg:p-7 flex flex-row items-end justify-between gap-4">
            {/* Academy Title & Badge Card */}
            <div className="flex items-center gap-4">
              <img
                src="/logo.jpeg?v=2"
                alt="SHLA Logo"
                className="w-16 h-16 rounded-2xl object-cover border-2 border-white/40 shadow-2xl backdrop-blur-sm bg-slate-900/60 flex-shrink-0"
              />
              <div className="overflow-hidden">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-300 text-xs font-bold mb-1 backdrop-blur-md">
                  <Sparkles className="w-3 h-3 text-amber-300 flex-shrink-0" />
                  <span className="truncate">Samar Hamdy Language Academy</span>
                </div>
                <h1 className="text-2xl lg:text-3xl font-black text-white tracking-tight drop-shadow-md truncate">
                  {centerName}
                </h1>
                <p className="text-xs text-slate-300 font-medium max-w-xl drop-shadow-sm line-clamp-2">
                  {t(
                    'ملخص المجموعات، الطلاب، حركة الخزينة، والمبالغ المستحقة بلمسة واحدة.',
                    'Groups summary, students directory, treasury flow, and outstanding debt at your fingertips.'
                  )}
                </p>
              </div>
            </div>

            {/* Action Buttons: Stacked on desktop */}
            <div className="flex flex-col gap-2 min-w-[160px] flex-shrink-0">
              <Link
                href="/groups?action=new"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-lg shadow-blue-600/30 transition-all border border-blue-400/30 active:scale-98"
              >
                <Plus className="w-4 h-4 flex-shrink-0" />
                <span className="truncate">{t('مجموعة جديدة', 'New Group')}</span>
              </Link>

              <Link
                href="/students?action=new"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-slate-100 font-bold text-xs border border-slate-700/80 backdrop-blur-md transition-all active:scale-98 shadow-sm"
              >
                <Plus className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                <span className="truncate">{t('إضافة طالب', 'Add Student')}</span>
              </Link>
            </div>
          </div>
        </div>

        {/* MOBILE HERO (< sm) - Full Uncropped Cover + Clean Docked Controls */}
        <div className="sm:hidden flex flex-col">
          {/* Full Cover Image showing 100% of the artwork without cropping sides */}
          <div className="w-full aspect-[2.7/1] relative bg-slate-950 overflow-hidden">
            <img
              src={coverUrl}
              alt="SHLA Academy Cover Banner"
              className="w-full h-full object-cover object-center"
            />
          </div>

          {/* Info and Buttons Card directly below the cover banner */}
          <div className="p-3.5 bg-slate-950 border-t border-slate-800/80 flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <img
                src="/logo.jpeg?v=2"
                alt="SHLA Logo"
                className="w-12 h-12 rounded-xl object-cover border border-white/20 shadow-md flex-shrink-0"
              />
              <div className="overflow-hidden flex-1">
                <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 text-[10px] font-bold mb-0.5">
                  <Sparkles className="w-2.5 h-2.5 text-amber-300 flex-shrink-0" />
                  <span className="truncate">Samar Hamdy Language Academy</span>
                </div>
                <h1 className="text-base font-black text-white tracking-tight truncate">
                  {centerName}
                </h1>
                <p className="text-[10px] text-slate-400 font-medium truncate">
                  {t('ملخص المجموعات، الطلاب، وحركة الخزينة', 'Groups, students, and treasury summary')}
                </p>
              </div>
            </div>

            {/* Action Buttons Grid on Mobile */}
            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-900">
              <Link
                href="/groups?action=new"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-blue-600 active:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-600/30 transition-all border border-blue-400/30 active:scale-98"
              >
                <Plus className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="truncate">{t('مجموعة جديدة', 'New Group')}</span>
              </Link>

              <Link
                href="/students?action=new"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-900 active:bg-slate-800 text-slate-100 font-bold text-xs border border-slate-700/80 transition-all active:scale-98"
              >
                <Plus className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                <span className="truncate">{t('إضافة طالب', 'Add Student')}</span>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Month & Year Period Selector Bar */}
      <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="p-1.5 bg-blue-50 text-blue-600 rounded-lg border border-blue-100">
              <Calendar className="w-4 h-4" />
            </div>
            <span className="text-xs sm:text-sm font-black text-slate-900">
              {t('عرض بيانات:', 'Showing Data For:')}
            </span>
            <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-xl border border-blue-200/70">
              {periodMode === 'month'
                ? `${selectedMonthObj.name} ${selectedYear}`
                : t('كل الفترات (الكل)', 'All Time')}
            </span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto">
            {availableYears.map(yr => (
              <button
                key={yr}
                type="button"
                onClick={() => {
                  setSelectedYear(yr);
                  setPeriodMode('month');
                }}
                className={`px-3 py-1 rounded-xl text-xs font-black transition-all flex-shrink-0 ${
                  periodMode === 'month' && selectedYear === yr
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
              className="px-2.5 py-1 rounded-xl text-xs font-bold bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 flex items-center gap-1 flex-shrink-0 transition-all"
              title="إضافة سنة جديدة"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('سنة', 'Year')}</span>
            </button>
            <button
              type="button"
              onClick={() => setPeriodMode('all')}
              className={`px-3 py-1 rounded-xl text-xs font-bold transition-all flex-shrink-0 ${
                periodMode === 'all'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {t('الكل', 'All')}
            </button>
          </div>
        </div>

        {/* All 12 Months Quick Picker */}
        <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
          {ARABIC_MONTHS.map(m => {
            const isSelected = periodMode === 'month' && selectedMonth === m.num;
            return (
              <button
                key={m.num}
                type="button"
                onClick={() => {
                  setSelectedMonth(m.num);
                  setPeriodMode('month');
                }}
                className={`py-2 px-1 rounded-xl text-[11px] sm:text-xs font-bold transition-all border ${
                  isSelected
                    ? 'bg-blue-600 text-white border-blue-600 shadow-sm shadow-blue-600/25 font-black'
                    : 'bg-slate-50 text-slate-600 border-slate-200/70 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-700'
                }`}
              >
                {t(m.name, m.en.slice(0, 3))}
              </button>
            );
          })}
        </div>
      </div>

      {/* Primary Metrics Grid (2 columns on mobile, 4 on desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
        <StatCard
          title={
            periodMode === 'month'
              ? t(`إجمالي المقبوضات (${selectedMonthObj.name})`, `Total Collected (${selectedMonthObj.en})`)
              : t('إجمالي المقبوضات (الكل)', 'Total Collected (All)')
          }
          value={formatCurrency(summary.total_collected)}
          subtitle={
            periodMode === 'month'
              ? t(
                  `${summary.payment_count} عملية في ${selectedMonthObj.name} ${selectedYear} (بدون الماتريال)`,
                  `${summary.payment_count} verified in ${selectedMonthObj.en} ${selectedYear} (excl. material)`
                )
              : t(`${summary.payment_count} عملية معتمدة (بدون الماتريال)`, `${summary.payment_count} verified (excl. material)`)
          }
          badge={periodMode === 'month' ? `${selectedMonthObj.name} ${selectedYear}` : t('الكل', 'All')}
          icon={Wallet}
          variant="blue"
          className="animate-slide-up stagger-1"
        />

        <StatCard
          title={t('مستلم المدير', 'Manager Wallet')}
          value={formatCurrency(summary.received_by_manager)}
          subtitle={t('محفظة وحسابات المدير', 'Direct Manager Wallet')}
          icon={TrendingUp}
          variant="purple"
          className="animate-slide-up stagger-2"
        />

        <StatCard
          title={t('خزينة الأكاديمية', 'Academy Cash')}
          value={formatCurrency(summary.remaining_with_center)}
          subtitle={t('متبقي لم يسلم للمديرة', 'Awaiting Settlement')}
          icon={Building}
          variant="emerald"
          className="animate-slide-up stagger-3"
        />

        <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-xs hover-lift shine-sweep flex flex-col justify-between animate-slide-up stagger-4">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="p-2.5 bg-rose-50 text-rose-600 rounded-xl border border-rose-100/60">
              <AlertCircle className="w-5 h-5" />
            </div>
            <span className="text-[11px] font-bold text-slate-500">
              {t('مستحقات الطلاب', 'Student Dues')}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 divide-x divide-x-reverse divide-slate-100">
            <Link
              href={periodPrefix ? `/students?filter=course_unpaid&period=${periodPrefix}` : '/students?filter=course_unpaid'}
              className="group/item min-w-0 pl-1"
            >
              <p className="text-[10px] font-bold text-rose-600 truncate">
                {t('الكورس', 'Course')}
              </p>
              <p className="text-sm sm:text-base font-black text-slate-900 group-hover/item:text-rose-600 transition-colors truncate" dir="ltr">
                {formatCurrency(summary.course_outstanding ?? summary.total_outstanding_students)}
              </p>
              <p className="text-[10px] text-slate-400 font-semibold truncate">
                {summary.course_unpaid_count || 0} {t('طالب', 'students')}
              </p>
            </Link>

            <Link
              href={periodPrefix ? `/students?filter=material_unpaid&period=${periodPrefix}` : '/students?filter=material_unpaid'}
              className="group/item min-w-0 pr-2"
            >
              <p className="text-[10px] font-bold text-amber-600 truncate">
                {t('الماتريال', 'Material')}
              </p>
              <p className="text-sm sm:text-base font-black text-slate-900 group-hover/item:text-amber-600 transition-colors truncate" dir="ltr">
                {formatCurrency(summary.material_outstanding || 0)}
              </p>
              <p className="text-[10px] text-slate-400 font-semibold truncate">
                {summary.material_unpaid_count || 0} {t('طالب', 'students')}
              </p>
            </Link>
          </div>
        </div>
      </div>

      {/* Secondary Quick Info Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
        {/* Active Groups Overview */}
        <div className="bg-white rounded-2xl sm:rounded-3xl p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between hover-lift shine-sweep group">
          <div className="flex items-center justify-between">
            <div className="p-3 bg-blue-50 text-blue-600 rounded-xl border border-blue-100/60 group-hover:shadow-glow-blue transition-shadow duration-300">
              <Users2 className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <Link href="/groups" className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1">
              <span>{t('عرض الكل', 'View All')}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="mt-4">
            <h3 className="text-2xl font-black text-slate-900">{summary.group_count}</h3>
            <p className="text-xs text-slate-500 font-semibold mt-1">
              {t('إجمالي المجموعات الدراسية النشطة', 'Total Active Groups')}
            </p>
          </div>
        </div>

        {/* Total Students Overview */}
        <div className="bg-white rounded-2xl sm:rounded-3xl p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between hover-lift shine-sweep group">
          <div className="flex items-center justify-between">
            <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl border border-emerald-100/60 group-hover:shadow-glow-emerald transition-shadow duration-300">
              <GraduationCap className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <Link href="/students" className="text-xs font-bold text-emerald-600 hover:underline flex items-center gap-1">
              <span>{t('عرض الكل', 'View All')}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="mt-4">
            <h3 className="text-2xl font-black text-slate-900">{summary.student_count}</h3>
            <p className="text-xs text-slate-500 font-semibold mt-1">
              {t('إجمالي الطلاب المسجلين بالأكاديمية', 'Total Enrolled Students')}
            </p>
          </div>
        </div>

        {/* Reports Shortcut Card */}
        <div className="bg-white rounded-2xl sm:rounded-3xl p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between hover-lift shine-sweep group">
          <div className="flex items-center justify-between">
            <div className="p-3 bg-purple-50 text-purple-600 rounded-xl border border-purple-100/60 group-hover:shadow-glow-purple transition-shadow duration-300">
              <FileSpreadsheet className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <Link href="/reports" className="text-xs font-bold text-purple-600 hover:underline flex items-center gap-1">
              <span>{t('التقارير', 'Reports')}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="mt-4">
            <h3 className="text-base font-bold text-slate-900">
              {t('تقارير الإيرادات والمستحقات', 'Revenue & Debt Reports')}
            </h3>
            <p className="text-xs text-slate-500 font-medium mt-1">
              {t('تصدير تقارير Excel و PDF بنقرة واحدة', 'Export Excel and PDF reports in one click')}
            </p>
          </div>
        </div>
      </div>

      {/* Recent Payments Section */}
      <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <CreditCard className="w-4 h-4" />
            </div>
            <h2 className="font-extrabold text-sm sm:text-base text-slate-900">
              {t('أحدث المدفوعات المسجلة', 'Recent Registered Payments')}
            </h2>
          </div>
          <Link href="/payments" className="text-xs font-bold text-blue-600 hover:underline">
            {t('عرض كل المدفوعات', 'View All')}
          </Link>
        </div>

        <div className="divide-y divide-slate-100">
          {recentPayments.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs font-semibold">
              {t('لا توجد مدفوعات مسجلة حديثاً', 'No recent payments found')}
            </div>
          ) : (
            recentPayments.map(pay => (
              <div key={pay.id} className="p-3.5 sm:px-6 flex items-center justify-between hover:bg-slate-50/80 transition-colors">
                <div className="flex items-center gap-3 overflow-hidden pr-1">
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-50 text-emerald-600 font-black text-sm flex items-center justify-center flex-shrink-0 border border-emerald-100">
                    +
                  </div>
                  <div className="overflow-hidden">
                    <p className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                      {pay.groupStudent?.student?.full_name || t('طالب', 'Student')}
                    </p>
                    <p className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
                      {t('مجموعة', 'Group')} #{pay.groupStudent?.group?.group_number || '-'} • {pay.payment_method}
                    </p>
                  </div>
                </div>

                <div className="text-left flex-shrink-0 pl-1">
                  <p className="text-xs sm:text-sm font-black text-emerald-600">
                    +{formatCurrency(pay.amount)}
                  </p>
                  <p className="text-[10px] sm:text-xs text-slate-400 font-semibold">{formatDate(pay.payment_date)}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
