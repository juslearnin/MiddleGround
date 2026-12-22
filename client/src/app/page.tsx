"use client";

import { useState } from "react";
import { LandingNavbar } from "@/components/LandingNavbar";
import { HeroSection } from "@/features/landing/HeroSection";
import { LandingSections } from "@/features/landing/LandingSections";
import { RoomAccessModal, type RoomModalMode } from "@/features/rooms/RoomAccessModal";

export default function HomePage() {
  const [modalMode, setModalMode] = useState<RoomModalMode>(null);

  return (
    <div className="min-h-screen">
      <LandingNavbar onCreateRoom={() => setModalMode("create")} />
      <main>
        <HeroSection
          onCreateRoom={() => setModalMode("create")}
          onJoinRoom={() => setModalMode("join")}
        />
        <LandingSections onCreateRoom={() => setModalMode("create")} />
      </main>
      <RoomAccessModal
        mode={modalMode}
        onClose={() => setModalMode(null)}
        onSwitchMode={(next) => setModalMode(next)}
      />
    </div>
  );
}
