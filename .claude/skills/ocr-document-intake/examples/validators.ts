// Validatori PURI per i dati estratti dai documenti (coperti da test in validators.test.ts).
// Copiali in app/backend/src/intake/validators.ts e usali sia nel backend sia nel frontend.

/** Importo scritto all'italiana ("1.234,56", "€ 12,50", "-3,00") → centesimi interi. null se non leggibile. */
export function parseEuroToCents(text: string | null | undefined): number | null {
  if (!text) return null;
  let s = text.replace(/[€\s]|EUR/gi, "");
  const negative = s.startsWith("-");
  s = s.replace(/^[-+]/, "");
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$|^\d+(\.\d{1,2})?$/.test(s)) return null;
  let euros: string;
  let decimals = "0";
  if (s.includes(",")) {
    // formato italiano: punto = migliaia, virgola = decimali
    [euros, decimals = "0"] = s.replace(/\./g, "").split(",") as [string, string?];
  } else if (/^\d+\.\d{1,2}$/.test(s)) {
    // "12.50": punto decimale (alcuni scontrini)
    [euros, decimals = "0"] = s.split(".") as [string, string?];
  } else {
    euros = s.replace(/\./g, "");
  }
  const cents = Number(euros) * 100 + Number(decimals.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) return null;
  return negative ? -cents : cents;
}

/** Partita IVA italiana: 11 cifre con cifra di controllo. */
export function isValidPartitaIva(value: string | null | undefined): boolean {
  const v = (value ?? "").replace(/^IT/i, "").replace(/\s/g, "");
  if (!/^\d{11}$/.test(v) || v === "00000000000") return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    let d = Number(v[i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return (10 - (sum % 10)) % 10 === Number(v[10]);
}

/** Codice fiscale di persona fisica (solo formato; il carattere di controllo va verificato a parte se richiesto). */
export function looksLikeCodiceFiscale(value: string | null | undefined): boolean {
  return /^[A-Z]{6}\d{2}[A-EHLMPR-T]\d{2}[A-Z]\d{3}[A-Z]$/i.test((value ?? "").replace(/\s/g, ""));
}

/** Data italiana "gg/mm/aaaa" o "gg-mm-aa" → "aaaa-mm-gg"; null se non valida. */
export function parseItalianDate(text: string | null | undefined): string | null {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec((text ?? "").trim());
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  let year = Number(m[3]);
  if (year < 100) year += year >= 70 ? 1900 : 2000;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Data plausibile per un documento: non nel futuro e non più vecchia di `maxYears`. */
export function isPlausibleDocumentDate(iso: string, today = new Date(), maxYears = 10): boolean {
  const d = new Date(`${iso}T00:00:00Z`);
  const limit = new Date(today);
  limit.setUTCFullYear(limit.getUTCFullYear() - maxYears);
  return d.getTime() <= today.getTime() && d.getTime() >= limit.getTime();
}

/**
 * Coerenza dei totali: somma delle righe = imponibile, imponibile + IVA = totale.
 * Tolleranza di pochi centesimi per gli arrotondamenti di riga.
 */
export function checkTotals(input: {
  lineAmountsCents: number[];
  imponibileCents: number | null;
  ivaCents: number | null;
  totaleCents: number | null;
  toleranceCents?: number;
}): string[] {
  const tol = input.toleranceCents ?? 2;
  const issues: string[] = [];
  const sumLines = input.lineAmountsCents.reduce((a, b) => a + b, 0);
  if (input.imponibileCents !== null && input.lineAmountsCents.length > 0 && Math.abs(sumLines - input.imponibileCents) > tol) {
    issues.push(`La somma delle righe (${fmt(sumLines)}) non corrisponde all'imponibile (${fmt(input.imponibileCents)}).`);
  }
  if (input.imponibileCents !== null && input.ivaCents !== null && input.totaleCents !== null) {
    if (Math.abs(input.imponibileCents + input.ivaCents - input.totaleCents) > tol) {
      issues.push(`Imponibile + IVA (${fmt(input.imponibileCents + input.ivaCents)}) non corrisponde al totale (${fmt(input.totaleCents)}).`);
    }
  }
  return issues;
}

const fmt = (cents: number) =>
  new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(cents / 100);
