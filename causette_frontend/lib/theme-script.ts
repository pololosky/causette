/**
 * Script du thème, lu par layout.tsx (composant serveur) : ce fichier n'importe pas React,
 * sinon Next refuse de l'utiliser côté serveur. La logique côté client est dans theme.ts.
 */
export const THEME_KEY = "causette-theme";

// Exécuté tel quel dans le navigateur pendant la lecture du HTML, avant le premier affichage :
// choix enregistré, sinon réglage du système (suivi en direct). Pas d'import, pas de syntaxe récente.
export const THEME_SCRIPT = `(function(){try{
var k=${JSON.stringify(THEME_KEY)},m=window.matchMedia("(prefers-color-scheme: dark)");
function a(){var s=localStorage.getItem(k);document.documentElement.setAttribute("data-theme",s==="dark"||s==="light"?s:(m.matches?"dark":"light"))}
a();m.addEventListener("change",a);
}catch(e){}})()`;
