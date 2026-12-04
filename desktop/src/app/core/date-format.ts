const dateFormatter = new Intl.DateTimeFormat('es', {
  dateStyle: 'medium',
});

export function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return 'Fecha no disponible';
  }

  return dateFormatter.format(date);
}
