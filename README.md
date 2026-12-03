# mandi.pk – Edge-AI 3D Farm Digital Twin
## Run locally
1. Install Node 18+ . In this folder: `npm install` then `npm run dev` → http://localhost:3000
2. Use "Demo scenarios" buttons (works without Wokwi). Click blue pins in 3D to inspect sensors.
## Deploy
Push to GitHub → import on vercel.com → Deploy (no env vars needed).
## Wokwi
1. wokwi.com → New ESP32 project. Paste `wokwi/diagram.json`, `wokwi/sketch.ino`, `wokwi/libraries.txt`.
2. In sketch.ino set `URL` to your Vercel URL + `/api/telemetry`.
3. Run. Click the red button to toggle Early Blight; turn DHT22 humidity above 85% for the fan.
4. In the web app click "Live Wokwi".
Note: data is stored in server memory (fine for demos; may reset between serverless instances).
