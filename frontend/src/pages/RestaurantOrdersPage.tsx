import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { Order, OrderStatus } from '../types';
import { formatPrice, formatDate } from '../utils/format';

const STATUS_FLOW: Record<OrderStatus, OrderStatus | null> = {
  pending: 'confirmed',
  confirmed: 'preparing',
  preparing: 'ready',
  ready: 'completed',
  completed: null,
  cancelled: null,
};

export function RestaurantOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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

  const updateStatus = async (order: Order, status: OrderStatus) => {
    try {
      const res = await api.updateOrderStatus(order.id, status);
      setOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Update failed');
    }
  };

  if (loading) return <div className="loading">Loading orders...</div>;
  if (error) return <div className="alert alert-error">{error}</div>;

  const activeOrders = orders.filter(
    (o) => o.status !== 'completed' && o.status !== 'cancelled'
  );
  const pastOrders = orders.filter(
    (o) => o.status === 'completed' || o.status === 'cancelled'
  );

  const renderOrder = (order: Order) => {
    const next = STATUS_FLOW[order.status];
    return (
      <div key={order.id} className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div className="card-title">
              Order #{order.id}{' '}
              <span className={`badge badge-${order.status}`}>{order.status}</span>
            </div>
            <div className="card-meta">{formatDate(order.created_at)}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontWeight: 700, fontSize: '1.1rem' }}>
              {formatPrice(order.total_cents)}
            </div>
          </div>
        </div>

        <div className="mt-1" style={{ fontSize: '0.95rem' }}>
          {order.fulfillment_type === 'delivery' ? (
            <div>
              <strong>Delivery:</strong> {order.delivery_address}
            </div>
          ) : (
            <div>
              <strong>Dine-in:</strong>{' '}
              {order.table_number
                ? `Table ${order.table_number}`
                : `Check-in code: ${order.check_in_code}`}
            </div>
          )}
        </div>

        <ul className="mt-1" style={{ paddingLeft: '1.25rem' }}>
          {order.items.map((item) => (
            <li key={item.id}>
              {item.quantity}× {item.item_name} — {formatPrice(item.unit_price_cents)} each
            </li>
          ))}
        </ul>

        {order.notes && (
          <div className="mt-1 card-meta">
            <strong>Notes:</strong> {order.notes}
          </div>
        )}

        {next && (
          <div className="mt-1" style={{ display: 'flex', gap: '0.5rem' }}>
            <button className="btn btn-primary btn-sm" onClick={() => updateStatus(order, next)}>
              Mark as {next}
            </button>
            {order.status === 'pending' && (
              <button
                className="btn btn-danger btn-sm"
                onClick={() => updateStatus(order, 'cancelled')}
              >
                Reject
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Incoming Orders</h1>
        <button className="btn btn-secondary btn-sm" onClick={load}>
          Refresh
        </button>
      </div>

      {activeOrders.length === 0 ? (
        <div className="card empty-state">No active orders.</div>
      ) : (
        activeOrders.map(renderOrder)
      )}

      {pastOrders.length > 0 && (
        <>
          <h2 className="page-title mt-1" style={{ fontSize: '1.25rem' }}>
            History
          </h2>
          {pastOrders.map(renderOrder)}
        </>
      )}
    </div>
  );
}
