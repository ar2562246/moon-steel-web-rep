import type { Metadata } from "next";
import { Footer } from "@/components/layout/Footer";
import { QuoteRequestView } from "@/app/quote/QuoteRequestView";

export const metadata: Metadata = {
  title: "Request a quote",
  description: "Review the products on your quote list and send one request. We reply with a quote by email.",
  robots: { index: false, follow: true },
};

export default function QuotePage() {
  return (
    <>
      <QuoteRequestView />
      <Footer />
    </>
  );
}
