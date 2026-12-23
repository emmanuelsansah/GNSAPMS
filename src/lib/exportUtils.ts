import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import * as XLSX from 'xlsx';
import { ReportCardRecord } from '../types/gnsapms';

export function exportToCSV(filename: string, rows: Array<Record<string, unknown>>): void {
  if (rows.length === 0) return;
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const csv = XLSX.utils.sheet_to_csv(worksheet);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportToExcel(filename: string, sheetName: string, rows: Array<Record<string, unknown>>): void {
  if (rows.length === 0) return;
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export async function parseExcelFile(file: File): Promise<Array<Record<string, string | number>>> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheet = wb.Sheets[wb.SheetNames[0]];
  if (!firstSheet) return [];
  return XLSX.utils.sheet_to_json<Record<string, string | number>>(firstSheet, { defval: '' });
}

export function exportSummaryPDF(
  title: string,
  subtitle: string,
  columns: string[],
  rows: Array<Array<string | number>>,
  filename: string
): void {
  const doc = new jsPDF({ orientation: rows[0]?.length > 6 ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Ghana tricolor top bar
  doc.setFillColor(206, 17, 38);
  doc.rect(0, 0, pageWidth / 3, 2.5, 'F');
  doc.setFillColor(252, 209, 22);
  doc.rect(pageWidth / 3, 0, pageWidth / 3, 2.5, 'F');
  doc.setFillColor(0, 107, 63);
  doc.rect((pageWidth / 3) * 2, 0, pageWidth / 3, 2.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(11, 30, 61);
  doc.text(title, 14, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(subtitle, 14, 21);
  doc.text(`Generated: ${new Date().toLocaleString('en-GH')}  |  GNSAPMS Demonstration Platform`, 14, 26);

  autoTable(doc, {
    startY: 31,
    head: [columns],
    body: rows,
    theme: 'grid',
    headStyles: { fillColor: [11, 30, 61], textColor: 255, fontSize: 8.5, fontStyle: 'bold' },
    bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

async function renderReportCardPage(
  doc: jsPDF,
  report: ReportCardRecord,
  verifyBaseUrl: string
): Promise<void> {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 12;

  // Tricolor top stripe
  const stripeW = (pageWidth - margin * 2) / 3;
  doc.setFillColor(206, 17, 38);
  doc.rect(margin, 8, stripeW, 2.5, 'F');
  doc.setFillColor(252, 209, 22);
  doc.rect(margin + stripeW, 8, stripeW, 2.5, 'F');
  doc.setFillColor(0, 107, 63);
  doc.rect(margin + stripeW * 2, 8, stripeW, 2.5, 'F');

  // Outer frame
  doc.setDrawColor(11, 30, 61);
  doc.setLineWidth(0.5);
  doc.rect(margin, 10.5, pageWidth - margin * 2, 276);

  // School header band
  doc.setFillColor(11, 30, 61);
  doc.rect(margin, 10.5, pageWidth - margin * 2, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text((report.schoolName || 'SCHOOL REPORT CARD').toUpperCase(), pageWidth / 2, 20, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(226, 232, 240);
  if (report.schoolAddress) {
    doc.text(report.schoolAddress, pageWidth / 2, 26, { align: 'center' });
  }
  if (report.schoolContact) {
    doc.text(report.schoolContact, pageWidth / 2, 31, { align: 'center' });
  }

  doc.setFillColor(252, 209, 22);
  doc.rect(margin, 38.5, pageWidth - margin * 2, 7.5, 'F');
  doc.setTextColor(11, 30, 61);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text("PUPIL'S TERMINAL REPORT CARD", pageWidth / 2, 43.7, { align: 'center' });

  // Student info box
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.rect(margin + 5, 50, pageWidth - margin * 2 - 10, 26);

  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const leftX = margin + 8;
  const midX = 104;

  const infoPairs: Array<[number, number, string, string]> = [
    [leftX, 56, 'Student Name:', report.studentName || '—'],
    [midX, 56, 'Admission No.:', report.admissionNumber || '—'],
    [leftX, 62, 'Class:', report.className || '—'],
    [midX, 62, 'Overall Position:', `${report.position || '—'} of ${report.classSize || '—'}`],
    [leftX, 68, 'Academic Year:', report.academicYearLabel || '—'],
    [midX, 68, 'Term / Level:', `${report.termName || '—'} (${report.educationalLevel || 'Basic'})`],
    [leftX, 74, 'Next Term Begins:', report.nextTermDate || 'To be announced'],
    [midX, 74, 'Report Ref.:', report.refCode],
  ];

  infoPairs.forEach(([x, y, label, val]) => {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(label, x, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 41, 59);
    doc.text(val, x + 31, y);
  });

  // Academic table
  const tableRows = (report.rows || []).map((r) => [
    r.subjectName,
    r.competencyRating ? '—' : r.incomplete ? '—' : r.classScore.toFixed(1),
    r.competencyRating ? '—' : r.incomplete ? '—' : r.examScore.toFixed(1),
    r.competencyRating ? r.competencyRating : r.incomplete ? 'INC' : r.totalScore.toFixed(1),
    r.competencyRating ? 'KG' : r.grade,
    r.subjectPosition,
    r.remark,
  ]);

  autoTable(doc, {
    startY: 80,
    head: [['Subject', 'Class Score', 'Exam Score', 'Total', 'Grade', 'Pos.', 'Remarks']],
    body: tableRows.length > 0 ? tableRows : [['No assessments recorded', '—', '—', '—', '—', '—', '—']],
    theme: 'grid',
    headStyles: {
      fillColor: [11, 30, 61],
      textColor: 255,
      fontSize: 8,
      fontStyle: 'bold',
      halign: 'left',
    },
    columnStyles: {
      0: { cellWidth: 42 },
      1: { halign: 'right', cellWidth: 18 },
      2: { halign: 'right', cellWidth: 18 },
      3: { halign: 'right', cellWidth: 17 },
      4: { halign: 'center', cellWidth: 16 },
      5: { halign: 'center', cellWidth: 14 },
      6: { cellWidth: 'auto' },
    },
    bodyStyles: { fontSize: 7.5, textColor: [30, 41, 59], cellPadding: 2.2 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: margin + 5, right: margin + 5 },
  });

  const finalY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 140) + 6;

  // General Performance & Attendance two-column summary
  const boxW = (pageWidth - margin * 2 - 14) / 2;
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.rect(margin + 5, finalY, boxW, 28, 'FD');
  doc.rect(margin + 9 + boxW, finalY, boxW, 28, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 30, 61);
  doc.text('GENERAL PERFORMANCE', margin + 8, finalY + 6);
  doc.text('ATTENDANCE SUMMARY', margin + 12 + boxW, finalY + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);
  doc.text(`Total Obtained: ${report.totalMarks ?? 0} / ${report.maxMarks ?? 0}`, margin + 8, finalY + 12);
  doc.text(`Average Score: ${report.averageScore ?? 0}%`, margin + 8, finalY + 17);
  doc.text(`Overall Position: ${report.position || '—'} of ${report.classSize || '—'}`, margin + 8, finalY + 22);
  doc.text(`Passed: ${report.subjectsPassed ?? 0}  |  Needs Improvement: ${report.subjectsNeedingImprovement ?? 0}`, margin + 8, finalY + 26.5);

  doc.text(`Total School Days: ${report.attendanceTotalDays ?? 0}`, margin + 12 + boxW, finalY + 12);
  doc.text(`Days Present: ${report.attendancePresent ?? 0}`, margin + 12 + boxW, finalY + 17);
  doc.text(`Days Absent: ${report.attendanceAbsent ?? 0}`, margin + 12 + boxW, finalY + 22);
  doc.text(`Attendance Percentage: ${report.attendancePercentage ?? 0}%`, margin + 12 + boxW, finalY + 26.5);

  // Other information & remarks
  let curY = finalY + 34;
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin + 5, curY, pageWidth - margin * 2 - 10, 42);

  doc.setFontSize(8);
  const remarkLines: Array<[string, string]> = [
    ['Promoted To:', report.promotedTo || 'Pending end-of-year review'],
    ['Conduct:', report.conduct || '—'],
    ['Talent & Interests:', report.talentInterests || '—'],
    ["Class Teacher's Remarks:", report.classTeacherRemark || '—'],
    ["Headteacher's Remarks:", report.headteacherRemark || '—'],
    ['Overall Remark:', report.overallRemark || '—'],
  ];

  remarkLines.forEach(([lbl, val], idx) => {
    const ry = curY + 6 + idx * 6.5;
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(11, 30, 61);
    doc.text(lbl, margin + 8, ry);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 41, 59);
    doc.text(val.slice(0, 92), margin + 45, ry);
  });

  // Blank Signature & Stamp Section (never fabricate signatures or seals)
  const sigY = Math.max(curY + 52, 232);
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.3);

  doc.line(margin + 8, sigY + 14, margin + 58, sigY + 14);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(51, 65, 85);
  doc.text("Class Teacher's Signature", margin + 33, sigY + 19, { align: 'center' });

  doc.line(margin + 68, sigY + 14, margin + 118, sigY + 14);
  doc.text("Headteacher's Signature", margin + 93, sigY + 19, { align: 'center' });

  doc.setDrawColor(148, 163, 184);
  doc.rect(margin + 128, sigY - 2, 48, 22);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text('Official School Stamp', margin + 152, sigY + 10, { align: 'center' });

  // QR Verification footer
  try {
    const verifyUrl = `${verifyBaseUrl}?verify=${encodeURIComponent(report.refCode)}`;
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, { width: 120, margin: 1 });
    doc.addImage(qrDataUrl, 'PNG', margin + 8, 260, 19, 19);
  } catch {
    // Fallback if QR generation fails
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text(`Verify report authenticity at: ${verifyBaseUrl}?verify=${report.refCode}`, margin + 31, 266);
  doc.text(`Ref: ${report.refCode}  |  Version: v${report.version}  |  Status: ${report.status.toUpperCase()}`, margin + 31, 271);
  doc.text('Issued by the named school via GNSAPMS. Does not imply Ministry of Education or GES endorsement.', margin + 31, 276);
}

export async function downloadReportCardPDF(
  report: ReportCardRecord,
  verifyBaseUrl = window.location.origin
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  await renderReportCardPage(doc, report, verifyBaseUrl);
  const safeName = (report.studentName || report.refCode).replace(/[^a-zA-Z0-9]+/g, '_');
  doc.save(`ReportCard_${safeName}_${report.refCode}.pdf`);
}

export async function downloadCombinedClassPDF(
  reports: ReportCardRecord[],
  className: string,
  verifyBaseUrl = window.location.origin
): Promise<void> {
  if (reports.length === 0) return;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  for (let i = 0; i < reports.length; i += 1) {
    if (i > 0) doc.addPage();
    await renderReportCardPage(doc, reports[i], verifyBaseUrl);
  }
  const safeClass = className.replace(/[^a-zA-Z0-9]+/g, '_');
  doc.save(`ClassReports_${safeClass}_${reports.length}_Pupils.pdf`);
}
