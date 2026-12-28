import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { connect, reserve, readAIRequest } from "../lib/aiQuota";

test("shared rolling quota, concurrent writers, expiry and IP isolation", async () => {
  const dir = mkdtempSync(join(tmpdir(), "quota-"));
  const url = "file:" + join(dir, "test.db");
  process.env.TURSO_DATABASE_URL = url;
  delete process.env.VERCEL;
  const a = await connect();
  const b = createClient({ url });
  try {
    const take = (count: number, now: number) => Promise.all(
      Array.from({ length: count }, (_, i) => reserve(i % 2 ? a : b, "one", "school", now)));
    assert.deepEqual((await take(13, 0)).sort((x, y) => x - y), [...Array(12).fill(0), 60]);
    for (let i = 1; i < 10; i++) assert.deepEqual(await take(12, i * 60), Array(12).fill(0));
    assert.equal(await reserve(b, "one", "school", 600), 3000);
    assert.equal(await reserve(a, "one", "other", 600), 3000);
    assert.equal(await reserve(b, "two", "school", 600), 0);
    assert.equal(await reserve(a, "one", "school", 3600), 0);

    // 100 students can each submit six answers in the same minute.
    for (let i = 0; i < 600; i++)
      assert.equal(await reserve(a, "student-" + (i % 100), "school", 7200), 0);
    assert.equal(await reserve(b, "new", "school", 7200), 60);
    assert.equal(await reserve(a, "new", "other", 7200), 0);
    assert.equal(await reserve(b, "new", "school", 7260), 0);
    for (let i = 0; i < 600; i++)
      assert.equal(await reserve(a, "daily", "home", i * 60), 0);
    assert.equal(await reserve(b, "daily", "home", 36000), 50400);
    assert.equal(await reserve(a, "daily", "home", 86400), 0);
  } finally {
    a.close();
    b.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("reject oversized bodies without a declared length", async () => {
  const req = new Request("http://localhost", { method: "POST", body: "x".repeat(4000001) });
  await assert.rejects(readAIRequest(req), RangeError);
});
