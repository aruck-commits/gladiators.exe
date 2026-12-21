# DPRIV P1-B — Scan & Digitize report

## Implemented

The `/scan-and-digitize` workspace accepts PNG, JPEG/JPG, WEBP and PDF files through a local drag-and-drop or file-picker flow. It validates extensions, MIME types, magic bytes, empty files and configurable size limits (15 MB images, 25 MB PDFs and 30 PDF pages).

PDF pages are processed independently. A page with at least 24 characters of selectable text uses PDF.js text extraction. Pages without sufficient selectable text are rendered to a canvas and sent to the PaddleOCR adapter. Page order and page boundaries are preserved. Failed pages remain visible and expose a retry action. Extracted page text is editable before saving.

The result can be saved through the existing IndexedDB-backed document service as a Markdown document, or handed to the existing P0 Privacy Scan through an in-memory navigation handoff. No document text is placed in a URL, arbitrary browser storage, log, or server request.

## OCR engine and languages

The implementation uses the official [`@paddleocr/paddleocr-js`](https://www.npmjs.com/package/@paddleocr/paddleocr-js) package with PP-OCRv5 and worker mode when the browser supports `Worker` and `createImageBitmap`. Model initialization is lazy and browser-only. Worker mode uses PaddleOCR's own fetch pipeline because the SDK rejects custom fetch callbacks in workers; the non-worker fallback reports model download progress through the adapter. Initialization has a 90-second timeout so blocked model hosts produce a retryable error instead of an infinite loading state. The engine is disposed after processing.

The installed browser package exposes verified built-in language configurations for English (`en`), Chinese (`ch`/`chinese_cht`) and Japanese (`japan`). DPRIV enables English in the UI. Hindi, Marathi and Telugu are explicitly disabled because a compatible, verified browser model is not bundled by this package. They are not silently mapped to another language.

PDF processing uses [`pdfjs-dist`](https://www.npmjs.com/package/pdfjs-dist) locally. The PDF.js worker is loaded by the browser bundle and no PDF content is sent to an OCR API.

## Architecture

- `src/lib/ocr/file-validation.ts` validates file type, size and signatures.
- `src/lib/ocr/paddle-adapter.ts` lazy-loads PaddleOCR and maps text, confidence scores and polygons into typed page results.
- `src/lib/ocr/pdf-extractor.ts` chooses selectable text or canvas OCR per page and supports page retry.
- `src/lib/ocr/text-reconstruction.ts` sorts polygon lines into reading order, groups lines and adds conservative paragraph breaks.
- `src/lib/ocr/ocr-service.ts` is the reusable service boundary for image/PDF processing and Markdown/P0 handoff composition.
- `src/features/ocr/ScanDigitizeWorkspace.tsx` owns previews, progress, editable page output, cancellation, save and Privacy Scan actions.

## Privacy and limitations

OCR and PDF processing are browser-local. Initial model assets may be downloaded from the configured model/wasm asset providers; the uploaded document itself is not sent to those providers. This milestone does not claim encryption, cloud backup, searchable-PDF reconstruction, perfect layout preservation, table reconstruction, handwriting recognition or signature understanding. Complex multi-column documents may require manual correction.

Automated tests use mocked OCR results and do not download large model files. Actual model execution and browser PDF rendering require the manual verification below.

## Verification

Run from `frontend-p0-ui`:

```text
npm.cmd run typecheck
npm.cmd run lint
npx.cmd vitest run --testTimeout=15000
npm.cmd run build
```

Manual browser check:

1. Open `/scan-and-digitize` in the development or production app.
2. Upload a clear English PNG/JPEG and choose **Extract text**. Confirm the model initialization/download state, editable result, confidence display and save action.
3. Upload a digital PDF with selectable text and confirm it is extracted without OCR.
4. Upload a scanned multi-page PDF and confirm page-by-page progress, page ordering, low-confidence warnings and editable text.
5. Correct an OCR mistake, save as a document, reopen it from Documents, and send corrected text to Privacy Scan.
6. Confirm the privacy scan detects/redacts content from the corrected text and that no document content appears in the URL or browser console.

