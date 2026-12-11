import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AnalyticsSummary } from '../types/obe';
import { getStatusLabel } from '../utils/obeAnalytics';

interface CpmkAnalyticsViewProps {
  summary: AnalyticsSummary;
  threshold: number;
}

const CPMK_SERIES_COLORS = ['#1D4ED8', '#0F766E', '#7C3AED', '#B45309', '#BE185D', '#0369A1'];

function getScoreColor(score: number, threshold: number): string {
  if (score >= threshold) return '#16A34A';
  if (score >= Math.max(0, threshold - 10)) return '#D97706';
  return '#DC2626';
}

export const CpmkAnalyticsView: React.FC<CpmkAnalyticsViewProps> = ({
  summary,
  threshold,
}) => {
  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    summary.courseAnalytics[0]?.course.id ?? ''
  );

  const activeCourseAnalytics =
    summary.courseAnalytics.find((c) => c.course.id === selectedCourseId) ??
    summary.courseAnalytics[0];

  // Collect all unique CPMK codes across filtered courses
  const allCpmkCodes = useMemo(() => {
    const set = new Set<string>();
    for (const stat of summary.allCpmkStats) set.add(stat.cpmkCode);
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
  }, [summary.allCpmkStats]);

  // Grouped comparison chart: each class on X-axis, CPMK 1..N as grouped bars
  const groupedClassData = useMemo(() => {
    return summary.courseAnalytics.map((ca) => {
      const row: Record<string, string | number> = {
        label: `${ca.course.courseCode} (${ca.course.className})`,
        fullName: `${ca.course.courseName} — Kelas ${ca.course.className}`,
      };
      for (const st of ca.cpmkStats) {
        row[st.cpmkCode] = st.average;
      }
      return row;
    });
  }, [summary.courseAnalytics]);

  return (
    <div className="space-y-6">
      {/* Grouped Bar Chart Comparing CPMK Across All Classes */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h2 className="text-base font-semibold text-slate-900 mb-1">
          Perbandingan Capaian CPMK Antar Kelas &amp; Mata Kuliah
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          Skor rata-rata setiap CPMK per kelas dibandingkan dengan garis ambang batas {threshold}
        </p>

        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={groupedClassData}
              margin={{ top: 14, right: 16, left: -12, bottom: 20 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#334155' }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
                interval={0}
                angle={groupedClassData.length > 6 ? -20 : 0}
                textAnchor={groupedClassData.length > 6 ? 'end' : 'middle'}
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
              />
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
              <ReferenceLine
                y={threshold}
                stroke="#DC2626"
                strokeDasharray="5 4"
                strokeWidth={1.5}
              />
              {allCpmkCodes.map((code, idx) => (
                <Bar
                  key={code}
                  dataKey={code}
                  fill={CPMK_SERIES_COLORS[idx % CPMK_SERIES_COLORS.length]}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={26}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Sub-Assessment Component Inspection for Selected Class */}
      {activeCourseAnalytics && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Inspeksi Komponen Penilaian &amp; CPMK
              </h2>
              <p className="text-xs text-slate-500">
                {activeCourseAnalytics.course.courseCode} ·{' '}
                {activeCourseAnalytics.course.courseName} · Kelas{' '}
                {activeCourseAnalytics.course.className} ({activeCourseAnalytics.studentCount}{' '}
                mahasiswa)
              </p>
            </div>

            <select
              value={activeCourseAnalytics.course.id}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              aria-label="Pilih kelas untuk inspeksi sub-penilaian"
              className="px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8] cursor-pointer"
            >
              {summary.courseAnalytics.map((ca) => (
                <option key={ca.course.id} value={ca.course.id}>
                  {ca.course.courseCode} - {ca.course.courseName} (Kelas {ca.course.className})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Sub-assessments horizontal bar */}
            <div className="lg:col-span-6">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">
                Rata-rata Sub-Komponen Penilaian (CBL, PJBL, Tugas, UTS, UAS)
              </h3>
              {activeCourseAnalytics.subAssessmentStats.length > 0 ? (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={activeCourseAnalytics.subAssessmentStats}
                      layout="vertical"
                      margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                      <XAxis
                        type="number"
                        domain={[0, 100]}
                        tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'JetBrains Mono' }}
                      />
                      <YAxis
                        type="category"
                        dataKey="label"
                        width={132}
                        tick={{ fontSize: 11, fill: '#334155' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          border: '1px solid #E2E8F0',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                        formatter={(v: unknown) => [`${Number(v).toFixed(2)}`, 'Rata-rata']}
                      />
                      <ReferenceLine
                        x={threshold}
                        stroke="#DC2626"
                        strokeDasharray="4 4"
                      />
                      <Bar dataKey="average" radius={[0, 4, 4, 0]} barSize={20}>
                        {activeCourseAnalytics.subAssessmentStats.map((sub) => (
                          <Cell
                            key={sub.id}
                            fill={getScoreColor(sub.average, threshold)}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="text-sm text-slate-500 py-8">
                  Tidak ada kolom sub-penilaian terpisah pada dokumen ini.
                </p>
              )}
            </div>

            {/* CPMK Breakdown Table for Selected Course */}
            <div className="lg:col-span-6">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">
                Ringkasan Statistik CPMK Kelas Terpilih
              </h3>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-3">CPMK</th>
                      <th className="py-2.5 px-2.5 text-right">Bobot</th>
                      <th className="py-2.5 px-2.5 text-right">Rata-rata</th>
                      <th className="py-2.5 px-2.5 text-right">Min / Maks</th>
                      <th className="py-2.5 px-2.5 text-right">≥ {threshold}</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeCourseAnalytics.cpmkStats.map((st) => (
                      <tr key={st.cpmkCode} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-medium text-slate-900">
                          {st.cpmkCode}
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-600">
                          {st.weight}%
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {st.average.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-xs text-slate-600">
                          {st.min.toFixed(1)} / {st.max.toFixed(1)}
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-700">
                          {st.achievementRate.toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-3 text-xs font-semibold">
                          <span
                            className={
                              st.status === 'achieved'
                                ? 'text-emerald-700'
                                : st.status === 'warning'
                                ? 'text-amber-700'
                                : 'text-red-700'
                            }
                          >
                            {getStatusLabel(st.status)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full Cross-Course CPMK Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Rekapitulasi Seluruh CPMK ({summary.allCpmkStats.length} entri)
          </h2>
          <p className="text-xs text-slate-500">
            Daftar lengkap seluruh CPMK beserta pemetaan CPL dan tingkat ketercapaiannya
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Mata Kuliah</th>
                <th className="py-3 px-3">Kelas</th>
                <th className="py-3 px-3">CPMK</th>
                <th className="py-3 px-3 text-right">Bobot MK</th>
                <th className="py-3 px-3">Pemetaan CPL</th>
                <th className="py-3 px-3 text-right">Rata-rata</th>
                <th className="py-3 px-3 text-right">Std Dev</th>
                <th className="py-3 px-3 text-right">≥ {threshold}</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {summary.allCpmkStats.map((st) => (
                <tr
                  key={`${st.courseId}_${st.cpmkCode}`}
                  className="hover:bg-slate-50/80 transition-colors"
                >
                  <td className="py-2.5 px-4">
                    <p className="font-medium text-slate-900">{st.courseName}</p>
                    <p className="text-xs text-slate-500">{st.courseCode}</p>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-700">
                    {st.className}
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-800">{st.cpmkCode}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                    {st.weight}%
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-600">
                    {st.mappedCpls.length > 0
                      ? st.mappedCpls
                          .map((m) => `${m.cplCode} (${m.weight}%)`)
                          .join(' · ')
                      : 'Belum dipetakan'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {st.average.toFixed(2)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                    {st.stdDev.toFixed(2)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                    {st.achievementRate.toFixed(1)}%
                  </td>
                  <td className="py-2.5 px-4 text-xs font-semibold">
                    <span
                      className={
                        st.status === 'achieved'
                          ? 'text-emerald-700'
                          : st.status === 'warning'
                          ? 'text-amber-700'
                          : 'text-red-700'
                      }
                    >
                      {getStatusLabel(st.status)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
