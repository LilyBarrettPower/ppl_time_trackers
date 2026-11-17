import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "./csv";

describe("csvCell", () => {
  it("leaves plain values alone", () => {
    expect(csvCell("Harbour Software Ltd")).toBe("Harbour Software Ltd");
    expect(csvCell(85.5)).toBe("85.5");
    expect(csvCell(-12)).toBe("-12"); // our own numbers aren't formulas
  });

  it("writes empty cells for null/undefined and Y/N for booleans", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
    expect(csvCell(true)).toBe("Y");
    expect(csvCell(false)).toBe("N");
  });

  it("quotes cells with commas, quotes or line breaks", () => {
    expect(csvCell("Fix login, urgently")).toBe('"Fix login, urgently"');
    expect(csvCell('Say "hello"')).toBe('"Say ""hello"""');
    expect(csvCell("line one\nline two")).toBe('"line one\nline two"');
  });

  it("neutralises text that a spreadsheet would run as a formula", () => {
    expect(csvCell('=HYPERLINK("http://evil")')).toBe(
      '"\'=HYPERLINK(""http://evil"")"',
    );
    expect(csvCell("+1+1")).toBe("'+1+1");
    expect(csvCell("-2+3")).toBe("'-2+3");
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
  });
});

describe("toCsv", () => {
  it("joins rows with CRLF and ends with a newline", () => {
    expect(
      toCsv([
        ["Date", "Hours"],
        ["2026-11-17", 1.5],
      ]),
    ).toBe("Date,Hours\r\n2026-11-17,1.5\r\n");
  });
});
