/**
 * Responsive image helpers for Unsplash + Cloudinary URLs.
 * Keeps templates simple while letting browsers download only the size they need.
 */

function buildImageUrl(rawUrl, width, opts) {
  if (!rawUrl || typeof rawUrl !== "string") return rawUrl;
  const options = opts || {};
  const quality = options.quality || 65;

  try {
    const parsed = new URL(rawUrl);

    if (parsed.hostname === "images.unsplash.com") {
      parsed.searchParams.set("auto", "format");
      parsed.searchParams.set("fit", "crop");
      if (width) parsed.searchParams.set("w", String(width));
      parsed.searchParams.set("q", String(quality));
      return parsed.toString();
    }

    if (parsed.hostname.includes("res.cloudinary.com") && parsed.pathname.includes("/upload/")) {
      const [prefix, ...rest] = rawUrl.split("/upload/");
      const tail = rest.join("/upload/");
      // Already a transformed or versioned URL? Only add transforms when the first
      // segment is not a transformation (w_, h_, c_, q_, f_, dpr_, ...).
      const firstSegment = tail.split("/")[0];
      // Already transformed (w_250, c_fill, ...) — leave untouched.
      if (/^(?:w_|h_|c_|q_|f_|dpr_|ar_|g_|e_|b_|t_|bo_|co_|r_|a_|o_)/.test(firstSegment)) {
        return rawUrl;
      }
      // Versioned (v123/...) or folder-scoped (wanderlust_DEV/file.jpg) — prepend transforms.
      return `${prefix}/upload/w_${width || 800},q_auto:good,f_auto,c_limit/${tail}`;
    }
  } catch (e) {
    return rawUrl;
  }

  return rawUrl;
}

function responsiveImage(rawUrl, opts) {
  const options = opts || {};
  const widths = Array.isArray(options.widths) && options.widths.length
    ? options.widths
    : [480, 800, 1200];
  const fallbackWidth = options.width || widths[Math.min(1, widths.length - 1)];
  const uniqueWidths = Array.from(new Set(widths)).sort((a, b) => a - b);
  const src = buildImageUrl(rawUrl, fallbackWidth, options);
  const srcset = uniqueWidths
    .map((w) => `${buildImageUrl(rawUrl, w, options)} ${w}w`)
    .join(", ");

  return {
    src,
    srcset,
    sizes: options.sizes || "100vw",
  };
}

module.exports = { buildImageUrl, responsiveImage };
