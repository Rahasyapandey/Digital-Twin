# Optional video export

The finished MP4 is in `demo/`. The interactive simulator and tests work without this extra rendering step.

For a new recording, use Linux with G++, Mesa EGL and GLESv2, FFmpeg with libx264, Node.js 20+ and at least 3 GB of temporary space. Run from the project root.

```bash
npm ci
mkdir -p build/movie/raw build/movie/stills
cd build/movie
g++ -O2 -std=c++17 ../../tools/movie/offline.cpp -o film -l:libEGL.so.1 -l:libGLESv2.so.2
export EGL_PLATFORM=surfaceless
export LIBGL_ALWAYS_SOFTWARE=1
node ../../tools/movie/shots.mjs setup
node ../../tools/movie/shots.mjs movie | ./film 1200 760
node ../../tools/movie/shots.mjs movie compose
ffmpeg -framerate 20 -i stills/%05d.jpg -c:v libx264 -threads 5 -pix_fmt yuv420p -crf 17 -preset fast -movflags +faststart ../MineShift-3D-Demo.mp4
```

The script uses the same module imports as the browser version. The renderer produces 601 frames at 20 fps. The new MP4 stays in `build/`.
