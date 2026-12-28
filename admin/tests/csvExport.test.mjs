import assert from "node:assert/strict";
import test from "node:test";
import { buildCsvDocument, escapeCsvCell } from "../src/lib/csvExport.ts";

test("escapeCsvCell neutralizes spreadsheet formula injection prefixes", () => {
  assert.equal(escapeCsvCell("=SUM(A1:A2)"), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell("+cmd|'/C calc'!A0"), "'+cmd|'/C calc'!A0");
  assert.equal(escapeCsvCell("-10"), "'-10");
  assert.equal(escapeCsvCell("@evil"), "'@evil");
});

test("escapeCsvCell quotes commas, quotes, and newlines properly", () => {
  assert.equal(escapeCsvCell('Biryani, "Special"'), '"Biryani, ""Special"""');
  assert.equal(escapeCsvCell("Line 1\nLine 2"), '"Line 1\nLine 2"');
  assert.equal(escapeCsvCell(null), "");
  assert.equal(escapeCsvCell(420), "420");
});

test("buildCsvDocument renders header and CRLF rows cleanly", () => {
  const csv = buildCsvDocument(
    ["Branch", "Revenue INR"],
    [
      ["Thagarapuvalasa", 89400],
      ["Sangivalasa, NRI", 59100],
    ]
  );
  assert.equal(csv, 'Branch,Revenue INR\r\nThagarapuvalasa,89400\r\n"Sangivalasa, NRI",59100');
});
