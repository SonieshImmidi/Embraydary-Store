# Embroidery Design Library

A React + TypeScript frontend and FastAPI backend for a sign-in protected embroidery-design library backed by Supabase Postgres and Storage.

See [TODO.md](./TODO.md) for completed MVP items and remaining PRD work.

## Requirements

- Python 3.11+
- Node.js 20+
- A Supabase project (see [Supabase setup](#supabase-setup))

## Run locally

1. Apply `supabase/migrations/001_initial_schema.sql`, `002_public_readonly_library.sql`, `003_allow_public_design_uploads.sql`, `004_require_admin_sign_in.sql`, then `005_admin_design_deletion.sql` in your Supabase SQL Editor.
2. Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_LIBRARY_LOGIN_EMAIL` in `frontend/.env.local`.
3. Start the frontend:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

4. Optionally, run the Python API separately:

   ```powershell
   cd backend
   Copy-Item .env.example .env
   # Set SUPABASE_URL and SUPABASE_ANON_KEY in .env before starting the API.
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   python -m pip install -r requirements.txt
   uvicorn app.main:app --reload
   ```

5. In Supabase **Authentication → Users**, create the sign-in user with the email configured in `VITE_LIBRARY_LOGIN_EMAIL`. Then promote that user's row in `public.user_roles` to `admin` using the SQL Editor:

   ```sql
   update public.user_roles
   set role = 'admin'
   where user_id = (select id from auth.users where lower(email) = lower('your-auth-email'));
   ```

6. Open the Vite URL (usually `http://localhost:5173`) and sign in with username `Soniesh` and the password configured for that Supabase Auth user. The password is verified by Supabase Auth and must not be stored in frontend source or committed.

For password recovery, set the Supabase Auth **Site URL** to your deployed site URL and add that URL to the allowed redirect URLs. On the sign-in page, choose **Forgot password?**, open the email link, and set a new password in the app.

## Deploy to Netlify

`netlify.toml` is configured to build `frontend` (`npm run build`) and publish `frontend/dist`.

1. In Netlify **Site configuration → Environment variables**, set:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `VITE_LIBRARY_LOGIN_EMAIL` (optional: enables signing in with username `Soniesh` and restricts the UI to that email; if omitted, sign in directly with your Supabase account email)
2. In Supabase **Authentication → URL Configuration**, set **Site URL** to your Netlify URL (`https://<your-site>.netlify.app`) and add it to **Redirect URLs** for password recovery.
3. Trigger a new deploy in Netlify (**Deploys → Trigger deploy → Clear cache and deploy site**) so Vite bakes the environment variables into the build.

The frontend connects directly to Supabase using the public publishable key and RLS. Migration `004` restricts design and file access to authenticated users with the `admin` role. The optional API listens on `http://localhost:8000`; its health endpoint is `http://localhost:8000/health`.

## Supabase setup

1. Create a project at [supabase.com](https://supabase.com/) and choose a database password/region.
2. In **Project Settings → API** (or **Data API**), copy the Project URL and public publishable key. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `frontend/.env.local`.
3. In **SQL Editor**, run the migrations in order: `001_initial_schema.sql`, `002_public_readonly_library.sql`, `003_allow_public_design_uploads.sql`, `004_require_admin_sign_in.sql`, then `005_admin_design_deletion.sql`.
4. In **Authentication → Users**, create the user's email/password account. Set `VITE_LIBRARY_LOGIN_EMAIL` to that account's email in the frontend environment and promote its `user_roles` record to `admin` with the SQL above.
5. Configure the public project URL, publishable key, and login email as frontend environment variables. Never put a password or service-role key in the frontend or commit `.env` files. Supabase Auth verifies passwords, and RLS blocks anonymous design/file access.

## Implemented MVP

- Responsive library search/filter/sort/pagination, design details, browser-local recent items, light/dark theme, and English/Telugu/Hindi selector.
- Authenticated library reads, uploads, and admin deletion of design records and files in Supabase; signed downloads use short-lived URLs.
- Supabase password recovery from the sign-in page.
- Browser-generated stitch previews for DST, PES, JEF, EXP, VP3, and XXX designs, plus direct previews for SVG and common raster images.

Sign-in is required. Multiple files can be selected and uploaded sequentially; each file is limited to 50 MB. For batch uploads, each design name is derived from its filename and the entered metadata is shared across the batch. Previews are generated on demand in the browser and are not stored in Supabase; other embroidery formats do not have an automatic renderer. Embroidery extension recognition is not machine compatibility validation. Visual search, ZIP uploads, audit logging, rate limiting, and production monitoring are not included.

## Development checks

```powershell
cd backend
python -m pytest
```

```powershell
cd frontend
npm run build
```

