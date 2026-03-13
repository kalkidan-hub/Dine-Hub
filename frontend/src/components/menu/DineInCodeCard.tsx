import { useState } from 'react';
import { api } from '../../api/client';
import type { Restaurant } from '../../types';
import { formatDate } from '../../utils/format';

interface Props {
  restaurant: Restaurant;
  onUpdate: (r: Restaurant) => void;
}

export function DineInCodeCard({ restaurant, onUpdate }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const hasCode = !!restaurant.dine_in_code;

  const regenerate = async () => {
    if (
      hasCode &&
      !confirm(
        'Generate a new code? The old code will stop working immediately. ' +
          'Make sure to update your table tents and signage.'
      )
    ) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await api.regenerateDineInCode();
      onUpdate(res.restaurant);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate code');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card mb-1">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: '1rem',
        }}
      >
        <div>
          <h3 className="card-title">Dine-in code</h3>
          <p className="card-meta">
            Customers must enter this code to place an on-site order. Print it on table
            tents or display it at the entrance.
          </p>
        </div>
        <button
          className={`btn ${hasCode ? 'btn-secondary' : 'btn-primary'} btn-sm`}
          onClick={regenerate}
          disabled={busy}
        >
          {busy ? 'Generating...' : hasCode ? 'Regenerate' : 'Generate code'}
        </button>
      </div>

      {error && <div className="alert alert-error mt-1">{error}</div>}

      {hasCode ? (
        <>
          <div className="checkin-code mt-1" style={{ fontSize: '1.75rem' }}>
            {restaurant.dine_in_code}
          </div>
          {restaurant.dine_in_code_updated && (
            <p className="card-meta mt-1" style={{ textAlign: 'center' }}>
              Last updated {formatDate(restaurant.dine_in_code_updated)}
            </p>
          )}
        </>
      ) : (
        <div className="alert alert-info mt-1">
          <strong>Dine-in ordering is disabled.</strong> Generate a code to let customers
          order at their seat.
        </div>
      )}
    </div>
  );
}
