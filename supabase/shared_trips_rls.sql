-- Schema & RLS mẫu cho bảng shared_trips trên Supabase
-- Chạy trong Supabase SQL Editor trước khi cấu hình NEXT_PUBLIC_SUPABASE_URL / ANON_KEY

CREATE TABLE IF NOT EXISTS public.shared_trips (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  created_at_ms BIGINT NOT NULL,
  manifest JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.shared_trips ENABLE ROW LEVEL SECURITY;

-- Cho phép mọi người xem hành trình chia sẻ khi biết slug
DROP POLICY IF EXISTS "shared_trips_public_select" ON public.shared_trips;
CREATE POLICY "shared_trips_public_select"
  ON public.shared_trips
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- Cho phép tạo mới bản ghi chia sẻ (không cho phép UPDATE ghi đè bản ghi đã có)
DROP POLICY IF EXISTS "shared_trips_public_insert" ON public.shared_trips;
CREATE POLICY "shared_trips_public_insert"
  ON public.shared_trips
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (slug IS NOT NULL AND length(slug) >= 6);

-- Khuyến nghị: Nếu muốn thu hồi link an toàn đa người dùng,
-- chuyển DELETE qua Edge Function kiểm tra owner_token thay vì mở DELETE trực tiếp cho anon.
DROP POLICY IF EXISTS "shared_trips_block_anon_update" ON public.shared_trips;
CREATE POLICY "shared_trips_block_anon_update"
  ON public.shared_trips
  FOR UPDATE
  TO anon, authenticated
  USING (false);
