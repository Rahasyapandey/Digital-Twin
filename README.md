# Digital Twin • Autonomous haulage

Open **index.html** in a desktop browser. All assets are bundled for offline use. The root page and **dist/index.html** are identical. The controller runs locally using three simulated trucks and a shared underground road network.

## Choose a destination

1. Select **HT-01**, **HT-02** or **HT-03**. Choose **North bay**, **East bay**, **South bay** or **West bay** under **Destination**, or click its name on the mine map.
2. Press **Send**. The selected truck keeps the assignment until you release it. Its goal, GPS position and route distance appear under **Inputs**. You can switch trucks without losing any commands.
3. Watch for **Holding**. The truck stays at zero speed with the brake applied. **Release** returns only that truck to automatic hauling. Release also works while the request is queued or the truck is travelling. The truck waits for a gap before rejoining the road.

Use the four parking bays to keep the haul road clear. Each bay is reserved from the moment you send the truck until it clears the exit. A busy bay shows the assigned truck’s ID. South bay needs an open main lane.

**Loading bay**, **Crusher** and **Start bay** are shared stops on the route. A truck sent there finishes any applicable service once and holds for release. Other trucks may need to wait behind it. **Pause** freezes the entire simulation. Restarting or reloading the page resets all commands.

GPS is derived from the simulated map using an illustrative geographic origin. The application never reads your personal location. See the presentation guide for the coordinate conversion, parking behavior and telemetry.

## Show a control decision

1. Select HT-01 and choose **Left** under **Pause on…**. Read the four sections of the control loop from left to right. Use **Next step** to advance 1/60 second and see the measured heading and speed become the next inputs. **Show maths** expands all four calculations in place.
2. Click Speed or Steering to plot the gold command against cyan feedback. Resume and select Follow for the truck camera. Inspect lets you explore the vehicle and pin a component channel.
3. Select **Stop HT-01 at next bay**. HT-01 takes an available pull-off and remains there. Use 4× to watch HT-02 and HT-03 complete their trips. Select **Release HT-01** to request a merge. The top Pause button freezes the whole simulation.
4. To show obstacle detection, restart and immediately pause. Select HT-03, click **Block main lane** and choose **Brake** from **Pause on…** to run until the braking decision. The controller brakes for the obstacle and the planner switches to the bypass. If the lane is occupied, wait for it to clear before placing the obstruction.
5. Select Telemetry and filter by Control, Perception or Motion. Click a row to plot it. Export CSV saves up to five simulated minutes for all three trucks. Maintenance shows current component readings and short trends.

See [the presentation guide](docs/DEMO.md) and [the CSV dictionary](docs/telemetry-dictionary.csv). The example CSV is taken from a wall-free test with a rock on the main road.

## Development

Use Node.js 22 or newer. Only source development needs npm.

```sh
npm ci
npm test
npm run build
npm start
```

Open http://127.0.0.1:4173/ after starting the local server. To update the CSV dictionary run `node tools/dictionary.mjs`. Rebuild after editing the source. For GitHub Pages from the repository root, keep the rebuilt index.html and .nojekyll at the root. This package does not publish automatically.

| Folder | Purpose |
| --- | --- |
| src/sensors and src/perception | Simulated range scans and route occupancy |
| src/world and src/planning | Road graph, pull-offs and shortest routes |
| src/control | Steering, speed, vehicle response and station service |
| src/engine | Dispatch, spacing, values, trends, history and CSV |
| src/simulation | Individual truck simulation loop |
| src/ui, src/view, src/scene3d and src/main.js | Dashboard, interactive 3D mine and truck models |
| tests | Node regression suite |
| licenses | Third-party notices |

All inputs are simulated. The model uses ideal localization, a simplified steering actuator and a single-track vehicle model for each truck. It does not model tyre slip, fully articulated dynamics, full vehicle collision geometry, physical braking hardware, or field safety. The excavator is scripted. The maintenance estimate is a linear trend of synthetic readings. No real-machine interface or trained driving model is included.
