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

    -- 1. planned_start_at (обязательное ожидаемое начало)
    SET @col_exists = (
      SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND COLUMN_NAME = 'planned_start_at'
    );
    SET @sql = IF(@col_exists = 0,
      'ALTER TABLE waybills ADD COLUMN planned_start_at DATETIME NULL',
      'SELECT 1'
    );
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

    -- 2. planned_end_at (обязательное ожидаемое окончание)
    SET @col_exists = (
      SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND COLUMN_NAME = 'planned_end_at'
    );
    SET @sql = IF(@col_exists = 0,
      'ALTER TABLE waybills ADD COLUMN planned_end_at DATETIME NULL',
      'SELECT 1'
    );
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

    -- 3. actual_start_at (необязательное фактическое начало)
    SET @col_exists = (
      SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND COLUMN_NAME = 'actual_start_at'
    );
    SET @sql = IF(@col_exists = 0,
      'ALTER TABLE waybills ADD COLUMN actual_start_at DATETIME NULL',
      'SELECT 1'
    );
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

    -- 4. actual_end_at (необязательное фактическое окончание)
    SET @col_exists = (
      SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND COLUMN_NAME = 'actual_end_at'
    );
    SET @sql = IF(@col_exists = 0,
      'ALTER TABLE waybills ADD COLUMN actual_end_at DATETIME NULL',
      'SELECT 1'
    );
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

    -- 5. Переносим текущие данные в ожидаемое (и при необходимости в фактическое)
    -- Замените old_start_col / old_end_col на реальные имена колонок в waybills
UPDATE waybills
SET
  planned_start_at = COALESCE(planned_start_at, TIMESTAMP(issue_date, '00:00:00'), created_at, NOW()),
  planned_end_at = COALESCE(planned_end_at, TIMESTAMP(issue_date, '23:59:59'), planned_start_at, NOW())
WHERE planned_start_at IS NULL OR planned_end_at IS NULL;

    -- 6. Делаем ожидаемые поля обязательными (NOT NULL)
    ALTER TABLE waybills
      MODIFY COLUMN planned_start_at DATETIME NOT NULL,
      MODIFY COLUMN planned_end_at DATETIME NOT NULL;
    `,
    callback,
  );
};

exports.down = function (db, callback) {
  db.runSql(
    `
    SET @dbname = DATABASE();

    SET @col_exists = (
      SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND COLUMN_NAME = 'actual_end_at'
    );
    SET @sql = IF(@col_exists > 0, 'ALTER TABLE waybills DROP COLUMN actual_end_at', 'SELECT 1');
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

    SET @col_exists = (
      SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND COLUMN_NAME = 'actual_start_at'
    );
    SET @sql = IF(@col_exists > 0, 'ALTER TABLE waybills DROP COLUMN actual_start_at', 'SELECT 1');
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

    SET @col_exists = (
      SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND COLUMN_NAME = 'planned_end_at'
    );
    SET @sql = IF(@col_exists > 0, 'ALTER TABLE waybills DROP COLUMN planned_end_at', 'SELECT 1');
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

    SET @col_exists = (
      SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND COLUMN_NAME = 'planned_start_at'
    );
    SET @sql = IF(@col_exists > 0, 'ALTER TABLE waybills DROP COLUMN planned_start_at', 'SELECT 1');
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
    `,
    callback,
  );
};

exports._meta = {
  version: 1,
};
