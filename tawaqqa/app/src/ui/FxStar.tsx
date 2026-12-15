/**
 * «⭐ برافو»: a short pixel-art star (pixelfx «pickups/power-star», MIT, sprite sheet in /public/fx-star.png)
 * when a focus session ends. Pure CSS sprite animation: no library, no JS loop. Reduced motion: nothing.
 * Re-mount it with a new `key` to play it again.
 */
import "./fx-star.css";

export function FxStar() {
  return <span className="fx-star" aria-hidden />;
}
