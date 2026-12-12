import {
  type UploadTaskSnapshot,
  deleteObject,
  getBytes,
  getDownloadURL,
  getMetadata,
  ref,
  uploadBytesResumable,
} from 'firebase/storage'
import { storage } from '@/lib/firebase'

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024
export const MAX_DESIGN_FILE_BYTES = 20 * 1024 * 1024

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const ALLOWED_DESIGN_TYPES = [...ALLOWED_IMAGE_TYPES, 'application/pdf']

export interface FileValidationResult {
  valid: boolean
  reason?: string
}

/**
 * Client-side pre-check only, for immediate UX feedback. This is NOT the
 * security boundary — storage.rules re-validates size/contentType
 * server-side on every write, since a browser-reported MIME type or a
 * tampered client can't be trusted (see docs/SECURITY_PLAN.md §5).
 */
export function validateImageFile(file: File): FileValidationResult {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return { valid: false, reason: `Unsupported file type "${file.type}". Allowed: JPEG, PNG, WEBP, GIF.` }
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { valid: false, reason: `File is too large (max ${MAX_IMAGE_BYTES / (1024 * 1024)}MB).` }
  }
  return { valid: true }
}

export function validateDesignFile(file: File): FileValidationResult {
  if (!ALLOWED_DESIGN_TYPES.includes(file.type)) {
    return { valid: false, reason: `Unsupported file type "${file.type}". Allowed: JPEG, PNG, WEBP, GIF, PDF.` }
  }
  if (file.size > MAX_DESIGN_FILE_BYTES) {
    return { valid: false, reason: `File is too large (max ${MAX_DESIGN_FILE_BYTES / (1024 * 1024)}MB).` }
  }
  return { valid: true }
}

// ---- Path builders (must match storage.rules path families exactly) ----

export const storagePaths = {
  customRequestAttachment: (uid: string, requestId: string, fileName: string) =>
    `custom-requests/${uid}/${requestId}/${fileName}`,
  orderProductionPhoto: (orderId: string, fileName: string) => `orders/${orderId}/production/${fileName}`,
  orderQualityControlPhoto: (orderId: string, fileName: string) =>
    `orders/${orderId}/quality-control/${fileName}`,
  pendingReviewPhoto: (reviewId: string, fileName: string) => `reviews/${reviewId}/${fileName}`,
  approvedReviewPhoto: (reviewId: string, fileName: string) => `reviews-public/${reviewId}/${fileName}`,
  catalogueImage: (productId: string, fileName: string) => `catalogue/${productId}/${fileName}`,
  categoryImage: (categoryId: string, fileName: string) => `categories/${categoryId}/${fileName}`,
}

export interface UploadHandle {
  /** Resolves with the storage path once the upload completes. */
  promise: Promise<string>
  cancel: () => void
}

/**
 * Uploads a file with resumable progress reporting. Returns both the
 * completion promise and a cancel handle so the UI can offer a "remove
 * before submit" action while the upload is in flight.
 */
export function uploadFile(
  path: string,
  file: File,
  onProgress?: (percent: number, snapshot: UploadTaskSnapshot) => void,
): UploadHandle {
  const storageRef = ref(storage, path)
  const task = uploadBytesResumable(storageRef, file, { contentType: file.type })

  const promise = new Promise<string>((resolve, reject) => {
    task.on(
      'state_changed',
      (snapshot) => {
        const percent = snapshot.totalBytes > 0 ? (snapshot.bytesTransferred / snapshot.totalBytes) * 100 : 0
        onProgress?.(percent, snapshot)
      },
      (error) => reject(error),
      () => resolve(path),
    )
  })

  return { promise, cancel: () => task.cancel() }
}

export async function deleteFile(path: string): Promise<void> {
  await deleteObject(ref(storage, path))
}

/**
 * For paths that are genuinely public (catalogue images, approved review
 * photos) — fine to hand the browser a direct URL since the bucket path
 * itself has no confidentiality requirement.
 */
export async function getPublicFileUrl(path: string): Promise<string> {
  return getDownloadURL(ref(storage, path))
}

/**
 * For private paths (custom-request attachments, order production photos,
 * pending review photos). Deliberately does NOT use getDownloadURL — that
 * API embeds a long-lived access token in the URL itself, which would let
 * anyone holding the URL bypass Storage Rules entirely. Instead this reads
 * the bytes through the authenticated SDK (so storage.rules is enforced on
 * every access) and hands back a short-lived, this-tab-only object URL.
 *
 * Callers must revoke the returned URL (URL.revokeObjectURL) once the image
 * element/preview using it is no longer needed, to avoid leaking memory.
 */
export async function getPrivateFileObjectUrl(path: string): Promise<string> {
  const fileRef = ref(storage, path)
  const [bytes, metadata] = await Promise.all([getBytes(fileRef), getMetadata(fileRef)])
  // Without the real contentType, a browser falls back to treating the
  // blob as unknown/octet-stream — a PDF then never renders (an <img> or
  // <iframe> pointed at it just spins) even though the bytes are correct.
  const blob = new Blob([bytes], { type: metadata.contentType ?? 'application/octet-stream' })
  return URL.createObjectURL(blob)
}
