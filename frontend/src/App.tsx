import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { useTranslation } from "react-i18next";
import {
  DESIGN_COLUMNS,
  Design,
  MAX_DESIGN_FILE_BYTES,
  SUPPORTED_EXTENSIONS,
  cleanEnvValue,
  isSupabaseConfigured,
  supabase,
} from "./utils/supabase";
import { createPreviewBlob, supportsPreview } from "./utils/embroideryPreview";
import "./i18n";

type View = "library" | "recent" | "upload" | "settings";
type PreviewState = "loading" | "ready" | "error" | "unsupported";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function formatError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null) {
    const parts: string[] = [];
    if ("message" in error && typeof error.message === "string") parts.push(error.message);
    if ("details" in error && typeof error.details === "string" && error.details) {
      parts.push(error.details);
    }
    if ("hint" in error && typeof error.hint === "string" && error.hint) {
      parts.push(`Hint: ${error.hint}`);
    }
    if ("code" in error && typeof error.code === "string" && error.code) {
      parts.push(`Code: ${error.code}`);
    }
    return parts.length ? parts.join(" — ") : JSON.stringify(error) || "Unknown error";
  }
  return String(error);
}

export function App() {
  const { t, i18n } = useTranslation();
  const allowedLoginEmail = cleanEnvValue(import.meta.env.VITE_LIBRARY_LOGIN_EMAIL).toLowerCase();
  const [view, setView] = useState<View>("library");
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginNotice, setLoginNotice] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [passwordResetting, setPasswordResetting] = useState(false);
  const [passwordRecoveryMode, setPasswordRecoveryMode] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [passwordUpdating, setPasswordUpdating] = useState(false);
  const [selected, setSelected] = useState<Design | null>(null);
  const [items, setItems] = useState<Design[]>([]);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [previewStates, setPreviewStates] = useState<Record<string, PreviewState>>({});
  const [previewErrors, setPreviewErrors] = useState<Record<string, string>>({});
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState("");
  const [extension, setExtension] = useState("");
  const [brand, setBrand] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [theme, setTheme] = useState(localStorage.getItem("library-theme") || "light");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [designName, setDesignName] = useState("");
  const [designFiles, setDesignFiles] = useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const [machineBrand, setMachineBrand] = useState("");
  const [machineModel, setMachineModel] = useState("");
  const [designCategory, setDesignCategory] = useState("");
  const [designTags, setDesignTags] = useState("");
  const [designNotes, setDesignNotes] = useState("");
  const previewRequests = useRef(new Map<string, Promise<void>>());
  const previewUrlsRef = useRef(new Map<string, string>());
  const previewObjectUrls = useRef(new Set<string>());
  const previewMounted = useRef(true);
  const pageSize = 24;

  useEffect(() => {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const searchParams = new URLSearchParams(window.location.search);
    const urlError =
      hashParams.get("error_description")
      || searchParams.get("error_description")
      || hashParams.get("error")
      || searchParams.get("error");
    if (urlError) {
      setLoginError(urlError);
    }

    if (!isSupabaseConfigured) {
      setSession(null);
      setAuthLoading(false);
      return;
    }

    let active = true;
    const handleSession = (event: string, nextSession: Session | null) => {
      if (!active) return;
      if (nextSession && allowedLoginEmail && nextSession.user.email?.toLowerCase() !== allowedLoginEmail) {
        setSession(null);
        setAuthLoading(false);
        setLoginError(t("unauthorizedAccount"));
        window.setTimeout(() => {
          void supabase.auth.signOut().then(({ error }) => {
            if (active && error) setLoginError(error.message);
          });
        }, 0);
        return;
      }
      if (event === "PASSWORD_RECOVERY") setPasswordRecoveryMode(true);
      setSession(nextSession);
      setAuthLoading(false);
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange(handleSession);
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setLoginError(formatError(error));
        setAuthLoading(false);
        return;
      }
      handleSession("INITIAL_SESSION", data.session);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [allowedLoginEmail, t]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = i18n.language;
    localStorage.setItem("library-theme", theme);
  }, [theme, i18n.language]);

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    try {
      if (view === "recent") {
        const ids = JSON.parse(localStorage.getItem("recent-design-ids") || "[]") as string[];
        if (ids.length === 0) {
          setItems([]);
          setTotal(0);
          return;
        }
        const { data, error } = await supabase.from("designs").select(DESIGN_COLUMNS).in("id", ids);
        if (error) throw error;
        const byId = new Map((data || []).map((design) => [design.id, design]));
        const recent = ids.flatMap((id) => {
          const design = byId.get(id);
          return design ? [design] : [];
        });
        setItems(recent);
        setTotal(recent.length);
      } else {
        let request = supabase.from("designs").select(DESIGN_COLUMNS, { count: "exact" });
        const term = query.trim().replace(/[(),{}"\\%_*]/g, " ").trim();
        if (term) {
          request = request.or(
            `name.ilike.%${term}%,original_filename.ilike.%${term}%,notes.ilike.%${term}%,tags.cs.{${term}}`,
          );
        }
        if (extension) request = request.eq("extension", extension);
        if (brand.trim()) request = request.ilike("machine_brand", `%${brand.trim()}%`);
        if (category.trim()) request = request.ilike("category", `%${category.trim()}%`);
        request = request.order(sort === "name" ? "name" : sort === "size" ? "file_size_bytes" : "created_at", {
          ascending: sort === "name",
        });
        const { data, error, count } = await request.range((page - 1) * pageSize, page * pageSize - 1);
        if (error) throw error;
        setItems(data || []);
        setTotal(count || 0);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t("failed"));
    } finally {
      setLoading(false);
    }
  }, [view, query, extension, brand, category, sort, page, t]);

  useEffect(() => {
    if (!session) {
      setItems([]);
      setTotal(0);
      setLoading(false);
      return;
    }
    const timer = window.setTimeout(() => void loadLibrary(), 250);
    return () => window.clearTimeout(timer);
  }, [loadLibrary, session]);

  const ensurePreview = useCallback((design: Design): Promise<void> => {
    if (previewUrlsRef.current.has(design.id)) return Promise.resolve();
    const pending = previewRequests.current.get(design.id);
    if (pending) return pending;
    if (!supportsPreview(design.extension)) {
      setPreviewStates((current) => ({ ...current, [design.id]: "unsupported" }));
      return Promise.resolve();
    }

    setPreviewStates((current) => ({ ...current, [design.id]: "loading" }));
    const request = (async () => {
      try {
        const { data, error } = await supabase.storage
          .from(design.storage_bucket)
          .download(design.storage_path);
        if (error) throw error;
        if (!data) throw new Error("Supabase returned no design file.");

        const preview = await createPreviewBlob(design.extension, data);
        if (!previewMounted.current) return;
        const url = URL.createObjectURL(preview);
        previewUrlsRef.current.set(design.id, url);
        previewObjectUrls.current.add(url);
        setPreviewUrls((current) => ({ ...current, [design.id]: url }));
        setPreviewStates((current) => ({ ...current, [design.id]: "ready" }));
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        setPreviewErrors((current) => ({ ...current, [design.id]: reason }));
        setPreviewStates((current) => ({ ...current, [design.id]: "error" }));
      } finally {
        previewRequests.current.delete(design.id);
      }
    })();
    previewRequests.current.set(design.id, request);
    return request;
  }, []);

  useEffect(() => {
    let nextIndex = 0;
    const previewable = items.filter((design) => supportsPreview(design.extension));
    for (const design of items) {
      if (!supportsPreview(design.extension)) {
        setPreviewStates((current) => ({ ...current, [design.id]: "unsupported" }));
      }
    }
    const renderNext = async () => {
      while (nextIndex < previewable.length) {
        const design = previewable[nextIndex];
        nextIndex += 1;
        await ensurePreview(design);
      }
    };
    void Promise.all(
      Array.from({ length: Math.min(3, previewable.length) }, () => renderNext()),
    );
  }, [items, ensurePreview]);

  useEffect(() => {
    previewMounted.current = true;
    return () => {
      previewMounted.current = false;
      for (const url of previewObjectUrls.current) URL.revokeObjectURL(url);
    };
  }, []);

  async function download(design: Design) {
    try {
      const { data, error } = await supabase.storage
        .from(design.storage_bucket)
        .createSignedUrl(design.storage_path, 300);
      if (error) throw error;
      window.location.assign(data.signedUrl);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t("failed"));
    }
  }

  async function openDesign(design: Design) {
    try {
      const recentIds = JSON.parse(localStorage.getItem("recent-design-ids") || "[]") as string[];
      localStorage.setItem("recent-design-ids", JSON.stringify([design.id, ...recentIds.filter((id) => id !== design.id)].slice(0, 50)));
      const { data, error } = await supabase.from("designs").select(DESIGN_COLUMNS).eq("id", design.id).single();
      if (error) throw error;
      const detail = data as Design;
      setSelected(detail);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t("failed"));
    }
  }

  async function deleteDesign(design: Design) {
    if (deletingId) return;
    if (!window.confirm(t("confirmDelete", { name: design.name }))) return;

    setDeletingId(design.id);
    setMessage("");
    let recordDeleted = false;
    try {
      const { error: deleteError } = await supabase
        .from("designs")
        .delete()
        .eq("id", design.id)
        .select("id")
        .single();
      if (deleteError) throw deleteError;
      recordDeleted = true;

      setItems((current) => current.filter((item) => item.id !== design.id));
      setTotal((current) => Math.max(0, current - 1));
      setPage((current) => Math.min(current, Math.max(1, Math.ceil((total - 1) / pageSize))));
      setSelected((current) => current?.id === design.id ? null : current);
      setPreviewUrls((current) => Object.fromEntries(
        Object.entries(current).filter(([id]) => id !== design.id),
      ));
      setPreviewStates((current) => Object.fromEntries(
        Object.entries(current).filter(([id]) => id !== design.id),
      ));
      setPreviewErrors((current) => Object.fromEntries(
        Object.entries(current).filter(([id]) => id !== design.id),
      ));
      const previewUrl = previewUrlsRef.current.get(design.id);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        previewUrlsRef.current.delete(design.id);
        previewObjectUrls.current.delete(previewUrl);
      }

      const { error: storageError } = await supabase.storage
        .from(design.storage_bucket)
        .remove([design.storage_path]);
      if (storageError) {
        setMessage(t("recordDeletedStorageFailed", {
          path: design.storage_path,
          error: storageError.message,
        }));
        return;
      }
      setMessage(t("designDeleted", { name: design.name }));
    } catch (error) {
      let reason = formatError(error);
      if (reason.toLowerCase().includes("row-level security")) {
        reason = `${reason} ${t("deleteRlsHint")}`;
      }
      setMessage(recordDeleted
        ? t("recordDeletedStorageFailed", { path: design.storage_path, error: reason })
        : t("deleteFailed", { error: reason }));
    } finally {
      setDeletingId(null);
    }
  }

  async function addDesign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (designFiles.length === 0) return;
    if (!session) {
      setMessage(t("loginRequired"));
      return;
    }

    const uploads = designFiles.map((file) => {
      const extension = file.name.split(".").pop()?.toLowerCase() || "";
      const filenameName = file.name.replace(/\.[^.]+$/, "").trim().slice(0, 200);
      return {
        file,
        extension,
        name: designFiles.length === 1 ? designName.trim() : filenameName,
      };
    });
    const invalidFile = uploads.find(({ file, extension, name }) => (
      !SUPPORTED_EXTENSIONS.includes(extension)
      || file.size === 0
      || file.size > MAX_DESIGN_FILE_BYTES
      || !name
      || (file.type.startsWith("image/") && !["image/png", "image/jpeg", "image/bmp", "image/svg+xml"].includes(file.type))
    ));
    if (invalidFile) {
      const { file, extension } = invalidFile;
      const reason = !SUPPORTED_EXTENSIONS.includes(extension)
        ? "This file extension is not supported."
        : file.size === 0 || file.size > MAX_DESIGN_FILE_BYTES
          ? "Choose a non-empty file no larger than 50 MB."
          : file.type.startsWith("image/")
            ? "Image uploads must be PNG, JPG, JPEG, BMP, or SVG."
            : "Enter a design name.";
      setMessage(`${file.name}: ${reason}`);
      return;
    }

    setUploading(true);
    setMessage("");
    const uploadedIds: string[] = [];
    const failedFiles: File[] = [];
    const failures: string[] = [];
    try {
      for (const [index, item] of uploads.entries()) {
        const { file, extension, name } = item;
        const filename = file.name.replace(/[\\/#?%*:|"<>]/g, "_").slice(0, 200);
        const storagePath = `public/${crypto.randomUUID()}/${filename}`;
        setUploadProgress(t("uploadProgress", {
          current: index + 1,
          total: uploads.length,
          filename: file.name,
        }));

        try {
          const { error: storageError } = await supabase.storage
            .from("design-files")
            .upload(storagePath, file, { contentType: file.type || "application/octet-stream" });
          if (storageError) throw storageError;

          const { data, error: insertError } = await supabase
            .from("designs")
            .insert({
              name,
              original_filename: filename,
              extension,
              storage_bucket: "design-files",
              storage_path: storagePath,
              machine_brand: machineBrand.trim() || null,
              machine_model: machineModel.trim() || null,
              category: designCategory.trim() || null,
              tags: designTags.split(",").map((tag) => tag.trim()).filter(Boolean),
              notes: designNotes.trim() || null,
              file_size_bytes: file.size,
              mime_type: file.type || null,
              uploaded_by: session.user.id,
              upload_batch_id: null,
            })
            .select(DESIGN_COLUMNS)
            .single();
          if (insertError) {
            throw new Error(`File reached storage, but its design record could not be saved: ${insertError.message}`);
          }
          uploadedIds.push(data.id);
        } catch (error) {
          failedFiles.push(file);
          failures.push(`${file.name}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }

      fileInput.current && (fileInput.current.value = "");
      setDesignFiles(failedFiles);
      setUploadProgress("");
      if (uploadedIds.length > 0) {
        const recentIds = JSON.parse(localStorage.getItem("recent-design-ids") || "[]") as string[];
        localStorage.setItem("recent-design-ids", JSON.stringify([...uploadedIds, ...recentIds].slice(0, 50)));
      }

      if (failures.length > 0) {
        if (failedFiles.length === 1 && uploads.length > 1) {
          setDesignName(failedFiles[0].name.replace(/\.[^.]+$/, "").slice(0, 200));
        }
        setMessage(`${t("uploadBatchResult", { uploaded: uploadedIds.length, failed: failures.length })}\n${failures.join("\n")}`);
        return;
      }

      setDesignName("");
      setMachineBrand("");
      setMachineModel("");
      setDesignCategory("");
      setDesignTags("");
      setDesignNotes("");
      setView("library");
      setPage(1);
      setQuery("");
      setMessage(uploadedIds.length === 1 ? t("uploaded") : t("uploadBatchSuccess", { count: uploadedIds.length }));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t("failed"));
    } finally {
      setUploading(false);
      setUploadProgress("");
    }
  }

  function previewLabel(design: Design): string {
    if (previewUrls[design.id]) return t("previewReady");
    const state = previewStates[design.id];
    if (state === "unsupported") return t("previewUnsupported", { format: design.extension.toUpperCase() });
    if (state === "error") return t("previewFailed");
    return t("previewGenerating");
  }

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginError("");
    setLoginNotice("");

    if (!isSupabaseConfigured) {
      setLoginError(t("supabaseConfigurationMissing"));
      return;
    }

    const identifier = loginUsername.trim().toLowerCase();
    if (!identifier || !loginPassword) {
      setLoginError(t("invalidCredentials"));
      return;
    }

    let targetEmail = "";
    if (identifier.includes("@")) {
      if (allowedLoginEmail && identifier !== allowedLoginEmail) {
        setLoginError(t("invalidCredentials"));
        return;
      }
      targetEmail = identifier;
    } else if (identifier === "soniesh") {
      if (!allowedLoginEmail) {
        setLoginError(t("enterEmailOrConfigureAuth"));
        return;
      }
      targetEmail = allowedLoginEmail;
    } else {
      setLoginError(t("invalidCredentials"));
      return;
    }

    setSigningIn(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: targetEmail,
        password: loginPassword,
      });
      if (error) {
        const message = error.message.toLowerCase();
        if (error.code === "invalid_credentials" || message.includes("invalid login credentials")) {
          setLoginError(t("invalidCredentials"));
        } else {
          setLoginError(formatError(error));
        }
        return;
      }
      if (!data.session) {
        setLoginError(t("invalidCredentials"));
        return;
      }
      if (allowedLoginEmail && data.session.user.email?.toLowerCase() !== allowedLoginEmail) {
        await supabase.auth.signOut();
        setLoginError(t("unauthorizedAccount"));
        return;
      }
      setSession(data.session);
      setLoginPassword("");
    } catch (error) {
      setLoginError(formatError(error));
    } finally {
      setSigningIn(false);
    }
  }

  async function requestPasswordReset() {
    setLoginError("");
    setLoginNotice("");
    if (!isSupabaseConfigured) {
      setLoginError(t("supabaseConfigurationMissing"));
      return;
    }

    const identifier = loginUsername.trim().toLowerCase();
    const resetEmail = allowedLoginEmail || (identifier.includes("@") ? identifier : "");
    if (!resetEmail) {
      setLoginError(t("enterEmailForReset"));
      return;
    }

    setPasswordResetting(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(resetEmail, {
        redirectTo: window.location.origin,
      });
      if (error) throw error;
      setLoginNotice(t("passwordResetSent"));
    } catch (error) {
      setLoginError(formatError(error));
    } finally {
      setPasswordResetting(false);
    }
  }

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginError("");
    setPasswordUpdating(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setPasswordRecoveryMode(false);
      setNewPassword("");
      setMessage(t("passwordUpdated"));
      window.history.replaceState(null, document.title, window.location.pathname);
    } catch (error) {
      setLoginError(formatError(error));
    } finally {
      setPasswordUpdating(false);
    }
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) setMessage(error.message);
  }

  const title = selected ? selected.name : view === "recent" ? t("recentTitle") : view === "upload" ? t("upload") : view === "settings" ? t("settings") : t("library");

  if (authLoading) {
    return <main className="auth-page"><p className="auth-loading">{t("checkingSession")}</p></main>;
  }

  if (passwordRecoveryMode && session) {
    return (
      <main className="auth-page">
        <section className="auth-card">
          <div className="auth-brand"><span className="brand-mark">TL</span><span>Thread<span className="wordmark-light">Library</span></span></div>
          <p className="eyebrow">{t("library")}</p>
          <h1>{t("setNewPassword")}</h1>
          <p className="auth-description">{t("setNewPasswordDescription")}</p>
          {loginError && <div className="auth-error" role="alert">{loginError}</div>}
          <form className="auth-form" onSubmit={(event) => void updatePassword(event)}>
            <label>
              {t("newPassword")}
              <input
                autoComplete="new-password"
                required
                minLength={6}
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
              />
            </label>
            <button className="primary" disabled={passwordUpdating}>
              {passwordUpdating ? t("savingPassword") : t("savePassword")}
            </button>
          </form>
        </section>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="auth-page">
        <section className="auth-card">
          <div className="auth-brand"><span className="brand-mark">TL</span><span>Thread<span className="wordmark-light">Library</span></span></div>
          <p className="eyebrow">{t("library")}</p>
          <h1>{t("signInTitle")}</h1>
          <p className="auth-description">{t("signInDescription")}</p>
          {!isSupabaseConfigured && <div className="auth-error" role="alert">{t("supabaseConfigurationMissing")}</div>}
          {loginError && <div className="auth-error" role="alert">{loginError}</div>}
          {loginNotice && <div className="auth-success" role="status">{loginNotice}</div>}
          <form className="auth-form" onSubmit={(event) => void signIn(event)}>
            <label>
              {allowedLoginEmail ? t("usernameOrEmail") : t("email")}
              <input
                autoComplete="username"
                required
                type={allowedLoginEmail ? "text" : "email"}
                value={loginUsername}
                onChange={(event) => setLoginUsername(event.target.value)}
                placeholder={allowedLoginEmail ? "Soniesh" : "name@example.com"}
              />
            </label>
            <label>
              {t("password")}
              <input
                autoComplete="current-password"
                required
                type="password"
                value={loginPassword}
                onChange={(event) => setLoginPassword(event.target.value)}
              />
            </label>
            <button className="primary" disabled={signingIn || !isSupabaseConfigured}>
              {signingIn ? t("signingIn") : t("signIn")}
            </button>
          </form>
          <button
            className="auth-forgot"
            type="button"
            disabled={passwordResetting || !isSupabaseConfigured}
            onClick={() => void requestPasswordReset()}
          >
            {passwordResetting ? t("sendingResetEmail") : t("forgotPassword")}
          </button>
        </section>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="wordmark" onClick={() => { setSelected(null); setView("library"); }} aria-label={t("library")}>
          <span className="brand-mark">TL</span><span>Thread<span className="wordmark-light">Library</span></span>
        </button>
        <nav aria-label="Main navigation">
          {(["library", "recent", "upload", "settings"] as View[]).map((item) => (
            <button key={item} className={view === item && !selected ? "nav-link active" : "nav-link"} onClick={() => { setView(item); setSelected(null); setMessage(""); }}>
              {t(item)}
            </button>
          ))}
          <button className="nav-link" onClick={() => void signOut()}>{t("signOut")}</button>
        </nav>
      </header>

      <main className="content">
        <div className="page-heading">
          <div><p className="eyebrow">YOUR STITCH COLLECTION</p><h1>{title}</h1></div>
          {view === "library" && !selected && <span className="result-count">{total} {t("results")}</span>}
        </div>

        {message && <div className="notice" role="status">{message}<button aria-label="Dismiss" onClick={() => setMessage("")}>×</button></div>}

        {selected ? (
          <section className="detail-card">
            <button className="text-button" onClick={() => setSelected(null)}>← {t("back")}</button>
            <div className="detail-grid">
              <div className={`detail-preview${previewUrls[selected.id] ? " has-preview" : ""}`}>
                {previewUrls[selected.id] ? (
                  <img src={previewUrls[selected.id]} alt={`Stitch preview of ${selected.name}`} />
                ) : (
                  <span>◇</span>
                )}
                <small>{previewLabel(selected)}</small>
              </div>
              <div className="detail-copy">
                <p className="eyebrow">{t("details")}</p><h2>{selected.name}</h2>
                <p className="muted">{selected.original_filename}</p>
                {previewErrors[selected.id] && <p className="preview-error">{t("previewError", { reason: previewErrors[selected.id] })}</p>}
                <dl>
                  <div><dt>Format</dt><dd>.{selected.extension}</dd></div>
                  <div><dt>{t("brand")}</dt><dd>{selected.machine_brand || "—"}</dd></div>
                  <div><dt>Machine model</dt><dd>{selected.machine_model || "—"}</dd></div>
                  <div><dt>{t("category")}</dt><dd>{selected.category || "—"}</dd></div>
                  <div><dt>File size</dt><dd>{formatBytes(selected.file_size_bytes)}</dd></div>
                  <div><dt>Uploaded</dt><dd>{new Date(selected.created_at).toLocaleDateString()}</dd></div>
                </dl>
                {selected.notes && <p>{selected.notes}</p>}
                <div className="detail-actions">
                  <button className="primary" onClick={() => void download(selected)}>{t("download")} ↓</button>
                  <button
                    className="danger-button"
                    disabled={Boolean(deletingId)}
                    onClick={() => void deleteDesign(selected)}
                  >
                    {deletingId === selected.id ? t("deleting") : t("delete")}
                  </button>
                </div>
              </div>
            </div>
          </section>
        ) : view === "upload" ? (
          <form className="upload-card" onSubmit={(event) => void addDesign(event)}>
            {designFiles.length <= 1 ? (
              <label>{t("designName")}<input required maxLength={200} value={designName} onChange={(event) => setDesignName(event.target.value)} placeholder="e.g. Meadow flowers" /></label>
            ) : (
              <p className="multi-upload-hint">{t("multipleFileHint")}</p>
            )}
            <label className="file-drop">
              <span className="upload-icon">↑</span>
              <strong>{designFiles.length ? designFiles.map((file) => file.name).join(", ") : t("chooseDesignFiles")}</strong>
              <small>Maximum 50 MB per file · recognized format does not guarantee machine compatibility</small>
              <input
                ref={fileInput}
                required
                type="file"
                multiple
                accept={SUPPORTED_EXTENSIONS.map((item) => `.${item}`).join(",")}
                onChange={(event) => {
                  const files = Array.from(event.currentTarget.files || []);
                  setDesignFiles(files);
                  if (files.length > 1) setDesignName("");
                }}
              />
            </label>
            {designFiles.length > 1 && (
              <div className="selected-files">
                <strong>{t("filesSelected", { count: designFiles.length })}</strong>
                <ul>{designFiles.map((file) => <li key={`${file.name}-${file.size}-${file.lastModified}`}>{file.name}</li>)}</ul>
              </div>
            )}
            <div className="metadata-fields">
              <label>{t("brand")}<input maxLength={100} value={machineBrand} onChange={(event) => setMachineBrand(event.target.value)} /></label>
              <label>Machine model<input maxLength={100} value={machineModel} onChange={(event) => setMachineModel(event.target.value)} /></label>
              <label>{t("category")}<input maxLength={100} value={designCategory} onChange={(event) => setDesignCategory(event.target.value)} /></label>
              <label>Tags<input maxLength={500} placeholder="floral, spring" value={designTags} onChange={(event) => setDesignTags(event.target.value)} /></label>
              <label className="wide-field">Notes<textarea maxLength={2000} rows={3} value={designNotes} onChange={(event) => setDesignNotes(event.target.value)} /></label>
            </div>
            {uploadProgress && <p className="upload-progress" role="status">{uploadProgress}</p>}
            <button className="primary" disabled={uploading || designFiles.length === 0}>{uploading ? t("uploading") : t("upload")}</button>
          </form>
        ) : view === "settings" ? (
          <section className="settings-card">
            <label>{t("theme")}
              <select value={theme} onChange={(event) => setTheme(event.target.value)}><option value="light">{t("light")}</option><option value="dark">{t("dark")}</option></select>
            </label>
            <label>{t("language")}
              <select value={i18n.language} onChange={(event) => { localStorage.setItem("library-language", event.target.value); void i18n.changeLanguage(event.target.value); }}>
                <option value="en">English</option><option value="te">తెలుగు</option><option value="hi">हिन्दी</option>
              </select>
            </label>
          </section>
        ) : (
          <>
            {view === "library" && (
              <section className="search-panel" aria-label="Search filters">
                <div className="search-input"><span>⌕</span><input aria-label={t("search")} placeholder={t("search")} value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} /></div>
                <div className="filters">
                  <select aria-label={t("all")} value={extension} onChange={(event) => setExtension(event.target.value)}>
                    <option value="">{t("all")}</option>{["dst", "pes", "jef", "exp", "vp3", "hus", "svg", "png", "jpg", "pdf"].map((item) => <option key={item} value={item}>.{item}</option>)}
                  </select>
                  <input aria-label={t("brand")} placeholder={t("brand")} value={brand} onChange={(event) => setBrand(event.target.value)} />
                  <input aria-label={t("category")} placeholder={t("category")} value={category} onChange={(event) => setCategory(event.target.value)} />
                  <select aria-label="Sort" value={sort} onChange={(event) => setSort(event.target.value)}><option value="newest">{t("newest")}</option><option value="name">{t("name")}</option><option value="size">{t("size")}</option></select>
                </div>
              </section>
            )}
            <section className="design-grid" aria-live="polite">
              {loading ? <p className="muted">{t("uploading")}</p> : items.length === 0 ? <p className="empty-state">{view === "recent" ? t("noRecent") : t("empty")}</p> : items.map((design) => (
                <article className="design-card" key={design.id}>
                  <button className="design-open" onClick={() => void openDesign(design)}>
                    <span className={`card-art${previewUrls[design.id] ? " has-preview" : ""}`}>
                      {previewUrls[design.id] ? (
                        <img src={previewUrls[design.id]} alt={`Stitch preview of ${design.name}`} />
                      ) : (
                        <span>◇</span>
                      )}
                      <small>{previewLabel(design)}</small>
                    </span>
                    <span className="card-info"><strong>{design.name}</strong><small>{design.original_filename}</small><span className="card-meta">{design.machine_brand || design.category || "Design file"} <span>{formatBytes(design.file_size_bytes)}</span></span></span>
                  </button>
                  <button
                    className="card-delete"
                    disabled={Boolean(deletingId)}
                    aria-label={t("deleteDesign", { name: design.name })}
                    title={t("deleteDesign", { name: design.name })}
                    onClick={() => void deleteDesign(design)}
                  >
                    {deletingId === design.id ? "…" : (
                      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                        <path d="M4 7h16M10 11v6m4-6v6M5 7l1 14h12l1-14M9 7V4h6v3" />
                      </svg>
                    )}
                  </button>
                </article>
              ))}
            </section>
            {view === "library" && total > pageSize && <div className="pagination"><button disabled={page === 1} onClick={() => setPage(page - 1)}>← Previous</button><span>Page {page} of {Math.ceil(total / pageSize)}</span><button disabled={page * pageSize >= total} onClick={() => setPage(page + 1)}>Next →</button></div>}
          </>
        )}
      </main>
      <footer>THREAD LIBRARY <span>•</span> Keep every stitch in its place.</footer>
    </div>
  );
}
