export type OcrInputKind = "image" | "pdf";
export type OcrSource = "ocr" | "selectable-text";
export type OcrLanguageCode = "en" | "hi" | "mr" | "te";

export interface OcrLanguageConfig {
  code: OcrLanguageCode;
  label: string;
  paddleLang: string;
  available: boolean;
  note: string;
}

export const OCR_LANGUAGES: readonly OcrLanguageConfig[] = [
  { code: "en", label: "English", paddleLang: "en", available: true, note: "PP-OCRv5 English model" },
  { code: "hi", label: "Hindi", paddleLang: "hi", available: false, note: "No verified PP-OCRv5 browser model is bundled" },
  { code: "mr", label: "Marathi", paddleLang: "mr", available: false, note: "No verified browser model is bundled" },
  { code: "te", label: "Telugu", paddleLang: "te", available: false, note: "No verified browser model is bundled" },
];

export interface OcrPoint {
  x: number;
  y: number;
}

export interface OcrLine {
  text: string;
  confidence: number;
  polygon: OcrPoint[];
}

export interface OcrPageResult {
  pageNumber: number;
  width: number;
  height: number;
  source: OcrSource;
  text: string;
  lines: OcrLine[];
  averageConfidence: number;
  lowConfidence: boolean;
  previewUrl?: string;
  status: "success" | "no-text" | "failed";
  error?: string;
}

export interface OcrProgress {
  phase: "validating" | "loading-pdf" | "initializing-model" | "downloading-model" | "processing-page" | "reconstructing" | "complete" | "cancelled";
  current?: number;
  total?: number;
  message: string;
}

export interface OcrRunResult {
  fileName: string;
  inputKind: OcrInputKind;
  pages: OcrPageResult[];
  warnings: string[];
}

export interface OcrRunOptions {
  language: OcrLanguageCode;
  signal?: AbortSignal;
  onProgress?: (progress: OcrProgress) => void;
}

export interface PaddleOcrAdapter {
  recognize(source: Blob | HTMLCanvasElement, options: OcrRunOptions): Promise<OcrPageResult>;
  dispose(): Promise<void>;
}

export interface PdfPageSource {
  pageNumber: number;
  width: number;
  height: number;
  selectableText: OcrPageResult | null;
  previewUrl?: string;
  canvas?: HTMLCanvasElement;
}

export interface OcrFileLimits {
  maxImageBytes: number;
  maxPdfBytes: number;
  maxPdfPages: number;
}

export const OCR_FILE_LIMITS: OcrFileLimits = {
  maxImageBytes: 15 * 1024 * 1024,
  maxPdfBytes: 25 * 1024 * 1024,
  maxPdfPages: 30,
};
