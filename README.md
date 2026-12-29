# Digital Twin · Autonomous open-pit haulage

Open **index.html** in a desktop browser. The 3D simulator, fonts, controls and vehicle models run offline. The root page and **dist/index.html** are identical.

The default renderer uses WebGL 2 when available. If the 3D view stalls on a presentation computer, add `?render=software` after the page address and press Enter to open the software renderer. Reloading starts a fresh shift. This mode uses the same 3D models and control logic with simpler lighting. It omits the 3D scan lines. The sensor readings and the Control system view are still available.

## Run the seven-truck shift

HT-01 through HT-07 start empty on seven marked workshop pads. Automatic dispatch is on at startup. Leave **Destination** unassigned for a normal shift.

1. **Workshop.** HT-01 is due at two seconds. Trucks leave in queue order once the minimum departure gap and traffic checks are satisfied.
2. **Excavation.** Follow the irregular spiral down to the excavator. The truck stops and checks alignment. Two bucket cycles fill its bed.
3. **Unloading.** The truck takes the separate uphill road to the crusher. Delivered tonnes increase after tipping. The bed lowers before departure.
4. **Return.** The empty truck takes the return road to the workshop. Only a return after unloading earns a completed trip. After a six-second workshop check the truck can be dispatched again.

Select **Shift schedule** to see departure times, phases, speeds, payloads, cycle counts and the smallest observed centre spacing. Set the departure gap to **9**, **15** or **25** simulated seconds. **Hold dispatch** closes the workshop gate. Trucks already travelling keep going. **Resume dispatch** reopens the gate. The top pause button freezes the whole simulation.

Click the speed button to cycle through 1×, 2×, 4×, 8× and 16×. Rendering speed depends on the computer. The controller always integrates 1/60 second per step. On **Control system** use **Run until → Loading**, **Unloading** or **Workshop return**. Switch back to **Dashboard → Follow** to see the same truck at that moment.

## How traffic is coordinated

- The dispatcher checks the queue, earliest departure and available distance before releasing a truck. Waiting times increase when a road or station is busy.
- The controller uses shared route positions to slow approaching trucks. The excavator, crusher and workshop return have separate reservations. A vehicle keeps priority until it clears the platform. A truck parked off the road checks traffic before merging.
- **Closest pair** is the current centre-to-centre distance. **Overlaps** counts transitions into overlapping planar vehicle envelopes, checked across all 21 pairs at each step. The schedule also shows the minimum separation seen so far.
- Use **Place rocks** to edit 14 road sites and four side bays. A clear bypass or free bay can carry through traffic. With no permitted way around a blockage, trucks wait until a route reopens.

## Operator commands

Select a truck and choose **North bay**, **South bay**, **East bay** or **West bay**. Press **Send**. That bay stays reserved for the selected truck through arrival and exit. **Release** restores automatic operation. The next-free-bay button is useful for taking a truck out of traffic while other trucks keep working.

A manual destination overrides the automatic mission. Sending a truck to **Excavation**, **Unloading** or **Workshop** can hold a shared platform and delay the queue. A truck ordered to stay at its current workshop slot holds that slot until **Release**. Choose a side bay for longer holds. Reloading clears assignments.

## Trace a turn from the sensors to the wheels

1. Open **Control system → Decision flow** and select **Test drive → Steering on bend**. The model starts on a mapped curve. It calculates a command each step.
2. Select **Sensor input** to pause on one frame. Use **Next step** to see the target point, decision, servo response and resulting heading for that same frame.
3. **Check next input** advances by one control cycle and compares the current inputs with the preceding outputs. **Run until → Right** finds a right turn by running the controller.
4. Select **Inspect 3D** to see that truck and frame. **Decision flow** returns to the diagrams. **View code** opens the matching implementation and captured data.
5. Choose **Speed & brake** to see how a speed cap, traffic, an obstacle or a station changes the request. Choose **Hoist** during a dump cycle for the lift sequence.

## Inspect a virtual truck

Choose **Control system → HT-02 → 3D hardware → Cutaway**. Drag to rotate the truck, or use the side and rear camera buttons. Click a label, a visible part, or an entry in the component list. The panel explains that part in four steps. Select a wheel in **Wheel feedback** to read its encoder.

For a quick review, select **Test drive → Dump cycle**. Advance one step or play at **0.1×**. Follow the pump, valve, cylinders and bed. **Run until → Bed raised** stops during the hold. Select **View code and frame data** to inspect the calculation and the captured numbers. Use **Return to fleet** to restore the original shift.

## Inspect a decision

Open **Control system** to see the route, sensor inputs, steering, pedals, hardware signals and feedback. **Next frame** advances one controller step. The **Test drive** list pauses the fleet and opens one isolated truck. **Return to fleet** restores the original shift. **Frame CSV** saves up to 600 steps from one truck. **Export CSV** saves up to five minutes of fleet history at 5 Hz.

See the [presentation guide](docs/DEMO.md), [control walkthrough](docs/CONTROL-SYSTEM.md) and [CSV dictionary](docs/telemetry-dictionary.csv). To refresh the example captures use `node tools/examples.mjs`.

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
