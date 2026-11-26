// WARNING : Fonction interne au serveur.
// Ne jamais ajouter `"use server"` à ce fichier, ni la ré-exporter depuis un fichier qui l'a :
// n'importe qui pourrait alors générer des images depuis le navigateur.

import { randomUUID } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const WIDTHS = [640, 1280, 1920] as const; // Largeurs générées, en px
const QUALITY = 80; // Qualité WebP
const MAX_FILE_SIZE = 10 * 1024 * 1024; // Taille max d'un fichier : 10 Mo
const ALLOWED_FORMATS = ["jpeg", "png", "webp", "heif", "gif", "tiff"]; // Formats acceptés, tels que les nomme sharp (l'AVIF s'appelle "heif")
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/; // Forme exacte d'un UUID

sharp.concurrency(1); // Utilise un seul cœur pour le traitement des images

/** Le dossier où sont rangées les images (variable `MEDIA_DIR`), lu à chaque appel. Lève une erreur s'il manque. */
function getMediaDir(): string {
  const mediaDir = process.env.MEDIA_DIR;
  if (!mediaDir) {
    throw new Error("MEDIA_DIR manquant");
  }

  return mediaDir;
}

/** Erreur due au fichier envoyé : son message peut être affiché à l'utilisateur. */
export class CoverImageError extends Error {}

/**
 * Enregistre une image de cover : la vérifie, la convertit en WebP pour chaque largeur de `WIDTHS` (qualité `QUALITY`, sans agrandir),
 * puis écrit les fichiers dans `<MEDIA_DIR>/<id>/<largeur>.webp`.
 * L'image est redressée selon son orientation EXIF et ses métadonnées (dont le GPS) sont supprimées. L'original n'est pas gardé.
 * Si une écriture échoue, le dossier de l'image est effacé : aucun fichier orphelin.
 *
 * @param buffer - le contenu du fichier envoyé
 * @returns l'id de l'image (UUID), à enregistrer en base
 * @throws {CoverImageError} si le fichier dépasse `MAX_FILE_SIZE`, n'est pas une image, ou n'est pas dans `ALLOWED_FORMATS` (message à afficher)
 * @throws {Error} pour toute autre panne (`MEDIA_DIR` manquant, écriture impossible…) : message à ne pas afficher
 */
export async function saveCoverImage(buffer: Buffer): Promise<string> {
  // Taille : une simple comparaison, avant de faire travailler sharp
  if (buffer.length > MAX_FILE_SIZE) {
    throw new CoverImageError("Image trop lourde (10 Mo maximum).");
  }

  // Est-ce une image ? sharp lit le contenu (pas l'extension) et plante si ce n'en est pas une
  let metadata;
  try {
    metadata = await sharp(buffer).metadata();
  } catch {
    throw new CoverImageError("Ce fichier n'est pas une image.");
  }

  // Format : sharp sait lire le SVG, c'est notre liste qui le refuse
  if (!ALLOWED_FORMATS.includes(metadata.format)) {
    throw new CoverImageError("Format non accepté.");
  }

  // 2. CONVERSION, tout en mémoire : si sharp échoue ici, rien n'a été écrit sur le disque
  const variants: { width: number; webp: Buffer }[] = []; // Une entrée par largeur
  for (const width of WIDTHS) {
    const webp = await sharp(buffer) // part de l'image
      .rotate() // redresse selon l'étiquette EXIF
      .resize({ width, withoutEnlargement: true }) // largeur de la boucle, sans agrandir
      .webp({ quality: QUALITY }) // convertit en WebP
      .toBuffer(); // donne le résultat EN MÉMOIRE (un Buffer)

    variants.push({ width, webp }); // ajoute { largeur, image } à la fin du tableau
  }

  // 3. ÉCRITURE dans un dossier propre à l'image, nommé par un UUID
  const id = randomUUID();
  const imgDir = path.join(getMediaDir(), id);
  await mkdir(imgDir, { recursive: true }); // Crée le dossier de l'image (et MEDIA_DIR s'il n'existe pas encore)

  try {
    for (const variant of variants) {
      const filePath = path.join(imgDir, `${variant.width}.webp`);
      await writeFile(filePath, variant.webp);
    }
  } catch (error) {
    // Une écriture a échoué : on efface ce qui a déjà été écrit, puis on relance l'erreur d'origine
    await deleteCoverImage(id);
    throw error;
  }

  return id;
}

/**
 * Supprime une image de cover : efface son dossier `<MEDIA_DIR>/<id>/` et tout ce qu'il contient, quelles que soient les largeurs présentes.
 * Ne fait rien si le dossier n'existe pas (déjà supprimé, écriture ratée…).
 *
 * @param id - l'id de l'image (UUID), tel qu'enregistré en base
 * @throws {Error} si `id` n'est pas exactement un UUID : garde-fou contre l'effacement de tout `MEDIA_DIR` (id vide, `../`…)
 */
export async function deleteCoverImage(id: string): Promise<void> {
  // Garde-fou : un id vide ou "../" ferait effacer MEDIA_DIR en entier, ou un dossier au-dessus
  if (!UUID_PATTERN.test(id)) {
    throw new Error(`Id d'image invalide : "${id}"`);
  }

  // recursive : le dossier et son contenu / force : pas d'erreur s'il n'existe pas
  const imgDir = path.join(getMediaDir(), id);
  await rm(imgDir, { recursive: true, force: true });
}
