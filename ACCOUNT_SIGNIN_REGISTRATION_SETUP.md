# RNA BioSolutions — Sign In / Register operations

The public account page is `/account/sign-in.html`. The signed-in workspace is `/account/workspace.html`.

## Current design

- Email-only, passwordless sign-in via Supabase Auth v2 (`signInWithOtp`).
- "Sign in" requests a one-time email link with `shouldCreateUser: false`.
- "Create free account" requests an email link with `shouldCreateUser: true`.
- Both flows redirect to `https://nexus-rna-site.pages.dev/account/workspace.html`.
- Research tools and browser-local project storage remain available without signing in.
- Users explicitly choose when to save a project to cloud; there is no automatic transfer.
- Cloud project table: `public.nexus_projects`, scoped to `auth.uid()` by RLS for SELECT, INSERT, UPDATE and DELETE. Never expose a Supabase service-role key in browser code.

## Required admin checks in Supabase

1. Visit the project `veirjzgdllnipvwbffmf` in Supabase.
2. Authentication → URL Configuration: set Site URL to `https://nexus-rna-site.pages.dev`, and include the exact redirect URL `https://nexus-rna-site.pages.dev/account/workspace.html` in the allowed Redirect URLs.
3. Authentication → Sign In / Providers → Email: enable email authentication and account registration as intended.
4. Ensure the email template sends the expected magic link using the correct URL. For `signInWithOtp`, the default magic link template typically uses `{{ .ConfirmationURL }}`. An OTP-code-only template needs a separate verification input flow, which this client does not offer.
5. Check that outbound SMTP/email delivery is enabled for users outside any restricted test-address set. Supabase's built-in email sending may be rate-limited or restricted; for production, configure a verified custom SMTP provider and domain.
6. Test both sign-in for an existing account and registration for a new address. Check email delivery, expiry, redirect, authenticated workspace, sign-out, and recovery from invalid/expired links.
7. Use Supabase Auth rate limits, bot protection, secure email policies, and periodic security/advisor reviews. If enabling passwords in the future, enable leaked password protection and password strength settings.

## Testing and release readiness

The repository's browser config currently uses the public Supabase URL and a publishable key. Do not put secret or service-role keys in frontend files. Supabase project is active and `nexus_projects` had RLS with four own-record policies in the latest check.

**Not yet verified**: Supabase's dashboard-managed redirect allowlist, SMTP settings and real email-link sign-in for a new visitor. A successful GitHub/Cloudflare deployment is not proof that account emails arrive.

The account UI should never claim that a message was delivered unless Supabase confirms the email request. It must show an alternative public-tools path when sign-in is unavailable.
