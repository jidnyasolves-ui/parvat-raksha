import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportToCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][]): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportToExcel(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: (string | number | null | undefined)[][]
): void {
  const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function exportToPdf(
  filename: string,
  title: string,
  subtitle: string,
  headers: string[],
  rows: (string | number | null | undefined)[][]
): void {
  const doc = new jsPDF({ orientation: headers.length > 6 ? 'landscape' : 'portrait' });

  doc.setFillColor(24, 61, 50); // #183D32
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 24, 'F');
  doc.setTextColor(245, 242, 233);
  doc.setFontSize(14);
  doc.text('ParvatRaksha — Landslide Risk & Early Warning Prototype', 14, 11);
  doc.setFontSize(9);
  doc.text('Research Prototype Disclaimer: Illustrative sample data shown until official IMD/GSI feeds are connected.', 14, 18);

  doc.setTextColor(29, 43, 36);
  doc.setFontSize(13);
  doc.text(title, 14, 34);
  doc.setFontSize(9);
  doc.setTextColor(75, 91, 82);
  doc.text(subtitle, 14, 40);

  autoTable(doc, {
    startY: 45,
    head: [headers],
    body: rows.map((r) => r.map((v) => String(v ?? 'N/A'))),
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [71, 122, 92], textColor: 255 },
    alternateRowStyles: { fillColor: [245, 242, 233] },
  });

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}
