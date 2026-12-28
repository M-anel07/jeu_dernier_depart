// src/wagon/settings.ts
/*
    RÉGLAGES du joueur : sensibilité de la souris et volume, modifiables depuis la pause (hud.ts).
    Ils sont gardés d'une partie à l'autre dans le navigateur (localStorage). Si le navigateur
    refuse ce stockage, on garde simplement les valeurs par défaut.
*/
const KEY = "dernier-depart.reglages";
export const settings = { sensitivity:1, volume:1 }; // Multiplicateurs : 1 = valeur d'origine du jeu

try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<typeof settings>;
    // On ne reprend qu'un nombre plausible : un stockage abîmé ne doit pas rendre le jeu muet ou incontrôlable
    if( typeof saved.sensitivity === "number" ) settings.sensitivity = Math.min(2.5, Math.max(0.3, saved.sensitivity));
    if( typeof saved.volume === "number" )      settings.volume      = Math.min(1.4, Math.max(0, saved.volume));
} catch { /* Stockage indisponible : valeurs par défaut */ }

// Appelés à chaque changement (le volume est appliqué par audio.ts)
export const onSettings:(() => void)[] = [];
export function changeSetting(name:keyof typeof settings, value:number):void {
    settings[name] = value;
    try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* Tant pis : réglage valable pour cette partie */ }
    for (const apply of onSettings) apply();
}
