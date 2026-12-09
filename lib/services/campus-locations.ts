import type { CampusLocationId } from '@/lib/types/domain';

export interface CampusLocation {
  id: CampusLocationId;
  name: string;
  zone: 'academic' | 'social' | 'athletics' | 'transit';
  /** Approximate campus grid coordinates in meters for deterministic proximity scoring. */
  x: number;
  y: number;
  nearestDesk: string;
}

export const CAMPUS_LOCATIONS: readonly CampusLocation[] = [
  {
    id: 'main-library',
    name: 'Main Library (2nd Floor Study Hall)',
    zone: 'academic',
    x: 200,
    y: 220,
    nearestDesk: 'Main Library Security & Lost-Item Desk (Lobby)',
  },
  {
    id: 'student-union',
    name: 'Student Union Food Court',
    zone: 'social',
    x: 320,
    y: 260,
    nearestDesk: 'Student Union Info Desk (Ground Floor)',
  },
  {
    id: 'engineering-hall',
    name: 'Engineering Hall Atrium',
    zone: 'academic',
    x: 120,
    y: 160,
    nearestDesk: 'Engineering Reception Desk (Room 101)',
  },
  {
    id: 'science-complex',
    name: 'Science Complex Lab Wing',
    zone: 'academic',
    x: 150,
    y: 290,
    nearestDesk: 'Science Building Safety Office (Suite 104)',
  },
  {
    id: 'sports-center',
    name: 'Campus Recreation & Sports Center',
    zone: 'athletics',
    x: 540,
    y: 410,
    nearestDesk: 'Recreation Center Front Counter',
  },
  {
    id: 'north-quad',
    name: 'North Quad Lawn',
    zone: 'social',
    x: 260,
    y: 180,
    nearestDesk: 'Campus Safety Kiosk (North Quad)',
  },
  {
    id: 'campus-cafe',
    name: 'Bean & Bytes Campus Café',
    zone: 'social',
    x: 290,
    y: 240,
    nearestDesk: 'Student Union Info Desk (Ground Floor)',
  },
  {
    id: 'parking-deck',
    name: 'West Parking Deck (Level 2)',
    zone: 'transit',
    x: 60,
    y: 350,
    nearestDesk: 'Campus Transit & Parking Office',
  },
  {
    id: 'auditorium',
    name: 'Performing Arts Auditorium',
    zone: 'social',
    x: 410,
    y: 200,
    nearestDesk: 'Auditorium Box Office & Lost-Item Window',
  },
  {
    id: 'transit-hub',
    name: 'Campus Bus & Shuttle Hub',
    zone: 'transit',
    x: 460,
    y: 320,
    nearestDesk: 'Campus Transit & Parking Office',
  },
] as const;

export const CAMPUS_LOCATION_MAP: Record<CampusLocationId, CampusLocation> =
  CAMPUS_LOCATIONS.reduce(
    (acc, loc) => {
      acc[loc.id] = loc;
      return acc;
    },
    {} as Record<CampusLocationId, CampusLocation>
  );

export function getLocationLabel(id: CampusLocationId): string {
  return CAMPUS_LOCATION_MAP[id]?.name ?? id;
}
