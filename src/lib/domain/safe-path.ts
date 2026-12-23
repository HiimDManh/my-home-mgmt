/** Chỉ cho phép chuyển hướng tới đường dẫn nội bộ; còn lại về "/". */
export function safePath(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/")) return "/";
  const base = "http://internal.invalid";
  try {
    const url = new URL(value, base);
    return url.origin === base ? url.pathname + url.search : "/";
  } catch {
    return "/";
  }
}
