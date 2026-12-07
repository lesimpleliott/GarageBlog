import Link from "next/link";

/** Page d'accueil : présente l'exercice et ce que permet l'application, à la manière d'un README. */
export default function HomePage() {
  return (
    <>
      <h1>Garage Blog</h1>

      <div className="mt-4 max-w-3xl">
        <p>
          Un blog construit pour apprendre Next.js de bout en bout : base de
          données, comptes, droits, images, e-mails et déploiement sur un
          hébergement mutualisé. Le blog compte moins que le chemin pour le
          construire.
        </p>

        <h2>Ce que permet l&apos;application</h2>
        <ul>
          <li>
            Lire les <Link href="/articles">articles</Link> publiés, sans
            compte.
          </li>
          <li>
            Écrire un article en Markdown, avec un aperçu, et lui ajouter une
            image de couverture.
          </li>
          <li>
            L&apos;enregistrer en brouillon, le publier tout de suite ou
            programmer sa publication.
          </li>
          <li>
            Modifier ou supprimer ses articles ; un administrateur peut agir sur
            tous.
          </li>
          <li>
            Côté administration : inviter des comptes par e-mail, changer leur
            rôle, les désactiver ou les supprimer.
          </li>
          <li>Pas d&apos;inscription publique : les comptes sont invités.</li>
          <li>Thème clair ou sombre.</li>
        </ul>

        <h2>Sous le capot</h2>
        <ul>
          <li>Next.js (App Router), React, TypeScript, Tailwind CSS.</li>
          <li>MariaDB avec Drizzle ORM.</li>
          <li>Better Auth pour les comptes, les sessions et les rôles.</li>
          <li>sharp pour convertir les images, Nodemailer pour les e-mails.</li>
          <li>Déploiement automatique sur o2switch par GitHub Actions.</li>
        </ul>
      </div>
    </>
  );
}
