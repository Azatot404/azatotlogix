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
    -- 1. Таблица типов топлива (Марка горючего, например: ДТ, АИ-92)
    CREATE TABLE IF NOT EXISTS fuel_types (
      id VARCHAR(36) NOT NULL PRIMARY KEY,
      name VARCHAR(50) NOT NULL UNIQUE COLLATE utf8mb4_unicode_ci,
      description VARCHAR(255) COLLATE utf8mb4_unicode_ci,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    -- 2. Таблица машин и тягачей (со ссылкой на тип топлива и нормой расхода)
    CREATE TABLE IF NOT EXISTS vehicles (
      id VARCHAR(36) NOT NULL PRIMARY KEY,
      brand_model VARCHAR(150) NOT NULL COLLATE utf8mb4_unicode_ci, -- Марка, модель (например, 'DAYUN CGC 4180')
      license_plate VARCHAR(20) NOT NULL UNIQUE COLLATE utf8mb4_unicode_ci, -- Гос. номер (например, 'С 552 КА 198')
      fuel_type_id VARCHAR(36) NULL, -- Ссылка на тип топлива
      fuel_consumption DECIMAL(5,2) NULL, -- Норма расхода топлива (литров, например, 34.00)
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_vehicle_fuel 
        FOREIGN KEY (fuel_type_id) REFERENCES fuel_types(id) 
        ON DELETE SET NULL ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `,
    callback,
  );
};

exports.down = function (db, callback) {
  db.runSql(
    `
    DROP TABLE IF EXISTS vehicles;
    DROP TABLE IF EXISTS fuel_types;
  `,
    callback,
  );
};

exports._meta = {
  version: 1,
};
