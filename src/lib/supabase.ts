import { createClient, SupabaseClient } from '@supabase/supabase-js';

export type DiscountType = 'percent' | 'amount';
export type DiscountAppliesTo = 'all' | 'category' | 'car';
export type OfferStatus = 'pending' | 'accepted' | 'rejected';
export type OwnerApplicationStatus = 'pending' | 'approved' | 'rejected';
export type ContactSource = 'booking' | 'offer' | 'owner' | 'optin_page';

export type CarFaqJson = {
  question: string;
  answer: string;
};

export type CarRow = {
  id: string;
  slug: string;
  name: string;
  category: string;
  image_url: string;
  tagline: string;
  gallery_urls: string[];
  seats: number;
  fuel: string;
  fuel_type: string;
  gearbox: string;
  transmission: string;
  mileage: string;
  kilometer_limit: string;
  pickup: string;
  hourly_rate: number;
  price_daily: number;
  price_weekly: number;
  price_monthly: number;
  included: string[];
  faqs: CarFaqJson[];
  available: boolean;
  self_drive_available: boolean;
  driver_available: boolean;
  driver_price_daily: number | null;
  driver_price_weekly: number | null;
  driver_price_monthly: number | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type CarFloorPriceRow = {
  car_id: string;
  min_price_daily: number;
  created_at: string;
  updated_at: string;
};

export type DiscountRow = {
  id: string;
  title: string;
  code: string | null;
  type: DiscountType;
  value: number;
  applies_to: DiscountAppliesTo;
  target: string | null;
  starts_at: string | null;
  ends_at: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
};

export type OfferRow = {
  id: string;
  car_id: string;
  name: string;
  phone: string;
  offered_price: number;
  listed_price: number | null;
  below_floor: boolean;
  admin_note: string;
  coupon_code: string | null;
  start_date: string | null;
  end_date: string | null;
  status: OfferStatus;
  created_at: string;
  updated_at: string;
};

export type OwnerApplicationRow = {
  id: string;
  owner_name: string;
  phone: string;
  car_model: string;
  year: number;
  expected_price: number;
  city: string;
  note: string;
  admin_note: string;
  upload_folder: string | null;
  photo_urls: string[];
  consent: boolean;
  status: OwnerApplicationStatus | string;
  created_at: string;
  updated_at: string;
};

export type ContactRow = {
  id: string;
  name: string;
  phone: string;
  source: string;
  consent: boolean;
  consent_at: string;
  opted_out: boolean;
  optout_requested: boolean;
  optout_requested_at: string | null;
  opted_out_at: string | null;
  created_at: string;
  updated_at: string;
};

export type Database = {
  public: {
    Tables: {
      cars: {
        Row: CarRow;
        Insert: Omit<
          CarRow,
          | 'created_at'
          | 'updated_at'
          | 'driver_available'
          | 'driver_price_daily'
          | 'driver_price_weekly'
          | 'driver_price_monthly'
          | 'self_drive_available'
        > & {
          driver_available?: boolean;
          driver_price_daily?: number | null;
          driver_price_weekly?: number | null;
          driver_price_monthly?: number | null;
          self_drive_available?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Omit<CarRow, 'id'>>;
        Relationships: [];
      };
      car_floor_prices: {
        Row: CarFloorPriceRow;
        Insert: Omit<CarFloorPriceRow, 'created_at' | 'updated_at'> & {
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Omit<CarFloorPriceRow, 'car_id'>>;
        Relationships: [];
      };
      discounts: {
        Row: DiscountRow;
        Insert: Omit<DiscountRow, 'id' | 'created_at' | 'updated_at'> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Omit<DiscountRow, 'id'>>;
        Relationships: [];
      };
      offers: {
        Row: OfferRow;
        Insert: {
          id?: string;
          car_id: string;
          name: string;
          phone: string;
          offered_price: number;
          listed_price?: number | null;
          below_floor?: boolean;
          admin_note?: string;
          coupon_code?: string | null;
          start_date?: string | null;
          end_date?: string | null;
          status?: OfferStatus;
        };
        Update: Partial<Omit<OfferRow, 'id'>>;
        Relationships: [];
      };
      owner_applications: {
        Row: OwnerApplicationRow;
        Insert: {
          id?: string;
          owner_name: string;
          phone: string;
          car_model: string;
          year: number;
          expected_price: number;
          city?: string;
          note?: string;
          admin_note?: string;
          upload_folder?: string | null;
          photo_urls?: string[];
          consent: boolean;
          status?: OwnerApplicationStatus | string;
        };
        Update: Partial<Omit<OwnerApplicationRow, 'id'>>;
        Relationships: [];
      };
      contacts: {
        Row: ContactRow;
        Insert: {
          id?: string;
          name: string;
          phone: string;
          source?: string;
          consent: boolean;
          consent_at?: string;
          opted_out?: boolean;
          optout_requested?: boolean;
          optout_requested_at?: string | null;
          opted_out_at?: string | null;
        };
        Update: Partial<Omit<ContactRow, 'id'>>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      validate_coupon: {
        Args: {
          p_code: string;
          p_car_slug: string;
        };
        Returns: {
          title: string;
          type: DiscountType;
          value: number;
        }[];
      };
      submit_offer: {
        Args: {
          p_car_slug: string;
          p_name: string;
          p_phone: string;
          p_start_date: string;
          p_end_date: string;
          p_offered_price: number;
          p_honeypot?: string;
          p_coupon_code?: string | null;
        };
        Returns: {
          offer_id: string;
          car_name: string;
          listed_price: number;
          offered_price: number;
          start_date: string;
          end_date: string;
        }[];
      };
      submit_owner_application: {
        Args: {
          p_upload_folder: string;
          p_owner_name: string;
          p_phone: string;
          p_car_model: string;
          p_year: number;
          p_expected_price: number;
          p_city: string;
          p_note?: string;
          p_photo_paths?: string[];
          p_consent: boolean;
          p_honeypot?: string;
        };
        Returns: string;
      };
      record_contact: {
        Args: {
          p_name: string;
          p_phone: string;
          p_source: ContactSource;
          p_consent: boolean;
          p_honeypot?: string;
        };
        Returns: undefined;
      };
      request_contact_optout: {
        Args: {
          p_phone: string;
          p_honeypot?: string;
        };
        Returns: undefined;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient<Database> | null = isSupabaseConfigured
  ? createClient<Database>(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;
