const createApiClient = require("../apiClient");
const { getConfig } = require("../configManager");
const chalk = require("chalk");
const Table = require("cli-table3");

async function listErrors() {
  const { organization, project } = getConfig();

  if (!organization || !project) {
    console.error("⚠️ First, the organization and project settings must be made with config:set.");
    return;
  }

  try {
    const api = createApiClient();
    const res = await api.get(`/projects/${organization}/${project}/issues/`);

    if (res.data.length === 0) {
      console.log("✅ No errors found in this project.");
      return;
    }

    // Terminal tablosu oluştur
    const table = new Table({
      head: ["ID", "Title", "Level", "Last Seen"],
      colWidths: [10, 50, 12, 24]
    });

    res.data.forEach(issue => {
      table.push([
        chalk.yellow(issue.shortId),
        issue.title.length > 48 ? issue.title.slice(0, 45) + "..." : issue.title,
        issue.level,
        issue.lastSeen
      ]);
    });

    console.log(table.toString());
  } catch (err) {
    console.error("❌ An error occured while fetching:", err.message);
  }
}

module.exports = listErrors;
