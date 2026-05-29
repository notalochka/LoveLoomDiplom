let cachedCountries = null;
let cachedPromise = null;

export async function getCountries() {
  if (cachedCountries) return cachedCountries;
  if (cachedPromise) return cachedPromise;

  cachedPromise = fetch("https://restcountries.com/v3.1/all?fields=cca2,name")
    .then(async (res) => {
      if (!res.ok) throw new Error("Failed to load countries");
      const data = await res.json();
      const list = (Array.isArray(data) ? data : [])
        .map((c) => ({ code: c?.cca2, name: c?.name?.common }))
        .filter(
          (c) =>
            typeof c.code === "string" &&
            /^[A-Z]{2}$/.test(c.code) &&
            typeof c.name === "string" &&
            c.name.length > 0
        )
        .sort((a, b) => a.name.localeCompare(b.name));
      cachedCountries = list;
      return list;
    })
    .finally(() => {
      cachedPromise = null;
    });

  return cachedPromise;
}

export async function getCountryNameByCode(code) {
  if (!code) return "";
  const normalized = String(code).trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(normalized)) return "";

  const countries = await getCountries();
  const found = countries.find((c) => c.code === normalized);
  return found?.name || normalized;
}

