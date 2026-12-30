"use client";

import { useHeroDeck, useHeroScene } from "@/components/hero/deck";
import { useSelectingCubeContext } from "@/contexts/selectingCubeContext";
import { useWorksContext } from "@/contexts/worksContext";
import { lightenHex } from "@/lib/sketch/colorChanger";
import type { Collider, RigidBody } from "@dimforge/rapier2d-compat";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type WorkClickEvent = { type: "work_click"; workId: string; seq: number };
type Box = { workId: string; body: RigidBody; collider: Collider };
type Appearance = { color: string; thumbnailUrl?: string };

const MAX_BOXES = 30;
const DEFAULT_COLOR = "#6dd3ce";
const SCALE = 80;
const STEP = 1 / 60;
const randomInRange = (min: number, max: number) =>
  min + Math.random() * (max - min);

export default function RealtimeWorld() {
  const { isCurrent } = useHeroScene();
  const { isTransitioning } = useHeroDeck();
  const { works } = useWorksContext();
  const { setSelectingCubeId, emitCubeClick } = useSelectingCubeContext();
  const isLock = useSearchParams().get("lock") === "true";
  const [isSpawnEnded, setIsSpawnEnded] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const [isDocumentVisible, setIsDocumentVisible] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const spawnRef = useRef<((workId: string) => void) | null>(null);
  const pendingSpawnsRef = useRef<string[]>([]);
  const syncAnimationRef = useRef<() => void>(() => {});
  const activeRef = useRef(false);
  const appearanceRef = useRef(new Map<string, Appearance>());
  const isActive =
    isVisible && isDocumentVisible && (isCurrent || isTransitioning);

  const appearanceMap = useMemo(() => {
    const map = new Map<string, Appearance>();
    works.forEach((work) =>
      map.set(work.id, {
        color: lightenHex(work.accent_color, 0.1),
        thumbnailUrl: work.thumbnail_image_id
          ? `/api/images/${encodeURIComponent(work.thumbnail_image_id)}/raw`
          : undefined,
      }),
    );
    return map;
  }, [works]);

  useEffect(() => {
    appearanceRef.current = appearanceMap;
  }, [appearanceMap]);
  useEffect(() => {
    activeRef.current = isActive;
    syncAnimationRef.current();
  }, [isActive]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !container || !context) return;

    let disposed = false;
    let cleanupScene = () => {};
    void import("@dimforge/rapier2d-compat")
      .then(async (RAPIER) => {
        await RAPIER.init();
        if (disposed) return;

        const world = new RAPIER.World({ x: 0, y: -4.9 });
        world.timestep = STEP;
        const boxes: Box[] = [];
        const boundaries: Collider[] = [];
        const images = new Map<string, HTMLImageElement>();
        let width = 0;
        let height = 0;
        let boxSize = 1;
        let pointer: { x: number; y: number } | null = null;
        let hovered: Box | null = null;
        let frameId: number | null = null;
        let previousTime: number | null = null;
        let accumulator = 0;

        const setHovered = (box: Box | null) => {
          if (hovered === box) return;
          hovered = box;
          canvas.style.cursor = box ? "pointer" : "auto";
          setSelectingCubeId(box?.workId ?? null);
        };
        const hitTest = () => {
          if (!pointer) return null;
          for (let i = boxes.length - 1; i >= 0; i--) {
            const box = boxes[i];
            const position = box.body.translation();
            const dx = pointer.x - position.x;
            const dy = pointer.y - position.y;
            const angle = box.body.rotation();
            const x = dx * Math.cos(angle) + dy * Math.sin(angle);
            const y = -dx * Math.sin(angle) + dy * Math.cos(angle);
            if (Math.abs(x) <= boxSize / 2 && Math.abs(y) <= boxSize / 2)
              return box;
          }
          return null;
        };
        const draw = () => {
          const dpr = canvas.width / (width || 1);
          context.setTransform(dpr, 0, 0, dpr, 0, 0);
          context.clearRect(0, 0, width, height);
          for (const box of boxes) {
            const position = box.body.translation();
            const size = boxSize * SCALE;
            const appearance = appearanceRef.current.get(box.workId);
            context.save();
            context.translate(
              width / 2 + position.x * SCALE,
              height / 2 - position.y * SCALE,
            );
            context.rotate(-box.body.rotation());
            context.fillStyle =
              appearance?.color ?? lightenHex(DEFAULT_COLOR, 0.1);
            context.fillRect(-size / 2, -size / 2, size, size);
            const url = appearance?.thumbnailUrl;
            if (box === hovered && url) {
              let image = images.get(url);
              if (!image) {
                image = new Image();
                image.onload = () => {
                  if (!disposed) draw();
                };
                image.src = url;
                images.set(url, image);
              }
              if (image.complete && image.naturalWidth > 0) {
                context.drawImage(image, -size / 2, -size / 2, size, size);
              }
            }
            context.restore();
          }
        };
        const resize = () => {
          const rect = container.getBoundingClientRect();
          width = rect.width;
          height = rect.height;
          if (!width || !height) return;
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          canvas.width = Math.round(width * dpr);
          canvas.height = Math.round(height * dpr);
          const worldWidth = width / SCALE;
          const worldHeight = height / SCALE;
          boxSize = Math.min(1, Math.max(0.5, worldWidth / 10));
          const thickness = boxSize * 0.6;
          const floorY = -worldHeight / 2 + 24 / SCALE;
          const triangleSize =
            (window.matchMedia("(min-width: 768px)").matches ? 300 : 200) /
            SCALE;
          for (const collider of boundaries)
            world.removeCollider(collider, true);
          boundaries.length = 0;
          const addBoundary = (desc: ColliderDesc) => {
            boundaries.push(
              world.createCollider(desc.setFriction(0).setRestitution(0.7)),
            );
          };
          type ColliderDesc = InstanceType<typeof RAPIER.ColliderDesc>;
          addBoundary(
            RAPIER.ColliderDesc.cuboid(
              worldWidth / 2,
              thickness / 2,
            ).setTranslation(0, floorY - thickness / 2),
          );
          addBoundary(
            RAPIER.ColliderDesc.cuboid(
              thickness / 2,
              worldHeight / 2,
            ).setTranslation(-worldWidth / 2 - thickness / 2, 0),
          );
          addBoundary(
            RAPIER.ColliderDesc.cuboid(
              thickness / 2,
              worldHeight / 2,
            ).setTranslation(worldWidth / 2 + thickness / 2, 0),
          );
          const triangle = RAPIER.ColliderDesc.convexHull(
            new Float32Array([0, 0, -triangleSize, 0, 0, triangleSize]),
          );
          if (triangle)
            addBoundary(triangle.setTranslation(worldWidth / 2, floorY));
          for (const box of boxes)
            box.collider.setHalfExtents({ x: boxSize / 2, y: boxSize / 2 });
          setHovered(hitTest());
          draw();
          for (const workId of pendingSpawnsRef.current.splice(0))
            spawn(workId);
        };
        const spawn = (workId: string) => {
          if (boxes.length >= MAX_BOXES) return;
          if (!width || !height) {
            if (pendingSpawnsRef.current.length < MAX_BOXES)
              pendingSpawnsRef.current.push(workId);
            return;
          }
          const angle = (randomInRange(200, 255) * Math.PI) / 180;
          const speed = Math.max(10, boxSize * randomInRange(18, 26));
          const body = world.createRigidBody(
            RAPIER.RigidBodyDesc.dynamic()
              .setTranslation(
                width / SCALE / 2 -
                  boxSize * 1.2 +
                  randomInRange(-boxSize * 0.4, boxSize * 0.4),
                height / SCALE / 2 +
                  boxSize * 1.2 +
                  randomInRange(-boxSize * 0.4, boxSize * 0.4),
              )
              .setLinvel(0, Math.sin(angle) * speed)
              .setLinearDamping(0.2)
              .setAngularDamping(0.15)
              .setCanSleep(true),
          );
          const collider = world.createCollider(
            RAPIER.ColliderDesc.cuboid(boxSize / 2, boxSize / 2)
              .setFriction(0.6)
              .setRestitution(0.7),
            body,
          );
          body.applyImpulse(
            { x: 0, y: Math.sin(angle) * speed * randomInRange(0.4, 0.7) },
            true,
          );
          body.applyTorqueImpulse(randomInRange(-3.5, 3.5), true);
          body.setAngvel(randomInRange(-10, 10), true);
          boxes.push({ workId, body, collider });
          if (boxes.length === MAX_BOXES) setIsSpawnEnded(true);
          draw();
        };
        const frame = (time: number) => {
          frameId = null;
          if (!activeRef.current) return;
          if (previousTime !== null)
            accumulator += Math.min((time - previousTime) / 1000, 0.05);
          previousTime = time;
          while (accumulator >= STEP) {
            world.step();
            accumulator -= STEP;
          }
          setHovered(hitTest());
          draw();
          frameId = requestAnimationFrame(frame);
        };
        const syncAnimation = () => {
          if (activeRef.current && frameId === null) {
            previousTime = null;
            frameId = requestAnimationFrame(frame);
          } else if (!activeRef.current && frameId !== null) {
            cancelAnimationFrame(frameId);
            frameId = null;
            previousTime = null;
            accumulator = 0;
            setHovered(null);
          }
        };
        const updatePointer = (event: PointerEvent) => {
          const rect = canvas.getBoundingClientRect();
          pointer = {
            x: (event.clientX - rect.left - width / 2) / SCALE,
            y: (height / 2 - (event.clientY - rect.top)) / SCALE,
          };
          setHovered(hitTest());
          draw();
        };
        const leave = () => {
          pointer = null;
          setHovered(null);
          draw();
        };
        const click = (event: MouseEvent) => {
          const rect = canvas.getBoundingClientRect();
          pointer = {
            x: (event.clientX - rect.left - width / 2) / SCALE,
            y: (height / 2 - (event.clientY - rect.top)) / SCALE,
          };
          const box = hitTest();
          if (box) emitCubeClick(box.workId);
        };
        const preventMenu = (event: MouseEvent) => event.preventDefault();
        canvas.addEventListener("pointermove", updatePointer);
        canvas.addEventListener("pointerleave", leave);
        canvas.addEventListener("click", click);
        canvas.addEventListener("contextmenu", preventMenu);
        const observer = new ResizeObserver(resize);
        observer.observe(container);
        resize();
        spawnRef.current = spawn;
        for (const workId of pendingSpawnsRef.current.splice(0)) spawn(workId);
        syncAnimationRef.current = syncAnimation;
        syncAnimation();
        cleanupScene = () => {
          if (frameId !== null) cancelAnimationFrame(frameId);
          observer.disconnect();
          canvas.removeEventListener("pointermove", updatePointer);
          canvas.removeEventListener("pointerleave", leave);
          canvas.removeEventListener("click", click);
          canvas.removeEventListener("contextmenu", preventMenu);
          spawnRef.current = null;
          syncAnimationRef.current = () => {};
          setHovered(null);
          world.free();
        };
      })
      .catch((error) =>
        console.error("Failed to initialize the 2D physics scene", error),
      );
    return () => {
      disposed = true;
      cleanupScene();
    };
  }, [emitCubeClick, setSelectingCubeId]);

  const spawnBox = useCallback((workId: string) => {
    if (spawnRef.current) spawnRef.current(workId);
    else if (pendingSpawnsRef.current.length < MAX_BOXES)
      pendingSpawnsRef.current.push(workId);
  }, []);

  useEffect(() => {
    if (isSpawnEnded) return;
    let disposed = false;
    let retry = 0;
    let lastSeq = 0;
    let timer: number | undefined;
    let ws: WebSocket | undefined;
    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === "https:" ? "wss" : "ws";
      ws = new WebSocket(`${protocol}://${window.location.host}/api/ws`);
      ws.onopen = () => {
        retry = 0;
      };
      ws.onmessage = (event) => {
        if (typeof event.data !== "string") return;
        try {
          const parsed = JSON.parse(event.data) as WorkClickEvent;
          const seq = Number(parsed.seq);
          if (
            parsed.type !== "work_click" ||
            !parsed.workId ||
            !Number.isFinite(seq) ||
            seq <= lastSeq
          )
            return;
          lastSeq = seq;
          spawnBox(parsed.workId);
        } catch {
          /* Ignore malformed events. */
        }
      };
      ws.onclose = () => {
        if (disposed) return;
        const delay = Math.min(10000, 500 * 2 ** retry);
        retry = Math.min(retry + 1, 6);
        timer = window.setTimeout(connect, delay);
      };
      ws.onerror = () => ws?.close();
    };
    connect();
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      ws?.close();
    };
  }, [isSpawnEnded, spawnBox]);

  const worksRef = useRef(works);
  useEffect(() => {
    worksRef.current = works;
  }, [works]);
  const hasWorks = works.length > 0;
  useEffect(() => {
    if (!hasWorks) return;
    let count = 0;
    const timer = window.setInterval(() => {
      const available = worksRef.current;
      const work = available[Math.floor(Math.random() * available.length)];
      if (!work) return;
      spawnBox(work.id);
      if (++count >= 5) window.clearInterval(timer);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [spawnBox, hasWorks]);

  useEffect(() => {
    const updateVisibility = () => setIsDocumentVisible(!document.hidden);
    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    return () =>
      document.removeEventListener("visibilitychange", updateVisibility);
  }, []);
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new IntersectionObserver(([entry]) =>
      setIsVisible(entry.isIntersecting),
    );
    observer.observe(container);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!isLock) return;
    const { style } = document.body;
    window.scrollTo({ top: 0, behavior: "smooth" });
    const previousOverflow = style.overflow;
    const previousOverscroll = style.overscrollBehavior;
    const previousTouchAction = style.touchAction;
    const previousPaddingRight = style.paddingRight;
    style.overflow = "hidden";
    style.overscrollBehavior = "contain";
    style.touchAction = "none";
    return () => {
      style.overflow = previousOverflow;
      style.overscrollBehavior = previousOverscroll;
      style.touchAction = previousTouchAction;
      style.paddingRight = previousPaddingRight;
    };
  }, [isLock]);

  return (
    <>
      <div ref={containerRef} className="absolute top-0 left-0 size-full">
        <canvas
          ref={canvasRef}
          className="block size-full"
          aria-hidden="true"
        />
      </div>
      <div className="absolute top-24 right-6 hidden flex-row-reverse gap-4 md:flex">
        <div className="font-zen relative flex items-center gap-2 rounded-full border border-[#ccc] bg-white px-4 py-1 text-xl leading-none text-[#555] shadow-[0_2px_0_#ccc] drop-shadow-sm backdrop-blur-2xl select-none">
          <span
            className={`size-3 rounded-full ${isSpawnEnded ? "bg-[#777]" : "animate-pulse bg-[#f06363]"}`}
          />
          <span>LIVE</span>
        </div>
      </div>
    </>
  );
}
