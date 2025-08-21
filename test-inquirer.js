const inquirer = require("inquirer");

inquirer
  .prompt([
    {
      type: "list",
      name: "choice",
      message: "Bir şey seçin:",
      choices: ["Seçenek 1", "Seçenek 2", "Seçenek 3"]
    }
  ])
  .then((answers) => {
    console.log("Seçiminiz:", answers.choice);
  });
