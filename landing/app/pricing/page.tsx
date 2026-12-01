import type { Metadata } from "next";
import { PricingSection } from "@/components/PricingSection";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Start free. Upgrade when you need AI auto-fix and more — Markloop plans for every loop.",
  alternates: { canonical: "/pricing" },
};

export default function PricingPage() {
  return (
    <main>
      <PricingSection />
    </main>
  );
}
