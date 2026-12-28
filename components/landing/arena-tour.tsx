"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

/**
 * A stylised 3D arena where the camera flies between the places the club's
 * people usually sit on match day (TJ, 2026-12-23/26): the board in the
 * directors' box mid long side, the sporting director up in the stand, the
 * analyst high up by the short side, the scout among the crowd and the head
 * coach by the pitch. At each place a card says what that role sees in the
 * app. A generic arena, no real stadium. Lives on /arena, beside the start
 * page, which it does not change.
 */

export type ArenaStop = {
  id: string;
  label: string;
  where: string;
  title: string;
  lead: string;
  items: [string, string][];
};

type Place = { pos: [number, number, number]; look: [number, number, number]; pin: [number, number, number] };

// Camera places in metres. The pitch is 105 x 68 with its centre at 0,0;
// long sides at z = ±34, the long stands start at |z| = 44.
const PLACES: Record<string, Place> = {
  styrelse: { pos: [0, 11, -55.6], look: [0, 0, -1], pin: [0, 11.5, -55.4] },
  sportchef: { pos: [-26, 16.5, -63.5], look: [-4, 0, 0], pin: [-26, 17.2, -63.5] },
  analytiker: { pos: [63.5, 22.4, 20], look: [-8, 0, -4], pin: [63.5, 24.5, 20] },
  scout: { pos: [24, 6.2, 52.5], look: [-6, 0, 0], pin: [24, 6.6, 52.5] },
  tranare: { pos: [-11, 2.4, 41.5], look: [10, 1, -4], pin: [-2, 2.6, 35] },
};
const OVERVIEW = { pos: [100, 92, 124] as const, look: [0, 9, -4] as const };
const FLIGHT_MS = 1900;

export function ArenaTour({ stops, overviewLabel, fallbackText }: { stops: ArenaStop[]; overviewLabel: string; fallbackText: string }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const pinRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const goRef = useRef<(id: string) => void>(() => {});
  const [current, setCurrent] = useState("oversikt");
  const [noGl, setNoGl] = useState(false);
  const stop = stops.find((s) => s.id === current);
  const order = ["oversikt", ...stops.map((s) => s.id)];

  function go(id: string) {
    setCurrent(id);
    goRef.current(id);
    if (window.location.hash.slice(1) !== id) history.replaceState(null, "", id === "oversikt" ? window.location.pathname : `#${id}`);
  }

  // Deep links (#tranare) and keys: arrows step, Escape goes back to the overview.
  useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash.slice(1);
      if (order.includes(h)) {
        setCurrent(h);
        goRef.current(h);
      }
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.("input,textarea,select")) return;
      const i = order.indexOf(current);
      if (e.key === "Escape") go("oversikt");
      else if (e.key === "ArrowRight") go(order[(i + 1) % order.length]);
      else if (e.key === "ArrowLeft") go(order[(i + order.length - 1) % order.length]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    // Marks that the page is live (the buttons work), for tests too.
    stage.dataset.ready = "true";
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    } catch {
      // No WebGL: show the text instead (after this render, not inside it).
      const id = requestAnimationFrame(() => setNoGl(true));
      return () => cancelAnimationFrame(id);
    }
    const cleanup = buildScene(stage, renderer, pinRefs.current, goRef);
    return cleanup;
  }, []);

  return (
    <div className="relative h-full w-full">
      <div ref={stageRef} className="arena-stage absolute inset-0" data-testid="arena-stage" />

      {noGl && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-muted">
          <p className="max-w-sm">{fallbackText}</p>
        </div>
      )}

      {/* Labels that follow the places in the overview. */}
      {!noGl &&
        stops.map((s) => (
          <button
            key={s.id}
            type="button"
            ref={(el) => {
              pinRefs.current[s.id] = el;
            }}
            onClick={() => go(s.id)}
            className="arena-pin"
            data-hidden={current !== "oversikt" || undefined}
            tabIndex={-1}
            aria-hidden="true"
          >
            <span>{s.label}</span>
          </button>
        ))}

      <aside
        className="arena-card"
        data-open={stop ? "true" : undefined}
        aria-live="polite"
        data-testid="arena-card"
      >
        {stop && (
          <>
            <button type="button" className="arena-close" onClick={() => go("oversikt")} aria-label={overviewLabel}>
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
            <p className="text-sm font-semibold text-primary-ink">{stop.where}</p>
            <h2 className="mt-1 text-xl leading-tight font-semibold sm:text-2xl">{stop.title}</h2>
            <p className="mt-2 text-muted">{stop.lead}</p>
            <ul className="mt-3">
              {stop.items.map(([a, b]) => (
                <li key={a} className="grid grid-cols-[6.5rem_1fr] gap-3 border-t border-border py-2 sm:py-2.5">
                  <span className="font-semibold">{a}</span>
                  <span className="text-muted">{b}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </aside>

      <nav aria-label="Platser på arenan" className="arena-nav glass">
        {order.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={current === id}
            onClick={(e) => {
              e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
              go(id);
            }}
          >
            {id === "oversikt" ? overviewLabel : stops.find((s) => s.id === id)?.label}
          </button>
        ))}
      </nav>
    </div>
  );
}

function buildScene(
  stage: HTMLDivElement,
  renderer: THREE.WebGLRenderer,
  pins: Record<string, HTMLButtonElement | null>,
  goRef: { current: (id: string) => void },
) {
  const css = getComputedStyle(document.documentElement);
  const readColor = (name: string, fallback: string) => {
    const v = css.getPropertyValue(name).trim();
    try {
      return new THREE.Color(v || fallback);
    } catch {
      return new THREE.Color(fallback);
    }
  };
  const isDark = () => document.documentElement.dataset.theme === "dark";
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Without a graphics card (software rendering) every frame is slow: no
  // shadows, one pixel per pixel and few frames, so the page stays responsive.
  const gl = renderer.getContext();
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu = `${info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : ""} ${gl.getParameter(gl.RENDERER)}`;
  const software = /swiftshader|llvmpipe|software|basic render/i.test(gpu);
  renderer.setPixelRatio(software ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = !software;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute("aria-hidden", "true");
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(44, 1, 0.3, 900);
  const accent = readColor("--primary", "#1f5c3a");
  const disposables: { dispose: () => void }[] = [];

  const mat = (c: THREE.ColorRepresentation, o: THREE.MeshStandardMaterialParameters = {}) => {
    const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, metalness: 0, ...o });
    disposables.push(m);
    return m;
  };
  const geos = new Map<string, THREE.BoxGeometry>();
  const boxGeo = (w: number, h: number, d: number) => {
    const k = `${w}|${h}|${d}`;
    let g = geos.get(k);
    if (!g) {
      g = new THREE.BoxGeometry(w, h, d);
      geos.set(k, g);
      disposables.push(g);
    }
    return g;
  };
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, cast = true) => {
    const mesh = new THREE.Mesh(boxGeo(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };

  // Light
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8a8f86, 2.3);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2.6);
  sun.position.set(-60, 110, 50);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, near: 10, far: 300 });
  scene.add(sun);

  // Ground and pitch (drawn on a canvas: stripes and lines)
  const groundMat = mat(0xd6d3cc);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), groundMat);
  disposables.push(ground.geometry);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  ground.receiveShadow = true;
  scene.add(ground);

  const pc = document.createElement("canvas");
  pc.width = 1240;
  pc.height = 880;
  {
    const g = pc.getContext("2d")!;
    const ox = 95, oy = 100, k = 10;
    for (let i = 0; i < 16; i++) {
      g.fillStyle = i % 2 ? "#2f6e33" : "#357537";
      g.fillRect(i * 77.5, 0, 78, 880);
    }
    g.strokeStyle = "rgba(255,255,255,.9)";
    g.lineWidth = 4;
    const L = (x: number, y: number, w: number, h: number) => g.strokeRect(ox + x * k, oy + y * k, w * k, h * k);
    const A = (x: number, y: number, r: number, a0: number, a1: number) => {
      g.beginPath();
      g.arc(ox + x * k, oy + y * k, r * k, a0, a1);
      g.stroke();
    };
    L(0, 0, 105, 68);
    g.beginPath();
    g.moveTo(ox + 525, oy);
    g.lineTo(ox + 525, oy + 680);
    g.stroke();
    A(52.5, 34, 9.15, 0, 7);
    L(0, 13.84, 16.5, 40.32);
    L(88.5, 13.84, 16.5, 40.32);
    L(0, 24.84, 5.5, 18.32);
    L(99.5, 24.84, 5.5, 18.32);
    A(11, 34, 9.15, -0.93, 0.93);
    A(94, 34, 9.15, Math.PI - 0.93, Math.PI + 0.93);
    g.fillStyle = "#fff";
    for (const [x, y] of [[11, 34], [94, 34], [52.5, 34]]) {
      g.beginPath();
      g.arc(ox + x * k, oy + y * k, 4, 0, 7);
      g.fill();
    }
  }
  const ptex = new THREE.CanvasTexture(pc);
  ptex.colorSpace = THREE.SRGBColorSpace;
  ptex.anisotropy = 8;
  disposables.push(ptex);
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(124, 88), mat(0xffffff, { map: ptex, roughness: 0.95 }));
  disposables.push(pitch.geometry);
  pitch.rotation.x = -Math.PI / 2;
  pitch.receiveShadow = true;
  scene.add(pitch);

  const white = mat(0xffffff, { roughness: 0.4 });
  const netMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, side: THREE.DoubleSide });
  const netGeo = new THREE.PlaneGeometry(7.32, 2.44);
  disposables.push(netMat, netGeo);
  for (const s of [-1, 1]) {
    const x = s * 52.5;
    box(0.22, 2.44, 0.22, white, x, 1.22, -3.66);
    box(0.22, 2.44, 0.22, white, x, 1.22, 3.66);
    box(0.22, 0.22, 7.5, white, x, 2.44, 0);
    const net = new THREE.Mesh(netGeo, netMat);
    net.rotation.y = Math.PI / 2;
    net.position.set(x + s * 1.6, 1.22, 0);
    scene.add(net);
  }
  // Advertising boards around the pitch
  const adMat = mat(0x23272a, { roughness: 0.4 });
  box(108, 0.9, 0.15, adMat, 0, 0.45, -38.5);
  box(108, 0.9, 0.15, adMat, 0, 0.45, 38.5);
  box(0.15, 0.9, 60, adMat, -57, 0.45, 0);
  box(0.15, 0.9, 60, adMat, 57, 0.45, 0);

  // Stands: rows that step up and back, a band of boxes, an upper tier, a light roof.
  const seatA = mat(0x8d938f), seatB = mat(0x9aa09b), conc = mat(0xc4c1ba), accentMat = mat(accent);
  const glass = mat(0x1f2421, { roughness: 0.2, metalness: 0.35 });
  const roofMat = mat(0xf4f3f0, { roughness: 0.5, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
  const postMat = mat(0xdedcd7);
  type Row = { len: number; nx: number; nz: number; out: number; y: number; horiz: boolean };
  const rows: Row[] = [];
  function stand(len: number, nx: number, nz: number, start: number, rows1: number, rows2: number) {
    const horiz = nz !== 0;
    const place = (w: number, h: number, d: number, m: THREE.Material, along: number, out: number, y: number, cast = true) => {
      const x = horiz ? along : nx * out;
      const z = horiz ? nz * out : along;
      return horiz ? box(w, h, d, m, x, y, z, cast) : box(d, h, w, m, x, y, z, cast);
    };
    let out = start, y = 0;
    for (let r = 0; r < rows1; r++) {
      y += 0.55;
      place(len, y, 1.1, r % 2 ? seatA : seatB, 0, out + 0.55, y / 2);
      rows.push({ len, nx, nz, out: out + 0.55, y, horiz });
      out += 1.1;
    }
    place(len, 0.3, 0.2, accentMat, 0, out - 0.1, y + 0.15, false);
    const band = { out, y };
    place(len, 3, 3, glass, 0, out + 1.5, y + 1.5);
    place(len, y, 3, conc, 0, out + 1.5, y / 2);
    out += 3;
    y += 3;
    for (let r = 0; r < rows2; r++) {
      y += 0.7;
      place(len, y, 1.1, r % 2 ? seatA : seatB, 0, out + 0.55, y / 2);
      rows.push({ len, nx, nz, out: out + 0.55, y, horiz });
      out += 1.1;
    }
    place(len, y + 3, 1, conc, 0, out + 0.5, (y + 3) / 2);
    out += 1;
    const roofIn = start + 11, depth = out - roofIn;
    place(len + 1, 0.25, depth, roofMat, 0, roofIn + depth / 2, y + 6, false).receiveShadow = false;
    for (let i = -2; i <= 2; i++) place(0.4, 6, 0.4, postMat, i * len * 0.22, out - 0.3, y + 3);
    return band;
  }
  const main = stand(112, 0, -1, 44, 12, 12);
  stand(112, 0, 1, 44, 10, 8);
  stand(80, 1, 0, 62, 10, 12);
  stand(80, -1, 0, 62, 10, 12);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) box(18, 9, 18, conc, sx * 65, 4.5, sz * 52);

  // Crowd: sparse little figures on the rows
  {
    const geo = new THREE.BoxGeometry(0.45, 0.75, 0.4);
    const m = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    disposables.push(geo, m);
    const cols = [0x5b6068, 0x7a7f86, 0xb9bcc0, 0x3c4046, accent.getHex(), 0x9a6b4f, 0xd9d6cf];
    const n = rows.reduce((a, r) => a + Math.floor(r.len / 0.75), 0);
    const crowd = new THREE.InstancedMesh(geo, m, n);
    const m4 = new THREE.Matrix4(), c = new THREE.Color();
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let i = 0;
    for (const r of rows) {
      for (let a = -r.len / 2 + 0.5; a < r.len / 2 - 0.5; a += 0.75) {
        if (rnd() > 0.55) continue;
        const x = r.horiz ? a : r.nx * r.out;
        const z = r.horiz ? r.nz * r.out : a;
        m4.makeTranslation(x, r.y + 0.37, z);
        crowd.setMatrixAt(i, m4);
        crowd.setColorAt(i, c.setHex(cols[Math.floor(rnd() * cols.length)]));
        i++;
      }
    }
    crowd.count = i;
    scene.add(crowd);
  }

  // The places: directors' box, analyst gantry, dugouts
  box(16, 2.8, 2.6, glass, 0, main.y + 1.6, -(main.out - 1.1));
  box(16.3, 0.3, 2.9, accentMat, 0, main.y + 3.1, -(main.out - 1.1));
  box(3, 2.2, 9, glass, 63.5, 22.3, 20);
  box(3.2, 0.3, 9.2, accentMat, 63.5, 23.5, 20);
  box(10, 2.1, 2.2, glass, -8, 1.05, 42.6);
  box(10, 2.1, 2.2, glass, 8, 1.05, 42.6);
  {
    const taMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18 });
    const taGeo = new THREE.PlaneGeometry(12, 3.5);
    disposables.push(taMat, taGeo);
    const ta = new THREE.Mesh(taGeo, taMat);
    ta.rotation.x = -Math.PI / 2;
    ta.position.set(-8, 0.03, 39.8);
    scene.add(ta);
  }

  // Floodlights
  {
    const poleGeo = new THREE.CylinderGeometry(0.45, 0.75, 46, 8);
    const poleMat = mat(0xd9d8d4, { metalness: 0.3, roughness: 0.5 });
    const headMat = mat(0xf6f5ef, { emissive: 0xfffbe8, emissiveIntensity: 0.3 });
    disposables.push(poleGeo);
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const x = sx * 74, z = sz * 60;
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(x, 23, z);
      pole.castShadow = true;
      scene.add(pole);
      box(8, 4, 1, headMat, x, 47, z).lookAt(0, 10, 0);
    }
  }

  // Players, ball and the head coach
  const skin = mat(0x2a2d2b);
  const bodyGeo = new THREE.CylinderGeometry(0.36, 0.3, 1.3, 10);
  const legGeo = new THREE.CylinderGeometry(0.26, 0.22, 0.6, 8);
  const headGeo = new THREE.SphereGeometry(0.27, 12, 10);
  disposables.push(bodyGeo, legGeo, headGeo);
  const person = (m: THREE.Material) => {
    const g = new THREE.Group();
    const b = new THREE.Mesh(bodyGeo, m);
    b.position.y = 1.15;
    b.castShadow = true;
    const l = new THREE.Mesh(legGeo, skin);
    l.position.y = 0.3;
    const h = new THREE.Mesh(headGeo, skin);
    h.position.y = 2.05;
    h.castShadow = true;
    g.add(b, l, h);
    scene.add(g);
    return g;
  };
  const hsl = { h: 0, s: 0, l: 0 };
  accent.getHSL(hsl);
  const greenish = hsl.h > 0.2 && hsl.h < 0.47 && hsl.s > 0.2;
  const teamA = mat(greenish ? 0x24324f : accent, { roughness: 0.6 }), teamB = mat(0xf4f4f2, { roughness: 0.6 });
  const formation = [[-48, 0], [-36, -20], [-38, -7], [-38, 7], [-36, 20], [-20, -15], [-22, 0], [-20, 15], [-6, -22], [-4, 0], [-6, 22]];
  const players: { g: THREE.Group; bx: number; bz: number; ph: number }[] = [];
  for (const [s, m] of [[1, teamA], [-1, teamB]] as const) {
    formation.forEach(([x, z], i) => players.push({ g: person(m), bx: x * s * 0.92, bz: z * s, ph: i * 1.7 + (s > 0 ? 0 : 0.9) }));
  }
  const ballGeo = new THREE.SphereGeometry(0.3, 12, 10);
  disposables.push(ballGeo);
  const ball = new THREE.Mesh(ballGeo, white);
  ball.castShadow = true;
  scene.add(ball);
  const coach = person(mat(0x22262a));
  coach.position.set(-2, 0, 35);

  // Markers above the places, shown in the overview
  const markerGeo = new THREE.SphereGeometry(0.7, 16, 12);
  const markerMat = new THREE.MeshBasicMaterial({ color: accent });
  disposables.push(markerGeo, markerMat);
  const markers = Object.entries(PLACES).map(([id, p]) => {
    const m = new THREE.Mesh(markerGeo, markerMat);
    m.position.set(p.pin[0], p.pin[1] + 1.6, p.pin[2]);
    scene.add(m);
    return { id, p, m };
  });

  // With reduced motion nothing moves by itself, so the arena is only drawn
  // again after something changes (a place, a drag, the window, the theme).
  let dirty = 3;
  const redraw = () => (dirty = 3);

  // Camera
  const v3 = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);
  let cur = "oversikt";
  const camPos = v3(OVERVIEW.pos), camLook = v3(OVERVIEW.look);
  let flight: { p: THREE.Vector3; l: THREE.Vector3; tp: THREE.Vector3; tl: THREE.Vector3; t0: number } | null = null;
  const orbit: { yaw: number; r: number; h: number } = { yaw: Math.atan2(OVERVIEW.pos[0], OVERVIEW.pos[2]), r: Math.hypot(OVERVIEW.pos[0], OVERVIEW.pos[2]), h: OVERVIEW.pos[1] };
  let look = { x: 0, y: 0 };
  let auto = true;
  const off = { x: 0, y: 0 };
  const overPos = () => {
    const k = camera.aspect < 1 ? 1.4 : camera.aspect < 1.3 ? 1.25 : 1;
    return new THREE.Vector3(Math.sin(orbit.yaw) * orbit.r * k, orbit.h * k, Math.cos(orbit.yaw) * orbit.r * k);
  };
  goRef.current = (id: string) => {
    const p = PLACES[id];
    if (id !== "oversikt" && !p) return;
    cur = id;
    look = { x: 0, y: 0 };
    redraw();
    const tp = p ? v3(p.pos) : overPos();
    const tl = p ? v3(p.look) : v3(OVERVIEW.look);
    if (reduce) {
      camPos.copy(tp);
      camLook.copy(tl);
      flight = null;
    } else flight = { p: camPos.clone(), l: camLook.clone(), tp, tl, t0: performance.now() };
  };
  const startAt = window.location.hash.slice(1);
  if (PLACES[startAt]) goRef.current(startAt);
  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

  // Drag turns the arena in the overview and looks around at a place; the wheel zooms.
  const el = renderer.domElement;
  let drag: { x: number; y: number } | null = null;
  const onDown = (e: PointerEvent) => {
    drag = { x: e.clientX, y: e.clientY };
    auto = false;
    el.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (!drag || flight) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag = { x: e.clientX, y: e.clientY };
    redraw();
    if (cur === "oversikt") {
      orbit.yaw -= dx * 0.005;
      orbit.h = Math.max(25, Math.min(150, orbit.h + dy * 0.3));
    } else {
      look = { x: Math.max(-0.6, Math.min(0.6, look.x - dx * 0.003)), y: Math.max(-0.3, Math.min(0.3, look.y + dy * 0.002)) };
    }
  };
  const onUp = () => (drag = null);
  const onWheel = (e: WheelEvent) => {
    if (cur !== "oversikt") return;
    e.preventDefault();
    redraw();
    orbit.r = Math.max(70, Math.min(230, orbit.r * (1 + e.deltaY * 0.001)));
  };
  el.addEventListener("pointerdown", onDown);
  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerup", onUp);
  el.addEventListener("pointercancel", onUp);
  el.addEventListener("wheel", onWheel, { passive: false });

  const resize = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < h ? 60 : 44;
    camera.updateProjectionMatrix();
    redraw();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(stage);
  resize();

  const applyTheme = () => {
    const dark = isDark();
    const bg = readColor("--background", dark ? "#05090b" : "#f3f5f8");
    scene.background = bg;
    scene.fog = new THREE.Fog(bg, 220, 520);
    groundMat.color.set(dark ? 0x141a1e : 0xd6d3cc);
    conc.color.set(dark ? 0x3a4247 : 0xc4c1ba);
    seatA.color.set(dark ? 0x4a5257 : 0x8d938f);
    seatB.color.set(dark ? 0x535b60 : 0x9aa09b);
    roofMat.color.set(dark ? 0x59626a : 0xf4f3f0);
    postMat.color.set(dark ? 0x59626a : 0xdedcd7);
    hemi.intensity = dark ? 1.4 : 2.3;
    sun.intensity = dark ? 1.8 : 2.6;
    redraw();
  };
  applyTheme();
  const mo = new MutationObserver(applyTheme);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });

  // Only draw while the arena is on screen.
  let visible = true;
  const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
  io.observe(stage);

  const tmp = new THREE.Vector3();
  let raf = 0;
  let last = 0, slow = 0, frames = 0;
  const minGap = software ? 250 : 0;
  // However long a frame takes to draw, leave the page at least four times
  // that much free time, so clicks and scrolling never wait behind the 3D.
  let cost = 0;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (!visible || document.hidden || now - last < Math.max(minGap, cost * 4)) return;
    if (reduce && dirty <= 0) return;
    // A slow device (frames over 45 ms on average) drops shadows and sharpness.
    if (last && !software && renderer.shadowMap.enabled) {
      slow += now - last;
      if (++frames === 40) {
        if (slow / frames > 45) {
          renderer.shadowMap.enabled = false;
          renderer.setPixelRatio(1);
          resize();
          scene.traverse((o) => {
            const m = (o as THREE.Mesh).material as THREE.Material | undefined;
            if (m) m.needsUpdate = true;
          });
        }
        frames = 0;
        slow = 0;
      }
    }
    last = now;
    const t = reduce ? 0 : now / 1000;
    for (const p of players) p.g.position.set(p.bx + Math.sin(t * 0.45 + p.ph) * 4, 0, p.bz + Math.cos(t * 0.37 + p.ph * 1.3) * 3);
    ball.position.set(Math.sin(t * 0.5) * 18, 0.3, Math.sin(t * 0.8) * 9);

    if (flight) {
      const k = Math.min(1, (now - flight.t0) / FLIGHT_MS), e = ease(k);
      camPos.lerpVectors(flight.p, flight.tp, e);
      camPos.y += Math.sin(e * Math.PI) * 22; // lift over the stands on the way
      camLook.lerpVectors(flight.l, flight.tl, e);
      if (k >= 1) flight = null;
    } else if (cur === "oversikt") {
      if (auto && !reduce) orbit.yaw += 0.0008;
      camPos.copy(overPos());
    }

    // Keep the pitch clear of the card: to the left on wide screens, up on phones.
    const w = stage.clientWidth, h = stage.clientHeight;
    const target = cur === "oversikt" ? { x: 0, y: 0 } : w > 760 ? { x: w * 0.17, y: 0 } : { x: 0, y: h * 0.2 };
    const k = reduce ? 1 : 0.06;
    off.x += (target.x - off.x) * k;
    off.y += (target.y - off.y) * k;
    if (Math.abs(off.x) + Math.abs(off.y) > 0.5) camera.setViewOffset(w, h, off.x, off.y, w, h);
    else camera.clearViewOffset();

    camera.position.copy(camPos);
    tmp.copy(camLook);
    if (cur !== "oversikt" && !flight) {
      const d = camLook.clone().sub(camPos);
      const yaw = look.x;
      tmp.copy(camPos).add(new THREE.Vector3(d.x * Math.cos(yaw) - d.z * Math.sin(yaw), d.y + look.y * d.length(), d.x * Math.sin(yaw) + d.z * Math.cos(yaw)));
    }
    camera.lookAt(tmp);

    for (const { id, p, m } of markers) {
      m.position.y = p.pin[1] + 1.6 + Math.sin(t * 2) * 0.25;
      m.visible = cur === "oversikt";
      const pin = pins[id];
      if (!pin) continue;
      tmp.copy(m.position);
      tmp.y += 1.2;
      tmp.project(camera);
      pin.style.opacity = tmp.z > 1 ? "0" : "";
      pin.style.transform = `translate(${((tmp.x + 1) / 2) * w}px, ${((1 - tmp.y) / 2) * h}px) translate(-50%, -100%)`;
    }
    const t0 = performance.now();
    renderer.render(scene, camera);
    cost = cost * 0.7 + (performance.now() - t0) * 0.3;
    if (dirty > 0) dirty--;
  };
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    mo.disconnect();
    io.disconnect();
    el.removeEventListener("pointerdown", onDown);
    el.removeEventListener("pointermove", onMove);
    el.removeEventListener("pointerup", onUp);
    el.removeEventListener("pointercancel", onUp);
    el.removeEventListener("wheel", onWheel);
    for (const d of disposables) d.dispose();
    renderer.dispose();
    el.remove();
  };
}
