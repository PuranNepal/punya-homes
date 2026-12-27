import { BuyerConsultation } from "@/components/home/BuyerConsultation";
import { FeaturedProperties } from "@/components/home/FeaturedProperties";
import { Hero } from "@/components/home/Hero";
import { PopularLocations } from "@/components/home/PopularLocations";
import { WhyPunya } from "@/components/home/WhyPunya";
import { getEnv } from "@/server/config/env";
import type { Listing } from "@/domain/listing";
import { getListingService } from "@/server/listings/listing-service";
import { DemoDataUnavailableError } from "@/server/listings/mock/demo-source";
import { getSiteSettings } from "@/server/settings/settings-store";

/** Featured homes; an empty list (not a crash) when demo data is unavailable. */
async function loadFeatured(): Promise<Listing[]> {
  try {
    return await getListingService().getFeatured(6);
  } catch (error) {
    if (error instanceof DemoDataUnavailableError) {
      console.warn(`[home] ${error.message}`);
      return [];
    }
    throw error;
  }
}

export default async function HomePage() {
  const [settings, featured] = await Promise.all([getSiteSettings(), loadFeatured()]);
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
