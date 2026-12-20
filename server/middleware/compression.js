import zlib from "node:zlib";

function appendVaryHeader(res, value) {
  if (typeof res.vary === "function") {
    res.vary(value);
    return;
  }
  const existing = res.getHeader?.("Vary");
  if (!existing) {
    res.setHeader("Vary", value);
    return;
  }
  const tokens = String(existing)
    .split(",")
    .map((s) => s.trim().toLowerCase());
  if (!tokens.includes(value.toLowerCase())) {
    res.setHeader("Vary", `${existing}, ${value}`);
  }
}

/**
 * High-performance Brotli / Gzip response compression middleware for API payloads.
 * Defers setting Content-Encoding / Content-Length / Vary until async compression succeeds.
 */
export function responseCompression(req, res, next) {
  if (req.method === "HEAD") {
    return next();
  }

  const acceptEncoding =
    typeof req.headers["accept-encoding"] === "string"
      ? req.headers["accept-encoding"].toLowerCase()
      : "";
  const supportsBr =
    acceptEncoding.includes("br") && typeof zlib.brotliCompress === "function";
  const supportsGzip =
    acceptEncoding.includes("gzip") && typeof zlib.gzip === "function";

  if (!supportsBr && !supportsGzip) {
    return next();
  }

  let compressionPending = false;
  const originalSend = res.send;

  res.send = function (body) {
    if (
      compressionPending ||
      res.headersSent ||
      res.writableEnded ||
      res.destroyed ||
      res.statusCode === 204 ||
      res.statusCode === 304 ||
      res.getHeader?.("Content-Encoding")
    ) {
      return originalSend.call(res, body);
    }

    const cacheControl = String(
      res.getHeader?.("Cache-Control") || "",
    ).toLowerCase();
    if (cacheControl.includes("no-transform")) {
      return originalSend.call(res, body);
    }

    let buffer;
    if (Buffer.isBuffer(body)) {
      buffer = body;
    } else if (typeof body === "string") {
      buffer = Buffer.from(body);
    } else if (typeof body === "object" && body !== null) {
      try {
        buffer = Buffer.from(JSON.stringify(body));
        if (!res.getHeader?.("Content-Type")) {
          res.setHeader("Content-Type", "application/json; charset=utf-8");
        }
      } catch {
        return originalSend.call(res, body);
      }
    }

    if (!buffer || buffer.length <= 1024) {
      return originalSend.call(res, body);
    }

    compressionPending = true;
    const encoding = supportsBr ? "br" : "gzip";

    const finishCompression = (err, compressed) => {
      compressionPending = false;
      if (res.writableEnded || res.destroyed || res.headersSent) {
        return;
      }

      if (err || !compressed || compressed.length >= buffer.length) {
        return originalSend.call(res, body);
      }

      appendVaryHeader(res, "Accept-Encoding");
      res.setHeader("Content-Encoding", encoding);
      res.setHeader("Content-Length", compressed.length);
      return originalSend.call(res, compressed);
    };

    if (supportsBr) {
      zlib.brotliCompress(
        buffer,
        {
          params: {
            [zlib.constants.BROTLI_PARAM_QUALITY]: 4,
          },
        },
        finishCompression,
      );
      return res;
    }

    zlib.gzip(buffer, { level: 6 }, finishCompression);
    return res;
  };

  next();
}
