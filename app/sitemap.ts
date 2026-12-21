import type { MetadataRoute } from "next";
import { GAMES } from "@/lib/games";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["", "notes", "flashcards", "practice", "papers", "practicals", "games", "blitz", "chess", "leaderboard",
    ...GAMES.filter(g => g.kind === "content" && g.status === "available").map(g => "games/" + g.id)];
  return pages.map(page => ({url:"https://www.mobicai.com/" + page, changeFrequency:"weekly", priority:page ? 0.7 : 1}));
}
