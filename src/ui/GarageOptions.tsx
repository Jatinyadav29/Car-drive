import { PROFILES, type CarId } from '../config';
import { playerCapabilities } from '../engine/capabilities';
import { useGameStore } from '../state/store';

const palette = [
  ['Vermilion', '#e83729'], ['Amber', '#ffad26'], ['Jade', '#12b694'],
  ['Cobalt', '#2763ef'], ['Violet', '#9253d9'], ['Pearl', '#e7ebed'], ['Graphite', '#353943'],
] as const;

export function GarageStats({ id }: { id: CarId }) {
  const profile = PROFILES[id];
  const stats = [
    ['Top speed', Math.round(profile.player.throttleSpeed * 3.6), 400, 'km/h'],
    ['Nitro cap', Math.round(playerCapabilities(profile).topSpeed * 3.6), 400, 'km/h'],
    ['Peak torque', Math.max(...profile.engine.torqueCurve.map(point => point[1])), 800, 'Nm'],
  ] as const;
  return <dl className="garage-stats" aria-label="Driving stats">
    {stats.map(([name, value, max, unit]) => (
      <div key={name}>
        <dt>{name}</dt>
        <dd>{value} <span>{unit}</span></dd>
        <dd aria-hidden="true"><i style={{ width: value / max * 100 + '%' }} /></dd>
      </div>
    ))}
  </dl>;
}

export function PaintPicker() {
  const color = useGameStore(s => s.paints[s.selectedCar]);
  const setPaint = useGameStore(s => s.setPaint);
  return <div className="garage-paints" role="group" aria-label="Body colour">
    <button className="factory" aria-pressed={!color} onClick={() => setPaint(null)}>Original</button>
    {palette.map(([name, hex]) => (
      <button key={hex} aria-label={name} title={name} aria-pressed={hex === color}
        style={{ backgroundColor: hex }} onClick={() => setPaint(hex)} />
    ))}
    <label title="Custom colour" className="custom-paint" data-selected={!!color && !palette.some(([, hex]) => hex === color)}
      style={{ backgroundColor: color }}>
      <input type="color" aria-label="Custom colour" value={color ?? '#ffb45c'} onChange={e => setPaint(e.target.value)} />
    </label>
  </div>;
}
