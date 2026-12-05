import type {
  Amenity,
  Landlord,
  PropertyAvailability,
  PropertyLocation,
  PropertyType,
} from "../db/app-schema";
import type { property } from "../db/app-schema";

export type PropertyRow = typeof property.$inferSelect;
export type PropertyInsert = typeof property.$inferInsert;

const propertyTypes: PropertyType[] = ["Apartment", "Villa", "House"];

const amenityValues: Amenity[] = [
  "Wi-Fi",
  "Parking",
  "Kitchen",
  "Air conditioning",
  "Security",
  "Pool",
  "Gym",
  "Garden",
  "Laundry",
  "Balcony",
  "Fireplace",
  "Pet friendly",
];

const fallbackImages = [
  "/properties/alder-main.jpg",
  "/properties/alder-1.jpg",
  "/properties/alder-2.jpg",
  "/properties/alder-3.jpg",
];

const defaultAmenities: Amenity[] = [
  "Wi-Fi",
  "Parking",
  "Kitchen",
  "Air conditioning",
  "Security",
];

export class PropertyInputError extends Error {}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function text(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function number(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function boolean(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

function stringList(value: unknown): string[] | undefined {
  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter(Boolean);
  }

  if (typeof value === "string") {
    return value
      .split(/\r?\n\r?\n/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return undefined;
}

function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 64);

  return slug || "home";
}

function parseType(value: unknown, fallback: PropertyType): PropertyType {
  return propertyTypes.includes(value as PropertyType)
    ? (value as PropertyType)
    : fallback;
}

function parseAmenities(value: unknown, fallback: Amenity[]): Amenity[] {
  if (!Array.isArray(value)) return fallback;

  const selected = value.filter((item): item is Amenity =>
    amenityValues.includes(item as Amenity),
  );

  return selected.length > 0 ? selected : fallback;
}

function parseLocation(
  value: unknown,
  fallback?: PropertyLocation,
): PropertyLocation {
  const location = asRecord(value);

  return {
    neighborhood:
      text(location.neighborhood) ?? fallback?.neighborhood ?? "Neighborhood",
    city: text(location.city) ?? fallback?.city ?? "City",
    state: text(location.state) ?? fallback?.state ?? "United States",
    address:
      text(location.address) ??
      fallback?.address ??
      [text(location.neighborhood), text(location.city)]
        .filter(Boolean)
        .join(", "),
    lat: number(location.lat) ?? fallback?.lat ?? 0,
    lng: number(location.lng) ?? fallback?.lng ?? 0,
  };
}

function parseLandlord(value: unknown, fallback?: Landlord): Landlord {
  const landlord = asRecord(value);

  return {
    name: text(landlord.name) ?? fallback?.name ?? "Rentora Admin",
    avatar:
      text(landlord.avatar) ?? fallback?.avatar ?? "/avatars/landlord-1.jpg",
    since:
      text(landlord.since) ?? fallback?.since ?? String(new Date().getFullYear()),
    responseTime:
      text(landlord.responseTime) ?? fallback?.responseTime ?? "Within a day",
    verified: boolean(landlord.verified) ?? fallback?.verified ?? true,
    phone: text(landlord.phone) ?? fallback?.phone ?? "",
    email: text(landlord.email) ?? fallback?.email ?? "",
  };
}

function parseAvailability(
  value: unknown,
  fallback?: PropertyAvailability,
): PropertyAvailability {
  const availability = asRecord(value);

  return {
    status:
      availability.status === "Available soon" ||
      availability.status === "Available now"
        ? availability.status
        : fallback?.status ?? "Available now",
    availableFrom:
      text(availability.availableFrom) ??
      fallback?.availableFrom ??
      "Available now",
    minLease: text(availability.minLease) ?? fallback?.minLease ?? "12 months",
  };
}

/**
 * Normalise an admin create/update body into a database record. On update,
 * any omitted field inherits from `existing`, which keeps small edits safe.
 */
export function buildPropertyRecord(
  input: unknown,
  existing?: PropertyRow,
): PropertyInsert {
  const body = asRecord(input);
  const title = text(body.title) ?? existing?.title;

  if (!title) {
    throw new PropertyInputError("A property title is required.");
  }

  const price = number(body.price) ?? existing?.price;
  const beds = number(body.beds) ?? existing?.beds;
  const baths = number(body.baths) ?? existing?.baths;
  const area = number(body.area) ?? existing?.area;

  if (!price || price <= 0) {
    throw new PropertyInputError("Monthly price must be greater than zero.");
  }

  if (!beds || beds <= 0 || !baths || baths <= 0 || !area || area <= 0) {
    throw new PropertyInputError("Beds, baths, and area must be positive.");
  }

  const location = parseLocation(body.location, existing?.location);
  const images = stringList(body.images);
  const description = stringList(body.description);
  const tagline =
    text(body.tagline) ??
    existing?.tagline ??
    `A new home in ${location.city}`;
  const year = new Date().getFullYear();

  return {
    id:
      existing?.id ??
      `${slugify(title)}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    type: parseType(body.type, existing?.type ?? "House"),
    tagline,
    tag: "tag" in body ? text(body.tag) ?? null : existing?.tag ?? "New",
    featured: boolean(body.featured) ?? existing?.featured ?? false,
    location,
    price,
    beds,
    baths,
    area,
    rating: number(body.rating) ?? existing?.rating ?? 5,
    reviews: number(body.reviews) ?? existing?.reviews ?? 0,
    yearBuilt: number(body.yearBuilt) ?? existing?.yearBuilt ?? year,
    images:
      images && images.length > 0
        ? images
        : existing?.images && existing.images.length > 0
          ? existing.images
          : fallbackImages,
    description:
      description && description.length > 0
        ? description
        : existing?.description && existing.description.length > 0
          ? existing.description
          : [
              `${title} is a newly added rental home in ${location.neighborhood}, ${location.city}.`,
              "Contact the Rentora team to arrange a viewing.",
            ],
    amenities: parseAmenities(
      body.amenities,
      existing?.amenities && existing.amenities.length > 0
        ? existing.amenities
        : defaultAmenities,
    ),
    landlord: parseLandlord(body.landlord, existing?.landlord),
    availability: parseAvailability(body.availability, existing?.availability),
  };
}

export function toProperty(row: PropertyRow) {
  return {
    id: row.id,
    title: row.title,
    type: row.type,
    tagline: row.tagline,
    tag: row.tag ?? undefined,
    featured: row.featured,
    location: row.location,
    price: row.price,
    beds: row.beds,
    baths: row.baths,
    area: row.area,
    rating: row.rating,
    reviews: row.reviews,
    yearBuilt: row.yearBuilt,
    images: row.images,
    description: row.description,
    amenities: row.amenities,
    landlord: row.landlord,
    availability: row.availability,
  };
}
