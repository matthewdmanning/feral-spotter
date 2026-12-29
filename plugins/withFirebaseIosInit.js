const { withAppDelegate } = require('expo/config-plugins')
const {
  mergeContents,
} = require('@expo/config-plugins/build/utils/generateCode')

// Expo SDK 58 starts React Native in SceneDelegate, so the
// @react-native-firebase/app 25 plugin finds no place for
// FirebaseApp.configure() and only warns. Without the call, no Firebase app
// exists on iOS. This uses the anchor from the library's own later fix.
// Remove it when @react-native-firebase includes that fix:
// https://github.com/invertase/react-native-firebase/blob/main/packages/app/plugin/src/ios/appDelegate.ts
const ANCHOR =
  /return\s+super\.application\(\s*application\s*,\s*didFinishLaunchingWithOptions:\s*launchOptions\s*\)/

module.exports = (config) =>
  withAppDelegate(config, (config) => {
    const { contents } = config.modResults
    if (contents.includes('FirebaseApp.configure()')) return config
    // mergeContents throws when the anchor is missing, which stops prebuild.
    config.modResults.contents = mergeContents({
      tag: 'firebase-ios-init',
      src: contents,
      newSrc: '    FirebaseApp.configure()',
      anchor: ANCHOR,
      offset: 0,
      comment: '//',
    }).contents
    return config
  })
