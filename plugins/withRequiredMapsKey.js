const { withAndroidManifest } = require('expo/config-plugins')

// Without a key the Map picker draws no tiles, and nothing else fails. Stop
// prebuild instead. The check runs as a mod, so only prebuild hits it: Metro,
// Jest and `expo config` stay usable without the key.
module.exports = function withRequiredMapsKey(config) {
  return withAndroidManifest(config, (config) => {
    if (!config.android?.config?.googleMaps?.apiKey) {
      throw new Error(
        'ANDROID_GEOLOCATOR is empty, so the map would draw no tiles. Set it ' +
          'in .env.development.local or .env.production.local. See ' +
          'docs/agents/builds.md.',
      )
    }
    return config
  })
}
