import { inputClass, labelClass } from '../../lib/ui';
import { DESTINATIONS, type Destination } from './destinations';

export function DestinationPicker({ onPick }: { onPick: (destination: Destination) => void }) {
  return (
    <label className={labelClass}>
      Quick pick a destination
      <select
        defaultValue=""
        onChange={(e) => {
          const picked = DESTINATIONS.find((d) => d.name === e.target.value);
          if (picked) onPick(picked);
        }}
        className={inputClass}
      >
        <option value="">Choose…</option>
        {DESTINATIONS.map((d) => (
          <option key={d.name} value={d.name}>
            {d.name}
          </option>
        ))}
      </select>
    </label>
  );
}