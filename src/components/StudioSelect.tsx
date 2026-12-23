import React from 'react';

interface StudioSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  onValueChange?: (value: string) => void;
}

/**
 * Styled dark-studio <select> with built-in mouse wheel stepping.
 */
export const StudioSelect: React.FC<StudioSelectProps> = ({
  onWheel,
  onChange,
  onValueChange,
  className = '',
  children,
  ...props
}) => {
  const handleWheel = (e: React.WheelEvent<HTMLSelectElement>) => {
    const el = e.currentTarget;
    if (el.options.length > 0 && !el.disabled) {
      e.preventDefault();
      e.stopPropagation();
      const delta = e.deltaY > 0 ? 1 : -1;
      const nextIdx = Math.max(0, Math.min(el.options.length - 1, el.selectedIndex + delta));
      if (nextIdx !== el.selectedIndex) {
        const nextVal = el.options[nextIdx].value;
        el.selectedIndex = nextIdx;
        if (onValueChange) {
          onValueChange(nextVal);
        } else if (onChange) {
          const synthetic = {
            target: el,
            currentTarget: el,
          } as React.ChangeEvent<HTMLSelectElement>;
          onChange(synthetic);
        }
      }
    }
    onWheel?.(e);
  };

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    onChange?.(e);
    onValueChange?.(e.target.value);
  };

  return (
    <select
      {...props}
      onWheel={handleWheel}
      onChange={handleChange}
      className={`cursor-pointer ${className}`}
    >
      {children}
    </select>
  );
};
