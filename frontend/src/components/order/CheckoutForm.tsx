import { FormEvent, useState } from 'react';
import type { FulfillmentType } from '../../types';

export interface CheckoutValues {
  fulfillment_type: FulfillmentType;
  delivery_address?: string;
  table_number?: string;
  use_check_in_code?: boolean;
  presence_code?: string;
  notes?: string;
}

interface Props {
  onSubmit: (values: CheckoutValues) => Promise<void>;
  submitting: boolean;
}

type DineInMode = 'table' | 'checkin';

export function CheckoutForm({ onSubmit, submitting }: Props) {
  const [fulfillment, setFulfillment] = useState<FulfillmentType>('delivery');
  const [dineInMode, setDineInMode] = useState<DineInMode>('table');
  const [address, setAddress] = useState('');
  const [tableNumber, setTableNumber] = useState('');
  const [presenceCode, setPresenceCode] = useState('');
  const [notes, setNotes] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    const values: CheckoutValues = {
      fulfillment_type: fulfillment,
      notes: notes || undefined,
    };

    if (fulfillment === 'delivery') {
      values.delivery_address = address;
    } else {
      values.presence_code = presenceCode;
      if (dineInMode === 'table') {
        values.table_number = tableNumber;
      } else {
        values.use_check_in_code = true;
      }
    }

    await onSubmit(values);
  };

  return (
    <form className="form" onSubmit={handleSubmit}>
      <div className="form-group">
        <label>How would you like to receive your order?</label>
        <div className="radio-tabs">
          <label className={`radio-tab ${fulfillment === 'delivery' ? 'active' : ''}`}>
            <input
              type="radio"
              checked={fulfillment === 'delivery'}
              onChange={() => setFulfillment('delivery')}
            />
            Delivery
          </label>
          <label className={`radio-tab ${fulfillment === 'dine_in' ? 'active' : ''}`}>
            <input
              type="radio"
              checked={fulfillment === 'dine_in'}
              onChange={() => setFulfillment('dine_in')}
            />
            I&apos;m here
          </label>
        </div>
      </div>

      {fulfillment === 'delivery' && (
        <div className="form-group">
          <label htmlFor="address">Delivery address</label>
          <textarea
            id="address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Street, apartment, city..."
            required
          />
        </div>
      )}

      {fulfillment === 'dine_in' && (
        <>
          <div className="form-group">
            <label htmlFor="presence">Dine-in code</label>
            <input
              id="presence"
              type="text"
              value={presenceCode}
              onChange={(e) => setPresenceCode(e.target.value)}
              placeholder="e.g. ABCD-1234"
              required
              maxLength={20}
              autoCapitalize="characters"
              autoComplete="off"
              style={{
                fontFamily: 'monospace',
                textTransform: 'uppercase',
                letterSpacing: '0.1em',
              }}
            />
            <small className="card-meta">
              Find this code on your table or at the entrance.
            </small>
          </div>

          <div className="form-group">
            <label>How should we find you?</label>
            <div className="radio-tabs">
              <label className={`radio-tab ${dineInMode === 'table' ? 'active' : ''}`}>
                <input
                  type="radio"
                  checked={dineInMode === 'table'}
                  onChange={() => setDineInMode('table')}
                />
                Table number
              </label>
              <label className={`radio-tab ${dineInMode === 'checkin' ? 'active' : ''}`}>
                <input
                  type="radio"
                  checked={dineInMode === 'checkin'}
                  onChange={() => setDineInMode('checkin')}
                />
                Check-in code
              </label>
            </div>
          </div>

          {dineInMode === 'table' ? (
            <div className="form-group">
              <label htmlFor="table">Table number</label>
              <input
                id="table"
                type="text"
                value={tableNumber}
                onChange={(e) => setTableNumber(e.target.value)}
                placeholder="e.g. 12 or A4"
                required
                maxLength={20}
              />
            </div>
          ) : (
            <div className="alert alert-info">
              We&apos;ll generate a short code after you place your order. Show it to any staff
              member and they&apos;ll bring your food right to you.
            </div>
          )}
        </>
      )}

      <div className="form-group">
        <label htmlFor="notes">Notes (optional)</label>
        <textarea
          id="notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Allergies, special instructions..."
        />
      </div>

      <button type="submit" className="btn btn-primary" disabled={submitting}>
        {submitting ? 'Placing order...' : 'Place order'}
      </button>
    </form>
  );
}
