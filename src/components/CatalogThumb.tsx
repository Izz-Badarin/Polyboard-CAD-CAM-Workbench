import type { CatalogPreviewKind } from "../lib/catalog";
import { useUiTheme } from "../lib/theme";

export function CatalogThumb({ kind, className = "h-12 w-10" }: { kind: CatalogPreviewKind; className?: string }) {
  const isDark = useUiTheme() === "dark";
  const glass = kind === "wall-glass";
  const isTall = kind.startsWith("tall-") || kind.startsWith("wardrobe-") || kind === "bookcase-tower";
  const hasKick = !kind.startsWith("wall-") && kind !== "media-console";
  const bodyBottom = hasKick ? 41 : 45;
  const bodyTop = kind === "media-console" ? 16 : 3;
  const bodyH = bodyBottom - bodyTop;

  const frameFill = isDark ? "#0d1520" : "#ffffff";
  const frameStroke = isDark ? "#475569" : "#64748b";
  const kickFill = isDark ? "#1e293b" : "#e2e8f0";
  const kickStroke = isDark ? "#334155" : "#94a3b8";
  const divStroke = isDark ? "#94a3b8" : "#64748b";
  const dashStroke = isDark ? "#475569" : "#94a3b8";
  const accentAmber = isDark ? "#38bdf8" : "#0284c7";
  const accentAmberBg = isDark ? "#38bdf82e" : "#0284c71f";
  const accentSky = isDark ? "#2dd4bf" : "#0f766e";
  const innerBg = isDark ? "#111b29" : "#f1f5f9";
  const ovenBg = isDark ? "#1e293b" : "#e2e8f0";
  const fridgeBg = isDark ? "#0f172a" : "#eff6ff";
  const shelfStroke = isDark ? "#cbd5e1" : "#475569";

  return (
    <svg
      viewBox="0 0 40 48"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      {/* Outer cabinet frame */}
      <rect
        x="4"
        y={bodyTop}
        width="32"
        height={bodyH}
        rx="1.5"
        fill={frameFill}
        stroke={frameStroke}
        strokeWidth="1.2"
      />
      {hasKick && (
        <rect x="6" y="41" width="28" height="4" fill={kickFill} stroke={kickStroke} strokeWidth="0.8" />
      )}

      {/* Variants */}
      {kind === "drawers-2" && (
        <>
          <line x1="4" y1="22" x2="36" y2="22" stroke={divStroke} strokeWidth="1" />
          <line x1="15" y1="12" x2="25" y2="12" stroke={accentAmber} strokeWidth="1.4" strokeLinecap="round" />
          <line x1="15" y1="31" x2="25" y2="31" stroke={accentAmber} strokeWidth="1.4" strokeLinecap="round" />
        </>
      )}

      {kind === "drawers-3" && (
        <>
          <line x1="4" y1="12" x2="36" y2="12" stroke={divStroke} strokeWidth="1" />
          <line x1="4" y1="26" x2="36" y2="26" stroke={divStroke} strokeWidth="1" />
          <line x1="16" y1="7.5" x2="24" y2="7.5" stroke={accentAmber} strokeWidth="1.3" strokeLinecap="round" />
          <line x1="15" y1="19" x2="25" y2="19" stroke={accentAmber} strokeWidth="1.3" strokeLinecap="round" />
          <line x1="15" y1="33" x2="25" y2="33" stroke={accentAmber} strokeWidth="1.3" strokeLinecap="round" />
        </>
      )}

      {kind === "drawers-4" && (
        <>
          <line x1="4" y1="11" x2="36" y2="11" stroke={divStroke} strokeWidth="1" />
          <line x1="4" y1="19" x2="36" y2="19" stroke={divStroke} strokeWidth="1" />
          <line x1="4" y1="30" x2="36" y2="30" stroke={divStroke} strokeWidth="1" />
          {[7, 15, 24.5, 35.5].map((y) => (
            <line key={y} x1="16" y1={y} x2="24" y2={y} stroke={accentAmber} strokeWidth="1.2" strokeLinecap="round" />
          ))}
        </>
      )}

      {kind === "drawer-door" && (
        <>
          <line x1="4" y1="13" x2="36" y2="13" stroke={divStroke} strokeWidth="1" />
          <line x1="15" y1="8" x2="25" y2="8" stroke={accentAmber} strokeWidth="1.3" strokeLinecap="round" />
          <line x1="20" y1="13" x2="20" y2="41" stroke={divStroke} strokeWidth="1" />
          <line x1="18" y1="22" x2="18" y2="27" stroke={shelfStroke} strokeWidth="1.1" strokeLinecap="round" />
          <line x1="22" y1="22" x2="22" y2="27" stroke={shelfStroke} strokeWidth="1.1" strokeLinecap="round" />
        </>
      )}

      {(kind === "double-door" || kind === "wall-double") && (
        <>
          <line x1="20" y1={bodyTop} x2="20" y2={bodyBottom} stroke={divStroke} strokeWidth="1" />
          <path d={`M4,${bodyTop} L20,${bodyTop + bodyH / 2} L4,${bodyBottom}`} fill="none" stroke={dashStroke} strokeWidth="0.7" strokeDasharray="2 1.5" />
          <path d={`M36,${bodyTop} L20,${bodyTop + bodyH / 2} L36,${bodyBottom}`} fill="none" stroke={dashStroke} strokeWidth="0.7" strokeDasharray="2 1.5" />
          <line x1="17.5" y1={bodyTop + bodyH * 0.4} x2="17.5" y2={bodyTop + bodyH * 0.6} stroke={accentAmber} strokeWidth="1.2" strokeLinecap="round" />
          <line x1="22.5" y1={bodyTop + bodyH * 0.4} x2="22.5" y2={bodyTop + bodyH * 0.6} stroke={accentAmber} strokeWidth="1.2" strokeLinecap="round" />
        </>
      )}

      {kind === "sink" && (
        <>
          <line x1="20" y1={bodyTop} x2="20" y2={bodyBottom} stroke={divStroke} strokeWidth="1" />
          <path d="M12,9 Q20,14 28,9" fill="none" stroke={accentSky} strokeWidth="1.2" />
          <line x1="17.5" y1="22" x2="17.5" y2="28" stroke={accentAmber} strokeWidth="1.2" strokeLinecap="round" />
          <line x1="22.5" y1="22" x2="22.5" y2="28" stroke={accentAmber} strokeWidth="1.2" strokeLinecap="round" />
        </>
      )}

      {kind === "corner" && (
        <>
          <polygon points="8,7 32,7 35,38 5,38" fill={innerBg} stroke={frameStroke} strokeWidth="1" />
          <line x1="10" y1="22" x2="30" y2="22" stroke={dashStroke} strokeWidth="0.9" strokeDasharray="2 1.5" />
          <line x1="20" y1="7" x2="20" y2="38" stroke={divStroke} strokeWidth="1" />
        </>
      )}

      {kind === "wall-single" && (
        <>
          <path d={`M4,${bodyTop} L36,${bodyTop + bodyH / 2} L4,${bodyBottom}`} fill="none" stroke={frameStroke} strokeWidth="0.8" strokeDasharray="2 1.5" />
          <line x1="33" y1="20" x2="33" y2="28" stroke={accentAmber} strokeWidth="1.3" strokeLinecap="round" />
        </>
      )}

      {glass && (
        <>
          <rect x="5" y="4" width="14" height={bodyH - 2} fill="#0ea5e91a" stroke={accentSky} strokeWidth="0.8" />
          <rect x="21" y="4" width="14" height={bodyH - 2} fill="#0ea5e91a" stroke={accentSky} strokeWidth="0.8" />
          <line x1="7" y1="16" x2="33" y2="16" stroke={dashStroke} strokeWidth="0.8" strokeDasharray="2 1.5" />
          <line x1="7" y1="30" x2="33" y2="30" stroke={dashStroke} strokeWidth="0.8" strokeDasharray="2 1.5" />
          <line x1="7" y1="10" x2="12" y2="5" stroke={accentSky} strokeWidth="0.9" opacity="0.7" />
          <line x1="23" y1="10" x2="28" y2="5" stroke={accentSky} strokeWidth="0.9" opacity="0.7" />
        </>
      )}

      {kind === "wall-open" && (
        <>
          <line x1="5" y1="17" x2="35" y2="17" stroke={shelfStroke} strokeWidth="1.2" />
          <line x1="5" y1="31" x2="35" y2="31" stroke={shelfStroke} strokeWidth="1.2" />
        </>
      )}

      {kind === "wall-top" && (
        <>
          <rect x="4" y="10" width="32" height="22" rx="1" fill={innerBg} stroke={divStroke} strokeWidth="1.1" />
          <line x1="20" y1="10" x2="20" y2="32" stroke={frameStroke} strokeWidth="1" />
          <line x1="14" y1="27" x2="26" y2="27" stroke={accentAmber} strokeWidth="1.2" strokeLinecap="round" />
        </>
      )}

      {kind === "tall-pantry" && (
        <>
          <line x1="4" y1="26" x2="36" y2="26" stroke={divStroke} strokeWidth="1" />
          <line x1="6" y1="10" x2="34" y2="10" stroke={dashStroke} strokeWidth="0.8" strokeDasharray="2 1.5" />
          <line x1="6" y1="18" x2="34" y2="18" stroke={dashStroke} strokeWidth="0.8" strokeDasharray="2 1.5" />
          {[29, 33, 37].map((y) => (
            <rect key={y} x="7" y={y} width="26" height="3" fill={accentAmberBg} stroke={accentAmber} strokeWidth="0.7" />
          ))}
        </>
      )}

      {kind === "tall-oven" && (
        <>
          <line x1="4" y1="11" x2="36" y2="11" stroke={divStroke} strokeWidth="1" />
          <rect x="7" y="12.5" width="26" height="6.5" rx="0.8" fill={ovenBg} stroke={accentSky} strokeWidth="0.9" />
          <rect x="7" y="20.5" width="26" height="9" rx="0.8" fill={ovenBg} stroke={accentAmber} strokeWidth="0.9" />
          <line x1="4" y1="31" x2="36" y2="31" stroke={divStroke} strokeWidth="1" />
          <line x1="4" y1="36" x2="36" y2="36" stroke={divStroke} strokeWidth="1" />
        </>
      )}

      {kind === "tall-utility" && (
        <>
          <line x1="4" y1="12" x2="36" y2="12" stroke={divStroke} strokeWidth="1" />
          <line x1="20" y1={bodyTop} x2="20" y2={bodyBottom} stroke={divStroke} strokeWidth="1" />
          {[18, 25, 32].map((y) => (
            <line key={y} x1="21" y1={y} x2="35" y2={y} stroke={dashStroke} strokeWidth="0.9" />
          ))}
        </>
      )}

      {kind === "tall-fridge" && (
        <>
          <line x1="4" y1="11" x2="36" y2="11" stroke={divStroke} strokeWidth="1" />
          <rect x="6" y="12.5" width="28" height="28" fill={fridgeBg} stroke={accentSky} strokeWidth="0.8" strokeDasharray="2 1.5" />
          <line x1="20" y1="3" x2="20" y2="11" stroke={divStroke} strokeWidth="1" />
        </>
      )}

      {kind === "wardrobe-rail" && (
        <>
          <line x1="6" y1="11" x2="34" y2="11" stroke={divStroke} strokeWidth="1" />
          <line x1="7" y1="15" x2="33" y2="15" stroke={accentAmber} strokeWidth="1.5" />
          {[13, 20, 27].map((x) => (
            <path key={x} d={`M${x},15 L${x - 2},21 L${x + 2},21 Z`} fill="none" stroke={shelfStroke} strokeWidth="0.8" />
          ))}
        </>
      )}

      {kind === "wardrobe-double-rail" && (
        <>
          <line x1="7" y1="9" x2="33" y2="9" stroke={accentAmber} strokeWidth="1.4" />
          <line x1="5" y1="22" x2="35" y2="22" stroke={divStroke} strokeWidth="1" />
          <line x1="7" y1="26" x2="33" y2="26" stroke={accentAmber} strokeWidth="1.4" />
        </>
      )}

      {kind === "wardrobe-inner-drawers" && (
        <>
          {[9, 15, 21].map((y) => (
            <line key={y} x1="6" y1={y} x2="34" y2={y} stroke={divStroke} strokeWidth="0.9" />
          ))}
          <line x1="4" y1="26" x2="36" y2="26" stroke={shelfStroke} strokeWidth="1.1" />
          {[28.5, 32.5, 36.5].map((y) => (
            <rect key={y} x="7" y={y} width="26" height="3" fill={accentAmberBg} stroke={accentAmber} strokeWidth="0.7" />
          ))}
        </>
      )}

      {kind === "wardrobe-split" && (
        <>
          <line x1="20" y1={bodyTop} x2="20" y2={bodyBottom} stroke={divStroke} strokeWidth="1" />
          <line x1="6" y1="11" x2="19" y2="11" stroke={accentAmber} strokeWidth="1.3" />
          {[12, 19, 26].map((y) => (
            <line key={y} x1="21" y1={y} x2="35" y2={y} stroke={dashStroke} strokeWidth="0.9" />
          ))}
          {[29, 33, 37].map((y) => (
            <rect key={y} x="22" y={y} width="12" height="3" fill={accentAmberBg} stroke={accentAmber} strokeWidth="0.7" />
          ))}
        </>
      )}

      {kind === "bookcase-tower" && (
        <>
          {[10, 17, 24, 31, 38].map((y) => (
            <line key={y} x1="5" y1={y} x2="35" y2={y} stroke={shelfStroke} strokeWidth="1" />
          ))}
        </>
      )}

      {kind === "media-console" && (
        <>
          <line x1="15" y1={bodyTop} x2="15" y2={bodyBottom} stroke={divStroke} strokeWidth="1" />
          <line x1="25" y1={bodyTop} x2="25" y2={bodyBottom} stroke={divStroke} strokeWidth="1" />
          {[9.5, 20, 30.5].map((x) => (
            <line key={x} x1={x - 2.5} y1={bodyTop + bodyH * 0.45} x2={x + 2.5} y2={bodyTop + bodyH * 0.45} stroke={accentAmber} strokeWidth="1.2" strokeLinecap="round" />
          ))}
        </>
      )}

      {isTall && kind !== "tall-fridge" && kind !== "tall-utility" && (
        <line x1="4" y1={bodyTop} x2="36" y2={bodyTop} stroke={dashStroke} strokeWidth="1" />
      )}
    </svg>
  );
}
