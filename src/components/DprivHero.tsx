import Image from "next/image";
import Link from "next/link";
import styles from "./DprivHero.module.css";

export default function DprivHero() {
  return (
    <section className={styles.hero} aria-labelledby="dpriv-hero-title">
      <div className={styles.stage}>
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
