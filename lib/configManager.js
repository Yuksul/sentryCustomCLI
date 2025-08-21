const Conf = require('conf');
const config  = new Conf({ 
    projectName: 'sentry-cli',
    clearInvalidConfig: false,
});

function getConfig(){
    return{
        baseUrl: config.get('baseUrl'),
        authToken: config.get('authToken'),
        organization: config.get('organization'),
        project: config.get("project"),
    };
}

function setConfig({ baseUrl , authToken , organization , project}){
    if (baseUrl) config.set("baseUrl", baseUrl);
    if (authToken) config.set("authToken", authToken);
    if (organization) config.set("organization", organization);
    if (project) config.set("project", project);
}

function updateConfig(key , value){
    const validKeys = ["baseUrl", "authToken", "organization", "project"];
    if (!validKeys.includes(key)) {
        throw new Error(`Invalid config key: ${key}`);
    }
    config.set(key, value);
}

function clearConfig(){
    config.clear();
}

function showConfig(){
    return config.store;
}

function setSelfHostedDir(Path){
    config.set("selfHostedDir", Path);
}

function getSelfHostedDir() {
    return config.get("selfHostedDir");
}

module.exports = {
    getConfig,
    setConfig,
    updateConfig,
    clearConfig,
    showConfig,
    setSelfHostedDir,
    getSelfHostedDir,
};