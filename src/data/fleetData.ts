export type RentalPlan = 'daily' | 'weekly' | 'monthly';

export type FleetCategory =
  | 'All Fleet'
  | 'Hatchbacks'
  | 'Premium Hatchbacks'
  | 'Compact SUVs'
  | 'SUVs'
  | '7-Seater MPVs & SUVs'
  | 'Tempo Traveller';

export interface CarGalleryImage {
  src: string;
  alt: string;
}

export interface CarSpecDetails {
  seats: string;
  transmission: string;
  fuelType: string;
  mileage: string;
  kilometerLimit: string;
  pickup: string;
}

export interface DriverPrices {
  daily: number;
  weekly?: number | null;
  monthly?: number | null;
}

export interface CarItem {
  id: string;
  name: string;
  category: Exclude<FleetCategory, 'All Fleet'>;
  specs: string;
  tagline: string;
  hourlyRate: number;
  prices: Record<RentalPlan, number>;
  available?: boolean;
  selfDriveAvailable?: boolean;
  driverAvailable?: boolean;
  driverPrices?: DriverPrices;
  image: string;
  gallery: CarGalleryImage[];
  specDetails: CarSpecDetails;
  included: string[];
  faqs: FaqItem[];
}

export const WHATSAPP_NUMBER = '918977526726';
export const PHONE_DISPLAY = '+91 89775 26726';
export const PHONE_HREF = 'tel:+918977526726';
export const ADDRESS_TEXT =
  'Nizampet-Miyapur Rd, opp. Sai Bhaskar Arcade, near Old Age Home, Huda Complex, Mayuri Nagar, Hyderabad, Telangana 500090';
export const DIRECTIONS_URL = 'https://www.google.com/maps?q=17.5098032,78.3774017';
export const MAP_EMBED_URL =
  'https://maps.google.com/maps?q=17.5098032,78.3774017&z=16&output=embed';

export const FLEET_CATEGORIES: Exclude<FleetCategory, 'All Fleet'>[] = [
  'Hatchbacks',
  'Premium Hatchbacks',
  'Compact SUVs',
  'SUVs',
  '7-Seater MPVs & SUVs',
  'Tempo Traveller',
];

const DEFAULT_INCLUDED_ITEMS: string[] = [
  'Unlimited Kilometers included across Hyderabad & outstation',
  '24/7 pickup & return at our Nizampet-Miyapur Road hub',
  'Comprehensive insurance, valid RC, and active PUC',
  'FASTag windshield tag ready for highway tolls',
  'Joint walkaround photo & fuel-gauge inspection at handover',
  'Sanitized interior, spare tyre, and 24/7 breakdown assistance',
];

const buildCarFaqs = (name: string, dailyPrice: number, transmission: string): FaqItem[] => [
  {
    question: `Does the ${name} include unlimited kilometers?`,
    answer: `Yes. All daily (from ₹${dailyPrice.toLocaleString('en-IN')}/day), weekly, and monthly self-drive plans for the ${name} include unlimited kilometers with zero per-km surcharges.`,
  },
  {
    question: `Can I choose between Manual and Automatic for the ${name}?`,
    answer: `Yes, the ${name} is available in ${transmission}. Select your preferred gearbox when booking or making an offer on WhatsApp.`,
  },
  {
    question: 'What KYC documents and deposit are required at pickup?',
    answer:
      'Bring a valid original Driving License along with your Aadhaar Card or Passport. A refundable security deposit is collected at delivery and settled transparently after the return check.',
  },
  {
    question: 'Can I pick up or return the car late at night?',
    answer:
      'Yes. Our Nizampet-Miyapur Road hub operates 24 hours a day, 7 days a week for scheduled pickups, returns, and doorstep delivery across Hyderabad.',
  },
];

export const FLEET_CARS: CarItem[] = [
  {
    id: 'renault-kwid',
    name: 'Renault Kwid',
    category: 'Hatchbacks',
    specs: '5 Seats • Manual & AMT • Unlimited Kms',
    tagline: 'Compact city hatchback with high ground clearance and unlimited kilometers.',
    hourlyRate: 138,
    prices: { daily: 1499, weekly: 1249, monthly: 999 },
    image: '/images/fleet-kwid-v2.webp',
    gallery: [
      { src: '/images/fleet-kwid-v2.webp', alt: 'Renault Kwid front three-quarter studio view' },
      { src: '/images/customer-delivery-2.webp', alt: 'Renault Kwid customer handover in Nizampet' },
      { src: '/images/service-handover-emerald.jpg', alt: '24/7 key handover at Joy Rides Hyderabad' },
    ],
    specDetails: {
      seats: '5 Seater',
      transmission: 'Manual & AMT',
      fuelType: 'Petrol',
      mileage: '22 km/l',
      kilometerLimit: 'Unlimited Kms',
      pickup: '24/7 Nizampet Hub / Doorstep',
    },
    included: DEFAULT_INCLUDED_ITEMS,
    faqs: buildCarFaqs('Renault Kwid', 1499, 'Manual & AMT'),
  },
  {
    id: 'maruti-s-presso',
    name: 'Maruti S-Presso',
    category: 'Hatchbacks',
    specs: '5 Seats • Manual & AGS • Unlimited Kms',
    tagline: 'Easy-to-park urban hatchback starting at ₹1,499/day with unlimited kms.',
    hourlyRate: 138,
    prices: { daily: 1499, weekly: 1249, monthly: 999 },
    image: '/images/fleet-spresso-v2.webp',
    gallery: [
      { src: '/images/fleet-spresso-v2.webp', alt: 'Maruti S-Presso front three-quarter view' },
      { src: '/images/customer-delivery-2.webp', alt: 'Maruti S-Presso self-drive pickup in Hyderabad' },
      { src: '/images/service-handover-emerald.jpg', alt: 'Joy Rides executive handing keys to customer' },
    ],
    specDetails: {
      seats: '5 Seater',
      transmission: 'Manual & AGS Automatic',
      fuelType: 'Petrol',
      mileage: '24 km/l',
      kilometerLimit: 'Unlimited Kms',
      pickup: '24/7 Nizampet Hub / Doorstep',
    },
    included: DEFAULT_INCLUDED_ITEMS,
    faqs: buildCarFaqs('Maruti S-Presso', 1499, 'Manual & AGS Automatic'),
  },
  {
    id: 'maruti-swift',
    name: 'Maruti Swift',
    category: 'Hatchbacks',
    specs: '5 Seats • Manual & Automatic • Unlimited Kms',
    tagline: 'Responsive city & highway hatchback loved for smooth handling and mileage.',
    hourlyRate: 165,
    prices: { daily: 1899, weekly: 1599, monthly: 1349 },
    image: '/images/fleet-swift.webp',
    gallery: [
      { src: '/images/fleet-swift.webp', alt: 'Maruti Swift red studio view' },
      { src: '/images/customer-delivery-6.webp', alt: 'Maruti Swift self-drive customer delivery' },
      { src: '/images/service-handover-emerald.jpg', alt: '24/7 key handover at Joy Rides Hyderabad' },
    ],
    specDetails: {
      seats: '5 Seater',
      transmission: 'Manual & Automatic',
      fuelType: 'Petrol',
      mileage: '23 km/l',
      kilometerLimit: 'Unlimited Kms',
      pickup: '24/7 Nizampet Hub / Doorstep',
    },
    included: DEFAULT_INCLUDED_ITEMS,
    faqs: buildCarFaqs('Maruti Swift', 1899, 'Manual & Automatic'),
  },
  {
    id: 'maruti-baleno',
    name: 'Maruti Baleno',
    category: 'Premium Hatchbacks',
    specs: '5 Seats • Manual & AGS • Unlimited Kms',
    tagline: 'Spacious premium hatchback with generous rear legroom and highway comfort.',
    hourlyRate: 185,
    prices: { daily: 2199, weekly: 1849, monthly: 1499 },
    image: '/images/fleet-baleno-v2.webp',
    gallery: [
      { src: '/images/fleet-baleno-v2.webp', alt: 'Maruti Baleno blue studio view' },
      { src: '/images/customer-delivery-1.webp', alt: 'Premium hatchback handover in Hyderabad' },
      { src: '/images/service-handover-emerald.jpg', alt: 'Joy Rides executive handing keys to customer' },
    ],
    specDetails: {
      seats: '5 Seater',
      transmission: 'Manual & AGS Automatic',
      fuelType: 'Petrol',
      mileage: '22 km/l',
      kilometerLimit: 'Unlimited Kms',
      pickup: '24/7 Nizampet Hub / Doorstep',
    },
    included: DEFAULT_INCLUDED_ITEMS,
    faqs: buildCarFaqs('Maruti Baleno', 2199, 'Manual & AGS Automatic'),
  },
  {
    id: 'hyundai-i20',
    name: 'Hyundai i20',
    category: 'Premium Hatchbacks',
    specs: '5 Seats • Automatic & Manual • Unlimited Kms',
    tagline: 'Refined cabin, plush ride quality, and effortless city-to-highway cruising.',
    hourlyRate: 199,
    prices: { daily: 2399, weekly: 1999, monthly: 1649 },
    image: '/images/fleet-i20.webp',
    gallery: [
      { src: '/images/fleet-i20.webp', alt: 'Hyundai i20 front three-quarter view' },
      { src: '/images/customer-delivery-4.webp', alt: '24/7 evening car handover in Hyderabad' },
      { src: '/images/service-handover-emerald.jpg', alt: 'Joy Rides executive handing keys to customer' },
    ],
    specDetails: {
      seats: '5 Seater',
      transmission: 'Automatic & Manual',
      fuelType: 'Petrol',
      mileage: '20 km/l',
      kilometerLimit: 'Unlimited Kms',
      pickup: '24/7 Nizampet Hub / Doorstep',
    },
    included: DEFAULT_INCLUDED_ITEMS,
    faqs: buildCarFaqs('Hyundai i20', 2399, 'Automatic & Manual'),
  },
  {
    id: 'toyota-glanza',
    name: 'Toyota Glanza',
    category: 'Premium Hatchbacks',
    specs: '5 Seats • Automatic & Manual • Unlimited Kms',
    tagline: 'Crisp styling, quiet cabin, and dependable fuel efficiency for daily commutes.',
    hourlyRate: 199,
    prices: { daily: 2399, weekly: 1999, monthly: 1649 },
    image: '/images/fleet-glanza-v2.webp',
    gallery: [
      { src: '/images/fleet-glanza-v2.webp', alt: 'Toyota Glanza front three-quarter view' },
      { src: '/images/customer-delivery-1.webp', alt: 'White car handover at Joy Rides Hyderabad' },
      { src: '/images/service-handover-emerald.jpg', alt: '24/7 key handover at Joy Rides Hyderabad' },
    ],
    specDetails: {
      seats: '5 Seater',
      transmission: 'Automatic & Manual',
      fuelType: 'Petrol',
      mileage: '22 km/l',
      kilometerLimit: 'Unlimited Kms',
      pickup: '24/7 Nizampet Hub / Doorstep',
    },
    included: DEFAULT_INCLUDED_ITEMS,
    faqs: buildCarFaqs('Toyota Glanza', 2399, 'Automatic & Manual'),
  },
  {
    id: 'tata-punch',
    name: 'Tata Punch',
    category: 'Compact SUVs',
    specs: '5 Seats • Manual & AMT • Unlimited Kms',
    tagline: '5-star rated micro-SUV built for Hyderabad roads and weekend getaways.',
    hourlyRate: 210,
    prices: { daily: 2499, weekly: 2099, monthly: 1699 },
    image: '/images/fleet-punch-v2.webp',
    gallery: [
      { src: '/images/fleet-punch-v2.webp', alt: 'Tata Punch blue studio view' },
      { src: '/images/customer-delivery-3.webp', alt: 'Compact SUV handover in Hyderabad' },
      { src: '/images/service-handover-emerald.jpg', alt: 'Joy Rides executive handing keys to customer' },
    ],
    specDetails: {
      seats: '5 Seater',
      transmission: 'Manual & AMT',
      fuelType: 'Petrol (5-Star Safety)',
      mileage: '20 km/l',
      kilometerLimit: 'Unlimited Kms',
      pickup: '24/7 Nizampet Hub / Doorstep',
    },
    included: DEFAULT_INCLUDED_ITEMS,
    faqs: buildCarFaqs('Tata Punch', 2499, 'Manual & AMT'),
  },
  {
    id: 'tata-nexon',
    name: 'Tata Nexon',
    category: 'Compact SUVs',
    specs: '5 Seats • Automatic & Manual • Unlimited Kms',
    tagline: 'Commanding driving position, strong safety credentials, and highway stability.',
    hourlyRate: 210,
    prices: { daily: 2499, weekly: 2099, monthly: 1699 },
    image: '/images/fleet-nexon.webp',
    gallery: [
      { src: '/images/fleet-nexon.webp', alt: 'Tata Nexon compact SUV studio view' },
      { src: '/images/customer-delivery-4.webp', alt: 'SUV handover at Joy Rides Hyderabad' },
      { src: '/images/service-handover-emerald.jpg', alt: '24/7 key handover at Joy Rides Hyderabad' },
    ],
    specDetails: {
      seats: '5 Seater',
      transmission: 'Automatic & Manual',
      fuelType: 'Diesel / Petrol',
      mileage: '21 km/l',
      kilometerLimit: 'Unlimited Kms',
      pickup: '24/7 Nizampet Hub / Doorstep',
    },
    included: DEFAULT_INCLUDED_ITEMS,
    faqs: buildCarFaqs('Tata Nexon', 2499, 'Automatic & Manual'),
  },
  {
    id: 'kia-seltos',
    name: 'Kia Seltos',
    category: 'SUVs',
    specs: '5 Seats • Automatic & Manual • Unlimited Kms',
    tagline: 'Feature-packed midsize SUV ideal for executive travel and highway tours.',
    hourlyRate: 250,
    prices: { daily: 2999, weekly: 2499, monthly: 1999 },
    image: '/images/fleet-seltos.webp',
    gallery: [
      { src: '/images/fleet-seltos.webp', alt: 'Kia Seltos SUV front three-quarter view' },
      { src: '/images/service-handover-emerald.jpg', alt: 'Executive SUV key handover in Hyderabad' },
      { src: '/images/customer-delivery-4.webp', alt: '24/7 SUV pickup at Joy Rides Hyderabad' },
    ],
    specDetails: {
      seats: '5 Seater',
      transmission: 'Automatic & Manual',
      fuelType: 'Diesel / Petrol',
      mileage: '18 km/l',
      kilometerLimit: 'Unlimited Kms',
      pickup: '24/7 Nizampet Hub / Doorstep',
    },
    included: DEFAULT_INCLUDED_ITEMS,
    faqs: buildCarFaqs('Kia Seltos', 2999, 'Automatic & Manual'),
  },
  {
    id: 'hyundai-creta',
    name: 'Hyundai Creta',
    category: 'SUVs',
    specs: '5 Seats • Automatic & Manual • Unlimited Kms',
    tagline: 'Hyderabad favorite 5-seater SUV blending plush comfort with effortless power.',
    hourlyRate: 250,
    prices: { daily: 2999, weekly: 2499, monthly: 1999 },
    image: '/images/fleet-creta.webp',
    gallery: [
      { src: '/images/fleet-creta.webp', alt: 'Hyundai Creta SUV studio view' },
      { src: '/images/service-handover-emerald.jpg', alt: 'Hyundai Creta key handover at Joy Rides' },
      { src: '/images/customer-delivery-3.webp', alt: 'Customer picking up SUV in Hyderabad' },
    ],
    specDetails: {
      seats: '5 Seater',
      transmission: 'Automatic & Manual',
      fuelType: 'Diesel / Petrol',
      mileage: '18 km/l',
      kilometerLimit: 'Unlimited Kms',
      pickup: '24/7 Nizampet Hub / Doorstep',
    },
    included: DEFAULT_INCLUDED_ITEMS,
    faqs: buildCarFaqs('Hyundai Creta', 2999, 'Automatic & Manual'),
  },
  {
    id: 'mahindra-thar',
    name: 'Mahindra Thar',
    category: 'SUVs',
    specs: '4 Seats • Automatic & Manual • Unlimited Kms',
    tagline: 'Iconic lifestyle 4x4 SUV built for road trips, adventures, and special occasions.',
    hourlyRate: 340,
    prices: { daily: 3999, weekly: 3399, monthly: 2799 },
    image: '/images/fleet-thar.webp',
    gallery: [
      { src: '/images/fleet-thar.webp', alt: 'Mahindra Thar studio view' },
      { src: '/images/customer-delivery-5.webp', alt: 'Mahindra Thar customer handover at Joy Rides' },
      { src: '/images/service-handover-emerald.jpg', alt: '24/7 key handover at Joy Rides Hyderabad' },
    ],
    specDetails: {
      seats: '4 Seater',
      transmission: 'Automatic & Manual',
      fuelType: 'Diesel / Petrol',
      mileage: '15 km/l',
      kilometerLimit: 'Unlimited Kms',
      pickup: '24/7 Nizampet Hub / Doorstep',
    },
    included: DEFAULT_INCLUDED_ITEMS,
    faqs: buildCarFaqs('Mahindra Thar', 3999, 'Automatic & Manual'),
  },
  {
    id: 'maruti-ertiga',
    name: 'Maruti Ertiga',
    category: '7-Seater MPVs & SUVs',
    specs: '7 Seats • Manual & Automatic • Unlimited Kms',
    tagline: 'Practical 7-seater family MPV with generous luggage space and low fuel cost.',
    hourlyRate: 250,
    prices: { daily: 2999, weekly: 2499, monthly: 1999 },
    image: '/images/fleet-ertiga.webp',
    gallery: [
      { src: '/images/fleet-ertiga.webp', alt: 'Maruti Ertiga 7-seater studio view' },
      { src: '/images/customer-delivery-3.webp', alt: '7-seater family pickup at Joy Rides Hyderabad' },
      { src: '/images/service-handover-emerald.jpg', alt: 'Joy Rides executive handing keys to customer' },
    ],
    specDetails: {
      seats: '7 Seater',
      transmission: 'Manual & Automatic',
      fuelType: 'Petrol / Smart Hybrid',
      mileage: '20 km/l',
      kilometerLimit: 'Unlimited Kms',
      pickup: '24/7 Nizampet Hub / Doorstep',
    },
    included: DEFAULT_INCLUDED_ITEMS,
    faqs: buildCarFaqs('Maruti Ertiga', 2999, 'Manual & Automatic'),
  },
  {
    id: 'maruti-xl6',
    name: 'Maruti XL6',
    category: '7-Seater MPVs & SUVs',
    specs: '6 Captain Seats • Automatic & Manual • Unlimited Kms',
    tagline: 'Executive 6-seater MPV featuring plush second-row captain chairs.',
    hourlyRate: 270,
    prices: { daily: 3199, weekly: 2699, monthly: 2199 },
    image: '/images/fleet-xl6.webp',
    gallery: [
      { src: '/images/fleet-xl6.webp', alt: 'Maruti XL6 studio view' },
      { src: '/images/customer-delivery-3.webp', alt: 'Maruti XL6 customer delivery in Hyderabad' },
      { src: '/images/service-handover-emerald.jpg', alt: '24/7 key handover at Joy Rides Hyderabad' },
    ],
    specDetails: {
      seats: '6 Captain Seats',
      transmission: 'Automatic & Manual',
      fuelType: 'Petrol Hybrid',
      mileage: '20 km/l',
      kilometerLimit: 'Unlimited Kms',
      pickup: '24/7 Nizampet Hub / Doorstep',
    },
    included: DEFAULT_INCLUDED_ITEMS,
    faqs: buildCarFaqs('Maruti XL6', 3199, 'Automatic & Manual'),
  },
  {
    id: 'mahindra-xuv700',
    name: 'Mahindra XUV700',
    category: '7-Seater MPVs & SUVs',
    specs: '7 Seats • Automatic & Manual • Unlimited Kms',
    tagline: 'Flagship 7-seater SUV with commanding performance and long-distance refinement.',
    hourlyRate: 295,
    prices: { daily: 3499, weekly: 2899, monthly: 2399 },
    image: '/images/fleet-xuv700.webp',
    gallery: [
      { src: '/images/fleet-xuv700.webp', alt: 'Mahindra XUV700 studio view' },
      { src: '/images/service-handover-emerald.jpg', alt: 'Mahindra XUV700 key handover in Hyderabad' },
      { src: '/images/customer-delivery-5.webp', alt: 'SUV delivery at Joy Rides Hyderabad' },
    ],
    specDetails: {
      seats: '7 Seater',
      transmission: 'Automatic & Manual',
      fuelType: 'mHawk Diesel',
      mileage: '16 km/l',
      kilometerLimit: 'Unlimited Kms',
      pickup: '24/7 Nizampet Hub / Doorstep',
    },
    included: DEFAULT_INCLUDED_ITEMS,
    faqs: buildCarFaqs('Mahindra XUV700', 3499, 'Automatic & Manual'),
  },
  {
    id: 'kia-carens',
    name: 'Kia Carens',
    category: '7-Seater MPVs & SUVs',
    specs: '7 Seats • Automatic & Manual • Unlimited Kms',
    tagline: 'Modern 3-row family tourer with smooth suspension and airy cabin comfort.',
    hourlyRate: 295,
    prices: { daily: 3499, weekly: 2899, monthly: 2399 },
    image: '/images/fleet-carens.webp',
    gallery: [
      { src: '/images/fleet-carens.webp', alt: 'Kia Carens 7-seater studio view' },
      { src: '/images/customer-delivery-3.webp', alt: 'Kia Carens customer handover in Hyderabad' },
      { src: '/images/service-handover-emerald.jpg', alt: '24/7 key handover at Joy Rides Hyderabad' },
    ],
    specDetails: {
      seats: '7 Seater',
      transmission: 'Automatic & Manual',
      fuelType: 'Diesel / Petrol',
      mileage: '18 km/l',
      kilometerLimit: 'Unlimited Kms',
      pickup: '24/7 Nizampet Hub / Doorstep',
    },
    included: DEFAULT_INCLUDED_ITEMS,
    faqs: buildCarFaqs('Kia Carens', 3499, 'Automatic & Manual'),
  },
  {
    id: 'toyota-innova-crysta',
    name: 'Toyota Innova Crysta',
    category: '7-Seater MPVs & SUVs',
    specs: '7 Seats • Automatic & Manual • Unlimited Kms',
    tagline: 'The gold standard for outstation family trips, corporate travel, and highway comfort.',
    hourlyRate: 299,
    prices: { daily: 3499, weekly: 2949, monthly: 2449 },
    image: '/images/fleet-innova.webp',
    gallery: [
      { src: '/images/fleet-innova.webp', alt: 'Toyota Innova Crysta studio view' },
      { src: '/images/customer-delivery-3.webp', alt: '7-seater handover at Joy Rides Hyderabad' },
      { src: '/images/service-handover-emerald.jpg', alt: 'Joy Rides executive handing keys to customer' },
    ],
    specDetails: {
      seats: '7 Seater',
      transmission: 'Automatic & Manual',
      fuelType: 'Diesel 2.4L',
      mileage: '15 km/l',
      kilometerLimit: 'Unlimited Kms',
      pickup: '24/7 Nizampet Hub / Doorstep',
    },
    included: DEFAULT_INCLUDED_ITEMS,
    faqs: buildCarFaqs('Toyota Innova Crysta', 3499, 'Automatic & Manual'),
  },
  {
    id: 'tempo-traveller',
    name: 'Tempo Traveller',
    category: 'Tempo Traveller',
    specs: '12 Seats • Manual + Driver • Group & Outstation',
    tagline:
      'Chauffeur-driven Tempo Traveller for family weddings, corporate outings, airport transfers, and Telangana & outstation group trips.',
    hourlyRate: 450,
    prices: { daily: 4500, weekly: 4000, monthly: 3500 },
    available: false,
    selfDriveAvailable: false,
    driverAvailable: true,
    driverPrices: { daily: 4500, weekly: 4000, monthly: 3500 },
    image: '/images/fleet-tempo-traveller.webp',
    gallery: [
      {
        src: '/images/fleet-tempo-traveller.webp',
        alt: 'Spacious white Tempo Traveller for chauffeur-driven group travel in Hyderabad',
      },
      {
        src: '/images/service-handover-emerald.jpg',
        alt: 'Joy Rides Hyderabad fleet inspection and customer support team',
      },
    ],
    specDetails: {
      seats: '12 Seater',
      transmission: 'Manual (With Driver)',
      fuelType: 'Diesel',
      mileage: '10–12 km/l',
      kilometerLimit: 'Chauffeur-Driven Package',
      pickup: '24/7 Nizampet Hub / Doorstep',
    },
    included: [
      'Experienced commercial chauffeur included',
      'Pushback seats & high-roof AC cabin',
      '24/7 roadside assistance across Hyderabad',
      'Doorstep & airport pickup available',
      'Clean, sanitised & inspected before departure',
    ],
    faqs: [
      {
        question: 'Is Tempo Traveller available for self-drive?',
        answer:
          'No, our Tempo Traveller is offered exclusively with a professional driver for city, airport, wedding, and outstation group travel.',
      },
      {
        question: 'What is included in the chauffeur-driven rate?',
        answer:
          'Rates vary by trip itinerary, kilometers, and outstation days. Click Book Now or message us on WhatsApp for an instant custom quote.',
      },
    ],
  },
];

export const AVAILABLE_FALLBACK_CARS: CarItem[] = FLEET_CARS.filter((car) => car.available !== false);

export const getCarBySlug = (slug: string): CarItem | undefined =>
  AVAILABLE_FALLBACK_CARS.find((car) => car.id === slug);

export interface HowStep {
  step: string;
  title: string;
  description: string;
  iconKey: 'car' | 'calendar' | 'shield' | 'wallet' | 'key';
}

export const HOW_IT_WORKS_STEPS: HowStep[] = [
  {
    step: 'STEP 01',
    title: 'Choose Your Car',
    description:
      'Pick from 16 well-maintained hatchbacks, compact SUVs, and 7-seaters with unlimited kilometers.',
    iconKey: 'car',
  },
  {
    step: 'STEP 02',
    title: 'Select Plan & Pickup',
    description:
      'Choose hourly, daily (from ₹1,499), weekly, or monthly rentals with 24/7 Nizampet pickup or delivery.',
    iconKey: 'calendar',
  },
  {
    step: 'STEP 03',
    title: 'Fast Digital KYC',
    description:
      'Share your valid Driving License and Aadhaar or Passport on WhatsApp for quick verification.',
    iconKey: 'shield',
  },
  {
    step: 'STEP 04',
    title: 'Transparent Tariff & Deposit',
    description:
      'Confirm your upfront tariff and refundable security deposit with zero surprise add-ons.',
    iconKey: 'wallet',
  },
  {
    step: 'STEP 05',
    title: '24/7 Handover & Drive',
    description:
      'Complete a joint pre-trip photo & fuel check at handover and enjoy unlimited-km drives anytime.',
    iconKey: 'key',
  },
];

export interface Testimonial {
  quote: string;
  name: string;
  meta: string;
}

export const TESTIMONIALS: Testimonial[] = [
  {
    quote:
      'Well-maintained cars and excellent service with reasonable pricing. Unlimited kilometers made our outstation family drive completely stress-free.',
    name: 'Srinivas R.',
    meta: 'Verified Google Review • Nizampet',
  },
  {
    quote:
      'New car, genuine price, and polite staff. The pickup from Mayuri Nagar took only a few minutes and everything was explained clearly upfront.',
    name: 'Praveen K.',
    meta: 'Verified Google Review • Miyapur',
  },
  {
    quote:
      'Picked up a clean automatic hatchback late at night since they are open 24 hours. Smooth documentation and prompt support throughout the trip.',
    name: 'Ananya M.',
    meta: 'Software Engineer • Kukatpally',
  },
  {
    quote:
      'We booked an Ertiga for a weekend trip from Hyderabad. Affordable unlimited-km tariff, spotless cabin, and quick deposit settlement on return.',
    name: 'Harish V.',
    meta: 'Family Traveler • Bachupally',
  },
  {
    quote:
      'Booked a monthly self-drive plan while working near Hitec City. Flexible extensions, reliable car condition, and very responsive staff.',
    name: 'Deepak N.',
    meta: 'Consultant • Kondapur',
  },
];

export interface GalleryItem {
  image: string;
  alt: string;
  sizeClass: 'gm-tall' | 'gm-mid' | 'gm-short';
}

export const GALLERY_ITEMS: GalleryItem[] = [
  {
    image: '/images/gallery-1.webp',
    alt: 'Customer picking up red hatchback at Joy Rides Hyderabad',
    sizeClass: 'gm-tall',
  },
  {
    image: '/images/gallery-2.webp',
    alt: 'Self-drive compact SUV handover in Nizampet',
    sizeClass: 'gm-mid',
  },
  {
    image: '/images/gallery-3.webp',
    alt: 'Red SUV ready for unlimited-km journey from Hyderabad',
    sizeClass: 'gm-tall',
  },
  {
    image: '/images/gallery-7-tempo-traveller.webp',
    alt: 'White Tempo Traveller with driver for group and outstation trips',
    sizeClass: 'gm-short',
  },
  {
    image: '/images/gallery-4.webp',
    alt: 'Customer standing beside grey hatchback at Joy Rides hub',
    sizeClass: 'gm-mid',
  },
  {
    image: '/images/gallery-5.webp',
    alt: 'Dark blue SUV prepared for self-drive delivery in Hyderabad',
    sizeClass: 'gm-tall',
  },
  {
    image: '/images/gallery-6.webp',
    alt: 'Clean blue hatchback ready for pickup at Nizampet-Miyapur Road',
    sizeClass: 'gm-mid',
  },
];

export interface FaqItem {
  question: string;
  answer: string;
}

export const FAQ_ITEMS: FaqItem[] = [
  {
    question: 'Are unlimited kilometers really included on self-drive plans?',
    answer:
      'Yes. Our unlimited-kilometer self-drive plans start from ₹1,499/day on hatchbacks, letting you drive across Hyderabad and outstation routes without per-kilometer surcharges.',
  },
  {
    question: 'What documents are required to rent a car from Joy Rides?',
    answer:
      'You need a valid original Driving License along with an Aadhaar Card or Passport for KYC verification. You can share documents on WhatsApp ahead of pickup to speed up handover.',
  },
  {
    question: 'Are you open 24 hours for pickup and drop-off?',
    answer:
      'Yes, our Nizampet-Miyapur Road hub and customer support operate 24 hours a day for scheduled pickups, late-night returns, and doorstep delivery across Hyderabad.',
  },
  {
    question: 'How do security deposits and vehicle condition checks work?',
    answer:
      'We collect a refundable security deposit upon delivery and share the exact tariff and deposit amount upfront before confirmation. Both parties perform a joint walkaround photo and fuel check at pickup and return so there are no hidden surprises.',
  },
  {
    question: 'Do you offer hourly, daily, weekly, and monthly plans?',
    answer:
      'Yes. Alongside our popular daily (from ₹1,499), weekly, and monthly unlimited-km packages, hourly self-drive slots starting around ₹138/hour are available on select vehicles upon request.',
  },
];
