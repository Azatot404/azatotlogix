import test from "node:test";
import assert from "node:assert/strict";
import { fetchUserAuthLogs } from "../services/usersApi";
import { setAccessToken } from "../services/authApi";

test("fetchUserAuthLogs requests /users/auth-logs with query filters", async () => {
  const origFetch = globalThis.fetch;
  let capturedUrl = "";
  globalThis.fetch = (async (input) => {
    capturedUrl = String(input);
    return new Response(
      JSON.stringify({
        logs: [
          {
            id: "log-1",
            userId: "u-1",
            userEmail: "user@test.ru",
            userName: "Иван",
            userRole: "user",
            eventType: "LOGIN",
            ipAddress: "127.0.0.1",
            userAgent: "Chrome",
            createdAt: "2026-12-11T06:45:00.000Z",
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }) as typeof fetch;

  try {
    setAccessToken("test-token");
    const logs = await fetchUserAuthLogs({
      userId: "u-1",
      eventType: "LOGIN",
      limit: 50,
    });
    assert.match(capturedUrl, /\/users\/auth-logs\?userId=u-1&eventType=LOGIN&limit=50$/);
    assert.equal(logs.length, 1);
    assert.equal(logs[0].eventType, "LOGIN");
  } finally {
    globalThis.fetch = origFetch;
    setAccessToken(null);
  }
});
