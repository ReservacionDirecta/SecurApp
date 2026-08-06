# Implementation Plan for Authentication Module in SecurApp

## Overview
This plan outlines the steps to implement authentication, session management, and role-based access control (RBAC) for SecurApp, a PWA for security guards. The changes will include:
- Adding authentication fields to the User model (already done in schema).
- Creating a login page.
- Implementing server-side authentication actions (login, logout, session validation).
- Protecting routes based on user role (GUARD, SUPERVISOR, ADMIN).
- Managing user sessions via HTTP-only cookies with JWT.
- Updating existing components to require authentication and display user information.

## Assumptions
- The project uses Next.js 16 with App Router, TypeScript, and Prisma.
- We will use `bcryptjs` for password hashing and `jsonwebtoken` for JWT handling.
- Session persistence will be handled via an HTTP-only cookie containing a signed JWT.
- The JWT will contain the user's ID, role, and email (or PIN if used).
- We will not use third-party auth providers (like NextAuth) to keep the stack minimal and controllable.
- The login method will support both email/password and 4-digit PIN (optional).
- The admin will be able to create and manage users (to be implemented in a later phase, but we will prepare the groundwork).
- Existing `ensureUserExists` function will be modified to only find users, not create them (to prevent unauthorized user creation). User creation will be handled via an admin interface.

## Detailed Steps

### 1. Install Dependencies
```bash
pnpm add bcryptjs jsonwebtoken cookie
pnpm add -D @types/bcryptjs @types/jsonwebtoken @types/cookie
```

### 2. Create Authentication Utilities
Create `src/lib/auth.ts` with the following functions:
- `hashPassword(plain: string): Promise<string>` - hashes a password using bcrypt.
- `verifyPassword(plain: string, hash: string): Promise<boolean>` - compares a plain password with a hash.
- `signJwt(payload: { id: string; role: string; email?: string }): string` - creates a signed JWT.
- `verifyJwt(token: string): { id: string; role: string; email?: string } | null` - verifies and decodes a JWT, returns null if invalid.
- `setAuthCookie(res: Response, token: string): void` - sets an HTTP-only cookie with the JWT.
- `clearAuthCookie(res: Response): void` - removes the auth cookie.
- `getAuthCookie(req: Request): string | null` - extracts the auth cookie from a request.

### 3. Implement Server Actions for Authentication
Update `src/app/actions.ts` (or create a new file) with:
- `loginAction(data: { email?: string; password?: string; pin?: string })`: 
  - Validates input (either email+password or pin).
  - Finds user by email or pin.
  - Verifies password (if using email) or pin match.
  - Generates JWT and sets auth cookie.
  - Returns { success: true, user: { id, name, role } } or error.
- `logoutAction()`: Clears the auth cookie.
- `validateSessionAction()`: 
  - Reads auth cookie, verifies JWT.
  - Returns { success: true, user: { id, name, role } } if valid, else { success: false }.

Note: We will remove the auto-creation of users in `ensureUserExists` and instead throw an error if user not found. We'll rename it to `getUserById` or similar.

### 4. Create Login Page
Create `src/app/login/page.tsx`:
- A client component with a form that switches between email/password and PIN login.
- Uses `loginAction` via `useTransition` or `formAction`.
- On success, redirects to `/guard` or `/admin` based on role.
- Shows error messages.
- Includes a "Remember me" checkbox (optional) to extend session expiration.

### 5. Implement Route Protection
Create `src/middleware.ts`:
- Checks for auth cookie on every request.
- If no valid session, redirects to `/login` (unless the path is already `/login` or `/api/*`).
- Optionally, attaches user info (id, role) to the request for use in server components/actions.
- We can also create a higher-order function or wrapper for Server Actions that require authentication.

Alternatively, we can protect routes by checking authentication in layout or page server components. However, middleware is more efficient for API routes and client-side navigations.

### 6. Update Layout and Pages to Require Authentication
- Modify `src/app/layout.tsx` to redirect to `/login` if no session (for client-side protection) OR we rely on middleware and just show a loading state until we know the auth status.
- We'll create a `src/app/auth-layout.tsx` that wraps child pages and redirects if not authenticated.
- For simplicity, we can have:
  - `src/app/(auth)/login/page.tsx` for login (outside protection).
  - `src/app/(app)/guard/layout.tsx` and `src/app/(app)/admin/layout.tsx` that require auth and check role.

But given the current structure, let's do:
- Create `src/app/auth.ts` (server-only) with a function `protectServerAction` that checks session and throws if not authenticated.
- Use this function in every Server Action that requires auth.
- For client-side routing, we can use a custom `useAuth` hook that redirects if not authenticated (by checking a context or cookie on the client).

However, to avoid duplicating logic, we'll use middleware for route protection and a client-side hook for UI updates.

### 7. Update Existing Components
- In `src/app/guard/page.tsx`:
  - Remove the hardcoded `currentGuard`.
  - Instead, fetch the current user via a Server Action (e.g., `getCurrentUserAction`) that reads the auth cookie and returns user data.
  - Show the user's name and role in the header.
- Similarly, update any admin pages (to be created) to show user info.

### 8. Create Admin User Management (Placeholder for Future)
- We will not implement full user management in this phase, but we will:
  - Create a route `src/app/admin/users/page.tsx` that shows a list of users (to be implemented later).
  - For now, we can leave it as a stub that says "Coming soon".
  - We will, however, create a Server Action to fetch all users (for admin only) to prepare.

### 9. Update Prisma Studio and Seed (Optional)
- We can create a seed script to create an initial admin user (if none exists) for development.
- But note: we removed auto-creation, so we need a way to create the first user.
- We'll create a temporary script or use Prisma Studio to create the first admin user with a known email/password.

### 10. Testing
- Write unit tests for auth utilities (lib/auth.test.ts).
- Write integration tests for login/logout actions.
- Test route protection by attempting to access protected pages without auth.

### 11. Documentation
- Update README with instructions on how to log in, environment variables needed (JWT_SECRET), and how to create the first admin user.
- Add comments in code explaining the auth flow.

## Risks and Mitigations
- **Risk**: Storing JWT in cookie could be stolen via XSS.
  - **Mitigation**: Use HTTP-only cookie, same-site attribute, and ensure we have proper CSP headers.
- **Risk**: Brute-force attacks on PIN or password.
  - **Mitigation**: Implement rate limiting on login actions (e.g., using a simple in-memory store or Redis if available). We can add a delay after failed attempts.
- **Risk**: Session fixation.
  - **Mitigation**: Generate a new session ID on login (we are generating a new JWT each time).
- **Risk**: Token leakage via logs.
  - **Mitigation**: Avoid logging tokens or user credentials.

## Estimated Effort
- Dependencies and utilities: 2 hours
- Server actions and login page: 4 hours
- Middleware and route protection: 3 hours
- Component updates: 2 hours
- Testing and documentation: 3 hours
- Total: ~14 hours

## Deliverables
- Updated `prisma/schema.prisma` (already done).
- New files: `src/lib/auth.ts`, `src/middleware.ts`, `src/app/login/page.tsx`.
- Updated files: `src/app/actions.ts` (add login/logout/validateSession, modify ensureUserExists), `src/app/guard/page.tsx`, `src/app/layout.tsx` (if needed).
- New Server Actions: `loginAction`, `logoutAction`, `validateSessionAction`, `getCurrentUserAction`.
- Updated README.

## Approval
Please review this plan and provide feedback or approval to proceed with implementation. Once approved, we will move to the implementation phase.
