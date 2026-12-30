#!/usr/bin/env python3
"""The wiki pictures: one short GIF per phase, shot from dist/Sonority.html.
images/SonorityR0.gif is phase 1, R1 is phase 2 and so on (phase 11, the wiki itself, has none);
images/title.png shows the whole app.

    npm run build && npm run gifs            all of them
    python3 tools/make_gifs.py 3 8           only phase 3 and 8
    --light / --classic                      light colours, without "Modern look"

Needs: pip install playwright pillow && playwright install chromium
The sound runs in real time, so two runs give slightly different pictures.
"""
import io
import json
import sys
import time
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
APP = (ROOT / "dist" / "Sonority.html").as_uri()
OUT = ROOT / "images"
SIZE = (640, 480)
VIEW = 800  # width of the window, 4:3; larger than the picture so that text stays readable
WIDE = {6: 1100, 7: 1100, 8: 1040, 9: 960, 10: 1040, 12: 1100, 13: 1100}  # phases with more modules need more room
COLOURS = 48
# the cables are thin: without a place of their own their colours would get lost in the palette
CABLES_DARK = ["#ff6b60", "#4cd187", "#ffb02e", "#b78cff", "#5aa9ff", "#6ee7a0"]
CABLES_LIGHT = ["#d9342b", "#0a7a3f", "#c77700", "#7a3fc4", "#0a66d0"]
LIGHT = "--light" in sys.argv
CLASSIC = "--classic" in sys.argv


def patch(name, modules, cables):
    return {"sonority": 1, "name": name, "modules": modules, "cables": [c.split(">") for c in cables.split()]}


def module(name, **knobs):
    return {"id": name, "type": name.rstrip("0123456789"), "knobs": knobs}


class Scene:
    def __init__(self, page):
        self.page = page
        self.frames = []
        self.times = []

    # --- setting up -------------------------------------------------------
    def load_sample(self, sample):
        self.page.evaluate(
            """id => { const s = document.getElementById("sample"); s.value = id; s.dispatchEvent(new Event("change")); }""", sample)
        time.sleep(0.2)
        self.discard()
        self.tidy()

    def load_patch(self, data):
        with self.page.expect_file_chooser() as chooser:
            self.page.evaluate("document.getElementById('load').click()")
            time.sleep(0.2)
            self.discard()
        chooser.value.set_files({"name": data["name"] + ".json", "mimeType": "application/json", "buffer": json.dumps(data).encode()})
        time.sleep(0.3)
        self.tidy()

    def discard(self):
        if self.page.is_visible("#unsaved"):
            self.page.click('#unsaved button[value="discard"]')
            time.sleep(0.2)

    def tidy(self):
        self.page.evaluate("document.getElementById('arrange').click(); window.scrollTo(0, 0)")
        time.sleep(0.3)

    def play(self):
        self.page.evaluate("document.getElementById('power').click()")
        time.sleep(0.6)

    # --- recording ----------------------------------------------------------
    def shot(self):
        self.frames.append(Image.open(io.BytesIO(self.page.screenshot())).convert("RGB").resize(SIZE, Image.LANCZOS))
        self.times.append(time.monotonic())

    def film(self, seconds):
        end = time.monotonic() + seconds
        while True:
            self.shot()
            if time.monotonic() >= end:
                return
            time.sleep(0.08)

    def turn(self, module_id, knob, key, steps, every=1):
        """Turns a knob with the arrow keys and films it."""
        dial = self.page.locator(f'[data-module="{module_id}"] .knob', has_text=knob).locator(".dial").first
        dial.focus()
        for i in range(steps):
            self.page.keyboard.press(key)
            if i % every == 0:
                self.shot()
        dial.evaluate("e => e.blur()")

    def jack(self, port):
        """The jack of "module.name"; a name is either an input or an output."""
        module_id, name = port.split(".")
        return self.page.locator(f'[data-module="{module_id}"] .port', has_text=name).locator(".jack").first

    def save(self, path):
        sheet = Image.new("RGB", (SIZE[0], SIZE[1] * len(self.frames[::4])))
        for i, frame in enumerate(self.frames[::4]):
            sheet.paste(frame, (0, i * SIZE[1]))
        fixed = [bytes.fromhex(c[1:]) for c in (CABLES_LIGHT if LIGHT else CABLES_DARK) + ["#ffffff"]]
        base = sheet.quantize(colors=COLOURS - len(fixed), method=Image.Quantize.MEDIANCUT)
        colours = bytes(base.getpalette()[: 3 * (COLOURS - len(fixed))]) + b"".join(fixed)
        palette = Image.new("P", (1, 1))
        palette.putpalette(colours + colours[:3] * (256 - len(colours) // 3))
        frames = [f.quantize(palette=palette, dither=Image.Dither.NONE) for f in self.frames]
        durations = [max(60, round((b - a) * 100) * 10) for a, b in zip(self.times, self.times[1:])] + [1500]
        frames[0].save(path, save_all=True, append_images=frames[1:], duration=durations, loop=0, optimize=True)


def first_sound(s):
    s.load_patch(patch("First sound", [module("vco1", freq=110), module("scope1", time=20), module("out1", volume=0.3)],
                       "vco1.sine>out1.left vco1.sine>scope1.in"))
    s.play()
    s.film(0.8)
    s.turn("vco1", "freq", "ArrowUp", 14)
    s.film(0.8)
    s.turn("out1", "volume", "ArrowDown", 16, 2)
    s.film(0.8)


def core(s):
    s.load_sample("tremolo")
    s.play()
    s.film(4)


def cables(s):
    s.load_patch(patch("Cables", [module("vco1", freq=220), module("vca1", gain=0.8, depth=0), module("scope1", time=10), module("out1", volume=0.3)], ""))
    s.play()
    s.film(0.8)
    for source, target in [("vco1.saw", "vca1.in"), ("vca1.out", "scope1.in"), ("vca1.out", "out1.left")]:
        s.jack(source).click(force=True)
        s.shot()
        time.sleep(0.25)
        s.jack(target).click(force=True)
        s.film(0.8)
    s.page.evaluate("document.querySelector('[data-add=lfo]').click()")
    time.sleep(0.2)
    s.tidy()
    s.film(0.6)
    s.jack("lfo1.sine").click(force=True)
    s.shot()
    s.jack("vca1.cv").click(force=True)
    s.film(0.6)
    s.turn("vca1", "depth", "ArrowUp", 30, 3)
    s.film(1.5)


def move(s):
    s.load_sample("first")
    s.play()
    s.film(2.5)
    for index in (33, 70, 108):
        s.page.locator('[data-module="seq1"] .cell').nth(index).click(force=True)
        s.film(0.7)
    s.film(2)


def console(s):
    s.load_patch(patch("Console", [module("vco1", freq=220), module("scope1", time=10), module("out1", volume=0.25)],
                       "vco1.sine>out1.left vco1.sine>scope1.in"))
    s.play()
    s.page.keyboard.press("Control+k")
    time.sleep(0.3)
    s.tidy()
    s.shot()
    for line in ["set vco1.freq 330hz", "patch vco1.square out1.left", "patch vco1.square scope1.in", "add lfo", "list"]:
        for i, letter in enumerate(line):
            s.page.keyboard.type(letter)
            if i % 3 == 0:
                s.shot()
        s.page.keyboard.press("Enter")
        s.film(0.7)
    s.film(1)


def patches(s):
    s.load_sample("bass")
    s.play()
    s.film(1.5)
    s.page.evaluate("document.getElementById('editor-toggle').click(); window.scrollTo(0, 0)")
    time.sleep(0.4)
    s.tidy()
    s.film(1.2)
    for sample in ("arpeggio", "siren", "drums"):
        s.load_sample(sample)
        s.film(1.8)


def modules(s):
    s.load_sample("acid")
    s.play()
    s.film(1.5)
    s.turn("vcf1", "cutoff", "ArrowUp", 24, 2)
    s.turn("vcf1", "res", "ArrowUp", 20, 2)
    s.turn("vcf1", "cutoff", "ArrowDown", 36, 2)
    s.film(1.5)


def playing(s):
    s.load_sample("keys")
    s.play()
    for key in "adgkgdsfhfad":
        s.page.keyboard.down(key)
        s.film(0.25)
        s.page.keyboard.up(key)
        s.shot()
    s.film(1)


def curve(s):
    s.load_patch(patch("Quantizer and curve", [
        {"id": "curve1", "type": "curve", "formula": "sin(x)", "knobs": {"freq": 220}},
        module("lfo1", rate=0.31, level=0.25), module("quant1", scale=4, root=0),
        module("scope1", time=10), module("out1", volume=0.25)],
        "lfo1.tri>quant1.in quant1.out>curve1.pitch curve1.wave>out1.left curve1.wave>scope1.in"))
    s.play()
    s.film(2)
    for name in ("Organ", "Parabola", "Pluck", "Triangle"):
        s.page.locator('[data-module="curve1"] .formula select').select_option(name)
        s.film(1.4)


def polyphony(s):
    s.load_sample("chords")
    s.play()
    s.film(0.6)
    for chord in ("adg", "sfh", "dgj", "adgk"):
        for key in chord:
            s.page.keyboard.down(key)
            s.shot()
        s.film(0.9)
        for key in chord:
            s.page.keyboard.up(key)
        s.film(0.3)
    s.film(1)


def drum_machine(s):
    s.load_sample("groove")
    s.play()
    s.film(2.5)
    for label in ("kick step 4", "snare step 8", "hat step 16", "open step 7"):
        s.page.locator(f'[data-module="drums1"] [aria-label="{label}"]').click(force=True)
        s.film(0.7)
    s.film(1.5)
    s.turn("drums1", "tune", "ArrowUp", 20, 2)
    s.turn("drums1", "decay", "ArrowUp", 20, 2)
    s.film(2)


def stereo(s):
    s.load_sample("wide")
    s.play()
    s.film(4)
    s.turn("delay1", "feedback", "ArrowUp", 20, 2)
    s.film(1)
    s.turn("pan1", "depth", "ArrowDown", 40, 4)
    s.turn("pan1", "pan", "ArrowLeft", 24, 3)
    s.film(1)
    s.turn("pan1", "pan", "ArrowRight", 48, 4)
    s.film(2)


# by phase, starting with 1; None: nothing to show
SCENES = [first_sound, core, cables, move, console, patches, modules, playing, curve, polyphony, None, drum_machine, stereo]


def title_picture(browser):
    """images/title.png: the whole app with its toolbar."""
    context = browser.new_context(viewport={"width": 1280, "height": 800})
    page = context.new_page()
    page.goto(APP)
    time.sleep(0.5)
    if not LIGHT:
        page.check("#dark")
    if not CLASSIC:
        page.get_by_label("Modern look").check()
    scene = Scene(page)
    scene.load_sample("chords")
    scene.play()
    for key in "adg":
        page.keyboard.down(key)
    time.sleep(1.2)
    page.screenshot(path=OUT / "title.png")
    context.close()


def main():
    wanted = [int(a) for a in sys.argv[1:] if a.isdigit()] or [n for n, scene in enumerate(SCENES, 1) if scene]
    OUT.mkdir(exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        for number in wanted:
            width = WIDE.get(number, VIEW)
            context = browser.new_context(viewport={"width": width, "height": width * 3 // 4})
            page = context.new_page()
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(APP)
            time.sleep(0.5)
            if not LIGHT:
                page.check("#dark")
            if not CLASSIC:
                page.get_by_label("Modern look").check()
            # the toolbar would take half of the picture
            page.add_style_tag(content="header { position:absolute; left:-9999px; width:800px; }")
            scene = Scene(page)
            SCENES[number - 1](scene)
            if errors:
                raise RuntimeError(f"phase {number}: {errors}")
            path = OUT / f"SonorityR{number - 1}.gif"
            scene.save(path)
            print(f"{path.name}: {len(scene.frames)} frames, {path.stat().st_size / 1e6:.2f} MB")
            context.close()
        if not any(a.isdigit() for a in sys.argv[1:]):
            title_picture(browser)
        browser.close()


if __name__ == "__main__":
    main()
