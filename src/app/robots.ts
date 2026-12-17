import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/admin", "/teacher", "/parent", "/driver", "/staff"],
        disallow: ["/vidya-owner-hq", "/api/"],
      },
    ],
  };
}
