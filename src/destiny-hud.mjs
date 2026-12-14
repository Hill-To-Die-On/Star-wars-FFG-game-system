import { SYSTEM_ID } from "./config.mjs";
import { localize as t } from "./localization.mjs";

const HUD_ID = "sf-destiny-hud";
const TOP_BAR_SELECTOR =
  "#dor-combat-carousel, .dor-combat-carousel-app, #combat-carousel, #action-bar, .action-bar, [data-top-dock]";

function count(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.trunc(number)) : 0;
}

/**
 * Compute the vertical top offset (px) for the centered Destiny HUD so it drops
 * cleanly below any active top-center Action Bar / Combat Carousel.
 */
export function computeDestinyHudTop(
  viewportWidth,
  rects = [],
  { baseTop = 12, gap = 8 } = {},
) {
  const vw = Number(viewportWidth) || 1280;
  const center = vw / 2;
  const centerHalf = Math.min(180, vw * 0.2);
  let top = baseTop;
  for (const rect of rects) {
    if (!rect || !(rect.width > 0) || !(rect.height > 0)) continue;
    if (rect.top > 180 || rect.bottom <= baseTop) continue;
    if (rect.right < center - centerHalf || rect.left > center + centerHalf) continue;
    top = Math.max(top, Math.ceil(rect.bottom + gap));
  }
  return top;
}

export function positionDestinyHud(doc = globalThis.document, win = globalThis.window) {
  const hud = doc?.getElementById?.(HUD_ID);
  if (!hud) return;
  const vw = Number(win?.innerWidth) || 1280;
  const baseTop = vw <= 640 ? 54 : 12;
  const rects = [];
  for (const el of doc.querySelectorAll?.(TOP_BAR_SELECTOR) ?? []) {
    if (!el || el === hud || el.hidden) continue;
    const style = win?.getComputedStyle?.(el);
    if (style && (style.display === "none" || style.visibility === "hidden")) continue;
    rects.push(el.getBoundingClientRect());
  }
  hud.style?.setProperty?.("--sf-destiny-top", `${computeDestinyHudTop(vw, rects, { baseTop })}px`);
}

export function refreshDestinyHud(pool = globalThis.game?.settings?.get(SYSTEM_ID, "destiny")) {
  const hud = globalThis.document?.getElementById(HUD_ID);
  if (!hud) return;
  const light = count(pool?.light);
  const dark = count(pool?.dark);
  const shared = t("SWFFG.UI.SharedDestiny", "Shared Destiny");
  const lightLabel = t("SWFFG.HUD.Light", "Light");
  const darkLabel = t("SWFFG.HUD.Dark", "Dark");
  const open = t("SWFFG.Common.Open", "Open");
  const diceDestiny = t("SWFFG.UI.DiceDestiny", "Dice & Destiny");
  const destiny = t("SWFFG.HUD.Destiny", "Destiny");
  hud.setAttribute("aria-label", `${shared}: ${light} ${lightLabel}, ${dark} ${darkLabel}. ${open} ${diceDestiny}.`);
  hud.title = `${shared} · ${light} ${lightLabel} · ${dark} ${darkLabel}. ${open} ${diceDestiny}.`;
  hud.innerHTML = `<span class="sf-destiny-title">${destiny}</span>
    <span class="sf-destiny-light">${lightLabel} <strong>${light}</strong></span>
    <span class="sf-destiny-dark">${darkLabel} <strong>${dark}</strong></span>`;
}

export function registerDestinyHud(openConsole) {
  Hooks.once("ready", () => {
    if (!document.getElementById(HUD_ID)) {
      const hud = document.createElement("button");
      hud.type = "button";
      hud.id = HUD_ID;
      hud.className = "sf-destiny-hud";
      hud.addEventListener("click", openConsole);
      document.body.append(hud);
    }
    refreshDestinyHud();
    positionDestinyHud();
    let frame = 0;
    const schedulePosition = () => {
      if (frame) return;
      const raf = globalThis.requestAnimationFrame ?? ((fn) => setTimeout(fn, 16));
      frame = raf(() => {
        frame = 0;
        positionDestinyHud();
      });
    };
    globalThis.window?.addEventListener?.("resize", schedulePosition);
    if (typeof globalThis.MutationObserver === "function" && document.body) {
      const observer = new globalThis.MutationObserver(schedulePosition);
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["class", "style", "hidden"],
      });
    }
  });
}
