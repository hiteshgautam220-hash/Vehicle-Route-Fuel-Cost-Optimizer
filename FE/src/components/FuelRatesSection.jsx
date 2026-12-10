import { useMemo, useRef, useState } from 'react';
import { CITY_FUEL_RATES } from '../data/defaults';

export default function FuelRatesSection({ fuelRates, onApplyCityRate }) {
  const [search, setSearch] = useState('');
  const [scrollThumb, setScrollThumb] = useState({ width: 35, left: 0 });
  const sliderRef = useRef(null);

  const rates = fuelRates?.length ? fuelRates : CITY_FUEL_RATES;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rates;
    return rates.filter(
      (r) => r.city.toLowerCase().includes(q) || r.state.toLowerCase().includes(q)
    );
  }, [rates, search]);

  const maxPrice = useMemo(
    () => Math.max(...rates.map((r) => Math.max(Number(r.petrol), Number(r.diesel), Number(r.cng)))),
    [rates]
  );

  const insights = useMemo(() => {
    if (!rates.length) return null;
    const cheapestPetrol = rates.reduce((a, b) => (a.petrol < b.petrol ? a : b));
    const cheapestDiesel = rates.reduce((a, b) => (a.diesel < b.diesel ? a : b));
    const cheapestCng = rates.reduce((a, b) => (a.cng < b.cng ? a : b));
    const costliest = rates.reduce((a, b) => (a.petrol + a.diesel > b.petrol + b.diesel ? a : b));
    return { cheapestPetrol, cheapestDiesel, cheapestCng, costliest };
  }, [rates]);

  const handleScroll = () => {
    const el = sliderRef.current;
    if (!el) return;
    if (el.scrollWidth <= el.clientWidth) {
      setScrollThumb({ width: 100, left: 0 });
      return;
    }
    const thumbW = Math.max(15, (el.clientWidth / el.scrollWidth) * 100);
    const thumbL = (el.scrollLeft / (el.scrollWidth - el.clientWidth)) * (100 - thumbW);
    setScrollThumb({ width: thumbW, left: thumbL });
  };

  const scrollByAmount = (delta) => {
    sliderRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  return (
    <section id="view-rates" className="tab-view-container active-tab">
      <div className="rates-hero-header">
        <div className="rates-hero-glow" />
        <div className="rates-hero-content">
          <span className="rw-kicker" style={{ color: '#6ee7b7' }}>⛽ Reference rates &middot; India</span>
          <h2 className="rates-hero-title">City Fuel Rate Dashboard</h2>
          <p className="rates-hero-subtitle">
            Compare real-time petrol, diesel &amp; CNG rates across {rates.length} Indian metro cities. Tap any card to apply its rates to your route planner.
          </p>
        </div>
      </div>

      {insights && (
        <div className="rates-insight-strip">
          <div className="insight-card insight-cheapest">
            <div className="insight-icon"><i className="fas fa-arrow-trend-down" /></div>
            <div>
              <div className="insight-label">Cheapest Petrol</div>
              <div className="insight-value">{insights.cheapestPetrol.city} &middot; ₹{insights.cheapestPetrol.petrol.toFixed(2)}</div>
            </div>
          </div>
          <div className="insight-card insight-cheapest">
            <div className="insight-icon" style={{ background: 'rgba(2,132,199,0.15)', color: '#0284c7' }}>
              <i className="fas fa-arrow-trend-down" />
            </div>
            <div>
              <div className="insight-label">Cheapest Diesel</div>
              <div className="insight-value">{insights.cheapestDiesel.city} &middot; ₹{insights.cheapestDiesel.diesel.toFixed(2)}</div>
            </div>
          </div>
          <div className="insight-card insight-cheapest">
            <div className="insight-icon" style={{ background: 'rgba(16,185,129,0.15)', color: '#10b981' }}>
              <i className="fas fa-arrow-trend-down" />
            </div>
            <div>
              <div className="insight-label">Cheapest CNG</div>
              <div className="insight-value">{insights.cheapestCng.city} &middot; ₹{insights.cheapestCng.cng.toFixed(2)}</div>
            </div>
          </div>
          <div className="insight-card insight-costliest">
            <div className="insight-icon" style={{ background: 'rgba(225,29,72,0.12)', color: '#e11d48' }}>
              <i className="fas fa-arrow-trend-up" />
            </div>
            <div>
              <div className="insight-label">Costliest City</div>
              <div className="insight-value">{insights.costliest.city} &middot; ₹{insights.costliest.petrol.toFixed(2)}</div>
            </div>
          </div>
        </div>
      )}

      <div className="rates-search-bar">
        <div className="rates-search-input-wrap">
          <i className="fas fa-search rates-search-icon" />
          <input
            type="text"
            className="rates-search-input"
            placeholder="Search city or state (e.g. Mumbai, Gujarat)..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="rates-city-count">
          <i className="fas fa-city" />
          <span>{filtered.length}</span> cities
        </div>
      </div>

      <div className="rates-slider-container">
        <button
          type="button"
          className="rates-slider-arrow rates-arrow-left"
          title="Scroll left"
          onClick={() => scrollByAmount(-358)}
        >
          <i className="fas fa-chevron-left" />
        </button>

        <div className="rates-card-slider" ref={sliderRef} onScroll={handleScroll}>
          {filtered.length === 0 ? (
            <div className="rates-empty-state">
              <i className="fas fa-search" />
              <p>No cities matched &ldquo;<strong>{search}</strong>&rdquo;. Try a different search.</p>
            </div>
          ) : (
            filtered.map((row) => {
              const isUp = (row.trend || '').toLowerCase().includes('up');
              const initials = row.city.substring(0, 2).toUpperCase();
              const petrolW = ((row.petrol / maxPrice) * 100).toFixed(1);
              const dieselW = ((row.diesel / maxPrice) * 100).toFixed(1);
              const cngW = ((row.cng / maxPrice) * 100).toFixed(1);

              return (
                <div className="fuel-rate-card" key={row.city}>
                  <div className="frc-accent" />
                  <div className="frc-body">
                    <div className="frc-city-row">
                      <div className="frc-city-info">
                        <div className="frc-city-avatar">{initials}</div>
                        <div>
                          <div className="frc-city-name">{row.city}</div>
                          <div className="frc-city-state">{row.state}</div>
                        </div>
                      </div>
                      <span className={`frc-trend-badge ${isUp ? 'trend-up' : 'trend-stable'}`}>
                        <i className={`fas ${isUp ? 'fa-arrow-up' : 'fa-check'}`} /> {row.trend || 'Stable'}
                      </span>
                    </div>

                    <div className="frc-fuel-rows">
                      <div className="frc-fuel-item">
                        <div className="frc-fuel-dot dot-petrol" />
                        <div className="frc-fuel-name">Petrol</div>
                        <div className="frc-fuel-bar-wrap">
                          <div className="frc-fuel-bar bar-petrol" style={{ width: `${petrolW}%` }} />
                        </div>
                        <div className="frc-fuel-price">₹{Number(row.petrol).toFixed(2)}/L</div>
                      </div>
                      <div className="frc-fuel-item">
                        <div className="frc-fuel-dot dot-diesel" />
                        <div className="frc-fuel-name">Diesel</div>
                        <div className="frc-fuel-bar-wrap">
                          <div className="frc-fuel-bar bar-diesel" style={{ width: `${dieselW}%` }} />
                        </div>
                        <div className="frc-fuel-price">₹{Number(row.diesel).toFixed(2)}/L</div>
                      </div>
                      <div className="frc-fuel-item">
                        <div className="frc-fuel-dot dot-cng" />
                        <div className="frc-fuel-name">CNG</div>
                        <div className="frc-fuel-bar-wrap">
                          <div className="frc-fuel-bar bar-cng" style={{ width: `${cngW}%` }} />
                        </div>
                        <div className="frc-fuel-price">₹{Number(row.cng).toFixed(2)}/kg</div>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="frc-apply-btn"
                    onClick={() => onApplyCityRate(row)}
                  >
                    <i className="fas fa-bolt" /> Apply {row.city} Rates to Planner
                  </button>
                </div>
              );
            })
          )}
        </div>

        <button
          type="button"
          className="rates-slider-arrow rates-arrow-right"
          title="Scroll right"
          onClick={() => scrollByAmount(358)}
        >
          <i className="fas fa-chevron-right" />
        </button>
      </div>

      <div className="rates-scroll-indicator">
        <div className="rates-scroll-track">
          <div className="rates-scroll-thumb" style={{ width: `${scrollThumb.width}%`, left: `${scrollThumb.left}%` }} />
        </div>
        <span className="rates-drag-hint"><i className="fas fa-hand-pointer" /> Drag or scroll to explore</span>
      </div>
    </section>
  );
}
