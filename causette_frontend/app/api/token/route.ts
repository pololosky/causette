import { SignJWT } from "jose";

// S'exécute côté serveur (Vercel) : JWT_SECRET n'est jamais envoyé au navigateur.
export async function POST() {
  const secretValue = process.env.JWT_SECRET;
  if (!secretValue) {
    return Response.json({ error: "JWT_SECRET manquant" }, { status: 500 });
  }
  const secret = new TextEncoder().encode(secretValue);
  const token = await new SignJWT({ scope: "chat" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(secret);
  return Response.json({ token });
}
