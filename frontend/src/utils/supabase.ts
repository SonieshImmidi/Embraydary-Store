import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error("Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in frontend/.env.local.");
}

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

export const supabase = createClient<Database>(supabaseUrl, supabaseKey);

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
