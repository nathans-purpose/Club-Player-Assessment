"use client";

import { useEffect, useRef } from "react";

// A slow, dim, moving background in the club's glow colours (--glow-1 and
// --glow-2): soft folds that drift over a minute or so. The fold pattern is
// the one from React Bits' Iridescence (MIT), cut down to what this needs: no
// pointer or click effects, a small canvas scaled up (the folds are soft, so
// it looks the same), at most 15 frames a second (the drift is slow, so that is smooth), and nothing at all while the
// tab is hidden. With reduced motion, or when WebGL runs on the processor, it draws one still frame. Without WebGL 2
// it draws nothing and the page keeps its still glows (body::before).

const VERTEX = `#version 300 es
in vec2 aPosition;
out vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision mediump float;
uniform vec2 uResolution;
uniform float uTime;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uStrength;
in vec2 vUv;
out vec4 outColor;

void main() {
  vec2 aspect = uResolution / min(uResolution.x, uResolution.y);
  vec2 uv = (vUv * 2.0 - 1.0) * aspect / 1.6;
  float d = -uTime * 0.5;
  float a = 0.0;
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    a += cos(fi - d - a * uv.x);
    d += sin(uv.y * fi + a);
  }
  d += uTime * 0.5;
  // Which of the two colours, and how much of it, from the folds.
  float mixer = cos(a + d) * 0.5 + 0.5;
  float fold = cos(uv.x * d) * 0.5 + 0.5;
  fold = fold * fold;
  // Strongest at the edges of the screen, faint behind the middle where the content sits.
  float edge = smoothstep(0.15, 1.1, length(vUv - 0.5) * 1.6);
  float alpha = uStrength * fold * (0.35 + 0.65 * edge);
  vec3 col = mix(uColorA, uColorB, mixer);
  outColor = vec4(col * alpha, alpha);
}`;

/** Width of the drawing in pixels: the folds are soft, so a small canvas scaled up looks the same. */
const DRAW_WIDTH = 320;
const FRAME_MS = 1000 / 15;
/** How fast the folds drift. Slow: a full change takes about a minute. */
const SPEED = 0.06;

function cssColor(probe: CanvasRenderingContext2D, value: string): [number, number, number] {
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = "#000";
  probe.fillStyle = value.trim() || "#000";
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return [r / 255, g / 255, b / 255];
}

function setup(canvas: HTMLCanvasElement | null): (() => void) | undefined {
  const gl = canvas?.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!canvas || !gl) return;
  // Without a graphics card the browser draws WebGL on the processor. Then
  // keep one still frame: the movement would cost the page its speed.
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
  const still = /swiftshader|llvmpipe|softpipe|software/i.test(renderer);

  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
  };
  const vertex = compile(gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) return;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "aPosition");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const u = (name: string) => gl.getUniformLocation(program, name);
  const uResolution = u("uResolution");
  const uTime = u("uTime");
  const uColorA = u("uColorA");
  const uColorB = u("uColorB");
  const uStrength = u("uStrength");

  const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  // A random start, so the pattern isn't the same on every page load.
  let phase = Math.random() * 100;
  let last = 0;
  let raf = 0;

  const readColors = () => {
    const style = getComputedStyle(document.documentElement);
    const dark = document.documentElement.dataset.theme === "dark";
    if (probe) {
      gl.uniform3fv(uColorA, cssColor(probe, style.getPropertyValue("--glow-1")));
      gl.uniform3fv(uColorB, cssColor(probe, style.getPropertyValue("--glow-2")));
    }
    // Dim: a tint, never a colour change of the page itself.
    gl.uniform1f(uStrength, dark ? 0.32 : 0.26);
  };

  const resize = () => {
    const ratio = window.innerHeight / Math.max(1, window.innerWidth);
    canvas.width = DRAW_WIDTH;
    canvas.height = Math.max(1, Math.round(DRAW_WIDTH * ratio));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uResolution, canvas.width, canvas.height);
  };

  const draw = () => {
    gl.uniform1f(uTime, phase);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const frame = (now: number) => {
    raf = 0;
    if (still || document.hidden || reduce.matches) return;
    if (now - last >= FRAME_MS) {
      phase += (last ? Math.min(0.1, (now - last) / 1000) : 0) * SPEED;
      last = now;
      draw();
    }
    raf = requestAnimationFrame(frame);
  };
  const start = () => {
    if (!still && !raf && !document.hidden && !reduce.matches) {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  };

  readColors();
  resize();
  draw();
  canvas.dataset.ready = "";
  start();

  // Follow light/dark mode and a club theme that loads after the first paint.
  const themeWatch = new MutationObserver(() => {
    readColors();
    draw();
  });
  themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "style", "class"] });
  const onVisibility = () => start();
  const onMotion = () => {
    draw();
    start();
  };
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", onVisibility);
  reduce.addEventListener("change", onMotion);

  return () => {
    cancelAnimationFrame(raf);
    themeWatch.disconnect();
    window.removeEventListener("resize", resize);
    document.removeEventListener("visibilitychange", onVisibility);
    reduce.removeEventListener("change", onMotion);
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
  };
}

export function AmbientBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    // Wait until the browser is idle, so compiling the shader never competes
    // with the page's own loading and hydration.
    let cleanup: (() => void) | undefined;
    let cancelled = false;
    const begin = () => {
      if (!cancelled) cleanup = setup(canvasRef.current);
    };
    const hasIdle = typeof window.requestIdleCallback === "function";
    const idle = hasIdle ? window.requestIdleCallback(begin, { timeout: 2000 }) : window.setTimeout(begin, 300);
    return () => {
      cancelled = true;
      if (hasIdle) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
      cleanup?.();
    };
  }, []);

  return <canvas ref={canvasRef} className="ambient-canvas" aria-hidden="true" />;
}
