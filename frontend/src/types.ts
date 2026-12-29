export type Role = "student" | "admin";
export type ItemType = "LOST" | "FOUND";
export type ItemStatus = "PENDING" | "ACTIVE" | "RESOLVED" | "EXPIRED" | "REJECTED";
export type EmbeddingStatus = "pending" | "ready" | "failed";
export type ClaimStatus = "PENDING" | "VERIFIED" | "REJECTED" | "LOCKED";
export type ClaimCodeStatus = "ISSUED" | "USED" | "EXPIRED";

export interface User {
  id: number;
  student_no: string;
  nickname: string;
  role: Role;
  avatar_color: string;
  created_at?: string | null;
}

export interface AuthPayload {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: User;
}

export interface Owner {
  id: number;
  nickname: string;
  avatar_color: string;
}

export interface ItemImage {
  id: number;
  url: string;
  thumb_url: string;
  width: number;
  height: number;
  order: number;
}

export interface SecretQuestion {
  id: number;
  question_text: string;
  order: number;
}

export interface Item {
  id: number;
  type: ItemType;
  title: string;
  description: string;
  category: string;
  colors: string[];
  location_name: string;
  location_lat: number;
  location_lng: number;
  occurred_at: string;
  status: ItemStatus;
  embedding_status: EmbeddingStatus;
  created_at: string;
  updated_at: string;
  owner: Owner;
  images: ItemImage[];
}

export interface ItemDetail extends Item {
  secret_questions: SecretQuestion[];
  claim_count: number;
  can_claim: boolean;
  my_claim: {
    id: number;
    status: ClaimStatus;
    attempt_count: number;
    cooldown_until: string | null;
    verified_at: string | null;
  } | null;
  my_claim_code: {
    code: string;
    status: ClaimCodeStatus;
    issued_at: string | null;
    used_at: string | null;
  } | null;
}

export interface Pagination {
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
}

export interface ItemList {
  items: Item[];
  pagination: Pagination;
}

export interface MatchScores {
  total: number;
  text: number | null;
  image: number | null;
  struct: number | null;
}

export interface MatchBreakdown {
  category: number | null;
  color: number | null;
  location: number | null;
  time: number | null;
}

export interface MatchResult {
  item: Item;
  scores: MatchScores;
  breakdown: MatchBreakdown;
  reasons: string[];
  distance_m: number | null;
  time_delta_hours: number | null;
}

export interface MatchResponse {
  query_type: "TEXT" | "IMAGE";
  query_text: string | null;
  total: number;
  matches: MatchResult[];
  degraded_channels: string[];
  unavailable_channels: string[];
  suggestions: string[];
  weights: Record<string, number>;
}

export interface MatchFilters {
  category?: string | null;
  colors?: string[];
  item_type?: ItemType;
  time_window_hours?: number | null;
  lat?: number | null;
  lng?: number | null;
  radius_m?: number | null;
  occurred_at?: string | null;
}

export interface ClaimCodeInfo {
  code: string;
  status: ClaimCodeStatus;
  issued_at: string | null;
  used_at: string | null;
}

export interface ClaimBrief {
  id: number;
  item_id: number;
  item_title: string;
  item_type: ItemType;
  item_status: ItemStatus;
  claimant_id: number;
  claimant_nickname: string;
  status: ClaimStatus;
  attempt_count: number;
  cooldown_until: string | null;
  verified_at: string | null;
  created_at: string | null;
  questions_count: number;
  required_correct: number;
  code: ClaimCodeInfo | null;
  cover_url: string | null;
  role?: "claimant" | "owner";
}

export interface ClaimCodeCard extends ClaimCodeInfo {
  claim_id: number;
  item_id: number;
  item_title: string;
  cover_url: string | null;
  role: "claimant" | "owner";
  can_confirm: boolean;
}

export interface MyClaims {
  claims: ClaimBrief[];
  codes: ClaimCodeCard[];
  pagination: Pagination;
}

export interface ClaimVerifyResult {
  passed: boolean;
  message: string;
  claim_id: number;
  status: ClaimStatus;
  correct_count: number | null;
  total_questions: number;
  required_correct: number;
  attempts_left: number;
  cooldown_until: string | null;
  claim_code: string | null;
}

export interface MessageItem {
  id: number;
  type: string;
  title: string;
  content: string;
  related_item_id: number | null;
  is_read: boolean;
  created_at: string;
}

export interface MessageList {
  items: MessageItem[];
  unread: number;
  total: number;
  page: number;
  page_size: number;
}

export interface AdminStats {
  total_items: number;
  published_last_7d: number;
  pending_review: number;
  resolved_items: number;
  claim_request_count: number;
  match_rate: number;
  verification_pass_rate: number;
  pending_reports: number;
  category_distribution: { name: string; value: number }[];
  trend: { date: string; items: number; claims: number }[];
  status_distribution: { name: string; value: number }[];
  embedding_failed: number;
}

export interface ReportItem {
  id: number;
  item_id: number;
  item_title: string;
  reporter_nickname: string;
  reason: string;
  status: string;
  created_at: string;
}

export interface HealthInfo {
  status: string;
  version: string;
  models: {
    text_model: string;
    image_model: string;
    text_loaded: boolean;
    image_loaded: boolean;
    vector_backend: string;
    ocr: string;
    heavy_models_enabled: boolean;
    load_error: string | null;
  };
  database: { users: number; items: number; claims: number };
  ocr: string;
}

export interface Poi {
  name: string;
  lat: number;
  lng: number;
}
