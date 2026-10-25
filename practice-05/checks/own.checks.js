import assert from "node:assert/strict";
import { createApiServer } from "../api/server.mjs";
import { buildUrl, createApiClient } from "../src/api-client.js";
import { createTaskApi } from "../src/task-api.js";
import { variantNumber, variantFilters } from "../src/variant.js";
let passed = 0;
async function check(name, action) {
  await action();
  console.log(`OK: ${++passed}. ${name}`);
}
const server = createApiServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const baseUrl = `http://127.0.0.1:${server.address().port}/api`;
const client = createApiClient({ baseUrl });
const api = createTaskApi(client);
try {
  await check("Кодирование кириллицы, &, +, #, ?; вход не изменён", async () => {
    const query = Object.freeze({ q: "API & ошибки + # ?", completed: false, zero: 0 });
    const url = new URL(buildUrl(baseUrl, "/tasks", query));
    assert.equal(url.searchParams.get("q"), query.q);
    assert.equal(url.searchParams.get("zero"), "0");
    assert.equal(url.searchParams.get("completed"), "false");
    const { tasks } = await api.getTasks({ q: query.q });
    assert.deepEqual(tasks, []);
    assert.equal(variantNumber, 1);
    const variant = await api.getTasks(variantFilters);
    assert.deepEqual(variant.tasks.map((task) => task.id), [4, 7, 13, 19, 22, 28, 34]);
    assert.equal(variant.meta.total, 7);
  });
  await check("Повреждённый JSON ошибки остаётся http 502", async () => {
    const fake = createApiClient({ baseUrl, fetchFn: async () => new Response("{broken", {
      status: 502, headers: { "Content-Type": "application/json" },
    }) });
    await assert.rejects(() => fake.requestJson("/tasks"), (e) => e.kind === "http" && e.status === 502);
  });
  await check("Уже отменённый сигнал: aborted, fetch не вызывается", async () => {
    let calls = 0;
    const fake = createApiClient({ baseUrl, fetchFn: async () => { calls++; } });
    const controller = new AbortController();
    controller.abort("собственная причина");
    await assert.rejects(() => fake.requestJson("/tasks", { signal: controller.signal }),
      (e) => e.kind === "aborted" && e.cause === "собственная причина");
    assert.equal(calls, 0);
  });
} finally {
  await new Promise((resolve) => server.close(resolve));
}
console.log(`Итог собственных проверок: успешно ${passed}, ошибок 0.`);