import {
  ALLOWED_PROFILE_IMAGE_MIME_TYPES,
  MAX_PROFILE_IMAGE_BYTES,
  MAX_PROFILE_IMAGE_MB,
  isAllowedProfileImageMime,
} from "../config/profileImageUpload.js";

const DATA_URL_RE =
  /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+=*)\s*$/i;

/**
 * @returns {{ ok: true } | { ok: false, message: string }}
 */
export function validateProfileImageDataUrl(dataUrl) {
  if (typeof dataUrl !== "string" || !dataUrl.trim()) {
    return { ok: false, message: "Image is required" };
  }

  const trimmed = dataUrl.trim();
  if (!trimmed.startsWith("data:")) {
    return { ok: false, message: "Invalid image payload" };
  }

  if (!trimmed.startsWith("data:image")) {
    return {
      ok: false,
      message: `Only ${formatAllowedTypesLabel()} images are allowed`,
    };
  }

  const match = DATA_URL_RE.exec(trimmed);
  if (!match) {
    return {
      ok: false,
      message: `Only ${formatAllowedTypesLabel()} images are allowed (max ${MAX_PROFILE_IMAGE_MB} MB)`,
    };
  }

  const mime = match[1].toLowerCase();
  if (!isAllowedProfileImageMime(mime)) {
    return {
      ok: false,
      message: `Unsupported image type. Allowed: ${formatAllowedTypesLabel()}`,
    };
  }

  const base64 = match[2];
  let byteLength;
  try {
    byteLength = Buffer.byteLength(base64, "base64");
  } catch {
    return { ok: false, message: "Invalid image encoding" };
  }

  if (!Number.isFinite(byteLength) || byteLength <= 0) {
    return { ok: false, message: "Image file is empty" };
  }

  if (byteLength > MAX_PROFILE_IMAGE_BYTES) {
    return {
      ok: false,
      message: `Image must be ${MAX_PROFILE_IMAGE_MB} MB or smaller`,
    };
  }

  return { ok: true };
}

function formatAllowedTypesLabel() {
  return "JPEG, PNG, WebP";
}
