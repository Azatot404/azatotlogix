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
    CREATE TABLE IF NOT EXISTS waybill_refuelings (
      id VARCHAR(36) NOT NULL PRIMARY KEY,
      waybill_id VARCHAR(36) NOT NULL,
      refuel_date DATE NOT NULL,                                            -- Дата заправки
      fuel_type_id VARCHAR(36) NULL,                                        -- Тип топлива (из справочника fuel_types)
      unit ENUM('LITERS', 'KG') NOT NULL DEFAULT 'LITERS',                  -- Единица измерения: литры или кг (газ)
      quantity DECIMAL(10,2) NOT NULL DEFAULT 0.00,                         -- Кол-во в исходных единицах (кг или л)
      equivalent_liters DECIMAL(10,2) NOT NULL DEFAULT 0.00,                -- Пересчёт в литры (для газа: кг * 0.34)
      adblue_liters DECIMAL(10,2) NOT NULL DEFAULT 0.00,                    -- Мочевина (AdBlue), литры
      notes VARCHAR(255) NULL COLLATE utf8mb4_unicode_ci,                   -- Примечание / АЗС (опционально)
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

      CONSTRAINT fk_wr_waybill
        FOREIGN KEY (waybill_id) REFERENCES waybills(id)
        ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT fk_wr_fuel_type
        FOREIGN KEY (fuel_type_id) REFERENCES fuel_types(id)
        ON DELETE SET NULL ON UPDATE CASCADE,
      INDEX idx_wr_waybill_date (waybill_id, refuel_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `,
    callback,
  );
};

exports.down = function (db, callback) {
  db.runSql(
    `
    DROP TABLE IF EXISTS waybill_refuelings;
  `,
    callback,
  );
};

exports._meta = {
  version: 1,
};
