const inquirer = require("inquirer");
const createApiClient = require("../apiClient");
const { getConfig, setConfig, updateConfig } = require("../configManager");

function normalizeBaseUrl(u) {
  try {
    const url = new URL(u);
    // trailing slash'ı kaldıralım
    return url.origin + url.pathname.replace(/\/+$/, "");
  } catch {
    throw new Error("Invalid baseUrl. Please enter valid URL starts with http(s)");
  }
}

function toSlugMaybe(v) {
  return typeof v === "string" ? v.trim().toLowerCase() : v;
}

async function fetchAll(api, path) {
  // Basitçe ilk sayfayı çekiyoruz; gerekirse ileride Link header’ı ile genişletiriz
  const res = await api.get(path);
  return Array.isArray(res.data) ? res.data : [];
}

async function configSet(options) {
  const {
    token,
    baseUrl,
    organization,
    project,
    nonInteractive = false,
    json = false,
    verbose = false,
  } = options || {};

  // 1) Mevcut config + parametrelerden birleşik yapı
  const current = getConfig() || {};
  const authToken = token || current.authToken;
  const base = baseUrl || current.baseUrl;

  if (!authToken || !base) {
    console.error("⚠️ Necessary parameters are missing: --token and --baseUrl are required.");
    return process.exitCode = 1;
  }

  let normalizedBase;
  try {
    normalizedBase = normalizeBaseUrl(base);
  } catch (e) {
    console.error(`❌ ${e.message}`);
    return process.exitCode = 1;
  }

  // 2) Config’i yaz (merge davranışı önemli; setConfig merge’lü ise sorun yok)
  setConfig({ authToken, baseUrl: normalizedBase });

  const api = createApiClient({ verbose });

  // 3) Organizasyon
  let selectedOrg = toSlugMaybe(organization) || current.organization;
  try {
    const orgs = await fetchAll(api, "/organizations/");
    if (!orgs.length) {
      console.error("❌ No accessible organization exist with current token.");
      return process.exitCode = 1;
    }

    const orgChoices = orgs.map(o => ({ name: `${o.name} (${o.slug})`, value: o.slug }));
    if (selectedOrg) {
      const ok = orgChoices.some(o => o.value === selectedOrg);
      if (!ok) {
        console.error(`❌ '${selectedOrg}' named organization not found or you don't have access.`);
        return process.exitCode = 1;
      }
    } else if (orgChoices.length === 1 || nonInteractive) {
      selectedOrg = orgChoices[0].value;
    } else {
      const { selected } = await inquirer.prompt([{
        type: "list",
        name: "selected",
        message: "Enter organization:",
        choices: orgChoices
      }]);
      selectedOrg = selected;
    }

    updateConfig("organization", selectedOrg);
  } catch (err) {
    handleAxiosError(err, "An error occured while fetching organizations", verbose);
    return process.exitCode = 1;
  }

  // 4) Proje
  let selectedProj = toSlugMaybe(project) || current.project;
  try {
    const projs = await fetchAll(api, `/organizations/${selectedOrg}/projects/`);
    if (!projs.length) {
      console.error(`❌ '${selectedOrg}' no accessible projects exist.`);
      return process.exitCode = 1;
    }

    const projChoices = projs.map(p => ({ name: `${p.name} (${p.slug})`, value: p.slug }));
    if (selectedProj) {
      const ok = projChoices.some(p => p.value === selectedProj);
      if (!ok) {
        console.error(`❌ '${selectedProj}' named project not founded or you don't have access.`);
        return process.exitCode = 1;
      }
    } else if (projChoices.length === 1 || nonInteractive) {
      selectedProj = projChoices[0].value;
    } else {
      const { selected } = await inquirer.prompt([{
        type: "list",
        name: "selected",
        message: "Enter project:",
        choices: projChoices
      }]);
      selectedProj = selected;
    }

    updateConfig("project", selectedProj);
  } catch (err) {
    handleAxiosError(err, "An error occured while fetching projects", verbose);
    return process.exitCode = 1;
  }

  const summary = {
    baseUrl: normalizedBase,
    organization: selectedOrg,
    project: selectedProj,
  };

  if (json) {
    // JSON modunda sade çıktı
    console.log(JSON.stringify({ ok: true, config: summary }, null, 2));
  } else {
    console.log("✅ Configuration completed.");
    console.log(`• baseUrl: ${summary.baseUrl}`);
    console.log(`• organization: ${summary.organization}`);
    console.log(`• project: ${summary.project}`);
  }
}

function handleAxiosError(err, msg, verbose) {
  const status = err?.response?.status;
  const detail = err?.response?.data?.detail || err?.message;

  if (status === 401) {
    console.error(`❌ ${msg}: 401 (Unauthorized). Token invalid/expired.`);
  } else if (status === 403) {
    console.error(`❌ ${msg}: 403 (No authority). Check token role kontrol`);
  } else if (status === 404) {
    console.error(`❌ ${msg}: 404 (Not Found). Verify base URL or endpoint.`);
  } else if (status === 429) {
    console.error(`❌ ${msg}: 429 (Rate limit). Wait for a while and try again.`);
  } else {
    console.error(`❌ ${msg}: ${detail}`);
  }

  if (verbose) console.error(err?.stack || err);
}

module.exports = configSet;
