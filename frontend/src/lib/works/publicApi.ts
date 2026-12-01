import type { CommonImage } from "@/types/images/common";
import type { CommonTechStack } from "@/types/techStacks/common";
import type { Work } from "@/types/works/common";

const backendBaseUrl = process.env.BACKEND_BASE_URL;

async function fetchPublicWorks<T>(
  path: string,
  revalidate?: number,
): Promise<T | null> {
  if (!backendBaseUrl) throw new Error("BACKEND_BASE_URL is not configured");

  const response = await fetch(
    new URL(path, backendBaseUrl),
    revalidate === undefined ? { cache: "no-store" } : { next: { revalidate } },
  );
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("制作物の取得に失敗しました");

  return (await response.json()) as T;
}

export async function getPublicWorks(revalidate?: number): Promise<Work[]> {
  const works = (await fetchPublicWorks<Work[]>("/works", revalidate)) ?? [];
  return works.map((work) => ({
    ...work,
    images: work.images ?? [],
    urls: work.urls ?? [],
    tech_stacks: work.tech_stacks ?? [],
  }));
}

export async function getPublicTechStacks(
  revalidate?: number,
): Promise<CommonTechStack[]> {
  return (
    (await fetchPublicWorks<CommonTechStack[]>("/tech-stacks", revalidate)) ??
    []
  );
}

export async function getPublicImages(
  revalidate?: number,
): Promise<CommonImage[]> {
  return (await fetchPublicWorks<CommonImage[]>("/images", revalidate)) ?? [];
}
