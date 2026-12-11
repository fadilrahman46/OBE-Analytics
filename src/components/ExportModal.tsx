import React, { useState } from 'react';
import { Download, FileText, X } from 'lucide-react';
import type { ReportExportOptions } from '../types/obe';

interface ExportModalProps {
  defaultInstitution: string;
  studentCount: number;
  courseCount: number;
  threshold: number;
  onClose: () => void;
  onExport: (options: ReportExportOptions) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  defaultInstitution,
  studentCount,
  courseCount,
  threshold,
  onClose,
  onExport,
}) => {
  const [options, setOptions] = useState<ReportExportOptions>({
    institution: defaultInstitution || '',
    faculty: '',
    studyProgram: '',
    semester: 'Ganjil',
    academicYear: '2025/2026',
    reviewerName: '',
    includeExecutiveSummary: true,
    includeCharts: true,
    includeMappingMatrix: true,
    includeCplCpmkTables: true,
    includeStudentTable: true,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onExport(options);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white border border-slate-200 rounded-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-[#1D4ED8]" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Ekspor Laporan Evaluasi OBE (PDF)
              </h2>
              <p className="text-xs text-slate-500">
                {courseCount} kelas · {studentCount} entri mahasiswa · Ambang batas ≥ {threshold}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog ekspor"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama Perguruan Tinggi
              </label>
              <input
                type="text"
                value={options.institution}
                onChange={(e) =>
                  setOptions((o) => ({ ...o, institution: e.target.value }))
                }
                placeholder="Contoh: Universitas PGRI Madiun"
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Fakultas (Opsional)
              </label>
              <input
                type="text"
                value={options.faculty}
                onChange={(e) =>
                  setOptions((o) => ({ ...o, faculty: e.target.value }))
                }
                placeholder="Contoh: Fakultas Teknik"
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Program Studi (Opsional)
              </label>
              <input
                type="text"
                value={options.studyProgram}
                onChange={(e) =>
                  setOptions((o) => ({ ...o, studyProgram: e.target.value }))
                }
                placeholder="Contoh: Teknik Informatika"
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Semester
              </label>
              <select
                value={options.semester}
                onChange={(e) =>
                  setOptions((o) => ({ ...o, semester: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
                <option value="Antara">Antara</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tahun Akademik
              </label>
              <input
                type="text"
                value={options.academicYear}
                onChange={(e) =>
                  setOptions((o) => ({ ...o, academicYear: e.target.value }))
                }
                placeholder="2025/2026"
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama Dosen / Kaprodi Penanggung Jawab (Opsional)
              </label>
              <input
                type="text"
                value={options.reviewerName}
                onChange={(e) =>
                  setOptions((o) => ({ ...o, reviewerName: e.target.value }))
                }
                placeholder="Ditampilkan pada kolom tanda tangan akhir laporan"
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-2">
            <p className="text-xs font-semibold text-slate-700">
              Bagian yang Disertakan dalam PDF
            </p>
            {(
              [
                ['includeExecutiveSummary', 'Ringkasan Eksekutif & Rekap per Kelas'],
                ['includeCharts', 'Grafik Visualisasi CPL, CPMK & Distribusi Huruf'],
                ['includeCplCpmkTables', 'Tabel Rekapitulasi Capaian CPL & CPMK'],
                ['includeMappingMatrix', 'Matriks Pemetaan Bobot CPMK ke CPL'],
                ['includeStudentTable', 'Daftar Capaian Nilai Tiap Mahasiswa'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={options[key]}
                  onChange={(e) =>
                    setOptions((o) => ({ ...o, [key]: e.target.checked }))
                  }
                  className="w-4 h-4 rounded border-slate-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Unduh Laporan PDF</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
