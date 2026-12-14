import { test } from "node:test";
import assert from "node:assert/strict";
import {
  checkTotals,
  isPlausibleDocumentDate,
  isValidPartitaIva,
  looksLikeCodiceFiscale,
  parseEuroToCents,
  parseItalianDate,
} from "./validators.ts";

test("importi italiani in centesimi", () => {
  assert.equal(parseEuroToCents("1.234,56"), 123456);
  assert.equal(parseEuroToCents("€ 12,5"), 1250);
  assert.equal(parseEuroToCents("12.50"), 1250);
  assert.equal(parseEuroToCents("1.234"), 123400);
  assert.equal(parseEuroToCents("-3,00"), -300);
  assert.equal(parseEuroToCents("0,10"), 10);
  assert.equal(parseEuroToCents("dodici"), null);
  assert.equal(parseEuroToCents("1,2,3"), null);
  assert.equal(parseEuroToCents(null), null);
});

test("partita IVA: cifra di controllo", () => {
  assert.equal(isValidPartitaIva("00743110157"), true);
  assert.equal(isValidPartitaIva("IT00743110157"), true);
  assert.equal(isValidPartitaIva("00743110158"), false);
  assert.equal(isValidPartitaIva("0074311015"), false);
  assert.equal(isValidPartitaIva("00000000000"), false);
});

test("codice fiscale: formato", () => {
  assert.equal(looksLikeCodiceFiscale("RSSMRA85T10A562S"), true);
  assert.equal(looksLikeCodiceFiscale("RSSMRA85T10A562"), false);
});

test("date italiane", () => {
  assert.equal(parseItalianDate("05/03/2026"), "2026-03-05");
  assert.equal(parseItalianDate("5-3-26"), "2026-03-05");
  assert.equal(parseItalianDate("31/02/2026"), null);
  assert.equal(parseItalianDate("2026-03-05"), null);
  const today = new Date("2026-11-15T12:00:00Z");
  assert.equal(isPlausibleDocumentDate("2026-03-05", today), true);
  assert.equal(isPlausibleDocumentDate("2027-01-01", today), false);
  assert.equal(isPlausibleDocumentDate("2010-01-01", today), false);
});

test("coerenza dei totali", () => {
  assert.deepEqual(checkTotals({ lineAmountsCents: [1000, 2000], imponibileCents: 3000, ivaCents: 660, totaleCents: 3660 }), []);
  assert.equal(checkTotals({ lineAmountsCents: [1000, 2000], imponibileCents: 3500, ivaCents: 770, totaleCents: 4270 }).length, 1);
  assert.equal(checkTotals({ lineAmountsCents: [], imponibileCents: 3000, ivaCents: 660, totaleCents: 3700 }).length, 1);
  assert.deepEqual(checkTotals({ lineAmountsCents: [333, 333, 334], imponibileCents: 1001, ivaCents: null, totaleCents: null }), []);
});
