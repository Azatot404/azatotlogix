const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const { invokeExpress } = require("./expressTestHelper");

function loadAuthLogModel(handler) {
  const originalLoad = Module._load;
  const queries = [];
  Module._load = function (request) {
    if (request === "../config/db" || request.endsWith("/config/db")) {
      return {
        query: async (sql, params = []) => {
          const cleanSql = String(sql).trim();
          queries.push({ sql: cleanSql, params });
          return handler(cleanSql, params);
        },
      };
    }
    return originalLoad.apply(this, arguments);
  };
  const resolved = require.resolve("../src/models/userAuthLogModel");
  delete require.cache[resolved];
  const model = require(resolved);
  Module._load = originalLoad;
  return { model, queries };
}

test("recordAuthEvent inserts LOGIN/LOGOUT and ignores unknown event types", async () => {
  const { model, queries } = loadAuthLogModel(async () => [{ affectedRows: 1 }]);

  await model.recordAuthEvent({
    userId: "u-1",
    email: "Admin@Test.ru",
    name: "Админ",
    eventType: "LOGIN",
    ipAddress: "10.0.0.5",
    userAgent: "Mozilla/5.0",
  });
  assert.equal(queries.length, 1);
  assert.match(queries[0].sql, /INSERT INTO user_auth_logs/);
  assert.equal(queries[0].params[2], "admin@test.ru");
  assert.equal(queries[0].params[4], "LOGIN");
  assert.equal(queries[0].params[5], "10.0.0.5");

  await model.recordAuthEvent({
    email: "admin@test.ru",
    eventType: "INVALID",
  });
  assert.equal(queries.length, 1);
});

test("listAuthLogs applies userId, eventType, and bounded limit filters", async () => {
  const { model, queries } = loadAuthLogModel(async () => [[
    { id: "log-1", userId: "u-1", userEmail: "a@b.ru", eventType: "LOGOUT" },
  ]]);

  const rows = await model.listAuthLogs({
    userId: "u-1",
    eventType: "logout",
    limit: 9999,
  });

  assert.equal(rows.length, 1);
  assert.match(queries[0].sql, /l\.user_id = \?/);
  assert.match(queries[0].sql, /l\.event_type = \?/);
  assert.deepEqual(queries[0].params, ["u-1", "LOGOUT", 500]);
});

test("GET /api/users/auth-logs requires admin and returns logs", async () => {
  const originalLoad = Module._load;
  Module._load = function (request) {
    if (request.endsWith("authMiddleware")) {
      return {
        requireAuth: (req, _res, next) => {
          req.user = { userId: "admin-1", role: "admin" };
          next();
        },
        requireRole: () => (_req, _res, next) => next(),
      };
    }
    if (request.endsWith("userAuthLogModel")) {
      return {
        listAuthLogs: async ({ userId, eventType }) => [
          { id: "log-1", userId: userId || "u-1", eventType: eventType || "LOGIN" },
        ],
      };
    }
    return originalLoad.apply(this, arguments);
  };

  const resolved = require.resolve("../src/routes/user_routes");
  delete require.cache[resolved];
  const userRouter = require(resolved);
  Module._load = originalLoad;

  const res = await invokeExpress(userRouter, "/api/users", {
    method: "GET",
    url: "/api/users/auth-logs?userId=u-2&eventType=LOGIN",
  });

  assert.equal(res.status, 200);
  assert.deepEqual(res.body.logs, [
    { id: "log-1", userId: "u-2", eventType: "LOGIN" },
  ]);
});
