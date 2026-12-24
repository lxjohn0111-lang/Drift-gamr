// Turns the single-file game into the Vite project in this folder.
//
//   npm run setup                 downloads the exact version that was studied
//   npm run setup -- <file.html>  uses a copy you already have
//
// For private study on your own computer only. See ../STUDY.md.
// Everything this writes is listed in .gitignore: do not commit or publish it.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { format } from "prettier";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const commit = "4054e577ba4282f7a2f967c0d40ea63539a66e69";
const source = `https://raw.githubusercontent.com/imperatoranton/severny-les/${commit}/`;
const sha256 = "d39f388a4db8c4b03ee80301ce495e8d34ef7481319d054ddbf3b90e6ce02e4e";

if (existsSync(resolve(root, "src"))) {
  console.error("There is already a src folder here. Rename or delete it first, so your changes are not lost.");
  process.exit(1);
}
const download = async (name) => {
  const reply = await fetch(source + name);
  if (!reply.ok) throw new Error(`Download failed: ${name} (${reply.status})`);
  return Buffer.from(await reply.arrayBuffer());
};
const raw = process.argv[2] ? await readFile(process.argv[2]) : await download("minus-34.html");
if (createHash("sha256").update(raw).digest("hex") !== sha256) throw new Error("This is not the studied version (v96) of the game.");
const html = raw.toString("utf8").replaceAll("\r\n", "\n");

// ---------------------------------------------------------------- helpers
let written = 0;
async function save(path, data) {
  const file = resolve(root, path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, data);
  written++;
}
// Cyrillic is stored as \u04xx in the bundle. Turn it back into readable text.
const readable = (code) => code.replace(/(?<!\\)((?:\\\\)*)\\u(04[0-9A-Fa-f]{2})/g, (_, lead, hex) => lead + String.fromCharCode(parseInt(hex, 16)));
const saveCode = async (path, code) => save(path, await format(readable(code), { parser: "babel", printWidth: 110 }));

function once(text, from, to) {
  if (text.split(from).length !== 2) throw new Error("Expected exactly one: " + from.slice(0, 80));
  return text.replace(from, () => to);
}
function between(text, start, end) {
  const a = text.indexOf(start), b = text.indexOf(end, a + start.length);
  if (a < 0 || b < 0) throw new Error("Not found: " + start.slice(0, 80));
  return text.slice(a, b);
}
function wav(pcm, channels, bits, rate, float = false) {
  const head = Buffer.alloc(44), frame = (channels * bits) / 8;
  head.write("RIFF", 0), head.writeUInt32LE(36 + pcm.length, 4), head.write("WAVEfmt ", 8), head.writeUInt32LE(16, 16);
  head.writeUInt16LE(float ? 3 : 1, 20), head.writeUInt16LE(channels, 22), head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * frame, 28), head.writeUInt16LE(frame, 32), head.writeUInt16LE(bits, 34);
  head.write("data", 36), head.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([head, pcm]);
}

// ---------------------------------------------------------------- page, styles, small scripts
const scripts = [], styles = [];
let page = html
  .replace(/<script\b[^>]*>([\s\S]*?)<\/script>/g, (_, code) => `<!--script ${scripts.push(code) - 1}-->`)
  .replace(/<style\b[^>]*>([\s\S]*?)<\/style>/g, (_, css) => `<!--style ${styles.push(css) - 1}-->`)
  .replace(/<audio id="sound"[^>]*><\/audio>\n?/, ""); // muted, and nothing plays it
if (scripts.length !== 4 || styles.length !== 2) throw new Error("Unexpected page layout");
const [device, locale, , bundle] = scripts;
const cssNames = ["src/styles/controls.css", "src/styles/interface.css"];
page = once(page, "<!--script 0-->", '<link rel="icon" href="data:,">');
page = page.replace(/<!--style (\d)-->/g, (_, i) => `<link rel="stylesheet" href="/${cssNames[i]}">\n`);
page = once(page, "</head>", '<script type="module" src="/src/main.js"></script>\n</head>');
page = page.replace(/<!--script \d-->\n?/g, "");
await save("index.html", page.trimStart());
for (const i of [0, 1]) await save(cssNames[i], styles[i].trim() + "\n");
await saveCode("src/device.js", device);
await saveCode("src/locale.js", once(locale, "const northLocale=", "export const northLocale="));

// ---------------------------------------------------------------- the bundle
const topLevel = (name) => between(bundle, `\n  var ${name} = `, "\n  var ").slice(1);
const names = topLevel("countryNames");
const flags = [...topLevel("countryFlags").matchAll(/(\w\w): "data:image\/webp;base64,([^"]+)"/g)];
for (const [, code, data] of flags) await save(`public/flags/${code}.webp`, Buffer.from(data, "base64"));
await saveCode("src/data/countries.js", `export ${names.trim()}
export const countryFlags = Object.fromEntries(
  Object.keys(countryNames).map((code) => [code, import.meta.env.BASE_URL + "flags/" + code + ".webp"]));`);

const profile = between(bundle, "\n  var driverBook = ", "\n  var onlineBoard = ");
await saveCode("src/profile.js", `import { countryNames } from "./data/countries.js";\nexport ${profile.trim()}`);
let board = between(bundle, "\n  var onlineBoard = ", "\n  var initialDOM = ");
board = board.replace(/const api = "https:[^"]+";/, 'const api = ""; // empty = online leaderboard off');
if (board.includes("workers.dev")) throw new Error("Leaderboard address still present");
await saveCode("src/leaderboard.js", `import { driverBook } from "./profile.js";\nexport ${board.trim()}`);
const stereo = bundle.slice(bundle.indexOf("\n  var pioneerCopy = "), bundle.lastIndexOf("\n  mountDrive();"));
await saveCode("src/stereo.js", `import { northLocale } from "./locale.js";\n${stereo}`);

// ---------------------------------------------------------------- the drive itself
let drive = between(bundle, "\n  var initialDOM = ", "\n  var pioneerCopy = ");
function take(name) {
  const code = between(drive, `\n    function ${name}(`, "\n    }\n") + "\n    }\n";
  drive = once(drive, code, "\n");
  return code;
}
const imports = [];
let radioModel;
async function lift(path, list, { head = "", edit = (code) => code } = {}) {
  const code = edit(list.map(take).join(""));
  await saveCode(path, `${head}\n${code}\nexport { ${list.join(", ")} };`);
  imports.push(`import { ${list.join(", ")} } from "./${path.slice(4)}";`);
}

// Sounds become normal .wav files in clips/, read by src/audio/clips.js.
const pcm = (fn) => Buffer.from(/atob\("([A-Za-z0-9+/=]{1000,})"\)/.exec(drive.slice(drive.indexOf(`function ${fn}(`)))[1], "base64");
const impacts = pcm("getImpactPCM"), wipers = pcm("getWiperPCM");
for (const [name, first, frames] of [["impact-pole", 0, 52800], ["impact-tree", 52800, 32640], ["impact-fatal", 85440, 48000], ["impact-marker", 133440, 8640]])
  await save(`clips/${name}.wav`, wav(impacts.subarray(first * 4, (first + frames) * 4), 2, 16, 48000));
for (let i = 0; i < 3; i++)
  await save(`clips/wiper-${i + 1}.wav`, wav(wipers.subarray((i * wipers.length) / 3, ((i + 1) * wipers.length) / 3), 2, 32, 48000, true));
await save("clips/wave-loop.wav", wav(pcm("getWavePCM"), 1, 16, 8000));
await save("clips/race-entry.wav", wav(pcm("enterRace"), 2, 24, 48000));
for (const [fn, cache] of [["getWavePCM", "waveCache"], ["getWiperPCM", "wiperBank"], ["getImpactPCM", "impactPCM"]]) {
  take(fn);
  drive = once(drive, `\n    let ${cache};\n`, "\n");
}
const entry = between(drive, '            const data = atob("', "            entryBuffer = clip;");
drive = once(drive, entry, `            const samples = getEntryPCM();
            const clip = context.createBuffer(2, samples.length / 2, 48e3);
            for (let ch = 0; ch < 2; ch++) {
              const out = clip.getChannelData(ch);
              for (let i = 0; i < out.length; i++) out[i] = samples[2 * i + ch];
            }
`);
imports.push('import { getEntryPCM, getImpactPCM, getWavePCM, getWiperPCM } from "./audio/clips.js";');
await saveCode("src/audio/clips.js", `// Loads the .wav files in clips/ before the game starts.
const files = import.meta.glob("../../clips/*.wav", { query: "?url", import: "default", eager: true });
const loaded = new Map();

// Interleaved samples from -1 to 1. Reads 16-bit, 24-bit and 32-bit float files.
function decode(buffer) {
  const view = new DataView(buffer), bits = view.getUint16(34, true), bytes = bits / 8;
  const samples = new Float32Array(view.getUint32(40, true) / bytes);
  for (let i = 0, p = 44; i < samples.length; i++, p += bytes) {
    if (bits === 16) samples[i] = view.getInt16(p, true) / 32768;
    else if (bits === 24) samples[i] = (view.getUint16(p, true) | (view.getInt8(p + 2) << 16)) / 8388608;
    else samples[i] = view.getFloat32(p, true);
  }
  return samples;
}

export async function loadClips() {
  await Promise.all(Object.entries(files).map(async ([path, url]) => {
    const reply = await fetch(url);
    if (!reply.ok) throw new Error("Sound not found: " + path);
    loaded.set(path.split("/").pop().replace(".wav", ""), decode(await reply.arrayBuffer()));
  }));
}

const banks = new Map();
function bank(...names) {
  const key = names.join();
  if (!banks.has(key)) {
    const parts = names.map((name) => loaded.get(name));
    const all = new Float32Array(parts.reduce((n, part) => n + part.length, 0));
    let at = 0;
    for (const part of parts) all.set(part, at), (at += part.length);
    banks.set(key, all);
  }
  return banks.get(key);
}
export const getEntryPCM = () => bank("race-entry");
export const getWavePCM = () => bank("wave-loop");
export const getWiperPCM = () => bank("wiper-1", "wiper-2", "wiper-3");
// The game finds each hit by its position in this order.
export const getImpactPCM = () => bank("impact-pole", "impact-tree", "impact-fatal", "impact-marker");
`);

// Parts that need nothing from the rest of the game get their own file.
await lift("src/audio/engine.js", ["makeStraightSix"]);
await lift("src/audio/effects.js", ["createWaveLayer", "createImpactLayer", "createWiperLayer"]);
await lift("src/cabin/wheel.js", ["buildWheel"]);
await lift("src/cabin/cluster.js", ["buildCluster"]);
await lift("src/cabin/mirror-weather.js", ["addMirrorWeather"]);
await lift("src/cabin/radio.js", ["buildRadio"], {
  head: 'import chunks from "../data/radio-model.json";',
  edit(code) {
    const line = /\n\s*const chunks = (\{.*\});\n/.exec(code);
    radioModel = Function(`return ${line[1]}`)();
    return code.replace(line[0], () => "\n");
  },
});
await lift("src/scene/lantern-text.js", ["lanternMaskData", "lanternMask", "lanternHasScript", "drawLanternLinework", "drawLanternScript", "drawPersonalLantern"]);
await lift("src/export/mp4.js", ["makeMovieMux"]);
await save("src/data/radio-model.json", JSON.stringify(radioModel, null, 1));

drive = drive.replaceAll("const T = three_module_exports;", "const T = THREE;");
drive = once(drive, "\n  function mountDrive(", "\n  export function mountDrive(");
await saveCode("src/drive.js", `import * as THREE from "three";
import { Vector4 } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { countryFlags, countryNames } from "./data/countries.js";
import { onlineBoard } from "./leaderboard.js";
import { northLocale } from "./locale.js";
import { driverBook } from "./profile.js";
${imports.join("\n")}
${drive}`);

await saveCode("src/main.js", `import "./device.js";
import { northLocale } from "./locale.js";
import { loadClips } from "./audio/clips.js";

function failed(text) {
  const note = document.getElementById("load");
  if (note && !note.hidden) note.textContent = text;
}
window.addEventListener("error", () =>
  failed(northLocale.tr("Не удалось запустить 3D. Открой файл в Chrome с аппаратным ускорением WebGL 2.")));

try {
  await loadClips();
  await import("./stereo.js");
  const { mountDrive } = await import("./drive.js");
  mountDrive();
} catch (error) {
  console.error(error);
  failed(String(error?.message || error));
}
`);

for (const name of ["LICENSE", "THIRD_PARTY.md"]) {
  const local = process.argv[2] && (await readFile(resolve(dirname(process.argv[2]), name)).catch(() => null));
  await save(`study/original/${name}`, local || (await download(name)));
}
console.log(`${written} files written. Next: npm run dev`);
