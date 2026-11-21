import { BuyerConsultation } from "@/components/home/BuyerConsultation";
import { FeaturedProperties } from "@/components/home/FeaturedProperties";
import { Hero } from "@/components/home/Hero";
import { PopularLocations } from "@/components/home/PopularLocations";
import { WhyPunya } from "@/components/home/WhyPunya";
import { getEnv } from "@/server/config/env";
import { getListingService } from "@/server/listings/listing-service";
import { getSiteSettings } from "@/server/settings/site-settings";

export default async function HomePage() {
  const [settings, featured] = await Promise.all([
    getSiteSettings(),
    getListingService().getFeatured(6),
  ]);
  const showPlaceholders = getEnv().APP_MODE === "development";
  return (
    <>
      <Hero settings={settings} />
      <PopularLocations markets={settings.markets} />
      <FeaturedProperties listings={featured} />
      <WhyPunya settings={settings} showPlaceholders={showPlaceholders} />
      <BuyerConsultation settings={settings} />
    </>
  );
}
