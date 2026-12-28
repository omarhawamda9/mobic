import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { aiQuota, reserve, readAIRequest } from "../lib/aiQuota";

test("shared rolling quota, concurrent writers, expiry and IP isolation", async () => {
  const dir = mkdtempSync(join(tmpdir(), "quota-"));
  const url = "file:" + join(dir, "test.db");
  process.env.TURSO_DATABASE_URL = url;
  delete process.env.VERCEL;
  const a = createClient({ url });
  const b = createClient({ url });
  try {
    assert.equal(await aiQuota(new Request("http://localhost")), 0);
    const take = (count: number, now: number) => Promise.all(
      Array.from({ length: count }, (_, i) => reserve(i % 2 ? a : b, "one", now)));
    assert.deepEqual(await take(13, 0), [...Array(12).fill(0), 60]);
    assert.deepEqual(await take(4, 60), [0, 0, 0, 3540]);
    assert.equal(await reserve(b, "two", 60), 0);
    assert.equal(await reserve(a, "one", 3600), 0);
    for (let hour = 0; hour < 8; hour++)
      for (let i = 0; i < 10; i++)
        assert.equal(await reserve(a, "daily", hour * 3600), 0);
    assert.equal(await reserve(b, "daily", 28800), 57600);
    assert.equal(await reserve(a, "daily", 86400), 0);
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
