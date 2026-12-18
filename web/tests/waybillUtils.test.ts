import test from "node:test";
import assert from "node:assert/strict";
import {
  formatDate,
  formatDateTime,
  formatRoutePointLabel,
  parseAsMskDate,
  resolveReferenceDateForPreviousTelemetry,
  toDateTimeLocalInput,
  toInputDate,
  toIssueDateTimeLocalValue,
  validateRequiredTanks,
} from "../app/waybills/components/waybillUtils";

test("parseAsMskDate handles ISO UTC, naive MSK, date-only, and rejects calendar overflow", () => {
  const utc = parseAsMskDate("2026-12-09T21:00:00.000Z");
  assert.ok(utc);
  assert.equal(utc.toISOString(), "2026-12-09T21:00:00.000Z");

  const naive = parseAsMskDate("2026-12-10T08:30:00.000");
  assert.ok(naive);
  assert.equal(naive.toISOString(), "2026-12-10T05:30:00.000Z");

  const dateOnly = parseAsMskDate("2026-12-10");
  assert.ok(dateOnly);
  assert.equal(dateOnly.toISOString(), "2026-12-09T21:00:00.000Z");

  assert.equal(parseAsMskDate("2026-02-31"), null);
  assert.equal(parseAsMskDate("2026-13-01T10:00"), null);
  assert.equal(parseAsMskDate("invalid-date"), null);
});

test("formatDate and formatDateTime format cleanly in MSK without double commas", () => {
  assert.equal(formatDate("2026-12-09T21:00:00.000Z"), "10.12.2026");
  assert.equal(formatDate("2026-12-10"), "10.12.2026");
  assert.equal(formatDateTime("2026-12-10T08:05:00.000Z"), "10.12.2026, 11:05");
  assert.equal(formatDateTime("2026-12-10 14:30:00"), "10.12.2026, 14:30");
  assert.equal(formatDate(null), "—");
});

test("toDateTimeLocalInput and toInputDate convert UTC to MSK without off-by-one-day bug", () => {
  assert.equal(toInputDate("2026-12-09T21:00:00.000Z"), "2026-12-10");
  assert.equal(toDateTimeLocalInput("2026-12-09T21:00:00.000Z"), "2026-12-10T00:00");
  assert.equal(toDateTimeLocalInput("2026-12-10T11:35:00.000Z"), "2026-12-10T14:35");
});

test("toIssueDateTimeLocalValue converts ISO UTC to MSK instead of slicing UTC prefix", () => {
  const fallback = "2026-12-10T12:00";
  assert.equal(
    toIssueDateTimeLocalValue("2026-12-09T21:00:00.000Z", fallback),
    "2026-12-10T00:00",
  );
  assert.equal(
    toIssueDateTimeLocalValue("2026-12-10T11:35:00.000Z", fallback),
    "2026-12-10T14:35",
  );
  assert.equal(
    toIssueDateTimeLocalValue("2026-12-10T14:35", fallback),
    "2026-12-10T14:35",
  );
  assert.equal(
    toIssueDateTimeLocalValue("2026-12-10", fallback),
    "2026-12-10T00:00",
  );
  assert.equal(toIssueDateTimeLocalValue("", fallback), fallback);
});

test("resolveReferenceDateForPreviousTelemetry prioritizes plannedStartAt over issueDate", () => {
  assert.equal(
    resolveReferenceDateForPreviousTelemetry({
      plannedStartAt: "2026-12-11T08:00",
      issueDate: "2026-12-10T18:00",
    }),
    "2026-12-11T08:00",
  );
  assert.equal(
    resolveReferenceDateForPreviousTelemetry({
      plannedStartAt: "",
      issueDate: "2026-12-10T18:00",
    }),
    "2026-12-10T18:00",
  );
  assert.equal(
    resolveReferenceDateForPreviousTelemetry({
      plannedStartAt: "2026-12-11",
      issueDate: "2026-12-10",
    }),
    "2026-12-11T08:00:00",
  );
  assert.equal(resolveReferenceDateForPreviousTelemetry({}), "");
});

test("validateRequiredTanks requires all vehicle tanks to be filled (0 allowed)", () => {
  const tanks = [
    { id: "t1", name: "Бак 1", tankNumber: 1 },
    { id: "t2", name: "Бак 2", tankNumber: 2 },
  ];

  const errMissingSecond = validateRequiredTanks(
    tanks,
    { t1: "150", t2: "" },
    "при выезде",
  );
  assert.match(errMissingSecond || "", /Бак 2/);

  const errNegative = validateRequiredTanks(
    tanks,
    { t1: "150", t2: "-5" },
    "при возвращении",
  );
  assert.match(errNegative || "", /Некорректный остаток/);

  assert.equal(
    validateRequiredTanks(tanks, { t1: "150", t2: "0" }, "при выезде"),
    null,
  );
});

test("formatRoutePointLabel resolves displayText, clientName, locationText, address, and fallback", () => {
  assert.equal(
    formatRoutePointLabel({
      clientName: "ООО Ромашка",
      displayText: "ООО Ромашка (Москва)",
      locationText: "Склад 1",
    }),
    "ООО Ромашка (Москва)",
  );
  assert.equal(
    formatRoutePointLabel({ clientName: "ООО Ромашка", locationText: "Склад 1" }),
    "ООО Ромашка",
  );
  assert.equal(
    formatRoutePointLabel({ clientName: null, locationText: "  г. Казань, ул. Ленина 10  " }),
    "г. Казань, ул. Ленина 10",
  );
  assert.equal(
    formatRoutePointLabel({ address: "ул. Мира, д. 5" }),
    "ул. Мира, д. 5",
  );
  assert.equal(formatRoutePointLabel({ displayText: "   " }), "—");
  assert.equal(formatRoutePointLabel(null), "—");
  assert.equal(formatRoutePointLabel(undefined), "—");
});
