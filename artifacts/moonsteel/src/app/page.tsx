import HomePage from "@/features/home/HomePage";
import { resolveHomePageData } from "@/features/home/queries";

export const revalidate = 3600;

export default async function Page() {
  const data = await resolveHomePageData();

  return <HomePage data={data} />;
}
