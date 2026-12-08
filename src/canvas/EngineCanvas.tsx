import React, { useEffect, useImperativeHandle, useRef, useState } from "react";
import { Maximize2, Minus, Plus } from "lucide-react";
import { drawDotGrid, drawTooltip, findHitbox, Hitbox } from "./primitives";
import { ViewTransform } from "./types";

export interface EngineCanvasProps {
  onRenderFrame: (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    vt: ViewTransform,
    nowMs: number
  ) => Hitbox[];
  onHitClick?: (hitbox: Hitbox, event: React.MouseEvent<HTMLCanvasElement>) => void;
}

export interface EngineCanvasHandle {
  resetView: () => void;
  zoomBy: (factor: number) => void;
}

export const EngineCanvas = React.forwardRef<EngineCanvasHandle, EngineCanvasProps>(
  ({ onRenderFrame, onHitClick }, ref) => {
    const stageRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const renderFrameRef = useRef(onRenderFrame);
    renderFrameRef.current = onRenderFrame;

    const hitboxesRef = useRef<Hitbox[]>([]);
    const hoverPosRef = useRef<{ x: number; y: number } | null>(null);
    const viewRef = useRef<ViewTransform>({ panX: 0, panY: 0, zoom: 1 });
    const dragRef = useRef<{
      active: boolean;
      moved: boolean;
      startX: number;
      startY: number;
      origPanX: number;
      origPanY: number;
    } | null>(null);

    const [zoomPct, setZoomPct] = useState(100);
    const [isHoveringHit, setIsHoveringHit] = useState(false);

    useImperativeHandle(ref, () => ({
      resetView: () => {
        viewRef.current = { panX: 0, panY: 0, zoom: 1 };
        setZoomPct(100);
      },
      zoomBy: (factor: number) => {
        const nextZoom = Math.max(0.55, Math.min(2.2, viewRef.current.zoom * factor));
        viewRef.current.zoom = nextZoom;
        setZoomPct(Math.round(nextZoom * 100));
      },
    }));

    useEffect(() => {
      const canvas = canvasRef.current;
      const stage = stageRef.current;
      if (!canvas || !stage) return;

      let rafId = 0;
      let width = stage.clientWidth || 640;
      let height = stage.clientHeight || 540;

      const resize = () => {
        if (!stage || !canvas) return;
        const dpr = Math.min(2.5, window.devicePixelRatio || 1);
        width = Math.max(200, stage.clientWidth);
        height = Math.max(200, stage.clientHeight);
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
      };

      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(stage);

      const tick = (nowMs: number) => {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const dpr = canvas.width / Math.max(1, width);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, width, height);

          const vt = viewRef.current;
          drawDotGrid(ctx, width, height, vt.panX, vt.panY, vt.zoom);

          hitboxesRef.current = renderFrameRef.current(ctx, width, height, vt, nowMs);

          const hp = hoverPosRef.current;
          if (hp) {
            const hit = findHitbox(hitboxesRef.current, hp.x, hp.y);
            if (hit) {
              drawTooltip(ctx, width, height, hp.x, hp.y, hit);
            }
          }
        }
        rafId = requestAnimationFrame(tick);
      };

      rafId = requestAnimationFrame(tick);
      return () => {
        cancelAnimationFrame(rafId);
        ro.disconnect();
      };
    }, []);

    const getLocalXY = (e: React.MouseEvent<HTMLCanvasElement>): { x: number; y: number } => {
      const rect = e.currentTarget.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (e.button !== 0) return;
      const { x, y } = getLocalXY(e);
      dragRef.current = {
        active: true,
        moved: false,
        startX: x,
        startY: y,
        origPanX: viewRef.current.panX,
        origPanY: viewRef.current.panY,
      };
    };

    const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
      const { x, y } = getLocalXY(e);
      hoverPosRef.current = { x, y };

      if (dragRef.current?.active) {
        const dx = x - dragRef.current.startX;
        const dy = y - dragRef.current.startY;
        if (Math.hypot(dx, dy) > 4) {
          dragRef.current.moved = true;
          viewRef.current.panX = dragRef.current.origPanX + dx;
          viewRef.current.panY = dragRef.current.origPanY + dy;
        }
      }

      const hit = findHitbox(hitboxesRef.current, x, y);
      setIsHoveringHit(Boolean(hit));
    };

    const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
      const wasMoved = dragRef.current?.moved ?? false;
      dragRef.current = null;
      if (!wasMoved) {
        const { x, y } = getLocalXY(e);
        const hit = findHitbox(hitboxesRef.current, x, y);
        if (hit && onHitClick) {
          onHitClick(hit, e);
        }
      }
    };

    const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.09 : 0.92;
      const nextZoom = Math.max(0.55, Math.min(2.2, viewRef.current.zoom * factor));
      viewRef.current.zoom = nextZoom;
      setZoomPct(Math.round(nextZoom * 100));
    };

    return (
      <div className="canvas-stage" ref={stageRef}>
        <canvas
          ref={canvasRef}
          style={{
            cursor: dragRef.current?.moved ? "grabbing" : isHoveringHit ? "pointer" : "grab",
          }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={() => {
            hoverPosRef.current = null;
            dragRef.current = null;
            setIsHoveringHit(false);
          }}
          onDoubleClick={() => {
            viewRef.current = { panX: 0, panY: 0, zoom: 1 };
            setZoomPct(100);
          }}
          onWheel={handleWheel}
        />

        <div className="canvas-controls" title="Canvas Viewport Controls">
          <button
            type="button"
            className="canvas-ctrl-btn"
            title="Zoom Out"
            onClick={() => {
              const nz = Math.max(0.55, viewRef.current.zoom * 0.88);
              viewRef.current.zoom = nz;
              setZoomPct(Math.round(nz * 100));
            }}
          >
            <Minus size={14} />
          </button>
          <span
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: 10.5,
              color: "#CBD5E1",
              padding: "0 4px",
              minWidth: 40,
              textAlign: "center",
            }}
          >
            {zoomPct}%
          </span>
          <button
            type="button"
            className="canvas-ctrl-btn"
            title="Zoom In"
            onClick={() => {
              const nz = Math.min(2.2, viewRef.current.zoom * 1.14);
              viewRef.current.zoom = nz;
              setZoomPct(Math.round(nz * 100));
            }}
          >
            <Plus size={14} />
          </button>
          <button
            type="button"
            className="canvas-ctrl-btn"
            title="Fit & Reset Pan/Zoom (or Double-Click Canvas)"
            onClick={() => {
              viewRef.current = { panX: 0, panY: 0, zoom: 1 };
              setZoomPct(100);
            }}
          >
            <Maximize2 size={13} />
          </button>
        </div>
      </div>
    );
  }
);
EngineCanvas.displayName = "EngineCanvas";
