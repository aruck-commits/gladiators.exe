"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import styles from "./DprivHero.module.css";

export default function DprivHero() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    const stage = stageRef.current;

    if (!section || !stage) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    );

    let frame = 0;

    const lerp = (start: number, end: number, progress: number) =>
      start + (end - start) * progress;

    const update = () => {
      frame = 0;

      if (reducedMotion.matches) return;

      const rect = section.getBoundingClientRect();
      const travel = Math.max(1, rect.height - window.innerHeight);

      const rawProgress = Math.max(
        0,
        Math.min(1, -rect.top / travel)
      );

      // Smooth acceleration and deceleration
      const p = rawProgress * rawProgress * (3 - 2 * rawProgress);

      const set = (name: string, value: string) =>
        stage.style.setProperty(name, value);

      // Eye collage drifts down and left
      set("--portrait-x", `${lerp(0, -110, p)}px`);
      set("--portrait-y", `${lerp(0, 80, p)}px`);
      set("--portrait-r", `${lerp(0, -5, p)}deg`);

      // Lips fragment drifts up and left into the eye's original space
      set("--lips-x", `${lerp(0, -80, p)}px`);
      set("--lips-y", `${lerp(0, -58, p)}px`);

      // Grain fragments follow with a lighter offset
      set("--grain-x", `${lerp(0, 68, p)}px`);
      set("--grain-y", `${lerp(0, -46, p)}px`);

      // Redaction rows slide away from the face
      set("--redact-x", `${lerp(0, -58, p)}px`);
      set("--redact-y", `${lerp(0, 46, p)}px`);

      // Geometric elements shift independently
      set("--circle-x", `${lerp(0, -88, p)}px`);
      set("--circle-y", `${lerp(0, 34, p)}px`);

      set("--blue-x", `${lerp(0, 48, p)}px`);
      set("--blue-y", `${lerp(0, -34, p)}px`);

      set("--word-y", `${lerp(0, -48, p)}px`);
    };

    const requestUpdate = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    if (!reducedMotion.matches) {
      window.addEventListener("scroll", requestUpdate, {
        passive: true,
      });
      window.addEventListener("resize", requestUpdate);
    }

    update();

    return () => {
      window.removeEventListener("scroll", requestUpdate);
      window.removeEventListener("resize", requestUpdate);
      cancelAnimationFrame(frame);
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
