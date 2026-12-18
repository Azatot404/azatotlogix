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
    CREATE TABLE IF NOT EXISTS company_details (
      id VARCHAR(36) NOT NULL PRIMARY KEY,
      company_name VARCHAR(255) NOT NULL COLLATE utf8mb4_unicode_ci, -- Название (например, ООО Компания "Спутник")
      owner_info VARCHAR(255) NULL COLLATE utf8mb4_unicode_ci,       -- Собственник ТС (если отличается)
      address VARCHAR(255) NULL COLLATE utf8mb4_unicode_ci,        -- Юридический/фактический адрес
      phone VARCHAR(50) NULL COLLATE utf8mb4_unicode_ci,           -- Телефон
      ogrn VARCHAR(20) NULL COLLATE utf8mb4_unicode_ci,            -- ОГРН
      okud VARCHAR(20) NULL COLLATE utf8mb4_unicode_ci,            -- ОКУД (например, 0345001)
      okpo VARCHAR(20) NULL COLLATE utf8mb4_unicode_ci,            -- ОКПО
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `,
    callback,
  );
};

exports.down = function (db, callback) {
  db.runSql(
    `
    DROP TABLE IF EXISTS company_details;
  `,
    callback,
  );
};

exports._meta = {
  version: 1,
};
