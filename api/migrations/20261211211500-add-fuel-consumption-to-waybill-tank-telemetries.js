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
    SET @col_exists := (
      SELECT COUNT(*)
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'waybill_tank_telemetries'
        AND COLUMN_NAME = 'fuel_consumption'
    );
    SET @sql := IF(
      @col_exists = 0,
      'ALTER TABLE waybill_tank_telemetries ADD COLUMN fuel_consumption DECIMAL(8, 2) NULL AFTER fuel_end',
      'SELECT 1'
    );
    PREPARE stmt FROM @sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
    `,
    callback,
  );
};

exports.down = function (db, callback) {
  db.runSql(
    `
    SET @col_exists := (
      SELECT COUNT(*)
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'waybill_tank_telemetries'
        AND COLUMN_NAME = 'fuel_consumption'
    );
    SET @sql := IF(
      @col_exists > 0,
      'ALTER TABLE waybill_tank_telemetries DROP COLUMN fuel_consumption',
      'SELECT 1'
    );
    PREPARE stmt FROM @sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
    `,
    callback,
  );
};

exports._meta = {
  version: 1,
};
