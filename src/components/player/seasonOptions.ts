export function tvSeasonOption(number: number, name: string) {
  const label = number === 0 ? 'Specials' : `Season ${number}`;
  return { value: String(number), label, description: name.trim().toLowerCase() === label.toLowerCase() ? undefined : name };
}
