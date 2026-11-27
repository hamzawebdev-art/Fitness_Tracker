// Tiny CSV writer. Values starting with = + - @ are prefixed with ' so spreadsheets never run them as formulas.
const cell = (v) => {
  let s = v === undefined || v === null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// columns: [{ header, value: (row) => any }]
const toCsv = (rows, columns) =>
  '﻿' + [columns.map((c) => cell(c.header)).join(','), ...rows.map((r) => columns.map((c) => cell(c.value(r))).join(','))].join('\r\n') + '\r\n';

module.exports = { toCsv, cell };
