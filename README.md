# Digital Twin • Autonomous haulage

Open **index.html** in a desktop browser. All assets are bundled for offline use. The root page and **dist/index.html** are identical. The controller runs locally using three simulated trucks and a shared underground road network.

## Inspect the control system

Open **Control system** to inspect any of the three trucks one 60 Hz step at a time. For a repeatable experiment, select **Test drive → Rock ahead**, then **Run until → Brake**. Choose Perception or Actuators under **Frame checks**. Expand **View source code and frame data** for the program and signals. Use **Next frame** to verify that measured speed becomes the next encoder input. **Frame CSV** exports the most recent ten simulated seconds for the selected truck.

Read the [control walkthrough](docs/CONTROL-SYSTEM.md) for automatic routing, bay detours, the 20 Hz scan cycle and the seven model checks. The isolated test drive pauses the original fleet and preserves its assignments. Normal Control system and Dashboard views share the same running trucks.

## Choose a destination

1. Select **HT-01**, **HT-02** or **HT-03**. Choose **North bay**, **East bay**, **South bay** or **West bay** under **Destination**, or click its name on the mine map.
2. Press **Send**. The selected truck keeps the assignment until you release it. Control system shows the goal and route distance on the map, with simulated GPS under **Sensor inputs**. You can switch trucks without losing any commands.
3. Watch for **Holding**. The truck stays at zero speed with the brake applied. **Release** returns only that truck to automatic hauling. Release also works while the request is queued or the truck is travelling. The truck waits for a gap before rejoining the road.

Use the four parking bays to keep the haul road clear. Each bay is reserved from the moment you send the truck until it clears the exit. A busy bay shows the assigned truck’s ID. South bay needs an open main lane.

**Loading bay**, **Crusher** and **Start bay** are shared stops on the route. A truck sent there finishes any applicable service once and holds for release. Other trucks may need to wait behind it. **Pause** freezes the entire simulation. Restarting or reloading the page resets all commands.

GPS is derived from the simulated map using an illustrative geographic origin. The application never reads your personal location. See the presentation guide for the coordinate conversion, parking behavior and telemetry.

## Change the mine

1. Select **Place rocks** on Dashboard or Control system. Use the numbered map or list to select any combination of eight haul-road sites and four bay sites. Select an active site again to remove it. **Clear all** removes every rock. Click **Done** to resume the previous clock state. A paused controller applies edits on the next frame.
2. Try **Control system → Test drive → Bay detour → Run until → Bay entry**. The direct road and inner tunnel are blocked. Watch the truck pass through South bay. Each detour reserves the bay through its exit. **Four bay detours** also blocks the East, North and West roads for a complete haul cycle.
3. Choose **No open route** and run until **No route**. Clear the rock on South bay or the inner tunnel and step forward. A truck with a clear route can resume. A vehicle cannot jump between roads after passing the turn.
4. Select any part under **Hardware signals**. The three columns show that component’s input, operation and output at the selected frame. Compare **Brake**, **Drive motor**, **Steering motor**, **Wheel encoder** and **Chassis**. Review earlier samples with the timeline.
5. Dashboard shows the mine, fleet, dispatch, trends and events. **Inspect** lets you explore a truck. Select **Telemetry** to chart a channel. **Export CSV** saves up to five simulated minutes for all three trucks. Maintenance shows short trends.

Rock positions are predefined. The simulator rejects placements too close to a truck or on an occupied or reserved bay. A rock on the Start approach, loader approach or upper bend can stop traffic until cleared. The truck never invents a tunnel through an unmapped area.

See [the presentation guide](docs/DEMO.md) and [the CSV dictionary](docs/telemetry-dictionary.csv). The frame example uses a wall-free test with a rock on the South haul road.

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
