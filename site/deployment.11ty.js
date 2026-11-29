class DeploymentManifest {
  data() { return { permalink: "deployment.json", eleventyExcludeFromCollections: true, excludeFromSitemap: true }; }
  render(data) { return JSON.stringify(data.deployment, null, 2); }
}
module.exports = DeploymentManifest;
