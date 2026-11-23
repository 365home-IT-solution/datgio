import NextAuth from "next-auth";
import { authOptions } from "@/features/auth/auth-options";

/** NextAuth: đăng nhập (`/api/auth/callback/backend`), phiên, đăng xuất, CSRF */
const handler = NextAuth(authOptions);

export { handler as GET, handler as POST };
