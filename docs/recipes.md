# Recipes

## Environment variables
| Var | Required where | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | local, prod | Supabase project URL (browser + server). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | local, prod | Anon key for RLS-scoped client/session. |
| `SUPABASE_SERVICE_ROLE_KEY` | prod, scripts | Service role for admin uploads + backfill (bypasses RLS). |
| `DATABASE_URL` | scripts | Direct Postgres URL for backfill scripts. |
| `OPENAI_API_KEY` | prod, scripts (optional) | Caption (GPT-4o-mini) + embedding (text-embedding-3-small). Absent → captions/embeddings degrade to skip. |
| `RESEND_API_KEY` | prod (optional) | Inquiry notification email. Absent → inquiry logged to server console instead. |
| Auth email (invites & password reset) | prod | Supabase Auth sends manager invite (`/admin/invite/accept`) and password reset (`/admin/reset-password`) emails. Local dev captures them in Mailpit (`127.0.0.1:54324`). Prod uses Supabase Auth mailer (default or custom SMTP in dashboard). |

## Add a new content entity (the common maintenance task)
1. **Migration** — new additive `supabase/migrations/<ts>_<name>.sql` (table + indexes).
2. **RLS** — add policies + `GRANT`s; update `docs/security/rls-matrix.md`.
3. **Types** — apply the migration to the local DB with `supabase migration up`, then `npm run gen:types` so `lib/database.types.ts` picks up the columns; add the enum alias to `scripts/postprocess-types.mjs` if it introduces a text-enum.
4. **Admin API** — `app/api/admin/<entity>/route.ts` (list GET + POST) and `[id]/route.ts` (GET/PUT/DELETE); reuse `lib/list-query.ts` + `lib/pg-filter.ts` + `requireRole`.
5. **Admin UI** — `app/admin/<entity>/…` pages (client, @vapor-ui).
6. **Site** — fetcher in `lib/api.ts`, DTO in `lib/dto.ts`, page in `app/(site)/<entity>/…`.
7. **Revalidation** — add the tag to `lib/revalidation.ts` and call it from the admin write routes.
8. **Tests** — unit test the route; add an E2E spec if it has a public page.

## Invite & reset manager passwords (Supabase Auth mailing)
1. **Invite**: `/admin/managers` → **관리자 초대** → email + role → 초대 보내기 (or row's **초대 재전송** / **초대 취소**). Invitee opens the email link → sets a password at `/admin/invite/accept` → auto-activated.
2. **Password reset**: Master clicks **비밀번호 초기화** → **재설정 메일 발송** (or manager clicks **비밀번호를 잊으셨나요?** on `/admin/login`) → Supabase sends recovery email → `/admin/reset-password`.
Redirect URLs (`<origin>/admin/invite/accept`, `<origin>/admin/reset-password`, or `<origin>/**`) must be allowlisted in Supabase Auth → URL Configuration (local: `config.toml`; prod: dashboard).
