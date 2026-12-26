import { redirect } from "next/navigation";
import { hubLoginUrl } from "@/lib/auth/sso";

export default function LoginPage() {
  redirect(hubLoginUrl());
}
