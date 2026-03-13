import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { Order } from '../types';
import { formatPrice, formatDate } from '../utils/format';

export function MyOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingNotes, setEditingNotes] = useState<number | null>(null);
  const [notesDraft, setNotesDraft] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.listOrders();
      setOrders(res.orders);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load orders');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCancel = async (order: Order) => {
    if (!confirm('Cancel this order?')) return;
    try {
      const res = await api.updateOrderStatus(order.id, 'cancelled');
      setOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Cancel failed');
    }
  };

  const handleDelete = async (order: Order) => {
    if (!confirm('Delete this order from your history?')) return;
    try {
      await api.deleteOrder(order.id);
      setOrders((prev) => prev.filter((o) => o.id !== order.id));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const startEditNotes = (order: Order) => {
    setEditingNotes(order.id);
    setNotesDraft(order.notes || '');
  };

  const saveNotes = async (order: Order) => {
    try {
      const res = await api.updateOrder(order.id, { notes: notesDraft });
      setOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
      setEditingNotes(null);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Update failed');
    }
  };

  if (loading) return <div className="loading">Loading orders...</div>;
  if (error) return <div className="alert alert-error">{error}</div>;

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">My Orders</h1>
        <button className="btn btn-secondary btn-sm" onClick={load}>
          Refresh
        </button>
      </div>

      {orders.length === 0 ? (
        <div className="card empty-state">
          You haven&apos;t placed any orders yet.
        </div>
      ) : (
        orders.map((order) => {
          const canEdit = order.status === 'pending';
          const canDelete = order.status === 'pending' || order.status === 'cancelled';

          return (
            <div key={order.id} className="card">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                }}
              >
                <div>
                  <div className="card-title">
                    {order.restaurant_name || `Restaurant #${order.restaurant_id}`}{' '}
                    <span className={`badge badge-${order.status}`}>{order.status}</span>
                  </div>
                  <div className="card-meta">
                    Order #{order.id} · {formatDate(order.created_at)}
                  </div>
                </div>
                <div style={{ fontWeight: 700, fontSize: '1.1rem' }}>
                  {formatPrice(order.total_cents)}
                </div>
              </div>

              <div className="mt-1" style={{ fontSize: '0.95rem' }}>
                {order.fulfillment_type === 'delivery' ? (
                  <div>
                    <strong>Delivery to:</strong> {order.delivery_address}
                  </div>
                ) : order.table_number ? (
                  <div>
                    <strong>Dine-in:</strong> Table {order.table_number}
                  </div>
                ) : (
                  <div>
                    <strong>Check-in code:</strong>{' '}
                    <code
                      style={{
                        background: '#fef2f5',
                        padding: '2px 8px',
                        borderRadius: 4,
                        fontWeight: 700,
                        letterSpacing: '0.15em',
                      }}
                    >
                      {order.check_in_code}
                    </code>
                  </div>
                )}
              </div>

              <ul className="mt-1" style={{ paddingLeft: '1.25rem' }}>
                {order.items.map((item) => (
                  <li key={item.id}>
                    {item.quantity}× {item.item_name} — {formatPrice(item.unit_price_cents)}
                  </li>
                ))}
              </ul>

              {editingNotes === order.id ? (
                <div className="form mt-1">
                  <textarea
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    placeholder="Add notes for the restaurant..."
                  />
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button className="btn btn-primary btn-sm" onClick={() => saveNotes(order)}>
                      Save
                    </button>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => setEditingNotes(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                order.notes && (
                  <div className="mt-1 card-meta">
                    <strong>Notes:</strong> {order.notes}
                  </div>
                )
              )}

              <div className="mt-1" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                {canEdit && editingNotes !== order.id && (
                  <>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => startEditNotes(order)}
                    >
                      Edit notes
                    </button>
                    <button
                      className="btn btn-danger btn-sm"
                      onClick={() => handleCancel(order)}
                    >
                      Cancel order
                    </button>
                  </>
                )}
                {canDelete && !canEdit && (
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleDelete(order)}
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
