export function formatPrice(cents: number): string {
  return (cents / 100).toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
  });
}

export function formatDate(iso: string): string {
  return new Date(iso + 'Z').toLocaleString();
}
