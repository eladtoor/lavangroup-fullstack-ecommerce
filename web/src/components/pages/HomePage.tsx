"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { useAppSelector, useAppDispatch } from "@/lib/redux/hooks";
import { maybeFetchProducts } from "@/lib/redux/actions/productActions";
import { maybeFetchCategories } from "@/lib/redux/actions/categoryActions";
import { FiShoppingCart } from "react-icons/fi";
import HeroStats from "@/components/HeroStats";
import MinimumOrderBox from "@/components/MinimumOrderBox";
import Link from "next/link";
import { buildCategoryUrl } from "@/lib/category-slugs";

// Quick-order shortcuts: one per material group (the groups the minimum order is set by).
const QUICK_ORDER_GROUPS = [
  { label: "צבעים ומוצרים נלווים", category: "צבעים לקירות פנים" },
  { label: "אבקות: דבקים וטיח", category: "חומרי בנייה" },
  { label: "גבס ומסלולים", category: "מוצרי גבס" },
];

// Code split non-critical components to reduce initial bundle size
// These components are below the fold and can be loaded lazily
const Category = dynamic(() => import("@/components/Category"), {
  ssr: true, // Important for SEO
});
const CarouselWrapper = dynamic(() => import("@/components/CarouselWrapper"), {
  ssr: true, // Hero carousel is important
});
const AboutUs = dynamic(() => import("@/components/AboutUs"), {
  ssr: true,
});
const PersonalizedDiscounts = dynamic(
  () => import("@/components/PersonalizedDiscounts"),
  {
    ssr: false, // User-specific, can be client-only
  },
);
const RecommendedProducts = dynamic(
  () => import("@/components/RecommendedProducts"),
  {
    ssr: true, // Important for SEO
  },
);
const QuickCart = dynamic(() => import("@/components/QuickCart"), {
  ssr: false, // Interactive component, client-only
});
const FAQ = dynamic(() => import("@/components/FAQ"), {
  ssr: true, // Important for SEO
});

export default function HomePage() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const categories = useAppSelector((state) => state.categories.categories);
  const user = useAppSelector((state) => state.user?.user);
  const [isQuickCartOpen, setIsQuickCartOpen] = useState(false);

  useEffect(() => {
    // Fetch products and categories with caching
    dispatch(maybeFetchProducts());
    dispatch(maybeFetchCategories());
  }, [dispatch]);

  const handleLoginClick = () => {
    router.push("/login");
  };

  return (
    <div className="overflow-x-hidden bg-lavan-ivory" dir="rtl">
      {/* Hero */}
      <section className="bg-lavan-ivory pt-[64px] md:pt-[136px] text-lavan-navy">
        <div className="bg-lavan-navy2 px-4 py-3">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-center gap-x-5 gap-y-2.5 text-[13px] tracking-wide">
            <span className="text-lavan-goldL">
              <span className="font-medium text-white">הזמנה מהירה:</span> מזמינים עד 15:00, מקבלים מחר
              <span aria-hidden="true">*</span>
              <span className="sr-only">(כפוף למלאי ולאזורי החלוקה)</span>
            </span>
            <nav aria-label="הזמנה מהירה לפי קבוצת חומרים" className="flex flex-wrap justify-center gap-2">
              {QUICK_ORDER_GROUPS.map((g) => (
                <Link
                  key={g.label}
                  href={buildCategoryUrl("טמבור", g.category)}
                  className="border border-lavan-gold/60 px-3.5 py-1.5 text-white transition-colors hover:border-lavan-gold hover:bg-lavan-gold hover:text-lavan-navy2"
                >
                  {g.label}
                </Link>
              ))}
            </nav>
          </div>
        </div>
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-end gap-12 px-6 pb-14 pt-14 md:pt-[72px]">
          <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-5">
            <span className="text-[13px] tracking-[0.12em] text-lavan-goldD">
              {user ? `שלום ${user.name}` : "צבעים · חומרי בנייה · גבס"}
            </span>
            <h1 className="text-[36px] font-light leading-[1.15] md:text-[52px]">
              מחירי קבלן, ישירות לאתר הבנייה
            </h1>
            <span className="h-px w-[120px] bg-lavan-gold" aria-hidden="true" />
            <p className="max-w-[560px] text-lg text-lavan-muted">
              טמבור, דבקים, טיח, איטום ומוצרי גבס מהיצרן והיבואן. ליווי טכני ללא עלות ואספקה לכל הארץ.
            </p>
            <div className="mt-2 flex flex-wrap gap-3">
              <a
                href="#categories"
                className="grow text-center sm:grow-0 bg-lavan-navy px-7 py-4 text-[15px] tracking-wide text-white transition-colors hover:bg-lavan-navy3"
              >
                קטלוג מוצרים
              </a>
              <a
                href={`https://wa.me/972505342813?text=${encodeURIComponent("שלום, אשמח להצעת מחיר על חומרים")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="grow text-center sm:grow-0 border border-lavan-navy px-7 py-[15px] text-[15px] tracking-wide text-lavan-navy transition-colors hover:bg-lavan-navy hover:text-white"
              >
                הצעת מחיר בוואטסאפ
              </a>
              {user ? (
                <button
                  type="button"
                  onClick={() => setIsQuickCartOpen(true)}
                  className="grow text-center sm:grow-0 bg-lavan-gold px-7 py-4 text-[15px] font-medium tracking-wide text-lavan-navy2 transition-colors hover:bg-lavan-goldL"
                >
                  הזמנת חומרים
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleLoginClick}
                  className="grow text-center sm:grow-0 bg-lavan-gold px-7 py-4 text-[15px] font-medium tracking-wide text-lavan-navy2 transition-colors hover:bg-lavan-goldL"
                >
                  הזמנת חומרים
                </button>
              )}
            </div>
          </div>
          <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-4">
            <HeroStats />
            <MinimumOrderBox />
          </div>
        </div>
        <p className="mx-auto max-w-[1200px] px-6 pb-8 text-xs text-lavan-muted">
          * אספקה ביום שלמחרת והובלה חינם כפופות למלאי זמין וקיים ולאזורי החלוקה.
        </p>
      </section>

      {/* Carousel Section */}
      <section
        className="bg-gray-100 py-12 border-b border-gray-200"
        aria-label="מבצעים ודגשים"
      >
        <div className="container mx-auto px-4">
          <CarouselWrapper />
        </div>
      </section>

      {/* Categories Section */}
      {(() => {
        // Helper to get categories array
        const getCategoriesArray = (cats: any): any[] => {
          if (Array.isArray(cats)) return cats;
          if (cats && typeof cats === "object" && "companyCategories" in cats) {
            const companyCats = cats.companyCategories;
            if (Array.isArray(companyCats)) return companyCats;
            if (companyCats && typeof companyCats === "object")
              return Object.values(companyCats);
          }
          return [];
        };
        const getCompanyName = (cats: any): string => {
          if (cats && typeof cats === "object" && "companyName" in cats) {
            return cats.companyName || "טמבור";
          }
          return "טמבור";
        };
        const categoriesArray = getCategoriesArray(categories);
        const companyName = getCompanyName(categories);

        return categoriesArray.length > 0 ? (
          <section
            id="categories"
            className="scroll-mt-[140px] bg-white py-12 border-y border-lavan-line"
            aria-label="קטגוריות מוצרים"
          >
            <div className="container mx-auto px-4">
              <Category title={companyName} subcategories={categoriesArray} />
            </div>
          </section>
        ) : null;
      })()}

      {/* Products Section */}
      <section
        className="bg-lavan-ivory py-12"
        style={{ contentVisibility: "auto" }}
      >
        <div className="container mx-auto px-4">
          {user && user.productDiscounts && user.productDiscounts.length > 0 ? (
            <PersonalizedDiscounts />
          ) : (
            <RecommendedProducts />
          )}
        </div>
      </section>

      {/* How to order */}
      <section className="bg-lavan-navy text-white" aria-labelledby="how-to-order">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-6 py-16">
          <h2 id="how-to-order" className="text-[30px] font-light">איך מזמינים</h2>
          <ol className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {[
              { title: "פותחים חשבון לקוח", text: "ורואים מחירי קבלן" },
              { title: "מזמינים עד 15:00", text: "באתר או בוואטסאפ" },
              { title: "מקבלים באתר הבנייה", text: "ביום שלמחרת, לפי ימי החלוקה" },
            ].map((step, i) => (
              <li key={step.title} className="flex flex-col gap-1.5 border-t border-lavan-gold pt-[18px]">
                <span className="font-latin text-sm tracking-[0.1em] text-lavan-goldL">{`0${i + 1}`}</span>
                <span className="text-lg font-medium">{step.title}</span>
                <span className="text-lavan-mist">{step.text}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* About Us Section */}
      <section
        className="bg-gray-50 py-12 pb-16"
        aria-label="אודותינו"
        style={{ contentVisibility: "auto" }}
      >
        <div className="container mx-auto px-4">
          <AboutUs />
        </div>
      </section>

      {/* FAQ Section - Clean White */}
      <section
        className="bg-white py-12 border-b border-gray-200"
        style={{ contentVisibility: "auto" }}
      >
        <div className="container mx-auto px-4">
          <FAQ />
        </div>
      </section>

      {/* Floating Quick Cart Button */}
      {user && (
        <div className="fixed bottom-20 left-4 flex flex-col items-center gap-4 z-50">
          <button
            className="bg-gradient-to-br from-green-500 to-emerald-600 text-white w-14 h-14 rounded-full flex items-center justify-center shadow-2xl cursor-pointer hover:scale-110 hover:shadow-green-500/50 transition-all duration-300"
            style={{ willChange: "transform" }}
            onClick={() => setIsQuickCartOpen(true)}
            title="פתח עגלה מהירה - הוסף מוצרים בקלות"
            aria-label="פתח את העגלה המהירה"
          >
            <FiShoppingCart size={26} />
          </button>
        </div>
      )}

      {/* Quick Cart Modal */}
      {isQuickCartOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm flex justify-center items-center z-50"
          onClick={() => setIsQuickCartOpen(false)}
        >
          <div
            className="bg-white p-6 rounded-2xl shadow-2xl w-full max-w-lg relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="absolute top-2 right-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-full w-8 h-8 flex items-center justify-center text-2xl transition-all"
              onClick={() => setIsQuickCartOpen(false)}
            >
              ×
            </button>
            <QuickCart />
          </div>
        </div>
      )}
    </div>
  );
}
