# Build checklist

## Completed MVP

- [x] Scaffold the React + TypeScript frontend and Python FastAPI backend.
- [x] Add the Supabase JS client, Postgres schema/RLS, public read-only storage policies, and local setup instructions.
- [x] Build public library search, filtering, sorting, pagination, design details, recent items, and signed downloads.
- [x] Add an anonymous single-design/image upload form backed by Supabase Storage and Postgres.
- [x] Add responsive navigation, browser-persisted theme/language preferences, and English, Telugu, and Hindi UI.
- [x] Verify the frontend production build and backend tests.

## Remaining PRD work

- [x] Generate browser previews for DST, PES, JEF, EXP, VP3, and XXX embroidery files.
- [ ] Persist generated previews and add preview image uploads and the image visualizer (zoom, fit, reset, close).
- [ ] Add the image-embedding pipeline and pgvector-based visual similarity search.
- [ ] Let authorized administrators review and edit ZIP-extracted design names before saving, if ZIP uploads are added.
- [ ] Persist theme and language settings in user profiles.
- [ ] Add administrator controls for roles, extension allowlists, upload limits, and audit records.
- [ ] Complete production hardening: upload CAPTCHA/rate limiting/moderation, backup/retention, monitoring, accessibility, and security validation.

See [README.md](./README.md) for run instructions and Supabase project setup.
