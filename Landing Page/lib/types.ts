export type UserRole =
  | 'user'
  | 'owner'
  | 'pemilik'
  | 'moderator'
  | 'admin'
  | 'developer'
  | 'super_admin'
  | string;

export interface SessionUser {
  id: string;
  email: string;
  nama: string;
  role: UserRole;
  available_roles?: string[];
  no_hp?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
  is_active?: boolean;
  verification_status?: string | null;
  catatan_revisi?: string | null;
  auth_provider?: string | null;
  created_at?: string | null;
}

export interface KostOwnerSummary {
  id: string;
  nama?: string | null;
  name?: string | null;
  email?: string | null;
  role?: string | null;
  no_hp?: string | null;
  avatar_url?: string | null;
  created_at?: string | null;
  is_active?: boolean;
}

export interface KostRoom {
  id?: number;
  kost_id?: number;
  name?: string;
  room_type?: string | null;
  price: number;
  status: string;
  created_at?: string | null;
}

export interface KostItem {
  id: number;
  owner_id?: number;
  name: string;
  nama_kost?: string;
  address?: string | null;
  alamat?: string | null;
  description?: string | null;
  deskripsi?: string | null;
  no_whatsapp?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  status?: string | null;
  verification_status?: string | null;
  province?: string | null;
  provinsi?: string | null;
  city?: string | null;
  kota?: string | null;
  district?: string | null;
  kecamatan?: string | null;
  village?: string | null;
  kelurahan?: string | null;
  total_kamar?: number | null;
  kamar_tersedia?: number | null;
  thumbnail_url?: string | null;
  image_urls?: string[] | null;
  facilities?: unknown;
  fasilitas?: unknown;
  top_facilities?: string[];
  gender_type?: string | null;
  tipe_kost?: string | null;
  price?: number | null;
  harga?: number | null;
  price_min?: number | null;
  price_max?: number | null;
  rating_avg?: number | null;
  rating_count?: number | null;
  rooms?: KostRoom[];
  owner?: KostOwnerSummary | null;
  created_at?: string | null;
  updated_at?: string | null;
  match_score?: number;
  campus_distance_km?: number;
}

export interface ReviewItem {
  id: number;
  kost_id: number;
  user_id?: number;
  nama_user?: string | null;
  kost_name?: string | null;
  rating: number;
  komentar?: string | null;
  created_at?: string | null;
  is_verified_resident?: boolean;
  is_verified_stay?: boolean;
  cleanliness_rating?: number | null;
  safety_rating?: number | null;
  accuracy_rating?: number | null;
  owner_response_rating?: number | null;
  owner_trust_score?: number | null;
  owner_verified_review_count?: number | null;
  owner_trust_label?: string | null;
}

export interface InvoiceItem {
  id: number;
  booking_id?: number | null;
  kost_id: number;
  room_id?: number | null;
  pencari_id: number;
  owner_id: number;
  invoice_number: string;
  amount: number;
  due_date?: string | null;
  payment_method?: string | null;
  payment_proof_url?: string | null;
  payment_note?: string | null;
  status: string;
  paid_at?: string | null;
  created_at?: string | null;
  nama_kost?: string | null;
  nama_kamar?: string | null;
  nama_pencari?: string | null;
}

export interface BookingItem {
  id: number;
  kost_id: number;
  room_id?: number | null;
  pencari_id: number;
  owner_id: number;
  check_in_date: string;
  duration_months: number;
  monthly_price: number;
  deposit_amount: number;
  total_amount: number;
  status: string;
  notes?: string | null;
  owner_note?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  nama_kost?: string | null;
  nama_kamar?: string | null;
  nama_pencari?: string | null;
  telepon_pencari?: string | null;
  viewer_role?: 'seeker' | 'owner';
  invoice?: InvoiceItem | null;
}

export interface SurveyItem {
  id: number;
  kost_id: number;
  pencari_id: number;
  owner_id: number;
  jadwal: string;
  catatan?: string | null;
  status: string;
  alasan?: string | null;
  created_at?: string | null;
  nama_kost?: string | null;
  viewer_role?: 'seeker' | 'owner';
  slot_id?: number | null;
  qr_token?: string | null;
  qr_issued_at?: string | null;
  checked_in_at?: string | null;
}

export interface LeaseRenewalItem {
  id: number;
  contract_id: number;
  booking_id: number;
  requested_by: number;
  action_type: 'EXTEND' | 'CHECKOUT';
  additional_months: number;
  requested_end_date?: string | null;
  notes?: string | null;
  status: string;
  owner_note?: string | null;
  decided_at?: string | null;
  created_at?: string | null;
}

export interface LeaseContractItem {
  id: number;
  booking_id: number;
  tenant_id?: number | null;
  kost_id: number;
  room_id?: number | null;
  pencari_id: number;
  owner_id: number;
  contract_number: string;
  start_date: string;
  end_date: string;
  duration_months: number;
  monthly_price: number;
  deposit_amount: number;
  rules_snapshot?: string[];
  custom_terms?: string | null;
  owner_signed_at?: string | null;
  owner_signature_name?: string | null;
  tenant_signed_at?: string | null;
  tenant_signature_data?: string | null;
  document_hash?: string | null;
  status: string;
  reminder_h7_sent_at?: string | null;
  reminder_h3_sent_at?: string | null;
  kost_name?: string | null;
  kost_address?: string | null;
  room_name?: string | null;
  room_type?: string | null;
  tenant_name?: string | null;
  tenant_phone?: string | null;
  owner_name?: string | null;
  owner_phone?: string | null;
  viewer_role?: 'seeker' | 'owner';
  days_remaining?: number | null;
  due_stage?: 'H-7' | 'H-3' | 'LEWAT' | null;
  renewals?: LeaseRenewalItem[];
}

export interface SurveySlotItem {
  id: number;
  owner_id: number;
  kost_id: number;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface ChatThread {
  id: number;
  kost_id: number;
  user_id: number;
  owner_id: number;
  last_message?: string | null;
  last_message_at?: string | null;
  created_at?: string | null;
  pencari_name?: string | null;
  pencari_email?: string | null;
  owner_name?: string | null;
  owner_email?: string | null;
  pencari_avatar_url?: string | null;
  owner_avatar_url?: string | null;
  nama_kost?: string | null;
  thumbnail_url?: string | null;
  unread_count?: number | null;
}

export interface ChatMessage {
  id: number;
  chat_id: number;
  sender_id: number;
  message: string;
  is_read: boolean;
  created_at?: string | null;
}

export interface NotificationItem {
  id: number;
  user_id: number;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  data?: Record<string, unknown> | null;
  created_at?: string | null;
}

export interface RoommatePost {
  id: string;
  user_id?: number;
  name: string;
  campus: string;
  faculty?: string | null;
  gender: 'PUTRA' | 'PUTRI';
  budget: number;
  target_area: string;
  room_type?: string | null;
  description: string;
  contact_whatsapp: string;
  sleep_schedule?: 'EARLY' | 'FLEXIBLE' | 'NIGHT' | null;
  cleanliness_level?: number | null;
  smoking_preference?: 'NO_SMOKING' | 'OUTDOOR_ONLY' | 'FLEXIBLE' | null;
  guest_preference?: 'RARELY' | 'WITH_NOTICE' | 'FLEXIBLE' | null;
  is_available?: boolean;
  created_at?: string | null;
}

export interface RoommateGroup {
  id: number;
  name: string;
  invite_code: string;
  target_area?: string | null;
  monthly_rent_estimate: number;
  max_members: number;
  member_count: number;
  estimated_share_per_member: number;
  status: 'OPEN' | 'FULL' | 'CLOSED';
  my_role?: 'CAPTAIN' | 'MEMBER';
}

// Feature E (Iqbal): Utility Fee Components, Invoice Line Items & Living Cost Calculator
export type FeeCategory =
  | 'LISTRIK'
  | 'AIR'
  | 'WIFI'
  | 'KEBERSIHAN'
  | 'PARKIR'
  | 'KEAMANAN'
  | 'LAINNYA';

export type FeeBillingType = 'FIXED_MONTHLY' | 'INCLUDED' | 'USAGE_ESTIMATE' | 'ONE_TIME';

export interface KostFeeComponent {
  id: number;
  kost_id: number;
  name: string;
  category: FeeCategory;
  billing_type: FeeBillingType;
  amount: number;
  unit_label?: string | null;
  is_mandatory: boolean;
  is_active: boolean;
  notes?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface KostFeeSummary {
  total_components: number;
  included_count: number;
  mandatory_monthly_total: number;
  optional_monthly_total: number;
  one_time_total: number;
}

export type InvoiceLineItemType = 'BASE_RENT' | 'DEPOSIT' | 'UTILITY' | 'DISCOUNT' | 'OTHER';

export interface InvoiceLineItem {
  id?: number;
  invoice_id?: number;
  fee_component_id?: number | null;
  item_type: InvoiceLineItemType;
  description: string;
  quantity: number;
  unit_price: number;
  amount: number;
  notes?: string | null;
}

export interface InvoiceLineItemsResponse {
  invoice_id: number;
  invoice_number?: string | null;
  invoice_status?: string | null;
  is_legacy_invoice: boolean;
  subtotal: number;
  voucher_code?: string | null;
  discount_amount: number;
  invoice_amount: number;
  data: InvoiceLineItem[];
}

export type TransportMode = 'JALAN_KAKI' | 'MOTOR' | 'OJOL' | 'TRANS_METRO';

export interface LivingCostBreakdownItem {
  key: string;
  label: string;
  category: string;
  billing_type: string;
  amount: number;
  note?: string;
}

export interface LivingCostCalculation {
  kost_id: number;
  kost_name?: string | null;
  room_id?: number | null;
  base_rent: number;
  mandatory_fees_total: number;
  optional_fees_total: number;
  one_time_fees_total: number;
  campus_code?: string | null;
  campus_name?: string | null;
  campus_distance_km?: number | null;
  transport_mode: TransportMode;
  commute_days_per_month: number;
  estimated_transport_monthly: number;
  extra_monthly_budget: number;
  total_monthly_living_cost: number;
  first_month_total_estimate: number;
  breakdown: LivingCostBreakdownItem[];
}

// Feature J (Iqbal): Environment Indicators, Trans Metro Pekanbaru Stops & Nearby Landmarks
export type LandmarkCategory =
  | 'HALTE_TMP'
  | 'KAMPUS'
  | 'KESEHATAN'
  | 'MINIMARKET'
  | 'IBADAH'
  | 'LAUNDRY'
  | 'KULINER'
  | 'FASILITAS_UMUM';

export interface AreaLandmarkItem {
  id: number;
  code: string;
  name: string;
  category: LandmarkCategory;
  corridor_info?: string | null;
  address?: string | null;
  district?: string | null;
  city?: string | null;
  latitude: number;
  longitude: number;
  is_active?: boolean;
}

export interface NearbyLandmarkItem {
  landmark_id: number;
  code?: string | null;
  name: string;
  category: LandmarkCategory;
  corridor_info?: string | null;
  address?: string | null;
  district?: string | null;
  city?: string | null;
  latitude: number;
  longitude: number;
  distance_km: number;
  walking_minutes: number;
  driving_minutes: number;
}

export interface EnvironmentBadgeItem {
  key: string;
  label: string;
  tone: string;
  detail: string;
}

export interface KostEnvironmentData {
  kost_id: number;
  kost_name?: string | null;
  coordinates_available: boolean;
  radius_km: number;
  environment_score: number;
  environment_label: string;
  badges: EnvironmentBadgeItem[];
  nearest_tmp_stops: NearbyLandmarkItem[];
  nearby_landmarks: NearbyLandmarkItem[];
  summary_by_category: Record<
    string,
    { count: number; nearest_name: string; nearest_distance_km: number }
  >;
  data_source: string;
}

export type StoryCategory = 'SEHARI_HARI' | 'INFO_SEKITAR' | 'TIPS_KOST' | 'CURHAT';

export interface CommunityStoryItem {
  id: number;
  user_id: number;
  kost_id?: number | null;
  kost_name?: string | null;
  category: StoryCategory;
  area_tag?: string | null;
  content: string;
  image_url?: string | null;
  likes_count: number;
  comments_count: number;
  is_liked_by_me: boolean;
  is_owner: boolean;
  author_name: string;
  author_avatar_url?: string | null;
  author_role?: string;
  created_at: string;
  updated_at?: string;
}

export interface StoryCommentItem {
  id: number;
  story_id: number;
  user_id: number;
  author_name: string;
  author_avatar_url?: string | null;
  is_owner: boolean;
  content: string;
  created_at: string;
}
