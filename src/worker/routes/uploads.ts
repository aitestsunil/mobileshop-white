import { Hono } from "hono";
import { detectImageType } from "../lib/validation";
import type { AppVariables } from "../middleware/auth";
import type { Env } from "../types";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export const uploadsRouter = new Hono<{
  Bindings: Env;
  Variables: AppVariables;
}>();

// POST /api/admin/uploads
uploadsRouter.post("/uploads", async (c) => {
  try {
    const formData = await c.req.formData().catch(() => null);
    if (!formData) {
      return c.json({ error: "Expected multipart form data." }, 400);
    }

    const rawEntry = formData.get("file");
    if (!rawEntry || typeof rawEntry === "string") {
      return c.json({ error: "Missing file field in upload." }, 400);
    }
    const file = rawEntry as unknown as {
      size: number;
      arrayBuffer: () => Promise<ArrayBuffer>;
    };

    if (file.size === 0) {
      return c.json({ error: "Uploaded file is empty." }, 400);
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return c.json({ error: "Image must be 5 MB or smaller." }, 400);
    }

    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const detected = detectImageType(bytes);

    if (!detected) {
      return c.json(
        { error: "Only valid JPG, PNG, and WebP images are allowed." },
        400,
      );
    }

    const key = `products/${crypto.randomUUID()}.${detected.ext}`;
    await c.env.MEDIA.put(key, buffer, {
      httpMetadata: {
        contentType: detected.mime,
        cacheControl: "public, max-age=31536000, immutable",
      },
    });

    return c.json(
      {
        key,
        url: `/media/${key}`,
        contentType: detected.mime,
      },
      201,
    );
  } catch (err) {
    console.error("POST /api/admin/uploads error:", err);
    return c.json({ error: "Image upload failed." }, 500);
  }
});
