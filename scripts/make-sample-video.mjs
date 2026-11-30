// Generates tests/fixtures/sample.webm: a short animated clip recorded from a canvas by headless
// Chromium (MediaRecorder). Used by the demo seed and the end-to-end tests so video lessons have a
// real, playable file without any video tooling installed.  Usage: node scripts/make-sample-video.mjs
import { chromium } from "@playwright/test";
import fs from "node:fs";

const SECONDS = 12;
const browser = await chromium.launch();
const page = await browser.newPage();
const base64 = await page.evaluate(async (seconds) => {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext("2d");
  const stream = canvas.captureStream(24);
  const rec = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp8", videoBitsPerSecond: 300_000 });
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((r) => (rec.onstop = r));
  rec.start(500);
  const start = performance.now();
  await new Promise((resolve) => {
    const draw = () => {
      const t = (performance.now() - start) / 1000;
      ctx.fillStyle = `hsl(${(t * 20 + 200) % 360} 40% 18%)`;
      ctx.fillRect(0, 0, 640, 360);
      ctx.fillStyle = "#f5e6c8";
      ctx.font = "bold 34px sans-serif";
      ctx.fillText("SkillHub sample lesson", 40, 120);
      ctx.font = "22px sans-serif";
      ctx.fillText(`Second ${Math.floor(t)} of ${seconds}`, 40, 170);
      ctx.fillStyle = "#e0a458";
      ctx.fillRect(40, 220, Math.min(560, (t / seconds) * 560), 12);
      if (t >= seconds) resolve();
      else requestAnimationFrame(draw);
    };
    draw();
  });
  rec.stop();
  await done;
  const blob = new Blob(chunks, { type: "video/webm" });
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}, SECONDS);
await browser.close();
fs.writeFileSync("tests/fixtures/sample.webm", Buffer.from(base64, "base64"));
console.log("wrote tests/fixtures/sample.webm", fs.statSync("tests/fixtures/sample.webm").size, "bytes");
