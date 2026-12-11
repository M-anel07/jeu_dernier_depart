// src/wagon/wavering.ts

/*
    Vacillement d'une installation électrique à l'abandon : stable la plupart du temps, puis une
    courte série d'à-coups. Chaque appel à wavering() crée un vacillement indépendant ; la fonction
    renvoyée, appelée à chaque image, donne le niveau de puissance (de `low` à 1).
*/

// Le système demande de réduire les animations : la lumière reste fixe
const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function wavering(minWait:number, maxWait:number, low = 0.25):(dt:number) => number {
    let wait  = minWait + Math.random() * (maxWait - minWait); // Temps avant la prochaine défaillance (s)
    let burst = 0;  // Durée restante de la défaillance (s)
    let step  = 0;  // Temps avant le prochain à-coup (s)
    let level = 1;
    return (dt:number):number => {
        if( calm ) return 1;
        if( burst > 0 ) {
            burst -= dt;
            step  -= dt;
            if( step <= 0 ) {
                step  = 0.05 + Math.random() * 0.11;
                level = Math.random() < 0.55 ? low + Math.random() * 0.25 : 1;
            }
            if( burst <= 0 ) level = 1;
        } else if( (wait -= dt) <= 0 ) {
            burst = 0.35 + Math.random() * 0.8;
            wait  = minWait + Math.random() * (maxWait - minWait);
        }
        return level;
    };
}
