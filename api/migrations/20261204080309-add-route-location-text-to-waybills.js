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
      ADD COLUMN departure_location_text TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL AFTER departure_address_id,
      ADD COLUMN destination_location_text TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL AFTER destination_address_id;
    `,
    callback,
  );
};

exports.down = function (db, callback) {
  db.runSql(
    `
    ALTER TABLE waybills
      DROP COLUMN departure_location_text,
      DROP COLUMN destination_location_text;
    `,
    callback,
  );
};

exports._meta = {
  version: 1,
};
