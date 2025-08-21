// lib/commands/addUser.js
const { runSentryDjangoShell } = require("../utils/dockerRunner");

function toSlug(input) {
  return input
    ? input.toLowerCase().trim().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-")
    : "";
}

/**
 * CLI: add-user
 * Zorunlu: --email, --org
 * Opsiyonel: --role (member|admin|manager|owner), --team, --project, --name, --create-user, --password
 *
 * Mantık:
 * 1) Kullanıcı yoksa ve --create-user verildiyse User oluştur.
 * 2) OrganizationMember ile org’a ekle/rol güncelle.
 * 3) --team verilirse OrganizationMemberTeam ile takıma ekle.
 * 4) --project verilirse:
 *    - takım verilmişse projeye o takımı bağlı (ProjectTeam), kullanıcıyı o takıma ekle.
 *    - takım verilmemişse projedeki ilk takımı bul -> yoksa projeye yeni bir takım yarat -> kullanıcıyı o takıma ekle.
 */
async function addUser({ email, org, role, team, project, name, createUser, password }) {
  if (!email || !org) {
    console.error("❌ --email or --org necessary.");
    return;
  }

  const orgSlug = toSlug(org);
  const teamSlug = team ? toSlug(team) : "";
  const projectSlug = project ? toSlug(project) : "";
  const userRole = role || "member";

  // Güvenli stringler (tek tırnak kaçışı)
  const safeEmail = String(email).replace(/'/g, "\\'");
  const safeName = (name ? String(name) : "").replace(/'/g, "\\'");
  const safePwd = (password ? String(password) : "").replace(/'/g, "\\'");
  const createIfMissing = !!createUser;

  const py = `
from sys import exit
from django.contrib.auth import get_user_model
from sentry.models import Organization, OrganizationMember, OrganizationMemberTeam, Team, Project, ProjectTeam

User = get_user_model()

org_slug='${orgSlug}'
email='${safeEmail}'
display_name='${safeName}'
role='${userRole}'
team_slug='${teamSlug}'
project_slug='${projectSlug}'
create_if_missing=${createIfMissing ? "True" : "False"}
raw_password='${safePwd}'

# 1) user
try:
    user = User.objects.get(email=email)
    print("ℹ️ User found:", email)
except User.DoesNotExist:
    if not create_if_missing:
        print("❌ User does not exist or --create-user not given:", email)
        exit(2)
    user = User(email=email, username=email, is_active=True)
    if display_name:
        user.name = display_name
    if raw_password:
        user.set_password(raw_password)
    else:
        # rastgele parola (could be changed with reset mechanism if necessary)
        user.set_password(User.objects.make_random_password())
    user.save()
    print("🆕 User created:", email)

# 2) org
try:
    org = Organization.objects.get(slug=org_slug)
except Organization.DoesNotExist:
    print("❌ Organization npt found:", org_slug)
    exit(2)

om, created = OrganizationMember.objects.get_or_create(
    organization=org,
    user=user,
    defaults={"role": role},
)
if created:
    print("✅ Added to organization:", org.slug, "| rol:", role)
else:
    if om.role != role:
        om.role = role
        om.save()
        print("🔁 Organization role updated:", role)
    else:
        print("ℹ️ User already exists in organization with samre role:", role)

# 3) takım (Optional or required because of --team)
def ensure_member_in_team(om, team):
    OrganizationMemberTeam.objects.get_or_create(organizationmember=om, team=team)
    print("👥 Added to team:", team.slug)

team_obj = None
if team_slug:
    try:
        team_obj = Team.objects.get(organization=org, slug=team_slug)
    except Team.DoesNotExist:
        print("❌ Team does not exist:", team_slug)
        exit(2)
    ensure_member_in_team(om, team_obj)

# 4) proje (optional)
if project_slug:
    try:
        project = Project.objects.get(organization=org, slug=project_slug)
    except Project.DoesNotExist:
        print("❌ Project does not exist:", project_slug)
        exit(2)

    if team_obj is None:
        # Use current project team if exists or create a new one
        pt = ProjectTeam.objects.filter(project=project).order_by("id").first()
        if pt is not None:
            team_obj = pt.team
            print("🔗 Current team will be used:", team_obj.slug)
        else:
            # Create a new team for project
            guess_slug = f"{project.slug}-team"
            team_obj, _ = Team.objects.get_or_create(organization=org, slug=guess_slug, defaults={"name": f"{project.slug} Team"})
            ProjectTeam.objects.get_or_create(project=project, team=team_obj)
            print("🆕 New team created and connected to project:", team_obj.slug)

    # Team-if no connection connect
    ProjectTeam.objects.get_or_create(project=project, team=team_obj)
    print("📎 Project ↔ Team connection exists:", project.slug, "<->", team_obj.slug)

    # Add user to that team
    ensure_member_in_team(om, team_obj)

print("✅ Process completed.")
`;

  try {
    await runSentryDjangoShell(py);
  } catch (e) {
    console.error("❌ Docker admin script failed to run:", e.message);
  }
}

module.exports = addUser;
