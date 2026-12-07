"use client";

import { useEffect, useRef } from "react";

export function getLightIndexFromHour(hour: number): number {
  if (hour < 5) return 3;
  if (hour < 9) return 0;
  if (hour < 17) return 1;
  if (hour < 21) return 2;
  return 3;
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
  vec3 sunLight =
    pal.sunTint * (
      disc * 2.4 +
      tightGlare * 1.1 +
      wideGlare * 0.34 +
      broadWarmth * 0.14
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

  float sunAzimuth = u_pointerX * 0.08;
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
      float speed = sqrt(freq) * 1.55;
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
  float grain = (hash12(gl_FragCoord.xy + fract(u_time * 13.7) * 512.0) - 0.5) * 0.07;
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

export function SeaAtmosphereCanvas({
  lightTarget,
  swell = 0.55,
  className = "",
}: {
  lightTarget?: number;
  swell?: number;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const initialIdx = lightTarget ?? 1;
  const targetLightRef = useRef<number>(initialIdx);
  const currentLightRef = useRef<number>(initialIdx);
  const swellRef = useRef<number>(swell);
  const pointerTargetRef = useRef<number>(0);
  const pointerCurrentRef = useRef<number>(0);
  const reducedMotionRef = useRef<boolean>(false);
  const drawFrameRef = useRef<((nowMs: number) => void) | null>(null);

  useEffect(() => {
    if (lightTarget !== undefined) {
      targetLightRef.current = lightTarget;
      if (reducedMotionRef.current) {
        currentLightRef.current = lightTarget;
        drawFrameRef.current?.(performance.now());
      }
    } else {
      const hourIdx = getLightIndexFromHour(new Date().getHours());
      targetLightRef.current = hourIdx;
      currentLightRef.current = hourIdx;
    }
  }, [lightTarget]);

  useEffect(() => {
    swellRef.current = swell;
    if (reducedMotionRef.current) {
      drawFrameRef.current?.(performance.now());
    }
  }, [swell]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = mq.matches;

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

      const lightDiff = targetLightRef.current - currentLightRef.current;
      if (Math.abs(lightDiff) > 0.0005) {
        currentLightRef.current += lightDiff * Math.min(1, dt * 3.2);
      } else {
        currentLightRef.current = targetLightRef.current;
      }

      pointerCurrentRef.current +=
        (pointerTargetRef.current - pointerCurrentRef.current) * Math.min(1, dt * 4.0);

      const shaderTime = reducedMotionRef.current ? 4.2 : (nowMs - startNow) / 1000;

      gl.useProgram(program);
      gl.uniform2f(uResolution, canvas.width, canvas.height);
      gl.uniform1f(uTime, shaderTime);
      gl.uniform1f(uSwell, swellRef.current);
      gl.uniform1f(uLight, currentLightRef.current);
      gl.uniform1f(uPointerX, pointerCurrentRef.current);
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

    const onMotionChange = () => {
      reducedMotionRef.current = mq.matches;
      if (mq.matches) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        renderFrame(performance.now());
      } else {
        startLoop();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    mq.addEventListener("change", onMotionChange);
    startLoop();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      mq.removeEventListener("change", onMotionChange);
      drawFrameRef.current = null;
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteBuffer(buffer);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 h-full w-full ${className}`}
    />
  );
}
