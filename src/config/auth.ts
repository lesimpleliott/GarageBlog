// Réglages des comptes (mots de passe), partagés entre le navigateur et le serveur.
// Pas d'import serveur (`@/server/auth`, `better-auth`) ni de process.env ici : ce fichier est envoyé au navigateur.

export const MIN_PASSWORD_LENGTH = 8; // taille min du mot de passe dans l'app et au niveau de BetterAuth
export const MAX_PASSWORD_LENGTH = 128; // taille max du mot de passe dans l'app et au niveau de BetterAuth
