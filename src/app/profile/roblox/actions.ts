"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/data";
import { rateLimit } from "@/lib/rate-limit";
import { cancelPending, startLink, unlink, verifyLink } from "@/lib/roblox/link";

const BACK = "/profile/roblox";

async function me() {
  const u = await getUser();
  if (!u) redirect(`/login?next=${BACK}`);
  return u;
}

export async function startAction(formData: FormData) {
  const u = await me();
  if (!rateLimit(`rblx-start:${u.id}`, 8, 10 * 60_000)) redirect(`${BACK}?e=rate`);
  const r = await startLink(u.id, String(formData.get("username") ?? ""));
  redirect(r.error ? `${BACK}?e=${r.error}` : BACK);
}

export async function verifyAction() {
  const u = await me();
  if (!rateLimit(`rblx-verify:${u.id}`, 12, 10 * 60_000)) redirect(`${BACK}?e=rate`);
  const r = await verifyLink(u.id);
  if (r.error) redirect(`${BACK}?e=${r.error}`);
  revalidatePath("/", "layout");
  redirect(`${BACK}?ok=1`);
}

export async function cancelAction() {
  const u = await me();
  await cancelPending(u.id);
  redirect(BACK);
}

export async function unlinkAction() {
  const u = await me();
  await unlink(u.id);
  revalidatePath("/", "layout");
  redirect(BACK);
}
