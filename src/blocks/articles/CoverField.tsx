import {
  COVER_FORMATS,
  MAX_COVER_ALT_LENGTH,
  MAX_COVER_SIZE,
} from "@/config/images";
import { faPencil, faTrash, faUpload } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import clsx from "clsx";
import {
  type ChangeEvent,
  type DragEvent,
  type ReactNode,
  useRef,
  useState,
} from "react";

type CoverFieldProps = {
  error?: string;
  currentCoverUrl?: string | null;
  currentCoverAlt?: string | null;
  children?: ReactNode; // affiché sur l'image (ex. aperçu du titre), seulement quand il y en a une
};

// Formats et poids max., déduits de la config : pour filtrer les fichiers et les afficher à l'utilisateur
const ACCEPTED_TYPES: string[] = Object.values(COVER_FORMATS); // ["image/jpeg", "image/png", …]
const ACCEPTED_FORMATS = ACCEPTED_TYPES.map((type) =>
  type.replace("image/", "").toUpperCase(),
).join(", "); // "JPEG, PNG, WEBP, …"
const MAX_COVER_SIZE_MB = MAX_COVER_SIZE / (1024 * 1024);

/** Renvoie le message d'erreur si le fichier est refusé (format hors `COVER_FORMATS` ou poids au-delà de `MAX_COVER_SIZE`), sinon null. */
function getFileError(file: File): string | null {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    return `Format non accepté. Formats acceptés : ${ACCEPTED_FORMATS}.`;
  }
  if (file.size > MAX_COVER_SIZE) {
    return `Image trop lourde (${MAX_COVER_SIZE_MB} Mo maximum).`;
  }
  return null;
}

/**
 * Champ de l'image de couverture du formulaire d'article : choix du fichier (clic ou glisser-déposer), aperçu et texte alternatif.
 * Affiche le nouveau fichier choisi, sinon la cover actuelle (en modification) ; le texte alternatif n'apparaît qu'avec une image.
 * Refuse dans le navigateur, avant tout aperçu, un fichier au mauvais format (`COVER_FORMATS`) ou trop lourd (`MAX_COVER_SIZE`) :
 * il n'entre jamais dans l'input, donc n'est jamais envoyé. Simple confort : le serveur revérifie tout.
 * « Modifier » rouvre le sélecteur ; « Supprimer » retire l'image et, en modification, envoie `removeCover`
 * pour que le serveur efface la cover actuelle.
 *
 * @param error - l'erreur renvoyée par le serveur pour la cover, affichée sous le champ
 * @param currentCoverUrl - l'adresse de la cover actuelle, `null` ou absente s'il n'y en a pas
 * @param currentCoverAlt - le texte alternatif actuel, pré-rempli dans le champ, vidé dès qu'une nouvelle image est choisie
 * @param children - le contenu à afficher sur l'image (positionné par rapport au cadre), masqué sans image
 */
export default function CoverField({
  error,
  currentCoverUrl,
  currentCoverAlt,
  children,
}: CoverFieldProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null); // message du dernier fichier refusé, null sinon
  const [isDragging, setIsDragging] = useState(false); // un fichier survole le cadre
  const [isRemoved, setIsRemoved] = useState(false); // l'utilisateur a retiré la cover actuelle (et son texte alternatif)

  // Image affichée : le nouveau fichier choisi, sinon la cover actuelle (sauf si on l'a retirée)
  const displayedCoverUrl = previewUrl ?? (isRemoved ? null : currentCoverUrl);

  // Poignée sur l'<input> du DOM, pour y déposer un fichier ou le vider
  const inputRef = useRef<HTMLInputElement>(null);

  /** Met à jour l'aperçu avec le fichier accepté (clic ou dépôt), ou le retire avec `null`. */
  function selectFile(file: File | null) {
    // Libère l'aperçu précédent, puis en crée un pour le nouveau fichier
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(file ? URL.createObjectURL(file) : null);
  }

  /** Fichier choisi avec le sélecteur. */
  function handleCoverChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    const refusal = file ? getFileError(file) : null;
    setFileError(refusal);

    // Fichier refusé : le navigateur l'a déjà mis dans l'input, on le vide pour qu'il ne parte pas.
    // L'aperçu suit l'input vide : retour à la cover actuelle (ou au cadre vide)
    if (refusal) {
      e.target.value = "";
      selectFile(null);
      return;
    }

    selectFile(file);
  }

  /** Fichier déposé sur le cadre : s'il est accepté, on le recopie dans l'input, qui l'enverra avec le formulaire. */
  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault(); // sinon le navigateur ouvre l'image dans l'onglet
    setIsDragging(false); // en premier : à éteindre dans tous les cas, avant les `return` ci-dessous
    const file = e.dataTransfer.files[0];
    if (!file || !inputRef.current) return;

    // Fichier refusé : on ne touche pas à l'input (il garde le fichier d'avant) ni à l'aperçu, et on prévient
    const refusal = getFileError(file);
    setFileError(refusal);
    if (refusal) return;

    inputRef.current.files = e.dataTransfer.files;
    selectFile(file);
  }

  /** Retire l'image : vide l'input, efface l'aperçu, et marque la cover actuelle comme retirée. */
  function handleRemove() {
    if (inputRef.current) inputRef.current.value = "";
    selectFile(null);
    setFileError(null);
    setIsRemoved(true);
  }

  return (
    <>
      {/* INPUT FICHIER : toujours présent (c'est lui qui envoie le fichier), caché à l'écran mais accessible au clavier.
          Il doit rester juste avant le cadre : `peer` lui permet d'afficher le focus sur le cadre */}
      <input
        ref={inputRef}
        id="cover-input"
        type="file"
        accept={ACCEPTED_TYPES.join(",")}
        name="cover"
        onChange={handleCoverChange}
        aria-label="Image de couverture"
        aria-invalid={Boolean(fileError ?? error)}
        aria-describedby="cover-error"
        className="peer sr-only"
      />

      {/* CADRE : même taille que la vraie cover, entouré d'un anneau quand l'input a le focus clavier */}
      <div
        onDragOver={(e) => {
          e.preventDefault(); // autorise le dépôt sur le cadre
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={clsx(
          "relative h-80 w-full overflow-hidden rounded-xl", // relative : `children` se positionne par rapport au cadre
          "peer-focus-visible:ring-2 peer-focus-visible:ring-foreground",
        )}
      >
        {displayedCoverUrl ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- aperçu local (blob:) ou cover déjà générée, next/image n'apporte rien ici */}
            <img
              src={displayedCoverUrl}
              alt="Aperçu de l'image de couverture"
              className="h-full w-full object-cover"
            />
            {children}
            {/* SURVOL D'UN FICHIER : voile léger sur l'image, pour montrer qu'un dépôt la remplacera */}
            {isDragging && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-foreground/20"
              />
            )}
            {/* ACTIONS : en haut à droite de l'image */}
            <div className="absolute top-4 right-4 flex gap-2">
              {/* Label relié à l'input : ouvre le sélecteur au clic, comme le cadre vide */}
              <label
                htmlFor="cover-input"
                className="flex cursor-pointer items-center gap-2 rounded bg-background px-2 py-1 text-sm hover:bg-background/85"
              >
                <FontAwesomeIcon icon={faPencil} />
                Modifier
              </label>

              <button
                type="button"
                onClick={handleRemove}
                className="flex cursor-pointer items-center gap-2 rounded bg-background px-2 py-1 text-sm hover:bg-background/85"
              >
                <FontAwesomeIcon icon={faTrash} />
                Supprimer
              </button>
            </div>
          </>
        ) : (
          // PAS D'IMAGE : le label relié à l'input (htmlFor) ouvre le sélecteur au clic
          <label
            htmlFor="cover-input"
            className={clsx(
              "group flex h-full w-full cursor-pointer items-center justify-center p-3",
              "bg-foreground-secondary/20 transition-colors hover:bg-foreground/22",
              isDragging && "bg-foreground/22",
            )}
          >
            <span
              className={clsx(
                "flex h-full w-full flex-col items-center justify-center gap-2",
                "rounded-lg border-2 border-dashed border-foreground-secondary/70 text-foreground-secondary/70",
                "transition-colors group-hover:border-foreground-secondary group-hover:text-foreground-secondary",
                isDragging &&
                  "border-foreground-secondary text-foreground-secondary",
              )}
            >
              <FontAwesomeIcon icon={faUpload} className="mb-4 text-4xl" />

              <span className="flex flex-col items-center justify-center gap-2 text-sm">
                <span>
                  <b>Cliquez</b> ou <b>déposez</b> ici pour charger une
                  couverture.
                </span>
                <span>
                  {ACCEPTED_FORMATS.toLowerCase()} (Max. {MAX_COVER_SIZE_MB} Mo)
                </span>
              </span>
            </span>
          </label>
        )}
      </div>
      {/* ERREUR : hors du cadre, pour rester visible avec ou sans image */}
      <span id="cover-error" className="text-sm text-red-600 italic">
        {fileError ?? error}
      </span>
      {/* COVER RETIRÉE : seulement en modification, quand une cover existait */}
      {currentCoverUrl && isRemoved && (
        <input type="hidden" name="removeCover" value="1" />
      )}

      {displayedCoverUrl && (
        <label className="flex flex-col gap-1">
          <span>
            Texte alternatif{" "}
            <span className="text-sm text-foreground-secondary italic">
              ({MAX_COVER_ALT_LENGTH} caractères max)
            </span>
          </span>
          <input
            type="text"
            name="coverAlt"
            maxLength={MAX_COVER_ALT_LENGTH}
            key={displayedCoverUrl} // nouvelle image = champ recréé, qui relit son defaultValue
            defaultValue={previewUrl ? "" : (currentCoverAlt ?? "")}
            aria-describedby="cover-alt-hint"
            className="rounded border bg-foreground-secondary/10 px-2 py-1"
          />
          <span
            id="cover-alt-hint"
            className="text-sm text-foreground-secondary italic"
          >
            Décrivez l&apos;image pour qui ne la voit pas. Laissez vide si elle
            est purement décorative.
          </span>
        </label>
      )}
    </>
  );
}
