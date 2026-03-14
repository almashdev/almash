import { Navigation } from "@/components/navigation";
import { HeroSection } from "@/components/sections/hero";
import { BusinessGrid } from "@/components/sections/business-grid";
import { StorySection } from "@/components/sections/story";
import { TimelineSection } from "@/components/sections/timeline";
import { PhilosophySection } from "@/components/sections/philosophy";
import { Footer } from "@/components/footer";

export default function HomePage() {
  return (
    <main>
      <Navigation />
      <HeroSection />
      <BusinessGrid />
      <StorySection />
      <TimelineSection />
      <PhilosophySection />
      <Footer />
    </main>
  );
}
