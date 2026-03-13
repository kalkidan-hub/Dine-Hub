import { useEffect, useState, useMemo } from 'react';
import { api, imageUrl } from '../api/client';
import type { MenuItem, Restaurant } from '../types';
import { MenuItemForm, MenuItemFormValues } from '../components/menu/MenuItemForm';
import { DineInCodeCard } from '../components/menu/DineInCodeCard';
import { ImageUpload } from '../components/common/ImageUpload';
import { formatPrice } from '../utils/format';

export function MenuDashboardPage() {
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<MenuItem | null>(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.listMenu();
      setRestaurant(res.restaurant);
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load menu');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const grouped = useMemo(() => {
    const map = new Map<string, MenuItem[]>();
    for (const item of items) {
      if (!map.has(item.category)) map.set(item.category, []);
      map.get(item.category)!.push(item);
    }
    return Array.from(map.entries());
  }, [items]);

  const handleCreate = async (values: MenuItemFormValues) => {
    const res = await api.createMenuItem({
      name: values.name,
      description: values.description || undefined,
      price: values.price,
      category: values.category,
      is_available: values.is_available,
    });
    setItems((prev) => [...prev, res.item]);
    setShowForm(false);
  };

  const handleUpdate = async (values: MenuItemFormValues) => {
    if (!editing) return;
    const res = await api.updateMenuItem(editing.id, {
      name: values.name,
      description: values.description,
      price: values.price,
      category: values.category,
      is_available: values.is_available,
    });
    setItems((prev) => prev.map((i) => (i.id === res.item.id ? res.item : i)));
    setEditing(null);
  };

  const handleDelete = async (item: MenuItem) => {
    if (!confirm(`Delete "${item.name}"? This cannot be undone.`)) return;
    try {
      await api.deleteMenuItem(item.id);
      setItems((prev) => prev.filter((i) => i.id !== item.id));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleToggleAvailable = async (item: MenuItem) => {
    try {
      const res = await api.updateMenuItem(item.id, {
        is_available: item.is_available === 0,
      });
      setItems((prev) => prev.map((i) => (i.id === res.item.id ? res.item : i)));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleItemImageUpload = async (item: MenuItem, file: File) => {
    const res = await api.uploadMenuItemImage(item.id, file);
    setItems((prev) => prev.map((i) => (i.id === res.item.id ? res.item : i)));
    if (editing?.id === item.id) setEditing(res.item);
  };

  const handleItemImageDelete = async (item: MenuItem) => {
    await api.deleteMenuItemImage(item.id);
    const updated = { ...item, image: null };
    setItems((prev) => prev.map((i) => (i.id === item.id ? updated : i)));
    if (editing?.id === item.id) setEditing(updated);
  };

  if (loading) return <div className="loading">Loading menu...</div>;
  if (error) return <div className="alert alert-error">{error}</div>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{restaurant?.name} — Menu</h1>
          <p className="card-meta">{restaurant?.address}</p>
        </div>
        {!showForm && !editing && (
          <button className="btn btn-primary" onClick={() => setShowForm(true)}>
            + Add Item
          </button>
        )}
      </div>

      {/* Restaurant cover image */}
      {restaurant && (
        <div className="card mb-1">
          <h3 className="card-title">Restaurant image</h3>
          <p className="card-meta mb-1">This is shown to customers when they browse restaurants.</p>
          <ImageUpload
            current={restaurant.image}
            onUpload={async (file) => {
              const res = await api.uploadRestaurantImage(file);
              setRestaurant((prev) => prev ? { ...prev, image: res.restaurant.image } : prev);
            }}
            onDelete={async () => {
              await api.deleteRestaurantImage();
              setRestaurant((prev) => prev ? { ...prev, image: null } : prev);
            }}
            label="Cover image"
          />
        </div>
      )}

      {restaurant && (
        <DineInCodeCard restaurant={restaurant} onUpdate={setRestaurant} />
      )}

      {showForm && (
        <div className="card mb-1">
          <h3 className="card-title mb-1">New Menu Item</h3>
          <MenuItemForm onSubmit={handleCreate} onCancel={() => setShowForm(false)} />
        </div>
      )}

      {editing && (
        <div className="card mb-1">
          <h3 className="card-title mb-1">Edit: {editing.name}</h3>
          <MenuItemForm
            initial={editing}
            onSubmit={handleUpdate}
            onCancel={() => setEditing(null)}
          />
          <div className="mt-1">
            <ImageUpload
              current={editing.image}
              onUpload={(file) => handleItemImageUpload(editing, file)}
              onDelete={() => handleItemImageDelete(editing)}
              label="Item image"
            />
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="card empty-state">
          <p>No menu items yet. Add your first item to get started.</p>
        </div>
      ) : (
        <div className="card">
          {grouped.map(([category, categoryItems]) => (
            <div key={category}>
              <h3 className="category-header">{category}</h3>
              {categoryItems.map((item) => {
                const thumbUrl = imageUrl(item.image);
                return (
                  <div key={item.id} className="menu-item">
                    {thumbUrl && (
                      <img src={thumbUrl} alt="" className="menu-item-thumb" />
                    )}
                    <div className="menu-item-info">
                      <div className="menu-item-name">
                        {item.name}
                        {item.is_available === 0 && (
                          <span className="badge badge-cancelled" style={{ marginLeft: '0.5rem' }}>
                            Unavailable
                          </span>
                        )}
                      </div>
                      {item.description && (
                        <div className="menu-item-desc">{item.description}</div>
                      )}
                    </div>
                    <div className="menu-item-price">{formatPrice(item.price)}</div>
                    <div className="menu-item-actions">
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleToggleAvailable(item)}
                      >
                        {item.is_available === 1 ? 'Hide' : 'Show'}
                      </button>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setEditing(item);
                          setShowForm(false);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                      >
                        Edit
                      </button>
                      <button
                        className="btn btn-danger btn-sm"
                        onClick={() => handleDelete(item)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
