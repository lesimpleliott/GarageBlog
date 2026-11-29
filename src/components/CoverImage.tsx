import { COVER_WIDTHS } from "@/config/images";
import { faImage } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import clsx from "clsx";

type CoverImageProps = {
  id: string | null; // UUID de l'image (coverImageId), null = pas d'image
  alt: string | null; // texte alternatif (coverAlt), null = image décorative
  sizes: string; // largeur affichée selon l'écran, pour choisir le bon fichier
  loading?: "lazy" | "eager"; // lazy = chargée à l'approche du défilement ; eager (défaut) = tout de suite
  className?: string;
};

/**
 * Affiche la cover d'un article, dans les largeurs de `COVER_WIDTHS` : le navigateur télécharge la plus adaptée à l'écran.
 * Sans image (`id` null), affiche à la place un bloc neutre de même taille, ignoré par les lecteurs d'écran.
 * La taille du cadre vient de `className` ; l'image le remplit en se recadrant, sans se déformer.
 * Composant serveur uniquement : il lit `MEDIA_BASE_URL`.
 *
 * @param id - l'UUID de l'image, ou `null` pour le bloc par défaut
 * @param alt - le texte alternatif, ou `null` pour une image décorative (`alt=""`)
 * @param sizes - la largeur affichée selon l'écran (attribut `sizes`), propre à chaque mise en page
 * @param loading - `lazy` pour les images loin du haut de page (listes), à omettre pour l'image principale
 * @param className - les classes du cadre (hauteur, arrondi…)
 * @throws {Error} si `MEDIA_BASE_URL` manque
 */
export default function CoverImage({
  id,
  alt,
  sizes,
  loading,
  className = "h-80",
}: CoverImageProps) {
  // PAS D'IMAGE : un bloc de même taille, purement décoratif (équivalent d'un alt vide)
  if (!id) {
    return (
      <div
        aria-hidden="true"
        className={clsx(
          className,
          "flex w-full items-center justify-center bg-foreground-secondary/20",
        )}
      >
        <FontAwesomeIcon
          icon={faImage}
          className="text-4xl text-foreground-secondary/70"
        />
      </div>
    );
  }

  // IMAGE : adresse de base des fichiers (dossier local en dev, sous-domaine média en prod)
  const baseUrl = process.env.MEDIA_BASE_URL;
  if (!baseUrl) {
    throw new Error("MEDIA_BASE_URL manquant");
  }

  // Liste des fichiers avec leur largeur réelle : "<url>/640.webp 640w, <url>/1280.webp 1280w, …"
  const srcSet = COVER_WIDTHS.map(
    (width) => `${baseUrl}/${id}/${width}.webp ${width}w`,
  ).join(", ");

  return (
    // eslint-disable-next-line @next/next/no-img-element -- variantes déjà générées par sharp, next/image ferait doublon
    <img
      src={`${baseUrl}/${id}/1280.webp`} // image de secours, pour les navigateurs qui ignorent srcSet
      srcSet={srcSet} // fichiers disponibles : le navigateur choisit selon `sizes` et la densité de l'écran
      sizes={sizes}
      loading={loading}
      alt={alt ?? ""} // alt vide (et non absent) : le lecteur d'écran passe l'image
      className={clsx(className, "w-full object-cover")} // object-cover : remplit le cadre en recadrant
    />
  );
}
