"use client";

import { useEffect, useRef } from "react";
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

      // Portrait moves down and left
      set("--portrait-x", `${lerp(0, -145, p)}px`);
      set("--portrait-y", `${lerp(0, 105, p)}px`);
      set("--portrait-r", `${lerp(0, -7, p)}deg`);

      // Document moves into the portrait's original position
      set("--sheet-x", `${lerp(0, 135, p)}px`);
      set("--sheet-y", `${lerp(0, -85, p)}px`);
      set("--sheet-r", `${lerp(-4, 3, p)}deg`);

      // Redaction panel exchanges positions
      set("--redact-x", `${lerp(0, -105, p)}px`);
      set("--redact-y", `${lerp(0, 90, p)}px`);

      // Geometric elements shift independently
      set("--circle-x", `${lerp(0, -165, p)}px`);
      set("--circle-y", `${lerp(0, 55, p)}px`);

      set("--blue-x", `${lerp(0, 95, p)}px`);
      set("--blue-y", `${lerp(0, -75, p)}px`);

      set("--word-y", `${lerp(0, -65, p)}px`);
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
    <section ref={sectionRef} className={styles.hero}>
      <div ref={stageRef} className={styles.stage}>

        {/* NAVIGATION */}
        <header className={styles.nav}>
          <Link href="/" className={styles.brand}>
            <span className={styles.brandMark} />
            DPRIV
          </Link>

          <nav className={styles.navLinks} aria-label="Primary">
            <Link href="/documents">Product</Link>
            <span>/</span>
            <Link href="/scan-and-digitize">Technology</Link>
            <span>/</span>
            <Link href="/vault">Security</Link>
            <span>/</span>
            <Link href="/sharing">Use Cases</Link>
          </nav>

          <div className={styles.navActions}>
            <Link href="/login" className={styles.login}>Log in</Link>
            <Link href="/documents" className={styles.getStarted}>
              Get Started <span>↗</span>
            </Link>
          </div>
        </header>

        {/* DECORATIVE GRID */}
        <div className={styles.gridMark} />
        <div className={styles.crossOne}>+</div>
        <div className={styles.crossTwo}>+</div>

        {/* HERO CONTENT */}
        <main className={styles.main}>

          <div className={styles.copy}>
            <div className={styles.eyebrow}>
              <span className={styles.liveDot} />
              PRIVACY-FIRST DOCUMENT WORKSPACE
            </div>

            <h1>
              Privacy
              <br />
              {" "}
              for your
              <br />
              {" "}
              <span className={styles.highlight}>
                documents.
              </span>
            </h1>

            <p className={styles.description}>
              Scan, detect, redact and share
              sensitive information — with
              privacy built in.
            </p>

            <div className={styles.buttons}>
              <Link href="/documents" className={styles.primaryButton}>
                Try DPRIV <span>↗</span>
              </Link>

              <Link href="/privacy-scan" className={styles.secondaryButton}>
                View Demo <span>▷</span>
              </Link>
            </div>

            <div className={styles.smallMeta}>
              BUILT FOR DOCUMENT PRIVACY <span>—</span> 2026
            </div>
          </div>

          {/* COLLAGE ARTWORK */}
          <div className={styles.artboard}>

            <div className={styles.orangeCircle} />

            <div className={styles.blueBlock} />

            {/* DOCUMENT SHEET */}
            <div className={`${styles.layer} ${styles.document}`}>
              <div className={styles.docHeader}>
                <span>DOCUMENT / 001</span>
                <span>PRIVATE</span>
              </div>

              <div className={styles.docTitle}>
                IDENTITY
                <br />
                DOCUMENT
              </div>

              <div className={styles.docLine} />
              <div className={`${styles.docLine} ${styles.short}`} />

              <div className={styles.docRows}>
                <span>NAME</span>
                <span>PRIVATE USER</span>
                <span>IDENTIFIER</span>
                <span>••••••••••</span>
                <span>ADDRESS</span>
                <span>RESTRICTED</span>
              </div>

              <div className={styles.docFooter}>
                SYNTHETIC SAMPLE — DPRIV
              </div>
            </div>

            {/* HALFTONE PORTRAIT / EYE GRAPHIC */}
            <div className={`${styles.layer} ${styles.portrait}`}>
              <div className={styles.portraitLabel}>
                VISUAL DATA / 01
              </div>

              <svg
                viewBox="0 0 400 350"
                className={styles.eyeGraphic}
                aria-hidden="true"
              >
                <path
                  d="M25 170 Q200 20 375 170 Q200 320 25 170Z"
                  fill="#dedbd2"
                  stroke="#111"
                  strokeWidth="5"
                />
                <ellipse
                  cx="200"
                  cy="170"
                  rx="77"
                  ry="91"
                  fill="#777"
                  stroke="#111"
                  strokeWidth="5"
                />
                <circle cx="200" cy="170" r="44" fill="#171717" />
                <circle cx="215" cy="153" r="13" fill="#f4f1e9" />
                <path
                  d="M25 170 Q200 20 375 170"
                  fill="none"
                  stroke="#111"
                  strokeWidth="9"
                />
              </svg>

              <div className={styles.portraitCaption}>
                VISUAL FRAGMENT — 001
              </div>
            </div>

            {/* REDACTION PANEL */}
            <div className={`${styles.layer} ${styles.redaction}`}>
              <div className={styles.redactHeader}>
                <span>PRIVACY SCAN</span>
                <span className={styles.scanStatus}>● COMPLETE</span>
              </div>

              <div className={styles.redactRow}>
                <span>Name:</span>
                <i />
              </div>

              <div className={styles.redactRow}>
                <span>ID No:</span>
                <i />
              </div>

              <div className={styles.redactRow}>
                <span>Address:</span>
                <i className={styles.longBar} />
              </div>

              <div className={styles.redactFooter}>
                <span>7 FINDINGS</span>
                <strong>REDACTED</strong>
              </div>
            </div>

            {/* FILE METADATA */}
            <div className={styles.fileMeta}>
              <div>DOC_7821.PDF</div>
              <div>PII: 07 FOUND</div>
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
          </div>
        </main>

        {/* OVERSIZED BRAND WORDMARK */}
        <div className={styles.bottomBrand} aria-hidden="true">
          DPRIV
        </div>

        <div className={styles.bottomCaption}>
          YOUR DOCUMENTS. YOUR CONTROL.
        </div>

      </div>
    </section>
  );
}
