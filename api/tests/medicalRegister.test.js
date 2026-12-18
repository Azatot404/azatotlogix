const test = require("node:test");
const assert = require("node:assert/strict");
const db = require("../src/config/db");
const WaybillMedicalRegisterModel = require("../src/models/waybill/waybill_medical_register_model");
const {
  generateMedicalRegisterExcelBuffer,
} = require("../src/services/medicalRegisterExcelService");

test("WaybillMedicalRegisterModel filters CLOSED waybills by issue_date month and keeps empty preTrip when null", async () => {
  const originalQuery = db.query;
  const queries = [];
  db.query = async (sql, params) => {
    queries.push({ sql, params });
    if (sql.includes("FROM company_details")) {
      return [[{ id: "c1", name: 'ООО "Демо Логистика"' }]];
    }
    if (sql.includes("FROM waybills w")) {
      return [[
        {
          waybillId: "wb-19",
          waybillNumber: "19",
          accountingNumber: null,
          issueDate: "2026-12-04T08:00:00.000Z",
          actualStartAt: "2026-12-05T08:00:00.000Z",
          actualEndAt: "2026-12-09T12:09:00.000Z",
          preTripMedicalAt: "2026-12-05T07:20:00.000Z",
          postTripMedicalAt: "2026-12-09T12:29:00.000Z",
          vehicleId: "v1",
          vehicleBrandModel: "SCANIA",
          vehicleLicensePlate: "А001АА78",
          driverId: "d1",
          driverFullName: "Иванов Иван Иванович",
          driverTabNumber: "12",
        },
        {
          waybillId: "wb-old",
          waybillNumber: "15",
          accountingNumber: null,
          issueDate: "2026-12-02T08:00:00.000Z",
          actualStartAt: null,
          actualEndAt: "2026-12-03T15:00:00.000Z",
          preTripMedicalAt: null,
          postTripMedicalAt: null,
          vehicleId: "v1",
          vehicleBrandModel: "SCANIA",
          vehicleLicensePlate: "А001АА78",
          driverId: "d1",
          driverFullName: "Иванов Иван Иванович",
          driverTabNumber: "12",
        },
      ]];
    }
    return [[]];
  };

  try {
    const report = await WaybillMedicalRegisterModel.buildMedicalRegister({
      month: "2026-12",
    });

    const wbQuery = queries.find((q) => q.sql.includes("FROM waybills w"));
    assert.ok(wbQuery.sql.includes("w.status IN ('CLOSED', 'COMPLETED')"));
    assert.ok(wbQuery.sql.includes("DATE_FORMAT(w.issue_date, '%Y-%m') = ?"));
    assert.equal(report.rows.length, 2);

    assert.equal(report.rows[0].issueDateDisplay, "4.12.26.");
    assert.equal(report.rows[0].waybillNumber, "19");
    assert.equal(report.rows[0].driverShortName, "Иванов И.И.");
    assert.equal(report.rows[0].preTripMedicalDisplay, "05.12.26 10:20");
    assert.equal(report.rows[0].postTripMedicalDisplay, "09.12.26 15:29");

    // Старый ПЛ без времени осмотра остаётся пустым
    assert.equal(report.rows[1].preTripMedicalDisplay, "");
    assert.equal(report.rows[1].postTripMedicalDisplay, "");

    const xlsxBuf = await generateMedicalRegisterExcelBuffer(report, {
      blankRows: 2,
    });
    assert.ok(Buffer.isBuffer(xlsxBuf) && xlsxBuf.length > 1000);
  } finally {
    db.query = originalQuery;
  }
});

test("WaybillMedicalRegisterModel.bulkUpdateMedicalTimes normalizes MSK datetimes and updates in transaction", async () => {
  const originalGetConn = db.getConnection;
  const queries = [];
  let committed = false;
  db.getConnection = async () => ({
    beginTransaction: async () => {},
    query: async (sql, params) => {
      queries.push({ sql, params });
      return [{ affectedRows: 1 }];
    },
    commit: async () => {
      committed = true;
    },
    rollback: async () => {},
    release: () => {},
  });

  try {
    const res = await WaybillMedicalRegisterModel.bulkUpdateMedicalTimes([
      {
        waybillId: "wb-19",
        preTripMedicalAt: "2026-12-05T10:20",
        postTripMedicalAt: "2026-12-09T15:29",
      },
      {
        waybillId: "wb-20",
        preTripMedicalAt: null,
        postTripMedicalAt: "",
      },
    ]);

    assert.equal(committed, true);
    assert.equal(res.updatedCount, 2);
    assert.deepEqual(queries[0].params, [
      "2026-12-05 10:20:00",
      "2026-12-09 15:29:00",
      "wb-19",
    ]);
    assert.deepEqual(queries[1].params, [null, null, "wb-20"]);
  } finally {
    db.getConnection = originalGetConn;
  }
});
