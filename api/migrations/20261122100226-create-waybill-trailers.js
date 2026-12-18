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
    CREATE TABLE IF NOT EXISTS waybill_trailers (
      id VARCHAR(36) NOT NULL PRIMARY KEY,
      waybill_id VARCHAR(36) NOT NULL,
      trailer_id VARCHAR(36) NOT NULL,
      sort_order INT NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

      CONSTRAINT fk_wt_waybill
        FOREIGN KEY (waybill_id) REFERENCES waybills(id)
        ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT fk_wt_trailer
        FOREIGN KEY (trailer_id) REFERENCES trailers(id)
        ON DELETE CASCADE ON UPDATE CASCADE,
      UNIQUE KEY unique_waybill_trailer (waybill_id, trailer_id),
      INDEX idx_wt_waybill_order (waybill_id, sort_order)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    function (err) {
      if (err) return callback(err);

      db.runSql(
        `
        INSERT IGNORE INTO waybill_trailers (id, waybill_id, trailer_id, sort_order)
        SELECT UUID(), id, trailer_id, 0
        FROM waybills
        WHERE trailer_id IS NOT NULL AND trailer_id != '';
        `,
        callback,
      );
    },
  );
};

exports.down = function (db, callback) {
  db.runSql(
    `
    DROP TABLE IF EXISTS waybill_trailers;
    `,
    callback,
  );
};

exports._meta = {
  version: 1,
};
