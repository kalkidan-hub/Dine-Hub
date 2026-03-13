import { FormEvent, useState } from 'react';
import type { MenuItem } from '../../types';

export interface MenuItemFormValues {
  name: string;
  description: string;
  price: number; // cents
  category: string;
  is_available: boolean;
}

interface Props {
  initial?: MenuItem;
  onSubmit: (values: MenuItemFormValues) => Promise<void>;
  onCancel: () => void;
}

export function MenuItemForm({ initial, onSubmit, onCancel }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [priceDollars, setPriceDollars] = useState(
    initial ? (initial.price / 100).toFixed(2) : ''
  );
  const [category, setCategory] = useState(initial?.category ?? 'Main');
  const [isAvailable, setIsAvailable] = useState(
    initial ? initial.is_available === 1 : true
  );
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const priceFloat = parseFloat(priceDollars);
    if (isNaN(priceFloat) || priceFloat < 0) {
      setError('Enter a valid price');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        name,
        description,
        price: Math.round(priceFloat * 100),
        category,
        is_available: isAvailable,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save');
      setSubmitting(false);
    }
  };

  return (
    <form className="form" onSubmit={handleSubmit}>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="form-row">
        <div className="form-group">
          <label htmlFor="item-name">Item name</label>
          <input
            id="item-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={100}
          />
        </div>
        <div className="form-group">
          <label htmlFor="item-price">Price ($)</label>
          <input
            id="item-price"
            type="number"
            step="0.01"
            min="0"
            value={priceDollars}
            onChange={(e) => setPriceDollars(e.target.value)}
            required
          />
        </div>
      </div>

      <div className="form-group">
        <label htmlFor="item-desc">Description</label>
        <textarea
          id="item-desc"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={1000}
        />
      </div>

      <div className="form-row">
        <div className="form-group">
          <label htmlFor="item-category">Category</label>
          <input
            id="item-category"
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            required
            placeholder="e.g. Appetizers, Mains, Desserts"
          />
        </div>
        <div className="form-group">
          <label>
            <input
              type="checkbox"
              checked={isAvailable}
              onChange={(e) => setIsAvailable(e.target.checked)}
            />{' '}
            Available
          </label>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Saving...' : initial ? 'Update item' : 'Add item'}
        </button>
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
