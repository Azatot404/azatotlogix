const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");

process.env.AUTH_BYPASS = "false";
const userModel = require("../src/models/userModel");
const { requireAuth } = require("../src/middleware/authMiddleware");

const ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET || "dev_access_secret_change_me";

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test("requireAuth prefers valid Bearer token even when stale cookie accessToken is present", async () => {
  const origFindUserById = userModel.findUserById;
  userModel.findUserById = async (id) =>
    id === "u-1"
      ? { id: "u-1", email: "user@test.ru", name: "Иван", role: "user" }
      : null;

  try {
    const validToken = jwt.sign(
      { userId: "u-1", email: "user@test.ru", name: "Иван", role: "user" },
      ACCESS_SECRET,
      { expiresIn: "15m" },
    );
    const expiredToken = jwt.sign(
      { userId: "u-1", email: "user@test.ru", name: "Иван", role: "user" },
      ACCESS_SECRET,
      { expiresIn: "-10s" },
    );

    const req = {
      method: "GET",
      originalUrl: "/api/waybills",
      headers: { authorization: `Bearer ${validToken}` },
      cookies: { accessToken: expiredToken },
    };
    const res = createMockRes();
    let nextCalled = false;

    await requireAuth(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(req.user.userId, "u-1");
    assert.equal(req.user.role, "user");
  } finally {
    userModel.findUserById = origFindUserById;
  }
});

test("requireAuth returns 401 when JWT signature is valid but user does not exist in current database", async () => {
  const origFindUserById = userModel.findUserById;
  userModel.findUserById = async () => null;

  try {
    const crossEnvToken = jwt.sign(
      { userId: "test-db-user-id", email: "admin@test.ru", name: "Админ", role: "admin" },
      ACCESS_SECRET,
      { expiresIn: "15m" },
    );

    const req = {
      method: "GET",
      originalUrl: "/api/waybills",
      headers: {},
      cookies: { accessToken: crossEnvToken },
    };
    const res = createMockRes();
    let nextCalled = false;

    await requireAuth(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.code, "INVALID_TOKEN");
  } finally {
    userModel.findUserById = origFindUserById;
  }
});

test("requireAuth returns 401 in Russian when all candidate tokens are invalid", async () => {
  const req = {
    method: "GET",
    originalUrl: "/api/waybills",
    headers: { authorization: "Bearer bad.token.value" },
    cookies: { accessToken: "also.bad.token" },
  };
  const res = createMockRes();
  let nextCalled = false;

  await requireAuth(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.code, "INVALID_TOKEN");
  assert.match(res.body.error, /Сессия истекла/);
});
