/**
 * Idempotent seed for a fresh Reevene deployment.
 *
 * Run with `npm run db:seed` (tsx). Safe to run repeatedly: every write is an
 * upsert on a unique key, so a second run reports zero created rows and leaves
 * admin edits intact.
 *
 * Order matters. The admin user is created through Better Auth's server API
 * rather than a raw insert, because Better Auth owns password hashing and the
 * `account` row that goes with a credential login. That call cannot join the
 * Drizzle transaction below (it holds its own connection), so it runs first and
 * the content inserts follow in one transaction.
 */
import "dotenv/config";

import { eq, sql } from "drizzle-orm";

import { auth } from "../src/lib/auth";
import { db, pool } from "../src/lib/db";
import {
  categories,
  orderSteps,
  pages,
  productVariants,
  products,
  siteSettings,
  socialLinks,
  user as userTable,
} from "../src/lib/db/schema";

const DEFAULT_BRAND_NAME = "Reevene";
const DEFAULT_WA_NUMBER = "628000000000";

/** Exact template required by the plan; the `{product}` token is mandatory. */
const WA_MESSAGE_TEMPLATE = `Halo {brand}, saya mau pesan:

{items}

Subtotal: {subtotal}

Apakah stoknya masih tersedia?
Terima kasih.`;

/**
 * `orderSteps` and `socialLinks` have no natural unique key (a shop may repeat a
 * step title), so idempotency comes from fixed ids instead. These are stable
 * across runs and recognisable in the database.
 */
const ORDER_STEP_IDS = [
  "a1000000-0000-4000-8000-000000000001",
  "a1000000-0000-4000-8000-000000000002",
  "a1000000-0000-4000-8000-000000000003",
  "a1000000-0000-4000-8000-000000000004",
] as const;

const SOCIAL_LINK_IDS = [
  "b2000000-0000-4000-8000-000000000001",
  "b2000000-0000-4000-8000-000000000002",
  "b2000000-0000-4000-8000-000000000003",
] as const;

/**
 * `skipped` is the number of rows the seed left alone because they already
 * existed. There is deliberately no `updated` counter: every row here is
 * admin-editable once the site is live, so a re-seed that "refreshed" existing
 * rows would silently revert real edits (the WhatsApp number, a product price).
 * Inserting only when absent is what makes this safe to run again.
 */
type Counts = { created: number; skipped: number };

const emptyCounts = (): Counts => ({ created: 0, skipped: 0 });

/**
 * Inserts a row only when it is not already there, and records which happened.
 *
 * The insert itself still uses `onDuplicateKeyUpdate` so a concurrent run cannot
 * fail on a duplicate key, but the reported counts come from an explicit
 * existence check. `affectedRows` is NOT usable for this: the mysql2 pool sets
 * `CLIENT_FOUND_ROWS`, so a no-op upsert still reports 1 and every re-run would
 * claim to have created everything again.
 */
async function seedRow(
  counts: Counts,
  exists: () => Promise<boolean>,
  insert: () => Promise<unknown>,
): Promise<void> {
  if (await exists()) {
    counts.skipped += 1;
    return;
  }
  await insert();
  counts.created += 1;
}

function report(label: string, counts: Counts): void {
  console.log(`seed: ${label} — created ${counts.created}, skipped ${counts.skipped}`);
}

function requireSeedAdmin(): { email: string; password: string; name: string } {
  const email = process.env.SEED_ADMIN_EMAIL?.trim();
  const password = process.env.SEED_ADMIN_PASSWORD;
  const name = process.env.SEED_ADMIN_NAME?.trim() || "Administrator";

  if (!email) {
    throw new Error(
      "SEED_ADMIN_EMAIL is not set. Set it in the environment before seeding.",
    );
  }
  if (!password) {
    throw new Error(
      "SEED_ADMIN_PASSWORD is not set. Set it in the environment before seeding.",
    );
  }
  return { email, password, name };
}

/**
 * Creates the first account, or leaves an existing one alone.
 *
 * The bootstrap account is `super_admin`, not `admin`: account management is
 * gated behind `requireSuperAdmin`, and no other code path can promote an
 * account. Seeding a plain `admin` would leave `/admin/pengguna` unreachable on
 * a fresh install.
 *
 * `emailAndPassword.disableSignUp: true` blocks `signUpEmail`, so this has to go
 * through the admin plugin's `createUser`. Returns "created" only when a new row
 * appeared, so a re-run reports "skipped".
 */
async function seedAdmin(): Promise<"created" | "skipped"> {
  const { email, password, name } = requireSeedAdmin();

  const existing = await db
    .select({ id: userTable.id })
    .from(userTable)
    .where(eq(userTable.email, email))
    .limit(1);

  if (existing.length > 0) {
    return "skipped";
  }

  await auth.api.createUser({
    body: { email, password, name, role: "super_admin" },
  });
  return "created";
}

async function main(): Promise<void> {
  const brandName = process.env.SEED_BRAND_NAME?.trim() || DEFAULT_BRAND_NAME;

  // 1. Admin user — outside the transaction, see the file header.
  const adminResult = await seedAdmin();
  console.log(`seed: admin — ${adminResult}`);

  // 2..6. Content, all in one transaction so a failure leaves nothing half-written.
  await db.transaction(async (tx) => {
    // 2. Site settings singleton.
    const settingsCounts = emptyCounts();
    await seedRow(
      settingsCounts,
      async () => {
        const rows = await tx
          .select({ id: siteSettings.id })
          .from(siteSettings)
          .where(eq(siteSettings.id, "singleton"))
          .limit(1);
        return rows.length > 0;
      },
      async () => {
        await tx
          .insert(siteSettings)
          .values({
            id: "singleton",
            brandName,
            tagline: "Katalog produk pilihan, pesan langsung lewat WhatsApp.",
            waNumber: DEFAULT_WA_NUMBER,
            waMessageTemplate: WA_MESSAGE_TEMPLATE,
            addressLine: "Jl. Contoh No. 1, Jakarta",
            mapsEmbedUrl:
              "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3966.521260322283!2d106.8195613!3d-6.1947411!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x0%3A0x0!2zNsKwMTEnNDEuMSJTIDEwNsKwNDknMTAuNCJF!5e0!3m2!1sid!2sid!4v1700000000000",
            email: "halo@example.com",
            phoneDisplay: "+62 812-3456-7890",
            openingHours: "Senin–Sabtu, 09.00–17.00 WIB",
            seoTitle: `${brandName} — Katalog Produk`,
            seoDescription: `Katalog produk ${brandName}. Pilih produk, lalu pesan langsung lewat WhatsApp.`,
          })
          .onDuplicateKeyUpdate({
            // Admin-edited settings must survive a re-seed, so the conflict path
            // writes nothing.
            set: { id: "singleton" },
          });
      },
    );
    report("siteSettings", settingsCounts);

    // 3. Static pages.
    const pageRows = [
      {
        slug: "tentang",
        title: "Tentang Kami",
        bodyHtml: `<h2>Tentang ${brandName}</h2><p>${brandName} adalah toko yang menjual produk pilihan dengan kualitas yang kami jaga sendiri.</p><p>Kami percaya proses jual beli seharusnya sederhana: lihat katalog, tanya lewat WhatsApp, lalu barang dikirim ke alamat Anda.</p><p><em>Ganti teks ini dengan cerita toko Anda.</em></p>`,
      },
      {
        slug: "cara-pesan",
        title: "Cara Pesan",
        bodyHtml: `<h2>Cara Pesan</h2><ol><li>Buka halaman <strong>Produk</strong> dan pilih barang yang Anda inginkan.</li><li>Klik tombol <strong>Pesan via WhatsApp</strong> pada halaman produk.</li><li>Pesan akan terisi otomatis dengan nama produk dan harganya.</li><li>Konfirmasi stok dan alamat pengiriman kepada kami.</li><li>Lakukan pembayaran sesuai instruksi, lalu barang kami kirim.</li></ol><p><em>Ganti teks ini dengan alur pesan toko Anda.</em></p>`,
      },
      {
        slug: "kontak",
        title: "Kontak",
        bodyHtml: `<h2>Kontak</h2><p>WhatsApp adalah jalur tercepat untuk menghubungi kami.</p><ul><li><strong>WhatsApp</strong>: lihat tombol di halaman ini</li><li><strong>Email</strong>: halo@example.com</li><li><strong>Jam operasional</strong>: Senin–Sabtu, 09.00–17.00 WIB</li></ul><p><em>Ganti teks ini dengan kontak asli toko Anda.</em></p>`,
      },
    ];
    const pageCounts = emptyCounts();
    for (const row of pageRows) {
      await seedRow(
        pageCounts,
        async () => {
          const found = await tx
            .select({ id: pages.id })
            .from(pages)
            .where(eq(pages.slug, row.slug))
            .limit(1);
          return found.length > 0;
        },
        async () => {
          await tx
            .insert(pages)
            .values(row)
            .onDuplicateKeyUpdate({ set: { slug: row.slug } });
        },
      );
    }
    report("pages", pageCounts);

    // 4. Order steps.
    const orderStepRows = [
      {
        id: ORDER_STEP_IDS[0],
        title: "Pilih produk",
        description:
          "Buka katalog dan tentukan produk yang Anda inginkan. Setiap produk menampilkan harga dan status stok.",
        sortOrder: 1,
        isActive: true,
      },
      {
        id: ORDER_STEP_IDS[1],
        title: "Hubungi via WhatsApp",
        description:
          "Klik tombol pesan pada halaman produk. Pesan otomatis terisi dengan nama produk dan harganya.",
        sortOrder: 2,
        isActive: true,
      },
      {
        id: ORDER_STEP_IDS[2],
        title: "Konfirmasi dan bayar",
        description:
          "Kami konfirmasi ketersediaan stok dan ongkos kirim, lalu Anda melakukan pembayaran.",
        sortOrder: 3,
        isActive: true,
      },
      {
        id: ORDER_STEP_IDS[3],
        title: "Barang dikirim",
        description:
          "Pesanan dikemas dan dikirim ke alamat Anda. Nomor resi kami kirimkan lewat WhatsApp.",
        sortOrder: 4,
        isActive: true,
      },
    ];
    const orderStepCounts = emptyCounts();
    for (const row of orderStepRows) {
      await seedRow(
        orderStepCounts,
        async () => {
          const found = await tx
            .select({ id: orderSteps.id })
            .from(orderSteps)
            .where(eq(orderSteps.id, row.id))
            .limit(1);
          return found.length > 0;
        },
        async () => {
          await tx
            .insert(orderSteps)
            .values(row)
            .onDuplicateKeyUpdate({ set: { id: row.id } });
        },
      );
    }
    report("orderSteps", orderStepCounts);

    // 5. Social links.
    const socialLinkRows = [
      {
        id: SOCIAL_LINK_IDS[0],
        platform: "instagram",
        label: "Instagram",
        url: "https://instagram.com/example",
        sortOrder: 1,
        isActive: true,
      },
      {
        id: SOCIAL_LINK_IDS[1],
        platform: "tiktok",
        label: "TikTok",
        url: "https://tiktok.com/@example",
        sortOrder: 2,
        isActive: true,
      },
      {
        id: SOCIAL_LINK_IDS[2],
        platform: "whatsapp",
        label: "WhatsApp",
        url: `https://wa.me/${DEFAULT_WA_NUMBER}`,
        sortOrder: 3,
        isActive: true,
      },
    ];
    const socialLinkCounts = emptyCounts();
    for (const row of socialLinkRows) {
      await seedRow(
        socialLinkCounts,
        async () => {
          const found = await tx
            .select({ id: socialLinks.id })
            .from(socialLinks)
            .where(eq(socialLinks.id, row.id))
            .limit(1);
          return found.length > 0;
        },
        async () => {
          await tx
            .insert(socialLinks)
            .values(row)
            .onDuplicateKeyUpdate({ set: { id: row.id } });
        },
      );
    }
    report("socialLinks", socialLinkCounts);

    // 6a. Categories.
    const categoryRows = [
      {
        name: "Pakaian",
        slug: "pakaian",
        description: "Kaos, kemeja, dan jaket.",
        sortOrder: 1,
      },
      {
        name: "Aksesori",
        slug: "aksesori",
        description: "Tas, topi, dan perlengkapan harian.",
        sortOrder: 2,
      },
      {
        name: "Lainnya",
        slug: "lainnya",
        description: "Produk lain yang tidak masuk kategori di atas.",
        sortOrder: 3,
      },
    ];
    const categoryCounts = emptyCounts();
    for (const row of categoryRows) {
      await seedRow(
        categoryCounts,
        async () => {
          const found = await tx
            .select({ id: categories.id })
            .from(categories)
            .where(eq(categories.slug, row.slug))
            .limit(1);
          return found.length > 0;
        },
        async () => {
          await tx
            .insert(categories)
            .values(row)
            .onDuplicateKeyUpdate({ set: { slug: row.slug } });
        },
      );
    }
    report("categories", categoryCounts);

    // Look the categories up rather than assuming ids: a previous run may have
    // created them with generated ids.
    const categoryIdBySlug = new Map<string, string>();
    const persistedCategories = await tx
      .select({ id: categories.id, slug: categories.slug })
      .from(categories);
    for (const row of persistedCategories) {
      categoryIdBySlug.set(row.slug, row.id);
    }

    // 6b. Sample products. No image keys on purpose: a fresh install has an
    // empty media root, so the storefront's graceful-empty path is exercised.
    const productRows = [
      {
        name: "Kaos Katun Hitam",
        slug: "kaos-katun-hitam",
        description:
          "Kaos katun combed 30s, potongan reguler. Nyaman untuk pemakaian harian.",
        price: 125_000,
        stock: 24,
        categorySlug: "pakaian",
        isFeatured: true,
        sortOrder: 1,
        sizes: [
          { size: "S", stock: 6 },
          { size: "M", stock: 10 },
          { size: "L", stock: 8 },
        ],
      },
      {
        name: "Kemeja Linen Krem",
        slug: "kemeja-linen-krem",
        description: "Kemeja linen lengan panjang, adem dan tidak mudah kusut.",
        price: 275_000,
        stock: 12,
        categorySlug: "pakaian",
        isFeatured: true,
        sortOrder: 2,
        sizes: [
          { size: "M", stock: 5 },
          { size: "L", stock: 4 },
          { size: "XL", stock: 3 },
        ],
      },
      {
        name: "Jaket Bomber Navy",
        slug: "jaket-bomber-navy",
        description: "Jaket bomber dengan lapisan dalam, cocok untuk malam hari.",
        price: 389_000,
        stock: 7,
        categorySlug: "pakaian",
        isFeatured: false,
        sortOrder: 3,
        sizes: [
          { size: "M", stock: 3 },
          { size: "L", stock: 4 },
        ],
      },
      {
        name: "Tas Kanvas Serut",
        slug: "tas-kanvas-serut",
        description: "Tas kanvas dengan tali serut, muat laptop 14 inci.",
        price: 159_000,
        stock: 18,
        categorySlug: "aksesori",
        isFeatured: false,
        sortOrder: 4,
        // Keeps the home page's "Produk Diskon" section populated on a fresh install.
        discountType: "percent" as const,
        discountValue: 15,
        sizes: [{ size: "All size", stock: 18 }],
      },
      {
        name: "Topi Baseball Polos",
        slug: "topi-baseball-polos",
        description: "Topi baseball polos dengan pengatur ukuran di belakang.",
        price: 89_000,
        // Deliberately out of stock so the storefront's sold-out path is testable
        // on a freshly seeded install.
        stock: 0,
        categorySlug: "aksesori",
        isFeatured: false,
        sortOrder: 5,
        sizes: [{ size: "All size", stock: 0 }],
      },
      {
        name: "Gantungan Kunci Kulit",
        slug: "gantungan-kunci-kulit",
        description: "Gantungan kunci dari kulit asli dengan jahitan tangan.",
        price: 45_000,
        stock: 40,
        categorySlug: "lainnya",
        isFeatured: false,
        sortOrder: 6,
        sizes: [{ size: "All size", stock: 40 }],
      },
    ];
    const productCounts = emptyCounts();
    for (const row of productRows) {
      await seedRow(
        productCounts,
        async () => {
          const found = await tx
            .select({ id: products.id })
            .from(products)
            .where(eq(products.slug, row.slug))
            .limit(1);
          return found.length > 0;
        },
        async () => {
          await tx
            .insert(products)
            .values({
              name: row.name,
              slug: row.slug,
              description: row.description,
              price: row.price,
              stock: row.stock,
              categoryId: categoryIdBySlug.get(row.categorySlug) ?? null,
              isFeatured: row.isFeatured,
              isActive: true,
              sortOrder: row.sortOrder,
              discountType: row.discountType ?? "none",
              discountValue: row.discountValue ?? 0,
            })
            .onDuplicateKeyUpdate({ set: { slug: row.slug } });

          const [saved] = await tx
            .select({ id: products.id })
            .from(products)
            .where(eq(products.slug, row.slug))
            .limit(1);
          if (!saved) return;

          await tx
            .insert(productVariants)
            .values(
              row.sizes.map((item, index) => ({
                productId: saved.id,
                size: item.size,
                stock: item.stock,
                sortOrder: index,
              })),
            )
            .onDuplicateKeyUpdate({ set: { stock: sql`VALUES(stock)` } });
        },
      );
    }
    report("products", productCounts);
  });

  console.log("seed: done");
}

main()
  .then(async () => {
    await pool.end();
  })
  .catch(async (error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`seed: ${message}`);
    await pool.end();
    process.exitCode = 1;
  });
