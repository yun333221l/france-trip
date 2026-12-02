# Carnet · 法國一人旅行
1. Supabase SQL Editor 執行：
   create table trip (id text primary key, data jsonb not null, updated_at timestamptz default now());
   alter table trip disable row level security;
   alter publication supabase_realtime add table trip;
2. 複製 .env.example 為 .env 並填入網址與 anon key（本機測試用：npm install && npm run dev）。
3. 上傳 GitHub、在 Vercel Import，環境變數填 VITE_SUPABASE_URL 與 VITE_SUPABASE_ANON_KEY。
4. 開啟網站會自動產生 ?trip=代碼，把完整網址收藏起來即可。
