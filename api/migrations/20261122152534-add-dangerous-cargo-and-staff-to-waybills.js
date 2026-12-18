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
    ALTER TABLE waybills
      ADD COLUMN is_dangerous_cargo TINYINT(1) NOT NULL DEFAULT 0,
      ADD COLUMN dispatcher_id VARCHAR(36) NULL,
      ADD COLUMN mechanic_id VARCHAR(36) NULL,
      ADD INDEX idx_waybills_dispatcher_id (dispatcher_id),
      ADD INDEX idx_waybills_mechanic_id (mechanic_id),
      ADD CONSTRAINT fk_waybills_dispatcher
        FOREIGN KEY (dispatcher_id) REFERENCES employees(id)
        ON DELETE SET NULL ON UPDATE CASCADE,
      ADD CONSTRAINT fk_waybills_mechanic
        FOREIGN KEY (mechanic_id) REFERENCES employees(id)
        ON DELETE SET NULL ON UPDATE CASCADE;
    `,
    callback,
  );
};

exports.down = function (db, callback) {
  db.runSql(
    `
    ALTER TABLE waybills
      DROP FOREIGN KEY fk_waybills_dispatcher,
      DROP FOREIGN KEY fk_waybills_mechanic,
      DROP INDEX idx_waybills_dispatcher_id,
      DROP INDEX idx_waybills_mechanic_id,
      DROP COLUMN is_dangerous_cargo,
      DROP COLUMN dispatcher_id,
      DROP COLUMN mechanic_id;
    `,
    callback,
  );
};

exports._meta = {
  version: 1,
};
