import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AnalyticsSummary } from '../types/obe';
import { getStatusLabel } from '../utils/obeAnalytics';

interface CplAnalyticsViewProps {
  summary: AnalyticsSummary;
  threshold: number;
}

function getBarColor(score: number, threshold: number): string {
  if (score >= threshold) return '#16A34A';
  if (score >= Math.max(0, threshold - 10)) return '#D97706';
  return '#DC2626';
}

export const CplAnalyticsView: React.FC<CplAnalyticsViewProps> = ({
  summary,
  threshold,
}) => {
  const [selectedCplCode, setSelectedCplCode] = useState<string>(
    summary.cplAggregates[0]?.cplCode ?? ''
  );

  const activeCpl =
    summary.cplAggregates.find((c) => c.cplCode === selectedCplCode) ??
    summary.cplAggregates[0];

  if (summary.cplAggregates.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <p className="text-base font-semibold text-slate-900 mb-1">
          Belum Ada CPL yang Terpetakan
        </p>
        <p className="text-sm text-slate-500">
          Atur bobot pemetaan CPMK ke CPL pada tab Matriks Mapping untuk melihat analitik CPL.
        </p>
      </div>
    );
  }

  const radarData = summary.cplAggregates.map((c) => ({
    cpl: c.cplCode,
    rata: c.average,
    target: threshold,
  }));

  const barData = summary.cplAggregates.map((c) => ({
    cpl: c.cplCode,
    rata: c.average,
    ketercapaian: c.achievementRate,
  }));

  return (
    <div className="space-y-6">
      {/* Top Visualization Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-1">
            Perbandingan Skor &amp; Persentase Ketercapaian CPL
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Skor rata-rata CPL dibandingkan langsung terhadap ambang batas minimal {threshold}
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={barData}
                layout="vertical"
                margin={{ top: 8, right: 24, left: 10, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  tick={{ fontSize: 12, fill: '#64748B', fontFamily: 'JetBrains Mono' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                />
                <YAxis
                  type="category"
                  dataKey="cpl"
                  width={68}
                  tick={{ fontSize: 12, fill: '#0F172A', fontWeight: 600 }}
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
                    name === 'rata' ? 'Rata-rata CPL' : `Ketercapaian >= ${threshold}`,
                  ]}
                />
                <ReferenceLine
                  x={threshold}
                  stroke="#DC2626"
                  strokeDasharray="5 4"
                  strokeWidth={1.5}
                />
                <Bar dataKey="rata" radius={[0, 5, 5, 0]} barSize={26}>
                  {barData.map((entry) => (
                    <Cell key={entry.cpl} fill={getBarColor(entry.rata, threshold)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Radar Chart (when >=3 CPLs) or Attainment Rate Bar Chart */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-1">
            {summary.cplAggregates.length >= 3
              ? 'Profil Radar Capaian CPL'
              : 'Tingkat Ketercapaian Mahasiswa (%)'}
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            {summary.cplAggregates.length >= 3
              ? `Pemetaan seimbang antar CPL terhadap target minimal ${threshold}`
              : `Persentase mahasiswa yang mencapai skor CPL >= ${threshold}`}
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {summary.cplAggregates.length >= 3 ? (
                <RadarChart data={radarData} outerRadius="74%">
                  <PolarGrid stroke="#CBD5E1" />
                  <PolarAngleAxis
                    dataKey="cpl"
                    tick={{ fontSize: 12, fill: '#334155', fontWeight: 600 }}
                  />
                  <PolarRadiusAxis
                    angle={30}
                    domain={[0, 100]}
                    tick={{ fontSize: 10, fill: '#64748B', fontFamily: 'JetBrains Mono' }}
                  />
                  <Radar
                    name="Rata-rata CPL"
                    dataKey="rata"
                    stroke="#1D4ED8"
                    fill="#3B82F6"
                    fillOpacity={0.28}
                    strokeWidth={2}
                  />
                  <Radar
                    name={`Target (${threshold})`}
                    dataKey="target"
                    stroke="#DC2626"
                    fill="transparent"
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                </RadarChart>
              ) : (
                <BarChart
                  data={barData}
                  margin={{ top: 14, right: 16, left: -12, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="cpl" tick={{ fontSize: 12, fill: '#334155' }} />
                  <YAxis
                    domain={[0, 100]}
                    unit="%"
                    tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'JetBrains Mono' }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                    formatter={(v: unknown) => [`${Number(v).toFixed(1)}%`, 'Mahasiswa Tercapai']}
                  />
                  <Bar
                    dataKey="ketercapaian"
                    fill="#1D4ED8"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={54}
                  />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Detailed CPL Selector + Histogram + Contributing Courses */}
      {activeCpl && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Rincian Evaluasi {activeCpl.cplCode}
              </h2>
              <p className="text-xs text-slate-500">
                {activeCpl.contributingCourses.length} kelas penyumbang ·{' '}
                {activeCpl.totalEvaluations} total evaluasi mahasiswa ·{' '}
                <span
                  className={
                    activeCpl.status === 'achieved'
                      ? 'text-emerald-700 font-semibold'
                      : activeCpl.status === 'warning'
                      ? 'text-amber-700 font-semibold'
                      : 'text-red-700 font-semibold'
                  }
                >
                  {getStatusLabel(activeCpl.status)}
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {summary.cplAggregates.map((c) => (
                <button
                  key={c.cplCode}
                  type="button"
                  onClick={() => setSelectedCplCode(c.cplCode)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeCpl.cplCode === c.cplCode
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {c.cplCode}
                </button>
              ))}
            </div>
          </div>

          {/* Numeric stats row */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
            <div className="p-3.5 bg-slate-50 rounded-lg">
              <p className="text-xs text-slate-500">Rata-rata</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
                {activeCpl.average.toFixed(2)}
              </p>
            </div>
            <div className="p-3.5 bg-slate-50 rounded-lg">
              <p className="text-xs text-slate-500">Ketercapaian ≥ {threshold}</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
                {activeCpl.achievementRate.toFixed(1)}%
              </p>
            </div>
            <div className="p-3.5 bg-slate-50 rounded-lg">
              <p className="text-xs text-slate-500">Minimum</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
                {activeCpl.min.toFixed(2)}
              </p>
            </div>
            <div className="p-3.5 bg-slate-50 rounded-lg">
              <p className="text-xs text-slate-500">Maksimum</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
                {activeCpl.max.toFixed(2)}
              </p>
            </div>
            <div className="p-3.5 bg-slate-50 rounded-lg">
              <p className="text-xs text-slate-500">Standar Deviasi</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
                {activeCpl.stdDev.toFixed(2)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Score Histogram for Active CPL */}
            <div className="lg:col-span-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">
                Sebaran Rentang Skor {activeCpl.cplCode}
              </h3>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={activeCpl.scoreBuckets}
                    margin={{ top: 8, right: 8, left: -18, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="range" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'JetBrains Mono' }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E2E8F0',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                      formatter={(v: unknown) => [`${v} mahasiswa`, 'Jumlah']}
                    />
                    <Bar dataKey="count" fill="#1D4ED8" radius={[4, 4, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Contributing Courses Table */}
            <div className="lg:col-span-7">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">
                Kontribusi Mata Kuliah &amp; Kelas terhadap {activeCpl.cplCode}
              </h3>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-3">Mata Kuliah</th>
                      <th className="py-2.5 px-2.5">Kelas</th>
                      <th className="py-2.5 px-2.5 text-right">Mhs</th>
                      <th className="py-2.5 px-2.5 text-right">Rata-rata</th>
                      <th className="py-2.5 px-2.5 text-right">≥ {threshold}</th>
                      <th className="py-2.5 px-3">Sumber</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeCpl.contributingCourses.map((cc) => (
                      <tr key={cc.courseId} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3">
                          <p className="font-medium text-slate-900">{cc.courseName}</p>
                          <p className="text-xs text-slate-500">
                            {cc.courseCode} · {cc.sks} SKS
                          </p>
                        </td>
                        <td className="py-2.5 px-2.5 font-mono text-xs text-slate-700">
                          {cc.className}
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-700">
                          {cc.studentCount}
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {cc.average.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-700">
                          {cc.achievementRate.toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-600">
                          {cc.sourceUsed === 'pdf_raw' ? 'Asli PDF' : 'Matriks Mapping'}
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
    </div>
  );
};
