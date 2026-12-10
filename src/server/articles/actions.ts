"use server";

import { MAX_COVER_ALT_LENGTH } from "@/config/images";
import { requireEditableArticle } from "@/server/articles/permissions";
import { requireSession } from "@/server/auth/queries";
import { db } from "@/server/db";
import { type ArticleFields, articles } from "@/server/db/schema/articles";
import {
  CoverImageError,
  deleteCoverImage,
  saveCoverImage,
} from "@/server/images/cover";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

/** Réponse renvoyée au formulaire : messages d'erreur et saisie à réafficher. */
export type ArticleFormState = {
  errors?: Partial<ArticleFields> & { cover?: string };
  values?: ArticleFields;
};

type ArticleValidation =
  { ok: false; state: ArticleFormState } | { ok: true; data: ArticleFields };

function validateArticle(formData: FormData): ArticleValidation {
  // Récupère les données brutes des champs et vérifie que c'est bien du texte
  const rawTitle = formData.get("title");
  const rawBody = formData.get("body");
  if (typeof rawTitle !== "string" || typeof rawBody !== "string") {
    throw new Error("Formulaire invalide.");
  }

  // Formate (retire les espaces en trop), puis vérifie la saisie et note les erreurs
  const title = rawTitle.trim();
  const body = rawBody.trim();
  const errors: Partial<ArticleFields> = {};

  // Vérifie le TITRE
  if (!title) {
    errors.title = "Le titre est obligatoire.";
  } else if (title.length > 200) {
    errors.title = "Le titre ne doit pas dépasser 200 caractères.";
  }

  // Vérifie le TEXTE
  if (!body) {
    errors.body = "Le texte est obligatoire.";
  }

  // En cas d'erreur : renvoie les erreurs et la saisie d'origine, sans rien écrire
  if (errors.title || errors.body) {
    return {
      ok: false,
      state: { errors, values: { title: rawTitle, body: rawBody } },
    };
  }

  return { ok: true, data: { title, body } };
}

/**
 * Transforme la date reçue en `Date`, pour `createArticle` et `publishArticle`.
 *
 * @param publishAt - la date au format ISO, en UTC ; absente = maintenant, à l'heure du serveur
 * @returns la date de publication
 * @throws si la date reçue n'est pas une date valide
 */
function parsePublishDate(publishAt: string | undefined): Date {
  // Détermine la date
  const date = publishAt ? new Date(publishAt) : new Date();

  // Vérifie le format de la date
  if (Number.isNaN(date.getTime())) {
    throw new Error("Date de publication invalide.");
  }

  return date;
}

/** Lit le texte alternatif envoyé (`coverAlt`) : vide = null. Lance une erreur s'il dépasse `MAX_COVER_ALT_LENGTH`. */
function readCoverAlt(formData: FormData): string | null {
  const rawCoverAlt = formData.get("coverAlt");
  const coverAlt =
    typeof rawCoverAlt === "string" ? rawCoverAlt.trim() || null : null;
  if (coverAlt && coverAlt.length > MAX_COVER_ALT_LENGTH) {
    throw new Error("Texte alternatif trop long.");
  }
  return coverAlt;
}

/**
 * Crée un article au nom de l'utilisateur connecté, puis renvoie vers sa page.
 *
 * Le bouton cliqué (`intent`) choisit le statut :
 *  - `draft` : brouillon, sans date de publication ;
 *  - `publish` : publié à la date reçue (`publishAt`, voir `parsePublishDate`), ou tout de suite si elle est absente.
 *    Une date future rend l'article « programmé ».
 *
 * Réservé aux utilisateurs connectés (`requireSession`) : sinon, lance une erreur.
 * Lance aussi une erreur si `intent` n'est ni `draft` ni `publish`, ou si la date est invalide.
 * Si la saisie est invalide, rien n'est écrit et les erreurs sont renvoyées au formulaire.
 *
 * @param _prevState - l'état précédent du formulaire, transmis par `useActionState` (inutilisé)
 * @param formData - les champs envoyés par le formulaire (`title`, `body`, `intent`, et en option `publishAt`, `cover`, `coverAlt`)
 * @returns les erreurs et la saisie à réafficher, si la saisie est invalide
 */
export async function createArticle(
  _prevState: ArticleFormState,
  formData: FormData,
): Promise<ArticleFormState> {
  // Vérifie qu'un utilisateur est connecté avant de continuer
  const session = await requireSession();

  const result = validateArticle(formData);
  if (!result.ok) {
    return result.state;
  }

  // Récupère le bouton cliqué : brouillon ou publication
  const intent = formData.get("intent");
  // Refuse une valeur inattendue (formulaire trafiqué).
  if (intent !== "publish" && intent !== "draft") {
    throw new Error("Statut invalide.");
  }

  // Récupère la date de publication indiquée ou actuelle
  const rawPublishAt = formData.get("publishAt");
  const publishAt = typeof rawPublishAt === "string" ? rawPublishAt : undefined;
  const publishedAt = intent === "publish" ? parsePublishDate(publishAt) : null;

  // Récupère l'image et la vérifie
  const cover = formData.get("cover");
  const hasCover = cover instanceof File && cover.size > 0;

  // Texte alternatif : vide ou sans image = null
  const coverAlt = hasCover ? readCoverAlt(formData) : null;

  // Enregistre l'image et retourne l'id
  let coverImageId: string | null = null; // null = pas d'image
  if (hasCover) {
    try {
      const buffer = Buffer.from(await cover.arrayBuffer());
      coverImageId = await saveCoverImage(buffer);
    } catch (error) {
      // Erreur due au fichier : message affiché sous le champ, rien n'est écrit
      if (error instanceof CoverImageError) {
        return { errors: { cover: error.message }, values: result.data };
      }
      throw error; // Autre panne : on la laisse remonter
    }
  }

  // INSERT INTO articles (title, body, author_id, status, published_at, cover_image_id, cover_alt) VALUES (...)
  let articleId: number;
  try {
    const [inserted] = await db
      .insert(articles)
      .values({
        ...result.data,
        authorId: session.user.id,
        status: intent === "publish" ? "published" : "draft",
        publishedAt: publishedAt,
        coverImageId: coverImageId,
        coverAlt: coverAlt,
      })
      .$returningId(); // demande à Drizzle de renvoyer l'id créé par la base
    articleId = inserted.id;
  } catch (error) {
    // L'article n'a pas été créé : on efface son image, puis on relance l'erreur d'origine
    if (coverImageId) await deleteCoverImage(coverImageId);
    throw error;
  }

  // Rafraîchit la liste des articles et renvoie l'utilisateur vers l'article créé
  revalidatePath("/articles");
  redirect(`/articles/${articleId}`);
}

/**
 * Modifie un article, puis renvoie vers sa page.
 *
 * La cover suit une règle simple :
 *  - un nouveau fichier (`cover`) : il remplace la cover actuelle ;
 *  - sinon `removeCover` : la cover est retirée, avec son texte alternatif ;
 *  - sinon : la cover actuelle est gardée, seul son texte alternatif peut changer.
 * La nouvelle image est enregistrée avant la base (et effacée si la mise à jour échoue) ;
 * l'ancienne est effacée après, sans bloquer l'utilisateur si ça échoue.
 *
 * Enregistre la date de modification (`updatedAt`). Seule cette action la met à jour :
 * publier ou repasser en brouillon ne compte pas comme une modification.
 *
 * Réservé à l'auteur de l'article ou à un admin (`requireEditableArticle`) : sinon, lance une erreur.
 * Si la saisie ou le fichier est invalide, rien n'est écrit et les erreurs sont renvoyées au formulaire.
 *
 * @param articleId - l'id de l'article, fixé par `.bind` dans la page d'édition
 * @param _prevState - l'état précédent du formulaire, transmis par `useActionState` (inutilisé)
 * @param formData - les champs envoyés par le formulaire (`title`, `body`, et en option `cover`, `coverAlt`, `removeCover`)
 * @returns les erreurs et la saisie à réafficher, si la saisie ou le fichier est invalide
 */
export async function updateArticle(
  articleId: number,
  _prevState: ArticleFormState,
  formData: FormData,
): Promise<ArticleFormState> {
  // Vérifie que l'article existe et que l'utilisateur a la permission d'édition de celui-ci, et récupère sa cover actuelle
  const { coverImageId: currentCoverImageId } =
    await requireEditableArticle(articleId);

  const result = validateArticle(formData);
  if (!result.ok) {
    return result.state;
  }

  // Ce que demande le formulaire : une nouvelle image, et/ou retirer la cover actuelle
  const cover = formData.get("cover");
  const hasNewCover = cover instanceof File && cover.size > 0;
  const removeCover = formData.get("removeCover") === "1";

  // Texte alternatif, lu AVANT d'enregistrer l'image : s'il est trop long, rien n'a encore été écrit
  const rawCoverAlt = readCoverAlt(formData);

  // Enregistre la nouvelle image, AVANT la base : en cas d'erreur due au fichier, rien n'est écrit
  let newCoverImageId: string | null = null;
  if (hasNewCover) {
    try {
      const buffer = Buffer.from(await cover.arrayBuffer());
      newCoverImageId = await saveCoverImage(buffer);
    } catch (error) {
      // Erreur due au fichier : message affiché sous le champ
      if (error instanceof CoverImageError) {
        return { errors: { cover: error.message }, values: result.data };
      }
      throw error; // Autre panne : on la laisse remonter
    }
  }

  // Image après l'enregistrement : la nouvelle, sinon aucune si retirée, sinon l'actuelle
  const coverImageId =
    newCoverImageId ?? (removeCover ? null : currentCoverImageId);
  // Texte alternatif : sans image = null
  const coverAlt = coverImageId ? rawCoverAlt : null;

  // UPDATE du tableau `articles`
  try {
    await db
      .update(articles)
      .set({
        ...result.data,
        coverImageId: coverImageId,
        coverAlt: coverAlt,
        updatedAt: new Date(),
      })
      .where(eq(articles.id, articleId));
  } catch (error) {
    // L'article n'a pas été modifié : on efface la nouvelle image, puis on relance l'erreur d'origine
    if (newCoverImageId) await deleteCoverImage(newCoverImageId);
    throw error;
  }

  // L'ancienne cover n'est plus utilisée (remplacée ou retirée) : on efface son dossier, APRÈS la base
  if (currentCoverImageId && currentCoverImageId !== coverImageId) {
    try {
      await deleteCoverImage(currentCoverImageId);
    } catch (error) {
      // Échec : dossier orphelin, mais l'article est bien modifié, donc on ne bloque pas l'utilisateur
      console.error("Cover non effacée :", currentCoverImageId, error);
    }
  }

  // Rafraîchit la liste des articles et la page de l'article, puis renvoie l'utilisateur vers l'article modifié
  revalidatePath("/articles");
  revalidatePath(`/articles/${articleId}`);
  redirect(`/articles/${articleId}`);
}

/**
 * Supprime un article, puis renvoie vers la liste.
 *
 * Réservé à l'auteur de l'article ou à un admin (`requireEditableArticle`) : sinon, lance une erreur.
 *
 * @param articleId - l'id de l'article, fixé par `.bind` dans la page de l'article
 */
export async function deleteArticle(articleId: number) {
  // Vérifie que l'article existe et que l'utilisateur a la permission d'édition de celui-ci et renvoi l'id de l'image de couverture
  const { coverImageId } = await requireEditableArticle(articleId);

  // DELETE FROM articles WHERE id = ...
  await db.delete(articles).where(eq(articles.id, articleId));

  // L'article est supprimé : on efface sa cover (après la base)
  if (coverImageId) {
    try {
      await deleteCoverImage(coverImageId);
    } catch (error) {
      // Échec : dossier orphelin, mais l'article est bien supprimé, donc on ne bloque pas l'utilisateur
      console.error("Cover non effacée :", coverImageId, error);
    }
  }

  revalidatePath("/articles");
  redirect("/articles");
}

/**
 * Publie un article, tout de suite ou à une date choisie, puis rafraîchit la liste et la page de l'article.
 *
 * Réservé à l'auteur de l'article ou à un admin (`requireEditableArticle`) : sinon, lance une erreur.
 * Lance aussi une erreur si la date reçue n'est pas une date valide.
 * Une date dans le futur rend l'article « programmé » : il reste caché aux visiteurs jusqu'à cette date (voir `getArticles`).
 * Une date passée est acceptée : l'article est publié tout de suite, avec cette date.
 *
 * @param articleId - l'id de l'article
 * @param publishAt - la date de publication au format ISO, en UTC (`toISOString()` côté navigateur) ; absente = maintenant, à l'heure du serveur
 */
export async function publishArticle(articleId: number, publishAt?: string) {
  // Vérifie que l'article existe et que l'utilisateur a la permission d'édition de celui-ci
  await requireEditableArticle(articleId);

  // Calcul de la date
  const publishedAt = parsePublishDate(publishAt);

  if (Number.isNaN(publishedAt.getTime())) {
    throw new Error("Date de publication invalide.");
  }

  // UPDATE du tableau `articles`
  await db
    .update(articles)
    .set({ status: "published", publishedAt: publishedAt })
    .where(eq(articles.id, articleId));

  // Rafraîchit la liste des articles et la page de l'article
  revalidatePath("/articles");
  revalidatePath(`/articles/${articleId}`);
}

/**
 * Repasse un article en brouillon, puis rafraîchit la liste et la page de l'article.
 * La date de publication est effacée : la prochaine publication choisira la sienne.
 *
 * Réservé à l'auteur de l'article ou à un admin (`requireEditableArticle`) : sinon, lance une erreur.
 *
 * @param articleId - l'id de l'article
 */
export async function unpublishArticle(articleId: number) {
  // Vérifie que l'article existe et que l'utilisateur a la permission d'édition de celui-ci
  await requireEditableArticle(articleId);

  // UPDATE du tableau `articles`
  await db
    .update(articles)
    .set({ status: "draft", publishedAt: null })
    .where(eq(articles.id, articleId));

  // Rafraîchit la liste des articles et la page de l'article
  revalidatePath("/articles");
  revalidatePath(`/articles/${articleId}`);
}
