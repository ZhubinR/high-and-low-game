"use client";

import { useEffect, useRef } from "react";
import type { ActiveRoundState, PriceTick } from "./types";

interface PriceChartProps {
  ticks: PriceTick[];
  activeRound: ActiveRoundState | null;
}

const VISIBLE_WINDOW_TICKS = 64;
const RIGHT_PADDING_TICKS = 10;

export function PriceChart({ ticks, activeRound }: PriceChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const ticksRef = useRef<PriceTick[]>(ticks);
  const activeRoundRef = useRef<ActiveRoundState | null>(activeRound);
  const displayTickRef = useRef<number>(
    ticks.length > 0 ? ticks[ticks.length - 1].tick : 0
  );
  const yBoundsRef = useRef<{ min: number; max: number } | null>(null);
  const sizeRef = useRef<{ width: number; height: number }>({
    width: 360,
    height: 260,
  });

  useEffect(() => {
    ticksRef.current = ticks;
    if (ticks.length > 0 && displayTickRef.current < ticks[0].tick) {
      displayTickRef.current = ticks[ticks.length - 1].tick;
    }
  }, [ticks]);

  useEffect(() => {
    activeRoundRef.current = activeRound;
  }, [activeRound]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(240, Math.floor(rect.width));
      const height = Math.max(200, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      sizeRef.current = { width, height };
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(container);

    let rafId = 0;
    let lastTime = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.1, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const ctx = canvas.getContext("2d");
      const currentTicks = ticksRef.current;
      const round = activeRoundRef.current;
      const { width, height } = sizeRef.current;

      if (ctx && currentTicks.length > 0) {
        const latestTick = currentTicks[currentTicks.length - 1].tick;
        const diff = latestTick - displayTickRef.current;
        if (diff > 0) {
          const speed = Math.max(4, diff * 4.5);
          displayTickRef.current = Math.min(
            latestTick,
            displayTickRef.current + dt * speed
          );
        } else if (diff < -4) {
          displayTickRef.current = latestTick;
        }

        const displayTick = displayTickRef.current;
        const xMax = displayTick + RIGHT_PADDING_TICKS;
        const xMin = xMax - VISIBLE_WINDOW_TICKS;

        const padLeft = 56;
        const padRight = 14;
        const padTop = 22;
        const padBottom = 24;
        const plotW = Math.max(40, width - padLeft - padRight);
        const plotH = Math.max(40, height - padTop - padBottom);

        const toX = (t: number) =>
          padLeft + ((t - xMin) / (xMax - xMin)) * plotW;

        // Gather visible points up to displayTick
        const visiblePoints: Array<{ tick: number; price: number }> = [];
        let tipPrice = currentTicks[currentTicks.length - 1].price;

        for (let i = 0; i < currentTicks.length; i++) {
          const pt = currentTicks[i];
          if (pt.tick <= displayTick) {
            if (pt.tick >= xMin - 2) {
              visiblePoints.push(pt);
            }
            tipPrice = pt.price;
          } else {
            const prev = currentTicks[i - 1];
            if (prev && pt.tick > prev.tick) {
              const alpha =
                (displayTick - prev.tick) / (pt.tick - prev.tick);
              tipPrice = prev.price + (pt.price - prev.price) * alpha;
            }
            break;
          }
        }

        // Compute Y range smoothly
        let rawMin = tipPrice;
        let rawMax = tipPrice;
        for (const p of visiblePoints) {
          if (p.price < rawMin) rawMin = p.price;
          if (p.price > rawMax) rawMax = p.price;
        }
        if (round) {
          if (round.priceStart < rawMin) rawMin = round.priceStart;
          if (round.priceStart > rawMax) rawMax = round.priceStart;
        }

        const span = Math.max(2.5, rawMax - rawMin);
        const targetMin = rawMin - span * 0.2;
        const targetMax = rawMax + span * 0.2;

        if (!yBoundsRef.current) {
          yBoundsRef.current = { min: targetMin, max: targetMax };
        } else {
          const lerp = Math.min(1, dt * 8);
          yBoundsRef.current.min +=
            (targetMin - yBoundsRef.current.min) * lerp;
          yBoundsRef.current.max +=
            (targetMax - yBoundsRef.current.max) * lerp;
        }

        const yMin = yBoundsRef.current.min;
        const yMax = Math.max(yMin + 1, yBoundsRef.current.max);
        const toY = (price: number) =>
          padTop + (1 - (price - yMin) / (yMax - yMin)) * plotH;

        ctx.clearRect(0, 0, width, height);

        // Background grid lines (4 levels)
        ctx.strokeStyle = "#e8ebe6";
        ctx.lineWidth = 1;
        ctx.fillStyle = "#6b6e6a";
        ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";

        for (let g = 0; g <= 3; g++) {
          const ratio = g / 3;
          const val = yMax - ratio * (yMax - yMin);
          const y = padTop + ratio * plotH;
          ctx.beginPath();
          ctx.moveTo(padLeft, y);
          ctx.lineTo(width - padRight, y);
          ctx.stroke();
          ctx.fillText(val.toFixed(2), padLeft - 8, y);
        }

        // Determine active line color
        let strokeColor = "#0e0f0c";
        let fillTop = "rgba(14, 15, 12, 0.08)";
        if (round) {
          const winning =
            round.direction === "UP"
              ? tipPrice > round.priceStart
              : tipPrice < round.priceStart;
          strokeColor = winning ? "#059669" : "#d03238";
          fillTop = winning
            ? "rgba(5, 150, 105, 0.14)"
            : "rgba(208, 50, 56, 0.12)";
        }

        // Active round horizontal baseline & target vertical line
        if (round) {
          const baseY = toY(round.priceStart);
          ctx.save();
          ctx.setLineDash([5, 5]);
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(padLeft, baseY);
          ctx.lineTo(width - padRight, baseY);
          ctx.stroke();

          if (round.resolveTick >= xMin && round.resolveTick <= xMax) {
            const targetX = toX(round.resolveTick);
            ctx.strokeStyle = "#94a3b8";
            ctx.beginPath();
            ctx.moveTo(targetX, padTop);
            ctx.lineTo(targetX, padTop + plotH);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Price line and area fill
        if (visiblePoints.length > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(padLeft, padTop - 6, plotW, plotH + 12);
          ctx.clip();

          const path = new Path2D();
          const firstX = toX(visiblePoints[0].tick);
          const firstY = toY(visiblePoints[0].price);
          path.moveTo(firstX, firstY);

          for (let i = 1; i < visiblePoints.length; i++) {
            path.lineTo(toX(visiblePoints[i].tick), toY(visiblePoints[i].price));
          }
          const tipX = toX(displayTick);
          const tipY = toY(tipPrice);
          path.lineTo(tipX, tipY);

          // Area gradient
          const fillPath = new Path2D(path);
          fillPath.lineTo(tipX, padTop + plotH);
          fillPath.lineTo(firstX, padTop + plotH);
          fillPath.closePath();

          const grad = ctx.createLinearGradient(0, padTop, 0, padTop + plotH);
          grad.addColorStop(0, fillTop);
          grad.addColorStop(1, "rgba(255, 255, 255, 0)");
          ctx.fillStyle = grad;
          ctx.fill(fillPath);

          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = 2.5;
          ctx.lineJoin = "round";
          ctx.lineCap = "round";
          ctx.stroke(path);
          ctx.restore();

          // Guess origin marker
          if (round && round.guessTick >= xMin && round.guessTick <= xMax) {
            const gx = toX(round.guessTick);
            const gy = toY(round.priceStart);
            ctx.fillStyle = "#ffffff";
            ctx.strokeStyle = strokeColor;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(gx, gy, 4.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }

          // Live tip halo + dot
          ctx.fillStyle = round ? fillTop : "rgba(15, 23, 42, 0.16)";
          ctx.beginPath();
          ctx.arc(tipX, tipY, 8, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = strokeColor;
          ctx.beginPath();
          ctx.arc(tipX, tipY, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  const latestNum = ticks.length > 0 ? ticks[ticks.length - 1].price : null;
  const latestPrice = latestNum !== null ? latestNum.toFixed(2) : "—";
  const roundDelta =
    activeRound && latestNum !== null ? latestNum - activeRound.priceStart : null;
  const isWinningNow =
    activeRound && roundDelta !== null
      ? activeRound.direction === "UP"
        ? roundDelta > 0
        : roundDelta < 0
      : false;

  return (
    <div className="ring-card relative flex h-full min-h-[250px] w-full flex-col rounded-3xl bg-white p-3.5 sm:min-h-[310px] sm:p-4">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-[#454745]">
            نمودار زنده قیمت
          </span>
          <span className="rounded-full bg-[#f4f5f1] px-2.5 py-0.5 text-[11px] font-medium text-[#454745]">
            قانون: ثابت‌ماندن قیمت (تساوی) = غلط
          </span>
        </div>
        <div className="flex items-center gap-2">
          {roundDelta !== null ? (
            <span
              dir="ltr"
              className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums ${
                isWinningNow
                  ? "bg-[#e2f6d5] text-[#054d28]"
                  : "bg-[#fef2f2] text-[#d03238]"
              }`}
            >
              {roundDelta > 0 ? `+${roundDelta.toFixed(2)}` : roundDelta.toFixed(2)}
            </span>
          ) : null}
          <span className="rounded-full bg-[#f4f5f1] px-3 py-0.5 font-mono text-sm font-extrabold tabular-nums text-[#0e0f0c]">
            {latestPrice}
          </span>
        </div>
      </div>
      <div ref={containerRef} className="relative flex-1 w-full">
        <canvas ref={canvasRef} className="block h-full w-full" />
      </div>
    </div>
  );
}
