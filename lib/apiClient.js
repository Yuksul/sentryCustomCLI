const axios = require('axios');
const { getConfig } = require("./configManager");

function createApiClient(){
    const {baseUrl , authToken } = getConfig();

    if(!authToken || !baseUrl){
        throw new Error("API client: missing baseUrl or authToken please run command: `sentry-cli config:set`")
    }

    const client = axios.create({
        baseURL: `${baseUrl}/api/0`,
        headers: {
            Authorization: `Bearer ${authToken}`,
            "Content-Type": "application/json",
        },
        timeout: 10000, // 10 seconds timeout
    });

    return client;
}

module.exports = createApiClient;