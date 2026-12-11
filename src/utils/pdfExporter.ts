import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  AnalyticsSummary,
  CourseDataset,
  MappingStore,
  ReportExportOptions,
} from '../types/obe';
import { getStatusLabel, sortCplCodes } from './obeAnalytics';

function getStatusColorHex(score: number, threshold: number): string {
  if (score >= threshold) return '#16A34A';
  if (score >= Math.max(0, threshold - 10)) return '#D97706';
  return '#DC2626';
}

function renderBarChartToDataUrl(
  title: string,
  items: { label: string; subLabel?: string; value: number }[],
  threshold: number,
  width = 1100,
  height = 420
): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Clean white canvas
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Subtle outer frame
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  // Title
  ctx.fillStyle = '#0F172A';
  ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, 32, 42);

  // Subtitle legend
  ctx.fillStyle = '#64748B';
  ctx.font = '400 15px "DM Sans", system-ui, sans-serif';
  ctx.fillText(`Garis putus-putus: Ambang batas minimal (${threshold})`, 32, 66);

  const padLeft = 72;
  const padRight = 36;
  const padTop = 96;
  const padBottom = 84;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  // Horizontal grid lines (0, 20, 40, 60, 80, 100)
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.font = '500 14px "JetBrains Mono", monospace';
  ctx.fillStyle = '#64748B';
  ctx.textAlign = 'right';

  for (let v = 0; v <= 100; v += 20) {
    const y = padTop + chartH - (v / 100) * chartH;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(padLeft + chartW, y);
    ctx.stroke();
    ctx.fillText(String(v), padLeft - 12, y + 5);
  }

  // Bars
  const displayItems = items.slice(0, 16);
  const count = Math.max(displayItems.length, 1);
  const slotW = chartW / count;
  const barW = Math.min(64, Math.max(18, slotW * 0.56));

  displayItems.forEach((item, idx) => {
    const xCenter = padLeft + slotW * idx + slotW / 2;
    const x = xCenter - barW / 2;
    const clamped = Math.max(0, Math.min(100, item.value));
    const barH = (clamped / 100) * chartH;
    const y = padTop + chartH - barH;

    ctx.fillStyle = getStatusColorHex(item.value, threshold);
    // Rounded top corners
    const r = Math.min(6, barW / 4, barH);
    ctx.beginPath();
    ctx.moveTo(x, padTop + chartH);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.lineTo(x + barW - r, y);
    ctx.quadraticCurveTo(x + barW, y, x + barW, y + r);
    ctx.lineTo(x + barW, padTop + chartH);
    ctx.closePath();
    ctx.fill();

    // Value label above bar
    ctx.fillStyle = '#0F172A';
    ctx.font = '600 14px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(item.value.toFixed(1), xCenter, Math.max(padTop + 14, y - 8));

    // X-axis label
    ctx.fillStyle = '#334155';
    ctx.font = '500 13px "DM Sans", system-ui, sans-serif';
    const shortLabel =
      item.label.length > 14 ? `${item.label.slice(0, 13)}…` : item.label;
    ctx.fillText(shortLabel, xCenter, padTop + chartH + 26);

    if (item.subLabel) {
      ctx.fillStyle = '#64748B';
      ctx.font = '400 12px "DM Sans", system-ui, sans-serif';
      const sub =
        item.subLabel.length > 14 ? `${item.subLabel.slice(0, 13)}…` : item.subLabel;
      ctx.fillText(sub, xCenter, padTop + chartH + 46);
    }
  });

  // Threshold dashed reference line
  const threshY = padTop + chartH - (Math.max(0, Math.min(100, threshold)) / 100) * chartH;
  ctx.save();
  ctx.strokeStyle = '#DC2626';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(padLeft, threshY);
  ctx.lineTo(padLeft + chartW, threshY);
  ctx.stroke();
  ctx.restore();

  // Threshold tag on right
  ctx.fillStyle = '#DC2626';
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`KKM ${threshold}`, padLeft + chartW - 4, threshY - 7);

  return canvas.toDataURL('image/png');
}

function renderGradeChartToDataUrl(
  gradeDist: { grade: string; count: number; percentage: number }[],
  width = 1100,
  height = 340
): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  ctx.fillStyle = '#0F172A';
  ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Distribusi Nilai Huruf Mahasiswa', 32, 42);

  const padLeft = 72;
  const padRight = 36;
  const padTop = 76;
  const padBottom = 64;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const maxCount = Math.max(...gradeDist.map((g) => g.count), 1);
  const yMax = Math.ceil(maxCount / 5) * 5 || 5;

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.font = '500 14px "JetBrains Mono", monospace';
  ctx.fillStyle = '#64748B';
  ctx.textAlign = 'right';

  for (let i = 0; i <= 4; i++) {
    const val = Math.round((yMax / 4) * i);
    const y = padTop + chartH - (i / 4) * chartH;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(padLeft + chartW, y);
    ctx.stroke();
    ctx.fillText(String(val), padLeft - 12, y + 5);
  }

  const count = Math.max(gradeDist.length, 1);
  const slotW = chartW / count;
  const barW = Math.min(60, Math.max(22, slotW * 0.55));

  gradeDist.forEach((g, idx) => {
    const xCenter = padLeft + slotW * idx + slotW / 2;
    const x = xCenter - barW / 2;
    const barH = (g.count / yMax) * chartH;
    const y = padTop + chartH - barH;

    const isLow = g.grade === 'D' || g.grade === 'E';
    const isMid = g.grade === 'C' || g.grade === 'C+' || g.grade === 'C-';
    ctx.fillStyle = isLow ? '#DC2626' : isMid ? '#D97706' : '#1D4ED8';

    ctx.fillRect(x, y, barW, barH);

    ctx.fillStyle = '#0F172A';
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${g.count} (${g.percentage}%)`, xCenter, Math.max(padTop + 14, y - 8));

    ctx.fillStyle = '#334155';
    ctx.font = '600 15px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(g.grade, xCenter, padTop + chartH + 28);
  });

  return canvas.toDataURL('image/png');
}

export function exportObeReportPdf(
  summary: AnalyticsSummary,
  courses: CourseDataset[],
  mappingStore: MappingStore,
  threshold: number,
  options: ReportExportOptions
): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  let y = 16;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 18) {
      doc.addPage();
      y = 18;
    }
  };

  const drawSectionHeading = (num: string, title: string) => {
    ensureSpace(16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(`${num}. ${title}`, marginX, y);
    y += 2.5;
    doc.setDrawColor(29, 78, 216);
    doc.setLineWidth(0.5);
    doc.line(marginX, y, marginX + 26, y);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX + 26, y, pageWidth - marginX, y);
    y += 6;
  };

  // Document Header
  doc.setFillColor(15, 23, 42);
  doc.rect(marginX, y, contentWidth, 24, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text('LAPORAN EVALUASI CAPAIAN PEMBELAJARAN (CPMK & CPL)', marginX + 6, y + 9);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  const instLine = [
    options.institution || courses[0]?.institution || 'Perguruan Tinggi',
    options.faculty,
    options.studyProgram,
  ]
    .filter(Boolean)
    .join('  ·  ');
  doc.text(instLine, marginX + 6, y + 15.5);

  const metaLine = [
    options.semester ? `Semester ${options.semester}` : '',
    options.academicYear ? `TA ${options.academicYear}` : '',
    `Ambang Batas KKM: ${threshold}`,
    `Dicetak: ${new Date().toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    })}`,
  ]
    .filter(Boolean)
    .join('  ·  ');
  doc.text(metaLine, marginX + 6, y + 20.5);

  y += 32;

  let sectionIndex = 1;

  // 1. Executive Summary
  if (options.includeExecutiveSummary) {
    drawSectionHeading(String(sectionIndex++), 'Ringkasan Eksekutif');

    const kpiBoxes = [
      {
        label: 'Kelas / Mata Kuliah',
        value: `${summary.totalCourses} Kelas`,
        sub: `${summary.uniqueCourseTitles} mata kuliah unik`,
      },
      {
        label: 'Total Mahasiswa',
        value: `${summary.uniqueStudentCount} Unik`,
        sub: `${summary.totalStudentEntries} entri nilai kelas`,
      },
      {
        label: 'Rata-rata Capaian CPL',
        value: summary.overallCplAverage.toFixed(2),
        sub: `${summary.overallCplAchievementRate.toFixed(1)}% mencapai >= ${threshold}`,
      },
      {
        label: 'Rata-rata Capaian CPMK',
        value: summary.overallCpmkAverage.toFixed(2),
        sub: `${summary.overallCpmkAchievementRate.toFixed(1)}% mencapai >= ${threshold}`,
      },
    ];

    const gap = 3;
    const boxW = (contentWidth - gap * 3) / 4;
    kpiBoxes.forEach((box, i) => {
      const bx = marginX + i * (boxW + gap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.rect(bx, y, boxW, 20, 'FD');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(box.label, bx + 3, y + 5.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(15, 23, 42);
      doc.text(box.value, bx + 3, y + 12.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(71, 85, 105);
      doc.text(box.sub, bx + 3, y + 17.5);
    });
    y += 26;

    // Class summary table
    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      head: [
        [
          'Kode MK',
          'Mata Kuliah',
          'Kelas',
          'SKS',
          'Mhs',
          'Rata CPMK',
          'Nilai Akhir',
          `Lulus >=${threshold}`,
        ],
      ],
      body: summary.courseAnalytics.map((ca) => [
        ca.course.courseCode,
        ca.course.courseName,
        ca.course.className,
        String(ca.course.sks),
        String(ca.studentCount),
        ca.avgCpmkScore.toFixed(2),
        ca.avgFinalScore.toFixed(2),
        `${ca.passRate.toFixed(1)}%`,
      ]),
      styles: { fontSize: 8, cellPadding: 2.2, textColor: [15, 23, 42] },
      headStyles: { fillColor: [30, 58, 138], textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        2: { halign: 'center' },
        3: { halign: 'center' },
        4: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'right' },
        7: { halign: 'right' },
      },
    });

    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 9;
  }

  // 2. Charts
  if (options.includeCharts) {
    drawSectionHeading(String(sectionIndex++), 'Visualisasi Capaian Pembelajaran');

    if (summary.cplAggregates.length > 0) {
      ensureSpace(74);
      const cplImg = renderBarChartToDataUrl(
        'Capaian Rata-rata per CPL',
        summary.cplAggregates.map((c) => ({
          label: c.cplCode,
          subLabel: `${c.achievementRate.toFixed(0)}% tercapai`,
          value: c.average,
        })),
        threshold
      );
      if (cplImg) {
        doc.addImage(cplImg, 'PNG', marginX, y, contentWidth, 68);
        y += 73;
      }
    }

    if (summary.allCpmkStats.length > 0) {
      ensureSpace(74);
      const cpmkImg = renderBarChartToDataUrl(
        'Capaian Rata-rata CPMK (Top 16 Kelas/CPMK)',
        summary.allCpmkStats.slice(0, 16).map((c) => ({
          label: `${c.cpmkCode}`,
          subLabel: `${c.courseCode} (${c.className})`,
          value: c.average,
        })),
        threshold
      );
      if (cpmkImg) {
        doc.addImage(cpmkImg, 'PNG', marginX, y, contentWidth, 68);
        y += 73;
      }
    }

    if (summary.gradeDistribution.length > 0) {
      ensureSpace(62);
      const gradeImg = renderGradeChartToDataUrl(summary.gradeDistribution);
      if (gradeImg) {
        doc.addImage(gradeImg, 'PNG', marginX, y, contentWidth, 56);
        y += 62;
      }
    }
  }

  // 3. CPL & CPMK Recap Tables
  if (options.includeCplCpmkTables) {
    drawSectionHeading(String(sectionIndex++), 'Rekapitulasi Capaian CPL & CPMK');

    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      head: [
        [
          'Kode CPL',
          'Jumlah Kelas',
          'Evaluasi',
          'Rata-rata',
          'Min',
          'Maks',
          'Std Dev',
          `% >= ${threshold}`,
          'Status',
        ],
      ],
      body: summary.cplAggregates.map((c) => [
        c.cplCode,
        String(c.contributingCourses.length),
        String(c.totalEvaluations),
        c.average.toFixed(2),
        c.min.toFixed(2),
        c.max.toFixed(2),
        c.stdDev.toFixed(2),
        `${c.achievementRate.toFixed(1)}%`,
        getStatusLabel(c.status),
      ]),
      styles: { fontSize: 8, cellPadding: 2.2, textColor: [15, 23, 42] },
      headStyles: { fillColor: [30, 58, 138], textColor: [255, 255, 255] },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right', fontStyle: 'bold' },
        4: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'right' },
        7: { halign: 'right' },
      },
    });

    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;

    ensureSpace(30);
    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      head: [
        [
          'Mata Kuliah',
          'Kelas',
          'CPMK',
          'Bobot',
          'CPL Terpetakan',
          'Rata-rata',
          'Min / Maks',
          `% >= ${threshold}`,
          'Status',
        ],
      ],
      body: summary.allCpmkStats.map((c) => [
        `${c.courseCode} - ${c.courseName}`,
        c.className,
        c.cpmkCode,
        `${c.weight}%`,
        c.mappedCpls.map((m) => `${m.cplCode} (${m.weight}%)`).join(', ') || '-',
        c.average.toFixed(2),
        `${c.min.toFixed(1)} / ${c.max.toFixed(1)}`,
        `${c.achievementRate.toFixed(1)}%`,
        getStatusLabel(c.status),
      ]),
      styles: { fontSize: 7.5, cellPadding: 2, textColor: [15, 23, 42] },
      headStyles: { fillColor: [30, 58, 138], textColor: [255, 255, 255] },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        1: { halign: 'center' },
        3: { halign: 'right' },
        5: { halign: 'right', fontStyle: 'bold' },
        6: { halign: 'right' },
        7: { halign: 'right' },
      },
    });

    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 9;
  }

  // 4. Mapping Matrix
  if (options.includeMappingMatrix) {
    drawSectionHeading(String(sectionIndex++), 'Matriks Pemetaan CPMK ke CPL');

    const activeCpls = sortCplCodes(
      summary.cplAggregates.map((c) => c.cplCode)
    );
    const matrixHead = ['Mata Kuliah / Kelas', 'CPMK', 'Mode', ...activeCpls];
    const matrixBody: string[][] = [];

    for (const course of courses) {
      const cfg = mappingStore.byCourse[course.id];
      if (!cfg) continue;
      for (const cpmk of course.cpmks) {
        matrixBody.push([
          `${course.courseCode} (${course.className})`,
          `${cpmk.code} (${cpmk.weight}%)`,
          cfg.sourceMode === 'pdf_raw' ? 'Asli PDF' : 'Matriks',
          ...activeCpls.map((cpl) => {
            const w = cfg.weights[cpmk.code]?.[cpl] ?? 0;
            return w > 0 ? `${w}%` : '-';
          }),
        ]);
      }
    }

    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      head: [matrixHead],
      body: matrixBody,
      styles: { fontSize: 7.5, cellPadding: 2, textColor: [15, 23, 42] },
      headStyles: { fillColor: [30, 58, 138], textColor: [255, 255, 255] },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    });

    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 9;
  }

  // 5. Complete Student Achievement Table
  if (options.includeStudentTable && summary.studentRows.length > 0) {
    drawSectionHeading(String(sectionIndex++), 'Daftar Capaian Mahasiswa');

    const maxCpmkCount = Math.max(
      ...courses.map((c) => c.cpmks.length),
      4
    );
    const cpmkHeaders = Array.from({ length: maxCpmkCount }, (_, i) => `CPMK ${i + 1}`);

    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      head: [
        [
          'NIM',
          'Nama Mahasiswa',
          'MK / Kelas',
          ...cpmkHeaders,
          'Akhir',
          'Huruf',
          'CPL',
          'Status',
        ],
      ],
      body: summary.studentRows.map((row) => {
        const cplText = Object.entries(row.computedCplScores)
          .map(([k, v]) => `${k.replace('CPL ', 'C')}:${v.toFixed(1)}`)
          .join(' ');
        return [
          row.nim,
          row.name,
          `${row.courseCode} (${row.className})`,
          ...cpmkHeaders.map((code) =>
            row.cpmkScores[code] !== undefined ? row.cpmkScores[code].toFixed(1) : '-'
          ),
          row.finalScore.toFixed(2),
          row.letterGrade,
          cplText || row.avgCplScore.toFixed(1),
          getStatusLabel(row.status),
        ];
      }),
      styles: { fontSize: 6.8, cellPadding: 1.6, textColor: [15, 23, 42] },
      headStyles: { fillColor: [30, 58, 138], textColor: [255, 255, 255] },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { cellWidth: 21 },
        1: { cellWidth: 34 },
        2: { cellWidth: 22 },
      },
    });

    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 12;
  }

  // Signature block
  if (options.reviewerName) {
    ensureSpace(28);
    const sigX = pageWidth - marginX - 60;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text('Mengetahui / Penanggung Jawab,', sigX, y);
    y += 18;
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(options.reviewerName, sigX, y);
    doc.setDrawColor(148, 163, 184);
    doc.line(sigX, y + 1.5, sigX + 56, y + 1.5);
  }

  // Page numbering footer on all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `OBE Analytics · Dihasilkan lokal di browser (tanpa penyimpanan server)`,
      marginX,
      pageHeight - 8
    );
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 8, {
      align: 'right',
    });
  }

  const dateSlug = new Date().toISOString().slice(0, 10);
  doc.save(`Laporan_OBE_CPMK_CPL_${dateSlug}.pdf`);
}
