/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Download,
  FilePlus2,
  GitBranch,
  LayoutDashboard,
  Layers,
  Menu,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  CourseDataset,
  CourseMappingConfig,
  CplSourceMode,
  MappingStore,
  NavTab,
  ParseFileProgress,
  ReportExportOptions,
} from './types/obe';
import { parseObePdfFile } from './utils/pdfParser';
import {
  buildDefaultMappingForCourse,
  computeAnalytics,
  sortCplCodes,
} from './utils/obeAnalytics';
import { exportObeReportPdf } from './utils/pdfExporter';
import { UploadZone } from './components/UploadZone';
import { OverviewDashboard } from './components/OverviewDashboard';
import { CplAnalyticsView } from './components/CplAnalyticsView';
import { CpmkAnalyticsView } from './components/CpmkAnalyticsView';
import { MappingMatrixView } from './components/MappingMatrixView';
import { StudentTableView } from './components/StudentTableView';
import { ExportModal } from './components/ExportModal';

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Dashboard Eksekutif', icon: LayoutDashboard },
  { id: 'cpl', label: 'Analitik CPL', icon: BarChart3 },
  { id: 'cpmk', label: 'Analitik CPMK', icon: Layers },
  { id: 'mapping', label: 'Matriks Mapping', icon: GitBranch },
  { id: 'students', label: 'Daftar Mahasiswa', icon: Users },
];

export default function App() {
  const [courses, setCourses] = useState<CourseDataset[]>([]);
  const [mappingStore, setMappingStore] = useState<MappingStore>({
    allCplCodes: [],
    byCourse: {},
  });
  const [defaultMappingsByCourse, setDefaultMappingsByCourse] = useState<
    Record<string, CourseMappingConfig>
  >({});

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [threshold, setThreshold] = useState<number>(60);
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [classFilter, setClassFilter] = useState<string>('all');

  const [isParsing, setIsParsing] = useState(false);
  const [progressItems, setProgressItems] = useState<ParseFileProgress[]>([]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const quickUploadRef = useRef<HTMLInputElement | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 4000);
  };

  const handleFilesSelected = async (files: File[]) => {
    if (files.length === 0) return;
    setIsParsing(true);

    const initialProgress: ParseFileProgress[] = files.map((file, idx) => ({
      id: `${Date.now()}_${idx}_${file.name}`,
      fileName: file.name,
      status: 'parsing',
      message: 'Membaca koordinat tabel PDF...',
    }));
    setProgressItems(initialProgress);

    const parsedCourses: CourseDataset[] = [];
    const parsedMappings: Record<string, CourseMappingConfig> = {};

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const progId = initialProgress[i].id;
      try {
        const { dataset, defaultMapping } = await parseObePdfFile(file);
        parsedCourses.push(dataset);
        parsedMappings[dataset.id] = defaultMapping;

        setProgressItems((prev) =>
          prev.map((item) =>
            item.id === progId
              ? {
                  ...item,
                  status: 'success',
                  courseLabel: `${dataset.courseCode} - ${dataset.courseName} (Kelas ${dataset.className})`,
                  studentCount: dataset.students.length,
                  message: `${dataset.courseCode} · ${dataset.courseName} · Kelas ${dataset.className} · ${dataset.cpmks.length} CPMK`,
                }
              : item
          )
        );
      } catch (err) {
        const errMsg =
          err instanceof Error ? err.message : 'Gagal membaca struktur file PDF.';
        setProgressItems((prev) =>
          prev.map((item) =>
            item.id === progId
              ? {
                  ...item,
                  status: 'error',
                  message: errMsg,
                }
              : item
          )
        );
      }
    }

    if (parsedCourses.length > 0) {
      // Reconcile courses whose CPL header was clipped without a number (e.g. "C")
      // against sibling classes with the same courseCode that have a known CPL code
      const allKnownCourses = [...courses, ...parsedCourses];
      const allKnownMappings: Record<string, CourseMappingConfig> = {
        ...mappingStore.byCourse,
        ...parsedMappings,
      };

      for (const ds of parsedCourses) {
        const hasNumberlessClippedCpl =
          ds.detectedCpls.length === 1 &&
          ds.detectedCpls[0].isClipped &&
          !/\d/.test(ds.detectedCpls[0].rawHeader);

        if (hasNumberlessClippedCpl) {
          const sibling = allKnownCourses.find(
            (other) =>
              other.id !== ds.id &&
              other.courseCode === ds.courseCode &&
              other.detectedCpls.some((d) => /\d/.test(d.rawHeader))
          );
          if (sibling && allKnownMappings[sibling.id]) {
            const sibCfg = allKnownMappings[sibling.id];
            const reconciledWeights: Record<string, Record<string, number>> = {};
            for (const cpmk of ds.cpmks) {
              reconciledWeights[cpmk.code] = { ...(sibCfg.weights[cpmk.code] || {}) };
            }
            parsedMappings[ds.id] = {
              courseId: ds.id,
              cplCodes: [...sibCfg.cplCodes],
              weights: reconciledWeights,
              sourceMode: 'matrix',
            };
          }
        }
      }

      const finalNewCpls = Object.values(parsedMappings).flatMap((m) => m.cplCodes);

      setCourses((prev) => [...prev, ...parsedCourses]);
      setMappingStore((prev) => ({
        allCplCodes: sortCplCodes([...prev.allCplCodes, ...finalNewCpls]),
        byCourse: { ...prev.byCourse, ...parsedMappings },
      }));
      setDefaultMappingsByCourse((prev) => ({ ...prev, ...parsedMappings }));
      showToast(
        `${parsedCourses.length} file PDF berhasil diekstrak secara lokal di browser.`
      );
    }

    setIsParsing(false);
  };

  const handleRemoveCourse = (courseId: string) => {
    setCourses((prev) => prev.filter((c) => c.id !== courseId));
    setMappingStore((prev) => {
      const nextByCourse = { ...prev.byCourse };
      delete nextByCourse[courseId];
      const remainingCpls = Object.values(nextByCourse).flatMap((m) => m.cplCodes);
      return {
        allCplCodes: sortCplCodes(remainingCpls),
        byCourse: nextByCourse,
      };
    });
    setDefaultMappingsByCourse((prev) => {
      const next = { ...prev };
      delete next[courseId];
      return next;
    });
  };

  const handleClearSession = () => {
    setCourses([]);
    setMappingStore({ allCplCodes: [], byCourse: {} });
    setDefaultMappingsByCourse({});
    setCourseFilter('all');
    setClassFilter('all');
    setProgressItems([]);
    setConfirmResetOpen(false);
    setActiveTab('overview');
    showToast('Seluruh data sesi telah dibersihkan dari memori browser.');
  };

  // Mapping matrix mutation handlers
  const handleUpdateWeight = (
    courseId: string,
    cpmkCode: string,
    cplCode: string,
    weight: number
  ) => {
    setMappingStore((prev) => {
      const cfg = prev.byCourse[courseId];
      if (!cfg) return prev;
      return {
        ...prev,
        byCourse: {
          ...prev.byCourse,
          [courseId]: {
            ...cfg,
            weights: {
              ...cfg.weights,
              [cpmkCode]: {
                ...(cfg.weights[cpmkCode] || {}),
                [cplCode]: weight,
              },
            },
          },
        },
      };
    });
  };

  const handleAddCplToCourse = (courseId: string, cplCode: string) => {
    const course = courses.find((c) => c.id === courseId);
    if (!course) return;
    setMappingStore((prev) => {
      const cfg = prev.byCourse[courseId] ?? buildDefaultMappingForCourse(course);
      if (cfg.cplCodes.includes(cplCode)) return prev;
      const nextWeights = { ...cfg.weights };
      for (const cpmk of course.cpmks) {
        nextWeights[cpmk.code] = {
          ...(nextWeights[cpmk.code] || {}),
          [cplCode]: 0,
        };
      }
      return {
        allCplCodes: sortCplCodes([...prev.allCplCodes, cplCode]),
        byCourse: {
          ...prev.byCourse,
          [courseId]: {
            ...cfg,
            cplCodes: sortCplCodes([...cfg.cplCodes, cplCode]),
            weights: nextWeights,
          },
        },
      };
    });
  };

  const handleRemoveCplFromCourse = (courseId: string, cplCode: string) => {
    setMappingStore((prev) => {
      const cfg = prev.byCourse[courseId];
      if (!cfg || cfg.cplCodes.length <= 1) return prev;
      const nextCpls = cfg.cplCodes.filter((c) => c !== cplCode);
      const nextWeights: Record<string, Record<string, number>> = {};
      for (const [cpmk, map] of Object.entries(cfg.weights)) {
        const clone = { ...map };
        delete clone[cplCode];
        nextWeights[cpmk] = clone;
      }
      const nextByCourse = {
        ...prev.byCourse,
        [courseId]: {
          ...cfg,
          cplCodes: nextCpls,
          weights: nextWeights,
        },
      };
      const allCplCodes = sortCplCodes(
        Object.values(nextByCourse).flatMap((m) => m.cplCodes)
      );
      return { allCplCodes, byCourse: nextByCourse };
    });
  };

  const handleChangeSourceMode = (courseId: string, mode: CplSourceMode) => {
    setMappingStore((prev) => {
      const cfg = prev.byCourse[courseId];
      if (!cfg) return prev;
      return {
        ...prev,
        byCourse: {
          ...prev.byCourse,
          [courseId]: { ...cfg, sourceMode: mode },
        },
      };
    });
  };

  const handleNormalizeCplColumn = (courseId: string, cplCode: string) => {
    const course = courses.find((c) => c.id === courseId);
    if (!course) return;
    setMappingStore((prev) => {
      const cfg = prev.byCourse[courseId];
      if (!cfg) return prev;
      const total = course.cpmks.reduce(
        (acc, c) => acc + (cfg.weights[c.code]?.[cplCode] ?? 0),
        0
      );
      if (total <= 0) return prev;

      const scaled = course.cpmks.map((c) =>
        Math.round(((cfg.weights[c.code]?.[cplCode] ?? 0) / total) * 100)
      );
      const sumScaled = scaled.reduce((a, b) => a + b, 0);
      if (sumScaled !== 100) {
        const maxIdx = scaled.indexOf(Math.max(...scaled));
        scaled[maxIdx] += 100 - sumScaled;
      }

      const nextWeights = { ...cfg.weights };
      course.cpmks.forEach((c, idx) => {
        nextWeights[c.code] = {
          ...(nextWeights[c.code] || {}),
          [cplCode]: scaled[idx],
        };
      });

      return {
        ...prev,
        byCourse: {
          ...prev.byCourse,
          [courseId]: { ...cfg, weights: nextWeights },
        },
      };
    });
  };

  const handleResetCourseMapping = (courseId: string) => {
    const course = courses.find((c) => c.id === courseId);
    if (!course) return;
    const original =
      defaultMappingsByCourse[courseId] ?? buildDefaultMappingForCourse(course);
    setMappingStore((prev) => {
      const nextByCourse = {
        ...prev.byCourse,
        [courseId]: {
          ...original,
          cplCodes: [...original.cplCodes],
          weights: JSON.parse(JSON.stringify(original.weights)),
        },
      };
      return {
        allCplCodes: sortCplCodes(
          Object.values(nextByCourse).flatMap((m) => m.cplCodes)
        ),
        byCourse: nextByCourse,
      };
    });
  };

  const handleApplyToSameCourseCode = (sourceCourseId: string) => {
    const srcCourse = courses.find((c) => c.id === sourceCourseId);
    const srcCfg = mappingStore.byCourse[sourceCourseId];
    if (!srcCourse || !srcCfg) return;

    const siblings = courses.filter(
      (c) =>
        c.courseCode === srcCourse.courseCode &&
        c.courseName === srcCourse.courseName &&
        c.id !== srcCourse.id
    );
    if (siblings.length === 0) return;

    setMappingStore((prev) => {
      const nextByCourse = { ...prev.byCourse };
      for (const sib of siblings) {
        const clonedWeights: Record<string, Record<string, number>> = {};
        for (const cpmk of sib.cpmks) {
          clonedWeights[cpmk.code] = { ...(srcCfg.weights[cpmk.code] || {}) };
        }
        nextByCourse[sib.id] = {
          courseId: sib.id,
          cplCodes: [...srcCfg.cplCodes],
          weights: clonedWeights,
          sourceMode: sib.hasClippedCpl ? 'matrix' : srcCfg.sourceMode,
        };
      }
      return {
        allCplCodes: sortCplCodes(
          Object.values(nextByCourse).flatMap((m) => m.cplCodes)
        ),
        byCourse: nextByCourse,
      };
    });
  };

  // Global course & class filter options
  const uniqueCourseNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of courses) {
      const key = `${c.courseCode} — ${c.courseName}`;
      map.set(key, key);
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'id'));
  }, [courses]);

  const availableClasses = useMemo(() => {
    const subset =
      courseFilter === 'all'
        ? courses
        : courses.filter((c) => `${c.courseCode} — ${c.courseName}` === courseFilter);
    return Array.from(new Set(subset.map((c) => c.className))).sort((a, b) =>
      a.localeCompare(b, 'id')
    );
  }, [courses, courseFilter]);

  const filteredCourses = useMemo(() => {
    return courses.filter((c) => {
      if (
        courseFilter !== 'all' &&
        `${c.courseCode} — ${c.courseName}` !== courseFilter
      ) {
        return false;
      }
      if (classFilter !== 'all' && c.className !== classFilter) {
        return false;
      }
      return true;
    });
  }, [courses, courseFilter, classFilter]);

  const summary = useMemo(
    () => computeAnalytics(filteredCourses, mappingStore, threshold),
    [filteredCourses, mappingStore, threshold]
  );

  const handleExportPdf = (exportOptions: ReportExportOptions) => {
    exportObeReportPdf(summary, filteredCourses, mappingStore, threshold, exportOptions);
    showToast('Laporan evaluasi OBE (PDF) berhasil dibuat dan diunduh.');
  };

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];
  const hasData = courses.length > 0;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex">
      {/* Hidden multi-PDF input for quick adding files from any view */}
      <input
        ref={quickUploadRef}
        type="file"
        accept=".pdf,application/pdf"
        multiple
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleFilesSelected(Array.from(e.target.files));
          }
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            OBE Analytics
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const disabled = !hasData && item.id !== 'overview';
            return (
              <button
                key={item.id}
                type="button"
                disabled={disabled}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-blue-50 text-[#1D4ED8]'
                    : disabled
                    ? 'text-slate-300 cursor-not-allowed'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer: Loaded session summary & privacy note */}
        <div className="p-4 border-t border-slate-200 space-y-3">
          {hasData && (
            <div className="text-xs text-slate-600 space-y-1">
              <div className="flex items-center justify-between">
                <span>Dokumen PDF</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {courses.length}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Mahasiswa unik</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {summary.uniqueStudentCount}
                </span>
              </div>
              <button
                type="button"
                onClick={() => quickUploadRef.current?.click()}
                className="mt-2 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>Tambah File PDF</span>
              </button>
            </div>
          )}

          <div className="flex items-start gap-2 text-[11px] text-slate-500 leading-snug">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              Pemrosesan 100% di browser. Data nilai tidak pernah disimpan ke database atau
              server.
            </span>
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 lg:hidden flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-64 bg-white h-full border-r border-slate-200 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
                OBE Analytics
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                const disabled = !hasData && item.id !== 'overview';
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-blue-50 text-[#1D4ED8]'
                        : disabled
                        ? 'text-slate-300 cursor-not-allowed'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Strict 1-Row SaaS Top Bar: Breadcrumb Left + 1 Primary Action Right */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka navigasi"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                OBE Analytics
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {hasData ? activeNavMeta.label : 'Unggah Daftar Nilai PDF'}
              </span>
            </div>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              disabled={!hasData || filteredCourses.length === 0}
              onClick={() => setExportModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-400 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              <Download className="w-4 h-4" />
              <span>Ekspor Laporan PDF</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto space-y-6">
          {/* Toast feedback */}
          {toastMessage && (
            <div className="bg-slate-900 text-white text-xs font-medium px-4 py-3 rounded-lg flex items-center justify-between gap-4">
              <span>{toastMessage}</span>
              <button
                type="button"
                onClick={() => setToastMessage(null)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}

          {/* Workspace Control Toolbar when Data is Loaded */}
          {hasData && (
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-4">
              {/* Left: Global Filters */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="course-filter"
                    className="text-xs font-medium text-slate-500 whitespace-nowrap"
                  >
                    Mata Kuliah
                  </label>
                  <select
                    id="course-filter"
                    value={courseFilter}
                    onChange={(e) => {
                      setCourseFilter(e.target.value);
                      setClassFilter('all');
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#1D4ED8] max-w-[240px] cursor-pointer"
                  >
                    <option value="all">Semua Mata Kuliah ({uniqueCourseNames.length})</option>
                    {uniqueCourseNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <label
                    htmlFor="class-filter"
                    className="text-xs font-medium text-slate-500 whitespace-nowrap"
                  >
                    Kelas
                  </label>
                  <select
                    id="class-filter"
                    value={classFilter}
                    onChange={(e) => setClassFilter(e.target.value)}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#1D4ED8] cursor-pointer"
                  >
                    <option value="all">Semua Kelas</option>
                    {availableClasses.map((cls) => (
                      <option key={cls} value={cls}>
                        Kelas {cls}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Right: Live Threshold Control + Add PDF + Clear Session */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2 pr-3 border-r border-slate-200">
                  <label
                    htmlFor="threshold-input"
                    className="text-xs font-medium text-slate-600 whitespace-nowrap"
                  >
                    Ambang Batas (KKM)
                  </label>
                  <input
                    id="threshold-input"
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={threshold}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setThreshold(
                        Number.isFinite(val) ? Math.max(0, Math.min(100, val)) : 60
                      );
                    }}
                    className="w-16 px-2 py-1 text-center text-xs font-mono tabular-nums font-semibold text-slate-900 bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
                  />
                  <div className="hidden sm:flex items-center gap-1">
                    {[60, 70, 75].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setThreshold(preset)}
                        className={`px-2 py-1 text-[11px] font-mono tabular-nums rounded transition-colors cursor-pointer ${
                          threshold === preset
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isParsing}
                  onClick={() => quickUploadRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>{isParsing ? 'Memproses...' : 'Tambah PDF'}</span>
                </button>

                {!confirmResetOpen ? (
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Bersihkan Sesi</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleClearSession}
                      className="px-2.5 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg whitespace-nowrap cursor-pointer"
                    >
                      Ya, Hapus Semua
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetOpen(false)}
                      className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Inline Error Alert if any recent upload had errors while already in dashboard */}
          {hasData && progressItems.some((p) => p.status === 'error') && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start justify-between gap-4 text-xs text-red-800">
              <div className="space-y-1">
                <p className="font-semibold">Sebagian file gagal dibaca:</p>
                {progressItems
                  .filter((p) => p.status === 'error')
                  .map((errItem) => (
                    <p key={errItem.id}>
                      {errItem.fileName}: {errItem.message}
                    </p>
                  ))}
              </div>
              <button
                type="button"
                onClick={() => setProgressItems([])}
                className="text-red-700 font-semibold hover:underline shrink-0 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}

          {/* Active Workspace Content */}
          {!hasData ? (
            <UploadZone
              onFilesSelected={handleFilesSelected}
              progressItems={progressItems}
              isParsing={isParsing}
              onDismissProgress={() => setProgressItems([])}
            />
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewDashboard
                  summary={summary}
                  threshold={threshold}
                  onRemoveCourse={handleRemoveCourse}
                  onNavigate={setActiveTab}
                />
              )}

              {activeTab === 'cpl' && (
                <CplAnalyticsView summary={summary} threshold={threshold} />
              )}

              {activeTab === 'cpmk' && (
                <CpmkAnalyticsView summary={summary} threshold={threshold} />
              )}

              {activeTab === 'mapping' && (
                <MappingMatrixView
                  courses={filteredCourses}
                  mappingStore={mappingStore}
                  summary={summary}
                  threshold={threshold}
                  onUpdateWeight={handleUpdateWeight}
                  onAddCplToCourse={handleAddCplToCourse}
                  onRemoveCplFromCourse={handleRemoveCplFromCourse}
                  onChangeSourceMode={handleChangeSourceMode}
                  onNormalizeCplColumn={handleNormalizeCplColumn}
                  onResetCourseMapping={handleResetCourseMapping}
                  onApplyToSameCourseCode={handleApplyToSameCourseCode}
                />
              )}

              {activeTab === 'students' && (
                <StudentTableView summary={summary} threshold={threshold} />
              )}
            </>
          )}
        </main>
      </div>

      {/* Export Report Configuration Modal */}
      {exportModalOpen && (
        <ExportModal
          defaultInstitution={courses[0]?.institution ?? ''}
          studentCount={summary.totalStudentEntries}
          courseCount={filteredCourses.length}
          threshold={threshold}
          onClose={() => setExportModalOpen(false)}
          onExport={handleExportPdf}
        />
      )}
    </div>
  );
}
