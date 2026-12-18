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

    -- 1. is_dangerous_cargo
    SET @col_exists = (
      SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND COLUMN_NAME = 'is_dangerous_cargo'
    );
    SET @sql = IF(@col_exists = 0,
      'ALTER TABLE waybills ADD COLUMN is_dangerous_cargo TINYINT(1) NOT NULL DEFAULT 0',
      'SELECT 1'
    );
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

    -- 2. dispatcher_id
    SET @col_exists = (
      SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND COLUMN_NAME = 'dispatcher_id'
    );
    SET @sql = IF(@col_exists = 0,
      'ALTER TABLE waybills ADD COLUMN dispatcher_id VARCHAR(36) NULL',
      'SELECT 1'
    );
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

    -- 3. mechanic_id
    SET @col_exists = (
      SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND COLUMN_NAME = 'mechanic_id'
    );
    SET @sql = IF(@col_exists = 0,
      'ALTER TABLE waybills ADD COLUMN mechanic_id VARCHAR(36) NULL',
      'SELECT 1'
    );
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

    -- 4. idx_waybills_dispatcher_id
    SET @idx_exists = (
      SELECT COUNT(*) FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND INDEX_NAME = 'idx_waybills_dispatcher_id'
    );
    SET @sql = IF(@idx_exists = 0,
      'ALTER TABLE waybills ADD INDEX idx_waybills_dispatcher_id (dispatcher_id)',
      'SELECT 1'
    );
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

    -- 5. idx_waybills_mechanic_id
    SET @idx_exists = (
      SELECT COUNT(*) FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND INDEX_NAME = 'idx_waybills_mechanic_id'
    );
    SET @sql = IF(@idx_exists = 0,
      'ALTER TABLE waybills ADD INDEX idx_waybills_mechanic_id (mechanic_id)',
      'SELECT 1'
    );
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

    -- 6. fk_waybills_dispatcher
    SET @fk_exists = (
      SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
      WHERE CONSTRAINT_SCHEMA = @dbname AND TABLE_NAME = 'waybills'
        AND CONSTRAINT_NAME = 'fk_waybills_dispatcher' AND CONSTRAINT_TYPE = 'FOREIGN KEY'
    );
    SET @sql = IF(@fk_exists = 0,
      'ALTER TABLE waybills ADD CONSTRAINT fk_waybills_dispatcher FOREIGN KEY (dispatcher_id) REFERENCES employees(id) ON DELETE SET NULL ON UPDATE CASCADE',
      'SELECT 1'
    );
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

    -- 7. fk_waybills_mechanic
    SET @fk_exists = (
      SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
      WHERE CONSTRAINT_SCHEMA = @dbname AND TABLE_NAME = 'waybills'
        AND CONSTRAINT_NAME = 'fk_waybills_mechanic' AND CONSTRAINT_TYPE = 'FOREIGN KEY'
    );
    SET @sql = IF(@fk_exists = 0,
      'ALTER TABLE waybills ADD CONSTRAINT fk_waybills_mechanic FOREIGN KEY (mechanic_id) REFERENCES employees(id) ON DELETE SET NULL ON UPDATE CASCADE',
      'SELECT 1'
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

    SET @fk_exists = (
      SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
      WHERE CONSTRAINT_SCHEMA = @dbname AND TABLE_NAME = 'waybills'
        AND CONSTRAINT_NAME = 'fk_waybills_dispatcher' AND CONSTRAINT_TYPE = 'FOREIGN KEY'
    );
    SET @sql = IF(@fk_exists > 0, 'ALTER TABLE waybills DROP FOREIGN KEY fk_waybills_dispatcher', 'SELECT 1');
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

    SET @fk_exists = (
      SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
      WHERE CONSTRAINT_SCHEMA = @dbname AND TABLE_NAME = 'waybills'
        AND CONSTRAINT_NAME = 'fk_waybills_mechanic' AND CONSTRAINT_TYPE = 'FOREIGN KEY'
    );
    SET @sql = IF(@fk_exists > 0, 'ALTER TABLE waybills DROP FOREIGN KEY fk_waybills_mechanic', 'SELECT 1');
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

    SET @idx_exists = (
      SELECT COUNT(*) FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND INDEX_NAME = 'idx_waybills_dispatcher_id'
    );
    SET @sql = IF(@idx_exists > 0, 'ALTER TABLE waybills DROP INDEX idx_waybills_dispatcher_id', 'SELECT 1');
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

    SET @idx_exists = (
      SELECT COUNT(*) FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND INDEX_NAME = 'idx_waybills_mechanic_id'
    );
    SET @sql = IF(@idx_exists > 0, 'ALTER TABLE waybills DROP INDEX idx_waybills_mechanic_id', 'SELECT 1');
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

    SET @col_exists = (
      SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND COLUMN_NAME = 'is_dangerous_cargo'
    );
    SET @sql = IF(@col_exists > 0, 'ALTER TABLE waybills DROP COLUMN is_dangerous_cargo', 'SELECT 1');
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

    SET @col_exists = (
      SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND COLUMN_NAME = 'dispatcher_id'
    );
    SET @sql = IF(@col_exists > 0, 'ALTER TABLE waybills DROP COLUMN dispatcher_id', 'SELECT 1');
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

    SET @col_exists = (
      SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND COLUMN_NAME = 'mechanic_id'
    );
    SET @sql = IF(@col_exists > 0, 'ALTER TABLE waybills DROP COLUMN mechanic_id', 'SELECT 1');
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
    `,
    callback,
  );
};

exports._meta = {
  version: 1,
};
