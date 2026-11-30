"use server";

import { auth } from "@/server/auth";
import { requireAdmin } from "@/server/auth/queries";
import { db } from "@/server/db";
import { articles } from "@/server/db/schema/articles";
import { user } from "@/server/db/schema/auth";
import { deleteCoverImage } from "@/server/images/cover";
import { getUserIdsWithPassword } from "@/server/users/queries";
import { isRole } from "@/utils/userRoles";
import { isAPIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

/**
 * Change le rôle d'un compte, via le guichet `setRole` de Better Auth, puis rafraîchit la liste des comptes.
 *  - Réservé aux admins : `requireAdmin()` renvoie vers `/login` ou une 404, et Better Auth vérifie à nouveau.
 *  - Lance une erreur si le rôle envoyé n'est pas un rôle connu (voir `ROLE_LABELS`).
 *  - Refuse de modifier son propre rôle : seul un autre admin peut le faire.
 *
 * @param userId - l'id du compte visé, fixé par `.bind` dans la page `/users`
 * @param formData - les champs envoyés par le formulaire (`role`)
 */
export async function setUserRole(userId: string, formData: FormData) {
  // Vérifie qu'un admin est connecté avant de continuer
  const session = await requireAdmin();

  // Rend impossible la modification de son propre rôle
  if (session.user.id === userId) {
    throw new Error("Impossible de modifier son propre rôle.");
  }

  // Récupère le rôle choisi : ce qui vient d'un formulaire n'est jamais fiable, on vérifie que c'est un rôle connu
  const newRole = formData.get("role");
  if (!isRole(newRole)) {
    throw new Error("Rôle invalide.");
  }

  // UPDATE du rôle dans le tableau `user`. Les en-têtes portent le cookie : Better Auth vérifie que c'est un admin qui demande
  await auth.api.setRole({
    headers: await headers(),
    body: { userId: userId, role: newRole },
  });

  // Rafraîchit la liste des comptes
  revalidatePath("/users");
}

/**
 * Change le statut d'un compte, via le guichet `banUser` de Better Auth, puis rafraîchit la liste des comptes.
 *  - Réservé aux admins : `requireAdmin()` renvoie vers `/login` ou une 404, et Better Auth vérifie à nouveau.
 *  - Refuse de modifier son propre statut : seul un autre admin peut le faire.
 *  - Déconnecte immédiatement le compte : Better Auth supprime toutes ses sessions.
 *
 * @param userId - l'id du compte visé, fixé par `.bind` dans la page `/users`
 */
export async function disableUser(userId: string) {
  // Vérifie qu'un admin est connecté avant de continuer
  const session = await requireAdmin();

  // Rend impossible la modification de son propre statut
  if (session.user.id === userId) {
    throw new Error("Impossible de modifier son propre statut.");
  }

  // UPDATE de la colonne `banned` du tableau `user`. Les en-têtes portent le cookie : Better Auth vérifie que c'est un admin qui demande
  await auth.api.banUser({
    headers: await headers(),
    body: { userId: userId },
  });

  // Rafraîchit la liste des comptes
  revalidatePath("/users");
}

/**
 * Change le statut d'un compte, via le guichet `unbanUser` de Better Auth, puis rafraîchit la liste des comptes.
 *  - Réservé aux admins : `requireAdmin()` renvoie vers `/login` ou une 404, et Better Auth vérifie à nouveau.
 *  - Refuse de modifier son propre statut : seul un autre admin peut le faire.
 *
 * @param userId - l'id du compte visé, fixé par `.bind` dans la page `/users`
 */
export async function enableUser(userId: string) {
  // Vérifie qu'un admin est connecté avant de continuer
  const session = await requireAdmin();

  // Rend impossible la modification de son propre statut
  if (session.user.id === userId) {
    throw new Error("Impossible de modifier son propre statut.");
  }

  // UPDATE de la colonne `banned` du tableau `user`. Les en-têtes portent le cookie : Better Auth vérifie que c'est un admin qui demande
  await auth.api.unbanUser({
    headers: await headers(),
    body: { userId: userId },
  });

  // Rafraîchit la liste des comptes
  revalidatePath("/users");
}

/** Réponse renvoyée au formulaire d'invitation. */
export type InviteUserFormState = {
  error?: string;
  sent?: boolean;
  name?: string; // Renvoyé avec une erreur, pour ne pas vider le champ
  email?: string; // Idem
};

/**
 * Invite une personne : crée son compte sans mot de passe, puis lui envoie un lien pour le choisir.
 *  - Réservé aux admins : `requireAdmin()` renvoie vers `/login` ou une 404, et Better Auth vérifie à nouveau.
 *  - Le lien réutilise le mécanisme du mot de passe oublié, avec `?invite=1` dans l'adresse de retour :
 *    `sendResetPassword` (`@/server/auth`) y lit qu'il faut envoyer l'e-mail d'invitation.
 *  - Renvoie une erreur au formulaire si le nom est vide, si l'adresse est invalide ou déjà utilisée.
 *  - Lance une erreur si le formulaire a été trafiqué (champ absent, rôle inconnu).
 *
 * @param _prevState - la réponse précédente, imposée par `useActionState` et inutilisée
 * @param formData - les champs `name`, `email` et `role`
 */
export async function inviteUser(
  _prevState: InviteUserFormState,
  formData: FormData,
): Promise<InviteUserFormState> {
  // Vérifie qu'un admin est connecté avant de continuer
  await requireAdmin();

  // Récupère les champs : ce qui vient d'un formulaire n'est jamais fiable
  const rawEmail = formData.get("email");
  const rawName = formData.get("name");
  const role = formData.get("role");
  if (typeof rawName !== "string" || typeof rawEmail !== "string") {
    throw new Error("Nom ou E-mail non conforme.");
  }

  // Nettoie les valeurs : sans espaces autour, adresse en minuscules (évite les doublons)
  const email = rawEmail.trim().toLowerCase();
  const name = rawName.trim();
  if (name.length === 0) {
    return { error: "Le nom est obligatoire.", name, email };
  }
  if (!isRole(role)) {
    throw new Error("Rôle invalide.");
  }

  // Crée le compte, sans mot de passe : la personne le choisira avec le lien de l'e-mail.
  // Better Auth vérifie aussi le format de l'adresse et qu'aucun compte ne l'utilise déjà
  try {
    await auth.api.createUser({
      headers: await headers(),
      body: { name, email, role },
    });
  } catch (error) {
    if (isAPIError(error)) {
      return {
        error:
          error.body?.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"
            ? "Un compte existe déjà avec cette adresse."
            : "Adresse e-mail invalide.",
        name,
        email,
      };
    }
    throw error;
  }

  // Demande le lien de création du mot de passe. `?invite=1` fait choisir l'e-mail d'invitation à `sendResetPassword`
  await auth.api.requestPasswordReset({
    headers: await headers(),
    body: { email, redirectTo: "/reset-password?invite=1" },
  });

  // Rafraîchit la liste des comptes, où apparaît le nouveau compte
  revalidatePath("/users");
  return { sent: true };
}

/**
 * Renvoie un lien d'accès à un compte : l'invitation s'il n'a pas encore de mot de passe, sinon un lien de réinitialisation.
 *  - Réservé aux admins : `requireAdmin()` renvoie vers `/login` ou une 404, et Better Auth vérifie à nouveau.
 *  - Le serveur choisit l'e-mail d'après la base, jamais d'après ce qu'envoie le navigateur.
 *  - Un compte désactivé n'est réactivé (via `enableUser`) que si `options.unban` vaut `true` ; sinon, erreur.
 *  - Fonctionne aussi pour son propre compte : c’est le seul moyen de changer son mot de passe depuis l’interface actuellement.
 *  - Les liens envoyés avant restent valables jusqu'à leur expiration ; le mot de passe actuel ne change pas tant que le lien n'est pas utilisé.
 *
 * @param userId - l'id du compte visé
 * @param options - `unban: true` pour réactiver un compte désactivé avant l'envoi (après confirmation de l'admin)
 * @returns `{ sent: true }` une fois l'e-mail demandé
 */
export async function sendAccessLink(
  userId: string,
  options?: { unban?: boolean },
) {
  // Vérifie qu'un admin est connecté avant de continuer
  await requireAdmin();

  // Lit l'adresse et le statut en base : on ne se fie pas à une adresse envoyée par le navigateur
  const [target] = await db
    .select({ email: user.email, banned: user.banned })
    .from(user)
    .where(eq(user.id, userId));
  if (!target) {
    throw new Error("Compte introuvable.");
  }

  // Un compte désactivé ne peut pas se connecter, même avec un nouveau mot de passe : il faut d'abord le réactiver, et seulement si l'admin l'a confirmé
  if (target.banned) {
    if (!options?.unban) {
      throw new Error(
        "Compte désactivé : réactivez-le avant d'envoyer un lien.",
      );
    }
    await enableUser(userId);
  }

  // Sans mot de passe, c'est un invité : `?invite=1` fait choisir l'e-mail d'invitation à `sendResetPassword`
  const hasPassword = (await getUserIdsWithPassword()).has(userId);
  await auth.api.requestPasswordReset({
    headers: await headers(),
    body: {
      email: target.email,
      redirectTo: hasPassword ? "/reset-password" : "/reset-password?invite=1",
    },
  });

  // Rafraîchit la liste des comptes : la pastille change si le compte a été réactivé
  revalidatePath("/users");
  return { sent: true };
}

/**
 * Supprime définitivement un compte, via le guichet `removeUser` de Better Auth, puis rafraîchit les pages concernées.
 *  - Réservé aux admins : `requireAdmin()` renvoie vers `/login` ou une 404, et Better Auth vérifie à nouveau.
 *  - Refuse de supprimer son propre compte : seul un autre admin peut le faire.
 *  - Better Auth supprime aussi ses sessions et son mot de passe (`account`), et la base supprime ses articles (`onDelete: "cascade"`).
 *  - Les covers de ses articles sont ensuite effacées du disque. Un échec est noté dans les logs sans bloquer : le compte est déjà supprimé.
 *  - Irréversible : la confirmation se fait avant, côté interface.
 *
 * @param userId - l'id du compte visé
 */
export async function deleteUser(userId: string) {
  // Vérifie qu'un admin est connecté avant de continuer
  const session = await requireAdmin();

  // Rend impossible la modification de son propre compte
  if (session.user.id === userId) {
    throw new Error("Impossible de supprimer son propre compte.");
  }

  // Relève les covers de ses articles AVANT la suppression : après, la cascade les aura effacées de la base
  // SELECT cover_image_id FROM articles WHERE author_id = ...
  const userArticles = await db
    .select({ coverImageId: articles.coverImageId })
    .from(articles)
    .where(eq(articles.authorId, userId));

  console.log("------------ userArticles:", userArticles);

  // Supprime le compte `user` et ses `articles`, par la cascade de la base.
  // Les en-têtes portent le cookie : Better Auth vérifie que c'est un admin qui demande
  await auth.api.removeUser({
    headers: await headers(),
    body: { userId: userId },
  });

  // Compte et articles supprimés : efface les covers une par une (try/catch dans la boucle, un échec n'arrête pas les suivantes)
  for (const { coverImageId } of userArticles) {
    if (!coverImageId) continue; // article sans cover : on passe au suivant
    try {
      console.log("------------ coverImageId:", coverImageId);
      await deleteCoverImage(coverImageId);
    } catch (error) {
      // Dossier orphelin : noté dans les logs du serveur, sans bloquer l'admin
      console.error("Cover non effacée :", coverImageId, error);
    }
  }

  // Rafraîchir la liste des comptes et celle des articles
  revalidatePath("/users");
  revalidatePath("/articles");
}
