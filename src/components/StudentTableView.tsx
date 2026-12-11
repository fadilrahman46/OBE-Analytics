import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Search, X } from 'lucide-react';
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
import type {
  AnalyticsSummary,
  AttainmentStatus,
  ComputedStudentRow,
} from '../types/obe';
import {
  buildStudentCrossCourseProfile,
  getStatusLabel,
  sortCplCodes,
} from '../utils/obeAnalytics';

interface StudentTableViewProps {
  summary: AnalyticsSummary;
  threshold: number;
}

type SortKey = 'nim' | 'name' | 'courseName' | 'finalScore' | 'avgCplScore';

export const StudentTableView: React.FC<StudentTableViewProps> = ({
  summary,
  threshold,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AttainmentStatus>('all');
  const [gradeFilter, setGradeFilter] = useState<string>('all');
  const [sortKey, setSortKey] = useState<SortKey>('nim');
  const [sortAsc, setSortAsc] = useState(true);
  const [selectedNim, setSelectedNim] = useState<string | null>(null);

  const availableGrades = useMemo(
    () => summary.gradeDistribution.map((g) => g.grade),
    [summary.gradeDistribution]
  );

  const maxCpmkCount = useMemo(() => {
    let max = 0;
    for (const r of summary.studentRows) {
      const count = Object.keys(r.cpmkScores).length;
      if (count > max) max = count;
    }
    return Math.max(max, 4);
  }, [summary.studentRows]);

  const cpmkCols = useMemo(
    () => Array.from({ length: maxCpmkCount }, (_, i) => `CPMK ${i + 1}`),
    [maxCpmkCount]
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = summary.studentRows.filter((row) => {
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (gradeFilter !== 'all' && row.letterGrade !== gradeFilter) return false;
      if (q) {
        const hay = `${row.nim} ${row.name} ${row.courseCode} ${row.courseName} ${row.className}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'nim') cmp = a.nim.localeCompare(b.nim, 'id');
      else if (sortKey === 'name') cmp = a.name.localeCompare(b.name, 'id');
      else if (sortKey === 'courseName')
        cmp = `${a.courseName} ${a.className}`.localeCompare(
          `${b.courseName} ${b.className}`,
          'id'
        );
      else if (sortKey === 'finalScore') cmp = a.finalScore - b.finalScore;
      else if (sortKey === 'avgCplScore') cmp = a.avgCplScore - b.avgCplScore;
      return sortAsc ? cmp : -cmp;
    });

    return list;
  }, [summary.studentRows, searchQuery, statusFilter, gradeFilter, sortKey, sortAsc]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(key === 'nim' || key === 'name' || key === 'courseName');
    }
  };

  const selectedProfile = useMemo(() => {
    if (!selectedNim) return null;
    return buildStudentCrossCourseProfile(selectedNim, summary.studentRows);
  }, [selectedNim, summary.studentRows]);

  return (
    <div className="space-y-4">
      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari NIM, nama mahasiswa, atau mata kuliah..."
            className="w-full pl-9 pr-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Status segmented control */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'achieved', label: 'Tercapai' },
                { id: 'warning', label: 'Perhatian' },
                { id: 'unachieved', label: 'Belum Tercapai' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            aria-label="Filter nilai huruf"
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8] cursor-pointer"
          >
            <option value="all">Semua Huruf</option>
            {availableGrades.map((g) => (
              <option key={g} value={g}>
                Huruf {g}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* High-density Student Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4 text-xs text-slate-500">
          <span>
            Menampilkan <strong className="font-mono text-slate-800">{filteredRows.length}</strong>{' '}
            dari <strong className="font-mono text-slate-800">{summary.studentRows.length}</strong>{' '}
            entri nilai mahasiswa
          </span>
          <span>Klik baris mahasiswa untuk melihat rincian capaian lintas mata kuliah</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleSort('nim')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    <span>NIM</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3">
                  <button
                    type="button"
                    onClick={() => handleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    <span>Nama Mahasiswa</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3">
                  <button
                    type="button"
                    onClick={() => handleSort('courseName')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    <span>Mata Kuliah / Kelas</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                {cpmkCols.map((c) => (
                  <th key={c} className="py-3 px-2.5 text-right whitespace-nowrap">
                    {c}
                  </th>
                ))}
                <th className="py-3 px-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('finalScore')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    <span>Akhir</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-2 text-center">Huruf</th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('avgCplScore')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    <span>Capaian CPL</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={cpmkCols.length + 7}
                    className="py-10 text-center text-sm text-slate-500"
                  >
                    Tidak ada data mahasiswa yang sesuai dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row: ComputedStudentRow) => {
                  const cplEntries = Object.entries(row.computedCplScores);
                  return (
                    <tr
                      key={row.rowKey}
                      onClick={() => setSelectedNim(row.nim)}
                      className="hover:bg-blue-50/40 transition-colors cursor-pointer"
                    >
                      <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        {row.nim}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900 min-w-[160px]">
                        {row.name}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap">
                        {row.courseCode} · Kelas {row.className}
                      </td>
                      {cpmkCols.map((code) => {
                        const val = row.cpmkScores[code];
                        return (
                          <td
                            key={code}
                            className={`py-2.5 px-2.5 text-right font-mono tabular-nums text-xs ${
                              val === undefined
                                ? 'text-slate-300'
                                : val < threshold
                                ? 'text-red-700 font-medium'
                                : 'text-slate-700'
                            }`}
                          >
                            {val !== undefined ? val.toFixed(1) : '-'}
                          </td>
                        );
                      })}
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {row.finalScore.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-2 text-center font-semibold text-xs text-slate-800">
                        {row.letterGrade}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-800 whitespace-nowrap">
                        {cplEntries.length > 0
                          ? cplEntries
                              .map(([k, v]) => `${k}: ${v.toFixed(1)}`)
                              .join(' · ')
                          : row.avgCplScore.toFixed(1)}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-semibold whitespace-nowrap">
                        <span
                          className={
                            row.status === 'achieved'
                              ? 'text-emerald-700'
                              : row.status === 'warning'
                              ? 'text-amber-700'
                              : 'text-red-700'
                          }
                        >
                          {getStatusLabel(row.status)}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Student Detail Slide-Over Drawer */}
      {selectedProfile && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/35 flex justify-end"
          onClick={() => setSelectedNim(null)}
        >
          <div
            className="w-full max-w-xl bg-white h-full border-l border-slate-200 overflow-y-auto p-6 space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <p className="text-xs font-mono text-slate-500">{selectedProfile.nim}</p>
                <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                  {selectedProfile.name}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Tercatat pada {selectedProfile.courses.length} kelas mata kuliah · Rata-rata
                  Nilai Akhir:{' '}
                  <strong className="font-mono text-slate-800">
                    {selectedProfile.overallAvgScore.toFixed(2)}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNim(null)}
                aria-label="Tutup detail mahasiswa"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Individual CPL Profile Chart */}
            {Object.keys(selectedProfile.cplAverages).length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-3">
                  Profil Rata-rata CPL Mahasiswa
                </h3>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={sortCplCodes(Object.keys(selectedProfile.cplAverages)).map(
                        (code) => ({
                          cpl: code,
                          skor: selectedProfile.cplAverages[code],
                        })
                      )}
                      margin={{ top: 8, right: 16, left: -16, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="cpl" tick={{ fontSize: 12, fill: '#334155' }} />
                      <YAxis
                        domain={[0, 100]}
                        tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'JetBrains Mono' }}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          border: '1px solid #E2E8F0',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                      <ReferenceLine y={threshold} stroke="#DC2626" strokeDasharray="4 4" />
                      <Bar dataKey="skor" radius={[4, 4, 0, 0]} maxBarSize={44}>
                        {sortCplCodes(Object.keys(selectedProfile.cplAverages)).map(
                          (code) => {
                            const val = selectedProfile.cplAverages[code];
                            const fill =
                              val >= threshold
                                ? '#16A34A'
                                : val >= threshold - 10
                                ? '#D97706'
                                : '#DC2626';
                            return <Cell key={code} fill={fill} />;
                          }
                        )}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Per-course breakdown */}
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-slate-900">
                Rincian Nilai per Mata Kuliah
              </h3>
              {selectedProfile.courses.map((courseRow) => (
                <div
                  key={courseRow.rowKey}
                  className="border border-slate-200 rounded-lg p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-900 text-sm">
                        {courseRow.courseName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {courseRow.courseCode} · Kelas {courseRow.className} · {courseRow.sks} SKS
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold font-mono tabular-nums text-slate-900">
                        {courseRow.finalScore.toFixed(2)} ({courseRow.letterGrade})
                      </p>
                      <p
                        className={`text-xs font-semibold ${
                          courseRow.status === 'achieved'
                            ? 'text-emerald-700'
                            : courseRow.status === 'warning'
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }`}
                      >
                        {getStatusLabel(courseRow.status)}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100">
                    {Object.entries(courseRow.cpmkScores).map(([code, val]) => (
                      <div key={code} className="bg-slate-50 rounded px-2.5 py-2">
                        <p className="text-[11px] text-slate-500">{code}</p>
                        <p
                          className={`text-sm font-mono tabular-nums font-semibold ${
                            val < threshold ? 'text-red-700' : 'text-slate-900'
                          }`}
                        >
                          {val.toFixed(1)}
                        </p>
                      </div>
                    ))}
                  </div>

                  {Object.keys(courseRow.computedCplScores).length > 0 && (
                    <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                      {Object.entries(courseRow.computedCplScores).map(([cpl, val]) => (
                        <span key={cpl} className="text-slate-600">
                          {cpl}:{' '}
                          <strong className="font-mono tabular-nums text-slate-900">
                            {val.toFixed(2)}
                          </strong>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
