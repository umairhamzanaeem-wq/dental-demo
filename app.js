const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- Mobile menu ---------- */
const menuBtn = document.getElementById("menuBtn");
const mobileNav = document.getElementById("mobileNav");

function setMenu(open) {
  mobileNav.classList.toggle("open", open);
  document.body.classList.toggle("locked", open);
  menuBtn.setAttribute("aria-expanded", String(open));
  menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
}
menuBtn?.addEventListener("click", () => setMenu(!mobileNav.classList.contains("open")));
mobileNav?.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => setMenu(false)));
window.matchMedia("(min-width: 1021px)").addEventListener("change", (e) => e.matches && setMenu(false));

/* ---------- Hero scan: teeth, jaw joints and airway as one wireframe ---------- */
(function scan() {
  const canvas = document.getElementById("scan");
  const panel = document.getElementById("scanPanel");
  if (!canvas || !panel) return;
  const ctx = canvas.getContext("2d");
  const caption = document.getElementById("scanCaption");
  const tabs = [...panel.querySelectorAll("[data-layer]")];

  const LAYERS = {
    smile: {
      readout: "Implant sites mapped",
      caption: "Implants are placed on the scan first, so surgery follows a plan you have already seen.",
    },
    jaw: {
      readout: "Both joints imaged",
      caption: "Both jaw joints show in the same scan, so a click or a locked jaw gets traced to its source.",
    },
    breath: {
      readout: "Airway measured",
      caption: "The scan measures your airway, which is where snoring and poor sleep often start.",
    },
  };
  const ORDER = ["smile", "jaw", "breath"];

  // Model space: x right, y up, z toward the viewer. The arch is half an ellipse.
  const W = 0.6, D = 0.85, ZS = -0.35;
  const arc = (th) => ({ x: W * Math.sin(th), z: D * Math.cos(th) + ZS, tx: W * Math.cos(th), tz: -D * Math.sin(th) });

  const N = 400;
  const lengths = [0];
  for (let i = 1, prev = arc(0); i <= N; i++) {
    const p = arc(((i / N) * Math.PI) / 2);
    lengths[i] = lengths[i - 1] + Math.hypot(p.x - prev.x, p.z - prev.z);
    prev = p;
  }
  const halfArc = lengths[N];
  const thetaAt = (s) => {
    let i = 0;
    while (i < N && lengths[i] < s) i++;
    return ((i / N) * Math.PI) / 2;
  };

  const shapes = { smile: [], jaw: [], breath: [] };
  const add = (layer, pts, closed = false, extra = {}) => shapes[layer].push({ pts, closed, ...extra });

  // Teeth: 7 per quadrant, each a small two-ring crown.
  const widths = [0.085, 0.07, 0.075, 0.07, 0.07, 0.1, 0.1];
  const total = widths.reduce((a, b) => a + b, 0);
  for (const side of [-1, 1]) {
    let s = 0;
    widths.forEach((w, i) => {
      const len = (w / total) * halfArc * 0.985;
      const p = arc(side * thetaAt(s + len / 2));
      s += len;
      const tl = Math.hypot(p.tx, p.tz);
      const tx = p.tx / tl, tz = p.tz / tl;
      const a = len * 0.43;
      const b = i < 3 ? 0.034 : 0.058;
      const h = i < 3 ? 0.25 : 0.19;
      for (const jaw of [1, -1]) {
        const y0 = jaw * 0.035 - (jaw < 0 ? 0.03 : 0);
        const y1 = y0 + jaw * h;
        const ring = (y, k) => {
          const pts = [];
          for (let j = 0; j < 10; j++) {
            const phi = (j / 10) * Math.PI * 2;
            const u = Math.cos(phi) * a * k, v = Math.sin(phi) * b * k;
            pts.push([p.x + tx * u + tz * v, y, p.z + tz * u - tx * v]);
          }
          return pts;
        };
        const tip = ring(y0, 0.82), base = ring(y1, 1);
        add("smile", tip, true);
        add("smile", base, true);
        for (const j of [0, 3, 5, 8]) add("smile", [tip[j], base[j]]);
      }
    });
  }

  // Jaw: lower border, the two rami, and a wire sphere at each joint.
  const border = [];
  for (let i = 0; i <= 32; i++) {
    const th = -Math.PI / 2 + (i / 32) * Math.PI;
    border.push([W * 1.1 * Math.sin(th), -0.53 - 0.03 * Math.cos(th), D * 1.08 * Math.cos(th) + ZS]);
  }
  add("jaw", border, false, { dots: true });
  const joints = [];
  for (const side of [-1, 1]) {
    const angle = [side * W * 1.1, -0.5, ZS - 0.3];
    const joint = [side * W * 1.13, 0.46, ZS - 0.4];
    joints.push(joint);
    const ramus = [];
    const from = [side * W * 1.1, -0.53, ZS];
    for (let i = 0; i <= 5; i++) ramus.push(from.map((v, k) => v + ((angle[k] - v) * i) / 5));
    for (let i = 1; i <= 12; i++) ramus.push(angle.map((v, k) => v + ((joint[k] - v) * i) / 12));
    add("jaw", ramus, false, { dots: true });
    for (const plane of [0, 1, 2]) {
      const pts = [];
      for (let j = 0; j < 18; j++) {
        const phi = (j / 18) * Math.PI * 2;
        const c = Math.cos(phi) * 0.075, sn = Math.sin(phi) * 0.075;
        pts.push(
          plane === 0 ? [joint[0] + c, joint[1] + sn, joint[2]]
          : plane === 1 ? [joint[0] + c, joint[1], joint[2] + sn]
          : [joint[0], joint[1] + c, joint[2] + sn]
        );
      }
      add("jaw", pts, true, { joint: true });
    }
  }

  // Airway: a tube behind the arch that narrows in the middle.
  const ZA = ZS - 0.2;
  const airR = (y) => 0.15 - 0.075 * Math.exp(-(((y + 0.05) / 0.22) ** 2));
  const airZ = (y) => ZA + 0.07 * Math.sin(y * 2);
  const rails = [[], [], [], []];
  for (let y = -0.7; y <= 0.63; y += 0.095) {
    const pts = [];
    for (let j = 0; j < 20; j++) {
      const phi = (j / 20) * Math.PI * 2;
      pts.push([Math.cos(phi) * airR(y), y, airZ(y) + Math.sin(phi) * airR(y) * 0.8]);
    }
    add("breath", pts, true);
    [0, 5, 10, 15].forEach((j, k) => rails[k].push(pts[j]));
  }
  rails.forEach((r) => add("breath", r));
  const particles = Array.from({ length: 16 }, (_, i) => ({ phase: i / 16, ang: i * 2.4, rad: 0.25 + ((i * 37) % 10) / 20 }));

  const anchors = { smile: [0, 0.3, D + ZS], jaw: joints[1], breath: [0, 0.62, airZ(0.62)] };

  // State
  let active = "smile";
  let userPicked = false;
  let lastSwitch = 0;
  const weight = { smile: 1, jaw: 0, breath: 0 };
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let w = 0, h = 0, dpr = 1, cx = 0, cy = 0, scale = 1, yaw = 0.5, pitch = 0.28;
  let visible = true, raf = 0;

  function setActive(layer) {
    active = layer;
    tabs.forEach((t) => t.setAttribute("aria-pressed", String(t.dataset.layer === layer)));
    caption.textContent = LAYERS[layer].caption;
    if (reduceMotion) {
      ORDER.forEach((k) => (weight[k] = k === layer ? 1 : 0));
      draw(0);
    }
  }
  tabs.forEach((t) =>
    t.addEventListener("click", () => {
      userPicked = true;
      setActive(t.dataset.layer);
    })
  );

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = r.width; h = r.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    cx = w / 2;
    cy = h * 0.44;
    scale = Math.min(w, h * 0.86) * 0.56;
    if (reduceMotion) draw(0);
  }

  function project(p) {
    const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const x1 = p[0] * cyw + p[2] * syw;
    const z1 = -p[0] * syw + p[2] * cyw;
    const y1 = p[1] * cp - z1 * sp;
    const z2 = p[1] * sp + z1 * cp;
    const f = 3.4 / (3.4 - z2);
    return [cx + x1 * f * scale, cy - y1 * f * scale, z2];
  }

  const COOL = [168, 214, 202], WARM = [255, 172, 122];
  const mix = (t) => COOL.map((c, i) => Math.round(c + (WARM[i] - c) * t)).join(",");

  function draw(time) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.lineJoin = "round";

    for (const layer of ORDER) {
      const wt = weight[layer];
      const rgb = mix(wt);
      const baseAlpha = 0.2 + 0.75 * wt;
      ctx.lineWidth = 0.7 + 0.7 * wt;
      for (const shape of shapes[layer]) {
        let pulse = 1;
        if (shape.joint && wt > 0.05 && !reduceMotion) pulse = 1 + 0.12 * wt * Math.sin(time / 320);
        const pts = shape.pts.map(project);
        let zAvg = 0;
        for (const p of pts) zAvg += p[2];
        zAvg /= pts.length;
        const depth = 0.45 + 0.55 * Math.min(1, Math.max(0, (zAvg + 0.9) / 1.5));
        ctx.strokeStyle = `rgba(${rgb},${(baseAlpha * depth).toFixed(3)})`;
        ctx.beginPath();
        if (pulse !== 1) {
          let mx = 0, my = 0;
          for (const p of pts) { mx += p[0]; my += p[1]; }
          mx /= pts.length; my /= pts.length;
          pts.forEach((p, i) => {
            const x = mx + (p[0] - mx) * pulse, y = my + (p[1] - my) * pulse;
            i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
          });
        } else {
          pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
        }
        if (shape.closed) ctx.closePath();
        ctx.stroke();
        if (shape.dots) {
          ctx.fillStyle = `rgba(${rgb},${Math.min(1, baseAlpha * depth + 0.2).toFixed(3)})`;
          for (const p of pts) {
            ctx.beginPath();
            ctx.arc(p[0], p[1], 1.2 + wt, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    // Breath moving through the airway
    const bw = weight.breath;
    if (bw > 0.02 && !reduceMotion) {
      for (const pt of particles) {
        const t = (pt.phase + time / 5200) % 1;
        const y = -0.7 + t * 1.33;
        const r = airR(y) * pt.rad;
        const p = project([Math.cos(pt.ang) * r, y, airZ(y) + Math.sin(pt.ang) * r * 0.8]);
        ctx.fillStyle = `rgba(255,255,255,${(bw * Math.sin(t * Math.PI) * 0.9).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p[0], p[1], 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Readout for the highlighted layer
    for (const layer of ORDER) {
      const wt = weight[layer];
      if (wt < 0.4) continue;
      const alpha = Math.min(1, (wt - 0.4) / 0.5);
      const a = project(anchors[layer]);
      const text = LAYERS[layer].readout.toUpperCase();
      ctx.font = '500 10.5px "Geist Mono", ui-monospace, monospace';
      const tw = ctx.measureText(text).width + text.length * 1.1;
      const right = a[0] + 44 + tw + 16 < w;
      const ex = a[0] + (right ? 30 : -30);
      const ey = Math.max(58, a[1] - 34);
      const lx = right ? ex + 14 : ex - 14;
      ctx.strokeStyle = `rgba(255,255,255,${(0.7 * alpha).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(a[0], a[1], 4.5, 0, Math.PI * 2);
      ctx.moveTo(a[0] + (right ? 3.5 : -3.5), a[1] - 3.5);
      ctx.lineTo(ex, ey);
      ctx.lineTo(lx, ey);
      ctx.stroke();
      ctx.fillStyle = `rgba(255,255,255,${(0.92 * alpha).toFixed(3)})`;
      ctx.textBaseline = "middle";
      ctx.textAlign = right ? "left" : "right";
      try { ctx.letterSpacing = "1.1px"; } catch (e) { /* older browsers */ }
      ctx.fillText(text, right ? lx + 6 : lx - 6, ey);
    }
  }

  function frame(time) {
    raf = 0;
    if (!visible) return;
    if (!userPicked && time - lastSwitch > 4200) {
      if (lastSwitch) setActive(ORDER[(ORDER.indexOf(active) + 1) % ORDER.length]);
      lastSwitch = time;
    }
    for (const k of ORDER) weight[k] += ((k === active ? 1 : 0) - weight[k]) * 0.07;
    pointer.x += (pointer.tx - pointer.x) * 0.06;
    pointer.y += (pointer.ty - pointer.y) * 0.06;
    yaw = Math.sin(time / 4200) * 0.6 + pointer.x * 0.5;
    pitch = 0.28 + pointer.y * 0.18;
    draw(time);
    raf = requestAnimationFrame(frame);
  }
  const start = () => { if (!raf && !reduceMotion) raf = requestAnimationFrame(frame); };

  panel.addEventListener("pointermove", (e) => {
    const r = panel.getBoundingClientRect();
    pointer.tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
    pointer.ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
  });
  panel.addEventListener("pointerleave", () => { pointer.tx = 0; pointer.ty = 0; });

  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && !document.hidden;
    if (visible) start();
  }).observe(panel);
  document.addEventListener("visibilitychange", () => {
    visible = !document.hidden;
    if (visible) start();
  });
  document.fonts?.ready.then(() => reduceMotion && draw(0));

  resize();
  start();
})();

/* ---------- Hours: mark today and say whether the offices are open (Frisco time) ---------- */
(function hours() {
  const status = document.getElementById("openStatus");
  if (!status) return;
  const HOURS = { 1: [7, 16], 2: [9, 18], 3: [9, 18], 4: [7, 16], 5: [8, 15] };
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const fmt = (hr) => `${((hr + 11) % 12) + 1}${hr < 12 ? "am" : "pm"}`;
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Chicago", weekday: "short", hour: "numeric", minute: "numeric", hourCycle: "h23",
    }).formatToParts(new Date());
    const get = (type) => parts.find((p) => p.type === type).value;
    const day = DAYS.indexOf(get("weekday"));
    const now = Number(get("hour")) + Number(get("minute")) / 60;

    document.querySelectorAll(".hours tr[data-days]").forEach((row) => {
      if (row.dataset.days.split(" ").includes(String(day))) row.classList.add("today");
    });

    const today = HOURS[day];
    if (today && now >= today[0] && now < today[1]) {
      status.dataset.open = "true";
      status.textContent = `Open now until ${fmt(today[1])}`;
    } else {
      let label = "";
      if (today && now < today[0]) label = `today ${fmt(today[0])}`;
      else {
        for (let i = 1; i <= 7; i++) {
          const d = (day + i) % 7;
          if (HOURS[d]) { label = `${DAYS[d]} ${fmt(HOURS[d][0])}`; break; }
        }
      }
      status.dataset.open = "false";
      status.textContent = `Closed · opens ${label}`;
    }
  } catch (e) {
    /* leave the static label */
  }
})();

/* ---------- Booking form (demo) ---------- */
const bookForm = document.getElementById("bookForm");
const formNote = document.getElementById("formNote");
bookForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(bookForm));
  formNote.textContent = `Thanks, ${data.name}. In the live version this would go to the office. For this demo, Maya can also take the request in chat.`;
  formNote.classList.add("ok");
  bookForm.reset();
});

/* ---------- AI receptionist (demo) ---------- */
const aiFab = document.getElementById("aiFab");
const aiPanel = document.getElementById("aiPanel");
const aiClose = document.getElementById("aiClose");
const aiLog = document.getElementById("aiLog");
const aiForm = document.getElementById("aiForm");
const aiInput = document.getElementById("aiInput");
const aiSuggest = document.getElementById("aiSuggest");

const replies = [
  {
    test: /hour|open|when|saturday/,
    text: "We’re open Mon & Thu 7am–4pm, Tue & Wed 9am–6pm, and Fri 8am–3pm. Closed weekends. Which office is closer for you, Lebanon Road or Main Road?",
  },
  {
    test: /implant|all-?on|missing tooth/,
    text: "Dr. Korous plans implants from a 3D CBCT scan: single teeth, sinus lifts, and All-on-X. Most new patients start with a $199 exam. Want me to request that consult?",
  },
  {
    test: /tmj|jaw|click|lock|headache/,
    text: "Jaw pain is treated as a joint, bite, and airway issue, with more than a night guard. Patients often notice relief after the first visit. I can hold a TMJ evaluation for you.",
  },
  {
    test: /sleep|apnea|snore|airway|mouth breath/,
    text: "We measure the airway on a 3D scan, then look at expansion, oral appliances, laser, and myofunctional therapy. Adults and kids. Would you like the Lebanon or Main Road office?",
  },
  {
    test: /price|cost|how much|199/,
    text: "New patient special is $199 for exam, panoramic X-rays, and photos. Treatment fees depend on the scan. The team quotes in writing before you decide.",
  },
  {
    test: /address|where|location|lebanon|main/,
    text: "Lebanon Road: 5649 Lebanon Rd, Frisco 75034, (469) 200-8123. Main Road: 8979 FM 423 #400, Frisco 75036, (972) 987-4899.",
  },
  {
    test: /book|appoint|schedule|visit|consult/,
    text: "I can request a consult for you. Share a name and callback number, and the live version would place it on the calendar or offer two open times.",
  },
];

function addBubble(text, who) {
  const el = document.createElement("div");
  el.className = `bubble ${who}`;
  if (who === "bot typing") el.innerHTML = "<i></i><i></i><i></i>";
  else el.textContent = text;
  aiLog.appendChild(el);
  aiLog.scrollTop = aiLog.scrollHeight;
  return el;
}

function answer(message) {
  const hit = replies.find((item) => item.test.test(message));
  return (
    hit?.text ||
    "I can help with hours, implants, TMJ, sleep apnea, offices, or booking. This is a demo. On a live site I’d confirm a real appointment."
  );
}

function send(message) {
  addBubble(message, "user");
  const typing = addBubble("", "bot typing");
  setTimeout(() => {
    typing.remove();
    addBubble(answer(message.toLowerCase()), "bot");
  }, 750);
}

function setChat(open) {
  aiPanel.classList.toggle("open", open);
  aiFab.setAttribute("aria-expanded", String(open));
  if (!open) return;
  if (!aiLog.childElementCount) {
    addBubble("Hi, I’m Maya, the demo receptionist for Millennium Smiles. Ask about implants, TMJ, sleep, hours, or booking.", "bot");
  }
  aiInput.focus({ preventScroll: true });
}

aiFab?.addEventListener("click", () => setChat(!aiPanel.classList.contains("open")));
aiClose?.addEventListener("click", () => { setChat(false); aiFab.focus(); });
document.getElementById("aiOpenInline")?.addEventListener("click", () => setChat(true));
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (aiPanel.classList.contains("open")) { setChat(false); aiFab.focus(); }
  if (mobileNav.classList.contains("open")) setMenu(false);
});
aiSuggest?.addEventListener("click", (event) => {
  const btn = event.target.closest("button");
  if (btn) send(btn.textContent);
});
aiForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const message = aiInput.value.trim();
  if (!message) return;
  aiInput.value = "";
  send(message);
});
