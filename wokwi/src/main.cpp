#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <DHT.h>
// >>> CHANGE THIS to your deployed Vercel URL (keep /api/telemetry)
const char* serverUrl = "https://mandi-pk-psi.vercel.app/api/telemetry";
#define DHTPIN 15
#define SOIL 34
#define BTN 4
#define FAN 2
#define SPRAY 5
DHT dht(DHTPIN, DHT22);
Adafruit_SSD1306 oled(128, 64, &Wire, -1);
bool blight = false, lastBtn = HIGH;
void setup() {
  Serial.begin(115200);
  pinMode(BTN, INPUT_PULLUP); pinMode(FAN, OUTPUT); pinMode(SPRAY, OUTPUT);
  dht.begin();
  oled.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  oled.clearDisplay(); oled.display();
  WiFi.begin("Wokwi-GUEST", "", 6);
  unsigned long s = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - s < 8000) delay(250);
}
void loop() {
  bool b = digitalRead(BTN);
  if (lastBtn == HIGH && b == LOW) blight = !blight;   // press toggles blight detection
  lastBtn = b;
  float t = dht.readTemperature(), h = dht.readHumidity();
  if (isnan(t)) t = 26; if (isnan(h)) h = 60;
  int soil = map(analogRead(SOIL), 0, 4095, 0, 100);
  // ---- local edge rules (work fully offline) ----
  bool fan = h > 85, spray = blight;
  digitalWrite(FAN, fan); digitalWrite(SPRAY, spray);
  bool online = WiFi.status() == WL_CONNECTED;
  oled.clearDisplay(); oled.setTextSize(1); oled.setTextColor(WHITE);
  oled.setCursor(0, 0);  oled.println(online ? "MODE: EDGE-AI + CLOUD" : "MODE: OFFLINE EDGE-AI");
  oled.printf("HUM: %.0f%%  T: %.1fC\n", h, t);
  oled.printf("SOIL: %d%%\n", soil);
  oled.printf("BLIGHT: %s\n", blight ? "ALERT" : "SAFE");
  oled.printf("FAN:%s SPRAY:%s\n", fan ? "ON" : "OFF", spray ? "ON" : "OFF");
  oled.display();
  if (online) {
    WiFiClientSecure c; c.setInsecure();
    HTTPClient http;
    if (http.begin(c, URL)) {
      http.addHeader("Content-Type", "application/json");
      String j = "{\"temp\":" + String(t, 1) + ",\"hum\":" + String(h, 0) + ",\"soil\":" + String(soil) +
                 ",\"blight\":" + (blight ? "true" : "false") + ",\"battery\":88}";
      int code = http.POST(j);
      Serial.printf("POST %d %s\n", code, j.c_str());
      http.end();
    }
  } else WiFi.reconnect();
  delay(2000);
}
