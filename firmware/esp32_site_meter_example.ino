/*
 * MegaVolt ESP32 site-meter telemetry example
 *
 * Libraries: WiFi (ESP32 Arduino core), PubSubClient, ArduinoJson.
 * This is a receive-only telemetry publisher. It has no charger command path.
 * Replace readCalibratedPowerKw() with a calibrated, isolated meter interface
 * before enabling publication. The default stub returns NAN and publishes nothing.
 */

#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <math.h>
#include <string.h>

const char* WIFI_SSID = "REPLACE_WITH_WIFI_SSID";
const char* WIFI_PASSWORD = "REPLACE_WITH_WIFI_PASSWORD";
const char* MQTT_HOST = "REPLACE_WITH_MQTT_BROKER_HOST";
const uint16_t MQTT_PORT = 1883;
const char* MQTT_USERNAME = "";
const char* MQTT_PASSWORD = "";
const char* DEVICE_ID = "site-meter-01";
const char* TELEMETRY_TOPIC = "megavolt/telemetry/site-meter-01";

WiFiClient networkClient;
PubSubClient mqttClient(networkClient);
unsigned long lastPublishMs = 0;
unsigned long sequenceNumber = 0;
char BOOT_ID[32];

float readCalibratedPowerKw() {
  // TODO: integrate a documented, isolated and calibrated meter interface.
  // Do not substitute an uncalibrated analog pin value and call it kW.
  return NAN;
}

void connectWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
  }
}

void connectMqtt() {
  while (!mqttClient.connected()) {
    const bool connected = (strlen(MQTT_USERNAME) > 0)
      ? mqttClient.connect(DEVICE_ID, MQTT_USERNAME, MQTT_PASSWORD)
      : mqttClient.connect(DEVICE_ID);
    if (!connected) delay(2000);
  }
}

void setup() {
  Serial.begin(115200);
  connectWiFi();
  mqttClient.setServer(MQTT_HOST, MQTT_PORT);
  mqttClient.setBufferSize(256);
  // Keep the sequence counter scoped to a unique device boot session.
  const uint64_t chipId = ESP.getEfuseMac();
  const uint32_t bootNonce = esp_random();
  snprintf(BOOT_ID, sizeof(BOOT_ID), "%08lx-%08lx-%08lx",
           (unsigned long)(chipId >> 32), (unsigned long)chipId,
           (unsigned long)bootNonce);
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) connectWiFi();
  if (!mqttClient.connected()) connectMqtt();
  mqttClient.loop();

  const unsigned long now = millis();
  if (now - lastPublishMs < 5000) return;
  lastPublishMs = now;

  const float powerKw = readCalibratedPowerKw();
  if (!isfinite(powerKw) || powerKw < 0.0f) {
    Serial.println("No calibrated meter reading; telemetry publish skipped.");
    return;
  }

  StaticJsonDocument<192> document;
  document["device_id"] = DEVICE_ID;
  document["device_type"] = "site_meter";
  document["boot_id"] = BOOT_ID;
  document["power_kw"] = powerKw;
  document["sequence"] = sequenceNumber++;

  char payload[192];
  const size_t length = serializeJson(document, payload, sizeof(payload));
  if (length > 0 && mqttClient.publish(TELEMETRY_TOPIC, payload, false)) {
    Serial.println("Telemetry message published.");
  } else {
    Serial.println("Telemetry publish failed.");
  }
}
