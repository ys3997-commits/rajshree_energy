import { Suspense } from "react";
import {
  HomeAboveFold,
  HomeChartsSection,
  HomePageHeader,
  HomeQuickActionsSection,
  HomeSectionFallback,
  HomeStockListsSection,
} from "../HomeSections";

export default function HomePage() {
  return (
    <div className="home">
      <HomePageHeader />

      <div className="home-block">
        <Suspense fallback={<HomeSectionFallback label="Loading key information" />}>
          <HomeAboveFold />
        </Suspense>
      </div>

      <div className="home-block">
        <div className="home-block-head">
          <div>
            <h2 className="home-block-title">Quick actions</h2>
          </div>
        </div>
        <Suspense fallback={<HomeSectionFallback label="Loading quick links" />}>
          <HomeQuickActionsSection />
        </Suspense>
      </div>

      <div className="home-block">
        <div className="home-block-head">
          <div>
            <h2 className="home-block-title">Performance</h2>
          </div>
        </div>
        <Suspense fallback={<HomeSectionFallback label="Loading charts" />}>
          <HomeChartsSection />
        </Suspense>
      </div>

      <div className="home-block">
        <div className="home-block-head">
          <div>
            <h2 className="home-block-title">Stock & buyers</h2>
          </div>
        </div>
        <Suspense fallback={<HomeSectionFallback label="Loading stock lists" />}>
          <HomeStockListsSection />
        </Suspense>
      </div>
    </div>
  );
}
