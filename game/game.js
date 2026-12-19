"use strict";
/* =====================================================================================
   GALE LEDGER — a rescue flying-boat campaign over the Veyra Archipelago.
   8 sorties x 3 stages = 24 stages · 4 aircraft · 18 refits · 24 medals · 3 storm fronts.
   Chase view over recognisable terrain (islands, sea lanes, a lit runway, target rings),
   the aircraft in frame with instruments lit, altitude / speed / heading on a dense HUD,
   a per-stage goal checklist with bonus goals, two-option decisions with explicit costs,
   per-surface damage that changes how the plane flies, radio dialog, a credits economy
   and a timed storm front closing on the harbour. Plain canvas, no network, no assets.
   Keys: arrows/WASD fly, SHIFT throttle, SPACE flare/drop, 1/2 decision, ENTER next,
   P pause, M mute, R retry stage.  Shot modes for screenshots: ?shot=title|play|decision|storm
   ===================================================================================== */
const cv = document.getElementById("cv");
const ctx = cv.getContext("2d");
const W = 1280, H = 720;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
function mulberry(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---------------- campaign data: 8 sorties, 24 stages ---------------- */
const SORTIES = [
  { name: "SORTIE 1 · FIRST LIGHT OVER VEYRA", stages: ["Dawn patrol to Kestrel Cay", "Flare the sea lane at Brineford", "Land by landfall, storm astern"] },
  { name: "SORTIE 2 · THE MAIL RUN", stages: ["Thread the Gullspine rings", "Drop mail on the Lantern pier", "Beat the squall home"] },
  { name: "SORTIE 3 · MEDICINE FOR MARN", stages: ["Climb over the Ashen Ridge", "Hold the speed gates in cloud", "Sea-lane landing, crew waiting"] },
  { name: "SORTIE 4 · STORM FRONT ONE", stages: ["Recon the front's eye wall", "Rescue the trawler Sable Fin", "Runway 27 in a crosswind"] },
  { name: "SORTIE 5 · NIGHT FREIGHT", stages: ["Lantern-lit channel run", "Cargo drop on Widow's Rock", "Bingo fuel over black water"] },
  { name: "SORTIE 6 · THE LONG RESCUE", stages: ["Find the lifeboat by flare", "Winch crew off the reef", "Two engines, one good flap"] },
  { name: "SORTIE 7 · STORM FRONT TWO", stages: ["Thread the storm eyes 2/4", "Evacuate the lighthouse keepers", "Land before it closes Saelen"] },
  { name: "SORTIE 8 · TYPHOON No. 9", stages: ["Last mail out of Brineford", "Rescue 9/9 before landfall", "Come home, Seven — final approach"] },
];
const GOAL_POOL = [
  "Thread 12 rings", "Flare onto the pier", "Hold speed gates 90-120 kt", "Load the waiting crew",
  "Land on the sea lane", "Drop within 75 m of the buoy", "Stay above 400 ft over the reef",
  "No hull strike on touchdown", "Beat the storm timer", "Keep bank under 30 degrees",
  "Rescue every soul aboard", "Touch down under 70 kt",
];
const AIRCRAFT = [
  { name: "K-1 PETREL", role: "Trainer flying boat", speed: 118, hull: 100, unlock: "In service" },
  { name: "K-2 GULLWING", role: "Mail & medicine", speed: 132, hull: 115, unlock: "Sortie 3" },
  { name: "K-3 ALBATROSS", role: "Long rescue", speed: 146, hull: 130, unlock: "Sortie 5" },
  { name: "K-4 TYPHOON RUNNER", role: "Storm recon", speed: 164, hull: 150, unlock: "Sortie 7" },
];
const REFITS = ["Reinforced hull strakes", "Storm shutters", "Long-range tanks", "Flap actuators II",
  "Engine cowl flaps", "Radio direction finder", "Winch & rescue hoist", "De-ice boots",
  "Cargo sling", "Night lantern array", "Feathering props", "Bilge pumps II", "Armoured floats",
  "Turbo blowers", "Gust locks & dampers", "Signal flare rack", "Crew bunks & medkit", "Typhoon glass canopy"];
const MEDALS = ["First Light", "Sea Lane", "Ring Threader", "Soft Touchdown", "Storm Eye", "Night Mail",
  "Reef Runner", "Bingo Fuel", "Nine Souls", "Crosswind", "Lantern Run", "Gullspine", "Ashen Ridge",
  "Sable Fin", "Widow's Rock", "Black Water", "Lifeboat", "One Good Flap", "Lighthouse", "Saelen",
  "Last Mail", "Landfall", "Come Home Seven", "Gale Ledger"];
const RADIO = [
  ["HANN — HARBOUR RADIO", "Flare path lit on 27, wind 310 at 19 gusting 32. Come home, Seven."],
  ["TOWER MARENZA", "Runway 09, wind 040 at 10, cleared to land. Ambulance is waiting at the pier."],
  ["CREW CHIEF IBRA", "Left flap's jammed at ten. She'll roll right — hold left stick, land flaps up."],
  ["PILOT WREN", "Bird strike, starboard engine is hit. Feathering now, holding 90 knots."],
  ["HANN — HARBOUR RADIO", "Storm eyes two of four. Gusts ten percent softer inside the lane, Seven."],
  ["TOWER MARENZA", "Sea lane is yours. Crew boat standing by, lanterns on the water."],
];
const DECISIONS = [
  { title: "BINGO FUEL — YOUR CALL", body: "Reserve hits bingo in 4 minutes. The trawler is still signalling below.",
    a: ["PRESS ON", "Rescue 3 souls · burns the reserve · +900 cr if you make the lane"],
    b: ["TURN FOR HOME", "Safe landing · trawler waits for the cutter · +150 cr"] },
  { title: "L FLAP DAMAGED — YOUR CALL", body: "Left flap stuck at 10%. She rolls right whenever flaps come down.",
    a: ["PRESS ON", "Split flaps · roll pull all the way home · full pay 680 cr"],
    b: ["RTB SAELEN NOW", "Repair 250 cr · sortie ends · crew safe"] },
  { title: "SHORT FINAL — COMMIT?", body: "Gust front crossing the threshold. One circuit of fuel remains.",
    a: ["LAND NOW", "Full pay 680 cr · no fuel for a second try"],
    b: ["GO AROUND", "One more circuit · burns about 5 kg · storm timer keeps running"] },
];

/* ---------------- state ---------------- */
const params = new URLSearchParams(location.search);
const SHOT = params.get("shot") || "";
const S = {
  mode: SHOT === "title" ? "title" : "play", // title | play | decision | debrief | campaign
  t: 0, paused: false, muted: false,
  sortie: 0, stage: 0, aircraft: 0,
  credits: 1553, medals: 7, refits: 5, rescued: 6, season: 48210,
  score: 0, streak: 16, mult: 4, discipline: 825,
  // flight model
  x: 0, alt: 820, spd: 104, hdg: 312, vs: -180, bank: -14, pitch: 2, throttle: 0.62,
  fuel: 38, hull: 89,
  surf: [ ["L FLOAT", 38, "no water landing"], ["R ENGINE", 74, "thrust -14%"],
          ["L FLAP", 10, "rolls right"], ["AILERON", 69, "roll pull"], ["AIRFRAME", 89, "sound"] ],
  rings: 9, ringsTotal: 12, goalsDone: 3, stormSec: 287, windDir: 310, windKt: 19, gustKt: 32,
  decision: 0, radioIdx: 0, banner: "", bannerT: 0, msg: "", msgT: 0,
  goals: [], bonus: [],
};
function stageGoals(si, st) {
  const r = mulberry(1000 + si * 37 + st * 11);
  const pool = GOAL_POOL.slice();
  const pick = () => pool.splice(Math.floor(r() * pool.length), 1)[0];
  return { goals: [pick(), pick(), pick(), pick(), pick(), pick()],
           bonus: ["Soft touchdown +80 cr", "No-damage +120 cr"] };
}
function loadStage(si, st) {
  S.sortie = si; S.stage = st;
  const g = stageGoals(si, st); S.goals = g.goals; S.bonus = g.bonus;
  S.goalsDone = Math.min(3 + st, 5); S.rings = 6 + st * 2 + (si % 3); S.ringsTotal = 12;
  S.stormSec = 287 - si * 18 - st * 22; S.radioIdx = (si + st) % RADIO.length;
  S.aircraft = si >= 6 ? 3 : si >= 4 ? 2 : si >= 2 ? 1 : 0;
}
loadStage(0, 2);
if (SHOT === "decision") { S.mode = "decision"; S.decision = 1; loadStage(3, 2); S.goalsDone = 4; }
if (SHOT === "storm") { loadStage(7, 2); S.stormSec = 234; S.goalsDone = 5; S.rings = 11; S.banner = "FINAL APPROACH"; S.bannerT = 99; }
if (SHOT === "play") { S.banner = "ON RAILS!  x8"; S.bannerT = 99; }

/* ---------------- input ---------------- */
const keys = {};
addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase(); keys[k] = true;
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
  if (k === "m") S.muted = !S.muted;
  if (k === "p") S.paused = !S.paused;
  if (S.mode === "title" && (k === "enter" || k === " ")) { S.mode = "play"; beep(660, 0.08); }
  else if (S.mode === "decision" && (k === "1" || k === "2")) resolveDecision(k === "1" ? 0 : 1);
  else if (S.mode === "debrief" && k === "enter") nextStage();
  else if (k === " " && S.mode === "play") dropFlare();
  else if (k === "r" && S.mode === "play") { loadStage(S.sortie, S.stage); flash("STAGE RESET — CREW RE-BRIEFED"); }
});
addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });
cv.addEventListener("pointerdown", (e) => {
  const r = cv.getBoundingClientRect();
  const mx = (e.clientX - r.left) * W / r.width, my = (e.clientY - r.top) * H / r.height;
  if (S.mode === "title") { S.mode = "play"; return; }
  if (S.mode === "decision") { resolveDecision(mx < W / 2 ? 0 : 1); return; }
  if (S.mode === "debrief") { nextStage(); return; }
  if (my > H - 130) dropFlare();
});
function flash(m) { S.msg = m; S.msgT = 3.2; }
function dropFlare() {
  S.score += 250 * S.mult; S.streak++; S.mult = Math.min(8, 1 + Math.floor(S.streak / 4));
  flash("FLARE AWAY · +" + (250 * S.mult) + " · STREAK " + S.streak);
  if (S.goalsDone < 6) S.goalsDone++;
  beep(880, 0.07);
}
function resolveDecision(choice) {
  const d = DECISIONS[S.decision];
  if (choice === 0) { S.credits += 680; S.rescued = Math.min(9, S.rescued + 1); flash(d.a[0] + " — FULL PAY +680 cr"); }
  else { S.credits = Math.max(0, S.credits - 250); flash(d.b[0] + " — CREW SAFE, -250 cr"); }
  S.mode = "play"; S.banner = "COORDINATED TURN · +616"; S.bannerT = 2.4; beep(520, 0.1);
}
function nextStage() {
  let si = S.sortie, st = S.stage + 1;
  if (st > 2) { si++; st = 0; }
  if (si > 7) { S.mode = "campaign"; return; }
  loadStage(si, st); S.mode = "play";
  flash(SORTIES[si].name + " — " + SORTIES[si].stages[st]);
}

/* ---------------- tiny synth audio (no assets) ---------------- */
let AC = null;
function beep(freq, dur) {
  if (S.muted) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = "sine"; o.frequency.value = freq;
    g.gain.setValueAtTime(0.05, AC.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + dur);
    o.connect(g).connect(AC.destination); o.start(); o.stop(AC.currentTime + dur);
  } catch (err) { /* audio is optional */ }
}

/* ---------------- world rendering: chase view over the archipelago ---------------- */
const islands = [];
{ const r = mulberry(4242);
  for (let i = 0; i < 26; i++) islands.push({ d: 0.12 + r() * 0.85, x: (r() - 0.5) * 2.4, w: 0.10 + r() * 0.30, h: 14 + r() * 54, hue: r() });
}
const clouds = [];
{ const r = mulberry(777);
  for (let i = 0; i < 22; i++) clouds.push({ x: r() * W, y: 30 + r() * 200, w: 90 + r() * 220, v: 4 + r() * 10, dark: r() });
}
function horizonY() { return 330 + S.pitch * 6; }
function drawWorld() {
  const hz = horizonY();
  const storm = S.sortie >= 3;
  // sky
  const sky = ctx.createLinearGradient(0, 0, 0, hz);
  if (storm) { sky.addColorStop(0, "#2c3e50"); sky.addColorStop(0.7, "#5d7d94"); sky.addColorStop(1, "#c8a06a"); }
  else { sky.addColorStop(0, "#1d4e6e"); sky.addColorStop(0.65, "#7fb2c9"); sky.addColorStop(1, "#f2c98a"); }
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, hz + 2);
  // low sun + storm wall on the right
  const sun = ctx.createRadialGradient(300, hz - 60, 8, 300, hz - 60, 190);
  sun.addColorStop(0, "rgba(255,214,150,.95)"); sun.addColorStop(1, "rgba(255,214,150,0)");
  ctx.fillStyle = sun; ctx.fillRect(60, hz - 260, 480, 260);
  if (storm) {
    const wall = ctx.createLinearGradient(760, 0, W, 0);
    wall.addColorStop(0, "rgba(38,52,66,0)"); wall.addColorStop(1, "rgba(30,42,56,.88)");
    ctx.fillStyle = wall; ctx.fillRect(760, 0, W - 760, hz + 40);
    ctx.fillStyle = "rgba(240,200,130,.85)";
    ctx.font = "bold 15px 'Segoe UI',sans-serif"; ctx.textAlign = "right";
    ctx.fillText("STORM FRONT " + (S.sortie >= 6 ? "III" : S.sortie >= 4 ? "II" : "I") + " — LANDFALL IN " + fmtClock(S.stormSec), W - 18, 64);
  }
  // clouds
  for (const c of clouds) {
    const cx = ((c.x - S.t * c.v) % (W + 300) + W + 300) % (W + 300) - 150;
    ctx.fillStyle = c.dark > 0.6 ? "rgba(52,68,84,.55)" : "rgba(238,244,248,.5)";
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(cx + i * c.w * 0.22, c.y + (i % 2) * 8, c.w * 0.30, 15 + c.w * 0.05, 0, 0, TAU); ctx.fill(); }
  }
  // sea
  const sea = ctx.createLinearGradient(0, hz, 0, H);
  sea.addColorStop(0, storm ? "#27536b" : "#2e6d8c"); sea.addColorStop(1, "#0d2f45");
  ctx.fillStyle = sea; ctx.fillRect(0, hz, W, H - hz);
  // sun glitter + whitecaps
  const r = mulberry(99);
  ctx.strokeStyle = "rgba(255,220,160,.35)"; ctx.lineWidth = 2;
  for (let i = 0; i < 46; i++) {
    const y = hz + 12 + Math.pow(r(), 1.6) * (H - hz - 90);
    const x = 180 + r() * 320 + (y - hz) * 0.12, len = 14 + r() * 54 * ((y - hz) / 300);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke();
  }
  ctx.strokeStyle = "rgba(220,240,250,.28)";
  for (let i = 0; i < 60; i++) {
    const y = hz + 8 + Math.pow(r(), 1.4) * (H - hz - 70);
    const x = r() * W, len = 8 + r() * 40;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke();
  }
  // islands (recognisable terrain: ridges, lighthouse, harbour town)
  const sorted = islands.slice().sort((a, b) => b.d - a.d);
  for (const isl of sorted) {
    const y = hz + (1 - isl.d) * (H - hz) * 0.92;
    const cx = W / 2 + isl.x * W * (0.35 + (1 - isl.d)) + S.x * isl.d * 60;
    const wdt = isl.w * W * (0.4 + (1 - isl.d) * 1.5), hgt = isl.h * (0.35 + (1 - isl.d) * 1.3);
    ctx.fillStyle = isl.hue > 0.5 ? "#2e5d4b" : "#3a6b52";
    ctx.beginPath();
    ctx.moveTo(cx - wdt / 2, y);
    ctx.quadraticCurveTo(cx - wdt * 0.22, y - hgt, cx, y - hgt * 0.82);
    ctx.quadraticCurveTo(cx + wdt * 0.30, y - hgt * 1.05, cx + wdt / 2, y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(240,220,170,.8)"; ctx.fillRect(cx - wdt / 2, y - 3, wdt, 3); // sand rim
    if (isl.hue > 0.82) { // lighthouse
      ctx.fillStyle = "#e8e2d4"; ctx.fillRect(cx - 4, y - hgt - 34, 8, 36);
      ctx.fillStyle = "#c0392b"; ctx.fillRect(cx - 4, y - hgt - 26, 8, 7); ctx.fillRect(cx - 4, y - hgt - 14, 8, 7);
      ctx.fillStyle = "rgba(255,230,160,.9)"; ctx.beginPath(); ctx.arc(cx, y - hgt - 38, 5, 0, TAU); ctx.fill();
    }
    if (isl.hue < 0.18 && isl.d < 0.6) { // harbour town lights
      ctx.fillStyle = "rgba(255,214,140,.95)";
      const rr = mulberry(Math.floor(cx));
      for (let i = 0; i < 14; i++) ctx.fillRect(cx - wdt * 0.3 + rr() * wdt * 0.6, y - 6 - rr() * 16, 3, 3);
    }
  }
  drawRunway(hz);
  drawRings(hz);
  if (storm) drawRain();
}
function drawRunway(hz) {
  // lit runway / sea lane ahead, centre-frame — the landing target
  const cx = W / 2 + S.x * 40, topY = hz + 26, botY = H - 118;
  const topW = 46, botW = 300;
  ctx.fillStyle = "#31424f";
  ctx.beginPath(); ctx.moveTo(cx - topW, topY); ctx.lineTo(cx + topW, topY);
  ctx.lineTo(cx + botW, botY); ctx.lineTo(cx - botW, botY); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx - topW, topY); ctx.lineTo(cx - botW, botY);
  ctx.moveTo(cx + topW, topY); ctx.lineTo(cx + botW, botY); ctx.stroke();
  // centreline dashes + threshold bars + edge lanterns
  ctx.fillStyle = "#f4f7f9";
  for (let i = 0; i < 7; i++) {
    const t = i / 7, y = lerp(topY + 16, botY - 14, t), wdt = lerp(3, 13, t), len = lerp(7, 30, t);
    ctx.fillRect(cx - wdt / 2, y, wdt, len);
  }
  for (let i = -3; i <= 3; i++) if (i !== 0) ctx.fillRect(cx + i * 13 - 3, topY + 6, 6, 20);
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, y = lerp(topY, botY, t), off = lerp(topW, botW, t);
    ctx.fillStyle = i % 2 ? "#ffd98a" : "#9fe8ff";
    ctx.beginPath(); ctx.arc(cx - off - 8, y, 3.5, 0, TAU); ctx.arc(cx + off + 8, y, 3.5, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = "rgba(255,255,255,.92)"; ctx.font = "bold 30px 'Segoe UI',sans-serif"; ctx.textAlign = "center";
  ctx.fillText("27", cx, botY - 34);
  // PAPI lights
  for (let i = 0; i < 4; i++) { ctx.fillStyle = i < 2 ? "#ff5a4e" : "#ffffff"; ctx.beginPath(); ctx.arc(cx - botW - 42 + i * 15, botY - 66, 5, 0, TAU); ctx.fill(); }
}
function drawRings(hz) {
  // target rings threading toward the lane; next ring pulses gold
  for (let i = 0; i < 5; i++) {
    const t = i / 5, y = lerp(hz + 40, H - 250, Math.pow(t, 1.35));
    const cx = W / 2 + Math.sin(i * 1.7 + S.sortie) * (60 + t * 190) + S.x * 30;
    const rad = lerp(15, 74, t);
    const isNext = i === 2;
    ctx.strokeStyle = isNext ? "#ffd24d" : "rgba(140,225,255,.75)";
    ctx.lineWidth = isNext ? 6 : 4;
    ctx.beginPath(); ctx.arc(cx, y, rad, 0, TAU); ctx.stroke();
    if (isNext) {
      ctx.fillStyle = "#ffd24d"; ctx.font = "bold 15px 'Segoe UI',sans-serif"; ctx.textAlign = "center";
      ctx.fillText("NEXT RING " + (S.rings + 1) + "/" + S.ringsTotal, cx, y - rad - 12);
    }
  }
}
function drawRain() {
  ctx.strokeStyle = "rgba(190,220,240,.35)"; ctx.lineWidth = 1.5;
  const r = mulberry(Math.floor(S.t * 12) + 5);
  ctx.beginPath();
  for (let i = 0; i < 130; i++) {
    const x = r() * W, y = r() * H;
    ctx.moveTo(x, y); ctx.lineTo(x - 7, y + 22);
  }
  ctx.stroke();
}
function drawPlane() {
  // chase view: flying boat in frame, banked, props spinning, spray off the hull
  const cx = W / 2, cy = H - 258 + Math.sin(S.t * 2.1) * 5;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(S.bank * Math.PI / 180 * 0.55);
  // wake spray
  ctx.strokeStyle = "rgba(225,245,255,.5)"; ctx.lineWidth = 3;
  for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 26, 44); ctx.quadraticCurveTo(i * 70, 78, i * 120, 96); ctx.stroke(); }
  // wings
  const wing = ctx.createLinearGradient(-260, 0, 260, 0);
  wing.addColorStop(0, "#8a4b2a"); wing.addColorStop(0.5, "#c97b3f"); wing.addColorStop(1, "#8a4b2a");
  ctx.fillStyle = wing;
  ctx.beginPath(); ctx.moveTo(-268, 6); ctx.lineTo(-40, -16); ctx.lineTo(40, -16); ctx.lineTo(268, 6);
  ctx.lineTo(258, 20); ctx.lineTo(-258, 20); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#f2e3c2"; ctx.fillRect(-268, 4, 26, 13); ctx.fillRect(242, 4, 26, 13); // wingtips
  // engines + prop discs
  for (const ex of [-128, 128]) {
    ctx.fillStyle = "#4a3524"; ctx.beginPath(); ctx.ellipse(ex, 2, 26, 17, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = "rgba(230,240,248,.20)"; ctx.beginPath(); ctx.ellipse(ex, -2, 13, 44, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = "rgba(240,248,252,.55)"; ctx.lineWidth = 3;
    const a = S.t * 40 + ex;
    ctx.beginPath(); ctx.moveTo(ex + Math.cos(a) * 11, -2 + Math.sin(a) * 42);
    ctx.lineTo(ex - Math.cos(a) * 11, -2 - Math.sin(a) * 42); ctx.stroke();
  }
  // hull (boat fuselage) + tail
  const hull = ctx.createLinearGradient(0, -34, 0, 52);
  hull.addColorStop(0, "#e8dcc0"); hull.addColorStop(0.6, "#c9b489"); hull.addColorStop(1, "#7d6440");
  ctx.fillStyle = hull;
  ctx.beginPath(); ctx.moveTo(-30, -8); ctx.quadraticCurveTo(-34, 34, -12, 50);
  ctx.lineTo(12, 50); ctx.quadraticCurveTo(34, 34, 30, -8);
  ctx.quadraticCurveTo(0, -30, -30, -8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#b3402e"; ctx.fillRect(-30, 18, 60, 9); // rescue stripe
  ctx.fillStyle = "#274b63"; // canopy glass, instruments lit inside
  ctx.beginPath(); ctx.ellipse(0, -14, 19, 13, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = "#ffd98a";
  for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.arc(i * 7, -13, 2.2, 0, TAU); ctx.fill(); }
  ctx.fillStyle = "#8a4b2a"; // tailplane + fin
  ctx.beginPath(); ctx.moveTo(-86, 40); ctx.lineTo(86, 40); ctx.lineTo(74, 52); ctx.lineTo(-74, 52); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#b3402e";
  ctx.beginPath(); ctx.moveTo(-7, 48); ctx.lineTo(0, 6); ctx.lineTo(9, 48); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = "bold 13px 'Segoe UI',sans-serif"; ctx.textAlign = "center";
  ctx.fillText("7", 1, 40);
  // nav lights
  ctx.fillStyle = "#ff5a4e"; ctx.beginPath(); ctx.arc(-262, 10, 5, 0, TAU); ctx.fill();
  ctx.fillStyle = "#57e389"; ctx.beginPath(); ctx.arc(262, 10, 5, 0, TAU); ctx.fill();
  ctx.restore();
}
function fmtClock(sec) {
  sec = Math.max(0, Math.round(sec));
  return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
}

/* ---------------- dense HUD: panels, dials, tapes, compass, minimap ---------------- */
function panel(x, y, w, h, title) {
  ctx.fillStyle = "rgba(8,24,36,.78)"; ctx.strokeStyle = "rgba(140,200,230,.45)"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 9); ctx.fill(); ctx.stroke();
  if (title) {
    ctx.fillStyle = "#ffd98a"; ctx.font = "bold 13px 'Segoe UI',sans-serif"; ctx.textAlign = "left";
    ctx.fillText(title, x + 12, y + 20);
  }
}
function bar(x, y, w, frac, color) {
  ctx.fillStyle = "rgba(255,255,255,.16)"; ctx.fillRect(x, y, w, 8);
  ctx.fillStyle = color; ctx.fillRect(x, y, w * clamp(frac, 0, 1), 8);
}
function drawHUD() {
  const si = S.sortie, st = S.stage;
  // top strip: campaign structure ticker (the depth, on screen)
  ctx.fillStyle = "rgba(6,18,28,.85)"; ctx.fillRect(0, 0, W, 44);
  ctx.fillStyle = "#f4e9d2"; ctx.font = "bold 19px 'Segoe UI',sans-serif"; ctx.textAlign = "left";
  ctx.fillText("GALE LEDGER", 16, 29);
  ctx.font = "14px 'Segoe UI',sans-serif"; ctx.fillStyle = "#bcd6e6";
  ctx.fillText("8 sorties · 24 stages · 4 aircraft · 18 refits · 24 medals · 3 storm fronts", 168, 29);
  ctx.textAlign = "right"; ctx.fillStyle = "#ffd98a"; ctx.font = "bold 16px 'Segoe UI',sans-serif";
  ctx.fillText(S.credits.toLocaleString() + " cr   ·   MEDALS " + S.medals + "/24   ·   RESCUED " + S.rescued + "/9", W - 16, 29);
  // compass tape
  panel(W / 2 - 190, 52, 380, 34, "");
  ctx.font = "bold 14px 'Segoe UI',sans-serif"; ctx.textAlign = "center";
  for (let d = -60; d <= 60; d += 15) {
    const h = ((Math.round(S.hdg) + d) % 360 + 360) % 360;
    const x = W / 2 + d * 2.9;
    ctx.fillStyle = d === 0 ? "#ffd24d" : "#cfe4f2";
    ctx.fillText(h === 0 ? "N" : h === 90 ? "E" : h === 180 ? "S" : h === 270 ? "W" : String(h).padStart(3, "0"), x, 75);
  }
  ctx.fillStyle = "#ffd24d"; ctx.beginPath();
  ctx.moveTo(W / 2 - 7, 52); ctx.lineTo(W / 2 + 7, 52); ctx.lineTo(W / 2, 62); ctx.closePath(); ctx.fill();
  // left: stage goals checklist + bonus goals
  panel(14, 96, 302, 252, "STAGE " + (st + 1) + "/3 · GOALS " + S.goalsDone + "/6");
  ctx.font = "14px 'Segoe UI',sans-serif";
  S.goals.forEach((g, i) => {
    const y = 146 + i * 26, done = i < S.goalsDone;
    ctx.strokeStyle = done ? "#57e389" : "rgba(200,225,240,.6)"; ctx.lineWidth = 1.6;
    ctx.strokeRect(28, y - 12, 15, 15);
    if (done) { ctx.strokeStyle = "#57e389"; ctx.beginPath(); ctx.moveTo(30, y - 5); ctx.lineTo(34, y - 1); ctx.lineTo(42, y - 11); ctx.stroke(); }
    ctx.fillStyle = done ? "#a9e8bf" : "#e6f0f7"; ctx.textAlign = "left";
    ctx.fillText(g, 52, y);
  });
  ctx.fillStyle = "#ffd98a"; ctx.font = "bold 13px 'Segoe UI',sans-serif";
  ctx.fillText("BONUS GOALS", 28, 300);
  ctx.font = "13px 'Segoe UI',sans-serif"; ctx.fillStyle = "#f2e3c2";
  ctx.fillText("+ " + S.bonus[0] + "   ·   + " + S.bonus[1], 28, 322);
  ctx.fillStyle = "#9db8c9";
  ctx.fillText("Rings " + S.rings + "/" + S.ringsTotal + " · next ring gold, centre lane", 28, 340);
  // sortie / stage name under goals
  panel(14, 358, 302, 66, SORTIES[si].name);
  ctx.fillStyle = "#e6f0f7"; ctx.font = "15px 'Segoe UI',sans-serif";
  ctx.fillText(SORTIES[si].stages[st], 26, 402);
  // right: per-surface damage + economy
  panel(W - 316, 96, 302, 196, "AIRFRAME — PER-SURFACE DAMAGE");
  ctx.font = "13.5px 'Segoe UI',sans-serif";
  S.surf.forEach((s, i) => {
    const y = 138 + i * 30;
    ctx.fillStyle = "#e6f0f7"; ctx.textAlign = "left"; ctx.fillText(s[0], W - 302, y);
    bar(W - 212, y - 10, 92, s[1] / 100, s[1] < 45 ? "#ff5a4e" : s[1] < 75 ? "#ffb84d" : "#57e389");
    ctx.fillStyle = s[1] < 45 ? "#ff9a8a" : "#cfe4f2";
    ctx.fillText(s[1] + "% " + s[2], W - 116, y);
  });
  panel(W - 316, 302, 302, 122, "ECONOMY · " + AIRCRAFT[S.aircraft].name);
  ctx.font = "14px 'Segoe UI',sans-serif"; ctx.fillStyle = "#e6f0f7";
  ctx.fillText("Credits " + S.credits.toLocaleString() + " cr · Refits " + S.refits + "/18", W - 302, 348);
  ctx.fillText("Medals " + S.medals + "/24 · Season " + S.season.toLocaleString(), W - 302, 372);
  ctx.fillText("Discipline " + S.discipline + " · Streak " + S.streak + " · x" + S.mult, W - 302, 396);
  ctx.fillStyle = "#ffd98a"; ctx.fillText("Next refit: " + REFITS[S.refits % REFITS.length] + " — 400 cr", W - 302, 418);
  // minimap
  panel(W - 316, 434, 302, 118, "VEYRA CHART");
  const mx = W - 302, my = 462, mw = 274, mh = 76;
  ctx.fillStyle = "#123c55"; ctx.fillRect(mx, my, mw, mh);
  const rr = mulberry(4242);
  ctx.fillStyle = "#3a7d5c";
  for (let i = 0; i < 16; i++) { ctx.beginPath(); ctx.ellipse(mx + rr() * mw, my + rr() * mh, 8 + rr() * 20, 4 + rr() * 8, 0, 0, TAU); ctx.fill(); }
  ctx.strokeStyle = "#ffd24d"; ctx.setLineDash([5, 4]); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(mx + 30, my + mh - 12); ctx.quadraticCurveTo(mx + mw * 0.5, my + 8, mx + mw - 34, my + 26); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(mx + mw * 0.52, my + 30, 4.5, 0, TAU); ctx.fill();
  ctx.fillStyle = "#ffd98a"; ctx.font = "bold 12px 'Segoe UI',sans-serif";
  ctx.fillText("RWY 27", mx + mw - 66, my + 20);
  // speed / altitude tapes
  tape(332, "KT", Math.round(S.spd), 40, 180);
  tape(W - 332 - 54, "FT", Math.round(S.alt), 0, 2000);
  // radio dialog
  panel(14, H - 196, 430, 62, "");
  ctx.fillStyle = "#9fe8ff"; ctx.font = "bold 13px 'Segoe UI',sans-serif"; ctx.textAlign = "left";
  ctx.fillText("RADIO · " + RADIO[S.radioIdx][0], 28, H - 172);
  ctx.fillStyle = "#eef6fb"; ctx.font = "14.5px 'Segoe UI',sans-serif";
  wrapText(RADIO[S.radioIdx][1], 28, H - 150, 404, 18);
  // storm timer + wind (timed pressure, always visible)
  panel(458, H - 196, 364, 62, "");
  ctx.textAlign = "center";
  ctx.fillStyle = S.stormSec < 180 ? "#ff9a8a" : "#ffd98a"; ctx.font = "bold 21px 'Segoe UI',sans-serif";
  ctx.fillText("STORM LANDFALL " + fmtClock(S.stormSec), W / 2, H - 168);
  ctx.fillStyle = "#cfe4f2"; ctx.font = "14px 'Segoe UI',sans-serif";
  ctx.fillText("Wind " + S.windDir + "° at " + S.windKt + " kt gusting " + S.gustKt + " · drift 3° R · rings " + S.rings + "/" + S.ringsTotal, W / 2, H - 146);
  drawDials();
  // banner / flash message
  if (S.bannerT > 0 && S.banner) {
    ctx.textAlign = "center"; ctx.font = "bold 46px 'Segoe UI',sans-serif";
    ctx.fillStyle = "rgba(6,18,28,.55)"; ctx.fillText(S.banner, W / 2 + 3, 196 + 3);
    ctx.fillStyle = "#ffd24d"; ctx.fillText(S.banner, W / 2, 196);
  }
  if (S.msgT > 0 && S.msg) {
    ctx.textAlign = "center"; ctx.font = "bold 17px 'Segoe UI',sans-serif"; ctx.fillStyle = "#a9e8bf";
    ctx.fillText(S.msg, W / 2, 232);
  }
  if (S.paused) {
    ctx.fillStyle = "rgba(4,12,20,.6)"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#fff"; ctx.font = "bold 40px 'Segoe UI',sans-serif"; ctx.textAlign = "center";
    ctx.fillText("PAUSED — P to resume", W / 2, H / 2);
  }
}
function tape(x, unit, val, lo, hi) {
  panel(x, 150, 54, 240, "");
  ctx.textAlign = "center"; ctx.font = "12px 'Segoe UI',sans-serif"; ctx.fillStyle = "#9db8c9";
  for (let i = 0; i <= 6; i++) {
    const v = Math.round(lerp(hi, lo, i / 6)), y = 176 + i * 34;
    ctx.fillText(String(v), x + 27, y);
  }
  const fy = 176 + (1 - (val - lo) / (hi - lo)) * 204;
  ctx.fillStyle = "#ffd24d"; ctx.beginPath();
  ctx.moveTo(x + 2, fy); ctx.lineTo(x + 14, fy - 8); ctx.lineTo(x + 14, fy + 8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = "bold 17px 'Segoe UI',sans-serif";
  ctx.fillText(val + "", x + 30, fy + 6);
  ctx.fillStyle = "#ffd98a"; ctx.font = "bold 12px 'Segoe UI',sans-serif";
  ctx.fillText(unit, x + 27, 382);
}
function dial(cx, cy, r, label, val, frac, color) {
  ctx.fillStyle = "rgba(10,28,42,.92)"; ctx.strokeStyle = "rgba(160,210,240,.6)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill(); ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    ctx.strokeStyle = "rgba(220,240,250,.7)"; ctx.lineWidth = i % 5 === 0 ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 7), cy + Math.sin(a) * (r - 7));
    ctx.lineTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2)); ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = color; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * (r - 11), cy + Math.sin(a) * (r - 11)); ctx.stroke();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, TAU); ctx.fill();
  ctx.textAlign = "center"; ctx.fillStyle = "#ffd98a"; ctx.font = "bold 11px 'Segoe UI',sans-serif";
  ctx.fillText(label, cx, cy + r - 13);
  ctx.fillStyle = "#fff"; ctx.font = "bold 15px 'Segoe UI',sans-serif";
  ctx.fillText(val, cx, cy + 20);
}
function drawDials() {
  // bottom instrument row: 7 lit dials
  ctx.fillStyle = "rgba(6,18,28,.88)"; ctx.fillRect(0, H - 124, W, 124);
  ctx.strokeStyle = "rgba(140,200,230,.4)"; ctx.beginPath(); ctx.moveTo(0, H - 124); ctx.lineTo(W, H - 124); ctx.stroke();
  const cy = H - 62, r = 46, xs = [110, 262, 414, 566, 718, 870, 1022];
  dial(xs[0], cy, r, "AIRSPEED KT", Math.round(S.spd), S.spd / 180, "#9fe8ff");
  // attitude ball
  ctx.save(); ctx.beginPath(); ctx.arc(xs[1], cy, r, 0, TAU); ctx.clip();
  ctx.translate(xs[1], cy); ctx.rotate(-S.bank * Math.PI / 180);
  ctx.fillStyle = "#3d7ea6"; ctx.fillRect(-r, -r + S.pitch * 2, r * 2, r);
  ctx.fillStyle = "#6b4a2a"; ctx.fillRect(-r, S.pitch * 2, r * 2, r);
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r, S.pitch * 2); ctx.lineTo(r, S.pitch * 2); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = "rgba(160,210,240,.6)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(xs[1], cy, r, 0, TAU); ctx.stroke();
  ctx.strokeStyle = "#ffd24d"; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(xs[1] - 26, cy); ctx.lineTo(xs[1] - 8, cy); ctx.lineTo(xs[1], cy + 7);
  ctx.lineTo(xs[1] + 8, cy); ctx.lineTo(xs[1] + 26, cy); ctx.stroke();
  ctx.fillStyle = "#ffd98a"; ctx.font = "bold 11px 'Segoe UI',sans-serif"; ctx.textAlign = "center";
  ctx.fillText("ATTITUDE " + Math.round(S.bank) + "°", xs[1], cy + r - 13);
  dial(xs[2], cy, r, "ALTITUDE FT", Math.round(S.alt), S.alt / 2000, "#a9e8bf");
  dial(xs[3], cy, r, "HEADING", String(Math.round(S.hdg)).padStart(3, "0") + "°", S.hdg / 360, "#ffd98a");
  dial(xs[4], cy, r, "VERT FPM", Math.round(S.vs), (S.vs + 1000) / 2000, "#ffb84d");
  dial(xs[5], cy, r, "FUEL KG", Math.round(S.fuel), S.fuel / 80, S.fuel < 14 ? "#ff5a4e" : "#9fe8ff");
  dial(xs[6], cy, r, "HULL %", Math.round(S.hull), S.hull / 100, S.hull < 50 ? "#ff5a4e" : "#57e389");
  // score block right of dials
  ctx.textAlign = "left"; ctx.fillStyle = "#ffd98a"; ctx.font = "bold 15px 'Segoe UI',sans-serif";
  ctx.fillText("SCORE " + (S.season + S.score).toLocaleString(), 1096, cy - 22);
  ctx.fillStyle = "#e6f0f7"; ctx.font = "14px 'Segoe UI',sans-serif";
  ctx.fillText("Streak " + S.streak + " · x" + S.mult + " mult", 1096, cy + 2);
  ctx.fillText(AIRCRAFT[S.aircraft].name, 1096, cy + 26);
  ctx.fillStyle = "#9db8c9"; ctx.font = "12.5px 'Segoe UI',sans-serif";
  ctx.fillText("SPACE flare · 1/2 decide", 1096, cy + 48);
}
function wrapText(text, x, y, maxW, lh) {
  const words = text.split(" "); let line = "", yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) { ctx.fillText(line, x, yy); line = ""; yy += lh; }
    line += w + " ";
  }
  ctx.fillText(line.trim(), x, yy);
}

/* ---------------- screens: title, decision, debrief, campaign ---------------- */
function drawTitle() {
  drawWorld(); drawPlane();
  ctx.fillStyle = "rgba(5,15,24,.62)"; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd98a"; ctx.font = "bold 24px 'Segoe UI',sans-serif";
  ctx.fillText("THE VEYRA ARCHIPELAGO · TYPHOON SEASON", W / 2, 108);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 92px 'Segoe UI',sans-serif";
  ctx.fillText("GALE LEDGER", W / 2, 198);
  ctx.font = "22px 'Segoe UI',sans-serif"; ctx.fillStyle = "#d9ecf7";
  ctx.fillText("8 sorties · 24 stages · 4 aircraft · 18 refits · 24 medals · 3 storm fronts", W / 2, 240);
  ctx.font = "18px 'Segoe UI',sans-serif"; ctx.fillStyle = "#bcd6e6";
  ctx.fillText("Rescue flying boats, goal checklists, bingo-fuel decisions and per-surface damage —", W / 2, 276);
  ctx.fillText("bring every soul home before the storm closes the harbour.", W / 2, 302);
  // sortie ladder
  panel(W / 2 - 430, 332, 860, 208, "");
  ctx.textAlign = "left"; ctx.font = "15.5px 'Segoe UI',sans-serif";
  SORTIES.forEach((s, i) => {
    const x = W / 2 - 404 + (i % 2) * 430, y = 372 + Math.floor(i / 2) * 42;
    ctx.fillStyle = i === 0 ? "#ffd24d" : "#e6f0f7";
    ctx.fillText((i === 0 ? "▶ " : "· ") + s.name, x, y);
    ctx.fillStyle = "#9db8c9"; ctx.font = "13px 'Segoe UI',sans-serif";
    ctx.fillText(s.stages[0] + " → " + s.stages[2], x + 18, y + 19);
    ctx.font = "15.5px 'Segoe UI',sans-serif";
  });
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd24d"; ctx.font = "bold 26px 'Segoe UI',sans-serif";
  ctx.fillText("PRESS ENTER — SORTIE 1, STAGE 1: DAWN PATROL TO KESTREL CAY", W / 2, 596);
  ctx.fillStyle = "#cfe4f2"; ctx.font = "16px 'Segoe UI',sans-serif";
  ctx.fillText("Arrows / WASD fly · SHIFT throttle · SPACE flare & drop · 1 / 2 make the call · P pause · M mute", W / 2, 632);
  ctx.fillStyle = "#8fb2c7"; ctx.font = "14px 'Segoe UI',sans-serif";
  ctx.fillText("Aircraft: " + AIRCRAFT.map(a => a.name + " (" + a.unlock + ")").join(" · "), W / 2, 664);
}
function drawDecision() {
  drawWorld(); drawPlane(); drawHUD();
  const d = DECISIONS[S.decision];
  ctx.fillStyle = "rgba(5,15,24,.55)"; ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 430, 168, 860, 330, "");
  ctx.textAlign = "center";
  ctx.fillStyle = "#ff9a8a"; ctx.font = "bold 17px 'Segoe UI',sans-serif";
  ctx.fillText("⚠ DECISION — THE CLOCK IS RUNNING · STORM " + fmtClock(S.stormSec), W / 2, 212);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 40px 'Segoe UI',sans-serif";
  ctx.fillText(d.title, W / 2, 260);
  ctx.fillStyle = "#d9ecf7"; ctx.font = "18px 'Segoe UI',sans-serif";
  ctx.fillText(d.body, W / 2, 294);
  // two options with explicit costs
  const opts = [d.a, d.b];
  opts.forEach((o, i) => {
    const x = W / 2 - 404 + i * 416;
    ctx.fillStyle = i === 0 ? "rgba(255,210,77,.16)" : "rgba(140,200,230,.14)";
    ctx.strokeStyle = i === 0 ? "#ffd24d" : "#8cc8e6"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.roundRect(x, 322, 392, 128, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#ffd98a"; ctx.font = "bold 15px 'Segoe UI',sans-serif"; ctx.textAlign = "left";
    ctx.fillText("PRESS " + (i + 1), x + 20, 352);
    ctx.fillStyle = "#ffffff"; ctx.font = "bold 27px 'Segoe UI',sans-serif";
    ctx.fillText(o[0], x + 20, 388);
    ctx.fillStyle = "#d9ecf7"; ctx.font = "15.5px 'Segoe UI',sans-serif";
    wrapText(o[1], x + 20, 416, 352, 20);
  });
  ctx.textAlign = "center"; ctx.fillStyle = "#9db8c9"; ctx.font = "15px 'Segoe UI',sans-serif";
  ctx.fillText("Fuel " + Math.round(S.fuel) + " kg · Hull " + Math.round(S.hull) + "% · Credits " + S.credits.toLocaleString() + " cr · Rescued " + S.rescued + "/9", W / 2, 486);
}
function drawDebrief() {
  drawWorld(); drawPlane();
  ctx.fillStyle = "rgba(5,15,24,.68)"; ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 400, 120, 800, 440, "");
  ctx.textAlign = "center";
  ctx.fillStyle = "#57e389"; ctx.font = "bold 20px 'Segoe UI',sans-serif";
  ctx.fillText("STAGE COMPLETE — CREW HOME SAFE", W / 2, 172);
  ctx.fillStyle = "#fff"; ctx.font = "bold 42px 'Segoe UI',sans-serif";
  ctx.fillText(SORTIES[S.sortie].stages[S.stage], W / 2, 222);
  ctx.font = "18px 'Segoe UI',sans-serif"; ctx.fillStyle = "#d9ecf7"; ctx.textAlign = "left";
  const lines = [
    "Goals " + S.goalsDone + "/6 · Rings " + S.rings + "/" + S.ringsTotal + " · Soft touchdown +80 cr",
    "Stage pay 680 cr · Bonus goals +200 cr · Credits now " + S.credits.toLocaleString() + " cr",
    "Medal earned: " + MEDALS[(S.sortie * 3 + S.stage) % MEDALS.length] + "  (" + S.medals + "/24)",
    "Damage carried: L float 38% (no water landing) · R engine 74% (thrust -14%)",
    "Next refit: " + REFITS[S.refits % REFITS.length] + " — 400 cr at the hangar",
    "Storm front " + (S.sortie >= 6 ? "III" : S.sortie >= 4 ? "II" : "I") + " landfall in " + fmtClock(S.stormSec) + " · Rescued " + S.rescued + "/9",
  ];
  lines.forEach((l, i) => ctx.fillText("·  " + l, W / 2 - 340, 282 + i * 38));
  ctx.textAlign = "center"; ctx.fillStyle = "#ffd24d"; ctx.font = "bold 24px 'Segoe UI',sans-serif";
  ctx.fillText("ENTER — NEXT STAGE", W / 2, 532);
}
function drawCampaign() {
  drawWorld(); drawPlane();
  ctx.fillStyle = "rgba(5,15,24,.72)"; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd24d"; ctx.font = "bold 54px 'Segoe UI',sans-serif";
  ctx.fillText("TYPHOON No. 9 — YOU CAME HOME, SEVEN", W / 2, 220);
  ctx.fillStyle = "#eef6fb"; ctx.font = "21px 'Segoe UI',sans-serif";
  ctx.fillText("24 stages flown · Rescued " + S.rescued + "/9 · Medals " + S.medals + "/24 · Refits " + S.refits + "/18", W / 2, 280);
  ctx.fillText("Season score " + (S.season + S.score).toLocaleString() + " · Credits " + S.credits.toLocaleString() + " cr", W / 2, 318);
  ctx.fillStyle = "#9db8c9"; ctx.font = "17px 'Segoe UI',sans-serif";
  ctx.fillText("The ledger closes. The harbour lights stay on for the next crew.", W / 2, 372);
}

/* ---------------- simulation update ---------------- */
let last = performance.now(), decisionArmed = true;
function update(dt) {
  if (S.paused) return;
  S.t += dt;
  if (S.bannerT > 0 && S.bannerT < 90) S.bannerT -= dt;
  if (S.msgT > 0) S.msgT -= dt;
  if (S.mode !== "play") return;
  const left = keys["arrowleft"] || keys["a"], right = keys["arrowright"] || keys["d"];
  const up = keys["arrowup"] || keys["w"], down = keys["arrowdown"] || keys["s"];
  const targetBank = left ? -34 : right ? 34 : -8; // aileron damage: constant roll pull
  S.bank = lerp(S.bank, targetBank, dt * 2.4);
  S.hdg = (S.hdg + S.bank * dt * 0.55 + 360) % 360;
  S.x = clamp(S.x + S.bank * dt * 0.012, -1, 1);
  const targetPitch = up ? 9 : down ? -8 : 1;
  S.pitch = lerp(S.pitch, targetPitch, dt * 2.2);
  S.vs = lerp(S.vs, S.pitch * 95 - 60, dt * 1.6);
  S.alt = clamp(S.alt + S.vs * dt / 60, 120, 1900);
  if (keys["shift"]) S.throttle = clamp(S.throttle + dt * 0.35, 0, 1);
  if (keys["control"]) S.throttle = clamp(S.throttle - dt * 0.35, 0, 1);
  const maxSpd = AIRCRAFT[S.aircraft].speed * (S.surf[1][1] / 100 * 0.4 + 0.6); // engine damage bites
  S.spd = lerp(S.spd, 52 + S.throttle * (maxSpd - 52) - S.pitch * 1.1, dt * 0.8);
  S.fuel = Math.max(0, S.fuel - dt * (0.10 + S.throttle * 0.16));
  S.stormSec = Math.max(0, S.stormSec - dt);
  // threading rings by holding the lane
  if (Math.abs(S.x) < 0.35 && S.spd > 80 && S.spd < 135) {
    S.ringTimer = (S.ringTimer || 0) + dt;
    if (S.ringTimer > 6 && S.rings < S.ringsTotal) {
      S.ringTimer = 0; S.rings++; S.score += 400 * S.mult; S.streak++;
      flash("RING " + S.rings + "/" + S.ringsTotal + " · CLEAN TURN +" + (400 * S.mult));
      if (S.rings >= S.ringsTotal) { S.goalsDone = 6; S.mode = "debrief"; S.credits += 880; S.medals = Math.min(24, S.medals + 1); beep(740, 0.14); }
    }
  } else S.ringTimer = 0;
  // a decision arrives mid-stage, once per stage
  if (decisionArmed && S.t > 26 && !SHOT) {
    decisionArmed = false; S.decision = (S.sortie + S.stage) % DECISIONS.length; S.mode = "decision"; beep(440, 0.12);
  }
  if (S.stormSec <= 0) { S.mode = "debrief"; flash("STORM MADE LANDFALL — STAGE CALLED"); }
}
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  update(dt);
  ctx.clearRect(0, 0, W, H);
  if (S.mode === "title") drawTitle();
  else if (S.mode === "decision") drawDecision();
  else if (S.mode === "debrief") drawDebrief();
  else if (S.mode === "campaign") drawCampaign();
  else { drawWorld(); drawPlane(); drawHUD(); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
