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
    SET @dbname = DATABASE();

    -- 1. Добавляем status, если колонки ещё нет
    SET @col_exists = (
      SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND COLUMN_NAME = 'status'
    );
    SET @sql = IF(@col_exists = 0,
      "ALTER TABLE waybills ADD COLUMN status VARCHAR(32) NOT NULL DEFAULT 'CREATED'",
      "ALTER TABLE waybills MODIFY COLUMN status VARCHAR(32) NOT NULL DEFAULT 'CREATED'"
    );
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

    -- 2. Добавляем индекс по status для быстрой фильтрации черновиков и активных листов
    SET @idx_exists = (
      SELECT COUNT(*) FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND INDEX_NAME = 'idx_waybills_status'
    );
    SET @sql = IF(@idx_exists = 0,
      "ALTER TABLE waybills ADD INDEX idx_waybills_status (status)",
      "SELECT 1"
    );
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
    `,
    callback,
  );
};

exports.down = function (db, callback) {
  db.runSql(
    `
    SET @dbname = DATABASE();

    SET @idx_exists = (
      SELECT COUNT(*) FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND INDEX_NAME = 'idx_waybills_status'
    );
    SET @sql = IF(@idx_exists > 0,
      "ALTER TABLE waybills DROP INDEX idx_waybills_status",
      "SELECT 1"
    );
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
    `,
    callback,
  );
};

exports._meta = {
  version: 1,
};
