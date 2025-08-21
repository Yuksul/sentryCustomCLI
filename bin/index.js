#!/usr/bin/env node
const { program } = require("commander");
const configSet = require("../lib/commands/config");
const listErrors = require("../lib/commands/listErrors");
const listProjects = require("../lib/commands/listProjects");
const errorDetail = require("../lib/commands/errorDetail");
const createProject = require("../lib/commands/createProject");
const createOrganization = require("../lib/commands/createOrganization");
const createTeam = require("../lib/commands/createTeam");
const listOrganizations = require("../lib/commands/listOrganizations");
const listTeams = require("../lib/commands/listTeams");
const addUser = require("../lib/commands/addUser");


// config:set komutunu tanımla
program
  .command('config:set')
  .description('Configuration with Token and base URL')
  .option('--token <token>', 'API authentication token')
  .option('--base-url <url>', 'Sentry base URL')
  .option('--organization <org>', 'Sentry organization slug')
  .option('--project <proj>', 'Sentry project slug')
  .option('--self-hosted-dir <path>', 'self-hosted docker-compose.yml klasörü') // <-- yeni
  .action(async (opts) => {
    // mevcut configSet fonksiyonunu çağırmadan önce isteğe bağlı kaydet
    const { setSelfHostedDir } = require("../lib/configManager");
    if (opts.selfHostedDir) setSelfHostedDir(opts.selfHostedDir);
    const configSet = require("../lib/commands/config");
    await configSet(opts);
  });

//add-user komutu
program
  .command("add-user")
  .description("Add user to organisation and team(Optional)(With Docker admin script)")
  .requiredOption("--email <email>", "User e-mail")
  .requiredOption("--org <orgSlug>", "Organization slug")
  .option("--role <role>", "Organization role (member|admin|manager|owner) default: member")
  .option("--team <teamSlug>", "Team slug (optional)")
  .option("--project <projectSlug>", "Project slug (optional)")
  .option("--name <fullName>", "Optional name-surname (if new user will be created)")
  .option("--create-user", "Cretae user if empty")
  .option("--password <pwd>", "User password for new users (optional)")
  .action(addUser);

// create-project komutu
program
  .command("create-project")
  .description("Create a new project in the selected organization (with Docker admin script)")
  .option("--name <name>", "Project name")
  .option("--platform <platform>", "Platform (Ex: javascript, python)")
  .option("--team <team>", "Team slug to connect organisation (default: sentry)") // <---
  .action(createProject);

// create-organization komutu
program
  .command("create-organization")
  .description("Creates a new organization (With Docker admin script)")
  .requiredOption("--name <name>", "Organization name")
  .option("--slug <slug>", "Organization slug (optional)")
  .action(createOrganization);

// create-team komutu
program
  .command("create-team")
  .description("Creates a new team in Organization slug(With Docker admin script)")
  .requiredOption("--org <orgSlug>", "Organization slug")
  .requiredOption("--name <name>", "Team name")
  .option("--slug <slug>", "Team slug (optional, created from name if not provided)")
  .option("--create-org-if-missing", "Create organization if it does not exist")
  .action(createTeam);

// list-errors komutu
program
  .command("list-errors")
  .description("List errors from choosen project")
  .action(listErrors);

// list-projects komutu
program
  .command("list-projects")
  .description("List projects from choosen organization")
  .action(listProjects);

// list-organizations komutu
program
  .command("list-organizations")
  .description("List all organizations")
  .action(listOrganizations);

// list-teams komutu
program
  .command("list-teams")
  .description("List teams in the specified organization")
  .requiredOption("--org <slug>", "Organization slug")
  .action(listTeams);

// error-detail komutu
program
  .command("error-detail")
  .description("Get detailed information about a specific error by its ID")
  .requiredOption("--issue-id <id>", "Sentry issue ID (Ex: ABC-1)")
  .action(errorDetail);


program.parse(process.argv);
