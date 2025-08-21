// lib/commands/createProject.js
const createApiClient = require("../apiClient");
const { getConfig } = require("../configManager");
const { runSentryDjangoShell } = require("../utils/dockerRunner");

async function createProject({ name, platform, team }) {
  const { organization } = getConfig();
  if (!organization) {
    console.error("❌ Please select an organization with config:set.");
    return;
  }

  if (!name) {
    console.error("❌ --name required.");
    return;
  }
  const slug = name.toLowerCase().replace(/\s+/g, "-");
  const teamSlug = team || "sentry"; 

  const api = createApiClient();

  // 1) Önce resmi API ile dene (destekleyen sürümlerde çalışır)
  try {
    await api.post(`/organizations/${organization}/projects/`, {
      name,
      slug,
      platform,
    });
    console.log(`✅ Project created with API: ${slug}`);
    return;
  } catch (err) {
    const status = err.response?.status;
    const methodNotAllowed = status === 405 || /Method "POST" not allowed/i.test(err.message);
    if (!methodNotAllowed) {
      console.warn("⚠️ Failed to build with API, attempting Docker fallback…");
    } else {
      console.warn("⚠️ The API doesn't support creating projects in this version. We're trying with Docker...");
    }
  }

  // 2) Fallback: Django shell içinde proje oluştur + ProjectTeam ile takıma bağla
  const py = `
from sentry.models import Project, Organization, Team, ProjectTeam
org = Organization.objects.get(slug='${organization}')
team = Team.objects.filter(organization=org, slug='${teamSlug}').first()
if team is None:
    # takım yoksa org içindeki ilk takımı bağlamayı dene
    team = Team.objects.filter(organization=org).order_by('id').first()
project, created = Project.objects.get_or_create(slug='${slug}', defaults={'name': '${name}', 'organization': org})
if created:
    print("✅ Project created:", project.slug)
else:
    print("ℹ️ Project already exists:", project.slug)
if team:
    ProjectTeam.objects.get_or_create(project=project, team=team)
    print("🔗 Team connected:", team.slug)
else:
    print("⚠️ Unable to find a team to connect (no team exists in curren t org).")
`;

  try {
    await runSentryDjangoShell(py);
    console.log("✅ Process completed with docker admin script");
  } catch (e) {
    console.error("❌ Failed to run docker admin script:", e.message);
  }
}

module.exports = createProject;
