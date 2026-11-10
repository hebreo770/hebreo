import type { MetadataRoute } from "next";
import { siteUrl } from "@/modules/seo/site";

/** Los buscadores ven la página pública; nunca el panel, la API ni los certificados de las personas. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/he/panel", "/es/panel", "/he/certificado", "/es/certificado"] },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
