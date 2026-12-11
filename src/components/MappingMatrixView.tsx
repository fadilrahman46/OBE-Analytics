import React, { useState } from 'react';
import { Copy, Info, Plus, RotateCcw, SlidersHorizontal, Trash2 } from 'lucide-react';
import type {
  AnalyticsSummary,
  CourseDataset,
  CplSourceMode,
  MappingStore,
} from '../types/obe';
import { sortCplCodes } from '../utils/obeAnalytics';

interface MappingMatrixViewProps {
  courses: CourseDataset[];
  mappingStore: MappingStore;
  summary: AnalyticsSummary;
  threshold: number;
  onUpdateWeight: (
    courseId: string,
    cpmkCode: string,
    cplCode: string,
    weight: number
  ) => void;
  onAddCplToCourse: (courseId: string, cplCode: string) => void;
  onRemoveCplFromCourse: (courseId: string, cplCode: string) => void;
  onChangeSourceMode: (courseId: string, mode: CplSourceMode) => void;
  onNormalizeCplColumn: (courseId: string, cplCode: string) => void;
  onResetCourseMapping: (courseId: string) => void;
  onApplyToSameCourseCode: (sourceCourseId: string) => void;
}

export const MappingMatrixView: React.FC<MappingMatrixViewProps> = ({
  courses,
  mappingStore,
  summary,
  threshold,
  onUpdateWeight,
  onAddCplToCourse,
  onRemoveCplFromCourse,
  onChangeSourceMode,
  onNormalizeCplColumn,
  onResetCourseMapping,
  onApplyToSameCourseCode,
}) => {
  const [selectedCourseId, setSelectedCourseId] = useState<string>(courses[0]?.id ?? '');
  const [newCplInput, setNewCplInput] = useState('');
  const [copyToast, setCopyToast] = useState<string | null>(null);

  const activeCourse =
    courses.find((c) => c.id === selectedCourseId) ?? courses[0];

  if (!activeCourse) return null;

  const config = mappingStore.byCourse[activeCourse.id];
  const courseAnalytics = summary.courseAnalytics.find(
    (ca) => ca.course.id === activeCourse.id
  );

  const activeCpls = sortCplCodes(config?.cplCodes ?? []);
  const parallelCount = courses.filter(
    (c) =>
      c.courseCode === activeCourse.courseCode &&
      c.courseName === activeCourse.courseName &&
      c.id !== activeCourse.id
  ).length;

  const canUsePdfRaw =
    activeCourse.detectedCpls.some((d) => !d.isClipped);

  const handleAddCpl = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newCplInput.trim().toUpperCase();
    if (!cleaned) return;
    const formatted = /^\d+$/.test(cleaned)
      ? `CPL ${cleaned}`
      : cleaned.replace(/^CPL\s*/i, 'CPL ');
    onAddCplToCourse(activeCourse.id, formatted);
    setNewCplInput('');
  };

  const quickCplSuggestions = ['CPL 1', 'CPL 2', 'CPL 3', 'CPL 4', 'CPL 5', 'CPL 6', 'CPL 7', 'CPL 8', 'CPL 9', 'CPL 10'].filter(
    (code) => !activeCpls.includes(code)
  );

  const handleCopyParallel = () => {
    onApplyToSameCourseCode(activeCourse.id);
    setCopyToast(
      `Matriks pemetaan berhasil disalin ke ${parallelCount} kelas paralel ${activeCourse.courseCode}.`
    );
    window.setTimeout(() => setCopyToast(null), 3500);
  };

  return (
    <div className="space-y-6">
      {/* Course selector strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Matriks Pemetaan CPMK ke CPL (Real-Time)
            </h2>
            <p className="text-xs text-slate-500">
              Ubah bobot kontribusi CPMK ke CPL di bawah; seluruh grafik, KPI, dan tabel
              mahasiswa akan diperbarui otomatis.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {parallelCount > 0 && (
              <button
                type="button"
                onClick={handleCopyParallel}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Salin ke {parallelCount} Kelas Paralel</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onResetCourseMapping(activeCourse.id)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Default PDF</span>
            </button>
          </div>
        </div>

        {copyToast && (
          <div className="mb-4 px-3.5 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-medium text-emerald-800">
            {copyToast}
          </div>
        )}

        {/* Course Selector Buttons */}
        <div className="flex flex-wrap gap-1.5 p-1.5 bg-slate-100 rounded-lg">
          {courses.map((course) => {
            const isActive = course.id === activeCourse.id;
            return (
              <button
                key={course.id}
                type="button"
                onClick={() => setSelectedCourseId(course.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {course.courseCode} · Kelas {course.className}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Course Mapping Editor */}
      {config && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                {activeCourse.courseCode} — {activeCourse.courseName} (Kelas{' '}
                {activeCourse.className})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeCourse.lecturer} · {activeCourse.sks} SKS ·{' '}
                {activeCourse.students.length} mahasiswa · File: {activeCourse.fileName}
              </p>
            </div>

            {/* Source Mode Toggle */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => onChangeSourceMode(activeCourse.id, 'matrix')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  config.sourceMode === 'matrix'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Hitung dari Matriks
              </button>
              <button
                type="button"
                disabled={!canUsePdfRaw}
                onClick={() => onChangeSourceMode(activeCourse.id, 'pdf_raw')}
                title={
                  canUsePdfRaw
                    ? 'Gunakan angka CPL mentah yang tercetak di kolom kanan PDF'
                    : 'Kolom CPL di PDF terpotong margin cetak sehingga hanya mode Matriks yang tersedia'
                }
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  !canUsePdfRaw
                    ? 'text-slate-400 cursor-not-allowed'
                    : config.sourceMode === 'pdf_raw'
                    ? 'bg-white text-slate-900 shadow-sm cursor-pointer'
                    : 'text-slate-600 hover:text-slate-900 cursor-pointer'
                }`}
              >
                Nilai CPL Asli PDF
              </button>
            </div>
          </div>

          {/* Informational notices */}
          {activeCourse.hasClippedCpl && (
            <div className="flex items-start gap-2.5 text-xs text-amber-900 bg-amber-50/70 border border-amber-200 rounded-lg px-3.5 py-2.5">
              <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p>
                Kolom CPL pada file PDF ini terpotong di tepi kanan halaman cetak. Mode{' '}
                <strong>Hitung dari Matriks</strong> digunakan agar nilai CPL terhitung
                akurat dari seluruh nilai CPMK. Anda dapat mengubah kode CPL atau bobotnya
                di tabel berikut.
              </p>
            </div>
          )}

          {activeCourse.inferredMappingFromPdf && !activeCourse.hasClippedCpl && (
            <div className="flex items-start gap-2.5 text-xs text-blue-900 bg-blue-50/70 border border-blue-200 rounded-lg px-3.5 py-2.5">
              <Info className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" />
              <p>
                Bobot kontribusi CPMK terhadap CPL terdeteksi berbeda dari bobot Nilai Akhir
                dan telah dikalibrasi otomatis mengikuti rumus CPL pada PDF. Anda tetap dapat
                menyesuaikan bobot atau menambah CPL lain sesuai RPS.
              </p>
            </div>
          )}

          {/* Add CPL Control */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <form onSubmit={handleAddCpl} className="flex items-center gap-2">
              <input
                type="text"
                value={newCplInput}
                onChange={(e) => setNewCplInput(e.target.value)}
                placeholder="Tambah CPL (mis. CPL 5)"
                className="w-48 px-3 py-1.5 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah CPL</span>
              </button>
            </form>

            {quickCplSuggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                <span>Tambah cepat:</span>
                {quickCplSuggestions.slice(0, 5).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => onAddCplToCourse(activeCourse.id, code)}
                    className="px-2 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors cursor-pointer"
                  >
                    + {code}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Interactive Weight Matrix Table */}
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                  <th className="py-3 px-4 min-w-[200px]">CPMK &amp; Komponen</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Bobot MK</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Rata CPMK</th>
                  {activeCpls.map((cplCode) => (
                    <th key={cplCode} className="py-3 px-3 min-w-[140px]">
                      <div className="flex items-center justify-between gap-2">
                        <span>{cplCode} (%)</span>
                        {activeCpls.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onRemoveCplFromCourse(activeCourse.id, cplCode)}
                            title={`Hapus ${cplCode} dari mata kuliah ini`}
                            className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeCourse.cpmks.map((cpmk) => {
                  const stat = courseAnalytics?.cpmkStats.find(
                    (s) => s.cpmkCode === cpmk.code
                  );
                  return (
                    <tr key={cpmk.code} className="hover:bg-slate-50/50">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{cpmk.code}</p>
                        <p className="text-xs text-slate-500">
                          {cpmk.subAssessments.map((s) => s.label).join(' · ') ||
                            'Penilaian langsung'}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                        {cpmk.weight}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                        {stat ? stat.average.toFixed(2) : '-'}
                      </td>
                      {activeCpls.map((cplCode) => {
                        const weightVal = config.weights[cpmk.code]?.[cplCode] ?? 0;
                        return (
                          <td key={cplCode} className="py-2.5 px-3">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step={1}
                                disabled={config.sourceMode === 'pdf_raw'}
                                value={weightVal}
                                onChange={(e) => {
                                  const raw = parseFloat(e.target.value);
                                  onUpdateWeight(
                                    activeCourse.id,
                                    cpmk.code,
                                    cplCode,
                                    Number.isFinite(raw)
                                      ? Math.max(0, Math.min(100, raw))
                                      : 0
                                  );
                                }}
                                aria-label={`Bobot ${cpmk.code} ke ${cplCode}`}
                                className="w-20 px-2.5 py-1.5 text-right text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8] disabled:bg-slate-100 disabled:text-slate-400"
                              />
                              <span className="text-xs text-slate-400">%</span>
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                {/* Column weight total + normalize */}
                <tr className="bg-slate-50 border-t border-slate-200 text-xs">
                  <td colSpan={3} className="py-3 px-4 font-semibold text-slate-700">
                    Total Bobot Kontribusi &amp; Normalisasi
                  </td>
                  {activeCpls.map((cplCode) => {
                    const colSum = activeCourse.cpmks.reduce(
                      (acc, c) => acc + (config.weights[c.code]?.[cplCode] ?? 0),
                      0
                    );
                    const isExact = Math.abs(colSum - 100) < 0.01;
                    return (
                      <td key={cplCode} className="py-3 px-3">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-mono tabular-nums font-semibold ${
                              colSum === 0
                                ? 'text-slate-400'
                                : isExact
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {colSum}%
                          </span>
                          {colSum > 0 && !isExact && config.sourceMode === 'matrix' && (
                            <button
                              type="button"
                              onClick={() =>
                                onNormalizeCplColumn(activeCourse.id, cplCode)
                              }
                              title="Skalakan bobot kolom ini agar tepat 100%"
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8] hover:underline cursor-pointer"
                            >
                              <SlidersHorizontal className="w-3 h-3" />
                              <span>Normalisasi</span>
                            </button>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>

                {/* Real-time Computed CPL Preview Row */}
                <tr className="bg-white border-t border-slate-200 text-xs">
                  <td colSpan={3} className="py-3 px-4 font-semibold text-slate-900">
                    Hasil Capaian CPL Real-Time (Ambang Batas ≥ {threshold})
                  </td>
                  {activeCpls.map((cplCode) => {
                    const st = courseAnalytics?.cplStats[cplCode];
                    return (
                      <td key={cplCode} className="py-3 px-3">
                        {st ? (
                          <div>
                            <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                              {st.average.toFixed(2)}
                            </span>
                            <span className="ml-2 text-slate-500 font-mono tabular-nums">
                              ({st.achievementRate.toFixed(0)}% ≥ {threshold})
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400">Belum berbobot</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            </table>
          </div>

          <p className="text-xs text-slate-500">
            Rumus kalkulasi matriks:{' '}
            <span className="font-mono text-slate-700">
              Skor CPL = Σ(Skor CPMK × Bobot CPMK→CPL) / Σ(Bobot CPMK→CPL)
            </span>
            . Jika total bobot bukan 100%, sistem tetap melakukan pembagian proporsional
            otomatis terhadap total bobot aktif.
          </p>
        </div>
      )}
    </div>
  );
};
