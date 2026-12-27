import type { ModuleType } from "../module.ts";
import { out } from "./out.ts";
import { vca } from "./vca.ts";
import { vco } from "./vco.ts";

export const moduleTypes: ReadonlyMap<string, ModuleType> = new Map([vco, vca, out].map((m) => [m.type, m]));
