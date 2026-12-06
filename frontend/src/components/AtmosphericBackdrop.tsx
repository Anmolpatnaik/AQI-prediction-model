import React, { useId, useMemo } from "react";
import {
  getSceneAppearanceMeta,
  type SceneTimePeriod,
} from "../theme/sceneThemes";

const RAIN_DROPS = [
  { x: 65, y: 20, len: 28, opacity: 0.42 },
  { x: 145, y: 86, len: 24, opacity: 0.34 },
  { x: 230, y: 34, len: 30, opacity: 0.48 },
  { x: 315, y: 112, len: 24, opacity: 0.36 },
  { x: 405, y: 26, len: 32, opacity: 0.46 },
  { x: 490, y: 94, len: 22, opacity: 0.34 },
  { x: 585, y: 40, len: 29, opacity: 0.48 },
  { x: 675, y: 120, len: 24, opacity: 0.36 },
  { x: 760, y: 28, len: 30, opacity: 0.45 },
  { x: 850, y: 88, len: 26, opacity: 0.4 },
  { x: 945, y: 44, len: 31, opacity: 0.46 },
  { x: 1035, y: 106, len: 25, opacity: 0.36 },
  { x: 1130, y: 30, len: 29, opacity: 0.44 },
  { x: 1215, y: 74, len: 27, opacity: 0.4 },
  { x: 1300, y: 36, len: 28, opacity: 0.44 },
];

const STARS = [
  { cx: 110, cy: 36, r: 1.1, o: 0.72 },
  { cx: 260, cy: 64, r: 0.9, o: 0.58 },
  { cx: 410, cy: 28, r: 1.3, o: 0.82 },
  { cx: 560, cy: 76, r: 0.95, o: 0.52 },
  { cx: 710, cy: 34, r: 1.2, o: 0.74 },
  { cx: 860, cy: 58, r: 1.1, o: 0.68 },
  { cx: 1020, cy: 24, r: 0.95, o: 0.64 },
  { cx: 1170, cy: 48, r: 1.25, o: 0.78 },
  { cx: 1310, cy: 32, r: 1.0, o: 0.6 },
];

interface AtmosphericBackdropProps {
  aqi: number;
  category?: string;
  humidityPct?: number | null;
  precipMm?: number | null;
  updatedAt?: string;
  timeMode?: "auto" | SceneTimePeriod;
  variant: "hero" | "compact";
}

export const AtmosphericBackdrop: React.FC<AtmosphericBackdropProps> = React.memo(
  ({
    aqi,
    category,
    humidityPct = null,
    precipMm = null,
    updatedAt,
    timeMode = "auto",
    variant,
  }) => {
    const uid = useId().replace(/:/g, "");

    const { period, base, mod } = useMemo(
      () => getSceneAppearanceMeta(aqi, category, updatedAt, timeMode),
      [aqi, category, updatedAt, timeMode]
    );

    const isNight = period === "night";
    const skyTop =
      !isNight && mod.skyTopOverrideDay ? mod.skyTopOverrideDay : base.skyTop;
    const skyMid =
      !isNight && mod.skyMidOverrideDay ? mod.skyMidOverrideDay : base.skyMid;
    const skyHorizon =
      !isNight && mod.skyHorizonOverrideDay
        ? mod.skyHorizonOverrideDay
        : base.skyHorizon;

    const isRaining =
      precipMm !== null &&
      precipMm !== undefined &&
      Number.isFinite(precipMm) &&
      precipMm > 0;

    const humidityMistOpacity =
      humidityPct !== null &&
      humidityPct !== undefined &&
      Number.isFinite(humidityPct) &&
      humidityPct >= 70
        ? Math.min(0.36, ((humidityPct - 70) / 30) * 0.36)
        : 0;

    const smogNormalized = Math.max(0, Math.min(1, aqi / 450));
    const smogOpacity = Math.min(0.84, base.smogOpacity + mod.smogOpacityAdd);
    const smogColor = isNight ? mod.smogColorNight : mod.smogColorDay;
    const celestialBlur = Math.round(0.8 + smogNormalized * 4.5);

    return (
      <>
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 overflow-hidden ${
            variant === "compact" ? "rounded-2xl" : ""
          }`}
        >
          <svg
            viewBox="0 0 1400 620"
            preserveAspectRatio="xMidYMid slice"
            className="h-full w-full select-none"
          >
            <defs>
              <linearGradient id={`sky-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={skyTop} />
                <stop offset="30%" stopColor={skyMid} />
                <stop offset="56%" stopColor={skyHorizon} />
                <stop offset="100%" stopColor={base.foregroundDark} />
              </linearGradient>

              <radialGradient id={`celestial-${uid}`} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={base.celestialCore} stopOpacity="0.98" />
                <stop offset="32%" stopColor={base.celestialHalo} stopOpacity="0.52" />
                <stop offset="70%" stopColor={base.celestialHalo} stopOpacity="0.14" />
                <stop offset="100%" stopColor={base.celestialHalo} stopOpacity="0" />
              </radialGradient>

              <linearGradient id={`haze-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={base.mistTint} stopOpacity="0" />
                <stop offset="50%" stopColor={smogColor} stopOpacity={smogOpacity} />
                <stop offset="100%" stopColor={base.foregroundDark} stopOpacity="0.94" />
              </linearGradient>

              <linearGradient id={`valley-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={base.mistTint} stopOpacity="0" />
                <stop offset="55%" stopColor={base.mistTint} stopOpacity={base.mistOpacity} />
                <stop offset="100%" stopColor={base.mistTint} stopOpacity="0" />
              </linearGradient>

              <linearGradient id={`hum-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#E2E8F0" stopOpacity="0" />
                <stop offset="100%" stopColor="#CBD5E1" stopOpacity={humidityMistOpacity} />
              </linearGradient>

              <filter id={`soft-blur-${uid}`} x="-15%" y="-15%" width="130%" height="130%">
                <feGaussianBlur stdDeviation="8" />
              </filter>

              <filter id={`cloud-blur-${uid}`} x="-15%" y="-15%" width="130%" height="130%">
                <feGaussianBlur stdDeviation="4" />
              </filter>

              <filter id={`orb-blur-${uid}`} x="-25%" y="-25%" width="150%" height="150%">
                <feGaussianBlur stdDeviation={celestialBlur} />
              </filter>
            </defs>

            <rect x="0" y="0" width="1400" height="620" fill={`url(#sky-${uid})`} />

            {isNight && smogNormalized < 0.7 && (
              <g opacity={Math.max(0.2, 1 - smogNormalized * 1.15)}>
                {STARS.map((s, idx) => (
                  <circle key={idx} cx={s.cx} cy={s.cy} r={s.r} fill="#F8FAFC" opacity={s.o} />
                ))}
              </g>
            )}

            <path
              d="M 40 120 Q 380 105 740 132 T 1360 112"
              fill="none"
              stroke={base.cloudHighlight}
              strokeWidth="8"
              strokeLinecap="round"
              opacity={base.cloudOpacity * 0.35}
              filter={`url(#soft-blur-${uid})`}
            />
            <path
              d="M 180 158 Q 560 144 920 164 T 1380 148"
              fill="none"
              stroke={base.cloudShadow}
              strokeWidth="5"
              strokeLinecap="round"
              opacity={base.cloudOpacity * 0.25}
              filter={`url(#soft-blur-${uid})`}
            />

            <g
              transform={
                variant === "hero"
                  ? `translate(965, ${base.celestialY})`
                  : "translate(1060, 198)"
              }
            >
              <circle r="215" fill={`url(#celestial-${uid})`} />
              {isNight ? (
                <g
                  filter={`url(#orb-blur-${uid})`}
                  opacity={Math.max(0.45, 1 - smogNormalized * 0.4)}
                >
                  <circle r="34" fill={base.celestialCore} />
                  <circle cx="13" cy="-8" r="30" fill={skyMid} />
                </g>
              ) : (
                <circle
                  r="48"
                  fill={base.celestialCore}
                  filter={`url(#orb-blur-${uid})`}
                  opacity={Math.max(0.48, 0.96 - smogNormalized * 0.38)}
                />
              )}
            </g>

            <g
              className="airpulse-anim-cloud"
              opacity={base.cloudOpacity}
              filter={`url(#cloud-blur-${uid})`}
            >
              <ellipse cx="320" cy="146" rx="165" ry="20" fill={base.cloudHighlight} />
              <ellipse cx="410" cy="152" rx="115" ry="15" fill={base.cloudShadow} />
              <ellipse cx="1120" cy="134" rx="150" ry="18" fill={base.cloudHighlight} />
            </g>

            <path
              d="M0 292 L85 256 L170 278 L270 228 L370 270 L465 254 L575 276 L695 224 L815 268 L915 246 L1045 272 L1175 220 L1305 264 L1400 244 L1400 620 L0 620 Z"
              fill={base.ridge1}
              opacity={base.ridge1Opacity * mod.ridge1Mult}
            />

            <rect
              x="0"
              y="218"
              width="1400"
              height="135"
              fill={`url(#valley-${uid})`}
              filter={`url(#soft-blur-${uid})`}
            />

            <path
              d="M0 322 L110 274 L215 304 L345 258 L465 306 L590 264 L715 308 L845 260 L965 302 L1115 262 L1245 298 L1400 266 L1400 620 L0 620 Z"
              fill={base.ridge2}
              opacity={base.ridge2Opacity * mod.ridge2Mult}
            />

            <path
              d="M0 358 L95 314 L225 344 L365 294 L495 340 L635 302 L775 346 L915 298 L1060 340 L1210 304 L1335 338 L1400 320 L1400 620 L0 620 Z"
              fill={base.ridge3}
              opacity={base.ridge3Opacity}
            />

            <g className="airpulse-anim-mist">
              <rect x="0" y="190" width="1400" height="270" fill={`url(#haze-${uid})`} />
            </g>

            <path
              d="M0 345 L145 376 L295 352 L440 392 L610 364 L780 398 L950 362 L1120 388 L1285 346 L1400 374 L1400 620 L0 620 Z"
              fill={base.ridge4}
            />

            <path
              d="M0 402 Q260 376 520 406 T1040 394 T1400 410 L1400 620 L0 620 Z"
              fill={base.ridge5}
            />
            <path
              d="M0 448 Q380 426 760 444 T1400 434 L1400 620 L0 620 Z"
              fill={base.foregroundDark}
            />

            {humidityMistOpacity > 0.02 && (
              <rect x="0" y="340" width="1400" height="280" fill={`url(#hum-${uid})`} />
            )}

            {isRaining && (
              <g
                className="airpulse-anim-rain"
                stroke="#E0F2FE"
                strokeLinecap="round"
                strokeWidth="1.45"
              >
                {RAIN_DROPS.map((drop, idx) => (
                  <line
                    key={idx}
                    x1={drop.x}
                    y1={drop.y * 2.4}
                    x2={drop.x - 12}
                    y2={drop.y * 2.4 + drop.len}
                    opacity={drop.opacity}
                  />
                ))}
              </g>
            )}
          </svg>
        </div>

        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 bottom-0 h-[58%] bg-gradient-to-t from-[#09080C] via-[#0C0B0F]/70 to-transparent ${
            variant === "compact" ? "rounded-b-2xl" : ""
          }`}
        />
      </>
    );
  }
);

AtmosphericBackdrop.displayName = "AtmosphericBackdrop";
