import { describe, expect, it } from "vitest";
import {
  DEMO_PARTICIPANTS,
  HealthResponseSchema,
  LatitudeSchema,
  LongitudeSchema,
  ParticipantSchema,
  PreferenceInputSchema,
  RoomIdSchema,
  RoomStateSchema,
  VenueSchema,
} from "../src";

describe("@middleground/shared schemas", () => {
  it("validates latitude and longitude bounds", () => {
    expect(LatitudeSchema.safeParse(12.9716).success).toBe(true);
    expect(LatitudeSchema.safeParse(95).success).toBe(false);
    expect(LatitudeSchema.safeParse(-91).success).toBe(false);

    expect(LongitudeSchema.safeParse(77.5946).success).toBe(true);
    expect(LongitudeSchema.safeParse(181).success).toBe(false);
    expect(LongitudeSchema.safeParse(-181).success).toBe(false);
  });

  it("validates all Bengaluru demo participants", () => {
    for (const participant of DEMO_PARTICIPANTS) {
      expect(ParticipantSchema.safeParse(participant).success).toBe(true);
    }
  });

  it("rejects invalid participant ids and room ids", () => {
    expect(
      ParticipantSchema.safeParse({
        ...DEMO_PARTICIPANTS[0],
        id: "invalid id with spaces!",
      }).success
    ).toBe(false);

    expect(RoomIdSchema.safeParse("ab").success).toBe(false);
    expect(RoomIdSchema.safeParse("BLR-2026").success).toBe(true);
  });

  it("validates venue, preference input, health response, and room state", () => {
    const venueResult = VenueSchema.safeParse({
      id: "venue-1",
      name: "Demo Cafe",
      lat: 12.97,
      lng: 77.6,
      category: "cafe",
      tags: ["coffee", "quiet"],
      address: null,
      priceLevel: 2,
      dataSource: "demo",
    });
    expect(venueResult.success).toBe(true);

    expect(
      PreferenceInputSchema.safeParse({
        participantId: "demo-a",
        rawConstraint: "Vegetarian, quiet place under ₹500",
      }).success
    ).toBe(true);

    expect(
      HealthResponseSchema.safeParse({
        status: "ok",
        service: "middleground-api",
        timestamp: Date.now(),
      }).success
    ).toBe(true);

    expect(
      RoomStateSchema.safeParse({
        id: "ROOM-1234",
        users: [...DEMO_PARTICIPANTS],
        venues: [],
        vetoedIds: [],
        status: "idle",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }).success
    ).toBe(true);
  });
});
