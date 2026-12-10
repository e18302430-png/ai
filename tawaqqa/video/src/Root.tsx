import { Composition } from "remotion";
import { Ep2 } from "./ep2/Ep2";
import { TOTAL2 } from "./ep2/timeline";
import { Promo } from "./Promo";
import { FPS, TOTAL_FRAMES } from "./timeline";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition id="TawaqqaPromo" component={Promo} durationInFrames={TOTAL_FRAMES} fps={FPS} width={1080} height={1920} />
      <Composition id="Ep2EightHours" component={Ep2} durationInFrames={TOTAL2} fps={FPS} width={1080} height={1920} />
    </>
  );
};
