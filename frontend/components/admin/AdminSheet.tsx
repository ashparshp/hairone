import React from "react";
import { Sheet } from "../ui/Sheet";
import { Field } from "../ui/Kit";

type AdminSheetProps = {
  visible: boolean;
  title: string;
  text?: string;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  disabled?: boolean;
  error?: string;
  input?: {
    label: string;
    value: string;
    onChange: (text: string) => void;
    placeholder?: string;
    multiline?: boolean;
    maxLength?: number;
  };
  onConfirm: () => void;
  onClose: () => void;
};

/** Asks before anything a shop or customer will notice. */
export function AdminSheet({ danger, busy, input, ...sheet }: AdminSheetProps) {
  return (
    <Sheet
      {...sheet}
      busy={busy}
      confirmKind={danger ? "dangerOutline" : "primary"}
    >
      {input ? (
        <Field
          label={input.label}
          value={input.value}
          onChangeText={input.onChange}
          placeholder={input.placeholder}
          multiline={input.multiline}
          maxLength={input.maxLength}
          autoCorrect={Boolean(input.multiline)}
          autoCapitalize={input.multiline ? "sentences" : "characters"}
          editable={!busy}
        />
      ) : null}
    </Sheet>
  );
}
