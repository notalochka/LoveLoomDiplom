const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAME_RE = /^[\p{L}][\p{L}\p{M}\s'.,-]*$/u;

export const EMAIL_MAX_LENGTH = 254;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 64;
export const NAME_MAX_LENGTH = 100;
export const BIO_MAX_LENGTH = 500;
export const AGE_MIN = 18;
export const AGE_MAX = 99;

const COMMON_WEAK_PASSWORDS = new Set([
  "12345678",
  "123456789",
  "1234567890",
  "password",
  "password1",
  "password123",
  "qwerty123",
  "qwertyuiop",
  "11111111",
  "00000000",
  "87654321",
  "iloveyou",
  "admin123",
  "welcome123",
  "letmein123",
  "abc12345",
]);

function asString(value) {
  return typeof value === "string" ? value : "";
}

function normalizeSpaces(value) {
  return asString(value).trim().replace(/\s+/g, " ");
}

function normalizeComparable(value) {
  return asString(value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

function parseInteger(value) {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isInteger(parsed)) return parsed;
  }
  return null;
}

export function normalizeEmailInput(value) {
  return asString(value).trim().toLowerCase();
}

export function normalizeNameInput(value) {
  return normalizeSpaces(value);
}

export function validateEmail(value, { required = false } = {}) {
  const email = normalizeEmailInput(value);

  if (!email) {
    if (!required) return { ok: true, value: "" };
    return { ok: false, message: "Email is required" };
  }

  if (email.length > EMAIL_MAX_LENGTH) {
    return {
      ok: false,
      message: `Email must be at most ${EMAIL_MAX_LENGTH} characters`,
    };
  }

  if (!EMAIL_RE.test(email)) {
    return { ok: false, message: "Enter a valid email address" };
  }

  return { ok: true, value: email };
}

export function validateName(value, { required = false } = {}) {
  const name = normalizeNameInput(value);

  if (!name) {
    if (!required) return { ok: true, value: "" };
    return { ok: false, message: "Name is required" };
  }

  if (name.length > NAME_MAX_LENGTH) {
    return {
      ok: false,
      message: `Name must be at most ${NAME_MAX_LENGTH} characters`,
    };
  }

  if (!NAME_RE.test(name)) {
    return {
      ok: false,
      message:
        "Name may contain only letters, spaces, apostrophes, commas, periods, and hyphens",
    };
  }

  return { ok: true, value: name };
}

export function validateAge(value, { required = false } = {}) {
  const age = parseInteger(value);

  if (age === null) {
    if (!required && (value === undefined || value === null || value === "")) {
      return { ok: true, value: undefined };
    }
    return { ok: false, message: "Age must be a whole number" };
  }

  if (age < AGE_MIN || age > AGE_MAX) {
    return {
      ok: false,
      message: `Age must be between ${AGE_MIN} and ${AGE_MAX}`,
    };
  }

  return { ok: true, value: age };
}

export function validateBio(value) {
  const bio = asString(value);
  if (bio.length > BIO_MAX_LENGTH) {
    return {
      ok: false,
      message: `Bio must be at most ${BIO_MAX_LENGTH} characters`,
    };
  }
  return { ok: true, value: bio.trim() };
}

export function validateGender(value, { required = false } = {}) {
  const gender = asString(value).trim().toLowerCase();
  if (!gender) {
    if (!required) return { ok: true, value: "" };
    return { ok: false, message: "Gender is required" };
  }
  if (!["man", "woman"].includes(gender)) {
    return { ok: false, message: 'Gender must be either "man" or "woman"' };
  }
  return { ok: true, value: gender };
}

export function validateGenderPreference(value, { required = false } = {}) {
  const genderPreference = asString(value).trim().toLowerCase();
  if (!genderPreference) {
    if (!required) return { ok: true, value: "" };
    return { ok: false, message: "Interested in is required" };
  }
  if (!["man", "woman", "everyone"].includes(genderPreference)) {
    return {
      ok: false,
      message: 'Interested in must be "man", "woman", or "everyone"',
    };
  }
  return { ok: true, value: genderPreference };
}

function passwordTooSimilarToPersonalData(password, { name = "", email = "" } = {}) {
  const normalizedPassword = normalizeComparable(password);
  if (!normalizedPassword || normalizedPassword.length < 3) return false;

  const emailValue = normalizeEmailInput(email);
  const candidates = [
    normalizeComparable(name),
    normalizeComparable(emailValue),
    normalizeComparable(emailValue.split("@")[0] || ""),
  ].filter((candidate) => candidate.length >= 3);

  return candidates.some(
    (candidate) =>
      normalizedPassword.includes(candidate) || candidate.includes(normalizedPassword)
  );
}

export function validatePassword(
  value,
  { required = false, name = "", email = "" } = {}
) {
  const password = asString(value);

  if (!password) {
    if (!required) return { ok: true, value: "" };
    return { ok: false, message: "Password is required" };
  }

  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
    return {
      ok: false,
      message: `Password must be ${PASSWORD_MIN_LENGTH}-${PASSWORD_MAX_LENGTH} characters long`,
    };
  }

  if (/^\d+$/.test(password)) {
    return { ok: false, message: "Password cannot contain only numbers" };
  }

  if (COMMON_WEAK_PASSWORDS.has(password.toLowerCase())) {
    return { ok: false, message: "Choose a stronger password" };
  }

  if (passwordTooSimilarToPersonalData(password, { name, email })) {
    return {
      ok: false,
      message: "Password is too similar to your name or email",
    };
  }

  return { ok: true, value: password };
}

export function validateAgeSearchRange(minValue, maxValue) {
  const min = validateAge(minValue, { required: true });
  if (!min.ok) return min;

  const max = validateAge(maxValue, { required: true });
  if (!max.ok) return max;

  if (min.value > max.value) {
    return {
      ok: false,
      message: "Minimum search age cannot be greater than maximum search age",
    };
  }

  return {
    ok: true,
    value: {
      min: min.value,
      max: max.value,
    },
  };
}
