# Authorization & Validation Matrix

Every exported Server Action in `src/app/actions/`, audited against the five
rules in plan task T37. Regenerate the source of truth with:

```bash
grep -rn '^export async function' src/app/actions/
grep -rn 'await requireAdmin()' src/app/actions/
grep -rn 'recordAudit(' src/app/actions/
```

## Rules applied

1. **Guard** — the first statement is `await requireAdmin()`. The only
   exception is `signOut`, which calls the auth API directly and tolerates a
   null session so a stale cookie still lands on the login page.
2. **Validation** — every input is parsed by a Zod schema. No
   `formData.get("x") as string` casts. Row ids go through `readId()` and
   reorder payloads through `idListSchema` (both in
   `src/lib/validation/shared.ts`).
3. **No identity parameters** — no action accepts `userId`, `role`, `actorId`
   or `isAdmin`. Identity always comes from `requireAdmin()`'s session.
4. **Audit** — every mutation calls `recordAudit` with a stable
   `<entity>.<verb>` action name.
5. **Revalidation** — every mutation revalidates the admin list plus each
   public surface that renders the changed row.

`proxy.ts` is a coarse optimistic gate only; it is never treated as
authorization. The real check is `requireAdmin()` inside each action.

## Mutating actions

| File | Action | Guard | Schema | Audit action | Revalidated paths |
| --- | --- | --- | --- | --- | --- |
| `account.ts` | `changePassword` | Y | `changePasswordSchema` | `account.password.change` | — (session-scoped) |
| `account.ts` | `revokeAllSessions` | Y | — (no input) | `account.sessions.revoke` | — (redirects to login) |
| `account.ts` | `resetTwoFactor` | Y | `currentPasswordSchema` | `account.twofactor.reset` | — (session-scoped) |
| `banners.ts` | `createBanner` | Y | `bannerSchema` + `processUpload` | `banner.create` | `/`, `/admin/banner` |
| `banners.ts` | `updateBanner` | Y | `readId` + `bannerSchema` | `banner.update` | `/`, `/admin/banner` |
| `banners.ts` | `deleteBanner` | Y | `readId` | `banner.delete` | `/`, `/admin/banner` |
| `banners.ts` | `reorderBanners` | Y | `idListSchema` | `banner.reorder` | `/`, `/admin/banner` |
| `categories.ts` | `createCategory` | Y | `categoryFormSchema` | `category.create` | `/admin/kategori`, `/produk`, `/` |
| `categories.ts` | `updateCategory` | Y | `readId` + `categoryFormSchema` | `category.update` | `/admin/kategori`, `/produk`, `/` |
| `categories.ts` | `deleteCategory` | Y | `readId` | `category.delete` | `/admin/kategori`, `/produk`, `/` |
| `media.ts` | `deleteMediaEntry` | Y | `isValidMediaKey` | `media.delete` | `/admin/media` |
| `order-steps.ts` | `createStep` | Y | `orderStepSchema` | `orderStep.create` | `/cara-pesan`, `/admin/langkah-pesan` |
| `order-steps.ts` | `updateStep` | Y | `readId` + `orderStepSchema` | `orderStep.update` | `/cara-pesan`, `/admin/langkah-pesan` |
| `order-steps.ts` | `deleteStep` | Y | `readId` | `orderStep.delete` | `/cara-pesan`, `/admin/langkah-pesan` |
| `order-steps.ts` | `reorderSteps` | Y | `idListSchema` + membership check | `orderStep.reorder` | `/cara-pesan`, `/admin/langkah-pesan` |
| `pages.ts` | `updatePage` | Y | `isEditablePageSlug` + `pageUpdateSchema` + `sanitizePageHtml` | `page.update` | `/admin/halaman`, `/admin/halaman/<slug>`, `/<slug>`, `/` |
| `products.ts` | `createProduct` | Y | `productSchema` + `productVariantListSchema` + `parseGallery` | `product.create` | `/admin/produk`, `/admin/sampah`, `/produk`, `/`, `/produk/<slug>` |
| `products.ts` | `updateProduct` | Y | `readId` + `productSchema` + `productVariantListSchema` + `parseGallery` | `product.update` | `/admin/produk`, `/admin/sampah`, `/produk`, `/`, `/produk/<slug>` |
| `products.ts` | `setPrimaryImage` | Y | `readId` | `product.image.primary` | `/admin/produk/<id>` |
| `products.ts` | `deleteProductImage` | Y | `readId` | `product.image.delete` | `/admin/produk/<id>` |
| `products.ts` | `reorderImages` | Y | `readId` + `parseGallery` | `product.image.reorder` | `/admin/produk/<id>` |
| `products.ts` | `deleteProduct` | Y | `readId` | `product.delete` | `/admin/produk`, `/admin/sampah`, `/produk`, `/`, `/produk/<slug>` |
| `products.ts` | `restoreProduct` | Y | `readId` | `product.restore` | `/admin/produk`, `/admin/sampah`, `/produk`, `/`, `/produk/<slug>` |
| `products.ts` | `purgeProduct` | Y | `readId` + typed-name confirmation | `product.purge` | `/admin/produk`, `/admin/sampah`, `/produk`, `/`, `/produk/<slug>` |
| `settings.ts` | `updateSiteSettings` | Y | `siteSettingsSchema` | `settings.update` | `/`, `/kontak`, `/tentang`, `/cara-pesan`, `/produk`, `/keranjang`, `/admin/pengaturan` |
| `settings.ts` | `uploadLogo` | Y | `File` check + `processUpload` | `settings.logo.upload` | `/`, `/kontak`, `/tentang`, `/cara-pesan`, `/produk`, `/keranjang`, `/admin/pengaturan` |
| `socials.ts` | `createSocial` | Y | `socialLinkSchema` | `social.create` | `/`, `/kontak`, `/admin/sosial` |
| `socials.ts` | `updateSocial` | Y | `readId` + `socialLinkSchema` | `social.update` | `/`, `/kontak`, `/admin/sosial` |
| `socials.ts` | `deleteSocial` | Y | `readId` | `social.delete` | `/`, `/kontak`, `/admin/sosial` |
| `socials.ts` | `reorderSocials` | Y | `idListSchema` | `social.reorder` | `/`, `/kontak`, `/admin/sosial` |

## Non-mutating exports

These do not change data, so they carry a guard but no audit row.

| File | Action | Guard | Schema | Why no audit |
| --- | --- | --- | --- | --- |
| `auth.ts` | `signOut` | `auth.api.signOut` | — | Clears the caller's own session; audit would be a self-referential no-op. |
| `pages.ts` | `previewPageHtml` | Y | `sanitizePageHtml` | Pure render of unsaved input; nothing persists. |
| `products.ts` | `listProducts` | Y | `parseStatusFilter`, `parseSortKey` | Read-only paginated query. |
| `products.ts` | `listCategoryOptions` | Y | — (no input) | Read-only option list. |
| `products.ts` | `getProductForEdit` | Y | `readId` at the call site | Read-only edit payload. |
| `products.ts` | `listTrashedProducts` | Y | — (no input) | Read-only trash list. |

## Verification

`e2e/authz.spec.ts` posts to each mutating endpoint from a **logged-out**
browser context and asserts the target table's row count is unchanged. It also
asserts that removing the guard from one action makes the suite fail, so the
spec cannot silently pass against an unguarded build.
