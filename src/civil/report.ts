import { sampleFlight, FLIGHT_SECONDS, SITE_MSL_M, APOGEE_M, APOGEE_S } from './profile';
import { localGravity, scaleForce } from './study';
export const formatTime = (t: number) =>
  String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0');
export const plot = Array.from(
  { length: FLIGHT_SECONDS + 1 },
  (_, t) => t + ',' + (46 - (43 * sampleFlight(t).altitudeM) / APOGEE_M).toFixed(3),
).join(' ');
export function studyCsv(kg: number) {
  const rows = [
    'NS13_reconstructed_s,altitude_AGL_m,vertical_speed_mps,vertical_acceleration_mps2,gravity_mps2,sample_kg,estimated_scale_N,phase',
  ];
  const times = Array.from({ length: FLIGHT_SECONDS + 1 }, (_, t) => t);
  times.push(APOGEE_S);
  for (const t of times.sort((a, b) => a - b)) {
    const { altitudeM: h, speedMps: v, accelerationMps2: a, phase } = sampleFlight(t);
    const z = h + SITE_MSL_M;
    rows.push(
      [
        t.toFixed(4),
        h.toFixed(2),
        v.toFixed(3),
        a.toFixed(4),
        localGravity(z).toFixed(4),
        kg,
        scaleForce(kg, z, a).toFixed(3),
        phase,
      ].join(','),
    );
  }
  return rows.join('\r\n');
}
export function downloadCsv(kg: number) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([studyCsv(kg)], { type: 'text/csv;charset=UTF-8' }));
  link.download = 'NS-13-reconstruction-' + kg + 'kg.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
