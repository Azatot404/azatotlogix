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
    ALTER TABLE waybill_refuelings
      ADD COLUMN tank_id VARCHAR(36) NULL AFTER fuel_type_id,
      ADD INDEX idx_wr_tank_id (tank_id),
      ADD CONSTRAINT fk_wr_vehicle_tank
        FOREIGN KEY (tank_id) REFERENCES vehicle_tanks(id)
        ON DELETE SET NULL ON UPDATE CASCADE;
    `,
    callback,
  );
};

exports.down = function (db, callback) {
  db.runSql(
    `
    ALTER TABLE waybill_refuelings
      DROP FOREIGN KEY fk_wr_vehicle_tank,
      DROP INDEX idx_wr_tank_id,
      DROP COLUMN tank_id;
    `,
    callback,
  );
};

exports._meta = {
  version: 1,
};
