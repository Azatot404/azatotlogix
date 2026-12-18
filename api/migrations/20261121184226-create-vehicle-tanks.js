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
    CREATE TABLE IF NOT EXISTS vehicle_tanks (
      id VARCHAR(36) NOT NULL PRIMARY KEY,
      vehicle_id VARCHAR(36) NOT NULL,
      fuel_type_id VARCHAR(36) NULL,
      tank_number INT NOT NULL DEFAULT 1,
      name VARCHAR(100) NULL COLLATE utf8mb4_unicode_ci,
      capacity_liters DECIMAL(8,2) NOT NULL DEFAULT 0.00,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_vt_vehicle
        FOREIGN KEY (vehicle_id) REFERENCES vehicles(id)
        ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT fk_vt_fuel_type
        FOREIGN KEY (fuel_type_id) REFERENCES fuel_types(id)
        ON DELETE SET NULL ON UPDATE CASCADE,
      UNIQUE KEY unique_vehicle_tank_number (vehicle_id, tank_number)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    -- Переносим существующий тип топлива из vehicles в бак №1 (если был указан)
    INSERT INTO vehicle_tanks (id, vehicle_id, fuel_type_id, tank_number, name, capacity_liters)
    SELECT UUID(), id, fuel_type_id, 1, 'Бак 1', 0.00
    FROM vehicles
    WHERE fuel_type_id IS NOT NULL;
  `,
    callback,
  );
};

exports.down = function (db, callback) {
  db.runSql(
    `
    DROP TABLE IF EXISTS vehicle_tanks;
  `,
    callback,
  );
};

exports._meta = {
  version: 1,
};
