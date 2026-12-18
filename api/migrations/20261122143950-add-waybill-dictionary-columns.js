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
  const sql = `
    SET @dbname = DATABASE();

    SET @sql_comm = (
      SELECT IF(
        COUNT(*) = 0,
        'ALTER TABLE waybills ADD COLUMN communication_type_id VARCHAR(36) NULL, ADD INDEX idx_waybills_comm_type (communication_type_id), ADD CONSTRAINT fk_waybills_comm_type FOREIGN KEY (communication_type_id) REFERENCES communication_types(id) ON DELETE SET NULL ON UPDATE CASCADE',
        'SELECT 1'
      )
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND COLUMN_NAME = 'communication_type_id'
    );
    PREPARE stmt_comm FROM @sql_comm;
    EXECUTE stmt_comm;
    DEALLOCATE PREPARE stmt_comm;

    SET @sql_trans = (
      SELECT IF(
        COUNT(*) = 0,
        'ALTER TABLE waybills ADD COLUMN transport_type_id VARCHAR(36) NULL, ADD INDEX idx_waybills_trans_type (transport_type_id), ADD CONSTRAINT fk_waybills_trans_type FOREIGN KEY (transport_type_id) REFERENCES transport_types(id) ON DELETE SET NULL ON UPDATE CASCADE',
        'SELECT 1'
      )
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND COLUMN_NAME = 'transport_type_id'
    );
    PREPARE stmt_trans FROM @sql_trans;
    EXECUTE stmt_trans;
    DEALLOCATE PREPARE stmt_trans;

    SET @sql_mark = (
      SELECT IF(
        COUNT(*) = 0,
        'ALTER TABLE waybills ADD COLUMN owner_mark_id VARCHAR(36) NULL, ADD INDEX idx_waybills_owner_mark (owner_mark_id), ADD CONSTRAINT fk_waybills_owner_mark FOREIGN KEY (owner_mark_id) REFERENCES owner_org_marks(id) ON DELETE SET NULL ON UPDATE CASCADE',
        'SELECT 1'
      )
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'waybills' AND COLUMN_NAME = 'owner_mark_id'
    );
    PREPARE stmt_mark FROM @sql_mark;
    EXECUTE stmt_mark;
    DEALLOCATE PREPARE stmt_mark;
  `;

  db.runSql(sql, callback);
};

exports.down = function (db, callback) {
  db.runSql(
    `
    ALTER TABLE waybills
      DROP FOREIGN KEY fk_waybills_comm_type,
      DROP INDEX idx_waybills_comm_type,
      DROP COLUMN communication_type_id,
      DROP FOREIGN KEY fk_waybills_trans_type,
      DROP INDEX idx_waybills_trans_type,
      DROP COLUMN transport_type_id,
      DROP FOREIGN KEY fk_waybills_owner_mark,
      DROP INDEX idx_waybills_owner_mark,
      DROP COLUMN owner_mark_id;
    `,
    callback,
  );
};

exports._meta = {
  version: 1,
};
