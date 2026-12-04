# mandi.pk – Edge-AI 3D Farm Digital Twin
## Run locally
1. Install Node 18+ . In this folder: `npm install` then `npm run dev` → http://localhost:3000
2. Use the demo scenarios (works without Wokwi). Orbit the Punjab high-tunnel scene and use the camera presets to inspect zones and edge hardware.
3. Use the zone fan controls or request a targeted spray. Spraying requires confirmation; these are visual previews only and never send actuator/API commands.

## 3D twin
The scene is split into `src/components/twin/` modules for the tunnel frame and film, agricultural surroundings, instanced crops, zone edge hardware, and spray particles. Telemetry drives crop health and sensor status; the separately-held actuation state drives the fan and spray previews. Sky and reflection environment maps are generated locally.

## Deploy
Push to GitHub → import on vercel.com → Deploy (no env vars needed).
## Wokwi
1. wokwi.com → New ESP32 project. Paste `wokwi/diagram.json`, `wokwi/sketch.ino`, `wokwi/libraries.txt`.
2. In sketch.ino set `URL` to your Vercel URL + `/api/telemetry`.
3. Run. Click the red button to toggle Early Blight; DHT22 humidity updates the simulated ventilation recommendation.
4. In the web app click "Live Wokwi".
Note: data is stored in server memory (fine for demos; may reset between serverless instances).
