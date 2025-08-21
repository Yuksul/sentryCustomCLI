// lib/commands/listTeams.js
const createApiClient = require("../apiClient");
const { printTree } = require("../utils/printTree");

async function listTeams({ org }) {
  if (!org) {
    console.error("❌ --org <slug> required.");
    return;
  }
  const api = createApiClient();

  const res = await api.get(`/organizations/${org}/teams/`);
  const teams = res.data || [];

  if (!teams.length) {
    console.log(`No team exists in  ${org} organization.`);
    return;
  }

  printTree(
    [
      {
        label: `Org: ${org}`,
        children: teams.map(t => ({ label: `Team: ${t.name} (slug: ${t.slug})` })),
      },
    ]
  );
}

module.exports = listTeams;
