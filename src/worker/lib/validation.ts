import { z } from "zod";

export function slugify(input: string): string {
  const slug = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "item";
}

export type DetectedImageType = {
  mime: "image/jpeg" | "image/png" | "image/webp";
  ext: "jpg" | "png" | "webp";
};

/**
 * Validates image file type by inspecting magic bytes (file signature),
 * not relying solely on file extension or client-supplied Content-Type.
 */
export function detectImageType(bytes: Uint8Array): DetectedImageType | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mime: "image/webp", ext: "webp" };
  }

  return null;
}

export const productBaseSchema = z.object({
  type: z.enum(["preowned_phone", "accessory"]),
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(200),
  slug: z.string().trim().max(200).optional(),
  brand: z.string().trim().min(1, "Brand is required").max(100),
  model: z.string().trim().max(200).optional().nullable(),
  description: z.string().trim().max(5000).optional().default(""),
  /** Integer paise */
  price: z.number().int().min(0, "Price must be non-negative"),
  /** Integer paise */
  mrp: z.number().int().min(0, "MRP must be non-negative"),
  stock: z.number().int().min(0).default(0),
  condition: z.enum(["like_new", "good", "fair"]).optional().nullable(),
  storage: z.string().trim().max(50).optional().nullable(),
  ram: z.string().trim().max(50).optional().nullable(),
  color: z.string().trim().max(50).optional().nullable(),
  batteryHealth: z.number().int().min(0).max(100).optional().nullable(),
  warrantyMonths: z.number().int().min(0).max(120).optional().default(0),
  imei: z.string().trim().max(32).optional().nullable(),
  seoTitle: z.string().trim().max(120).optional().nullable(),
  seoDescription: z.string().trim().max(320).optional().nullable(),
  status: z.enum(["draft", "active", "sold"]).default("draft"),
  categoryId: z.string().trim().optional().nullable(),
  imageKeys: z.array(z.string().trim().min(1)).optional(),
});

export const bulkProductActionSchema = z.object({
  ids: z.array(z.string().trim().min(1)).min(1, "Select at least one product"),
  action: z.enum(["activate", "draft", "mark_sold", "delete"]),
});

export const reorderImagesSchema = z.object({
  imageIds: z.array(z.string().trim().min(1)),
});

export const categorySchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  slug: z.string().trim().max(120).optional(),
  type: z.enum(["phone", "accessory"]),
  sortOrder: z.number().int().min(0).optional().default(0),
});
