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
  await db.runSql(`
    ALTER TABLE waybill_audit_logs
      MODIFY COLUMN action ENUM('CREATE', 'UPDATE', 'DELETE', 'ADD_REFUELING', 'DELETE_REFUELING', 'RESTORE') NOT NULL,
      ADD COLUMN snapshot_json LONGTEXT NULL AFTER changes_json;
  `);
};

exports.down = async function (db) {
  await db.runSql(`
    ALTER TABLE waybill_audit_logs
      DROP COLUMN snapshot_json,
      MODIFY COLUMN action ENUM('CREATE', 'UPDATE', 'DELETE', 'ADD_REFUELING', 'DELETE_REFUELING') NOT NULL;
  `);
};

exports._meta = {
  version: 1,
};
