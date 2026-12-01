import WorkConveyer from "@/components/works/list";
import { ImagesProvider } from "@/contexts/imagesContext";
import { TechsProvider } from "@/contexts/techsContext";
import { WorksProvider } from "@/contexts/worksContext";
import Navigation from "@/components/public/navigation";
import HeroSection from "@/components/hero/section";
import { SelectingCubeContextProvider } from "@/contexts/selectingCubeContext";
import { Metadata } from "next";
import HomeSearchWindow from "@/components/works/homeSearchWindow";
import ProfileSection from "@/components/profile/section";
import { getPublicBlogArticles } from "@/lib/blogs/publicApi";
import {
  getPublicImages,
  getPublicTechStacks,
  getPublicWorks,
} from "@/lib/works/publicApi";
import { LatestBlogArticlesProvider } from "@/contexts/latestBlogArticlesContext";
import LatestArticleSection from "@/components/blogs/latestArticleSection";

export const metadata: Metadata = {
  title: { absolute: "isirmt - 色彩と体験 | 入本聖也" },
  description: "isirmtのポートフォリオサイト。制作物を掲載しています。",
  openGraph: {
    url: "/",
    type: "website",
    siteName: "入本聖也 - isirmt",
    description: "isirmtのポートフォリオサイト。制作物を掲載しています。",
    title: "isirmt - 色彩と体験 | 入本聖也",
    images: {
      url: "/opengraph-image.png",
      width: 1200,
      height: 630,
    },
  },
  twitter: {
    card: "summary_large_image",
    creator: "@isirmt",
    site: "@isirmt",
    title: "isirmt - 色彩と体験 | 入本聖也",
  },
  alternates: {
    canonical: "/",
  },
};

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{
    privacy?: string | string[];
    work?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const isPrivacy = "privacy" in params;
  const initialWorkId =
    typeof params.work === "string" ? params.work : undefined;
  const [latestArticles, works, techs, images] = await Promise.all([
    getPublicBlogArticles(5),
    getPublicWorks(),
    getPublicTechStacks(),
    getPublicImages(),
  ]);

  return (
    <main>
      <ImagesProvider initialImages={images}>
        <WorksProvider initialWorks={works}>
          <TechsProvider initialTechs={techs}>
            <SelectingCubeContextProvider>
              <LatestBlogArticlesProvider articles={latestArticles}>
                <HomeSearchWindow initialWorkId={initialWorkId} />
                <section
                  aria-label="top-view"
                  className="relative h-svh w-full overflow-hidden bg-[repeating-linear-gradient(0deg,#c6f4ff,#c6f4ff_4rem,#d8f6fe_4rem,#d8f6fe_8rem)]"
                >
                  <div className="animate-spin-reverse absolute right-4 bottom-4 size-34 bg-[url('/windmill.svg')] opacity-50 [animation-duration:10s]" />
                  <HeroSection />
                </section>
                <Navigation />
                <ProfileSection isPrivacy={isPrivacy} />
                <LatestArticleSection />
                <section
                  id="works-display"
                  aria-label="works-display"
                  className="relative w-full"
                >
                  <WorkConveyer />
                </section>
              </LatestBlogArticlesProvider>
            </SelectingCubeContextProvider>
          </TechsProvider>
        </WorksProvider>
      </ImagesProvider>
    </main>
  );
}
