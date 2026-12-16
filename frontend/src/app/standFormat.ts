const clock = new Intl.DateTimeFormat('ru-RU', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Moscow',
  timeZoneName: 'short',
});

export function standTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? value : clock.format(date);
}

export function standMessage(value: string) {
  return value.replace(
    /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})/g,
    standTime,
  );
}
