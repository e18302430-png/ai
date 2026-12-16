import { Ep20 } from "./ep20/Ep20";
import { Ep21 } from "./ep21/Ep21";
import { Ep22 } from "./ep22/Ep22";
import { Ep23 } from "./ep23/Ep23";
import { Ep24 } from "./ep24/Ep24";
import { Ep25 } from "./ep25/Ep25";
import { TOTAL25 } from "./ep25/timeline";
import { Ep26 } from "./ep26/Ep26";
import { Ep27 } from "./ep27/Ep27";
import { TOTAL27 } from "./ep27/timeline";
import { TOTAL26 } from "./ep26/timeline";
import { TOTAL24 } from "./ep24/timeline";
import { TOTAL23 } from "./ep23/timeline";
import { TOTAL22 } from "./ep22/timeline";
import { TOTAL21 } from "./ep21/timeline";
import { TOTAL20 } from "./ep20/timeline";
import { Ep9 } from "./ep9/Ep9";
import { Ep12 } from "./ep12/Ep12";
import { Ep14 } from "./ep14/Ep14";
import { TOTAL14 } from "./ep14/timeline";
import { TOTAL12 } from "./ep12/timeline";
import { TOTAL9 } from "./ep9/timeline";
import { Composition } from "remotion";
import { Ep2 } from "./ep2/Ep2";
import { TOTAL2 } from "./ep2/timeline";
import { Ep3 } from "./ep3/Ep3";
import { Ep4 } from "./ep4/Ep4";
import { TOTAL4 } from "./ep4/timeline";
import { TOTAL3 } from "./ep3/timeline";
import { Ep5 } from "./ep5/Ep5";
import { TOTAL5 } from "./ep5/timeline";
import { Ep6 } from "./ep6/Ep6";
import { TOTAL6 } from "./ep6/timeline";
import { Ep7 } from "./ep7/Ep7";
import { TOTAL7 } from "./ep7/timeline";
import { Promo } from "./Promo";
import { FPS, TOTAL_FRAMES } from "./timeline";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition id="TawaqqaPromo" component={Promo} durationInFrames={TOTAL_FRAMES} fps={FPS} width={1080} height={1920} />
      <Composition id="Ep2EightHours" component={Ep2} durationInFrames={TOTAL2} fps={FPS} width={1080} height={1920} />
      <Composition id="Ep4CaseFile" component={Ep4} durationInFrames={TOTAL4} fps={FPS} width={1080} height={1920} />
      <Composition id="Ep5TwentyFour" component={Ep5} durationInFrames={TOTAL5} fps={FPS} width={1080} height={1920} />
      <Composition id="Ep6ThreeHours" component={Ep6} durationInFrames={TOTAL6} fps={FPS} width={1080} height={1920} />
      <Composition id="Ep9FirstQuestion" component={Ep9} durationInFrames={TOTAL9} fps={FPS} width={1080} height={1920} />
      <Composition id="Ep7EightHoursLost" component={Ep7} durationInFrames={TOTAL7} fps={FPS} width={1080} height={1920} />
      <Composition id="Ep12Drowning" component={Ep12} durationInFrames={TOTAL12} fps={FPS} width={1080} height={1920} />
      <Composition id="Ep14BacBanned" component={Ep14} durationInFrames={TOTAL14} fps={FPS} width={1080} height={1920} />
      <Composition id="Ep20TenSeconds" component={Ep20} durationInFrames={TOTAL20} fps={FPS} width={1080} height={1920} />
      <Composition id="Ep27Sales" component={Ep27} durationInFrames={TOTAL27} fps={FPS} width={1080} height={1920} />
      <Composition id="Ep26Tofas" component={Ep26} durationInFrames={TOTAL26} fps={FPS} width={1080} height={1920} />
      <Composition id="Ep25Enter" component={Ep25} durationInFrames={TOTAL25} fps={FPS} width={1080} height={1920} />
      <Composition id="Ep24Explainer" component={Ep24} durationInFrames={TOTAL24} fps={FPS} width={1080} height={1920} />
      <Composition id="Ep23InOrder" component={Ep23} durationInFrames={TOTAL23} fps={FPS} width={1080} height={1920} />
      <Composition id="Ep22SleepOrContinue" component={Ep22} durationInFrames={TOTAL22} fps={FPS} width={1080} height={1920} />
      <Composition id="Ep21PhoneTwoHours" component={Ep21} durationInFrames={TOTAL21} fps={FPS} width={1080} height={1920} />
      <Composition id="Ep3Call" component={Ep3} durationInFrames={TOTAL3} fps={FPS} width={1080} height={1920} />
    </>
  );
};
