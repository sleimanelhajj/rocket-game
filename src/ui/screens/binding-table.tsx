/** Flight guide for the current pointer type. */
import type { Settings } from '@/config/settings-defaults';
export function BindingTable({ settings }: { settings: Settings }) {
  const touch = window.matchMedia?.('(pointer: coarse)').matches;
  const keys = settings.steering === 'wasd';
  const rows = [
    ['Launch', 'Set the angle and select Launch'],
    [
      'Steer',
      touch
        ? settings.gyroEnabled
          ? 'Tilt or drag anywhere'
          : 'Drag anywhere to steer'
        : keys
          ? 'W/S pitch · A/D turn'
          : 'Move the mouse away from centre',
    ],
    ['Stop steering', touch ? 'Lift your finger' : keys ? 'Release the keys' : 'Return to the centre ring'],
    ['Engine', 'Automatic full power'],
  ];
  return (
    <table class="bindings" aria-label="Controls">
      <tbody>
        {rows.map(([action, control]) => (
          <tr key={action}>
            <th scope="row">{action}</th>
            <td>{control}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
