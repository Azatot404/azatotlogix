const test = require("node:test");
const assert = require("node:assert/strict");
const JSZip = require("jszip");
const { generateWaybillExcelBuffer } = require("../src/services/waybillExcelService");

test("generateWaybillExcelBuffer falls back to total fuelStart on multi-tank vehicles and sets fitToWidth=1", async () => {
  const buf = await generateWaybillExcelBuffer({
    id: "wb-77",
    waybillNumber: "0077",
    issueDate: "2026-12-05T07:53:00.000Z",
    plannedStartAt: "2026-12-05T08:00:00.000Z",
    plannedEndAt: "2026-12-11T17:00:00.000Z",
    actualEndAt: "2026-12-11T07:57:00.000Z",
    isDangerousCargo: false,
    vehicle: {
      brandModel: "SCANIA C4X200 ADR FL",
      licensePlate: "Р 415 НТ 198",
      tanks: [
        { id: "t1", tankNumber: 1, name: "Бак 1", fuelType: { name: "СПГ" }, fuelConsumption: 33 },
        { id: "t2", tankNumber: 2, name: "Бак 2", fuelType: { name: "ДТ" }, fuelConsumption: 0 },
      ],
    },
    driver: { fullName: "Петров Игорь Александрович", tabNumber: "45" },
    telemetry: {
      startOdometer: 673517,
      endOdometer: 675896,
      fuelStart: 713,
      fuelGiven: 1158,
      fuelEnd: 562.45,
      tanks: [],
    },
    refuelings: [
      { tankId: "t1", unit: "LITERS", quantity: 1158, equivalentLiters: 1158, fuelType: { name: "СПГ" } },
    ],
  });

  const zip = await JSZip.loadAsync(buf);
  const sheet1 = await zip.file("xl/worksheets/sheet1.xml").async("string");
  const pageSetup = sheet1.match(/<pageSetup[^>]*>/)?.[0] || "";

  assert.match(pageSetup, /fitToWidth="1"/);
  assert.match(pageSetup, /fitToHeight="0"/);
  assert.match(pageSetup, /orientation="landscape"/);

  // В sharedStrings.xml должно попасть общее значение fuelStart = 713
  const sharedStrings = await zip.file("xl/sharedStrings.xml").async("string");
  assert.match(sharedStrings, />713</);
});

test("generateWaybillExcelBuffer produces valid inlineStr XML for second tank AA23 without stray slash", async () => {
  const buf = await generateWaybillExcelBuffer({
    id: "wb-24",
    waybillNumber: "0024",
    issueDate: "2026-12-06T21:00:00.000Z",
    plannedStartAt: "2026-12-07T11:00:00.000Z",
    plannedEndAt: "2026-12-11T11:00:00.000Z",
    actualStartAt: "2026-12-07T11:05:00.000Z",
    actualEndAt: "2026-12-11T09:01:00.000Z",
    status: "CLOSED",
    isDangerousCargo: true,
    vehicle: {
      brandModel: "КАМАЗ Т1840 5490-5P",
      licensePlate: "М 248 ТУ 198",
      tanks: [
        { id: "t1", tankNumber: 1, name: "Бак 1", fuelType: { name: "ДТ" }, fuelConsumption: 1 },
        { id: "t2", tankNumber: 2, name: "Бак 2", fuelType: { name: "СПГ" }, fuelConsumption: 50 },
      ],
    },
    driver: { fullName: "Смирнов Дмитрий Алексеевич", tabNumber: "63" },
    telemetry: {
      startOdometer: 501309,
      endOdometer: 503199,
      fuelStart: 201,
      fuelGiven: 0,
      fuelEnd: 0,
      tanks: [
        { tankId: "t1", fuelStart: 1, fuelEnd: 0 },
        { tankId: "t2", fuelStart: 200, fuelEnd: 0 },
      ],
    },
    refuelings: [],
  });

  const zip = await JSZip.loadAsync(buf);
  const sheet1 = await zip.file("xl/worksheets/sheet1.xml").async("string");

  assert.equal(/<c\b[^>]*\/\s+/.test(sheet1), false);
  assert.match(
    sheet1,
    /<c\s+r="AA23"\s+s="22"\s+t="inlineStr"><is><t>0<\/t><\/is><\/c>/,
  );
  assert.match(
    sheet1,
    /<c\s+r="Y23"\s+s="22"\s+t="inlineStr"><is><t>200<\/t><\/is><\/c>/,
  );

  // Дата и время фактического выезда и возвращения (ДД.ММ.ГГ ЧЧ:ММ МСК) должны попадать в sharedStrings
  const sharedStrings = await zip.file("xl/sharedStrings.xml").async("string");
  assert.match(sharedStrings, />07\.12\.26 14:05</);
  assert.match(sharedStrings, />11\.12\.26 12:01</);
});

test("generateWaybillExcelBuffer populates both trailer1 and trailer2 when two trailers are attached", async () => {
  const buf = await generateWaybillExcelBuffer({
    id: "wb-2tr",
    waybillNumber: "0099",
    issueDate: "2026-12-15T08:00:00.000Z",
    vehicle: { brandModel: "SCANIA", licensePlate: "А111АА198", tanks: [] },
    driver: { fullName: "Тестов Тест Тестович" },
    trailers: [
      { id: "tr-1", brandModel: "GUT TRAILER CSA", licensePlate: "ВХ 0125 78", garageNumber: "Г-01" },
      { id: "tr-2", brandModel: "SCHMITZ SKO 24", licensePlate: "ЕК 4733 78", garageNumber: "Г-02" },
    ],
    telemetry: { startOdometer: 100, endOdometer: 200, fuelStart: 50, fuelEnd: 20, tanks: [] },
    refuelings: [],
  });

  const zip = await JSZip.loadAsync(buf);
  const sharedStrings = await zip.file("xl/sharedStrings.xml").async("string");
  assert.match(sharedStrings, />ВХ 0125 78</);
  assert.match(sharedStrings, />ЕК 4733 78</);
  assert.match(sharedStrings, />Г-01</);
  assert.match(sharedStrings, />Г-02</);
});

test("generateWaybillExcelBuffer uses custom per-waybill tank fuelConsumption over vehicle default", async () => {
  const buf = await generateWaybillExcelBuffer({
    id: "wb-custom-norm",
    waybillNumber: "0099",
    issueDate: "2026-12-06T09:00:00.000Z",
    plannedStartAt: "2026-12-06T09:00:00.000Z",
    plannedEndAt: "2026-12-06T18:00:00.000Z",
    actualEndAt: "2026-12-06T18:00:00.000Z",
    isDangerousCargo: false,
    vehicle: {
      brandModel: "SCANIA",
      licensePlate: "А 111 АА 198",
      tanks: [
        { id: "t1", tankNumber: 1, name: "Бак 1", fuelType: { name: "ДТ" }, fuelConsumption: 25 },
      ],
    },
    driver: { fullName: "Иванов Иван Иванович", tabNumber: "1" },
    telemetry: {
      startOdometer: 1000,
      endOdometer: 1200, // distance = 200 km
      fuelStart: 100,
      fuelGiven: 0,
      fuelEnd: 30,
      tanks: [
        { tankId: "t1", fuelStart: 100, fuelEnd: 30, customFuelConsumption: 35, fuelConsumption: 35 },
      ],
    },
    refuelings: [],
  });

  const zip = await JSZip.loadAsync(buf);
  const sharedStrings = await zip.file("xl/sharedStrings.xml").async("string");
  // 200 km * 35 / 100 = 70.00 (not 50.00 from default 25)
  assert.match(sharedStrings, />70\.00</);
});

test("WaybillMonthlyRegisterModel resolves per-waybill custom tank fuelConsumption and computes fuel norm", () => {
  const WaybillMonthlyRegisterModel = require("../src/models/waybill/waybill_monthly_register_model");
  const vehicle = {
    id: "v1",
    tanks: [
      { id: "t1", tankNumber: 1, name: "Бак 1", fuelConsumption: 25, fuelTypeName: "ДТ" },
      { id: "t2", tankNumber: 2, name: "Бак 2", fuelConsumption: 10, fuelTypeName: "СПГ" },
    ],
  };
  const telems = [
    { tankId: "t1", fuelStart: 100, fuelEnd: 40, customFuelConsumption: 32, defaultFuelConsumption: 25, fuelConsumption: 32 },
  ];

  // Single tank filter -> uses custom 32
  const singleRate = WaybillMonthlyRegisterModel._resolveRowTankRates(vehicle, telems, "t1");
  assert.equal(singleRate.fuelConsumptionRate, 32);
  assert.equal(singleRate.defaultFuelConsumptionRate, 25);
  assert.equal(singleRate.isCustomFuelConsumption, true);
  assert.equal(singleRate.editableTankId, "t1");
  assert.equal(WaybillMonthlyRegisterModel._calcFuelNorm(200, vehicle, telems, "t1"), 64);

  // All tanks -> 32 (custom t1) + 10 (default t2) = 42
  const allRate = WaybillMonthlyRegisterModel._resolveRowTankRates(vehicle, telems, null);
  assert.equal(allRate.fuelConsumptionRate, 42);
  assert.equal(allRate.defaultFuelConsumptionRate, 35);
  assert.equal(allRate.isCustomFuelConsumption, true);
  assert.equal(allRate.tankRates.length, 2);
  assert.equal(WaybillMonthlyRegisterModel._calcFuelNorm(200, vehicle, telems, null), 84);
});
