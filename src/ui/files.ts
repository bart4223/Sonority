// Offers a text file for saving: through the artifact where there is one, else as a download.
type Downloads = { save(request: { filename: string; data: string }): Promise<unknown> };
type Claude = { use?: (name: string) => Promise<unknown> };

export async function saveText(filename: string, data: string): Promise<string> {
  const claude = (window as { claude?: Claude }).claude;
  if (typeof claude?.use === "function") {
    const downloads = (await claude.use("downloads")) as Downloads | null;
    if (downloads) {
      try {
        await downloads.save({ filename, data });
        return `Saved ${filename}`;
      } catch (error) {
        if ((error as { code?: string }).code === "declined") return "Not saved";
        throw new Error(`Saving failed: ${(error as Error).message}`);
      }
    }
  }
  const url = URL.createObjectURL(new Blob([data], { type: "application/json" }));
  Object.assign(document.createElement("a"), { href: url, download: filename }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return `Saved ${filename}`;
}
