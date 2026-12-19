/** Shapes returned by the REST API (mirrors src/lib/server/memories.ts). */
import type { ReactionType } from "./constants";

export interface MemoryDTO {
  id: string;
  title: string;
  description: string;
  latitude: number;
  longitude: number;
  locationPrecision: string;
  address: string | null;
  city: string | null;
  country: string | null;
  countryCode: string | null;
  category: string;
  eventDate: string;
  visibility: string;
  status: string;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  author: { id: string; username: string; displayName: string; avatarUrl: string | null };
  photos: { id: string; url: string; width: number; height: number; alt: string }[];
  reactions: ReactionSummary;
  bookmarked: boolean;
  isOwner: boolean;
}

export interface ReactionSummary {
  counts: Record<ReactionType, number>;
  total: number;
  mine: ReactionType | null;
}

export interface ClientUser {
  id: string;
  username: string;
  displayName: string;
  email: string;
  role: string;
  avatarUrl: string | null;
}

export interface MapPoint {
  id: string;
  lat: number;
  lng: number;
  category: string;
}

export interface GeoResult {
  label: string;
  line1: string | null;
  line2: string | null;
  lat: number;
  lon: number;
  city: string | null;
  country: string | null;
  countryCode: string | null;
  type: string | null;
}
