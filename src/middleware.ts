import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// This function can be marked `async` if using `await` inside
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Define protected routes
  const isProtectedRoute = pathname.startsWith('/guard') || pathname.startsWith('/admin');

  // If the route is not protected, we don't need to check auth
  if (!isProtectedRoute) {
    return NextResponse.next();
  }

  // Get the auth token from cookies
  const token = request.cookies.get('auth-token')?.value;

  // If no token, redirect to login
  if (!token) {
    const url = new URL('/login', request.url);
    url.searchParams.set('callbackUrl', pathname);
    return NextResponse.redirect(url);
  }

  // We could verify the token here, but for simplicity we rely on the server actions to validate.
  // However, to avoid unnecessary server calls, we can do a quick verification.
  // We'll import the verifyJwt function from our auth lib.
  // Since we cannot import server-only code in middleware? Actually we can, because middleware runs on the server.
  // But note: we are using `next/headers` in auth.ts which is not available in middleware? 
  // We'll avoid doing token verification in middleware and let the server actions handle it.
  // If the token is invalid, the server actions will return an error and the client can handle it.
  // For now, we just check existence.

  // If token exists, we allow the request to proceed.
  return NextResponse.next();
}

// See "Matching Paths" below to learn more
export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    '/((?!_next/static|_next/image|favicon.ico|public).*)',
  ],
};