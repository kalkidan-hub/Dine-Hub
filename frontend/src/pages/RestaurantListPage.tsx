import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, imageUrl } from '../api/client';
import type { PublicRestaurant } from '../types';

export function RestaurantListPage() {
  const [restaurants, setRestaurants] = useState<PublicRestaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .listRestaurants()
      .then((res) => setRestaurants(res.restaurants))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="loading">Loading restaurants...</div>;
  if (error) return <div className="alert alert-error">{error}</div>;

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Restaurants</h1>
      </div>

      {restaurants.length === 0 ? (
        <div className="card empty-state">
          No restaurants yet. Check back soon!
        </div>
      ) : (
        <div className="grid">
          {restaurants.map((r) => {
            const img = imageUrl(r.image);
            return (
              <Link key={r.id} to={`/restaurants/${r.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                <div className="card" style={{ height: '100%' }}>
                  {img && (
                    <img src={img} alt={r.name} className="restaurant-card-img" />
                  )}
                  <h3 className="card-title">{r.name}</h3>
                  {r.description && (
                    <p className="card-meta mb-1">{r.description}</p>
                  )}
                  <p className="card-meta">{r.address}</p>
                  {r.phone && <p className="card-meta">{r.phone}</p>}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
