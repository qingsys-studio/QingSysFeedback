export function jsonResponse(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...headers,
    },
  });
}

export function checkAllowedOrigin(request: Request, allowedOrigins: string | undefined): boolean {
  if (!allowedOrigins?.trim()) return true;
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  const list = allowedOrigins.split(',').map((s) => s.trim()).filter(Boolean);
  return list.includes(origin);
}

export function getClientIp(request: Request): string {
  return request.headers.get('CF-Connecting-IP') ?? request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ?? '0.0.0.0';
}

export async function readBodyWithLimit(request: Request, maxBytes: number): Promise<{ ok: true; text: string; bytes: number } | { ok: false; status: number }> {
  const cl = request.headers.get('Content-Length');
  if (cl && Number(cl) > maxBytes) {
    return { ok: false, status: 413 };
  }
  const buf = await request.arrayBuffer();
  if (buf.byteLength > maxBytes) {
    return { ok: false, status: 413 };
  }
  const text = new TextDecoder().decode(buf);
  return { ok: true, text, bytes: buf.byteLength };
}