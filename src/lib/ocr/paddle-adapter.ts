import type { OcrResult } from "@paddleocr/paddleocr-js";
import { getLanguage } from "./language-config";
import { OcrError } from "./ocr-errors";
import { createPageResult } from "./text-reconstruction";
import type { OcrPageResult, OcrRunOptions, PaddleOcrAdapter } from "./types";

type PaddleInstance = {
  initialize?: () => Promise<unknown>;
  predict: (input: Blob | HTMLCanvasElement, params?: unknown) => Promise<OcrResult[]>;
  dispose: () => Promise<void>;
};

const MODEL_INITIALIZATION_TIMEOUT_MS = 90_000;

export class PaddleOcrAdapterImpl implements PaddleOcrAdapter {
  private instance: PaddleInstance | null = null;
  private initializationLanguage: string | null = null;

  private async ensureInitialized(options: OcrRunOptions): Promise<PaddleInstance> {
    const language = getLanguage(options.language);
    if (this.instance && this.initializationLanguage === language.paddleLang) return this.instance;
    await this.dispose();
    options.onProgress?.({ phase: "initializing-model", message: "Loading the OCR engine locally…" });
    const paddleModule = await import("@paddleocr/paddleocr-js");
    const workerSupported = typeof Worker !== "undefined" && typeof createImageBitmap !== "undefined";
    options.onProgress?.({ phase: "downloading-model", message: "Downloading OCR model assets locally. The first run may take a few minutes…" });
    const modelFetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      options.onProgress?.({ phase: "downloading-model", message: "Downloading OCR model assets locally…" });
      const response = await fetch(input, init);
      options.onProgress?.({ phase: "initializing-model", message: "Preparing OCR model…" });
      return response;
    };
    try {
      // PaddleOCR worker mode owns its model fetch pipeline and rejects a custom
      // fetch callback. Keep the callback only for the non-worker fallback.
      const createPromise = paddleModule.PaddleOCR.create({
        lang: language.paddleLang,
        ocrVersion: "PP-OCRv5",
        worker: workerSupported,
        ...(workerSupported ? {} : { fetch: modelFetch }),
        ortOptions: {
          backend: "wasm",
          wasmPaths: "https://cdn.jsdelivr.net/npm/onnxruntime-web/dist/",
          numThreads: 2,
          simd: true,
        },
      });
      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => reject(new OcrError("ENGINE_UNAVAILABLE", "OCR model initialization timed out. Check your internet connection and try again.")), MODEL_INITIALIZATION_TIMEOUT_MS);
      });
      const instance = await Promise.race([createPromise, timeoutPromise]);
      if (timeoutId) clearTimeout(timeoutId);
      if (typeof instance.initialize === "function") await instance.initialize();
      this.instance = instance as unknown as PaddleInstance;
      this.initializationLanguage = language.paddleLang;
      return this.instance;
    } catch (error) {
      if (error instanceof OcrError) throw error;
      throw new OcrError("ENGINE_UNAVAILABLE", error instanceof Error ? `OCR initialization failed: ${error.message}` : "OCR initialization failed.");
    }
  }

  async recognize(source: Blob | HTMLCanvasElement, options: OcrRunOptions): Promise<OcrPageResult> {
    if (options.signal?.aborted) throw new OcrError("CANCELLED", "OCR processing was cancelled.");
    const instance = await this.ensureInitialized(options);
    options.onProgress?.({ phase: "processing-page", current: 1, total: 1, message: "Recognizing text locally…" });
    try {
      const [result] = await instance.predict(source);
      if (!result) return createPageResult({ pageNumber: 1, width: 0, height: 0, source: "ocr", lines: [] });
      const lines = result.items.map((item) => ({ text: item.text, confidence: item.score, polygon: item.poly.map(([x, y]) => ({ x, y })) }));
      return createPageResult({ pageNumber: 1, width: result.image.width, height: result.image.height, source: "ocr", lines });
    } catch (error) {
      if (options.signal?.aborted) throw new OcrError("CANCELLED", "OCR processing was cancelled.");
      throw new OcrError("OCR_FAILED", error instanceof Error ? error.message : "OCR could not process this page.");
    }
  }

  async dispose(): Promise<void> {
    if (this.instance) {
      await this.instance.dispose().catch(() => undefined);
      this.instance = null;
      this.initializationLanguage = null;
    }
  }
}
