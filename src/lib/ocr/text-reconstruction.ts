import type { OcrLine, OcrPageResult, OcrPoint } from "./types";

interface PositionedLine extends OcrLine {
  left: number;
  top: number;
  height: number;
}

function bounds(polygon: OcrPoint[]): { left: number; top: number; right: number; bottom: number } {
  const xs = polygon.map((point) => point.x);
  const ys = polygon.map((point) => point.y);
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
}

export function reconstructText(lines: OcrLine[]): string {
  const positioned: PositionedLine[] = lines.filter((line) => line.text.trim()).map((line) => {
    const box = bounds(line.polygon);
    return { ...line, left: box.left, top: box.top, height: Math.max(1, box.bottom - box.top) };
  }).sort((a, b) => a.top - b.top || a.left - b.left);

  const rows: PositionedLine[][] = [];
  for (const line of positioned) {
    const row = rows[rows.length - 1];
    const rowHeight = row ? Math.max(...row.map((item) => item.height)) : line.height;
    const rowTop = row ? Math.min(...row.map((item) => item.top)) : line.top;
    if (!row || Math.abs(line.top - rowTop) > Math.max(rowHeight * 0.65, 8)) rows.push([line]);
    else row.push(line);
  }

  const output: string[] = [];
  let previousBottom: number | null = null;
  let previousHeight = 0;
  for (const row of rows) {
    const ordered = [...row].sort((a, b) => a.left - b.left);
    const text = ordered.map((item) => item.text.trim()).filter(Boolean).join(" ");
    const top = Math.min(...ordered.map((item) => item.top));
    if (previousBottom !== null && top - previousBottom > Math.max(previousHeight * 1.7, 18)) output.push("");
    output.push(text);
    previousBottom = Math.max(...ordered.map((item) => item.top + item.height));
    previousHeight = Math.max(...ordered.map((item) => item.height));
  }
  return output.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function averageConfidence(lines: OcrLine[]): number {
  if (!lines.length) return 0;
  return lines.reduce((sum, line) => sum + line.confidence, 0) / lines.length;
}

export function createPageResult(input: Omit<OcrPageResult, "text" | "averageConfidence" | "lowConfidence" | "status"> & { lines: OcrLine[] }): OcrPageResult {
  const confidence = averageConfidence(input.lines);
  const text = reconstructText(input.lines);
  return { ...input, text, averageConfidence: confidence, lowConfidence: input.source === "ocr" && confidence < 0.75, status: text ? "success" : "no-text" };
}
