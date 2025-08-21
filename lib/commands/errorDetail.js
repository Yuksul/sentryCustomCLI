const createApiClient = require("../apiClient");
const { getConfig } = require("../configManager");
const chalk = require("chalk");

async function errorDetail({ issueId }) {
  const { organization, project } = getConfig();

  if (!organization || !project) {
    console.error("⚠️ Organization or project configuration is missing.");
    return;
  }

  if (!issueId) {
    console.error("⚠️ Please enter the --issue-id parameter.");
    return;
  }

  try {
    const api = createApiClient();
    const res = await api.get(`/projects/${organization}/${project}/issues/${issueId}/events/latest/`);

    const data = res.data;

    console.log(chalk.green.bold("\n🧩 Hata Detayı"));
    console.log(`${chalk.bold("Title:")} ${data.title}`);
    console.log(`${chalk.bold("Message:")} ${data.message}`);
    console.log(`${chalk.bold("Platform:")} ${data.platform}`);
    console.log(`${chalk.bold("User Agent:")} ${data.user?.userAgent || "-"}`);
    console.log(`${chalk.bold("Timestamp:")} ${data.dateCreated}`);
    console.log(`${chalk.bold("File/Location:")} ${data.exception?.values?.[0]?.stacktrace?.frames?.at(-1)?.filename || "-"}`);
    console.log(`${chalk.bold("Line:")} ${data.exception?.values?.[0]?.stacktrace?.frames?.at(-1)?.lineno || "-"}`);
  } catch (err) {
    console.error("❌ Failed to retrieve error details:", err.message);
  }
}

module.exports = errorDetail;
