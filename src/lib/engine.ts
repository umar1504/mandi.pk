export type Weather = 'sunny' | 'humid' | 'rain';

export type T = {
  temp: number;
  hum: number;
  soil: number;
  blight: boolean;
  battery: number;
  offline: boolean;
  weather?: Weather;
  cameraZone?: string | null;
};

export const SCEN: Record<string, T> = {
  normal: {
    temp: 26,
    hum: 62,
    soil: 58,
    blight: false,
    battery: 92,
    offline: false,
    weather: 'sunny',
    cameraZone: null,
  },
  humid: {
    temp: 29,
    hum: 89,
    soil: 60,
    blight: false,
    battery: 90,
    offline: false,
    weather: 'humid',
    cameraZone: null,
  },
  blight: {
    temp: 28,
    hum: 88,
    soil: 55,
    blight: true,
    battery: 88,
    offline: false,
    weather: 'humid',
    cameraZone: 'CAM-Z4B',
  },
  outage: {
    temp: 27,
    hum: 70,
    soil: 57,
    blight: false,
    battery: 85,
    offline: true,
    weather: 'sunny',
    cameraZone: null,
  },
};

export const SCEN_LABEL: Record<string, string> = {
  normal: 'Normal Optimal',
  humid: 'High Humidity Spike (89%)',
  blight: 'Trigger Early Blight (Row 4)',
  outage: 'Simulate Internet Outage',
};

export const WEATHER_LABEL: Record<Weather, string> = {
  sunny: 'Sunny / Clear',
  humid: 'Humid / Overcast',
  rain: 'Rain / Storm',
};

export function evaluate(t: T) {
  const weather: Weather = t.weather ?? (t.hum > 85 ? 'humid' : 'sunny');
  const fan = t.hum > 85 || weather === 'humid' || weather === 'rain';
  const spray = t.blight;
  const risk = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        (t.hum - 60) * 2 +
          (t.temp >= 24 && t.temp <= 32 ? 20 : 0) +
          (t.blight ? 40 : 0) +
          (weather === 'rain' ? 12 : weather === 'humid' ? 8 : 0)
      )
    )
  );
  const severity = t.blight
    ? risk > 80
      ? 'Moderate'
      : 'Early'
    : risk > 50
      ? 'Elevated risk'
      : 'None';

  const zoneNote = t.cameraZone
    ? ` Camera ${t.cameraZone} flagged zone.`
    : t.blight
      ? ' Vision tensor: lesion pattern detected in Row 4 / Zone B (conf 0.94).'
      : ' Vision tensor: no anomaly.';

  const logs = [
    {
      a: 1,
      n: 'Climate & Vision Perception',
      m: `Parsed DHT22 ${t.temp.toFixed(1)}°C / ${t.hum.toFixed(0)}% RH, soil ${t.soil.toFixed(0)}%.${zoneNote} Processed on-device (simulated). Weather: ${WEATHER_LABEL[weather]}.`,
    },
    {
      a: 2,
      n: 'Agronomic Diagnosis',
      m: `Sporulation risk ${risk}/100. Early Blight (Alternaria solani): ${
        t.blight ? 'CONFIRMED – ' + severity : 'not detected'
      }.${t.hum > 85 || weather !== 'sunny' ? ' High humidity / moisture favours spore spread.' : ''}`,
    },
    {
      a: 3,
      n: 'Precision Actuation',
      m: `Exhaust fan ${fan ? 'recommended (RH>85% or weather)' : 'not recommended'}; no actuator command sent. Targeted spot-spray ${
        spray ? 'recommended for the flagged zone (~22% of blanket volume), awaiting approval' : 'not recommended'
      }.`,
    },
    {
      a: 4,
      n: 'DePIN Privacy Mesh',
      m: t.blight
        ? t.offline
          ? 'Offline: alert hash PK-LHR-04 queued in local buffer; will sync on reconnect.'
          : 'Broadcast zero-knowledge alert Zone Hash #PK-LHR-04 to neighbours. No farm ID or yield data shared.'
        : 'Mesh idle. No outbreak to report.',
    },
  ];

  const game = {
    blanket: 100,
    edge: 22,
    saving: 78,
    matrix: [
      ['Mesh: Share', '3 , 3 (shared early warning)', '1 , 4 (neighbour free-rides)'],
      ['Mesh: Hide', '4 , 1 (you free-ride)', "2 , 2 (isolated: Prisoner's Dilemma)"],
    ],
  };

  return { fan, spray, risk, severity, logs, game, weather };
}