export function extractBearerToken(headerValue) {
  if (typeof headerValue !== "string" || headerValue.length < 7) return null;
  if (headerValue.slice(0, 6).toLowerCase() !== "bearer") return null;

  const separator = headerValue[6];
  if (separator !== " " && separator !== "\t") return null;

  const token = headerValue.slice(7).trim();
  return token || null;
}
