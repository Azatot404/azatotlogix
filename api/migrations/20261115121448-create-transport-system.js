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
    -- 1. Таблица должностей
    CREATE TABLE IF NOT EXISTS positions (
      id VARCHAR(36) NOT NULL PRIMARY KEY,
      title VARCHAR(255) NOT NULL COLLATE utf8mb4_unicode_ci,
      description TEXT COLLATE utf8mb4_unicode_ci,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    -- 2. Таблица сотрудников (включая табельный номер из таблицы АТУ)
    CREATE TABLE IF NOT EXISTS employees (
      id VARCHAR(36) NOT NULL PRIMARY KEY,
      tab_number VARCHAR(20) UNIQUE COLLATE utf8mb4_unicode_ci, -- Таб. № (например, '0047', '0029')
      first_name VARCHAR(100) NOT NULL COLLATE utf8mb4_unicode_ci,
      last_name VARCHAR(100) NOT NULL COLLATE utf8mb4_unicode_ci,
      middle_name VARCHAR(100) COLLATE utf8mb4_unicode_ci, -- Отчество
      phone VARCHAR(20) COLLATE utf8mb4_unicode_ci,
      email VARCHAR(100) UNIQUE COLLATE utf8mb4_unicode_ci,
      position_id VARCHAR(36) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_employee_position 
        FOREIGN KEY (position_id) REFERENCES positions(id) 
        ON DELETE SET NULL ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    -- 3. Таблица водительских удостоверений (с серией/номером и датой выдачи)
    CREATE TABLE IF NOT EXISTS driver_licenses (
      id VARCHAR(36) NOT NULL PRIMARY KEY,
      employee_id VARCHAR(36) NOT NULL,
      license_number VARCHAR(100) NOT NULL UNIQUE COLLATE utf8mb4_unicode_ci, -- Серия и номер (например, '99 00 730949')
      issue_date DATE NULL, -- Дата выдачи (например, '2018-06-29')
      expiry_date DATE NULL, -- Дата окончания срока действия (если потребуется)
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_license_employee 
        FOREIGN KEY (employee_id) REFERENCES employees(id) 
        ON DELETE CASCADE ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    -- 4. Справочник категорий прав (например, B, C, D, BE, D1 и т.д.)
    CREATE TABLE IF NOT EXISTS license_categories (
      id VARCHAR(36) NOT NULL PRIMARY KEY,
      code VARCHAR(10) NOT NULL UNIQUE COLLATE utf8mb4_unicode_ci, -- 'B', 'C', 'BE', 'D1' и т.д.
      description VARCHAR(255) COLLATE utf8mb4_unicode_ci,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    -- 5. Связующая таблица (Удостоверение <-> Категории) для поддержки нескольких категорий у водителя
    CREATE TABLE IF NOT EXISTS driver_license_categories (
      id VARCHAR(36) NOT NULL PRIMARY KEY,
      driver_license_id VARCHAR(36) NOT NULL,
      category_id VARCHAR(36) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_dlc_license 
        FOREIGN KEY (driver_license_id) REFERENCES driver_licenses(id) 
        ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT fk_dlc_category 
        FOREIGN KEY (category_id) REFERENCES license_categories(id) 
        ON DELETE CASCADE ON UPDATE CASCADE,
      UNIQUE KEY unique_license_category (driver_license_id, category_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `,
    callback,
  );
};

exports.down = function (db, callback) {
  db.runSql(
    `
    DROP TABLE IF EXISTS driver_license_categories;
    DROP TABLE IF EXISTS license_categories;
    DROP TABLE IF EXISTS driver_licenses;
    DROP TABLE IF EXISTS employees;
    DROP TABLE IF EXISTS positions;
  `,
    callback,
  );
};

exports._meta = {
  version: 1,
};
