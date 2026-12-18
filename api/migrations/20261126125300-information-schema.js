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

    -- 1. Добавляем is_draft, если колонки ещё нет
    SET @col_exists = (
      SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vehicles' AND COLUMN_NAME = 'is_draft'
    );
    SET @sql = IF(@col_exists = 0,
      "ALTER TABLE vehicles ADD COLUMN is_draft TINYINT(1) NOT NULL DEFAULT 0",
      "ALTER TABLE vehicles MODIFY COLUMN is_draft TINYINT(1) NOT NULL DEFAULT 0"
    );
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

    -- 2. Добавляем индекс по is_draft для быстрой фильтрации черновиков и активных машин
    SET @idx_exists = (
      SELECT COUNT(*) FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vehicles' AND INDEX_NAME = 'idx_vehicles_is_draft'
    );
    SET @sql = IF(@idx_exists = 0,
      "ALTER TABLE vehicles ADD INDEX idx_vehicles_is_draft (is_draft)",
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
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vehicles' AND INDEX_NAME = 'idx_vehicles_is_draft'
    );
    SET @sql = IF(@idx_exists > 0,
      "ALTER TABLE vehicles DROP INDEX idx_vehicles_is_draft",
      "SELECT 1"
    );
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

    SET @col_exists = (
      SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vehicles' AND COLUMN_NAME = 'is_draft'
    );
    SET @sql = IF(@col_exists > 0,
      "ALTER TABLE vehicles DROP COLUMN is_draft",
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
