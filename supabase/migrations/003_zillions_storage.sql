-- ============================================================
-- 003_zillions_storage.sql
-- Storage bucket setup
--
-- NOTE: Supabase SQL editor cannot create storage buckets directly.
-- Run the companion script scripts/setup-storage-buckets.ts instead:
--
--   npx tsx scripts/setup-storage-buckets.ts
--
-- This file documents the bucket configuration for reference.
-- ============================================================

-- design-uploads bucket config:
--   name: design-uploads
--   public: false (private, signed URLs only)
--   file_size_limit: 52428800  (50 MB)
--   allowed_mime_types:
--     image/png
--     image/jpeg
--     image/gif
--     image/svg+xml
--     application/pdf
--     application/postscript
--     image/vnd.adobe.photoshop

-- canvas-renders bucket config:
--   name: canvas-renders
--   public: false (private, signed URLs only)
--   file_size_limit: 10485760  (10 MB)
--   allowed_mime_types:
--     image/png

-- Storage RLS policies (run these in SQL editor after buckets are created):

-- Service role has full access to design-uploads
create policy "design_uploads_service_role_all"
  on storage.objects for all
  using (
    bucket_id = 'design-uploads'
    and auth.role() = 'service_role'
  );

-- Users can upload to their own folder in design-uploads
create policy "design_uploads_user_insert"
  on storage.objects for insert
  with check (
    bucket_id = 'design-uploads'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

-- Users can read their own files in design-uploads
create policy "design_uploads_user_select"
  on storage.objects for select
  using (
    bucket_id = 'design-uploads'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

-- Service role has full access to canvas-renders
create policy "canvas_renders_service_role_all"
  on storage.objects for all
  using (
    bucket_id = 'canvas-renders'
    and auth.role() = 'service_role'
  );

-- Users can read their own canvas renders
create policy "canvas_renders_user_select"
  on storage.objects for select
  using (
    bucket_id = 'canvas-renders'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
