import { parseRoute, pathFor, sections } from "../lib/routes";
import { GAMES } from "../lib/games";
import { buildDaily } from "../lib/daily";
import { SUBJECT_IDS } from "../lib/subjects";
import { getTopic } from "../lib/topics";
import { photoParts } from "../lib/photos";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { POST as chess } from "../app/api/chess/route";
import { POST as blitz } from "../app/api/blitz/route";
import { questionsFor, type Attempt } from "../lib/blitz";
import { newGame, playTurn, replay } from "../lib/friendChess";
import { fixTex } from "../lib/tex";
import { originAllowed } from "../lib/serverGuard";
import { needsSupport } from "../lib/studentSupport";

process.env.TURSO_DATABASE_URL = "file::memory:";
delete process.env.TURSO_AUTH_TOKEN;
const post = (body: object) => new Request("https://example.test/api", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});

test("shared boards preserve the best run and isolate players, subjects and modes", async () => {
  const key = randomUUID();
  const deck = questionsFor("biology");
  const submit = async (n: number, player = key) => {
    const attempts: Attempt[] = deck.slice(0,n).map(q => [q.id,q.correctIndex,2]);
    const response = await blitz(post({ action: "submit", key: player, name: "Alex", mode: "sprint", scene: "biology", attempts, score: 999999 }));
    assert.equal(response.status, 200);
    return (await response.json()).rows;
  };
  assert.equal((await submit(1))[0].score,100);
  assert.equal((await submit(3))[0].score,400);
  assert.equal((await submit(2))[0].score,400);
  const other = await submit(1, randomUUID());
  assert.equal(other.length,2);
  assert.equal(other[0].mine,0);
  assert.equal(other[1].mine,1);
  assert.deepEqual(Object.keys(other[0]).sort(), ["mine","name","place","score","streak"]);
  const board = async (scene: string, mode: string) => (await (await blitz(post({ action:"list", scene, mode }))).json()).rows;
  assert.equal((await board("economics","sprint")).length,0);
  assert.equal((await board("biology","sudden")).length,0);
  await blitz(post({ action:"remove", key }));
  assert.equal((await board("biology","sprint")).length,1);
  const attempt = [deck[0].id,deck[0].correctIndex,1];
  assert.equal((await blitz(post({ action:"submit", key, name:"Ada", scene:"biology", mode:"sprint", attempts:[attempt,attempt] }))).status,400);
});

test("joining before play keeps unplayed boards separate from a zero score", async () => {
  const key = randomUUID();
  const player = { key, name: "Sam", scene: "physics", mode: "sprint" };
  const request = async (action: string, extra = {}) => {
    const response = await blitz(post({ ...player, action, ...extra }));
    assert.equal(response.status, 200);
    return (await response.json()).rows;
  };
  const [entry] = await request("join");
  assert.equal(entry.score, null);
  assert.equal(entry.mine, 1);
  assert.equal((await request("join")).length, 1);
  const q = questionsFor("physics")[0];
  const wrong = (q.correctIndex + 1) % q.options.length;
  assert.equal((await request("submit", { attempts: [[q.id, wrong, 1]] }))[0].score, 0);
  assert.equal((await request("list", { mode: "sudden" }))[0].score, null);
  assert.equal((await request("list", { scene: "chemistry" }))[0].score, null);
  await request("submit", { attempts: [[q.id, q.correctIndex, 1]] });
  assert.equal((await request("join"))[0].score, 100);
  await request("remove");
  assert.deepEqual(await request("list", { scene: "chemistry" }), []);
});

test("two private seats, atomic turns, resignation and mutually agreed rematch", async () => {
  const white = randomUUID(), black = randomUUID();
  const {room} = await (await chess(post({ action:"create", key:white }))).json();
  const send = (key: string, action: string, version?: number, move?: string) => chess(post({ key, room, action, version, move }));
  assert.equal((await send(white,"move",0,"e2e4")).status,400);
  assert.deepEqual(await (await send(black,"inspect")).json(),{open:true});
  assert.equal((await (await send(white,"inspect")).json()).color,"w");
  assert.equal((await send(black,"join")).status,200);
  assert.equal((await send(randomUUID(),"inspect")).status,403);
  assert.equal((await send(randomUUID(),"join")).status,403);
  assert.equal((await send(black,"move",1,"e2e4")).status,400);
  assert.equal((await send(white,"move",1,"e2e5")).status,400);
  assert.equal((await send(white,"move",1,"e2e4")).status,200);
  assert.equal((await send(black,"move",1,"e7e5")).status,409);
  assert.equal((await send(black,"move",2,"e7e5")).status,200);
  assert.equal((await send(white,"resign",3)).status,200);
  assert.equal((await send(white,"rematch",4)).status,200);
  assert.equal((await send(white,"rematch",5)).status,400);
  assert.deepEqual((await (await send(black,"rematch",5)).json()).state.moves,[]);
});

test("classic chess ends at checkmate", () => {
  let game = newGame(true);
  for (const move of ["f2f3","e7e5","g2g4","d8h4"]) game = playTurn(game,game.moves.length%2 ? "b":"w","move",move)!;
  assert.ok(replay(game.moves).isCheckmate());
  assert.equal(playTurn(game,"w","move","a2a3"),null);
});

test("student support distinguishes a disclosure from syllabus content", () => {
  assert.ok(needsSupport("I’m having suicidal thoughts"));
  assert.ok(needsSupport("I want to hurt myself"));
  assert.ok(!needsSupport("Explain suicide prevention programmes in healthcare."));
});

test("prices, decimal formulae, ratios and matrices", () => {
  assert.equal(fixTex("$5 to $10"), "\\$5 to \\$10");
  assert.equal(fixTex("$0.1$ or $1:2$"), "$0.1$ or $1:2$");
  const matrix = String.raw`$\begin{pmatrix}1\\2\end{pmatrix}$`;
  assert.equal(fixTex(matrix), matrix);
});

test("chat accepts the visible host and port behind Next and rejects other origins", () => {
  const allowed = (host: string, origin: string) => originAllowed(new Request("http://localhost:3111/api/chat", { headers: { host, origin } }));
  assert.ok(allowed("127.0.0.1:3111", "http://127.0.0.1:3111"));
  assert.ok(allowed("app.example", "https://app.example"));
  assert.ok(!allowed("app.example", "https://app.example.evil.example"));
  assert.ok(!allowed("app.example", "http://localhost:3111"));
  assert.ok(!allowed("127.0.0.1:3111", "http://127.0.0.1:3112"));
});

test("daily questions are stable, distinct, answerable and within the selected year", () => {
  for (const subject of SUBJECT_IDS) for (const year of [12,13] as const) {
    const seen = new Set<string>();
    for (let i = 1; i <= 31; i++) {
      const day = "2026-05-" + String(i).padStart(2,"0");
      const questions = buildDaily(subject, year, day);
      assert.deepEqual(questions, buildDaily(subject, year, day));
      assert.equal(new Set(questions.map(q => q.prompt)).size, 5);
      for (const q of questions) {
        assert.ok(getTopic(subject,q.topic)!.year <= year);
        assert.equal(q.options[q.answer],q.correct);
        assert.equal(new Set(q.options).size,4);
        seen.add(q.prompt);
      }
    }
    assert.ok(seen.size >= 10);
  }
});

test("marking refuses oversized, malformed and excessive photos", () => {
  assert.equal(photoParts(["data:image/png;base64,abcd"]), null);
  assert.equal(photoParts(["data:image/jpeg;base64,/9j/AAAA"]), null);
  assert.equal(photoParts(["a".repeat(900001)]), null);
  assert.equal(photoParts(Array(5).fill("data:image/jpeg;base64,/9j/2Q==")), null);
});

test("App Router section, game, legacy and invite URLs resolve safely", () => {
  const route = (path: string, query = "") => parseRoute(path,new URLSearchParams(query));
  for (const id of sections) assert.equal(route(pathFor(id)).view,id);
  for (const game of GAMES.filter(g => g.kind === "content")) assert.equal(route("/games/" + game.id).view,game.id);
  for (const subject of SUBJECT_IDS) assert.equal(route("/games/match","subject="+subject).subject,subject);
  const room = randomUUID();
  assert.equal(route("/chess/"+room).room,room);
  assert.equal(route("/","view=chess&room="+room).room,room);
  assert.equal(route("/blitz/economics/sprint").subject,"aqa-economics");
  assert.equal(route("/blitz/economics/sudden").mode,"sudden");
  assert.equal(route("/papers","subject=aqa-physics&year=12").year,12);
  for (const path of ["/unknown","/chess/invalid","/games/foo","/blitz/economics/fake","/notes/invalid"]) assert.equal(route(path).valid,false);
});
