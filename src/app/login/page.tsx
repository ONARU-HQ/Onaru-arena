import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { getUser } from "@/lib/data";
import { safeNext } from "@/lib/safe-redirect";
export const metadata = { title: "Sign in" };
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams; const next = safeNext(sp.next);
  if (await getUser()) redirect(next);
  return <AuthForm mode="login" next={next} initialError={sp.error} />;
}
