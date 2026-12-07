import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductDetailView } from "@/app/products/[slug]/ProductDetailView";
import { Footer } from "@/components/layout/Footer";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { getDefaultCatalogProductBySlug } from "@/features/catalog/defaultCatalog";
import {
  getCatalogProductImages,
  getCatalogProductPath,
  normalizeCatalogProduct,
  toAbsoluteCatalogImageUrl,
} from "@/features/catalog/paths";
import { getCatalogProductBySlug, listPublishedCatalogProductSlugs } from "@/features/catalog/queries";
import { createSupabasePublicClient, hasSupabaseServerEnv } from "@/lib/supabase/server";
import { breadcrumbJsonLd, catalogProductJsonLd } from "@/lib/json-ld";
import { JsonLd } from "@/components/seo/JsonLd";
import { getSiteUrl } from "@/lib/site";
import { loadQuoteLink, type QuoteLink } from "@/lib/quote/products";
import { callQuoteService, quoteServiceConfigured } from "@/lib/quote/service";
import type { Form } from "@/app/products/[slug]/ProductQuotePanel";
import { publicDb } from "@/lib/quote/public-db";

const siteUrl = getSiteUrl();

/** Regenerate product pages after CMS image or catalog updates. */
export const revalidate = 3600;

type PageProps = {
  params: Promise<{ slug: string }>;
};

/**
 * The starting quote form, built with the page (kept as long as the page) so options show at once.
 * Null when the quote service is unreachable: the panel then loads it in the browser.
 */
async function initialQuoteForm(link: QuoteLink | null): Promise<Form | null> {
  if (!link || !quoteServiceConfigured()) return null;
  const { status, json } = await callQuoteService(
    "/api/website-quote/form",
    { productSlug: link.quote, change: link.preset && Object.keys(link.preset).length ? link.preset : undefined },
    null,
    { revalidate: 3600 }
  );
  const form = (json as { form?: Form } | null)?.form;
  return status === 200 && form ? form : null;
}

async function resolveProduct(slug: string) {
  if (hasSupabaseServerEnv()) {
    try {
      const supabase = createSupabasePublicClient();
      const product = await getCatalogProductBySlug(supabase, slug);
      if (product) return product;
    } catch {
      // Fall through to defaults.
    }
  }

  const fallback = getDefaultCatalogProductBySlug(slug);
  return fallback ? normalizeCatalogProduct(fallback) : null;
}

export async function generateStaticParams() {
  const { defaultCatalogProducts } = await import("@/features/catalog/defaultCatalog");

  if (!hasSupabaseServerEnv()) {
    return defaultCatalogProducts.map((product) => ({ slug: product.slug }));
  }

  try {
    const supabase = createSupabasePublicClient();
    const rows = await listPublishedCatalogProductSlugs(supabase);
    if (rows.length > 0) return rows.map((row) => ({ slug: row.slug }));
  } catch {
    // Fall back below.
  }

  return defaultCatalogProducts.map((product) => ({ slug: product.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await resolveProduct(slug);

  if (!product) {
    return { title: "Product Not Found", robots: { index: false, follow: false } };
  }

  const description = product.details.slice(0, 160);
  const images = getCatalogProductImages(product);
  const cover = images[0] ?? product.image_url;
  const ogImages = images.map((url) => ({
    url: toAbsoluteCatalogImageUrl(url, siteUrl),
    alt: product.name,
  }));

  return {
    title: product.name,
    description,
    alternates: { canonical: getCatalogProductPath(product.slug) },
    openGraph: {
      type: "website",
      url: `${siteUrl}${product.path}`,
      title: product.name,
      description,
      images: ogImages.length > 0 ? ogImages : [{ url: toAbsoluteCatalogImageUrl(cover, siteUrl), alt: product.name }],
    },
    twitter: {
      card: "summary_large_image",
      title: product.name,
      description,
      images: [toAbsoluteCatalogImageUrl(cover, siteUrl)],
    },
  };
}

export default async function CatalogProductPage({ params }: PageProps) {
  const { slug } = await params;
  const product = await resolveProduct(slug);
  if (!product) notFound();

  const quoteLink = await loadQuoteLink(publicDb(), product);
  const quoteForm = await initialQuoteForm(quoteLink);
  const images = getCatalogProductImages(product).map((url) => toAbsoluteCatalogImageUrl(url, siteUrl));

  const jsonLd = catalogProductJsonLd({
    name: product.name,
    details: product.details,
    path: product.path,
    slug: product.slug,
    images,
    categoryNames: product.categories.map((category) => category.name),
    price: product.price,
    currency: product.currency,
    sku: product.sku,
    availability: product.availability,
  });

  return (
    <>
      <JsonLd data={jsonLd} />
      <JsonLd
        data={breadcrumbJsonLd(
          product.categories.some((category) => category.slug === "grease-traps")
            ? [
                { name: "Home", path: "/" },
                { name: "Products", path: "/products" },
                { name: "Grease Traps", path: "/grease-traps" },
                { name: product.name, path: product.path },
              ]
            : [
                { name: "Home", path: "/" },
                { name: "Products", path: "/products" },
                { name: product.name, path: product.path },
              ],
        )}
      />
      <ProductDetailView product={product} quoteSlug={quoteLink?.quote ?? null} quotePreset={quoteLink?.preset} quoteForm={quoteForm} />
      <Footer />
      <WhatsAppButton />
    </>
  );
}
