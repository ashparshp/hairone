/** "45 min", "1 h 15 min" */
export const formatDuration = (minutes?: number): string => {
  const total = Number(minutes) || 0;
  if (total < 60) return total ? `${total} min` : "";
  const rest = total % 60;
  return `${Math.floor(total / 60)} h${rest ? ` ${rest} min` : ""}`;
};
