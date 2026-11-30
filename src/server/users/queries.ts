import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { articles } from "@/server/db/schema/articles";
import { account } from "@/server/db/schema/auth";
import { count, eq } from "drizzle-orm";
import { headers } from "next/headers";

/**
 * Récupère tous les comptes, triés par nom (A → Z), via le guichet `listUsers` de Better Auth.
 * Réservé aux admins : Better Auth lit la session dans les en-têtes, et lance une erreur sinon.
 * La page qui l'appelle doit donc d'abord passer par `requireAdmin()`, pour afficher une 404 propre.
 *
 * @returns la liste des comptes, avec leur `role`, `email`, `name`...
 */
export async function getUsers() {
  // (équivalent, fait par Better Auth :) SELECT * FROM user ORDER BY name ASC
  const { users } = await auth.api.listUsers({
    headers: await headers(),
    query: { sortBy: "name", sortDirection: "asc" },
  });

  return users;
}

/**
 * Liste les users qui ont choisi leur mot de passe.
 * Better Auth crée une ligne `account` (`providerId` = `"credential"`) au moment où le mot de passe est choisi :
 * un invité qui n'a pas encore utilisé son lien n'en a pas.
 * Aucune vérification de rôle ici : à n'appeler que depuis une page déjà protégée par `requireAdmin()`.
 *
 * @returns les `id` des comptes avec mot de passe, dans un `Set` pour tester chaque ligne avec `.has(user.id)`
 */
export async function getUserIdsWithPassword() {
  // SELECT user_id FROM account WHERE provider_id = 'credential'
  const rows = await db
    .select({ userId: account.userId })
    .from(account)
    .where(eq(account.providerId, "credential"));

  return new Set(rows.map((row) => row.userId));
}

/**
 * Compte les articles de chaque auteur, en une seule requête (tous status confondus).
 * Un compte sans article n'apparaît pas dans le résultat : le traiter comme 0.
 * Compte aussi les brouillons et les programmés : à ne jamais afficher à un visiteur (révélerait des articles cachés).
 *
 * @returns une ligne par auteur : `{ authorId, count }`
 */
export async function getArticleCountsByAuthor() {
  // SELECT author_id, COUNT(*) FROM articles GROUP BY author_id
  const rows = await db
    .select({ authorId: articles.authorId, count: count() })
    .from(articles)
    .groupBy(articles.authorId);

  return rows;
}
