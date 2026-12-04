/* ==========================================================
   Animated landing-page wallpaper.
   - a clock that shows the visitor's real time
   - copper gears that mesh and turn together
   - task cards that float up and tick themselves off

   Every frame is drawn from a single time value. If this script doesn't run, the photo
   set on #body in style.css shows instead.
   ========================================================== */
(function () {
  "use strict";

  const canvas = document.querySelector("#wallpaper");
  const ctx = canvas && canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  const TAU = Math.PI * 2;
  const FRAME_MS = 1000 / 30;     // 30fps is plenty for slow motion
  const HERO_WIDTH = 560;         // matches .hero in style.css
  const CARD_SECONDS = 38;        // time for a card to cross the screen
  const CARDS_PER_LANE = 3;
  const TASKS = [
    "Plan the week", "Reply to emails", "Morning workout", "Read 20 pages",
    "Finish the report", "Drink water", "Study session", "Call the team",
    "Tidy the desk", "Review my goals", "Buy groceries", "Take a break"
  ];

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const font = getComputedStyle(document.body).fontFamily;

  let width = 0;
  let height = 0;
  let background, shade, clock, gears, lanes, cardWidth, lanesBehindHero;

  const clamp01 = (n) => Math.max(0, Math.min(1, n));
  const easeOut = (n) => 1 - Math.pow(1 - clamp01(n), 3);

  /* ---------- Layout: only recalculated when the size changes ---------- */

  // Gear outline centred on 0,0 with the first tooth pointing right.
  function gearPath(teeth, radius, toothHeight, holeRadius) {
    const path = new Path2D();
    const step = TAU / teeth;
    const outer = radius + toothHeight / 2;
    const inner = radius - toothHeight / 2;
    for (let i = 0; i < teeth; i++) {
      const a = i * step;
      path.lineTo(Math.cos(a - step * 0.27) * inner, Math.sin(a - step * 0.27) * inner);
      path.lineTo(Math.cos(a - step * 0.15) * outer, Math.sin(a - step * 0.15) * outer);
      path.lineTo(Math.cos(a + step * 0.15) * outer, Math.sin(a + step * 0.15) * outer);
      path.lineTo(Math.cos(a + step * 0.27) * inner, Math.sin(a + step * 0.27) * inner);
    }
    path.closePath();
    path.moveTo(holeRadius, 0);
    path.arc(0, 0, holeRadius, 0, TAU);
    return path;
  }

  function makeGear(teeth, size, x, y) {
    const radius = (teeth * size) / 2;
    return { teeth, radius, x, y, path: gearPath(teeth, radius, size * 1.7, radius * 0.62) };
  }

  // Place a gear so it touches `parent` in the given direction.
  function attachGear(parent, teeth, size, direction) {
    const distance = parent.radius + (teeth * size) / 2;
    const gear = makeGear(
      teeth, size,
      parent.x + Math.cos(direction) * distance,
      parent.y + Math.sin(direction) * distance
    );
    gear.parent = parent;
    gear.direction = direction;
    return gear;
  }

  function layout() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const small = Math.min(width, height);
    const side = (width - HERO_WIDTH) / 2; // free space beside the hero

    background = ctx.createLinearGradient(0, 0, width * 0.35, height);
    background.addColorStop(0, "#0d1828");
    background.addColorStop(0.6, "#1b3048");
    background.addColorStop(1, "#4a3a38");

    // Darker in the middle so the hero text stays readable.
    shade = ctx.createRadialGradient(
      width / 2, height / 2, 0,
      width / 2, height / 2, Math.max(340, small * 0.6)
    );
    shade.addColorStop(0, "rgba(8, 14, 24, 0.72)");
    shade.addColorStop(0.55, "rgba(8, 14, 24, 0.5)");
    shade.addColorStop(1, "rgba(8, 14, 24, 0)");

    const clockRadius = Math.max(110, small * 0.3);
    clock = {
      x: width * 0.84,
      y: Math.max(clockRadius * 0.75, height * 0.28),
      radius: clockRadius,
      ring: gearPath(36, clockRadius * 1.14, clockRadius * 0.1, clockRadius * 1.02)
    };

    const size = Math.max(7, small * 0.0125);
    const main = makeGear(24, size, width * 0.1, height * 0.82);
    const second = attachGear(main, 14, size, -0.5);
    const third = attachGear(second, 18, size, 0.55);
    const fourth = attachGear(main, 11, size, -1.75);
    gears = [main, second, third, fourth];

    lanesBehindHero = side < 220;
    if (side >= 470) {
      lanes = [side * 0.26, side * 0.76, width - side * 0.76, width - side * 0.26];
      cardWidth = 200;
    } else if (side >= 220) {
      lanes = [side / 2, width - side / 2];
      cardWidth = Math.min(200, side - 24);
    } else {
      lanes = [width * 0.27, width * 0.73];
      cardWidth = Math.min(190, width * 0.42);
    }
  }

  /* ---------- Drawing ---------- */

  function drawGears(t) {
    gears.forEach(function (gear) {
      const p = gear.parent;
      // A child's angle follows its parent's so the teeth always interlock.
      gear.angle = p
        ? gear.direction + Math.PI - Math.PI / gear.teeth +
          ((gear.direction - p.angle) * p.teeth) / gear.teeth
        : t * 0.12;

      ctx.save();
      ctx.translate(gear.x, gear.y);
      ctx.rotate(gear.angle);
      ctx.fillStyle = "#a9683f";
      ctx.strokeStyle = "#dc9c69";
      ctx.lineWidth = 1.2;
      ctx.fill(gear.path, "evenodd");
      ctx.stroke(gear.path);

      ctx.strokeStyle = "#a9683f";
      ctx.lineWidth = gear.radius * 0.13;
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * gear.radius * 0.66, Math.sin(a) * gear.radius * 0.66);
      }
      ctx.stroke();
      ctx.fillStyle = "#dc9c69";
      ctx.beginPath();
      ctx.arc(0, 0, gear.radius * 0.2, 0, TAU);
      ctx.fill();
      ctx.restore();
    });
  }

  function drawHand(turn, length, lineWidth, color) {
    const a = turn * TAU - Math.PI / 2;
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(-Math.cos(a) * length * 0.16, -Math.sin(a) * length * 0.16);
    ctx.lineTo(Math.cos(a) * length, Math.sin(a) * length);
    ctx.stroke();
  }

  function drawClock(t) {
    const r = clock.radius;
    const now = new Date();
    const seconds = now.getSeconds() + now.getMilliseconds() / 1000;
    const minutes = now.getMinutes() + seconds / 60;
    const hours = (now.getHours() % 12) + minutes / 60;

    ctx.save();
    ctx.translate(clock.x, clock.y);

    ctx.save();
    ctx.rotate(-t * 0.03);
    ctx.fillStyle = "#3d5975";
    ctx.fill(clock.ring, "evenodd");
    ctx.restore();

    ctx.fillStyle = "rgba(13, 24, 40, 0.65)";
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();

    // Amber arc: how much of the current hour has been used.
    ctx.lineCap = "round";
    ctx.lineWidth = r * 0.035;
    ctx.strokeStyle = "#ff9f5a";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.93, -Math.PI / 2, -Math.PI / 2 + (minutes / 60) * TAU);
    ctx.stroke();

    ctx.strokeStyle = "#a9c0d6";
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const start = i % 3 === 0 ? 0.72 : 0.79;
      ctx.lineWidth = i % 3 === 0 ? r * 0.028 : r * 0.014;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * start, Math.sin(a) * r * start);
      ctx.lineTo(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85);
      ctx.stroke();
    }

    drawHand(hours / 12, r * 0.46, r * 0.05, "#dfe9f2");
    drawHand(minutes / 60, r * 0.68, r * 0.032, "#dfe9f2");
    drawHand(seconds / 60, r * 0.76, r * 0.013, "#ff9f5a");
    ctx.fillStyle = "#ff9f5a";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.05, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawCard(x, y, label, sinceChecked) {
    const w = cardWidth;
    const h = 48;
    const alpha = ctx.globalAlpha;
    const box = 20;
    const done = easeOut(sinceChecked / 0.5);

    ctx.save();
    ctx.translate(x - w / 2, y - h / 2);

    ctx.fillStyle = "rgba(34, 56, 80, 0.94)";
    ctx.strokeStyle = "rgba(169, 192, 214, 0.4)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 12);
    ctx.fill();
    ctx.stroke();

    const bx = 14;
    const by = (h - box) / 2;
    ctx.beginPath();
    ctx.roundRect(bx, by, box, box, 6);
    ctx.strokeStyle = "#a9c0d6";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (done > 0) {
      ctx.globalAlpha = alpha * done;
      ctx.fillStyle = "#2f9c83";
      ctx.fill();
      ctx.globalAlpha = alpha;

      // Tick, drawn as one stroke that grows
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2.4;
      ctx.lineCap = ctx.lineJoin = "round";
      ctx.setLineDash([16 * done, 40]);
      ctx.beginPath();
      ctx.moveTo(bx + 5, by + 10.5);
      ctx.lineTo(bx + 8.8, by + 14.2);
      ctx.lineTo(bx + 15.2, by + 6.4);
      ctx.stroke();
      ctx.setLineDash([]);

      // Ring that spreads out from the checkbox
      const ring = clamp01(sinceChecked / 0.9);
      if (ring < 1) {
        ctx.globalAlpha = alpha * (1 - ring);
        ctx.strokeStyle = "#8ef0c0";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx + box / 2, by + box / 2, 10 + easeOut(ring) * 18, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = alpha;
      }
    }

    const tx = bx + box + 11;
    ctx.font = "600 " + (w < 170 ? 12 : 14) + "px " + font;
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#e6eef5";
    ctx.globalAlpha = alpha * (1 - done * 0.4);
    ctx.fillText(label, tx, h / 2 + 1, w - tx - 10);

    const strike = easeOut((sinceChecked - 0.25) / 0.5);
    if (strike > 0) {
      const textWidth = Math.min(ctx.measureText(label).width, w - tx - 10);
      ctx.strokeStyle = "#e6eef5";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(tx, h / 2 + 1);
      ctx.lineTo(tx + textWidth * strike, h / 2 + 1);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCards(t) {
    lanes.forEach(function (laneX, lane) {
      for (let i = 0; i < CARDS_PER_LANE; i++) {
        // Each trip up the screen is one "lap"; the next lap gets a new task.
        const laps = t / CARD_SECONDS + i / CARDS_PER_LANE + lane * 0.137;
        const lap = Math.floor(laps);
        const progress = laps - lap;
        const checkAt = 0.35 + ((lane * 5 + i * 3 + lap) % 4) * 0.09;
        const label = TASKS[(lane * CARDS_PER_LANE + i + lap * 5) % TASKS.length];
        const x = laneX + Math.sin(t * 0.4 + lane * 2 + i) * 5;
        const y = height + 40 - progress * (height + 80);
        // On narrow screens cards pass behind the hero, so fade them there.
        const fromMiddle = Math.abs(y - height / 2);
        ctx.globalAlpha = lanesBehindHero ? clamp01((fromMiddle - 150) / 60) : 1;
        if (ctx.globalAlpha > 0) {
          drawCard(x, y, label, (progress - checkAt) * CARD_SECONDS);
        }
      }
    });
    ctx.globalAlpha = 1;
  }

  function draw(t) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
    drawClock(t);
    drawGears(t);
    drawCards(t);
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, width, height);
  }

  /* ---------- Running ---------- */

  // Follows the system's "reduce motion" setting until the visitor
  // uses the button; after that their own choice is remembered.
  const button = document.querySelector("#motion-btn");
  const STORAGE_KEY = "wallpaper-motion";
  let time = 20;   // seconds of animation played; starts with some tasks done
  let last = 0;
  let frame = 0;
  let playing = false;

  function savedChoice() {
    try { return localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    const elapsed = now - last;
    if (elapsed < FRAME_MS - 4) return;
    last = now;
    time += Math.min(elapsed, 100) / 1000; // no jump after a hidden tab
    draw(time);
  }

  function setPlaying(on) {
    playing = on;
    button.textContent = on ? "Pause animation" : "Play animation";
    cancelAnimationFrame(frame);
    if (on) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  function applyPreference() {
    const choice = savedChoice();
    setPlaying(choice ? choice === "on" : !reducedMotion.matches);
  }

  button.addEventListener("click", function () {
    setPlaying(!playing);
    try { localStorage.setItem(STORAGE_KEY, playing ? "on" : "off"); } catch (e) {}
  });
  reducedMotion.addEventListener("change", applyPreference);

  new ResizeObserver(function () {
    layout();
    draw(time);
  }).observe(canvas);

  layout();
  draw(time);
  button.hidden = false;
  applyPreference();
})();
