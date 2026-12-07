# Product Requirements Document: Embroidery Design Library & File Manager

**Version:** 1.0  
**Status:** Draft for development  
**Prepared:** 6 December 2026  
**Stack:** React (prefer TypeScript) + Supabase Auth + Postgres + Storage

## 1. Product overview
Build a searchable web-based library for storing, organizing, and retrieving embroidery design files. Users can upload individual embroidery files or ZIP archives. ZIP contents are safely extracted, supported files are stored in Supabase Storage, and searchable metadata is saved in Supabase Postgres.

## 2. Goals
- Centralize embroidery designs and supported formats.
- Search by design name, filename, format, machine brand/model, category, and tags.
- Upload single files and ZIP archives.
- Require a design name for every uploaded design record.
- Extract supported ZIP entries into individual file objects and records.
- Provide secure downloads and upload reports.

## 3. Supported formats
Extensions are configurable; recognition does not guarantee validity or machine compatibility.

| Group | Extensions | Notes |
|---|---|---|
| Common machine stitch formats | `.dst, .dsb, .dsz, .pes, .pec, .jef, .jef+, .sew, .exp, .vp3, .vip, .hus, .xxx, .tap` | Machine-oriented stitch/design formats; exact model support varies. |
| Legacy/vendor-specific candidates | `.pcs, .pcd, .pcm, .cnd, .emd, .ksm, .u01` | Enable only after validating against target machines/software. |
| Editable/native working formats | `.emb, .art, .jan` | Software-native/editable project formats. |
| Artwork/reference formats | `.svg, .ai, .eps, .cdr, .dxf, .pdf, .png, .jpg, .jpeg, .bmp` | Artwork/reference assets, not necessarily machine-ready stitch files. |

Keep the allowlist configurable. Do not silently rename extensions. Validate content where practical and show “format recognized; machine compatibility not verified” when appropriate.

## 4. MVP scope
- React responsive frontend.
- Supabase Auth, Postgres metadata, private Supabase Storage buckets.
- Search bar, filters, sorting, pagination.
- Single-file upload and ZIP upload.
- Required design name; optional brand/model, category, tags, notes.
- Design detail page and authorized signed-URL download.
- Upload batch status and accepted/skipped/failed report.

Out of scope: in-browser digitizing/editing, format conversion, guaranteed compatibility detection, stitch simulation, marketplace/payments.

## 5. User roles
- **Administrator:** manage users/roles, extension allowlist, limits, all records.
- **Uploader:** upload, edit permitted metadata, search, download.
- **Viewer:** search/view/download where permitted.

MVP may initially use one administrator role, but authorization should support role expansion.

## 6. Main user journeys
### Search
Enter a design name, filename, keyword, or format; apply filters; open a result; download through an authorized short-lived URL.

### Single-file upload
Select a supported file, enter required Design Name, optionally add metadata, validate, upload to private storage, insert metadata, and show confirmation.

### ZIP upload
1. Select `.zip` and enter required batch/design name.
2. Upload archive to private quarantine/source location.
3. A trusted server-side worker validates and extracts entries.
4. Save each supported file separately and create one design record per file.
5. Use each extracted filename as its default individual design name; let the uploader review/edit names before finalizing.
6. Report accepted, skipped, and failed entries.
7. Retain the original ZIP privately according to retention policy.

A ZIP may contain many designs; the batch name must not become the only name for every extracted file.

## 7. Functional requirements
- Prominent search bar.
- Search display name, original filename, tags, and notes.
- Filters for extension, machine brand/model, category, uploader, and date.
- Server-side pagination and sorting by name, newest, and size.
- Required name for single-file upload.
- Configurable extension allowlist and upload limits.
- ZIP extraction with per-entry status.
- Individual storage object and metadata record for each accepted file.
- Detail view with metadata and secure download.
- Metadata editing and admin configuration as later MVP enhancements.

## 8. ZIP security requirements
- Accept ZIP only for MVP; never execute archive contents.
- Configure archive size, extracted total size, entry count, per-file size, and compression-ratio limits.
- Prevent ZIP Slip/path traversal; reject absolute paths and `..` traversal.
- Prevent ZIP bombs with limits enforced before and during extraction.
- Reject encrypted/password-protected ZIPs in MVP.
- Ignore directory entries and OS metadata such as `__MACOSX` and `.DS_Store`.
- Generate unique storage paths; preserve original filenames as metadata.
- Validate every extracted extension and file signature where feasible.
- Extract on a trusted server-side worker/function, not as a trusted browser operation.
- Never expose Supabase service-role keys in React.
- Make retries idempotent; report partial failures without losing successful files.

## 9. Technical architecture
- **Frontend:** React + TypeScript, Vite, responsive UI.
- **Auth:** Supabase Auth.
- **Database:** Supabase Postgres with Row Level Security.
- **Storage:** private Supabase Storage buckets for design files and optional source ZIPs.
- **ZIP processing:** trusted server-side worker or Edge Function only if runtime/file-size limits are suitable; otherwise a separate worker service.
- **Search:** indexed Postgres full-text search and/or `pg_trgm` for partial matching.
- **Hosting:** Vercel, Netlify, or equivalent for frontend.

Flow: React → Auth → authorized upload → private quarantine/storage → trusted ZIP processor → private file storage + Postgres metadata → signed download URL.

## 10. Suggested database schema
### `designs`
`id uuid PK`, `name text NOT NULL`, `original_filename text`, `extension text`, `format_group text`, `machine_brand text NULL`, `machine_model text NULL`, `category text NULL`, `tags text[] or relation`, `notes text NULL`, `storage_bucket text`, `storage_path text`, `file_size_bytes bigint`, `mime_type text NULL`, `upload_batch_id uuid NULL`, `uploaded_by uuid`, `created_at timestamptz`, `updated_at timestamptz`.

### `upload_batches`
`id uuid PK`, `batch_name text NOT NULL`, `source_filename text`, `source_storage_path text NULL`, `status text`, `total_entries int`, `accepted_count int`, `skipped_count int`, `failed_count int`, `uploaded_by uuid`, `created_at timestamptz`.

Optional: `profiles`, `user_roles`, `design_tags`, `upload_batch_items`, `audit_logs`.

## 11. Search UI
Placeholder: “Search designs by name, file name, format, or tag…”. Show design name, extension, original filename, machine brand/model, category, size, and upload date. Use debounced server-side search; do not load the entire library into the browser.

## 12. Security and non-functional requirements
- Private buckets by default; short-lived signed URLs after authorization.
- RLS on all user-facing tables with explicit CRUD policies.
- Never expose service-role credentials in frontend code.
- Validate permissions and files server-side.
- Rate-limit and quota uploads; log important actions.
- Responsive, accessible UI with progress, retry, and clear errors.
- Define retention for source ZIPs, extracted files, and temporary files.
- Verify current Supabase quotas, storage limits, and function runtime limits before production.

## 13. Acceptance criteria
1. Authorized user can sign in.
2. Single supported file upload requires a design name and creates file + metadata.
3. ZIP upload shows processing status and final report.
4. Supported ZIP entries become individual stored objects and records.
5. Unsupported entries are reported; valid entries still save.
6. Unsafe, encrypted, corrupt, or over-limit ZIPs are safely rejected.
7. Search works by name, filename, and tag; filters work by extension and brand.
8. Authorized downloads work; unauthorized access is blocked.
9. Metadata displays correct extension, size, filename, and upload date.

## 14. Open decisions (proposed defaults)
- Access: private, authenticated users only.
- Upload: administrators and uploaders only.
- Limits: configurable after expected file/ZIP sizes are confirmed.
- ZIP retention: retain privately initially; make configurable.
- Extracted names: filename by default, editable before final save.
- Artwork: searchable but classified separately from machine stitch files.
- Preview: metadata/download in MVP; format-aware previews later.

## 15. Delivery phases
1. Foundation: React shell, Supabase, Auth, schema, RLS, private storage.
2. Library: search, filters, results, detail view, signed downloads.
3. Upload: single-file upload, required name, validation, progress.
4. ZIP processing: secure extraction, per-file records, batch report, retries.
5. Hardening: admin settings, audit logs, quotas, monitoring, backups/retention.

**Implementation caution:** uncommon/legacy extensions and vendor associations must be verified against the target machine fleet and software manuals. The extension list is not a universal compatibility guarantee.


---

## 18. Enhanced visual search, previews, navigation, themes, and languages

### 18.1 Design image preview after search
- Each design result shows a **View Image / Preview** action when a preview image exists.
- Open a modal or detail visualizer with fit-to-screen, zoom in/out, reset zoom, and close.
- Show design name, original filename, format, machine brand/model (if supplied), size, and upload date.
- If no preview exists, show “Preview not available” while retaining metadata and download actions.
- Do not assume every embroidery format can be rendered directly. MVP previews can be uploaded as PNG/JPG assets; automated previews require a trusted format-aware service.
- Preview access must follow the design's access permissions.

### 18.2 Search by image
Add a **Search by Image** action near the main search bar. Users can upload JPG, JPEG, or PNG reference images and search for visually similar designs already in the library.

Flow:
1. User selects Search by Image and uploads a reference image.
2. Validate type and configurable size limit; show a thumbnail with remove/replace.
3. Send it to a trusted backend image-search process.
4. Compare its visual embedding with embeddings generated from library design preview images.
5. Return ranked approximate matches with preview, design name, format, and open-design action.
6. Allow text query and filters to be combined with image search.
7. Show a helpful no-match/error state.

Implementation:
- Image upload alone does not implement visual search. Add an image-embedding pipeline and vector similarity search, for example with `pgvector` in Supabase Postgres.
- Only designs with preview images can participate.
- Similarity is approximate; do not claim exact matching or stitch-level understanding.
- Delete temporary query images after processing unless explicitly saved.

### 18.3 Recent page
- Add a dedicated **Recent** page in the main navigation.
- Show designs recently viewed by the signed-in user, newest activity first.
- Show thumbnail where available, design name, format, and last-viewed date/time.
- Track per-user history in `recent_design_views (id, user_id, design_id, viewed_at)`.
- Update the timestamp for repeat views rather than creating excessive duplicates.
- Respect access rules; deleted or inaccessible designs must not appear.

### 18.4 Navigation
Responsive navigation items:
- **Home / Library:** searchable design library.
- **Search by Image:** image upload and visual similarity search.
- **Recent:** current user's recent designs.
- **Upload Design:** single and ZIP upload; only for authorized uploaders.
- **Settings:** theme, language, and account preferences.
- **Profile / Sign out:** account controls.

Use a desktop top bar or compact sidebar and a mobile menu/drawer. Show active state, accessible labels, and keyboard support. Enforce upload permissions on the backend.

### 18.5 Light and dark themes
- Provide a visible Light/Dark toggle in navigation or Settings.
- Initial theme follows OS preference; users can explicitly override it.
- Persist explicit choice in profile or browser preference.
- Use theme tokens/CSS variables for surfaces, text, borders, accents, controls, focus, and hover.
- Maintain accessible contrast and visible focus in both themes; never communicate status by color alone.

### 18.6 Languages
Add a language selector in navigation or Settings. Supported languages:
| Language | Locale | Behavior |
|---|---|---|
| English | `en` | Default for new users |
| Telugu (తెలుగు) | `te` | User selectable |
| Hindi (हिन्दी) | `hi` | User selectable |

- Use a localization library such as `i18next` / `react-i18next`.
- Translate all UI labels, navigation, buttons, validation, upload states, empty states, and notifications.
- Persist selected language in profile; use local preference before sign-in.
- Use Unicode-compatible fonts and test Telugu/Devanagari layout on desktop and mobile.
- Never translate user-entered design names, filenames, tags, or notes.
- Fall back to English for missing translations.

## 19. Updated functional requirements
| ID | Requirement | Priority |
|---|---|---|
| FR-14 | Search results show Preview/View Image when a preview exists. | Must |
| FR-15 | Visualizer supports zoom, fit-to-screen, reset, and close. | Should |
| FR-16 | Users can upload JPG/JPEG/PNG reference images for visual search. | Must for visual-search release |
| FR-17 | Visual search compares query image with stored previews and returns ranked approximate matches. | Must for visual-search release |
| FR-18 | Recent page shows the signed-in user's recently viewed designs. | Must |
| FR-19 | Responsive navigation links Library, Search by Image, Recent, Upload, and Settings. | Must |
| FR-20 | Users can switch Light/Dark themes. | Must |
| FR-21 | UI supports English, Telugu, Hindi; English is default. | Must |
| FR-22 | Theme and language preferences persist. | Should |

## 20. Updated data model
| Table / field | Suggested columns | Purpose |
|---|---|---|
| `design_previews` | `id, design_id, storage_bucket, storage_path, width, height, created_at` | Preview/thumbnail references |
| `design_embeddings` | `id, design_id, embedding vector, model_name, created_at` | Vector embeddings for image similarity; use pgvector |
| `recent_design_views` | `id, user_id, design_id, viewed_at` | Per-user recent history |
| `profiles` preferences | `preferred_language, preferred_theme` | Persist user preferences |

Store image files in Supabase Storage; keep only paths and metadata in Postgres.

## 21. Updated acceptance criteria
1. A result with a preview has a working Preview action.
2. Visualizer shows the correct preview and supports zoom, fit, reset, and close.
3. Missing previews are clearly indicated; downloads remain available.
4. A user can upload a JPG/JPEG/PNG reference image and receive similar results when preview data exists.
5. Invalid/oversized images, no matches, and processing errors have clear messages.
6. Recent page shows only the current user's accessible recent designs.
7. Navigation works on desktop/mobile and respects permissions.
8. Light/Dark theme switching works and persists.
9. English, Telugu, and Hindi can be selected; English is the new-user default.
10. UI strings are translated but user-created design names and filenames remain unchanged.

## 22. Revised delivery phases
1. Foundation: React, Supabase, Auth, schema, RLS, private storage, responsive navigation.
2. Library: search, filters, details, signed downloads, preview visualizer.
3. Upload: single file, required name, ZIP upload, secure extraction, batch report.
4. UX: Recent page, themes, English/Telugu/Hindi localization.
5. Visual search: preview pipeline, image upload, embeddings, pgvector similarity search.
6. Hardening: admin settings, audit logs, quotas, accessibility, monitoring, backups, security testing.
