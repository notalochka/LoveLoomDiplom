export const MAX_PROFILE_IMAGE_MB = 5;

export const MAX_PROFILE_IMAGE_BYTES = MAX_PROFILE_IMAGE_MB * 1024 * 1024;

export const ALLOWED_PROFILE_IMAGE_EXTENSIONS = [
  "jpg",
  "jpeg",
  "png",
  "webp",
];

export const ALLOWED_PROFILE_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

const EXTENSION_SET = new Set(ALLOWED_PROFILE_IMAGE_EXTENSIONS);
const MIME_SET = new Set(ALLOWED_PROFILE_IMAGE_MIME_TYPES);

export const PROFILE_IMAGE_ACCEPT =
  ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp";

export function profileImageUploadHint() {
  return `JPG, PNG or WebP, max ${MAX_PROFILE_IMAGE_MB} MB`;
}

export function isAllowedProfileImageExtension(ext) {
  if (typeof ext !== "string") return false;
  return EXTENSION_SET.has(ext.trim().toLowerCase().replace(/^\./, ""));
}

export function isAllowedProfileImageMime(mime) {
  if (typeof mime !== "string") return false;
  return MIME_SET.has(mime.trim().toLowerCase());
}

export function extensionFromFileName(fileName) {
  if (typeof fileName !== "string") return "";
  const base = fileName.trim().toLowerCase();
  const dot = base.lastIndexOf(".");
  if (dot < 0 || dot === base.length - 1) return "";
  return base.slice(dot + 1);
}
