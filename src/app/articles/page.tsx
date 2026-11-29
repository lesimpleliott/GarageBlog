import CoverImage from "@/components/CoverImage";
import { Pill } from "@/components/Pill";
import { getArticles } from "@/server/articles/queries";
import { getSession } from "@/server/auth/queries";
import { ARTICLE_STATUS, getArticleStatus } from "@/utils/articleStatus";
import { dateFormatter } from "@/utils/date";
import { faPlus } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import clsx from "clsx";
import Link from "next/link";

export default async function ArticlesPage() {
  const session = await getSession(); // Récupère la session (null pour un visiteur) pour afficher ou non les boutons
  const allArticles = await getArticles(); // Récupère les articles du tableau `articles`

  return (
    <>
      <h1 className="sr-only">Articles</h1>

      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {allArticles.map((article) => {
          const statusKey = getArticleStatus(article);
          const status = ARTICLE_STATUS[statusKey];

          return (
            // ARTICLE
            <li
              key={article.id}
              className="overflow-hidden rounded-lg transition-transform hover:scale-102 hover:rotate-1"
            >
              <Link
                href={`/articles/${article.id}`}
                className="relative block w-full"
              >
                {/* COVER : décorative ici (alt null), le lien porte déjà le titre */}
                <CoverImage
                  id={article.coverImageId}
                  alt={null}
                  loading="lazy"
                  sizes="(min-width: 1280px) 390px, (min-width: 1024px) calc((100vw - 112px) / 3), (min-width: 640px) calc((100vw - 96px) / 2), calc(100vw - 80px)"
                  className="h-48"
                />

                {/* STATUT : fond opaque sous la pastille (semi-transparente), pour qu'elle reste lisible sur la photo */}
                {session && (
                  <div className="absolute top-4 right-4 flex rounded-full bg-background">
                    <Pill tone={status.tone} text={status.label} />
                  </div>
                )}

                {/* HEADER : titre et auteur sur la photo, en clair sur un dégradé sombre (même couleur dans les deux thèmes) */}
                <div
                  className={clsx(
                    "absolute bottom-0 w-full px-6 pt-16 pb-4",
                    "scrim-bottom text-[#f0f0f0]",
                  )}
                >
                  <h2 className="font-title text-2xl leading-6">
                    {article.title}
                  </h2>
                  <p className="pt-1 text-xs opacity-80">
                    Écrit par {article.authorName}{" "}
                    {article.publishedAt && (
                      <time dateTime={article.publishedAt.toISOString()}>
                        le {dateFormatter.format(article.publishedAt)}
                      </time>
                    )}
                  </p>
                </div>
              </Link>
            </li>
          );
        })}

        {/* AJOUTER UN ARTICLE */}
        {session && (
          <li
            className={clsx(
              "rounded-lg border border-dotted py-4 transition-colors",
              "border-foreground-secondary hover:border-foreground",
              "col-span-3 hover:bg-foreground-secondary/20",
              "text-foreground-secondary hover:text-foreground",
            )}
          >
            <Link
              href="/articles/new"
              className={clsx(
                "h-full",
                "flex items-center justify-center gap-2",
              )}
            >
              <FontAwesomeIcon
                icon={faPlus}
                className="rounded-full border px-0.5 py-1"
              />
              <span className="font-title text-2xl">Créer un article</span>
            </Link>
          </li>
        )}
      </ul>
    </>
  );
}
