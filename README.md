# Digital Twin · Autonomous open-pit haulage

Open **index.html** in a desktop browser. The 3D simulator, fonts, controls and vehicle models run offline. The root page and **dist/index.html** are identical.

The default renderer uses WebGL 2 when available. If the 3D view stalls on a presentation computer, add `?render=software` after the page address and press Enter to open the software renderer. Reloading starts a fresh shift. This mode uses the same 3D models and control logic with simpler lighting. It omits the 3D scan lines. The sensor readings and the Control system view are still available.

## Follow one decision in 3D

1. Open **Control system** and select **HT-01**. Choose **Trace an example → Rock ahead · braking**.
2. Click **Play trace** for a walkthrough, or **Next module** to present at your own pace. The truck and frame stay fixed. The left card shows the input, the operation and the output. The next module receives that same output.
3. At **Actuators & motors**, drag the brake to rotate it and scroll to zoom. **Run 1 s · ¼×** advances the example by 60 actual simulation steps. **Back to #253** returns to the brake command.
4. Select **Feedback sensors**. The next frame reads the speed that the brake model produced. Use **Calculation** for the numbers and **View code** for the functions and captured data.
5. Try **Right turn**, **Accelerating**, **Reverse into dumping bay** or **Raise the bed**. **Return to fleet** restores the shift you left.

The seven stages follow one recorded control decision. Stages describe the source and transformations of its data. The sensor rate, route updates and service logic have different timing. The [control guide](docs/CONTROL-SYSTEM.md) explains this distinction. The [presentation notes](docs/DEMO.md) include a short script and checks you can show a supervisor.

**Auto view** follows the active stage. Use its dropdown to inspect another 3D part, then **Return to trace**. The **More tools** menu contains truck inspection, dispatch and playback, route and obstacle controls, and frame checks. Open **Operator** for truck messages, tonnes tipped, travel, deliveries and returns. Export **Shift CSV** before restarting.

On the mine, select the **Drill pad**, **Pit ring** or **Bay view** marker to focus the camera. **Mine overview** restores the full view. The WebGL version includes procedural material textures, bloom on lights and colour grading. Software rendering uses simpler shading.

## Run the seven-truck shift

HT-01 through HT-07 start empty on seven marked workshop pads. Automatic dispatch is on at startup. Leave **Destination** unassigned for a normal shift.

1. **Workshop.** HT-01 is due at two seconds. Trucks leave in queue order once the minimum departure gap and traffic checks are satisfied.
2. **Excavation.** Follow the irregular spiral down to the excavator. The truck stops and checks alignment. Two bucket cycles fill its bed.
3. **Unloading.** The loaded truck climbs the pit ring to the dumping bay. It pulls forward, stops, selects neutral and backs to the painted unloading mark. A stopped and aligned vehicle can tip. The bed lowers before departure.
4. **Return.** The empty truck takes the return road to the workshop. Only a return after unloading earns a completed trip. After a six-second workshop check the truck can be dispatched again.

Select **Shift schedule** to see departure times, phases, speeds, payloads, cycle counts and the smallest observed centre spacing. Set the departure gap to **9**, **15** or **25** simulated seconds. **Hold dispatch** closes the workshop gate. Trucks already travelling keep going. **Resume dispatch** reopens the gate. The top pause button freezes the whole simulation.

Click the speed button to cycle through 1×, 2×, 4×, 8× and 16×. Rendering speed depends on the computer. The controller always integrates 1/60 second per step. On **Control system** open **More tools → Dispatch & playback** and use **Run until → Loading**, **Unloading** or **Workshop return**. Switch back to **Dashboard → Follow** to see the same truck at that moment.

## How traffic is coordinated

- The dispatcher checks the queue, earliest departure and available distance before releasing a truck. Waiting times increase when a road or station is busy.
- The controller uses shared route positions to slow approaching trucks. The excavator, dumping bay and workshop return have separate reservations. A vehicle keeps priority until it clears the platform. A truck parked off the road checks traffic before merging.
- **Closest pair** is the current centre-to-centre distance. **Overlaps** counts transitions into overlapping planar vehicle envelopes, checked across all 21 pairs at each step. The schedule also shows the minimum separation seen so far.
- Use **Place rocks** to edit 14 road sites and four side bays. A clear bypass or free bay can carry through traffic. With no permitted way around a blockage, trucks wait until a route reopens.

## Operator commands

Select a truck and choose **North bay**, **South bay**, **East bay** or **West bay**. Press **Send**. That bay stays reserved for the selected truck through arrival and exit. **Release** restores automatic operation. The next-free-bay button is useful for taking a truck out of traffic while other trucks keep working.

A manual destination overrides the automatic mission. Sending a truck to **Excavation**, **Dumping bay** or **Workshop** can hold a shared platform and delay the queue. A truck ordered to stay at its current workshop slot holds that slot until **Release**. Choose a side bay for longer holds. Reloading clears assignments.

## Inspect a truck and export a decision

Use **More tools → Truck inspection** to open the full vehicle, select a component and choose **Simulate this part**. Go to **More tools → Dispatch & playback → Frame CSV** to save up to 600 controller frames for the selected vehicle. **Export CSV** on the main toolbar saves fleet telemetry at 5 Hz. The [telemetry dictionary](docs/telemetry-dictionary.csv) lists its channels.

The [seven handoffs](examples/braking-trace.csv) and [controller frames](examples/junction-frames.csv) show the same HT-01 braking event. [Steering](examples/steering-frames.csv), [reverse and unload](examples/dump-cycle.csv) and [shift totals for that run](examples/dump-shift.csv) are also included. Run `node tools/examples.mjs` to regenerate them.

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

The pit is a schematic site. The rendered ramps descend 24 m. The speed and steering calculations use the horizontal map, so slope, grade forces and traction changes are outside the model. All inputs are simulated. The model uses ideal localization, a simplified steering actuator and a single-track vehicle model for each truck. It does not model tyre slip, fully articulated dynamics, full vehicle collision geometry, physical braking hardware, or field safety. The excavator is scripted. The maintenance estimate is a linear trend of synthetic readings. No real-machine interface or trained driving model is included.
