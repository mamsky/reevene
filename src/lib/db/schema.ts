import {
  bigint,
  boolean,
  foreignKey,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

/**
 * Full database schema for the Reevene catalog CMS.
 *
 * Conventions applied to every table:
 *  - `id` is a 36-char `varchar` holding a UUIDv4 generated in the app layer
 *    (`crypto.randomUUID()`), never a MySQL auto-increment. This keeps ids
 *    unguessable in URLs and lets the app build a row before it touches the DB.
 *  - charset `utf8mb4` + collation `utf8mb4_0900_ai_ci` so Indonesian text and
 *    emoji round-trip correctly and comparisons are accent-insensitive.
 *  - `timestamp` columns are stored in UTC; the pool sets `timezone: "Z"`.
 */

const id = () =>
  varchar("id", { length: 36 })
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const createdAt = () => timestamp("createdAt").notNull().defaultNow();
const updatedAt = () =>
  timestamp("updatedAt").notNull().defaultNow().onUpdateNow();

// ---------------------------------------------------------------------------
// Better Auth tables — column names and shapes must match what the
// drizzleAdapter expects, otherwise sign-in silently fails at runtime.
// ---------------------------------------------------------------------------

export const user = mysqlTable(
  "user",
  {
    id: id(),
    name: varchar("name", { length: 255 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    emailVerified: boolean("emailVerified").notNull().default(false),
    image: text("image"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    role: mysqlEnum("role", ["user", "admin"]).notNull().default("user"),
    banned: boolean("banned").notNull().default(false),
    banReason: text("banReason"),
    banExpires: timestamp("banExpires"),
    twoFactorEnabled: boolean("twoFactorEnabled").notNull().default(false),
  },
  (t) => [uniqueIndex("user_email_unique").on(t.email)],
);

export const session = mysqlTable(
  "session",
  {
    id: id(),
    expiresAt: timestamp("expiresAt").notNull(),
    token: varchar("token", { length: 255 }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    ipAddress: varchar("ipAddress", { length: 255 }),
    userAgent: text("userAgent"),
    userId: varchar("userId", { length: 36 }).notNull(),
    impersonatedBy: varchar("impersonatedBy", { length: 255 }),
  },
  (t) => [
    uniqueIndex("session_token_unique").on(t.token),
    index("session_userId_idx").on(t.userId),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [user.id],
      name: "session_userId_fk",
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
  ],
);

export const account = mysqlTable(
  "account",
  {
    id: id(),
    accountId: varchar("accountId", { length: 255 }).notNull(),
    providerId: varchar("providerId", { length: 255 }).notNull(),
    userId: varchar("userId", { length: 36 }).notNull(),
    accessToken: text("accessToken"),
    refreshToken: text("refreshToken"),
    idToken: text("idToken"),
    accessTokenExpiresAt: timestamp("accessTokenExpiresAt"),
    refreshTokenExpiresAt: timestamp("refreshTokenExpiresAt"),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("account_userId_idx").on(t.userId),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [user.id],
      name: "account_userId_fk",
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
  ],
);

export const verification = mysqlTable(
  "verification",
  {
    id: id(),
    identifier: varchar("identifier", { length: 255 }).notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expiresAt").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

export const twoFactor = mysqlTable(
  "twoFactor",
  {
    id: id(),
    secret: text("secret").notNull(),
    backupCodes: text("backupCodes").notNull(),
    userId: varchar("userId", { length: 36 }).notNull(),
    // Declared by the twoFactor plugin (dist/plugins/two-factor/schema.mjs).
    // `verified` gates "TOTP already enabled"; the other two back the
    // brute-force lockout in verify-two-factor.mjs. Omitting them makes a
    // wrong TOTP code fail with "unknown column" instead of a 429.
    verified: boolean("verified").notNull().default(true),
    failedVerificationCount: int("failedVerificationCount").notNull().default(0),
    lockedUntil: timestamp("lockedUntil"),
  },
  (t) => [
    index("twoFactor_userId_idx").on(t.userId),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [user.id],
      name: "twoFactor_userId_fk",
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
  ],
);

/**
 * Database-backed rate limiting. Better Auth writes here when
 * `rateLimit.storage` is `"database"`; `lastRequest` stores epoch milliseconds
 * so it must be a bigint rather than a timestamp.
 */
export const rateLimit = mysqlTable(
  "rateLimit",
  {
    id: id(),
    key: varchar("key", { length: 255 }).notNull(),
    count: int("count").notNull(),
    lastRequest: bigint("lastRequest", {
      mode: "number",
      unsigned: true,
    }).notNull(),
  },
  (t) => [uniqueIndex("rateLimit_key_unique").on(t.key)],
);

// ---------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------

export const categories = mysqlTable(
  "categories",
  {
    id: id(),
    name: varchar("name", { length: 120 }).notNull(),
    slug: varchar("slug", { length: 120 }).notNull(),
    description: text("description"),
    sortOrder: int("sortOrder").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("categories_slug_unique").on(t.slug)],
);

export const products = mysqlTable(
  "products",
  {
    id: id(),
    name: varchar("name", { length: 120 }).notNull(),
    slug: varchar("slug", { length: 120 }).notNull(),
    description: text("description").notNull(),
    /** Price in whole Rupiah. IDR has no minor unit in practice. */
    price: int("price", { unsigned: true }).notNull(),
    stock: int("stock", { unsigned: true }).notNull().default(0),
    categoryId: varchar("categoryId", { length: 36 }),
    isFeatured: boolean("isFeatured").notNull().default(false),
    isActive: boolean("isActive").notNull().default(true),
    sortOrder: int("sortOrder").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    /** Soft delete: products are never hard-deleted so old links keep working. */
    deletedAt: timestamp("deletedAt"),
  },
  (t) => [
    uniqueIndex("products_slug_unique").on(t.slug),
    index("products_active_deleted_idx").on(t.isActive, t.deletedAt),
    index("products_featured_deleted_idx").on(t.isFeatured, t.deletedAt),
    index("products_category_idx").on(t.categoryId),
    index("products_deleted_sort_idx").on(t.deletedAt, t.sortOrder),
    // Deliberately `set null`, not cascade: deleting a category must not delete
    // its products, they become uncategorised instead.
    foreignKey({
      columns: [t.categoryId],
      foreignColumns: [categories.id],
      name: "products_categoryId_fk",
    })
      .onDelete("set null")
      .onUpdate("cascade"),
  ],
);

export const productImages = mysqlTable(
  "productImages",
  {
    id: id(),
    productId: varchar("productId", { length: 36 }).notNull(),
    storageKey: varchar("storageKey", { length: 255 }).notNull(),
    width: int("width").notNull(),
    height: int("height").notNull(),
    alt: varchar("alt", { length: 255 }).notNull(),
    sortOrder: int("sortOrder").notNull().default(0),
    isPrimary: boolean("isPrimary").notNull().default(false),
  },
  (t) => [
    index("productImages_product_sort_idx").on(t.productId, t.sortOrder),
    foreignKey({
      columns: [t.productId],
      foreignColumns: [products.id],
      name: "productImages_productId_fk",
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
  ],
);

/**
 * Per-size stock. A product with no rows here has no size choice and falls back
 * to `products.stock`; as soon as one row exists it becomes the only source of
 * truth, so the two numbers can never disagree in the UI.
 *
 * `size` is free text because the catalogue mixes apparel (S/M/L), footwear
 * (38–45) and one-size accessories; an enum would force a schema change per
 * product type.
 */
export const productVariants = mysqlTable(
  "productVariants",
  {
    id: id(),
    productId: varchar("productId", { length: 36 }).notNull(),
    size: varchar("size", { length: 40 }).notNull(),
    stock: int("stock", { unsigned: true }).notNull().default(0),
    sortOrder: int("sortOrder").notNull().default(0),
  },
  (t) => [
    uniqueIndex("productVariants_product_size_unique").on(t.productId, t.size),
    index("productVariants_product_sort_idx").on(t.productId, t.sortOrder),
    foreignKey({
      columns: [t.productId],
      foreignColumns: [products.id],
      name: "productVariants_productId_fk",
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
  ],
);

// ---------------------------------------------------------------------------
// Editable site content
// ---------------------------------------------------------------------------

export const banners = mysqlTable(
  "banners",
  {
    id: id(),
    title: varchar("title", { length: 200 }).notNull(),
    subtitle: varchar("subtitle", { length: 300 }),
    imageKey: varchar("imageKey", { length: 255 }),
    ctaLabel: varchar("ctaLabel", { length: 100 }),
    ctaHref: varchar("ctaHref", { length: 500 }),
    isActive: boolean("isActive").notNull().default(true),
    sortOrder: int("sortOrder").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("banners_active_sort_idx").on(t.isActive, t.sortOrder)],
);

export const pages = mysqlTable(
  "pages",
  {
    id: id(),
    /** One of `tentang`, `cara-pesan`, `kontak`. */
    slug: varchar("slug", { length: 120 }).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    bodyMarkdown: text("bodyMarkdown").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("pages_slug_unique").on(t.slug)],
);

export const orderSteps = mysqlTable(
  "orderSteps",
  {
    id: id(),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description").notNull(),
    sortOrder: int("sortOrder").notNull().default(0),
    isActive: boolean("isActive").notNull().default(true),
  },
  (t) => [index("orderSteps_active_sort_idx").on(t.isActive, t.sortOrder)],
);

export const socialLinks = mysqlTable(
  "socialLinks",
  {
    id: id(),
    platform: varchar("platform", { length: 50 }).notNull(),
    label: varchar("label", { length: 120 }).notNull(),
    url: varchar("url", { length: 500 }).notNull(),
    sortOrder: int("sortOrder").notNull().default(0),
    isActive: boolean("isActive").notNull().default(true),
  },
  (t) => [index("socialLinks_active_sort_idx").on(t.isActive, t.sortOrder)],
);

/**
 * Singleton settings row. The seed pins the id to the literal `"singleton"` so
 * reads can do a primary-key lookup instead of `LIMIT 1`.
 */
export const siteSettings = mysqlTable(
  "siteSettings",
  {
    id: varchar("id", { length: 36 }).primaryKey().default("singleton"),
    brandName: varchar("brandName", { length: 120 }).notNull(),
    tagline: varchar("tagline", { length: 300 }).notNull(),
    logoKey: varchar("logoKey", { length: 255 }),
    waNumber: varchar("waNumber", { length: 20 }).notNull(),
    waMessageTemplate: text("waMessageTemplate").notNull(),
    addressLine: text("addressLine").notNull(),
    mapsEmbedUrl: varchar("mapsEmbedUrl", { length: 1000 }),
    email: varchar("email", { length: 255 }),
    phoneDisplay: varchar("phoneDisplay", { length: 50 }),
    seoTitle: varchar("seoTitle", { length: 200 }).notNull(),
    seoDescription: varchar("seoDescription", { length: 300 }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
);

// ---------------------------------------------------------------------------
// Audit trail
// ---------------------------------------------------------------------------

/**
 * Append-only record of every admin mutation. `actorEmail` is denormalised on
 * purpose: the log must stay readable after a user row is deleted.
 */
export const auditLog = mysqlTable(
  "auditLog",
  {
    id: id(),
    actorUserId: varchar("actorUserId", { length: 36 }),
    actorEmail: varchar("actorEmail", { length: 255 }),
    action: varchar("action", { length: 100 }).notNull(),
    entityType: varchar("entityType", { length: 50 }).notNull(),
    entityId: varchar("entityId", { length: 36 }),
    beforeJson: json("beforeJson"),
    afterJson: json("afterJson"),
    ipAddress: varchar("ipAddress", { length: 255 }),
    userAgent: text("userAgent"),
    createdAt: createdAt(),
  },
  (t) => [
    index("auditLog_entity_idx").on(t.entityType, t.entityId),
    index("auditLog_createdAt_idx").on(t.createdAt),
  ],
);

// ---------------------------------------------------------------------------
// Inferred row types
// ---------------------------------------------------------------------------

export type User = typeof user.$inferSelect;
export type NewUser = typeof user.$inferInsert;
export type SessionRow = typeof session.$inferSelect;
export type NewSessionRow = typeof session.$inferInsert;
export type Account = typeof account.$inferSelect;
export type NewAccount = typeof account.$inferInsert;
export type Verification = typeof verification.$inferSelect;
export type NewVerification = typeof verification.$inferInsert;
export type TwoFactor = typeof twoFactor.$inferSelect;
export type NewTwoFactor = typeof twoFactor.$inferInsert;
export type RateLimit = typeof rateLimit.$inferSelect;
export type NewRateLimit = typeof rateLimit.$inferInsert;
export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;
export type Product = typeof products.$inferSelect;
export type NewProduct = typeof products.$inferInsert;
export type ProductImage = typeof productImages.$inferSelect;
export type NewProductImage = typeof productImages.$inferInsert;
export type Banner = typeof banners.$inferSelect;
export type NewBanner = typeof banners.$inferInsert;
export type Page = typeof pages.$inferSelect;
export type NewPage = typeof pages.$inferInsert;
export type OrderStep = typeof orderSteps.$inferSelect;
export type NewOrderStep = typeof orderSteps.$inferInsert;
export type SocialLink = typeof socialLinks.$inferSelect;
export type NewSocialLink = typeof socialLinks.$inferInsert;
export type SiteSettings = typeof siteSettings.$inferSelect;
export type NewSiteSettings = typeof siteSettings.$inferInsert;
export type AuditLog = typeof auditLog.$inferSelect;
export type NewAuditLog = typeof auditLog.$inferInsert;
