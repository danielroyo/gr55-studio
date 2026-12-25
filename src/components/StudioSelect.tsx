import React, { useEffect, useRef } from 'react';

interface StudioSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  onValueChange?: (value: string) => void;
}

/**
 * Styled dark-studio <select> with built-in non-passive mouse wheel stepping.
 */
export const StudioSelect: React.FC<StudioSelectProps> = ({
  onChange,
  onValueChange,
  className = '',
  children,
  ...props
}) => {
  const selectRef = useRef<HTMLSelectElement | null>(null);
  const handlersRef = useRef({ onChange, onValueChange });
  handlersRef.current = { onChange, onValueChange };

  useEffect(() => {
    const el = selectRef.current;
    if (!el) return;
    const handleNativeWheel = (e: WheelEvent) => {
      if (el.options.length === 0 || el.disabled) return;
      e.preventDefault();
      e.stopPropagation();
      const delta = e.deltaY > 0 ? 1 : -1;
      const nextIdx = Math.max(0, Math.min(el.options.length - 1, el.selectedIndex + delta));
      if (nextIdx === el.selectedIndex) return;
      const nextVal = el.options[nextIdx].value;
      const setter = Object.getOwnPropertyDescriptor(
        HTMLSelectElement.prototype,
        'value'
      )?.set;
      if (setter) {
        setter.call(el, nextVal);
      } else {
        el.value = nextVal;
      }
      if (handlersRef.current.onChange) {
        el.dispatchEvent(new Event('change', { bubbles: true }));
      } else if (handlersRef.current.onValueChange) {
        handlersRef.current.onValueChange(nextVal);
      }
    };
    el.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleNativeWheel);
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    onChange?.(e);
    onValueChange?.(e.target.value);
  };

  return (
    <select
      ref={selectRef}
      {...props}
      onChange={handleChange}
      className={`cursor-pointer ${className}`}
    >
      {children}
    </select>
  );
};
