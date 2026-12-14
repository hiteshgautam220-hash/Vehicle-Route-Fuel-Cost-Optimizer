import { lazy, Suspense, useEffect, useState } from 'react';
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
import FeedbackSection from './components/FeedbackSection';
import Footer from './components/Footer';

const SavedTripsSection = lazy(() => import('./components/SavedTripsSection'));
const AuthModal = lazy(() => import('./components/AuthModal'));
const ProfileModal = lazy(() => import('./components/ProfileModal'));

const SECTIONS = ['optimizer', 'comparison', 'rates', 'about'];

function RouteWiseShell() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [activeSection, setActiveSection] = useState('optimizer');
  const [fuelRates, setFuelRates] = useState(CITY_FUEL_RATES);
  const [totalCitiesCount, setTotalCitiesCount] = useState(4231);
  const [healthStatus, setHealthStatus] = useState(null);
  const [savedCount, setSavedCount] = useState(0);
  const [savedRefreshKey, setSavedRefreshKey] = useState(0);

  const [presetTrigger, setPresetTrigger] = useState(null);
  const [cityPriceTrigger, setCityPriceTrigger] = useState(null);
  const [savedModalOpen, setSavedModalOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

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

  // Scroll-spy for one-page layout
  useEffect(() => {
    const onScroll = () => {
      let current = 'optimizer';
      for (const name of SECTIONS) {
        const el = document.getElementById(`view-${name}`);
        if (el && el.getBoundingClientRect().top <= 110) {
          current = name;
        }
      }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 6) {
        current = 'about';
      }
      setActiveSection(current);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navigateToSection = (sectionId) => {
    const targetId = sectionId === 'landing' ? 'view-landing' : `view-${sectionId}`;
    const el = document.getElementById(targetId);
    if (sectionId !== 'landing') setActiveSection(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleLaunchPreset = (preset) => {
    setPresetTrigger({ ...preset, _ts: Date.now() });
    navigateToSection('optimizer');
  };

  const handleApplyCityRate = (cityObj) => {
    setCityPriceTrigger({ ...cityObj, _ts: Date.now() });
    showToast(`Loaded ${cityObj.city} fuel prices to Planner!`, 'success');
    navigateToSection('optimizer');
  };

  const handleLoadSavedTrip = (trip) => {
    setPresetTrigger({
      origin: trip.origin,
      destination: trip.destination,
      stops: trip.stops || [],
      fuelType: trip.fuelType || 'cng',
      fuelEfficiency: trip.fuelEfficiency,
      fuelPrice: trip.fuelPrice,
      priorityMode: trip.routeSummary?.priorityMode || 'balanced',
      selectedRouteIndex: trip.routeSummary?.selectedRouteIndex ?? 0,
      includeTolls: Boolean(trip.includeTolls),
      _ts: Date.now()
    });
    navigateToSection('optimizer');
  };

  return (
    <div id="main-app-wrapper">
      <Navbar
        activeSection={activeSection}
        onNavigate={navigateToSection}
        savedCount={savedCount}
        onOpenSavedModal={() => setSavedModalOpen(true)}
        onOpenProfile={() => setProfileOpen(true)}
      />

      <main className="container my-4 flex-grow-1">
        <LandingHero
          totalCitiesCount={totalCitiesCount}
          onLaunchPreset={handleLaunchPreset}
          onNavigate={navigateToSection}
        />

        <RoutePlanner
          fuelRates={fuelRates}
          presetTrigger={presetTrigger}
          cityPriceTrigger={cityPriceTrigger}
          savedCount={savedCount}
          onOpenSavedModal={() => setSavedModalOpen(true)}
          onTripSaved={() => setSavedRefreshKey((k) => k + 1)}
        />

        <FuelSimulator onNavigate={navigateToSection} fuelRates={fuelRates} />

        <FuelRatesSection fuelRates={fuelRates} onApplyCityRate={handleApplyCityRate} />

        <FeedbackSection totalCitiesCount={totalCitiesCount} />
      </main>

      <Footer
        onNavigate={navigateToSection}
        totalCitiesCount={totalCitiesCount}
        healthStatus={healthStatus}
      />

      <Suspense fallback={null}>
        <SavedTripsSection
          open={savedModalOpen}
          onClose={() => setSavedModalOpen(false)}
          refreshKey={savedRefreshKey}
          onCountChange={setSavedCount}
          onLoadTrip={handleLoadSavedTrip}
        />

        <AuthModal onAuthSuccess={() => setSavedRefreshKey((k) => k + 1)} />
        <ProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
      </Suspense>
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
