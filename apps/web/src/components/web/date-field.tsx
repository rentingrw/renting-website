'use client';

import type { InputHTMLAttributes, MouseEvent } from 'react';

type DateFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  type?: 'date' | 'time' | 'datetime-local';
};

/** Native date/time input that opens its picker from a click anywhere on the field. */
export function DateField({ type = 'date', className, onClick, ...props }: DateFieldProps) {
  function handleClick(event: MouseEvent<HTMLInputElement>) {
    onClick?.(event);
    if (event.defaultPrevented) return;
    const input = event.currentTarget;
    if (typeof input.showPicker !== 'function') return;
    try {
      input.showPicker();
    } catch {
      // The browser already opened the picker from this click.
    }
  }

  return <input {...props} type={type} className={className ? `date-field ${className}` : 'date-field'} onClick={handleClick} />;
}
