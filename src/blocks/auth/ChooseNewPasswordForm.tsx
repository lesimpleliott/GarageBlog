"use client";

import { MIN_PASSWORD_LENGTH } from "@/config/auth";
import {
  chooseNewPassword,
  type ChooseNewPasswordFormState,
} from "@/server/auth/actions";
import { useActionState } from "react";

// Réponse de départ, vide : le serveur n'a encore rien répondu
const initialState: ChooseNewPasswordFormState = {};

/**
 * Formulaire de choix d'un nouveau mot de passe, sur la page `/reset-password` (lien reçu par e-mail).
 * Le mot de passe est saisi deux fois ; les contrôles (identiques, longueur entre `MIN_PASSWORD_LENGTH` et `MAX_PASSWORD_LENGTH`, lien valide)
 * sont faits côté serveur par `chooseNewPassword`, qui renvoie vers `/login` en cas de succès.
 *
 * @param token - le jeton de réinitialisation lu dans l'adresse par la page
 */
export default function ChooseNewPasswordForm({ token }: { token: string }) {
  // `.bind` fixe le jeton en premier argument : l'action reçoit (token, prevState, formData)
  const [state, formAction, pending] = useActionState(
    chooseNewPassword.bind(null, token),
    initialState,
  );

  return (
    <form
      noValidate
      action={formAction}
      className="mt-4 flex max-w-sm flex-col gap-4"
    >
      <div className="flex flex-col gap-1">
        {/* Aide à côté du <label>, pas dedans : elle décrit le champ (aria-describedby) sans faire partie de son nom */}
        <div className="flex items-baseline gap-1">
          <label htmlFor="password">Nouveau mot de passe</label>
          <span
            id="password-hint"
            className="text-xs text-foreground-secondary italic"
          >
            ({MIN_PASSWORD_LENGTH} caractères minimum)
          </span>
        </div>
        <input
          id="password"
          type="password"
          name="password"
          autoComplete="new-password"
          aria-describedby="password-hint"
          minLength={MIN_PASSWORD_LENGTH}
          required
          className="rounded border bg-foreground-secondary/10 px-2 py-1"
        />
      </div>

      <label className="flex flex-col gap-1">
        Confirmer le nouveau mot de passe
        <input
          type="password"
          name="confirmPassword"
          autoComplete="new-password"
          required
          className="rounded border bg-foreground-secondary/10 px-2 py-1"
        />
      </label>

      <button
        type="submit"
        disabled={pending}
        className="cursor-pointer self-start rounded border px-3 py-1 disabled:cursor-not-allowed disabled:italic"
      >
        {pending ? "Validation…" : "Valider"}
      </button>

      {/* Affichage Erreur */}
      <p role="alert" className="text-sm text-red-600">
        {state.error}
      </p>
    </form>
  );
}
