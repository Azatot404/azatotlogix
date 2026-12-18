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
    CREATE TABLE IF NOT EXISTS waybill_tank_telemetries (
      id VARCHAR(36) NOT NULL PRIMARY KEY,
      waybill_id VARCHAR(36) NOT NULL,
      tank_id VARCHAR(36) NOT NULL,
      fuel_start DECIMAL(10, 2) NULL,
      fuel_end DECIMAL(10, 2) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_waybill_tank_telemetries_waybill_tank (waybill_id, tank_id),
      KEY idx_waybill_tank_telemetries_waybill_id (waybill_id),
      KEY idx_waybill_tank_telemetries_tank_id (tank_id),
      CONSTRAINT fk_wtt_waybill
        FOREIGN KEY (waybill_id) REFERENCES waybills(id)
        ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT fk_wtt_tank
        FOREIGN KEY (tank_id) REFERENCES vehicle_tanks(id)
        ON DELETE CASCADE ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    callback,
  );
};

exports.down = function (db, callback) {
  db.runSql(
    `
    DROP TABLE IF EXISTS waybill_tank_telemetries;
    `,
    callback,
  );
};

exports._meta = {
  version: 1,
};
