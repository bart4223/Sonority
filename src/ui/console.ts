// The console view: a log, one input line with a grey suggestion, and a history.
import { commonPrefix, complete, execute, suggestion, type Host } from "../core/console.ts";

const KEPT_LINES = 200;

export function consoleView(root: HTMLElement, host: Host) {
  const log = root.querySelector<HTMLElement>(".log")!;
  const input = root.querySelector<HTMLInputElement>("input")!;
  const ghost = root.querySelector<HTMLElement>(".ghost")!;
  const history: string[] = [];
  let at = 0;

  function print(text: string, className = ""): void {
    const line = document.createElement("div");
    line.className = className;
    line.textContent = text;
    log.append(line);
    while (log.childElementCount > KEPT_LINES) log.firstElementChild!.remove();
    log.scrollTop = log.scrollHeight;
  }

  const atEnd = () => input.selectionStart === input.value.length;
  /** The typed part is invisible there, it only pushes the suggestion behind the cursor. */
  function suggest(): void {
    const rest = atEnd() ? suggestion(input.value, host.patch) : "";
    const typed = document.createElement("span");
    typed.textContent = input.value;
    ghost.replaceChildren(typed, rest);
    ghost.scrollLeft = input.scrollLeft;
  }

  function show(value: string): void {
    input.value = value;
    input.setSelectionRange(value.length, value.length);
    suggest();
  }

  function tab(): void {
    const { head, candidates, more } = complete(input.value, host.patch);
    if (candidates.length === 1) show(head + candidates[0] + (more ? " " : ""));
    else if (candidates.length > 1) {
      show(head + commonPrefix(candidates));
      print(candidates.join("  "), "hints");
    }
  }

  async function enter(): Promise<void> {
    const line = input.value.trim();
    show("");
    if (!line) return;
    history.push(line);
    at = history.length;
    print(`> ${line}`, "typed");
    const reply = await execute(line, host);
    if (reply.clear) log.replaceChildren();
    for (const text of reply.lines) print(text, reply.ok ? "" : "error");
  }

  input.addEventListener("input", suggest);
  input.addEventListener("keyup", suggest);
  input.addEventListener("click", suggest);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Tab" && !e.shiftKey && complete(input.value, host.patch).candidates.length && input.value) {
      e.preventDefault();
      tab();
    } else if (e.key === "ArrowRight" && atEnd() && suggestion(input.value, host.patch)) {
      e.preventDefault();
      show(input.value + suggestion(input.value, host.patch));
    } else if (e.key === "Enter") {
      e.preventDefault();
      void enter();
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      at = Math.max(0, Math.min(history.length, at + (e.key === "ArrowUp" ? -1 : 1)));
      show(history[at] ?? "");
    }
  });
  print('Type "help" for the commands.', "hints");

  return { focus: () => input.focus() };
}
