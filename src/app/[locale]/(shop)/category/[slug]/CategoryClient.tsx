"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ProductListing } from "@/components/shop/ProductListing";
import type { WCProduct } from "@/types/woocommerce";
import type { Locale } from "@/config/site";

interface CategoryClientProps {
  products: WCProduct[];
  loadFailed?: boolean;
  locale: Locale;
  toolbarTitle?: string;
  bundleProductSlugs?: string[];
}

export function CategoryClient({ products, locale, toolbarTitle, bundleProductSlugs = [], loadFailed = false }: CategoryClientProps) {
  const router = useRouter();
  const [retrying, startTransition] = useTransition();
  if (loadFailed) {
    const arabic = locale === "ar";
    return (
      <div role="alert" className="py-12 text-center">
        <p className="text-sm text-brand-muted">{arabic ? "تعذر تحميل المنتجات مؤقتاً. يرجى المحاولة مرة أخرى." : "Products could not be loaded right now. Please try again."}</p>
        <button type="button" disabled={retrying} onClick={() => startTransition(() => router.refresh())} className="mt-4 rounded-lg bg-brand-primary px-5 py-3 text-sm text-white disabled:opacity-50">
          {retrying ? (arabic ? "جارٍ التحميل…" : "Loading…") : (arabic ? "إعادة المحاولة" : "Try Again")}
        </button>
      </div>
    );
  }
  return (
    <ProductListing
      products={products}
      locale={locale}
      toolbarTitle={toolbarTitle}
      showToolbar={true}
      bundleProductSlugs={bundleProductSlugs}
    />
  );
}
