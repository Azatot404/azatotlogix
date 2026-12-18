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
    -- Таблица прицепов
    CREATE TABLE IF NOT EXISTS trailers (
      id VARCHAR(36) NOT NULL PRIMARY KEY,
      brand_model VARCHAR(150) NOT NULL COLLATE utf8mb4_unicode_ci, -- Марка, модель (например, 'Schmitz S.KO')
      license_plate VARCHAR(20) NOT NULL UNIQUE COLLATE utf8mb4_unicode_ci, -- Гос. номер (например, 'А 123 ВЕ 198')
      payload_capacity DECIMAL(10,2) NULL, -- Грузоподъемность (в тоннах, например, 22.50)
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `,
    callback,
  );
};

exports.down = function (db, callback) {
  db.runSql(
    `
    DROP TABLE IF EXISTS trailers;
  `,
    callback,
  );
};

exports._meta = {
  version: 1,
};
