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
    SET @dbname = DATABASE();

    SET @col_type = (
      SELECT DATA_TYPE FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND COLUMN_NAME = 'issue_date'
      LIMIT 1
    );

    SET @sql = IF(@col_type = 'date',
      'ALTER TABLE waybills MODIFY COLUMN issue_date DATETIME NOT NULL',
      'SELECT 1'
    );
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
  `);
};

exports.down = async function (db) {
  await db.runSql(`
    SET @dbname = DATABASE();

    SET @col_type = (
      SELECT DATA_TYPE FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND COLUMN_NAME = 'issue_date'
      LIMIT 1
    );

    SET @sql = IF(@col_type = 'datetime',
      'ALTER TABLE waybills MODIFY COLUMN issue_date DATE NOT NULL',
      'SELECT 1'
    );
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
  `);
};

exports._meta = {
  version: 1,
};
