import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  computeDestinyHudTop,
  refreshDestinyHud,
  registerDestinyHud,
} from "../src/destiny-hud.mjs";

test("shared Destiny HUD appears once, updates for every client, and opens the console", () => {
  const old = Object.fromEntries(["document", "game", "Hooks"].map(key => [key, globalThis[key]]));
  const listeners = new Map();
  const elements = new Map();
  let opened = 0;
  const body = { append(element) { elements.set(element.id, element); } };
  globalThis.document = {
    body,
    getElementById: id => elements.get(id) ?? null,
    createElement: tag => ({
      tag,
      attributes: {},
      setAttribute(name, value) { this.attributes[name] = value; },
      getAttribute(name) { return this.attributes[name]; },
      addEventListener(event, callback) { this[event] = callback; },
    }),
  };
  const labels = {
    "SWFFG.UI.SharedDestiny": "Destinée partagée",
    "SWFFG.HUD.Destiny": "Destinée",
    "SWFFG.HUD.Light": "Lumière",
    "SWFFG.HUD.Dark": "Obscurité",
    "SWFFG.Common.Open": "Ouvrir",
    "SWFFG.UI.DiceDestiny": "Dés et Destinée",
  };
  globalThis.game = { settings: { get: () => ({ light: 2, dark: 3 }) }, i18n: { localize: key => labels[key] ?? key } };
  globalThis.Hooks = { once: (event, fn) => listeners.set(event, fn) };
  try {
    registerDestinyHud(() => opened++);
    listeners.get("ready")();
    const tracker = elements.get("sf-destiny-hud");
    assert.equal(tracker.tag, "button");
    assert.match(tracker.innerHTML, /Lumière[^<]*<strong>2<\/strong>/);
    assert.match(tracker.innerHTML, /Obscurité[^<]*<strong>3<\/strong>/);
    assert.match(tracker.getAttribute("aria-label"), /2 Lumière.*3 Obscurité/i);
    tracker.click();
    assert.equal(opened, 1);
    refreshDestinyHud({ light: 1, dark: 4 });
    assert.match(tracker.innerHTML, /Lumière[^<]*<strong>1<\/strong>/);
    assert.match(tracker.innerHTML, /Obscurité[^<]*<strong>4<\/strong>/);
    listeners.get("ready")();
    assert.equal(elements.size, 1);
  } finally {
    for (const [key, value] of Object.entries(old)) if (value === undefined) delete globalThis[key]; else globalThis[key] = value;
  }
});

test("Destiny bar keeps default top when no top-center bar is active", () => {
  assert.equal(computeDestinyHudTop(1280, []), 12);
  assert.equal(computeDestinyHudTop(600, [], { baseTop: 54 }), 54);
});

test("Destiny bar drops below an active top-center Combat Carousel / Action Bar", () => {
  const carouselRect = { left: 160, right: 1120, top: 8, bottom: 164, width: 960, height: 156 };
  assert.equal(computeDestinyHudTop(1280, [carouselRect]), 172);
});

test("Destiny bar ignores bottom-docked, side-docked, and zero-size bars", () => {
  const bottomCarousel = { left: 160, right: 1120, top: 680, bottom: 840, width: 960, height: 160 };
  const sidePanel = { left: 10, right: 200, top: 10, bottom: 300, width: 190, height: 290 };
  const hidden = { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 };
  assert.equal(computeDestinyHudTop(1280, [bottomCarousel, sidePanel, hidden]), 12);
});

test("Destiny bar z-index stays below Combat Carousel fold-out cards", () => {
  const css = readFileSync(new URL("../styles/star-wars-interface.css", import.meta.url), "utf8");
  const match = css.match(/\.sf-destiny-hud\s*\{[^}]*z-index:\s*(\d+)/);
  assert.ok(match, "expected z-index rule on .sf-destiny-hud");
  const zIndex = Number(match[1]);
  assert.ok(zIndex >= 40 && zIndex < 70, `expected z-index between 40 and 69, got ${zIndex}`);
});
