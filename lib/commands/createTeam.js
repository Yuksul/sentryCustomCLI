// lib/commands/createTeam.js
const { runSentryDjangoShell } = require("../utils/dockerRunner");

function toSlug(input) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-");
}

/**
 * CLI: create-team
 * --org (zorunlu), --name (zorunlu), --slug (opsiyonel), --create-org-if-missing (flag)
 */
async function createTeam({ org, name, slug, createOrgIfMissing }) {
  if (!org || !name) {
    console.error("❌ --org ve --name zorunlu.");
    return;
  }

  const teamSlug = slug ? toSlug(slug) : toSlug(name);
  const orgSlug = toSlug(org);

  // tek tırnak kaçışları
  const safeOrg = orgSlug.replace(/'/g, "\\'");
  const safeTeamSlug = teamSlug.replace(/'/g, "\\'");
  const safeTeamName = name.replace(/'/g, "\\'");
  const allowCreateOrg = !!createOrgIfMissing;

 const py = `
from sys import exit
from sentry.models import Organization, Team

org_slug='${safeOrg}'
team_slug='${safeTeamSlug}'
team_name='${safeTeamName}'
allow_create_org=${allowCreateOrg ? "True" : "False"}  # Bu artık JS içinde çözülecek

try:
    org = Organization.objects.get(slug=org_slug)
except Organization.DoesNotExist:
    if allow_create_org:
        org = Organization.objects.create(slug=org_slug, name=org_slug)
        print("🆕 Organization created:", org.slug)
    else:
        print("❌ Organization does not exist:", org_slug, "(You can create it with --create-org-if-missing)")
        exit(2)

team, created = Team.objects.get_or_create(
    organization=org,
    slug=team_slug,
    defaults={"name": team_name}
)
print(("✅ Team created: " if created else "ℹ️ Team already exists: ") + team.slug)
`;


  try {
    await runSentryDjangoShell(py);
    console.log("✅ Process completed.");
  } catch (e) {
    console.error("❌ Failed to run docker admin script:", e.message);
  }
}

module.exports = createTeam;
