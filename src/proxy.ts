import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "vt_session";

/**
 * Checagem otimista: só valida forma/expiração do cookie para redirecionar
 * cedo. A verificação criptográfica acontece em requireAdmin() nas actions e
 * páginas — o proxy não é a fronteira de segurança.
 */
export function proxy(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const exp = Number(token?.split(".")[0]);
  const looksValid = Boolean(token) && Number.isFinite(exp) && exp > Date.now();

  if (!looksValid) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*"],
};
