import type { ModuleType } from "../module.ts";
import { adsr } from "./adsr.ts";
import { delay } from "./delay.ts";
import { keys } from "./keys.ts";
import { lfo } from "./lfo.ts";
import { mixer } from "./mixer.ts";
import { noise } from "./noise.ts";
import { reverb } from "./reverb.ts";
import { vcf } from "./vcf.ts";
import { clock } from "./clock.ts";
import { curve } from "./curve.ts";
import { quantizer } from "./quantizer.ts";
import { sequencer } from "./sequencer.ts";
import { out } from "./out.ts";
import { scope } from "./scope.ts";
import { vca } from "./vca.ts";
import { vco } from "./vco.ts";

export const moduleTypes: ReadonlyMap<string, ModuleType> = new Map([clock, sequencer, keys, adsr, lfo, quantizer, vco, curve, noise, vcf, vca, mixer, delay, reverb, scope, out].map((m) => [m.type, m]));
