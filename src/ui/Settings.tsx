import { audio } from '../engine/audio';
import { selectTier, useGameStore, type Settings as SettingsShape } from '../state/store';

interface Option<T> {
  value: T;
  label: string;
}

function Segmented<T extends string | boolean>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="setting" role="radiogroup" aria-label={label}>
      <span className="setting-label">{label}</span>
      <div className="segmented">
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            className={o.value === value ? 'on' : ''}
            onClick={() => {
              audio.click();
              onChange(o.value);
            }}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Settings() {
  const settings = useGameStore((s) => s.settings);
  const phase = useGameStore((s) => s.phase);
  const tier = useGameStore(selectTier);
  const update = useGameStore((s) => s.updateSettings);
  const set = <K extends keyof SettingsShape>(key: K) => (v: SettingsShape[K]) => update({ [key]: v } as Partial<SettingsShape>);

  return (
    <div className="settings">
      <Segmented
        label="Sound"
        value={!settings.muted}
        options={[
          { value: true, label: 'On' },
          { value: false, label: 'Off' },
        ]}
        onChange={(on) => set('muted')(!on)}
      />
      <Segmented
        label={settings.quality === 'auto' ? `Quality · ${tier}` : 'Quality'}
        value={settings.quality}
        options={[
          { value: 'auto', label: 'Auto' },
          { value: 'low', label: 'Low' },
          { value: 'medium', label: 'Med' },
          { value: 'high', label: 'High' },
        ]}
        onChange={set('quality')}
      />
      <Segmented
        label="Camera"
        value={settings.camera}
        options={[
          { value: 'chase', label: 'Chase' },
          { value: 'hood', label: 'Hood' },
        ]}
        onChange={set('camera')}
      />
      <Segmented
        label="Motion"
        value={settings.reducedMotion}
        options={[
          { value: false, label: 'Full' },
          { value: true, label: 'Reduced' },
        ]}
        onChange={set('reducedMotion')}
      />
      {phase === 'menu' && (
        <Segmented
          label="Weather"
          value={settings.weather}
          options={[
            { value: 'dry', label: 'Dry' },
            { value: 'rain', label: 'Rain' },
          ]}
          onChange={set('weather')}
        />
      )}
    </div>
  );
}
