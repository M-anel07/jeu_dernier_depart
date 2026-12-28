// src/wagon/night.ts

/*
    État de l'ambiance, partagé par les modules visuels et sonores.

    La partie se déroule entièrement DE NUIT, peu avant 23:47. Seuls varient le courant
    électrique et l'exposition, pendant le néon qui claque (jumpscare.ts). Chaque module lit ces
    valeurs à chaque image : aucun n'a besoin de connaître les autres.
*/
export const mood = {
    power: 1, // Courant électrique : 1 = normal, 0 = coupure (jump scare)
    flash: 1, // Multiplicateur d'exposition : > 1 pendant l'éclair d'un néon
    staged: false, // Un souvenir est à l'écran : lui seul règle la lumière et l'exposition
};
