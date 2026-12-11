import { flightAt } from './mission.js';
import { norm, sub } from './orbit.js';
import { iso, position } from './planets.js';

export function flightCSV(mission, error) {
  const rows = ['destination,date_utc,day,error_m_s,x_km,y_km,z_km,vx_km_s,vy_km_s,vz_km_s,target_x_km,target_y_km,target_z_km,test_x_km,test_y_km,test_z_km,offset_km'];
  for (let day=0; day<=mission.days; day++) {
    const t = day / mission.days;
    const { r, v } = flightAt(mission,t);
    const test = flightAt(mission,t,error).r;
    const target = position(mission.name, mission.start + day);
    rows.push([mission.name,iso(mission.start+day),day,error,...r,...v,...target,...test,norm(sub(test,r))].join(','));
  }
  return rows.join('\r\n') + '\r\n';
}
