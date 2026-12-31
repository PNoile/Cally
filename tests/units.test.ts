import { describe, expect, it } from "vitest";
import { evaluatePage } from "../src/engine";
import { show } from "./helpers";

const table = (rows: [string, string][]) => it.each(rows)("%s → %s", (input, output) => expect(show(input)).toBe(output));

describe("R6 examples", () => table([
  ["5 km + 300 m", "5.3 km"], ["72 km/h to m/s", "20 m/s"], ["12 V / 4.7 kohm", "≈ 2.553191489 mA"],
  ["5 m + 3 s", "! Can't add length and time"], ["5 m + 3", "! Can't add length and a plain number"],
]));

describe("every group converts", () => table([
  ["1 mi to km", "1.609344 km"], ["12 in to cm", "30.48 cm"], ["1 ft to in", "12 in"], ["2 ha to m²", "20 000 m²"], ["1 km² to ha", "100 ha"],
  ["5 m2 to cm^2", "50 000 cm²"], ["1 m³ to L", "1 000 L"], ["250 ml to l", "0.25 L"], ["1 lb to g", "453.59237 g"], ["2,5 t to kg", "2 500 kg"],
  ["90 min to h", "1.5 h"], ["1 week to days", "7 d"], ["100 mph to km/h", "160.9344 km/h"], ["36 kmh to m/s", "10 m/s"],
  ["20 °C to °F", "68 °F"], ["20 degC to K", "293.15 K"], ["-40 °F to °C", "−40 °C"], ["1 kN to N", "1 000 N"], ["1 kWh to MJ", "3.6 MJ"],
  ["1 kcal to kJ", "4.184 kJ"], ["100 PS to kW", "73.549875 kW"], ["1 bar to Pa", "100 000 Pa"], ["1 bar to hPa", "1 000 hPa"], ["1 atm to mbar", "1 013.25 mbar"],
  ["500 mA to A", "0.5 A"], ["1 kV to V", "1 000 V"], ["4700 Ω to kΩ", "4.7 kΩ"], ["1 mF to uF", "1 000 µF"], ["3.6 C to mAh", "1 mAh"],
  ["50 Hz to kHz", "0.05 kHz"], ["180° to rad", "≈ 3.141592654 rad"], ["3000 rpm to Hz", "50 Hz"], ["5 kilometres to metres", "5 000 m"],
]));

describe("prefixes", () => table([
  ["1 pF to nF", "0.001 nF"], ["1 nm to um", "0.001 µm"], ["1 cm to mm", "10 mm"], ["1 dm to m", "0.1 m"], ["1 MW to kW", "1 000 kW"],
  ["1 GHz to MHz", "1 000 MHz"], ["1 TJ to GJ", "1 000 GJ"], ["1 mW to W", "0.001 W"], ["5 m to mm", "5 000 mm"], ["5 m", "5 m"],
]));

describe("units combine", () => table([
  ["5 m * 3 m", "15 m²"], ["5 m * 300 cm", "15 m²"], ["100 km / 2 h", "50 km/h"], ["72 km/h * 2 h", "144 km"], ["100 km / 50 km/h", "2 h"],
  ["5 kg * 9.81 m/s^2", "49.05 N"], ["10 N / 2 m²", "5 Pa"], ["10 N / 2 mm²", "5 MPa"], ["230 V * 2 A", "460 W"], ["2 kW * 3 h", "6 kWh"], ["1/(50 Hz)", "0.02 s"],
  ["5 V / 10 mA", "500 Ω"], ["(12 V)^2 / 6 ohm", "24 W"], ["√(16 m²)", "4 m"], ["√16 m²", "4 m²"], ["√(2*5 m/(9.81 m/s²))", "≈ 1.009637555 s"],
  ["√(2 * 50 J / 1 kg)", "10 m/s"], ["5 km / 500 m", "10"], ["5 m + 10%", "5.5 m"], ["1 h 30 min", "1.5 h"], ["2*(1 h 30 min)", "3 h"],
  ["4.18 kJ/(kg K) * 2 kg * 10 K", "83.6 kJ"], ["10 rad/s * 2 m to m/s", "20 m/s"], ["(20 °C + 30 °C)/2", "25 °C"], ["30 °C - 5 °C", "25 K"],
  ["round(5.678 m; 1)", "5.7 m"], ["max(1 km; 1200 m)", "1 200 m"], ["100 mph * 1 h", "160 934.4 m"],
  ["20 C to F", "! For temperature, write °C or degC"], ["5 m to s", "! Can't turn length into time"], ["√(5 m)", "! Can't take that root of length"],
  ["sin(5 m)", "! sin needs an angle"], ["2^(3 m)", "! A power has to be a plain number"],
]));

describe("names that look like units", () => {
  it("keeps m a metre after a number, and says so", () => {
    expect(show("m = 5 kg\n3 m")).toBe("3 m");
    expect(evaluatePage(["m = 5 kg", "3 m"])[1].reading).toBe("m is metre here, not your m");
    expect(show("m = 5 kg\nm * 2")).toBe("10 kg");
    expect(show("h = 3 m\n72 km/h to m/s")).toBe("20 m/s");
    expect(show("V = 12 V\nR = 4.7 kohm\nI = V / R")).toBe("≈ 2.553191489 mA");
  });
});
