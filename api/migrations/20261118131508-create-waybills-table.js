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
    CREATE TABLE IF NOT EXISTS waybills (
      id VARCHAR(36) NOT NULL PRIMARY KEY,
      waybill_number VARCHAR(50) NOT NULL UNIQUE COLLATE utf8mb4_unicode_ci, -- Номер путевого листа (например, № 329)
      series VARCHAR(20) NULL COLLATE utf8mb4_unicode_ci,                    -- Серия (например, 'Л')
      issue_date DATE NOT NULL,                                              -- Дата выдачи путевого листа
      
      -- Организация / Компания (из таблиц реквизитов)
      company_details_id VARCHAR(36) NULL,
      
      -- Транспорт и прицеп
      vehicle_id VARCHAR(36) NOT NULL,                                       -- Тягач / Машина
      trailer_id VARCHAR(36) NULL,                                           -- Прицеп (опционально)
      
      -- Водитель
      employee_id VARCHAR(36) NOT NULL,                                      -- Водитель
      
      -- Маршрут: Откуда / Куда (Клиенты и их адреса)
      departure_client_id VARCHAR(36) NULL,                                  -- Заказчик отправления
      departure_address_id VARCHAR(36) NULL,                                 -- Адрес отправления (Откуда)
      destination_client_id VARCHAR(36) NULL,                                -- Заказчик назначения
      destination_address_id VARCHAR(36) NULL,                               -- Адрес назначения (Куда)
      
      -- Показатели счетчиков и топлива
      start_odometer DECIMAL(10,1) NULL,                                     -- Показания одометра при выезде
      end_odometer DECIMAL(10,1) NULL,                                       -- Показания одометра при возвращении
      fuel_start DECIMAL(10,2) NULL,                                         -- Остаток топлива при выезде
      fuel_given DECIMAL(10,2) NULL,                                         -- Выдано топлива по заправочному листу
      fuel_end DECIMAL(10,2) NULL,                                           -- Остаток топлива при возвращении
      
      status VARCHAR(30) DEFAULT 'CREATED' COLLATE utf8mb4_unicode_ci,         -- Статус (CREATED, IN_PROGRESS, COMPLETED, CANCELLED)
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

      -- Внешние ключи для целостности данных
      CONSTRAINT fk_waybill_company FOREIGN KEY (company_details_id) REFERENCES company_details(id) ON DELETE SET NULL ON UPDATE CASCADE,
      CONSTRAINT fk_waybill_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE RESTRICT ON UPDATE CASCADE,
      CONSTRAINT fk_waybill_trailer FOREIGN KEY (trailer_id) REFERENCES trailers(id) ON DELETE SET NULL ON UPDATE CASCADE,
      CONSTRAINT fk_waybill_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE RESTRICT ON UPDATE CASCADE,
      CONSTRAINT fk_waybill_dep_client FOREIGN KEY (departure_client_id) REFERENCES clients(id) ON DELETE SET NULL ON UPDATE CASCADE,
      CONSTRAINT fk_waybill_dep_addr FOREIGN KEY (departure_address_id) REFERENCES client_addresses(id) ON DELETE SET NULL ON UPDATE CASCADE,
      CONSTRAINT fk_waybill_dest_client FOREIGN KEY (destination_client_id) REFERENCES clients(id) ON DELETE SET NULL ON UPDATE CASCADE,
      CONSTRAINT fk_waybill_dest_addr FOREIGN KEY (destination_address_id) REFERENCES client_addresses(id) ON DELETE SET NULL ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `,
    callback,
  );
};

exports.down = function (db, callback) {
  db.runSql(
    `
    DROP TABLE IF EXISTS waybills;
  `,
    callback,
  );
};

exports._meta = {
  version: 1,
};
