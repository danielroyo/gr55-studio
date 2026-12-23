import React, { useRef, useState } from 'react';

interface RotaryKnobProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  defaultValue?: number;
  color?: string;
  size?: number;
  displayValue?: string;
  onChange: (value: number) => void;
}

export const RotaryKnob: React.FC<RotaryKnobProps> = ({
  label,
  value,
  min = 0,
  max = 100,
  defaultValue = 50,
  color = '#f59e0b',
  size = 58,
  displayValue,
  onChange,
}) => {
  const dragRef = useRef<{ startY: number; startVal: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  const clamped = Math.max(min, Math.min(max, value));
  const norm = max === min ? 0 : (clamped - min) / (max - min);

  const strokeWidth = size >= 52 ? 4 : 3;
  const radius = (size - strokeWidth * 2) / 2;
  const cx = size / 2;
  const cy = size / 2;

  // Arc from -135 deg to +135 deg (270 deg sweep)
  const startAngle = -135;
  const sweepAngle = 270;
  const endAngle = startAngle + norm * sweepAngle;

  const polar = (angleDeg: number) => {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
      x: cx + radius * Math.cos(rad),
      y: cy + radius * Math.sin(rad),
    };
  };

  const describeArc = (from: number, to: number) => {
    const s = polar(from);
    const e = polar(to);
    const large = Math.abs(to - from) > 180 ? 1 : 0;
    return `M ${s.x} ${s.y} A ${radius} ${radius} 0 ${large} 1 ${e.x} ${e.y}`;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startY: e.clientY, startVal: clamped };
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dy = dragRef.current.startY - e.clientY;
    const range = max - min;
    const sensitivity = e.shiftKey ? 400 : 140;
    const next = Math.round(dragRef.current.startVal + (dy / sensitivity) * range);
    onChange(Math.max(min, Math.min(max, next)));
  };

  const handlePointerUp = () => {
    dragRef.current = null;
    setDragging(false);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const step = e.shiftKey ? 1 : Math.max(1, Math.round((max - min) / 50));
    const delta = e.deltaY < 0 ? step : -step;
    onChange(Math.max(min, Math.min(max, clamped + delta)));
  };

  return (
    <div className="flex flex-col items-center select-none group">
      {label && (
        <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400 group-hover:text-slate-200 mb-1">
          {label}
        </span>
      )}
      <div
        role="slider"
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={clamped}
        tabIndex={0}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={() => onChange(defaultValue)}
        onWheel={handleWheel}
        className={`relative flex items-center justify-center cursor-ns-resize rounded-full transition-transform ${
          dragging ? 'scale-105' : ''
        }`}
        style={{ width: size, height: size }}
      >
        <svg width={size} height={size} className="overflow-visible">
          {/* Background track */}
          <path
            d={describeArc(startAngle, startAngle + sweepAngle)}
            fill="none"
            stroke="#242c3b"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
          {/* Inner dial body */}
          <circle
            cx={cx}
            cy={cy}
            r={radius - strokeWidth - 2}
            fill="#151923"
            stroke="#283142"
            strokeWidth={1}
          />
          {/* Active arc */}
          {norm > 0.005 && (
            <path
              d={describeArc(startAngle, endAngle)}
              fill="none"
              stroke={color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              style={{
                filter: `drop-shadow(0 0 4px ${color}88)`,
              }}
            />
          )}
        </svg>
        <span
          className={`absolute font-mono-num font-semibold text-slate-100 ${
            size >= 52 ? 'text-xs' : 'text-[10px]'
          }`}
        >
          {displayValue ?? clamped}
        </span>
      </div>
    </div>
  );
};
