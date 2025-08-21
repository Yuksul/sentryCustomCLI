// lib/commands/listOrganizations.js
const createApiClient = require("../apiClient");
const { printTree } = require("../utils/printTree");

async function listOrganizations() {
  const api = createApiClient();

  const res = await api.get("/organizations/");
  const orgs = res.data || [];

  if (!orgs.length) {
    console.log("No organizations found.");
    return;
  }

  printTree(
    orgs.map(o => ({ label: `${o.name} (slug: ${o.slug})` }))
  );
}

module.exports = listOrganizations;
