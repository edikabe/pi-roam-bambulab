# Contributing

English · [Français](CONTRIBUTING.fr.md)

## Install development tools

Use Node.js 26.15.1 or later and the Pi Roam 1.10.0 SDK. This SDK version was not available on the public npm registry during testing. A plain `npm install` may fail with `E404`.

Set `PI_MODULES` to the absolute path of the `node_modules` directory containing `@earendil-works/pi-roam` and Pi’s web libraries. On macOS, look under `~/Library/Application Support/Pi/runtime/` for the active runtime and use its `pi-roam/node_modules` directory. From the repository root:

```sh
: "${PI_MODULES:?Set PI_MODULES to the Pi Roam distribution node_modules directory}"
npm install --no-save --ignore-scripts \
  "$PI_MODULES/@earendil-works/pi-roam" \
  "$PI_MODULES/@earendil-works/elanor-react" \
  "$PI_MODULES/react" "$PI_MODULES/react-dom" \
  "$PI_MODULES/@types/react" "$PI_MODULES/@types/react-dom"
npm run check
npm test
npm run test:page
```

This setup uses the installed SDK without saving machine-specific paths in the manifest. The local npm lockfile is ignored because it may contain those paths. Do not commit the runtime. Run `npm run format` to format the code. Review changes before committing.

Tests simulate reports, permissions and camera frames. No printer or LAN code is needed. The test resolver in `scripts/` provides browser test libraries to the SDK. Keep MQTT passive and never include real device reports, identifiers or frames in fixtures.

For every interface change, update English and French together. Check both languages in Pi Roam, including errors and accessible labels.
