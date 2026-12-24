import { appIcon } from "@/lib/app-icon";

export const dynamicParams = false;
export const generateStaticParams = () => [{ size: "192" }, { size: "512" }];

export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  return appIcon((await params).size === "512" ? 512 : 192);
}
