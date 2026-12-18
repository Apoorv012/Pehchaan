"use client";

import type { Step, Tab } from "./actions";

/**
 * Plays a co-pilot script in the real dashboard: moves a visible cursor to each control, highlights it,
 * types or picks the value through React's own change events, and presses the real Save button.
 * Nothing is faked: if a step's control isn't there, it throws and the caller falls back to saving directly.
 */

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class StepFailed extends Error {}

function find(target: string): HTMLElement | null {
  if (target.startsWith("last:")) {
    const all = document.querySelectorAll<HTMLElement>(`[data-agent^="${target.slice(5)}"]`);
    return all.length ? all[all.length - 1] : null;
  }
  return document.querySelector<HTMLElement>(`[data-agent="${target}"]`);
}

async function waitFor(target: string, ms = 4000): Promise<HTMLElement> {
  for (let t = 0; t < ms; t += 100) {
    const el = find(target);
    if (el && el.offsetParent !== null) return el;
    await sleep(100);
  }
  throw new StepFailed(`Can't find ${target}`);
}

/** The cursor and highlight live in one fixed layer above the page. */
function layer() {
  let cursor = document.getElementById("copilot-cursor");
  if (!cursor) {
    cursor = document.createElement("div");
    cursor.id = "copilot-cursor";
    cursor.setAttribute("aria-hidden", "true");
    cursor.innerHTML = `<svg width="28" height="28" viewBox="0 0 24 24"><path d="M4 2l16 9-7 2-3 7z" fill="#C2410C" stroke="white" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
    Object.assign(cursor.style, { position: "fixed", left: "50%", top: "60%", zIndex: "9999", pointerEvents: "none", transition: "left .55s cubic-bezier(.3,.7,.2,1), top .55s cubic-bezier(.3,.7,.2,1), transform .15s", filter: "drop-shadow(0 2px 3px rgba(0,0,0,.35))" });
    document.body.appendChild(cursor);
  }
  return cursor;
}

export function hideCursor() {
  document.getElementById("copilot-cursor")?.remove();
  document.querySelectorAll(".copilot-focus").forEach((e) => e.classList.remove("copilot-focus"));
}

const inView = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return r.top >= 90 && r.bottom <= window.innerHeight - 90;
};

async function point(el: HTMLElement) {
  if (!inView(el)) {
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    await sleep(380);
  }
  const r = el.getBoundingClientRect();
  const c = layer();
  c.style.left = `${r.left + Math.min(r.width * 0.5, 60)}px`;
  c.style.top = `${r.top + r.height * 0.55}px`;
  document.querySelectorAll(".copilot-focus").forEach((e) => e.classList.remove("copilot-focus"));
  el.classList.add("copilot-focus");
  await sleep(420);
}

async function press(el: HTMLElement) {
  const c = layer();
  c.style.transform = "scale(.8)";
  await sleep(120);
  c.style.transform = "";
  el.click();
  await sleep(250);
}

/** Set a value the way typing would, so React's onChange runs. */
function setNative(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

async function type(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  el.focus();
  setNative(el, "");
  await sleep(150);
  const perChar = Math.max(18, Math.min(55, 900 / Math.max(1, value.length)));
  for (let i = 1; i <= value.length; i++) {
    setNative(el, value.slice(0, i));
    await sleep(perChar);
  }
  await sleep(200);
}

const isOn = (el: HTMLElement) => (el.getAttribute("aria-pressed") ?? el.getAttribute("aria-checked") ?? String((el as HTMLInputElement).checked)) === "true";

export async function play(steps: Step[], opts: { onStep?: (s: Step, i: number) => void; signal?: AbortSignal } = {}): Promise<void> {
  try {
    for (const [i, s] of steps.entries()) {
      if (opts.signal?.aborted) throw new StepFailed("stopped");
      opts.onStep?.(s, i);
      if (s.kind === "go") {
        const tab = await waitFor(`dash.tab.${s.tab satisfies Tab}`);
        await point(tab);
        if (tab.getAttribute("aria-selected") !== "true") await press(tab);
        continue;
      }
      const el = await waitFor(s.target);
      if (s.kind === "ensure" && isOn(el) === s.on) continue; // already right: nothing to show
      await point(el);
      if (s.kind === "click") await press(el);
      else if (s.kind === "fill") await type(el as HTMLInputElement, s.value);
      else if (s.kind === "select") {
        setNative(el as HTMLSelectElement, s.value);
        await sleep(180);
      } else if (s.kind === "ensure") await press(el);
    }
  } finally {
    await sleep(500);
    hideCursor();
  }
}
