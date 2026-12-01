"use client";

import { Hero } from "@/components/Hero";
import { Trusted } from "@/components/Trusted";
import { LiveCanvas } from "@/components/LiveCanvas";
import { Loop } from "@/components/Loop";
import { Showcase } from "@/components/Showcase";
import { Features } from "@/components/Features";
import { Stats } from "@/components/Stats";
import { CTA } from "@/components/CTA";

export default function Home() {
  return (
    <main>
      <Hero />
      <Trusted />
      <LiveCanvas />
      <Loop />
      <Showcase />
      <Features />
      <Stats />
      <CTA />
    </main>
  );
}
