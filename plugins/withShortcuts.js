// Skrót pod ikoną appki (Android: App Shortcuts, iOS: Quick Actions): „Zdjęcie/film” otwiera aparat przez link
// udpro:///app/camera (src/lib/deepLink.ts; bez sesji link nic nie otwiera, zostaje ekran logowania). Katalogi android/
// i ios/ są generowane, więc wszystko dopisuje ten plugin przy prebuildzie – zmiana wymaga nowego builda. Pakiet
// i scheme z gotowej konfiguracji, bo dev client ma własne.
const fs = require('fs');
const path = require('path');
const { AndroidConfig, withAndroidManifest, withAppDelegate, withDangerousMod, withInfoPlist, withStringsXml } = require('expo/config-plugins');

const SHORTCUTS = 'android.app.shortcuts';

const schemeOf = (config) => (Array.isArray(config.scheme) ? config.scheme[0] : config.scheme);

const shortcutsXml = (pkg, scheme) => `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
  <shortcut
    android:shortcutId="camera"
    android:enabled="true"
    android:icon="@drawable/shortcut_camera"
    android:shortcutShortLabel="@string/shortcut_camera_short"
    android:shortcutLongLabel="@string/shortcut_camera_long">
    <intent
      android:action="android.intent.action.VIEW"
      android:data="${scheme}:///app/camera"
      android:targetPackage="${pkg}"
      android:targetClass="${pkg}.MainActivity" />
  </shortcut>
</shortcuts>
`;

// biały aparat (Material „photo_camera”) na zielonym kółku w kolorze ikony appki
const iconXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
  android:width="48dp"
  android:height="48dp"
  android:viewportWidth="48"
  android:viewportHeight="48">
  <path android:fillColor="#0D7A55" android:pathData="M24,2a22,22 0,1 1,0 44a22,22 0,1 1,0 -44z" />
  <group android:translateX="12" android:translateY="12">
    <path android:fillColor="#FFFFFF" android:pathData="M12,12m-3.2,0a3.2,3.2 0,1 1,6.4 0a3.2,3.2 0,1 1,-6.4 0" />
    <path android:fillColor="#FFFFFF" android:pathData="M9,2L7.17,4H4c-1.1,0 -2,0.9 -2,2v12c0,1.1 0.9,2 2,2h16c1.1,0 2,-0.9 2,-2V6c0,-1.1 -0.9,-2 -2,-2h-3.17L15,2H9zM12,17c-2.76,0 -5,-2.24 -5,-5s2.24,-5 5,-5 5,2.24 5,5 -2.24,5 -5,5z" />
  </group>
</vector>
`;

const withShortcutFiles = (config) =>
  withDangerousMod(config, [
    'android',
    (cfg) => {
      const res = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main/res');
      for (const [file, content] of [
        ['xml/shortcuts.xml', shortcutsXml(cfg.android.package, schemeOf(cfg))],
        ['drawable/shortcut_camera.xml', iconXml],
      ]) {
        fs.mkdirSync(path.dirname(path.join(res, file)), { recursive: true });
        fs.writeFileSync(path.join(res, file), content);
      }
      return cfg;
    },
  ]);

const withShortcutStrings = (config) =>
  withStringsXml(config, (cfg) => {
    cfg.modResults = AndroidConfig.Strings.setStringItem(
      [
        { $: { name: 'shortcut_camera_short' }, _: 'Zdjęcie/film' },
        { $: { name: 'shortcut_camera_long' }, _: 'Zrób zdjęcie lub film' },
      ],
      cfg.modResults,
    );
    return cfg;
  });

const withShortcutManifest = (config) =>
  withAndroidManifest(config, (cfg) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(cfg.modResults);
    activity['meta-data'] = [
      ...(activity['meta-data'] ?? []).filter((m) => m.$['android:name'] !== SHORTCUTS),
      { $: { 'android:name': SHORTCUTS, 'android:resource': '@xml/shortcuts' } },
    ];
    return cfg;
  });

// iOS: pozycja w Info.plist niesie link w userInfo, a AppDelegate przekazuje go do RN jak zwykłe otwarcie linku.
const withQuickActionPlist = (config) =>
  withInfoPlist(config, (cfg) => {
    cfg.modResults.UIApplicationShortcutItems = [
      {
        UIApplicationShortcutItemType: 'camera',
        UIApplicationShortcutItemTitle: 'Zdjęcie/film',
        UIApplicationShortcutItemIconType: 'UIApplicationShortcutIconTypeCapturePhoto',
        UIApplicationShortcutItemUserInfo: { url: `${schemeOf(cfg)}:///app/camera` },
      },
    ];
    return cfg;
  });

// Start z zamkniętej appki: JS jeszcze nie słucha, więc link idzie w launchOptions (Linking.getInitialURL), a `false`
// z didFinishLaunching mówi iOS, żeby nie wołał już performActionFor. Appka w tle: performActionFor → zdarzenie 'url'.
const SWIFT_COLD_START = `    // quick action: start z zamkniętej appki (plugins/withShortcuts.js)
    let shortcutURL = Self.url(of: launchOptions?[.shortcutItem] as? UIApplicationShortcutItem)
    var reactLaunchOptions = launchOptions
    if let shortcutURL {
      reactLaunchOptions = (launchOptions ?? [:]).merging([.url: shortcutURL]) { _, new in new }
    }

`;

const SWIFT_METHODS = `  // Quick actions
  private static func url(of item: UIApplicationShortcutItem?) -> URL? {
    (item?.userInfo?["url"] as? String).flatMap { URL(string: $0) }
  }

  public override func application(
    _ application: UIApplication,
    performActionFor shortcutItem: UIApplicationShortcutItem,
    completionHandler: @escaping (Bool) -> Void
  ) {
    guard let url = Self.url(of: shortcutItem) else {
      super.application(application, performActionFor: shortcutItem, completionHandler: completionHandler)
      return
    }
    completionHandler(RCTLinkingManager.application(application, open: url, options: [:]))
  }

`;

// Podmiana w AppDelegate.swift; brak kotwicy = zmieniony szablon Expo, więc prebuild ma się wywrócić, a nie po cichu zgubić skrót.
function replaceOnce(source, anchor, replacement) {
  if (!source.includes(anchor)) throw new Error(`withShortcuts: brak „${anchor.trim()}” w AppDelegate.swift`);
  return source.replace(anchor, () => replacement);
}

const withQuickActionDelegate = (config) =>
  withAppDelegate(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (src.includes('// Quick actions')) return cfg; // prebuild bez --clean
    const window = '#if os(iOS) || os(tvOS)\n    window = UIWindow';
    const start = 'in: window,\n      launchOptions: launchOptions)';
    const done = 'return super.application(application, didFinishLaunchingWithOptions: launchOptions)';
    const linking = '  // Linking API\n';
    src = replaceOnce(src, window, SWIFT_COLD_START + window);
    src = replaceOnce(src, start, 'in: window,\n      launchOptions: reactLaunchOptions)');
    src = replaceOnce(src, done, `let didFinish = super.application(application, didFinishLaunchingWithOptions: launchOptions)\n    return shortcutURL == nil && didFinish`);
    cfg.modResults.contents = replaceOnce(src, linking, SWIFT_METHODS + linking);
    return cfg;
  });

module.exports = (config) =>
  withQuickActionDelegate(
    withQuickActionPlist(withShortcutManifest(withShortcutStrings(withShortcutFiles(config)))),
  );
