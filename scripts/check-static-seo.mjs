// Run after next build. Inspect HTML only, excluding Next's hydration data.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const root = ".next/server/app";
const origin = "https://www.mobicai.com";
const sitemap = readFileSync(root + "/sitemap.xml.body", "utf8");
const paths = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(([, url]) => {
  assert.ok(url.startsWith(origin + "/"));
  return url.slice(origin.length);
});
const pages = new Map();
const metadata = new Set();
for (const path of paths) {
  const file = root + (path === "/" ? "/index" : path) + ".html";
  const html = readFileSync(file, "utf8").replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
  pages.set(path, html);
  assert.ok(html.includes('<link rel="canonical" href="' + origin + (path === "/" ? "" : path) + '"'), path);
  assert.ok(html.includes("<h1") && !html.includes("Opening Mobic"), path);
  for (const [tag, value] of [
    ["title", html.match(/<title>(.*?)<\/title>/s)?.[1]],
    ...["description", "og:title", "og:description"].map(name =>
      [name, html.match(new RegExp('<meta (?:name|property)="' + name + '" content="([^"]+)"'))?.[1]]),
  ]) {
    const key = tag + ":" + value;
    assert.ok(value && !metadata.has(key), path + " " + key);
    metadata.add(key);
  }
  if (path.endsWith("-practice")) {
    assert.ok(html.split("Revision notes</h2>")[1]?.split("<section")[0].includes("<p>"), path);
    assert.ok(html.split("Mark scheme and model answer").length >= 3, path);
  }
}
const hubs = paths.filter(p => /^\/revision\/[^/]+$/.test(p));
assert.equal(hubs.length, 7);
for (const hub of hubs) {
  assert.ok(pages.get("/").includes('href="' + hub + '"'), hub);
  for (const path of paths.filter(p => p.startsWith(hub + "/")))
    assert.ok(pages.get(hub).includes('href="' + path + '"') ||
      pages.get(hub).includes('href="' + path + '#'), path);
}
console.log("Checked", paths.length, "static pages and all seven subject directories.");
