# Bambu Lab

English · [Français](README.fr.md) · [Browse all Pi Roam plugins by edikabe](https://edikabe.github.io/pi-roam-plugins/)

Watch a Bambu Lab P2S print beside a Pi Roam conversation. The dashboard shows progress, time left, nozzle and bed temperatures, AMS slots and an optional camera preview. An agent can read the latest telemetry, but the plugin gives it no camera or printer control tools.

This is an unofficial, **read-only** macOS integration for one local printer per Pi server. It subscribes to MQTT reports without publishing commands, including `pushall`. It does not slice, start or cancel jobs. No Bambu cloud account is used by the plugin.

## Language

Choose **Language and region** in Pi Roam preferences or follow your browser’s language. The dashboard switches immediately between English (fallback), French and German. Report times, measurements, alerts and camera controls follow your selection. Firmware states such as `RUNNING`, AMS product labels and the agent’s raw report stay unchanged.

## Set up the printer

1. On a trusted LAN, enable local access on the printer. Note its private IPv4 address, serial number and LAN access code. Keep the access code out of the chat, configuration file and repository.
2. On the Mac running Pi, create `~/Library/Application Support/pi-roam-bambulab/printer.json`. Restrict the directory to your account (`0700`) and the file to `0600`. Replace the two example values below. The host must be an RFC 1918 IPv4 address, not a URL or hostname.

   ```json
   { "host": "192.168.1.50", "serial": "EXAMPLESERIAL01" }
   ```

3. In **Keychain Access**, add a generic password to the login keychain. Use `edikabe.bambulab` as the item name, the exact serial number as the account and the LAN code as the password. The plugin uses macOS `security` to retrieve it locally.
4. In Pi Roam, open **Plugins → Add plugin** and enter `git:github.com/edikabe/pi-roam-bambulab`. As an administrator, create a **Bambu Lab P2S** Thing in a private workspace and open its dashboard.
5. Wait for a printer report. Watch the timestamp rather than assuming an empty or stale panel means the printer is idle. After a credential or address change, reload the plugin.

### Optional camera

Enable LAN live view on the printer and install FFmpeg at `/opt/homebrew/bin/ffmpeg` (Homebrew on Apple Silicon). As an administrator, click **Show camera**. The server decodes the local stream into JPEG frames on demand. **Hide camera** stops polling; the shared decoder stops after five seconds without requests. A missing decoder does not prevent telemetry.

## Agent access

Ask **“What is the printer doing, and when did it report?”** The tool requires the Read permission on an existing `edikabe.bambulab.printer` Thing. Example in Code Mode:

```js
const printers = await tools.pi__things__workspace__things({ kind: 'edikabe__bambulab__printer' });
const printer = printers.find(p => p.may.includes('read') && !p.hidden);
if (!printer) throw Error('No readable printer in this session');
return await tools.edikabe__bambulab__printer__status({ printer: printer.thing });
```

Check `state`, `error` and `updated` (Unix milliseconds) before using `progress` (%), `remaining` (minutes), `nozzle` or `bed` (°C). Slot `product`, `filamentId` and `reference` are optional labels reported by the printer, not inferred from color. A reference is not necessarily a retail SKU.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Waiting for telemetry | Check the printer LAN settings, firewall, serial and Keychain entry. A passive client may have to wait for a full report. |
| Missing AMS data | Partial reports may omit slots. An empty AMS list clears the previous slots. |
| Stale or offline | Values clear on disconnect or after 90 seconds without status. Check the printer before taking action. |
| No camera button | Check the Camera permission (Admin by default). For stream errors, check LAN live view, FFmpeg and TCP port 322. |

## Security and upgrades

Everyone with Read sees the same printer telemetry, including material and color. Camera access is separate. Restrict workspace membership and access to the Pi host: the plugin runs as trusted server code and reads the LAN code. Do not share real reports, frames, serials or LAN details in issues.

The MQTT connection uses TLS 1.2 on port 8883, checks the serial as the server name and trusts the public BBL root in `src/ca.ts` ([source](https://github.com/greghesp/ha-bambulab/blob/596555141453a94cd109e6bc1d9bbde70e462fe8/custom_components/bambu_lab/pybambu/certs/bambu.cert), SHA-256 `030BCA81CECE18B7EFF3CFD2B75D09D3EFCA893BC069609E37FA04257FE4D840`). Never disable certificate verification to troubleshoot a failed connection.

Upgrading from a different plugin ID? Recreate the Thing and its permissions and update tool references. Use `edikabe.bambulab` as the Keychain service name. Pi Roam does not transfer panels between plugin IDs. The printer JSON path is unchanged.

See the [LAN notes](docs/p2s-lan.md), [development guide](CONTRIBUTING.md) and [changelog](CHANGELOG.md).
