"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import PrivacyScanBadge from "./PrivacyScanBadge";
import styles from "./DprivHero.module.css";

/**
 * Puzzle-piece choreography for the collage fragments.
 * Pieces hold apart, click into their interlocked pose one after another
 * with a small overshoot, rest together, then pull apart again.
 */
const PUZZLE_CYCLE_MS = 8400;
const PUZZLE_START_PHASE = 0.25;
const PUZZLE_SNAP_AT = 0.3;
const PUZZLE_SNAP_SPAN = 0.16;
const PUZZLE_RELEASE_AT = 0.9;
const PUZZLE_RELEASE_SPAN = 0.1;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

/**
 * 1 while a piece is pulled out of the collage, 0 once it has snapped
 * home. Values dip slightly below 0 during the click for a spring overshoot.
 */
const apartAt = (u: number, delay: number) => {
  const p = (((u - delay) % 1) + 1) % 1;
  if (p < PUZZLE_SNAP_AT) return 1;
  if (p < PUZZLE_SNAP_AT + PUZZLE_SNAP_SPAN) {
    return (
      1 - easeOutBack((p - PUZZLE_SNAP_AT) / PUZZLE_SNAP_SPAN)
    );
  }
  if (p < PUZZLE_RELEASE_AT) return 0;
  return easeInOutCubic((p - PUZZLE_RELEASE_AT) / PUZZLE_RELEASE_SPAN);
};

export default function DprivHero() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    const stage = stageRef.current;

    if (!section || !stage) return;
    if (typeof window.requestAnimationFrame !== "function") return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    );

    let rafId = 0;
    let lastTime = 0;
    let cycleStart: number | null = null;
    let snapQueued = false;
    let pointerActive = false;
    let pointerX = 0.5;
    let pointerY = 0.5;
    let smoothX = 0.5;
    let smoothY = 0.5;

    const set = (name: string, value: string) =>
      stage.style.setProperty(name, value);

    const applyFrame = (u: number, seconds: number, px: number, py: number) => {
      const eye = apartAt(u, 0);
      const grain = apartAt(u, 0.012);
      const cheek = apartAt(u, 0.022);
      const lips = apartAt(u, 0.032);
      const redact = apartAt(u, 0.048);
      const circle = apartAt(u, 0.01);
      const blue = apartAt(u, 0.026);

      const sway = (phase: number) => Math.sin(seconds * 0.85 + phase);
      const lift = (phase: number) => 0.5 + 0.5 * Math.sin(seconds * 0.7 + phase);
      const drift = (value: number) => clamp01(value);

      // Eye fragment slides out up-left, then clicks back along its seam.
      set("--portrait-x", `${-30 * eye + 5 * drift(eye) * sway(0) - px * 12}px`);
      set("--portrait-y", `${-14 * eye + 4 * drift(eye) * sway(1.7) - py * 8}px`);
      set(
        "--portrait-r",
        `${-2.4 * eye + 0.5 * drift(eye) * sway(2.9) + px * 0.6}deg`
      );

      // Small grain tile breaks away to the upper right.
      set("--grain-x", `${26 * grain + 4 * drift(grain) * sway(3.4) + px * 16}px`);
      set("--grain-y", `${-16 * grain + 4 * drift(grain) * sway(1.1) - py * 10}px`);

      // Cheek tile drops down-right on its own beat.
      set("--cheek-x", `${18 * cheek + 3 * drift(cheek) * sway(4.1) + px * 12}px`);
      set("--cheek-y", `${16 * cheek + 3 * drift(cheek) * sway(2.6) + py * 10}px`);

      // Lips piece swings out and clicks home with a slight tilt. Its
      // vertical range stays upward so it never crowds the scan emblem.
      set("--lips-x", `${26 * lips + 3.5 * drift(lips) * sway(0.9) + px * 18}px`);
      set(
        "--lips-y",
        `${8 * lips + 2.5 * drift(lips) * sway(2.3) - Math.max(0, py) * 10}px`
      );
      set("--lips-r", `${1.4 * lips + 0.3 * drift(lips) * sway(3.7)}deg`);

      // Redaction rows pull left while the collage is open, then snap back.
      set("--redact-x", `${-28 * redact + 3 * drift(redact) * sway(4.2) + px * 10}px`);
      set("--redact-y", `${10 * redact + 3 * drift(redact) * sway(2.6) + py * 6}px`);

      // Geometric elements shift independently to keep the plate alive.
      set("--circle-x", `${-34 * circle + 6 * drift(circle) * sway(5.1) - px * 10}px`);
      set("--circle-y", `${14 * circle + 4 * drift(circle) * sway(0.4) - py * 6}px`);

      // Keep the blue blocks travelling only up/left so no seam opens.
      set("--blue-x", `${14 + 18 * blue + 3 * sway(1.9)}px`);
      set("--blue-y", `${-(10 + 14 * blue + 4 * lift(6.2))}px`);
    };

    const tick = (now: number) => {
      rafId = 0;
      if (reducedMotion.matches) return;

      if (cycleStart === null) {
        cycleStart = now - PUZZLE_START_PHASE * PUZZLE_CYCLE_MS;
      }
      if (snapQueued) {
        snapQueued = false;
        cycleStart = now - PUZZLE_SNAP_AT * PUZZLE_CYCLE_MS;
      }

      const dt = lastTime
        ? Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
        : 0.016;
      lastTime = now;
      const seconds = now / 1000;
      const u =
        ((((now - cycleStart) % PUZZLE_CYCLE_MS) + PUZZLE_CYCLE_MS) %
          PUZZLE_CYCLE_MS) /
        PUZZLE_CYCLE_MS;

      // Pointer pulls the collage gently toward it; when idle it settles back.
      const targetX = pointerActive ? pointerX : 0.5;
      const targetY = pointerActive ? pointerY : 0.5;
      const ease = 1 - Math.exp(-dt / 0.32);
      smoothX += (targetX - smoothX) * ease;
      smoothY += (targetY - smoothY) * ease;

      applyFrame(u, seconds, (smoothX - 0.5) * 2, (smoothY - 0.5) * 2);

      rafId = window.requestAnimationFrame(tick);
    };

    const start = () => {
      if (rafId || reducedMotion.matches) return;
      lastTime = 0;
      rafId = window.requestAnimationFrame(tick);
    };

    const stop = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = 0;
      cycleStart = null;
    };

    const trackPointer = (event: PointerEvent) => {
      const rect = section.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      pointerX = clamp01((event.clientX - rect.left) / rect.width);
      pointerY = clamp01((event.clientY - rect.top) / rect.height);
      pointerActive = true;
    };

    const onPointerDown = (event: PointerEvent) => {
      trackPointer(event);
      // Clicking the collage re-solves the puzzle right away.
      snapQueued = true;
    };

    const onPointerLeave = () => {
      pointerActive = false;
    };

    const onMotionChange = () => {
      if (reducedMotion.matches) {
        stop();
      } else {
        start();
      }
    };

    section.addEventListener("pointermove", trackPointer, { passive: true });
    section.addEventListener("pointerdown", onPointerDown, { passive: true });
    section.addEventListener("pointerleave", onPointerLeave);
    section.addEventListener("pointercancel", onPointerLeave);
    reducedMotion.addEventListener("change", onMotionChange);

    start();

    return () => {
      stop();
      section.removeEventListener("pointermove", trackPointer);
      section.removeEventListener("pointerdown", onPointerDown);
      section.removeEventListener("pointerleave", onPointerLeave);
      section.removeEventListener("pointercancel", onPointerLeave);
      reducedMotion.removeEventListener("change", onMotionChange);
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      className={styles.hero}
      aria-labelledby="dpriv-hero-title"
    >
      <div ref={stageRef} className={styles.stage}>
        {/* EDITORIAL RULES AND ACCENTS */}
        <div className={styles.topRule} aria-hidden="true" />
        <div className={styles.ruleRight} aria-hidden="true" />
        <div className={styles.ruleFile} aria-hidden="true" />
        <span className={styles.cornerBlue} aria-hidden="true" />
        <span className={styles.crossOne} aria-hidden="true">
          +
        </span>
        <span className={styles.crossTwo} aria-hidden="true">
          +
        </span>

        {/* HERO COPY */}
        <main className={styles.main}>
          <div className={styles.copy}>
            <p className={styles.eyebrow}>
              <span className={styles.liveDot} aria-hidden="true" />
              PRIVACY-FIRST DOCUMENT WORKSPACE
            </p>

            <h1 id="dpriv-hero-title">
              Privacy
              <br />
              {" "}
              for your
              <br />
              {" "}
              <span className={styles.highlight}>documents.</span>
            </h1>

            <p className={styles.description}>
              Scan, detect, redact and share sensitive information — with
              privacy built in.
            </p>

            <div className={styles.buttons}>
              <Link href="/documents" className={styles.primaryButton}>
                Try DPRIV <span aria-hidden="true">↗</span>
              </Link>

              <Link href="/privacy-scan" className={styles.secondaryButton}>
                View Demo <span aria-hidden="true">▷</span>
              </Link>
            </div>
          </div>
        </main>

        {/* COLLAGE ARTWORK */}
        <div className={styles.artboard} aria-hidden="true">
          <div className={styles.topBlue} />
          <div className={styles.blueSide} />
          <div className={styles.orangeCircle} />

          <Image
            src="/landing/face-eye.jpg"
            alt=""
            width={432}
            height={322}
            priority
            unoptimized
            className={`${styles.face} ${styles.faceEye}`}
          />
          <Image
            src="/landing/face-grain.jpg"
            alt=""
            width={161}
            height={60}
            unoptimized
            className={`${styles.face} ${styles.faceGrain}`}
          />
          <Image
            src="/landing/face-cheek.jpg"
            alt=""
            width={77}
            height={96}
            unoptimized
            className={`${styles.face} ${styles.faceCheek}`}
          />
          <Image
            src="/landing/face-lips.jpg"
            alt=""
            width={272}
            height={164}
            unoptimized
            className={`${styles.face} ${styles.faceLips}`}
          />

          <div className={styles.redactRows}>
            <span>Name:</span>
            <i className={styles.barName} />
            <span>ID No:</span>
            <i className={styles.barId} />
            <span>Address:</span>
            <i className={styles.barAddress} />
          </div>

          <div className={styles.fileMeta}>
            <div>DOC_7821.PDF</div>
            <div>PII: 7 FOUND</div>
            <div>
              STATUS: <strong>REDACTED</strong>
            </div>
          </div>

          <div className={styles.sideLabel}>
            DETECT
            <br />
            REDACT
            <br />
            PROTECT
            <br />
            SHARE
          </div>

          <PrivacyScanBadge className={styles.scanBadge} />

          <div className={styles.arrow}>↗</div>

          <div className={styles.workspaceCaption}>
            PRIVACY-FIRST
            <br />
            DOCUMENT
            <br />
            WORKSPACE
          </div>
        </div>

        {/* OVERSIZED BRAND WORDMARK */}
        <div className={styles.brandLockup} aria-hidden="true">
          <span className={styles.brandWord}>DPRIV</span>
          <span className={styles.brandWedge} />
        </div>
      </div>
    </section>
  );
}
