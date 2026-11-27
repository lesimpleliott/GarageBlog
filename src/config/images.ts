// Réglages des images de cover, partagés entre le navigateur et le serveur.
// Pas d'import serveur (sharp, fs) ni de process.env ici : ce fichier est envoyé au navigateur.

export const COVER_WIDTHS = [640, 1280, 1920] as const; // Largeurs générées, en px
export const COVER_QUALITY = 80; // Qualité WebP
export const MAX_COVER_SIZE = 10 * 1024 * 1024; // Taille max d'un fichier : 10 Mo
export const MAX_COVER_ALT_LENGTH = 250; // Nombre de caractères max pour le `alt` d'une image

// Formats acceptés : nom donné par sharp (lu dans le contenu) → type MIME pour le navigateur (attribut `accept`)
// sharp nomme l'AVIF "heif"
export const COVER_FORMATS = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heif: "image/avif",
  gif: "image/gif",
  tiff: "image/tiff",
};
