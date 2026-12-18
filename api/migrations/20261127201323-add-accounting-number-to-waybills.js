"use strict";

var dbm;
var type;
var seed;

exports.setup = function (options, seedLink) {
  dbm = options.dbmigrate;
  type = dbm.dataType;
  seed = seedLink;
};

exports.up = function (db, callback) {
  db.runSql(
    `
    ALTER TABLE waybills
      ADD COLUMN accounting_number VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL AFTER waybill_number,
      ADD UNIQUE KEY uq_waybills_accounting_number (accounting_number);
    `,
    callback,
  );
};

exports.down = function (db, callback) {
  db.runSql(
    `
    ALTER TABLE waybills
      DROP INDEX uq_waybills_accounting_number,
      DROP COLUMN accounting_number;
    `,
    callback,
  );
};

exports._meta = {
  version: 1,
};
