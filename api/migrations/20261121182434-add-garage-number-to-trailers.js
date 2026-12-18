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
    ALTER TABLE trailers
      ADD COLUMN garage_number VARCHAR(50) NULL COLLATE utf8mb4_unicode_ci AFTER license_plate;
  `,
    callback,
  );
};

exports.down = function (db, callback) {
  db.runSql(
    `
    ALTER TABLE trailers
      DROP COLUMN garage_number;
  `,
    callback,
  );
};

exports._meta = {
  version: 1,
};
