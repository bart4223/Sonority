// The artifact's content security policy may refuse some ways of loading a worklet.
// Try them in order and report which one worked: that is the question of Phase 1.

declare const WORKLET_SOURCE: string;

const routes: [name: string, url: () => string][] = [
  ["blob URL (single file)", () => URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: "text/javascript" }))],
  ["data URL (single file)", () => "data:text/javascript;charset=utf-8," + encodeURIComponent(WORKLET_SOURCE)],
  ["worklet.js (second file)", () => "worklet.js"],
];

export async function loadWorklet(context: AudioContext): Promise<{ route: string; failed: string[] }> {
  if (!context.audioWorklet) throw new Error("This view has no AudioWorklet (secure context needed).");
  const failed: string[] = [];
  for (const [route, url] of routes) {
    try {
      await context.audioWorklet.addModule(url());
      return { route, failed };
    } catch (error) {
      failed.push(`${route}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  throw new Error("No way to load the worklet. " + failed.join(" | "));
}
