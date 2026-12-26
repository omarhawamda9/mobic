import { test } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/feedback/route";
import { email, groups, origin } from "../lib/publicSite";
import { SUBJECT_LIST } from "../lib/subjects";
import { loadQuestions } from "../lib/content";
import { unitsFor } from "../lib/topics";
import sitemap from "../app/sitemap";

test("public links resolve in the sitemap without private state", async () => {
  const paths = (await sitemap()).map((p) => p.url);
  const urls = new Set(paths);
  assert.equal(urls.size, paths.length);
  for (const group of groups)
    for (const [path] of group.links) if (path.startsWith("/")) assert.ok(urls.has(origin + path), path);
  for (const url of urls)
    assert.doesNotMatch(url, /\?|\/(api|settings|progress|history|leaderboard|topic|chess\/)\b/);
  for (const { id } of SUBJECT_LIST) {
    const units = unitsFor(id);
    for (const q of await loadQuestions(id)) {
      const unit = units.find((u) => u.topics.some((t) => t.name === q.topic));
      assert.ok(unit, q.id);
      assert.ok(urls.has(origin + "/revision/" + id + "/" + unit.topics[0].id + "-practice"), q.id);
    }
  }
});

test("feedback validates input, uses a fixed recipient and handles unavailable delivery", async (t) => {
  const send = (body: object, source = origin) =>
    POST(
      new Request(origin + "/api/feedback", {
        method: "POST",
        headers: { origin: source, "Content-Type": "application/json", "x-real-ip": String(++i) },
        body: JSON.stringify(body),
      }),
    );
  let i = 0;
  const valid = { category: "General feedback", message: "More topics", reply: "user@example.org" };
  assert.equal((await send(valid, "https://example.net")).status, 403);
  for (const bad of [{ message: " " }, { category: "Other" }, { reply: "a@x.org\nBcc: test@example.net" }])
    assert.equal((await send({ ...valid, ...bad })).status, 400);
  const { RESEND_API_KEY, FEEDBACK_FROM } = process.env;
  t.after(() => {
    for (const [k, v] of Object.entries({ RESEND_API_KEY, FEEDBACK_FROM }))
      if (v == null) delete process.env[k];
      else process.env[k] = v;
  });
  delete process.env.RESEND_API_KEY;
  assert.equal((await send(valid)).status, 503);
  process.env.RESEND_API_KEY = "mock";
  process.env.FEEDBACK_FROM = "test@example.org";
  const mock = t.mock.method(globalThis, "fetch", async (_url, init) => {
    assert.deepEqual(JSON.parse(init.body).to, [email]);
    return new Response("{}");
  });
  assert.equal((await send({ ...valid, to: "attacker@example.org" })).status, 204);
  assert.equal(mock.mock.callCount(), 1);
  mock.mock.mockImplementation(async () => new Response(null, { status: 500 }));
  assert.equal((await send(valid)).status, 502);
});

import { buildQuestionSet } from "../lib/practice";
import { computeStrengths } from "../lib/strengths";

test("each topic is selectable in its first year and optional material stays out of mixed sets", async () => {
  for (const { id } of SUBJECT_LIST) {
    const bank = await loadQuestions(id);
    const all = { topicNames: [], lengths: [], count: bank.length, year: 13 as const };
    const mixed = buildQuestionSet(bank, all, new Set());
    assert.ok(mixed.every(q => !q.optIn));
    assert.equal(mixed.length, bank.filter(q => !q.optIn).length);
    const initial = computeStrengths(id, 13, [], {});
    assert.ok(initial.every(s => !s.topic.optIn));
    for (const { topics } of unitsFor(id)) {
      for (const topic of topics) {
        const selected = buildQuestionSet(bank, { ...all, year: topic.year, topicNames: [topic.name] }, new Set());
        assert.ok(selected.length > 0, topic.name);
        assert.ok(selected.every(q => q.topic === topic.name && q.year <= topic.year));
      }
    }
  }
});
