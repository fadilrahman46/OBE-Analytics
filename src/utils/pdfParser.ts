import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type {
  CourseDataset,
  CourseMappingConfig,
  CpmkDefinition,
  DetectedCplInfo,
  StudentRecord,
  SubAssessmentColumn,
} from '../types/obe';

// Configure local bundled PDF.js worker (zero external CDN requests)
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface RawTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  xCenter: number;
  xRight: number;
}

interface TextLine {
  y: number;
  items: RawTextItem[];
}

interface ColumnDef {
  id: string;
  kind: 'no' | 'nim' | 'name' | 'sub' | 'cpmk_val' | 'final' | 'grade' | 'cpl';
  label: string;
  cpmkCode?: string;
  cplCode?: string;
  cplClipped?: boolean;
  xCenter: number;
  xLeft?: number;
  xRight?: number;
}

export interface ParsedPdfResult {
  dataset: CourseDataset;
  defaultMapping: CourseMappingConfig;
}

function parseLocalizedNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return null;
  // Detect trailing comma like "82," from clipped PDF cells
  if (/^\d+,$/.test(cleaned)) {
    return parseFloat(cleaned.replace(',', ''));
  }
  const normalized = cleaned.replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return null;
  const val = parseFloat(normalized);
  return Number.isFinite(val) ? val : null;
}

function isLikelyNim(str: string): boolean {
  const s = str.trim();
  if (s.length < 6 || s.length > 20) return false;
  // Typically digits, optionally ending with 1-2 letters (e.g., 2405101080L, 2205101145P) or hyphens
  return /^\d{5,}[A-Za-z0-9-]*$/.test(s);
}

function isLikelyLetterGrade(str: string): boolean {
  return /^(A|A-|A\+|B\+|B|B-|C\+|C|C-|D\+|D|E|T|K)$/i.test(str.trim());
}

function groupIntoLines(items: RawTextItem[], yTolerance = 3.2): TextLine[] {
  const sorted = [...items].sort((a, b) => {
    if (Math.abs(b.y - a.y) > yTolerance) return b.y - a.y;
    return a.x - b.x;
  });

  const lines: TextLine[] = [];
  for (const item of sorted) {
    let matched: TextLine | undefined;
    for (const line of lines) {
      if (Math.abs(line.y - item.y) <= yTolerance) {
        matched = line;
        break;
      }
    }
    if (matched) {
      matched.items.push(item);
    } else {
      lines.push({ y: item.y, items: [item] });
    }
  }

  for (const line of lines) {
    line.items.sort((a, b) => a.x - b.x);
  }
  lines.sort((a, b) => b.y - a.y);
  return lines;
}

function extractMetadata(lines: TextLine[], tableTopY: number) {
  let institution = '';
  let courseCode = '';
  let courseName = '';
  let lecturer = '';
  let className = '';
  let sks = 0;
  let plannedMeetings = 16;

  const metaLines = lines.filter((l) => l.y > tableTopY + 3);

  for (const line of metaLines) {
    const joined = line.items.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim();

    if (
      !institution &&
      /(UNIVERSITAS|INSTITUT|POLITEKNIK|SEKOLAH TINGGI|AKADEMI|FAKULTAS)/i.test(joined) &&
      !/SIM\s+Universitas/i.test(joined)
    ) {
      institution = joined;
    }

    const mkMatch = joined.match(/Mata\s*Kuliah\s*:\s*(.+)$/i);
    if (mkMatch) {
      const val = mkMatch[1].trim();
      const splitMatch = val.match(/^([A-Za-z0-9._/-]+)\s*[-–—]\s*(.+)$/);
      if (splitMatch) {
        courseCode = splitMatch[1].trim();
        courseName = splitMatch[2].trim();
      } else {
        courseName = val;
      }
      continue;
    }

    const dosenMatch = joined.match(/Nama\s*Dosen\s*:\s*(.+)$/i);
    if (dosenMatch) {
      lecturer = dosenMatch[1].trim();
      continue;
    }

    const kelasMatch = joined.match(/Nama\s*Kelas\s*:\s*(.+)$/i);
    if (kelasMatch) {
      className = kelasMatch[1].trim();
      continue;
    }

    const sksMatch = joined.match(/\bSKS\s*:\s*(\d+)/i);
    if (sksMatch) {
      sks = parseInt(sksMatch[1], 10) || 0;
      continue;
    }

    const meetMatch = joined.match(/Rencana\s*Pertemuan\s*:\s*(\d+)/i);
    if (meetMatch) {
      plannedMeetings = parseInt(meetMatch[1], 10) || 16;
      continue;
    }
  }

  return {
    institution: institution || 'Perguruan Tinggi',
    courseCode: courseCode || 'MK',
    courseName: courseName || 'Mata Kuliah Tanpa Nama',
    lecturer: lecturer || '-',
    className: className || '-',
    sks: sks || 2,
    plannedMeetings,
  };
}

function findTableHeaderLineIndex(lines: TextLine[]): number {
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i].items.map((it) => it.str).join(' ');
    const hasNo = /\bNo\b/i.test(text);
    const hasNim = /\bNIM\b/i.test(text);
    const hasCpmk = /CPMK\s*\d/i.test(text);
    if ((hasNo && hasNim) || (hasNim && hasCpmk)) {
      return i;
    }
  }
  return -1;
}

function findFirstDataRowIndex(
  lines: TextLine[],
  headerIdx: number,
  noX: number,
  nimX: number
): number {
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const line = lines[i];
    // Look for integer row number near noX and NIM near nimX
    const nearNo = line.items.find(
      (it) => Math.abs(it.xCenter - noX) <= 22 && /^\d{1,3}$/.test(it.str.trim())
    );
    const nearNim = line.items.find(
      (it) => Math.abs(it.xCenter - nimX) <= 38 && isLikelyNim(it.str)
    );
    if (nearNo && nearNim) {
      return i;
    }
  }
  return -1;
}

function buildColumnsFromHeader(
  headerLines: TextLine[],
  pageWidth: number
): {
  columns: ColumnDef[];
  cpmks: CpmkDefinition[];
  detectedCpls: DetectedCplInfo[];
} {
  const topLine = headerLines[0];
  const subLines = headerLines.slice(1);

  const noItem = topLine.items.find((it) => /^No$/i.test(it.str.trim()));
  const nimItem = topLine.items.find((it) => /^NIM$/i.test(it.str.trim()));
  const nameItem = topLine.items.find((it) => /^Nama/i.test(it.str.trim()));

  const noX = noItem ? noItem.xCenter : 35;
  const nimX = nimItem ? nimItem.xCenter : 68;
  const nameX = nameItem ? nameItem.xCenter : 125;

  // Detect CPMK groups on top line
  const cpmkHeaders: {
    code: string;
    number: number;
    weight: number;
    xCenter: number;
    xLeft: number;
    xRight: number;
  }[] = [];

  for (const item of topLine.items) {
    const match = item.str.match(/CPMK\s*(\d+)\s*(?:\((\d+(?:[.,]\d+)?)%\))?/i);
    if (match) {
      const num = parseInt(match[1], 10);
      const weight = match[2] ? parseFloat(match[2].replace(',', '.')) : 0;
      cpmkHeaders.push({
        code: `CPMK ${num}`,
        number: num,
        weight,
        xCenter: item.xCenter,
        xLeft: item.x,
        xRight: item.xRight,
      });
    }
  }
  cpmkHeaders.sort((a, b) => a.xCenter - b.xCenter);

  // Detect Nilai Akhir and Nilai Huruf columns
  const allHeaderItems = headerLines.flatMap((l) => l.items);
  const akhirItem = allHeaderItems.find((it) => /^Akhir$/i.test(it.str.trim()));
  const hurufItem = allHeaderItems.find((it) => /^Huruf$/i.test(it.str.trim()));

  // Fallback if "Nilai Akhir" is on one token
  const nilaiAkhirFallback = allHeaderItems.find((it) => /Nilai\s*Akhir/i.test(it.str.trim()));
  const nilaiHurufFallback = allHeaderItems.find((it) => /Nilai\s*Huruf/i.test(it.str.trim()));

  const finalX = akhirItem
    ? akhirItem.xCenter
    : nilaiAkhirFallback
    ? nilaiAkhirFallback.xCenter
    : 490;
  const gradeX = hurufItem
    ? hurufItem.xCenter
    : nilaiHurufFallback
    ? nilaiHurufFallback.xCenter
    : finalX + 28;

  // Detect CPL column(s) to the right of gradeX
  const cplTokens = allHeaderItems.filter((it) => it.xCenter > gradeX + 12);
  const detectedCpls: DetectedCplInfo[] = [];
  const cplColumns: ColumnDef[] = [];

  if (cplTokens.length > 0) {
    // Cluster CPL tokens by xCenter (within 24px)
    const cplClusters: RawTextItem[][] = [];
    const sortedCpl = [...cplTokens].sort((a, b) => a.xCenter - b.xCenter);
    for (const tok of sortedCpl) {
      const cluster = cplClusters.find(
        (c) => Math.abs(c.reduce((s, t) => s + t.xCenter, 0) / c.length - tok.xCenter) <= 26
      );
      if (cluster) {
        cluster.push(tok);
      } else {
        cplClusters.push([tok]);
      }
    }

    cplClusters.forEach((cluster, idx) => {
      cluster.sort((a, b) => b.y - a.y);
      const rawText = cluster.map((t) => t.str.trim()).join(' ').replace(/\s+/g, ' ').trim();
      const xCenter = cluster.reduce((s, t) => s + t.xCenter, 0) / cluster.length;
      const maxRight = Math.max(...cluster.map((t) => t.xRight));

      const fullMatch = rawText.match(/CPL\s*[-–]?\s*(\d+)/i);
      const clippedWithNumMatch = rawText.match(/CP[L]?\s*(\d+)/i);
      const isNearPageEdge = maxRight >= pageWidth - 18 || xCenter >= pageWidth - 36;

      let code: string;
      let isClipped = false;

      if (fullMatch) {
        code = `CPL ${fullMatch[1]}`;
        // Even if header says CPL 3, check if it's right on the page clip edge
        if (rawText.trim() !== `CPL ${fullMatch[1]}` && isNearPageEdge) {
          isClipped = true;
        }
      } else if (clippedWithNumMatch) {
        code = `CPL ${clippedWithNumMatch[1]}`;
        isClipped = true;
      } else {
        // Clipped down to "C" or "CP" without the number visible
        code = `CPL ${idx + 1}`;
        isClipped = true;
      }

      detectedCpls.push({
        code,
        rawHeader: rawText,
        isClipped,
      });

      cplColumns.push({
        id: `cpl_${idx}_${code.replace(/\s+/g, '_')}`,
        kind: 'cpl',
        label: code,
        cplCode: code,
        cplClipped: isClipped,
        xCenter,
      });
    });
  }

  // Extract sub-columns inside the CPMK span (between nameX right and finalX left)
  const subSpanLeft = nameItem ? nameItem.x + Math.min(nameItem.width, 55) : nameX + 20;
  const subSpanRight = finalX - 14;

  const subTokens = subLines
    .flatMap((l) => l.items)
    .filter((it) => {
      const t = it.str.trim();
      if (!t) return false;
      if (/^Mahasiswa$/i.test(t)) return false;
      return it.xCenter > subSpanLeft && it.xCenter < subSpanRight;
    });

  // Cluster subTokens vertically into columns by horizontal center / overlap
  interface SubCluster {
    items: RawTextItem[];
    xMin: number;
    xMax: number;
    xCenter: number;
  }

  const subClusters: SubCluster[] = [];
  // Sort top-to-bottom, left-to-right so top labels seed column centers cleanly
  const sortedSubTokens = [...subTokens].sort((a, b) => {
    if (Math.abs(b.y - a.y) > 4) return b.y - a.y;
    return a.xCenter - b.xCenter;
  });

  for (const tok of sortedSubTokens) {
    let bestCluster: SubCluster | null = null;
    let bestDist = Infinity;

    for (const cl of subClusters) {
      const dist = Math.abs(cl.xCenter - tok.xCenter);
      const overlaps =
        Math.min(cl.xMax, tok.xRight) - Math.max(cl.xMin, tok.x) >= -2;
      if ((dist <= 13 || (overlaps && dist <= 22)) && dist < bestDist) {
        bestDist = dist;
        bestCluster = cl;
      }
    }

    if (bestCluster) {
      bestCluster.items.push(tok);
      bestCluster.xMin = Math.min(bestCluster.xMin, tok.x);
      bestCluster.xMax = Math.max(bestCluster.xMax, tok.xRight);
      bestCluster.xCenter =
        bestCluster.items.reduce((s, t) => s + t.xCenter, 0) / bestCluster.items.length;
    } else {
      subClusters.push({
        items: [tok],
        xMin: tok.x,
        xMax: tok.xRight,
        xCenter: tok.xCenter,
      });
    }
  }

  subClusters.sort((a, b) => a.xCenter - b.xCenter);

  // Build sub-column definitions and attach them to their CPMK
  const subCols: ColumnDef[] = [];
  const subAssessmentsByCpmk: Record<string, SubAssessmentColumn[]> = {};
  for (const ch of cpmkHeaders) {
    subAssessmentsByCpmk[ch.code] = [];
  }

  // First identify which subClusters are "Nilai CPMK k" columns
  const labeledSubClusters = subClusters.map((cl, idx) => {
    cl.items.sort((a, b) => {
      if (Math.abs(b.y - a.y) > 3) return b.y - a.y;
      return a.x - b.x;
    });
    const label = cl.items.map((t) => t.str.trim()).join(' ').replace(/\s+/g, ' ').trim();
    const nilaiCpmkMatch = label.match(/Nilai\s*CPMK\s*(\d+)/i);
    return {
      idx,
      label,
      xCenter: cl.xCenter,
      isCpmkVal: Boolean(nilaiCpmkMatch),
      cpmkNum: nilaiCpmkMatch ? parseInt(nilaiCpmkMatch[1], 10) : null,
    };
  });

  // Assign each sub-column to a CPMK:
  // Every "Nilai CPMK k" closes CPMK k, so sub-assessments between Nilai CPMK (k-1) and Nilai CPMK k belong to CPMK k.
  const cpmkValIndices = labeledSubClusters
    .filter((c) => c.isCpmkVal && c.cpmkNum !== null)
    .sort((a, b) => a.xCenter - b.xCenter);

  for (const cl of labeledSubClusters) {
    if (cl.isCpmkVal && cl.cpmkNum !== null) {
      const cpmkCode = `CPMK ${cl.cpmkNum}`;
      subCols.push({
        id: `cpmk_val_${cl.cpmkNum}`,
        kind: 'cpmk_val',
        label: `Nilai ${cpmkCode}`,
        cpmkCode,
        xCenter: cl.xCenter,
      });
    } else {
      // Find first cpmkVal to the right of this sub-column
      let ownerCpmkCode = cpmkHeaders[0]?.code ?? 'CPMK 1';
      const rightCpmkVal = cpmkValIndices.find((cv) => cv.xCenter > cl.xCenter);
      if (rightCpmkVal && rightCpmkVal.cpmkNum !== null) {
        ownerCpmkCode = `CPMK ${rightCpmkVal.cpmkNum}`;
      } else if (cpmkHeaders.length > 0) {
        // Fallback: closest CPMK header by xCenter
        let closest = cpmkHeaders[0];
        let minD = Math.abs(closest.xCenter - cl.xCenter);
        for (const ch of cpmkHeaders) {
          const d = Math.abs(ch.xCenter - cl.xCenter);
          if (d < minD) {
            minD = d;
            closest = ch;
          }
        }
        ownerCpmkCode = closest.code;
      }

      const subId = `sub_${ownerCpmkCode.replace(/\s+/g, '')}_${cl.idx}`;
      subCols.push({
        id: subId,
        kind: 'sub',
        label: cl.label || `Komponen ${cl.idx + 1}`,
        cpmkCode: ownerCpmkCode,
        xCenter: cl.xCenter,
      });

      if (!subAssessmentsByCpmk[ownerCpmkCode]) {
        subAssessmentsByCpmk[ownerCpmkCode] = [];
      }
      subAssessmentsByCpmk[ownerCpmkCode].push({
        id: subId,
        label: cl.label || `Komponen ${cl.idx + 1}`,
        cpmkCode: ownerCpmkCode,
      });
    }
  }

  // If the PDF didn't have explicit "Nilai CPMK k" sub-columns, treat CPMK headers themselves as columns
  if (cpmkValIndices.length === 0 && cpmkHeaders.length > 0) {
    for (const ch of cpmkHeaders) {
      subCols.push({
        id: `cpmk_val_${ch.number}`,
        kind: 'cpmk_val',
        label: ch.code,
        cpmkCode: ch.code,
        xCenter: ch.xCenter,
      });
    }
  }

  // Construct final ordered column array
  const columns: ColumnDef[] = [
    { id: 'no', kind: 'no', label: 'No', xCenter: noX },
    { id: 'nim', kind: 'nim', label: 'NIM', xCenter: nimX },
    { id: 'name', kind: 'name', label: 'Nama Mahasiswa', xCenter: nameX },
    ...subCols,
    { id: 'final', kind: 'final', label: 'Nilai Akhir', xCenter: finalX },
    { id: 'grade', kind: 'grade', label: 'Nilai Huruf', xCenter: gradeX },
    ...cplColumns,
  ];
  columns.sort((a, b) => a.xCenter - b.xCenter);

  // Compute left/right column boundaries using midpoints
  for (let i = 0; i < columns.length; i++) {
    const prev = columns[i - 1];
    const curr = columns[i];
    const next = columns[i + 1];

    if (curr.kind === 'name') {
      // Name column stretches from just right of NIM to just left of first numeric column
      const nimCol = columns.find((c) => c.kind === 'nim');
      curr.xLeft = nimCol ? nimCol.xCenter + 24 : 88;
      curr.xRight = next ? next.xCenter - 16 : curr.xCenter + 70;
    } else if (curr.kind === 'nim') {
      curr.xLeft = prev ? (prev.xCenter + curr.xCenter) / 2 : 0;
      curr.xRight = curr.xCenter + 24;
    } else {
      curr.xLeft = prev ? (prev.xCenter + curr.xCenter) / 2 : 0;
      curr.xRight = next ? (curr.xCenter + next.xCenter) / 2 : pageWidth + 50;
    }
  }

  // Normalize CPMK definitions
  const cpmks: CpmkDefinition[] = cpmkHeaders.map((ch) => ({
    code: ch.code,
    number: ch.number,
    weight: ch.weight,
    subAssessments: subAssessmentsByCpmk[ch.code] || [],
  }));

  // If weights weren't specified in headers, distribute equally
  const totalWeight = cpmks.reduce((s, c) => s + c.weight, 0);
  if (cpmks.length > 0 && totalWeight === 0) {
    const eq = Math.round((100 / cpmks.length) * 100) / 100;
    cpmks.forEach((c) => {
      c.weight = eq;
    });
  }

  return { columns, cpmks, detectedCpls };
}

function assignColumn(item: RawTextItem, columns: ColumnDef[]): ColumnDef | null {
  // Prefer column whose [xLeft, xRight] contains item.xCenter (for name, use item.x too since names are left-aligned)
  const nameCol = columns.find((c) => c.kind === 'name');
  if (
    nameCol &&
    nameCol.xLeft !== undefined &&
    nameCol.xRight !== undefined &&
    item.x >= nameCol.xLeft - 4 &&
    item.x < nameCol.xRight - 6 &&
    !isLikelyNim(item.str) &&
    parseLocalizedNumber(item.str) === null
  ) {
    return nameCol;
  }

  for (const col of columns) {
    if (
      col.xLeft !== undefined &&
      col.xRight !== undefined &&
      item.xCenter >= col.xLeft &&
      item.xCenter < col.xRight
    ) {
      return col;
    }
  }

  // Fallback to nearest column by xCenter
  let best = columns[0] || null;
  let bestDist = Infinity;
  for (const col of columns) {
    const d = Math.abs(col.xCenter - item.xCenter);
    if (d < bestDist) {
      bestDist = d;
      best = col;
    }
  }
  return best;
}

/**
 * Solves small linear system A * x = b via Gaussian elimination with partial pivoting.
 */
function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let maxRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > maxVal) {
        maxVal = Math.abs(M[r][col]);
        maxRow = r;
      }
    }
    if (maxVal < 1e-8) return null;
    if (maxRow !== col) {
      [M[col], M[maxRow]] = [M[maxRow], M[col]];
    }

    const pivot = M[col][col];
    for (let j = col; j <= n; j++) M[col][j] /= pivot;

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let j = col; j <= n; j++) {
        M[r][j] -= factor * M[col][j];
      }
    }
  }

  return M.map((row) => row[n]);
}

/**
 * Attempts to infer exact CPMK -> CPL percentage weights when the PDF's unclipped CPL column
 * follows a different linear combination than the raw Nilai Akhir CPMK weights
 * (e.g., Pemrograman Basis Data where CPL 3 = 10% CPMK1 + 20% CPMK2 + 70% CPMK3).
 */
function inferWeightsFromPdfCpl(
  students: StudentRecord[],
  cpmks: CpmkDefinition[],
  cplCode: string
): { weights: Record<string, number>; inferred: boolean } {
  const fallback: Record<string, number> = {};
  for (const c of cpmks) {
    fallback[c.code] = c.weight;
  }

  const valid = students.filter(
    (s) => s.pdfCplScores[cplCode] !== null && s.pdfCplScores[cplCode] !== undefined && s.finalScore > 0
  );
  if (valid.length < cpmks.length + 1 || cpmks.length === 0) {
    return { weights: fallback, inferred: false };
  }

  // First test if standard CPMK weights already match the PDF CPL column
  const totalStdWeight = cpmks.reduce((s, c) => s + c.weight, 0) || 100;
  let maxStdError = 0;
  for (const s of valid) {
    const pred =
      cpmks.reduce((acc, c) => acc + (s.cpmkScores[c.code] ?? 0) * c.weight, 0) /
      totalStdWeight;
    const err = Math.abs(pred - (s.pdfCplScores[cplCode] ?? 0));
    if (err > maxStdError) maxStdError = err;
  }
  if (maxStdError <= 0.35) {
    return { weights: fallback, inferred: false };
  }

  // Otherwise run ridge-regularized least squares X^T X w = X^T y
  const k = cpmks.length;
  const XtX: number[][] = Array.from({ length: k }, () => Array(k).fill(0));
  const Xty: number[] = Array(k).fill(0);

  for (const s of valid) {
    const x = cpmks.map((c) => s.cpmkScores[c.code] ?? 0);
    const y = s.pdfCplScores[cplCode] ?? 0;
    for (let i = 0; i < k; i++) {
      Xty[i] += x[i] * y;
      for (let j = 0; j < k; j++) {
        XtX[i][j] += x[i] * x[j];
      }
    }
  }
  // Tiny ridge for numerical stability
  for (let i = 0; i < k; i++) XtX[i][i] += 1e-4;

  const rawW = solveLinearSystem(XtX, Xty);
  if (!rawW) return { weights: fallback, inferred: false };

  // Clamp tiny negatives to 0, convert to integer percentages summing to 100
  const nonNeg = rawW.map((v) => (v < 0.005 ? 0 : v));
  const sum = nonNeg.reduce((a, b) => a + b, 0);
  if (sum <= 0.2) return { weights: fallback, inferred: false };

  const pct = nonNeg.map((v) => Math.round((v / sum) * 100));
  const pctSum = pct.reduce((a, b) => a + b, 0);
  if (pctSum !== 100 && pctSum > 0) {
    const maxIdx = pct.indexOf(Math.max(...pct));
    pct[maxIdx] += 100 - pctSum;
  }

  // Verify reconstruction accuracy
  let maxErr = 0;
  for (const s of valid) {
    const pred =
      cpmks.reduce((acc, c, idx) => acc + (s.cpmkScores[c.code] ?? 0) * pct[idx], 0) / 100;
    const err = Math.abs(pred - (s.pdfCplScores[cplCode] ?? 0));
    if (err > maxErr) maxErr = err;
  }

  if (maxErr <= 0.45) {
    const mapped: Record<string, number> = {};
    cpmks.forEach((c, idx) => {
      mapped[c.code] = pct[idx];
    });
    return { weights: mapped, inferred: true };
  }

  return { weights: fallback, inferred: false };
}

function isFooterOrNoiseLine(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (/Dosen\s+Pengampu/i.test(trimmed)) return true;
  if (/https?:\/\//i.test(trimmed)) return true;
  if (/SIM\s+Universitas/i.test(trimmed)) return true;
  if (/^\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}/i.test(trimmed)) return true;
  if (/^\d+\s*\/\s*\d+$/.test(trimmed)) return true;
  if (/^Halaman\s+\d+/i.test(trimmed)) return true;
  return false;
}

export async function parseObePdfFile(file: File): Promise<ParsedPdfResult> {
  const buffer = await file.arrayBuffer();
  return parseObePdfBuffer(new Uint8Array(buffer), file.name);
}

export async function parseObePdfBuffer(
  data: Uint8Array,
  fileName: string
): Promise<ParsedPdfResult> {
  const loadingTask = pdfjsLib.getDocument({
    data,
    useSystemFonts: true,
  });
  const pdf = await loadingTask.promise;

  let metadata: ReturnType<typeof extractMetadata> | null = null;
  let primaryCpmks: CpmkDefinition[] = [];
  let primaryDetectedCpls: DetectedCplInfo[] = [];
  const allStudents: StudentRecord[] = [];
  let anyClippedCplValue = false;

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1.0 });
    const textContent = await page.getTextContent();

    const rawItems: RawTextItem[] = [];
    for (const item of textContent.items) {
      if (!('str' in item)) continue;
      const str = item.str.trim();
      if (!str) continue;
      const x = item.transform[4];
      const y = item.transform[5];
      const width = item.width || str.length * 4.5;
      const height = item.height || 8;
      rawItems.push({
        str,
        x,
        y,
        width,
        height,
        xCenter: x + width / 2,
        xRight: x + width,
      });
    }

    if (rawItems.length === 0) continue;
    const lines = groupIntoLines(rawItems, 3.2);
    const headerIdx = findTableHeaderLineIndex(lines);

    // Pages without a table header (e.g. signature-only final page) are skipped cleanly
    if (headerIdx === -1) continue;

    if (pageNum === 1 || !metadata) {
      metadata = extractMetadata(lines, lines[headerIdx].y);
    }

    const topHeaderLine = lines[headerIdx];
    const noItem = topHeaderLine.items.find((it) => /^No$/i.test(it.str.trim()));
    const nimItem = topHeaderLine.items.find((it) => /^NIM$/i.test(it.str.trim()));
    const noX = noItem ? noItem.xCenter : 35;
    const nimX = nimItem ? nimItem.xCenter : 68;

    const firstDataIdx = findFirstDataRowIndex(lines, headerIdx, noX, nimX);
    if (firstDataIdx === -1) continue;

    const headerLines = lines.slice(headerIdx, firstDataIdx);
    const { columns, cpmks, detectedCpls } = buildColumnsFromHeader(
      headerLines,
      viewport.width
    );

    if (primaryCpmks.length === 0 && cpmks.length > 0) {
      primaryCpmks = cpmks;
    }
    if (primaryDetectedCpls.length === 0 && detectedCpls.length > 0) {
      primaryDetectedCpls = detectedCpls;
    }

    // Parse body rows on this page
    const bodyLines = lines.slice(firstDataIdx);
    let currentStudent: StudentRecord | null = null;
    let footerReached = false;

    for (const line of bodyLines) {
      const fullLineText = line.items.map((i) => i.str).join(' ');
      if (isFooterOrNoiseLine(fullLineText)) {
        if (/Dosen\s+Pengampu/i.test(fullLineText)) {
          footerReached = true;
        }
        continue;
      }
      if (footerReached) continue;

      // Check if lecturer's signature name appears alone below the table
      if (
        metadata?.lecturer &&
        metadata.lecturer !== '-' &&
        fullLineText.trim().toUpperCase() === metadata.lecturer.trim().toUpperCase()
      ) {
        footerReached = true;
        continue;
      }

      const noCol = columns.find((c) => c.kind === 'no');
      const nimCol = columns.find((c) => c.kind === 'nim');

      const noToken = line.items.find(
        (it) =>
          noCol &&
          Math.abs(it.xCenter - noCol.xCenter) <= 22 &&
          /^\d{1,3}$/.test(it.str.trim())
      );
      const nimToken = line.items.find(
        (it) =>
          nimCol &&
          Math.abs(it.xCenter - nimCol.xCenter) <= 38 &&
          isLikelyNim(it.str)
      );

      if (nimToken) {
        // Start a new student row
        if (currentStudent) {
          allStudents.push(currentStudent);
        }

        const noVal = noToken ? parseInt(noToken.str.trim(), 10) : allStudents.length + 1;
        const student: StudentRecord = {
          id: `${nimToken.str.trim()}_${noVal}`,
          no: noVal,
          nim: nimToken.str.trim(),
          name: '',
          subScores: {},
          cpmkScores: {},
          finalScore: 0,
          letterGrade: '-',
          pdfCplScores: {},
        };

        const nameParts: string[] = [];

        for (const item of line.items) {
          if (item === noToken || item === nimToken) continue;
          const col = assignColumn(item, columns);
          if (!col) continue;

          if (col.kind === 'name') {
            nameParts.push(item.str.trim());
          } else if (col.kind === 'sub') {
            const num = parseLocalizedNumber(item.str);
            if (num !== null) student.subScores[col.id] = num;
          } else if (col.kind === 'cpmk_val' && col.cpmkCode) {
            const num = parseLocalizedNumber(item.str);
            if (num !== null) student.cpmkScores[col.cpmkCode] = num;
          } else if (col.kind === 'final') {
            const num = parseLocalizedNumber(item.str);
            if (num !== null) student.finalScore = num;
          } else if (col.kind === 'grade') {
            if (isLikelyLetterGrade(item.str)) {
              student.letterGrade = item.str.trim().toUpperCase();
            }
          } else if (col.kind === 'cpl' && col.cplCode) {
            const rawStr = item.str.trim();
            const num = parseLocalizedNumber(rawStr);
            if (/^\d+,$/.test(rawStr) || /^\d+,\d$/.test(rawStr)) {
              // Clipped to 1 decimal or trailing comma e.g. "88,1" or "82,"
              anyClippedCplValue = true;
            }
            if (num !== null) {
              student.pdfCplScores[col.cplCode] = num;
            }
          }
        }

        student.name = nameParts.join(' ').replace(/\s+/g, ' ').trim();
        currentStudent = student;
      } else if (currentStudent) {
        // Continuation line (usually wrapped long student name)
        const nameCol = columns.find((c) => c.kind === 'name');
        const hasNumericScores = line.items.some(
          (it) => parseLocalizedNumber(it.str) !== null && it.xCenter > (nameCol?.xRight ?? 170)
        );
        if (!hasNumericScores) {
          const extraName = line.items
            .filter(
              (it) =>
                !nameCol ||
                (it.x >= (nameCol.xLeft ?? 80) - 8 && it.x < (nameCol.xRight ?? 200) + 12)
            )
            .map((it) => it.str.trim())
            .join(' ');
          if (extraName) {
            currentStudent.name = `${currentStudent.name} ${extraName}`
              .replace(/\s+/g, ' ')
              .trim();
          }
        }
      }
    }

    if (currentStudent) {
      allStudents.push(currentStudent);
    }
  }

  if (!metadata || allStudents.length === 0 || primaryCpmks.length === 0) {
    throw new Error(
      `Format tabel nilai OBE tidak terdeteksi pada "${fileName}". Pastikan PDF berisi daftar nilai mahasiswa dengan kolom NIM dan CPMK.`
    );
  }

  // Detect clipped CPL values by checking for single-digit truncation vs finalScore
  for (const cpl of primaryDetectedCpls) {
    if (cpl.isClipped) {
      anyClippedCplValue = true;
    }
    if (anyClippedCplValue && primaryDetectedCpls.length === 1) {
      cpl.isClipped = true;
    }
    let suspiciousTruncations = 0;
    for (const s of allStudents) {
      const cplVal = s.pdfCplScores[cpl.code];
      if (cplVal !== null && cplVal !== undefined && s.finalScore >= 20 && cplVal < 10) {
        // e.g. finalScore 75.53 but CPL printed as "7" due to right margin clipping
        suspiciousTruncations++;
      }
    }
    if (suspiciousTruncations >= 2) {
      cpl.isClipped = true;
      anyClippedCplValue = true;
    }
  }

  // Ensure every student has a numeric score for every CPMK (default 0 if missing)
  for (const s of allStudents) {
    for (const c of primaryCpmks) {
      if (s.cpmkScores[c.code] === undefined) {
        s.cpmkScores[c.code] = 0;
      }
    }
    // If CPL was clipped, null out truncated raw PDF CPL numbers so they aren't misinterpreted
    for (const cpl of primaryDetectedCpls) {
      if (cpl.isClipped) {
        s.pdfCplScores[cpl.code] = null;
      }
    }
  }

  const courseId = `course_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  // Ensure at least one CPL exists in mapping
  const targetCplCodes =
    primaryDetectedCpls.length > 0 ? primaryDetectedCpls.map((c) => c.code) : ['CPL 1'];

  // Build initial editable CPMK -> CPL mapping weights
  const weights: Record<string, Record<string, number>> = {};
  for (const c of primaryCpmks) {
    weights[c.code] = {};
  }

  let inferredMappingFromPdf = false;
  for (const cplCode of targetCplCodes) {
    const cplInfo = primaryDetectedCpls.find((d) => d.code === cplCode);
    if (cplInfo && !cplInfo.isClipped) {
      const result = inferWeightsFromPdfCpl(allStudents, primaryCpmks, cplCode);
      if (result.inferred) inferredMappingFromPdf = true;
      for (const c of primaryCpmks) {
        weights[c.code][cplCode] = result.weights[c.code] ?? c.weight;
      }
    } else {
      for (const c of primaryCpmks) {
        weights[c.code][cplCode] = c.weight;
      }
    }
  }

  const dataset: CourseDataset = {
    id: courseId,
    fileName,
    institution: metadata.institution,
    courseCode: metadata.courseCode,
    courseName: metadata.courseName,
    lecturer: metadata.lecturer,
    className: metadata.className,
    sks: metadata.sks,
    plannedMeetings: metadata.plannedMeetings,
    pageCount: pdf.numPages,
    cpmks: primaryCpmks,
    detectedCpls: primaryDetectedCpls,
    hasClippedCpl: anyClippedCplValue,
    inferredMappingFromPdf,
    students: allStudents,
    uploadedAt: Date.now(),
  };

  const defaultMapping: CourseMappingConfig = {
    courseId,
    cplCodes: targetCplCodes,
    weights,
    sourceMode: 'matrix',
  };

  return { dataset, defaultMapping };
}
