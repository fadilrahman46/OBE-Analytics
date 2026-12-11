import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Trash2 } from 'lucide-react';
import type { AnalyticsSummary, NavTab } from '../types/obe';
import { getStatusLabel } from '../utils/obeAnalytics';

interface OverviewDashboardProps {
  summary: AnalyticsSummary;
  threshold: number;
  onRemoveCourse: (courseId: string) => void;
  onNavigate: (tab: NavTab) => void;
}

function barColor(value: number, threshold: number): string {
  if (value >= threshold) return '#16A34A';
  if (value >= Math.max(0, threshold - 10)) return '#D97706';
  return '#DC2626';
}

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  summary,
  threshold,
  onRemoveCourse,
  onNavigate,
}) => {
  const cplChartData = summary.cplAggregates.map((c) => ({
    name: c.cplCode,
    rata: c.average,
    tercapai: c.achievementRate,
    kelas: c.contributingCourses.length,
  }));

  // Aggregate CPMK by CPMK code (CPMK 1, CPMK 2, ...) across filtered courses for a crisp overview
  const cpmkByCodeMap = new Map<string, { sum: number; count: number; achieved: number; total: number }>();
  for (const stat of summary.allCpmkStats) {
    const existing = cpmkByCodeMap.get(stat.cpmkCode) ?? {
      sum: 0,
      count: 0,
      achieved: 0,
      total: 0,
    };
    existing.sum += stat.average;
    existing.count += 1;
    existing.achieved += stat.achievedCount;
    existing.total += stat.totalCount;
    cpmkByCodeMap.set(stat.cpmkCode, existing);
  }
  const cpmkChartData = Array.from(cpmkByCodeMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0], 'id', { numeric: true }))
    .map(([code, v]) => ({
      name: code,
      rata: Math.round((v.sum / v.count) * 100) / 100,
      tercapai: v.total > 0 ? Math.round((v.achieved / v.total) * 1000) / 10 : 0,
    }));

  const clippedCount = summary.courseAnalytics.filter((c) => c.course.hasClippedCpl).length;

  return (
    <div className="space-y-6">
      {clippedCount > 0 && (
        <div className="bg-amber-50/70 border border-amber-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
          <div className="flex items-start gap-2.5 text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
            <p>
              <strong>{clippedCount} dokumen PDF</strong> memiliki kolom CPL di sisi paling
              kanan yang terpotong margin cetak. Nilai CPL dihitung otomatis secara presisi
              dari skor CPMK melalui Matriks Mapping.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('mapping')}
            className="text-xs font-semibold text-amber-900 underline underline-offset-2 hover:text-amber-950 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Tinjau Matriks Mapping
          </button>
        </div>
      )}

      {/* Executive KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Mata Kuliah &amp; Kelas</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {summary.totalCourses} Kelas
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {summary.uniqueCourseTitles} mata kuliah unik · {summary.cplAggregates.length} CPL aktif
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Cakupan Mahasiswa</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {summary.uniqueStudentCount}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Mahasiswa unik · <span className="font-mono tabular-nums">{summary.totalStudentEntries}</span> entri nilai
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Rata-rata Capaian CPL</p>
          <div className="mt-2 flex items-baseline gap-2.5">
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {summary.overallCplAverage.toFixed(2)}
            </p>
            <span
              className={`text-xs font-semibold ${
                summary.overallCplAverage >= threshold
                  ? 'text-emerald-700'
                  : summary.overallCplAverage >= threshold - 10
                  ? 'text-amber-700'
                  : 'text-red-700'
              }`}
            >
              {summary.overallCplAverage >= threshold
                ? 'Tercapai'
                : summary.overallCplAverage >= threshold - 10
                ? 'Perhatian'
                : 'Belum Tercapai'}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            <span className="font-mono tabular-nums font-medium text-slate-700">
              {summary.overallCplAchievementRate.toFixed(1)}%
            </span>{' '}
            evaluasi memenuhi ambang batas ≥ {threshold}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Rata-rata Capaian CPMK</p>
          <div className="mt-2 flex items-baseline gap-2.5">
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {summary.overallCpmkAverage.toFixed(2)}
            </p>
            <span
              className={`text-xs font-semibold ${
                summary.overallCpmkAverage >= threshold
                  ? 'text-emerald-700'
                  : summary.overallCpmkAverage >= threshold - 10
                  ? 'text-amber-700'
                  : 'text-red-700'
              }`}
            >
              {summary.overallCpmkAverage >= threshold
                ? 'Tercapai'
                : summary.overallCpmkAverage >= threshold - 10
                ? 'Perhatian'
                : 'Belum Tercapai'}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            <span className="font-mono tabular-nums font-medium text-slate-700">
              {summary.overallCpmkAchievementRate.toFixed(1)}%
            </span>{' '}
            capaian CPMK ≥ {threshold}
          </p>
        </div>
      </div>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* CPL Attainment Bar Chart */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Capaian Rata-rata CPL
              </h2>
              <p className="text-xs text-slate-500">
                Perbandingan skor rata-rata tiap CPL terhadap ambang batas {threshold}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('cpl')}
              className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Detail CPL
            </button>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={cplChartData}
                margin={{ top: 14, right: 16, left: -12, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 12, fill: '#334155' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 12, fill: '#64748B', fontFamily: 'JetBrains Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F1F5F9' }}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown, name: unknown) => [
                    name === 'rata' ? `${Number(value).toFixed(2)}` : `${value}%`,
                    name === 'rata' ? 'Rata-rata Skor' : 'Ketercapaian',
                  ]}
                />
                <ReferenceLine
                  y={threshold}
                  stroke="#DC2626"
                  strokeDasharray="5 4"
                  strokeWidth={1.5}
                  label={{
                    value: `KKM ${threshold}`,
                    position: 'insideTopRight',
                    fill: '#DC2626',
                    fontSize: 11,
                    fontFamily: 'JetBrains Mono',
                  }}
                />
                <Bar dataKey="rata" radius={[5, 5, 0, 0]} maxBarSize={56}>
                  {cplChartData.map((entry) => (
                    <Cell key={entry.name} fill={barColor(entry.rata, threshold)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* CPMK Attainment Bar Chart */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Rata-rata Capaian per CPMK
              </h2>
              <p className="text-xs text-slate-500">
                Agregasi skor rata-rata CPMK 1–N pada kelas yang sedang aktif
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('cpmk')}
              className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Detail CPMK
            </button>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={cpmkChartData}
                margin={{ top: 14, right: 16, left: -12, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 12, fill: '#334155' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 12, fill: '#64748B', fontFamily: 'JetBrains Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F1F5F9' }}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown) => [
                    `${Number(value).toFixed(2)}`,
                    'Rata-rata Skor',
                  ]}
                />
                <ReferenceLine
                  y={threshold}
                  stroke="#DC2626"
                  strokeDasharray="5 4"
                  strokeWidth={1.5}
                  label={{
                    value: `KKM ${threshold}`,
                    position: 'insideTopRight',
                    fill: '#DC2626',
                    fontSize: 11,
                    fontFamily: 'JetBrains Mono',
                  }}
                />
                <Bar dataKey="rata" radius={[5, 5, 0, 0]} maxBarSize={56}>
                  {cpmkChartData.map((entry) => (
                    <Cell key={entry.name} fill={barColor(entry.rata, threshold)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Grade Distribution & Score Histogram */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-1">
            Distribusi Nilai Huruf
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Sebaran predikat akhir dari {summary.totalStudentEntries} entri nilai mahasiswa
          </p>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={summary.gradeDistribution}
                margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="grade"
                  tick={{ fontSize: 12, fill: '#334155', fontWeight: 600 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 12, fill: '#64748B', fontFamily: 'JetBrains Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F1F5F9' }}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown, _name: unknown, props: { payload?: { percentage?: number } }) => [
                    `${value} mahasiswa (${props.payload?.percentage ?? 0}%)`,
                    'Jumlah',
                  ]}
                />
                <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={42}>
                  {summary.gradeDistribution.map((entry) => {
                    const fill =
                      entry.grade === 'E' || entry.grade === 'D'
                        ? '#DC2626'
                        : entry.grade.startsWith('C')
                        ? '#D97706'
                        : '#1D4ED8';
                    return <Cell key={entry.grade} fill={fill} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-1">
            CPMK Prioritas Evaluasi
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Daftar CPMK dengan skor rata-rata terendah untuk fokus perbaikan pembelajaran
          </p>
          <div className="divide-y divide-slate-100">
            {summary.lowestCpmks.map((item) => (
              <div
                key={`${item.courseId}_${item.cpmkCode}`}
                className="py-2.5 flex items-center justify-between gap-4 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 truncate">
                    {item.cpmkCode} · {item.courseName}
                  </p>
                  <p className="text-xs text-slate-500">
                    {item.courseCode} · Kelas {item.className} · Bobot {item.weight}%
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono tabular-nums font-semibold text-slate-900">
                    {item.average.toFixed(2)}
                  </p>
                  <p
                    className={`text-xs font-medium ${
                      item.status === 'achieved'
                        ? 'text-emerald-700'
                        : item.status === 'warning'
                        ? 'text-amber-700'
                        : 'text-red-700'
                    }`}
                  >
                    {getStatusLabel(item.status)} · {item.achievementRate.toFixed(0)}%
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Loaded PDF / Class Summary Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Ringkasan Dokumen PDF &amp; Kelas Terbaca
            </h2>
            <p className="text-xs text-slate-500">
              {summary.courseAnalytics.length} file kelas aktif dalam analisis saat ini
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('students')}
            className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Lihat Semua Mahasiswa
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Mata Kuliah</th>
                <th className="py-3 px-3">Kelas</th>
                <th className="py-3 px-3 text-right">SKS</th>
                <th className="py-3 px-3 text-right">Mhs</th>
                <th className="py-3 px-3 text-right">CPMK</th>
                <th className="py-3 px-3">CPL Terpetakan</th>
                <th className="py-3 px-3 text-right">Rata CPMK</th>
                <th className="py-3 px-3 text-right">Nilai Akhir</th>
                <th className="py-3 px-3 text-right">Lulus ≥ {threshold}</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {summary.courseAnalytics.map((ca) => {
                const cplEntries = Object.values(ca.cplStats);
                return (
                  <tr
                    key={ca.course.id}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">
                        {ca.course.courseName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {ca.course.courseCode} · {ca.course.lecturer} · {ca.course.fileName}
                      </p>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-700">
                      {ca.course.className}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {ca.course.sks}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {ca.studentCount}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {ca.course.cpmks.length}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-700">
                      {cplEntries.length > 0
                        ? cplEntries
                            .map((c) => `${c.cplCode} (${c.average.toFixed(1)})`)
                            .join(' · ')
                        : '-'}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                      {ca.avgCpmkScore.toFixed(2)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {ca.avgFinalScore.toFixed(2)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      <span
                        className={
                          ca.passRate >= 80
                            ? 'text-emerald-700 font-medium'
                            : ca.passRate >= 60
                            ? 'text-amber-700 font-medium'
                            : 'text-red-700 font-medium'
                        }
                      >
                        {ca.passRate.toFixed(1)}%
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onRemoveCourse(ca.course.id)}
                        title="Hapus file kelas ini dari sesi"
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
