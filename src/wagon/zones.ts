// src/wagon/zones.ts
import type { AbstractMesh, Light } from "@babylonjs/core";

/*
    ZONES D'ÉCLAIRAGE DE LA GARE

    Pourquoi ? Chaque lumière qui touche un matériau coûte un « bloc d'uniformes » (UBO) dans
    son shader. Beaucoup de cartes graphiques (ex. Intel HD Graphics 4600) n'en acceptent que 12
    par shader : Babylon en utilise déjà 3 (Scene, Mesh, Material), il reste donc 9 lumières au
    maximum. Au-delà, le shader ne compile pas et la surface n'est PAS DESSINÉE du tout : c'est
    ce qui rendait la gare noire. Les matériaux sont donc limités à LIGHTS.MAX_PER_MATERIAL (8).
    Mais la gare compte 11 lumières : sans tri, Babylon garderait pour chaque surface les
    8 premières créées et oublierait la lune, le spot d'atelier, la veilleuse de l'arrivée…

    Solution : chaque mesh du décor est rangé dans une zone (quai, hall, dépôt…), et chaque
    lumière « locale » n'éclaire que les zones qui la concernent. Un mur du quai ne calcule
    que les néons du quai, un mur du dépôt que le spot d'atelier : chaque surface reçoit les
    bonnes lumières, et le GPU fait moins de calculs par pixel.

    Trois sortes de lumières :
    - GLOBALES (aucune restriction) : ambiance hémisphérique, lune, phares du train ;
    - LOCALES : n'éclairent que les meshes de leurs zones (liste blanche Babylon :
      light.includedOnlyMeshes) ;
    - LOCALES « PAR DÉFAUT » (néons du quai) : éclairent leurs zones ET les meshes rangés nulle
      part (liste noire Babylon : light.excludedMeshes = les meshes des autres zones).
      La partie commence sur le quai : un objet qui n'est pas rangé (wagon, levier, rails…)
      y est donc éclairé normalement, sans que son module ait à connaître les zones.

    Bilan par surface (lumières calculées) : quai 7, hall 6, dépôt 4, arrivée 4, tunnel 3, wagon 4,
    mains 8, rames garées 8 → toujours ≤ 8.

    ⚠ Babylon considère une liste includedOnlyMeshes VIDE comme « tous les meshes » :
    une lumière locale doit avoir au moins un mesh dans ses zones (sinon un avertissement s'affiche).
*/

export type ZoneName =
    | "quai"       // Quai de départ (voie 6), à ciel ouvert
    | "village"    // Village de Valmont, à l'ouest des voies
    | "hall"       // Cour de la gare : chalet, auvent, fin du quai
    | "depot"      // Dépôt technique
    | "atelier"    // Murs, sol et outillage du dépôt : reçoivent en plus ses deux suspensions (service.ts)
    | "tunnel"     // Tunnel de service
    | "arrival"    // Salle des consignes souterraine
    | "annex"      // Salle d'attente, objets trouvés et leurs tunnels (derrière le quai)
    | "archive"    // Galerie et archives du terminus
    | "memory"     // Décors des souvenirs en 3D (memories.ts)
    | "wagon"      // Voiture 6 et mains du joueur (plafonnier du wagon)
    | "exterieur"; // Abords (ballast, massif) : seulement la lune et l'ambiance

// Zones de chaque mesh rangé (un mesh peut appartenir à plusieurs zones, ex. à une jonction)
const meshZones = new Map<AbstractMesh, Set<ZoneName>>();

// Une lumière locale et ses règles
interface ZoneLight {
    light        : Light;
    zones        : ReadonlySet<ZoneName>; // Zones qu'elle éclaire
    lightsUnzoned: boolean;               // Éclaire-t-elle aussi les meshes rangés nulle part ?
}
const zoneLights:ZoneLight[] = [];

// La lumière doit-elle éclairer ce mesh ? Oui s'ils partagent au moins une zone.
// Un mesh rangé nulle part dépend de l'option lightsUnzoned de la lumière.
function isLitBy(zoneLight:ZoneLight, mesh:AbstractMesh):boolean {
    const zones = meshZones.get(mesh);
    if( !zones ) return zoneLight.lightsUnzoned;
    for (const zone of zones) {
        if( zoneLight.zones.has(zone) ) return true;
    }
    return false;
}

// Le mesh doit-il figurer dans la liste Babylon de la lumière ?
// Liste blanche (includedOnlyMeshes) : on y met les meshes éclairés.
// Liste noire  (excludedMeshes)      : on y met tous les AUTRES.
function isListed(zoneLight:ZoneLight, mesh:AbstractMesh):boolean {
    const lit = isLitBy(zoneLight, mesh);
    return zoneLight.lightsUnzoned ? !lit : lit;
}

// Met à jour la liste Babylon d'une lumière pour un mesh.
// Babylon surveille ces tableaux (push / splice) et recalcule aussitôt les lumières du mesh.
function syncLight(zoneLight:ZoneLight, mesh:AbstractMesh):void {
    const list  = zoneLight.lightsUnzoned ? zoneLight.light.excludedMeshes : zoneLight.light.includedOnlyMeshes;
    const index = list.indexOf(mesh);
    const shouldBeListed = isListed(zoneLight, mesh);
    if( shouldBeListed && index === -1 ) list.push(mesh);
    else if( !shouldBeListed && index !== -1 ) list.splice(index, 1);
}

/**
 * Range un mesh dans une ou plusieurs zones (ses zones précédentes sont conservées).
 * Pour des instances (createInstance), ranger le modèle suffit : Babylon dessine les
 * instances avec les lumières de leur modèle.
 */
export function addToZones(mesh:AbstractMesh, zones:readonly ZoneName[]):void {
    let set = meshZones.get(mesh);
    if( !set ) {
        set = new Set();
        meshZones.set(mesh, set);
    }
    for (const zone of zones) set.add(zone);
    // Les lumières locales déjà créées tiennent compte du nouveau rangement
    for (const zoneLight of zoneLights) syncLight(zoneLight, mesh);
}

/** Meshes rangés UNIQUEMENT dans les zones données (intérieurs où la lune n'entre pas, par exemple). */
export function meshesOnlyIn(...zones:ZoneName[]):AbstractMesh[] {
    return [...meshZones].filter(([, set]) => [...set].every(zone => zones.includes(zone))).map(([mesh]) => mesh);
}

/**
 * Transforme une lumière en lumière locale, limitée aux zones données.
 * lightsUnzoned = true : elle éclaire aussi les meshes qui ne sont rangés dans aucune zone.
 */
export function restrictLightToZones(light:Light, zones:readonly ZoneName[], lightsUnzoned = false):void {
    const zoneLight:ZoneLight = { light, zones:new Set(zones), lightsUnzoned };
    // Liste construite en une fois puis affectée : le setter de Babylon branche sa surveillance
    // sur ce tableau et recalcule les lumières de tous les meshes de la scène.
    const list = [...meshZones.keys()].filter(mesh => isListed(zoneLight, mesh));
    if( lightsUnzoned ) {
        light.excludedMeshes = list;
    } else {
        if( list.length === 0 ) {
            console.warn(`zones.ts : aucune surface dans [${zones.join(", ")}] - « ${light.name} » éclairerait toute la scène.`);
        }
        light.includedOnlyMeshes = list;
    }
    zoneLights.push(zoneLight);
}
