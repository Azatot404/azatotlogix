"use client";

import { useEffect, useRef } from "react";
import { TextField, type TextFieldProps } from "@mui/material";

type MskDateTimeFieldProps = Omit<
  TextFieldProps,
  "type" | "value" | "defaultValue" | "onChange"
> & {
  value: string;
  onChangeValue: (nextValue: string) => void;
};

/**
 * Controlled wrapper around `<input type="datetime-local">` that preserves
 * in-progress partial browser edits (when `e.target.value` temporarily becomes "")
 * while still syncing external `value` updates to the DOM input.
 */
export function MskDateTimeField({
  value,
  onChangeValue,
  slotProps,
  ...rest
}: MskDateTimeFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastEmittedRef = useRef<string>(value);

  useEffect(() => {
    if (value !== lastEmittedRef.current) {
      lastEmittedRef.current = value;
      if (inputRef.current && inputRef.current.value !== value) {
        inputRef.current.value = value;
      }
    }
  }, [value]);

  return (
    <TextField
      {...rest}
      type="datetime-local"
      defaultValue={value}
      inputRef={inputRef}
      slotProps={{
        ...slotProps,
        inputLabel: {
          shrink: true,
          ...(typeof slotProps?.inputLabel === "object"
            ? slotProps.inputLabel
            : {}),
        },
      }}
      onChange={(e) => {
        const next = e.target.value;
        lastEmittedRef.current = next;
        onChangeValue(next);
      }}
    />
  );
}
