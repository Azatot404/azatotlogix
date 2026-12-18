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
    -- 1. Таблица клиентов
    CREATE TABLE IF NOT EXISTS clients (
      id VARCHAR(36) NOT NULL PRIMARY KEY,
      name VARCHAR(150) NOT NULL COLLATE utf8mb4_unicode_ci, -- Имя или наименование клиента
      phone VARCHAR(30) NULL COLLATE utf8mb4_unicode_ci,     -- Телефон
      email VARCHAR(100) NULL COLLATE utf8mb4_unicode_ci,    -- Email
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    -- 2. Таблица адресов клиентов (связь 1 ко многим)
    CREATE TABLE IF NOT EXISTS client_addresses (
      id VARCHAR(36) NOT NULL PRIMARY KEY,
      client_id VARCHAR(36) NOT NULL, -- Ссылка на клиента
      address VARCHAR(255) NOT NULL COLLATE utf8mb4_unicode_ci, -- Текст адреса (например, ул. Ленина, д. 10)
      city VARCHAR(100) NULL COLLATE utf8mb4_unicode_ci,      -- Город
      comment VARCHAR(255) NULL COLLATE utf8mb4_unicode_ci,   -- Примечание к адресу (например, "Склад №2")
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_client_address 
        FOREIGN KEY (client_id) REFERENCES clients(id) 
        ON DELETE CASCADE ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `,
    callback,
  );
};

exports.down = function (db, callback) {
  db.runSql(
    `
    DROP TABLE IF EXISTS client_addresses;
    DROP TABLE IF EXISTS clients;
  `,
    callback,
  );
};

exports._meta = {
  version: 1,
};
