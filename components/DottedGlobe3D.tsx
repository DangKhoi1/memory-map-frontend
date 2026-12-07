"use client";

import { useEffect, useRef } from "react";

interface GlobePoint {
  lat: number;
  lng: number;
  highlight?: boolean;
}

const SAMPLE_POINTS: GlobePoint[] = [
  { lat: 21.0285, lng: 105.8542, highlight: true }, // Hà Nội
  { lat: 16.0544, lng: 108.2022, highlight: true }, // Đà Nẵng
  { lat: 11.9404, lng: 108.4422, highlight: true }, // Đà Lạt
  { lat: 10.7769, lng: 106.7009, highlight: true }, // TP.HCM
  { lat: 9.1527, lng: 105.1961, highlight: true },  // Cà Mau
  { lat: 35.6762, lng: 139.6503 },
  { lat: 37.5665, lng: 126.978 },
  { lat: 1.3521, lng: 103.8198 },
  { lat: 13.7563, lng: 100.5018 },
  { lat: 48.8566, lng: 2.3522 },
];

export function DottedGlobe3D() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = 320;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    // Sinh lưới điểm Fibonacci đều trên mặt cầu 3D
    const dots: Array<{ x: number; y: number; z: number }> = [];
    const totalDots = 240;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < totalDots; i++) {
      const y = 1 - (i / (totalDots - 1)) * 2;
      const radiusAtY = Math.sqrt(1 - y * y);
      const theta = goldenAngle * i;
      dots.push({
        x: Math.cos(theta) * radiusAtY,
        y,
        z: Math.sin(theta) * radiusAtY,
      });
    }

    const toCartesian = (lat: number, lng: number) => {
      const phi = ((90 - lat) * Math.PI) / 180;
      const theta = ((lng + 180) * Math.PI) / 180;
      return {
        x: -Math.sin(phi) * Math.cos(theta),
        y: Math.cos(phi),
        z: Math.sin(phi) * Math.sin(theta),
      };
    };

    const markers = SAMPLE_POINTS.map((p) => ({
      ...toCartesian(p.lat, p.lng),
      highlight: Boolean(p.highlight),
    }));

    let angleY = -2.1; // Hướng mặc định nhìn về Việt Nam
    const tiltX = 0.25;
    let frameId = 0;

    const project = (vx: number, vy: number, vz: number, rotY: number) => {
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const x1 = vx * cosY - vz * sinY;
      const z1 = vx * sinY + vz * cosY;

      const cosX = Math.cos(tiltX);
      const sinX = Math.sin(tiltX);
      const y2 = vy * cosX - z1 * sinX;
      const z2 = vy * sinX + z1 * cosX;

      const r = 124;
      return {
        sx: size / 2 + x1 * r,
        sy: size / 2 - y2 * r,
        z: z2,
      };
    };

    const render = () => {
      ctx.clearRect(0, 0, size, size);

      // Hào quang nhẹ quanh địa cầu
      const grad = ctx.createRadialGradient(size / 2, size / 2, 40, size / 2, size / 2, 145);
      grad.addColorStop(0, "rgba(56, 189, 248, 0.16)");
      grad.addColorStop(1, "rgba(56, 189, 248, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, 145, 0, Math.PI * 2);
      ctx.fill();

      // Vẽ các chấm mặt cầu
      for (const d of dots) {
        const p = project(d.x, d.y, d.z, angleY);
        if (p.z < -0.15) continue;
        const alpha = 0.15 + ((p.z + 1) / 2) * 0.45;
        ctx.fillStyle = `rgba(148, 163, 184, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, p.z > 0.2 ? 1.5 : 1.0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Nối cung đường ký ức giữa các điểm Việt Nam đang hiện mặt trước
      const visibleHighlights = markers
        .filter((m) => m.highlight)
        .map((m) => project(m.x, m.y, m.z, angleY))
        .filter((p) => p.z > 0.05);

      if (visibleHighlights.length > 1) {
        ctx.strokeStyle = "rgba(245, 158, 11, 0.85)";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        visibleHighlights.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        });
        ctx.stroke();
      }

      // Vẽ các điểm ký ức nổi bật
      for (const m of markers) {
        const p = project(m.x, m.y, m.z, angleY);
        if (p.z <= 0) continue;
        ctx.fillStyle = m.highlight ? "#f59e0b" : "#38bdf8";
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, m.highlight ? 3.5 : 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!prefersReducedMotion) {
        angleY += 0.004;
        frameId = window.requestAnimationFrame(render);
      }
    };

    render();
    return () => {
      if (frameId) window.cancelAnimationFrame(frameId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="h-[260px] w-[260px] sm:h-[320px] sm:w-[320px]"
      aria-label="Quả địa cầu ký ức 3D"
    />
  );
}
