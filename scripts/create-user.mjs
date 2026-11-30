/**
 * Creates an admin or staff account.
 *
 * `emailAndPassword.disableSignUp: true` closes the public `/sign-up/email`
 * endpoint, so there is no registration page by design. This script is the
 * supported way to add an account: it calls the admin plugin's `createUser`
 * server-side, which is the same path `scripts/seed.ts` uses for the first
 * account.
 *
 * Run without a session cookie, `createUser` skips its `user:create` and
 * `user:set-role` permission checks, which is why this works before any
 * `super_admin` exists.
 *
 * Usage:
 *   npx tsx --conditions=react-server scripts/create-user.mjs <email> <password> [name] [role]
 *
 * Plain `node` cannot run this: `src/lib/auth.ts` imports through the `@/`
 * alias, which only the tsx loader resolves from `tsconfig.json`.
 *
 * Example:
 *   npx tsx --conditions=react-server scripts/create-user.mjs staff@toko.com "kata-sandi-panjang" "Staff Toko" admin
 */
import "dotenv/config";

const MIN_PASSWORD_LENGTH = 12;
const ROLES = ["admin", "super_admin", "user"];

function usage(message) {
  if (message) console.error(`create-user: ${message}`);
  console.error(
    "usage: npx tsx --conditions=react-server scripts/create-user.mjs <email> <password> [name] [role]",
  );
  console.error(`  role defaults to "admin"; one of: ${ROLES.join(", ")}`);
  process.exit(1);
}

async function main() {
  const [email, password, name = "Administrator", role = "admin"] = process.argv.slice(2);

  if (!email || !password) usage("email and password are required");
  if (!email.includes("@")) usage("email does not look like an email address");
  if (password.length < MIN_PASSWORD_LENGTH) {
    usage(`password must be at least ${MIN_PASSWORD_LENGTH} characters`);
  }
  if (!ROLES.includes(role)) usage(`unknown role "${role}"`);

  // Imported lazily so the argument checks above fail fast without booting the
  // whole auth stack (and its environment validation).
  const { auth } = await import("../src/lib/auth.ts");
  const { db } = await import("../src/lib/db/index.ts");
  const { user } = await import("../src/lib/db/schema.ts");
  const { eq } = await import("drizzle-orm");

  const existing = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, email))
    .limit(1);

  if (existing.length > 0) {
    console.error(`create-user: ${email} already exists, nothing to do`);
    process.exit(1);
  }

  await auth.api.createUser({ body: { email, password, name, role } });
  console.log(`create-user: created ${email} (role ${role})`);
  console.log("create-user: they can sign in at /admin/login");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(`create-user: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
