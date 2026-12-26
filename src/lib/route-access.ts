import { redirect } from "@tanstack/react-router";
import { rememberAccessDenied } from "@/lib/access-denied";
import { canAccessPath, homeForUser, type StaffNavUser } from "@/lib/roles";

type AuthContext = {
  user?: StaffNavUser & {
    id: string;
    email: string;
    role: string;
    profile_complete?: boolean;
    needs_pet?: boolean;
  };
};

/**
 * Rebote único de guías: recuerda el aviso y manda al landing de la persona.
 * `to` explícito = fallback intra-módulo (p. ej. otra sección de Veterinaria).
 */
export function redirectDenied(user: StaffNavUser | null | undefined, to?: string): never {
  rememberAccessDenied();
  throw redirect({ to: to ?? homeForUser(user) });
}

/** Guard de ruta: redirige si el rol no puede ver este path. */
export function requirePathAccess(pathname: string) {
  return ({ context }: { context: AuthContext }) => {
    if (!canAccessPath(context.user?.role, pathname, context.user?.modules)) {
      redirectDenied(context.user);
    }
  };
}
