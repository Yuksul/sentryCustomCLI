const createApiClient = require("../apiClient");
const { getConfig } = require("../configManager");
const chalk = require("chalk");

async function listProjects() {
  const { organization } = getConfig();

  if (!organization) {
    console.error("⚠️ First, the organization and project settings must be made with config:set.");
    return;
  }

  try {
    const api = createApiClient();
    const res = await api.get(`/organizations/${organization}/projects/`);

    if (res.data.length === 0) {
      console.log("❗ No projects found in this organization.");
      return;
    }

    console.log(chalk.green(`\n${organization} projects:`));
    res.data.forEach(project => {
      console.log(`- ${chalk.cyan(project.name)} (slug: ${chalk.yellow(project.slug)})`);
    });
  } catch (err) {
    console.error("❌ Failed to retreive projects:", err.message);
  }
}

module.exports = listProjects;
