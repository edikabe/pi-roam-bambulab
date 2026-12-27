# P2S Combo: local monitoring notes

English · [Français](p2s-lan-fr.md)

A Combo is a P2S with attached accessories. The [Bambu Studio profile](https://github.com/bambulab/BambuStudio/blob/9d78c04efd9d0bb9354c1b7ee547a291c5d9f50e/resources/profiles/BBL/machine/Bambu%20Lab%20P2S.json#L1-L15) identifies the printer as `N7`, not a particular AMS configuration. Use the actual slots reported by the printer. These are implementation references, not a firmware compatibility guarantee.

## Transport

- [LAN setup and cloud differences](https://github.com/greghesp/ha-bambulab/blob/596555141453a94cd109e6bc1d9bbde70e462fe8/README.md#L371-L384). Use the serial number, not the network name. Local MQTT uses TLS on port 8883 with the `bblp` account. The [reference client](https://github.com/greghesp/ha-bambulab/blob/596555141453a94cd109e6bc1d9bbde70e462fe8/custom_components/bambu_lab/pybambu/bambu_client.py#L1216-L1221) notes a TLS 1.3 negotiation issue on P2S firmware 01.02.00.00. This plugin uses TLS 1.2 for MQTT and still validates certificates.
- Subscribe to `device/<serial>/report`. Asking for a full update with [`pushall`](https://github.com/greghesp/ha-bambulab/blob/596555141453a94cd109e6bc1d9bbde70e462fe8/custom_components/bambu_lab/pybambu/commands.py#L87) would require publishing to a request topic. The plugin never does this. It merges incremental `push_status` reports and leaves unavailable fields blank. See the [report model](https://github.com/greghesp/ha-bambulab/blob/596555141453a94cd109e6bc1d9bbde70e462fe8/custom_components/bambu_lab/pybambu/models.py#L7283-L7299).
- The optional preview uses RTSPS on port 322. A loopback-only relay connects the local decoder to the TLS stream. The LAN code is not passed to FFmpeg on its command line. Keep the host and local accounts trusted.

## Limits

Monitoring and control have different requirements. Do not enable [Developer LAN Mode](https://wiki.bambulab.com/en/knowledge-sharing/enable-lan-mode) solely on the assumption that receiving status requires signed control commands. Some LAN settings affect cloud and mobile functionality. Check [firmware and live-view prerequisites](https://github.com/greghesp/ha-bambulab/blob/596555141453a94cd109e6bc1d9bbde70e462fe8/README.md#L386-L416) for your device.

AMS slot labels map to `tray_sub_brands`, `tray_info_idx` and `tray_id_name`. The plugin does not expose spool or tag identifiers, control drying, or request file thumbnails.
