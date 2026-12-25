import React from "react";
import { Chip, ChipRow } from "../ui/Kit";

type BarberChipsProps = {
  options: { id: string; name: string }[];
  selected: string;
  onSelect: (id: string) => void;
};

export function BarberChips({ options, selected, onSelect }: BarberChipsProps) {
  return (
    <ChipRow>
      {options.map(({ id, name }) => (
        <Chip
          key={id}
          label={name}
          active={id === selected}
          onPress={() => onSelect(id)}
          style={{ minHeight: 44, borderRadius: 22, maxWidth: 240 }}
        />
      ))}
    </ChipRow>
  );
}
