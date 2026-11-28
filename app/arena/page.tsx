import type { Metadata, Viewport } from "next";
import { ArenaPlayer } from "./player";

export const metadata: Metadata = { title: "MATFLOW Arena", robots: { index: false } };
export const viewport: Viewport = { themeColor: "#050608" };

export default function ArenaPage() {
  return <ArenaPlayer />;
}
