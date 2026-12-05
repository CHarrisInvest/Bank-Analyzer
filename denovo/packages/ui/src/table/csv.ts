/** Text exports of tables: CSV for files, tab-separated for the clipboard (pastes into a spreadsheet as cells). */

export type ExportValue = string | number | null | undefined;

function csvCell(value: ExportValue): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  // A spreadsheet would run text that starts like a formula; a leading apostrophe keeps it text.
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** RFC 4180 CSV with a header row and CRLF line ends. */
export function toCsv(headers: readonly string[], rows: readonly (readonly ExportValue[])[]): string {
  return [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

function tsvCell(value: ExportValue): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[\t\r\n]+/g, ' ');
}

export function toTsv(headers: readonly string[], rows: readonly (readonly ExportValue[])[]): string {
  return [headers, ...rows].map((row) => row.map(tsvCell).join('\t')).join('\n');
}

/** Saves text as a file from the browser. The byte-order mark makes Excel read UTF-8. */
export function downloadText(fileName: string, text: string, type = 'text/csv;charset=utf-8'): void {
  const url = URL.createObjectURL(new Blob(['﻿', text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
