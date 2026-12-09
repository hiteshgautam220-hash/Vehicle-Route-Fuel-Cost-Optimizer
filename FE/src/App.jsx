import { useEffect, useRef, useState } from 'react';
import { api } from './api/client';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { CITY_FUEL_RATES } from './data/defaults';
import Navbar from './components/Navbar';
import LandingHero from './components/LandingHero';
import RoutePlanner from './components/RoutePlanner';
import FuelSimulator from './components/FuelSimulator';
import FuelRatesSection from './components/FuelRatesSection';
import SavedTripsSection from './components/SavedTripsSection';
import FeedbackSection from './components/FeedbackSection';
import AuthModal from './components/AuthModal';
import ProfileModal from './components/ProfileModal';
import SyllabusModal from './components/SyllabusModal';

function RouteWiseShell() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState('planner');
  const [fuelRates, setFuelRates] = useState(CITY_FUEL_RATES);
  const [totalCitiesCount, setTotalCitiesCount] = useState(4211);
  const [healthStatus, setHealthStatus] = useState(null);
  const [savedCount, setSavedCount] = useState(0);
  const [savedRefreshKey, setSavedRefreshKey] = useState(0);

  const [presetTrigger, setPresetTrigger] = useState(null);
  const [cityPriceTrigger, setCityPriceTrigger] = useState(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [syllabusOpen, setSyllabusOpen] = useState(false);

  const plannerAnchorRef = useRef(null);

  useEffect(() => {
    api.health()
      .then((res) => {
        setHealthStatus({
          connected: Boolean(res?.database?.connected),
          statusText: res?.database?.status || 'Unknown'
        });
      })
      .catch(() => {
        setHealthStatus({ connected: false, statusText: 'Offline' });
      });

    api.cities.stats()
      .then((res) => {
        if (res?.totalCities) setTotalCitiesCount(res.totalCities);
      })
      .catch(() => {});

    api.fuelRates.getAll()
      .then((res) => {
        if (Array.isArray(res?.rates) && res.rates.length > 0) {
          setFuelRates(res.rates);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) {
      setSavedCount(0);
      return;
    }
    api.trips.getAll({ page: 1, limit: 1 })
      .then((res) => setSavedCount(res?.total ?? 0))
      .catch(() => {});
  }, [user, savedRefreshKey]);

  const jumpToPlanner = () => {
    setActiveTab('planner');
    setTimeout(() => {
      plannerAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleLaunchPreset = (preset) => {
    setPresetTrigger({ ...preset, _ts: Date.now() });
    jumpToPlanner();
  };

  const handleApplyCityRate = (cityObj) => {
    setCityPriceTrigger({ ...cityObj, _ts: Date.now() });
    showToast(`Applied ${cityObj.city} rates to Route Planner`, 'success');
    jumpToPlanner();
  };

  const handleLoadSavedTrip = (trip) => {
    setPresetTrigger({
      origin: trip.origin,
      destination: trip.destination,
      stops: trip.stops || [],
      fuelType: trip.fuelType || 'cng',
      fuelEfficiency: trip.fuelEfficiency,
      fuelPrice: trip.fuelPrice,
      _ts: Date.now()
    });
    jumpToPlanner();
  };

  return (
    <div id="top" className="min-vh-100 d-flex flex-column">
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        savedCount={savedCount}
        onOpenSyllabus={() => setSyllabusOpen(true)}
        onOpenProfile={() => setProfileOpen(true)}
        healthStatus={healthStatus}
      />

      <main className="container-fluid px-3 px-lg-4 py-4 flex-grow-1" style={{ maxWidth: 1320 }}>
        {activeTab === 'planner' && (
          <>
            <LandingHero
              totalCitiesCount={totalCitiesCount}
              onLaunchPreset={handleLaunchPreset}
              onJumpToPlanner={jumpToPlanner}
            />
            <div ref={plannerAnchorRef}>
              <RoutePlanner
                fuelRates={fuelRates}
                presetTrigger={presetTrigger}
                cityPriceTrigger={cityPriceTrigger}
                onTripSaved={() => setSavedRefreshKey((k) => k + 1)}
              />
            </div>
          </>
        )}

        {activeTab === 'compare' && <FuelSimulator />}

        {activeTab === 'rates' && (
          <FuelRatesSection fuelRates={fuelRates} onApplyCityRate={handleApplyCityRate} />
        )}

        {activeTab === 'saved' && (
          <SavedTripsSection
            refreshKey={savedRefreshKey}
            onCountChange={setSavedCount}
            onLoadTrip={handleLoadSavedTrip}
          />
        )}

        {activeTab === 'feedback' && <FeedbackSection />}
      </main>

      <footer className="border-top py-3 px-4 small text-muted text-center" style={{ background: 'var(--surface)' }}>
        &copy; {new Date().getFullYear()} <strong>RouteWise</strong> &bull; React + Node.js + Express + MongoDB
      </footer>

      <AuthModal onAuthSuccess={() => setSavedRefreshKey((k) => k + 1)} />
      <ProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
      <SyllabusModal open={syllabusOpen} onClose={() => setSyllabusOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <RouteWiseShell />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
