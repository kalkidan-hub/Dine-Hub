import { useEffect, useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import type { PublicRestaurant, MenuItem, CartItem, Order } from '../types';
import { formatPrice } from '../utils/format';
import { imageUrl } from '../api/client';
import { CheckoutForm, CheckoutValues } from '../components/order/CheckoutForm';

export function RestaurantDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [restaurant, setRestaurant] = useState<PublicRestaurant | null>(null);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (!id) return;
    api
      .getRestaurant(Number(id))
      .then((res) => {
        setRestaurant(res.restaurant);
        setMenu(res.menu);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load'))
      .finally(() => setLoading(false));
  }, [id]);

  const grouped = useMemo(() => {
    const map = new Map<string, MenuItem[]>();
    for (const item of menu) {
      if (!map.has(item.category)) map.set(item.category, []);
      map.get(item.category)!.push(item);
    }
    return Array.from(map.entries());
  }, [menu]);

  const totalCents = useMemo(
    () => cart.reduce((sum, c) => sum + c.menuItem.price * c.quantity, 0),
    [cart]
  );

  const addToCart = (item: MenuItem) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.menuItem.id === item.id);
      if (existing) {
        return prev.map((c) =>
          c.menuItem.id === item.id ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [...prev, { menuItem: item, quantity: 1 }];
    });
  };

  const updateQty = (itemId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.menuItem.id === itemId ? { ...c, quantity: c.quantity + delta } : c
        )
        .filter((c) => c.quantity > 0)
    );
  };

  const handleCheckout = async (values: CheckoutValues) => {
    if (!restaurant) return;
    setCheckoutError('');
    setSubmitting(true);
    try {
      const res = await api.createOrder({
        restaurant_id: restaurant.id,
        items: cart.map((c) => ({
          menu_item_id: c.menuItem.id,
          quantity: c.quantity,
        })),
        ...values,
      });
      setPlacedOrder(res.order);
      setCart([]);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Order failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="loading">Loading...</div>;
  if (error) return <div className="alert alert-error">{error}</div>;
  if (!restaurant) return <div className="empty-state">Restaurant not found</div>;

  // Order confirmation view
  if (placedOrder) {
    return (
      <div className="auth-container wide">
        <div className="card">
          <div className="alert alert-success">
            <strong>Order #{placedOrder.id} placed!</strong>
          </div>

          {placedOrder.check_in_code && (
            <>
              <p className="mb-1">Show this code to any staff member:</p>
              <div className="checkin-code">{placedOrder.check_in_code}</div>
            </>
          )}

          {placedOrder.table_number && (
            <p>
              We&apos;ll bring your order to <strong>table {placedOrder.table_number}</strong>.
            </p>
          )}

          {placedOrder.delivery_address && (
            <p>
              Your order will be delivered to <strong>{placedOrder.delivery_address}</strong>.
            </p>
          )}

          <div className="mt-1">
            <strong>Total: {formatPrice(placedOrder.total_cents)}</strong>
          </div>

          <button className="btn btn-primary mt-1" onClick={() => navigate('/orders')}>
            View my orders
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      {imageUrl(restaurant.image) && (
        <img
          src={imageUrl(restaurant.image)!}
          alt={restaurant.name}
          className="restaurant-hero"
        />
      )}
      <div className="page-header">
        <div>
          <h1 className="page-title">{restaurant.name}</h1>
          <p className="card-meta">{restaurant.address}</p>
          {restaurant.description && <p className="card-meta">{restaurant.description}</p>}
        </div>
      </div>

      <div className="two-col">
        {/* Menu */}
        <div className="card">
          {menu.length === 0 ? (
            <div className="empty-state">This restaurant hasn&apos;t added any items yet.</div>
          ) : (
            grouped.map(([category, items]) => (
              <div key={category}>
                <h3 className="category-header">{category}</h3>
                {items.map((item) => {
                  const thumbUrl = imageUrl(item.image);
                  return (
                    <div key={item.id} className="menu-item">
                      {thumbUrl && (
                        <img src={thumbUrl} alt="" className="menu-item-thumb" />
                      )}
                      <div className="menu-item-info">
                        <div className="menu-item-name">{item.name}</div>
                        {item.description && (
                          <div className="menu-item-desc">{item.description}</div>
                        )}
                      </div>
                      <div className="menu-item-price">{formatPrice(item.price)}</div>
                      <button className="btn btn-primary btn-sm" onClick={() => addToCart(item)}>
                        Add
                      </button>
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Cart */}
        <div className="cart-sidebar">
          <div className="card">
            <h3 className="card-title">Your order</h3>

            {cart.length === 0 ? (
              <p className="card-meta mt-1">Cart is empty</p>
            ) : (
              <>
                {cart.map((c) => (
                  <div key={c.menuItem.id} className="cart-item">
                    <div style={{ flex: 1 }}>
                      <div>{c.menuItem.name}</div>
                      <div className="card-meta">{formatPrice(c.menuItem.price)}</div>
                    </div>
                    <div className="qty-control">
                      <button
                        type="button"
                        className="qty-btn"
                        onClick={() => updateQty(c.menuItem.id, -1)}
                        aria-label={`Decrease ${c.menuItem.name}`}
                      >
                        −
                      </button>
                      <span>{c.quantity}</span>
                      <button
                        type="button"
                        className="qty-btn"
                        onClick={() => updateQty(c.menuItem.id, 1)}
                        aria-label={`Increase ${c.menuItem.name}`}
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}

                <div className="cart-total">
                  <span>Total</span>
                  <span>{formatPrice(totalCents)}</span>
                </div>
              </>
            )}
          </div>

          {cart.length > 0 && (
            <div className="card mt-1">
              <h3 className="card-title mb-1">Checkout</h3>
              {checkoutError && <div className="alert alert-error">{checkoutError}</div>}
              <CheckoutForm onSubmit={handleCheckout} submitting={submitting} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
