import {
  MAX_PROFILE_IMAGE_BYTES,
  MAX_PROFILE_IMAGE_MB,
  extensionFromFileName,
  isAllowedProfileImageExtension,
  isAllowedProfileImageMime,
  profileImageUploadHint,
} from "../config/profileImageUpload.js";

const DATA_URL_RE =
  /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+=*)\s*$/i;

/**
 * @returns {{ ok: true } | { ok: false, message: string }}
 */
export function validateProfileImageDataUrl(dataUrl) {
  if (typeof dataUrl !== "string" || !dataUrl.trim()) {
    return { ok: false, message: "No image selected" };
  }

  const trimmed = dataUrl.trim();
  if (!trimmed.startsWith("data:image")) {
    return {
      ok: false,
      message: `Allowed formats: ${profileImageUploadHint()}`,
    };
  }

  const match = DATA_URL_RE.exec(trimmed);
  if (!match || !isAllowedProfileImageMime(match[1].toLowerCase())) {
    return {
      ok: false,
      message: `Allowed formats: ${profileImageUploadHint()}`,
    };
  }

  const base64 = match[2];
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  const byteLength = Math.floor((base64.length * 3) / 4) - padding;

  if (byteLength <= 0) {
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

/**
 * @returns {{ ok: true } | { ok: false, message: string }}
 */
export function validateProfileImageFile(file) {
  if (!file || typeof file !== "object") {
    return { ok: false, message: "No file selected" };
  }

  const ext = extensionFromFileName(file.name);
  const extOk = isAllowedProfileImageExtension(ext);
  const mime = typeof file.type === "string" ? file.type.trim().toLowerCase() : "";
  const mimeOk = mime ? isAllowedProfileImageMime(mime) : false;

  if (!extOk) {
    return {
      ok: false,
      message: `Allowed formats: ${profileImageUploadHint()}`,
    };
  }

  if (mime && !mimeOk) {
    return {
      ok: false,
      message: `Unsupported image type. ${profileImageUploadHint()}`,
    };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, message: "Image file is empty" };
  }

  if (file.size > MAX_PROFILE_IMAGE_BYTES) {
    return {
      ok: false,
      message: `Image must be ${MAX_PROFILE_IMAGE_MB} MB or smaller`,
    };
  }

  return { ok: true };
}
