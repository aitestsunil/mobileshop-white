import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

// ============================================================================
// Core E-Commerce & Repair Tables
// All monetary values are stored as integer paise (1 INR = 100 paise).
// ============================================================================

export const admins = sqliteTable(
  "admins",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: text("role", { enum: ["owner", "staff"] })
      .notNull()
      .default("staff"),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    createdAt: text("created_at")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
  },
  (table) => ({
    emailUniqueIdx: uniqueIndex("admins_email_unique_idx").on(table.email),
  }),
);

export const categories = sqliteTable(
  "categories",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    type: text("type", { enum: ["phone", "accessory"] }).notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => ({
    slugIdx: uniqueIndex("categories_slug_idx").on(table.slug),
  }),
);

export const products = sqliteTable(
  "products",
  {
    id: text("id").primaryKey(),
    type: text("type", { enum: ["preowned_phone", "accessory"] }).notNull(),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    brand: text("brand").notNull(),
    model: text("model"),
    description: text("description").notNull().default(""),
    /** Price in integer paise */
    price: integer("price").notNull(),
    /** Maximum Retail Price in integer paise */
    mrp: integer("mrp").notNull(),
    stock: integer("stock").notNull().default(0),
    /** Applies to preowned_phone only */
    condition: text("condition", { enum: ["like_new", "good", "fair"] }),
    storage: text("storage"),
    ram: text("ram"),
    color: text("color"),
    batteryHealth: integer("battery_health"),
    warrantyMonths: integer("warranty_months").notNull().default(0),
    /** Admin-only field; never expose in public API responses */
    imei: text("imei"),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    status: text("status", { enum: ["draft", "active", "sold"] })
      .notNull()
      .default("draft"),
    categoryId: text("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    createdAt: text("created_at")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
    updatedAt: text("updated_at")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
  },
  (table) => ({
    slugUniqueIdx: uniqueIndex("products_slug_idx").on(table.slug),
    statusIdx: index("products_status_idx").on(table.status),
  }),
);

export const productImages = sqliteTable("product_images", {
  id: text("id").primaryKey(),
  productId: text("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  r2Key: text("r2_key").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const customers = sqliteTable(
  "customers",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    email: text("email"),
    address: text("address"),
    city: text("city"),
    pincode: text("pincode"),
    createdAt: text("created_at")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
  },
  (table) => ({
    phoneUniqueIdx: uniqueIndex("customers_phone_idx").on(table.phone),
  }),
);

export const orders = sqliteTable(
  "orders",
  {
    id: text("id").primaryKey(),
    /** Generated with prefix from settings.business.order_prefix (e.g. ORD-1001) */
    orderNumber: text("order_number").notNull(),
    customerId: text("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    status: text("status", {
      enum: [
        "pending",
        "confirmed",
        "packed",
        "shipped",
        "delivered",
        "cancelled",
      ],
    })
      .notNull()
      .default("pending"),
    paymentMethod: text("payment_method", {
      enum: ["cod", "pay_at_shop", "razorpay"],
    }).notNull(),
    paymentStatus: text("payment_status", {
      enum: ["unpaid", "paid", "refunded"],
    })
      .notNull()
      .default("unpaid"),
    /** Subtotal in integer paise */
    subtotal: integer("subtotal").notNull(),
    /** Discount in integer paise */
    discount: integer("discount").notNull().default(0),
    /** Total in integer paise */
    total: integer("total").notNull(),
    notes: text("notes"),
    createdAt: text("created_at")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
  },
  (table) => ({
    orderNumberUniqueIdx: uniqueIndex("orders_order_number_idx").on(
      table.orderNumber,
    ),
    statusIdx: index("orders_status_idx").on(table.status),
  }),
);

export const orderItems = sqliteTable("order_items", {
  id: text("id").primaryKey(),
  orderId: text("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  productId: text("product_id").references(() => products.id, {
    onDelete: "set null",
  }),
  titleSnapshot: text("title_snapshot").notNull(),
  /** Unit price in integer paise */
  price: integer("price").notNull(),
  qty: integer("qty").notNull(),
});

export const orderStatusLog = sqliteTable("order_status_log", {
  id: text("id").primaryKey(),
  orderId: text("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  status: text("status", {
    enum: [
      "pending",
      "confirmed",
      "packed",
      "shipped",
      "delivered",
      "cancelled",
    ],
  }).notNull(),
  note: text("note"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const repairServices = sqliteTable("repair_services", {
  id: text("id").primaryKey(),
  brand: text("brand").notNull(),
  model: text("model").notNull(),
  issue: text("issue", {
    enum: [
      "screen",
      "battery",
      "charging",
      "camera",
      "speaker",
      "water_damage",
      "software",
      "other",
    ],
  }).notNull(),
  /** Starting estimate in integer paise */
  priceFrom: integer("price_from").notNull(),
  /** Upper estimate in integer paise */
  priceTo: integer("price_to").notNull(),
  estTime: text("est_time").notNull(),
});

export const repairBookings = sqliteTable(
  "repair_bookings",
  {
    id: text("id").primaryKey(),
    /** Generated with prefix from settings.business.repair_prefix (e.g. RPR-1001) */
    bookingCode: text("booking_code").notNull(),
    customerId: text("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    brand: text("brand").notNull(),
    model: text("model").notNull(),
    issue: text("issue", {
      enum: [
        "screen",
        "battery",
        "charging",
        "camera",
        "speaker",
        "water_damage",
        "software",
        "other",
      ],
    }).notNull(),
    description: text("description"),
    serviceType: text("service_type", {
      enum: ["walk_in", "pickup"],
    }).notNull(),
    preferredDate: text("preferred_date"),
    preferredSlot: text("preferred_slot"),
    status: text("status", {
      enum: [
        "booked",
        "received",
        "diagnosing",
        "awaiting_approval",
        "repairing",
        "ready",
        "delivered",
        "cancelled",
      ],
    })
      .notNull()
      .default("booked"),
    /** Quoted price in integer paise */
    quotedPrice: integer("quoted_price"),
    /** Final price in integer paise */
    finalPrice: integer("final_price"),
    /** Advance paid in integer paise */
    advancePaid: integer("advance_paid").notNull().default(0),
    pickupAddress: text("pickup_address"),
    deviceColor: text("device_color"),
    /** Admin-only field; never expose in public API responses */
    devicePasswordNote: text("device_password_note"),
    estimatedReadyAt: text("estimated_ready_at"),
    deliveredAt: text("delivered_at"),
    cancelReason: text("cancel_reason"),
    technicianNotes: text("technician_notes"),
    createdAt: text("created_at")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
    updatedAt: text("updated_at")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
  },
  (table) => ({
    bookingCodeUniqueIdx: uniqueIndex("repair_bookings_booking_code_idx").on(
      table.bookingCode,
    ),
    statusIdx: index("repair_bookings_status_idx").on(table.status),
  }),
);

export const repairStatusLog = sqliteTable("repair_status_log", {
  id: text("id").primaryKey(),
  bookingId: text("booking_id")
    .notNull()
    .references(() => repairBookings.id, { onDelete: "cascade" }),
  status: text("status", {
    enum: [
      "booked",
      "received",
      "diagnosing",
      "awaiting_approval",
      "repairing",
      "ready",
      "delivered",
      "cancelled",
    ],
  }).notNull(),
  note: text("note"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const loginAttempts = sqliteTable(
  "login_attempts",
  {
    email: text("email").notNull(),
    ip: text("ip").notNull(),
    attempts: integer("attempts").notNull().default(0),
    lockedUntil: text("locked_until"),
  },
  (table) => ({
    emailIpUniqueIdx: uniqueIndex("login_attempts_email_ip_idx").on(
      table.email,
      table.ip,
    ),
  }),
);

// ============================================================================
// White-Label CMS & Settings Tables
// ============================================================================

export type SettingKey =
  | "brand"
  | "theme"
  | "contact"
  | "business"
  | "seo"
  | "social"
  | "features"
  | "repair_slots"
  | "repair_templates"
  | "order_templates";

export const settings = sqliteTable("settings", {
  key: text("key").$type<SettingKey>().primaryKey(),
  /** JSON-encoded configuration object */
  value: text("value").notNull(),
  updatedAt: text("updated_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export interface ContentBlock {
  type: "hero" | "text" | "features" | "cta" | "contact_info";
  data: Record<string, unknown>;
}

export const pages = sqliteTable(
  "pages",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    status: text("status", { enum: ["draft", "published"] })
      .notNull()
      .default("draft"),
    showInMenu: integer("show_in_menu", { mode: "boolean" })
      .notNull()
      .default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    /** JSON-encoded array of ContentBlock objects */
    blocks: text("blocks").notNull().default("[]"),
    createdAt: text("created_at")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
    updatedAt: text("updated_at")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
  },
  (table) => ({
    slugUniqueIdx: uniqueIndex("pages_slug_idx").on(table.slug),
    statusIdx: index("pages_status_idx").on(table.status),
  }),
);

export interface MenuItem {
  label: string;
  url?: string;
  page_id?: string;
  sort_order: number;
}

export const menus = sqliteTable("menus", {
  id: text("id").primaryKey(),
  location: text("location", { enum: ["header", "footer"] }).notNull(),
  /** JSON-encoded array of MenuItem objects */
  items: text("items").notNull().default("[]"),
});

export const banners = sqliteTable("banners", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  subtitle: text("subtitle"),
  imageKey: text("image_key"),
  buttonText: text("button_text"),
  buttonUrl: text("button_url"),
  placement: text("placement", {
    enum: ["home_hero", "home_middle", "announcement_bar"],
  }).notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  startsAt: text("starts_at"),
  endsAt: text("ends_at"),
});
