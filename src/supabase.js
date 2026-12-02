import { createClient } from "@supabase/supabase-js";
// 專案網址與 anon key 請放在 Vercel 的環境變數，不要用 service_role key
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);
