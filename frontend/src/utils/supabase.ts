import { createClient } from "@supabase/supabase-js";

export function cleanEnvValue(value: string | undefined): string {
  return (value || "").trim().replace(/^["']|["']$/g, "");
}

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

const supabaseUrl = cleanEnvValue(import.meta.env.VITE_SUPABASE_URL);
const supabaseKey = cleanEnvValue(
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY,
);

export const isSupabaseConfigured = Boolean(supabaseUrl && isHttpUrl(supabaseUrl) && supabaseKey);

type DesignRow = {
  id: string;
  name: string;
  original_filename: string;
  extension: string;
  format_group: string | null;
  machine_brand: string | null;
  machine_model: string | null;
  category: string | null;
  tags: string[];
  notes: string | null;
  storage_bucket: string;
  storage_path: string;
  file_size_bytes: number;
  mime_type: string | null;
  upload_batch_id: string | null;
  uploaded_by: string | null;
  created_at: string;
  updated_at: string;
};

type Database = {
  public: {
    Tables: {
      designs: {
        Row: DesignRow;
        Insert: Partial<DesignRow>;
        Update: Partial<DesignRow>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

export const supabase = isSupabaseConfigured
  ? createClient<Database>(supabaseUrl, supabaseKey)
  : createClient<Database>("https://unconfigured.supabase.invalid", "unconfigured", {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });

export const DESIGN_COLUMNS =
  "id,name,original_filename,extension,storage_bucket,storage_path,machine_brand,machine_model,category,tags,notes,file_size_bytes,mime_type,created_at";

export const SUPPORTED_EXTENSIONS = [
  "dst", "dsb", "dsz", "pes", "pec", "jef", "jef+", "sew", "exp", "vp3", "vip",
  "hus", "xxx", "tap", "pcs", "pcd", "pcm", "cnd", "emd", "ksm", "u01", "emb",
  "art", "jan", "svg", "ai", "eps", "cdr", "dxf", "pdf", "png", "jpg", "jpeg", "bmp",
];
export const MAX_DESIGN_FILE_BYTES = 50 * 1024 * 1024;

export type Design = {
  id: string;
  name: string;
  original_filename: string;
  extension: string;
  storage_bucket: string;
  storage_path: string;
  machine_brand: string | null;
  machine_model: string | null;
  category: string | null;
  tags: string[];
  notes: string | null;
  file_size_bytes: number;
  created_at: string;
};
