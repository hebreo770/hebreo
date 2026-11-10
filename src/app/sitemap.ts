import type { MetadataRoute } from "next";
import { siteUrl } from "@/modules/seo/site";

const PAGES = ["", "/registro", "/ingresar", "/terminos", "/privacidad", "/creditos"];

/** Mapa del sitio con cada página en hebreo y en español. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return PAGES.map((page) => ({
    url: `${base}/he${page}`,
    changeFrequency: page === "" ? "weekly" : "monthly",
    priority: page === "" ? 1 : 0.5,
    alternates: { languages: { he: `${base}/he${page}`, es: `${base}/es${page}` } },
  }));
}
