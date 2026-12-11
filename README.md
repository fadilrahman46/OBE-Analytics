# OBE Analytics — CPMK & CPL Calculator, Mapping & Dashboard

A privacy-first, 100% client-side web application for **Outcome-Based Education (OBE)** evaluation. Upload one or more course grade sheet PDFs to automatically extract **CPMK** (*Capaian Pembelajaran Mata Kuliah*) and **CPL** (*Capaian Pembelajaran Lulusan*) scores, customize CPMK-to-CPL mapping weights in real time, explore interactive analytics dashboards, and export print-ready A4 PDF reports—all locally in the browser with **zero database** and **zero server storage**.

---

## Key Features

- **Automatic Coordinate-Based PDF Extraction**
  - Drag-and-drop single or multiple OBE grade PDFs (multi-class, multi-course, and multi-page tables supported).
  - Parses course metadata (code, course name, lecturer, class, SKS), CPMK weights, sub-assessment columns (CBL/PBL, PJBL, Assignments, Midterm/UTS, Final/UAS), student scores, letter grades, and CPL columns.
  - Handles multi-line student names, Indonesian comma/dot decimal formats (`74,75` and `85.00`), signature-only trailing pages, and print-margin clipped CPL columns.
- **Interactive Editable CPMK–CPL Mapping Matrix**
  - Automatically initializes CPMK-to-CPL weights from extracted PDFs (including automatic linear weight calibration when a PDF's CPL formula differs from final grade weights).
  - Add custom CPL codes, edit contribution percentages per CPMK, normalize column weights to 100%, copy mappings across parallel classes of the same course, or switch between **Matrix Calculation** and **Raw PDF CPL** modes.
  - Every chart, KPI, and student record recalculates instantaneously.
- **Real-Time Analytics Dashboard**
  - **Executive Overview**: KPI summary strip, CPL & CPMK bar charts with live threshold reference lines, grade distribution, lowest-performing CPMK spotlight, and loaded classes table.
  - **CPL Analytics**: Horizontal bar comparison, multi-CPL radar profile, score range histograms, and contributing course breakdowns.
  - **CPMK Analytics**: Grouped cross-class CPMK comparisons, sub-assessment component breakdowns, and full statistical summaries (mean, min, max, standard deviation, pass rate).
  - **Student Directory & Detail Drawer**: Searchable, filterable, sortable table with a slide-over detail drawer showing individual student CPMK & CPL performance across all uploaded courses.
  - **Live Threshold Control**: Defaults to `60` (Grade C standard) with instant switching (`60`, `70`, `75`, or any custom score `0–100`).
- **Complete Client-Side PDF Report Export**
  - Generates multi-page A4 evaluation reports directly in the browser with configurable header metadata (Institution, Faculty, Study Program, Semester, Academic Year, Reviewer signature block).
  - Includes executive summary, high-DPI rendered charts, CPL & CPMK recap tables, CPMK-to-CPL mapping matrix, and full student attainment listings.
- **Strict Local-Only Privacy**
  - All PDF parsing, calculations, and PDF generation run strictly in browser memory.
  - No files or student grade records are uploaded to a server or persisted in a database. Closing or refreshing the tab clears the session completely.

---

## Tech Stack

- **Framework**: React 19 + TypeScript + Vite
- **Styling**: Tailwind CSS v4
- **PDF Parsing**: `pdfjs-dist` (local bundled worker, coordinate-based text extraction)
- **Data Visualization**: `recharts` + `lucide-react`
- **PDF Report Generation**: `jspdf` + `jspdf-autotable` + offscreen Canvas chart rendering

---

## Getting Started

### Prerequisites

- Node.js 20+
- npm

### Installation

```bash
git clone <your-repository-url>
cd <your-repository-folder>
npm install
```

### Development

```bash
npm run dev
```

Open `http://localhost:3000` in your browser.

### Type Check & Production Build

```bash
npm run lint
npm run build
npm run preview
```

---

## Workflow

1. **Upload PDFs**: Drag and drop one or more OBE grade sheet PDF files onto the landing upload zone.
2. **Review & Map**: Open **Matriks Mapping** to inspect or adjust how each course's CPMKs map to CPLs, add new CPL targets, or sync mappings across parallel classes.
3. **Analyze**: Switch between **Dashboard Eksekutif**, **Analitik CPL**, **Analitik CPMK**, and **Daftar Mahasiswa**. Adjust the **Ambang Batas (KKM)** threshold or filter by course/class at any time.
4. **Export Report**: Click **Ekspor Laporan PDF**, optionally enter institutional metadata, select the sections to include, and download the complete A4 PDF report.

---

## CPL Calculation Formula

When **Matrix Calculation** mode is active, each student's score for a target $\text{CPL}_j$ within a course is computed as the weighted average of contributing CPMKs:

$$\text{CPL}_j = \frac{\sum_{i} \left(\text{CPMK}_i \times w_{i,j}\right)}{\sum_{i} w_{i,j}}$$

where $w_{i,j}$ is the configurable contribution weight of $\text{CPMK}_i$ to $\text{CPL}_j$.

---

## License

Apache-2.0
