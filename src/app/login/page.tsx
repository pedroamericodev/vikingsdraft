import Image from "next/image";
import { redirect } from "next/navigation";
import { isAuthenticated } from "@/server/auth";
import { LoginForm } from "./login-form";

export const metadata = { title: "Login" };

export default async function LoginPage(props: PageProps<"/login">) {
  if (await isAuthenticated()) redirect("/admin");
  const { next } = await props.searchParams;
  const nextPath = typeof next === "string" && next.startsWith("/") ? next : "/admin";

  return (
    <main className="vl-texture-wash flex min-h-svh items-center justify-center px-4">
      <div className="w-full max-w-sm border border-line-strong bg-bg-alt p-8">
        <div className="flex items-center gap-3">
          <Image src="/images/escudo-vikings.webp" alt="" width={40} height={40} className="h-10 w-10" />
          <div>
            <div className="vl-eyebrow">Vikings League</div>
            <div className="vl-title text-2xl">Painel da peneira</div>
          </div>
        </div>
        <LoginForm next={nextPath} />
      </div>
    </main>
  );
}
