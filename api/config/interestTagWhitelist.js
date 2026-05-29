import {
  PROFILE_INTEREST_CATALOG,
  PROFILE_INTEREST_CATEGORIES,
} from "./profileInterestCatalog.js";

export function getAllProfileInterestTagsSet() {
  const s = new Set();
  for (const cat of PROFILE_INTEREST_CATEGORIES) {
    for (const t of PROFILE_INTEREST_CATALOG[cat]) {
      s.add(String(t).trim().toLowerCase());
    }
  }
  return s;
}
