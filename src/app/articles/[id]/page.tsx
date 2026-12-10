import DeleteArticleButton from "@/blocks/articles/DeleteArticleButton";
import EditArticleBanner from "@/blocks/articles/EditArticleBanner";
import UnpublishArticleButton from "@/blocks/articles/UnpublishArticleButton";
import CoverImage from "@/components/CoverImage";
import MarkdownContent from "@/components/MarkdownContent";
import { Pill } from "@/components/Pill";
import { deleteArticle, unpublishArticle } from "@/server/articles/actions";
import { canEditArticle } from "@/server/articles/permissions";
import { getArticle } from "@/server/articles/queries";
import { getSession } from "@/server/auth/queries";
import { ARTICLE_STATUS, getArticleStatus } from "@/utils/articleStatus";
import { dateTimeFormatter } from "@/utils/date";
import { faEdit } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import clsx from "clsx";
import Link from "next/link";

export default async function ArticlePage({
  params,
}: PageProps<"/articles/[id]">) {
  const session = await getSession(); // Récupère la session (null pour un visiteur) pour afficher ou non les boutons
  const { id } = await params; // récupère l'id dans l'URL
  const article = await getArticle(id); // Récupère l'article à partir de son id
  const canEdit = session && canEditArticle(session.user, article); // Vérifie les permissions de l'utilisateur

  // Actions serveur de cet article (suppression, retour en brouillon), avec son id déjà fixé
  const deleteThisArticle = deleteArticle.bind(null, article.id);
  const unpublishThisArticle = unpublishArticle.bind(null, article.id);
  const statusKey = getArticleStatus(article);
  const status = ARTICLE_STATUS[statusKey];

  return (
    <div>
      {/* BARRE D'ÉDITION : statut et actions, pour l'auteur ou un admin */}
      {canEdit && (
        <section className="mb-4 flex gap-4 text-sm">
          <Pill
            tone={status.tone}
            text={status.label}
            className="self-center"
          />

          {statusKey !== "draft" && (
            <UnpublishArticleButton
              action={unpublishThisArticle}
              needsConfirm={statusKey === "published"}
            />
          )}
          <Link
            href={`/articles/${article.id}/edit`}
            className="transition-colors hover:text-foreground-secondary"
          >
            <FontAwesomeIcon icon={faEdit} /> Modifier
          </Link>
          <DeleteArticleButton action={deleteThisArticle} />
        </section>
      )}

      <header className="relative overflow-hidden rounded-xl">
        {/* IMAGE */}
        <CoverImage
          id={article.coverImageId}
          alt={article.coverAlt}
          sizes="(min-width: 1280px) 1200px, calc(100vw - 80px)"
          className="h-80"
        />

        {/* TITRE / AUTEUR / DATE DE PUBLICATION : en clair sur un dégradé sombre (même couleur dans les deux thèmes) */}
        <div
          className={clsx(
            "absolute bottom-0 w-full px-6 pt-24 pb-6",
            "scrim-bottom text-[#f0f0f0]",
          )}
        >
          {/* TITRE */}
          <h1>{article.title}</h1>

          {/* Auteur et date de publication */}
          <p className="text-sm opacity-70">
            Écrit par <strong>{article.authorName}</strong>
            {statusKey !== "draft" && article.publishedAt && (
              <time dateTime={article.publishedAt.toISOString()}>
                , publié le {dateTimeFormatter.format(article.publishedAt)}
              </time>
            )}
          </p>
        </div>
      </header>

      {canEdit && statusKey !== "published" && (
        // BANNER BROUILLON / PROGRAMME
        <EditArticleBanner
          articleId={article.id}
          status={statusKey}
          publishedAt={article.publishedAt}
          className="mt-4"
        />
      )}

      {/* TEXTE */}
      <MarkdownContent className="mt-4">{article.body}</MarkdownContent>
    </div>
  );
}
