"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/data";
import { unlink } from "@/lib/roblox/link";

const BACK = "/profile/roblox";

export async function unlinkAction() {
  const u = await getUser();
  if (!u) redirect(`/login?next=${BACK}`);
  await unlink(u.id);
  revalidatePath("/", "layout");
  redirect(BACK);
}
