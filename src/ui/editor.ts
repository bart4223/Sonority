// The patch editor: the rack as JSON, checked while typing.
import { checkPatch, formatHelp, type PatchFile } from "../core/patchfile.ts";

type Host = {
  /** The rack as it is now. */
  source(): string;
  /** "stale": the rack has changed since the text was read. False if the user keeps the rack. */
  apply(file: PatchFile, stale: boolean): Promise<boolean>;
};

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function patchEditor(host: Host) {
  const root = byId("editor");
  const text = byId<HTMLTextAreaElement>("source");
  const status = byId("check");
  const apply = byId<HTMLButtonElement>("apply");
  let shown = ""; // the text that came from the rack
  byId("format").textContent = formatHelp().join("\n");

  function check() {
    const result = checkPatch(text.value);
    const { errors, notes } = result;
    apply.disabled = !result.file;
    status.classList.toggle("error", errors.length > 0);
    const more = errors.length > 1 ? `  (+${errors.length - 1} more)` : "";
    status.textContent = errors.length ? errors[0] + more : (notes[0] ?? (text.value === shown ? "As in the rack" : "Ready to apply"));
    status.title = [...errors, ...notes].join("\n");
    return result;
  }

  function reload(): void {
    shown = text.value = host.source();
    check();
  }

  text.addEventListener("input", check);
  byId("revert").addEventListener("click", reload);
  apply.addEventListener("click", async () => {
    const { file } = check();
    if (file && (await host.apply(file, host.source() !== shown))) reload();
  });

  return {
    open(): void {
      reload();
      text.setSelectionRange(0, 0);
      text.scrollTop = 0;
    },
    /** Follows the rack, as long as the text is not being edited. */
    sync(): void {
      if (root.hidden || text.value !== shown) return;
      if (host.source() !== shown) reload();
    },
  };
}
