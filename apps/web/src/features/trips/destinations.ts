export interface Destination {
  name: string;
  lat: number;
  lng: number;
}

export const DESTINATIONS: Destination[] = [
  { name: 'Lisbon, Portugal', lat: 38.7223, lng: -9.1393 },
  { name: 'Porto, Portugal', lat: 41.1579, lng: -8.6291 },
  { name: 'Barcelona, Spain', lat: 41.3874, lng: 2.1686 },
  { name: 'Paris, France', lat: 48.8566, lng: 2.3522 },
  { name: 'Rome, Italy', lat: 41.9028, lng: 12.4964 },
  { name: 'Istanbul, Turkey', lat: 41.0082, lng: 28.9784 },
  { name: 'Reykjavik, Iceland', lat: 64.1466, lng: -21.9426 },
  { name: 'Goa, India', lat: 15.2993, lng: 74.124 },
  { name: 'Manali, India', lat: 32.2396, lng: 77.1887 },
  { name: 'Jaipur, India', lat: 26.9124, lng: 75.7873 },
  { name: 'Kathmandu, Nepal', lat: 27.7172, lng: 85.324 },
  { name: 'Bangkok, Thailand', lat: 13.7563, lng: 100.5018 },
  { name: 'Bali (Denpasar), Indonesia', lat: -8.6705, lng: 115.2126 },
  { name: 'Tokyo, Japan', lat: 35.6762, lng: 139.6503 },
  { name: 'Cape Town, South Africa', lat: -33.9249, lng: 18.4241 },
  { name: 'New York, USA', lat: 40.7128, lng: -74.006 },
];