// The keys on the panel of the keyboard module, played with mouse or finger.
import { KEY_NOTES } from "../core/player.ts";

const WHITE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16];
const WIDTH = 24;
const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

export type Player = { press(source: string, note: number): void; release(source: string): void };

export function piano(player: Player, label: (code: string) => string): HTMLElement {
  const node = document.createElement("div");
  node.className = "piano";
  node.style.width = `${WHITE.length * WIDTH}px`;
  for (const [code, note] of KEY_NOTES) {
    const key = document.createElement("button");
    key.type = "button";
    key.tabIndex = -1;
    const white = WHITE.indexOf(note);
    key.className = white < 0 ? "black" : "white";
    // a black key sits on the edge between its two white neighbours
    key.style.left = `${white < 0 ? (WHITE.indexOf(note - 1) + 1) * WIDTH - 8 : white * WIDTH}px`;
    key.dataset.note = String(note);
    key.dataset.code = code;
    key.textContent = label(code);
    key.setAttribute("aria-label", NAMES[note % 12]);
    const source = (e: PointerEvent) => `pointer:${e.pointerId}`;
    key.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      key.releasePointerCapture(e.pointerId); // so that sliding over the keys works by touch too
      player.press(source(e), note);
    });
    key.addEventListener("pointerenter", (e) => {
      if (e.buttons & 1) player.press(source(e), note);
    });
    key.addEventListener("pointerleave", (e) => player.release(source(e)));
    key.addEventListener("pointerup", (e) => player.release(source(e)));
    key.addEventListener("pointercancel", (e) => player.release(source(e)));
    node.append(key);
  }
  return node;
}
