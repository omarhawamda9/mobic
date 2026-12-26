import type { MetadataRoute } from "next";
import { info } from "@/lib/info";
import { libraryPages } from "@/lib/libraryPages";
import { origin, tools } from "@/lib/publicSite";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const paths = [
    ...tools.map(([path]) => path),
    ...Object.keys(info).map((slug) => "/info/" + slug),
    ...(await libraryPages()).map((p) => ["/revision", ...p.path].join("/")),
  ];
  return paths.map((path) => ({ url: origin + path }));
}
