"use strict";

var dbm;
var type;
var seed;

exports.setup = function (options, seedLink) {
  dbm = options.dbmigrate;
  type = dbm.dataType;
  seed = seedLink;
};

exports.up = async function (db) {
  const [cols] = await db.runSql(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'waybills'
       AND COLUMN_NAME IN ('pre_trip_medical_at', 'post_trip_medical_at')`,
  );
  const existing = new Set((cols || []).map((r) => r.COLUMN_NAME));
  if (!existing.has("pre_trip_medical_at")) {
    await db.runSql(`
      ALTER TABLE waybills
        ADD COLUMN pre_trip_medical_at DATETIME NULL AFTER actual_end_at;
    `);
  }
  if (!existing.has("post_trip_medical_at")) {
    await db.runSql(`
      ALTER TABLE waybills
        ADD COLUMN post_trip_medical_at DATETIME NULL AFTER pre_trip_medical_at;
    `);
  }
};

exports.down = async function (db) {
  await db.runSql(`
    ALTER TABLE waybills
      DROP COLUMN IF EXISTS post_trip_medical_at,
      DROP COLUMN IF EXISTS pre_trip_medical_at;
  `);
};

exports._meta = {
  version: 1,
};
