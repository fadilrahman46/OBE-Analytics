import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type { ParseFileProgress } from '../types/obe';

interface UploadZoneProps {
  onFilesSelected: (files: File[]) => void;
  progressItems: ParseFileProgress[];
  isParsing: boolean;
  onDismissProgress?: () => void;
}

export const UploadZone: React.FC<UploadZoneProps> = ({
  onFilesSelected,
  progressItems,
  isParsing,
  onDismissProgress,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const pdfs = Array.from(fileList).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (pdfs.length > 0) {
      onFilesSelected(pdfs);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  return (
    <div className="max-w-4xl mx-auto py-8 sm:py-12">
      <div className="mb-8">
        <p className="text-xs font-medium text-slate-500 mb-2">
          Kalkulator &amp; Analitik OBE · 100% Client-Side
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 mb-3">
          Unggah Daftar Nilai PDF untuk Ekstraksi CPMK &amp; CPL Otomatis
        </h1>
        <p className="text-base text-slate-600 max-w-2xl leading-relaxed">
          Pilih satu atau beberapa file PDF daftar nilai mata kuliah. Sistem akan membaca
          kolom CPMK, bobot, sub-penilaian, dan CPL secara otomatis di browser Anda, lalu
          menyajikan visualisasi capaian pembelajaran secara real-time.
        </p>
      </div>

      {/* Primary Drag-and-Drop Upload Surface */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative bg-white border-2 border-dashed rounded-xl p-10 sm:p-14 text-center transition-colors ${
          isDragging
            ? 'border-[#1D4ED8] bg-blue-50/50'
            : 'border-slate-300 hover:border-slate-400'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          multiple
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />

        <div className="w-12 h-12 mx-auto mb-5 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-[#1D4ED8]">
          {isParsing ? (
            <Loader2 className="w-6 h-6 animate-spin" />
          ) : (
            <Upload className="w-6 h-6" />
          )}
        </div>

        <h2 className="text-lg font-semibold text-slate-900 mb-1.5">
          {isParsing
            ? 'Sedang mengekstrak tabel nilai OBE dari PDF...'
            : 'Seret dan lepaskan file PDF nilai mata kuliah di sini'}
        </h2>
        <p className="text-sm text-slate-500 mb-6">
          Mendukung unggah banyak file sekaligus (multi-kelas, multi-mata kuliah, dan tabel multi-halaman)
        </p>

        <button
          type="button"
          disabled={isParsing}
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FileText className="w-4 h-4" />
          <span>Pilih File PDF</span>
        </button>

        <div className="mt-8 pt-6 border-t border-slate-100 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Diproses lokal di memori browser</span>
          </span>
          <span aria-hidden="true">·</span>
          <span>Tanpa database &amp; tanpa unggah ke server</span>
          <span aria-hidden="true">·</span>
          <span>Ambang batas awal: 60 (Standar C)</span>
        </div>
      </div>

      {/* Parsing Progress / Errors */}
      {progressItems.length > 0 && (
        <div className="mt-6 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Status Pembacaan File PDF ({progressItems.length})
            </h3>
            {!isParsing && onDismissProgress && (
              <button
                type="button"
                onClick={onDismissProgress}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Tutup
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-100">
            {progressItems.map((item) => (
              <div
                key={item.id}
                className="py-2.5 flex items-center justify-between gap-4 text-sm"
              >
                <div className="min-w-0 flex items-center gap-2.5">
                  {item.status === 'parsing' && (
                    <Loader2 className="w-4 h-4 text-[#1D4ED8] animate-spin shrink-0" />
                  )}
                  {item.status === 'success' && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  )}
                  {item.status === 'error' && (
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="font-medium text-slate-800 truncate">{item.fileName}</p>
                    {item.message && (
                      <p
                        className={`text-xs ${
                          item.status === 'error' ? 'text-red-600' : 'text-slate-500'
                        }`}
                      >
                        {item.message}
                      </p>
                    )}
                  </div>
                </div>
                {item.studentCount !== undefined && (
                  <span className="text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap shrink-0">
                    {item.studentCount} mahasiswa
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quiet 3-step workflow guide */}
      <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6 pt-6 border-t border-slate-200">
        <div>
          <p className="text-xs font-mono text-slate-400 mb-1">01</p>
          <h3 className="text-sm font-semibold text-slate-900 mb-1">
            Ekstraksi Struktur Tabel
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Membaca identitas mata kuliah, kelas, SKS, bobot tiap CPMK, sub-komponen nilai,
            dan kolom CPL langsung dari koordinat teks PDF.
          </p>
        </div>
        <div>
          <p className="text-xs font-mono text-slate-400 mb-1">02</p>
          <h3 className="text-sm font-semibold text-slate-900 mb-1">
            Matriks Mapping Editable
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Sesuaikan bobot kontribusi CPMK ke CPL atau tambahkan kode CPL baru. Seluruh
            grafik dan metrik dihitung ulang seketika.
          </p>
        </div>
        <div>
          <p className="text-xs font-mono text-slate-400 mb-1">03</p>
          <h3 className="text-sm font-semibold text-slate-900 mb-1">
            Ekspor Laporan PDF Lengkap
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Unduh laporan evaluasi A4 berisi ringkasan eksekutif, grafik capaian, matriks
            pemetaan, serta tabel CPMK, CPL, dan daftar mahasiswa.
          </p>
        </div>
      </div>
    </div>
  );
};
