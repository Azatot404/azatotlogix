const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const { invokeExpress } = require("./expressTestHelper");

function loadWithMocks(targetPath, stubs) {
  const originalLoad = Module._load;
  Module._load = function (request) {
    for (const [key, val] of Object.entries(stubs)) {
      if (request === key || request.endsWith(key)) {
        return val;
      }
    }
    return originalLoad.apply(this, arguments);
  };
  const resolved = require.resolve(targetPath);
  delete require.cache[resolved];
  const mod = require(resolved);
  Module._load = originalLoad;
  return mod;
}

test("GET /api/health returns 200 when database is reachable", async () => {
  let executedSql = null;
  const router = loadWithMocks("../src/routes/health_routes", {
    "../config/db": {
      query: async (sql) => {
        executedSql = sql;
        return [[{ 1: 1 }]];
      },
    },
  });

  const res = await invokeExpress(router, "/api/health", {
    method: "GET",
    url: "/api/health",
  });

  assert.equal(executedSql, "SELECT 1");
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { status: "ok", db: "ok" });
});

test("GET /api/health returns 503 when database query fails", async () => {
  const originalError = console.error;
  console.error = () => {};
  try {
    const router = loadWithMocks("../src/routes/health_routes", {
      "../config/db": {
        query: async () => {
          throw new Error("ECONNREFUSED");
        },
      },
    });

    const res = await invokeExpress(router, "/api/health", {
      method: "GET",
      url: "/api/health",
    });

    assert.equal(res.status, 503);
    assert.deepEqual(res.body, { status: "error", db: "unavailable" });
  } finally {
    console.error = originalError;
  }
});
