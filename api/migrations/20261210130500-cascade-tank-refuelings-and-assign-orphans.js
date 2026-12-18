"use strict";

var dbm;
var type;
var seed;

exports.setup = function (options, seedLink) {
  dbm = options.dbmigrate;
  type = dbm.dataType;
  seed = seedLink;
};

exports.up = async function (db) {
  // 1. Все существующие заправки без бака (или с баком от другой машины)
  //    привязываем к первому баку автомобиля из путевого листа.
  await db.runSql(`
    UPDATE waybill_refuelings wr
    INNER JOIN waybills w ON w.id = wr.waybill_id
    LEFT JOIN vehicle_tanks vt_cur ON vt_cur.id = wr.tank_id
    INNER JOIN (
      SELECT vt1.vehicle_id, vt1.id AS first_tank_id, vt1.fuel_type_id AS first_fuel_type_id
      FROM vehicle_tanks vt1
      WHERE NOT EXISTS (
        SELECT 1
        FROM vehicle_tanks vt2
        WHERE vt2.vehicle_id = vt1.vehicle_id
          AND (
            vt2.tank_number < vt1.tank_number
            OR (vt2.tank_number = vt1.tank_number AND vt2.id < vt1.id)
          )
      )
    ) first_tank ON first_tank.vehicle_id = w.vehicle_id
    SET
      wr.tank_id = first_tank.first_tank_id,
      wr.fuel_type_id = COALESCE(wr.fuel_type_id, first_tank.first_fuel_type_id)
    WHERE wr.tank_id IS NULL
       OR vt_cur.id IS NULL
       OR vt_cur.vehicle_id <> w.vehicle_id;
  `);

  // 2. Меняем внешний ключ waybill_refuelings.tank_id на ON DELETE CASCADE,
  //    чтобы при удалении бака связанные заправки удалялись вместе с ним.
  await db.runSql(`
    SET @dbname = DATABASE();
    SET @fk_name = (
      SELECT CONSTRAINT_NAME
      FROM information_schema.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = @dbname
        AND TABLE_NAME = 'waybill_refuelings'
        AND COLUMN_NAME = 'tank_id'
        AND REFERENCED_TABLE_NAME = 'vehicle_tanks'
      LIMIT 1
    );
    SET @drop_sql = IF(
      @fk_name IS NOT NULL,
      CONCAT('ALTER TABLE waybill_refuelings DROP FOREIGN KEY \`', @fk_name, '\`'),
      'SELECT 1'
    );
    PREPARE stmt_drop FROM @drop_sql;
    EXECUTE stmt_drop;
    DEALLOCATE PREPARE stmt_drop;

    ALTER TABLE waybill_refuelings
      ADD CONSTRAINT fk_wr_vehicle_tank
        FOREIGN KEY (tank_id) REFERENCES vehicle_tanks(id)
        ON DELETE CASCADE ON UPDATE CASCADE;
  `);
};

exports.down = async function (db) {
  await db.runSql(`
    SET @dbname = DATABASE();
    SET @fk_name = (
      SELECT CONSTRAINT_NAME
      FROM information_schema.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = @dbname
        AND TABLE_NAME = 'waybill_refuelings'
        AND COLUMN_NAME = 'tank_id'
        AND REFERENCED_TABLE_NAME = 'vehicle_tanks'
      LIMIT 1
    );
    SET @drop_sql = IF(
      @fk_name IS NOT NULL,
      CONCAT('ALTER TABLE waybill_refuelings DROP FOREIGN KEY \`', @fk_name, '\`'),
      'SELECT 1'
    );
    PREPARE stmt_drop FROM @drop_sql;
    EXECUTE stmt_drop;
    DEALLOCATE PREPARE stmt_drop;

    ALTER TABLE waybill_refuelings
      ADD CONSTRAINT fk_wr_vehicle_tank
        FOREIGN KEY (tank_id) REFERENCES vehicle_tanks(id)
        ON DELETE SET NULL ON UPDATE CASCADE;
  `);
};

exports._meta = {
  version: 1,
};
