/**
 * Supabase Client for Storage Operations
 * Used for uploading/managing orientation media files
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';

let supabaseClient: SupabaseClient | null = null;

/**
 * Get or create Supabase client singleton
 */
export function getSupabaseClient(): SupabaseClient {
  if (!supabaseClient) {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;

    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_KEY environment variables');
    }

    supabaseClient = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    console.log('✅ Supabase client initialized');
  }

  return supabaseClient;
}

/**
 * Storage bucket names
 */
export const STORAGE_BUCKETS = {
  ORIENTATION_MEDIA: 'orientation-media',
} as const;

/**
 * Allowed media types and their MIME types
 */
export const ALLOWED_MEDIA_TYPES = {
  image: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
  video: ['video/mp4', 'video/webm', 'video/quicktime'],
  pdf: ['application/pdf'],
  ppt: [
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  ],
} as const;

/**
 * Get media type from MIME type
 */
export function getMediaTypeFromMime(mimeType: string): string | null {
  for (const [type, mimes] of Object.entries(ALLOWED_MEDIA_TYPES)) {
    if ((mimes as readonly string[]).includes(mimeType)) {
      return type;
    }
  }
  return null;
}

/**
 * Check if MIME type is allowed
 */
export function isAllowedMimeType(mimeType: string): boolean {
  return getMediaTypeFromMime(mimeType) !== null;
}

/**
 * Upload file to Supabase Storage
 */
export async function uploadToStorage(
  bucket: string,
  path: string,
  file: Buffer,
  contentType: string
): Promise<{ publicUrl: string; storagePath: string }> {
  const supabase = getSupabaseClient();

  const { data, error } = await supabase.storage
    .from(bucket)
    .upload(path, file, {
      contentType,
      upsert: true,
    });

  if (error) {
    throw new Error(`Failed to upload file: ${error.message}`);
  }

  // Get public URL
  const { data: urlData } = supabase.storage
    .from(bucket)
    .getPublicUrl(path);

  return {
    publicUrl: urlData.publicUrl,
    storagePath: data.path,
  };
}

/**
 * Delete file from Supabase Storage
 */
export async function deleteFromStorage(
  bucket: string,
  path: string
): Promise<void> {
  const supabase = getSupabaseClient();

  const { error } = await supabase.storage
    .from(bucket)
    .remove([path]);

  if (error) {
    throw new Error(`Failed to delete file: ${error.message}`);
  }
}

/**
 * List files in a bucket path
 */
export async function listStorageFiles(
  bucket: string,
  path: string = ''
): Promise<any[]> {
  const supabase = getSupabaseClient();

  const { data, error } = await supabase.storage
    .from(bucket)
    .list(path);

  if (error) {
    throw new Error(`Failed to list files: ${error.message}`);
  }

  return data || [];
}

/**
 * Initialize storage bucket if not exists
 * Note: This should be run once during setup or via Supabase dashboard
 */
export async function initializeStorageBucket(): Promise<void> {
  const supabase = getSupabaseClient();

  // Check if bucket exists
  const { data: buckets } = await supabase.storage.listBuckets();
  const bucketExists = buckets?.some(b => b.name === STORAGE_BUCKETS.ORIENTATION_MEDIA);

  if (!bucketExists) {
    const { error } = await supabase.storage.createBucket(STORAGE_BUCKETS.ORIENTATION_MEDIA, {
      public: true, // Make files publicly accessible
      fileSizeLimit: 50 * 1024 * 1024, // 50MB limit (Supabase free tier)
      allowedMimeTypes: [
        ...ALLOWED_MEDIA_TYPES.image,
        ...ALLOWED_MEDIA_TYPES.video,
        ...ALLOWED_MEDIA_TYPES.pdf,
        ...ALLOWED_MEDIA_TYPES.ppt,
      ],
    });

    if (error) {
      console.error('Failed to create storage bucket:', error);
    } else {
      console.log('✅ Created orientation-media storage bucket');
    }
  }
}
