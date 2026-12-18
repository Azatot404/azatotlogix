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
    CREATE TABLE IF NOT EXISTS waybill_audit_logs (
      id VARCHAR(36) NOT NULL PRIMARY KEY,
      waybill_id VARCHAR(36) NULL,
      waybill_number VARCHAR(100) NULL,
      actor_user_id VARCHAR(36) NULL,
      actor_email VARCHAR(255) NULL,
      actor_name VARCHAR(255) NULL,
      action ENUM('CREATE', 'UPDATE', 'DELETE', 'ADD_REFUELING', 'DELETE_REFUELING') NOT NULL,
      summary VARCHAR(500) NULL,
      changes_json LONGTEXT NULL,
      ip_address VARCHAR(64) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_wal_waybill_id (waybill_id),
      KEY idx_wal_created_at (created_at),
      KEY idx_wal_actor_user_id (actor_user_id),
      CONSTRAINT fk_wal_waybill
        FOREIGN KEY (waybill_id) REFERENCES waybills(id)
        ON DELETE SET NULL ON UPDATE CASCADE,
      CONSTRAINT fk_wal_actor_user
        FOREIGN KEY (actor_user_id) REFERENCES users(id)
        ON DELETE SET NULL ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    callback,
  );
};

exports.down = function (db, callback) {
  db.runSql(
    `
    DROP TABLE IF EXISTS waybill_audit_logs;
    `,
    callback,
  );
};

exports._meta = {
  version: 1,
};
