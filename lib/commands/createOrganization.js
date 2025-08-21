// lib/commands/createOrganization.js
const { runSentryDjangoShell } = require("../utils/dockerRunner");

/**
 * CLI: create-organization
 * --name (zorunlu), --slug (opsiyonel; verilmezse name'den türetilir)
 */
async function createOrganization({ name, slug }) {
  if (!name) {
    console.error("❌ --name required.");
    return;
  }

  const orgSlug =
    slug ||
    name
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, "")
      .replace(/\s+/g, "-");

  // dikkat: tek tırnak/kaçış
  const safeName = name.replace(/'/g, "\\'");
  const safeSlug = orgSlug.replace(/'/g, "\\'");

  const py = `
from sentry.models import Organization
org, created = Organization.objects.get_or_create(slug='${safeSlug}', defaults={'name': '${safeName}'})
print(("✅ Organization created: " if created else "ℹ️ Organization already exists: ") + org.slug)
`;

  try {
    await runSentryDjangoShell(py);
    console.log("✅ Process completed.");
  } catch (e) {
    console.error("❌ Failed to run docker admin script:", e.message);
  }
}

module.exports = createOrganization;
