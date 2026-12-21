import styles from "./PrivacyScanBadge.module.css";

const EYE_PATH =
  "M 106 82 C 128 55 150 51 168 51 C 186 51 208 55 230 82 C 208 109 186 113 168 113 C 150 113 128 109 106 82 Z";

const TOP_LID =
  "M 106 82 C 128 55 150 51 168 51 C 186 51 208 55 230 82";
const BOTTOM_LID =
  "M 106 82 C 128 109 150 113 168 113 C 186 113 208 109 230 82";

const CENTER_X = 168;
const CENTER_Y = 82;
const RAD = Math.PI / 180;

const RAYS = Array.from({ length: 72 }, (_, index) => {
  const angle =
    (index * 5 + (((index * 13) % 7) - 3) * 0.35) * RAD;
  const inner = 33 + ((index * 7) % 5) * 1.5;
  const outer = 54 + ((index * 11) % 7) * 3.3;
  return {
    x1: CENTER_X + Math.cos(angle) * inner,
    y1: CENTER_Y + Math.sin(angle) * inner,
    x2: CENTER_X + Math.cos(angle) * outer,
    y2: CENTER_Y + Math.sin(angle) * outer,
    width: index % 6 === 0 ? 2.5 : index % 3 === 0 ? 1.5 : 0.85,
  };
});

const IRIS_LINES = Array.from({ length: 32 }, (_, index) => {
  const angle = (index * 11.25 + 0.6) * RAD;
  return {
    x1: CENTER_X + Math.cos(angle) * 10,
    y1: CENTER_Y + Math.sin(angle) * 10,
    x2: CENTER_X + Math.cos(angle) * 21.5,
    y2: CENTER_Y + Math.sin(angle) * 21.5,
  };
});

/**
 * Editorial "privacy scan" emblem for the lower-right of the hero collage:
 * a halftone card with a radiant engraved eye and a cream caption strip.
 * Purely decorative and static outside CSS micro-motion.
 */
export default function PrivacyScanBadge({
  className,
}: {
  className?: string;
}) {
  return (
    <div className={className} data-scan-badge="true" aria-hidden="true">
      <svg
        className={styles.badge}
        viewBox="0 0 320 208"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern
            id="dpriv-scan-dots"
            width="4.4"
            height="4.4"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(22)"
          >
            <rect width="4.4" height="4.4" fill="#d7d4cd" />
            <circle cx="1.1" cy="1.1" r="0.82" fill="#111111" opacity="0.58" />
          </pattern>

          <clipPath id="dpriv-scan-panel-clip">
            <rect x="50" y="8" width="236" height="140" />
          </clipPath>

          <clipPath id="dpriv-scan-eye-clip">
            <path d={EYE_PATH} />
          </clipPath>

          <linearGradient
            id="dpriv-scan-beam-grad"
            x1="0"
            y1="0"
            x2="1"
            y2="0"
          >
            <stop offset="0" stopColor="#ff3d00" stopOpacity="0" />
            <stop offset="0.72" stopColor="#ff3d00" stopOpacity="0.16" />
            <stop offset="1" stopColor="#ff3d00" stopOpacity="0.82" />
          </linearGradient>
        </defs>

        {/* Tilted card with peeking accent shapes */}
        <g transform="rotate(-4.5 168 78)">
          <rect x="272" y="2" width="26" height="26" fill="#1717f5" />
          <rect x="26" y="28" width="48" height="82" fill="#ff3d00" />
          <rect
            x="50"
            y="8"
            width="236"
            height="140"
            fill="url(#dpriv-scan-dots)"
            stroke="#111111"
            strokeWidth="1.4"
          />

          <g clipPath="url(#dpriv-scan-panel-clip)">
            <g className={styles.rays}>
              {RAYS.map((ray, index) => (
                <line
                  key={index}
                  x1={ray.x1}
                  y1={ray.y1}
                  x2={ray.x2}
                  y2={ray.y2}
                  stroke="#111111"
                  strokeWidth={ray.width}
                />
              ))}
            </g>

            {/* Engraved eye */}
            <path
              d="M 126 50 C 146 34 190 34 210 50"
              stroke="#111111"
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.85"
            />
            <path d={EYE_PATH} fill="#f2efe8" />

            <g clipPath="url(#dpriv-scan-eye-clip)">
              <g className={styles.iris}>
                <circle
                  cx={CENTER_X}
                  cy={CENTER_Y}
                  r="22.5"
                  fill="#bfbcb4"
                />
                {IRIS_LINES.map((line, index) => (
                  <line
                    key={index}
                    x1={line.x1}
                    y1={line.y1}
                    x2={line.x2}
                    y2={line.y2}
                    stroke="#111111"
                    strokeWidth="0.9"
                    opacity="0.68"
                  />
                ))}
                <circle
                  cx={CENTER_X}
                  cy={CENTER_Y}
                  r="22.5"
                  stroke="#111111"
                  strokeWidth="3.2"
                />
                <circle
                  cx={CENTER_X}
                  cy={CENTER_Y}
                  r="9.8"
                  fill="#111111"
                />
                <circle cx="175" cy="73.5" r="5.2" fill="#f2efe8" />
                <circle
                  cx="162.5"
                  cy="90.5"
                  r="1.9"
                  fill="#f2efe8"
                  opacity="0.8"
                />
              </g>
            </g>

            <path
              d={TOP_LID}
              stroke="#111111"
              strokeWidth="5.2"
              strokeLinecap="round"
            />
            <path
              d={BOTTOM_LID}
              stroke="#111111"
              strokeWidth="4.2"
              strokeLinecap="round"
            />
            <path
              d="M 106 82 C 102 80 99 77 96 74"
              stroke="#111111"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <path
              d="M 230 82 C 234 84 237 87 240 90"
              stroke="#111111"
              strokeWidth="4"
              strokeLinecap="round"
            />

            {/* Scan beam sweeping across the card */}
            <g className={styles.beam}>
              <rect
                x="42"
                y="8"
                width="14"
                height="140"
                fill="url(#dpriv-scan-beam-grad)"
              />
              <rect x="54.4" y="8" width="1.6" height="140" fill="#ff3d00" />
            </g>
          </g>
        </g>

        {/* Caption strip */}
        <g transform="rotate(1.4 186 162)">
          <rect
            x="80"
            y="142"
            width="216"
            height="38"
            fill="#f2efe8"
            stroke="#111111"
            strokeWidth="1.5"
          />
          <circle
            className={styles.blip}
            cx="96"
            cy="161"
            r="4.2"
            fill="#ff3d00"
          />
          <text
            x="108"
            y="165.6"
            fill="#111111"
            className={styles.caption}
          >
            PRIVACY SCAN
          </text>
          <g stroke="#111111" strokeWidth="1.5" fill="none">
            <circle cx="266" cy="161" r="5" />
            <path d="M 266 152 v 4 M 266 166 v 4 M 257 161 h 4 M 271 161 h 4" />
          </g>
        </g>
      </svg>
    </div>
  );
}
