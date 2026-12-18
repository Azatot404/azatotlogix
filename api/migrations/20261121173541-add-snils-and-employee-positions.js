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
    -- 1. Добавляем СНИЛС в таблицу сотрудников
    ALTER TABLE employees
      ADD COLUMN snils VARCHAR(14) NULL UNIQUE COLLATE utf8mb4_unicode_ci AFTER middle_name;

    -- 2. Создаём связующую таблицу (Сотрудник <-> Должности)
    CREATE TABLE IF NOT EXISTS employee_positions (
      id VARCHAR(36) NOT NULL PRIMARY KEY,
      employee_id VARCHAR(36) NOT NULL,
      position_id VARCHAR(36) NOT NULL,
      is_primary TINYINT(1) NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_ep_employee
        FOREIGN KEY (employee_id) REFERENCES employees(id)
        ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT fk_ep_position
        FOREIGN KEY (position_id) REFERENCES positions(id)
        ON DELETE CASCADE ON UPDATE CASCADE,
      UNIQUE KEY unique_employee_position (employee_id, position_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    -- 3. Переносим существующие связи из employees.position_id в employee_positions
    INSERT INTO employee_positions (id, employee_id, position_id, is_primary)
    SELECT UUID(), id, position_id, 1
    FROM employees
    WHERE position_id IS NOT NULL;

    -- 4. Удаляем старый внешний ключ и колонку position_id
    ALTER TABLE employees
      DROP FOREIGN KEY fk_employee_position;

    ALTER TABLE employees
      DROP COLUMN position_id;
  `,
    callback,
  );
};

exports.down = function (db, callback) {
  db.runSql(
    `
    -- Возвращаем колонку position_id и внешний ключ
    ALTER TABLE employees
      ADD COLUMN position_id VARCHAR(36) NULL AFTER snils;

    ALTER TABLE employees
      ADD CONSTRAINT fk_employee_position
        FOREIGN KEY (position_id) REFERENCES positions(id)
        ON DELETE SET NULL ON UPDATE CASCADE;

    -- Возвращаем первую/основную должность обратно в employees.position_id
    UPDATE employees e
    JOIN (
      SELECT ep.employee_id, ep.position_id
      FROM employee_positions ep
      JOIN (
        SELECT employee_id, MIN(created_at) AS min_created
        FROM employee_positions
        GROUP BY employee_id
      ) first_ep
        ON ep.employee_id = first_ep.employee_id AND ep.created_at = first_ep.min_created
    ) src ON e.id = src.employee_id
    SET e.position_id = src.position_id;

    -- Удаляем связующую таблицу и СНИЛС
    DROP TABLE IF EXISTS employee_positions;

    ALTER TABLE employees
      DROP COLUMN snils;
  `,
    callback,
  );
};

exports._meta = {
  version: 1,
};
