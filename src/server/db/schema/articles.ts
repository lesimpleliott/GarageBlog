import { user } from "@/server/db/schema/auth";
import { sql } from "drizzle-orm";
import {
  datetime,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  varchar,
} from "drizzle-orm/mysql-core";

/** Tableau des articles du blog. */
export const articles = mysqlTable("articles", {
  id: int("id").autoincrement().primaryKey(),
  title: varchar("title", { length: 200 }).notNull(),
  body: text("body").notNull(),
  authorId: varchar("author_id", { length: 36 })
    .notNull()
    .references(
      () => user.id, // clé étrangère : pointe vers la colonne `id` du tableau `user`.
      { onDelete: "cascade" }, // Lors de la suppression d'un user, ses articles sont également supprimés.
    ),
  createdAt: datetime("created_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  status: mysqlEnum("status", ["draft", "published"])
    .notNull()
    .default("draft"), // Un nouvel article est un brouillon
  publishedAt: datetime("published_at"), // Date de publication : obligatoire si `published`, dans le futur = programmé
  updatedAt: datetime("updated_at"), // Dernière modification de l'article (hors statut), null = jamais modifié
  coverImageId: varchar("cover_image_id", { length: 36 }), // UUID de la cover (fichiers <uuid>-640/1280/1920.webp), null = cover par défaut
  coverAlt: varchar("cover_alt", { length: 250 }), // Texte alternatif de la cover, null = alt vide
});

/** TYPE : Un article tel qu'il est lu dans la base. */
export type Article = typeof articles.$inferSelect;

/** TYPE : Les champs qu'on saisit dans le formulaire d'article. */
export type ArticleFields = Pick<Article, "title" | "body">;
