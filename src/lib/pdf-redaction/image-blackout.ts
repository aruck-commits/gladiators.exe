/**
 * Black image payloads for in-place image-object redaction.
 *
 * `buildBlackImageBytes` is pure and unit-testable: it builds the bytes for an
 * opaque black image of the given dimensions and colour space, used when an
 * embedded image cannot be edited precisely (non-JPEG encodings) — the whole
 * object is then replaced with black pixels of the same dimensions.
 */

export type BlackImageSpecColorSpace = "DeviceRGB" | "DeviceGray" | "DeviceCMYK";

export interface BlackImageSpec {
  width: number;
  height: number;
  bytes: Uint8Array;
  bitsPerComponent: number;
  colorSpace: BlackImageSpecColorSpace;
}

/**
 * Build an opaque black image payload for the given dimensions and colour
 * space. Pure, deterministic.
 */
export function buildBlackImageBytes(
  width: number,
  height: number,
  colorSpace: BlackImageSpecColorSpace,
  bitsPerComponent = 8
): Uint8Array {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new RangeError("Image dimensions must be positive integers.");
  }
  if (bitsPerComponent !== 8) {
    throw new RangeError("Only 8-bit images can be blacked out in place.");
  }
  const components = colorSpace === "DeviceGray" ? 1 : colorSpace === "DeviceCMYK" ? 4 : 3;
  const byteLength = width * height * components;
  const bytes = new Uint8Array(byteLength);
  if (colorSpace === "DeviceCMYK") {
    // CMYK black: no ink in C/M/Y, full K coverage.
    for (let i = 3; i < byteLength; i += 4) {
      bytes[i] = 255;
    }
  }
  // RGB and Gray stay all-zero, which is black for additive component values.
  return bytes;
}
