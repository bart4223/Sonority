// Offers files for saving: through the artifact where there is one, else as a download.
import { zipOne } from "../core/wav.ts";

type Downloads = { save(request: { filename: string; data: string | Uint8Array }): Promise<unknown> };
type Claude = { use?: (name: string) => Promise<unknown> };

async function downloads(): Promise<Downloads | null> {
  const claude = (window as { claude?: Claude }).claude;
  return typeof claude?.use === "function" ? ((await claude.use("downloads")) as Downloads | null) : null;
}

async function offer(target: Downloads | null, filename: string, data: string | Uint8Array, type: string): Promise<string> {
  if (target) {
    try {
      await target.save({ filename, data });
      return `Saved ${filename}`;
    } catch (error) {
      if ((error as { code?: string }).code === "declined") return "Not saved";
      throw new Error(`Saving failed: ${(error as Error).message}`);
    }
  }
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type }));
  Object.assign(document.createElement("a"), { href: url, download: filename }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return `Saved ${filename}`;
}

export async function saveText(filename: string, data: string): Promise<string> {
  return offer(await downloads(), filename, data, "application/json");
}

export async function saveMp3(name: string, mp3: Uint8Array): Promise<string> {
  return offer(await downloads(), `${name}.mp3`, mp3, "audio/mpeg");
}

/** The artifact does not hand out ".wav" files, there the recording comes in a ZIP. */
export async function saveRecording(name: string, wav: Uint8Array): Promise<string> {
  const target = await downloads();
  return target ? offer(target, `${name}.zip`, zipOne(`${name}.wav`, wav), "application/zip") : offer(null, `${name}.wav`, wav, "audio/wav");
}
