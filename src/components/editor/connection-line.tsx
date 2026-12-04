import { getBezierPath, type ConnectionLineComponentProps } from '@xyflow/react';

export function ConnectionLine({
  fromX,
  fromY,
  fromPosition,
  toX,
  toY,
  toPosition,
  connectionStatus,
}: ConnectionLineComponentProps) {
  const [edgePath] = getBezierPath({
    sourceX: fromX,
    sourceY: fromY,
    sourcePosition: fromPosition,
    targetX: toX,
    targetY: toY,
    targetPosition: toPosition,
  });

  const dist = Math.hypot(toX - fromX, toY - fromY);
  const progress = Math.max(0, Math.min(1, (dist - 16) / 84));
  const isSnapped = connectionStatus === 'valid';
  const radius = isSnapped ? 5 : 4 + progress * 10;

  return (
    <g>
      <path
        fill="none"
        stroke="var(--primary)"
        strokeWidth={2}
        strokeOpacity={0.85}
        d={edgePath}
      />
      {!isSnapped && progress > 0.15 && (
        <circle
          cx={toX}
          cy={toY}
          r={radius + 5}
          fill="var(--primary)"
          fillOpacity={0.14 * progress}
        />
      )}
      <circle
        cx={toX}
        cy={toY}
        r={radius}
        fill={isSnapped ? 'var(--primary)' : 'var(--card)'}
        stroke="var(--primary)"
        strokeWidth={2}
      />
      {!isSnapped && progress > 0.35 && (
        <g
          stroke="var(--primary)"
          strokeWidth={1.75}
          strokeLinecap="round"
          opacity={Math.min(1, (progress - 0.35) / 0.4)}
        >
          <line x1={toX - 4.5} y1={toY} x2={toX + 4.5} y2={toY} />
          <line x1={toX} y1={toY - 4.5} x2={toX} y2={toY + 4.5} />
        </g>
      )}
    </g>
  );
}
