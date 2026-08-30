/**
 * Serialização CSV para download: separador vírgula, CRLF (RFC 4180) e BOM
 * UTF-8 por padrão — sem o BOM o Excel abre acentuação como Latin-1.
 */

export const CSV_BOM = "﻿";

export type CsvCell = string | number | boolean | Date | null | undefined;

export function csvEscape(value: CsvCell): string {
  if (value === null || value === undefined) return "";
  const text = value instanceof Date ? value.toISOString() : String(value);
  if (/[",\r\n]/.test(text) || text !== text.trim()) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function toCsv(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<CsvCell>>,
  options: { bom?: boolean } = {},
): string {
  const { bom = true } = options;
  const lines = [headers, ...rows].map((row) => row.map(csvEscape).join(","));
  return (bom ? CSV_BOM : "") + lines.join("\r\n") + "\r\n";
}
