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
    ALTER TABLE vehicle_tanks
      ADD COLUMN fuel_consumption DECIMAL(10,2) NULL DEFAULT NULL AFTER capacity_liters;
    `,
    function (err) {
      if (err) return callback(err);

      db.runSql(
        `
        UPDATE vehicle_tanks vt
        INNER JOIN vehicles v ON v.id = vt.vehicle_id
        INNER JOIN (
          SELECT vehicle_id, MIN(id) AS first_tank_id
          FROM vehicle_tanks
          GROUP BY vehicle_id
        ) first_t ON first_t.first_tank_id = vt.id
        SET vt.fuel_consumption = v.fuel_consumption
        WHERE v.fuel_consumption IS NOT NULL;
        `,
        function (err2) {
          if (err2) return callback(err2);

          db.runSql(
            `
            ALTER TABLE vehicles
              DROP COLUMN fuel_consumption;
            `,
            callback,
          );
        },
      );
    },
  );
};

exports.down = function (db, callback) {
  db.runSql(
    `
    ALTER TABLE vehicles
      ADD COLUMN fuel_consumption DECIMAL(10,2) NULL DEFAULT NULL AFTER fuel_type_id;
    `,
    function (err) {
      if (err) return callback(err);

      db.runSql(
        `
        UPDATE vehicles v
        INNER JOIN (
          SELECT vt.vehicle_id, vt.fuel_consumption
          FROM vehicle_tanks vt
          INNER JOIN (
            SELECT vehicle_id, MIN(id) AS first_tank_id
            FROM vehicle_tanks
            GROUP BY vehicle_id
          ) first_t ON first_t.first_tank_id = vt.id
        ) t ON t.vehicle_id = v.id
        SET v.fuel_consumption = t.fuel_consumption
        WHERE t.fuel_consumption IS NOT NULL;
        `,
        function (err2) {
          if (err2) return callback(err2);

          db.runSql(
            `
            ALTER TABLE vehicle_tanks
              DROP COLUMN fuel_consumption;
            `,
            callback,
          );
        },
      );
    },
  );
};

exports._meta = {
  version: 1,
};
