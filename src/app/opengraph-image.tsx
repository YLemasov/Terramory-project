import { ImageResponse } from "next/og";
import { APP_NAME, APP_TAGLINE } from "@/lib/constants";

export const alt = `${APP_NAME} — a map of lived moments`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#f3efe7", padding: 72, fontFamily: "serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <svg width="64" height="64" viewBox="0 0 32 32">
            <path d="M16 30s-10-8.4-10-16.2A10 10 0 0 1 26 13.8C26 21.6 16 30 16 30Z" fill="#a8432a" />
            <circle cx="16" cy="13" r="4" fill="#fffdf8" />
          </svg>
          <span style={{ fontSize: 48, color: "#1d1b18", fontWeight: 700 }}>{APP_NAME}</span>
        </div>
        <div style={{ fontSize: 68, color: "#1d1b18", lineHeight: 1.1, maxWidth: 980 }}>{APP_TAGLINE}</div>
        <div style={{ display: "flex", gap: 18 }}>
          {["#E0A030", "#2F8F9D", "#C8506A", "#8FAF4B", "#8A63B8", "#a8432a"].map((c) => (
            <div key={c} style={{ width: 28, height: 28, borderRadius: 14, background: c, border: "5px solid #fffdf8" }} />
          ))}
        </div>
      </div>
    ),
    size,
  );
}
