"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import "./brine.css";

type LightMode = "dawn" | "day" | "dusk" | "night";

const LIGHT_MODES: { value: LightMode; label: string; index: number }[] = [
  { value: "dawn", label: "Dawn", index: 0 },
  { value: "day", label: "Day", index: 1 },
  { value: "dusk", label: "Dusk", index: 2 },
  { value: "night", label: "Night", index: 3 },
];

const INITIAL_COUNT = 2480;
const TIDE_CYCLE_MS = (12 * 60 + 25) * 60 * 1000;
const HEADLINE_WORDS = ["Know", "the", "water", "before", "you", "get", "in."];

function getInitialLightFromClock(): LightMode {
  const hour = new Date().getHours();
  if (hour < 5) return "night";
  if (hour < 9) return "dawn";
  if (hour < 17) return "day";
  if (hour < 21) return "dusk";
  return "night";
}

function getHighWaterCountdown(nowMs: number): string {
  const remainingMs = TIDE_CYCLE_MS - (nowMs % TIDE_CYCLE_MS);
  const totalMinutes = Math.max(1, Math.round(remainingMs / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `High water in ${hours} h ${mins} min`;
}

function formatNumber(n: number): string {
  return n.toLocaleString("en-US");
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

const VERTEX_SHADER = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float u_swell;
uniform float u_light;
uniform float u_pointerX;
uniform float u_flare;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

struct Palette {
  vec3 zenith;
  vec3 horizon;
  vec3 deepWater;
  vec3 sunTint;
  float sunElev;
};

Palette getPalette(int idx) {
  if (idx == 0) {
    return Palette(
      vec3(0.15, 0.25, 0.56),
      vec3(1.00, 0.72, 0.60),
      vec3(0.024, 0.075, 0.145),
      vec3(1.00, 0.84, 0.68),
      0.072
    );
  }
  if (idx == 1) {
    return Palette(
      vec3(0.14, 0.42, 0.78),
      vec3(0.76, 0.87, 0.96),
      vec3(0.018, 0.105, 0.200),
      vec3(1.00, 0.97, 0.90),
      0.340
    );
  }
  if (idx == 2) {
    return Palette(
      vec3(0.17, 0.12, 0.34),
      vec3(1.00, 0.46, 0.26),
      vec3(0.025, 0.045, 0.110),
      vec3(1.00, 0.62, 0.36),
      0.024
    );
  }
  return Palette(
    vec3(0.015, 0.025, 0.060),
    vec3(0.040, 0.090, 0.190),
    vec3(0.008, 0.018, 0.040),
    vec3(0.82, 0.89, 1.00),
    0.230
  );
}

Palette blendPalette(float light) {
  float clamped = clamp(light, 0.0, 3.0);
  int i0 = int(floor(clamped));
  int i1 = int(min(3.0, float(i0) + 1.0));
  float f = fract(clamped);
  Palette a = getPalette(i0);
  Palette b = getPalette(i1);
  return Palette(
    mix(a.zenith, b.zenith, f),
    mix(a.horizon, b.horizon, f),
    mix(a.deepWater, b.deepWater, f),
    mix(a.sunTint, b.sunTint, f),
    mix(a.sunElev, b.sunElev, f)
  );
}

float starsLayer(vec3 dir, float time) {
  if (dir.y <= 0.005) return 0.0;
  vec2 uv = vec2(atan(dir.x, -dir.z), asin(clamp(dir.y, -1.0, 1.0))) * 95.0;
  vec2 id = floor(uv);
  vec2 gv = fract(uv) - 0.5;
  vec2 rnd = hash22(id);
  if (rnd.x < 0.86) return 0.0;
  vec2 pos = (rnd - 0.5) * 0.65;
  float d = length(gv - pos);
  float radius = mix(0.04, 0.11, fract(rnd.y * 17.3));
  float star = smoothstep(radius, 0.0, d);
  float twinkle = 0.78 + 0.22 * sin(time * (1.2 + rnd.y * 2.5) + rnd.x * 40.0);
  float horizonMask = smoothstep(0.015, 0.24, dir.y);
  return star * twinkle * horizonMask;
}

vec3 getSky(vec3 dir, Palette pal, vec3 sunDir, float nightMix, float includeStars) {
  float y = max(dir.y, 0.0);
  vec3 sky = mix(pal.horizon, pal.zenith, 1.0 - exp(-3.2 * y));

  float sunDot = max(dot(dir, sunDir), 0.0);
  float disc = smoothstep(0.99945, 0.99975, sunDot);
  float tightGlare = pow(sunDot, 420.0);
  float wideGlare = pow(sunDot, 40.0);
  float broadWarmth = pow(sunDot, 6.0);

  float bodyStrength = mix(1.0, 0.5, nightMix);
  float flare = u_flare;

  vec3 sunLight =
    pal.sunTint * (
      disc * (2.6 + flare * 0.8) +
      tightGlare * (1.15 + flare * 1.1) +
      wideGlare * (0.34 + flare * 0.45) +
      broadWarmth * (0.14 + flare * 0.22)
    ) * bodyStrength;

  sky += sunLight;

  if (includeStars > 0.5 && nightMix > 0.01) {
    float stars = starsLayer(dir, u_time) * nightMix;
    sky += vec3(0.88, 0.93, 1.0) * stars * 0.95;
  }

  return sky;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / u_resolution.y;
  float horizon = u_resolution.y > u_resolution.x ? -0.20 : -0.13;
  vec3 ray = normalize(vec3(uv.x, uv.y - horizon, -1.4));

  Palette pal = blendPalette(u_light);
  float nightMix = smoothstep(2.0, 3.0, u_light);

  float sunAzimuth = u_pointerX * 0.09;
  vec3 sunDir = normalize(vec3(sin(sunAzimuth), pal.sunElev, -cos(sunAzimuth)));

  vec3 col;

  if (ray.y >= 0.0) {
    col = getSky(ray, pal, sunDir, nightMix, 1.0);
  } else {
    float t = 1.1 / -ray.y;
    vec2 p = ray.xz * t;

    vec2 dir = vec2(0.8, 0.6);
    float freq = 1.25;
    float amp = 1.0;
    mat2 rot = mat2(0.41759, -0.90863, 0.90863, 0.41759);
    vec2 slope = vec2(0.0);

    for (int i = 0; i < 7; i++) {
      float speed = sqrt(freq) * 1.65;
      float phase = dot(p, dir) * freq + u_time * speed;
      float wave = exp(sin(phase) - 1.0);
      float d = wave * cos(phase) * freq;
      float fade = 1.0 / (1.0 + 0.014 * t * freq);

      slope += dir * (d * amp * fade);
      p += dir * (wave * amp * 0.12);

      dir = rot * dir;
      freq *= 1.72;
      amp *= 0.62;
    }

    vec3 n = normalize(vec3(-slope.x, 1.0 / (0.22 + 1.5 * u_swell), -slope.y));
    vec3 v = -ray;
    float ndotv = max(dot(n, v), 0.0);
    float fresnel = 0.03 + 0.97 * pow(1.0 - ndotv, 5.0);

    vec3 refl = reflect(ray, n);
    refl.y = max(refl.y, 0.002);

    vec3 reflectedSky = getSky(refl, pal, sunDir, nightMix, 0.0);
    vec3 waterCol = mix(pal.deepWater, reflectedSky, fresnel);

    float haze = 1.0 - exp(-0.0075 * t);
    col = mix(waterCol, pal.horizon, haze);
  }

  col = col / (1.0 + 0.32 * col);
  float grain = (hash12(gl_FragCoord.xy + fract(u_time * 13.7) * 512.0) - 0.5) * 0.09;
  col = clamp(col + grain, 0.0, 1.0);

  gl_FragColor = vec4(col, 1.0);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export default function BrineWaitlistPage() {
  const emailId = useId();
  const statusId = useId();
  const swellId = useId();
  const lightGroupId = useId();

  const [light, setLight] = useState<LightMode>("day");
  const [swell, setSwell] = useState<number>(0.6);
  const [waitlistCount, setWaitlistCount] = useState<number>(INITIAL_COUNT);
  const [highWaterText, setHighWaterText] = useState<string>("High water in 5 h 4 min");

  const [email, setEmail] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedNumber, setSubmittedNumber] = useState<number | null>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const confirmRef = useRef<HTMLDivElement | null>(null);

  const targetLightRef = useRef<number>(1);
  const currentLightRef = useRef<number>(1);
  const swellRef = useRef<number>(0.6);
  const pointerTargetRef = useRef<number>(0);
  const pointerCurrentRef = useRef<number>(0);
  const flareStartRef = useRef<number>(-1);
  const reducedMotionRef = useRef<boolean>(false);
  const drawFrameRef = useRef<((nowMs: number) => void) | null>(null);

  // Set opening light from visitor's local clock and start real-clock high water countdown
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      const initialLight = getInitialLightFromClock();
      const initialIdx = LIGHT_MODES.find((m) => m.value === initialLight)?.index ?? 1;
      setLight(initialLight);
      targetLightRef.current = initialIdx;
      currentLightRef.current = initialIdx;
      setHighWaterText(getHighWaterCountdown(Date.now()));
    });
    const tideTimer = window.setInterval(() => {
      setHighWaterText(getHighWaterCountdown(Date.now()));
    }, 30000);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearInterval(tideTimer);
    };
  }, []);

  // Track prefers-reduced-motion
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      reducedMotionRef.current = mq.matches;
      setReducedMotion(mq.matches);
    };
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // Waitlist counter rises by 1 every 9 seconds while visible (unless reduced motion)
  useEffect(() => {
    if (reducedMotion || submittedNumber !== null) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        setWaitlistCount((c) => c + 1);
      }
    }, 9000);
    return () => window.clearInterval(timer);
  }, [reducedMotion, submittedNumber]);

  // Sync swell & light changes to shader refs and redraw immediately if reduced-motion
  useEffect(() => {
    swellRef.current = swell;
    if (reducedMotionRef.current && drawFrameRef.current) {
      drawFrameRef.current(performance.now());
    }
  }, [swell]);

  useEffect(() => {
    const idx = LIGHT_MODES.find((m) => m.value === light)?.index ?? 1;
    targetLightRef.current = idx;
    if (reducedMotionRef.current) {
      currentLightRef.current = idx;
      drawFrameRef.current?.(performance.now());
    }
  }, [light]);

  // WebGL setup and render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      powerPreference: "high-performance",
    });
    if (!gl) return;

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const aPos = gl.getAttribLocation(program, "a_pos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uResolution = gl.getUniformLocation(program, "u_resolution");
    const uTime = gl.getUniformLocation(program, "u_time");
    const uSwell = gl.getUniformLocation(program, "u_swell");
    const uLight = gl.getUniformLocation(program, "u_light");
    const uPointerX = gl.getUniformLocation(program, "u_pointerX");
    const uFlare = gl.getUniformLocation(program, "u_flare");

    let dprScale = Math.min(window.devicePixelRatio || 1, 1.5);
    let slowFrames = 0;

    const resize = () => {
      const w = Math.max(1, Math.floor(window.innerWidth * dprScale));
      const h = Math.max(1, Math.floor(window.innerHeight * dprScale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
    };

    resize();
    window.addEventListener("resize", resize);

    const onPointerMove = (e: PointerEvent) => {
      if (window.innerWidth <= 0) return;
      pointerTargetRef.current = (e.clientX / window.innerWidth) * 2 - 1;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    let rafId = 0;
    let lastNow = performance.now();
    const startNow = lastNow;

    const renderFrame = (nowMs: number) => {
      const dt = Math.min(0.1, Math.max(0.001, (nowMs - lastNow) / 1000));
      const frameMs = nowMs - lastNow;
      lastNow = nowMs;

      if (!reducedMotionRef.current) {
        if (frameMs > 28) {
          slowFrames++;
          if (slowFrames >= 6 && dprScale > 0.75) {
            dprScale = Math.max(0.75, dprScale - 0.2);
            slowFrames = 0;
            resize();
          }
        } else {
          slowFrames = 0;
        }
      }

      // Ease light over ~1 second
      const lightDiff = targetLightRef.current - currentLightRef.current;
      if (Math.abs(lightDiff) > 0.0005) {
        currentLightRef.current += lightDiff * Math.min(1, dt * 3.4);
      } else {
        currentLightRef.current = targetLightRef.current;
      }

      // Ease pointer bearing
      pointerCurrentRef.current +=
        (pointerTargetRef.current - pointerCurrentRef.current) * Math.min(1, dt * 4.0);

      // Slow sun flare after valid email submit
      let flare = 0;
      if (!reducedMotionRef.current && flareStartRef.current >= 0) {
        const elapsed = (nowMs - flareStartRef.current) / 1000;
        if (elapsed < 2.8) {
          flare = Math.sin((elapsed / 2.8) * Math.PI) * Math.pow(1 - elapsed / 2.8, 0.45);
        } else {
          flareStartRef.current = -1;
        }
      }

      const shaderTime = reducedMotionRef.current ? 4.2 : (nowMs - startNow) / 1000;

      gl.useProgram(program);
      gl.uniform2f(uResolution, canvas.width, canvas.height);
      gl.uniform1f(uTime, shaderTime);
      gl.uniform1f(uSwell, swellRef.current);
      gl.uniform1f(uLight, currentLightRef.current);
      gl.uniform1f(uPointerX, pointerCurrentRef.current);
      gl.uniform1f(uFlare, flare);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    drawFrameRef.current = renderFrame;

    const tick = (nowMs: number) => {
      if (document.visibilityState === "hidden" || reducedMotionRef.current) {
        rafId = 0;
        return;
      }
      renderFrame(nowMs);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (reducedMotionRef.current) {
        renderFrame(performance.now());
        return;
      }
      if (!rafId && document.visibilityState === "visible") {
        lastNow = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        startLoop();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    startLoop();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      drawFrameRef.current = null;
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteBuffer(buffer);
    };
  }, []);

  const handleEmailChange = useCallback((value: string) => {
    setEmail(value);
    setErrorMsg(null);
  }, []);

  const handleSubmit = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      const trimmed = email.trim();
      if (!trimmed) {
        setErrorMsg("Type your email address first.");
        inputRef.current?.focus();
        return;
      }
      if (!isValidEmail(trimmed)) {
        setErrorMsg("That does not look like an email address. Check for a typo.");
        inputRef.current?.focus();
        return;
      }

      const assigned = waitlistCount + 1;
      setWaitlistCount(assigned);
      setErrorMsg(null);
      setSubmittedNumber(assigned);
      if (!reducedMotionRef.current) {
        flareStartRef.current = performance.now();
      }
    },
    [email, waitlistCount]
  );

  useEffect(() => {
    if (submittedNumber !== null) {
      confirmRef.current?.focus();
    }
  }, [submittedNumber]);

  const statusText = useMemo(() => {
    if (errorMsg) return errorMsg;
    return `${formatNumber(waitlistCount)} swimmers are waiting. One email, when it is ready.`;
  }, [errorMsg, waitlistCount]);

  return (
    <main className="brine-root">
      <div className="brine-fallback" data-light={light} aria-hidden="true" />
      <canvas ref={canvasRef} className="brine-canvas" aria-hidden="true" />

      {/* Row 1: Top Bar */}
      <header className="brine-bar brine-settle" style={{ "--settle-delay": "40ms" } as React.CSSProperties}>
        <div className="brine-brand">Brine</div>
        <div className="brine-glass brine-readings">
          <span>{highWaterText}</span>
          <span className="brine-reading-sep" aria-hidden="true">
            ·
          </span>
          <span className="brine-reading-secondary">Sea 11.4 °C</span>
          <span className="brine-reading-sep" aria-hidden="true">
            ·
          </span>
          <span className="brine-reading-secondary">Wind 9 kn SW</span>
        </div>
      </header>

      {/* Row 2: Copy & Waitlist Form */}
      <section className="brine-copy-wrap">
        <h1 className="brine-h1">
          {HEADLINE_WORDS.map((word, idx) => (
            <span key={`${word}-${idx}`}>
              <span className="brine-word-clip">
                <span
                  className="brine-word"
                  style={{ "--word-delay": `${idx * 48}ms` } as React.CSSProperties}
                >
                  {word}
                </span>
              </span>
              {idx < HEADLINE_WORDS.length - 1 ? " " : ""}
            </span>
          ))}
        </h1>

        <p className="brine-lead brine-settle" style={{ "--settle-delay": "160ms" } as React.CSSProperties}>
          Tide, swell, temperature and sewage alerts for 1,200 swimming spots around the British and
          Irish coast, on one calm screen. Arriving in spring 2027.
        </p>

        <div className="brine-form-area brine-settle" style={{ "--settle-delay": "240ms" } as React.CSSProperties}>
          {submittedNumber === null ? (
            <form onSubmit={handleSubmit} noValidate>
              <div className="brine-glass brine-form-pill" data-invalid={errorMsg ? "true" : "false"}>
                <label htmlFor={emailId} className="brine-sr-only">
                  Email address
                </label>
                <input
                  ref={inputRef}
                  id={emailId}
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => handleEmailChange(e.target.value)}
                  aria-describedby={statusId}
                  aria-invalid={errorMsg ? "true" : "false"}
                  className="brine-input"
                />
                <button type="submit" className="brine-submit">
                  Join the list
                </button>
              </div>
              <p id={statusId} role="status" aria-live="polite" className="brine-status">
                {statusText}
              </p>
            </form>
          ) : (
            <div
              ref={confirmRef}
              tabIndex={-1}
              role="status"
              aria-live="polite"
              className="brine-glass brine-confirm"
            >
              <p className="brine-confirm-title">
                You are number {formatNumber(submittedNumber)}.
              </p>
              <p className="brine-confirm-body">
                We will write once, on the morning it launches. Until then, mind the tide.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Row 3: Bottom Controls */}
      <footer
        className="brine-controls brine-settle"
        style={{ "--settle-delay": "300ms" } as React.CSSProperties}
      >
        <div className="brine-glass brine-dock">
          <label htmlFor={swellId} className="brine-dock-label">
            Swell
          </label>
          <input
            id={swellId}
            name="swell"
            type="range"
            min="0.2"
            max="2.5"
            step="0.1"
            value={swell}
            onChange={(e) => setSwell(parseFloat(e.target.value))}
            aria-valuetext={`${swell.toFixed(1)} m`}
            className="brine-range"
          />
          <span className="brine-range-val">{swell.toFixed(1)} m</span>
        </div>

        <div className="brine-glass brine-dock">
          <span id={lightGroupId} className="brine-dock-label">
            Light
          </span>
          <div className="brine-light-switch" role="radiogroup" aria-labelledby={lightGroupId}>
            <span className="brine-light-thumb" aria-hidden="true" />
            {LIGHT_MODES.map((mode) => (
              <label key={mode.value} className="brine-light-option">
                <input
                  type="radio"
                  name="brine-light"
                  value={mode.value}
                  checked={light === mode.value}
                  onChange={() => setLight(mode.value)}
                  className="brine-light-radio"
                />
                <span>{mode.label}</span>
              </label>
            ))}
          </div>
        </div>
      </footer>
    </main>
  );
}
