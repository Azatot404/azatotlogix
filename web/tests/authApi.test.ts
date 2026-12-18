import test from "node:test";
import assert from "node:assert/strict";
import {
  refreshAccessToken,
  setAccessToken,
  getAccessToken,
  subscribeAuthExpired,
} from "../services/authApi";

test("refreshAccessToken keeps session on temporary 503/network error and expires only on 401", async () => {
  const origFetch = globalThis.fetch;
  let expiredCount = 0;
  const unsubscribe = subscribeAuthExpired(() => {
    expiredCount += 1;
  });

  try {
    setAccessToken("old-token");

    // 1. Временная ошибка сервера (503) — не выкидываем пользователя
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: "Service Unavailable" }), {
        status: 503,
        headers: { "Content-Type": "application/json" },
      })) as typeof fetch;

    const after503 = await refreshAccessToken("old-token");
    assert.equal(after503, null);
    assert.equal(expiredCount, 0);
    assert.equal(getAccessToken(), "old-token");

    // 2. Сетевой сбой — тоже не выкидываем
    globalThis.fetch = (async () => {
      throw new TypeError("Failed to fetch");
    }) as typeof fetch;

    const afterNetErr = await refreshAccessToken("old-token");
    assert.equal(afterNetErr, null);
    assert.equal(expiredCount, 0);
    assert.equal(getAccessToken(), "old-token");

    // 3. Реальный 401 от /auth/refresh — сбрасываем токен и уведомляем о выходе
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: "Сессия истекла" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      })) as typeof fetch;

    const after401 = await refreshAccessToken("old-token");
    assert.equal(after401, null);
    assert.equal(expiredCount, 1);
    assert.equal(getAccessToken(), null);
  } finally {
    unsubscribe();
    globalThis.fetch = origFetch;
    setAccessToken(null);
  }
});

test("refreshAccessToken reuses newer token already updated by another tab without extra fetch", async () => {
  const origFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    return new Response("{}", { status: 200 });
  }) as typeof fetch;

  try {
    setAccessToken("newer-token-from-tab-2");
    const token = await refreshAccessToken("stale-token-from-tab-1");
    assert.equal(token, "newer-token-from-tab-2");
    assert.equal(fetchCalls, 0);
  } finally {
    globalThis.fetch = origFetch;
    setAccessToken(null);
  }
});
