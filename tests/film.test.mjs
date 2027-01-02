// The loading film comes in the size that suits the screen and the line.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { filmFor } from "../src/citydrive/IntroFilm.ts";

test("4K goes to large screens on a fast line, phones and slow lines get the small film", () => {
  assert.equal(filmFor(3840, { downlink: 10 }), "./intro-4k.mp4"); assert.equal(filmFor(3840, { downlink: 5 }), "./intro.mp4"); assert.equal(filmFor(3840), "./intro.mp4");
  assert.equal(filmFor(1920, { downlink: 10 }), "./intro.mp4"); assert.equal(filmFor(1920, { downlink: 1 }), "./intro-small.mp4"); assert.equal(filmFor(900, { downlink: 10 }), "./intro-small.mp4");
});
test("every film exists, has the size it promises, starts quickly and is not too heavy", () => {
  for (const [name, w, h, most] of [["intro-4k.mp4", 3840, 2160, 14e6], ["intro.mp4", 1920, 1080, 5e6], ["intro-small.mp4", 960, 540, 2e6]]) {
    const f = "public/" + name; assert.ok(existsSync(f), name); assert.ok(statSync(f).size < most, name + " is too heavy"); const b = readFileSync(f), at = b.indexOf("avc1", b.indexOf("stsd")); assert.equal(b.readUInt16BE(at + 28), w); assert.equal(b.readUInt16BE(at + 30), h); assert.ok(b.indexOf("moov") < b.indexOf("mdat"), "the index comes first");
  }
});
