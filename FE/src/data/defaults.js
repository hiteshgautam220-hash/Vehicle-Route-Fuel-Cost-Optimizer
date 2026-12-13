export const CITY_FUEL_RATES = [
  { city: 'New Delhi', state: 'Delhi', petrol: 94.72, diesel: 87.62, cng: 75.09, trend: 'Stable' },
  { city: 'Mumbai', state: 'Maharashtra', petrol: 104.21, diesel: 92.15, cng: 76.00, trend: 'Stable' },
  { city: 'Bengaluru', state: 'Karnataka', petrol: 102.86, diesel: 88.94, cng: 82.50, trend: 'Slight Up' },
  { city: 'Kolkata', state: 'West Bengal', petrol: 103.94, diesel: 90.76, cng: 86.00, trend: 'Stable' },
  { city: 'Chennai', state: 'Tamil Nadu', petrol: 100.75, diesel: 92.34, cng: 83.50, trend: 'Stable' },
  { city: 'Hyderabad', state: 'Telangana', petrol: 107.41, diesel: 95.65, cng: 89.50, trend: 'Slight Up' },
  { city: 'Ahmedabad', state: 'Gujarat', petrol: 96.42, diesel: 92.17, cng: 78.20, trend: 'Stable' },
  { city: 'Pune', state: 'Maharashtra', petrol: 103.77, diesel: 90.31, cng: 78.00, trend: 'Stable' },
  { city: 'Jaipur', state: 'Rajasthan', petrol: 104.88, diesel: 90.36, cng: 80.50, trend: 'Stable' },
  { city: 'Chandigarh', state: 'Chandigarh', petrol: 94.24, diesel: 82.40, cng: 82.40, trend: 'Stable' },
  { city: 'Lucknow', state: 'Uttar Pradesh', petrol: 94.65, diesel: 87.76, cng: 85.00, trend: 'Stable' },
  { city: 'Surat', state: 'Gujarat', petrol: 96.31, diesel: 92.08, cng: 77.80, trend: 'Stable' },
  { city: 'Bhopal', state: 'Madhya Pradesh', petrol: 106.47, diesel: 91.84, cng: 88.00, trend: 'Slight Up' },
  { city: 'Patna', state: 'Bihar', petrol: 105.48, diesel: 92.32, cng: 84.50, trend: 'Stable' },
  { city: 'Kochi', state: 'Kerala', petrol: 105.72, diesel: 94.66, cng: 83.00, trend: 'Stable' }
];

export const FALLBACK_CITIES = [
  { name: 'Delhi', lat: 28.6139, lng: 77.2090, state: 'Delhi' },
  { name: 'New Delhi', lat: 28.6139, lng: 77.2090, state: 'Delhi' },
  { name: 'Mumbai', lat: 19.0760, lng: 72.8777, state: 'Maharashtra' },
  { name: 'Bengaluru', lat: 12.9716, lng: 77.5946, state: 'Karnataka' },
  { name: 'Kolkata', lat: 22.5726, lng: 88.3639, state: 'West Bengal' },
  { name: 'Chennai', lat: 13.0827, lng: 80.2707, state: 'Tamil Nadu' },
  { name: 'Hyderabad', lat: 17.3850, lng: 78.4867, state: 'Telangana' },
  { name: 'Ahmedabad', lat: 23.0225, lng: 72.5714, state: 'Gujarat' },
  { name: 'Pune', lat: 18.5204, lng: 73.8567, state: 'Maharashtra' },
  { name: 'Jaipur', lat: 26.9124, lng: 75.7873, state: 'Rajasthan' },
  { name: 'Surat', lat: 21.1702, lng: 72.8311, state: 'Gujarat' },
  { name: 'Lucknow', lat: 26.8467, lng: 80.9462, state: 'Uttar Pradesh' },
  { name: 'Kanpur', lat: 26.4499, lng: 80.3319, state: 'Uttar Pradesh' },
  { name: 'Nagpur', lat: 21.1458, lng: 79.0882, state: 'Maharashtra' },
  { name: 'Indore', lat: 22.7196, lng: 75.8577, state: 'Madhya Pradesh' },
  { name: 'Bhopal', lat: 23.2599, lng: 77.4126, state: 'Madhya Pradesh' },
  { name: 'Patna', lat: 25.5941, lng: 85.1376, state: 'Bihar' },
  { name: 'Vadodara', lat: 22.3072, lng: 73.1812, state: 'Gujarat' },
  { name: 'Agra', lat: 27.1767, lng: 78.0081, state: 'Uttar Pradesh' },
  { name: 'Nashik', lat: 19.9975, lng: 73.7898, state: 'Maharashtra' },
  { name: 'Varanasi', lat: 25.3176, lng: 82.9739, state: 'Uttar Pradesh' },
  { name: 'Amritsar', lat: 31.6340, lng: 74.8723, state: 'Punjab' },
  { name: 'Chandigarh', lat: 30.7333, lng: 76.7794, state: 'Chandigarh' },
  { name: 'Coimbatore', lat: 11.0168, lng: 76.9558, state: 'Tamil Nadu' },
  { name: 'Kochi', lat: 9.9312, lng: 76.2673, state: 'Kerala' },
  { name: 'Mysuru', lat: 12.2958, lng: 76.6394, state: 'Karnataka' },
  { name: 'Gurugram', lat: 28.4595, lng: 77.0266, state: 'Haryana' },
  { name: 'Noida', lat: 28.5355, lng: 77.3910, state: 'Uttar Pradesh' },
  { name: 'Dehradun', lat: 30.3165, lng: 78.0322, state: 'Uttarakhand' },
  { name: 'Rishikesh', lat: 30.0869, lng: 78.2676, state: 'Uttarakhand' },
  { name: 'Goa', lat: 15.4909, lng: 73.8278, state: 'Goa' },
  { name: 'Kolhapur', lat: 16.7050, lng: 74.2433, state: 'Maharashtra' }
];

export const FUEL_DEFAULTS = {
  petrol: { label: 'Petrol', efficiency: 15, price: 94.72, unit: 'km/L', priceUnit: '₹/L', co2Factor: 2.31 },
  diesel: { label: 'Diesel', efficiency: 20, price: 87.62, unit: 'km/L', priceUnit: '₹/L', co2Factor: 2.68 },
  cng: { label: 'CNG', efficiency: 25, price: 75.09, unit: 'km/kg', priceUnit: '₹/kg', co2Factor: 1.85 },
  compare: { label: 'Compare All', efficiency: 25, price: 75.09, unit: 'km/unit', priceUnit: '₹/unit', co2Factor: 1.85 }
};

export const VEHICLE_CLASSES = [
  {
    id: 'hatchback',
    label: 'Hatchback',
    icon: 'fa-car-side',
    efficiencies: { petrol: 18, diesel: 23, cng: 28 },
    tankRangeKm: { petrol: 630, diesel: 800, cng: 230 }
  },
  {
    id: 'sedan',
    label: 'Sedan',
    icon: 'fa-car',
    efficiencies: { petrol: 15, diesel: 20, cng: 25 },
    tankRangeKm: { petrol: 675, diesel: 900, cng: 240 }
  },
  {
    id: 'suv',
    label: 'SUV / MPV',
    icon: 'fa-truck-pickup',
    efficiencies: { petrol: 12, diesel: 16, cng: 20 },
    tankRangeKm: { petrol: 600, diesel: 850, cng: 210 }
  },
  {
    id: 'two_wheeler',
    label: '2-Wheeler',
    icon: 'fa-motorcycle',
    efficiencies: { petrol: 48, diesel: 48, cng: 55 },
    tankRangeKm: { petrol: 450, diesel: 450, cng: 180 }
  },
  {
    id: 'lcv',
    label: 'Commercial LCV',
    icon: 'fa-truck',
    efficiencies: { petrol: 10, diesel: 14, cng: 18 },
    tankRangeKm: { petrol: 550, diesel: 850, cng: 260 }
  }
];

export const AC_LOAD_MODIFIERS = [
  { id: 'standard', label: 'Standard', factor: 1.0 },
  { id: 'ac_on', label: 'AC On (-10%)', factor: 0.90 },
  { id: 'heavy_load', label: 'Heavy Load (-15%)', factor: 0.85 }
];

export const HERO_ROUTE_COORDS = [
  [28.6139, 77.2090],
  [28.19, 76.60],
  [27.50, 76.15],
  [26.9124, 75.7873],
  [26.30, 75.15],
  [25.43, 74.63],
  [24.58, 74.00],
  [23.80, 73.50],
  [23.02, 72.57],
  [22.30, 72.80],
  [21.17, 72.83],
  [20.40, 73.00],
  [20.00, 72.90],
  [19.0760, 72.8777]
];

export const HERO_CITIES = [
  { name: 'Delhi', lat: 28.6139, lng: 77.2090, color: '#c97700' },
  { name: 'Jaipur', lat: 26.9124, lng: 75.7873, color: '#2563eb' },
  { name: 'Mumbai', lat: 19.0760, lng: 72.8777, color: '#059669' }
];

export const FEATURED_ROUTES = [
  {
    id: 'golden-triangle',
    title: 'Golden Triangle Express',
    category: 'tourism',
    categoryLabel: 'Heritage Circuit',
    badgeClass: 'bg-warning bg-opacity-10 text-warning border border-warning border-opacity-25',
    badgeIcon: 'fa-landmark',
    origin: { name: 'Delhi', lat: 28.6139, lng: 77.2090 },
    destination: { name: 'Jaipur', lat: 26.9124, lng: 75.7873 },
    stops: [{ name: 'Agra', lat: 27.1767, lng: 78.0081 }],
    distanceKm: 470,
    timeEst: '7.5 hrs',
    petrolCost: 3950,
    dieselCost: 2740,
    cngCost: 1880,
    cngSave: 2070,
    description: 'Traverse the Taj Mahal in Agra and royal palaces in Jaipur along high-speed expressways.'
  },
  {
    id: 'western-freight',
    title: 'Western Industrial Freightway',
    category: 'freight',
    categoryLabel: 'Heavy Freight',
    badgeClass: 'bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25',
    badgeIcon: 'fa-truck',
    origin: { name: 'Delhi', lat: 28.6139, lng: 77.2090 },
    destination: { name: 'Mumbai', lat: 19.0760, lng: 72.8777 },
    stops: [
      { name: 'Surat', lat: 21.1702, lng: 72.8311 },
      { name: 'Jaipur', lat: 26.9124, lng: 75.7873 },
      { name: 'Ahmedabad', lat: 23.0225, lng: 72.5714 }
    ],
    distanceKm: 1418,
    timeEst: '22 hrs',
    petrolCost: 11940,
    dieselCost: 8290,
    cngCost: 5680,
    cngSave: 6260,
    description: 'The main commercial artery linking North Indian industrial hubs to India\'s financial capital (with D1 stop optimization).'
  },
  {
    id: 'southern-tech',
    title: 'Southern IT & Innovation Corridor',
    category: 'tech',
    categoryLabel: 'Tech & Commerce',
    badgeClass: 'bg-success bg-opacity-10 text-success border border-success border-opacity-25',
    badgeIcon: 'fa-bolt',
    origin: { name: 'Bengaluru', lat: 12.9716, lng: 77.5946 },
    destination: { name: 'Chennai', lat: 13.0827, lng: 80.2707 },
    stops: [
      { name: 'Mysuru', lat: 12.2958, lng: 76.6394 },
      { name: 'Coimbatore', lat: 11.0168, lng: 76.9558 }
    ],
    distanceKm: 680,
    timeEst: '11 hrs',
    petrolCost: 5730,
    dieselCost: 3980,
    cngCost: 2725,
    cngSave: 3005,
    description: 'Connecting Silicon Valley of India across industrial manufacturing centers to Chennai Port.'
  },
  {
    id: 'himalayan-foothills',
    title: 'Himalayan Foothills & Ganga',
    category: 'tourism',
    categoryLabel: 'Scenic Mountain',
    badgeClass: 'bg-light text-dark border',
    badgeIcon: 'fa-mountain',
    origin: { name: 'Delhi', lat: 28.6139, lng: 77.2090 },
    destination: { name: 'Rishikesh', lat: 30.0869, lng: 78.2676 },
    stops: [
      { name: 'Chandigarh', lat: 30.7333, lng: 76.7794 },
      { name: 'Dehradun', lat: 30.3165, lng: 78.0322 }
    ],
    distanceKm: 485,
    timeEst: '8.5 hrs',
    petrolCost: 4090,
    dieselCost: 2840,
    cngCost: 1940,
    cngSave: 2150,
    description: 'Scenic Himalayan escape crossing Punjab & Haryana expressways up into serene river valleys.'
  },
  {
    id: 'konkan-coast',
    title: 'Konkan Coast & Ghats Cruise',
    category: 'coastal',
    categoryLabel: 'Coastal Roadtrip',
    badgeClass: 'bg-info bg-opacity-10 text-info border border-info border-opacity-25',
    badgeIcon: 'fa-umbrella-beach',
    origin: { name: 'Mumbai', lat: 19.0760, lng: 72.8777 },
    destination: { name: 'Goa', lat: 15.4909, lng: 73.8278 },
    stops: [
      { name: 'Pune', lat: 18.5204, lng: 73.8567 },
      { name: 'Kolhapur', lat: 16.7050, lng: 74.2433 }
    ],
    distanceKm: 590,
    timeEst: '10 hrs',
    petrolCost: 4980,
    dieselCost: 3450,
    cngCost: 2360,
    cngSave: 2620,
    description: 'The ultimate roadtrip experience crossing the Western Ghats and descending into Goa\'s palm beaches.'
  }
];
