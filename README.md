# Digital Twin

A stand-alone, software-only mining fleet simulator built on the earlier Digital Twin 3D route, perception, station and underground scene modules. The three applications share one running fleet in the same browser tab. No server, account, API key or internet access is needed to run the included build. The hosted version uses the same simulation as the offline build.

[Open the live Digital Twin demo](https://rahasyapandey.github.io/Digital-Twin/)

## Run the demonstration

Open **dist/index.html** in a current desktop browser. On macOS you can drag it into Chrome. No terminal is needed. From the extracted project folder you can also run `open dist/index.html`.

1. Start with **HT-01**. Hover over the front-left tyre, radar, roof LiDAR, coal or dump body. Click a marker to pin a channel. Drag to rotate, double-click to reset or use the camera controls. The flip button exposes the far wheels.
2. Choose **Tyre leak → Front left → Normal → Inject fault**. The measured pressure falls and temperature rises. The speed cap is reduced after about eight simulated seconds. A hold is requested at about seventeen seconds. Actual motion also depends on traffic and the current station.
3. Open **Maintenance**. Look at the baseline, current value, simulated stop limit and forecast. The first estimate saved after three seconds is compared with the actual crossing. A repair performed before crossing has no forecast error to report.
4. In **Telemetry**, filter to **Tyres** and compare the same wheel with other wheels. Search, then click a row to pin it. **Export CSV** downloads the latest five minutes across all vehicles, grouped by vehicle. Save before closing or resetting.
5. **Restore HT-01** clears all its faults. **Repair** in the service queue resolves only the specified fault. Switch to **Mine** to see fleet movement, route selection, excavator, crusher and bypass. **Follow** rides with the selected truck. Try **Block main lane** before a vehicle reaches the junction, then **Clear rock**.
6. For a second case, combine **Radar outage** and **LiDAR obscured** on one vehicle. Repair only one and observe the remaining speed restriction.

The time buttons pause and change the simulated clock between 1×, 2× and 4×. A run begins with 20 simulated seconds of history and vehicles already at different points in the shift. The first chart fills its 30-second window during the next 10 seconds. Reopening the page starts a fresh run.

## Fleet

| Asset | Vehicle profile | Nominal capacity | Wheel positions | Channels |
| --- | --- | ---: | ---: | ---: |
| HT-01 | Rigid haul truck | 90 t | 4 | 43 |
| HT-02 | Articulated hauler | 45 t | 6 | 47 |
| HT-03 | Low-profile dumper | 32 t | 4 | 43 |

There are 35 common measurements and calculated quantities plus pressure and temperature per modelled wheel. This gives 133 channel streams at five samples per simulated second per vehicle. A channel is a piece of data, so the count includes estimates and repeated measurements across wheels. The count does not represent 133 installed sensors. The vehicle profiles, single-track motion, capacities, thresholds and scaled environment are illustrative.

## Source map

| Path | Purpose |
| --- | --- |
| src/main.js and src/ui | Application state, browser controls, charts and export |
| src/view | Interactive Three.js truck models, mine, ray picking, camera and CPU fallback |
| src/scene3d | Procedural underground mine and excavator geometry |
| src/world | Mine road graph, virtual road mask and scenarios |
| src/sensors and src/perception | Simulated range scans, motion and obstacle detection |
| src/planning, src/control and src/simulation | Routing, speed, station logic and haul cycles |
| src/engine/catalog.js | Profiles, fault rates, thresholds, channel names and units |
| src/engine/signals.js | Synthetic sensor measurements and derived values |
| src/engine/fleet.js | Fleet spacing, faults, repairs, history, events and CSV |
| src/engine/forecast.js | Linear fit and projected time to a limit |
| docs/DEMO.md | Faculty script, fault matrix and model boundaries |
| docs/telemetry-dictionary.csv | Export column names, units and applicability |
| examples/tyre-leak-recovery.csv | 900 observed simulator records, including a fault and repair |
| tests | Repeatable simulator checks |
| licenses | Third-party notices for Three.js, Lucide and Inter |

## Develop locally

With Node.js 22 or newer and npm installed, use the following commands from this folder. The first command downloads the locked dependencies. The bundled HTML runs without them.

```sh
npm ci
npm test
npm run build
npm start
```

Open http://127.0.0.1:4173/ in a browser. Stop the local server with Control+C. After editing the source, rebuild and refresh. Run `node tools/dictionary.mjs` to regenerate the data dictionary when changing channel definitions.

No cloud backend, persistent database or physical vehicle interface is used. This research prototype runs its simulation, data pipeline and forecast locally. The forecast fits recent synthetic readings to a line. There is no trained failure classifier or validated equipment-life model. See the limitations in [the demo guide](docs/DEMO.md).
