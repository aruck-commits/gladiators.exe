import { OcrError } from "./ocr-errors";
import { OCR_LANGUAGES, type OcrLanguageCode } from "./types";

export function getLanguage(code: OcrLanguageCode) {
  const language = OCR_LANGUAGES.find((item) => item.code === code);
  if (!language || !language.available) throw new OcrError("UNSUPPORTED_LANGUAGE", language?.note ?? "This language is not available.");
  return language;
}
