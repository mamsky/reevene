import { describe, expect, it } from "vitest";
import { productCreateSchema, productSchema } from "@/lib/validation/product";
import { categorySchema } from "@/lib/validation/category";
import { bannerSchema } from "@/lib/validation/banner";
import { pageSchema } from "@/lib/validation/page";
import { orderStepSchema } from "@/lib/validation/orderStep";
import { socialLinkSchema } from "@/lib/validation/socialLink";
import { siteSettingsSchema } from "@/lib/validation/siteSettings";
import { changePasswordSchema, signInSchema } from "@/lib/validation/auth";
import {
  DEFAULT_RESET_PASSWORD,
  createUserSchema,
  updateUserSchema,
} from "@/lib/validation/user";

const validProduct = {
  name: "Kaos Polos",
  slug: "kaos-polos",
  description: "Kaos katun",
  price: 75000,
  stock: 10,
  categoryId: null,
  isFeatured: false,
  isActive: true,
  sortOrder: 0,
};

describe("productSchema", () => {
  it("accepts a valid product", () => {
    expect(productSchema.safeParse(validProduct).success).toBe(true);
  });

  it("rejects an empty name", () => {
    expect(productSchema.safeParse({ ...validProduct, name: "" }).success).toBe(false);
  });

  it("defaults to no discount when the fields are omitted", () => {
    const parsed = productSchema.safeParse(validProduct);
    expect(parsed.success && parsed.data.discountType).toBe("none");
    expect(parsed.success && parsed.data.discountValue).toBe(0);
  });

  it("accepts a percentage discount", () => {
    const parsed = productCreateSchema.safeParse({
      ...validProduct,
      discountType: "percent",
      discountValue: 20,
    });
    expect(parsed.success).toBe(true);
  });

  it("accepts a nominal discount up to the price", () => {
    expect(
      productCreateSchema.safeParse({
        ...validProduct,
        discountType: "amount",
        discountValue: validProduct.price,
      }).success,
    ).toBe(true);
  });

  it("rejects a percentage discount over 100", () => {
    const parsed = productCreateSchema.safeParse({
      ...validProduct,
      discountType: "percent",
      discountValue: 101,
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.path).toEqual(["discountValue"]);
  });

  it("rejects a nominal discount larger than the price", () => {
    const parsed = productCreateSchema.safeParse({
      ...validProduct,
      discountType: "amount",
      discountValue: validProduct.price + 1,
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toContain("melebihi harga");
  });

  it("rejects an unknown discount type", () => {
    expect(
      productCreateSchema.safeParse({ ...validProduct, discountType: "bogus", discountValue: 5 }).success,
    ).toBe(false);
  });

  it("rejects a fractional discount value", () => {
    expect(
      productCreateSchema.safeParse({ ...validProduct, discountType: "percent", discountValue: 12.5 }).success,
    ).toBe(false);
  });

  it("rejects a name over 120 characters", () => {
    expect(productSchema.safeParse({ ...validProduct, name: "a".repeat(121) }).success).toBe(false);
  });

  it("rejects a slug with uppercase or spaces", () => {
    expect(productSchema.safeParse({ ...validProduct, slug: "Kaos Polos" }).success).toBe(false);
  });

  it("rejects a negative price", () => {
    expect(productSchema.safeParse({ ...validProduct, price: -1 }).success).toBe(false);
  });

  it("rejects a fractional price", () => {
    expect(productSchema.safeParse({ ...validProduct, price: 1000.5 }).success).toBe(false);
  });

  it("rejects a price above one billion", () => {
    expect(productSchema.safeParse({ ...validProduct, price: 1_000_000_001 }).success).toBe(false);
  });

  it("rejects a negative stock", () => {
    expect(productSchema.safeParse({ ...validProduct, stock: -5 }).success).toBe(false);
  });

  it("rejects a stock above one million", () => {
    expect(productSchema.safeParse({ ...validProduct, stock: 1_000_001 }).success).toBe(false);
  });

  it("rejects a non-uuid categoryId", () => {
    expect(productSchema.safeParse({ ...validProduct, categoryId: "abc" }).success).toBe(false);
  });

  it("accepts a uuid categoryId", () => {
    const parsed = productSchema.safeParse({
      ...validProduct,
      categoryId: "550e8400-e29b-41d4-a716-446655440000",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects a sortOrder above 9999", () => {
    expect(productSchema.safeParse({ ...validProduct, sortOrder: 10000 }).success).toBe(false);
  });

  it("coerces the string 'on' from a checkbox into true", () => {
    const parsed = productSchema.parse({ ...validProduct, isFeatured: "on" });
    expect(parsed.isFeatured).toBe(true);
  });
});

describe("categorySchema", () => {
  const valid = { name: "Kaos", slug: "kaos", description: null, sortOrder: 0 };

  it("accepts a valid category", () => {
    expect(categorySchema.safeParse(valid).success).toBe(true);
  });

  it("rejects an empty name", () => {
    expect(categorySchema.safeParse({ ...valid, name: "   " }).success).toBe(false);
  });

  it("rejects a slug starting with a dash", () => {
    expect(categorySchema.safeParse({ ...valid, slug: "-kaos" }).success).toBe(false);
  });
});

describe("bannerSchema", () => {
  const valid = { title: "Promo", sortOrder: 0 };

  it("accepts a minimal banner and defaults isActive to true", () => {
    expect(bannerSchema.parse(valid).isActive).toBe(true);
  });

  it("rejects an empty title", () => {
    expect(bannerSchema.safeParse({ title: "" }).success).toBe(false);
  });

  it("rejects a ctaHref that is neither a path nor an absolute URL", () => {
    expect(bannerSchema.safeParse({ ...valid, ctaHref: "produk" }).success).toBe(false);
  });

  it("accepts a relative ctaHref", () => {
    expect(bannerSchema.safeParse({ ...valid, ctaHref: "/produk" }).success).toBe(true);
  });

  it("accepts an absolute ctaHref", () => {
    expect(bannerSchema.safeParse({ ...valid, ctaHref: "https://example.com" }).success).toBe(true);
  });
});

describe("pageSchema", () => {
  it("accepts a valid page", () => {
    expect(pageSchema.safeParse({ slug: "tentang", title: "Tentang", bodyHtml: "<p>Hai</p>" }).success).toBe(true);
  });

  it("rejects a missing title", () => {
    expect(pageSchema.safeParse({ slug: "tentang", bodyHtml: "" }).success).toBe(false);
  });
});

describe("orderStepSchema", () => {
  it("accepts a valid step", () => {
    expect(orderStepSchema.safeParse({ title: "Pilih", description: "Pilih produk" }).success).toBe(true);
  });

  it("rejects an empty description", () => {
    expect(orderStepSchema.safeParse({ title: "Pilih", description: "" }).success).toBe(false);
  });
});

describe("socialLinkSchema", () => {
  const valid = { platform: "Instagram", label: "@reevene", url: "https://instagram.com/reevene" };

  it("accepts a valid link", () => {
    expect(socialLinkSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects a non-http url", () => {
    expect(socialLinkSchema.safeParse({ ...valid, url: "ftp://x.com" }).success).toBe(false);
  });

  it("rejects a plain http url", () => {
    expect(socialLinkSchema.safeParse({ ...valid, url: "http://instagram.com/reevene" }).success).toBe(
      false,
    );
  });

  it("rejects a relative url", () => {
    expect(socialLinkSchema.safeParse({ ...valid, url: "/kontak" }).success).toBe(false);
  });
});

describe("siteSettingsSchema", () => {
  const valid = {
    brandName: "Reevene",
    waNumber: "628123456789",
    waMessageTemplate: "Halo {brand}, pesanan saya:\n\n{items}\n\nSubtotal: {subtotal}",
  };

  it("accepts valid settings", () => {
    expect(siteSettingsSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects a local-format waNumber like 0812", () => {
    expect(siteSettingsSchema.safeParse({ ...valid, waNumber: "0812" }).success).toBe(false);
  });

  it("rejects a waNumber with a leading plus", () => {
    expect(siteSettingsSchema.safeParse({ ...valid, waNumber: "+628123456789" }).success).toBe(false);
  });

  it("rejects a template without {items}", () => {
    expect(siteSettingsSchema.safeParse({ ...valid, waMessageTemplate: "Halo {brand}" }).success).toBe(
      false,
    );
  });

  it("rejects a template over 1000 characters", () => {
    expect(
      siteSettingsSchema.safeParse({ ...valid, waMessageTemplate: `{items}${"a".repeat(1000)}` })
        .success,
    ).toBe(false);
  });

  it("rejects an invalid email but accepts an empty one", () => {
    expect(siteSettingsSchema.safeParse({ ...valid, email: "nope" }).success).toBe(false);
    expect(siteSettingsSchema.safeParse({ ...valid, email: "" }).success).toBe(true);
  });

  it("rejects a non-Google-Maps mapsEmbedUrl", () => {
    expect(siteSettingsSchema.safeParse({ ...valid, mapsEmbedUrl: "https://evil.test/x" }).success).toBe(
      false,
    );
  });

  it("accepts a whole pasted iframe tag and keeps only its src", () => {
    const parsed = siteSettingsSchema.safeParse({
      ...valid,
      mapsEmbedUrl:
        '<iframe src="https://www.google.com/maps/embed?pb=abc" width="600" height="450" style="border:0;" loading="lazy"></iframe>',
    });

    expect(parsed.success).toBe(true);
    expect(parsed.data?.mapsEmbedUrl).toBe("https://www.google.com/maps/embed?pb=abc");
  });
});

describe("auth schemas", () => {
  it("accepts a valid sign-in payload", () => {
    expect(signInSchema.safeParse({ email: "admin@reevene.id", password: "x" }).success).toBe(true);
  });

  it("rejects an invalid email on sign-in", () => {
    expect(signInSchema.safeParse({ email: "nope", password: "x" }).success).toBe(false);
  });

  it("rejects a new password shorter than 12 characters", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "oldpassword12",
      newPassword: "short",
      confirmPassword: "short",
    });
    expect(result.success).toBe(false);
  });

  it("rejects mismatched password confirmation", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "oldpassword12",
      newPassword: "newpassword123",
      confirmPassword: "newpassword124",
    });
    expect(result.success).toBe(false);
  });

  it("rejects reusing the current password", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "samepassword12",
      newPassword: "samepassword12",
      confirmPassword: "samepassword12",
    });
    expect(result.success).toBe(false);
  });

  it("accepts a valid password change", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "oldpassword12",
      newPassword: "newpassword123",
      confirmPassword: "newpassword123",
    });
    expect(result.success).toBe(true);
  });

});

describe("user schemas", () => {
  it("accepts an admin account without a role field", () => {
    const result = createUserSchema.safeParse({
      name: "Siti Rahma",
      email: "siti@reevene.id",
      password: "password12345",
    });

    expect(result.success).toBe(true);
  });

  it("rejects an update with an empty account id", () => {
    const result = updateUserSchema.safeParse({
      userId: "",
      name: "Siti Rahma",
      email: "siti@reevene.id",
    });

    expect(result.success).toBe(false);
  });

  it("keeps the reset password above the 12 character minimum", () => {
    expect(DEFAULT_RESET_PASSWORD.length).toBeGreaterThanOrEqual(12);
  });
});
